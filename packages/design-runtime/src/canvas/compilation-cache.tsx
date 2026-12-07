/** 画板预览的编译缓存：已编译文档的 LRU、项目文件名与页面文件的缓存，以及“最近有编辑”的记录。 */
import { getDesignSystemFiles, getDesignSystemFileUrl } from "../design-system/published-files";
import { isDcHtmlPath, type AddressedArtboardPlan } from "../preview/addressed-artboards";
import type { ProjectFiles } from "../preview/asset-rewriting";
import { defaultPartMinLength } from "../preview/build-document";
import { isStandaloneStylesheet } from "../preview/css-rewriting";

/** 一次画板预览编译的结果；输入（文件、选项）不变时可复用。 */
export interface ArtboardCompilation {
  /** 编译时项目的全部文件名（排序后拼接） */
  names: string;
  /** 编译选项的缓存键 */
  opts: string;
  /** 画板依赖的文件及其内容 */
  closure: ProjectFiles;
  doc: string;
  parts: Record<string, string>;
  sheetUrls: Record<string, string>;
  byAddress: Record<string, string>;
  rootSheets: Set<string>;
  /** 按已发布地址预览时的页面信息 */
  at?: AddressedArtboardPlan;
}

const maxArtboardCompileCacheEntries = 64;
const artboardCompileCache = new Map<string, ArtboardCompilation>();
let pageFilesCache: { all: ProjectFiles; pages: ProjectFiles } | null = null;
let projectFileNamesCache: { files: ProjectFiles; key: string } | null = null;

/** 最近一次设计编辑的时间（performance.now 刻度）；从未编辑为 -Infinity。 */
let lastDesignEditAt = -1 / 0;
/** 编辑后这么久内算“刚编辑过”（毫秒）。 */
const designEditQuietPeriodMs = 3e3;
const navigationProbeAttempts = 3;
const navigationProbeAttemptsAfterEdit = 6;

/** 两个导入标签名是否等价：dc-import 与 x-import 互通。 */
export const equivalentDesignImportTags = (tagName: string, otherTagName: string): boolean =>
  tagName === otherTagName ||
  ((otherTagName === "dc-import" || otherTagName === "x-import") &&
    (tagName === "x-import" || tagName === "dc-import"));

/** 文件表里的画板页面文件（`.dc.html`）；同一份文件表的结果会复用。 */
export function selectPageFiles(files: ProjectFiles): ProjectFiles {
  pageFilesCache?.all !== files &&
    (pageFilesCache = {
      all: files,
      pages: Object.fromEntries(Object.entries(files).filter(([filePath]) => isDcHtmlPath(filePath))),
    });
  return pageFilesCache!.pages;
}

/**
 * 判断大样式表能否直接引用同源地址：返回按文件路径取地址的函数。
 * 只有设计系统自带、且是独立样式表的文件有地址；页面 origin 不确定（opaque）时返回 undefined。
 */
export function createProjectAssetReadinessProbe(
  files: ProjectFiles,
): ((filePath: string) => string | undefined) | undefined {
  const origin = globalThis.origin;
  if (origin === undefined || origin === "null" || typeof location === "undefined") return;
  const designSystemFiles = getDesignSystemFiles();
  return (filePath) => {
    if (files[filePath] !== designSystemFiles[filePath] || !isStandaloneStylesheet(filePath, files, designSystemFiles))
      return;
    const designSystemUrl = getDesignSystemFileUrl(filePath);
    if (designSystemUrl !== undefined)
      try {
        return new URL(designSystemUrl).origin === location.origin ? designSystemUrl : undefined;
      } catch {
        return;
      }
  };
}

/**
 * 取画板的缓存编译；文件内容、文件名集合或编译选项任何一项变了都视为未命中返回 null。
 * 命中时顺便把它标为最近使用。
 */
export function getCachedArtboardCompilation(
  file: string,
  files: ProjectFiles,
  compileOptions: string,
): ArtboardCompilation | null {
  const entry = artboardCompileCache.get(file);
  if (entry === undefined || entry.opts !== compileOptions) return null;
  for (const fileName in entry.closure) if (files[fileName] !== entry.closure[fileName]) return null;
  return entry.names !== projectFileNamesKey(files)
    ? null
    : (artboardCompileCache.delete(file), artboardCompileCache.set(file, entry), entry);
}

/** 缓存画板的编译结果；超过 64 条时淘汰最久未使用的。 */
export function cacheArtboardCompilation(file: string, compilation: ArtboardCompilation): void {
  artboardCompileCache.delete(file);
  artboardCompileCache.set(file, compilation);
  while (artboardCompileCache.size > maxArtboardCompileCacheEntries)
    artboardCompileCache.delete(artboardCompileCache.keys().next().value!);
}

/** 项目文件名集合的键（排序后换行拼接）；同一份文件表只算一次。 */
export function projectFileNamesKey(files: ProjectFiles): string {
  if (projectFileNamesCache?.files === files) return projectFileNamesCache.key;
  const fileNamesKey = Object.keys(files).sort().join("\n");
  projectFileNamesCache = { files, key: fileNamesKey };
  return fileNamesKey;
}

/** 预览分片阈值：调试时可用全局 `__designPartMin`（非负数）覆盖默认值。 */
export function effectiveDesignPartMinScale(): number {
  const override = (globalThis as { __designPartMin?: unknown }).__designPartMin;
  return typeof override == "number" && override >= 0 ? override : defaultPartMinLength;
}

/** 记下设计刚被编辑；之后一小段时间内预览导航探测会多试几次。 */
export function recordDesignEditActivity(): void {
  lastDesignEditAt = performance.now();
}

/** 预览疑似自行导航时，探测其运行时是否仍在应答的尝试次数；刚编辑过时放宽。 */
export function navigationProbeAttemptCount(): number {
  return performance.now() - lastDesignEditAt < designEditQuietPeriodMs
    ? navigationProbeAttemptsAfterEdit
    : navigationProbeAttempts;
}
