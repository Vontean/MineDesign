/** Restored application module; prepare first, initialize in original order. */
import { revealSessionStripControl } from "../editor/session-strip/reveal";
import { hasBlockingEditorOverlay } from "../editor/text/typing-target";

const quickActionsFocusableSelector: string =
  'button:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';
/** 键盘事件绑定的工具条元素；target 与 currentTarget 都在它的子树内。 */
type QuickActionsKeyEvent = KeyboardEvent & { currentTarget: Element };
function handleQuickActionsArrowKeys(event: QuickActionsKeyEvent): void {
  if (
    event.defaultPrevented ||
    event.altKey ||
    event.metaKey ||
    event.ctrlKey ||
    hasBlockingEditorOverlay()
  )
    return;
  let isBackwardKey: boolean = event.key === "ArrowLeft" || event.key === "ArrowUp",
    isForwardKey: boolean = event.key === "ArrowRight" || event.key === "ArrowDown";
  if (!isBackwardKey && !isForwardKey && event.key !== "Home" && event.key !== "End")
    return;
  // 原实现按 HTMLElement 读取 tagName/isContentEditable/closest；按键事件的目标是工具条内的元素。
  let target: HTMLElement = event.target as HTMLElement;
  if (
    /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName) ||
    target.isContentEditable ||
    !event.currentTarget.contains(target) ||
    target.closest('[role="dialog"], [role="menu"], [role="listbox"]') !==
      null
  )
    return;
  // 选择器只匹配 button/input/select/[tabindex]，运行时都是 HTMLElement。
  // 可聚焦选择器只匹配 HTML 元素。
  let focusableItems: HTMLElement[] = Array.from(
    event.currentTarget.querySelectorAll(quickActionsFocusableSelector),
  ).filter(
    (candidate: Element): boolean =>
      candidate.closest('[role="dialog"], [role="menu"], [role="listbox"]') ===
        null && candidate.getClientRects().length > 0,
  ) as HTMLElement[];
  if (focusableItems.length === 0) return;
  let currentIndex: number = focusableItems.findIndex(
      (candidate: HTMLElement): boolean =>
        candidate === target || candidate.contains(target),
    ),
    nextIndex: number =
      event.key === "Home"
        ? 0
        : event.key === "End"
          ? focusableItems.length - 1
          : currentIndex === -1
            ? 0
            : (currentIndex + (isForwardKey ? 1 : -1) + focusableItems.length) % focusableItems.length;
  event.preventDefault();
  let nextItem: HTMLElement = focusableItems[nextIndex];
  nextItem.focus({
    preventScroll: true,
  });
  revealSessionStripControl(event.currentTarget, nextItem);
}
export {
  handleQuickActionsArrowKeys,
  quickActionsFocusableSelector,
};
