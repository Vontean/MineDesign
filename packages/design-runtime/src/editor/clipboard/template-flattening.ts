/** Restored application module; prepare first, initialize in original order. */
import { ClipboardHtmlSanitizationAnimateSetAnimatemotionSet, ClipboardHtmlSanitizationScriptDataDcScriptPattern, urlAttributeNames, createNativeDomAccessors, isPastedStylePreserved, isSafePastedSrcset, isSafePastedUrl } from "./html-sanitization";
import type { NativeDomAccessors } from "./html-sanitization";
import type { SelectionModel } from "../selection/selection-model";
import { ClipboardLayoutSnapshotsScriptStyleXmpSet } from "./layout-snapshots";
import { DcTplAttribute, fromParserHtml } from "../html/authoring";
import { ScCamelValue, toParserHtml } from "../html/tag-normalization";
import { promoteSvgShapeToRoot, selectedRootElementIds } from "../selection/element-order";

const ClipboardTemplateFlatteningAZaZPattern = /\{\{\s*([A-Za-z_$][\w$]*)\s*\}\}/g;
var unsafeTemplateCodePattern: RegExp;
const ClipboardTemplateFlatteningMatch = (html: string): number =>
  html.match(unsafeTemplateCodePattern)?.length ?? 0;
const ClipboardTemplateFlatteningSoleVariablePattern = /^\s*\{\{\s*[A-Za-z_$][\w$]*\s*\}\}\s*$/;
var ClipboardTemplateFlatteningScriptStyleIframeSet: Set<string>;
var ClipboardTemplateFlatteningSubscribers: Set<string>;
const ClipboardTemplateFlatteningLimit = 2e5;
const ClipboardTemplateFlatteningTrueFalseNullSet = new Set([
  "true",
  "false",
  "null",
  "undefined",
]);
const ClipboardTemplateFlatteningHelmetScriptPattern = /^((sc-)?helmet|script|style|template|link|meta|title)$/i;
function substituteTemplateValues(
  template: string,
  resolveValue: (variableName: string) => unknown,
  keepNumericPlaceholders: boolean = false,
): string {
  return template.replace(
    ClipboardTemplateFlatteningAZaZPattern,
    (placeholder: string, variableName: string): string => {
      let resolved = resolveValue(variableName);
      return typeof resolved == "boolean" || resolved === null
        ? "{{" + String(resolved) + "}}"
        : typeof resolved == "number"
          ? Number.isFinite(resolved)
            ? keepNumericPlaceholders && /^-?\d+(\.\d+)?$/.test(String(resolved))
              ? "{{" + String(resolved) + "}}"
              : String(resolved)
            : placeholder
          : typeof resolved != "string" ||
              /[{}]/.test(resolved) ||
              ClipboardHtmlSanitizationScriptDataDcScriptPattern.test(
                resolved,
              )
            ? placeholder
            : resolved;
    },
  );
}
function flattenTemplateValues(
  html: string,
  resolveValue: (variableName: string) => unknown,
  doc: Document = document,
): string {
  if (!html.includes("{{")) return html;
  try {
    let dom: NativeDomAccessors = createNativeDomAccessors(doc.body),
      templateElement: HTMLTemplateElement = doc.createElement("template");
    templateElement.innerHTML = toParserHtml(html);
    let changeCount = 0,
      addedLength = 0,
      trackBudget = (oldText: string, newText: string): void => {
        addedLength += newText.length - oldText.length;
        if (addedLength > ClipboardTemplateFlatteningLimit)
          throw new RangeError("bake budget");
      },
      flattenNode = (
        node: ChildNode,
        parentTag: string,
      ): void => {
        let nodeType = dom.nodeType(node);
        if (nodeType === 3) {
          if (
            ClipboardLayoutSnapshotsScriptStyleXmpSet.has(parentTag) ||
            parentTag === "textarea" ||
            parentTag === "title"
          )
            return;
          let oldText: string = node.nodeValue ?? "",
            newText: string = substituteTemplateValues(oldText, resolveValue);
          newText !== oldText &&
            (trackBudget(oldText, newText), (node.nodeValue = newText), changeCount++);
          return;
        }
        if (nodeType !== 1) return;
        // 上一行的节点类型判断已保证这是元素节点。
        let element = node as Element,
          tagName = dom.tagName(element).toLowerCase(),
          baseTag = tagName.startsWith("sc-raw-")
            ? tagName.slice(7)
            : tagName;
        if (
          !(
            baseTag.includes(":") ||
            ClipboardHtmlSanitizationScriptDataDcScriptPattern.test(
              "<" + baseTag,
            )
          )
        ) {
          if (!ClipboardTemplateFlatteningScriptStyleIframeSet.has(baseTag))
            for (let attribute of Array.from(
              dom.attributes(element),
            )) {
              let attributeName = attribute.name.startsWith(
                  ScCamelValue,
                )
                  ? attribute.name.slice(ScCamelValue.length)
                  : attribute.name,
                normalizedName = attributeName
                  .toLowerCase()
                  .replace(/[^a-z]/g, "");
              if (
                !attribute.value.includes("{{") ||
                normalizedName.startsWith("on") ||
                attributeName.startsWith("sc-") ||
                ["srcdoc", "formaction", "ping", "contenteditable"].includes(
                  normalizedName,
                ) ||
                ((baseTag === "x-import" || baseTag === "dc-import") &&
                  ["from", "import", "src"].includes(normalizedName))
              )
                continue;
              let isStyleAttribute = normalizedName.startsWith("style"),
                newValue = substituteTemplateValues(
                  attribute.value,
                  resolveValue,
                  !isStyleAttribute &&
                    ClipboardTemplateFlatteningSoleVariablePattern.test(
                      attribute.value,
                    ),
                );
              if (newValue !== attribute.value) {
                if (isStyleAttribute) {
                  if (!isPastedStylePreserved(newValue)) continue;
                } else if (
                  normalizedName === "srcset" ||
                  normalizedName === "imagesrcset"
                ) {
                  if (!isSafePastedSrcset(newValue)) continue;
                } else if (
                  ClipboardTemplateFlatteningSubscribers.has(normalizedName) &&
                  !isSafePastedUrl(
                    newValue,
                    normalizedName === "src" ||
                      normalizedName === "poster" ||
                      baseTag === "image" ||
                      baseTag === "feimage",
                  )
                )
                  continue;
                trackBudget(attribute.value, newValue);
                dom.setAttribute(element, attribute.name, newValue);
                changeCount++;
              }
            }
          if (baseTag !== "template")
            for (let childNode of Array.from(
              dom.childNodes(element),
            ))
              flattenNode(childNode, baseTag);
        }
      };
    for (let rootNode of Array.from(templateElement.content.childNodes))
      flattenNode(rootNode, "");
    if (changeCount === 0) return html;
    let flattened: string = fromParserHtml(templateElement.innerHTML);
    return ClipboardTemplateFlatteningMatch(flattened) >
      ClipboardTemplateFlatteningMatch(html)
      ? html
      : flattened;
  } catch {
    return html;
  }
}
function getLoopTemplateVariables(html: string): Set<string> {
  let variables: Set<string> = new Set();
  if (!/<sc-for\b/i.test(html)) return variables;
  let templateElement: HTMLTemplateElement = document.createElement("template");
  templateElement.innerHTML = html;
  for (let loopElement of Array.from(
    templateElement.content.querySelectorAll("sc-for"),
  ))
    variables.add((loopElement.getAttribute("as") ?? "").trim() || "item");
  return variables;
}
function flattenSelectionTemplates(
  editorApi: SelectionModel,
  selectedIds: number[],
  html: string,
): string {
  let selectedElements: (Element | null)[] = selectedRootElementIds(editorApi, [
      ...new Set<number>(
        selectedIds.map(
          (id: number) =>
            promoteSvgShapeToRoot(editorApi, id),
        ),
      ),
    ]).map((id: number): Element | null => editorApi.element(id)),
    wrappedHtml = html;
  for (
    let ancestor: Element | null = selectedElements[0]?.parentElement ?? null;
    ancestor;
    ancestor = ancestor.parentElement
  ) {
    if (
      ancestor.tagName.toLowerCase() !== "x-import" ||
      ancestor.hasAttribute("data-uneditable") ||
      !selectedElements.every(
        (element: Element | null): boolean =>
          element != null && element !== ancestor && ancestor.contains(element),
      )
    )
      continue;
    let hasNoSiblings = true;
    for (
      let chainElement: Element | null = ancestor;
      chainElement && hasNoSiblings;
      chainElement = chainElement.parentElement
    )
      hasNoSiblings = [...(chainElement.parentNode?.children ?? [])].every(
        (sibling): boolean =>
          sibling === chainElement ||
          ClipboardTemplateFlatteningHelmetScriptPattern.test(sibling.tagName),
      );
    if (!hasNoSiblings) continue;
    // 运行时保证：ancestor 是元素节点，cloneNode 返回同类型元素。
    let wrapperClone = ancestor.cloneNode(false) as Element;
    wrapperClone.removeAttribute(DcTplAttribute);
    wrapperClone.removeAttribute("style");
    let templateElement = document.createElement("template");
    templateElement.content.appendChild(wrapperClone);
    let wrapperHtml: string = fromParserHtml(templateElement.innerHTML),
      text = "</x-import>";
    wrappedHtml =
      wrapperHtml.slice(0, wrapperHtml.length - text.length) +
      `
` +
      wrappedHtml +
      `
` +
      text;
  }
  return wrappedHtml;
}
export {
  ClipboardTemplateFlatteningAZaZPattern,
  ClipboardTemplateFlatteningSoleVariablePattern,
  ClipboardTemplateFlatteningHelmetScriptPattern,
  ClipboardTemplateFlatteningLimit,
  ClipboardTemplateFlatteningMatch,
  ClipboardTemplateFlatteningScriptStyleIframeSet,
  ClipboardTemplateFlatteningSubscribers,
  ClipboardTemplateFlatteningTrueFalseNullSet,
  flattenSelectionTemplates,
  flattenTemplateValues,
  getLoopTemplateVariables,
  substituteTemplateValues,
  unsafeTemplateCodePattern,
};
// 保留 install（spec 例外 ② 跨模块读取：读取其他模块的 ClipboardHtmlSanitizationScriptDataDcScriptPattern、ClipboardHtmlSanitizationAnimateSetAnimatemotionSet、urlAttributeNames）
export function installEditorClipboardTemplateFlattening(): () => void {
  return () => {
    unsafeTemplateCodePattern = new RegExp(
      ClipboardHtmlSanitizationScriptDataDcScriptPattern.source,
      "gi",
    );
    ClipboardTemplateFlatteningScriptStyleIframeSet = new Set([
      "script",
      "style",
      "iframe",
      "object",
      "embed",
      "meta",
      "base",
      "link",
      ...ClipboardHtmlSanitizationAnimateSetAnimatemotionSet,
    ]);
    ClipboardTemplateFlatteningSubscribers = new Set(
      [...urlAttributeNames].map(
        (attributeName): string => attributeName.replace(/[^a-z]/g, ""),
      ),
    );
  };
}
