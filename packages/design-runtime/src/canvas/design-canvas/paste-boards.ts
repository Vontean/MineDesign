import { uiMessage } from '@minedesign/contracts/ui-messages';
import { selectionFromBoards, type CanvasSelection } from '../../editor/selection/canvas-selection';
import { designAnalyticsEvents, frameAnalyticsReporter } from '../../platform/health-and-analytics';
import { PlatformFileContentFilesValue, projectFileKey, maxAnnotations, annotationVisibleBounds, artboardAppearanceProperties, designPageContents, duplicateArtboardTitle, getKvClient, uniqueArtboardFile } from '../../platform/file-content';
import { avoidPastedObjectCollisions, nextArtboardPlacementPoint, pasteCascadeStep, pastedObjectsBounds, pastedObjectsOrigin } from '../paste-placement';
import type { Artboard, CanvasAnnotation } from "../../contracts/canvas";
import type { Rectangle } from "../../contracts/geometry";
import type { CanvasManifest } from "../manifest-history";
import type { PasteArtboardClip, PasteNoteClip, PastePoint } from "./external-paste-shared";

interface PasteBoardsContext {
  document: {
    doc: { content(): { files: Record<string, string> } };
    supportsLoadState: boolean;
    manifest: { current: CanvasManifest };
    activePage: { current: string };
    pendingFiles: { current: Set<string> };
    persistManifest(patch: { artboards: readonly object[]; annotations?: readonly object[] }): void;
    pageSelection(): { page?: string };
    createNotes(inputs: { src: CanvasAnnotation; x: number; y: number }[]): CanvasAnnotation[];
    recordHistory(step: object, files: Set<string>): void;
  };
  placement: {
    camera: { get(): { scale: number } };
    hostGesturing: { current: boolean };
    placeActive: { current: boolean };
    fullscreenActive: { current: boolean };
    fitPastedBounds: { current(bounds: Rectangle): void };
    creationBoxes: { current: readonly Rectangle[] };
  };
  selection: { setSelection(selection: CanvasSelection): void; clearFramePick(): void };
  showToast(message: string, type?: "error"): void;
}

/**
 * 从应用内剪贴板粘贴画板与说明，写入文件后更新画布及撤销历史。
 * 文件数或说明数超限时只提示并放弃；不传粘贴点则落在所有内容右侧。
 */
export function pasteBoardsFromClipboard(
  context: PasteBoardsContext,
  artboardClips: PasteArtboardClip[],
  noteClips: PasteNoteClip[],
  pasteAnchor?: PastePoint | null,
): void {
  const cascadeStep: number = pasteCascadeStep(
    context.placement.camera.get().scale,
  );
  (async (): Promise<void> => {
    const newFiles: string[] = [];
    try {
      const state: Record<string, string> = {
        ...context.document.doc.content().files,
      };
      if (
        Object.keys(state).length + artboardClips.length >
        PlatformFileContentFilesValue
      ) {
        context.showToast(
          uiMessage("canvas.designCanvas.couldnTPasteThisCanvas", { limit: String(String(PlatformFileContentFilesValue)) }),
          "error",
        );
        return;
      }
      artboardClips.length > 0 && (context.placement.placeActive.current = true);
      for (const clip of artboardClips) {
        const newFile: string = uniqueArtboardFile(
          state,
          clip.stem,
          context.document.supportsLoadState,
        );
        state[newFile] = clip.src;
        newFiles.push(newFile);
        context.document.pendingFiles.current.add(newFile);
        try {
          await getKvClient().set(
            projectFileKey(newFile),
            clip.src,
          );
        } catch (error: unknown) {
          for (const file of newFiles)
            await getKvClient()
              .delete(
                projectFileKey(file),
              )
              .catch((): false => false);
          throw error;
        }
      }
      const pageContents = designPageContents(
          context.document.manifest.current,
          context.document.activePage.current,
        );
      const existingArtboards: Artboard[] = pageContents.artboards.filter(
          (artboard: Artboard) =>
            !context.document.pendingFiles.current.has(artboard.file),
        );
      const pasteOrigin = pasteAnchor
          ? avoidPastedObjectCollisions(
              pastedObjectsOrigin(
                [...artboardClips, ...noteClips],
                pasteAnchor,
              ),
              artboardClips,
              existingArtboards,
              cascadeStep,
            )
          : nextArtboardPlacementPoint([
              ...existingArtboards,
              ...context.placement.creationBoxes.current,
              ...(pageContents.annotations ?? []).map(
                annotationVisibleBounds,
              ),
            ]);
      const newArtboards: Artboard[] = [];
      artboardClips.forEach((clip, index) => {
        newArtboards.push({
          file: newFiles[index],
          x: Math.round(pasteOrigin.x + clip.dx),
          y: Math.round(pasteOrigin.y + clip.dy),
          w: clip.w,
          h: clip.h,
          title: duplicateArtboardTitle(
            clip.title ?? clip.stem,
            [...existingArtboards, ...newArtboards],
          ),
          ...artboardAppearanceProperties(clip),
          ...context.document.pageSelection(),
        });
      });
      const sources = artboardClips.map(
          (clip) => clip.src,
        );
      const existingNotes = context.document.manifest.current.annotations ?? [];
      const canAddNotes =
          existingNotes.length + noteClips.length <=
          maxAnnotations;
      const newNotes: CanvasAnnotation[] = canAddNotes
          ? context.document.createNotes(
              noteClips.map((noteClip) => {
                const { page: spec, ...noteSpec }: CanvasAnnotation = noteClip.spec;
                const noteBounds = annotationVisibleBounds(noteClip.spec);
                return {
                  src: {
                    ...noteSpec,
                    ...context.document.pageSelection(),
                  },
                  x: pasteOrigin.x + noteClip.dx + (noteSpec.x - noteBounds.x),
                  y: pasteOrigin.y + noteClip.dy + (noteSpec.y - noteBounds.y),
                };
              }),
            )
          : [];
      !canAddNotes &&
        noteClips.length > 0 &&
        context.showToast(
          (newArtboards.length > 0
            ? uiMessage("canvas.designCanvas.theArtboardsWerePastedThe")
            : uiMessage("canvas.designCanvas.couldnTPaste")) +
            " \u2014 this canvas is at its limit for notes and shapes (" +
            String(maxAnnotations) +
            ").",
          "error",
        );
      if (newArtboards.length === 0 && newNotes.length === 0) return;
      const values = new Set(
        newArtboards.map((artboard) => artboard.file),
      );
      context.document.persistManifest({
        artboards: [
          ...context.document.manifest.current.artboards.filter(
            (artboard) => !values.has(artboard.file),
          ),
          ...newArtboards,
        ],
        ...(newNotes.length > 0
          ? {
              annotations: [...existingNotes, ...newNotes],
            }
          : {}),
      });
      context.document.recordHistory(
        {
          kind: "add",
          entries: newArtboards.map(
            (artboard, index) => ({
              file: artboard.file,
              src: sources[index] ?? "",
              spec: artboard,
            }),
          ),
          ...(newNotes.length > 0
            ? {
                anns: newNotes,
                get label() { return uiMessage("canvas.designCanvas.paste"); },
              }
            : {}),
        },
        values,
      );
      newArtboards.length === 0 && context.selection.clearFramePick();
      context.selection.setSelection(
        selectionFromBoards({
          files: values,
          notes: new Set(
            newNotes.map((note) => note.id),
          ),
        }),
      );
      newArtboards.length > 0 &&
        frameAnalyticsReporter(
          designAnalyticsEvents.artboardInserted,
        );
      !pasteAnchor &&
        !context.placement.fullscreenActive.current &&
        !context.placement.hostGesturing.current &&
        context.placement.fitPastedBounds.current(
          pastedObjectsBounds([
            ...newArtboards,
            ...newNotes.map(annotationVisibleBounds),
          ]),
        );
    } catch (error: unknown) {
      console.error("[design/paste]", error);
      context.showToast(uiMessage("canvas.designCanvas.couldnTPaste2"), "error");
    } finally {
      for (const file of newFiles)
        context.document.pendingFiles.current.delete(file);
    }
  })();
}
