import { uiMessage } from '@minedesign/contracts/ui-messages';
import type * as React from "react";
import type * as Editor from "../contracts/editor-runtime";
import type * as Model from "../contracts";
import type * as Application from "../contracts/application";
/** Restored application module; prepare first, initialize in original order. */
import { loadReactNamespace } from "../dependencies";
import { DESIGN_SYSTEM_INLINE_LIMITS } from "../model/file-table";
import { toModuleNamespace } from "../module-helpers";

var reactBlobResource: typeof import("react");
var MAX_INLINE_ASSET_BYTES: number;
var MAX_INLINE_FONT_BYTES: number;
var MAX_INLINE_VIDEO_BYTES: number;
var FONT_FILE_EXTENSIONS: string[];
var VIDEO_FILE_EXTENSIONS: string[];
var ASSET_MIME_EXTENSIONS: Record<string, string>;
var ASSET_EXTENSION_ALIASES: Record<string, string>;
var FONT_FILE_ACCEPT: string;
var ASSET_EXTENSION_MIME_TYPES: Record<string, string>;
var MAX_BLOB_READ_BYTES: number;
var MAX_BLOB_READ_ATTEMPTS: number;
var BLOB_READ_RETRY_DELAY_MS: number;
var blobDataUrlCache: Map<string, string>;
var blobReadFailureCounts: Map<string, number>;
var reportedBlobReadFailures: Set<string>;
var blobReadPromises: Map<string, Promise<string | null>>;
var blobResourceSubscribers: Set<() => void>;
var blobResourceGeneration: number;
function assetFileExtension(
  fileName: string,
  mimeType: string,
): string | null {
  let mimeExtension =
    ASSET_MIME_EXTENSIONS[mimeType.split(";")[0]?.trim().toLowerCase() ?? ""];
  if (mimeExtension !== undefined) {
    return mimeExtension;
  }
  let value = fileName.toLowerCase().match(/\.([a-z0-9]+)$/)?.[1] ?? "";
  return ASSET_EXTENSION_ALIASES[value] ?? null;
}
function isFontFile(fileName: string, mimeType: string): boolean {
  let extension = assetFileExtension(fileName, mimeType);
  return extension !== null && FONT_FILE_EXTENSIONS.includes(extension);
}
function assetUploadDestination(
  fileName: string,
  mimeType: string,
  relativePath: string = "",
): Editor.UploadDestination {
  if (isFontFile(fileName, mimeType)) {
    return {
      to: "fonts",
    };
  }
  let parentGroups = relativePath
    .split("/")
    .slice(0, -1)
    .map((segment) => segment.trim())
    .filter((segment) => segment !== "" && segment !== "." && segment !== "..");
  if (parentGroups.length > 0) {
    return {
      to: "assets",
      group: parentGroups[0],
      subpath: parentGroups.slice(1).join("/"),
    };
  }
  return {
    to: "assets",
    group: "",
    subpath: "",
  };
}
function formatFileSize(bytes: number): string {
  if (bytes >= 1048576) {
    return (
      (bytes / 1048576)
        .toFixed(bytes >= 10485760 ? 0 : 1)
        .replace(/\.0$/, "") + " MB"
    );
  } else {
    return String(Math.ceil(bytes / 1024)) + " KB";
  }
}
function classifyAssetUpload(
  fileName: string,
  extension: string | null,
  bytes: number,
): Editor.UploadClassification {
  if (extension !== null && FONT_FILE_EXTENSIONS.includes(extension)) {
    if (bytes > MAX_INLINE_FONT_BYTES) {
      return {
        mode: "reject",
        reason:
          uiMessage("design-system.assetResources.fontsStoreUpTo") +
          formatFileSize(MAX_INLINE_FONT_BYTES) +
          " — this one is " +
          formatFileSize(bytes) +
          ". Subset it, or convert to woff2.",
      };
    }
    if (extension === "woff2") {
      return {
        mode: "original",
      };
    } else {
      return {
        mode: "original",
        warning:
          uiMessage("design-system.assetResources.storedAs") +
          extension +
          " — woff2 is preferred (smaller, same fidelity).",
      };
    }
  }
  if (extension !== null && VIDEO_FILE_EXTENSIONS.includes(extension)) {
    if (bytes <= MAX_INLINE_VIDEO_BYTES) {
      return {
        mode: "original",
      };
    } else {
      return {
        mode: "reject",
        reason:
          uiMessage("design-system.assetResources.videoStoresUpTo") +
          formatFileSize(MAX_INLINE_VIDEO_BYTES) +
          " — this one is " +
          formatFileSize(bytes) +
          ". Trim or compress it.",
      };
    }
  }
  if (bytes <= MAX_INLINE_ASSET_BYTES) {
    return {
      mode: "original",
    };
  }
  return {
    mode: "reject",
    reason:
      (extension === "svg"
        ? "SVG assets store as text up to "
        : uiMessage("design-system.assetResources.filesStoreAsGivenUp")) +
      formatFileSize(MAX_INLINE_ASSET_BYTES) +
      " — this one is " +
      formatFileSize(bytes) +
      ".",
  };
}
function bytesToFileDataUrl(mimeType: string, bytes: Uint8Array): string {
  let binaryString = "",
    chunkSize: number = 32768;
  for (let index = 0; index < bytes.length; index += chunkSize) {
    binaryString += String.fromCharCode(
      ...bytes.subarray(index, index + chunkSize),
    );
  }
  return "data:" + mimeType + ";base64," + btoa(binaryString);
}
function assetNameFromFileName(fileName: string): string {
  let name = fileName
    .replace(/\.[a-z0-9]+$/i, "")
    .replace(/[-_]+/g, " ")
    .trim();
  if (name === "") {
    return uiMessage("design-system.assetResources.untitledAsset");
  } else {
    return name;
  }
}
function cachedBlobDataUrl(url: string): string | undefined {
  return blobDataUrlCache.get(url);
}
function subscribeBlobResources(listener: () => void): () => void {
  blobResourceSubscribers.add(listener);
  return () => blobResourceSubscribers.delete(listener);
}
function notifyBlobResources(): void {
  blobResourceGeneration++;
  for (let value of blobResourceSubscribers) {
    value();
  }
}
function reportBlobReadFailure(url: string, bytes: number): void {
  if (reportedBlobReadFailures.has(url)) {
    return;
  }
  reportedBlobReadFailures.add(url);
  if (typeof console !== "undefined") {
    console.info(
      "[design-system] " +
        url +
        " is " +
        String(Math.round(bytes / 1048576)) +
        " MB — the type specimens use a fallback face above " +
        String(MAX_BLOB_READ_BYTES / 1048576) +
        " MB",
    );
  }
}
function readBlobDataUrl(
  url: string,
  mimeType: string,
  fetcher?: Editor.BlobFetcher,
  expectedBytes: number = 0,
): Promise<string | null> {
  let cached = blobDataUrlCache.get(url);
  if (cached !== undefined) {
    return Promise.resolve(cached);
  }
  if (expectedBytes > MAX_BLOB_READ_BYTES) {
    reportBlobReadFailure(url, expectedBytes);
  }
  if (
    reportedBlobReadFailures.has(url) ||
    (blobReadFailureCounts.get(url) ?? 0) >= MAX_BLOB_READ_ATTEMPTS
  ) {
    return Promise.resolve(null);
  }
  let inFlight = blobReadPromises.get(url);
  if (inFlight !== undefined) {
    return inFlight;
  }
  let fetchBlob =
    fetcher ??
    (typeof fetch === "function"
      ? (requestUrl: string) =>
          fetch(requestUrl, {
            credentials: "same-origin",
          })
      : undefined);
  if (fetchBlob === undefined) {
    blobReadFailureCounts.set(url, MAX_BLOB_READ_ATTEMPTS);
    return Promise.resolve(null);
  }
  let fetchUrl = url.startsWith("_blob/") ? "/" + url : url,
    promise = (async (): Promise<string | null> => {
      try {
        let value = await fetchBlob(fetchUrl);
        if (!value.ok) {
          throw Error(uiMessage("design-system.assetResources.notOk"));
        }
        let bytes = new Uint8Array(await value.arrayBuffer());
        if (bytes.length > MAX_BLOB_READ_BYTES) {
          reportBlobReadFailure(url, bytes.length);
          return null;
        }
        let assetMimeType =
            mimeType !== ""
              ? mimeType
              : (value.headers?.get("content-type") ?? "")
                  .split(";")[0]
                  ?.trim() || "application/octet-stream",
          dataUrl = bytesToFileDataUrl(assetMimeType, bytes);
        blobDataUrlCache.set(url, dataUrl);
        notifyBlobResources();
        return dataUrl;
      } catch {
        let value = (blobReadFailureCounts.get(url) ?? 0) + 1;
        blobReadFailureCounts.set(url, value);
        if (value < MAX_BLOB_READ_ATTEMPTS && fetcher === undefined) {
          setTimeout(
            () =>
              void readBlobDataUrl(url, mimeType, undefined, expectedBytes),
            BLOB_READ_RETRY_DELAY_MS,
          );
        }
        return null;
      } finally {
        blobReadPromises.delete(url);
      }
    })();
  blobReadPromises.set(url, promise);
  return promise;
}
function useBlobDataUrls(resources: Editor.BlobResource[]): number {
  let [value, setGeneration] = reactBlobResource.useState(blobResourceGeneration);
  reactBlobResource.useEffect(
    () => subscribeBlobResources(() => setGeneration(blobResourceGeneration)),
    [],
  );
  let resourceKey = resources.map((resource) => resource.src).join(`
`);
  reactBlobResource.useEffect((): void => {
    for (let resource of resources) {
      if (resource.src !== "" && !/^data:/i.test(resource.src)) {
        readBlobDataUrl(
          resource.src,
          resource.type,
          undefined,
          resource.bytes ?? 0,
        );
      }
    }
  }, [resourceKey, value]);
  return value;
}
export {
  ASSET_EXTENSION_ALIASES,
  ASSET_EXTENSION_MIME_TYPES,
  ASSET_MIME_EXTENSIONS,
  assetFileExtension,
  assetNameFromFileName,
  assetUploadDestination,
  BLOB_READ_RETRY_DELAY_MS,
  blobDataUrlCache,
  blobReadFailureCounts,
  blobReadPromises,
  blobResourceGeneration,
  blobResourceSubscribers,
  bytesToFileDataUrl,
  cachedBlobDataUrl,
  classifyAssetUpload,
  FONT_FILE_ACCEPT,
  FONT_FILE_EXTENSIONS,
  formatFileSize,
  isFontFile,
  MAX_BLOB_READ_ATTEMPTS,
  MAX_BLOB_READ_BYTES,
  MAX_INLINE_ASSET_BYTES,
  MAX_INLINE_FONT_BYTES,
  MAX_INLINE_VIDEO_BYTES,
  notifyBlobResources,
  reactBlobResource,
  readBlobDataUrl,
  reportBlobReadFailure,
  reportedBlobReadFailures,
  subscribeBlobResources,
  useBlobDataUrls,
  VIDEO_FILE_EXTENSIONS,
};
export function installEditorAssetResources(): () => void {
  return () => {
    reactBlobResource = toModuleNamespace(
      loadReactNamespace(),
      1,
    );
    MAX_INLINE_ASSET_BYTES =
      Math.floor((DESIGN_SYSTEM_INLINE_LIMITS.asset * 3) / 4) - 1024;
    MAX_INLINE_FONT_BYTES =
      Math.floor((DESIGN_SYSTEM_INLINE_LIMITS.font * 3) / 4) - 1024;
    MAX_INLINE_VIDEO_BYTES = MAX_INLINE_ASSET_BYTES;
    FONT_FILE_EXTENSIONS = ["woff2", "woff", "ttf", "otf"];
    VIDEO_FILE_EXTENSIONS = ["mp4", "webm", "mov"];
    ASSET_MIME_EXTENSIONS = {
      "image/png": "png",
      "image/jpeg": "jpeg",
      "image/webp": "webp",
      "image/gif": "gif",
      "image/avif": "avif",
      "image/svg+xml": "svg",
      "video/mp4": "mp4",
      "video/webm": "webm",
      "video/quicktime": "mov",
      "font/woff2": "woff2",
      "font/woff": "woff",
      "application/font-woff": "woff",
      "font/ttf": "ttf",
      "font/otf": "otf",
    };
    ASSET_EXTENSION_ALIASES = {
      png: "png",
      jpg: "jpeg",
      jpeg: "jpeg",
      webp: "webp",
      gif: "gif",
      avif: "avif",
      svg: "svg",
      mp4: "mp4",
      webm: "webm",
      mov: "mov",
      woff2: "woff2",
      woff: "woff",
      ttf: "ttf",
      otf: "otf",
    };
    FONT_FILE_ACCEPT = FONT_FILE_EXTENSIONS.map(
      (extension): string => "." + extension,
    ).join(",");
    ASSET_EXTENSION_MIME_TYPES = {
      png: "image/png",
      jpeg: "image/jpeg",
      webp: "image/webp",
      gif: "image/gif",
      avif: "image/avif",
      svg: "image/svg+xml",
      mp4: "video/mp4",
      webm: "video/webm",
      mov: "video/quicktime",
      woff2: "font/woff2",
      woff: "font/woff",
      ttf: "font/ttf",
      otf: "font/otf",
    };
    MAX_BLOB_READ_BYTES = 4194304;
    MAX_BLOB_READ_ATTEMPTS = 2;
    BLOB_READ_RETRY_DELAY_MS = 5000;
    blobDataUrlCache = new Map();
    blobReadFailureCounts = new Map();
    reportedBlobReadFailures = new Set();
    blobReadPromises = new Map();
    blobResourceSubscribers = new Set();
    blobResourceGeneration = 0;
  };
}
