import { ClipboardPastePlanningAnnotations } from "../../editor/clipboard/paste-planning";
import { projectFileKey } from "../../platform/file-content";
import { maxAnnotations } from "../../platform/file-content";
import { annotationVisibleBounds } from "../../platform/file-content";
import { artboardAppearanceProperties } from "../../platform/file-content";
import { avoidPastedObjectCollisions } from "../paste-placement";
import { designAnalyticsEvents } from "../../platform/health-and-analytics";
import { designPageContents } from "../../platform/file-content";
import { duplicateArtboardTitle } from "../../platform/file-content";
import { frameAnalyticsReporter } from "../../platform/health-and-analytics";
import { getKvClient } from "../../platform/file-content";
import { normalizeAnnotationPasteOrigin } from "../../editor/clipboard/paste-planning";
import { pastedObjectsBounds } from "../paste-placement";
import { pastedObjectsOrigin } from "../paste-placement";
import { sameViewport } from "../viewport-store";
import { selectionFromArtboards } from "../../editor/selection/canvas-selection";
import { selectionFromBoards } from "../../editor/selection/canvas-selection";
import { uiMessage } from "@minedesign/contracts/ui-messages";
import { nextArtboardPlacementPoint } from "../paste-placement";
import type { Artboard, CanvasAnnotation } from "../../contracts/canvas";
import { deletePasteFile, type ExternalPasteOptions, type PasteNoteClip, type PastePoint, type PreparedPasteFiles } from "./external-paste-shared";

interface PreparedPaste {
  preparedFiles: PreparedPasteFiles;
  pasteableBoards: { path: string; entry: { src: string; stem: string; dx: number; dy: number; w: number; h: number; title?: string } }[];
  noteClips: PasteNoteClip[];
  canAddNotes: boolean;
  uploadedFiles: string[];
  uploadedPaths: string[];
  storedPictureFiles: string[];
}

interface PastePlacement {
  pasteAnchor: PastePoint | null | undefined;
  startPageId: string;
  artboardsViewport: { x: number; y: number; scale: number };
  cascadeStep: number;
}

/**
 * Write the pasted files and update the canvas manifest, selection and undo history.
 * 返回落下的画板数、被接受的说明与新说明的输入，供报告统计。
 */
export async function commitArtboardPaste(
  { document, view }: ExternalPasteOptions,
  {
    preparedFiles, pasteableBoards, noteClips, canAddNotes,
    uploadedFiles, uploadedPaths, storedPictureFiles,
  }: PreparedPaste,
  { pasteAnchor, startPageId, artboardsViewport, cascadeStep }: PastePlacement,
): Promise<{ artboardCount: number; acceptedNotes: CanvasAnnotation[]; noteInputs: { src: CanvasAnnotation; x: number; y: number }[] }> {
  view.notePlacement();
  for (const [path, content] of Object.entries(
    preparedFiles.files,
  )) {
    await getKvClient().set(
      projectFileKey(path),
      content,
    );
    uploadedFiles.push(path);
  }
  const pageId =
      startPageId === ""
        ? (document.readManifest().pages?.[0]?.id ?? "")
        : startPageId;
  const artboards: Artboard[] = designPageContents(
      document.readManifest(),
      pageId,
    ).artboards;
  const boardEntries = pasteableBoards.map(
      (board) => board.entry,
    );
  const { group: pastedGroup, shift: groupShift }: { group: Array<{ dx: number; dy: number; w: number; h: number }>; shift: PastePoint } = normalizeAnnotationPasteOrigin([
      ...boardEntries,
      ...noteClips,
    ]);
  const baseOrigin = pasteAnchor
      ? pastedObjectsOrigin(pastedGroup, pasteAnchor)
      : nextArtboardPlacementPoint(
          noteClips.length > 0
            ? [
                ...artboards,
                ...(
                  designPageContents(
                    document.readManifest(),
                    pageId,
                  ).annotations ?? []
                ).map(annotationVisibleBounds),
              ]
            : artboards,
        );
  const state = {
      x: baseOrigin.x + groupShift.x,
      y: baseOrigin.y + groupShift.y,
    };
  const pasteOrigin = pasteAnchor
      ? avoidPastedObjectCollisions(
          state,
          boardEntries,
          artboards,
          cascadeStep,
        )
      : state;
  const newArtboards: Artboard[] = [];
  for (const {
    path,
    entry: boardEntry,
  } of pasteableBoards) {
    await getKvClient().set(
      projectFileKey(path),
      boardEntry.src,
    );
    uploadedFiles.push(path);
    const boardTitle =
        boardEntry.title ??
        boardEntry.stem.split("/").pop() ??
        boardEntry.stem;
    const isTitleTaken = [...artboards, ...newArtboards].some(
        (artboard) =>
          (artboard.title ??
            artboard.file.replace(/\.dc\.html$/, "")) === boardTitle,
      );
    newArtboards.push({
      file: path,
      x: Math.round(pasteOrigin.x + boardEntry.dx),
      y: Math.round(pasteOrigin.y + boardEntry.dy),
      w: boardEntry.w,
      h: boardEntry.h,
      title: isTitleTaken
        ? duplicateArtboardTitle(boardTitle, [
            ...artboards,
            ...newArtboards,
          ])
        : boardTitle,
      ...artboardAppearanceProperties(boardEntry),
      ...document.pageMetadata(startPageId),
    });
  }
  const newFiles = new Set(
      newArtboards.map((artboard) => artboard.file),
    );
  const allArtboards = [
      ...document.readManifest().artboards.filter(
        (artboard) => !newFiles.has(artboard.file),
      ),
      ...newArtboards,
    ];
  const existingNotes = document.readManifest().annotations ?? [];
  const noteInputs = noteClips.map(
      (noteClip) => {
        const noteBounds = annotationVisibleBounds(noteClip.spec);
        return {
          src: {
            ...noteClip.spec,
            ...document.pageMetadata(startPageId),
          },
          x: pasteOrigin.x + noteClip.dx + (noteClip.spec.x - noteBounds.x),
          y: pasteOrigin.y + noteClip.dy + (noteClip.spec.y - noteBounds.y),
        };
      },
    );
  const newNotes: CanvasAnnotation[] =
      canAddNotes &&
      noteInputs.length > 0 &&
      existingNotes.length + noteInputs.length <=
        maxAnnotations
        ? document.createNotes(noteInputs)
        : [];
  const acceptedNotes: CanvasAnnotation[] =
      newNotes.length > 0 &&
      ClipboardPastePlanningAnnotations(
        {
          ...document.readManifest(),
          artboards: allArtboards,
        },
        newNotes,
      )
        ? newNotes
        : [];
  uploadedFiles.length = 0;
  document.persist({
    artboards: allArtboards,
    ...(acceptedNotes.length > 0
      ? {
          annotations: [...existingNotes, ...acceptedNotes],
        }
      : {}),
  });
  const files = document.store.content().files;
  document.recordHistory(
    {
      kind: "add",
      entries: newArtboards.map(
        (artboard, index) => ({
          file: artboard.file,
          src: pasteableBoards[index].entry.src,
          spec: artboard,
        }),
      ),
      files: [
        ...Object.entries(preparedFiles.files).map(
          ([path, content]) => ({
            path: path,
            src: content,
          }),
        ),
        ...uploadedPaths
          .filter(
            (file) =>
              typeof files[file] == "string" &&
              (acceptedNotes.length > 0 || !storedPictureFiles.includes(file)),
          )
          .map(
            (file) => ({
              path: file,
              src: files[file],
            }),
          ),
      ],
      ...(acceptedNotes.length > 0
        ? {
            anns: acceptedNotes,
            get label() { return uiMessage("canvas.designCanvas.paste"); },
          }
        : {}),
    },
    newFiles,
  );
  if (acceptedNotes.length === 0)
    for (const file of storedPictureFiles)
      await deletePasteFile(file);
  view.pageId() === pageId &&
    view.setSelection(
      acceptedNotes.length > 0
        ? selectionFromBoards({
            files: newFiles,
            notes: new Set(
              acceptedNotes.map(
                (note) => note.id,
              ),
            ),
          })
        : selectionFromArtboards(newFiles),
    );
  newArtboards.length > 0 &&
    frameAnalyticsReporter(
      designAnalyticsEvents.artboardInserted,
    );
  !pasteAnchor &&
    view.pageId() === pageId &&
    !view.isFullscreen() &&
    !view.isHostGesturing() &&
    sameViewport(view.camera.rest(), artboardsViewport) &&
    view.reveal(pastedObjectsBounds(newArtboards));
  return { artboardCount: newArtboards.length, acceptedNotes, noteInputs };
}
