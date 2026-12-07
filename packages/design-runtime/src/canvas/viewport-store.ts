/** Restored application module; prepare first, initialize in original order. */
import * as reactCanvasPreviewMounting from "react";
import type { ReactNode } from "react";
import type { Rectangle } from "../contracts/geometry";
import { getDevicePreviewCapabilities } from "./preview-mounting";

/** 画布镜头：世界坐标偏移与缩放。 */
export type Viewport = { x: number; y: number; scale: number };
/** 画布可用区域（工具栏占去的顶部高度单独给出）。 */
export type ViewportScreen = { w: number; h: number; top: number };

/** 一个视图更新可以是新值，也可以基于上一帧计算。 */
export type ViewportUpdate = Viewport | ((previous: Viewport) => Viewport);
export type ViewportListener = (viewport: Viewport, previous?: Viewport) => void;
/** 只读订阅一个镜头的来源；hooks 需要的最小接口。 */
export interface ViewportSource {
  get(): Viewport;
  subscribe(listener: ViewportListener): () => void;
}

/**
 * 画布镜头的对外操作：读取、立即或动画设置、订阅、挂到世界层并标记随缩放变化的元素。
 * 所有写入都会合并到下一帧绘制；`settle`/`halt` 立即提交当前镜头。
 */
export interface ViewportStore {
  get(): Viewport;
  rest(): Viewport;
  set(update: ViewportUpdate, isImmediate?: boolean): void;
  glide(update: ViewportUpdate): void;
  settle(): void;
  halt(): void;
  subscribe(listener: ViewportListener): () => void;
  attach(element: HTMLElement | null): void;
  stamp(element: HTMLElement | null): (() => void) | undefined;
  paint(): void;
}

const CanvasViewportStoreConstant = 120;

function CanvasViewportStoreMatches(): boolean {
  return (
    typeof matchMedia == "function" &&
    matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

var animateViewportZoom: boolean;
var createViewportStoreValue: ViewportStore;
var ViewportContext: reactCanvasPreviewMounting.Context<ViewportStore | null>;
function previewZoomDuration(distance: number): number {
  return Math.round(Math.min(900, Math.max(300, 18 * Math.sqrt(distance))));
}
function isArtboardInViewport(
  viewport: Viewport,
  artboard: Rectangle,
  screen: ViewportScreen,
): Viewport {
  let { w: viewWidth, top: topInset } = screen,
    viewHeight = screen.h - topInset,
    visibleTop = viewport.y + topInset / viewport.scale,
    artboardCenterX = artboard.x + artboard.w / 2,
    artboardCenterY = artboard.y + artboard.h / 2;
  return (
    artboard.w <= viewWidth / viewport.scale && artboard.h <= viewHeight / viewport.scale
      ? artboard.x >= viewport.x &&
        artboard.x + artboard.w <= viewport.x + viewWidth / viewport.scale &&
        artboard.y >= visibleTop &&
        artboard.y + artboard.h <= visibleTop + viewHeight / viewport.scale
      : artboardCenterX >= viewport.x &&
        artboardCenterX <= viewport.x + viewWidth / viewport.scale &&
        artboardCenterY >= visibleTop &&
        artboardCenterY <= visibleTop + viewHeight / viewport.scale
  )
    ? viewport
    : {
        ...viewport,
        x: artboardCenterX - viewWidth / viewport.scale / 2,
        y: artboardCenterY - topInset / viewport.scale - viewHeight / viewport.scale / 2,
      };
}
// MineDesign：网点纸背景画在视口（世界层的父元素）上，随相机平移；
// 间距以 20 个世界单位为基准按 2 的倍数取舍，使屏幕间距保持在 16–32px，缩小时不会糊成一片
function paintDotGrid(world: Element | null | undefined, viewport: Viewport): void {
  let host = world?.parentElement;
  if (!host) return;
  let size = 20 * viewport.scale;
  while (size < 16) size *= 2;
  while (size >= 32) size /= 2;
  // 网点落在世界坐标的网格交点上：瓦片中心对齐交点
  let offset = (worldCoord: number): string =>
    String(((-worldCoord * viewport.scale) % size) - size / 2) + "px";
  host.style.setProperty("--mdn-dot-size", String(size) + "px");
  host.style.setProperty("--mdn-dot-x", offset(viewport.x));
  host.style.setProperty("--mdn-dot-y", offset(viewport.y));
}
function viewportTransformCss(viewport: Viewport): string {
  return (
    "translate(" +
    String(-viewport.x * viewport.scale) +
    "px, " +
    String(-viewport.y * viewport.scale) +
    "px) scale(" +
    String(viewport.scale) +
    ")"
  );
}
function sameViewport(left: Viewport, right: Viewport): boolean {
  return (
    left === right ||
    (left.x === right.x && left.y === right.y && left.scale === right.scale)
  );
}
function viewportAnimationEasing(progress: number): number {
  if (progress <= 0 || progress >= 1) return Math.min(1, Math.max(0, progress));
  let low = 0,
    high = 1,
    curveT = progress;
  for (let iteration = 0; iteration < 12; iteration++) {
    curveT = (low + high) / 2;
    3 * curveT * (1 - curveT) * 0.25 + curveT ** 3 < progress
      ? (low = curveT)
      : (high = curveT);
  }
  return 3 * curveT * (1 - curveT) * ((1 - curveT) * 0.1 + curveT) + curveT ** 3;
}
function interpolateViewport(
  from: Viewport,
  to: Viewport,
  progress: number,
): Viewport {
  let scale = from.scale + (to.scale - from.scale) * progress,
    scaledX =
      from.x * from.scale +
      (to.x * to.scale - from.x * from.scale) * progress,
    scaledY =
      from.y * from.scale +
      (to.y * to.scale - from.y * from.scale) * progress;
  return {
    x: scaledX / scale,
    y: scaledY / scale,
    scale: scale,
  };
}
function createViewportStore(
  initialViewport: Viewport,
  onCommit: (viewport: Viewport, isFinal: boolean) => void,
  settleDelay: number = CanvasViewportStoreConstant,
  shouldHintWillChange: boolean = animateViewportZoom,
  getGlideDuration: (distance: number) => number = previewZoomDuration,
): ViewportStore {
  let current: Viewport = initialViewport,
    painted: Viewport = initialViewport,
    committed: Viewport = initialViewport,
    worldElement: HTMLElement | null = null,
    settleTimer: ReturnType<typeof setTimeout> | undefined,
    frameHandle = 0,
    glideFrameHandle = 0,
    glideTarget: Viewport | null = null,
    listeners = new Set<ViewportListener>(),
    scaleElements = new Set<HTMLElement>(),
    applyScaleVars = (element: HTMLElement): void => {
      element.style.setProperty("--mega-scale", String(current.scale));
      element.style.setProperty("--mega-inv-scale", String(1 / current.scale));
    },
    paintViewport = (): void => {
      let previous = painted;
      if (!sameViewport(current, previous)) {
        painted = current;
        worldElement &&
          ((worldElement.style.transform = viewportTransformCss(current)),
          paintDotGrid(worldElement, current));
        if (current.scale !== previous.scale)
          for (let scaleElement of scaleElements as Set<HTMLElement>) applyScaleVars(scaleElement);
        for (let listener of listeners as Set<ViewportListener>) listener(current, previous);
      }
    },
    handleFrame = (): void => {
      frameHandle = 0;
      paintViewport();
    },
    commit = (isFinal: boolean): void => {
      clearTimeout(settleTimer);
      settleTimer = undefined;
      worldElement && (worldElement.style.willChange = "");
      !sameViewport(committed, current) &&
        ((committed = current), onCommit(current, isFinal));
    },
    applyViewport = (update: ViewportUpdate, isImmediate?: boolean): void => {
      let previousViewport = current,
        nextViewport =
          typeof update == "function" ? update(previousViewport) : update;
      sameViewport(nextViewport, previousViewport) || (current = nextViewport);
      if (isImmediate) {
        let hasUncommittedChange = !sameViewport(committed, current);
        commit(true);
        hasUncommittedChange || paintViewport();
        return;
      }
      (sameViewport(current, committed) && sameViewport(current, painted)) ||
        (shouldHintWillChange &&
          worldElement &&
          settleTimer === undefined &&
          (worldElement.style.willChange = "transform"),
        frameHandle || (paintViewport(), (frameHandle = requestAnimationFrame(handleFrame))),
        clearTimeout(settleTimer),
        (settleTimer = setTimeout((): void => {
          paintViewport();
          commit(false);
        }, settleDelay)));
    },
    cancelGlide = (): void => {
      glideFrameHandle && cancelAnimationFrame(glideFrameHandle);
      glideFrameHandle = 0;
      glideTarget = null;
    };
  return {
    get: (): Viewport => current,
    rest: (): Viewport => glideTarget ?? current,
    set(update: ViewportUpdate, isImmediate: boolean = false): void {
      cancelGlide();
      applyViewport(update, isImmediate);
    },
    glide(update: ViewportUpdate): void {
      cancelGlide();
      let startViewport = current,
        targetViewport =
          typeof update == "function" ? update(startViewport) : update,
        distance = Math.hypot(
          targetViewport.x * targetViewport.scale - startViewport.x * startViewport.scale,
          targetViewport.y * targetViewport.scale - startViewport.y * startViewport.scale,
        ),
        duration = CanvasViewportStoreMatches() ? 0 : getGlideDuration(distance);
      if (duration <= 0 || sameViewport(targetViewport, startViewport)) {
        applyViewport(targetViewport, true);
        return;
      }
      glideTarget = targetViewport;
      let startTime: number | undefined,
        step = (timestamp: number): void => {
          startTime ??= timestamp;
          let progress = Math.min(
            1,
            Math.max(0, (timestamp - startTime) / duration),
          );
          glideFrameHandle = progress < 1 ? requestAnimationFrame(step) : 0;
          progress >= 1 && (glideTarget = null);
          applyViewport(
            progress < 1
              ? interpolateViewport(
                  startViewport,
                  targetViewport,
                  viewportAnimationEasing(progress),
                )
              : targetViewport,
            progress >= 1,
          );
        };
      glideFrameHandle = requestAnimationFrame(step);
    },
    settle(): void {
      settleTimer !== undefined && (paintViewport(), commit(true));
    },
    halt(): void {
      let wasGliding = glideFrameHandle !== 0;
      cancelGlide();
      !(!wasGliding && settleTimer === undefined) && (paintViewport(), commit(true));
    },
    subscribe(listener: ViewportListener): () => void {
      listeners.add(listener);
      return (): void => {
        listeners.delete(listener);
      };
    },
    attach(element: HTMLElement | null): void {
      worldElement = element;
      if (worldElement) {
        worldElement.style.transform = viewportTransformCss(current);
        paintDotGrid(worldElement, current);
        painted = current;
        return;
      }
      cancelGlide();
      clearTimeout(settleTimer);
      settleTimer = undefined;
      frameHandle && cancelAnimationFrame(frameHandle);
      frameHandle = 0;
    },
    stamp(element: HTMLElement | null): (() => void) | undefined {
      if (element) {
        scaleElements.add(element);
        applyScaleVars(element);
        return (): void => {
          scaleElements.delete(element);
        };
      }
    },
    paint: paintViewport,
  };
}
function useViewportStore(): ViewportStore {
  return (
    (0, reactCanvasPreviewMounting.useContext)(ViewportContext) ??
    createViewportStoreValue
  );
}
function useViewport(isLive: boolean = true, storeOverride?: ViewportSource): Viewport {
  let contextStore = useViewportStore(),
    store = storeOverride ?? contextStore,
    snapshotRef = reactCanvasPreviewMounting.useRef<Viewport | null>(null),
    getSnapshot = (): Viewport => (
      (isLive || snapshotRef.current === null) && (snapshotRef.current = store.get()),
      snapshotRef.current as Viewport
    );
  return (0, reactCanvasPreviewMounting.useSyncExternalStore)(
    (onStoreChange) => store.subscribe(onStoreChange),
    getSnapshot,
    getSnapshot,
  );
}
function useViewportScale(isLive: boolean = true): number {
  let store = useViewportStore(),
    scaleRef = reactCanvasPreviewMounting.useRef<number | null>(null),
    getSnapshot = (): number => (
      (isLive || scaleRef.current === null) &&
        (scaleRef.current = store.get().scale),
      scaleRef.current as number
    );
  return (0, reactCanvasPreviewMounting.useSyncExternalStore)(
    (onStoreChange) => store.subscribe(onStoreChange),
    getSnapshot,
    getSnapshot,
  );
}
function useViewportMinScale(minScale: number): boolean {
  let store = useViewportStore(),
    getSnapshot = (): boolean => store.get().scale >= minScale;
  return (0, reactCanvasPreviewMounting.useSyncExternalStore)(
    (onStoreChange) => store.subscribe(onStoreChange),
    getSnapshot,
    getSnapshot,
  );
}
function ViewportScale({ children: children }: { children: (scale: number) => ReactNode }): ReactNode {
  return children(useViewportScale());
}
function ViewportScaleThreshold({
  min: minScale,
  children: children,
}: { min: number; children: (visible: boolean) => ReactNode }): ReactNode {
  return children(useViewportMinScale(minScale));
}
export {
  animateViewportZoom,
  CanvasViewportStoreConstant,
  CanvasViewportStoreMatches,
  createViewportStore,
  createViewportStoreValue,
  interpolateViewport,
  isArtboardInViewport,
  previewZoomDuration,
  sameViewport,
  useViewport,
  useViewportMinScale,
  useViewportScale,
  useViewportStore,
  viewportAnimationEasing,
  ViewportContext,
  ViewportScale,
  ViewportScaleThreshold,
  viewportTransformCss,
};
// 保留 install（spec 例外 ③ 跨模块调用：调用其他模块的 getDevicePreviewCapabilities；并读取 reactCanvasPreviewMounting）
export function installCanvasViewportStore(): () => void {
  return () => {
    animateViewportZoom = !getDevicePreviewCapabilities()
      .coarsePointer;
    createViewportStoreValue = createViewportStore(
      {
        x: 0,
        y: 0,
        scale: 1,
      },
      (): void => {},
    );
    ViewportContext = reactCanvasPreviewMounting.createContext<ViewportStore | null>(
      null,
    );
  };
}
