/** 预览文档的运行时装载：选择运行时脚本地址（文件或 Blob）、探测 Blob 脚本可用性，并提供注入预览的各段脚本。 */
import { interactivePreviewSelector } from "./interactive-selector";
import { injected_$7t, injected_K7t, injected_q7t, injected_X7t, injected_Y7t, injected_Z7t } from "../dependencies";
import { TypographyFontCatalogFromEntriesValue } from "../fonts/font-catalog";
import { parseGoogleFontsRequest } from "../fonts/google-fonts";

/** 预览运行时的三段脚本，以及已经为它们准备好的加载地址。 */
export interface RuntimeAssets {
  reactUmd: string;
  reactDomUmd: string;
  supportJs: string;
  urls?: { file?: string; blob?: string };
}

/** 宿主页 meta 里记录运行时文件地址的名字。 */
export const DcRuntimeFileKey = "dc-runtime-file";

/** Blob 脚本能否在预览 iframe 里执行：null 表示尚未探测。 */
let blobScriptSupport: boolean | null = null;
/** 运行时文件地址、Blob 地址被预览拒绝加载后不再使用。 */
let runtimeFileUrlBlocked = false;
let runtimeBlobUrlBlocked = false;

export const escapeInlineScript = (script: string): string =>
  script.replace(/<\/(script)/gi, "<\\/$1").replace(/<\!--/g, "<!-\\x2D");

/** 把脚本包进 script 标签，转义其中会提前结束标签或开始注释的片段。 */
export const inlineScriptHtml = (script: string): string => `<script>${escapeInlineScript(script)}<\/script>`;

export const previewGuardRuntimeScript = injected_K7t.replace(
  '"__ARROW_OWNER__"',
  JSON.stringify(interactivePreviewSelector),
);
export const previewBlobBridgeRuntimeScript = injected_$7t;
export const previewAssetLoaderRuntimeScript = injected_q7t;
export const previewEvaluationRuntimeScript = injected_X7t;
export const previewResizeRuntimeScript = injected_Y7t;
export const previewViewportRuntimeScript = injected_Z7t;

export const previewDocumentRuntimeScript = String.raw`
(function () {
  var files = window.__dcFiles || {};
  var blobs = window.__dcPartBlobs || {}, urls = window.__dcPartUrls || {}; /* two-phase boot: a part keeps the page's URL (shared), else its Blob */
  var imports = {}, has = Object.prototype.hasOwnProperty;
  var n = 0;
  for (var k in files) {
    if (!has.call(files, k) || !/\.m?js$/i.test(k) || /(^|\/)support\.js$/.test(k)) continue;
    var url;
    if (has.call(urls, k)) url = urls[k];
    else { try { url = URL.createObjectURL(blobs[k] instanceof Blob ? blobs[k] : new Blob([String(files[k])], { type: 'text/javascript' })); } catch (e) { continue; } }
    imports['/appifact/' + k.split('/').map(encodeURIComponent).join('/')] = url;
    imports[k] = url;
    n += 1;
  }
  if (n === 0) return;
  var s = document.createElement('script');
  s.type = 'importmap';
  s.textContent = JSON.stringify({ imports: imports });
  (document.head || document.documentElement).appendChild(s);
})();
`;

const fontVariantLoaderSource = String.raw`
(function (variants) {
  var seen = Object.create(null);
  var add = function (href) {
    variants(href).forEach(function (v) {
      if (seen[v]) return;
      seen[v] = 1;
      var l = document.createElement('link');
      l.rel = 'stylesheet';
      l.href = v;
      l.setAttribute('data-font-variant', '');
      l.onerror = function () { l.remove(); };
      document.head.appendChild(l);
    });
  };
  /* a complete statement only: url(...) closed, or a whole quoted string - a helmet <style> streams in mid-URL */
  var IMPORT = /@import\s+(?:url\(\s*(?:"([^"]*)"|'([^']*)'|([^"')\s]+))\s*\)|"([^"]*)"|'([^']*)')/g;
  var scan = function (n) {
    if (n.tagName === 'LINK' && !n.hasAttribute('data-font-variant') && /\bstylesheet\b/i.test(n.rel)) { seen[n.href] = 1; add(n.href); }
    else if (n.tagName === 'STYLE') { var css = (n.textContent || '').replace(/\/\*[\s\S]*?\*\//g, ''), m; while ((m = IMPORT.exec(css))) add((m[1] || m[2] || m[3] || m[4] || m[5] || '').trim()); }
  };
  var rescan = function () { Array.prototype.forEach.call(document.head.children, scan); };
  /* head children as they arrive, and a mounted <style> whose text is replaced in place (the helmet runtime streams it) */
  new MutationObserver(function (rs) { rs.forEach(function (r) { var t = r.target.nodeType === 3 ? r.target.parentNode : r.target; if (t && t.tagName === 'STYLE') scan(t); else if (t === document.head) r.addedNodes.forEach(scan); }); }).observe(document.head, { childList: true, subtree: true, characterData: true });
  document.addEventListener('DOMContentLoaded', rescan);
  rescan();
})`;
let fontVariantLoaderScriptCache: string | undefined;

/**
 * 预览里补载字体变体的脚本。字体目录在应用启动时才就绪，所以首次使用时生成并缓存。
 */
export function fontVariantLoaderScript(): string {
  return (fontVariantLoaderScriptCache ??=
    fontVariantLoaderSource +
    "(function (h) { return (" +
    parseGoogleFontsRequest.toString() +
    ")(h, " +
    JSON.stringify(TypographyFontCatalogFromEntriesValue) +
    "); });");
}

/** 把运行时三段脚本按顺序拼成一个可作 Blob 的片段列表。 */
export function combinePreviewRuntime(runtimeAssets: RuntimeAssets): string[] {
  return [runtimeAssets.reactUmd, "\n;\n", runtimeAssets.reactDomUmd, "\n;\n", runtimeAssets.supportJs];
}

/** 当前环境是否能创建 Blob URL（有 Blob、URL.createObjectURL 且页面 origin 不是 opaque）。 */
export function canCreateBlobUrls(): boolean {
  return (
    typeof Blob !== "undefined" &&
    typeof URL !== "undefined" &&
    typeof URL.createObjectURL == "function" &&
    globalThis.origin !== undefined &&
    globalThis.origin !== "null"
  );
}

/** 预览是否应使用 Blob 脚本：环境支持、探测通过且 Blob 地址没被拒绝过。 */
export function supportsBlobScripts(): boolean {
  return canCreateBlobUrls() && blobScriptSupport === true && !runtimeBlobUrlBlocked;
}

/**
 * 在隐藏 iframe 里试跑一个 Blob 脚本，探测 Blob 脚本能否执行；结果缓存，之后直接返回。
 * 环境不支持 Blob URL 时返回 false；超时（默认 1.5 秒）也按不支持处理。
 */
export function probeBlobScriptSupport(timeoutMs: number = 1500): Promise<boolean> {
  return blobScriptSupport !== null
    ? Promise.resolve(blobScriptSupport)
    : !canCreateBlobUrls() || typeof document === "undefined"
      ? Promise.resolve((blobScriptSupport = false))
      : new Promise<boolean>((resolve) => {
          const probeUrl = URL.createObjectURL(
            new Blob(['parent.postMessage({ __dcBlobProbe: 1 }, "*")'], { type: "text/javascript" }),
          );
          const probeFrame = document.createElement("iframe");
          const finishProbe = (isSupported: boolean): void => {
            blobScriptSupport === null &&
              ((blobScriptSupport = isSupported),
              window.removeEventListener("message", handleProbeMessage),
              probeFrame.remove(),
              URL.revokeObjectURL(probeUrl),
              resolve(isSupported));
          };
          const handleProbeMessage = (event: MessageEvent): void => {
            !probeFrame.contentWindow ||
              event.source !== probeFrame.contentWindow ||
              typeof event.data != "object" ||
              event.data === null ||
              !("__dcBlobProbe" in event.data) ||
              finishProbe(event.data.__dcBlobProbe === 1);
          };
          window.addEventListener("message", handleProbeMessage);
          setTimeout(() => finishProbe(false), timeoutMs);
          probeFrame.setAttribute("sandbox", "allow-scripts allow-same-origin");
          probeFrame.setAttribute("aria-hidden", "true");
          probeFrame.style.cssText = "position:absolute;width:0;height:0;border:0;visibility:hidden";
          probeFrame.srcdoc =
            '<!doctype html><script src="' +
            probeUrl +
            '"><\/script><script>parent.postMessage({ __dcBlobProbe: 0 }, "*")<\/script>';
          document.body.appendChild(probeFrame);
        });
}

/** 预览报告运行时地址加载失败后，记住该地址类型不可用；之后 selectRuntimeUrl 会换用另一种。 */
export function markRuntimeUrlBlocked(runtimeUrl: unknown): void {
  typeof runtimeUrl == "string" && !runtimeUrl.startsWith("blob:")
    ? (runtimeFileUrlBlocked = true)
    : (runtimeBlobUrlBlocked = true);
}

/** 选一个运行时脚本地址：优先文件地址，其次 Blob 地址；Blob 地址被拒绝后一律不可用（返回 undefined，改为内联）。 */
export function selectRuntimeUrl(runtimeAssets: RuntimeAssets): string | undefined {
  if (!runtimeBlobUrlBlocked)
    return (runtimeFileUrlBlocked ? undefined : runtimeAssets.urls?.file) ?? runtimeAssets.urls?.blob;
}

function readMetaPathname(metaName: string): string | undefined {
  if (typeof document === "undefined") return;
  const metaContent = document.querySelector('meta[name="' + metaName + '"]')?.getAttribute("content");
  if (metaContent)
    try {
      return new URL(metaContent, document.baseURI).pathname;
    } catch {
      return;
    }
}

/** 宿主页声明的运行时文件路径；没有声明或地址非法时为 undefined。 */
export function getRuntimeFileUrl(): string | undefined {
  return readMetaPathname(DcRuntimeFileKey);
}

/**
 * MineDesign: where the editor serves Babel standalone (`dc-babel-file`, beside dc-runtime.js). The artboard runtime loads it
 * only for a JSX x-import, from the CDN URL unless `window.__resources` maps it; the CSP blocks the CDN, so the preview
 * maps it here and the HTML export embeds this file (docs/design/canvas §3).
 */
export function getBabelFileUrl(): string | undefined {
  return readMetaPathname("dc-babel-file");
}

/**
 * 为预览运行时准备加载地址：已有地址的原样返回；否则补上文件地址与（支持时）Blob 地址。
 * 既没有文件地址、又不能用 Blob 时原样返回，预览会把脚本内联。
 */
export function preparePreviewRuntime(
  runtimeAssets: RuntimeAssets,
  useBlob: boolean = supportsBlobScripts(),
  runtimeFileUrl: string | undefined = getRuntimeFileUrl(),
): RuntimeAssets {
  if (runtimeAssets.urls || (runtimeFileUrl === undefined && !useBlob)) return runtimeAssets;
  const blobUrl = useBlob
    ? URL.createObjectURL(new Blob(combinePreviewRuntime(runtimeAssets), { type: "text/javascript" }))
    : undefined;
  return { ...runtimeAssets, urls: { file: runtimeFileUrl, blob: blobUrl } };
}
