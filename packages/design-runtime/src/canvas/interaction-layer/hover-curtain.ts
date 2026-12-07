import { vectorToolStateReact as React } from '../../editor/vector/tool-state';
import { setPrimaryModifierHeld, subscribePrimaryModifierHeld } from '../../editor/primary-modifier';
import { pickerHoverAt } from '../../editor/picker/bridge';
import { createPreviewHandle } from '../../preview/evaluation';
import { isPrimaryModifierEvent } from '../interaction-geometry';
import type { Point } from '../../contracts/geometry';

/** 画板句柄中悬停遮罩用到的部分。 */
export interface HoverCurtainArtboardHandle {
  previewFrameRef: { current: HTMLIFrameElement | null };
  textTids(): number[];
}

/** 悬停遮罩只读取指针类型、按键与画板内坐标。 */
interface HoverCurtainPointerEvent {
  pointerType: string;
  /** 指针移动事件带按键位；槽位转发的事件类型未声明该字段。 */
  buttons?: number;
  altKey: boolean;
  metaKey: boolean;
  ctrlKey: boolean;
  shiftKey: boolean;
  nativeEvent: { offsetX: number; offsetY: number };
}

/** 当前悬停遮罩状态：文件、画板内坐标、是否深入与动画帧。 */
interface HoverCurtainState {
  file: string;
  x: number;
  y: number;
  deep: boolean;
  raf: number;
}

export function toggleArtboardDragCurtain(
  artboard?: HoverCurtainArtboardHandle,
  enabled?: Point | null,
  templateIds: readonly number[] = [],
  passthrough: boolean = false,
): void {
  let previewHandle = artboard
    ? createPreviewHandle(artboard.previewFrameRef.current)
    : null;
  previewHandle &&
    pickerHoverAt(
      previewHandle,
      enabled,
      // pickerHoverAt 运行时按数组读取模板序号；调用方也可能传只读数组。
      templateIds as number[],
      passthrough,
      (enabled && artboard?.textTids()) ?? [],
    );
}
/** 在选中画板上协调 hover 遮罩、修饰键和清理。 */
export function useArtboardHoverCurtain({
  artboardHandlesRef, selectedTidsByFileRef, canEditCanvas, armedTool,
  focusedFile, fullscreenFile, playingFile, isTouchPointer, selectedArtboards,
}: {
  artboardHandlesRef: { current: ReadonlyMap<string, HoverCurtainArtboardHandle> };
  selectedTidsByFileRef: { current: Readonly<Record<string, readonly number[]>> | null | undefined };
  canEditCanvas: boolean;
  armedTool: string | null | undefined;
  focusedFile: string | null;
  fullscreenFile: string | null;
  playingFile: string | null;
  isTouchPointer: boolean;
  selectedArtboards: ReadonlySet<string>;
}) {
  const hoverCurtainRef: { current: HoverCurtainState | null } = (0, React.useRef)(null);
  let cancelHoverCurtain: () => void = (0,
    React.useCallback)((): void => {
      let current: HoverCurtainState | null = hoverCurtainRef.current;
      current &&
        (current.raf && cancelAnimationFrame(current.raf),
        (hoverCurtainRef.current = null),
        toggleArtboardDragCurtain(artboardHandlesRef.current.get(current.file), null));
    }, []),
    scheduleHoverCurtain: (file: string, event: HoverCurtainPointerEvent) => void = (file: string, event: HoverCurtainPointerEvent): void => {
      if (
        !canEditCanvas ||
        event.pointerType === "touch" ||
        event.buttons !== 0 ||
        (armedTool != null &&
          armedTool !== "select" &&
          armedTool !== "vector")
      ) {
        cancelHoverCurtain();
        return;
      }
      hoverCurtainRef.current && hoverCurtainRef.current.file !== file && cancelHoverCurtain();
      let hoverState: HoverCurtainState = (hoverCurtainRef.current ??= {
        file: file,
        x: 0,
        y: 0,
        deep: false,
        raf: 0,
      });
      hoverState.x = event.nativeEvent.offsetX;
      hoverState.y = event.nativeEvent.offsetY;
      hoverState.deep = isPrimaryModifierEvent(event);
      setPrimaryModifierHeld(hoverState.deep);
      !hoverState.raf &&
        (hoverState.raf = requestAnimationFrame((): void => {
          hoverState.raf = 0;
          hoverCurtainRef.current === hoverState &&
            toggleArtboardDragCurtain(
              artboardHandlesRef.current.get(file),
              {
                x: hoverState.x,
                y: hoverState.y,
              },
              selectedTidsByFileRef.current?.[file],
              hoverState.deep,
            );
        }));
    };
  (0, React.useEffect)(
    (): (() => void) => cancelHoverCurtain,
    [focusedFile, armedTool, canEditCanvas, fullscreenFile, playingFile, cancelHoverCurtain],
  );
  let hoverFocusedFile: string | null =
    canEditCanvas &&
    !isTouchPointer &&
    (armedTool == null || armedTool === "select") &&
    fullscreenFile == null &&
    focusedFile != null &&
    selectedArtboards.has(focusedFile)
      ? focusedFile
      : null;
  (0, React.useEffect)((): void => {
    let current: HoverCurtainState | null = hoverCurtainRef.current;
    hoverFocusedFile == null &&
      current?.file === focusedFile &&
      (current.raf && cancelAnimationFrame(current.raf),
      (hoverCurtainRef.current = null));
  }, [hoverFocusedFile, focusedFile]);
  (0, React.useEffect)(
    (): (() => void) =>
      subscribePrimaryModifierHeld(
        (isDeep: boolean): void => {
          let current: HoverCurtainState | null = hoverCurtainRef.current;
          current &&
            ((current.deep = isDeep),
            !current.raf &&
              toggleArtboardDragCurtain(
                artboardHandlesRef.current.get(current.file),
                {
                  x: current.x,
                  y: current.y,
                },
                selectedTidsByFileRef.current?.[current.file],
                isDeep,
              ));
        },
      ),
    [],
  );
  return { cancelHoverCurtain, scheduleHoverCurtain };
}
