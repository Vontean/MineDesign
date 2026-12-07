import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type WheelEvent as ReactWheelEvent } from "react";
import { prefersDragGesture, watchPointerRelease } from "../canvas/image-decode-scheduler";
import { useViewport } from "../canvas/viewport-store";
import { toolbarOverlayHeight } from "../editor/toolbar/layout";
import { rotatedAnnotationBounds } from "../platform/file-content";
import { createPreviewHandle } from "../preview/evaluation";
import { parseDesignCommentAnchor, serializeDesignCommentAnchor } from "./anchor-codec";
import { CommentAreaOutline, useCommentAreaMarquee, usePendingCommentArea, type DrawnCommentArea } from "./area-drawing";
import { commentAreaHandlePoint, createCommentOperationToken, nearestCommentAreaCorner, normalizeCommentArea, type CommentPoint, type CommentRect } from "./area-geometry";
import { checkRestoredCommentAnchor, commentRectsEqual, commentScopeKey, createCommentAnchorResolver, createCommentBoardLookup, type CommentAreaRect } from "./anchor-resolution";
import { CommentMarkers } from "./comment-markers";
import { useCommentElementRects } from "./element-rects";
import { bindCustomAnchors, type CommentMoveResult, type CommentsController, type CommentThread } from "./host-controller";
import { canvasCommentScopeKey, commentPointerStrokeInset, useCommentKeyboardTargets } from "./keyboard-targets";
import { clampCommentAreaToViewport, commentObjectAreaDetail, commentObjectAreaShortLabel, commentSurfaceAriaLabel, commentTargetKeyboardHint, isCommentTargetEvent } from "./labels";
import { useCommentModeShortcuts } from "./mode-shortcuts";
import { moveObjectCommentArea, objectCommentAreaRect } from "./object-geometry";
import { CommentPointer, commentPointerCursor } from "./pointer";
import {
  hitTestCommentPoint,
  pickElementAt,
  resolveCommentAreaTarget,
  resolveCommentClickTarget,
  type CommentTarget,
  type CommentTargetContext,
} from "./target-resolution";
import {
  canvasToLayerPoint as toLayerPoint,
  commentAreaOutline,
  commentMarkerTargets,
  commentRevealTarget,
  computeThreadPlacements,
  revealFallbackPoint,
  type CommentRevealTarget,
  type CommentViewport,
} from "./thread-placement";
import type { CommentCamera, CommentHandlesRef, CommentManifest, CommentNote } from "./types";

/** 评论图层需要的画布事实与回调。 */
export interface CanvasCommentsProps {
  manifest: CommentManifest;
  /** 始终指向最新作品清单，核对恢复的锚点时读取。 */
  documentRef: { readonly current: CommentManifest };
  /** 便签在画布上的未旋转外框。 */
  annBox(note: CommentNote): CommentRect;
  /** 便签是否在画板之下。 */
  annUnder?(note: CommentNote): boolean;
  pageKey: string;
  camera: CommentCamera;
  /** 画布根元素。 */
  surfaceRef: { readonly current: HTMLElement | null };
  handlesRef: CommentHandlesRef;
  fullscreenFile: string | null;
  /** 全屏画板内容的外框；不在全屏时为 null。 */
  fullscreenFrame: CommentRect | null;
  playing: boolean;
  /** 评论模式之外也显示评论标记。 */
  showComments?: boolean;
  /** 点评论标记时请求编辑这条评论。 */
  onEditComment?(threadId: string): void;
  /** 请求画布展示评论所在的画板、便签或页面；返回 false 表示无法展示。 */
  onReveal?(target: CommentRevealTarget): boolean | void;
  /** 评论控制器就绪（宿主支持评论时）或释放（null）。 */
  onController?(controller: CommentsController | null): void;
  onModeChange?(isCommenting: boolean): void;
  armedTool: string | null | undefined;
  spaceHeld: boolean;
  /** 正在拖拽、播放等不应响应评论快捷键的手势。 */
  keyHeld: boolean;
}

/** 评论图层的移动结果与评论模式的开关状态；评论模式之外且没有标记要显示时不渲染。 */
export function CanvasComments(props: CanvasCommentsProps) {
  const { manifest, pageKey, camera, surfaceRef, handlesRef, fullscreenFile, fullscreenFrame, armedTool } = props;
  const optionsRef = useRef(props);
  optionsRef.current = props;
  const controllerRef = useRef<CommentsController | null>(null);
  const [hasController, setHasController] = useState(false);
  const lastComposeAtRef = useRef(Number.NEGATIVE_INFINITY);
  // 对外的控制器：记录最近一次 compose 的时间，评论模式刚就绪时据此决定要不要自动聚焦
  const withComposeClock = (controller: CommentsController): CommentsController =>
    new Proxy(controller, {
      get(target, property) {
        if (property === "compose")
          return (...args: Parameters<CommentsController["compose"]>) => (
            (lastComposeAtRef.current = performance.now()),
            target.compose(...args)
          );
        const entry = Reflect.get(target, property, target);
        return typeof entry == "function" ? entry.bind(target) : entry;
      },
    });
  const [isCommentMode, setIsCommentMode] = useState(false);
  const showComments = isCommentMode || props.showComments === true;
  const viewport: CommentViewport = useViewport(showComments, camera);
  const isCommentModeRef = useRef(isCommentMode);
  isCommentModeRef.current = isCommentMode;
  const [isComposing, setIsComposing] = useState(false);
  const [threads, setThreads] = useState<CommentThread[]>([]);
  const threadsRef = useRef(threads);
  threadsRef.current = threads;
  const [hoverRect, setHoverRect] = useState<CommentRect | null>(null);
  // MineDesign：点中元素后输入评论期间，继续框住这个元素（同 Codex），输入框关掉再放开
  const [heldRect, setHeldRect] = useState<CommentRect | null>(null);
  const updateHoverRect = (rect: CommentRect | null): void =>
    setHoverRect((previous) => (commentRectsEqual(previous, rect) ? previous : rect));
  const hoverGenerationRef = useRef(0);
  const lastPointerRef = useRef<CommentPoint | null>(null);
  const [revealThreadId, setRevealThreadId] = useState<string | null>(null);
  const [revealedPoint, setRevealedPoint] = useState<CommentPoint | null>(null);
  const lastPlacedJsonRef = useRef("");
  useEffect(() => {
    let released = false;
    bindCustomAnchors({
      mode: (isModeOn) => {
        setIsCommentMode(isModeOn);
        optionsRef.current.onModeChange?.(isModeOn);
        hoverGenerationRef.current += 1;
        lastPointerRef.current = null;
        updateHoverRect(null);
        lastPlacedJsonRef.current = "";
      },
      threads: (nextThreads) => {
        lastPlacedJsonRef.current = "";
        setThreads(nextThreads);
        nextThreads.some((thread) => thread.active) && pendingAreaRef.current.show(null);
      },
      composing: setIsComposing,
      move: (threadId, position) => resolveThreadMoveRef.current(threadId, position),
      checkAnchor: (anchor, sameVersion) => checkRestoredCommentAnchor(anchor, sameVersion, () => optionsRef.current),
      reveal: (threadId) => {
        const foundThread = threadsRef.current.find((thread) => thread.id === threadId);
        const parsedAnchor = foundThread ? parseDesignCommentAnchor(foundThread.anchor) : null;
        if (!parsedAnchor) return;
        optionsRef.current.onReveal?.(commentRevealTarget(parsedAnchor)) !== false && setRevealThreadId(threadId);
      },
    }).then((controller) => {
      if (released) {
        controller?.release();
        return;
      }
      controllerRef.current = controller;
      setHasController(controller != null);
      optionsRef.current.onController?.(controller && withComposeClock(controller));
    });
    return () => {
      released = true;
      controllerRef.current?.release();
      controllerRef.current = null;
      optionsRef.current.onController?.(null);
    };
  }, []);
  useCommentModeShortcuts({ isCommentMode, armedTool, hasController, controllerRef, isCommentModeRef, optionsRef });
  const boardLookup = createCommentBoardLookup({ manifest, fullscreenFile, fullscreenFrame });
  const { findNoteByHash, findFileByHash, findArtboardByFile, isFileVisible, getArtboardFrame } = boardLookup;
  const findFileByHashRef = useRef(findFileByHash);
  findFileByHashRef.current = findFileByHash;
  // 查看或添加评论时都需要跟踪锚点位置。
  const { elementRects, pageRects, setPageRect } = useCommentElementRects({
    isCommentMode: showComments,
    fullscreenFile,
    threads,
    threadsRef,
    findFileByHashRef,
    getHandlesRef: () => optionsRef.current.handlesRef,
  });
  const { resolveAreaRect, resolveAnchorPoint, artboardRectToCanvas } = createCommentAnchorResolver({
    manifest,
    pageKey,
    fullscreenFile,
    lookup: boardLookup,
    annBox: (note) => props.annBox(note),
    elementRects,
    pageRects,
  });
  const canvasToLayerPoint = (point: CommentPoint): CommentPoint => toLayerPoint(point, viewport);
  const targetContext: CommentTargetContext = {
    manifest,
    pageKey,
    fullscreenFile,
    lookup: boardLookup,
    surfaceRef,
    handlesRef,
    viewport,
    annBox: (note) => props.annBox(note),
    annUnder: (note) => props.annUnder?.(note) === true,
    setPageRect,
  };
  useLayoutEffect(() => {
    const current = controllerRef.current;
    const surfaceElement = surfaceRef.current;
    if (!current || !surfaceElement || props.onEditComment) return;
    const state = showComments
      ? computeThreadPlacements({
          threads,
          resolveAnchorPoint,
          viewport,
          bounds: surfaceElement.getBoundingClientRect(),
          toolbarHeight: toolbarOverlayHeight(surfaceElement),
          window,
        })
      : {};
    const placedJson = JSON.stringify(state);
    placedJson !== lastPlacedJsonRef.current && ((lastPlacedJsonRef.current = placedJson), current.placed(state));
  });
  useEffect(() => {
    if (revealThreadId == null) return;
    const foundThread = threads.find((thread) => thread.id === revealThreadId);
    const parsedAnchor = foundThread ? parseDesignCommentAnchor(foundThread.anchor) : null;
    const current = surfaceRef.current;
    if (!parsedAnchor || !current) {
      setRevealThreadId(null);
      return;
    }
    let targetPoint = resolveAnchorPoint(parsedAnchor);
    targetPoint || (targetPoint = revealFallbackPoint(parsedAnchor, boardLookup));
    if (!targetPoint) return;
    setRevealThreadId(null);
    setRevealedPoint({ ...targetPoint });
    if (fullscreenFile != null) return;
    const toolbarHeight = toolbarOverlayHeight(current);
    const viewWidth = current.clientWidth || 1;
    const viewHeight = (current.clientHeight || 1) - toolbarHeight;
    const targetScale = Math.max(camera.get().scale, 0.5);
    camera.set(
      {
        x: targetPoint.x - viewWidth / (2 * targetScale),
        y: targetPoint.y - (toolbarHeight + viewHeight / 2) / targetScale,
        scale: targetScale,
      },
      true,
    );
  }, [revealThreadId, threads, manifest, elementRects, fullscreenFile, pageKey, camera]);
  useEffect(() => {
    if (revealedPoint == null) return;
    const timer = window.setTimeout(() => setRevealedPoint(null), 1200);
    return () => window.clearTimeout(timer);
  }, [revealedPoint]);
  const hoverProbeRef = useRef<{ busy: boolean; next: (() => void) | null }>({ busy: false, next: null });
  const updateHoverAt = (clientX: number, clientY: number): void => {
    const hit = hitTestCommentPoint(targetContext, clientX, clientY);
    hit?.kind !== "face" && ((hoverGenerationRef.current += 1), (hoverProbeRef.current.next = null));
    if (!hit || hit.kind === "canvas") return updateHoverRect(null);
    if (hit.kind === "note") {
      const bounds = surfaceRef.current!.getBoundingClientRect();
      const elementBounds = hit.el.getBoundingClientRect();
      return updateHoverRect({
        x: viewport.x + (elementBounds.left - bounds.left) / viewport.scale,
        y: viewport.y + (elementBounds.top - bounds.top) / viewport.scale,
        w: elementBounds.width / viewport.scale,
        h: elementBounds.height / viewport.scale,
      });
    }
    if (hit.kind === "artboard" || hit.kind === "offFace") {
      // 点中的画板必然在清单里（hitTest 已查过）
      const frame = getArtboardFrame(findArtboardByFile(hit.file)!);
      return updateHoverRect(artboardRectToCanvas(hit.file, { x: 0, y: 0, w: frame.w, h: frame.h }));
    }
    const current = hoverGenerationRef.current;
    const probeElement = (): void => {
      hoverProbeRef.current.busy = true;
      pickElementAt(targetContext, hit.file, hit.lx, hit.ly, 600).then((pickResult) => {
        hoverProbeRef.current.busy = false;
        const next = hoverProbeRef.current.next;
        hoverProbeRef.current.next = null;
        next
          ? next()
          : current === hoverGenerationRef.current &&
            updateHoverRect(pickResult && pickResult.path != null ? artboardRectToCanvas(hit.file, pickResult.rect) : null);
      });
    };
    hoverProbeRef.current.busy ? (hoverProbeRef.current.next = probeElement) : probeElement();
  };
  const updateHoverAtRef = useRef(updateHoverAt);
  updateHoverAtRef.current = updateHoverAt;
  const handleLayerPointerMove = (event: ReactPointerEvent): void => {
    lastPointerRef.current = { x: event.clientX, y: event.clientY };
    areaMarquee.drawing() || updateHoverAt(event.clientX, event.clientY);
  };
  useEffect(() => {
    const current = lastPointerRef.current;
    isCommentMode && current && updateHoverAt(current.x, current.y);
  }, [viewport.x, viewport.y, viewport.scale]);
  const composeAtPointer = (event: { clientX: number; clientY: number }): void => {
    operationTokenRef.current.cancel();
    const current = controllerRef.current;
    if (!current || !isCommentMode) return;
    const position = { x: event.clientX + window.scrollX, y: event.clientY + window.scrollY };
    resolveCommentClickTarget(targetContext, event.clientX, event.clientY).then(
      (target) => {
        if (!target) return;
        const serializedAnchor = serializeDesignCommentAnchor(target.anchor);
        serializedAnchor &&
          current
            .compose(serializedAnchor, position, {
              label: target.label,
              ...(target.detail ? { detail: target.detail } : {}),
            })
            .then(
              (result) => {
                result.opened && pendingArea.clear();
              },
              () => {},
            );
      },
      () => {},
    );
  };
  const operationTokenRef = useRef(createCommentOperationToken());
  const pendingArea = usePendingCommentArea(isComposing, pageKey + "\n" + (fullscreenFile ?? ""));
  const pendingAreaRef = useRef(pendingArea);
  pendingAreaRef.current = pendingArea;
  const { drawn: drawnAreaRect } = pendingArea;
  const layerRef = useRef<HTMLDivElement | null>(null);
  const clientToCanvas = (clientX: number, clientY: number): CommentPoint | null => {
    const bounds = surfaceRef.current?.getBoundingClientRect();
    const entry = camera.get();
    return bounds
      ? { x: entry.x + (clientX - bounds.left) / entry.scale, y: entry.y + (clientY - bounds.top) / entry.scale }
      : null;
  };
  const canvasToClient = (point: CommentPoint): CommentPoint | null => {
    const bounds = surfaceRef.current?.getBoundingClientRect();
    const entry = camera.get();
    return bounds
      ? { x: bounds.left + (point.x - entry.x) * entry.scale, y: bounds.top + (point.y - entry.y) * entry.scale }
      : null;
  };
  const areaMarquee = useCommentAreaMarquee({
    toLocal: clientToCanvas,
    toClient: canvasToClient,
    stage: () => surfaceRef.current,
    slopPx: 10,
    onClick: (event) => composeAtPointerRef.current({ clientX: event.clientX, clientY: event.clientY }),
    onNothing: () => pendingArea.restore(),
    onLive: () => pendingArea.show(null),
    onArea: ({ c0, c1, at, resizing }) => {
      const area = {
        x: Math.min(c0.x, c1.x),
        y: Math.min(c0.y, c1.y),
        w: Math.abs(c1.x - c0.x),
        h: Math.abs(c1.y - c0.y),
      };
      const pinPoint = resizing ? c1 : c0;
      const areaWithOrigin = { ...area, ox: pinPoint.x, oy: pinPoint.y };
      pendingArea.show(areaWithOrigin);
      composeAreaCommentRef.current(
        areaWithOrigin,
        { x: at.x + window.scrollX, y: at.y + window.scrollY },
        nearestCommentAreaCorner(area, resizing ? c0 : c1),
        operationTokenRef.current.begin(),
      );
    },
  });
  const { marquee: marqueeState } = areaMarquee;
  useEffect(() => {
    areaMarquee.cancel();
    operationTokenRef.current.cancel();
    isCommentMode || pendingArea.clear();
  }, [isCommentMode, pageKey, fullscreenFile]);
  const startAreaDrag = (event: ReactPointerEvent, resizeAnchor?: CommentPoint): boolean => {
    const current = controllerRef.current;
    const layerElement = layerRef.current;
    return !current || !layerElement || event.button !== 0 || props.spaceHeld || prefersDragGesture(event, !!current.areas)
      ? false
      : (setHeldRect(hoverRect),
        updateHoverRect(null),
        (hoverGenerationRef.current += 1),
        areaMarquee.start(event.nativeEvent, layerElement, resizeAnchor));
  };
  const composeAreaComment = async (
    rect: DrawnCommentArea,
    position: CommentPoint,
    corner: number,
    operation: { readonly live: boolean },
  ): Promise<void> => {
    const current = controllerRef.current;
    if (!current || !isCommentMode) return;
    const isOperationLive = (): boolean =>
      controllerRef.current === current && isCommentModeRef.current && operation.live;
    const scopeKey = pageKey + "\n" + (fullscreenFile ?? "");
    const restorePending = (): void => {
      operation.live && pendingArea.restore();
    };
    let hasNoBoards = false;
    const target = await resolveCommentAreaTarget(targetContext, rect, corner, () => {
      hasNoBoards = true;
      pendingArea.show(null);
    });
    if (!target && hasNoBoards) return;
    const serializedAnchor = target ? serializeDesignCommentAnchor(target.anchor) : null;
    if (!target || !serializedAnchor || !isOperationLive()) return restorePending();
    current
      .compose(serializedAnchor, position, {
        label: target.label,
        ...(target.detail ? { detail: target.detail } : {}),
        area: true,
      })
      .then((result) => {
        if (!result.opened) return restorePending();
        operation.live && pendingArea.hold(rect, scopeKey);
      }, restorePending);
  };
  const composeAreaCommentRef = useRef(composeAreaComment);
  composeAreaCommentRef.current = composeAreaComment;
  const composeAtPointerRef = useRef(composeAtPointer);
  composeAtPointerRef.current = composeAtPointer;
  const resolveThreadMove = async (threadId: string, position: CommentPoint): Promise<CommentMoveResult | null> => {
    if (!controllerRef.current || !isCommentMode) return null;
    const foundThread = threads.find((thread) => thread.id === threadId);
    const parsedAnchor = foundThread ? parseDesignCommentAnchor(foundThread.anchor) : null;
    if (!parsedAnchor) return null;
    const pointer = { x: position.x - window.scrollX, y: position.y - window.scrollY };
    if (!hitTestCommentPoint(targetContext, pointer.x, pointer.y)) return null;
    let resolvedTarget: CommentTarget | null;
    if (parsedAnchor.kind === "area" || parsedAnchor.kind === "boards" || parsedAnchor.kind === "notearea") {
      const areaRect = resolveAreaRect(parsedAnchor);
      const handlePoint =
        parsedAnchor.kind === "notearea"
          ? resolveAnchorPoint(parsedAnchor)
          : areaRect
            ? commentAreaHandlePoint(areaRect, parsedAnchor.box.corner)
            : null;
      const pointerCanvas = clientToCanvas(pointer.x, pointer.y);
      if (
        !areaRect ||
        !handlePoint ||
        !pointerCanvas ||
        (parsedAnchor.kind === "notearea" &&
          Math.round(pointerCanvas.x - handlePoint.x) === 0 &&
          Math.round(pointerCanvas.y - handlePoint.y) === 0)
      )
        return null;
      const pixelUnitX = areaRect.w / ((parsedAnchor.box.x1 - parsedAnchor.box.x0) * 100);
      const pixelUnitY = areaRect.h / ((parsedAnchor.box.y1 - parsedAnchor.box.y0) * 100);
      const deltaX =
        parsedAnchor.kind === "notearea"
          ? pointerCanvas.x - handlePoint.x
          : Math.round((pointerCanvas.x - handlePoint.x) / pixelUnitX) * pixelUnitX;
      const deltaY =
        parsedAnchor.kind === "notearea"
          ? pointerCanvas.y - handlePoint.y
          : Math.round((pointerCanvas.y - handlePoint.y) / pixelUnitY) * pixelUnitY;
      resolvedTarget = await resolveCommentAreaTarget(
        targetContext,
        { x: areaRect.x + deltaX, y: areaRect.y + deltaY, w: areaRect.w, h: areaRect.h },
        parsedAnchor.kind === "notearea" ? nearestCommentAreaCorner(areaRect, handlePoint) : parsedAnchor.box.corner,
        undefined,
        1500,
      );
      const note = parsedAnchor.kind === "notearea" ? findNoteByHash(parsedAnchor.idHash) : null;
      if (note && resolvedTarget?.anchor.kind === "notearea" && resolvedTarget.anchor.id === note.id) {
        const movedBox = moveObjectCommentArea(note, props.annBox(note), parsedAnchor.box, handlePoint, pointerCanvas);
        if (movedBox.x0 === parsedAnchor.box.x0 && movedBox.y0 === parsedAnchor.box.y0) return null;
        const movedArea = normalizeCommentArea(
          rotatedAnnotationBounds(note, objectCommentAreaRect(note, props.annBox(note), movedBox)),
          rotatedAnnotationBounds(note, props.annBox(note)),
        );
        resolvedTarget = {
          anchor: { kind: "notearea", id: note.id, box: movedBox },
          label: commentObjectAreaShortLabel(note, movedArea),
          detail: commentObjectAreaDetail(note, movedBox),
        };
      }
      resolvedTarget &&
        resolvedTarget.anchor.kind !== "area" &&
        resolvedTarget.anchor.kind !== "boards" &&
        resolvedTarget.anchor.kind !== "notearea" &&
        (resolvedTarget = null);
    } else resolvedTarget = await resolveCommentClickTarget(targetContext, pointer.x, pointer.y, 1500);
    const serializedAnchor = resolvedTarget ? serializeDesignCommentAnchor(resolvedTarget.anchor) : null;
    if (!resolvedTarget || !serializedAnchor || controllerRef.current == null || !isCommentModeRef.current) return null;
    const isAreaTarget =
      resolvedTarget.anchor.kind === "area" ||
      resolvedTarget.anchor.kind === "boards" ||
      resolvedTarget.anchor.kind === "notearea";
    const reparsedAnchor = parseDesignCommentAnchor(serializedAnchor);
    let isElementUnmeasured = false;
    if (reparsedAnchor && (reparsedAnchor.kind === "el" || reparsedAnchor.kind === "area") && reparsedAnchor.path != null) {
      const file = findFileByHash(reparsedAnchor.fileHash);
      isElementUnmeasured =
        file == null ||
        elementRects.get(file)?.get(commentScopeKey(reparsedAnchor.path, reparsedAnchor.tid, reparsedAnchor.fp)) === undefined;
    }
    const anchorPoint = reparsedAnchor && !isElementUnmeasured ? resolveAnchorPoint(reparsedAnchor) : null;
    const clientPoint = anchorPoint ? canvasToClient(anchorPoint) : null;
    const placePosition = clientPoint
      ? { x: Math.round(clientPoint.x + window.scrollX), y: Math.round(clientPoint.y + window.scrollY) }
      : position;
    return {
      anchor: serializedAnchor,
      at: placePosition,
      label: resolvedTarget.label,
      ...(resolvedTarget.detail ? { detail: resolvedTarget.detail } : {}),
      ...(isAreaTarget ? { area: true } : {}),
    };
  };
  const resolveThreadMoveRef = useRef(resolveThreadMove);
  resolveThreadMoveRef.current = resolveThreadMove;
  const keyboardTargets = useCommentKeyboardTargets({
    isCommentMode,
    hasController,
    isComposing,
    manifest,
    pageKey,
    fullscreenFile,
    lookup: boardLookup,
    camera,
    surfaceRef,
    layerRef,
    controllerRef,
    isCommentModeRef,
    optionsRef,
    lastComposeAtRef,
    cancelOperation: () => operationTokenRef.current.cancel(),
    clearPendingArea: () => pendingArea.clear(),
    onComposeClosed: () => setHeldRect(null),
  });
  const { visibleArtboards, hasCanvasTarget, targetKeys, hintId, getTargetRef, getTargetHandlers } = keyboardTargets;
  const wheelAccumulatorRef = useRef<{ dx: number; dy: number; raf: number | null }>({ dx: 0, dy: 0, raf: null });
  const handleWheel = (event: ReactWheelEvent): void => {
    if (fullscreenFile == null) return;
    const deltaScale = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? window.innerHeight : 1;
    const current = wheelAccumulatorRef.current;
    current.dx += event.deltaX * deltaScale;
    current.dy += event.deltaY * deltaScale;
    current.raf == null &&
      (current.raf = requestAnimationFrame(() => {
        const { dx: deltaX, dy: deltaY } = current;
        wheelAccumulatorRef.current = { dx: 0, dy: 0, raf: null };
        const latestFullscreenFile = optionsRef.current.fullscreenFile;
        const handle = latestFullscreenFile == null ? undefined : handlesRef.current.get(latestFullscreenFile);
        createPreviewHandle(handle?.previewFrameRef.current ?? null)?.executeJavaScriptUnchecked(
          "scrollBy(" + JSON.stringify(deltaX) + "," + JSON.stringify(deltaY) + ")",
        );
        const lastPointer = lastPointerRef.current;
        lastPointer && updateHoverAtRef.current(lastPointer.x, lastPointer.y);
      }));
  };
  const activeThreadAreaRect = ((): CommentAreaRect | null => {
    const activeThread = threads.find((thread) => thread.active);
    const parsedAnchor = activeThread ? parseDesignCommentAnchor(activeThread.anchor) : null;
    if (parsedAnchor?.kind === "notearea") {
      const note = fullscreenFile == null ? findNoteByHash(parsedAnchor.idHash) : null;
      return note ? objectCommentAreaRect(note, props.annBox(note), parsedAnchor.box) : null;
    }
    return parsedAnchor && (parsedAnchor.kind === "area" || parsedAnchor.kind === "boards")
      ? (resolveAreaRect(parsedAnchor) ?? null)
      : null;
  })();
  if (!showComments) return null;
  const layerWidth = surfaceRef.current?.clientWidth || window.innerWidth;
  const layerHeight = surfaceRef.current?.clientHeight || window.innerHeight;
  const focusRing = keyboardTargets.focusRing(viewport);
  const areaOutline = commentAreaOutline({ marquee: marqueeState, activeThreadAreaRect, drawnAreaRect, viewport });
  const targetRect = hoverRect ?? (isComposing && !drawnAreaRect ? heldRect : null);
  // 编号标记使用图层内的屏幕坐标。
  const markerTop = surfaceRef.current ? toolbarOverlayHeight(surfaceRef.current) : 0;
  const markerTargets = commentMarkerTargets({ threads, resolveAnchorPoint, viewport, layerWidth, layerHeight, markerTop });
  return (
    <div
      ref={layerRef}
      data-mega-chrome={"comments"}
      data-testid={"mega-comment-layer"}
      data-adding={isCommentMode ? "true" : undefined}
      className={"absolute inset-0 z-[48]"}
      style={{
        cursor: isCommentMode ? commentPointerCursor : undefined,
        pointerEvents: isCommentMode ? undefined : "none",
      }}
      onPointerDown={(event) => {
        !isCommentMode ||
          event.button !== 0 ||
          isCommentTargetEvent(event.nativeEvent) ||
          startAreaDrag(event) ||
          watchPointerRelease(event.nativeEvent, (releaseEvent: PointerEvent) => composeAtPointerRef.current(releaseEvent));
      }}
      onPointerMove={(event) => {
        // 指针在评论标记或预览上时，停止高亮底下的对象。
        if (!isCommentMode) return;
        if (!(event.target as Element).closest("[data-mdn-comment-marker]")) return handleLayerPointerMove(event);
        lastPointerRef.current = null;
        updateHoverRect(null);
      }}
      onPointerLeave={() => {
        hoverGenerationRef.current += 1;
        hoverProbeRef.current.next = null;
        lastPointerRef.current = null;
        updateHoverRect(null);
      }}
      onWheel={isCommentMode ? handleWheel : undefined}
    >
      {revealedPoint && <div
        aria-hidden={true}
        data-testid="mdn-comment-reveal-ring"
        className="pointer-events-none absolute size-8 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-editor-comment-target"
        style={{ left: canvasToLayerPoint(revealedPoint).x, top: canvasToLayerPoint(revealedPoint).y }}
      />}
      {areaOutline?.deg ? (<div
          className={"pointer-events-none absolute h-0 w-0"}
          style={{
            left: areaOutline.x + areaOutline.w / 2,
            top: areaOutline.y + areaOutline.h / 2,
            transform: "rotate(" + String(areaOutline.deg) + "deg)",
          }}
        >
          <CommentAreaOutline
            rect={{
              left: -areaOutline.w / 2,
              top: -areaOutline.h / 2,
              width: areaOutline.w,
              height: areaOutline.h,
            }}
            kind={"thread"}
          />
        </div>) : (areaOutline && (<CommentAreaOutline
            rect={{
              left: areaOutline.x,
              top: areaOutline.y,
              width: areaOutline.w,
              height: areaOutline.h,
            }}
            origin={areaOutline.ox != null && areaOutline.oy != null ? { x: areaOutline.ox, y: areaOutline.oy } : null}
            handle={!!drawnAreaRect && !marqueeState && !activeThreadAreaRect}
            onHandlePointerDown={(event) => {
              !drawnAreaRect ||
                event.button !== 0 ||
                event.pointerType !== "mouse" ||
                (event.stopPropagation(),
                startAreaDrag(event, {
                  x:
                    drawnAreaRect.ox <= drawnAreaRect.x + drawnAreaRect.w / 2
                      ? drawnAreaRect.x + drawnAreaRect.w
                      : drawnAreaRect.x,
                  y:
                    drawnAreaRect.oy <= drawnAreaRect.y + drawnAreaRect.h / 2
                      ? drawnAreaRect.y + drawnAreaRect.h
                      : drawnAreaRect.y,
                }));
            }}
            kind={marqueeState ? "marquee" : activeThreadAreaRect ? "thread" : "drawn"}
          />))}
      {targetRect && !marqueeState && (<div
          aria-hidden={true}
          className={
            "pointer-events-none absolute rounded border-2 border-editor-comment-target"
          }
          style={{
            // MineDesign：与 Codex 原生评论一致，蓝色描边之外再盖一层浅蓝，突出正指着的对象
            background: "var(--cds-bg-editor-comment-target, transparent)",
            left: (targetRect.x - viewport.x) * viewport.scale,
            top: (targetRect.y - viewport.y) * viewport.scale,
            width: targetRect.w * viewport.scale,
            height: targetRect.h * viewport.scale,
          }}
        />)}
      {visibleArtboards.map((artboard) => {
        const frame = getArtboardFrame(artboard);
        const clampedFrame = clampCommentAreaToViewport(
          {
            x: (frame.x - viewport.x) * viewport.scale,
            y: (frame.y - viewport.y) * viewport.scale,
            w: frame.w * viewport.scale,
            h: frame.h * viewport.scale,
          },
          layerWidth,
          layerHeight,
        );
        return (
          <div
            key={artboard.file}
            ref={getTargetRef(artboard.file)}
            role="button"
            tabIndex={0}
            data-mega-comment-target={artboard.file}
            data-testid={"mega-comment-target-" + artboard.file}
            aria-label={commentSurfaceAriaLabel({ kind: "artboard", board: artboard })}
            aria-describedby={hintId}
            className="pointer-events-none absolute outline-none"
            style={{ left: clampedFrame.x, top: clampedFrame.y, width: clampedFrame.w, height: clampedFrame.h }}
            {...getTargetHandlers(artboard.file)}
          />
        );
      })}
      {hasCanvasTarget && (<div
          ref={getTargetRef(canvasCommentScopeKey)}
          role={"button"}
          tabIndex={0}
          data-mega-comment-target={""}
          data-testid={"mega-comment-target-canvas"}
          aria-label={commentSurfaceAriaLabel({
            kind: "canvas",
            pages: manifest.pages,
            pageKey: pageKey,
          })}
          aria-describedby={hintId}
          className={"pointer-events-none absolute inset-0 outline-none"}
          {...getTargetHandlers(canvasCommentScopeKey)}
        />)}
      {targetKeys.length > 0 && (<span id={hintId} hidden={true}>
          {commentTargetKeyboardHint({
            several: targetKeys.length > 1,
            canvas: hasCanvasTarget,
          })}
        </span>)}
      {focusRing && (<>
          <div
            aria-hidden={true}
            data-testid={"mega-comment-focus-ring"}
            className={
              "pointer-events-none absolute rounded border-2 border-editor-comment-target"
            }
            style={{
              ...("inset" in focusRing
                ? {
                    top: focusRing.inset,
                    right: focusRing.inset,
                    bottom: focusRing.inset,
                    left: focusRing.inset,
                  }
                : {
                    left: focusRing.x,
                    top: focusRing.y,
                    width: focusRing.w,
                    height: focusRing.h,
                  }),
              boxShadow: `0 0 0 ${commentPointerStrokeInset}px #fff`,
              background: "var(--cds-bg-editor-comment-target, transparent)",
            }}
          />
          {keyboardTargets.isMarkerVisible && (<CommentPointer
              data-testid={"mega-comment-focus-pin"}
              at={{
                x: focusRing.px,
                y: focusRing.py,
              }}
            />)}
        </>)}
      {props.onEditComment && <CommentMarkers
        targets={markerTargets}
        bounds={{
          left: 8,
          top: markerTop + 8,
          right: layerWidth - 8,
          // 底部留出画布工具栏（距底 16px、高 44px）
          bottom: layerHeight - 68,
        }}
        previewEnabled={fullscreenFile == null && !props.playing}
        onEdit={props.onEditComment}
      />}
    </div>
  );
}
