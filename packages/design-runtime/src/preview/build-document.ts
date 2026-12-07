/** 把画板及其依赖拼成预览 iframe 的整页文档（srcdoc）：注入运行时、文件表与各段守护脚本。 */
import { injected_wZt } from "../dependencies";
import { exportBabelStandaloneUrl } from "./babel-standalone";
import { scriptPathPattern, imagePathPattern, type ProjectFiles } from "./asset-rewriting";
import { getProjectFileDependencies } from "./component-imports";
import { collectProjectDependencyFiles, resolveComponentFile, type ComponentSource } from "./dependency-graph";
import { addressRefusedListenerScript, rewritePreviewAssets } from "./dependency-injection";
import { findHtmlTags, getHtmlAttribute, maskHtmlRawContent, type TextRange } from "./html-scanner";
import {
  fontVariantLoaderScript,
  getBabelFileUrl,
  inlineScriptHtml,
  previewAssetLoaderRuntimeScript,
  previewBlobBridgeRuntimeScript,
  previewDocumentRuntimeScript,
  previewEvaluationRuntimeScript,
  previewGuardRuntimeScript,
  previewResizeRuntimeScript,
  previewViewportRuntimeScript,
  selectRuntimeUrl,
  supportsBlobScripts,
  type RuntimeAssets,
} from "./runtime-loading";

/** 正文达到这个字符数的文件不内联，改放进分片（part）。 */
export const defaultPartMinLength = 64 * 1024;
/** 画板无边框预览时去掉背景并收起错误标记。 */
export const framelessPreviewChromeHtml =
  "<style>html,body{background:transparent!important}html[data-dc-frameless] .sc-logic-error{top:2px;left:auto;right:2px;width:10px;height:10px;max-width:none;padding:0;border-radius:5px;font-size:0;overflow:hidden}</style><script>document.documentElement.setAttribute('data-dc-frameless','')<\/script>";
/** 预览报告运行时没有加载时附带的错误文本。 */
export const TheArtboardRuntimeDidNotLoadMessage = "the artboard runtime did not load";

const runtimeBootCheckScript =
  "(function (s) { if (!window.React || !window.ReactDOM || typeof window.__dcUpdate !== 'function') { try { s = s && s.previousElementSibling; window.parent.postMessage({ __dc_boot_failed: 1, e: '" +
  TheArtboardRuntimeDidNotLoadMessage +
  "', u: s && s.getAttribute('src') }, '*'); } catch (e) {} } })(document.currentScript);";
/** 分片脚本：把 `__dcParts` 里 `file:` 开头的分片并进 `__dcFiles`。 */
export const previewCaptureScript =
  " (function (p) { for (var k in p) { if (Object.prototype.hasOwnProperty.call(p, k) && k.indexOf('file:') === 0) window.__dcFiles[k.slice(5)] = p[k]; } document.addEventListener('DOMContentLoaded', function () { try { delete window.__dcParts; delete window.__dcPartBlobs; } catch (e) {} }); })(window.__dcParts || {});";
export const previewEvaluationScript = injected_wZt;
/** 只带脚本执行通道的空白文档，用作拖动幽灵与待启动预览的占位。 */
export const evaluationOnlyDocumentHtml =
  '<!doctype html><meta charset="utf-8">' + inlineScriptHtml(previewEvaluationScript);

/** 链接脚本加载后检查它们是否都登记了文件，缺失就向编辑器报告启动失败。 */
export const linkedFilesBootCheckScript = (linkedPaths: string[]): string =>
  "(function (k, f) { for (var i = 0; i < k.length; i += 1) { if (!Object.prototype.hasOwnProperty.call(f, k[i])) { try { window.parent.postMessage({ __dc_boot_failed: 1, e: " +
  JSON.stringify(TheArtboardRuntimeDidNotLoadMessage) +
  " }, '*'); } catch (e) {} return; } } })(" +
  JSON.stringify(linkedPaths).replace(/</g, "\\u003c") +
  ", window.__dcFiles || {});";

const isSupportScriptSrc = (src: string | null): boolean =>
  src !== null &&
  /^(?:\.\/|\/)?support\.js$/.test(src.replace(/[\t\n\r]/g, "").replace(/^[\x00-\x20]+|[\x00-\x20]+$/g, ""));

/** 预览文档的缓存键：构建选项相同则生成的文档相同。 */
export const previewDocumentCacheKey = (cacheOptions: {
  partMin: number | undefined;
  frameless: boolean;
  assets: RuntimeAssets;
  installed: unknown;
  address: string | undefined;
}): string =>
  JSON.stringify([
    cacheOptions.partMin,
    cacheOptions.frameless,
    supportsBlobScripts(),
    selectRuntimeUrl(cacheOptions.assets) ?? null,
    cacheOptions.installed,
    cacheOptions.address ?? "",
  ]);

/** 运行时更新某个组件时带来的内容。 */
export type ComponentUpdate = ComponentSource & { content: string };

/** 构建预览文档的选项。 */
export interface PreviewBuildOptions {
  /** 分片阈值（字符数）；按地址预览时一律内联。 */
  partMin?: number;
  /** 无边框预览：背景透明。 */
  frameless?: boolean;
  /** 画板按已发布地址加载：projectRoot 是项目路径，base 是页面地址。 */
  atAddress?: { projectRoot: string; base: string };
  /** 为大样式表提供可直接引用的地址。 */
  sheetUrlFor?: (sheetPath: string) => string | undefined;
  /** 为设计系统已发布的文件提供地址。 */
  installedUrlFor?: (filePath: string, text: string) => string | undefined;
  /** 为较大的文件提供脚本地址。 */
  fileUrlFor?: (filePath: string, text: string) => string | undefined;
}

/** 预览文档与它的附属内容。 */
export interface PreviewBuild {
  /** 完整的 html 文档 */
  doc: string;
  /** 分片：键以 `sheet:` 或 `file:` 开头 */
  parts: Record<string, string>;
  /** 大样式表路径 → 地址 */
  sheetUrls: Record<string, string>;
  /** 按地址引用的文件路径 → 地址 */
  byAddress: Record<string, string>;
}

/**
 * 组件新引入、但预览运行时还没加载的依赖文件（已改写素材引用），键是项目路径。
 * component 没有新依赖时返回空对象。
 */
export function componentRuntimeDependencies(
  files: ProjectFiles,
  artboardPath: string,
  loadedPaths: ReadonlySet<string>,
  component: ComponentUpdate,
  coveredSheets: ReadonlySet<string>,
): ProjectFiles {
  const candidatePaths = Object.keys(files).filter(
    (filePath) => !loadedPaths.has(filePath) && !imagePathPattern.test(filePath),
  );
  if (candidatePaths.length === 0 || getProjectFileDependencies(component.content, candidatePaths).length === 0)
    return {};
  const componentPath = resolveComponentFile(files, { ...component, kind: "html" });
  const filesWithComponent = componentPath != null ? { ...files, [componentPath]: component.content } : files;
  const dependencyFiles: ProjectFiles = {};
  for (const [filePath, fileText] of Object.entries(collectProjectDependencyFiles(filesWithComponent, artboardPath)))
    loadedPaths.has(filePath) ||
      imagePathPattern.test(filePath) ||
      (dependencyFiles[filePath] = filePath.endsWith(".dc.html")
        ? rewritePreviewAssets(
            fileText,
            files,
            filePath,
            filePath === artboardPath ? {} : { covered: coveredSheets },
          )
        : fileText);
  return dependencyFiles;
}

/** 独立导出的设计稿：把运行时脚本标签换成同目录的 vendor 与 support.js。 */
export function prepareExportDcDocument(html: string): string {
  return replaceRuntimeScriptTags(
    html,
    `<script src="./vendor/react.js"><\/script>
<script src="./vendor/react-dom.js"><\/script>
<script src="./support.js"><\/script>`,
  );
}

/**
 * 把文档里的运行时脚本标签（support.js，或 isRuntimeScriptSrc 认定的脚本）换成 replacementHtml；
 * 找不到时插到 head 开头，连 head 也没有就整个包进新文档。
 */
export function replaceRuntimeScriptTags(
  html: string,
  replacementHtml: string,
  isRuntimeScriptSrc?: (src: string, tagStart: number) => boolean,
): string {
  const maskedHtml = maskHtmlRawContent(html);
  const findScriptRange = (matchesScript: (src: string | null, tagStart: number) => boolean): TextRange | undefined => {
    for (const [tagStart, tagEnd] of findHtmlTags(maskedHtml, "script")) {
      const closingTag = /^\s*<\/script\s*>/i.exec(maskedHtml.slice(tagEnd, tagEnd + 64));
      if (closingTag !== null && matchesScript(getHtmlAttribute(html.slice(tagStart, tagEnd), "src"), tagStart))
        return [tagStart, tagEnd + closingTag[0].length];
    }
  };
  const scriptRange =
    findScriptRange(isSupportScriptSrc) ??
    (isRuntimeScriptSrc
      ? findScriptRange((src, tagStart) => src !== null && isRuntimeScriptSrc(src, tagStart))
      : undefined);
  const headTag = scriptRange ? undefined : findHtmlTags(maskedHtml, "head")[0];
  return scriptRange
    ? html.slice(0, scriptRange[0]) + replacementHtml + html.slice(scriptRange[1])
    : headTag
      ? html.slice(0, headTag[1]) + "\n" + replacementHtml + html.slice(headTag[1])
      : "<!doctype html><html><head>" + replacementHtml + "</head><body>" + html + "</body></html>";
}

/**
 * 以 rootPath 为入口生成预览文档。
 * files 是编辑器文件表；runtimeAssets 提供 React 与运行时脚本；inlinedSheetsSet 若传入，会被清空后收集本次内联的样式表。
 * 入口文件不在 files 里时抛 Error；其余缺失的依赖保持原样不报错。
 */
export function buildPreviewDocument(
  files: ProjectFiles,
  rootPath: string,
  runtimeAssets: RuntimeAssets,
  inlinedSheetsSet?: Set<string>,
  buildOptions: PreviewBuildOptions = {},
): PreviewBuild {
  const partMinLength = buildOptions.atAddress !== undefined ? 1 / 0 : (buildOptions.partMin ?? defaultPartMinLength);
  if (files[rootPath] == null) throw new Error(`no such file in the document: ${rootPath}`);
  const partFiles: Record<string, string> = {};
  const previewFiles: ProjectFiles =
    buildOptions.atAddress !== undefined ? { ...files } : collectProjectDependencyFiles(files, rootPath);
  const inlinedSheets = inlinedSheetsSet ?? new Set<string>();
  inlinedSheets.clear();
  const sheetUrlMap: Record<string, string> = {};
  const installedByAddress: Record<string, string> = {};
  previewFiles[rootPath] = rewritePreviewAssets(previewFiles[rootPath], previewFiles, rootPath, {
    inlined: inlinedSheets,
    parts: {
      min: partMinLength,
      out: partFiles,
      urlFor: buildOptions.sheetUrlFor,
      urls: sheetUrlMap,
    },
    ...(buildOptions.installedUrlFor
      ? { installedUrlFor: buildOptions.installedUrlFor, byAddress: installedByAddress }
      : {}),
  });
  for (const [filePath, fileText] of Object.entries(previewFiles))
    !filePath.endsWith(".dc.html") ||
      filePath === rootPath ||
      (previewFiles[filePath] = rewritePreviewAssets(fileText, previewFiles, filePath, { covered: inlinedSheets }));
  const rootHtml = previewFiles[rootPath];
  if (
    !Object.entries(previewFiles).some(
      ([filePath, fileText]) =>
        scriptPathPattern.test(filePath) ||
        (filePath.endsWith(".dc.html") && /\bfetch\s*\(|\bXMLHttpRequest\b/.test(fileText)),
    )
  )
    for (const filePath of Object.keys(previewFiles)) imagePathPattern.test(filePath) && delete previewFiles[filePath];
  const inlineFiles: ProjectFiles = {};
  const linkedFileUrls: Record<string, string> = {};
  for (const [filePath, fileText] of Object.entries(previewFiles)) {
    const linkedUrl =
      fileText.length >= partMinLength || filePath === rootPath || filePath === "__proto__"
        ? undefined
        : buildOptions.fileUrlFor?.(filePath, fileText);
    fileText.length >= partMinLength
      ? (partFiles["file:" + filePath] = fileText)
      : linkedUrl !== undefined
        ? (linkedFileUrls[filePath] = linkedUrl)
        : (inlineFiles[filePath] = fileText);
  }
  // MineDesign: the artboard runtime loads Babel from this URL instead of the CDN the CSP blocks (getBabelFileUrl).
  const babelFile = getBabelFileUrl();
  const babelResources = babelFile
    ? ` window.__resources = ${JSON.stringify({ [exportBabelStandaloneUrl]: babelFile }).replace(/</g, "\\u003c")};`
    : "";
  const hasPartFiles = Object.keys(partFiles).length > 0;
  const runtimeUrl = selectRuntimeUrl(runtimeAssets);
  const addressedProject = buildOptions.atAddress;
  const projectRootScript =
    addressedProject === undefined
      ? ""
      : "<script>window.__dcProjectRoot = " +
        JSON.stringify(addressedProject.projectRoot).replace(/</g, "\\u003c") +
        ";<\/script>" +
        inlineScriptHtml(addressRefusedListenerScript);
  const headPrefixHtml =
    (addressedProject === undefined
      ? ""
      : '<base href="' +
        addressedProject.base.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;") +
        '">') +
    inlineScriptHtml(previewGuardRuntimeScript) +
    inlineScriptHtml(previewResizeRuntimeScript) +
    inlineScriptHtml(previewEvaluationRuntimeScript) +
    projectRootScript;
  const runtimeHeadHtml = [
    ...(addressedProject === undefined
      ? [`<base href="/appifact/${rootPath.split("/").map(encodeURIComponent).join("/")}">`]
      : []),
    `<script>window.__dcFiles = ${JSON.stringify(inlineFiles).replace(/</g, "\\u003c")}; window.__dcRootPath = ${JSON.stringify(rootPath).replace(/</g, "\\u003c")};${babelResources}${hasPartFiles ? previewCaptureScript : ""}<\/script>`,
    ...Object.values(linkedFileUrls).map((url) => `<script src="${url}"><\/script>`),
    ...(Object.keys(linkedFileUrls).length > 0
      ? [inlineScriptHtml(linkedFilesBootCheckScript(Object.keys(linkedFileUrls)))]
      : []),
    inlineScriptHtml(
      previewBlobBridgeRuntimeScript +
        previewAssetLoaderRuntimeScript +
        previewViewportRuntimeScript +
        previewDocumentRuntimeScript,
    ),
    inlineScriptHtml(fontVariantLoaderScript()),
    ...(runtimeUrl !== undefined
      ? [`<script src="${runtimeUrl}"><\/script>`, inlineScriptHtml(runtimeBootCheckScript)]
      : (["reactUmd", "reactDomUmd", "supportJs"] as const).map((assetKey) =>
          inlineScriptHtml(runtimeAssets[assetKey]),
        )),
    ...(buildOptions.frameless ? [framelessPreviewChromeHtml] : []),
  ].join("\n");
  const documentHtml = replaceRuntimeScriptTags(rootHtml, runtimeHeadHtml);
  const doctypeMatch = /^\s*<!doctype[^>]*>/i.exec(documentHtml);
  return {
    doc: doctypeMatch
      ? documentHtml.slice(0, doctypeMatch[0].length) + "\n" + headPrefixHtml + documentHtml.slice(doctypeMatch[0].length)
      : headPrefixHtml + "\n" + documentHtml,
    parts: partFiles,
    sheetUrls: sheetUrlMap,
    byAddress: installedByAddress,
  };
}
