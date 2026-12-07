/** Restored application module; prepare first, initialize in original order. */
import type { DropContainerView, EmptyArtboardTargetView, InsertPlacement } from "../../contracts/session-editor";
import { canContainHtmlTag, DcTplAttribute, isInlineTextContainer } from "../html/authoring";
import { toParserHtml } from "../html/tag-normalization";
import { classifyElementStyleKind } from "./element-kinds";
import { isUnconstrainedAbsoluteElement } from "../layout/insets";
import { readableTagName } from "../model/labels";
import { pickerElementSignature } from "../picker/runtime-script";
import { SelectionActionsHelmetScHelmetPattern } from "../selection/actions";

/** 落点视图：画板容器在屏幕上的位置与尺寸。 */
interface DropViewport {
  x: number;
  y: number;
  w: number;
  h: number;
  sx: number;
  sy: number;
}

/** 元素查找所需的最小模型能力。 */
interface ElementLookupModel {
  element(tid: number): Element | null;
}

/** 空画板与拖放目标判断读写的模型能力；入口 InsertModel 只声明了其中一部分。 */
interface DropTargetModel extends ElementLookupModel {
  childTids(tid: number | null): number[];
  parentTid(tid: number): number | null;
  tagName(tid: number): string | null;
  isUneditable(tid: number): boolean;
  isTextEditable?(tid: number): boolean;
  effectiveStyleValue(tid: number, property: string): string;
  rootText?(): string;
  topLevelTags?(html: string): string[];
}

/** 粘贴几何来源：目标外框、抓取点与画板原点。 */
interface PastedGeometrySource {
  ew: number;
  eh: number;
  ox: number;
  oy: number;
  gx: number;
  gy: number;
}

/** 粘贴后单个根元素的几何。 */
interface PastedElementGeometry {
  tid: number;
  tag: string;
  w: number;
  h: number;
  dx: number;
  dy: number;
}

function fileDropPosition(
  viewport: DropViewport,
  cascadeIndex: number,
  itemWidth: number,
  itemHeight: number,
): { left: number; top: number } {
  return {
    left:
      Math.max(
        0,
        Math.min(
          Math.round(viewport.x - itemWidth / 2) + cascadeIndex * 24,
          viewport.w - itemWidth,
        ),
      ) + viewport.sx,
    top:
      Math.max(
        0,
        Math.min(
          Math.round(viewport.y - itemHeight / 2) + cascadeIndex * 24,
          viewport.h - itemHeight,
        ),
      ) + viewport.sy,
  };
}
function isAbsolutelyPositionedModelElement(
  model: ElementLookupModel,
  tid: number,
  isStrict: boolean = false,
): boolean {
  let element: Element | null = model.element(tid);
  return (
    element != null &&
    isUnconstrainedAbsoluteElement(element, isStrict)
  );
}
function isAbsolutelyPositionedHtml(
  html?: string,
  doc: Document = document,
): boolean {
  let rootElement: Element | null = singlePastedRootElement(html, doc);
  return (
    rootElement != null && isUnconstrainedAbsoluteElement(rootElement, true)
  );
}
function parseHtmlFragment(html?: string, doc?: Document): DocumentFragment {
  // 保持原实现：调用方总传入 document，缺失时与原来一样抛错。
  let template: HTMLTemplateElement = doc!.createElement("template");
  template.innerHTML = toParserHtml(html);
  return template.content;
}
function fragmentContentElements(
  html?: string,
  doc?: Document,
): Element[] {
  return [...parseHtmlFragment(html, doc).children].filter(
    (element: Element): boolean =>
      !SelectionActionsHelmetScHelmetPattern.test(element.tagName),
  );
}
function wrapInlinePastedHtml(
  html: string,
  doc: Document = document,
): string {
  let fragment: DocumentFragment = parseHtmlFragment(html, doc);
  return fragment.children.length > 0 &&
    isInlineTextContainer(fragment) &&
    ![...fragment.children].some(
      (child: Element): boolean =>
        isUnconstrainedAbsoluteElement(child, false),
    )
    ? `<p style="margin: 0">${html}</p>`
    : html;
}
function pastedRootElementCount(
  html?: string,
  doc: Document = document,
): number {
  return fragmentContentElements(html, doc).length;
}
function singlePastedRootElement(
  html?: string,
  doc?: Document,
): Element | null {
  let elements: Element[] = fragmentContentElements(html, doc);
  return elements.length === 1 ? elements[0] : null;
}
function containsFlowPastedElements(
  hasBlocker?: boolean,
  html?: string,
  doc: Document = document,
): boolean {
  return (
    !hasBlocker &&
    fragmentContentElements(html, doc).some(
      (element: Element): boolean =>
        !isUnconstrainedAbsoluteElement(element, true),
    )
  );
}
function pastedElementGeometry(
  html: string,
  geometry: PastedGeometrySource,
  doc: Document = document,
): PastedElementGeometry | null {
  let rootElement: Element | null = singlePastedRootElement(html, doc);
  return rootElement
    ? {
        tid: 0,
        tag: readableTagName(rootElement.tagName.toLowerCase()),
        w: geometry.ew,
        h: geometry.eh,
        dx: geometry.ox - geometry.gx,
        dy: geometry.oy - geometry.gy,
      }
    : null;
}
function canFreezeSinglePaste(
  hasBlocker: boolean,
  pastedItems: { length: number },
  html: string,
  hasOtherBlocker: boolean,
  doc: Document = document,
): boolean {
  return (
    !hasBlocker &&
    pastedItems.length === 1 &&
    !hasOtherBlocker &&
    singlePastedRootElement(html, doc) != null &&
    !isAbsolutelyPositionedHtml(html, doc)
  );
}
function pasteParentTarget(
  position?: string,
  parentTarget?: PastedGeometrySource | null,
  explicitTarget?: EmptyArtboardTargetView | null,
  html?: string,
  doc: Document = document,
): PastedGeometrySource | null {
  return parentTarget == null
    ? null
    : explicitTarget != null ||
        (position === "root-end" && isAbsolutelyPositionedHtml(html, doc))
      ? parentTarget
      : null;
}
function rootDropContainer(
  model: DropTargetModel,
  artboard: EmptyArtboardTargetView,
  startTid: number,
): DropContainerView {
  let topTid: number = startTid;
  for (
    let parentTid: number | null = model.parentTid(topTid);
    parentTid != null && parentTid !== artboard.page;
    parentTid = model.parentTid(topTid)
  )
    topTid = parentTid;
  let topTagName: string = model.tagName(topTid) ?? "";
  // 运行时保证：调用处只读取 top 与 takesFiles（session 侧把容器注解成 DropContainerView）。
  return {
    top: topTid,
    takesFiles:
      topTagName !== "svg" &&
      canContainHtmlTag(topTagName, "img") &&
      // 运行时保证：编辑模型具备 isTextEditable；入口 InsertModel 只声明了部分方法。
      !model.isTextEditable!(topTid),
    // 运行时保证：调用处只读取 top 与 takesFiles，容器类型比运行对象更宽。
  } as DropContainerView;
}
function emptyArtboardDropTarget(
  model: DropTargetModel,
  droppedTags?: string,
): EmptyArtboardTargetView | null {
  // 运行时保证：编辑模型具备 rootText；入口 InsertModel 只声明了部分方法。
  if (model.rootText!().trim() !== "") return null;
  let flowChildren: number[] = model
    .childTids(null)
    .filter(
      (childTid: number): boolean =>
        !SelectionActionsHelmetScHelmetPattern.test(
          model.tagName(childTid) ?? "",
        ) && !isAbsolutelyPositionedModelElement(model, childTid, true),
    );
  if (flowChildren.length === 0)
    return {
      page: null,
      placement: {
        targetTid: null,
        position: "root-end",
      },
    };
  let candidateTid: number = flowChildren[0],
    candidateElement: Element | null = flowChildren.length === 1 ? model.element(candidateTid) : null;
  if (
    !candidateElement ||
    !/^(div|section|main|article)$/.test(model.tagName(candidateTid) ?? "") ||
    model.isUneditable(candidateTid)
  )
    return null;
  // 运行时保证：cloneNode(true) 复制的是元素节点。
  let clonedElement: Element = candidateElement.cloneNode(true) as Element;
  for (let clonedChild of [...clonedElement.children]) {
    let attribute: string | null = clonedChild.getAttribute(DcTplAttribute);
    attribute != null &&
      isAbsolutelyPositionedModelElement(model, parseInt(attribute, 10)) &&
      clonedChild.remove();
  }
  if (
    !pickerElementSignature(
      clonedElement,
      (element: Element): boolean =>
        classifyElementStyleKind(element) === "text",
    )
  )
    return null;
  let hasStyleValue = (property: string, expectedValue: string): boolean =>
      [expectedValue, ""].includes(
        model.effectiveStyleValue(candidateTid, property).trim(),
      ),
    canDropInto: boolean =
      hasStyleValue("position", "static") &&
      ["transform", "filter", "contain"].every(
        (property: string): boolean => hasStyleValue(property, "none"),
      ) &&
      hasStyleValue("will-change", "auto") &&
      (droppedTags == null ||
        model
          // 运行时保证：编辑模型具备 topLevelTags；入口 InsertModel 只声明了部分方法。
          .topLevelTags!(droppedTags)
          .every(
            (droppedTag: string): boolean =>
              canContainHtmlTag(
                model.tagName(candidateTid) ?? "",
                droppedTag,
              ),
          ));
  return {
    page: candidateTid,
    placement: canDropInto
      ? {
          targetTid: candidateTid,
          position: "into",
        }
      : {
          targetTid: null,
          position: "root-end",
        },
  };
}
export {
  canFreezeSinglePaste,
  containsFlowPastedElements,
  emptyArtboardDropTarget,
  fileDropPosition,
  fragmentContentElements,
  isAbsolutelyPositionedHtml,
  isAbsolutelyPositionedModelElement,
  parseHtmlFragment,
  pastedElementGeometry,
  pastedRootElementCount,
  pasteParentTarget,
  rootDropContainer,
  singlePastedRootElement,
  wrapInlinePastedHtml,
};
