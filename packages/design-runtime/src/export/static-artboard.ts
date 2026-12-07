/** 独立 HTML 导出的静态副本：展开模板、内联 CSS 变量，并生成不依赖脚本的兜底结构。 */
import {
  camelToKebabCss,
  compileTemplateExpression,
  HtmlTagNormalizationFromEntriesValue,
  HtmlTagNormalizationSubscribers,
  kebabToCamelCase,
  ScCamelValue,
} from "../editor/html/tag-normalization";
import { evaluateTemplateExpression } from "../editor/template-expressions";
import { isDesignRuntimeSource } from "./asset-resolver";
import type { TemplateResource } from "./standalone-html";

/** 不进入静态副本的标签。 */
export const exportNonRenderedTags: ReadonlySet<string> = new Set(
  "script style textarea option title select canvas iframe video audio".split(" "),
);
/** 允许作为内容根的选择器；在安装时由标签归一化模块决定。 */
export var exportSafeContentSelector: string;
export const cssIdentifierTokenPattern = /-{0,2}[A-Za-z_][A-Za-z0-9_-]*/y;
export const unsafeCssPropertyPattern = /^(?:behavior|-moz-binding)$/i;
export const cssWhitespacePattern = /[ \t\n\r\f]/;
export const rootCssSelectorPattern = /^\s*(?::root|html)(?:\s*,\s*(?::root|html))*\s*$/;
export const cssCustomPropertyNamePattern = /^--[\w-]+$/;
export const cssCustomPropertyDeclarationPattern = /(--[\w-]+)\s*:/g;
export const cssCustomPropertyReferencePattern = /--[\w-]+/g;
export const exportMetadataTagPattern =
  /^(helmet|sc-helmet|noscript|script|style|template|link|meta)$/i;
export const staticCssDeclarationAtRulePattern =
  /^@(font-face|page|counter-style|font-palette-values|font-feature-values|property)\b/i;
export const dynamicCssMutationPattern =
  /setProperty\((?!\s*(['"`])[\w-]+\1\s*[,)])|--[\w-]*(['"`])\s*\+|--[\w-]*\$\{|\.cssText\s*\+?=(?!=)/;
export const interpolatedCssPropertyPattern = /--[\w-]*(['"`])\s*\+|--[\w-]*\$\{/;
export const externalExportAssetPattern = /^(?:[a-z][a-z0-9+.-]*:|\/\/)/i;
export const cssAssetUuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const unresolvedCssKeywordPattern =
  /^(initial|inherit|unset|revert|revert-layer)$/i;
export const cssVariablePrefixBoundaryPattern = /^$|[\s,(:;{/]/;
export const cssVariableSuffixBoundaryPattern = /^$|[\s,);}!/]/;
export const staticTemplateExpressionPattern = /\{\{([\s\S]+?)\}\}/g;
export const staticExportAttribute = "data-dc-static";
export const forbiddenStaticExportTagPattern =
  /^(helmet|sc-helmet|script|style|noscript|template|link|meta|base|title|iframe|frame|object|embed|audio|video|xmp|noembed|noframes|plaintext)$/i;
export const dynamicStaticExportAttributePattern =
  /^(on|style-|data-keyframes-|ref$|autofocus$)/i;
export const staticExportIdSuffix = "-dc-static";
export const exportSvgNamespace = "http://www.w3.org/2000/svg";
export const exportHtmlNamespace = "http://www.w3.org/1999/xhtml";
export const staticTemplateLiteralKeywords: ReadonlySet<string> = new Set([
  "true",
  "false",
  "null",
  "undefined",
]);
export const maxStaticExportTemplateLength = 512 * 1024;
export const importantVisibleCssPattern =
  /(?<![\w-])(?:display\s*:(?!\s*none\b)|all\s*:)[^;{}]*!\s*important/i;
export const dynamicStaticExportTagPattern = /^(sc-if|sc-for|dc-import|x-import)$/i;

/** `parseExportTweakMetadata` 的结果：属性默认值与预览配置。 */
export interface ExportTweakMetadata {
  props: Record<string, unknown> | null;
  preview: Record<string, unknown> | null;
}

/** 拆分后的一条 CSS 规则。 */
export interface CssRuleBlock {
  selector: string;
  body: string;
  clean: boolean;
}

/** 拆分后的一条 CSS 声明。 */
export interface CssDeclaration {
  name: string;
  value: string;
  balanced: boolean;
}

/** 去掉 CSS 里危险属性（`behavior`、`-moz-binding`）并在需要时把已知属性名改成 kebab 写法。 */
export function removeUnsafeCssDeclarations(css: string): string {
  let text = "",
    index = 0,
    bracketDepth = 0,
    flag = true,
    length = css.length;
  for (; index < length; ) {
    if (flag) {
      let cursor = index;
      for (; cursor < length && cssWhitespacePattern.test(css[cursor]!); )
        cursor++;
      if (css[cursor] === "/" && css[cursor + 1] === "*") {
        let commentEnd = css.indexOf("*/", cursor + 2),
          nextIndex = commentEnd < 0 ? length : commentEnd + 2;
        text += css.slice(index, nextIndex);
        index = nextIndex;
        continue;
      }
      flag = false;
      cssIdentifierTokenPattern.lastIndex = cursor;
      let identifierMatch = cssIdentifierTokenPattern.exec(css);
      if (identifierMatch) {
        let afterIdentifier = cursor + identifierMatch[0].length;
        for (;;) {
          for (; afterIdentifier < length && cssWhitespacePattern.test(css[afterIdentifier]!); )
            afterIdentifier++;
          if (css[afterIdentifier] !== "/" || css[afterIdentifier + 1] !== "*") break;
          let commentEnd = css.indexOf("*/", afterIdentifier + 2);
          afterIdentifier = commentEnd < 0 ? length : commentEnd + 2;
        }
        if (css[afterIdentifier] === ":") {
          let propertyName: string = camelToKebabCss(identifierMatch[0]);
          text +=
            css.slice(index, cursor) +
            (unsafeCssPropertyPattern.test(propertyName) ? identifierMatch[0] : propertyName);
          index = cursor + identifierMatch[0].length;
          continue;
        }
      }
    }
    let value = css[index]!;
    if (value === '"' || value === "'") {
      let valueStart = index + 1;
      for (; valueStart < length && css[valueStart] !== value; )
        valueStart += css[valueStart] === "\\" ? 2 : 1;
      text += css.slice(index, valueStart + 1);
      index = valueStart + 1;
      continue;
    }
    if (value === "/" && css[index + 1] === "*") {
      let commentEnd = css.indexOf("*/", index + 2),
        afterComment = commentEnd < 0 ? length : commentEnd + 2;
      text += css.slice(index, afterComment);
      index = afterComment;
      continue;
    }
    if (value === "\\") {
      text += css.slice(index, index + 2);
      index += 2;
      continue;
    }
    value === "(" || value === "{" || value === "["
      ? bracketDepth++
      : value === ")" || value === "}" || value === "]"
        ? (bracketDepth = Math.max(0, bracketDepth - 1))
        : value === ";" && bracketDepth === 0 && (flag = true);
    text += value;
    index++;
  }
  return text;
}

/** 读取脚本上的 Tweaks 元数据：`$preview` 是预览配置，其余键是属性默认值。 */
export function parseExportTweakMetadata(json: string | null | undefined): ExportTweakMetadata {
  if (!json)
    return {
      props: null,
      preview: null,
    };
  let value: unknown;
  try {
    value = JSON.parse(json);
  } catch {
    return {
      props: null,
      preview: null,
    };
  }
  if (!value || typeof value != "object" || Array.isArray(value))
    return {
      props: null,
      preview: null,
    };
  let metadata = value as Record<string, unknown>,
    previewMetadata =
      metadata.$preview && typeof metadata.$preview == "object"
        ? (metadata.$preview as Record<string, unknown>)
        : null,
    state: Record<string, unknown> = {};
  for (let key of Object.keys(metadata))
    key[0] !== "$" && (state[key] = metadata[key]);
  return {
    props: Object.keys(state).length ? state : null,
    preview: previewMetadata,
  };
}

/** 找到从 `start` 开始的引号字符串的结束位置；没有结束时返回源码长度。 */
export function scanQuotedStringEnd(source: string, start: number): number {
  let value = source[start];
  for (let cursor = start + 1; cursor < source.length; cursor++)
    if (source[cursor] === "\\") cursor++;
    else if (source[cursor] === value) return cursor;
  return source.length;
}

/** 把 CSS 拆成规则块；花括号不配平时 `clean` 为假。 */
export function splitCssRuleBlocks(css: string): CssRuleBlock[] {
  let items: CssRuleBlock[] = [],
    index = 0;
  for (; index < css.length; ) {
    let value = -1;
    for (let characterIndex = index; characterIndex < css.length; characterIndex++) {
      let character = css[characterIndex]!;
      if (character === '"' || character === "'")
        characterIndex = scanQuotedStringEnd(css, characterIndex);
      else if (character === "{") {
        value = characterIndex;
        break;
      }
    }
    if (value < 0) break;
    let selector = css
        .slice(index, value)
        .replace(/^(\s*@[^;{}]*;)+/, ""),
      count = 1,
      cursor = value + 1;
    for (; cursor < css.length && count > 0; cursor++) {
      let character = css[cursor]!;
      character === '"' || character === "'"
        ? (cursor = scanQuotedStringEnd(css, cursor))
        : character === "{"
          ? count++
          : character === "}" && count--;
    }
    items.push({
      selector: selector.trim(),
      body: css.slice(value + 1, count === 0 ? cursor - 1 : cursor),
      clean: count === 0 && !selector.includes(";"),
    });
    index = cursor;
  }
  return items;
}

/** 把规则正文拆成声明；值里有未配平的括号时 `balanced` 为假。 */
export function splitCssDeclarations(declarations: string): CssDeclaration[] {
  let items: CssDeclaration[] = [],
    index = 0,
    bracketDepth = 0,
    text = "",
    flag = false,
    callback = (endIndex: number): void => {
      let value = declarations.slice(index, endIndex),
        colonIndex = value.indexOf(":");
      colonIndex > 0 &&
        items.push({
          name: value.slice(0, colonIndex).trim(),
          value: value.slice(colonIndex + 1).trim(),
          balanced: bracketDepth === 0 && text === "" && !flag,
        });
    };
  for (let cursor = 0; cursor < declarations.length; cursor++) {
    let value = declarations[cursor]!;
    text !== ""
      ? value === "\\"
        ? cursor++
        : value === text && (text = "")
      : value === '"' || value === "'"
        ? (text = value)
        : value === "(" || value === "["
          ? bracketDepth++
          : value === ")" || value === "]"
            ? bracketDepth === 0
              ? (flag = true)
              : bracketDepth--
            : value === ";" &&
              bracketDepth === 0 &&
              (callback(cursor), (index = cursor + 1), (flag = false));
  }
  callback(declarations.length);
  return items;
}

/** 收集根元素与附加样式里能静态确定的 CSS 变量；有无法解析的依赖时返回空表。 */
export function collectStaticRootCssVariables(
  rootDocument: Document,
  additionalCss: readonly TemplateResource[],
): Map<string, string> {
  let entries = new Map<string, string>(),
    values = new Set<string>(),
    callback = (propertyName: string, propertyValue: string): void => {
      !cssCustomPropertyNamePattern.test(propertyName) ||
      propertyValue === "" ||
      unresolvedCssKeywordPattern.test(propertyValue) ||
      /!\s*important\s*$/i.test(propertyValue) ||
      (entries.has(propertyName) && entries.get(propertyName) !== propertyValue)
        ? values.add(propertyName)
        : entries.set(propertyName, propertyValue);
    },
    collectReferences = (cssText: string): void => {
      for (let match of cssText.matchAll(
        cssCustomPropertyDeclarationPattern,
      ))
        values.add(match[1]!);
    },
    collectAtRules = (cssText: string): void => {
      for (let match of cssText.matchAll(
        cssCustomPropertyReferencePattern,
      ))
        for (
          let variableName: string = match[0];
          variableName.startsWith("--");
          variableName = variableName.slice(1)
        )
          values.add(variableName);
    },
    collectDeclarations = (declarations: readonly CssDeclaration[]): void => {
      for (let declaration of declarations)
        declaration.name.startsWith("--") &&
          (declaration.balanced
            ? callback(declaration.name, declaration.value)
            : values.add(declaration.name));
    },
    scanCssText = (cssText: string): void => {
      collectReferences(cssText);
      for (let atRule of cssText.match(/@[^{};]*/g) ?? [])
        collectAtRules(atRule);
    },
    value = additionalCss
      .filter((resource: TemplateResource): boolean => resource.mime === "text/html")
      .map(
        (resource: TemplateResource): Document =>
          new DOMParser().parseFromString(resource.text, "text/html"),
      );
  if (
    hasUnresolvedExportDependencies(rootDocument, true) ||
    value.some(
      (resource: Document): boolean =>
        hasUnresolvedExportDependencies(resource, false),
    )
  )
    return new Map();
  for (let resource of additionalCss) {
    if (
      resource.mime === "text/css" &&
      hasNonGoogleFontsCssImports(
        resource.text.replace(/\/\*[\s\S]*?\*\//g, " "),
      )
    )
      return new Map();
    if (
      resource.mime !== "text/css" &&
      resource.mime !== "text/html" &&
      interpolatedCssPropertyPattern.test(resource.text)
    )
      return new Map();
  }
  for (let styleElement of Array.from(
    rootDocument.querySelectorAll("style"),
  )) {
    let cssText = (styleElement.textContent ?? "").replace(
        /\/\*[\s\S]*?\*\//g,
        " ",
      ),
      media = (styleElement.getAttribute("media") ?? "")
        .trim()
        .toLowerCase(),
      styleType = (styleElement.getAttribute("type") ?? "text/css")
        .trim()
        .toLowerCase();
    if (
      (media !== "" && media !== "all") ||
      styleType !== "text/css" ||
      styleElement.closest(
        "noscript, template, sc-if, sc-for, dc-import, x-import",
      ) !== null
    ) {
      scanCssText(cssText);
      continue;
    }
    for (let rule of splitCssRuleBlocks(cssText)) {
      if (
        !rule.clean ||
        rule.selector.startsWith("@") ||
        !rootCssSelectorPattern.test(rule.selector) ||
        rule.body.includes("{")
      ) {
        rule.selector.startsWith("@") && collectAtRules(rule.selector);
        staticCssDeclarationAtRulePattern.test(rule.selector) &&
          collectAtRules(rule.body);
        scanCssText(rule.body);
        continue;
      }
      collectDeclarations(splitCssDeclarations(rule.body));
    }
  }
  let scanDocument = (doc: Document, isRootDocument: boolean): void => {
    for (let element of Array.from(doc.querySelectorAll("*")))
      for (let attribute of Array.from(element.attributes))
        attribute.name === "style" && isRootDocument && element === doc.documentElement
          ? collectDeclarations(splitCssDeclarations(attribute.value))
          : attribute.name === "style"
            ? collectReferences(attribute.value)
            : collectAtRules(attribute.name + " " + attribute.value);
    for (let script of Array.from(doc.querySelectorAll("script")))
      collectAtRules(script.textContent ?? "");
    for (let styleElement of Array.from(
      doc.querySelectorAll("template"),
    ))
      collectAtRules(styleElement.innerHTML);
  };
  scanDocument(rootDocument, true);
  for (let document of value) {
    for (let styleElement of Array.from(
      document.querySelectorAll("style"),
    ))
      scanCssText((styleElement.textContent ?? "").replace(/\/\*[\s\S]*?\*\//g, " "));
    scanDocument(document, false);
  }
  for (let resource of additionalCss)
    resource.mime === "text/css"
      ? scanCssText(resource.text)
      : resource.mime !== "text/html" && collectAtRules(resource.text);
  for (let variableName of values) entries.delete(variableName);
  for (let flag = true; flag; ) {
    flag = false;
    for (let [variableName, expression] of entries)
      for (let reference of expression.matchAll(/var\(\s*(--[\w-]+)/gi))
        if (
          !entries.has(reference[1]!) ||
          cssVariableReferencesProperty(entries, reference[1]!, variableName)
        ) {
          entries.delete(variableName);
          flag = true;
          break;
        }
  }
  return entries;
}

/** 是否是 Google Fonts 的 CSS 地址。 */
export function isGoogleFontsCssUrl(url: string): boolean {
  return /^https:\/\/fonts\.googleapis\.com\//i.test(url.trim());
}

/** CSS 里是否有非 Google Fonts 的 `@import`。 */
export function hasNonGoogleFontsCssImports(css: string): boolean {
  return Array.from(
    css.matchAll(/@import\s*(?:url\()?\s*["']?([^"')\s;]+)/gi),
  ).some((entry): boolean => !isGoogleFontsCssUrl(entry[1]!));
}

/** 页面是否有导出时无法静态解析的依赖（外部样式、脚本或动态 CSS）。 */
export function hasUnresolvedExportDependencies(
  document: Document,
  files: boolean,
): boolean {
  if (hasExternalExportStylesheets(document)) return true;
  for (let value of Array.from(
    document.querySelectorAll("x-import"),
  ))
    for (let attributeName of ["from", "src", "import"])
      if (
        (value.getAttribute(attributeName) ?? "")
          .split(/\s+/)
          .some(
            (url: string): boolean =>
              externalExportAssetPattern.test(url),
          )
      )
        return true;
  for (let value of Array.from(
    document.querySelectorAll("script"),
  ))
    if (value.hasAttribute("src")) {
      if (
        (files || value.closest("helmet, sc-helmet") !== null) &&
        !cssAssetUuidPattern.test(value.getAttribute("src") ?? "")
      )
        return true;
    } else if (dynamicCssMutationPattern.test(value.textContent ?? ""))
      return true;
  return false;
}

/** 页面是否链接或 `@import` 了导出读不到的外部样式表（Google Fonts 除外）。 */
export function hasExternalExportStylesheets(document: Document): boolean {
  for (let value of Array.from(
    document.querySelectorAll("link[href]"),
  ))
    if (
      /\bstylesheet\b/i.test(value.getAttribute("rel") ?? "") &&
      !isGoogleFontsCssUrl(value.getAttribute("href") ?? "")
    )
      return true;
  return Array.from(document.querySelectorAll("style")).some(
    (styleElement): boolean =>
      hasNonGoogleFontsCssImports(
        (styleElement.textContent ?? "").replace(/\/\*[\s\S]*?\*\//g, " "),
      ),
  );
}

/** CSS 变量 `property` 是否（直接或间接）引用 `target`。 */
export function cssVariableReferencesProperty(
  variables: ReadonlyMap<string, string>,
  property: string,
  target: string,
  visited: Set<string> = new Set(),
): boolean {
  if (property === target) return true;
  if (visited.has(property)) return false;
  visited.add(property);
  for (let value of (variables.get(property) ?? "").matchAll(
    /var\(\s*(--[\w-]+)/gi,
  ))
    if (cssVariableReferencesProperty(variables, value[1]!, target, visited))
      return true;
  return false;
}

/** 用能静态确定的变量替换 `var(...)`；递归深度超过 8 层时原样保留。 */
export function substituteStaticCssVariables(
  css: string,
  variables: ReadonlyMap<string, string>,
  depth = 0,
): string {
  if (depth > 8) return css;
  let text = "",
    index = 0;
  for (; index < css.length; ) {
    let value = css[index]!;
    if (value === "/" && css[index + 1] === "*") {
      let commentEnd = css.indexOf("*/", index + 2),
        nextIndex = commentEnd < 0 ? css.length : commentEnd + 2;
      text += css.slice(index, nextIndex);
      index = nextIndex;
      continue;
    }
    if (value === '"' || value === "'") {
      let quoteEnd = scanQuotedStringEnd(css, index);
      text += css.slice(index, quoteEnd + 1);
      index = quoteEnd + 1;
      continue;
    }
    if (/^url\(\s*[^"'\s)]/i.test(css.slice(index, index + 24))) {
      let closeParenIndex = css.indexOf(")", index),
        nextIndex = closeParenIndex < 0 ? css.length : closeParenIndex + 1;
      text += css.slice(index, nextIndex);
      index = nextIndex;
      continue;
    }
    if (
      css.slice(index, index + 4).toLowerCase() !== "var(" ||
      /[\w-]/.test(css[index - 1] ?? " ")
    ) {
      text += value;
      index++;
      continue;
    }
    let parenDepth = 0,
      cursor = index + 4;
    for (; cursor < css.length; cursor++) {
      let character = css[cursor]!;
      if (character === "/" && css[cursor + 1] === "*") {
        let commentEnd = css.indexOf("*/", cursor + 2);
        cursor = commentEnd < 0 ? css.length : commentEnd + 1;
      } else if (character === '"' || character === "'")
        cursor = scanQuotedStringEnd(css, cursor);
      else if (character === "(") parenDepth++;
      else if (character === ")") {
        if (parenDepth === 0) break;
        parenDepth--;
      }
    }
    if (cursor >= css.length) {
      text += css.slice(index);
      break;
    }
    let variableExpression = css.slice(index + 4, cursor),
      fallbackIndex = variableExpression.indexOf(","),
      variableName = (
        fallbackIndex < 0 ? variableExpression : variableExpression.slice(0, fallbackIndex)
      ).trim(),
      entry = variables.get(variableName),
      fallbackValue =
        cssVariablePrefixBoundaryPattern.test(css[index - 1] ?? "") &&
        cssVariableSuffixBoundaryPattern.test(css[cursor + 1] ?? "");
    text +=
      entry === undefined || !fallbackValue
        ? css.slice(index, cursor + 1)
        : substituteStaticCssVariables(entry, variables, depth + 1);
    index = cursor + 1;
  }
  return text;
}

/** 转义样式标签的结束标记，避免内联 CSS 截断 `<style>`。 */
export function escapeStaticExportStyleTag(css: string): string {
  return css.replace(/<\/(style)/gi, "<\\/$1");
}

/** 读取 `<script data-dc-script>` 上的 Tweaks 默认值，去掉运行时会改写的属性。 */
export function collectStaticExportTweakValues(document: Document): Record<string, unknown> {
  let element = document.querySelector("script[data-dc-script]"),
    { props: value } = parseExportTweakMetadata(
      element?.getAttribute("data-props") ?? null,
    ),
    state: Record<string, unknown> = {};
  for (let [name, entry] of Object.entries(value ?? {}))
    entry !== null &&
      typeof entry == "object" &&
      (entry as Record<string, unknown>).default !== undefined &&
      (state[name] = (entry as Record<string, unknown>).default);
  let values = new Set(
    Object.keys(state).filter(
      (name: string): boolean => state[name] === null,
    ),
  );
  for (let name of mutatedRenderValueNames(
    element?.textContent ?? "",
    Object.keys(state),
    values,
  ))
    delete state[name];
  return state;
}

/** 找出渲染逻辑会改写的 Tweaks 属性名。 */
export function mutatedRenderValueNames(
  source: string,
  names: readonly string[],
  values: ReadonlySet<string>,
): Set<string> {
  let mutatedNames = new Set<string>();
  if (!/\brenderVals\b/.test(source)) return mutatedNames;
  let value = maskStaticTemplateJavaScript(source);
  if (value === null) return new Set(names);
  let callback = (operator: string): boolean =>
      /^(?:[-+*/%&|^]|\*\*|<<|>>>?|&&|\|\||\?\?)?=(?![=>])/.test(operator) ||
      /^(?:\+\+|--|of\b|in\b)/.test(operator),
    isMutationExpression = (expression: string): boolean =>
      /^(?:(?:\.[A-Za-z_$][\w$]*|\[[^\]]*\])+\s*(?:[-+*/%&|^]|\*\*|<<|>>>?|&&|\|\||\?\?)?=(?![=>])|(?:\.[A-Za-z_$][\w$]*|\[[^\]]*\])*\.(?:push|pop|shift|unshift|splice|sort|reverse|fill|copyWithin)\s*\()/.test(
        expression,
      ),
    knownNames = new Set<string>(["this.props"]);
  for (let match of value.matchAll(
    /\b(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=\s*this\.props\s*(?=[;,\n)]|$)/g,
  ))
    (
      value.match(
        new RegExp(
          "(?<![\\w$.])" +
            match[1]!.replace(/\$/g, "\\$") +
            "\\s*(?:[-+*/%&|^]|\\*\\*|<<|>>>?|&&|\\|\\||\\?\\?)?=(?![=>])",
          "g",
        ),
      ) ?? []
    ).length === 1 && knownNames.add(match[1]!);
  /[{,]\s*props\s*[},][^=]*=\s*this\b/.test(value) &&
    !/(?<![\w$.])props\s*=(?![=>])/.test(value) &&
    knownNames.add("props");
  if (
    Array.from(knownNames).some(
      (name: string): boolean =>
        value!.includes("Object.assign(" + name + ",") ||
        value!.includes("Object.assign(" + name + ")") ||
        new RegExp(
          "\\bin\\s+" + name.replace(/[$.]/g, "\\$&") + "\\s*\\)",
        ).test(value!),
    )
  )
    return new Set(names);
  let isMutatedName = (name: string, operator: string): boolean => {
      let match =
        /^\(?\s*([A-Za-z_$][\w$]*(?:\.[A-Za-z_$][\w$]*)*)\.([A-Za-z_$][\w$]*)\s*(\?\?\s*(?:'[\w$]*'|"[\w$]*"|``|\[[^\]A-Za-z_$]*\]|-?\d+(?:\.\d+)?|true|false|null|undefined)\s*)?\)?$/.exec(
          name.trim(),
        );
      return (
        match !== null &&
        match[2] === operator &&
        knownNames.has(match[1]!) &&
        !(match[3] !== undefined && values.has(operator))
      );
    },
    declarationPattern = /\b(?:const|let|var)$/,
    mutationNames = new Set<string>(
      Array.from(
        value.matchAll(
          /\b(?:const|let|var)\s*\{([^{}=]*)\}\s*=\s*([\w$.]+)/g,
        ),
      ).flatMap(
        (match): string[] =>
          knownNames.has(match[2]!)
            ? match[1]!
                .split(",")
                .map((name: string): string => name.trim())
            : [],
      ),
    );
  for (let name of names) {
    if (!/^[A-Za-z_$][\w$]*$/.test(name)) continue;
    let namePattern = new RegExp(
        "(?<![\\w$])" + name.replace(/\$/g, "\\$") + "(?![\\w$])",
        "g",
      ),
      isKnownName = mutationNames.has(name);
    Array.from(value.matchAll(namePattern)).some((match): boolean => {
      let prefix = value!
          .slice(Math.max(0, match.index! - 240), match.index)
          .trimEnd(),
        suffix = value!
          .slice(match.index! + name.length)
          .trimStart();
      if (/['"`]$/.test(prefix)) {
        let expression = suffix.slice(1).trimStart();
        return expression.startsWith(":")
          ? !isMutatedName(
              expression.slice(1, scanJavaScriptExpressionEnd(expression, 1)),
              name,
            )
          : expression.startsWith("]")
            ? callback(expression.slice(1).trimStart())
              ? true
              : !knownNames.has(
                  /[\w$.]*$/.exec(
                    prefix.slice(0, -1).replace(/\s*\[\s*$/, ""),
                  )![0],
                )
            : false;
      }
      if (callback(suffix) || /(?:\+\+|--)$/.test(prefix)) {
        let expression =
          /^=(?![=>])/.test(suffix) && declarationPattern.test(prefix)
            ? suffix.slice(1)
            : null;
        return expression === null ||
          !isMutatedName(
            expression.slice(0, scanJavaScriptExpressionEnd(expression, 0)),
            name,
          )
          ? true
          : ((isKnownName = true), false);
      }
      return /^(?:,[^=;{}]*)?[}\]]\s*=(?![=>])/.test(suffix) &&
        !/\b(?:const|let|var)\s*[{[][^{}[\]]*$/.test(prefix)
        ? true
        : prefix.endsWith(".")
          ? !knownNames.has(/[\w$.]*$/.exec(prefix.slice(0, -1))![0]) ||
            /\bdelete\s*[\w$.]*$/.test(prefix) ||
            isMutationExpression(suffix)
          : suffix.startsWith(":")
            ? !isMutatedName(
                suffix.slice(1, scanJavaScriptExpressionEnd(suffix, 1)),
                name,
              )
            : !isKnownName || isMutationExpression(suffix);
    }) && mutatedNames.add(name);
  }
  return mutatedNames;
}

/** 把 JS 字符串、注释与正则替换成占位，以便安全扫描标识符；无法解析时返回 null。 */
export function maskStaticTemplateJavaScript(source: string): string | null {
  let text = "";
  for (let index = 0; index < source.length; index++) {
    let value = source[index]!;
    if (value === "/" && source[index + 1] === "/") {
      let commentStart = source.indexOf(
        `
`,
        index,
      );
      index = commentStart < 0 ? source.length : commentStart - 1;
      text += " ";
    } else if (value === "/" && source[index + 1] === "*") {
      let commentEnd = source.indexOf("*/", index + 2);
      if (commentEnd < 0) return null;
      index = commentEnd + 1;
      text += " ";
    } else if (
      value === "/" &&
      /(?:^|[(,=:[!&|?{};+\-*%<>~^]|\breturn|\btypeof|\bcase)\s*$/.test(text)
    ) {
      let cursor = index + 1;
      for (
        let flag = false;
        cursor < source.length &&
        (flag || source[cursor] !== "/") &&
        source[cursor] !==
          `
`;
        cursor++
      )
        source[cursor] === "\\"
          ? cursor++
          : source[cursor] === "["
            ? (flag = true)
            : source[cursor] === "]" && (flag = false);
      if (source[cursor] !== "/") return null;
      text += "/ /";
      index = cursor;
    } else if (value === '"' || value === "'" || value === "`") {
      let quoteEnd = scanQuotedStringEnd(source, index);
      if (quoteEnd >= source.length) return null;
      let identifier = source.slice(index + 1, quoteEnd);
      text +=
        value + (/^[A-Za-z_$][\w$]*$/.test(identifier) ? identifier : "") + value;
      index = quoteEnd;
    } else
      value === "?" &&
      source[index + 1] === "." &&
      !/\d/.test(source[index + 2] ?? "")
        ? ((text += "."), index++)
        : (text += value);
  }
  return text;
}

/** 找出一条 JS 表达式的结束位置（括号配平后遇到逗号、分号或闭括号）。 */
export function scanJavaScriptExpressionEnd(
  source: string,
  start: number,
): number {
  let index = 0;
  for (; start < source.length; start++) {
    let value = source[start]!;
    if (value === "(" || value === "[" || value === "{") index++;
    else if (value === ")" || value === "]" || value === "}") {
      if (index === 0) return start;
      index--;
    } else if ((value === "," || value === ";") && index === 0) return start;
  }
  return start;
}

/** 把模板插值结果转成字符串；字符串/数字直接转换，数组拼接可转换项，其余返回 null。 */
export function staticTemplateValueString(templateValue: unknown): string | null {
  return typeof templateValue == "string" || typeof templateValue == "number"
    ? String(templateValue)
    : Array.isArray(templateValue)
      ? templateValue
          .filter(
            (candidateValue: unknown): candidateValue is string | number =>
              typeof candidateValue == "string" || typeof candidateValue == "number",
          )
          .join("")
      : null;
}

/**
 * 展开静态副本的模板：处理 `{{ }}`、`sc-if` 与 `sc-for`，并去掉运行时专用的属性。
 * `values` 是待展开的节点树，`templateOptions` 是插值作用域。正文有无法转换的文本时返回 null。
 */
export function interpolateStaticExportTemplate(
  template: Document,
  values: Node,
  templateOptions: Record<string, unknown>,
): { nodes: Node[]; resolved: number } | null {
  let index = 0,
    callback = (expression: string, scope: Record<string, unknown>): boolean => {
      let value = Array.from(
        expression
          .replace(/'[^']*'|"[^"]*"/g, "")
          .matchAll(/(?<![\w$.])[A-Za-z_$][\w$]*/g),
        (match): string => match[0],
      ).filter(
        (keyword: string): boolean =>
          !staticTemplateLiteralKeywords.has(keyword),
      );
      return value.every(
        (key: string): boolean =>
          Object.prototype.hasOwnProperty.call(scope, key),
      )
        ? (value.length > 0 && index++, true)
        : false;
    },
    evaluateExpression = (
      expression: string,
      scope: Record<string, unknown>,
    ): { v: unknown; known: boolean } => {
      let flag = true;
      for (let value of expression.matchAll(
        staticTemplateExpressionPattern,
      ))
        flag = callback(value[1]!, scope) && flag;
      return {
        v: compileTemplateExpression(expression)(scope),
        known: flag,
      };
    },
    renderNode = (
      text: string,
      scope: Record<string, unknown>,
      renderContext: boolean | undefined,
    ): Node[] =>
      text.includes("{{")
        ? text
            .split(staticTemplateExpressionPattern)
            .flatMap((part: string, partIndex: number): Node[] => {
              if (!(partIndex & 1))
                return part === "" ? [] : [template.createTextNode(part)];
              if (!callback(part, scope))
                return [template.createTextNode("{{" + part + "}}")];
              let value = staticTemplateValueString(
                evaluateTemplateExpression(scope, part),
              );
              if (value === null) return [];
              if (!renderContext) return [template.createTextNode(value)];
              let interpolationNode = template.createElement("span");
              interpolationNode.setAttribute("class", "sc-interp");
              interpolationNode.textContent = value;
              return [interpolationNode];
            })
        : [template.createTextNode(text)],
    renderChildren = (element: Element, scope: Record<string, unknown>): Node[] =>
      Array.from(element.childNodes).flatMap(
        (child: ChildNode): Node[] =>
          renderElement(
            child,
            scope,
            (element.namespaceURI ?? exportHtmlNamespace) ===
              exportHtmlNamespace && element.localName !== "textarea",
          ),
      ),
    renderElement = (
      node: Node,
      scope: Record<string, unknown>,
      renderContext: boolean | undefined,
    ): Node[] => {
      if (node.nodeType === 3)
        return renderNode((node as CharacterData).nodeValue ?? "", scope, renderContext);
      if (node.nodeType !== 1) return [];
      let value = node as Element,
        tagName = value.localName.toLowerCase();
      if (
        forbiddenStaticExportTagPattern.test(tagName) ||
        value.hasAttribute(staticExportAttribute)
      )
        return [];
      if (tagName === "sc-if") {
        let { v: evaluatedValue, known: isKnown } = evaluateExpression(
          value.getAttribute("value") ?? "",
          scope,
        );
        return (isKnown ? evaluatedValue : value.hasAttribute("value"))
          ? renderChildren(value, scope)
          : [];
      }
      if (tagName === "sc-for") {
        let { v: evaluatedValues, known: isKnown } = evaluateExpression(
            value.getAttribute("list") ?? "",
            scope,
          ),
          itemName = value.getAttribute("as") || "item";
        return !isKnown || !Array.isArray(evaluatedValues)
          ? renderChildren(value, scope)
          : evaluatedValues.flatMap(
              (item: unknown, itemIndex: number): Node[] =>
                renderChildren(value, {
                  ...scope,
                  [itemName]: item,
                  $index: itemIndex,
                }),
            );
      }
      let outputTag = HtmlTagNormalizationFromEntriesValue[tagName],
        outputElement: Element =
          outputTag === undefined
            ? (value.cloneNode(false) as Element)
            : template.createElement(outputTag);
      for (let attribute of Array.from(outputElement.attributes))
        outputElement.removeAttribute(attribute.name);
      for (let { name: attributeName, value: attributeValue } of Array.from(
        value.attributes,
      )) {
        let normalizedAttributeName = attributeName.startsWith(ScCamelValue)
          ? kebabToCamelCase(
              attributeName.slice(ScCamelValue.length),
            )
          : attributeName;
        if (
          dynamicStaticExportAttributePattern.test(normalizedAttributeName) ||
          (tagName === "x-import" && /^(from|src|import)$/.test(normalizedAttributeName))
        )
          continue;
        let normalizedValue: unknown = attributeValue;
        (attributeValue.includes("{{") &&
          ((normalizedValue = evaluateExpression(attributeValue, scope).v),
          typeof normalizedValue == "string" && normalizedValue.includes("<"))) ||
          (typeof normalizedValue == "string" || typeof normalizedValue == "number"
            ? outputElement.setAttribute(
                normalizedAttributeName,
                normalizedAttributeName === "style"
                  ? removeUnsafeCssDeclarations(String(normalizedValue))
                  : String(normalizedValue),
              )
            : typeof normalizedValue == "boolean" && /^(data-|aria-)/.test(normalizedAttributeName)
              ? outputElement.setAttribute(normalizedAttributeName, String(normalizedValue))
              : normalizedValue === true && outputElement.setAttribute(normalizedAttributeName, ""));
      }
      for (let child of renderChildren(value, scope))
        outputElement.appendChild(child);
      return [outputElement];
    },
    items: Node[] = [];
  for (let value of Array.from(values.childNodes)) {
    if (value.nodeType === 3 && (value.nodeValue ?? "").trim() !== "")
      return null;
    items.push(...renderElement(value, templateOptions, true));
  }
  return {
    nodes: items,
    resolved: index,
  };
}

/** 给 SVG 里被 `url(#id)` 或 `href="#id"` 引用的元素加上后缀，避免与页面其他元素冲突。 */
export function collectReferencedElementIds(element: Element): void {
  let items: Element[] = [
      element,
      ...Array.from(element.querySelectorAll("*")),
    ],
    values = new Set<string>();
  for (let value of items)
    for (let { name: attributeName, value: attributeValue } of Array.from(
      value.attributes,
    )) {
      for (let referenceMatch of attributeValue.matchAll(
        /url\(\s*['"]?#([^'")\s]+)/g,
      ))
        values.add(referenceMatch[1]!);
      (attributeName === "href" || attributeName === "xlink:href") &&
        attributeValue.startsWith("#") &&
        values.add(attributeValue.slice(1));
    }
  let referencedIds = new Set<string>(
    items
      .filter(
        (svgElement: Element): boolean =>
          svgElement.namespaceURI === exportSvgNamespace &&
          values.has(svgElement.getAttribute("id") ?? ""),
      )
      .map((svgNode: Element): string => svgNode.getAttribute("id")!),
  );
  if (referencedIds.size !== 0)
    for (let value of items)
      for (let { name: attributeName, value: attributeValue } of Array.from(
        value.attributes,
      )) {
        let normalizedValue = attributeValue.replace(
          /url\(\s*(['"]?)#([^'")\s]+)\1\s*\)/g,
          (referenceValue: string, prefix: string, idPrefix: string): string =>
            referencedIds.has(idPrefix)
              ? "url(" +
                prefix +
                "#" +
                idPrefix +
                staticExportIdSuffix +
                prefix +
                ")"
              : referenceValue,
        );
        (attributeName === "href" || attributeName === "xlink:href") &&
          referencedIds.has(attributeValue.slice(1)) &&
          attributeValue.startsWith("#") &&
          (normalizedValue = attributeValue + staticExportIdSuffix);
        attributeName === "id" &&
          value.namespaceURI === exportSvgNamespace &&
          referencedIds.has(attributeValue) &&
          (normalizedValue = attributeValue + staticExportIdSuffix);
        normalizedValue !== attributeValue && value.setAttribute(attributeName, normalizedValue);
      }
}

/** 画板顶层元素是否有 `!important` 的显示声明，可能让静态副本与画板同时出现。 */
export function hasImportantStaticVisibilityStyles(
  document: Document,
  stage: Element,
): boolean {
  let value = Array.from(stage.children).filter(
    (element: Element): boolean => !element.hasAttribute(staticExportAttribute),
  );
  if (
    value.some(
      (element: Element): boolean =>
        importantVisibleCssPattern.test(element.getAttribute("style") ?? ""),
    )
  )
    return true;
  let callback = (cssText: string): boolean =>
    splitCssRuleBlocks(cssText).some((rule: CssRuleBlock): boolean => {
      if (
        !importantVisibleCssPattern.test(rule.body) ||
        staticCssDeclarationAtRulePattern.test(rule.selector) ||
        /^@(-\w+-)?keyframes\b/i.test(rule.selector)
      )
        return false;
      if (rule.selector.startsWith("@")) return callback(rule.body);
      if (rule.body.includes("{")) return true;
      try {
        return value.some(
          (element: Element): boolean => element.matches(rule.selector),
        );
      } catch {
        return true;
      }
    });
  return Array.from(document.querySelectorAll("style"))
    .filter(
      (element: Element): boolean =>
        element.closest("[" + staticExportAttribute + "]") === null,
    )
    .some(
      (styleElement: Element): boolean =>
        callback((styleElement.textContent ?? "").replace(/\/\*[\s\S]*?\*\//g, " ")),
    );
}

/** 生成不依赖脚本的静态副本；无法安全生成时打印原因并返回 null。 */
export function buildStaticArtboardCopy(
  document: Document,
  stage: Element,
): Element | null {
  for (let child of Array.from(stage.children).filter(
    (node: Element): boolean => node.hasAttribute(staticExportAttribute),
  ))
    child.remove();
  if (!stage.innerHTML.includes("{{")) return null;
  let callback = (node: string): null => (
      console.info(
        "[design/export] This export has no static copy of the board (tweak values filled in, for importers that run no script): " +
          node,
      ),
      null
    ),
    value = interpolateStaticExportTemplate(
      document,
      stage,
      collectStaticExportTweakValues(document),
    );
  if (value === null)
    return callback(
      "the board has text directly inside <x-dc>, outside any element; wrap that text in an element to include the copy",
    );
  if (value.resolved === 0) return null;
  let elements = value.nodes.filter(
    (node: Node): node is Element => node.nodeType === 1,
  );
  if (elements.length === 0) return null;
  let container: Element, fallbackNodes: Node[];
  if (
    elements.length === 1 &&
    value.nodes.every(
      (node: Node): boolean =>
        node === elements[0] || (node.nodeValue ?? "").trim() === "",
    )
  ) {
    container = elements[0]!;
    fallbackNodes = value.nodes;
  } else {
    container = document.createElement("div");
    for (let node of value.nodes) container.appendChild(node);
    fallbackNodes = [container];
  }
  collectReferencedElementIds(container);
  let conditionalElement = document.createElement("sc-if");
  conditionalElement.setAttribute(staticExportAttribute, "");
  conditionalElement.setAttribute("value", "{{ false }}");
  let styleElement = document.createElement("style");
  styleElement.textContent =
    "x-dc>*{display:none!important}x-dc>[" +
    staticExportAttribute +
    "]{display:block!important}";
  conditionalElement.appendChild(styleElement);
  for (let node of fallbackNodes) conditionalElement.appendChild(node);
  return conditionalElement.outerHTML.length > maxStaticExportTemplateLength
    ? callback("the copy would be over 512K characters, too large to include")
    : hasExternalExportStylesheets(document)
      ? callback(
          "the page links or @imports a stylesheet the export cannot read, so it cannot tell whether the board would stay hidden behind the copy; inline or remove that stylesheet to include the copy",
        )
      : (stage.appendChild(conditionalElement),
        hasImportantStaticVisibilityStyles(document, stage)
          ? (conditionalElement.remove(),
            callback(
              "one of the board's top-level elements has a display or all declaration marked !important (inline or in a stylesheet), which could show the board beside the copy; drop the !important to include the copy",
            ))
          : container);
}

/**
 * 准备静态画板导出：把能确定的 CSS 变量内联、去掉画布元数据、添加画布尺寸 meta，
 * 并在允许时为不执行脚本的导入方生成静态副本。
 */
export function prepareStaticArtboardExport(
  document: Document,
  artboard: { w: number; h: number; label?: string },
  additionalCss: readonly TemplateResource[] = [],
): void {
  let value = String(Math.max(1, Math.round(artboard.w))),
    canvasHeight = String(Math.max(1, Math.round(artboard.h))),
    cssVariables = collectStaticRootCssVariables(document, additionalCss);
  if (cssVariables.size > 0) {
    for (let styleElement of Array.from(
      document.querySelectorAll("style"),
    )) {
      let styleText = styleElement.textContent ?? "";
      styleText.includes("var(") &&
        (styleElement.textContent = escapeStaticExportStyleTag(
          substituteStaticCssVariables(styleText, cssVariables),
        ));
    }
    for (let styleElementNode of Array.from(
      document.querySelectorAll('[style*="var("]'),
    ))
      styleElementNode.setAttribute(
        "style",
        substituteStaticCssVariables(
          styleElementNode.getAttribute("style") ?? "",
          cssVariables,
        ),
      );
  }
  let element = document.querySelector("x-dc");
  for (let styleElementNode of Array.from(
    document.querySelectorAll(
      '[data-canvas-width], [data-canvas-height], [data-document-role="page"]',
    ),
  ))
    for (let attributeName of [
      "data-canvas-width",
      "data-canvas-height",
      "data-document-role",
    ])
      styleElementNode.removeAttribute(attributeName);
  for (let removableElement of Array.from(
    document.head.querySelectorAll('meta[name^="hz:"]'),
  ))
    removableElement.remove();
  let contentElements: Element[] =
      element === null
        ? []
        : Array.from(element.children).filter(
            (candidateElement: Element): boolean =>
              !exportMetadataTagPattern.test(candidateElement.tagName) &&
              !candidateElement.hasAttribute(staticExportAttribute),
          ),
    canvasElement: Element =
      contentElements.length === 1 &&
      !dynamicStaticExportTagPattern.test(contentElements[0]!.localName)
        ? contentElements[0]!
        : document.body;
  canvasElement.setAttribute("data-canvas-width", value);
  canvasElement.setAttribute("data-canvas-height", canvasHeight);
  let existingCanvas: Element | null = null;
  if (
    element !== null &&
    additionalCss.some(
      (resource: TemplateResource): boolean =>
        /javascript/i.test(resource.mime) &&
        isDesignRuntimeSource(resource.text),
    )
  )
    try {
      existingCanvas = buildStaticArtboardCopy(document, element);
    } catch {
      for (let exportChild of Array.from(element.children).filter(
        (child: Element): boolean =>
          child.hasAttribute(staticExportAttribute),
      ))
        exportChild.remove();
      console.warn(
        "[design/export] Building the static copy of the board for importers that run no script failed; exported without it",
      );
    }
  let hasCanvas =
      existingCanvas !== null && existingCanvas.hasAttribute("data-canvas-width"),
    pageElement = hasCanvas ? existingCanvas! : canvasElement;
  pageElement.setAttribute("data-document-role", "page");
  let pageLabel = artboard.label?.trim() ?? "";
  pageLabel !== "" &&
    (pageElement.getAttribute("data-label") ?? "").trim() === "" &&
    pageElement.setAttribute("data-label", pageLabel);
  for (let [metaName, metaContent] of [
    [
      "hz:slide-selector",
      hasCanvas ? ":not(x-dc)>[data-canvas-width]" : "[data-canvas-width]",
    ],
    ["hz:canvas-width", value],
    ["hz:canvas-height", canvasHeight],
  ] as const) {
    let metaElement = document.createElement("meta");
    metaElement.setAttribute("name", metaName);
    metaElement.setAttribute("content", metaContent);
    document.head.appendChild(metaElement);
  }
}

// 保留 install（spec 例外 ② 跨模块读取：读取其他模块的 HtmlTagNormalizationSubscribers）
export function installExportStaticArtboard(): () => void {
  return () => {
    exportSafeContentSelector =
      ":not(" + [...HtmlTagNormalizationSubscribers].join(",") + ")";
  };
}
