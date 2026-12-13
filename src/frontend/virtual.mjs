// 虚拟来源：Codex 的 MCP App 沙箱禁止访问本地 HTTP，编辑器改为 srcdoc 装载。
// 编辑器看到的地址是 <插件页>/__mdn/<kind>/<grant>/…，请求经 transport（MCP 工具或浏览器 API）转给本地服务。
// 浏览器模式下不可变静态 GET 资源直连同源 HTTP，跳过 Base64 中继；
// MCP 模式下：
// - asset:/artifact: 随构建天然有界，会话内常驻不淘汰（避免主入口模块被二次执行）
// - blob: 与 project/* 在当前文档会话内绝不中途回收，仅在切换文档时回收非活跃条目
import shimSource from './frame-shim.js';

const ASSET_PATH = /^\/(design|design-system)\/[^/]+\/assets\/(.+)$/;
const ARTIFACT_PATH = /^\/(design|design-system)\/[^/]+\/artifact-type\/(.+)$/;
const BLOB_PATH = /^(?:\/(?:design|design-system)\/[^/]+)?\/_blob\/([0-9a-f]{32})$/;
const URL_ATTRS = ['src', 'href', 'poster', 'xlink:href'];
// 同时匹配压缩（import{a as b}from"./x.js"）与未压缩（import { a } from "./x.js"）静态 ES 模块导入/重导出
const JS_STATIC_SPECIFIER = /(^|[;}\n])(\s*(?:import(?:\s*(?:\{[^}]*\}|\*\s*as\s+[$\w]+|[$\w]+(?:\s*,\s*(?:\{[^}]*\}|\*\s*as\s+[$\w]+))?)\s*from\s*|\s*)|export\s*(?:\{[^}]*\}|\*(?:\s*as\s+[$\w]+)?)\s*from\s*))(['"])(\.\.?\/[^'"\s]+\.js)\3/g;
// 只改写会加载资源的元素；<base>、<a> 等导航用的 href 保持原样
const SELECTOR = 'img,picture source,video,audio,source,track,input[type=image],link[rel~=stylesheet],link[rel~=icon],link[rel~=preload],link[rel~=modulepreload],script[src],iframe[src],image,use,feImage,style,[style]';

const DEFAULT_MAX_INACTIVE_BLOBS = 64;
const DEFAULT_MAX_CACHE_BYTES = 32 * 1024 * 1024;
const CHUNK_CONCURRENCY = 3;
const supportsGzip = typeof DecompressionStream === 'function';

const toBase64 = bytes => { let s = ''; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000)); return btoa(s); };
const fromBase64 = text => { const s = atob(text), bytes = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) bytes[i] = s.charCodeAt(i); return bytes; };
async function bytesOf(body) {
  if (body == null) return undefined;
  if (typeof body === 'string') return new TextEncoder().encode(body);
  if (typeof body.arrayBuffer === 'function') return new Uint8Array(await body.arrayBuffer());
  if (ArrayBuffer.isView(body)) return new Uint8Array(body.buffer, body.byteOffset, body.byteLength);
  if (Object.prototype.toString.call(body) === '[object ArrayBuffer]') return new Uint8Array(body);
  return new TextEncoder().encode(String(body));
}
async function gunzipBytes(bytes) {
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

/**
 * 计算不可变资源的跨 grant 安全缓存键：
 * - assets/<file>（Vite 内容哈希文件名）→ asset:<kind>:<file>
 * - artifact-type/<file>（非哈希文件名）→ 必须绑定服务端下发的内容哈希，缺失时不跨 grant 缓存
 * - /_blob/<32hex>（内容寻址）→ blob:<id>
 * - project/* 等作品私有文件绝不跨文档缓存，返回 null
 */
export function immutableCacheKey(servicePath, artifactHashes = {}) {
  const clean = servicePath.split('?')[0];
  let m = ASSET_PATH.exec(clean);
  if (m) return `asset:${m[1]}:${m[2]}`;
  m = ARTIFACT_PATH.exec(clean);
  if (m) {
    const hash = artifactHashes[`${m[1]}:${m[2]}`];
    return typeof hash === 'string' && hash.length > 0 ? `artifact:${m[1]}:${m[2]}:${hash}` : null;
  }
  m = BLOB_PATH.exec(clean);
  if (m) return `blob:${m[1]}`;
  return null;
}

const isBuildStaticKey = key => key.startsWith('asset:') || key.startsWith('artifact:');

export function createBridge(transport, options = {}) {
  const directHttp = !!options.directHttp;
  const artifactHashes = options.artifactHashes || {};
  const fetchImpl = options.fetchImpl || ((...args) => fetch(...args));
  const maxInactiveBlobs = options.maxInactiveBlobs ?? options.maxCacheEntries ?? DEFAULT_MAX_INACTIVE_BLOBS;
  const maxCacheBytes = options.maxCacheBytes ?? DEFAULT_MAX_CACHE_BYTES;
  const baseHref = options.locationHref || location.href;
  const root = new URL('/__mdn/', baseHref).href;
  const blobRoot = new URL('/_blob/', baseHref).href;
  const directOrigin = new URL('/', baseHref).origin;

  // 双 Map 缓存：
  // - cache: 不可变资源字节响应（受字节上限约束，仅释放原始字节，绝不触发正在使用的 objectUrl 回收）
  // - staticObjectUrls: asset:/artifact: 构建静态资产（天然有界，永不淘汰，避免入口模块二次执行）
  // - blobObjectUrls: blob: 内容寻址素材（会话内绝不淘汰；仅在切换文档时回收非活跃条目）
  // - ephemeralUrls: 当前文档的 project/* blob URL（会话内绝不淘汰；仅在切换文档时全部回收）
  const cache = new Map();            // key -> { promise, bytes }
  const staticObjectUrls = new Map(); // asset:/artifact: key -> { promise, url }
  const blobObjectUrls = new Map();   // blob: key -> { promise, url }
  const activeBlobKeys = new Set();   // 当前文档正在使用的 blob: key
  const ephemeralUrls = new Map();    // 当前文档的 project/* servicePath -> { promise, url }
  let totalCacheBytes = 0;

  function touchMap(map, key) {
    if (!map.has(key)) return;
    const entry = map.get(key);
    map.delete(key);
    map.set(key, entry);
  }

  function revokeEntry(entry) {
    if (!entry) return;
    if (entry.url && entry.url.startsWith('blob:')) URL.revokeObjectURL(entry.url);
    else entry.promise.then(u => { if (typeof u === 'string' && u.startsWith('blob:')) URL.revokeObjectURL(u); }, () => {});
  }

  function trimByteCache() {
    while (totalCacheBytes > maxCacheBytes && cache.size > 0) {
      const oldest = cache.keys().next().value;
      if (oldest === undefined) break;
      const c = cache.get(oldest);
      totalCacheBytes = Math.max(0, totalCacheBytes - (c?.bytes || 0));
      cache.delete(oldest);
    }
  }

  function reclaimOnDocumentSwitch() {
    // 1. 清空上一文档的 project/* blob URL（绝不跨文档复用）
    for (const entry of ephemeralUrls.values()) revokeEntry(entry);
    ephemeralUrls.clear();
    // 2. 重置当前文档活跃 blob 集合，并按上限回收不再引用的旧 blob: 条目（同步清理双 Map 并 revokeObjectURL）
    activeBlobKeys.clear();
    for (const [key, entry] of [...blobObjectUrls.entries()]) {
      if (blobObjectUrls.size <= maxInactiveBlobs) break;
      if (activeBlobKeys.has(key)) continue;
      blobObjectUrls.delete(key);
      revokeEntry(entry);
      const c = cache.get(key);
      if (c) {
        totalCacheBytes = Math.max(0, totalCacheBytes - c.bytes);
        cache.delete(key);
      }
    }
  }

  // 编辑器内的地址 → 本地服务路径；不属于虚拟来源时返回 null
  function toPath(url, base) {
    let href; try { href = new URL(url, base).href; } catch { return null; }
    href = href.split('#')[0];
    if (href.startsWith(root)) return '/' + href.slice(root.length);
    if (href.startsWith(blobRoot) && /^[0-9a-f]{32}$/.test(href.slice(blobRoot.length))) return '/_blob/' + href.slice(blobRoot.length);
    return null;
  }
  const toUrl = servicePath => root + servicePath.slice(1);

  async function fetchDirect(servicePath) {
    const res = await fetchImpl(directOrigin + servicePath, { method: 'GET' });
    const bytes = new Uint8Array(await res.arrayBuffer());
    return {
      status: res.status,
      headers: { 'content-type': res.headers.get('content-type') || '' },
      bytes,
    };
  }

  async function request({ method = 'GET', path, headers = {}, body }) {
    const key = method === 'GET' ? immutableCacheKey(path, artifactHashes) : null;
    if (key && cache.has(key)) {
      touchMap(cache, key);
      if (blobObjectUrls.has(key)) touchMap(blobObjectUrls, key);
      return cache.get(key).promise;
    }
    const work = (async () => {
      if (directHttp && key) return fetchDirect(path);
      const sent = await bytesOf(body);
      const encoding = method === 'GET' && supportsGzip ? 'gzip' : undefined;
      const baseReq = {
        method,
        path,
        headers,
        ...(sent ? { body: toBase64(sent) } : {}),
        ...(encoding ? { encoding } : {}),
      };
      const first = await transport.http({ ...baseReq, offset: 0 });
      const firstPart = fromBase64(first.body);
      if (method !== 'GET' && firstPart.length < first.size) throw new Error('响应过大');
      let rawBytes;
      if (firstPart.length >= first.size || !firstPart.length) {
        rawBytes = firstPart;
      } else {
        const chunkSize = firstPart.length;
        const offsets = [];
        for (let off = chunkSize; off < first.size; off += chunkSize) offsets.push(off);
        const results = new Array(offsets.length);
        let cursor = 0;
        const worker = async () => {
          while (cursor < offsets.length) {
            const idx = cursor++;
            const res = await transport.http({ ...baseReq, offset: offsets[idx] });
            results[idx] = fromBase64(res.body);
          }
        };
        await Promise.all(Array.from({ length: Math.min(CHUNK_CONCURRENCY, offsets.length) }, worker));
        const total = firstPart.length + results.reduce((sum, p) => sum + p.length, 0);
        rawBytes = new Uint8Array(total);
        rawBytes.set(firstPart, 0);
        let at = firstPart.length;
        for (const part of results) { rawBytes.set(part, at); at += part.length; }
      }
      const bytes = first.encoding === 'gzip' ? await gunzipBytes(rawBytes) : rawBytes;
      return { status: first.status, headers: first.headers, bytes };
    })();
    if (key) {
      const entry = { promise: work, bytes: 0 };
      cache.set(key, entry);
      work.then(
        res => {
          if (cache.get(key) === entry) {
            if (res.status !== 200) {
              cache.delete(key);
              return;
            }
            entry.bytes = res.bytes.byteLength;
            totalCacheBytes += entry.bytes;
            trimByteCache();
          }
        },
        () => { if (cache.get(key) === entry) cache.delete(key); },
      );
    }
    return work;
  }

  // 静态资源 → 可用 URL：浏览器模式下不可变资源直连同源 HTTP；MCP 模式下按安全去 grant 键缓存 blob: URL
  function objectUrl(servicePath) {
    const key = immutableCacheKey(servicePath, artifactHashes);
    if (directHttp && key) {
      return Promise.resolve(directOrigin + servicePath);
    }
    if (key) {
      const targetMap = isBuildStaticKey(key) ? staticObjectUrls : blobObjectUrls;
      if (!isBuildStaticKey(key)) activeBlobKeys.add(key);
      if (targetMap.has(key)) {
        touchMap(targetMap, key);
        if (cache.has(key)) touchMap(cache, key);
        return targetMap.get(key).promise;
      }
      const work = createBlobObjectUrl(servicePath, key);
      const entry = { promise: work, url: null };
      targetMap.set(key, entry);
      work.then(
        url => {
          if (targetMap.get(key) === entry) entry.url = url;
          else if (url.startsWith('blob:')) URL.revokeObjectURL(url);
        },
        () => { if (targetMap.get(key) === entry) targetMap.delete(key); },
      );
      return work;
    }
    if (ephemeralUrls.has(servicePath)) {
      touchMap(ephemeralUrls, servicePath);
      return ephemeralUrls.get(servicePath).promise;
    }
    const work = createBlobObjectUrl(servicePath, null);
    const entry = { promise: work, url: null };
    ephemeralUrls.set(servicePath, entry);
    work.then(
      url => {
        if (ephemeralUrls.get(servicePath) === entry) entry.url = url;
        else if (url.startsWith('blob:')) URL.revokeObjectURL(url);
      },
      () => { if (ephemeralUrls.get(servicePath) === entry) ephemeralUrls.delete(servicePath); },
    );
    return work;
  }

  async function createBlobObjectUrl(servicePath, key) {
    const response = await request({ path: servicePath });
    if (response.status !== 200) throw new Error(`${servicePath} 读取失败（${response.status}）`);
    const type = response.headers['content-type'] || 'application/octet-stream';
    let data = response.bytes;
    if (type.startsWith('text/css')) {
      data = await rewriteCss(new TextDecoder().decode(data), toUrl(servicePath));
    } else if (/(?:^|[;/\s])javascript\b/i.test(type) && ASSET_PATH.test(servicePath.split('?')[0])) {
      data = await rewriteJsModule(new TextDecoder().decode(data), toUrl(servicePath));
    }
    const url = URL.createObjectURL(new Blob([data], { type }));
    if (key) {
      // blob: URL 已接管该静态资产，释放 cache 中冗余的原始字节副本避免双倍内存滞留
      const c = cache.get(key);
      if (c && c.bytes > 256 * 1024) {
        totalCacheBytes = Math.max(0, totalCacheBytes - c.bytes);
        cache.delete(key);
      }
    }
    return url;
  }

  async function rewriteJsModule(text, base) {
    const matches = [...text.matchAll(JS_STATIC_SPECIFIER)];
    if (!matches.length) return text;
    const urls = await Promise.all(matches.map(m => {
      const servicePath = toPath(m[4], base);
      return servicePath ? objectUrl(servicePath).catch(() => null) : null;
    }));
    let i = 0;
    return text.replace(JS_STATIC_SPECIFIER, (whole, sep, prefix, quote) => {
      const url = urls[i++];
      return url ? `${sep}${prefix}${quote}${url}${quote}` : whole;
    });
  }

  async function rewriteCss(text, base) {
    const found = [...text.matchAll(/url\(\s*(['"]?)([^'")]+)\1\s*\)/g)];
    const urls = await Promise.all(found.map(m => { const servicePath = toPath(m[2], base); return servicePath ? objectUrl(servicePath).catch(() => null) : null; }));
    let i = 0; return text.replace(/url\(\s*(['"]?)([^'")]+)\1\s*\)/g, whole => { const url = urls[i++]; return url ? `url("${url}")` : whole; });
  }

  // 一个元素上指向虚拟来源的引用改成 blob URL（或浏览器模式直连 URL）；iframe 改为 srcdoc
  async function rewriteElement(element, base, { scripts = false } = {}) {
    const tag = element.localName;
    if (tag === 'iframe') {
      // 解析阶段的 iframe 预先改成 srcdoc；运行中创建的由 shim 的 src setter 接管
      const servicePath = element.getAttribute('src') && toPath(element.getAttribute('src'), base);
      if (servicePath && !element.hasAttribute('srcdoc')) { element.dataset.mdnSrc = element.getAttribute('src'); element.removeAttribute('src'); element.srcdoc = await html(servicePath); }
      return;
    }
    if (tag === 'script' && !scripts) return;
    if (tag === 'style') { const text = element.textContent; if (text.includes('url(')) { const next = await rewriteCss(text, base); if (next !== text) element.textContent = next; } return; }
    for (const name of URL_ATTRS) {
      const value = element.getAttribute(name); if (!value) continue;
      const servicePath = toPath(value, base);
      if (servicePath) {
        const nextUrl = await objectUrl(servicePath).catch(() => value);
        if (nextUrl !== value) element.setAttribute(name, nextUrl);
      }
    }
    const srcset = element.getAttribute('srcset');
    if (srcset && (srcset.includes('_blob/') || srcset.includes('__mdn/'))) {
      const parts = await Promise.all(srcset.split(',').map(async item => { const [url, ...rest] = item.trim().split(/\s+/); const servicePath = toPath(url, base); return [servicePath ? await objectUrl(servicePath).catch(() => url) : url, ...rest].join(' '); }));
      element.setAttribute('srcset', parts.join(', '));
    }
    const style = element.getAttribute('style');
    if (style && style.includes('url(')) { const next = await rewriteCss(style, base); if (next !== style) element.setAttribute('style', next); }
  }

  // HTML 文本 → 可放进 srcdoc 的文本：设好 base、注入 shim、改写资源
  async function prepareHtml(text, servicePath, documentPath) {
    const doc = new DOMParser().parseFromString(text, 'text/html');
    const base = toUrl(servicePath.replace(/[^/]*$/, ''));
    doc.querySelectorAll('base').forEach(node => node.remove());
    if (documentPath) {
      const meta = doc.createElement('meta');
      meta.name = 'mdn-document-path';
      meta.content = documentPath;
      doc.head.prepend(meta);
    }
    // 画板运行时没有文件地址时直接用 blob 脚本（运行时自带的回退）
    doc.querySelector('meta[name="dc-runtime-file"]')?.remove();
    await Promise.all([...doc.querySelectorAll(SELECTOR)].map(node => rewriteElement(node, base, { scripts: true })));
    const head = `<base href="${base}"><script>window.__MDN_FRAME__=${JSON.stringify({ base, key: servicePath.split('/').slice(0, 3).join('/') }).replaceAll('<', '\\u003c')}</script><script>${shimSource}</script>`;
    return '<!doctype html>' + doc.documentElement.outerHTML.replace(/<head([^>]*)>/i, match => match + head);
  }
  async function html(servicePath, documentPath) {
    if (documentPath) reclaimOnDocumentSwitch();
    const response = await request({ path: servicePath });
    if (response.status !== 200) throw new Error(`${servicePath} 读取失败（${response.status}）`);
    return prepareHtml(new TextDecoder().decode(response.bytes), servicePath, documentPath);
  }

  // iframe 的 src 指向虚拟来源时同步接管，改为 srcdoc，不发生导航（由 shim 的 src setter 调用）。
  // 设计系统的预览 runner（artifact-type/run.html#token）照它的做法取走暂存文档，并按卡片自己的地址解析引用。
  function adoptFrame(iframe, url, base, win) {
    const servicePath = toPath(url, base);
    if (!servicePath) return false;
    iframe.dataset.mdnSrc = url;
    let work;
    if (servicePath.endsWith('/artifact-type/run.html')) {
      const token = new URL(url, base).hash.slice(1);
      let parked = null;
      for (const name of ['__dsPreviewRunner', '__designCompat']) { try { parked = win[name]?.take?.(token) || null; } catch {} if (parked) break; }
      const cardPath = parked && toPath(parked.url, base);
      work = parked && cardPath ? prepareHtml(parked.html, cardPath) : Promise.resolve('');
    } else work = html(servicePath);
    work.then(text => { iframe.srcdoc = text; }, error => { iframe.srcdoc = `<p style="font:13px system-ui;color:#999;margin:16px">${String(error.message).replace(/</g, '&lt;')}</p>`; });
    return true;
  }

  // 资源引用改成 blob URL；遍历与监听在编辑器文档自己的 shim 里进行（见 frame-shim.js）
  const rewrite = (node, base) => rewriteElement(node, base).catch(() => {});

  async function events(servicePath, after) { return transport.events({ path: servicePath, after }); }

  return {
    root,
    toPath,
    request,
    html,
    adoptFrame,
    objectUrl,
    rewrite,
    selector: SELECTOR,
    events,
    directHttp,
    reclaimOnDocumentSwitch,
    stats: () => ({
      cacheEntries: cache.size,
      staticUrlEntries: staticObjectUrls.size,
      blobUrlEntries: blobObjectUrls.size,
      objectUrlEntries: staticObjectUrls.size + blobObjectUrls.size,
      ephemeralEntries: ephemeralUrls.size,
      totalCacheBytes,
    }),
  };
}
