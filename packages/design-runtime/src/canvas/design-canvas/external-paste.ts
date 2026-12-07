import { ClipboardFileTransferPasted } from "../../editor/clipboard/file-transfer";
import { ClipboardFileTransferRegistry } from "../../editor/clipboard/file-transfer";
import { ClipboardPastePlanningAnnotations } from "../../editor/clipboard/paste-planning";
import { ClipboardPastePlanningIsArray } from "../../editor/clipboard/paste-planning";
import { ClipboardStateIsArray } from "../../editor/clipboard/state";
import { maxAnnotations } from "../../platform/file-content";
import { normalizeAnnotationPasteOrigin } from "../../editor/clipboard/paste-planning";
import { parseAnnotationPaste } from "../../editor/clipboard/paste-planning";
import { parseArtboardClipboard } from "../../editor/clipboard/artboards";
import { pasteCascadeStep } from "../paste-placement";
import { uiMessage } from "@minedesign/contracts/ui-messages";
import type { CanvasAnnotation } from "../../contracts/canvas";
import { pasteExternalArtboards } from "./external-paste-artboards";
import { pasteNotesWithPictures } from "./external-paste-notes";
import type {
  ExternalPasteOptions,
  ParsedAnnotationPaste,
  ParsedArtboardClipboard,
  PasteNoteClip,
  PastePictureInfo,
  PastePoint,
} from "./external-paste-shared";

interface PasteTask {
  controller: AbortController;
  done: Promise<void>;
}

/**
 * 一个画布的外部剪贴板粘贴：同一时刻只运行一个任务，嵌入拆除时取消。
 * 对外只有 paste（剪贴板载荷 + 可选粘贴点）与 cancel（等待任务结束）。
 */
export function createExternalPasteController() {
  let active: PasteTask | null = null;

  function run(operation: (signal: AbortSignal) => Promise<void>) {
    const controller = new AbortController();
    let settle!: () => void;
    const done = new Promise<void>((resolve) => { settle = resolve; });
    active = { controller, done };
    void operation(controller.signal).finally(() => {
      active = null;
      settle();
    });
  }

  function cancel(): Promise<void> | undefined {
    const task = active;
    task?.controller.abort();
    return task?.done;
  }

  function startPicturePaste(options: ExternalPasteOptions, notes: PasteNoteClip[], pictures: PastePictureInfo): void {
    const { document, view, feedback } = options;
    const pasteAnchor = view.getClipboardAnchor();
    if ((document.readManifest().annotations ?? []).length + notes.length + pictures.carried.length > maxAnnotations) {
      feedback.toast(ClipboardFileTransferRegistry.atLimit, "error");
      return;
    }
    const pageId = view.pageId();
    const viewport = view.camera.rest();
    run((signal) => pasteNotesWithPictures(options, notes, pictures, pasteAnchor, pageId, viewport, signal));
  }

  function paste(options: ExternalPasteOptions, clipboardPayload: unknown, pasteAnchor?: PastePoint | null): void {
    const { document, view, feedback } = options;
    if (!view.isEditing()) return;
    if (active) {
      feedback.announce(ClipboardFileTransferRegistry.stillPasting);
      return;
    }
    if (!ClipboardStateIsArray(clipboardPayload)) {
      const parsedNotes: ParsedAnnotationPaste = parseAnnotationPaste(
        clipboardPayload,
        (notes: CanvasAnnotation[]): CanvasAnnotation[] =>
          ClipboardPastePlanningAnnotations(
            document.readManifest(),
            notes.map(
              (note): CanvasAnnotation => ({
                ...note,
                ...document.pageMetadata(),
              }),
            ),
            128 * notes.length,
          ),
      );
      if (parsedNotes.land === null)
        parsedNotes.error
          ? feedback.toast(parsedNotes.say, "error")
          : feedback.announce(parsedNotes.say);
      else if (parsedNotes.pictures !== undefined)
        startPicturePaste(options, parsedNotes.land, parsedNotes.pictures);
      else {
        const manifestBefore = document.readManifest();
        document.pasteNotes(
          [],
          normalizeAnnotationPasteOrigin(parsedNotes.land)
            .group,
          view.getClipboardAnchor(),
        );
        if (document.readManifest() === manifestBefore) return;
        ClipboardFileTransferPasted(
          parsedNotes.say,
          parsedNotes.land.map((note): CanvasAnnotation => note.spec),
        )
          ? feedback.announceSuccess(parsedNotes.say)
          : feedback.announce(parsedNotes.say);
      }
      return;
    }
    const notEitherHint: string = ClipboardPastePlanningIsArray(
        clipboardPayload,
      )
        ? ClipboardFileTransferRegistry.notEither
        : "";
    const parsedClipboard: ParsedArtboardClipboard | null = parseArtboardClipboard(clipboardPayload);
    if (!parsedClipboard) {
      feedback.announce(
        uiMessage("canvas.designCanvas.nothingToPasteTheCopied") +
          notEitherHint,
      );
      return;
    }
    const startPageId = view.pageId();
    const viewport = view.camera.rest();
    const cascadeStep = pasteCascadeStep(view.camera.get().scale);
    run((signal) => pasteExternalArtboards(
      options, clipboardPayload, pasteAnchor, parsedClipboard, notEitherHint,
      startPageId, viewport, cascadeStep, signal,
    ));
  }

  return { paste, cancel };
}
