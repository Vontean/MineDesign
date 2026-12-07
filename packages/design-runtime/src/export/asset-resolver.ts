import { SupportJsValue } from "../editor/html/dc-document";
import { exportBabelStandaloneUrl } from "../preview/babel-standalone";
import { exportReactDomUmdUrl, exportReactUmdUrl, redactProjectServeAccessToken } from "./standalone-html";
import { getBabelFileUrl } from "../preview/runtime-loading";
import type { ExportAsset, ExportAssetResolver } from "../contracts/fonts";

/** 导出的运行时库：React、ReactDOM 的 UMD 源码，以及设计运行时脚本。 */
export interface ExportLibraries {
  reactUmd: string;
  reactDomUmd: string;
  supportJs: string;
}

/** 解析器的选项：外部请求的替身、超时（默认 15 秒）与取消信号。 */
export interface ExportAssetResolverOptions {
  fetchExternal?: (url: string, init: RequestInit) => Promise<Response>;
  externalTimeoutMs?: number;
  signal?: AbortSignal;
}

export const exportUuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
export const exportUrlSchemePattern = /^[a-z][a-z0-9+.-]*:/i;
export const exportAssetTextEncoder = new TextEncoder();
/** 常见扩展名对应的 MIME；不在表里的按 `application/octet-stream` 处理。 */
export const exportMimeByExtension: Readonly<Record<string, string>> = {
  html: "text/html",
  htm: "text/html",
  css: "text/css",
  js: "text/javascript",
  mjs: "text/javascript",
  jsx: "text/jsx",
  tsx: "text/tsx",
  json: "application/json",
  svg: "image/svg+xml",
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  gif: "image/gif",
  webp: "image/webp",
  avif: "image/avif",
  bmp: "image/bmp",
  ico: "image/x-icon",
  woff: "font/woff",
  woff2: "font/woff2",
  ttf: "font/ttf",
  otf: "font/otf",
  mp4: "video/mp4",
  webm: "video/webm",
  mp3: "audio/mpeg",
  wav: "audio/wav",
  ogg: "audio/ogg",
  txt: "text/plain",
  md: "text/markdown",
};
/** 源码是否是设计运行时脚本（导出时要换成内置的运行时）。 */
export function isDesignRuntimeSource(source: string): boolean {
  return (
    source.startsWith("// GENERATED from dc-runtime/") ||
    source.includes("__dcUpdate")
  );
}
/** 按扩展名取 MIME；扩展名未知时为 `application/octet-stream`。 */
export function exportMimeForPath(path: string): string {
  let value = path.split("/").pop() ?? path,
    extensionIndex = value.lastIndexOf("."),
    extension = extensionIndex < 0 ? "" : value.slice(extensionIndex + 1).toLowerCase();
  return exportMimeByExtension[extension] ?? "application/octet-stream";
}
/**
 * 把页面里引用的本地路径规整成项目内的相对路径：去掉查询与锚点、`/appifact/` 前缀、`.` 与 `..` 段。
 * 外部地址（带协议或 `//` 开头）、含路径分隔符的编码段、或空路径返回 `null`。
 */
export function normalizeLocalExportPath(path: string): string | null {
  if (path.startsWith("//") || exportUrlSchemePattern.test(path)) return null;
  let value = path.split("#")[0].split("?")[0];
  value.startsWith("/appifact/") && (value = value.slice(10));
  let items: string[] = [];
  for (let pathSegment of value.split("/")) {
    let decodedSegment = pathSegment;
    try {
      decodedSegment = decodeURIComponent(pathSegment);
    } catch {}
    if (decodedSegment.includes("/") || decodedSegment.includes("\\")) return null;
    decodedSegment === "" ||
      decodedSegment === "." ||
      (decodedSegment === ".." ? items.pop() : items.push(decodedSegment));
  }
  if (items.length === 0) return null;
  let normalizedPath = items.join("/");
  return exportUrlSchemePattern.test(normalizedPath) ? null : normalizedPath;
}
/**
 * 创建导出时取资源的解析器：返回资源字节与 MIME，取不到返回 `null`（本地资源缺失会告警，`optional` 请求除外）。
 * 来源依次为：项目内 UUID（不处理，返回 `null`）、内置 React 库、编辑器自带的 Babel、https 外部地址（超时、不带凭据）、
 * 项目文件（`files`）；设计运行时脚本一律换成 `libraries.supportJs`。非 https 的外部地址不请求。
 */
export function createExportAssetResolver(
  files: (path: string) => Promise<ExportAsset | null>,
  libraries: ExportLibraries,
  resolverOptions: ExportAssetResolverOptions = {},
): ExportAssetResolver {
  let entries = new Map<string, string>([
      [exportReactUmdUrl, libraries.reactUmd],
      [exportReactDomUmdUrl, libraries.reactDomUmd],
    ]),
    value =
      resolverOptions.fetchExternal ??
      ((url: string, requestOptions: RequestInit): Promise<Response> => fetch(url, requestOptions)),
    externalTimeoutMs = resolverOptions.externalTimeoutMs ?? 15e3;
  return async (assetUrl, requestOptions) => {
    if (exportUuidPattern.test(assetUrl)) return null;
    let entry = entries.get(assetUrl);
    if (entry !== undefined)
      return {
        data: exportAssetTextEncoder.encode(entry),
        mime: "text/javascript",
      };
    // MineDesign: Babel (embedded only for a JSX x-import) comes from the editor's own copy, the same bytes as the CDN
    // file; the CSP blocks the CDN (getBabelFileUrl, docs/design/canvas §8.3).
    let babelFile = assetUrl === exportBabelStandaloneUrl ? getBabelFileUrl() : undefined;
    if (babelFile)
      try {
        let response = await fetch(babelFile, { signal: resolverOptions.signal });
        return response.ok
          ? {
              data: new Uint8Array(await response.arrayBuffer()),
              mime: "text/javascript",
            }
          : null;
      } catch {
        return null;
      }
    if (/^(https?:)?\/\//i.test(assetUrl)) {
      let secureUrl = assetUrl.startsWith("//") ? "https:" + assetUrl : assetUrl;
      if (!/^https:/i.test(secureUrl)) {
        console.warn(
          "[design/export] not fetching insecure URL: " +
            redactProjectServeAccessToken(assetUrl),
        );
        return null;
      }
      if (resolverOptions.signal?.aborted) return null;
      let controller = new AbortController(),
        timeoutId = setTimeout(() => controller.abort(), externalTimeoutMs),
        callback = (): void => controller.abort();
      resolverOptions.signal?.addEventListener("abort", callback);
      try {
        let response = await value(secureUrl, {
          signal: controller.signal,
          credentials: "omit",
          referrerPolicy: "no-referrer",
          redirect: "follow",
        });
        if (!response.ok) return null;
        let mimeType =
          response.headers
            .get("content-type")
            ?.split(";")[0]
            .trim()
            .toLowerCase() || "application/octet-stream";
        return {
          data: new Uint8Array(await response.arrayBuffer()),
          mime: mimeType,
        };
      } catch {
        return null;
      } finally {
        clearTimeout(timeoutId);
        resolverOptions.signal?.removeEventListener("abort", callback);
      }
    }
    let localPath = normalizeLocalExportPath(assetUrl);
    if (localPath === null) return null;
    let asset = await files(localPath);
    return localPath.split("/").pop() === SupportJsValue &&
      (asset === null ||
        isDesignRuntimeSource(new TextDecoder().decode(asset.data)))
      ? {
          data: exportAssetTextEncoder.encode(libraries.supportJs),
          mime: "text/javascript",
        }
      : (asset === null &&
          !requestOptions?.optional &&
          console.warn(
            "[design/export] unresolved: " +
              redactProjectServeAccessToken(assetUrl),
          ),
        asset);
  };
}
