import { useEffect, useId, useLayoutEffect, useRef, useState, type FocusEvent, type KeyboardEvent, type MouseEvent } from "react";
import type { Artboard } from "../contracts/canvas";
import type { DesignCommentAnchor } from "../contracts/comment-anchor";
import { buttonKeyboardActivation } from "../canvas/keyboard-activation";
import { isArtboardInViewport } from "../canvas/viewport-store";
import { commentModePausedMessage } from "../editor/accessibility/announcements";
import { announce } from "../editor/accessibility/announcer";
import { toolbarOverlayHeight } from "../editor/toolbar/layout";
import { serializeDesignCommentAnchor } from "./anchor-codec";
import type { CommentBoardLookup } from "./anchor-resolution";
import type { CommentPoint } from "./area-geometry";
import type { CommentsController } from "./host-controller";
import {
  commentAnchorShortLabel,
  commentArtboardElementDetail,
  commentCanvasPointDetail,
  defaultArtboardCommentPoint,
  isCommentTargetEvent,
} from "./labels";
import type { CommentViewport } from "./thread-placement";
import type { CommentCamera, CommentManifest } from "./types";

/** 没有画板时，整张画布作为键盘评论目标的 key。 */
export const canvasCommentScopeKey = "\0canvas";
/** 刚进入评论模式前这段时间（毫秒）内发起过评论，就不再自动聚焦第一个目标。 */
const commentRevealTimeoutMs = 1500;
/** 焦点环描边外圈的宽度。 */
export const commentPointerStrokeInset = 2;
/** 键盘评论落点离图层边缘的最小距离。 */
const commentPointerMovementThreshold = 8;
/** 指针移动超过这个距离（屏幕像素）就隐藏焦点图钉。 */
const commentClickMovementThresholdPixels = 4;

/** 键盘聚焦到评论目标时的高亮：整张画布用 inset，画板用图层坐标矩形；px/py 是图钉位置。 */
export type CommentFocusRing =
  | { inset: number; px: number; py: number }
  | { x: number; y: number; w: number; h: number; px: number; py: number };

/** 目标默认的评论位置：锚点、文案和画布坐标的落点。 */
interface DefaultCommentTarget {
  anchor: DesignCommentAnchor;
  label: string;
  detail: string;
  p: CommentPoint;
}

export interface CommentKeyboardTargetsInput {
  isCommentMode: boolean;
  hasController: boolean;
  isComposing: boolean;
  manifest: CommentManifest;
  pageKey: string;
  fullscreenFile: string | null;
  lookup: CommentBoardLookup;
  camera: CommentCamera;
  surfaceRef: { readonly current: HTMLElement | null };
  layerRef: { readonly current: HTMLElement | null };
  controllerRef: { readonly current: CommentsController | null };
  isCommentModeRef: { readonly current: boolean };
  /** 始终指向最新渲染的宿主选项，读取最新的全屏画板。 */
  optionsRef: { readonly current: { readonly fullscreenFile: string | null } };
  /** 最近一次发起评论的时间，评论模式刚就绪时据此决定要不要自动聚焦。 */
  lastComposeAtRef: { current: number };
  /** 键盘发起评论前取消正在进行的区域评论操作。 */
  cancelOperation(): void;
  /** 评论框打开后清掉已画好的区域。 */
  clearPendingArea(): void;
  /** 评论框关闭时通知调用方（用来放开被保持的高亮）。 */
  onComposeClosed(): void;
}

export interface CommentTargetHandlers {
  onKeyDown(event: KeyboardEvent<HTMLElement>): void;
  onKeyUp: (event: KeyboardEvent<HTMLElement>) => void;
  onClick(event: MouseEvent<HTMLElement>): void;
  onFocus(event: FocusEvent<HTMLElement>): void;
  onBlur(event: FocusEvent<HTMLElement>): void;
}

export interface CommentKeyboardTargets {
  /** 评论模式下可见的画板；每块画板有一个键盘评论目标。 */
  visibleArtboards: Artboard[];
  /** 没有可见画板时，整张画布是唯一目标。 */
  hasCanvasTarget: boolean;
  targetKeys: string[];
  /** 目标说明文字的 id，用于 aria-describedby。 */
  hintId: string;
  getTargetRef(key: string): (element: HTMLElement | null) => void;
  getTargetHandlers(key: string): CommentTargetHandlers;
  /** 键盘焦点图钉是否显示。 */
  isMarkerVisible: boolean;
  /** 当前聚焦目标的高亮环（图层坐标）；环隐藏或目标不可见时为 null。 */
  focusRing(viewport: CommentViewport): CommentFocusRing | null;
}

/**
 * 评论模式下的键盘评论目标：每块可见画板（或整张画布）是一个可聚焦的按钮，
 * 回车 / 空格 / 点击在默认位置发起评论，聚焦时镜头跟到画板。本模块保管焦点、高亮与图钉的状态。
 */
export function useCommentKeyboardTargets(input: CommentKeyboardTargetsInput): CommentKeyboardTargets {
  const { isCommentMode, hasController, isComposing, manifest, pageKey, fullscreenFile, lookup, camera, surfaceRef, layerRef, controllerRef, isCommentModeRef, optionsRef, lastComposeAtRef } = input;
  const visibleArtboards = isCommentMode && hasController ? manifest.artboards.filter((artboard) => lookup.isFileVisible(artboard.file)) : [];
  const hasCanvasTarget = isCommentMode && hasController && visibleArtboards.length === 0 && fullscreenFile == null;
  const targetKeys = hasCanvasTarget ? [canvasCommentScopeKey] : visibleArtboards.map((artboard) => artboard.file);
  const targetKeysRef = useRef(targetKeys);
  targetKeysRef.current = targetKeys;
  const targetElementsRef = useRef(new Map<string, HTMLElement>());
  const targetRefCallbacksRef = useRef(new Map<string, (element: HTMLElement | null) => void>());
  const getTargetRef = (key: string): ((element: HTMLElement | null) => void) => {
    let entry = targetRefCallbacksRef.current.get(key);
    entry ||
      ((entry = (element) => {
        element
          ? targetElementsRef.current.set(key, element)
          : (targetElementsRef.current.delete(key), targetRefCallbacksRef.current.delete(key));
      }),
      targetRefCallbacksRef.current.set(key, entry));
    return entry;
  };
  const findFocusTarget = (): HTMLElement | null => {
    const current = surfaceRef.current;
    const entry = camera.get();
    const toolbarHeight = current ? toolbarOverlayHeight(current) : 0;
    const viewWidth = (current?.clientWidth || 0) / entry.scale;
    const viewHeight = (current?.clientHeight || 0) / entry.scale;
    const isTargetInView = (key: string): boolean => {
      const artboard = key === canvasCommentScopeKey ? null : lookup.findArtboardByFile(key);
      if (!artboard || !current) return true;
      const frame = lookup.getArtboardFrame(artboard);
      return (
        frame.x < entry.x + viewWidth &&
        frame.x + frame.w > entry.x &&
        frame.y < entry.y + viewHeight &&
        frame.y + frame.h > entry.y + toolbarHeight / entry.scale
      );
    };
    let firstTarget: HTMLElement | null = null;
    for (const key of targetKeysRef.current) {
      const targetElement = targetElementsRef.current.get(key);
      if (targetElement && ((firstTarget ??= targetElement), isTargetInView(key))) return targetElement;
    }
    return firstTarget;
  };
  const [focusedTargetKey, setFocusedTargetKey] = useState<string | null>(null);
  const lastComposeTargetRef = useRef<string | null>(null);
  const restoreTargetFocus = (): void => {
    setTimeout(() => {
      const current = lastComposeTargetRef.current;
      const activeElement = document.activeElement;
      current == null ||
        !isCommentModeRef.current ||
        !document.hasFocus() ||
        ((activeElement === null || activeElement === document.body || activeElement === document.documentElement) &&
          targetElementsRef.current.get(current)?.focus({ preventScroll: true }));
    }, 0);
  };
  useEffect(() => {
    isComposing || restoreTargetFocus();
    isComposing || input.onComposeClosed();
  }, [isComposing]);
  const [isRingVisible, setIsRingVisible] = useState(false);
  const [isMarkerVisible, setIsMarkerVisible] = useState(false);
  const focusVisualRef = useRef({ ring: false, marker: false });
  const markerWantedRef = useRef(false);
  const pointerOriginRef = useRef<CommentPoint | null>(null);
  const setFocusVisuals = (showRing: boolean, showMarker: boolean = showRing): void => {
    const current = focusVisualRef.current;
    showMarker && !current.marker && (pointerOriginRef.current = null);
    markerWantedRef.current = showMarker;
    current.ring !== showRing && setIsRingVisible((current.ring = showRing));
    current.marker !== showMarker && setIsMarkerVisible((current.marker = showMarker));
  };
  const tabPressedRef = useRef(false);
  useEffect(() => {
    if (!isCommentMode) {
      lastComposeTargetRef.current = null;
      setFocusVisuals(false);
      return;
    }
    const handlePointerMove = (event: PointerEvent): void => {
      if (!focusVisualRef.current.marker) return;
      const current = pointerOriginRef.current;
      current
        ? Math.abs(event.clientX - current.x) + Math.abs(event.clientY - current.y) > commentClickMovementThresholdPixels &&
          setFocusVisuals(focusVisualRef.current.ring, false)
        : (pointerOriginRef.current = { x: event.clientX, y: event.clientY });
    };
    const handlePointerDown = (event: PointerEvent): void => {
      isCommentTargetEvent(event) || (setFocusVisuals(false), (lastComposeTargetRef.current = null));
    };
    const handleKeyDown = (event: globalThis.KeyboardEvent): void => {
      event.key === "Tab" &&
        ((tabPressedRef.current = true), setTimeout(() => (tabPressedRef.current = false), 0));
    };
    document.addEventListener("pointermove", handlePointerMove, { capture: true, passive: true });
    document.addEventListener("pointerdown", handlePointerDown, { capture: true, passive: true });
    document.addEventListener("keydown", handleKeyDown, true);
    window.addEventListener("focus", restoreTargetFocus);
    return () => {
      document.removeEventListener("pointermove", handlePointerMove, { capture: true });
      document.removeEventListener("pointerdown", handlePointerDown, { capture: true });
      document.removeEventListener("keydown", handleKeyDown, true);
      window.removeEventListener("focus", restoreTargetFocus);
    };
  }, [isCommentMode]);
  const hintId = useId();
  const wasCommentModeReadyRef = useRef(false);
  useEffect(() => {
    const justEntered = isCommentMode && hasController && !wasCommentModeReadyRef.current;
    wasCommentModeReadyRef.current = isCommentMode && hasController;
    if (!justEntered) return;
    const composedRecently = performance.now() - lastComposeAtRef.current < commentRevealTimeoutMs;
    lastComposeAtRef.current = Number.NEGATIVE_INFINITY;
    if (composedRecently || !document.hasFocus()) return;
    const activeElement = document.activeElement;
    const isBodyFocused = activeElement === null || activeElement === document.body || activeElement === document.documentElement;
    const isArtboardIframeFocused =
      activeElement?.tagName === "IFRAME" &&
      !!activeElement.closest("[data-mega-artboard]") &&
      !!surfaceRef.current?.contains(activeElement);
    isArtboardIframeFocused && (activeElement as HTMLElement).blur();
    (isBodyFocused || isArtboardIframeFocused) &&
      (findFocusTarget()?.focus({ preventScroll: true }),
      typeof matchMedia == "function" &&
        matchMedia("(hover: none)").matches &&
        (setFocusVisuals(false), (markerWantedRef.current = true)));
  }, [isCommentMode, hasController]);
  useLayoutEffect(() => {
    if (focusedTargetKey == null || targetElementsRef.current.has(focusedTargetKey)) return;
    setFocusedTargetKey(null);
    const activeElement = document.activeElement;
    !document.hasFocus() ||
      !(activeElement === null || activeElement === document.body || activeElement === document.documentElement) ||
      (isCommentMode
        ? findFocusTarget()?.focus({ preventScroll: true })
        : surfaceRef.current
            ?.querySelector<HTMLElement>(
              '[data-mega-artboard="' + CSS.escape(focusedTargetKey) + '"] [data-mega-title-text]',
            )
            ?.focus({ preventScroll: true }));
  });
  const panToRect = (rect: { x: number; y: number; w: number; h: number }, instant: boolean = false): void => {
    const current = surfaceRef.current;
    if (!current || optionsRef.current.fullscreenFile != null) return;
    const computeCamera = (viewCamera: CommentViewport): CommentViewport => {
      const state = { w: current.clientWidth || 1, h: current.clientHeight || 1, top: toolbarOverlayHeight(current) };
      const fitsView = rect.w <= state.w / viewCamera.scale && rect.h <= (state.h - state.top) / viewCamera.scale;
      return isArtboardInViewport(
        viewCamera,
        fitsView ? rect : { x: rect.x + rect.w / 2, y: rect.y, w: rect.w / 2, h: rect.h / 2 },
        state,
      );
    };
    instant ? camera.set(computeCamera, true) : camera.glide(computeCamera);
  };
  const defaultTargetFor = (key: string): DefaultCommentTarget | null => {
    const current = surfaceRef.current;
    if (!current) return null;
    const entry = camera.get();
    if (key === canvasCommentScopeKey) {
      const toolbarHeight = toolbarOverlayHeight(current);
      const centerX = entry.x + (current.clientWidth || 1) / 2 / entry.scale;
      const centerY = entry.y + (toolbarHeight + ((current.clientHeight || 1) - toolbarHeight) / 2) / entry.scale;
      return {
        anchor: { kind: "canvas", page: pageKey, x: centerX, y: centerY },
        label: commentAnchorShortLabel({ kind: "canvas", pages: manifest.pages, pageKey }),
        detail: commentCanvasPointDetail(centerX, centerY),
        p: { x: centerX, y: centerY },
      };
    }
    const artboard = lookup.findArtboardByFile(key);
    if (!artboard) return null;
    const frame = lookup.getArtboardFrame(artboard);
    const { fx, fy } = defaultArtboardCommentPoint(frame, entry.scale);
    return {
      anchor: { kind: "artboard", file: artboard.file, fx, fy },
      label: commentAnchorShortLabel({ kind: "artboard", board: artboard }),
      detail: commentArtboardElementDetail(artboard),
      p: { x: frame.x + fx * frame.w, y: frame.y + fy * frame.h },
    };
  };
  const composeAtTarget = (key: string): void => {
    input.cancelOperation();
    const current = controllerRef.current;
    const layerElement = surfaceRef.current;
    if (!current || !isCommentMode || !layerElement) return;
    const target = defaultTargetFor(key);
    const serializedAnchor = target ? serializeDesignCommentAnchor(target.anchor) : null;
    if (!target || !serializedAnchor) return;
    const bounds = layerElement.getBoundingClientRect();
    const entry = camera.get();
    const toolbarHeight = toolbarOverlayHeight(layerElement);
    const clampBetween = (candidate: number, min: number, max: number): number =>
      Math.max(min, Math.min(Math.max(min, max), candidate));
    const position = {
      x: Math.round(
        clampBetween(
          bounds.left + (target.p.x - entry.x) * entry.scale,
          bounds.left + commentPointerMovementThreshold,
          bounds.right - commentPointerMovementThreshold,
        ) + window.scrollX,
      ),
      y: Math.round(
        clampBetween(
          bounds.top + (target.p.y - entry.y) * entry.scale,
          bounds.top + toolbarHeight + commentPointerMovementThreshold,
          bounds.bottom - commentPointerMovementThreshold,
        ) + window.scrollY,
      ),
    };
    lastComposeTargetRef.current = key;
    current.compose(serializedAnchor, position, { label: target.label, detail: target.detail }).then(
      (result) => {
        result.opened && input.clearPendingArea();
      },
      () => {},
    );
  };
  const artboardRectOf = (key: string): { x: number; y: number; w: number; h: number } | null => {
    const artboard = key === canvasCommentScopeKey ? null : lookup.findArtboardByFile(key);
    return artboard && { x: artboard.x, y: artboard.y, w: artboard.w, h: artboard.h };
  };
  const activateTarget = (key: string, fromKeyboard: boolean): void => {
    const current = markerWantedRef.current;
    setFocusVisuals(true);
    if (fromKeyboard && !current) return;
    const rect = artboardRectOf(key);
    rect && panToRect(rect, true);
    composeAtTarget(key);
  };
  const getTargetHandlers = (key: string): CommentTargetHandlers => {
    const activation = buttonKeyboardActivation(() => activateTarget(key, true));
    return {
      onKeyDown(event) {
        event.key !== "Enter" && event.key !== " " && setFocusVisuals(true);
        activation.onKeyDown(event);
      },
      onKeyUp: activation.onKeyUp,
      onClick(event) {
        event.target === event.currentTarget &&
          (event.currentTarget.focus({ preventScroll: true }), activateTarget(key, false));
      },
      onFocus(event) {
        lastComposeTargetRef.current = null;
        setFocusedTargetKey(key);
        pointerOriginRef.current = null;
        setFocusVisuals(true);
        const rect = artboardRectOf(key);
        rect && event.relatedTarget != null && panToRect(rect);
      },
      onBlur(event) {
        activation.onBlur(event);
        setFocusedTargetKey((previous) => (previous === key ? null : previous));
        const relatedTarget = event.relatedTarget;
        tabPressedRef.current &&
          relatedTarget &&
          !layerRef.current?.contains(relatedTarget as Node) &&
          announce(() => (isCommentModeRef.current ? commentModePausedMessage() : null));
      },
    };
  };
  const focusRing = (viewport: CommentViewport): CommentFocusRing | null => {
    if (focusedTargetKey == null || !isRingVisible) return null;
    if (focusedTargetKey === canvasCommentScopeKey) {
      if (!hasCanvasTarget) return null;
      const canvasTarget = defaultTargetFor(canvasCommentScopeKey);
      return canvasTarget
        ? {
            inset: commentPointerStrokeInset,
            px: (canvasTarget.p.x - viewport.x) * viewport.scale,
            py: (canvasTarget.p.y - viewport.y) * viewport.scale,
          }
        : null;
    }
    const artboard = lookup.findArtboardByFile(focusedTargetKey);
    if (!artboard || !lookup.isFileVisible(artboard.file)) return null;
    const frame = lookup.getArtboardFrame(artboard);
    const { fx, fy } = defaultArtboardCommentPoint(frame, viewport.scale);
    return {
      x: (frame.x - viewport.x) * viewport.scale,
      y: (frame.y - viewport.y) * viewport.scale,
      w: frame.w * viewport.scale,
      h: frame.h * viewport.scale,
      px: (frame.x + fx * frame.w - viewport.x) * viewport.scale,
      py: (frame.y + fy * frame.h - viewport.y) * viewport.scale,
    };
  };
  return { visibleArtboards, hasCanvasTarget, targetKeys, hintId, getTargetRef, getTargetHandlers, isMarkerVisible, focusRing };
}
