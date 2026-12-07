/** 预览文档里 link / style / script 的依赖改写：把项目内的样式与脚本换成内联、分片或已发布地址。 */
import { projectDirectoryOf, resolveProjectAssetPath, rewriteProjectAssets, type ProjectFiles } from "./asset-rewriting";
import { inlineStylesheetImports, leadingStylesheetAtRuleEnd, moveCssImportsFirst, escapeNoscriptInCss, hasRootRelativeCssReference, stripStylesheetComments } from "./css-rewriting";
import { findHtmlTags, getHtmlAttribute, maskHtmlRawContent, parseHtmlAttributes, cssImportPattern } from "./html-scanner";

/** 改写选项。 */
export interface RewriteOptions {
  /** 已经由别处内联过的样式表：留空壳 style 标签，不再重复内联。 */
  covered?: ReadonlySet<string>;
  /** 输出：本次内联过的样式表路径。 */
  inlined?: Set<string>;
  /** 大样式表分片：不小于 min 的单独放进 out，或在 urlFor 给出地址时改成 link。 */
  parts?: {
    min: number;
    out: Record<string, string>;
    urlFor?: (sheetPath: string) => string | undefined;
    urls?: Record<string, string>;
  };
  /** 已经发布的样式与脚本地址；有地址的文件直接引用它。 */
  installedUrlFor?: (filePath: string, text: string) => string | undefined;
  /** 输出：按地址引用的文件路径 → 地址。 */
  byAddress?: Record<string, string>;
}

type TagRewrite = [replacement: string, copiedUntil: number];
type TagRewriter = (tagText: string, tagEnd: number, maskedHtml: string, lowerMaskedHtml: string) => TagRewrite | undefined;

/** link 标签 onerror：运行时样式表加载失败时，用编辑器已有的文本补上 style。 */
export const linkedStylesheetHydrationScript =
  "(function(l){var k=l.getAttribute('data-dc-sheet'),f=window.__dcFiles||{};if(!Object.prototype.hasOwnProperty.call(f,k))return;var s=document.createElement('style');s.setAttribute('data-dc-sheet',k);s.textContent=String(f[k]);l.replaceWith(s);})(this)";
/** 预览告诉编辑器“按地址引用的文件被拒绝”的消息字段。 */
export const addressRefusedMessageKey = "__dc_address_refused";
const addressRefusedOnerror =
  "try{parent.postMessage({" + addressRefusedMessageKey + ":1,u:this.href||this.src},'*')}catch(e){}";

export const addressRefusedListenerScript =
  String.raw`
(function () {
  var P = window.parent, root = window.__dcProjectRoot;
  if (!P || P === window || typeof root !== 'string') return;
  /* window.origin, not location.origin: in a srcdoc frame location.origin is 'null', and window.origin is the page's */
  var under = window.origin + root;
  window.addEventListener('error', function (ev) {
    var t = ev.target;
    if (!t || t === window || typeof t.getAttribute !== 'function') return;
    var a = t.getAttribute('src');
    if (a === null) a = t.getAttribute('href');
    /* an empty address is read by a browser as the page's own */
    if (a !== null && (a === '' || a.charAt(0) === '#')) return;
    var u = t.currentSrc || t.src || t.href;
    if (typeof u !== 'string' || u.indexOf(under) !== 0) return;
    try { P.postMessage({ ` +
  addressRefusedMessageKey +
  String.raw`: 1, u: u }, '*'); } catch (e) {}
  }, true);
})();
`;

const withAddressRefusedOnerror = (originalOnerror?: string): string =>
  originalOnerror === undefined || originalOnerror.trim() === ""
    ? addressRefusedOnerror
    : addressRefusedOnerror + ";" + originalOnerror;

const escapeAttributeValue = (value: string): string =>
  value.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");

/** 拼开始标签；值为空串的属性只写名字。 */
const buildOpenTag = (tagName: string, attributes: Record<string, string>): string =>
  "<" +
  tagName +
  Object.entries(attributes)
    .map(([attributeName, attributeValue]) =>
      " " + attributeName + (attributeValue === "" ? "" : '="' + escapeAttributeValue(attributeValue) + '"'),
    )
    .join("") +
  ">";

/** 文档头部结束的位置：第一个 x-dc、helmet、template 或 body 之前。 */
export function findDocumentHeadInsertion(html: string): number {
  let insertionIndex = html.length;
  for (const marker of ["<x-dc", "<helmet", "<template", "<body"]) {
    const markerIndex = html.indexOf(marker);
    markerIndex >= 0 && markerIndex < insertionIndex && (insertionIndex = markerIndex);
  }
  return insertionIndex;
}

/** 紧跟在分片样式后的脚本：用页面的 `__dcParts[partKey]` 补上 style 内容。 */
export function hydrateLinkedStylesheetScript(partKey: string): string {
  const partKeyJson = JSON.stringify(partKey).replace(/</g, "\\u003c");
  return (
    "<script>(function (s, p) { if (s && p && typeof p[" +
    partKeyJson +
    "] === 'string') s.textContent = p[" +
    partKeyJson +
    "]; })(document.currentScript && document.currentScript.previousElementSibling, window.__dcParts);<\/script>"
  );
}

/** 按 rewriteTag 的返回值替换 html 里 tagName 的标签；返回 undefined 的标签保持原样。 */
function rewriteTags(sourceHtml: string, tagName: string, rewriteTag: TagRewriter): string {
  const maskedHtml = maskHtmlRawContent(sourceHtml);
  const lowerMaskedHtml = maskedHtml.replace(/[A-Z]+/g, (letters) => letters.toLowerCase());
  let output = "";
  let copiedUntil = 0;
  for (const [tagStart, tagEnd] of findHtmlTags(maskedHtml, tagName)) {
    if (tagStart < copiedUntil) continue;
    const replacement = rewriteTag(sourceHtml.slice(tagStart, tagEnd), tagEnd, maskedHtml, lowerMaskedHtml);
    replacement !== undefined &&
      ((output += sourceHtml.slice(copiedUntil, tagStart) + replacement[0]), (copiedUntil = replacement[1]));
  }
  return output + sourceHtml.slice(copiedUntil);
}

/**
 * 改写 html 里的项目依赖，baseDirectory 是 html 所在目录：
 * - `<link rel=stylesheet>` 指向项目内 css 时换成内联 style、分片，或指向已发布地址的 link；
 * - 含 `@import` 的 style 内联被导入的样式；
 * - 指向项目内 js 的 `<script src>` 换成运行时执行（`__dcRun`）、module 导入或已发布地址。
 * 没有可改写的内容时原样返回；找不到的文件保持原样，不抛错。
 */
export function rewriteHtmlDependencies(
  html: string,
  files: ProjectFiles,
  baseDirectory: string,
  rewriteOptions: RewriteOptions = {},
): string {
  if (!/<(?:link|script|style)\b/i.test(html)) return html;
  let rewrittenHtml = rewriteTags(html, "link", (tagText, tagEnd, _maskedHtml, lowerMaskedHtml) => {
    const relTokens = (getHtmlAttribute(tagText, "rel") ?? "").toLowerCase().split(/\s+/);
    if (!relTokens.includes("stylesheet") || relTokens.includes("alternate")) return;
    const sheetPath = resolveProjectAssetPath(baseDirectory, getHtmlAttribute(tagText, "href") ?? "");
    if (sheetPath === null || !/\.css$/i.test(sheetPath) || files[sheetPath] == null) return;
    const styleAttributes = parseHtmlAttributes(tagText, [
      "href",
      "rel",
      "type",
      "as",
      "crossorigin",
      "integrity",
      "disabled",
      "media",
    ]);
    const mediaQuery = getHtmlAttribute(tagText, "disabled") !== null ? "not all" : getHtmlAttribute(tagText, "media");
    mediaQuery !== null && (styleAttributes.media = mediaQuery);
    rewriteOptions.covered?.has(sheetPath) && (styleAttributes["data-dc-sheet"] = sheetPath);
    const styleOpenTag =
      "<style" +
      Object.entries(styleAttributes)
        .map(([attributeName, attributeValue]) => " " + attributeName + '="' + escapeAttributeValue(attributeValue) + '"')
        .join("") +
      ">";
    if (rewriteOptions.covered?.has(sheetPath)) return [styleOpenTag + "</style>", tagEnd];
    const isInHead = tagEnd - tagText.length < findDocumentHeadInsertion(lowerMaskedHtml);
    const sheetUrl = rewriteOptions.parts?.urlFor?.(sheetPath);
    if (sheetUrl !== undefined && files[sheetPath].length >= (rewriteOptions.parts?.min ?? 1 / 0) && isInHead) {
      mediaQuery === null && rewriteOptions.inlined?.add(sheetPath);
      rewriteOptions.parts?.urls && (rewriteOptions.parts.urls[sheetPath] = sheetUrl);
      const linkAttributes: Record<string, string> = {
        ...styleAttributes,
        rel: "stylesheet",
        href: sheetUrl,
        "data-dc-sheet": sheetPath,
        onerror: linkedStylesheetHydrationScript,
      };
      return [
        "<link" +
          Object.entries(linkAttributes)
            .map(([attributeName, attributeValue]) => " " + attributeName + '="' + escapeAttributeValue(String(attributeValue)) + '"')
            .join("") +
          ">",
        tagEnd,
      ];
    }
    const inlinedSheetPaths = new Set(rewriteOptions.covered ?? []);
    const stylesheetCss = moveCssImportsFirst(inlineStylesheetImports(sheetPath, files, inlinedSheetPaths));
    if (mediaQuery === null) for (const inlinedPath of inlinedSheetPaths) rewriteOptions.inlined?.add(inlinedPath);
    const installedUrl =
      isInHead &&
      [...inlinedSheetPaths].every(
        (inlinedPath) =>
          !hasRootRelativeCssReference(files[inlinedPath] ?? "") &&
          rewriteOptions.installedUrlFor?.(inlinedPath, files[inlinedPath] ?? "") !== undefined,
      )
        ? rewriteOptions.installedUrlFor?.(sheetPath, files[sheetPath])
        : undefined;
    if (installedUrl !== undefined) {
      rewriteOptions.byAddress && (rewriteOptions.byAddress[sheetPath] = installedUrl);
      const { onerror: originalOnerror, ...keptAttributes } = parseHtmlAttributes(
        tagText,
        ["href", "type", "integrity", "crossorigin"],
        true,
      );
      return [
        buildOpenTag("link", {
          ...keptAttributes,
          href: installedUrl,
          onerror: withAddressRefusedOnerror(originalOnerror),
        }),
        tagEnd,
      ];
    }
    if (rewriteOptions.parts && stylesheetCss.length >= rewriteOptions.parts.min && isInHead) {
      const partKey = "sheet:" + sheetPath;
      rewriteOptions.parts.out[partKey] = stylesheetCss;
      return [
        styleOpenTag.slice(0, -1) +
          ' data-dc-part="' +
          escapeAttributeValue(partKey) +
          '"></style>' +
          hydrateLinkedStylesheetScript(partKey),
        tagEnd,
      ];
    }
    const escapedCss = escapeNoscriptInCss(stylesheetCss.replace(/<\/style/gi, "<\\/style"));
    return [styleOpenTag + escapedCss + "</style>", tagEnd];
  });
  rewrittenHtml = rewriteTags(rewrittenHtml, "style", (tagText, tagEnd, _maskedHtml, lowerMaskedHtml) => {
    const closeIndex = lowerMaskedHtml.indexOf("</style", tagEnd);
    const styleCss = rewrittenHtml.slice(tagEnd, closeIndex < 0 ? undefined : closeIndex);
    if (!/@import/i.test(styleCss)) return;
    const inlinedSheetPaths = new Set(rewriteOptions.covered ?? []);
    let didRewrite = false;
    const strippedCss = stripStylesheetComments(styleCss);
    const leadingAtRulesEnd = leadingStylesheetAtRuleEnd(strippedCss);
    const rewrittenCss = strippedCss.replace(
      cssImportPattern,
      (importRule: string, ...importGroups: (string | number | undefined)[]): string => {
        if ((importGroups[6] as number) >= leadingAtRulesEnd) {
          didRewrite = true;
          return "";
        }
        if (importGroups[5]) return importRule;
        const importPath = resolveProjectAssetPath(
          baseDirectory,
          String(importGroups[0] ?? importGroups[1] ?? importGroups[2] ?? importGroups[3] ?? importGroups[4] ?? ""),
        );
        return importPath === null || !/\.css$/i.test(importPath) || files[importPath] == null
          ? importRule
          : ((didRewrite = true), inlineStylesheetImports(importPath, files, inlinedSheetPaths) + "\n");
      },
    );
    if (didRewrite) {
      for (const inlinedPath of inlinedSheetPaths) rewriteOptions.inlined?.add(inlinedPath);
      return [
        tagText + escapeNoscriptInCss(moveCssImportsFirst(rewrittenCss).replace(/<\/style/gi, "<\\/style")),
        closeIndex < 0 ? rewrittenHtml.length : closeIndex,
      ];
    }
  });
  rewrittenHtml = rewriteTags(rewrittenHtml, "script", (tagText, tagEnd, maskedHtml, lowerMaskedHtml) => {
    const closeIndex = lowerMaskedHtml.indexOf("<\/script", tagEnd);
    const closeTagEnd = closeIndex < 0 ? -1 : maskedHtml.indexOf(">", closeIndex);
    const scriptSrc = getHtmlAttribute(tagText, "src");
    if (closeTagEnd < 0 || scriptSrc === null || getHtmlAttribute(tagText, "nomodule") !== null) return;
    const afterCloseTag = closeTagEnd + 1;
    const scriptType = (getHtmlAttribute(tagText, "type") ?? "").trim().toLowerCase();
    const scriptPath = resolveProjectAssetPath(baseDirectory, scriptSrc);
    if (
      scriptPath === null ||
      !/\.m?js$/i.test(scriptPath) ||
      /(^|\/)support\.js$/.test(scriptPath) ||
      files[scriptPath] == null
    )
      return;
    if (scriptType === "module")
      return [
        '<script type="module">import ' +
          JSON.stringify("/appifact/" + scriptPath.split("/").map(encodeURIComponent).join("/")) +
          ";<\/script>",
        afterCloseTag,
      ];
    if (scriptType !== "" && scriptType !== "text/javascript" && scriptType !== "application/javascript") return;
    const installedUrl =
      tagEnd - tagText.length < findDocumentHeadInsertion(lowerMaskedHtml)
        ? rewriteOptions.installedUrlFor?.(scriptPath, files[scriptPath])
        : undefined;
    if (installedUrl !== undefined) {
      rewriteOptions.byAddress && (rewriteOptions.byAddress[scriptPath] = installedUrl);
      const { async: asyncAttribute, onerror: originalOnerror, ...keptAttributes } = parseHtmlAttributes(
        tagText,
        ["src", "integrity", "crossorigin"],
        true,
      );
      return [
        buildOpenTag("script", {
          ...keptAttributes,
          ...(asyncAttribute !== undefined ? { defer: "" } : {}),
          src: installedUrl,
          onerror: withAddressRefusedOnerror(originalOnerror),
        }) + "<\/script>",
        afterCloseTag,
      ];
    }
    const runAttributes = parseHtmlAttributes(tagText, ["src", "type", "nomodule"]);
    return [
      "<script>" +
        ("__dcRun(" +
          (JSON.stringify(scriptPath) + (Object.keys(runAttributes).length ? ", " + JSON.stringify(runAttributes) : "")).replace(
            /</g,
            "\\u003c",
          ) +
          ")") +
        "<\/script>",
      afterCloseTag,
    ];
  });
  return rewrittenHtml;
}

/** 先按 filePath 所在目录改写素材引用，再改写依赖；用于生成预览文档里的 .dc.html。 */
export function rewritePreviewAssets(
  html: string,
  files: ProjectFiles,
  filePath: string,
  rewriteOptions?: RewriteOptions,
): string {
  const baseDirectory = projectDirectoryOf(filePath);
  return rewriteHtmlDependencies(rewriteProjectAssets(html, files, baseDirectory), files, baseDirectory, rewriteOptions);
}
