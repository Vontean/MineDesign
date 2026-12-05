import type { CanvasArtboard } from "../manifest-history";
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type SetStateAction } from "react";
import { deviceChromeCamera, type DeviceChromeLayout } from "../device-chrome-layout";
import { shouldDelayPreviewMount } from "../preview-mounting";
import { adjacentPrintableArtboard, printableArtboardIndex, printableArtboards } from "../preview-navigation";
import { recallCanvasView, rememberCanvasView } from "../viewport-memory";
import {
  artboardPositionAnnouncement,
  ThisIsTheFirstArtboardMessage,
  ThisIsTheLastArtboardMessage,
  ThisIsTheOnlyArtboardMessage,
} from "../../editor/accessibility/announcements";
import { announce } from "../../editor/accessibility/announcer";
import { isEditingInputTarget } from "../../editor/keyboard/find";
import {
  clearSelectedBoards,
  filterSelectedArtboards,
  isEmptyCanvasSelection,
  type CanvasSelection,
} from "../../editor/selection/canvas-selection";
import { hasBlockingEditorOverlay } from "../../editor/text/typing-target";
import type { Artboard } from "../../contracts/canvas";

export const defaultCanvasCamera = { x: -60, y: -80, scale: 0.5 };

export type Camera = typeof defaultCanvasCamera;
/** 全屏查看：查看的画板、进入前的画布镜头、是否按视口缩放适配。 */
export type FullscreenView = { file: string; prev: Camera; fit: boolean };

type Ref<T> = { current: T };
type ArtboardEntries = ReadonlyMap<string, { previewFrameRef: Ref<HTMLIFrameElement | null> }>;
type PageContents = { artboards: Artboard[] };
type CameraController = { get(): Camera; set(camera: Camera, immediate?: boolean): void };

/** 画板是否不是“撑满视口”的画板（撑满的不做适配缩放）。 */
export function artboardIsNotExpandedFill(artboard?: Pick<Artboard, "expand"> | CanvasArtboard) {
  return artboard?.expand !== "fill";
}

/**
 * 全屏查看某画板时的镜头。fit 为 false 按 1:1 对齐画板左上角；
 * 为 true 时缩小到恰好放进（视口扣掉顶部占位和四周留白后的）区域并居中，最小缩放 0.01，不放大。
 */
export function artboardFullscreenCamera(
  artboard: Pick<Artboard, "x" | "y" | "w" | "h">,
  fit: boolean,
  viewportWidth: number,
  viewportHeight: number,
  topInset = 0,
  padding = 0,
) {
  if (!fit) return { x: artboard.x, y: artboard.y - topInset, scale: 1 };

  const availableHeight = Math.max(1, viewportHeight - topInset - padding * 2);
  const scale = Math.max(
    0.01,
    Math.min(
      1,
      Math.max(1, viewportWidth - padding * 2) / artboard.w,
      availableHeight / artboard.h,
    ),
  );
  return {
    x: artboard.x - (viewportWidth / scale - artboard.w) / 2,
    y: artboard.y - (topInset + padding) / scale - (availableHeight / scale - artboard.h) / 2,
    scale,
  };
}

/** 正在画布内联播放的画板文件；null 表示没有。 */
export function useInlinePlaybackState() {
  const [playingFile, setPlayingFile] = useState<string | null>(null);
  const playingFileRef = useRef<string | null>(null);
  playingFileRef.current = playingFile;
  return { playingFile, playingFileRef, setPlayingFile };
}

interface InlinePlaybackControlsOptions {
  playingFile: string | null;
  setPlayingFile(file: string | null): void;
  selectedFile: string | null;
  setSelectedFile(file: string | null): void;
  documentStateRef: Ref<PageContents>;
  activePageIdRef: Ref<string | undefined>;
  visiblePageRef: Ref<PageContents>;
  resolvePageArtboard(pageId: string): unknown;
  navigateAfterEdits(action: () => void): void;
  phoneCanvas: boolean;
  fullscreenActiveRef: Ref<boolean>;
  setFullscreenView(view: FullscreenView): void;
  restoredPageRef: Ref<boolean>;
  editingRef: Ref<boolean>;
  editableRef: Ref<boolean>;
  controlsDisabled: boolean;
  cameraController: CameraController;
  selectionEpochRef: Ref<number>;
  focusedFileRef: Ref<string | null | undefined>;
  clearFramePick(): void;
  setSelection(update: (previous: CanvasSelection) => CanvasSelection): void;
}

/**
 * 返回打开内联播放的函数 `(file, pageId?)`：file 为 null 时停止播放；无框画板不可播放；
 * 手机画布上画板需延后挂载时改为进入全屏查看。播放结束后恢复到播放前的选中画板。
 */
export function useInlinePlaybackControls({
  playingFile,
  setPlayingFile,
  selectedFile,
  setSelectedFile,
  documentStateRef,
  activePageIdRef,
  visiblePageRef,
  resolvePageArtboard,
  navigateAfterEdits,
  phoneCanvas,
  fullscreenActiveRef,
  setFullscreenView,
  restoredPageRef,
  editingRef,
  editableRef,
  controlsDisabled,
  cameraController,
  selectionEpochRef,
  focusedFileRef,
  clearFramePick,
  setSelection,
}: InlinePlaybackControlsOptions) {
  const openInlinePlayback = useCallback((file?: string | null, pageId?: string) => {
    if (file == null) {
      setPlayingFile(null);
      return;
    }
    const artboard = documentStateRef.current.artboards.find((item) => item.file === file);
    if (artboard?.frameless) return;
    navigateAfterEdits(() => {
      const phoneWithoutFullscreen = phoneCanvas && !fullscreenActiveRef.current;
      const changesPage = pageId !== undefined && pageId !== activePageIdRef.current;
      if (pageId !== undefined) resolvePageArtboard(pageId);
      if (phoneWithoutFullscreen && artboard && shouldDelayPreviewMount(artboard, {
        editing: editingRef.current,
        runsNothing: controlsDisabled,
      })) {
        if (changesPage) restoredPageRef.current = false;
        setPlayingFile(null);
        setFullscreenView({
          file,
          prev: changesPage && pageId !== undefined
            ? recallCanvasView(pageId) ?? defaultCanvasCamera
            : cameraController.get(),
          fit: artboardIsNotExpandedFill(artboard),
        });
        return;
      }
      selectionEpochRef.current++;
      if (focusedFileRef.current === file || phoneWithoutFullscreen) clearFramePick();
      if (phoneWithoutFullscreen) setSelectedFile(null);
      setSelection((previous) =>
        filterSelectedArtboards(previous, (selected) => selected !== file),
      );
      setPlayingFile(file);
    });
  }, [navigateAfterEdits, resolvePageArtboard, clearFramePick, phoneCanvas, controlsDisabled, cameraController]);

  const previousPlayingFile = useRef<string | null>(null);
  useLayoutEffect(() => {
    const previousFile = previousPlayingFile.current;
    previousPlayingFile.current = playingFile;
    if (playingFile != null) {
      if (selectedFile === playingFile) setSelectedFile(null);
      return;
    }
    if (previousFile == null || focusedFileRef.current != null) return;
    const boards = visiblePageRef.current.artboards;
    if (boards.some((artboard) => artboard.file === previousFile)) {
      setSelectedFile(previousFile);
    } else if (phoneCanvas && editableRef.current && !fullscreenActiveRef.current) {
      setSelectedFile(null);
    } else {
      setSelectedFile(boards.find((artboard) => !artboard.frameless)?.file ?? null);
    }
  }, [playingFile, selectedFile, phoneCanvas]);

  return openInlinePlayback;
}

interface FullscreenPlaybackStateOptions {
  initialFile: string | null | undefined;
  canvasDocument: PageContents;
  activePageId: string;
  canvasScale: Camera;
  cameraController: CameraController;
  toolbarInset: number;
  toolbarInsetReadyRef: Ref<boolean>;
  /** 重置画布视图；返回是否真的重置了 */
  resetCanvasViewRef: Ref<() => unknown>;
  closeInlinePlayback(file: null): void;
  visiblePageRef: Ref<PageContents>;
  artboardEntriesRef: Ref<ArtboardEntries>;
  selectionRef: Ref<CanvasSelection>;
  restoreSelection(saved: CanvasSelection): void;
}

/**
 * 全屏查看的状态与退出方式。进入时记下画布选中，用户主动退出（exitFullscreen）时恢复；
 * 程序化退出（restoreCamera）只恢复镜头。翻页前进后退时朗读画板位置，并把键盘焦点交给预览。
 */
export function useFullscreenPlaybackState({
  initialFile,
  canvasDocument,
  activePageId,
  canvasScale,
  cameraController,
  toolbarInset,
  toolbarInsetReadyRef,
  resetCanvasViewRef,
  closeInlinePlayback,
  visiblePageRef,
  artboardEntriesRef,
  selectionRef,
  restoreSelection,
}: FullscreenPlaybackStateOptions) {
  const fullscreenActiveRef = useRef(false);
  const fullscreenFileRef = useRef<string | null>(null);
  // 进入全屏会清空画布选中；记下进入前的选中，退出时交给 restoreSelection 恢复。
  const savedSelectionRef = useRef<CanvasSelection | null>(null);
  const restoreSelectionRef = useRef(restoreSelection);
  restoreSelectionRef.current = restoreSelection;
  const [fullscreenView, setFullscreenViewState] = useState<FullscreenView | null>(() => {
    if (initialFile == null) return null;
    const artboard = canvasDocument.artboards.find((item) => item.file === initialFile);
    return {
      file: initialFile,
      prev: recallCanvasView(activePageId) ?? defaultCanvasCamera,
      fit: artboardIsNotExpandedFill(artboard),
    };
  });

  const setFullscreenView = useCallback((next: SetStateAction<FullscreenView | null>) => {
    if (!fullscreenActiveRef.current) savedSelectionRef.current = selectionRef.current;
    setFullscreenViewState(next);
  }, []);

  const savedCanvasCameraRef = useRef<Camera | null>(null);
  const fullscreenViewRef = useRef<FullscreenView | null>(null);
  const pendingInsetCamera = useRef<Camera | null>(null);
  useEffect(() => {
    const pending = pendingInsetCamera.current;
    if (pending === null || (fullscreenView == null && toolbarInset === 0)) return;
    pendingInsetCamera.current = null;
    if (fullscreenView == null && cameraController.get() === pending) resetCanvasViewRef.current();
  }, [fullscreenView, toolbarInset, cameraController]);

  const restoreCamera = useCallback(() => {
    closeInlinePlayback(null);
    fullscreenActiveRef.current = false;
    fullscreenFileRef.current = null;
    fullscreenViewRef.current = null;
    toolbarInsetReadyRef.current = false;
    const saved = savedCanvasCameraRef.current;
    if (saved === defaultCanvasCamera && resetCanvasViewRef.current()) {
      pendingInsetCamera.current = cameraController.get();
    } else if (saved) {
      cameraController.set(saved, true);
    }
    setFullscreenViewState(null);
  }, [cameraController]);

  // 用户主动退出（返回按钮、Esc）才恢复选中；翻页、跳转评论、导出等程序化退出会自行设置选中。
  const exitFullscreen = useCallback(() => {
    const savedSelection = savedSelectionRef.current;
    savedSelectionRef.current = null;
    restoreCamera();
    if (savedSelection) restoreSelectionRef.current(savedSelection);
  }, [restoreCamera]);

  fullscreenActiveRef.current = fullscreenView != null;
  fullscreenFileRef.current = fullscreenView?.file ?? null;
  savedCanvasCameraRef.current = fullscreenView?.prev ?? null;
  fullscreenViewRef.current = fullscreenView;
  const isDockedCanvas = fullscreenView != null;
  toolbarInsetReadyRef.current = isDockedCanvas;

  const openArtboardRef = useRef<(file: string) => void>(() => {});
  const navigateAdjacentArtboard = useCallback((direction: number) => {
    const current = fullscreenFileRef.current;
    const boards = visiblePageRef.current.artboards;
    if (current == null || !boards.some((item) => item.file === current)) return false;
    const adjacent = adjacentPrintableArtboard(boards, current, direction);
    if (!adjacent) {
      announce(printableArtboards(boards).length <= 1
        ? ThisIsTheOnlyArtboardMessage()
        : direction > 0 ? ThisIsTheLastArtboardMessage() : ThisIsTheFirstArtboardMessage());
      return false;
    }
    openArtboardRef.current(adjacent.artboard.file);
    return true;
  }, []);
  const landingFileRef = useRef<string | null>(fullscreenView?.file ?? null);
  useEffect(() => {
    const file = fullscreenView?.file ?? null;
    if (file === landingFileRef.current) return;
    landingFileRef.current = file;
    if (file === null) return;
    const boards = visiblePageRef.current.artboards;
    const board = boards.find((item) => item.file === file);
    const position = printableArtboardIndex(boards, file);
    if (board && position) announce(artboardPositionAnnouncement(
      position.index, position.count, board.title ?? board.file.replace(/\.dc\.html$/, ""),
    ));
  }, [fullscreenView?.file]);

  const pendingFrameFocus = useRef(0);
  useEffect(() => {
    const shouldFocus = pendingFrameFocus.current !== 0;
    pendingFrameFocus.current = 0;
    if (!shouldFocus || fullscreenView == null) return;
    const frame = artboardEntriesRef.current.get(fullscreenView.file)?.previewFrameRef.current;
    if (frame) frame.focus({ preventScroll: true });
    else if (document.activeElement instanceof HTMLIFrameElement) document.activeElement.blur();
  }, [fullscreenView]);

  useEffect(() => {
    const view = fullscreenView?.prev ?? canvasScale;
    if (view === defaultCanvasCamera) return;
    const timer = window.setTimeout(() => rememberCanvasView(activePageId, view), 150);
    return () => window.clearTimeout(timer);
  }, [activePageId, canvasScale, fullscreenView]);

  return {
    fullscreenActiveRef,
    fullscreenFileRef,
    fullscreenView,
    fullscreenViewRef,
    isDockedCanvas,
    landingFileRef,
    navigateAdjacentArtboard,
    openArtboardRef,
    pendingFrameFocus,
    restoreCamera,
    exitFullscreen,
    setFullscreenView,
  };
}

interface InlinePlaybackEscapeOptions {
  playingFile: string | null;
  pageArtboards: Artboard[];
  fullscreenView: FullscreenView | null;
  commenting: boolean;
  setPlayingFile(file: null): void;
  artboardEntriesRef: Ref<ArtboardEntries>;
  editingRef: Ref<boolean>;
  selectionRef: Ref<CanvasSelection>;
  toolRef: Ref<string>;
}

/** 内联播放时，按 Esc 或预览内发来退出消息就停止播放；播放的画板不在当前页时也停止。 */
export function useInlinePlaybackEscape({
  playingFile,
  pageArtboards,
  fullscreenView,
  commenting,
  setPlayingFile,
  artboardEntriesRef,
  editingRef,
  selectionRef,
  toolRef,
}: InlinePlaybackEscapeOptions) {
  useEffect(() => {
    if (playingFile == null) return;
    if (!pageArtboards.some((item) => item.file === playingFile)) {
      setPlayingFile(null);
      return;
    }
    if (fullscreenView != null) return;
    const playingBoard = playingFile;

    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== "Escape" || event.repeat || event.defaultPrevented ||
          hasBlockingEditorOverlay() || commenting ||
          (editingRef.current && !isEmptyCanvasSelection(selectionRef.current)) ||
          toolRef.current !== "select" || isEditingInputTarget(event.target)) return;
      event.preventDefault();
      setPlayingFile(null);
    }
    function onFrameMessage(event: MessageEvent) {
      if (event.data && typeof event.data === "object" && event.data.__om_escape === 1 &&
          event.source !== null &&
          artboardEntriesRef.current.get(playingBoard)?.previewFrameRef.current?.contentWindow === event.source) {
        setPlayingFile(null);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("message", onFrameMessage);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("message", onFrameMessage);
    };
  }, [playingFile, pageArtboards, fullscreenView, commenting]);
}

interface FullscreenViewportOptions {
  fullscreenView: FullscreenView | null;
  canvasDocument: PageContents;
  restoreCamera(): void;
  phoneCanvas: boolean;
  setSelection(update: (previous: CanvasSelection) => CanvasSelection): void;
  toolbarInset: number;
  cameraController: CameraController;
  canvasViewport(): { w: number; h: number; top: number };
  canvasContainerRef: Ref<Element | null>;
  dockedPadding: number;
  deviceChrome: DeviceChromeLayout | null;
  bottomInset?: number;
}

/**
 * 全屏查看时让镜头跟着视口大小走：适配模式缩放居中，非适配模式按 1:1 并返回画板可用区域尺寸。
 * 进入全屏时清空画板选中；查看的画板被删时退出全屏。
 */
export function useFullscreenViewport({
  fullscreenView,
  canvasDocument,
  restoreCamera,
  phoneCanvas,
  setSelection,
  toolbarInset,
  cameraController,
  canvasViewport,
  canvasContainerRef,
  dockedPadding,
  deviceChrome,
  bottomInset = 0,
}: FullscreenViewportOptions) {
  const [fullscreenBox, setFullscreenBox] = useState<{ w: number; h: number } | null>(null);
  // bottomInset：全屏底部设计说明面板占去的高度，画板只在剩下的区域里居中
  const updateViewport = useCallback((artboard: Artboard, fit: boolean, padding: number, layout: DeviceChromeLayout | null) => {
    const viewport = canvasViewport();
    const { w, top } = viewport;
    const h = viewport.h - bottomInset;
    const availableHeight = h - top;
    if (!w || availableHeight <= 0) return;
    const camera = layout
      ? deviceChromeCamera({ layout, x: artboard.x, y: artboard.y, width: w, height: h, top, padding, fit })
      : artboardFullscreenCamera(artboard, fit, w, h, top, padding);
    cameraController.set(camera, true);
    setFullscreenBox((previous) =>
      fit || layout ? null : previous?.w === w && previous?.h === availableHeight
        ? previous : { w, h: availableHeight },
    );
  }, [cameraController, canvasViewport, bottomInset]);

  useEffect(() => {
    if (fullscreenView != null) setSelection(clearSelectedBoards);
  }, [fullscreenView]);

  useEffect(() => {
    if (!fullscreenView) return;
    const board = canvasDocument.artboards.find((item) => item.file === fullscreenView.file);
    if (!board) restoreCamera();
  }, [canvasDocument, fullscreenView, restoreCamera]);

  useLayoutEffect(() => {
    if (!fullscreenView) return;
    const board = canvasDocument.artboards.find((item) => item.file === fullscreenView.file);
    if (!board) return;
    const padding = phoneCanvas ? 0 : dockedPadding;
    const update = () => updateViewport(board, fullscreenView.fit, padding, deviceChrome);
    update();
    const container = canvasContainerRef.current;
    if (!container || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(update);
    observer.observe(container);
    return () => observer.disconnect();
  }, [fullscreenView, canvasDocument, toolbarInset, phoneCanvas, deviceChrome, updateViewport]);

  return fullscreenBox;
}
