import { reactChromeTheme as React } from "../../editor/chrome/theme";
import { createFindNavigationOriginTracker } from "../../find/navigation-origin";
import { hasBlockingEditorOverlay } from "../../editor/text/typing-target";
import { useArtboardKeyRouting } from "../key-routing";
import { McFindAttribute, isEditingInputTarget } from "../../editor/keyboard/find";
import { canRevealFindMatch, designFileTextRuns, findRestoreCamera, runFindRevealAfterSettle } from "../../find/canvas-adapter";
import { initializeDesignKeyboardBindings } from "../../application/document-root";
import { isArtboardInViewport } from "../viewport-store";
import type { ViewportScreen, ViewportStore } from "../viewport-store";
import { recallCanvasView } from "../viewport-memory";
import type { CanvasView, Rectangle } from "../../contracts/geometry";
import type { CanvasSelection } from "../../editor/selection/canvas-selection";
import type { FindCameraGlide, FindCanvasEnvironment, FindCanvasManifest, FindNavigationOrigin } from "../../contracts/find";
import { defaultCanvasCamera } from "./playback";

type Ref<T> = { current: T };

/** 作品文档：当前文件表与变更订阅。 */
interface FindDocument {
  content(): { files: Record<string, string> };
  subscribe(listener: () => void): () => void;
}

/** 画板句柄里查找需要的预览帧与就绪状态。 */
interface FindArtboardEntry {
  isReady(): boolean;
  isBlocked(): boolean;
  previewFrameRef: { current: HTMLIFrameElement | null };
}

/** 页面或画板变化时计算（useMemo）：为查找栏提供画板文本、显示匹配项所需的平移与聚焦，以及关闭后恢复视口。 */
interface FindCanvasDependencies {
  readonly doc: FindDocument;
  readonly camera: ViewportStore;
  readonly canvasRoot: Ref<HTMLElement | null>;
  readonly viewport: () => ViewportScreen;
  readonly frames: Ref<ReadonlyMap<string, FindArtboardEntry>>;
  readonly isTextEditing: Ref<(() => boolean) | null>;
  readonly playingFile: Ref<string | null>;
  readonly settle: (callback: () => void) => void;
  readonly restoringPage: Ref<boolean>;
  readonly openPage: (page: string, target?: string) => void;
  readonly fullscreenActive: Ref<boolean>;
  readonly fullscreenFile: Ref<string | null>;
  readonly expandArtboard: Ref<(file: string, view?: CanvasView) => void>;
  readonly showArtboard: Ref<(file: string) => void>;
  readonly keepRunning: (file: string | null) => void;
  readonly cameraMovement: Ref<FindCameraGlide | null>;
  readonly navigationOrigin: FindNavigationOrigin;
  readonly manifest: Ref<FindCanvasManifest>;
  readonly page: Ref<string>;
  readonly phoneCanvas: boolean;
}

function buildFindCanvasAdapter(deps: FindCanvasDependencies): FindCanvasEnvironment {
  return {
    manifest: (): FindCanvasManifest => deps.manifest.current,
    pageId: (): string => deps.page.current,
    windowFile: (): string | null => deps.fullscreenFile.current,
    showsTextMatchesOnCanvas: (): boolean => !deps.phoneCanvas,
    scrollsItself: (file: string): boolean =>
      file === deps.fullscreenFile.current || file === deps.playingFile.current,
    frame: (file: string): HTMLIFrameElement | null => {
      let entry: FindArtboardEntry | undefined = deps.frames.current.get(file);
      return entry != null && entry.isReady() && !entry.isBlocked()
        ? entry.previewFrameRef.current
        : null;
    },
    canvasRoot: (): Element | null | undefined => deps.canvasRoot.current,
    storedText: (file: string): string[] | null =>
      designFileTextRuns(file, deps.doc.content().files[file]),
    keepRunning: deps.keepRunning,
    showPage: (
      pageId: string,
      target?: string,
      revealContext?: AbortSignal,
    ): boolean | Promise<boolean> | undefined => (
      initializeDesignKeyboardBindings(),
      runFindRevealAfterSettle(
        deps.isTextEditing.current?.() === true,
        // 运行时保证：查找控制器查找时总带 AbortSignal。
        revealContext as AbortSignal,
        deps.settle,
        (): void => {
          deps.openPage(pageId, target);
          deps.restoringPage.current = false;
          deps.navigationOrigin.showedPage(pageId, deps.camera.get());
        },
      )
    ),
    editorOn: (file: string): boolean => {
      try {
        return (
          deps.frames.current
            .get(file)
            ?.previewFrameRef.current?.contentDocument?.body?.hasAttribute(
              "data-dc-editor-on",
            ) === true
        );
      } catch {
        return false;
      }
    },
    showInWindow: (
      pageId: string,
      target: string,
      revealContext?: AbortSignal,
    ): boolean | Promise<boolean> | undefined => {
      let canReveal: boolean = canRevealFindMatch(
        pageId !== deps.page.current,
        deps.fullscreenActive.current,
        target === deps.fullscreenFile.current,
      );
      canReveal && initializeDesignKeyboardBindings();
      return runFindRevealAfterSettle(
        canReveal && deps.isTextEditing.current?.() === true,
        // 运行时保证：查找控制器查找时总带 AbortSignal。
        revealContext as AbortSignal,
        deps.settle,
        (): void => {
          let isOtherPage: boolean = pageId !== deps.page.current;
          if (
            !(
              isOtherPage &&
              (deps.openPage(pageId, target),
              (deps.restoringPage.current = false),
              deps.fullscreenActive.current)
            )
          ) {
            if (!deps.fullscreenActive.current) {
              let openPlan: "page" | "canvas" | "fit" = deps.navigationOrigin.opensWindow(
                pageId,
                isOtherPage,
                deps.camera.get(),
                deps.cameraMovement.current,
              );
              deps.expandArtboard.current(
                target,
                openPlan === "page"
                  ? (recallCanvasView(pageId) ??
                      defaultCanvasCamera)
                  : openPlan === "fit"
                    ? defaultCanvasCamera
                    : undefined,
              );
              return;
            }
            deps.showArtboard.current(target);
          }
        },
      );
    },
    panTo: (targetRect: Rectangle, isRestoring?: boolean): void =>
      deps.camera.glide((currentCamera: CanvasView): CanvasView => {
        deps.navigationOrigin.pansFrom(currentCamera, deps.cameraMovement.current);
        let nextCamera: CanvasView = isArtboardInViewport(
            isRestoring === true
              ? {
                  ...currentCamera,
                  ...findRestoreCamera(
                    currentCamera,
                    deps.cameraMovement.current,
                  ),
                }
              : currentCamera,
            targetRect,
            deps.viewport(),
          ),
          commitCamera: (camera: CanvasView) => CanvasView = (camera: CanvasView): CanvasView => (
            (deps.cameraMovement.current =
              isRestoring === true
                ? null
                : {
                    from: currentCamera,
                    to: camera,
                  }),
            camera
          ),
          findBarRect: DOMRect | undefined = document
            .querySelector("[" + McFindAttribute + "]")
            ?.getBoundingClientRect(),
          canvasRect: DOMRect | undefined = deps.canvasRoot.current?.getBoundingClientRect();
        if (!findBarRect || !canvasRect) return commitCamera(nextCamera);
        let screenLeft: number =
            canvasRect.left + (targetRect.x - nextCamera.x) * nextCamera.scale,
          screenTop: number =
            canvasRect.top + (targetRect.y - nextCamera.y) * nextCamera.scale,
          isCoveredByFindBar: boolean =
            screenLeft < findBarRect.right &&
            screenLeft + targetRect.w * nextCamera.scale > findBarRect.left &&
            screenTop < findBarRect.bottom + 8 &&
            screenTop + targetRect.h * nextCamera.scale > findBarRect.top;
        return commitCamera(
          isCoveredByFindBar
            ? {
                ...nextCamera,
                y:
                  nextCamera.y -
                  (findBarRect.bottom + 8 - screenTop) / nextCamera.scale,
              }
            : nextCamera,
        );
      }),
    toCanvas: (screenRect: Rectangle): Rectangle => {
      deps.camera.halt();
      let entry: CanvasView = deps.camera.get(),
        canvasBounds: DOMRect | undefined = deps.canvasRoot.current?.getBoundingClientRect();
      return {
        x: entry.x + (screenRect.x - (canvasBounds?.left ?? 0)) / entry.scale,
        y: entry.y + (screenRect.y - (canvasBounds?.top ?? 0)) / entry.scale,
        w: screenRect.w / entry.scale,
        h: screenRect.h / entry.scale,
      };
    },
  };
}

/** 图层键盘手势里查找需要的入口。 */
interface FindSelectionGesture {
  editBeganFromStop(): string | null;
  readonly insideRef: Ref<string | null>;
}

/** 画板帧生命周期事件，交给查找路由记录。 */
export interface FindLifecycle {
  booted(file: string): void;
  seen(file: string): void;
  gone(file: string): void;
}

interface CanvasFindOptions {
  doc: FindDocument;
  camera: ViewportStore;
  canvasRoot: Ref<HTMLElement | null>;
  viewport: () => ViewportScreen;
  frames: Ref<ReadonlyMap<string, FindArtboardEntry>>;
  manifest: Ref<FindCanvasManifest>;
  activePage: string;
  page: Ref<string>;
  restoringPage: Ref<boolean>;
  openPage: (page: string, target?: string) => void;
  playingFile: Ref<string | null>;
  inlinePlayback: string | null;
  fullscreenActive: Ref<boolean>;
  fullscreenFile: Ref<string | null>;
  fullscreenViewFile: string | null;
  expandArtboard: Ref<(file: string, view?: CanvasView) => void>;
  showArtboard: Ref<(file: string) => void>;
  phoneCanvas: boolean;
  isTextEditing: Ref<(() => boolean) | null>;
  settle: (callback: () => void) => void;
  enabled: boolean;
  focusedFile: Ref<string | null>;
  isSteppingEnabled: Ref<boolean>;
  selection: Ref<CanvasSelection>;
  phoneView: Ref<unknown>;
  hostGesture: Ref<boolean>;
  activeDrag: Ref<unknown>;
  selectionGesture: Ref<FindSelectionGesture | null>;
  stopOf: (stop: string) => HTMLElement | null;
  lifecycle: Ref<FindLifecycle | null>;
  mountedExportFiles: Set<string>;
  canvasRevision: number;
  selectionRevision: number;
  modelRevision: number;
  handleFramePick: () => void;
}

export function useCanvasFind(options: CanvasFindOptions) {
  const {
    doc, camera, canvasRoot, viewport, frames, manifest, activePage, page, restoringPage,
    openPage, playingFile, inlinePlayback, fullscreenActive, fullscreenFile, fullscreenViewFile,
    expandArtboard, showArtboard, phoneCanvas, isTextEditing, settle, enabled, focusedFile,
    isSteppingEnabled, selection, phoneView, hostGesture, activeDrag, selectionGesture, stopOf,
    lifecycle, mountedExportFiles, canvasRevision, selectionRevision, modelRevision, handleFramePick,
  } = options;

  const [pinnedFile, keepRunning] = React.useState<string | null>(null);
  const livePins = React.useMemo(() =>
    pinnedFile === null || mountedExportFiles.has(pinnedFile)
      ? mountedExportFiles
      : new Set([...mountedExportFiles, pinnedFile]),
  [mountedExportFiles, pinnedFile]);
  const cameraMovement = React.useRef(null);
  const [navigationOrigin] = React.useState(createFindNavigationOriginTracker);
  React.useEffect(() => navigationOrigin.pageIs(activePage), [navigationOrigin, activePage]);
  const host = React.useMemo(() => buildFindCanvasAdapter({
    doc, camera, canvasRoot, viewport, frames, manifest, page, restoringPage, openPage, playingFile,
    fullscreenActive, fullscreenFile, expandArtboard, showArtboard, phoneCanvas, isTextEditing,
    settle, keepRunning, cameraMovement, navigationOrigin,
  }), [camera, doc, phoneCanvas, viewport, openPage, handleFramePick, navigationOrigin, settle]);

  const ownsStepChord = React.useCallback((event: KeyboardEvent) => {
    const file = focusedFile.current;
    if (!isSteppingEnabled.current || file == null || !selection.current.elements.has(file) ||
        hasBlockingEditorOverlay() || phoneView.current === null || playingFile.current === file ||
        hostGesture.current || activeDrag.current != null) return false;

    const target = event.target as HTMLElement | null;
    if (!target || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName ?? "") ||
        target.isContentEditable === true || isEditingInputTarget(target)) return false;
    try {
      const frameDocument = frames.current.get(file)?.previewFrameRef.current?.contentDocument;
      if (frameDocument?.querySelector(
        "[data-dc-editor-dragging],[data-dc-editor-drag-proxy],[data-dc-editor-marquee]",
      )) return false;
      if (target.ownerDocument === frameDocument &&
          frameDocument?.querySelector("svg[data-dc-editor-overlay]")) return false;
      return target.ownerDocument === document || target.ownerDocument === frameDocument;
    } catch {
      return false;
    }
  }, []);

  const subscribe: (changed: () => void) => () => void = React.useCallback((changed: () => void) => doc.subscribe(changed), [doc]);
  const keyRouting = useArtboardKeyRouting({
    host, enabled,
    onEnter: () => settle(() => {}),
    settle,
    textEditOpen: () => isTextEditing.current?.() === true,
    ownsStepChord,
    pageOwnsKeys: (file: string) => playingFile.current === file || fullscreenFile.current === file,
    subscribe,
    textEditIn: () => isTextEditing.current?.() === true ? focusedFile.current : null,
    editBeganFromStop: () => selectionGesture.current?.editBeganFromStop() ?? null,
    walkInside: () => selectionGesture.current?.insideRef.current ?? null,
    stopOf,
  });
  lifecycle.current = {
    booted: keyRouting.frameBooted,
    seen: keyRouting.frameSeen,
    gone: keyRouting.frameGone,
  };
  const { changed } = keyRouting;
  React.useEffect(() => changed(), [
    changed, activePage, fullscreenViewFile, inlinePlayback, selectionRevision, modelRevision, canvasRevision,
  ]);
  return { findBar: keyRouting.find.bar, livePins };
}
