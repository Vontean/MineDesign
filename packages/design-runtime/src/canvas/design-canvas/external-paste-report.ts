import { ClipboardFileTransferRegistry } from "../../editor/clipboard/file-transfer";
import { ClipboardPastePlanningHandler } from "../../editor/clipboard/paste-planning";
import { ClipboardTrustDialogTitleMessageKeepCodeConfig } from "../../editor/clipboard/trust-dialog";
import { getLinkedProjectFiles } from "../../preview/component-imports";
import { mergeDesignSystemFileOverlay } from "../../design-system/file-overlay";
import { uiMessage } from "@minedesign/contracts/ui-messages";
import type { CanvasAnnotation } from "../../contracts/canvas";
import type { NotePastePlan, ParsedNoteClipboard, PasteNoteClip, PreparedPasteFiles } from "./external-paste-shared";

interface PasteReportOptions {
  files: Record<string, string>;
  preparedFiles: PreparedPasteFiles;
  pasteableBoards: { path: string; entry: { src: string } }[];
  artboardCount: number;
  acceptedNotes: CanvasAnnotation[];
  includeCode: boolean;
  notesClipboard: ParsedNoteClipboard | null;
  pictureResult: { landed: PasteNoteClip[]; failed: number };
  notePaste: NotePastePlan;
  oversizedBoardCount: number;
  droppedSvgCount: number;
  fontsLeftOutCount: number;
  canAddNotes: boolean;
  noteInputs: unknown[];
  notEitherHint: string;
  clipboardPayload: unknown;
}

function shortenText(text: string): string {
  return text.length > 60 ? text.slice(0, 57) + "…" : text;
}

/** 画板粘贴完成后的统一文案：落下的画板、说明与图片数，以及所有被略过的原因。 */
export function describeArtboardPaste({
  files, preparedFiles, pasteableBoards, artboardCount, acceptedNotes, includeCode, notesClipboard,
  pictureResult, notePaste, oversizedBoardCount, droppedSvgCount, fontsLeftOutCount, canAddNotes,
  noteInputs, notEitherHint, clipboardPayload,
}: PasteReportOptions): { message: string; hasCaveats: boolean } {
  const projectFiles = [
      ...Object.keys(
        mergeDesignSystemFileOverlay(
          files,
        ),
      ),
      "support.js",
    ];
  const missingLinkedFiles = [
      ...new Set(
        pasteableBoards.flatMap(
          (board) =>
            getLinkedProjectFiles(
              board.entry.src,
              projectFiles,
            ),
        ),
      ),
    ].map(shortenText);
  const length: number = artboardCount;
  const fileName = (dropped: { path: string }): string =>
      dropped.path.split("/").pop() ?? dropped.path;
  const droppedSummary =
      preparedFiles.dropped.length === 0
        ? ""
        : preparedFiles.dropped.every(
              (item) =>
                item.why === preparedFiles.dropped[0].why,
            )
          ? `; ${shortenText(preparedFiles.dropped.map(fileName).join(", "))} left out (${preparedFiles.dropped[0].why})`
          : `; left out: ${preparedFiles.dropped
                .slice(0, 3)
                .map(
                  (item) =>
                    `${shortenText(fileName(item))} (${item.why})`,
                )
                .join(
                  ", ",
                )}${preparedFiles.dropped.length > 3 ? "\u2026" : ""}`;
  const baseMessage =
      (length === 1
        ? uiMessage("canvas.designCanvas.pastedAnArtboard")
        : uiMessage("canvas.designCanvas.pastedArtboards", { count: String(String(length)) })) +
      (acceptedNotes.length > 0
        ? ClipboardFileTransferRegistry.withObjects(
            acceptedNotes,
          )
        : "") +
      " from another canvas" +
      (includeCode
        ? ""
        : ClipboardTrustDialogTitleMessageKeepCodeConfig.dropped(
            length,
          ));
  const leftOutCount = notesClipboard?.leftOut ?? 0;
  const notBroughtCount =
      pictureResult.failed + (notesClipboard?.unreadPictures ?? 0);
  const plainPictureCount = pictureResult.landed.filter(
      (note) =>
        notePaste.plainPictures.has(note.spec.id),
    ).length;
  const pictureCount =
      (notesClipboard?.pictures.length ?? 0) +
      (notesClipboard?.unreadPictures ?? 0);
  const caveats =
      (oversizedBoardCount > 0
        ? `; ${String(oversizedBoardCount)} left out (over 2 MiB with images inlined)`
        : "") +
      droppedSummary +
      (droppedSvgCount > 0
        ? `; ${droppedSvgCount === 1 ? "1 SVG image" : `${String(droppedSvgCount)} SVG images`} left out (Paste with code keeps ${droppedSvgCount === 1 ? "it" : "them"})`
        : "") +
      (fontsLeftOutCount > 0
        ? `; ${fontsLeftOutCount === 1 ? "1 font" : `${String(fontsLeftOutCount)} fonts`} did not come across, so some text may show in a different font`
        : "") +
      (!canAddNotes || noteInputs.length > acceptedNotes.length
        ? ClipboardFileTransferRegistry.notLanded
        : notEitherHint !== "" &&
            (notesClipboard?.entries.length ?? 0) + pictureCount === 0
          ? ClipboardFileTransferRegistry.notRead
          : (notesClipboard?.unread ?? 0) > 0
            ? ClipboardFileTransferRegistry.someUnread(
                notesClipboard?.unread ?? 0,
              )
            : notEitherHint === "" &&
                ClipboardPastePlanningHandler(clipboardPayload)
              ? ClipboardFileTransferRegistry.stayedBehind
              : "") +
      (notePaste.notesOut > 0
        ? ClipboardFileTransferRegistry.notesTooMuch
        : "") +
      (acceptedNotes.length > 0 && notePaste.plain > 0
        ? ClipboardFileTransferRegistry.plainShapes(
            notePaste.plain,
          )
        : "") +
      (acceptedNotes.length > 0 && plainPictureCount > 0
        ? ClipboardFileTransferRegistry.plainPictures(
            plainPictureCount,
            true,
          )
        : "") +
      (notBroughtCount > 0
        ? ClipboardFileTransferRegistry.notBrought(notBroughtCount)
        : "") +
      ClipboardFileTransferRegistry.leftOutCaveat(
        leftOutCount,
        notesClipboard?.videos ?? 0,
      ) +
      (missingLinkedFiles.length > 0
        ? `. It loads ${missingLinkedFiles.slice(0, 3).join(", ")}${missingLinkedFiles.length > 3 ? "\u2026" : ""}, which this canvas doesn't have. Publish that here for it to render as designed.`
        : "");
  return { message: baseMessage + caveats, hasCaveats: caveats !== "" };
}
