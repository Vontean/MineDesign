import { gzip } from 'node:zlib';
import { promisify } from 'node:util';

const gzipAsync = promisify(gzip);

const PROXY_PATH = /^\/(?:(?:design|design-system)\/[A-Za-z0-9_-]+\/|_blob\/[0-9a-f]{32}$)/;
// 仅对带 Vite 内容哈希文件名的 assets/* 做预压缩缓存，不按路径缓存非哈希的 artifact-type/*（防止等长重建返回过期内容）
const IMMUTABLE_STATIC = /^\/(?:design|design-system)\/[^/]+\/assets\//;
const COMPRESSIBLE_TYPE = /^(?:text\/|application\/(?:json|javascript|xml)|image\/svg\+xml)/;
const CHUNK = 4 * 1024 * 1024;
const MIN_GZIP_BYTES = 1024;
const MAX_GZIP_CACHE = 32;
const CHUNK_CACHE_TTL_MS = 15_000;
const MAX_CHUNK_CACHE = 4;

// 传输代理只处理已授权的编辑器路径，不处理作品领域规则。
export function createEditorRelay(origin, { dispatch } = {}) {
  // 静态资产预压缩缓存（按去 grant 的 kind/subpath 缓存，避免重复 gzip）
  const gzipCache = new Map();
  // 大文件分块短周期缓存（避免并发拉取后续分块时重复全量读盘）
  const chunkCache = new Map();

  function putLru(map, key, value, max) {
    if (map.has(key)) map.delete(key);
    map.set(key, value);
    while (map.size > max) {
      const oldest = map.keys().next().value;
      if (oldest === undefined) break;
      map.delete(oldest);
    }
  }

  function getCachedChunk(key) {
    const entry = chunkCache.get(key);
    if (!entry) return null;
    if (Date.now() > entry.expiresAt) {
      chunkCache.delete(key);
      return null;
    }
    return entry;
  }

  async function fetchUpstream(method, target, send, body) {
    if (dispatch) {
      const host = new URL(origin()).host;
      const result = await dispatch({
        method,
        url: target,
        headers: { host, ...send },
        ...(method === 'POST' && body !== undefined ? { body: Buffer.from(body, 'base64') } : {}),
      });
      if (result) {
        return {
          status: result.status,
          contentType: result.headers['content-type'] || '',
          bytes: result.body,
        };
      }
      return { status: 404, contentType: '', bytes: Buffer.alloc(0) };
    }
    const response = await fetch(origin() + target, {
      method,
      headers: send,
      ...(method === 'POST' && body !== undefined ? { body: Buffer.from(body, 'base64') } : {}),
    });
    return {
      status: response.status,
      contentType: response.headers.get('content-type') || '',
      bytes: Buffer.from(await response.arrayBuffer()),
    };
  }

  async function proxy({ method = 'GET', path: target, headers = {}, body, offset = 0, encoding }) {
    if (typeof target !== 'string' || !PROXY_PATH.test(target) || target.includes('..')) throw new Error('不允许代理的路径');
    if (!['GET', 'HEAD', 'POST'].includes(method)) throw new Error('不允许的请求方法');
    const wantGzip = encoding === 'gzip' && method === 'GET';
    const chunkKey = method === 'GET' ? `${target}:${wantGzip ? 'gzip' : 'raw'}` : null;

    if (chunkKey && offset > 0) {
      const cached = getCachedChunk(chunkKey);
      if (cached) {
        const part = cached.payload.subarray(offset, offset + CHUNK);
        return {
          status: cached.status,
          headers: { 'content-type': cached.contentType },
          size: cached.payload.length,
          offset,
          body: part.toString('base64'),
          ...(cached.appliedEncoding ? { encoding: cached.appliedEncoding } : {}),
        };
      }
    }

    // x-minedesign-client：编辑器页面 id，服务据此把保存推给同一作品的其他页面
    const send = {};
    for (const name of ['content-type', 'accept', 'x-minedesign-client']) {
      if (typeof headers[name] === 'string') send[name] = headers[name];
    }
    if (method === 'POST') send.origin = origin();

    const upstream = await fetchUpstream(method, target, send, body);
    let payload = upstream.bytes;
    let appliedEncoding;

    if (wantGzip && upstream.status === 200 && payload.length > MIN_GZIP_BYTES && COMPRESSIBLE_TYPE.test(upstream.contentType)) {
      const staticKey = IMMUTABLE_STATIC.test(target)
        ? target.replace(/^\/(design|design-system)\/[^/]+\//, '$1/')
        : null;
      if (staticKey && gzipCache.has(staticKey)) {
        const cached = gzipCache.get(staticKey);
        if (cached.rawLength === payload.length) {
          payload = cached.gz;
          appliedEncoding = 'gzip';
        }
      }
      if (!appliedEncoding) {
        const gz = await gzipAsync(payload, { level: 6 });
        if (gz.length < payload.length) {
          if (staticKey) putLru(gzipCache, staticKey, { rawLength: payload.length, gz }, MAX_GZIP_CACHE);
          payload = gz;
          appliedEncoding = 'gzip';
        }
      }
    }

    if (chunkKey && payload.length > CHUNK) {
      putLru(
        chunkCache,
        chunkKey,
        { status: upstream.status, contentType: upstream.contentType, payload, appliedEncoding, expiresAt: Date.now() + CHUNK_CACHE_TTL_MS },
        MAX_CHUNK_CACHE,
      );
    }

    const part = payload.subarray(offset, offset + CHUNK);
    return {
      status: upstream.status,
      headers: { 'content-type': upstream.contentType },
      size: payload.length,
      offset,
      body: part.toString('base64'),
      ...(appliedEncoding ? { encoding: appliedEncoding } : {}),
    };
  }

  // 订阅原有 SSE（__deck/events），供插件页长轮询；无人轮询一分钟后关闭
  const feeds = new Map();

  function feed(target) {
    let entry = feeds.get(target);
    if (entry) {
      entry.seen = Date.now();
      return entry;
    }
    entry = { events: [], seq: 0, waiters: new Set(), seen: Date.now(), abort: new AbortController() };
    feeds.set(target, entry);
    const close = () => {
      entry.abort.abort();
      feeds.delete(target);
      clearInterval(timer);
      for (const wake of entry.waiters) wake();
    };
    const timer = setInterval(() => {
      if (Date.now() - entry.seen > 60000) close();
    }, 10000);
    timer.unref?.();
    (async () => {
      const response = await fetch(origin() + target, { signal: entry.abort.signal });
      let buffer = '';
      const decoder = new TextDecoder();
      for await (const chunk of response.body) {
        buffer += decoder.decode(chunk, { stream: true });
        let end;
        while ((end = buffer.indexOf('\n\n')) >= 0) {
          const frame = buffer.slice(0, end);
          buffer = buffer.slice(end + 2);
          const type = /^event: (.*)$/m.exec(frame)?.[1];
          const data = /^data: (.*)$/m.exec(frame)?.[1];
          if (type && data !== undefined) {
            entry.events.push({ seq: ++entry.seq, type, data });
            entry.events.splice(0, entry.events.length - 50);
            for (const wake of entry.waiters) wake();
          }
        }
      }
    })().catch(() => {}).finally(close);
    return entry;
  }

  async function events({ path: target, after = 0, waitMs = 15000 }) {
    // 每个编辑器页面带自己的 ?client=，各自一条上游连接，不收自己保存的回声
    if (typeof target !== 'string'
      || !/^\/(?:design|design-system)\/[A-Za-z0-9_-]+\/__deck\/events(?:\?client=[A-Za-z0-9-]{1,64})?$/.test(target)) {
      throw new Error('不允许订阅的路径');
    }
    const entry = feed(target);
    if (after < 0) return { events: [], cursor: entry.seq };
    if (after > entry.seq) after = 0;
    const pending = () => entry.events.filter(event => event.seq > after);
    if (!pending().length && feeds.has(target)) {
      await new Promise(resolve => {
        const done = () => {
          clearTimeout(timer);
          entry.waiters.delete(done);
          resolve();
        };
        const timer = setTimeout(done, Math.min(waitMs, 25000));
        entry.waiters.add(done);
      });
    }
    return { events: pending(), cursor: entry.seq };
  }
  return {
    proxy,
    events,
    close() {
      for (const entry of feeds.values()) entry.abort.abort();
      gzipCache.clear();
      chunkCache.clear();
    },
  };
}
