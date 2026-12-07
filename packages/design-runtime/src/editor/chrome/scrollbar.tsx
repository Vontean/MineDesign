import { useUiLocale } from '../../ui-locale.ts';
/** Restored application module; prepare first, initialize in original order. */
import type * as React from "react";
import { load_react, load_react_jsx_runtime } from "../../dependencies";
import { joinClassNames } from "./overlay-state";
import { toModuleNamespace } from "../../module-helpers";

/** 浮动滚动条一次测量得到的几何信息。 */
interface ScrollbarMetrics {
  top: number;
  height: number;
  right: number;
  overflows: boolean;
  trackTop: number;
}

/** 拖动滑块时的起点与指针。 */
interface ScrollbarDragState {
  startY: number;
  startTop: number;
  pointerId: number;
}

interface FloatingScrollbarProps {
  target?: { current: HTMLElement | null };
  className?: string;
}

var reactChromeScrollbar: typeof import("react") & { default: typeof import("react") };
var jsxChromeScrollbar: typeof import("react/jsx-runtime") & { default: typeof import("react/jsx-runtime") };
const ChromeScrollbarLabel = "[scrollbar-width:none] [&::-webkit-scrollbar]:hidden";
const ChromeScrollbarConstant = 6;
const scrollbarRightInset = 2;
const scrollbarMinThumbHeight = 24;
const ChromeScrollbarDelayMs = 800;
const ChromeScrollbarClassNames = "rounded-full bg-alpha-3 hover:bg-alpha-4 data-[dragging]:bg-alpha-4 transition-opacity duration-150 motion-reduce:transition-none touch-none";
function getScrollbarMetrics(scroller: HTMLElement, isExplicitTarget?: boolean): ScrollbarMetrics {
  let {
      scrollHeight: scrollHeight,
      clientHeight: clientHeight,
      scrollTop: scrollTop,
    } = scroller,
    overflows = scrollHeight > clientHeight + 1,
    trackHeight = clientHeight,
    thumbHeight = overflows
      ? Math.max(
          scrollbarMinThumbHeight,
          Math.round((clientHeight / scrollHeight) * trackHeight),
        )
      : 0,
    maxThumbTop = trackHeight - thumbHeight,
    thumbTop = overflows
      ? Math.round((scrollTop / (scrollHeight - clientHeight)) * maxThumbTop)
      : 0,
    thumbRight = scrollbarRightInset,
    trackTop = 0;
  if (isExplicitTarget) {
    let offsetParent = scroller.offsetParent;
    thumbRight =
      (offsetParent ? offsetParent.clientWidth : scroller.offsetWidth) -
      (scroller.offsetLeft + scroller.offsetWidth) +
      scrollbarRightInset;
    trackTop = scroller.offsetTop;
  } else {
    let computedStyle = getComputedStyle(scroller);
    thumbRight =
      scrollbarRightInset - (parseFloat(computedStyle.paddingRight) || 0);
    thumbTop -= clientHeight - (parseFloat(computedStyle.paddingBottom) || 0);
  }
  return {
    top: thumbTop,
    height: thumbHeight,
    right: thumbRight,
    overflows: overflows,
    trackTop: trackTop,
  };
}
function FloatingScrollbar({
  target: target,
  className: className,
}: FloatingScrollbarProps) {
  useUiLocale();
  let rootRef: { current: HTMLDivElement | null } = (0, reactChromeScrollbar.useRef)(null),
    thumbRef: { current: HTMLDivElement | null } = (0, reactChromeScrollbar.useRef)(null),
    // 初始没有测量结果；之后由 scheduleMeasure 写入 ScrollbarMetrics。
    [metrics, setMetrics]: [ScrollbarMetrics | null, (next: ScrollbarMetrics | null | ((previous: ScrollbarMetrics | null) => ScrollbarMetrics | null)) => void] = (0, reactChromeScrollbar.useState)(null as ScrollbarMetrics | null),
    [isVisible, setIsVisible] = (0, reactChromeScrollbar.useState)(false),
    [isDragging, setIsDragging] = (0, reactChromeScrollbar.useState)(false),
    isHoveringRef = (0, reactChromeScrollbar.useRef)(false),
    dragStateRef: { current: ScrollbarDragState | null } = (0, reactChromeScrollbar.useRef)(null),
    hideTimerRef: { current: ReturnType<typeof setTimeout> | null } = (0, reactChromeScrollbar.useRef)(null),
    scheduleHide = (0, reactChromeScrollbar.useCallback)((): void => {
      hideTimerRef.current && clearTimeout(hideTimerRef.current);
      hideTimerRef.current = setTimeout((): void => {
        hideTimerRef.current = null;
        !isHoveringRef.current && !dragStateRef.current && setIsVisible(false);
      }, ChromeScrollbarDelayMs);
    }, []);
  (0, reactChromeScrollbar.useEffect)(() => {
    // isExplicitTarget 就是 target !== undefined，取目标时按原实现直接读取。
    let isExplicitTarget = target !== undefined,
      scrollerElement = isExplicitTarget
        // isExplicitTarget 就是 target !== undefined；保持原实现直接读取。
        ? target!.current
        : (rootRef.current?.parentElement ?? null);
    if (!scrollerElement) return;
    let frameId = 0,
      scheduleMeasure = (): void => {
        frameId ||
          (frameId = requestAnimationFrame((): void => {
            frameId = 0;
            let nextMetrics = getScrollbarMetrics(scrollerElement, isExplicitTarget);
            setMetrics(
              (previousMetrics: ScrollbarMetrics | null): ScrollbarMetrics | null =>
                previousMetrics &&
                previousMetrics.top === nextMetrics.top &&
                previousMetrics.height === nextMetrics.height &&
                previousMetrics.right === nextMetrics.right &&
                previousMetrics.overflows === nextMetrics.overflows &&
                previousMetrics.trackTop === nextMetrics.trackTop
                  ? previousMetrics
                  : nextMetrics,
            );
          }));
      },
      handleScroll = (): void => {
        scheduleMeasure();
        setIsVisible(true);
        scheduleHide();
      },
      handlePointerOver = (event: PointerEvent): void => {
        // 指针事件目标按元素处理：保持原实现，非元素目标与原来一样按可选链取到 null。
        let eventTarget = event.target as Element | null,
          nearestScrollbar =
            eventTarget?.closest?.("[data-kit=overlay-scrollbar]") ?? null,
          isOwnScroller =
            (nearestScrollbar && nearestScrollbar !== rootRef.current
              ? null
              : (eventTarget?.closest?.("[data-overlay-scroller]") ?? null)) ===
            scrollerElement;
        isHoveringRef.current = isOwnScroller;
        isOwnScroller
          ? (scheduleMeasure(), setIsVisible(true))
          : dragStateRef.current || setIsVisible(false);
      },
      handlePointerLeave = (): void => {
        isHoveringRef.current = false;
        dragStateRef.current || scheduleHide();
      };
    scrollerElement.setAttribute("data-overlay-scroller", "");
    scrollerElement.addEventListener("scroll", handleScroll, {
      passive: true,
    });
    scrollerElement.addEventListener("pointerover", handlePointerOver);
    scrollerElement.addEventListener("pointerleave", handlePointerLeave);
    let resizeObserver =
      typeof ResizeObserver == "function"
        ? new ResizeObserver(scheduleMeasure)
        : null;
    resizeObserver?.observe(scrollerElement);
    let mutationObserver =
      typeof MutationObserver == "function"
        ? new MutationObserver(scheduleMeasure)
        : null;
    mutationObserver?.observe(scrollerElement, {
      childList: true,
      subtree: true,
      characterData: true,
    });
    scrollerElement.addEventListener("input", scheduleMeasure);
    scheduleMeasure();
    return (): void => {
      scrollerElement.removeAttribute("data-overlay-scroller");
      scrollerElement.removeEventListener("scroll", handleScroll);
      scrollerElement.removeEventListener("pointerover", handlePointerOver);
      scrollerElement.removeEventListener("pointerleave", handlePointerLeave);
      scrollerElement.removeEventListener("input", scheduleMeasure);
      resizeObserver?.disconnect();
      mutationObserver?.disconnect();
      frameId && cancelAnimationFrame(frameId);
      hideTimerRef.current && clearTimeout(hideTimerRef.current);
    };
  }, [target, scheduleHide]);
  let getScrollTarget = (): HTMLElement | null =>
      target !== undefined
        ? target.current
        : (rootRef.current?.parentElement ?? null),
    handleThumbPointerDown = (event: React.PointerEvent<HTMLDivElement>): void => {
      if (event.button !== 0) return;
      let scrollTarget = getScrollTarget();
      if (scrollTarget) {
        event.preventDefault();
        event.stopPropagation();
        try {
          event.currentTarget.setPointerCapture(event.pointerId);
        } catch {}
        dragStateRef.current = {
          startY: event.clientY,
          startTop: scrollTarget.scrollTop,
          pointerId: event.pointerId,
        };
        setIsDragging(true);
        setIsVisible(true);
      }
    },
    handleThumbPointerMove = (event: React.PointerEvent<HTMLDivElement>): void => {
      let current = dragStateRef.current,
        activeScrollTarget = getScrollTarget();
      if (!current || !activeScrollTarget || event.pointerId !== current.pointerId)
        return;
      let { scrollHeight: targetScrollHeight, clientHeight: targetClientHeight } = activeScrollTarget,
        currentThumbHeight = metrics?.height ?? scrollbarMinThumbHeight,
        maxThumbTravel = targetClientHeight - currentThumbHeight;
      maxThumbTravel <= 0 ||
        (activeScrollTarget.scrollTop =
          current.startTop +
          ((event.clientY - current.startY) * (targetScrollHeight - targetClientHeight)) / maxThumbTravel);
    },
    handleThumbPointerUp = (event: React.PointerEvent<HTMLDivElement>): void => {
      let current = dragStateRef.current;
      !current ||
        event.pointerId !== current.pointerId ||
        ((dragStateRef.current = null),
        setIsDragging(false),
        event.currentTarget.hasPointerCapture(event.pointerId) &&
          event.currentTarget.releasePointerCapture(event.pointerId),
        isHoveringRef.current || scheduleHide());
    },
    handleThumbPointerEnter = (): void => {
      isHoveringRef.current = true;
      setIsVisible(true);
    },
    handleThumbPointerLeave = (): void => {
      isHoveringRef.current = false;
      dragStateRef.current || scheduleHide();
    },
    isThumbVisible = isVisible && metrics?.overflows === true,
    hasExplicitTarget = target !== undefined,
    thumbElement = metrics ? (
      <div
        ref={thumbRef}
        data-kit={"overlay-scrollbar-thumb"}
        data-dragging={isDragging ? "" : undefined}
        className={joinClassNames(
          "absolute cursor-default select-none",
          ChromeScrollbarClassNames,
          !isThumbVisible && "pointer-events-none",
        )}
        style={{
          width: ChromeScrollbarConstant,
          right: metrics.right,
          top: (hasExplicitTarget ? metrics.trackTop : 0) + metrics.top,
          height: metrics.height,
          opacity: isThumbVisible ? 1 : 0,
        }}
        onPointerEnter={handleThumbPointerEnter}
        onPointerLeave={handleThumbPointerLeave}
        onPointerDown={handleThumbPointerDown}
        onPointerMove={handleThumbPointerMove}
        onPointerUp={handleThumbPointerUp}
        onPointerCancel={handleThumbPointerUp}
      />
    ) : null;
  return (
    <div
      ref={rootRef}
      aria-hidden={"true"}
      data-kit={"overlay-scrollbar"}
      className={joinClassNames(
        hasExplicitTarget
          ? "contents"
          : "sticky bottom-0 z-10 h-0 w-full shrink-0 overflow-visible",
        className,
      )}
    >
      {thumbElement}
    </div>
  );
}
export {
  ChromeScrollbarClassNames,
  ChromeScrollbarConstant,
  scrollbarRightInset,
  scrollbarMinThumbHeight,
  ChromeScrollbarDelayMs,
  ChromeScrollbarLabel,
  FloatingScrollbar,
  getScrollbarMetrics,
  jsxChromeScrollbar,
  reactChromeScrollbar,
};
// 保留 install（spec 例外 ① 懒加载：经 load_react、load_react_jsx_runtime 取得 React 运行时命名空间，须在启动注入 React 后执行）
export function installEditorChromeScrollbar(): () => void {
  return () => {
    reactChromeScrollbar = toModuleNamespace(
      load_react(),
      1,
    );
    jsxChromeScrollbar = toModuleNamespace(
      load_react_jsx_runtime(),
      1,
    );
  };
}
