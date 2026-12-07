import type { PointerEvent as ReactPointerEvent } from "react";
import { isTouchSelectionStart, watchPointerRelease } from "../image-decode-scheduler";
import { selectionPointerDownDecision } from "../hit-testing";
import { boardSelectionItems, hasBoardSelection, type BoardSelection } from "../../editor/selection/canvas-selection";
import type { Artboard } from "../../contracts/canvas";

/** 按下画板标题时的外部依赖。 */
type TitlePressContext = {
  spec: Artboard;
  renamingFile: string | null;
  isSelected: boolean;
  canFocusArtboard: boolean;
  isPlaying: boolean;
  artboardPicking: boolean;
  selectionRef: { current: BoardSelection };
  onSetMoveCommit: ((...args: never[]) => unknown) | undefined;
  onFocus: (file: string) => void;
  onSelectObjects: (selection: BoardSelection, mode: "replace" | "toggle") => void;
  isEventInsideTarget: (event: { target: EventTarget | null; currentTarget: Element }) => boolean;
  selectArtboard: (file: string, additive: boolean) => void;
  hasSelectedElements: () => boolean;
  beginElementMove: (options: {
    pointerId: number;
    captureEl: HTMLElement;
    clientX: number;
    clientY: number;
    leader: { canvas: { file: string } };
    stillAction: () => void;
    armWait: null;
    heldCover: null;
  }) => void;
  beginBoardDragBound: (
    event: ReactPointerEvent<HTMLElement>,
    board: { file: string },
    spec: Artboard,
    selection: BoardSelection,
    click?: unknown,
    shouldFocus?: boolean,
  ) => void;
};

/** 选择判定结果：现在选中、继续携带的选区与点击语义。 */
interface PointerDownDecision {
  selectNow: boolean;
  carry: BoardSelection;
  click: "toggle" | "collapse" | null;
}

/** 标题按下优先处理触摸选择、已选元素移动，再进入画板拖动。 */
export function pressArtboardTitle(event: ReactPointerEvent<HTMLElement>, {
  spec, renamingFile, isSelected, canFocusArtboard, isPlaying, artboardPicking,
  selectionRef, onSetMoveCommit, onFocus, onSelectObjects, isEventInsideTarget,
  selectArtboard, hasSelectedElements, beginElementMove, beginBoardDragBound,
}: TitlePressContext): void {
  if (
    event.button !== 0 ||
    renamingFile === spec.file ||
    !isEventInsideTarget(event)
  )
    return;
  if (
    isTouchSelectionStart(
      event.pointerType,
      isSelected,
    )
  ) {
    let touchShiftKey: boolean = event.shiftKey,
      shouldFocusAfterSelect: boolean =
        !touchShiftKey && !event.altKey;
    watchPointerRelease(
      event.nativeEvent,
      (): void => {
        selectArtboard(spec.file, touchShiftKey);
        canFocusArtboard &&
          shouldFocusAfterSelect &&
          !isPlaying &&
          !artboardPicking &&
          onFocus(spec.file);
      },
    );
    return;
  }
  let shiftKey: boolean = event.shiftKey;
  if (
    onSetMoveCommit &&
    event.pointerType !== "touch" &&
    !shiftKey &&
    !event.altKey &&
    hasBoardSelection(
      selectionRef.current,
      {
        file: spec.file,
      },
    ) &&
    hasSelectedElements()
  ) {
    let shouldFocusOnStill: boolean =
      canFocusArtboard && !isPlaying && !artboardPicking;
    beginElementMove({
      pointerId: event.pointerId,
      captureEl: event.currentTarget,
      clientX: event.clientX,
      clientY: event.clientY,
      leader: {
        canvas: {
          file: spec.file,
        },
      },
      stillAction: (): void => {
        onSelectObjects(
          boardSelectionItems({
            file: spec.file,
          }),
          "replace",
        );
        shouldFocusOnStill && onFocus(spec.file);
      },
      armWait: null,
      heldCover: null,
    });
    return;
  }
  let pressDecision: PointerDownDecision = selectionPointerDownDecision(
    selectionRef.current,
    {
      file: spec.file,
    },
    shiftKey,
  );
  pressDecision.selectNow &&
    selectArtboard(spec.file, shiftKey);
  beginBoardDragBound(
    event,
    {
      file: spec.file,
    },
    spec,
    pressDecision.carry,
    pressDecision.click,
    canFocusArtboard &&
      !shiftKey &&
      !isPlaying &&
      !artboardPicking,
  );
}
