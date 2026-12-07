/** Restored application module; prepare first, initialize in original order. */
import { evaluateTemplateExpression, type TemplateScope } from "../template-expressions";

const ScCamelValue = "sc-camel-";
const HtmlTagNormalizationSubscribers: Set<string> = new Set(
  "a abbr b bdi bdo br cite code del dfn em i ins kbd mark q s samp small span strike strong sub sup u var wbr".split(
    " ",
  ),
);
const HtmlTagNormalizationSelectTableTbodyConfig = {
  select: "sc-raw-select",
  table: "sc-raw-table",
  tbody: "sc-raw-tbody",
  thead: "sc-raw-thead",
  tfoot: "sc-raw-tfoot",
  tr: "sc-raw-tr",
  td: "sc-raw-td",
  th: "sc-raw-th",
  caption: "sc-raw-caption",
};
var HtmlTagNormalizationFromEntriesValue: { [k: string]: string; };
const booleanAttributes: Set<string> = new Set(
  "allowFullScreen async autoFocus autoPlay checked controls default defer disabled disablePictureInPicture disableRemotePlayback formNoValidate hidden itemScope loop multiple muted noModule noValidate open playsInline readOnly required reversed scoped seamless selected".split(
    " ",
  ),
);
const HtmlTagNormalizationCss = `(?:[^>"']|"[^"]*"|'[^']*')*`;
var selfClosingImportPattern: RegExp;
const tagAttributesPattern = `(?:=\\s*"[^"]*"|=\\s*'[^']*'|=(?!\\s*["'])|[^>=])*`;
var htmlAttributeTagPattern: RegExp;
const HtmlTagNormalizationAZaZPattern = /=\s*"[^"]*"|=\s*'[^']*'|(\s)([a-z]+[A-Z][A-Za-z0-9]*)(?=\s*=)/g;
function encodeCamelCaseAttributes(html: string): string {
  let encodeTag = (tagText: string): string =>
    tagText.replace(
      HtmlTagNormalizationAZaZPattern,
      (matchedText: string, leadingSpace: string, attributeName: string): string =>
        attributeName === undefined
          ? matchedText
          : leadingSpace +
            ScCamelValue +
            attributeName.replace(
              /[A-Z]/g,
              (letter: string): string => "-" + letter.toLowerCase(),
            ),
    );
  return html.replace(
    htmlAttributeTagPattern,
    (
      matchedText: string,
      commentText: string,
      rawTextOpenTag: string,
      rawTextTagName: string,
      rawTextRest: string,
    ): string =>
      commentText !== undefined
        ? matchedText
        : rawTextOpenTag
          ? encodeTag(rawTextOpenTag) + rawTextRest
          : encodeTag(matchedText),
  );
}
function toParserHtml(html: string): string;
function toParserHtml(html?: string): string;
function toParserHtml(html?: string): string {
  // 保持原实现：缺失 html 时与原来一样在读取时抛错。
  html = html!.replace(
    selfClosingImportPattern,
    (matchedText: string, tagName: string, attributes: string): string =>
      "<" + tagName + attributes + "></" + tagName + ">",
  );
  html = html.replace(/<helmet(\s|>)/gi, "<sc-helmet$1");
  html = html.replace(/<\/helmet\s*>/gi, "</sc-helmet>");
  html = encodeCamelCaseAttributes(html);
  for (let [authoredTag, parserTag] of Object.entries(
    HtmlTagNormalizationSelectTableTbodyConfig,
  ))
    html = html.replace(
      new RegExp("(</?)" + authoredTag + "(?=[\\s>])", "gi"),
      "$1" + parserTag,
    );
  return html;
}
function kebabToCamelCase(kebabText: string): string {
  return kebabText.replace(
    /-([a-z])/g,
    (matchedText: string, letter: string): string => letter.toUpperCase(),
  );
}
function camelToKebabCss(propertyName: string): string {
  if (propertyName.startsWith("--") || !/[a-z][A-Z]/.test(propertyName)) return propertyName;
  if (propertyName === "cssFloat") return "float";
  let kebabName: string = propertyName.replace(
    /[A-Z]/g,
    (letter: string): string => "-" + letter.toLowerCase(),
  );
  return /^(webkit|moz|ms|o)-/.test(kebabName) ? "-" + kebabName : kebabName;
}
function compileTemplateExpression(
  attributeValue: string,
): (scope?: TemplateScope) => unknown {
  let singleExpressionMatch: RegExpMatchArray | null = attributeValue.match(/^\s*\{\{([\s\S]+?)\}\}\s*$/);
  if (singleExpressionMatch) {
    let expression: string = singleExpressionMatch[1];
    return (scope?: TemplateScope): unknown =>
      evaluateTemplateExpression(scope, expression);
  }
  if (attributeValue.includes("{{")) {
    let textParts: string[] = attributeValue.split(/\{\{([\s\S]+?)\}\}/g);
    return (scope?: TemplateScope): unknown =>
      textParts
        .map(
          (part: string, partIndex: number): unknown =>
            partIndex & 1
              ? (evaluateTemplateExpression(scope, part) ??
                "")
              : part,
        )
        .join("");
  }
  return (): string => attributeValue;
}
function safeJsonStringify(
  value?: unknown,
  stringifyOptions: { space?: number | string; escapeSlashes?: boolean } = {},
): string {
  let json: string = JSON.stringify(value, null, stringifyOptions.space).replace(
    /</g,
    "\\u003c",
  );
  return stringifyOptions.escapeSlashes ? json.replace(/\//g, "\\/") : json;
}
export {
  camelToKebabCss,
  compileTemplateExpression,
  encodeCamelCaseAttributes,
  htmlAttributeTagPattern,
  HtmlTagNormalizationAZaZPattern,
  HtmlTagNormalizationCss,
  tagAttributesPattern,
  HtmlTagNormalizationFromEntriesValue,
  HtmlTagNormalizationSelectTableTbodyConfig,
  HtmlTagNormalizationSubscribers,
  booleanAttributes,
  kebabToCamelCase,
  safeJsonStringify,
  ScCamelValue,
  selfClosingImportPattern,
  toParserHtml,
};
export function installEditorHtmlTagNormalization(): () => void {
  return () => {
    HtmlTagNormalizationFromEntriesValue = Object.fromEntries(
      Object.entries(HtmlTagNormalizationSelectTableTbodyConfig).map(
        ([authoredTag, parserTag]) => [parserTag, authoredTag],
      ),
    );
    selfClosingImportPattern = new RegExp(
      "<(x-import|dc-import)(" + HtmlTagNormalizationCss + ")/>",
      "gi",
    );
    htmlAttributeTagPattern = new RegExp(
      "(<\!---?>|<\!--[\\s\\S]*?--!?>)|(<(script|style|textarea|title)(?=[\\s/>])" +
        tagAttributesPattern +
        ">)([\\s\\S]*?<\\/\\3(?=[\\s/>])[^>]*>)|<[a-zA-Z][^\\s/>]*(?=[\\s/>])" +
        tagAttributesPattern +
        ">",
      "gi",
    );
  };
}
