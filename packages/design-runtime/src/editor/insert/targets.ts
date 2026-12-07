/** Restored application module; prepare first, initialize in original order. */
import type { InsertPlacement } from "../../contracts/session-editor";
import { ClipboardTemplateFlatteningHelmetScriptPattern } from "../clipboard/template-flattening";
import { canContainHtmlTag } from "../html/authoring";
import { escapeHtml } from "../html/escaping";
import { isUnconstrainedAbsoluteElement } from "../layout/insets";
import { promoteSvgShapeToRoot } from "../selection/element-order";
import type { SelectionModel } from "../selection/selection-model";
import { SvgArrowsDcArrowHeadFilledPattern, SvgArrowsHandler } from "../svg/arrows";
import { selectedSvgElements } from "../typography/census";

/** 插入定位与改写需要的模型能力；入口的 InsertModel 只声明了其中一部分。 */
export interface InsertionModel extends SelectionModel {
  /** 入口 InsertModel 与编辑模型都有这些成员，声明为可选以兼容入口契约。 */
  findDeckStage?(tid?: number): unknown;
  isTextEditable?(tid: number): boolean;
  topLevelTags?(html: string): string[];
  insertHtml?(html: string, tid: number | null | undefined, position: string | undefined): Element[] | null;
  restamp?(): void;
  removeElement?(tid: number): unknown;
  serialize?(): string;
  rebuild?(html: string): InsertionModel;
}

/** 已展平编组的快照；拖动消息只提供其中部分字段。 */
interface GroupPositionSibling {
  tid?: number;
  static?: boolean;
  left?: number | string;
  top?: number | string;
  w?: number | string;
  h?: number | string;
}
interface GroupPositionSnapshot {
  parentTid?: number | null;
  parentStatic?: boolean;
  siblings?: GroupPositionSibling[];
  w?: number | string;
  h?: number | string;
}

function sameInsertionPoint(pointA?: InsertPlacement | null, pointB?: InsertPlacement | null): boolean {
  return (
    pointA?.position === pointB?.position &&
    pointA?.targetTid === pointB?.targetTid
  );
}
function sameArrowHtml(htmlA: string, htmlB?: string | null): boolean {
  let normalizeArrowHtml = (html: string): string =>
    html
      .trim()
      .replace(
        SvgArrowsDcArrowHeadFilledPattern,
        (matchedText: string, arrowHeadCapture: string): string =>
          SvgArrowsHandler(arrowHeadCapture),
      );
  return normalizeArrowHtml(htmlA) === normalizeArrowHtml(htmlB ?? "");
}
function insertionPointForSelection(
  model: InsertionModel,
  selectedTids: number[],
  html?: string,
): InsertPlacement {
  if (selectedTids.length === 0)
    // 运行时保证：编辑模型具备 findDeckStage；入口 InsertModel 只声明了部分方法。
    return model.findDeckStage!()
      ? {
          targetTid: null,
          position: "root-end",
        }
      : defaultInsertionPoint(model, html);
  let promotedTids: number[] = [
      ...new Set(
        selectedTids.map(
          (tid: number): number =>
            promoteSvgShapeToRoot(model, tid),
        ),
      ),
    ],
    lastTid: number = Math.max(...promotedTids),
    fallbackPoint: InsertPlacement = {
      targetTid: lastTid,
      position: "after",
    },
    lastElement: Element | null = promotedTids.length === 1 ? model.element(lastTid) : null;
  if (!lastElement) return fallbackPoint;
  let tagName: string = model.tagName(lastTid) ?? "";
  if (/^(x-import|dc-import|helmet|sc-for|sc-if)$/.test(tagName)) return fallbackPoint;
  for (let ancestor: Element | null = lastElement; ancestor; ancestor = ancestor.parentElement)
    if (ancestor.tagName.toLowerCase() === "svg") return fallbackPoint;
  // 运行时保证：编辑模型具备 isTextEditable；入口 InsertModel 只声明了部分方法。
  if (model.isUneditable(lastTid) || model.isTextEditable!(lastTid)) return fallbackPoint;
  // 运行时保证：编辑模型具备 topLevelTags；入口 InsertModel 只声明了部分方法。
  let topLevelTags: string[] = model.topLevelTags!(html!);
  return topLevelTags.length === 0 ||
    !topLevelTags.every(
      (tag: string): boolean =>
        canContainHtmlTag(tagName, tag),
    ) ||
    // 保持原实现：调用方在粘贴后传入 HTML，缺失时与原来一样抛错。
    sameArrowHtml(html!, model.subtreeHtml(lastTid))
    ? fallbackPoint
    : {
        targetTid: lastTid,
        position: "into",
      };
}
function defaultInsertionPoint(model: InsertionModel, html?: string): InsertPlacement {
  let visibleChildTids = (parentTid?: number | null): number[] =>
      model
        // 保持原实现：调用处总传 null 或序号，缺失时与原来一样抛错。
        .childTids(parentTid!)
        .filter(
          (childTid: number): boolean =>
            !ClipboardTemplateFlatteningHelmetScriptPattern.test(
              model.tagName(childTid) ?? "",
            ),
        ),
    rootTids: number[] = visibleChildTids(null),
    inFlowTids: number[] = rootTids.filter((tid: number): boolean => {
      let element: Element | null = model.element(tid);
      return !(
        element && isUnconstrainedAbsoluteElement(element, true)
      );
    }),
    candidateTids: number[] = inFlowTids.length > 0 ? inFlowTids : rootTids,
    importChain: number[] = [];
  for (; candidateTids.length === 1 && isDetachableImport(model, candidateTids[0]); ) {
    importChain.push(candidateTids[0]);
    candidateTids = visibleChildTids(candidateTids[0]);
  }
  let isRepeatedHtml: boolean = importChain.some(
      (tid: number): boolean =>
        // 保持原实现：调用方在粘贴后传入 HTML，缺失时与原来一样抛错。
        sameArrowHtml(html!, model.subtreeHtml(tid)),
    ),
    nestedPoint: InsertPlacement | null =
      candidateTids.length === 1 && !isRepeatedHtml
        ? insertionPointForSelection(model, candidateTids, html)
        : null;
  return nestedPoint?.position === "into"
    ? nestedPoint
    : {
        targetTid: null,
        position: "root-end",
      };
}
function isDetachableImport(model: InsertionModel, tid: number): boolean {
  let importElement: Element | null = model.element(tid);
  if (
    !importElement ||
    model.tagName(tid) !== "x-import" ||
    model.isUneditable(tid) ||
    // 运行时保证：编辑模型具备 findDeckStage；入口 InsertModel 只声明了部分方法。
    model.findDeckStage!(tid)
  )
    return false;
  let meaningfulChildren: Node[] = [...importElement.childNodes].filter(
    (node: Node): boolean =>
      !(
        node.nodeType === 1 &&
        ClipboardTemplateFlatteningHelmetScriptPattern.test(
          // 运行时保证：nodeType === 1 即元素节点。
          (node as Element).tagName,
        )
      ),
  );
  return (
    meaningfulChildren.filter((node: Node): boolean => node.nodeType === 1)
      .length === 1 &&
    meaningfulChildren.every(
      (node: Node): boolean =>
        node.nodeType === 1 ||
        node.nodeType === 8 ||
        (node.textContent ?? "").trim() === "",
    )
  );
}
function textToParagraphHtml(
  text: string,
  style: string = "margin: 0",
): string {
  return text.startsWith("<")
    ? text
    : `<p style="${style}">${escapeHtml(text)}</p>`;
}
function insertHtmlIntoModel(
  editor: { model: InsertionModel },
  html: string | undefined,
  insertionPoint: InsertPlacement,
): number[] {
  // 运行时保证：编辑模型具备 insertHtml；入口 InsertModel 只声明了部分方法。
  let insertedElements = editor.model.insertHtml!(
    // 保持原实现：调用方在粘贴后传入 HTML，缺失时与原来一样抛错。
    html!,
    insertionPoint.targetTid,
    insertionPoint.position,
  );
  return !insertedElements || insertedElements.length === 0
    ? []
    : (editor.model.restamp!(),
      insertedElements
        .map(
          (element: Element): number =>
            parseInt(element.getAttribute("data-dc-tpl") ?? "-1", 10),
        )
        .filter((tid: number): boolean => tid >= 0));
}
function deleteModelElements(editor: { model: InsertionModel }, tids: Iterable<number>): number {
  // 运行时保证：画布选择命令传入数组，原实现依赖数组的 filter。
  let existingTids: number[] = (tids as number[]).filter(
    (tid: number): boolean => editor.model.element(tid) != null,
  );
  if (
    existingTids.some(
      (tid: number): boolean => editor.model.isLoopDriven(tid),
    )
  )
    return 0;
  let editableTids: number[] = existingTids.filter(
    (tid: number): boolean => !editor.model.isUneditable(tid),
  );
  if (editableTids.length === 0) return 0;
  let removableElements: number[] = selectedSvgElements(editor.model, [
    ...editableTids,
  ]);
  // 运行时保证：编辑模型具备 removeElement；入口 InsertModel 只声明了部分方法。
  for (let element of removableElements) editor.model.removeElement!(element);
  // 运行时保证：编辑模型具备 rebuild 与 serialize；入口 InsertModel 只声明了部分方法。
  editor.model = editor.model.rebuild!(editor.model.serialize!());
  return removableElements.length;
}
function restoreGroupPosition(
  model: InsertionModel,
  snapshot: GroupPositionSnapshot,
  groupTid: number,
  expectedParentTid: number | null | undefined,
): void {
  if (
    snapshot.parentTid == null ||
    snapshot.parentTid !== expectedParentTid ||
    !model.element(snapshot.parentTid)
  )
    return;
  let toPixels = (rawValue?: number | string): string | null =>
      typeof rawValue == "number" &&
      Number.isFinite(rawValue) &&
      Math.abs(rawValue) < 1e5
        ? String(Math.round(rawValue)) + "px"
        : null,
    siblings: NonNullable<GroupPositionSnapshot["siblings"]> = Array.isArray(snapshot.siblings)
      ? snapshot.siblings.slice(0, 200)
      : [],
    tidCounts: Map<number, number> = new Map();
  for (let sibling of siblings)
    sibling &&
      typeof sibling.tid == "number" &&
      tidCounts.set(sibling.tid, (tidCounts.get(sibling.tid) ?? 0) + 1);
  for (let sibling of siblings) {
    if (
      !sibling ||
      typeof sibling.tid != "number" ||
      (tidCounts.get(sibling.tid) ?? 0) > 1 ||
      sibling.tid === groupTid ||
      model.parentTid(sibling.tid) !== snapshot.parentTid
    )
      continue;
    let leftPx: string | null = toPixels(sibling.left),
      topPx: string | null = toPixels(sibling.top),
      widthPx: string | null = toPixels(sibling.w),
      heightPx: string | null = toPixels(sibling.h);
    leftPx == null ||
      topPx == null ||
      widthPx == null ||
      heightPx == null ||
      (model.setStyleProperty(sibling.tid, "position", "absolute"),
      model.setStyleProperty(sibling.tid, "left", leftPx),
      model.setStyleProperty(sibling.tid, "top", topPx),
      model.setStyleProperty(sibling.tid, "width", widthPx),
      model.setStyleProperty(sibling.tid, "height", heightPx),
      model.setStyleProperty(sibling.tid, "box-sizing", "border-box"),
      model.setStyleProperty(sibling.tid, "max-width", "none"),
      model.setStyleProperty(sibling.tid, "max-height", "none"),
      model.setStyleProperty(sibling.tid, "min-width", "0"),
      model.setStyleProperty(sibling.tid, "min-height", "0"));
  }
  let groupWidthPx: string | null = toPixels(snapshot.w),
    groupHeightPx: string | null = toPixels(snapshot.h);
  groupWidthPx != null &&
    groupHeightPx != null &&
    (model.setStyleProperty(snapshot.parentTid, "width", groupWidthPx),
    model.setStyleProperty(snapshot.parentTid, "height", groupHeightPx),
    model.setStyleProperty(snapshot.parentTid, "box-sizing", "border-box"),
    model.setStyleProperty(snapshot.parentTid, "max-width", "none"),
    model.setStyleProperty(snapshot.parentTid, "max-height", "none"),
    model.setStyleProperty(snapshot.parentTid, "flex-grow", "0"),
    model.setStyleProperty(snapshot.parentTid, "flex-shrink", "0"),
    model.setStyleProperty(snapshot.parentTid, "flex-basis", "auto"),
    model.inlineStyleValue(snapshot.parentTid, "position") ||
      model.setStyleProperty(snapshot.parentTid, "position", "relative"));
}
export {
  defaultInsertionPoint,
  deleteModelElements,
  insertHtmlIntoModel,
  insertionPointForSelection,
  isDetachableImport,
  restoreGroupPosition,
  sameArrowHtml,
  sameInsertionPoint,
  textToParagraphHtml,
};
