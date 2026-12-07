/** 设计稿之间的组件导入：扫描 `<dc-import>` / `<x-import>`，计算依赖、改名与引用改写。 */
import { resolveProjectAssetPath } from "./asset-rewriting";
import { maskHtmlRawContent } from "./html-scanner";

/** 一个导入标签：at 是标签在 html 里的起点，from/to 是属性值在标签内的范围。 */
export interface ComponentImport {
  at: number;
  tag: string;
  value: string;
  from: number;
  to: number;
}

type ValueRange = [start: number, end: number];
type ScanState = "gap" | "key" | "eq" | "quoted" | "bare";

/** 运行时按路径引用的源文件：设计稿、样式与脚本。 */
export const isProjectSourcePath = (filePath: string): boolean =>
  /\.(dc\.html|css|m?js|jsx|tsx)$/i.test(filePath);

/** 全局正则：scanComponentImports 每次扫描前自行重置 lastIndex。 */
const componentImportTagPattern = /<(?:dc|x)-import\b/gi;

const isHtmlWhitespace = (char: string): boolean =>
  char === " " || char === "\t" || char === "\n" || char === "\r" || char === "\f";

const namedHtmlEntities: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
};

/** 导入路径对应的画板名：取最后一段并去掉 `.dc.html`。 */
export const artboardNameOf = (importPath: string): string =>
  (importPath.split("/").pop() ?? importPath).replace(/\.dc\.html$/i, "");

const isArtboardImport = (tag: string, importValue: string): boolean =>
  /^<dc-import/i.test(tag) || /\.dc\.html$/i.test(importValue);

/**
 * 按出现顺序扫描 html 里的导入标签，取其 name / component 属性值的位置。
 * `<dc-import>` 优先取 name，`<x-import>` 优先取 component；html 不合规时尽量容错，不抛错。
 */
export function scanComponentImports(html: string): ComponentImport[] {
  const imports: ComponentImport[] = [];
  componentImportTagPattern.lastIndex = 0;
  for (
    let tagMatch = componentImportTagPattern.exec(html);
    tagMatch !== null;
    tagMatch = componentImportTagPattern.exec(html)
  ) {
    const attributeRanges: Record<string, ValueRange | undefined> = {};
    let attributeName = "";
    const recordAttribute = (start: number, end: number): void => {
      const normalizedName = attributeName.toLowerCase();
      (normalizedName === "name" || normalizedName === "component") &&
        attributeRanges[normalizedName] === undefined &&
        (attributeRanges[normalizedName] = [start, end]);
      attributeName = "";
    };
    let scanState: ScanState = "gap";
    let quoteChar = "";
    let valueStart = -1;
    let cursor = tagMatch.index + tagMatch[0].length;
    for (; cursor < html.length; cursor += 1) {
      const char = html[cursor];
      if (scanState === "quoted") {
        char === quoteChar && (recordAttribute(valueStart, cursor), (scanState = "gap"));
        continue;
      }
      if (char === ">" || char === "<") break;
      if (scanState === "gap") {
        if (isHtmlWhitespace(char)) continue;
        char === "/"
          ? (attributeName = "")
          : char === "=" && attributeName !== ""
            ? (scanState = "eq")
            : ((attributeName = char), (scanState = "key"));
      } else if (scanState === "key")
        isHtmlWhitespace(char)
          ? (scanState = "gap")
          : char === "="
            ? (scanState = "eq")
            : char === "/"
              ? ((attributeName = ""), (scanState = "gap"))
              : (attributeName += char);
      else if (scanState === "eq") {
        if (isHtmlWhitespace(char)) continue;
        char === '"' || char === "'"
          ? ((quoteChar = char), (valueStart = cursor + 1), (scanState = "quoted"))
          : ((valueStart = cursor), (scanState = "bare"));
      } else
        isHtmlWhitespace(char) &&
          (recordAttribute(valueStart, cursor), (scanState = "gap"));
    }
    scanState === "bare" && recordAttribute(valueStart, cursor);
    const rangeCandidates = /^<d/i.test(tagMatch[0])
      ? [attributeRanges.name, attributeRanges.component]
      : [attributeRanges.component, attributeRanges.name];
    const valueRange =
      rangeCandidates.find((range) => range !== undefined && range[1] > range[0]) ??
      rangeCandidates.find((range) => range !== undefined);
    valueRange !== undefined &&
      imports.push({
        at: tagMatch.index,
        tag: html.slice(tagMatch.index, cursor),
        value: html.slice(valueRange[0], valueRange[1]),
        from: valueRange[0] - tagMatch.index,
        to: valueRange[1] - tagMatch.index,
      });
    componentImportTagPattern.lastIndex = cursor;
  }
  return imports;
}

/** 解码属性值里的 `&amp;` `&lt;` `&gt;` `&quot;` `&apos;` 与数字实体；无法解码的实体原样保留。 */
export function decodeHtmlAttributeEntities(text: string): string {
  return text.replace(
    /&(amp|lt|gt|quot|apos|#[0-9]{1,7}|#x[0-9a-f]{1,6});/gi,
    (entity: string, entityName: string): string => {
      if (entityName[0] !== "#") return namedHtmlEntities[entityName.toLowerCase()] ?? entity;
      const codePoint =
        entityName[1] === "x" || entityName[1] === "X"
          ? parseInt(entityName.slice(2), 16)
          : parseInt(entityName.slice(1), 10);
      return codePoint > 0 && codePoint <= 1114111 ? String.fromCodePoint(codePoint) : entity;
    },
  );
}

/** 文本里是否出现 fileReference，且它前面不是另一个路径的一部分。 */
export function containsFileReference(text: string, fileReference: string): boolean {
  for (
    let matchIndex = text.indexOf(fileReference);
    matchIndex >= 0;
    matchIndex = text.indexOf(fileReference, matchIndex + 1)
  ) {
    const precedingChar = matchIndex === 0 ? "" : text[matchIndex - 1];
    if (precedingChar === "") return true;
    if (
      !/[A-Za-z0-9_.-]/.test(precedingChar) &&
      (precedingChar !== "/" ||
        (text[matchIndex - 2] === "." && !/[A-Za-z0-9_./-]/.test(text[matchIndex - 3] ?? "")))
    )
      return true;
  }
  return false;
}

/**
 * candidatePaths 里被 html 导入或提到的文件。
 * isProjectRelative 为假时按文件名匹配（编辑器内文件表是平铺的）；为真时按项目路径匹配，并以 baseDirectory 解析导入。
 */
export function getProjectFileDependencies(
  html: string,
  candidatePaths: readonly string[],
  isProjectRelative: boolean = false,
  baseDirectory: string = "",
): string[] {
  const importedPaths = new Set<string>();
  for (const componentImport of scanComponentImports(html)) {
    const importPath = decodeHtmlAttributeEntities(componentImport.value) + ".dc.html";
    importedPaths.add(
      isProjectRelative
        ? (resolveProjectAssetPath(baseDirectory, importPath) ?? importPath)
        : (importPath.split("/").pop() ?? importPath),
    );
  }
  const mentions = isProjectRelative
    ? containsFileReference
    : (text: string, fileReference: string): boolean => text.includes(fileReference);
  const dependencies: string[] = [];
  for (const candidatePath of candidatePaths) {
    const candidateName = candidatePath.split("/").pop() ?? candidatePath;
    (importedPaths.has(isProjectRelative ? candidatePath : candidateName) ||
      mentions(html, candidatePath) ||
      (!isProjectRelative && mentions(html, candidateName))) &&
      dependencies.push(candidatePath);
  }
  return dependencies;
}

/** html 导入的其他画板名（去重，只含画板导入，不含普通组件）。 */
export function getImportedArtboardNames(html: string): string[] {
  const artboardNames = new Set<string>();
  for (const componentImport of scanComponentImports(maskHtmlRawContent(html, { bodies: "keep" }))) {
    const importValue = decodeHtmlAttributeEntities(componentImport.value);
    importValue !== "" &&
      isArtboardImport(componentImport.tag, importValue) &&
      artboardNames.add(artboardNameOf(importValue));
  }
  return [...artboardNames];
}

/** 按 renamedArtboards（旧名 → 新名）改写画板导入的名字，保留目录与 `.dc.html` 后缀。 */
export function renameComponentImports(
  html: string,
  renamedArtboards: ReadonlyMap<string, string>,
): string {
  if (renamedArtboards.size === 0) return html;
  let output = "";
  let copiedUntil = 0;
  for (const componentImport of scanComponentImports(html)) {
    const importValue = decodeHtmlAttributeEntities(componentImport.value);
    const newName =
      componentImport.value === "" || !isArtboardImport(componentImport.tag, importValue)
        ? undefined
        : renamedArtboards.get(artboardNameOf(importValue));
    const pathParts = /^(.*\/)?(.+?)(\.dc\.html)?$/i.exec(importValue);
    newName === undefined ||
      pathParts === null ||
      ((output +=
        html.slice(copiedUntil, componentImport.at + componentImport.from) +
        (pathParts[1] ?? "") +
        newName +
        (pathParts[3] ?? "")),
      (copiedUntil = componentImport.at + componentImport.to));
  }
  return output + html.slice(copiedUntil);
}

/**
 * 把文本里对项目文件的引用按 replacements（旧引用 → 新引用）改写。
 * scopedNames 里的名字带目录前缀时不套用无目录的替换；growthBudget.left 限制改写后文本最多增长的字符数，超出的引用保持原样。
 */
export function rewriteProjectReferences(
  text: string,
  replacements: ReadonlyMap<string, string>,
  scopedNames: ReadonlySet<string> = new Set(),
  growthBudget?: { left: number },
): string {
  if (replacements.size === 0) return text;
  const namesPattern = [...replacements.keys()]
    .sort((left, right) => right.length - left.length)
    .map((name) => name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
    .join("|");
  const referencePattern = new RegExp(
    "(^|[^A-Za-z0-9_./-])((?:[A-Za-z0-9_.-]{1,100}/){0,16})(" +
      namesPattern +
      ")(?![A-Za-z0-9_-]|\\.[A-Za-z0-9])",
    "g",
  );
  return text.replace(
    referencePattern,
    (match: string, leadingChar: string, directoryPrefix: string, matchedName: string): string => {
      const directory = directoryPrefix.replace(/^\.\//, "");
      let replacement = directory !== "" ? replacements.get(directory + matchedName) : undefined;
      const isDirectoryMatch = replacement !== undefined;
      replacement === undefined &&
        !(directory !== "" && scopedNames.has(matchedName)) &&
        (replacement = replacements.get(matchedName));
      if (replacement === undefined) return match;
      const rewritten = /^(?:\.{0,2}\/|_blob\/|blob:|data:|https?:)/.test(replacement)
        ? leadingChar + replacement
        : isDirectoryMatch
          ? leadingChar + (directoryPrefix.startsWith("./") ? "./" : "") + replacement
          : leadingChar + directoryPrefix + replacement;
      if (growthBudget !== undefined) {
        const growth = rewritten.length - match.length;
        if (growth > growthBudget.left) return match;
        growth > 0 && (growthBudget.left -= growth);
      }
      return rewritten;
    },
  );
}

/** html 里 `<script src>` / `<link href>` 引用的、不在 knownPaths 里的 css / js 文件名（按文件名去重）。 */
export function getLinkedProjectFiles(html: string, knownPaths: Iterable<string>): string[] {
  const knownNames = new Set<string>();
  for (const knownPath of knownPaths) knownNames.add(knownPath.split("/").pop() ?? knownPath);
  const linkedNames = new Set<string>();
  const maskedHtml = maskHtmlRawContent(html, { bodies: "keep" });
  for (const linkMatch of maskedHtml.matchAll(
    /<(?:script|link)\b[^>]{0,1000}?\s(?:src|href)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/gi,
  )) {
    const linkPath =
      decodeHtmlAttributeEntities(linkMatch[1] ?? linkMatch[2] ?? linkMatch[3] ?? "").split(/[?#]/)[0] ?? "";
    if (linkPath === "" || /^(?:[a-z][a-z0-9+.-]*:|\/\/|#)/i.test(linkPath)) continue;
    const linkName = linkPath.split("/").pop() ?? linkPath;
    /\.(css|m?js|jsx|tsx)$/i.test(linkName) && !knownNames.has(linkName) && linkedNames.add(linkName);
  }
  return [...linkedNames];
}
