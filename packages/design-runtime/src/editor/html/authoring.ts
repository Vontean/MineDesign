/** Restored application module; prepare first, initialize in original order. */
import { parseUtilityClasses } from "../css/rules";
import { HtmlTagNormalizationFromEntriesValue, HtmlTagNormalizationSubscribers, kebabToCamelCase, ScCamelValue, toParserHtml } from "./tag-normalization";
import { builtInUtilityCss } from "../../fonts/font-catalog";
import type { UtilityRule } from "../../contracts/editor-model";

var parseUtilityClassesValue: UtilityRule[];
var HtmlAuthoringSubscribers: Set<string>;
const DcTplAttribute = "data-dc-tpl";
const HtmlAuthoringCss = `
/*sheet*/
`;
const nonContainerTags = new Set([
  "area",
  "base",
  "br",
  "col",
  "embed",
  "hr",
  "img",
  "input",
  "link",
  "meta",
  "param",
  "source",
  "track",
  "wbr",
  "canvas",
  "iframe",
  "option",
  "script",
  "select",
  "style",
  "textarea",
  "title",
  "video",
  "audio",
  "path",
  "circle",
  "rect",
  "line",
  "ellipse",
  "polygon",
  "polyline",
  "use",
]);
const HtmlAuthoringTextTspanTextpathSet = new Set(["text", "tspan", "textpath"]);
const HtmlAuthoringFFFFDFFFDPattern = /[\uE000-\uF8FF\u{F0000}-\u{FFFFD}\u{100000}-\u{10FFFD}]/gu;
var blockTags: Set<string>;
var HtmlAuthoringH1H2H3Set: Set<string>;
var HtmlAuthoringTrTdThConfig: Record<string, Set<string>>;
var HtmlAuthoringTableTheadTbodyConfig: Record<string, Set<string>>;
var phrasingParentTags: Set<string>;
var HtmlAuthoringLiDtDdSet: Set<string>;
function stripLeadingCssAtRules(css: string): boolean {
  let strippedCss: string = css.replace(/\/\*[\s\S]*?\*\//g, "").trim(),
    atRulePattern: RegExp =
      /^@(import|charset)\b(?:[^;{}"'(]|"[^"]*"|'[^']*'|\([^)]*\))*;\s*/i;
  for (
    let atRuleMatch: RegExpExecArray | null = atRulePattern.exec(strippedCss);
    atRuleMatch;
    atRuleMatch = atRulePattern.exec(strippedCss)
  )
    strippedCss = strippedCss.slice(atRuleMatch[0].length);
  return !/@(import|charset|namespace)\b/i.test(strippedCss);
}
function fromParserHtml(html: string): string {
  html = html.replace(
    new RegExp("(\\s)" + ScCamelValue + "([a-z0-9-]+)(\\s*=)", "g"),
    (
      matchedText: string,
      leadingSpace: string,
      attributeName: string,
      equalsPart: string,
    ): string => leadingSpace + kebabToCamelCase(attributeName) + equalsPart,
  );
  html = html.replace(/<sc-helmet(\s|>)/gi, "<helmet$1");
  html = html.replace(/<\/sc-helmet\s*>/gi, "</helmet>");
  for (let [parserTag, authoredTag] of Object.entries(
    HtmlTagNormalizationFromEntriesValue,
  ))
    html = html.replace(
      new RegExp("(</?)" + parserTag + "(?=[\\s>])", "gi"),
      "$1" + authoredTag,
    );
  return html;
}
function normalizeAuthoredHtml(html: string): string {
  let template: HTMLTemplateElement = (document).createElement("template");
  template.innerHTML = toParserHtml(html);
  return fromParserHtml(template.innerHTML);
}
function isInlineTextContainer(element: Element | DocumentFragment): boolean {
  if ((element.textContent ?? "").trim() === "") return false;
  for (let descendant of element.querySelectorAll("*"))
    if (
      !HtmlTagNormalizationSubscribers.has(
        descendant.tagName.toLowerCase(),
      )
    )
      return false;
  return true;
}
function isIconOnlyElement(element: Element): boolean {
  if (
    element.closest("pre, code") ||
    [...element.childNodes].some(
      (childNode: ChildNode): boolean =>
        childNode.nodeType === 3 && (childNode.nodeValue ?? "").trim() !== "",
    )
  )
    return false;
  let visibleChildren: Element[] = [...element.children].filter(
      (child: Element): boolean => !/^w?br$/i.test(child.tagName),
    ),
    hasVisibleText = (child: Element): boolean =>
      (child.textContent ?? "")
        .replace(HtmlAuthoringFFFFDFFFDPattern, "")
        .trim() !== "";
  return (
    (visibleChildren.length > 1 && visibleChildren.filter(hasVisibleText).length <= 1) ||
    visibleChildren.some(isIconOnlyElement)
  );
}
function canContainHtmlChildren(tagName: string): boolean {
  return !nonContainerTags.has(tagName.toLowerCase());
}
function canContainHtmlTag(parentTag: string, childTag: string): boolean {
  let lowerParentTag: string = parentTag.toLowerCase(),
    lowerChildTag: string = childTag.toLowerCase();
  return !(
    !canContainHtmlChildren(lowerParentTag) ||
    (lowerParentTag === "p" && blockTags.has(lowerChildTag)) ||
    (phrasingParentTags.has(lowerParentTag) &&
      HtmlAuthoringLiDtDdSet.has(lowerChildTag)) ||
    (HtmlAuthoringH1H2H3Set.has(lowerParentTag) &&
      HtmlAuthoringH1H2H3Set.has(lowerChildTag)) ||
    (lowerParentTag === lowerChildTag &&
      (lowerParentTag === "a" ||
        lowerParentTag === "form" ||
        lowerParentTag === "button" ||
        lowerParentTag === "label")) ||
    (HtmlAuthoringTrTdThConfig[lowerChildTag] &&
      !HtmlAuthoringTrTdThConfig[lowerChildTag].has(lowerParentTag)) ||
    (HtmlAuthoringTableTheadTbodyConfig[lowerParentTag] &&
      !HtmlAuthoringTableTheadTbodyConfig[lowerParentTag].has(lowerChildTag))
  );
}
export {
  canContainHtmlChildren,
  canContainHtmlTag,
  DcTplAttribute,
  fromParserHtml,
  HtmlAuthoringCss,
  HtmlAuthoringFFFFDFFFDPattern,
  HtmlAuthoringH1H2H3Set,
  HtmlAuthoringLiDtDdSet,
  HtmlAuthoringSubscribers,
  nonContainerTags,
  blockTags,
  phrasingParentTags,
  HtmlAuthoringTableTheadTbodyConfig,
  HtmlAuthoringTextTspanTextpathSet,
  HtmlAuthoringTrTdThConfig,
  isIconOnlyElement,
  isInlineTextContainer,
  normalizeAuthoredHtml,
  parseUtilityClassesValue,
  stripLeadingCssAtRules,
};
export function installEditorHtmlAuthoring(): () => void {
  return () => {
    parseUtilityClassesValue = parseUtilityClasses(
      builtInUtilityCss,
    );
    HtmlAuthoringSubscribers = new Set(
      parseUtilityClassesValue.map(
        (utilityRule: UtilityRule): string => utilityRule.className,
      ),
    );
    blockTags = new Set(
      "address article aside blockquote details div dl fieldset figcaption figure footer form h1 h2 h3 h4 h5 h6 header hgroup hr main menu nav ol p pre section table ul".split(
        " ",
      ),
    );
    HtmlAuthoringH1H2H3Set = new Set(["h1", "h2", "h3", "h4", "h5", "h6"]);
    HtmlAuthoringTrTdThConfig = {
      tr: new Set(["thead", "tbody", "tfoot", "table"]),
      td: new Set(["tr"]),
      th: new Set(["tr"]),
      thead: new Set(["table"]),
      tbody: new Set(["table"]),
      tfoot: new Set(["table"]),
      caption: new Set(["table"]),
      colgroup: new Set(["table"]),
      col: new Set(["colgroup"]),
    };
    HtmlAuthoringTableTheadTbodyConfig = {
      table: new Set(["caption", "colgroup", "thead", "tbody", "tfoot", "tr"]),
      thead: new Set(["tr"]),
      tbody: new Set(["tr"]),
      tfoot: new Set(["tr"]),
      tr: new Set(["td", "th"]),
      colgroup: new Set(["col"]),
    };
    phrasingParentTags = new Set(
      "span a b i em strong u s small sub sup code label button abbr cite q mark time kbd samp var h1 h2 h3 h4 h5 h6".split(
        " ",
      ),
    );
    HtmlAuthoringLiDtDdSet = new Set([
      ...blockTags,
      "li",
      "dt",
      "dd",
    ]);
  };
}
