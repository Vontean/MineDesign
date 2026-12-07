import { canvasShapeReact as React } from "../../canvas/shape";
import { inspectorPanelId, linkPopoverAttribute } from "../inspector/context";
import { McFindAttribute } from "../keyboard/find";
import { isOutlineRowTarget } from "../outline/tree";
import { blockingOverlaySelectorAlias } from "../text/typing-target";

/** 外部指针监听只读取调度器的欠账状态。 */
interface OutsidePointerScheduler {
  owes(): boolean;
}

/**
 * 点击编辑区外部时结束文字编辑：选区条、弹层、查找框与检查器内的点击保持文字编辑；
 * 打字静默期点击大纲行时先取消选中，再结束编辑。
 */
export function useTextEditOutsidePointer(
  active: boolean,
  readOnly: boolean,
  pendingTextState: unknown,
  finishOpenTextEdit: () => void,
  clearSelection: () => void,
  typingQuietScheduler: OutsidePointerScheduler,
): void {
  (0, React.useEffect)((): (() => void) | undefined => {
    if (!active || readOnly || pendingTextState === null) return;
    const selectionStripSelector = "[data-mega-selection-strip]";
    const keepTextOpenSelector = `${selectionStripSelector}, [data-base-ui-portal], [data-cds-portal], [${McFindAttribute}], #${inspectorPanelId}, ${blockingOverlaySelectorAlias}`;
    const handleOutsideTextPointerDown = (event: PointerEvent): void => {
      (event.target instanceof Element &&
        event.target.closest(
          typingQuietScheduler.owes()
            ? `${selectionStripSelector}, [${linkPopoverAttribute}]`
            : keepTextOpenSelector,
        )) ||
        (typingQuietScheduler.owes() &&
          event.target instanceof Element &&
          isOutlineRowTarget(event.target) &&
          clearSelection(),
        finishOpenTextEdit());
    };
    document.addEventListener("pointerdown", handleOutsideTextPointerDown, true);
    return (): void =>
      document.removeEventListener("pointerdown", handleOutsideTextPointerDown, true);
  }, [active, readOnly, pendingTextState, finishOpenTextEdit, clearSelection, typingQuietScheduler]);
}
