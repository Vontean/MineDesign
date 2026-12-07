/** Restored application module; prepare first, initialize in original order. */
import {
  type Dynamic,
} from "../../runtime-types";
import type * as React from "react";
import { load_react } from "../../dependencies";
import { toModuleNamespace } from "../../module-helpers";

var reactChromeOverlayState: typeof import("react") & { default: typeof import("react") };
const blockingOverlaySelector = [
  "[data-mc-popover]",
  "[data-mc-menu]",
  "[data-mc-scrim]",
  '[data-cds="Menu"]',
  '[data-cds="Popover"]',
  '[data-cds="Dialog"]',
  '[role="alertdialog"]:not([aria-modal="false"])',
  '[role="dialog"][aria-modal="true"]',
].join(", ");
const openCdsOverlaySelector = [
  '[data-cds="Menu"]',
  '[data-cds="ContextMenu"]',
  '[data-cds="DropdownButton"]',
  '[data-cds="SplitDropdownButton"]',
  '[data-cds="ModelSelector"]',
].join(", ");
const undoStepOverlayAttribute = "data-mc-undo-steps";
const heldUndoStepOverlayAttribute = "data-mc-undo-steps-held";
const undoStepPointerState: WeakMap<Element, Set<number>> = new WeakMap();
// 该对象会整体展开到未类型化的属性面板上；精确形状会让那些文件里原本被 any
// 掩盖的 props 不匹配报错，故按实际赋值的属性标注。
var undoStepOverlayProps: {
  "data-mc-undo-steps": string;
  onPointerDownCapture(event: React.PointerEvent<Element>): void;
};
// 有未类型化调用处把返回值与函数分支放进同一三元表达式；精确的 string
// 会让那里原本被 any 掩盖的联合类型报错，故保留动态边界（见最终汇报）。
function joinClassNames(...classNames: Dynamic[]): Dynamic {
  return classNames.filter(Boolean).join(" ");
}
function hasOpenCdsOverlay(root: Document | Element = document): boolean {
  for (let overlay of root.querySelectorAll(openCdsOverlaySelector))
    if (overlay.hasAttribute("data-open")) return true;
  return false;
}
function hasBlockingOverlay(root: Document | Element = document): boolean {
  for (let overlay of root.querySelectorAll(
    blockingOverlaySelector,
  ))
    if (!isClosedOverlay(overlay)) return true;
  return false;
}
function holdOverlayUndoStep(pointerEvent: React.PointerEvent<Element>): void {
  if (pointerEvent.button !== 0) return;
  let currentTarget = pointerEvent.currentTarget,
    ownerDocument = currentTarget.ownerDocument,
    pointerId = pointerEvent.pointerId,
    activePointerIds = undoStepPointerState.get(currentTarget) ?? new Set<number>();
  undoStepPointerState.set(currentTarget, activePointerIds);
  activePointerIds.add(pointerId);
  currentTarget.setAttribute(heldUndoStepOverlayAttribute, "");
  let handlePointerEnd = (endEvent: PointerEvent): void => {
    endEvent.pointerId === pointerId &&
      (activePointerIds.delete(pointerId),
      activePointerIds.size === 0 &&
        currentTarget.removeAttribute(heldUndoStepOverlayAttribute),
      ownerDocument.removeEventListener("pointerup", handlePointerEnd, true),
      ownerDocument.removeEventListener("pointercancel", handlePointerEnd, true));
  };
  ownerDocument.addEventListener("pointerup", handlePointerEnd, true);
  ownerDocument.addEventListener("pointercancel", handlePointerEnd, true);
}
function isUndoBlockedByOverlay(root: Document | Element = document): boolean {
  for (let overlay of root.querySelectorAll(
    blockingOverlaySelector,
  )) {
    if (overlay.hasAttribute(heldUndoStepOverlayAttribute)) return true;
    if (
      !(overlay.hasAttribute("data-mc-scrim") || isClosedOverlay(overlay)) &&
      !overlay.hasAttribute(undoStepOverlayAttribute)
    )
      return true;
  }
  return false;
}
function isClosedOverlay(overlay: Element): boolean {
  return (overlay.closest("[data-open], [data-closed]") ?? overlay).hasAttribute(
    "data-closed",
  );
}
export {
  blockingOverlaySelector,
  hasBlockingOverlay,
  hasOpenCdsOverlay,
  heldUndoStepOverlayAttribute,
  holdOverlayUndoStep,
  isClosedOverlay,
  isUndoBlockedByOverlay,
  joinClassNames,
  openCdsOverlaySelector,
  reactChromeOverlayState,
  undoStepOverlayAttribute,
  undoStepOverlayProps,
  undoStepPointerState,
};
// 保留 install（spec 例外 ① 懒加载：经 load_react 取得 React 运行时命名空间，须在启动注入 React 后执行）
export function installEditorChromeOverlayState(): () => void {
  return () => {
    reactChromeOverlayState = toModuleNamespace(
      load_react(),
      1,
    );
    undoStepOverlayProps = {
      [undoStepOverlayAttribute]: "",
      onPointerDownCapture: holdOverlayUndoStep,
    };
  };
}
