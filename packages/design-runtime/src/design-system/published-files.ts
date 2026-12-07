/** Restored application module; prepare first, initialize in original order. */
import type {
  PublishedFileChange,
  PublishedFileEntry,
  PublishedFileInfo,
  PublishedFileInput,
  PublishedVersionResult,
} from "../contracts/design-system";
import { PlatformFileContentWebpAvifPattern, ProjectValue } from "../platform/file-content";
import { sha256Fallback } from "../platform/sha256";

var DesignSystemPublishedFilesFromEntriesValue: Record<string, string>;
var DesignSystemPublishedFilesCache: Map<string, string>;
var DesignSystemPublishedFilesAlias: string;
var DesignSystemPublishedFilesSubscribers: Set<() => void>;
var DesignSystemPublishedFilesPattern: RegExp;
var DesignSystemPublishedFilesItems: Array<[RegExp, RegExp]>;
var DesignSystemPublishedFilesResolvedValue: Map<string, PublishedFileInfo> | undefined;
var DesignSystemPublishedFilesConstant: number;
var publishedFileEntryByPath: Map<string, PublishedFileEntry>;
var invalidatedNamespaces: Set<string>;
var publishedFilePaths: Set<string> | undefined;
var invalidatedRoots: Set<string>;
var getPublishedProjectRootValue: string | undefined;
var knownPublishedVersions: string[];
var DesignSystemPublishedFilesLimit: number;
var versionedProjectRootPattern: RegExp;
var publishedProjectRevision: number;
function getDesignSystemFiles(): Record<string, string> {
  return DesignSystemPublishedFilesFromEntriesValue;
}
function getDesignSystemFileUrl(fileKey: string): string | undefined {
  let entry = DesignSystemPublishedFilesCache.get(fileKey);
  if (!(entry === undefined || typeof document === "undefined"))
    try {
      return new URL(
        entry.split("/").map(encodeURIComponent).join("/"),
        document.baseURI,
      ).href;
    } catch {
      return;
    }
}
function designSystemNamespaceFromUrl(fileUrl: string): string | undefined {
  try {
    let href = new URL(
        ProjectValue + "ds/",
        document.baseURI,
      ).href,
      namespaceName = fileUrl.startsWith(href)
        ? fileUrl.slice(href.length).split("/")[0]
        : undefined;
    return namespaceName === undefined ||
      namespaceName === "" ||
      !fileUrl.startsWith(href + namespaceName + "/")
      ? undefined
      : href + namespaceName + "/";
  } catch {
    return;
  }
}
function invalidateDesignSystemUrl(
  urlCache: Set<string>,
  changedUrl: unknown,
): "first" | "again" | undefined {
  if (typeof changedUrl != "string" || !urlCache.has(changedUrl)) return;
  urlCache.clear();
  let namespaceUrl = designSystemNamespaceFromUrl(changedUrl);
  return namespaceUrl === undefined ||
    invalidatedNamespaces.has(namespaceUrl)
    ? "again"
    : (invalidatedNamespaces.add(namespaceUrl),
      (DesignSystemPublishedFilesConstant += 1),
      "first");
}
function resetPublishedFileIndex(
  publishedFiles?: Record<string, PublishedFileInput | null | undefined>,
): void {
  DesignSystemPublishedFilesConstant += 1;
  publishedProjectRevision += 1;
  invalidatedNamespaces.clear();
  invalidatedRoots.clear();
  DesignSystemPublishedFilesResolvedValue =
    publishedFiles === undefined ? undefined : new Map();
  publishedFilePaths =
    publishedFiles === undefined ? undefined : new Set(Object.keys(publishedFiles));
  getPublishedProjectRootValue =
    publishedFiles === undefined ? undefined : getPublishedProjectRoot();
  knownPublishedVersions.length = 0;
  for (let [filePath, fileInfo] of Object.entries(publishedFiles ?? {})) {
    let { sha256: fileSha256, contentType: fileContentType } = fileInfo ?? {};
    typeof fileSha256 == "string" &&
      // 循环只在 publishedFiles 有内容时进入，此时 ResolvedValue 已建好 Map。
      DesignSystemPublishedFilesResolvedValue!.set(filePath, {
        sha256: fileSha256,
        ...(typeof fileContentType == "string"
          ? {
              contentType: fileContentType,
            }
          : {}),
      });
  }
}
function removePublishedFiles(removedPaths: Iterable<string> | undefined): void {
  // 保持原实现：缺失时与原来一样抛错。
  for (let removedPath of removedPaths!)
    DesignSystemPublishedFilesResolvedValue?.delete(removedPath) === true &&
      ((publishedProjectRevision += 1),
      removedPath.startsWith(ProjectValue + "ds/") &&
        (DesignSystemPublishedFilesConstant += 1));
}
function updatePublishedFileIndex(fileChanges: Iterable<PublishedFileChange>): void {
  DesignSystemPublishedFilesConstant += 1;
  publishedProjectRevision += 1;
  DesignSystemPublishedFilesResolvedValue !== undefined &&
    (getPublishedProjectRootValue = getPublishedProjectRoot());
  knownPublishedVersions.length = 0;
  for (let fileChange of fileChanges)
    fileChange.sha256 === null
      ? (DesignSystemPublishedFilesResolvedValue?.delete(fileChange.path),
        publishedFilePaths?.delete(fileChange.path))
      : (DesignSystemPublishedFilesResolvedValue?.set(fileChange.path, {
          sha256: fileChange.sha256,
        }),
        publishedFilePaths?.add(fileChange.path));
}
function resolvePublishedDesignSystemFile(
  relativePath: string,
  fileText: string,
): string | undefined {
  if (
    !DesignSystemPublishedFilesPattern.test(relativePath) ||
    typeof document === "undefined" ||
    typeof location === "undefined" ||
    relativePath
      .split("/")
      .some(
        (segment: string): boolean =>
          segment === "" || segment === "." || segment === "..",
      )
  )
    return;
  let publishedEntry = DesignSystemPublishedFilesResolvedValue?.get(
    ProjectValue + relativePath,
  );
  if (
    publishedEntry === undefined ||
    (publishedEntry.contentType !== undefined &&
      // 上面的条件已确认 contentType 是字符串。
      !DesignSystemPublishedFilesItems.some(
        ([pathPattern, contentTypePattern]: [RegExp, RegExp]): boolean =>
          pathPattern.test(relativePath) && contentTypePattern.test(publishedEntry.contentType!),
      ))
  )
    return;
  // 浏览器里的 globalThis 带页面 origin。
  let origin = (globalThis as { origin?: string }).origin;
  if (origin === undefined || origin === "null") return;
  let entry = publishedFileEntryByPath.get(relativePath);
  entry?.text !== fileText &&
    publishedFileEntryByPath.set(
      relativePath,
      (entry = {
        text: fileText,
        sha256: sha256Fallback(fileText),
      }),
    );
  if (entry.sha256 === publishedEntry.sha256)
    try {
      let fileUrlObject = new URL(
        ProjectValue +
          relativePath.split("/").map(encodeURIComponent).join("/"),
        document.baseURI,
      );
      return fileUrlObject.origin === location.origin &&
        !invalidatedNamespaces.has(
          designSystemNamespaceFromUrl(fileUrlObject.href) ?? "",
        )
        ? fileUrlObject.href
        : undefined;
    } catch {
      return;
    }
}
function decodePublishedImage(
  relativePath: string,
  fileText: string,
): string | Uint8Array | undefined {
  if (!PlatformFileContentWebpAvifPattern.test(relativePath)) return fileText;
  try {
    let binaryText = atob(fileText),
      bytes = new Uint8Array(binaryText.length);
    for (let index = 0; index < binaryText.length; index += 1)
      bytes[index] = binaryText.charCodeAt(index);
    return bytes;
  } catch {
    return;
  }
}
function getPublishedProjectRoot(): string | undefined {
  if (typeof document === "undefined" || typeof location === "undefined")
    return;
  // 浏览器里的 globalThis 带页面 origin。
  let origin = (globalThis as { origin?: string }).origin;
  if (!(origin === undefined || origin === "null"))
    try {
      let rootUrl = new URL(
        ProjectValue,
        document.baseURI,
      );
      return rootUrl.origin === location.origin ? rootUrl.href : undefined;
    } catch {
      return;
    }
}
function recordPublishedVersion(publishResult: PublishedVersionResult): void {
  !publishResult.ok ||
    publishResult.own !== true ||
    publishResult.version === undefined ||
    !/^[A-Za-z0-9_-]{1,64}$/.test(publishResult.version) ||
    getPublishedProjectRootValue === undefined ||
    (knownPublishedVersions.push(publishResult.version),
    knownPublishedVersions.length >
      DesignSystemPublishedFilesLimit &&
      knownPublishedVersions.shift());
}
function isKnownPublishedVersion(rootUrl: string): boolean {
  let candidateMatch = versionedProjectRootPattern.exec(rootUrl),
    currentMatch =
      getPublishedProjectRootValue === undefined
        ? null
        : versionedProjectRootPattern.exec(getPublishedProjectRootValue);
  return (
    candidateMatch !== null &&
    currentMatch !== null &&
    candidateMatch[1] === currentMatch[1] &&
    knownPublishedVersions.includes(candidateMatch[2])
  );
}
function describesPublishedRoot(rootUrl: string): boolean {
  return invalidatedRoots.has(rootUrl)
    ? false
    : rootUrl === getPublishedProjectRootValue
      ? knownPublishedVersions.length <
        DesignSystemPublishedFilesLimit
      : isKnownPublishedVersion(rootUrl);
}
function getCurrentPublishedProjectRoot(): string | undefined {
  if (DesignSystemPublishedFilesResolvedValue === undefined) return;
  let currentRoot = getPublishedProjectRoot();
  return currentRoot !== undefined &&
    !invalidatedRoots.has(currentRoot) &&
    (currentRoot === getPublishedProjectRootValue || isKnownPublishedVersion(currentRoot))
    ? currentRoot
    : undefined;
}
function isFilePublishedWithMimeType(
  relativePath: string,
  fileText: string,
): boolean {
  if (
    relativePath
      .split("/")
      .some(
        (segment: string): boolean =>
          segment === "" || segment === "." || segment === "..",
      )
  )
    return false;
  let publishedEntry = DesignSystemPublishedFilesResolvedValue?.get(
    ProjectValue + relativePath,
  );
  if (publishedEntry === undefined) return false;
  let mimeRule = DesignSystemPublishedFilesItems.find(
    ([pathPattern]: [RegExp, RegExp]): boolean => pathPattern.test(relativePath),
  );
  if (
    mimeRule !== undefined &&
    publishedEntry.contentType !== undefined &&
    !mimeRule[1].test(publishedEntry.contentType)
  )
    return false;
  let entry = publishedFileEntryByPath.get(relativePath);
  if (entry?.text !== fileText) {
    let decodedContent = decodePublishedImage(relativePath, fileText);
    if (decodedContent === undefined) return false;
    publishedFileEntryByPath.set(
      relativePath,
      (entry = {
        text: fileText,
        sha256: sha256Fallback(decodedContent),
      }),
    );
  }
  return entry.sha256 === publishedEntry.sha256;
}
function isFilePublishedAtAddress(relativePath: string): boolean {
  return (
    publishedFilePaths?.has(
      ProjectValue + relativePath,
    ) === true
  );
}
function lookupPublishedUrl(
  rootUrl: string | undefined,
  requestUrl: unknown,
): string | undefined {
  if (
    !(
      rootUrl === undefined ||
      typeof requestUrl != "string" ||
      !requestUrl.startsWith(rootUrl)
    )
  )
    try {
      let relativePath = decodeURIComponent(
        requestUrl.slice(rootUrl.length).split(/[?#]/)[0]!,
      );
      return (isKnownPublishedVersion(rootUrl)
        ? DesignSystemPublishedFilesResolvedValue?.has(
            ProjectValue + relativePath,
          ) === true
        : isFilePublishedAtAddress(relativePath)) && !/\.dc\.html$/i.test(relativePath)
        ? relativePath
        : undefined;
    } catch {
      return;
    }
}
function invalidatePublishedRoot(
  rootUrl: string | undefined,
  requestUrl: unknown,
): "first" | "again" | undefined {
  if (
    !(rootUrl === undefined || lookupPublishedUrl(rootUrl, requestUrl) === undefined)
  )
    return invalidatedRoots.has(rootUrl)
      ? "again"
      : (invalidatedRoots.add(rootUrl),
        (publishedProjectRevision += 1),
        "first");
}
function publishedProjectCacheKey(): string {
  return (
    (getCurrentPublishedProjectRoot() ?? "") +
    "#" +
    String(publishedProjectRevision)
  );
}
function designSystemCacheKey(): string {
  try {
    return DesignSystemPublishedFilesResolvedValue !== undefined &&
      typeof document !== "undefined"
      ? new URL(ProjectValue, document.baseURI).href +
          "#" +
          String(DesignSystemPublishedFilesConstant)
      : "";
  } catch {
    return "";
  }
}
export {
  decodePublishedImage,
  describesPublishedRoot,
  designSystemCacheKey,
  designSystemNamespaceFromUrl,
  DesignSystemPublishedFilesAlias,
  DesignSystemPublishedFilesCache,
  publishedFileEntryByPath,
  DesignSystemPublishedFilesConstant,
  DesignSystemPublishedFilesFromEntriesValue,
  DesignSystemPublishedFilesItems,
  DesignSystemPublishedFilesLimit,
  DesignSystemPublishedFilesPattern,
  DesignSystemPublishedFilesResolvedValue,
  DesignSystemPublishedFilesSubscribers,
  getCurrentPublishedProjectRoot,
  getDesignSystemFiles,
  getDesignSystemFileUrl,
  getPublishedProjectRoot,
  getPublishedProjectRootValue,
  invalidateDesignSystemUrl,
  invalidatePublishedRoot,
  isFilePublishedAtAddress,
  isFilePublishedWithMimeType,
  isKnownPublishedVersion,
  lookupPublishedUrl,
  publishedProjectCacheKey,
  recordPublishedVersion,
  removePublishedFiles,
  resetPublishedFileIndex,
  resolvePublishedDesignSystemFile,
  updatePublishedFileIndex,
  versionedProjectRootPattern,
};
export function set_DesignSystemPublishedFilesAlias(newValue: any): any {
  DesignSystemPublishedFilesAlias = newValue;
  return newValue;
}
export function set_DesignSystemPublishedFilesFromEntriesValue(newValue: any): any {
  DesignSystemPublishedFilesFromEntriesValue = newValue;
  return newValue;
}
export function installDesignSystemPublishedFiles(): () => void {
  return () => {
    DesignSystemPublishedFilesFromEntriesValue = {};
    DesignSystemPublishedFilesCache = new Map();
    DesignSystemPublishedFilesAlias = "[[],0]";
    DesignSystemPublishedFilesSubscribers = new Set();
    DesignSystemPublishedFilesPattern = /^ds\/[^/]+\/[^/]/;
    DesignSystemPublishedFilesItems = [
      [/\.css$/i, /^text\/css\b/i],
      [/\.m?js$/i, /^(?:text|application)\/javascript\b/i],
    ];
    DesignSystemPublishedFilesConstant = 0;
    publishedFileEntryByPath = new Map();
    invalidatedNamespaces = new Set();
    invalidatedRoots = new Set();
    knownPublishedVersions = [];
    DesignSystemPublishedFilesLimit = 16;
    versionedProjectRootPattern = new RegExp(
      "^(.*/_f/)([^/]+)/" + ProjectValue + "$",
    );
    publishedProjectRevision = 0;
  };
}
