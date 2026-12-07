/** Restored application module; prepare first, initialize in original order. */
import { HtmlTagNormalizationSubscribers } from "../html/tag-normalization";
import { inspectSvgArrow } from "../svg/arrows";

/** 元素按可编辑内容划分的风格类别。 */
type ElementStyleKind = "text" | "image" | "line" | "shape" | "box" | "other";

/** 调用方传入标签名；部分调用点把回调参数注解成 Element，运行时仍是标签名。 */
type ElementKindSource = string | Element;

var InsertElementKindsSubscribers: Set<string>;
const InsertElementKindsSvgRectCircleSet = new Set([
  "svg",
  "rect",
  "circle",
  "ellipse",
  "polygon",
]);
const containerTags = new Set([
  "div",
  "section",
  "article",
  "header",
  "footer",
  "nav",
  "main",
  "aside",
  "ul",
  "ol",
  "table",
  "tr",
  "thead",
  "tbody",
  "form",
  "figure",
  "details",
  "summary",
  "fieldset",
  "dl",
]);
const InsertElementKindsPathLinePolylineSet = new Set([
  "path",
  "line",
  "polyline",
  "hr",
]);
const InsertElementKindsEvery = (element: Element): boolean =>
  [...element.querySelectorAll("*")].every(
    (descendant: Element): boolean =>
      HtmlTagNormalizationSubscribers.has(
        descendant.tagName.toLowerCase(),
      ),
  );
function classifyElementStyleKind(tagName: ElementKindSource): ElementStyleKind {
  // 运行时保证：经 pickerElementSignature 回调传入的一直是标签名字符串。
  let lowerTagName: string = (tagName as string).toLowerCase();
  return InsertElementKindsSubscribers.has(lowerTagName)
    ? "text"
    : lowerTagName === "img"
      ? "image"
      : InsertElementKindsPathLinePolylineSet.has(lowerTagName)
        ? "line"
        : InsertElementKindsSvgRectCircleSet.has(lowerTagName)
          ? "shape"
          : containerTags.has(lowerTagName)
            ? "box"
            : "other";
}
function isTextCapableElement(element: Element, allowContainerText?: boolean): ElementStyleKind {
  let lowerTagName: string = element.tagName.toLowerCase();
  return InsertElementKindsSubscribers.has(lowerTagName) ||
    (containerTags.has(lowerTagName) && allowContainerText) ||
    (lowerTagName === "div" &&
      element.children.length === 1 &&
      /^(ul|ol)$/i.test(element.children[0].tagName) &&
      [...element.children[0].children].every(
        (listItem: Element): boolean =>
          /^li$/i.test(listItem.tagName) && InsertElementKindsEvery(listItem),
      ))
    ? "text"
    : lowerTagName === "img"
      ? "image"
      : InsertElementKindsPathLinePolylineSet.has(lowerTagName) ||
          (lowerTagName === "svg" &&
            ((/(^|;)\s*fill:\s*none/.test(
              element.getAttribute("style") ?? "",
            ) &&
              element.querySelector("rect,circle,ellipse,polygon") ===
                null) ||
              inspectSvgArrow(element) !== null))
        ? "line"
        : InsertElementKindsSvgRectCircleSet.has(lowerTagName)
          ? "shape"
          : containerTags.has(lowerTagName)
            ? "box"
            : "other";
}
export {
  classifyElementStyleKind,
  InsertElementKindsEvery,
  InsertElementKindsPathLinePolylineSet,
  InsertElementKindsSubscribers,
  containerTags,
  InsertElementKindsSvgRectCircleSet,
  isTextCapableElement,
};
// 保留 install（spec 例外 ② 跨模块读取：读取其他模块的 HtmlTagNormalizationSubscribers）
export function installEditorInsertElementKinds(): () => void {
  return () => {
    InsertElementKindsSubscribers = new Set([
      "h1",
      "h2",
      "h3",
      "h4",
      "h5",
      "h6",
      "p",
      "button",
      "label",
      "li",
      "blockquote",
      "td",
      "th",
      "dt",
      "dd",
      "caption",
      "figcaption",
      "pre",
      "time",
      ...HtmlTagNormalizationSubscribers,
    ]);
  };
}
