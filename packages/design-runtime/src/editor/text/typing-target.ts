/** Restored application module; prepare first, initialize in original order. */
import { blockingOverlaySelector, heldUndoStepOverlayAttribute, isClosedOverlay, isUndoBlockedByOverlay } from "../chrome/overlay-state";

var blockingOverlaySelectorAlias: string;
const TextTypingTargetRangeCheckboxPattern = /^(range|checkbox|radio|button|submit|reset|color|file|image)$/;
function hasBlockingEditorOverlay(): boolean {
  for (let value of document.querySelectorAll(
    blockingOverlaySelectorAlias,
  ))
    if (!isClosedOverlay(value)) return true;
  return false;
}
function hasHeldUndoOverlay(element: Element | Document = document): boolean {
  return (
    element.querySelector(
      "[" + heldUndoStepOverlayAttribute + "]",
    ) !== null
  );
}
function isCanvasTypingTarget(target?: EventTarget | null): boolean {
  if (target instanceof HTMLElement) {
    if (target.closest("[data-tweak-popup],[data-tweaks-surface]") != null)
      return false;
    if (
      target.tagName === "TEXTAREA" ||
      target.isContentEditable ||
      (target instanceof HTMLInputElement &&
        !TextTypingTargetRangeCheckboxPattern.test(target.type)) ||
      target.closest("[data-note-typing-strip]") != null
    )
      return true;
  }
  if (!isUndoBlockedByOverlay()) return false;
  if (hasHeldUndoOverlay()) return true;
  for (let value of document.querySelectorAll(
    blockingOverlaySelectorAlias,
  ))
    if (
      !(
        value.matches("[data-tweak-popup]") ||
        value.querySelector("[data-tweak-popup]") != null
      ) &&
      !isClosedOverlay(value)
    )
      return true;
  return false;
}
export {
  blockingOverlaySelectorAlias,
  hasBlockingEditorOverlay,
  hasHeldUndoOverlay,
  isCanvasTypingTarget,
  TextTypingTargetRangeCheckboxPattern,
};
// 保留 install（spec 例外 ② 跨模块读取：读取其他模块的 blockingOverlaySelector）
export function installEditorTextTypingTarget(): () => void {
  return () => {
    blockingOverlaySelectorAlias = blockingOverlaySelector;
  };
}
