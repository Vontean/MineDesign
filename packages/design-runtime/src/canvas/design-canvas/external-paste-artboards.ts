import { PlatformFileContentFilesValue } from "../../platform/file-content";
import { maxAnnotations } from "../../platform/file-content";
import { defaultDocumentFileBytes as maxEmbeddedFileBytes } from "../../platform/file-content";
import { PlatformFileContentWebpAvifPattern } from "../../platform/file-content";
import { ProjectValue } from "../../platform/file-content";
import { askTrustForCodePaste } from "../../editor/clipboard/trust-dialog";
import { awaitFeatureFlag } from "../../platform/feature-flags";
import { blankArtboardBody } from "../../editor/clipboard/annotations";
import { buildAnnotationPaste } from "../../editor/clipboard/paste-planning";
import { clipboardPayloadUsage } from "../../editor/clipboard/assets";
import { errorMessage } from "../../platform/rate-limiter";
import { fileCapFailureMessage } from "../../platform/file-content";
import { getAllFileReferencePaths } from "../../platform/external-files";
import { getDesignSystemFiles } from "../../design-system/published-files";
import { getDocumentFileCap } from "../../platform/file-content";
import { hasPendingFileOverlay } from "../../design-system/type-declarations";
import { parseAnnotationClipboard } from "../../editor/clipboard/pictures";
import { parseClipboardAssets } from "../../editor/clipboard/assets";
import { preparePastedArtboardFiles } from "../../editor/clipboard/file-transfer";
import { remapPastedAssetFiles } from "../../editor/clipboard/file-transfer";
import { uiMessage } from "@minedesign/contracts/ui-messages";
import { imageKey, recordPastedReferences, transferPastedAssets } from "./external-paste-assets";
import { commitArtboardPaste } from "./external-paste-commit";
import { describeArtboardPaste } from "./external-paste-report";
import {
  deletePasteFile,
  getPasteCancelMessage,
  type ExternalPasteOptions,
  type NotePastePlan,
  type ParsedArtboardClipboard,
  type ParsedNoteClipboard,
  type PastePoint,
  type PreparedPasteFiles,
} from "./external-paste-shared";

/**
 * 外部画板剪贴板的完整粘贴：确认代码、传输素材、改名落盘、提交清单与历史，最后报告省略项。
 * 任何一步取消都会删除已上传文件。
 */
export async function pasteExternalArtboards(
  options: ExternalPasteOptions,
  clipboardPayload: unknown,
  pasteAnchor: PastePoint | null | undefined,
  parsedClipboard: ParsedArtboardClipboard,
  notEitherHint: string,
  startPageId: string,
  artboardsViewport: { x: number; y: number; scale: number },
  cascadeStep: number,
  signal: AbortSignal,
): Promise<void> {
  const { document, view, feedback } = options;
  const uploadedFiles: string[] = [];
  try {
    const trustChoice: string = (await awaitFeatureFlag(
      "design_cross_canvas_paste_confirm",
      true,
    ))
      ? await askTrustForCodePaste(
          parsedClipboard.artboards.length,
          signal,
        )
      : "with-code";
    if (trustChoice === "cancel") return;
    const earlyCancelMessage = getPasteCancelMessage(options, signal);
    if (earlyCancelMessage !== null) return feedback.announce(earlyCancelMessage);
    const includeCode = trustChoice === "with-code";
    const notesClipboard: ParsedNoteClipboard | null = parseAnnotationClipboard(
        clipboardPayload,
      );
    const notePaste: NotePastePlan = buildAnnotationPaste(
        notesClipboard?.entries ?? [],
        includeCode,
        notesClipboard?.pictures ?? [],
      );
    const artboardClipboard: ParsedArtboardClipboard = includeCode
        ? parsedClipboard
        : blankArtboardBody(parsedClipboard);
    const canAddNotes =
        (document.readManifest().annotations ?? []).length +
          notePaste.land.length +
          notePaste.pictures.length <=
        maxAnnotations;
    const pictureAssets: Map<string, string> = canAddNotes
        ? parseClipboardAssets(
            clipboardPayload,
            notePaste.pictures,
            clipboardPayloadUsage(parsedClipboard),
          )
        : new Map();
    const storedPictureFiles: string[] = [];
    const droppedSvgCount = includeCode
        ? 0
        : Object.keys(parsedClipboard.files).filter(
            (path) => /\.svg$/i.test(path),
          ).length +
          Object.values(parsedClipboard.assets).filter(
            (data) =>
              /^data:image\/svg\+xml/i.test(data),
          ).length;
    const getKnownProjectFiles = (): Set<string> | "unknown" =>
        hasPendingFileOverlay()
          ? new Set(
              [
                ...Object.keys(getDesignSystemFiles()),
                ...getAllFileReferencePaths(),
              ].map(
                (path) =>
                  path.startsWith(ProjectValue)
                    ? path.slice(ProjectValue.length)
                    : path,
              ),
            )
          : "unknown";
    const exceedsFileLimit = (
        prepared: PreparedPasteFiles,
        existingFiles: Record<string, string>,
      ): boolean =>
        Object.keys(existingFiles).length +
          prepared.boards.length +
          Object.keys(prepared.files).length >
        PlatformFileContentFilesValue;
    const fileCap: number = getDocumentFileCap(document.store);
    let preparedFiles: PreparedPasteFiles = preparePastedArtboardFiles(
        artboardClipboard,
        document.store.content().files,
        document.supportsLoadState,
        getKnownProjectFiles(),
        fileCap,
      );
    if (exceedsFileLimit(preparedFiles, document.store.content().files)) {
      feedback.toast(
        uiMessage("canvas.designCanvas.couldnTPasteThisCanvas", { limit: String(String(PlatformFileContentFilesValue)) }) +
          notEitherHint,
        "error",
      );
      return;
    }
    const transfers = await transferPastedAssets({
      artboardClipboard, preparedFiles, pictureAssets, notePaste, canAddNotes,
      signal, uploadedFiles, storedPictureFiles, announce: feedback.announce,
    });
    const {
      assetUrls, imageUrls, uploadedPaths, skippedImages, assetMeta, skippedAssets,
      fontsLeftOutCount, pictureResult, undecodableImageKeys,
    } = transfers;
    const cleanupUploads = async (): Promise<void> => {
        for (const file of uploadedFiles.splice(0))
          await deletePasteFile(file);
      };
    const cancelMessage = getPasteCancelMessage(options, signal, startPageId);
    if (cancelMessage !== null) {
      feedback.announce(cancelMessage);
      return void (await cleanupUploads());
    }
    preparedFiles = preparePastedArtboardFiles(
      artboardClipboard,
      document.store.content().files,
      document.supportsLoadState,
      getKnownProjectFiles(),
      fileCap,
    );
    if (exceedsFileLimit(preparedFiles, document.store.content().files)) {
      feedback.toast(
        uiMessage("canvas.designCanvas.couldnTPasteThisCanvas", { limit: String(String(PlatformFileContentFilesValue)) }) +
          notEitherHint,
        "error",
      );
      return void (await cleanupUploads());
    }
    for (const [path, url] of Object.entries(
      preparedFiles.images,
    ))
      imageUrls.has(path) ||
        skippedImages.has(path) ||
        (undecodableImageKeys.has(imageKey(path, artboardClipboard.files[path]))
          ? skippedImages.add(path)
          : imageUrls.set(path, url));
    const existingFileNamesLower = new Set(
      Object.keys(document.store.content().files).map(
        (path) => path.toLowerCase(),
      ),
    );
    for (const path of skippedImages)
      path in preparedFiles.images &&
        existingFileNamesLower.has(path.toLowerCase()) &&
        imageUrls.set(
          path,
          path.replace(/(\.[^./]*)?$/, "-missing$1"),
        );
    remapPastedAssetFiles(
      preparedFiles,
      assetUrls,
      imageUrls,
      fileCap,
    );
    const textEncoder = new TextEncoder();
    const pasteableBoards = preparedFiles.boards.filter(
        (board) =>
          textEncoder.encode(board.entry.src).length <=
          maxEmbeddedFileBytes,
      );
    const oversizedBoardCount = preparedFiles.boards.length - pasteableBoards.length;
    if (pasteableBoards.length === 0) {
      feedback.toast(
        uiMessage("canvas.designCanvas.couldnTPasteEveryCopied") +
          notEitherHint,
        "error",
      );
      return void (await cleanupUploads());
    }
    for (const [path, content] of Object.entries(
      preparedFiles.files,
    )) {
      const dropReason: string | null =
        textEncoder.encode(content).length > fileCap
          ? "too large once its images were inlined"
          : PlatformFileContentWebpAvifPattern.test(
                path,
              ) && undecodableImageKeys.has(imageKey(path, content))
            ? "not an image the editor can decode"
            : null;
      dropReason !== null &&
        (delete preparedFiles.files[path],
        preparedFiles.dropped.push({
          path: path,
          why: dropReason,
        }));
    }
    const { artboardCount, acceptedNotes, noteInputs } = await commitArtboardPaste(
      options,
      {
        preparedFiles, pasteableBoards, canAddNotes, uploadedFiles, uploadedPaths, storedPictureFiles,
        noteClips: [...notePaste.land, ...pictureResult.landed].sort((a, b) => (a.order ?? 0) - (b.order ?? 0)),
      },
      { pasteAnchor, startPageId, artboardsViewport, cascadeStep },
    );
    await recordPastedReferences({
      artboardClipboard, files: document.store.content().files, dropped: preparedFiles.dropped,
      assetUrls, assetMeta, skippedAssets, isEditing: view.isEditing,
    });
    const report = describeArtboardPaste({
      files: document.store.content().files, preparedFiles, pasteableBoards, artboardCount,
      acceptedNotes, includeCode, notesClipboard, pictureResult, notePaste, oversizedBoardCount,
      droppedSvgCount, fontsLeftOutCount, canAddNotes, noteInputs, notEitherHint, clipboardPayload,
    });
    if (report.hasCaveats) feedback.announce(report.message);
    else feedback.announceSuccess(report.message);
  } catch (error: unknown) {
    for (const file of uploadedFiles)
      await deletePasteFile(file);
    feedback.toast(
      fileCapFailureMessage(error) ??
        uiMessage("canvas.designCanvas.couldnTPasteTheArtboards") +
          errorMessage(error),
      "error",
    );
  }
}
