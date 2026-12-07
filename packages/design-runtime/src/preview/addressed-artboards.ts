/** 画板“按已发布地址加载”：判断编辑器里的画板能否直接用已发布版本的地址预览，并给出不能时的原因。 */
import { describesPublishedRoot, getCurrentPublishedProjectRoot, isFilePublishedAtAddress, isFilePublishedWithMimeType, publishedProjectCacheKey } from "../design-system/published-files";
import { isLoadingArtboardHtml } from "../platform/design-document-adapter";
import { PlatformFileContentWebpAvifPattern } from "../platform/file-content";
import { projectDirectoryOf, resolveProjectAssetPath, type ProjectFiles } from "./asset-rewriting";
import { normalizeBlobAssetPaths } from "./blob-paths";
import { decodeHtmlAttributeEntities, isProjectSourcePath } from "./component-imports";
import { collectProjectDependencyFiles } from "./dependency-graph";
import { rewriteHtmlDependencies } from "./dependency-injection";
import { findHtmlTags, getHtmlAttribute, maskHtmlRawContent } from "./html-scanner";

/** 不能按地址加载：说明原因，预览退回到把文件复制进文档的方式。 */
export interface AddressedArtboardRefusal {
  copied: string;
}

/** 可以按地址加载：页面地址与随文档带上的 html 文件。 */
export interface AddressedArtboardPlan {
  projectRoot: string;
  projectPath: string;
  pageUrl: string;
  files: ProjectFiles;
}

/** 已发布版本的状态；测试可以替换。 */
export interface AddressedProjectState {
  /** 已发布版本的根地址；未知或没加载完时为 undefined */
  projectRoot: string | undefined;
  /** 文件是否以编辑器持有的字节发布 */
  publishedAsHeld(filePath: string, fileText: string): boolean;
  /** 文件是否在已发布版本里 */
  publishedAtAddress(filePath: string): boolean;
  /** 根地址是否仍对应编辑器当前展示的版本 */
  describes(projectRoot: string): boolean;
}

const dcHtmlPattern = /\.dc\.html$/i;
const cssPathPattern = /\.css$/i;
const supportScriptPattern = /(^|\/)support\.js$/;
const invalidProjectOrigin = "https://project.invalid";
const invalidProjectBase = invalidProjectOrigin + "/p/";

/** 按地址加载的拒绝原因缓存：文件路径 → 上次的输入与结论。 */
const refusalCache = new Map<string, { text: string; native: string; paths: string; why: string | undefined }>();

/** 是否 `.dc.html` 画板文件。 */
export const isDcHtmlPath = (filePath: string): boolean => dcHtmlPattern.test(filePath);

const referencesFileName = (text: string, fileReference: string): boolean =>
  hasExactFileReference(text, fileReference) ||
  (encodeURI(fileReference) !== fileReference && hasExactFileReference(text, encodeURI(fileReference)));

function hasExactFileReference(text: string, fileReference: string): boolean {
  for (
    let matchIndex: number = text.indexOf(fileReference);
    matchIndex >= 0;
    matchIndex = text.indexOf(fileReference, matchIndex + 1)
  ) {
    const precedingChar: string = matchIndex === 0 ? "" : text[matchIndex - 1];
    if (
      precedingChar === "" ||
      !/[A-Za-z0-9_.%/-]/.test(precedingChar) ||
      (precedingChar === "/" &&
        text[matchIndex - 2] === "." &&
        !/[A-Za-z0-9_.%/-]/.test(text[matchIndex - 3] ?? ""))
    )
      return true;
  }
  return false;
}

function projectReferenceTokens(attributeText: string): string[] {
  const decodedText = decodeHtmlAttributeEntities(attributeText);
  return (decodedText === attributeText ? [attributeText] : [attributeText, decodedText]).flatMap(
    (variant) => variant.match(/[\w.~%/\\:@!$&*+-]+/g) ?? [],
  );
}

/** 引用解析成项目内路径；指向项目外返回 null，无法解析（非法 URL、不是项目地址）返回 undefined。 */
function resolveProjectReference(reference: string, baseDirectory: string): string | null | undefined {
  let resolvedUrl: URL;
  try {
    resolvedUrl = new URL(reference, invalidProjectBase + baseDirectory);
  } catch {
    return;
  }
  if (resolvedUrl.origin === invalidProjectOrigin) {
    if (!resolvedUrl.pathname.startsWith("/p/")) return null;
    try {
      return decodeURIComponent(resolvedUrl.pathname.slice(3));
    } catch {
      return resolvedUrl.pathname.slice(3);
    }
  }
}

function referencesOutsideProject(text: string, baseDirectory: string): boolean {
  return projectReferenceTokens(text).some(
    (token) => /\.\.|%2e/i.test(token) && resolveProjectReference(token, baseDirectory) === null,
  );
}

function addressedArtboardRefusal(
  fileText: string,
  filePath: string,
  baseDirectory: string,
  projectPaths: string[],
  projectPathsKey: string,
): string | undefined {
  const cached = refusalCache.get(filePath);
  if (
    cached !== undefined &&
    cached.text === fileText &&
    cached.native === baseDirectory &&
    cached.paths === projectPathsKey
  )
    return cached.why;
  const refusal = ((): string | undefined => {
    if (fileText.includes("/appifact/")) return filePath + " names a path under /appifact/";
    if (referencesOutsideProject(fileText, baseDirectory))
      return filePath + " names a path that climbs above the project folder";
    if (!cssPathPattern.test(filePath) && /\bimport\s*\(/.test(fileText))
      return filePath + " imports a module as it runs";
    for (const otherPath of projectPaths)
      if (otherPath !== filePath && referencesFileName(fileText, "/" + otherPath))
        return filePath + " names " + otherPath + " from the root";
    for (const token of projectReferenceTokens(fileText)) {
      if (!/^\/(?!\/)/.test(token)) continue;
      const assetPath = resolveProjectAssetPath(baseDirectory, token);
      if (
        assetPath !== null &&
        assetPath !== filePath &&
        projectPaths.includes(assetPath) &&
        resolveProjectReference(token, baseDirectory) !== assetPath
      )
        return filePath + " names " + assetPath + " from the root";
    }
    for (const otherPath of projectPaths)
      if (
        otherPath !== filePath &&
        baseDirectory !== "" &&
        PlatformFileContentWebpAvifPattern.test(otherPath) &&
        referencesFileName(fileText, otherPath)
      )
        return filePath + " names " + otherPath + " from the project folder";
  })();
  refusalCache.set(filePath, { text: fileText, native: baseDirectory, paths: projectPathsKey, why: refusal });
  return refusal;
}

/** 文档自带 base 或模块脚本等会改变加载地址的内容；返回原因，没有则 undefined。 */
function addressedRuntimeRefusal(html: string, baseDirectory: string, files: ProjectFiles): string | undefined {
  const maskedHtml = maskHtmlRawContent(html);
  for (const [tagStart, tagEnd] of findHtmlTags(maskedHtml, "base"))
    if (getHtmlAttribute(html.slice(tagStart, tagEnd), "href") !== null) return "a base element of its own";
  for (const [tagStart, tagEnd] of findHtmlTags(maskedHtml, "script")) {
    const tagText = html.slice(tagStart, tagEnd);
    const src = getHtmlAttribute(tagText, "src");
    const isModule = (getHtmlAttribute(tagText, "type") ?? "").trim().toLowerCase() === "module";
    if (src === null) {
      if (isModule) return "an inline module script";
      continue;
    }
    const scriptPath = resolveProjectAssetPath(baseDirectory, src);
    if (!(scriptPath === null || files[scriptPath] == null)) {
      if (isModule) return "a module script names " + scriptPath;
      if (getHtmlAttribute(tagText, "async") !== null) return "an async script names " + scriptPath;
    }
  }
}

/** 文件是否属于预览：画板自身、已收集的依赖，或已加载的组件。 */
export function isRequiredProjectFile(
  filePath: string,
  artboardPath: string,
  dependencyPaths: ReadonlySet<string>,
  extraPaths: ReadonlySet<string>,
): boolean {
  return filePath === artboardPath || dependencyPaths.has(filePath) || extraPaths.has(filePath);
}

/**
 * 从 filePaths 里挑出会影响该画板预览的文件：画板自身、依赖、已加载组件，
 * 或出现在 getFallbackFiles()（按需计算一次）里的文件。
 */
export function filterAddressedFiles(
  filePaths: readonly string[],
  artboardPath: string,
  dependencyPaths: ReadonlySet<string>,
  extraPaths: ReadonlySet<string>,
  getFallbackFiles: () => ProjectFiles,
): string[] {
  let fallbackFiles: ProjectFiles | undefined;
  return filePaths.filter(
    (filePath) =>
      isRequiredProjectFile(filePath, artboardPath, dependencyPaths, extraPaths) ||
      filePath in (fallbackFiles ??= getFallbackFiles()),
  );
}

function buildAddressedArtboard(
  editorFiles: ProjectFiles,
  artboardPath: string,
  projectState: AddressedProjectState,
): AddressedArtboardRefusal | AddressedArtboardPlan {
  if (projectState.projectRoot === undefined)
    return {
      copied:
        "the published files are not known for the version the editor's page addresses, or one of them did not load",
    };
  const artboardHtml = editorFiles[artboardPath];
  if (artboardHtml == null) return { copied: "the artboard's file is not among the editor's files" };
  if (isLoadingArtboardHtml(artboardHtml)) return { copied: "the artboard's content has not arrived" };
  if (!projectState.publishedAtAddress(artboardPath))
    return { copied: "the artboard's file is not in the published version the editor shows" };
  const artboardDirectory = projectDirectoryOf(artboardPath);
  const filePaths = Object.keys(editorFiles);
  const filePathsKey = filePaths.join("\n");
  const htmlFiles: ProjectFiles = {};
  for (const filePath of filePaths) {
    const fileText = editorFiles[filePath];
    if (supportScriptPattern.test(filePath))
      return { copied: "the canvas holds a runtime file of its own: " + filePath };
    if (isDcHtmlPath(filePath)) {
      if (projectDirectoryOf(filePath) !== artboardDirectory)
        return { copied: "the artboard uses a page from another folder: " + filePath };
      if (filePath !== artboardPath && rewriteHtmlDependencies(fileText, editorFiles, artboardDirectory) !== fileText)
        return { copied: "a component names a stored stylesheet or script: " + filePath };
      const runtimeRefusal = addressedRuntimeRefusal(fileText, artboardDirectory, editorFiles);
      if (runtimeRefusal !== undefined) return { copied: runtimeRefusal + " in " + filePath };
      htmlFiles[filePath] = fileText;
    } else {
      if (!projectState.publishedAsHeld(filePath, fileText))
        return { copied: "not published with the bytes the editor holds: " + filePath };
      if (isProjectSourcePath(filePath) && normalizeBlobAssetPaths(fileText) !== fileText)
        return { copied: 'an uploaded file named as "_blob/" and not "/_blob/" in ' + filePath };
    }
    if (PlatformFileContentWebpAvifPattern.test(filePath)) continue;
    const refusal = addressedArtboardRefusal(
      fileText,
      filePath,
      cssPathPattern.test(filePath) ? projectDirectoryOf(filePath) : artboardDirectory,
      filePaths,
      filePathsKey,
    );
    if (refusal !== undefined) return { copied: refusal };
  }
  return {
    projectRoot: projectState.projectRoot,
    projectPath: new URL(projectState.projectRoot).pathname,
    pageUrl: projectState.projectRoot + artboardPath.split("/").map(encodeURIComponent).join("/"),
    files: htmlFiles,
  };
}

function validateAddressedArtboard(
  files: ProjectFiles,
  artboardPath: string,
  builtProjectRoot: string,
  projectState: AddressedProjectState,
): string | undefined {
  if (
    projectState.projectRoot !== undefined &&
    projectState.projectRoot !== builtProjectRoot &&
    !projectState.describes(builtProjectRoot)
  )
    return "the list of files no longer describes the version the artboard was built for, or a file did not load from it";
  const built = buildAddressedArtboard(files, artboardPath, projectState);
  return "copied" in built ? built.copied : undefined;
}

function currentProjectState(): AddressedProjectState {
  return {
    projectRoot: getCurrentPublishedProjectRoot(),
    publishedAsHeld: isFilePublishedWithMimeType,
    publishedAtAddress: isFilePublishedAtAddress,
    describes: describesPublishedRoot,
  };
}

/**
 * 判断画板能否按已发布地址预览。isEnabled 为假（功能开关关闭）时返回 `{ copied: "the flag is off" }`。
 * 能：返回页面地址与随文档带上的 html 文件；不能：返回 `{ copied: 原因 }`，预览改为把文件复制进文档。
 */
export function resolveAddressedArtboard(
  files: ProjectFiles,
  artboardPath: string,
  isEnabled: boolean,
): AddressedArtboardRefusal | AddressedArtboardPlan {
  return isEnabled
    ? buildAddressedArtboard(files, artboardPath, currentProjectState())
    : { copied: "the flag is off" };
}

/**
 * 热更新前复查：画板在 builtProjectRoot 版本上构建，现在文件列表是否还能按地址加载。
 * 还能返回 undefined，否则返回原因。
 */
export function addressedArtboardFailure(
  files: ProjectFiles,
  artboardPath: string,
  builtProjectRoot: string,
): string | undefined {
  return validateAddressedArtboard(
    collectProjectDependencyFiles(files, artboardPath),
    artboardPath,
    builtProjectRoot,
    currentProjectState(),
  );
}

/** 预览文档缓存键里与“按地址加载”有关的部分；功能关闭时为空串。 */
export function addressedArtboardCacheKey(isEnabled: boolean): string {
  return isEnabled ? publishedProjectCacheKey() : "";
}
