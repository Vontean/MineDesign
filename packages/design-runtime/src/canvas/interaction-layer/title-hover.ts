import type { Dispatch, SetStateAction } from "react";
import { vectorToolStateReact as React } from "../../editor/vector/tool-state";
import { isAboveTitleRect } from "../pending-artboards";

/** 标题悬停只读取指针目标与坐标。 */
interface TitleHoverEvent {
  type: string;
  target: EventTarget | null;
  relatedTarget: EventTarget | null;
  clientX: number;
  clientY: number;
}

/** 正在跟踪的标题悬停：元素、文件名与释放监听的函数。 */
interface TitleHoverState {
  el: HTMLElement;
  file: string;
  release(): void;
}

/** 跨标题和 iframe 跟踪指针悬停，并在卸载时释放监听。 */
export function useArtboardTitleHover() {
  let [hoveredFile, setHoveredFile]: [string | null, Dispatch<SetStateAction<string | null>>] = (0,
    React.useState)<string | null>(null),
    titleHoverRef: { current: TitleHoverState | null } = (0, React.useRef)(null);
  (0, React.useEffect)(
    (): (() => void) => (): void => titleHoverRef.current?.release(),
    [],
  );
  let trackTitleHover: (element: HTMLElement, file: string) => void = (
      element: HTMLElement,
      file: string,
    ): void => {
      titleHoverRef.current?.release();
      let stopTitleHover: () => void = (): void => {
          window.removeEventListener(
            "pointermove",
            handleTitleHoverMove,
            true,
          );
          window.removeEventListener(
            "pointerout",
            handleTitleHoverMove,
            true,
          );
          titleHoverRef.current = null;
        },
        handleTitleHoverMove: (event: TitleHoverEvent) => void = (event: TitleHoverEvent): void => {
          let hoverTarget: EventTarget | null =
            event.type !== "pointerout"
              ? event.target
              : event.relatedTarget instanceof HTMLIFrameElement
                ? event.relatedTarget
                : null;
          (event.type === "pointerout"
            ? event.relatedTarget != null && hoverTarget == null
            : isAboveTitleRect(
                event.clientX,
                event.clientY,
                element.getBoundingClientRect(),
              )) ||
            (stopTitleHover(),
            setHoveredFile(
              hoverTarget instanceof Element
                ? (hoverTarget
                    .closest("[data-mega-artboard]")
                    ?.getAttribute("data-mega-artboard") ?? null)
                : null,
            ));
        };
      window.addEventListener("pointermove", handleTitleHoverMove, true);
      window.addEventListener("pointerout", handleTitleHoverMove, true);
      titleHoverRef.current = {
        el: element,
        file: file,
        release: stopTitleHover,
      };
    },
    isPointerAboveOtherTitle: (event: { clientX: number; clientY: number }, file: string) => boolean = (event: { clientX: number; clientY: number }, file: string): boolean => {
      let current: TitleHoverState | null = titleHoverRef.current;
      return (
        current != null &&
        current.file !== file &&
        isAboveTitleRect(
          event.clientX,
          event.clientY,
          current.el.getBoundingClientRect(),
        )
      );
    };
  return { hoveredFile, setHoveredFile, titleHoverRef, trackTitleHover, isPointerAboveOtherTitle };
}
