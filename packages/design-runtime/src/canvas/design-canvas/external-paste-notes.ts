import { ClipboardAnnotationsLimit } from "../../editor/clipboard/annotations";
import { ClipboardFileTransferPasted } from "../../editor/clipboard/file-transfer";
import { ClipboardFileTransferRegistry } from "../../editor/clipboard/file-transfer";
import { ClipboardPastePlanningAnnotations } from "../../editor/clipboard/paste-planning";
import { maxAnnotations } from "../../platform/file-content";
import { annotationVisibleBounds } from "../../platform/file-content";
import { designPageContents } from "../../platform/file-content";
import { normalizeAnnotationPasteOrigin } from "../../editor/clipboard/paste-planning";
import { pastedObjectsBounds } from "../paste-placement";
import { pastedObjectsOrigin } from "../paste-placement";
import { resolveClipboardPictures } from "../../editor/clipboard/assets";
import { sameViewport } from "../viewport-store";
import { selectionFromBoards } from "../../editor/selection/canvas-selection";
import { uiMessage } from "@minedesign/contracts/ui-messages";
import { nextArtboardPlacementPoint } from "../paste-placement";
import type { CanvasAnnotation } from "../../contracts/canvas";
import { deletePasteFile, getPasteCancelMessage, makePictureOptions, type ExternalPasteOptions, type PasteNoteClip, type PastePictureInfo, type PastePoint } from "./external-paste-shared";

/**
 * 外部剪贴板里的说明与图片：上传图片、检查数量上限，写入清单与撤销历史，
 * 再更新选区并把视口移到落点。
 */
export async function pasteNotesWithPictures(
  { document, view, feedback }: ExternalPasteOptions,
  notesToPaste: PasteNoteClip[],
  pictureInfo: PastePictureInfo,
  notesPasteAnchor: PastePoint | null | undefined,
  targetPageId: string,
  notesViewport: { x: number; y: number; scale: number },
  signal: AbortSignal,
): Promise<void> {
  const uploadedFiles: string[] = [];
  let isCommitted = false;
  async function deleteFiles() {
    for (const file of uploadedFiles) await deletePasteFile(file);
  }
  try {
    feedback.announce(
      ClipboardFileTransferRegistry.bringing(
        pictureInfo.carried.length,
      ),
    );
    const { landed: landedPictures, failed: failedPictures }: { landed: PasteNoteClip[]; failed: number } =
        await resolveClipboardPictures(
          pictureInfo.carried,
          pictureInfo.assets,
          signal,
          makePictureOptions(
            (file: string): void => { uploadedFiles.push(file); },
            ClipboardAnnotationsLimit,
          ),
        );
    const cancelMessage = getPasteCancelMessage(
        { document, view, feedback }, signal,
        targetPageId,
      );
    const { group: pastedNotes }: { group: PasteNoteClip[] } = normalizeAnnotationPasteOrigin(
        [...notesToPaste, ...landedPictures].sort(
          (first, second) =>
            (first.order ?? 0) - (second.order ?? 0),
        ),
      );
    if (cancelMessage !== null || pastedNotes.length === 0) {
      feedback.announce(cancelMessage ?? pictureInfo.said([], [], failedPictures));
      return void (await deleteFiles());
    }
    const pageId =
        targetPageId === ""
          ? (document.readManifest().pages?.[0]?.id ?? "")
          : targetPageId;
    const targetPageContents = designPageContents(
        document.readManifest(),
        pageId,
      );
    const pasteOrigin = notesPasteAnchor
        ? pastedObjectsOrigin(pastedNotes, notesPasteAnchor)
        : nextArtboardPlacementPoint([
            ...targetPageContents.artboards,
            ...(targetPageContents.annotations ?? []).map(
              annotationVisibleBounds,
            ),
          ]);
    const existingNotes = document.readManifest().annotations ?? [];
    const noteInputs = pastedNotes.map(
        (noteClip) => {
          const noteBounds = annotationVisibleBounds(noteClip.spec);
          return {
            src: {
              ...noteClip.spec,
              ...document.pageMetadata(targetPageId),
            },
            x:
              pasteOrigin.x +
              noteClip.dx +
              (noteClip.spec.x - noteBounds.x),
            y:
              pasteOrigin.y +
              noteClip.dy +
              (noteClip.spec.y - noteBounds.y),
          };
        },
      );
    const canAddNotes =
        existingNotes.length + noteInputs.length <=
        maxAnnotations;
    const newNotes: CanvasAnnotation[] = canAddNotes ? document.createNotes(noteInputs) : [];
    if (
      !canAddNotes ||
      !ClipboardPastePlanningAnnotations(
        document.readManifest(),
        newNotes,
      )
    ) {
      feedback.toast(
        canAddNotes
          ? ClipboardFileTransferRegistry.wontFitPictures
          : ClipboardFileTransferRegistry.atLimit,
        "error",
      );
      return void (await deleteFiles());
    }
    isCommitted = true;
    document.persist({
      artboards: document.readManifest().artboards,
      annotations: [...existingNotes, ...newNotes],
    });
    const files = document.store.content().files;
    document.recordHistory(
      {
        kind: "add",
        entries: [],
        anns: newNotes,
        get label() { return uiMessage("canvas.designCanvas.paste"); },
        files: uploadedFiles
          .filter(
            (file) =>
              typeof files[file] == "string",
          )
          .map(
            (file) => ({
              path: file,
              src: files[file],
            }),
          ),
      },
      new Set(),
    );
    view.pageId() === pageId &&
      (view.clearFramePick(),
      view.setSelection(
        selectionFromBoards({
          files: new Set(),
          notes: new Set(
            newNotes.map(
              (note) => note.id,
            ),
          ),
        }),
      ),
      !notesPasteAnchor &&
        !view.isFullscreen() &&
        !view.isHostGesturing() &&
        sameViewport(view.camera.rest(), notesViewport) &&
        view.reveal(
          pastedObjectsBounds(
            newNotes.map(annotationVisibleBounds),
          ),
        ));
    const doneMessage = pictureInfo.said(
      newNotes,
      landedPictures,
      failedPictures,
    );
    view.pageId() === pageId &&
    ClipboardFileTransferPasted(doneMessage, newNotes)
      ? feedback.announceSuccess(doneMessage)
      : feedback.announce(doneMessage);
  } catch (error: unknown) {
    console.error("[design/paste]", error);
    isCommitted || (await deleteFiles());
    feedback.toast(uiMessage("canvas.designCanvas.couldnTPaste2"), "error");
  }
}
