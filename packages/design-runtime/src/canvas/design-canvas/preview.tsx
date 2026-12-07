import { parallelCanvasCaptureSemaphore, singleCanvasCaptureSemaphore } from "./shared";
import { isInteractivePreviewTarget } from "../preview-navigation";
import { recallCanvasView } from "../viewport-memory";
import { isEditingInputTarget } from "../../editor/keyboard/find";
import { hasBlockingEditorOverlay } from "../../editor/text/typing-target";
import { designPageId, isPreviewMessage } from "../../platform/file-content";
import { stripPreviewProjectRoot } from "../../preview/project-root";
import type { Artboard, CanvasPage } from "../../contracts/canvas";
import { artboardIsNotExpandedFill, defaultCanvasCamera, type Camera, type FullscreenView } from "./playback";

type Ref<T> = { current: T };
type ArtboardEntries = ReadonlyMap<string, { previewFrameRef: Ref<HTMLIFrameElement | null> }>;

/**
 * 全屏查看时的键盘与预览消息：Esc 或预览发来退出消息退出全屏；
 * 左右方向键、PageUp/PageDown 或预览发来 __om_step 翻到相邻画板（原型画板的预览自己处理翻页，不响应）。
 * 没有进入全屏时不订阅，返回 undefined。
 */
export function subscribePlayModeKeys({
  artboardEntriesRef,
  commenting,
  fullscreenView,
  restoreCamera,
  navigateAdjacentArtboard,
  pendingFrameFocus,
  visiblePageRef,
}: {
  artboardEntriesRef: Ref<ArtboardEntries>;
  commenting: boolean;
  fullscreenView: FullscreenView | null;
  restoreCamera(): void;
  navigateAdjacentArtboard(direction: number): boolean;
  pendingFrameFocus: Ref<number>;
  visiblePageRef: Ref<{ artboards: Artboard[] }>;
}) {
  if (fullscreenView == null) return;

  function onKeyDown(event: KeyboardEvent) {
    if (event.defaultPrevented) return;
    if (event.key === "Escape") {
      if (hasBlockingEditorOverlay() || commenting) return;
      event.preventDefault();
      restoreCamera();
      return;
    }
    const direction = event.key === "ArrowRight" || event.key === "PageDown"
      ? 1
      : event.key === "ArrowLeft" || event.key === "PageUp" ? -1 : 0;
    if (!direction || event.repeat || event.metaKey || event.ctrlKey || event.altKey ||
        event.shiftKey || hasBlockingEditorOverlay() || isEditingInputTarget(event.target) ||
        isInteractivePreviewTarget(event.target)) return;
    event.preventDefault();
    navigateAdjacentArtboard(direction);
  }

  function onMessage(event: MessageEvent) {
    const data = event.data;
    if (!data || typeof data !== "object") return;
    if (data.__om_escape === 1) {
      const fromArtboard = [...artboardEntriesRef.current.values()].some(
        (entry) => event.source !== null && entry.previewFrameRef.current?.contentWindow === event.source,
      );
      if (fromArtboard) restoreCamera();
      return;
    }

    const direction = data.__om_step;
    if ((direction !== 1 && direction !== -1) ||
        navigator.userActivation?.isActive !== true || hasBlockingEditorOverlay()) return;
    const focusedEntry = [...artboardEntriesRef.current.entries()].find(
      ([, entry]) => entry.previewFrameRef.current === document.activeElement &&
        isPreviewMessage(event, entry.previewFrameRef.current),
    );
    if (!focusedEntry) return;
    const board = visiblePageRef.current.artboards.find((item) => item.file === focusedEntry[0]);
    if (board?.is_interactive === true) return;
    if (parallelCanvasCaptureSemaphore.take() && navigateAdjacentArtboard(direction)) {
      pendingFrameFocus.current = direction;
    }
  }

  window.addEventListener("keydown", onKeyDown);
  window.addEventListener("message", onMessage);
  return () => {
    window.removeEventListener("keydown", onKeyDown);
    window.removeEventListener("message", onMessage);
  };
}

/**
 * 预览里的链接要打开另一块画板（__om_open 消息）时的处理：必须由用户操作触发。
 * 内联播放时就地切换播放的画板（跨页时先切页）；否则进入或切换全屏查看。
 */
export function subscribePreviewOpenMessages({
  cameraController,
  artboardEntriesRef,
  editingRef,
  readOnlyRef,
  playingFileRef,
  pageNavigationGuardRef,
  restoredPageRef,
  resolvePageArtboard,
  fullscreenActiveRef,
  fullscreenFileRef,
  setFullscreenView,
  openArtboardRef,
  openInlinePlayback,
  pendingFrameFocus,
  documentStateRef,
  activePageIdRef,
}: {
  cameraController: { get(): Camera };
  artboardEntriesRef: Ref<ArtboardEntries>;
  editingRef: Ref<boolean>;
  readOnlyRef: Ref<boolean>;
  playingFileRef: Ref<string | null>;
  pageNavigationGuardRef: Ref<boolean>;
  restoredPageRef: Ref<boolean>;
  resolvePageArtboard(pageId: string | undefined): unknown;
  fullscreenActiveRef: Ref<boolean>;
  fullscreenFileRef: Ref<string | null>;
  setFullscreenView(update: (previous: FullscreenView | null) => FullscreenView): void;
  openArtboardRef: Ref<(file: string) => void>;
  openInlinePlayback(file: string, pageId?: string): void;
  pendingFrameFocus: Ref<number>;
  documentStateRef: Ref<{ artboards: Artboard[]; pages?: CanvasPage[] }>;
  activePageIdRef: Ref<string | undefined>;
}) {
  function onMessage(event: MessageEvent) {
    const data = event.data;
    if (!data || typeof data !== "object" ||
        typeof data.__om_open !== "string" || data.__om_open.length > 1024) return;

    const linkedFile = stripPreviewProjectRoot(data.__om_open, event.source);
    if (navigator.userActivation?.isActive !== true || pageNavigationGuardRef.current) return;
    const sourceEntry = [...artboardEntriesRef.current.entries()].find(
      ([, entry]) => isPreviewMessage(event, entry.previewFrameRef.current),
    );
    if (!sourceEntry || sourceEntry[0] === linkedFile) return;
    const playingInline = !fullscreenActiveRef.current && sourceEntry[0] === playingFileRef.current;
    if ((editingRef.current || readOnlyRef.current) && !fullscreenActiveRef.current && !playingInline) return;

    const { artboards, pages } = documentStateRef.current;
    const target = artboards.find((item) => item.file === linkedFile);
    if (!target || target.file === fullscreenFileRef.current || !singleCanvasCaptureSemaphore.take()) return;
    const targetPageId: string | undefined = designPageId(target, pages);
    const changesPage = targetPageId !== activePageIdRef.current;
    if (playingInline) {
      if (target.frameless) return;
      openInlinePlayback(target.file, changesPage ? targetPageId : undefined);
      if (!changesPage) openArtboardRef.current(target.file);
      return;
    }

    if (changesPage) {
      resolvePageArtboard(targetPageId);
      restoredPageRef.current = false;
    }
    if (sourceEntry[1].previewFrameRef.current === document.activeElement) pendingFrameFocus.current = 1;
    setFullscreenView((previous) => ({
      file: target.file,
      prev: previous?.prev ?? (changesPage
        ? recallCanvasView(targetPageId) ?? defaultCanvasCamera
        : cameraController.get()),
      fit: artboardIsNotExpandedFill(target),
    }));
  }

  window.addEventListener("message", onMessage);
  return () => window.removeEventListener("message", onMessage);
}
