import { designPageId } from "../../platform/file-content";
import { isCanvasPageMatch } from "../../comments/anchor-resolution";
import { recallCanvasView } from "../viewport-memory";
import { artboardIsNotExpandedFill, defaultCanvasCamera } from "./playback";
import type { Camera, FullscreenView } from "./playback";
import type { CanvasAnnotation, CanvasManifest } from "../manifest-history";
import type { CommentRevealTarget } from "../../comments/thread-placement";

type Ref<T> = { current: T };

/** 在评论面板点击某条评论时运行（onRevealComment）：切换到评论所在页面并定位到对应画板或画布说明。 */
interface RevealCommentContext {
  readonly view: {
    readonly editing: boolean;
    readonly readOnly: boolean;
    readonly camera: { get(): Camera };
    readonly needsPageFit: Ref<boolean>;
    readonly restoreCamera: Ref<() => void>;
    readonly fullscreenActive: Ref<boolean>;
    readonly fullscreenFile: Ref<string | null>;
    readonly setFullscreenView: (
      next: FullscreenView | null | ((previous: FullscreenView | null) => FullscreenView | null),
    ) => void;
    readonly phoneCanvas: boolean;
  };
  readonly navigation: {
    readonly focusArtboard: (file: string) => void;
    readonly resolvePageArtboard: (pageId: string, file?: string) => void;
  };
  readonly document: {
    readonly manifest: Ref<CanvasManifest>;
    readonly activePage: Ref<string>;
  };
}

export function revealCommentTarget(deps: RevealCommentContext, source: CommentRevealTarget): boolean {
                      let canvasState: CanvasManifest = deps.document.manifest.current,
                        targetPageId: string | null = null,
                        targetFile: string | null = null,
                        targetArtboard: CanvasManifest["artboards"][number] | undefined;
                      if (source.kind === "artboard") {
                        targetArtboard = canvasState.artboards.find(
                          (artboard) =>
                            source.match(artboard.file),
                        );
                        targetArtboard &&
                          ([targetPageId, targetFile] = [
                            designPageId(
                              targetArtboard,
                              canvasState.pages,
                            ),
                            targetArtboard.file,
                          ]);
                      } else if (source.kind === "note") {
                        let targetNote: CanvasAnnotation | undefined = (
                          canvasState.annotations ?? []
                        ).find(
                          (note) =>
                            source.match(note.id),
                        );
                        targetNote &&
                          (targetPageId = designPageId(
                            targetNote,
                            canvasState.pages,
                          ));
                      } else {
                        let items: string[] = [
                          canvasState.pages?.[0]?.id ?? "",
                          ...(canvasState.pages ?? []).map(
                            (page) => page.id,
                          ),
                        ];
                        targetPageId =
                          items.find(
                            (pageId: string): boolean =>
                              isCanvasPageMatch(
                                source.match,
                                pageId,
                                items[0],
                              ),
                          ) ?? null;
                      }
                      if (targetPageId == null) return false;
                      if (
                        deps.view.phoneCanvas &&
                        targetArtboard &&
                        source.kind === "artboard" &&
                        !source.boards
                      ) {
                        let isPageChange: boolean = targetPageId !== deps.document.activePage.current;
                        isPageChange &&
                          (deps.navigation.resolvePageArtboard(targetPageId, targetArtboard.file),
                          (deps.view.needsPageFit.current = false));
                        let previousCamera: Camera = isPageChange
                            ? (recallCanvasView(targetPageId) ??
                              defaultCanvasCamera)
                            : deps.view.camera.get(),
                          state: { file: string; fit: boolean } = {
                            file: targetArtboard.file,
                            fit: artboardIsNotExpandedFill(targetArtboard),
                          };
                        state.file !== deps.view.fullscreenFile.current &&
                          deps.view.setFullscreenView(
                            (previousFocus?: FullscreenView | null): FullscreenView => ({
                              ...state,
                              prev: previousFocus?.prev ?? previousCamera,
                            }),
                          );
                        return true;
                      }
                      deps.view.fullscreenActive.current && deps.view.restoreCamera.current();
                      let fileToFocus: string | undefined =
                        targetFile != null && (deps.view.editing || deps.view.readOnly)
                          ? targetFile
                          : undefined;
                      targetPageId !== deps.document.activePage.current
                        ? (deps.navigation.resolvePageArtboard(targetPageId, fileToFocus),
                          (deps.view.needsPageFit.current = false))
                        : fileToFocus !== undefined && deps.navigation.focusArtboard(fileToFocus);
                      return true;
                    }
