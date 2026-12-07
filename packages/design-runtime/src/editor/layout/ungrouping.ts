import { uiMessage } from '@minedesign/contracts/ui-messages';
/** Restored application module; prepare first, initialize in original order. */
import type { GroupLayoutCapture, LayoutModel } from "../../contracts/layout-group";

import { restoreUngroupedLayout, ungroupedElementRect } from "./grouping";
import { selectedRootElementIds } from "../selection/element-order";

const NothingToUngroupSelectAGroupMessage = (): string => uiMessage("inspector.ungrouping.nothingToUngroupSelectA");
const selfManagedComponentMessage = (): string => uiMessage("inspector.ungrouping.thisComponentManagesItselfSo");
const componentInstanceMessage = (): string => uiMessage("inspector.ungrouping.aComponentInstanceCanT");
const slideMessage = (): string => uiMessage("inspector.ungrouping.aSlideCanTBe");
const repeatedLayerMessage = (): string => uiMessage("inspector.ungrouping.aRepeatedOrConditionalLayer");
const drawingPartMessage = (): string => uiMessage("inspector.ungrouping.partsOfADrawingCan");
function ungroupElementRefusal(model: LayoutModel, tid: number): string | undefined {
  let element = model.element(tid),
    tagName: string = model.tagName(tid) ?? "",
    isGroup: boolean = element?.hasAttribute("data-dc-group") === true;
  if (model.isUneditable(tid))
    return selfManagedComponentMessage();
  if (tagName === "dc-import" || tagName === "x-import")
    return componentInstanceMessage();
  if (
    tagName === "sc-if" ||
    tagName === "sc-for" ||
    (model.isLoopDriven(tid) && !isGroup)
  )
    return repeatedLayerMessage();
  let isSectionContainer: boolean =
    isGroup ||
    (!!element &&
      element.children.length > 0 &&
      [...element.children].every(
        (child: Element): boolean => child.localName === "section",
      ));
  if (
    model.targetParentLocked(tid, "before") &&
    (tagName === "section" || !isSectionContainer)
  )
    return slideMessage();
  if (element?.closest("svg")) return drawingPartMessage();
  let hasTextNode: boolean = [...(element?.childNodes ?? [])].some(
    (node: Node): boolean =>
      node.nodeType === Node.TEXT_NODE &&
      (node.nodeValue ?? "").trim() !== "",
  );
  if (!element || hasTextNode || model.childTids(tid).length === 0)
    return NothingToUngroupSelectAGroupMessage();
}
function selectionUngroupRefusal(
  model: LayoutModel,
  tids: number[],
): string | undefined {
  let firstRefusal: string | undefined;
  for (let tid of selectedRootElementIds(model, [
    ...tids,
  ])) {
    let refusal: string | undefined = ungroupElementRefusal(model, tid);
    if (refusal === undefined) return;
    firstRefusal ??= refusal;
  }
  return firstRefusal;
}
function ungroupModelElement(
  model: LayoutModel,
  tid?: number,
  layoutByTid?: Map<number, GroupLayoutCapture> | null,
): Element[] | null {
  // 运行时保证：调用方只在拿到选中 tid 时才解组；缺失时与原来一样按无效 tid 处理。
  if (!model.element(tid!)?.parentNode) return null;
  let zIndexValue: string = /^(absolute|relative|fixed|sticky)$/.test(
    model.effectiveStyleValue(tid!, "position").trim(),
  )
    ? model.effectiveStyleValue(tid!, "z-index").trim()
    : "";
  for (let childTid of model.childTids(tid!)) {
    let childLayout = layoutByTid?.get(childTid);
    childLayout &&
      (childLayout.position !== "flow" &&
        !childLayout.sameSpace &&
        !childLayout.transformed &&
        restoreUngroupedLayout(
          model,
          childTid,
          childLayout,
          ungroupedElementRect(model, childTid, childLayout),
          0,
          0,
        ),
      /^-?\d+$/.test(zIndexValue) &&
        childLayout.positioned &&
        !model.hasAuthoredStyle(childTid, "z-index") &&
        model.setStyleProperty(childTid, "z-index", zIndexValue));
  }
  return model.unwrapElement(tid!);
}
export {
  componentInstanceMessage as LayoutUngroupingLabel,
  slideMessage,
  repeatedLayerMessage,
  drawingPartMessage,
  NothingToUngroupSelectAGroupMessage,
  selectionUngroupRefusal,
  selfManagedComponentMessage,
  ungroupElementRefusal,
  ungroupModelElement,
};
