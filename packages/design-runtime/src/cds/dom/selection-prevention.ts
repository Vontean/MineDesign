import type { SelectionMouseEvent } from "@minedesign/cds/contracts/ui";
import type * as React from "react";
/** 冻结的 mousedown 处理器，模块求值后即可用。 */
export const DomSelectionPreventionFreezeValue: Readonly<{
  onMouseDown: (event: SelectionMouseEvent) => void;
}> = Object.freeze({
  onMouseDown: preventMultipleClickSelection,
});

/** 处理器已提升为模块声明，保留空初始化供旧调用方使用。 */
export function initializeDomSelectionPrevention(): void {}
function preventMultipleClickSelection(event: SelectionMouseEvent): void {
  event.detail <= 1 ||
    event.button !== 0 ||
    (event.target as Element).closest?.(
      "input:not([type='hidden']):not([disabled]),[contenteditable]:not([contenteditable='false']),textarea:not([disabled])",
    ) ||
    event.preventDefault();
}
function withSelectionPrevention<Event extends SelectionMouseEvent>(
  handler?: (event: Event) => void,
): (event: Event) => void {
  return handler
    ? (event) => {
        handler(event);
        preventMultipleClickSelection(event);
      }
    : preventMultipleClickSelection;
}
export {
  preventMultipleClickSelection,
  withSelectionPrevention,
};
