/** 导出时收集、改写上传文件（`_blob/` 引用）的模块。 */
import type { MissingExportAsset } from "./readme";

/** 项目内上传文件引用：`_blob/<32 位十六进制>`。 */
export const projectBlobReferencePattern =
  /(^|[^\w/.:-])(?:(?:\.{1,2}\/)+|\/)?_blob\/([0-9a-f]{32})(?![0-9a-f])/g;
/** 模拟器里的 `blob:` 地址引用。 */
export const emulatorBlobReferencePattern =
  /blob:https?:\/\/[A-Za-z0-9.:-]{1,80}\/([0-9a-f-]{36})/g;
/** 常见 MIME 对应的导出扩展名；不在表里的用 `bin`。 */
export const exportAssetExtensionsByMime: Readonly<Record<string, string>> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/gif": "gif",
  "image/webp": "webp",
  "image/svg+xml": "svg",
  "video/mp4": "mp4",
  "video/webm": "webm",
  "application/pdf": "pdf",
  "font/woff2": "woff2",
  "font/woff": "woff",
  "font/ttf": "ttf",
  "font/otf": "otf",
  "text/csv": "csv",
  "text/markdown": "md",
  "application/json": "json",
  "text/plain": "txt",
  "text/css": "css",
  "text/javascript": "js",
};
/** 空闲多久没有数据就判定下载停滞（毫秒）。 */
export const exportAssetIdleTimeoutMs = 2e4;
/** 单个上传文件下载的绝对上限（毫秒）。 */
export const exportAssetAbsoluteTimeoutMs = 12e4;
/** 同时下载的上传文件数。 */
export const exportAssetFetchConcurrency = 4;

/** 下载停滞（连续一段时间没有新数据）时抛出的错误。 */
export class ExportAssetFetchError extends Error {}

/** 下载到的上传文件：字节与 MIME。 */
export interface FetchedExportAsset {
  data: Uint8Array;
  type: string;
}

/** 导出包里收录的一个上传文件。 */
export interface ExportUploadedAssetEntry {
  name: string;
  data: Uint8Array | string;
}

/** `collectExportUploadedAssets` 的选项。 */
export interface CollectExportUploadedAssetsOptions {
  /** 是否同时收集模拟器的 `blob:` 地址。 */
  emulatorBlobUrls?: boolean;
  /** 上传文件总字节上限，默认 256 MB。 */
  maxBytes?: number;
  /** 导出包里已经占用的路径。 */
  taken?: Iterable<string>;
}

/** `collectExportUploadedAssets` 的结果。 */
export interface CollectedExportUploadedAssets {
  /** 改写引用后的文件内容，键为项目内路径。 */
  sources: Map<string, string>;
  /** 需要新增到导出包里的上传文件。 */
  entries: ExportUploadedAssetEntry[];
  /** 没能带上的上传文件。 */
  missing: MissingExportAsset[];
  /** 设计里是否引用了上传文件。 */
  mentionsUploads: boolean;
}

/** 同一个目录下的路径；没有 `/` 时返回空串。 */
export function parentDirectoryOfExportPath(input: string): string {
  return input.includes("/") ? input.slice(0, input.lastIndexOf("/")) : "";
}

/**
 * 下载一个上传文件。返回字节与 MIME；停滞超过 `timeoutMs`、整体超过绝对上限、
 * 服务器报错或返回空内容/HTML 时抛错。
 */
export async function fetchExportAsset(
  url: string,
  timeoutMs: number = exportAssetIdleTimeoutMs,
): Promise<FetchedExportAsset> {
  let controller = new AbortController(),
    stalled = false,
    onIdle: () => void = () => {
      stalled = true;
      controller.abort();
    },
    idleTimer = setTimeout(onIdle, timeoutMs),
    resetIdleTimeout = (): void => {
      clearTimeout(idleTimer);
      idleTimer = setTimeout(onIdle, timeoutMs);
    },
    absoluteTimer = setTimeout(onIdle, exportAssetAbsoluteTimeoutMs),
    response: Response,
    data: Uint8Array;
  try {
    response = await fetch(url, {
      credentials: "same-origin",
      signal: controller.signal,
    });
    resetIdleTimeout();
    if (!response.ok || response.body === null)
      data = response.ok
        ? new Uint8Array(await response.arrayBuffer())
        : new Uint8Array(0);
    else {
      let chunks: Uint8Array[] = [],
        length = 0;
      for (let reader = response.body.getReader(); ; ) {
        let read = await reader.read();
        if (read.done) break;
        resetIdleTimeout();
        chunks.push(read.value);
        length += read.value.length;
      }
      data = new Uint8Array(length);
      let offset = 0;
      for (let chunk of chunks) {
        data.set(chunk, offset);
        offset += chunk.length;
      }
    }
  } catch {
    throw stalled
      ? new ExportAssetFetchError("the download stalled")
      : new Error("the download failed");
  } finally {
    clearTimeout(idleTimer);
    clearTimeout(absoluteTimer);
  }
  if (!response.ok)
    throw new Error("the server answered " + String(response.status));
  let mimeType =
    response.headers.get("content-type")?.split(";")[0].trim().toLowerCase() ??
    "";
  if (data.length === 0 || mimeType === "text/html")
    throw new Error("the server did not return the file");
  return {
    data: data,
    type: mimeType,
  };
}

/** 按并发上限执行映射，返回与输入同序的结果。 */
export async function mapWithConcurrency<T, R>(
  items: readonly T[],
  concurrency: number,
  mapper: (item: T) => Promise<R>,
): Promise<R[]> {
  let results = new Array<R>(items.length),
    index = 0,
    worker = async (): Promise<void> => {
      for (; index < items.length; ) {
        let itemIndex = index++;
        results[itemIndex] = await mapper(items[itemIndex]);
      }
    };
  await Promise.all(
    Array.from(
      {
        length: Math.min(concurrency, items.length),
      },
      worker,
    ),
  );
  return results;
}

/** 找出一段文本里引用的上传文件：引用写法 → 文件 ID。`includeEmulatorBlobUrls` 为真时也认 `blob:` 地址。 */
export function findExportBlobReferences(
  source: string,
  includeEmulatorBlobUrls: boolean,
): Map<string, string> {
  let entries = new Map<string, string>();
  if (source.includes("_blob/"))
    for (let value of source.matchAll(projectBlobReferencePattern))
      entries.set("_blob/" + value[2], value[2]);
  if (includeEmulatorBlobUrls && source.includes("blob:"))
    for (let value of source.matchAll(emulatorBlobReferencePattern))
      entries.set(value[0], value[1]);
  return entries;
}

/**
 * 收集设计文件引用的上传文件，把它们的引用改写成 `assets/…`。
 * `files` 是项目内路径到文本内容；`sourcePath` 用于解析相对路径；`transform` 负责实际下载。
 * 返回改写后的文件、需要新增的文件、没能带上的引用与是否引用了上传文件。
 */
export async function collectExportUploadedAssets(
  files: ReadonlyMap<string, string>,
  sourcePath: string,
  transform: (url: string) => Promise<FetchedExportAsset>,
  options: CollectExportUploadedAssetsOptions = {},
): Promise<CollectedExportUploadedAssets> {
  let includeEmulatorBlobUrls = options.emulatorBlobUrls === true,
    maxBytes = options.maxBytes ?? 268435456,
    usedPaths = new Set(
      [...(options.taken ?? []), ...files.keys()].map((input: string): string =>
        input.toLowerCase(),
      ),
    ),
    entries = new Map<string, string>(),
    items: ExportUploadedAssetEntry[] = [],
    textFiles = new Map<string, string>(files),
    originalAssetBytes = new Map<string, Uint8Array>(),
    missingAssets: MissingExportAsset[] = [],
    visitedReferences = new Set<string>(),
    sizeLimitReason =
      "it would take the export past " +
      String(maxBytes >> 20) +
      " MB of uploaded files",
    stalledMessage = "not downloaded, because an earlier download stalled",
    accumulatedBytes = 0,
    downloadedBytes = 0,
    stalled = false,
    pendingSources: string[] = [...files.values()];
  for (; pendingSources.length > 0; ) {
    let references = new Map<string, string>();
    for (let source of pendingSources)
      for (let [reference, blobId] of findExportBlobReferences(
        source,
        includeEmulatorBlobUrls,
      ))
        visitedReferences.has(reference) || references.set(reference, blobId);
    pendingSources = [];
    for (let reference of references.keys()) visitedReferences.add(reference);
    let results = await mapWithConcurrency(
      [...references.keys()],
      exportAssetFetchConcurrency,
      async (input: string): Promise<FetchedExportAsset | string> => {
        if (stalled) return stalledMessage;
        if (downloadedBytes >= maxBytes) return sizeLimitReason;
        try {
          let asset = await transform(
            input.startsWith("blob:") ? input : "/" + input,
          );
          downloadedBytes += asset.data.length;
          return asset;
        } catch (error) {
          error instanceof ExportAssetFetchError && (stalled = true);
          return error instanceof Error ? error.message : String(error);
        }
      },
    );
    [...references].forEach(
      ([input, blobId]: [string, string], resultIndex: number) => {
        let result = results[resultIndex];
        if (
          typeof result == "string" ||
          accumulatedBytes + result.data.length > maxBytes
        ) {
          missingAssets.push({
            ref: input,
            why: typeof result == "string" ? result : sizeLimitReason,
            usedIn: [],
          });
          return;
        }
        accumulatedBytes += result.data.length;
        let extension = exportAssetExtensionsByMime[result.type] ?? "bin",
          assetPath = "assets/" + blobId + "." + extension;
        for (
          let count = 2;
          usedPaths.has(assetPath.toLowerCase());
          count++
        )
          assetPath = "assets/" + blobId + "-" + String(count) + "." + extension;
        usedPaths.add(assetPath.toLowerCase());
        entries.set(input, assetPath);
        if (result.type === "text/css" || result.type === "text/javascript") {
          let source = new TextDecoder().decode(result.data);
          textFiles.set(assetPath, source);
          originalAssetBytes.set(assetPath, result.data);
          pendingSources.push(source);
        } else
          items.push({
            name: assetPath,
            data: result.data,
          });
      },
    );
  }
  let defaultDirectory = parentDirectoryOfExportPath(sourcePath),
    rewrittenFiles = new Map<string, string>();
  for (let [filePath, source] of textFiles) {
    let directory = /\.css$/i.test(filePath)
        ? parentDirectoryOfExportPath(filePath)
        : defaultDirectory,
      relativePrefix =
        directory === "" ? "./" : "../".repeat(directory.split("/").length),
      rewrittenSource = source;
    rewrittenSource.includes("_blob/") &&
      (rewrittenSource = rewrittenSource.replace(
        projectBlobReferencePattern,
        (
          input: string,
          prefix: string,
          context: string,
        ): string => {
          let entry = entries.get("_blob/" + context);
          return entry === undefined ? input : prefix + relativePrefix + entry;
        },
      ));
    includeEmulatorBlobUrls &&
      rewrittenSource.includes("blob:") &&
      (rewrittenSource = rewrittenSource.replace(
        emulatorBlobReferencePattern,
        (input: string): string => {
          let entry = entries.get(input);
          return entry === undefined ? input : relativePrefix + entry;
        },
      ));
    rewrittenFiles.set(filePath, rewrittenSource);
  }
  let updatedSources = new Map<string, string>(),
    exportEntries = items;
  for (let [filePath, rewrittenSource] of rewrittenFiles)
    files.has(filePath)
      ? updatedSources.set(filePath, rewrittenSource)
      : exportEntries.push({
          name: filePath,
          data:
            rewrittenSource === textFiles.get(filePath) ? originalAssetBytes.get(filePath)! : rewrittenSource,
        });
  for (let missingAsset of missingAssets)
    missingAsset.usedIn = [...textFiles]
      .filter(
        ([, input]: [string, string]): boolean =>
          findExportBlobReferences(input, includeEmulatorBlobUrls).has(missingAsset.ref),
      )
      .map(([input]: [string, string]): string => input);
  let mentionsUploads =
    visitedReferences.size > 0 ||
    [...files.values()].some(
      (input: string): boolean => input.includes("_blob/"),
    );
  return {
    sources: updatedSources,
    entries: exportEntries,
    missing: missingAssets,
    mentionsUploads: mentionsUploads,
  };
}
