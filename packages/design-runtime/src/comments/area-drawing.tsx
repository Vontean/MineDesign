import { Fragment, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { useUiLocale } from '../ui-locale.ts';
import type { CommentPoint, CommentRect } from "./area-geometry";

/** 拖动超过这个距离（屏幕像素）才算画出了区域。 */
export const commentAreaDragThreshold = 12;

/** 区域描边的屏幕矩形与可选的起点、手柄。 */
export interface CommentAreaOutlineProps {
  rect: { left: number; top: number; width: number; height: number };
  origin?: CommentPoint | null;
  handle?: boolean;
  onHandlePointerDown?: (event: ReactPointerEvent<HTMLDivElement>) => void;
  kind: "thread" | "marquee" | "drawn";
}

export function CommentAreaOutline({ rect, origin, handle, onHandlePointerDown, kind }: CommentAreaOutlineProps) {
  useUiLocale();
  return (
    <Fragment>
      <div
        aria-hidden={true}
        data-testid={"comment-area-outline"}
        data-kind={kind}
        className={
          "pointer-events-none absolute border border-dashed border-editor-comment-target"
        }
        style={{
          left: rect.left,
          top: rect.top,
          width: rect.width,
          height: rect.height,
        }}
      />
      {origin ? (<div
          aria-hidden={true}
          data-testid={"comment-area-origin"}
          className={
            "pointer-events-none absolute rounded-full ring-6 ring-inset ring-editor-comment-target"
          }
          style={{
            left: origin.x - 10 / 2,
            top: origin.y - 10 / 2,
            width: 10,
            height: 10,
            outline: "2px solid transparent",
            outlineOffset: -2,
          }}
        />) : (null)}
      {origin && handle ? (<div
          data-area-handle={""}
          className={"absolute rounded-full"}
          style={{
            left: origin.x - 18 / 2,
            top: origin.y - 18 / 2,
            width: 18,
            height: 18,
            cursor: "nwse-resize",
          }}
          onPointerDown={onHandlePointerDown}
        />) : (null)}
    </Fragment>
  );
}

/** 拖拽中的框选：pin 是画布坐标的固定点，x1/y1 是图层像素里的当前点。 */
export interface CommentMarquee {
  pin: CommentPoint;
  x1: number;
  y1: number;
  resizing: boolean;
}

/** 框选结束时交给调用方的结果：c0、c1 是画布坐标的两端，at 是弹出评论框的屏幕位置。 */
export interface CommentAreaDrawn {
  c0: CommentPoint;
  c1: CommentPoint;
  at: CommentPoint;
  resizing: boolean;
}

export interface CommentAreaMarqueeHandlers {
  /** 屏幕位置 -> 画布坐标；图层不可用时为 null。 */
  toLocal(clientX: number, clientY: number): CommentPoint | null;
  toClient(point: CommentPoint): CommentPoint | null;
  stage(): HTMLElement | null;
  /** 移动超过这个距离才算拖拽，否则当作点击。 */
  slopPx: number;
  onClick(event: PointerEvent): void;
  /** 没有产生区域（取消、点击或太小）。 */
  onNothing(): void;
  /** 开始拖拽新区域时调用；调整已有区域大小时不调用。 */
  onLive?(): void;
  onArea(area: CommentAreaDrawn): void;
}

export interface CommentAreaMarquee {
  marquee: CommentMarquee | null;
  drawing(): boolean;
  /** 开始一次框选；resizeAnchor 是调整已有区域时固定的对角点。图层不可用或锚点缺失时返回 false。 */
  start(startEvent: PointerEvent, captureTarget: Element, resizeAnchor?: CommentPoint): boolean;
  cancel(): void;
}

/** 区域评论的框选手势：一次按下到抬起的监听、取消和结果回调都在这里。 */
export function useCommentAreaMarquee(handlers: CommentAreaMarqueeHandlers): CommentAreaMarquee {
  const [marquee, setMarquee] = useState<CommentMarquee | null>(null);
  const handlersRef = useRef(handlers);
  handlersRef.current = handlers;
  const activeDrawRef = useRef<{ id: number; cleanup(): void } | null>(null);
  const cancelDrawing = (): void => {
    activeDrawRef.current?.cleanup();
    activeDrawRef.current = null;
    setMarquee(null);
  };
  useEffect(() => () => activeDrawRef.current?.cleanup(), []);
  return {
    marquee,
    drawing: () => activeDrawRef.current !== null,
    start: (startEvent, captureTarget, resizeAnchor) => {
      const handlersAtStart = handlersRef.current;
      const stageElement = handlersAtStart.stage();
      const anchorPoint = resizeAnchor ?? handlersAtStart.toLocal(startEvent.clientX, startEvent.clientY);
      if (!stageElement || anchorPoint == null) return false;
      cancelDrawing();
      const pointerId = startEvent.pointerId;
      try {
        captureTarget.setPointerCapture(pointerId);
      } catch {}
      const abortDrawing = (): void => {
        cancelDrawing();
        handlersRef.current.onNothing();
      };
      const exceedsSlop = (moveEvent: PointerEvent): boolean =>
        Math.hypot(moveEvent.clientX - startEvent.clientX, moveEvent.clientY - startEvent.clientY) >
        handlersRef.current.slopPx;
      let hasStartedDrag = false;
      const handlePointerMove = (moveEvent: PointerEvent): void => {
        if (moveEvent.pointerId !== pointerId) return;
        if ((moveEvent.buttons & 1) === 0) return abortDrawing();
        if (!hasStartedDrag && !exceedsSlop(moveEvent)) return;
        !hasStartedDrag && !resizeAnchor && handlersRef.current.onLive?.();
        hasStartedDrag = true;
        const bounds = stageElement.getBoundingClientRect();
        setMarquee({
          pin: anchorPoint,
          x1: moveEvent.clientX - bounds.left,
          y1: moveEvent.clientY - bounds.top,
          resizing: resizeAnchor !== undefined,
        });
      };
      const handlePointerUp = (upEvent: PointerEvent): void => {
        if (upEvent.pointerId !== pointerId) return;
        cancelDrawing();
        const handlersAtRelease = handlersRef.current;
        if (upEvent.button !== 0) return handlersAtRelease.onNothing();
        if (!exceedsSlop(upEvent)) {
          resizeAnchor || handlersAtRelease.onClick(upEvent);
          return handlersAtRelease.onNothing();
        }
        const endLocal = handlersAtRelease.toLocal(upEvent.clientX, upEvent.clientY);
        const anchorClient = handlersAtRelease.toClient(anchorPoint);
        if (
          endLocal == null ||
          !anchorClient ||
          Math.abs(upEvent.clientX - anchorClient.x) < commentAreaDragThreshold ||
          Math.abs(upEvent.clientY - anchorClient.y) < commentAreaDragThreshold
        )
          return handlersAtRelease.onNothing();
        handlersAtRelease.onArea({
          c0: anchorPoint,
          c1: endLocal,
          at: resizeAnchor ? anchorClient : { x: upEvent.clientX, y: upEvent.clientY },
          resizing: resizeAnchor !== undefined,
        });
      };
      const handleKeyDown = (event: KeyboardEvent): void => {
        event.key !== "Escape" ||
          !activeDrawRef.current ||
          (event.preventDefault(), event.stopPropagation(), abortDrawing());
      };
      const handlePointerCancel = (cancelEvent: PointerEvent): void => {
        cancelEvent.pointerId === pointerId && abortDrawing();
      };
      window.addEventListener("pointermove", handlePointerMove, true);
      window.addEventListener("pointerup", handlePointerUp, true);
      window.addEventListener("pointercancel", handlePointerCancel, true);
      window.addEventListener("keydown", handleKeyDown, true);
      window.addEventListener("blur", abortDrawing);
      activeDrawRef.current = {
        id: pointerId,
        cleanup: () => {
          window.removeEventListener("pointermove", handlePointerMove, true);
          window.removeEventListener("pointerup", handlePointerUp, true);
          window.removeEventListener("pointercancel", handlePointerCancel, true);
          window.removeEventListener("keydown", handleKeyDown, true);
          window.removeEventListener("blur", abortDrawing);
          try {
            captureTarget.hasPointerCapture(pointerId) && captureTarget.releasePointerCapture(pointerId);
          } catch {}
        },
      };
      return true;
    },
    cancel: cancelDrawing,
  };
}

/** 已画好、等待写评论的区域：ox/oy 是拖动起点（画布坐标）。 */
export type DrawnCommentArea = CommentRect & { ox: number; oy: number };

export interface PendingCommentArea {
  drawn: DrawnCommentArea | null;
  show(rect: DrawnCommentArea | null): void;
  /** 评论框打开后暂存区域，评论框关闭或换页时按 scope 决定是否恢复。 */
  hold(rect: DrawnCommentArea, heldScope: string): void;
  restore(): void;
  clear(): void;
}

/** 评论框打开期间保持已画好的区域可见；离开评论框或换页后清掉。 */
export function usePendingCommentArea(isComposing: boolean, scope: string): PendingCommentArea {
  const [drawnRect, setDrawnRect] = useState<DrawnCommentArea | null>(null);
  const heldRef = useRef<{ rect: DrawnCommentArea; scope: string } | null>(null);
  const latestRef = useRef({ composing: isComposing, scope });
  latestRef.current = { composing: isComposing, scope };
  const restoreHeld = (): void => {
    const current = heldRef.current;
    setDrawnRect(latestRef.current.composing && current?.scope === latestRef.current.scope ? current.rect : null);
  };
  const clearHeld = (): void => {
    heldRef.current = null;
    setDrawnRect(null);
  };
  useEffect((): void => {
    isComposing || clearHeld();
  }, [isComposing]);
  useEffect(restoreHeld, [scope]);
  return {
    drawn: drawnRect,
    show: setDrawnRect,
    hold: (rect, heldScope) => {
      heldRef.current = { rect, scope: heldScope };
    },
    restore: restoreHeld,
    clear: clearHeld,
  };
}
