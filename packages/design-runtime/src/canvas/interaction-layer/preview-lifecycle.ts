import type { Dispatch, SetStateAction } from "react";
import { useLatestCallback } from "../../editor/hooks/latest-callback";
import { toolbarOverlayHeight } from "../../editor/toolbar/layout";
import { vectorToolStateReact as React } from "../../editor/vector/tool-state";
import { artboardBootScheduler } from "../boot-scheduler";
import { canvasDragActivationDelayMs, canvasLongPressDelayMs, canvasTouchDragActivationDelayMs } from "../interaction-geometry";
import { nextPreviewExpiry, previewMountPriority, samePreviewFiles } from "../preview-mounting";
import { pickMountedArtboardPreviews } from "./preview";
import type { Artboard } from "../../contracts/canvas";
import type { Rectangle } from "../../contracts/geometry";
import type { BoardSelection } from "../../editor/selection/canvas-selection";
import type { Viewport, ViewportStore } from "../viewport-store";

type Ref<T> = { current: T };
type PreviewMountOptions = {
  view: { camera: ViewportStore; canvasRootRef: Ref<HTMLElement | null>; cameraRef: Ref<ViewportStore>; usesCameraPortal: boolean; isPhoneCanvas: boolean; phone: boolean; options: { phoneCanvasRunsNothing?: boolean; viewSettled?: unknown } };
  selection: { selectedArtboards: ReadonlySet<string>; selectionRef: Ref<BoardSelection>; mountedPreviewsRef: Ref<ReadonlySet<string>>; isMarqueeActive: boolean; marqueeStateRef: Ref<(() => void) | null> };
  files: { manifest: { artboards: readonly Artboard[] }; manifestRef: Ref<{ artboards: readonly Artboard[] }>; focusedFile: string | null; focusedFileRef: Ref<string | null>; fullscreenFile: string | null; fullscreenFileRef: Ref<string | null>; playingFile: string | null; playingFileRef: Ref<string | null>; livePins: ReadonlySet<string> | null; livePinsRef: Ref<ReadonlySet<string> | null>; inUseFiles: unknown; inUseFilesRef: Ref<ReadonlySet<string> | null | undefined>; recentPreviewsRef: Ref<string[]> };
  interaction: { canEditCanvas: boolean; canEditCanvasRef: Ref<boolean>; activeGesturesRef: Ref<Set<string>>; isWheelingRef: Ref<boolean>; wheelStartRef: Ref<number | null>; gestureStartRef: Ref<number | null> };
  limits: { maxInteractivePreviewCount: number; maxMountedPreviewCount: number };
};

/** 维护画板预览的优先级、挂载集合与刷新订阅。 */
export function usePreviewMountLifecycle({ view, selection, files, interaction, limits }: PreviewMountOptions) {
  const { camera, canvasRootRef, cameraRef, usesCameraPortal, isPhoneCanvas, phone, options: props } = view;
  const { selectedArtboards, selectionRef, mountedPreviewsRef, isMarqueeActive, marqueeStateRef } = selection;
  const { manifest, manifestRef, focusedFile, focusedFileRef, fullscreenFile, fullscreenFileRef, playingFile, playingFileRef, livePins, livePinsRef, inUseFiles, inUseFilesRef, recentPreviewsRef } = files;
  const { canEditCanvas, canEditCanvasRef, activeGesturesRef, isWheelingRef, wheelStartRef, gestureStartRef } = interaction;
  const { maxInteractivePreviewCount, maxMountedPreviewCount } = limits;
  let touchRecentPreview: (file: string) => void = (file: string): void => {
      let others: string[] = recentPreviewsRef.current.filter(
        (item: string): boolean => item !== file,
      );
      others.unshift(file);
      recentPreviewsRef.current = others.slice(0, maxMountedPreviewCount);
    },
    mountedFilesRef: Ref<Set<string>> = (0, React.useRef)(new Set()),
    previewVisibleTimesRef: Ref<Map<string, number>> = (0, React.useRef)(new Map()),
    cachedViewRectRef: Ref<Rectangle | null | undefined> = (0, React.useRef)(undefined),
    previewScaleRef: Ref<number | null | undefined> = (0, React.useRef)(undefined),
    expiryTimerRef: Ref<ReturnType<typeof setTimeout> | null> = (0, React.useRef)(null),
    getViewRect: () => Rectangle = (): Rectangle => {
      let cameraState: Viewport = cameraRef.current.get(),
        current: HTMLElement | null = canvasRootRef.current,
        viewWidth: number = current?.clientWidth || 1200,
        viewHeight: number = current?.clientHeight || 800,
        toolbarHeight: number = current
          ? toolbarOverlayHeight(current)
          : 0;
      return {
        x: cameraState.x,
        y: cameraState.y + toolbarHeight / cameraState.scale,
        w: viewWidth / cameraState.scale,
        h: (viewHeight - toolbarHeight) / cameraState.scale,
      };
    };
  (0, React.useLayoutEffect)(
    (): (() => void) => (
      artboardBootScheduler.configure({
        busySince: (): number | null => {
          let current: number | null = wheelStartRef.current,
            gestureStart: number | null = gestureStartRef.current;
          return current == null
            ? gestureStart
            : gestureStart == null
              ? current
              : Math.min(current, gestureStart);
        },
        rank: (file: string): number => {
          if (
            (phone && fullscreenFileRef.current == null
              ? canEditCanvasRef.current && file === focusedFileRef.current
              : file === focusedFileRef.current ||
                file === recentPreviewsRef.current[0]) ||
            file === fullscreenFileRef.current ||
            file === playingFileRef.current ||
            livePinsRef.current?.has(file)
          )
            return -1;
          let artboard: Artboard | undefined = manifestRef.current.artboards.find(
            (item: Artboard): boolean => item.file === file,
          );
          return artboard
            ? previewMountPriority(artboard, getViewRect())
            : 1 / 0;
        },
      }),
      (): void => artboardBootScheduler.configure(null)
    ),
    [],
  );
  let previewPickStateRef: Ref<number | null> = (0, React.useRef)(null),
    hasFullscreenedRef: Ref<boolean> = (0, React.useRef)(false),
    pickMountedPreviews: (nowMs?: number) => Set<string> = (...args: [number?]): Set<string> => pickMountedArtboardPreviews({ get getViewRect() { return getViewRect; }, get options() { return props; }, get phone() { return phone; }, get activeGesturesRef() { return activeGesturesRef; }, get manifestRef() { return manifestRef; }, get focusedFileRef() { return focusedFileRef; }, get livePinsRef() { return livePinsRef; }, get inUseFilesRef() { return inUseFilesRef; }, get recentPreviewsRef() { return recentPreviewsRef; }, get maxInteractivePreviewCount() { return maxInteractivePreviewCount; }, get maxMountedPreviewCount() { return maxMountedPreviewCount; }, get canEditCanvasRef() { return canEditCanvasRef; }, get mountedFilesRef() { return mountedFilesRef; }, get previewVisibleTimesRef() { return previewVisibleTimesRef; }, get cachedViewRectRef() { return cachedViewRectRef; }, get previewScaleRef() { return previewScaleRef; }, get previewPickStateRef() { return previewPickStateRef; }, get hasFullscreenedRef() { return hasFullscreenedRef; }, get cameraRef() { return cameraRef; }, get usesCameraPortal() { return usesCameraPortal; }, get fullscreenFileRef() { return fullscreenFileRef; }, get playingFileRef() { return playingFileRef; }, get selectionRef() { return selectionRef; }, get mountedPreviewsRef() { return mountedPreviewsRef; }, get isWheelingRef() { return isWheelingRef; }, get canvasRootRef() { return canvasRootRef; } }, ...args),
    isViewUnsettledRef: Ref<boolean> = (0, React.useRef)(
      usesCameraPortal && props.viewSettled === false,
    ),
    [mountedFiles, setMountedFiles]: [Set<string>, Dispatch<SetStateAction<Set<string>>>] = (0,
    React.useState)(
      (): Set<string> => (isViewUnsettledRef.current ? new Set() : pickMountedPreviews()),
    );
  mountedFilesRef.current = mountedFiles;
  let refreshMountedPreviews: () => void = (): void => {
      if (isViewUnsettledRef.current) return;
      let current: string | null = fullscreenFileRef.current;
      current != null && (hasFullscreenedRef.current = true);
      if (
        current != null &&
        mountedFilesRef.current.has(current) &&
        [...(livePinsRef.current ?? [])].every(
          (file: string): boolean => mountedFilesRef.current.has(file),
        )
      )
        return;
      let now: number = performance.now(),
        nextMounted: Set<string> = pickMountedPreviews(now);
      samePreviewFiles(nextMounted, mountedFilesRef.current) ||
        setMountedFiles(nextMounted);
      expiryTimerRef.current != null && clearTimeout(expiryTimerRef.current);
      let expiryTime: number | null =
        maxMountedPreviewCount > maxInteractivePreviewCount && fullscreenFileRef.current == null
          ? nextPreviewExpiry(
              nextMounted,
              manifestRef.current.artboards,
              cachedViewRectRef.current ?? getViewRect(),
              previewVisibleTimesRef.current,
              now,
            )
          : null;
      expiryTimerRef.current =
        expiryTime == null
          ? null
          : setTimeout(scheduleRefresh, expiryTime - now + 50);
    },
    prevLivePinsRef: Ref<ReadonlySet<string> | null | undefined> = (0, React.useRef)(undefined),
    prevFocusedFileRef: Ref<string | null | undefined> = (0, React.useRef)(undefined),
    prevPlayingFileRef: Ref<string | null> = (0, React.useRef)(null),
    prevFullscreenFileRef: Ref<string | null | undefined> = (0, React.useRef)(undefined);
  (0, React.useLayoutEffect)((): void => {
    prevFullscreenFileRef.current !== fullscreenFile &&
      (usesCameraPortal && fullscreenFile != null && touchRecentPreview(fullscreenFile),
      (prevFullscreenFileRef.current = fullscreenFile));
    prevFocusedFileRef.current !== focusedFile &&
      ((!usesCameraPortal || canEditCanvas) &&
        prevFocusedFileRef.current != null &&
        touchRecentPreview(prevFocusedFileRef.current),
      (!usesCameraPortal || canEditCanvas) && focusedFile != null && touchRecentPreview(focusedFile),
      (prevFocusedFileRef.current = focusedFile));
    prevPlayingFileRef.current !== playingFile &&
      (prevPlayingFileRef.current != null && touchRecentPreview(prevPlayingFileRef.current),
      playingFile != null && touchRecentPreview(playingFile),
      (prevPlayingFileRef.current = playingFile));
    let isMarqueeGesture: boolean = activeGesturesRef.current.has("marquee");
    if (!isMarqueeGesture) {
      for (let file of selectedArtboards)
        (!usesCameraPortal || canEditCanvas) &&
          !mountedPreviewsRef.current.has(file) &&
          touchRecentPreview(file);
      mountedPreviewsRef.current = selectedArtboards;
    }
    for (let file of (livePins ?? []))
      prevLivePinsRef.current?.has(file) || touchRecentPreview(file);
    prevLivePinsRef.current = livePins;
    props.viewSettled !== false && (isViewUnsettledRef.current = false);
    isMarqueeGesture ? scheduleRefresh() : refreshMountedPreviews();
    for (let file of (isPhoneCanvas
      ? [canEditCanvas ? focusedFile : null, playingFile, ...(livePins ?? [])]
      : [
          focusedFile,
          fullscreenFile,
          playingFile,
          recentPreviewsRef.current[0],
          ...(livePins ?? []),
        ]))
      // expedite 只按文件名匹配排队项，null 与 undefined 一样匹配不到。
      artboardBootScheduler.expedite(file as string | undefined);
  }, [
    selectedArtboards,
    manifest.artboards,
    focusedFile,
    fullscreenFile,
    playingFile,
    livePins,
    inUseFiles,
    isMarqueeActive,
    usesCameraPortal ? props.viewSettled : undefined,
    usesCameraPortal ? canEditCanvas : undefined,
  ]);
  let hasArtboards: boolean = manifest.artboards.length > 0,
    flushUnsettledMount: () => void = useLatestCallback((): void => {
      isViewUnsettledRef.current && ((isViewUnsettledRef.current = false), refreshMountedPreviews());
    });
  (0, React.useEffect)((): (() => void) | undefined => {
    if (!isViewUnsettledRef.current || !hasArtboards) return;
    let flushTimer: ReturnType<typeof setTimeout> = setTimeout(flushUnsettledMount, 1e3);
    return (): void => clearTimeout(flushTimer);
  }, [hasArtboards, flushUnsettledMount]);
  let refreshTimerRef: Ref<ReturnType<typeof setTimeout> | null> = (0, React.useRef)(null),
    refreshStartRef: Ref<number | null> = (0, React.useRef)(null),
    busyStartRef: Ref<number | null> = (0, React.useRef)(null),
    runScheduledRefresh: () => void = (): void => {
      refreshTimerRef.current = null;
      if (
        (isWheelingRef.current || activeGesturesRef.current.size > 0) &&
        ((busyStartRef.current ??= Date.now()),
        Date.now() - busyStartRef.current < canvasLongPressDelayMs)
      ) {
        refreshStartRef.current = null;
        refreshTimerRef.current = setTimeout(runScheduledRefresh, 120);
        return;
      }
      busyStartRef.current = null;
      refreshStartRef.current = null;
      refreshMountedPreviews();
    },
    scheduleRefresh: () => void = (): void => {
      let now: number = Date.now();
      refreshTimerRef.current != null && clearTimeout(refreshTimerRef.current);
      refreshStartRef.current ??= now;
      let waited: number = now - refreshStartRef.current;
      refreshTimerRef.current = setTimeout(
        runScheduledRefresh,
        Math.max(
          0,
          Math.min(
            canvasDragActivationDelayMs,
            canvasTouchDragActivationDelayMs - waited,
          ),
        ),
      );
    };
  (0, React.useEffect)(
    (): (() => void) => (
      scheduleRefresh(),
      camera.subscribe((): void => {
        scheduleRefresh();
        marqueeStateRef.current?.();
      })
    ),
    [camera],
  );
  (0, React.useEffect)((): (() => void) => {
    let current: HTMLElement | null = canvasRootRef.current,
      resizeObserver: ResizeObserver | null =
        current && typeof ResizeObserver !== "undefined"
          ? new ResizeObserver((): void => scheduleRefresh())
          : null;
    current && resizeObserver?.observe(current);
    return (): void => {
      resizeObserver?.disconnect();
      refreshTimerRef.current != null && clearTimeout(refreshTimerRef.current);
      expiryTimerRef.current != null && clearTimeout(expiryTimerRef.current);
    };
  }, []);
  return { mountedFiles, refreshMountedPreviews, touchRecentPreview };
}
