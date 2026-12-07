import { travelCommitTimeoutMs as dragDropLockKind } from "../working-state";
import { minFramelessArtboardDimension as minArtboardSize } from "../../platform/file-content";
import { maxCanvasCoordinate as maxArtboardOffset } from "../../platform/file-content";
import { PlatformFileContentFilesValue } from "../../platform/file-content";
import { projectFileKey } from "../../platform/file-content";
import { maxCanvasItemDimension as maxArtboardSize } from "../../platform/file-content";
import { buildDcDocument } from "../../editor/clipboard/html-placement";
import { canFreezeSinglePaste } from "../../editor/insert/drop-targets";
import { emptyCanvasSelection } from "../../editor/selection/canvas-selection";
import { filterSelectedAnnotations } from "../../editor/selection/canvas-selection";
import { filterSelectedArtboards } from "../../editor/selection/canvas-selection";
import { getKvClient } from "../../platform/file-content";
import { keyboardShortcutLabel } from "../../editor/keyboard/shortcuts";
import { pastedElementGeometry } from "../../editor/insert/drop-targets";
import { pastedRootElementCount } from "../../editor/insert/drop-targets";
import { positionPastedHtml } from "../../editor/clipboard/html-placement";
import { randomSessionToken } from "../working-state";
import { replaceSelectedElements } from "../../editor/selection/canvas-selection";
import { selectionFromArtboards } from "../../editor/selection/canvas-selection";
import { selectionFromBoards } from "../../editor/selection/canvas-selection";
import { selectionFromElements } from "../../editor/selection/canvas-selection";
import { setCanvasElementSelection } from "../../editor/selection/canvas-selection";
import { uiMessage } from "@minedesign/contracts/ui-messages";
import { uniqueArtboardFile } from "../../platform/file-content";
import { uniqueElementArtboardTitle } from "../../platform/file-content";
import { emptyCanvasSelectionFiles } from "./shared";
import type { Artboard } from "../../contracts/canvas";
import type { CanvasAnnotation } from "../../contracts/canvas";
import type { ArtboardHistoryEntry, CanvasAnnotation as ManifestAnnotation, CanvasHistoryOp, CanvasManifest, CanvasArtboard } from "../manifest-history";
import type {
  BoardSelection,
  ElementSelectionEntry,
  CanvasSelection,
  DragArtboardEntry,
  DragBox,
  DragHoverSession,
  DropPlan,
  ElementLandResult,
  ObjectDrop,
  DragPreviewState,
  CommitResult,
  CanvasObjectDropDrag,
  DragStart,
  DragTravel,
  DropPlanLanding,
  ElementDrag,
  ElementDragSource,
  FrameDrag,
  HoverableArtboard,
  InlineHistoryKeeper,
  MoveRecord,
  PieceDrag,
  RecordManifestHistory,
  Ref,
} from "./drag-types";


interface DragTargetAccess {
  getArtboardTitle(file: string): string;
  artboardEntries: Ref<ReadonlyMap<string, DragArtboardEntry>>;
  componentName(file: string): string | null;
}

interface DragTargetDropAccess extends DragTargetAccess {
  activeArtboard: Ref<string | null>;
  playingFile: Ref<string | null>;
  fullscreenActive: Ref<boolean>;
  recordDropTarget(file: string): void;
  pageContents: Ref<{ artboards: HoverableArtboard[] }>;
}

interface PieceDragDependencies {
  target: DragTargetAccess;
  session: {
    dragSessions: Ref<Map<string, number>>;
    editing: Ref<boolean>;
    waitForBoundOperation(key: unknown): Promise<unknown>;
  };
  history: {
    boundRecordMergers: Ref<Map<string, (source: CanvasHistoryOp) => void>>;
    boundSelections: Ref<Map<string, BoardSelection>>;
    boundMoveRecords: Ref<Map<string, (record: MoveRecord) => void>>;
    recordManifestHistory: Ref<RecordManifestHistory>;
    inlineHistory: Ref<InlineHistoryKeeper | null>;
  };
  document: {
    savePageSelection(): { page?: string };
    doc: { content(): { files: Record<string, string> } };
    supportsLoadState: boolean;
    manifest: Ref<CanvasManifest>;
    persistManifest(patch: { artboards: readonly object[] }): void;
    markArtboardDropped(file: string): unknown;
  };
  selection: {
    abandonGesture(): void;
    focusedFile: Ref<string | null>;
    current: Ref<CanvasSelection>;
    setSelection(selection: CanvasSelection): void;
    setShownFrameSelection(file: string, tids: number[] | null): void;
    clearFramePick(): void;
  };
  feedback: {
    clearToast(message: string): void;
    showToast: Ref<(message: string, type?: "error") => void>;
  };
}

interface ElementMoveDependencies {
  target: DragTargetAccess;
  session: {
    commitPieceDrag(elementDrag: ElementDrag): Promise<CommitResult>;
    dragSessions: Ref<Map<string, number>>;
    waitForBoundOperation(key: unknown): Promise<unknown>;
  };
  history: {
    boundSelections: Ref<Map<string, BoardSelection>>;
    inlineHistory: Ref<InlineHistoryKeeper | null>;
  };
  selection: {
    apply(selection: CanvasSelection): void;
    focusedFile: Ref<string | null>;
    current: Ref<CanvasSelection>;
    setShownFrameSelection(file: string, tids: number[] | null): void;
    ignoreClearFromFile: Ref<string | null>;
  };
  feedback: {
    showToast: Ref<(message: string, type?: "error") => void>;
  };
}

interface ObjectDropDependencies {
  target: DragTargetDropAccess;
  session: {
    dropInProgress: Ref<boolean>;
    hoverSession: Ref<DragHoverSession | null>;
    closeHoverTarget(): void;
    pendingSelectionCommands: Ref<number>;
    waitForBoundOperation(key: unknown): Promise<unknown>;
  };
  history: {
    waitForDropHistory(targetFile: string, token: string, kind: string): Promise<void>;
    inlineHistory: Ref<InlineHistoryKeeper | null>;
  };
  document: {
    annotationToHtml(annotation: ManifestAnnotation): string | null;
    dropCanvasObject(elementDrag: CanvasObjectDropDrag): Promise<{ written: string[]; selection: CanvasSelection }>;
    deleteCanvasObjects: Ref<(selection: BoardSelection, token: string) => boolean>;
    manifest: Ref<CanvasManifest>;
  };
  selection: {
    focusedFile: Ref<string | null>;
    current: Ref<CanvasSelection>;
    setSelection(selection: CanvasSelection): void;
    setShownFrameSelection(file: string, tids: number[] | null): void;
  };
  feedback: {
    showToast(message: string, type?: "error"): void;
    showDragToast(message: string): void;
    clearDragToast(message: string): void;
  };
}

interface ElementDropDependencies {
  target: DragTargetDropAccess;
  session: {
    dropInProgress: Ref<boolean>;
    hoverSession: Ref<DragHoverSession | null>;
    pendingSelectionCommands: Ref<number>;
    runSelectionCommand(timeoutMs: number): () => void;
  };
  history: {
    recordManifestHistory: Ref<RecordManifestHistory>;
    inlineHistory: Ref<InlineHistoryKeeper | null>;
  };
  document: {
    savePageSelection(): { page?: string };
    doc: { content(): { files: Record<string, string> } };
    supportsLoadState: boolean;
    manifest: Ref<CanvasManifest>;
    persistManifest(patch: { artboards: readonly object[] }): void;
    markArtboardDropped(file: string): unknown;
    dropCanvasObject(elementDrag: CanvasObjectDropDrag): Promise<{ written: string[]; selection: CanvasSelection }>;
  };
  selection: {
    abandonGesture(): void;
    setSelection(selection: CanvasSelection): void;
    clearFramePick(): void;
  };
  feedback: {
    showToast(message: string, type?: "error"): void;
    showDragToast(message: string): void;
    clearDragToast(message: string): void;
  };
}

interface FrameDragEvent {
  type: "arm" | "disarm" | "exit" | "move" | "finish" | "cancel";
  key: string;
  tids?: number[];
  alt?: boolean;
  ctrl: boolean;
  box: DragBox | null;
  x: number;
  y: number;
}

interface FrameDragDependencies {
  target: {
    focusedFile: Ref<string | null>;
    artboardEntries: Ref<ReadonlyMap<string, DragArtboardEntry>>;
  };
  session: {
    frameDrag: Ref<FrameDrag | null>;
    setStreamDragFile(file: string | null): void;
    dragTimer: Ref<ReturnType<typeof setTimeout> | null>;
    startHoverSession(dragStart: DragStart): void;
    updateHoverTarget(drag: FrameDrag, x: number, y: number, suppress?: boolean): void;
    clearFrameDrag(keepSession?: boolean): void;
    finishDragSession(): void;
    cancelFrameDrag(): void;
    handleElementDrag(drag: FrameDrag, x: number, y: number, alt?: boolean): void;
    draggedArtboard: Ref<DragStart | null>;
    hostGesturing: Ref<boolean>;
  };
  preview: {
    setDragPreview(state: DragPreviewState | null): void;
    describeDragPreview(input: DragStart | FrameDrag, x: number, y: number, alt?: boolean): DragPreviewState;
    prepareDragGhost(drag: DragStart | FrameDrag): void;
  };
  selection: {
    describeSelection(file: string, tids: number[]): { tids: number[]; label: string } | null;
  };
  document: { manifest: CanvasManifest };
  feedback: { showDragToast(message: string): void };
}

interface HostDragDependencies {
  target: {
    focusedFile: Ref<string | null>;
    artboardEntries: Ref<ReadonlyMap<string, DragArtboardEntry>>;
  };
  session: {
    frameDrag: Ref<FrameDrag | null>;
    dragTimer: Ref<ReturnType<typeof setTimeout> | null>;
    updateHoverTarget(drag: FrameDrag, x: number, y: number, suppress?: boolean): void;
    clearFrameDrag(keepSession?: boolean): void;
    finishDragSession(): void;
    cancelFrameDrag(): void;
    handleElementDrag(drag: FrameDrag, x: number, y: number, alt?: boolean): void;
    draggedArtboard: Ref<DragStart | null>;
  };
  preview: {
    setDragPreview(state: DragPreviewState | null): void;
    describeDragPreview(input: DragStart | FrameDrag, x: number, y: number, alt?: boolean): DragPreviewState;
  };
  feedback: { showDragToast(message: string): void };
}

/** 跨画板拖动携带 pieces（元素被拖出到空白画布）时运行：把拖出的元素生成为新画板或画布图形，处理复制/移动、只读与中断，返回写入与被拒结果。 */
export async function commitPieceDragOntoCanvas(
  deps: PieceDragDependencies,
  pieceDrag: PieceDrag,
): Promise<CommitResult> {
      const { token: dragToken, travel: travel } = pieceDrag,
        selectionAtStart = deps.selection.current.current,
        pieces = travel?.pieces ?? [],
        items = [...pieceDrag.unanswered],
        cancelHomeMoves = () => {
          for (let file of pieceDrag.plans.keys()) {
            let entry = deps.target.artboardEntries.current.get(file);
            entry?.moveCancel(dragToken);
            entry?.moveSettle();
          }
        },
        refuseAll = () => (
          cancelHomeMoves(),
          {
            written: [],
            refused: items,
            selection: selectionAtStart,
          }
        ),
        refuseWithMessage = async (message: string): Promise<CommitResult> => {
          let pendingFlush =
              pieceDrag.copy && pieceDrag.canvasMoved
                ? deps.session.waitForBoundOperation(dragToken)
                : Promise.resolve(),
            canvasResult = pieceDrag.canvas();
          for (let traveller of (travel?.travellers ?? []))
            travel?.endHome(traveller.file, false);
          await pendingFlush;
          deps.feedback.showToast.current(
            canvasResult === false
              ? uiMessage("canvas.designCanvas.nothing") +
                  (pieceDrag.copy ? "copied" : "moved") +
                  " \u2014 the drag was interrupted; try it again."
              : message,
          );
          pieceDrag.copy &&
            pieceDrag.canvasMoved &&
            (deps.history.boundSelections.current.has(dragToken)
              ? Promise.resolve()
              : deps.session.waitForBoundOperation(dragToken)
            ).then(() => {
              let entry = deps.history.boundSelections.current.get(dragToken);
              deps.history.boundSelections.current.delete(dragToken);
              entry &&
                (entry.files.size > 0 || entry.notes.size > 0) &&
                deps.selection.setSelection(
                  selectionFromBoards({
                    files: entry.files,
                    notes: entry.notes,
                  }),
                );
            });
          return refuseAll();
        };
      if (!travel || pieces.length === 0)
        return refuseWithMessage(
          uiMessage("canvas.designCanvas.nothing") + (pieceDrag.copy ? "copied" : "moved") + ".",
        );
      cancelHomeMoves();
      let files = deps.document.doc.content().files;
      if (
        Object.keys(files).length + pieces.length >
        PlatformFileContentFilesValue
      )
        return refuseWithMessage(
          (pieceDrag.canvasMoved
            ? uiMessage("canvas.designCanvas.theRest") + (pieceDrag.copy ? "copied" : "moved") + "; "
            : "") +
            uiMessage("canvas.designCanvas.couldnTMakeNewArtboards") +
            String(PlatformFileContentFilesValue) +
            "-file limit; delete something first",
        );
      let state: MoveRecord = {
          moves: [],
          annMoves: [],
        },
        addedBatches: { entries: ArtboardHistoryEntry[]; anns: ManifestAnnotation[] }[] = [],
        resolveAdded: () => void = () => {},
        promise = new Promise<void>((resolve) => {
          resolveAdded = resolve;
        });
      deps.history.boundMoveRecords.current.set(dragToken, (nextMoveRecord) => {
        state = nextMoveRecord;
      });
      deps.history.boundRecordMergers.current.set(dragToken, (source) => {
        source.kind === "add"
          ? addedBatches.push({
              entries: source.entries,
              anns: source.anns ?? [],
            })
          : source.kind === "ann-add" &&
            addedBatches.push({
              entries: [],
              anns: [source.spec],
            });
        resolveAdded();
      });
      let canvasMoveFlush = pieceDrag.canvasMoved
          ? deps.session.waitForBoundOperation(dragToken)
          : Promise.resolve(),
        canvasMoveResult;
      try {
        canvasMoveResult = pieceDrag.canvas();
      } finally {
        deps.history.boundMoveRecords.current.delete(dragToken);
      }
      travel.copy &&
        pieceDrag.canvasMoved &&
        (await Promise.race([
          promise,
          canvasMoveFlush,
          new Promise((resolve) => setTimeout(resolve, 2e3)),
        ]));
      deps.history.boundRecordMergers.current.delete(dragToken);
      deps.history.boundSelections.current.delete(dragToken);
      let addedRecords = {
        entries: addedBatches.flatMap(
          (batch) => batch.entries,
        ),
        anns: addedBatches.flatMap((batch) => batch.anns),
      };
      if (pieceDrag.canvasMoved && canvasMoveResult === false) {
        for (let traveller of travel.travellers)
          travel.endHome(traveller.file, false);
        deps.feedback.showToast.current(
          uiMessage("canvas.designCanvas.nothing") +
            (travel.copy ? "copied" : "moved") +
            " \u2014 the drag was interrupted; try it again.",
        );
        return refuseAll();
      }
      let recordHistory = () => {
        (state.moves.length > 0 || state.annMoves.length > 0) &&
          deps.history.recordManifestHistory.current(
            {
              kind: "move",
              moves: state.moves,
              ...(state.annMoves.length > 0
                ? {
                    anns: state.annMoves,
                  }
                : {}),
            },
            new Set(),
            undefined,
            dragToken,
          );
        (addedRecords.entries.length > 0 || addedRecords.anns.length > 0) &&
          deps.history.recordManifestHistory.current(
            {
              kind: "add",
              entries: addedRecords.entries,
              ...(addedRecords.anns.length > 0
                ? {
                    anns: addedRecords.anns,
                  }
                : {}),
            },
            new Set(
              addedRecords.entries.map((addedEntry) => addedEntry.file),
            ),
            undefined,
            dragToken,
          );
      };
      if (
        Object.keys(deps.document.doc.content().files).length + pieces.length >
        PlatformFileContentFilesValue
      ) {
        recordHistory();
        for (let traveller of travel.travellers)
          travel.endHome(traveller.file, false);
        deps.feedback.showToast.current(
          (pieceDrag.canvasMoved
            ? uiMessage("canvas.designCanvas.theRest") + (travel.copy ? "copied" : "moved") + "; "
            : "") +
            uiMessage("canvas.designCanvas.couldnTMakeNewArtboards") +
            String(PlatformFileContentFilesValue) +
            "-file limit; delete something first",
        );
        return refuseAll();
      }
      let newPieces: { file: string; src: string; spec: CanvasArtboard; home: string; tid: number }[] = [],
        entries = new Map<string, number[]>(),
        draftDocument: { files: Record<string, string>; artboards: CanvasArtboard[] } = {
          files: {
            ...deps.document.doc.content().files,
            ...Object.fromEntries(
              addedRecords.entries.map(
                (addedEntry) => [addedEntry.file, addedEntry.src],
              ),
            ),
          },
          artboards: [
            ...deps.document.manifest.current.artboards,
            ...addedRecords.entries.map((addedEntry) => addedEntry.spec),
          ],
        };
      try {
        for (let piece of pieces) {
          let entry = deps.target.artboardEntries.current.get(piece.file);
          if (!entry || (await entry.travellerHtml(piece.tid)) === null)
            continue;
          let serialized = entry.serializeSelection([piece.tid], {
            lift: {
              ew: piece.box.w,
              ox: 0,
              oy: 0,
            },
          });
          if (!serialized) continue;
          await entry.flushPending();
          let homeSource =
              (await getKvClient().get(
                projectFileKey(piece.file),
              )) ??
              files[piece.file] ??
              "",
            newFile = uniqueArtboardFile(
              draftDocument.files,
              "Piece",
              deps.document.supportsLoadState,
            ),
            newDocument = buildDcDocument(
              serialized,
              typeof homeSource == "string" ? homeSource : "",
            ),
            description = entry.describeTids([piece.tid])[0],
            title = description
              ? description.tag.charAt(0).toUpperCase() + description.tag.slice(1)
              : "Piece",
            newSpec: CanvasArtboard = {
              file: newFile,
              x: Math.max(
                -maxArtboardOffset,
                Math.min(
                  maxArtboardOffset,
                  Math.round(piece.box.x),
                ),
              ),
              y: Math.max(
                -maxArtboardOffset,
                Math.min(
                  maxArtboardOffset,
                  Math.round(piece.box.y),
                ),
              ),
              w: Math.min(
                maxArtboardSize,
                Math.max(
                  minArtboardSize,
                  piece.box.w,
                ),
              ),
              h: Math.min(
                maxArtboardSize,
                Math.max(
                  minArtboardSize,
                  piece.box.h,
                ),
              ),
              title: uniqueElementArtboardTitle(
                title,
                draftDocument.artboards,
              ),
              frameless: true,
              ...deps.document.savePageSelection(),
            };
          draftDocument.files[newFile] = newDocument;
          draftDocument.artboards.push(newSpec);
          newPieces.push({
            file: newFile,
            src: newDocument,
            spec: newSpec,
            home: piece.file,
            tid: piece.tid,
          });
          entries.set(piece.file, [
            ...(entries.get(piece.file) ?? []),
            piece.tid,
          ]);
        }
      } catch (error) {
        recordHistory();
        for (let traveller of travel.travellers)
          travel.endHome(traveller.file, false);
        console.error("set pieces:", error);
        deps.feedback.showToast.current(
          pieceDrag.canvasMoved
            ? uiMessage("canvas.designCanvas.theRest") +
                (travel.copy ? "copied" : "moved") +
                "; the elements could not be lifted and stayed."
            : uiMessage("canvas.designCanvas.nothing") +
                (travel.copy ? "copied" : "moved") +
                " \u2014 the elements could not be lifted.",
        );
        return refuseAll();
      }
      if (newPieces.length === 0) {
        recordHistory();
        for (let traveller of travel.travellers)
          travel.endHome(traveller.file, false);
        deps.feedback.showToast.current(
          (pieceDrag.canvasMoved
            ? uiMessage("canvas.designCanvas.theRest") +
              (travel.copy ? "copied" : "moved") +
              "; the elements stayed \u2014 "
            : uiMessage("canvas.designCanvas.nothing") +
              (travel.copy ? "copied" : "moved") +
              " \u2014 ") +
            "repeated, nested or locked elements stay with their artboard.",
        );
        return refuseAll();
      }
      if (!deps.session.editing.current) {
        recordHistory();
        for (let traveller of travel.travellers)
          travel.endHome(traveller.file, false);
        deps.feedback.showToast.current(
          (pieceDrag.canvasMoved
            ? uiMessage("canvas.designCanvas.theRest") +
              (travel.copy ? "copied" : "moved") +
              "; the elements stayed \u2014 "
            : uiMessage("canvas.designCanvas.nothing") +
              (travel.copy ? "copied" : "moved") +
              " \u2014 ") + uiMessage("canvas.designCanvas.theCanvasIsReadOnly"),
        );
        return refuseAll();
      }
      let addedEntries = [
        ...newPieces.map(
          ({ file: file, src: src, spec: spec }) => ({
            file: file,
            src: src,
            spec: spec,
          }),
        ),
        ...addedRecords.entries,
      ];
      deps.history.recordManifestHistory.current(
        {
          kind: "add",
          entries: addedEntries,
          ...(addedRecords.anns.length > 0
            ? {
                anns: addedRecords.anns,
              }
            : {}),
          ...(state.moves.length > 0
            ? {
                moves: state.moves,
              }
            : {}),
          ...(state.annMoves.length > 0
            ? {
                annMoves: state.annMoves,
              }
            : {}),
        },
        new Set(addedEntries.map((addedEntry) => addedEntry.file)),
        undefined,
        dragToken,
      );
      try {
        for (let createdPiece of newPieces) {
          await getKvClient().set(
            projectFileKey(createdPiece.file),
            createdPiece.src,
          );
          deps.document.markArtboardDropped(createdPiece.file);
        }
      } catch (error) {
        for (let traveller of travel.travellers)
          travel.endHome(traveller.file, false);
        console.error("set pieces:", error);
        deps.feedback.showToast.current(
          uiMessage("canvas.designCanvas.couldnTFinishTheDrop") +
            keyboardShortcutLabel("Z") +
            " takes back what was made.",
        );
        return refuseAll();
      }
      deps.document.persistManifest({
        artboards: [
          ...deps.document.manifest.current.artboards.filter(
            (artboard) =>
              !newPieces.some(
                (createdPiece) => createdPiece.file === artboard.file,
              ),
          ),
          ...newPieces.map((createdPiece) => createdPiece.spec),
        ],
      });
      let sourceFiles = [...entries.keys()];
      cancelHomeMoves();
      let historyGroup = travel.copy
          ? undefined
          : deps.history.inlineHistory.current?.group(sourceFiles, {
              bound: dragToken,
              atomic: true,
            }),
        refusedFiles = [...items],
        writtenFiles: string[] = [],
        keptTidsByFile = new Map<string, number[]>();
      await Promise.all(
        sourceFiles.map(async (file: string): Promise<void> => {
          if (travel.copy) {
            travel.endHome(file, false);
            return;
          }
          let entry = deps.target.artboardEntries.current.get(file),
            movedTids = entries.get(file) ?? [],
            remainingTids = (
              selectionAtStart.elements.get(file)?.tids ?? []
            ).filter(
              (tid: number) => !movedTids.includes(tid),
            ),
            removeResult = entry
              ? await entry
                  .removeTravelled(movedTids, remainingTids)
                  .catch(() => "failed")
              : "failed";
          historyGroup?.settled(file);
          typeof removeResult == "string"
            ? refusedFiles.push(file)
            : (writtenFiles.push(file), keptTidsByFile.set(file, removeResult.kept));
          travel.endHome(file, typeof removeResult != "string");
        }),
      );
      historyGroup?.end();
      for (let traveller of travel.travellers)
        sourceFiles.includes(traveller.file) ||
          travel.endHome(traveller.file, false);
      for (let writtenFile of writtenFiles)
        deps.session.dragSessions.current.set(writtenFile, Date.now());
      let bothPlacesFiles = sourceFiles.filter(
          (file: string) => refusedFiles.includes(file),
        ),
        staysByFile = new Map<string, number[]>();
      for (let piece of pieces)
        newPieces.some(
          (createdPiece) =>
            createdPiece.home === piece.file && createdPiece.tid === piece.tid,
        ) ||
          staysByFile.set(piece.file, [
            ...(staysByFile.get(piece.file) ?? []),
            piece.tid,
          ]);
      let joinNames = (names: string[]) =>
        names.length === 1
          ? names[0]
          : names.slice(0, -1).join(", ") +
            " and " +
            names[names.length - 1];
      if (bothPlacesFiles.length > 0) {
        let artboardNames = bothPlacesFiles.map(deps.target.getArtboardTitle);
        deps.feedback.showToast.current(
          uiMessage("canvas.designCanvas.movedOntoTheCanvasBut") +
            joinNames(artboardNames) +
            " kept what was dragged, so it is now in both places. Check " +
            (artboardNames.length === 1 ? uiMessage("canvas.designCanvas.thatArtboard") : uiMessage("canvas.designCanvas.thoseArtboards")) +
            ".",
        );
      } else
        staysByFile.size > 0
          ? deps.feedback.clearToast(
              (travel.copy ? "Copied" : "Moved") +
                " " +
                String(newPieces.length) +
                (newPieces.length === 1 ? " element" : " elements") +
                " onto the canvas. The rest stayed in " +
                joinNames([...staysByFile.keys()].map(deps.target.getArtboardTitle)) +
                " \u2014 repeated, nested or locked elements stay with their artboard.",
            )
          : deps.feedback.clearToast(
              (travel.copy ? "Copied" : "Moved") +
                (newPieces.length === 1
                  ? ""
                  : " " + String(newPieces.length) + " elements") +
                " onto the canvas",
            );
      deps.selection.abandonGesture();
      let nextElements = new Map<string, ElementSelectionEntry>();
      if (!travel.copy) {
        for (let [file, elements] of selectionAtStart.elements)
          sourceFiles.includes(file) || nextElements.set(file, elements);
        for (let file of sourceFiles) {
          let entry = selectionAtStart.elements.get(file);
          if (!entry) continue;
          let keptTids = writtenFiles.includes(file)
            ? (keptTidsByFile.get(file) ?? [])
            : null;
          keptTids === null
            ? nextElements.set(file, entry)
            : keptTids.length > 0 &&
              nextElements.set(file, {
                ...entry,
                tids: keptTids,
                rect: null,
                count: keptTids.length,
              });
        }
      }
      let focusedFile = deps.selection.focusedFile.current;
      (focusedFile == null ||
        nextElements.get(focusedFile) !== selectionAtStart.elements.get(focusedFile)) &&
        deps.selection.clearFramePick();
      let nextSelection = replaceSelectedElements(
        selectionFromArtboards(
          new Set(newPieces.map((createdPiece) => createdPiece.file)),
        ),
        nextElements,
        null,
      );
      deps.selection.setSelection(nextSelection);
      for (let file of [
        ...new Set([
          ...sourceFiles,
          ...items,
          ...travel.travellers.map(
            (traveller) => traveller.file,
          ),
        ]),
      ])
        deps.target.artboardEntries.current.get(file)?.moveSettle();
      window.setTimeout(() => {
        for (let file of new Set([
          ...writtenFiles,
          ...nextElements.keys(),
        ])) {
          let tids = nextElements.get(file)?.tids ?? null;
          file === deps.selection.focusedFile.current
            ? deps.selection.setShownFrameSelection(file, tids)
            : deps.target.artboardEntries.current
                .get(file)
                ?.setShownSelection(
                  tids,
                  tids ? deps.target.componentName(file) : null,
                );
        }
      }, 80);
      let unmovedFiles = items.filter(
        (file: string) =>
          !sourceFiles.includes(file) && selectionAtStart.elements.has(file),
      );
      unmovedFiles.length > 0 &&
        bothPlacesFiles.length === 0 &&
        staysByFile.size === 0 &&
        deps.feedback.showToast.current(
          uiMessage("canvas.designCanvas.nothingMovedInside") +
            joinNames(unmovedFiles.map(deps.target.getArtboardTitle)) +
            "; the rest " +
            (travel.copy ? "copied" : "moved") +
            ".",
        );
      return {
        written: writtenFiles,
        refused: refusedFiles,
        selection: nextSelection,
      };
    }

/** 元素拖动松手后的提交：把元素移动或复制到目标画板（landTravellers/moveElements），失败时回滚并合并历史，返回写入与被拒结果；含 pieces 时转交 commitPieceDragOntoCanvas。 */
export async function commitElementMoveAcrossArtboards(
  deps: ElementMoveDependencies,
  elementDrag: ElementDrag,
): Promise<CommitResult> {
      let {
        token: dragToken,
        plans: plans,
        unanswered: unansweredFiles,
        travel: travel,
      } = elementDrag;
      if (travel?.pieces) return deps.session.commitPieceDrag(elementDrag);
      elementDrag.canvas();
      let items = [...plans.keys()],
        selectionAtStart = deps.selection.current.current,
        focusedFile = deps.selection.focusedFile.current,
        refusedFiles = [...unansweredFiles],
        entries = new Map<string, ElementSelectionEntry>(selectionAtStart.elements),
        writtenFiles: string[] = [],
        primary = selectionAtStart.primary,
        revertedFiles: string[] = [];
      if (travel) {
        let target = travel.target,
          canvasSourceFiles = travel.travellers
            .filter((traveller) => !traveller.external)
            .map((traveller) => traveller.file),
          otherFiles = items.filter(
            (file: string) =>
              file !== target && !canvasSourceFiles.includes(file),
          ),
          landingItems: { file: string; tid: number; html: string; landing: DropPlanLanding }[] = [],
          leftoverTidsByFile = new Map<string, number[]>();
        for (let traveller of travel.travellers) {
          let entry = deps.target.artboardEntries.current.get(traveller.file),
            leftoverTids = [];
          for (let member of traveller.members) {
            let landing = travel.plan.landing.find(
                (candidate) => candidate.tid === member.index,
              ),
              memberHtml = landing
                ? (member.html ??
                  (entry
                    ? await entry
                        .travellerHtml(member.tid)
                        .catch(() => null)
                    : null))
                : null;
            landing && memberHtml
              ? landingItems.push({
                  file: traveller.file,
                  tid: member.tid,
                  html: memberHtml,
                  landing: landing,
                })
              : leftoverTids.push(member.tid);
          }
          leftoverTidsByFile.set(traveller.file, leftoverTids);
        }
        let isCopy = travel.copy === true,
          involvedFiles = isCopy
            ? [target, ...otherFiles]
            : [...new Set([target, ...canvasSourceFiles, ...otherFiles])],
          historyGroup = deps.history.inlineHistory.current?.group(
            involvedFiles,
            isCopy
              ? {
                  bound: dragToken,
                }
              : {
                  bound: dragToken,
                  atomic: true,
                  holder: target,
                  waiting: canvasSourceFiles.filter(
                    (file: string) => file !== target,
                  ),
                },
          );
        try {
          focusedFile != null &&
            involvedFiles.includes(focusedFile) &&
            (deps.selection.ignoreClearFromFile.current = focusedFile);
          let entry = deps.target.artboardEntries.current.get(target),
            targetOwnTids =
              isCopy && canvasSourceFiles.includes(target)
                ? []
                : (selectionAtStart.elements.get(target)?.tids ?? []),
            landResult = await (
              entry?.landTravellers(
                landingItems.map(
                  ({ html: html, landing: landing }) => ({
                    key: landing.tid,
                    html: html,
                    landing: landing,
                  }),
                ),
                plans.get(target) ?? [],
                targetOwnTids,
              ) ?? Promise.resolve("failed")
            ).catch(() => "failed");
          historyGroup?.settled(target);
          let landedTidsByFile = new Map<string, number[]>(),
            targetNewTids: number[] = [],
            landedFiles: string[] = [],
            revertLandings = async (): Promise<boolean> => {
              for (let landedFile of [...landedFiles].reverse()) {
                let frameEntry = deps.target.artboardEntries.current.get(landedFile),
                  discardHistory = frameEntry
                    ? (historyGroup?.discard(landedFile) ?? null)
                    : null;
                if (!frameEntry || !discardHistory) return false;
                if (
                  !(await frameEntry
                    .applyHistory(deps.target.componentName(landedFile), "undo")
                    .catch(() => false))
                ) {
                  discardHistory();
                  return false;
                }
                frameEntry.dropRedo();
                landedFiles.pop();
                revertedFiles.push(landedFile);
                writtenFiles = writtenFiles.filter(
                  (writtenFile?) => writtenFile !== landedFile,
                );
                let previousEntry = selectionAtStart.elements.get(landedFile);
                previousEntry
                  ? entries.set(landedFile, previousEntry)
                  : entries.delete(landedFile);
              }
              return true;
            };
          if (landResult === "failed") {
            refusedFiles.push(target);
            target === focusedFile &&
              deps.selection.ignoreClearFromFile.current === focusedFile &&
              (deps.selection.ignoreClearFromFile.current = null);
            for (let traveller of travel.travellers)
              leftoverTidsByFile.set(
                traveller.file,
                traveller.members.map(
                  (member) => member.tid,
                ),
              );
          } else {
            const landed = landResult as ElementLandResult;
            for (let landingItem of landingItems) {
              let landedTids = landed.landed.get(landingItem.landing.tid);
              if (!landedTids || landedTids.length === 0) {
                leftoverTidsByFile.get(landingItem.file)?.push(landingItem.tid);
                continue;
              }
              let fileLandedTids = landedTidsByFile.get(landingItem.file) ?? [];
              fileLandedTids.push(landingItem.tid);
              landedTidsByFile.set(landingItem.file, fileLandedTids);
              targetNewTids.push(...landedTids);
            }
            let stayers = landed.stayers;
            stayers && typeof stayers == "object"
              ? targetNewTids.push(...stayers.newTids)
              : (stayers === "refused" && refusedFiles.push(target),
                targetNewTids.push(...(landed.stayersOwn ?? targetOwnTids)));
            (targetNewTids.length > 0 || landedTidsByFile.size > 0) && writtenFiles.push(target);
            if (landedTidsByFile.size > 0) {
              let targetIndex = refusedFiles.indexOf(target);
              targetIndex >= 0 && refusedFiles.splice(targetIndex, 1);
            }
            landedTidsByFile.size > 0 && landedFiles.push(target);
          }
          let moveResults = await Promise.all(
            otherFiles.map(
              (file: string) =>
                (
                  deps.target.artboardEntries.current
                    .get(file)
                    ?.moveElements(plans.get(file) ?? []) ??
                  Promise.resolve("failed")
                )
                  .catch(() => "failed")
                  .finally(() => historyGroup?.settled(file)),
            ),
          );
          otherFiles.forEach((file: string, fileIndex: number) => {
            let moveResult = moveResults[fileIndex],
              previousEntry = selectionAtStart.elements.get(file);
            if (typeof moveResult == "string" || !previousEntry) {
              (moveResult === "refused" || moveResult === "failed") &&
                refusedFiles.push(file);
              file === focusedFile &&
                deps.selection.ignoreClearFromFile.current === focusedFile &&
                (deps.selection.ignoreClearFromFile.current = null);
              return;
            }
            entries.set(file, {
              ...previousEntry,
              tids: moveResult.newTids,
              rect: null,
              count: moveResult.newTids.length,
            });
            writtenFiles.push(file);
          });
          let fileLabel = deps.target.getArtboardTitle,
            joinNames = (names: string[]) =>
              names.length <= 1
                ? (names[0] ?? "")
                : names.slice(0, -1).join(", ") +
                  " and " +
                  names[names.length - 1],
            partialFiles = [],
            noLandingFiles = [],
            revertState = null;
          for (let traveller of travel.travellers) {
            if (traveller.external) continue;
            if (isCopy) {
              travel.endHome(traveller.file, false);
              traveller.file !== target &&
                (landedTidsByFile.get(traveller.file)?.length ?? 0) > 0 &&
                entries.delete(traveller.file);
              continue;
            }
            let frameEntry = deps.target.artboardEntries.current.get(traveller.file),
              landedTids = landedTidsByFile.get(traveller.file) ?? [],
              remainingTids = (
                selectionAtStart.elements.get(traveller.file)?.tids ?? []
              ).filter(
                (tid: number) => !landedTids.includes(tid),
              ),
              keptTids = remainingTids,
              didRemove = false;
            if (revertState != null) {
              keptTids = selectionAtStart.elements.get(traveller.file)?.tids ?? [];
              revertState.how === "partial" &&
                landedTids.length > 0 &&
                partialFiles.push(traveller.file);
            } else if (landedTids.length > 0) {
              historyGroup?.admit(traveller.file);
              let removeResult = frameEntry
                ? await frameEntry
                    .removeTravelled(landedTids, remainingTids)
                    .catch(() => "failed")
                : "failed";
              typeof removeResult == "string"
                ? (historyGroup?.settled(traveller.file),
                  (keptTids =
                    selectionAtStart.elements.get(traveller.file)?.tids ?? []),
                  (revertState = {
                    at: traveller.file,
                    how: (await revertLandings()) ? "reverted" : "partial",
                  }),
                  revertState.how === "partial" &&
                    partialFiles.push(...revertedFiles, traveller.file))
                : ((keptTids = removeResult.kept),
                  (didRemove = true),
                  writtenFiles.push(traveller.file),
                  landedFiles.push(traveller.file));
            } else noLandingFiles.push(traveller.file);
            traveller.file === focusedFile &&
              !didRemove &&
              deps.selection.ignoreClearFromFile.current === focusedFile &&
              (deps.selection.ignoreClearFromFile.current = null);
            historyGroup?.settled(traveller.file);
            travel.endHome(traveller.file, didRemove);
            let previousEntry = selectionAtStart.elements.get(traveller.file);
            keptTids.length === 0
              ? entries.delete(traveller.file)
              : previousEntry &&
                entries.set(traveller.file, {
                  ...previousEntry,
                  tids: keptTids,
                  rect: null,
                  count: keptTids.length,
                });
          }
          let partlyStayedFiles = canvasSourceFiles.filter(
              (file: string) =>
                !noLandingFiles.includes(file) &&
                (leftoverTidsByFile.get(file)?.length ?? 0) > 0,
            ),
            verb = isCopy ? "copy" : "move";
          revertState?.how === "reverted"
            ? deps.feedback.showToast.current(
                uiMessage("canvas.designCanvas.couldnT") +
                  verb +
                  " to " +
                  fileLabel(target) +
                  ". " +
                  fileLabel(revertState.at) +
                  " kept what was dragged, so the copies in " +
                  fileLabel(target) +
                  " were removed.",
              )
            : partialFiles.length > 0
              ? deps.feedback.showToast.current(
                  uiMessage("canvas.designCanvas.theMoveLandedIn") +
                    fileLabel(target) +
                    " but could not leave " +
                    joinNames(partialFiles.map(fileLabel)) +
                    (partialFiles.length > 1
                      ? ". Check those artboards."
                      : ". Check both artboards."),
                )
              : noLandingFiles.length > 0 && landResult !== "failed"
                ? deps.feedback.showToast.current(
                    uiMessage("canvas.designCanvas.nowhereToLandIn") +
                      fileLabel(target) +
                      " for " +
                      joinNames(noLandingFiles.map(fileLabel)) +
                      "'s selection; " +
                      (isCopy ? uiMessage("canvas.designCanvas.nothingOfItWasCopied") : uiMessage("canvas.designCanvas.itStayed")),
                  )
                : partlyStayedFiles.length > 0 &&
                  deps.feedback.showToast.current(
                    uiMessage("canvas.designCanvas.partOf") +
                      joinNames(partlyStayedFiles.map(fileLabel)) +
                      "'s selection could not land in " +
                      fileLabel(target) +
                      (isCopy
                        ? "; that part was not copied."
                        : "; that part stayed where it was."),
                  );
          partialFiles = [];
          if (targetNewTids.length > 0 && revertState?.how !== "reverted") {
            let targetEntry = selectionAtStart.elements.get(target);
            entries.set(
              target,
              targetEntry
                ? {
                    ...targetEntry,
                    tids: targetNewTids,
                    rect: null,
                    count: targetNewTids.length,
                  }
                : {
                    name: deps.target.componentName(target),
                    tids: targetNewTids,
                    rect: null,
                    count: targetNewTids.length,
                  },
            );
            primary = target;
          }
          if (revertState?.how !== "reverted")
            for (let file of [target, ...canvasSourceFiles])
              deps.session.dragSessions.current.set(file, Date.now());
        } finally {
          historyGroup?.end();
        }
      } else {
        let historyGroup =
          items.length > 0
            ? deps.history.inlineHistory.current?.group(items, {
                bound: dragToken,
              })
            : undefined;
        focusedFile != null &&
          items.includes(focusedFile) &&
          (deps.selection.ignoreClearFromFile.current = focusedFile);
        let moveResults = await Promise.all(
          items.map(
            (file: string) =>
              (
                deps.target.artboardEntries.current
                  .get(file)
                  ?.moveElements(plans.get(file) ?? []) ??
                Promise.resolve("failed")
              )
                .catch(() => "failed")
                .finally(() => historyGroup?.settled(file)),
          ),
        );
        historyGroup?.end();
        items.forEach((file: string, fileIndex: number) => {
          let moveResult = moveResults[fileIndex],
            entry = selectionAtStart.elements.get(file);
          if (typeof moveResult == "string" || !entry) {
            (moveResult === "refused" || moveResult === "failed") &&
              refusedFiles.push(file);
            file === focusedFile &&
              deps.selection.ignoreClearFromFile.current === focusedFile &&
              (deps.selection.ignoreClearFromFile.current = null);
            return;
          }
          entries.set(file, {
            ...entry,
            tids: moveResult.newTids,
            rect: null,
            count: moveResult.newTids.length,
          });
        });
        writtenFiles = items.filter(
          (file: string, fileIndex: number) =>
            typeof moveResults[fileIndex] != "string",
        );
      }
      elementDrag.canvasDropped &&
        deps.feedback.showToast.current(
          uiMessage("canvas.designCanvas.theArtboardsAndNotesIn") +
            (elementDrag.copy ? "copy" : "move") +
            " \u2014 the drag was interrupted; try it again.",
        );
      let baseSelection = selectionAtStart;
      if (elementDrag.copy && elementDrag.canvasMoved && !elementDrag.canvasDropped) {
        deps.history.boundSelections.current.has(dragToken) || (await deps.session.waitForBoundOperation(dragToken));
        let entry = deps.history.boundSelections.current.get(dragToken);
        deps.history.boundSelections.current.delete(dragToken);
        baseSelection = entry
          ? selectionFromBoards({
              files: entry.files,
              notes: entry.notes,
            })
          : selectionFromBoards({
              files: emptyCanvasSelectionFiles,
              notes: emptyCanvasSelectionFiles,
            });
      } else
        elementDrag.copy &&
          (baseSelection = selectionFromBoards({
            files: emptyCanvasSelectionFiles,
            notes: emptyCanvasSelectionFiles,
          }));
      let nextSelection = replaceSelectedElements(
        baseSelection,
        entries,
        primary,
      );
      deps.selection.apply(nextSelection);
      let finalSelection = nextSelection,
        touchedFiles = [
          ...new Set([
            ...items,
            ...(travel
              ? [
                  travel.target,
                  ...travel.travellers.map(
                    (traveller) => traveller.file,
                  ),
                ]
              : []),
          ]),
        ];
      for (let file of touchedFiles)
        !writtenFiles.includes(file) &&
          !revertedFiles.includes(file) &&
          deps.target.artboardEntries.current.get(file)?.moveSettle();
      for (let file of unansweredFiles)
        deps.target.artboardEntries.current.get(file)?.moveSettle();
      window.setTimeout(() => {
        for (let file of [
          ...new Set([...writtenFiles, ...revertedFiles]),
        ]) {
          let tids =
            deps.selection.current.current.elements.get(file)?.tids ?? null;
          file === deps.selection.focusedFile.current
            ? deps.selection.setShownFrameSelection(file, tids)
            : deps.target.artboardEntries.current
                .get(file)
                ?.setShownSelection(
                  tids,
                  tids ? deps.target.componentName(file) : null,
                );
          deps.target.artboardEntries.current.get(file)?.moveSettle();
        }
      }, 80);
      if (refusedFiles.length > 0) {
        let refusedLabels = refusedFiles.map(deps.target.getArtboardTitle),
          refusedText =
            refusedLabels.length === 1
              ? refusedLabels[0]
              : refusedLabels.slice(0, -1).join(", ") +
                " and " +
                refusedLabels[refusedLabels.length - 1],
          nothingMoved = writtenFiles.length === 0;
        deps.feedback.showToast.current(
          nothingMoved && !elementDrag.canvasMoved
            ? uiMessage("canvas.designCanvas.nothingMoved")
            : nothingMoved
              ? uiMessage("canvas.designCanvas.theRestMovedNothingMoved") + refusedText + "."
              : uiMessage("canvas.designCanvas.nothingMovedInside") + refusedText + "; the rest moved.",
        );
      }
      return {
        written: writtenFiles,
        refused: refusedFiles,
        selection: finalSelection,
      };
    }

/** 画布对象在某画板上松手时运行（onDropObjectInto）：把说明、图片或无框画板内容作为元素插入目标画板，处理超时、只读与失败提示。 */
export function dropCanvasObjectIntoArtboard(
  deps: ObjectDropDependencies,
  objectDrop: ObjectDrop,
): boolean {
        let {
          target: targetFile,
          point: dropPoint,
          at: objectBox,
          ctrl: isKeepMode,
        } = objectDrop;
        if (deps.target.fullscreenActive.current || targetFile === deps.target.playingFile.current) return false;
        let targetArtboard = deps.target.pageContents.current.artboards.find(
            (candidate) => candidate.file === targetFile,
          ),
          entry = deps.target.artboardEntries.current.get(targetFile);
        if (
          !targetArtboard ||
          targetArtboard.frameless ||
          !entry ||
          deps.session.dropInProgress.current ||
          deps.session.pendingSelectionCommands.current > 0
        )
          return false;
        let loadMarkup: () => Promise<string | null> | string | null,
          movedSelection: BoardSelection,
          objectKind: string;
        if ("note" in objectDrop.object) {
          const noteId = objectDrop.object.note;
          let note = (deps.document.manifest.current.annotations ?? []).find(
            (annotation: ManifestAnnotation) => annotation.id === noteId,
          );
          if (!note) return false;
          let noteMarkup = deps.document.annotationToHtml(note);
          if (!noteMarkup) return false;
          loadMarkup = async (): Promise<string> => noteMarkup;
          movedSelection = {
            files: new Set(),
            notes: new Set([note.id]),
          };
          objectKind = note.kind === "image" ? "image" : "note";
        } else {
          let file = objectDrop.object.file,
            pieceEntry = deps.target.artboardEntries.current.get(file);
          if (
            !pieceEntry ||
            !deps.document.manifest.current.artboards.find(
              (candidate) => candidate.file === file,
            )?.frameless
          )
            return false;
          loadMarkup = () => pieceEntry.pieceContent();
          movedSelection = {
            files: new Set([file]),
            notes: new Set(),
          };
          objectKind = "piece";
        }
        let hoverSession =
            deps.session.hoverSession.current?.gestureKey === objectDrop.key
              ? deps.session.hoverSession.current
              : null,
          isHoverTarget =
            !!hoverSession?.target && hoverSession.target.file === targetFile;
        hoverSession && !isHoverTarget && deps.session.closeHoverTarget();
        deps.session.hoverSession.current = null;
        deps.session.dropInProgress.current = true;
        (async (): Promise<void> => {
          try {
            let objectHtml =
                (hoverSession?.html ?? null) || (await loadMarkup()),
              rootCount = objectHtml
                ? pastedRootElementCount(objectHtml)
                : 0;
            if (!objectHtml || rootCount !== 1) {
              isHoverTarget &&
                hoverSession?.target &&
                hoverSession.target.opened.then(
                  () => entry.moveHost(hoverSession.token, "close"),
                );
              deps.feedback.showDragToast(
                objectHtml
                  ? uiMessage("canvas.designCanvas.nothingMovedThisPieceHolds") +
                      String(rootCount) +
                      " elements; a piece with one element can join an artboard."
                  : uiMessage("canvas.designCanvas.nothingMovedThis") +
                      objectKind +
                      " has nothing that can go into an artboard.",
              );
              return;
            }
            let localX = dropPoint.x - targetArtboard.x,
              localY = dropPoint.y - targetArtboard.y,
              state = {
                ew: objectBox.w,
                eh: objectBox.h,
                ox: 0,
                oy: 0,
                gx: dropPoint.x - objectBox.x,
                gy: dropPoint.y - objectBox.y,
              },
              dragToken =
                isHoverTarget && hoverSession
                  ? hoverSession.token
                  : randomSessionToken(),
              didLand = false,
              didCommitViaPlan = false,
              planSelection = null,
              geometry = pastedElementGeometry(
                objectHtml,
                state,
              );
            if (
              geometry &&
              canFreezeSinglePaste(
                false,
                [0],
                objectHtml,
                false,
              ) &&
              canFreezeSinglePaste(
                false,
                [0],
                objectHtml,
                await entry.isFreeCanvas(objectHtml),
              )
            ) {
              let deadline = Date.now() + 1500,
                timedOutMarker = Symbol(uiMessage("canvas.designCanvas.timedOut")),
                withDeadline = (task: Promise<unknown>): Promise<unknown> => {
                  let index = 0,
                    promise = new Promise(
                      (resolve) => {
                        index = window.setTimeout(
                          () => resolve(timedOutMarker),
                          Math.max(0, deadline - Date.now()),
                        );
                      },
                    );
                  return Promise.race([
                    task.catch(() => timedOutMarker),
                    promise,
                  ]).finally(
                    () => window.clearTimeout(index),
                  );
                };
              try {
                let openResult = await withDeadline(
                    isHoverTarget && hoverSession?.target
                      ? hoverSession.target.opened
                      : (
                          hoverSession?.closing.get(targetFile) ?? Promise.resolve()
                        ).then(
                          () => entry.moveHost(dragToken, "open"),
                        ),
                  ),
                  dropPlan =
                    openResult === true
                      ? await withDeadline(
                          entry.dropPlanAt(
                            dragToken,
                            {
                              x: localX,
                              y: localY,
                            },
                            [geometry],
                            isKeepMode ? "keep" : "flow",
                          ),
                        )
                      : openResult;
                if (dropPlan === timedOutMarker) {
                  deps.feedback.showDragToast(
                    uiMessage("canvas.designCanvas.nothingMoved2") +
                      deps.target.getArtboardTitle(targetFile) +
                      " did not answer; try the drag again.",
                  );
                  return;
                }
                let landingItem = (dropPlan as DropPlan | null)
                  ? ((dropPlan as DropPlan).landing.find(
                      (item: DropPlanLanding) => item.tid === 0,
                    ) ?? null)
                  : null;
                if (dropPlan && landingItem) {
                  didCommitViaPlan = true;
                  let commitResult = await deps.document.dropCanvasObject({
                    token: dragToken,
                    plans: new Map(),
                    unanswered: [],
                    canvasMoved: false,
                    copy: false,
                    canvas: (): void => {},
                    travel: {
                      target: targetFile,
                      pureTarget: true,
                      plan: dropPlan as DropPlan,
                      travellers: [
                        {
                          file: "<canvas>",
                          external: true,
                          members: [
                            {
                              tid: 0,
                              index: 0,
                              html: objectHtml,
                            },
                          ],
                        },
                      ],
                      endHome: () => {},
                    },
                  });
                  didLand = commitResult.written.includes(targetFile);
                  didLand &&
                    ((planSelection = commitResult.selection),
                    entry.dropPlanClear(dragToken, true));
                }
              } finally {
                let closeMoveHost = () => {
                  entry.dropPlanClear(dragToken);
                  entry.moveHost(dragToken, "close");
                };
                didLand
                  ? window.setTimeout(closeMoveHost, 150)
                  : closeMoveHost();
              }
            }
            if (!didLand && didCommitViaPlan) return;
            let insertedTids = null;
            if (!didLand) {
              let historyGroup = deps.history.inlineHistory.current?.group([targetFile], {
                bound: dragToken,
              });
              try {
                let newTids = await entry.insertHtml(
                  positionPastedHtml(objectHtml, {
                    ew: state.ew,
                    ox: localX - state.gx,
                    oy: localY - state.gy,
                  }),
                  "root-end",
                );
                didLand = newTids.length > 0;
                didLand &&
                  ((insertedTids = newTids),
                  entry.setShownSelection(newTids, deps.target.componentName(targetFile)));
              } finally {
                historyGroup?.settled(targetFile);
                historyGroup?.end();
                if (isHoverTarget && hoverSession?.target) {
                  let target = hoverSession.target;
                  entry.dropPlanClear(hoverSession.token);
                  target.opened
                    .then(
                      () => entry.moveHost(hoverSession.token, "close"),
                    )
                    .catch(() => false);
                }
              }
            }
            if (!didLand) {
              deps.feedback.showDragToast(uiMessage("canvas.designCanvas.couldNotMoveNothingChanged"));
              return;
            }
            deps.target.recordDropTarget(targetFile);
            let selectionAfter = insertedTids
                ? selectionFromElements(targetFile, {
                    name: deps.target.componentName(targetFile),
                    tids: insertedTids,
                    rect: null,
                    count: insertedTids.length,
                  })
                : (planSelection ?? deps.selection.current.current),
              filteredSelection = filterSelectedAnnotations(
                filterSelectedArtboards(
                  selectionAfter,
                  (file: string) => !movedSelection.files.has(file),
                ),
                (noteId) => !movedSelection.notes.has(noteId),
              ),
              flushPromise =
                movedSelection.files.size > 0 ? deps.session.waitForBoundOperation(dragToken) : null;
            if (!deps.document.deleteCanvasObjects.current(movedSelection, dragToken)) {
              await deps.history.waitForDropHistory(targetFile, dragToken, objectKind);
              deps.feedback.showDragToast(
                uiMessage("canvas.designCanvas.nothingMovedThe") +
                  objectKind +
                  " could not leave the canvas.",
              );
              return;
            }
            deps.feedback.clearDragToast(uiMessage("canvas.designCanvas.movedInto") + deps.target.getArtboardTitle(targetFile));
            if (flushPromise) {
              deps.session.pendingSelectionCommands.current++;
              try {
                await flushPromise;
              } finally {
                deps.session.pendingSelectionCommands.current--;
              }
            }
            deps.selection.setSelection(filteredSelection);
            window.setTimeout(() => {
              deps.selection.setSelection(filteredSelection);
              let shownTids =
                filteredSelection.elements.get(targetFile)?.tids ?? null;
              targetFile === deps.selection.focusedFile.current
                ? deps.selection.setShownFrameSelection(targetFile, shownTids)
                : entry.setShownSelection(
                    shownTids,
                    shownTids ? deps.target.componentName(targetFile) : null,
                  );
            }, 160);
          } catch (error) {
            deps.feedback.showToast(
              uiMessage("canvas.designCanvas.couldnTFinishTheDrop2") + String(error),
              "error",
            );
            if (isHoverTarget && hoverSession?.target) {
              let target = hoverSession.target;
              entry.dropPlanClear(hoverSession.token);
              target.opened
                .then(() => entry.moveHost(hoverSession.token, "close"))
                .catch(() => false);
            }
          } finally {
            deps.session.dropInProgress.current = false;
          }
        })();
        return true;
      }

/** 从聚焦画板拖出的元素松手时运行：落在空白处则新建画板，落在另一画板则移动或复制进去，失败时回滚并提示。 */
export function dropElementDragAtCanvasPoint(
  deps: ElementDropDependencies,
  elementDrag: ElementDragSource,
  dropX: number,
  dropY: number,
  isCopy: boolean,
): void {
        let hoverSession =
          deps.session.hoverSession.current?.gestureKey === elementDrag.key
            ? deps.session.hoverSession.current
            : null;
        deps.session.hoverSession.current = null;
        let closeHoverTarget = (keepFile?: string) => {
          let hoverTarget = hoverSession?.target;
          if (!hoverSession || !hoverTarget || hoverTarget.file === keepFile) return;
          let targetEntry = deps.target.artboardEntries.current.get(hoverTarget.file);
          targetEntry?.dropPlanClear(hoverSession.token);
          hoverSession.closing.set(
            hoverTarget.file,
            hoverTarget.opened
              .then(() => targetEntry?.moveHost(hoverSession.token, "close") ?? false)
              .catch(() => false),
          );
          hoverSession.target = null;
        };
        if (deps.target.fullscreenActive.current) {
          closeHoverTarget();
          deps.feedback.showDragToast(
            uiMessage("canvas.designCanvas.nothingMovedOnlyThisArtboard"),
          );
          return;
        }
        let targetArtboard = [...deps.target.pageContents.current.artboards]
          .reverse()
          .find(
            (candidate) =>
              !(candidate.frameless && candidate.file !== deps.target.activeArtboard.current) &&
              dropX >= candidate.x &&
              dropX <= candidate.x + candidate.w &&
              dropY >= candidate.y &&
              dropY <= candidate.y + candidate.h,
          );
        closeHoverTarget(targetArtboard?.file);
        if (targetArtboard != null && targetArtboard.file === deps.target.playingFile.current) {
          closeHoverTarget();
          deps.feedback.showDragToast(
            uiMessage("canvas.designCanvas.nothingMovedThatArtboardIs"),
          );
          return;
        }
        if (!targetArtboard) {
          let sourceEntry = deps.target.artboardEntries.current.get(elementDrag.file);
          if (!sourceEntry || deps.session.dropInProgress.current || deps.session.pendingSelectionCommands.current > 0) return;
          deps.session.dropInProgress.current = true;
          let releaseLock;
          (async (): Promise<void> => {
            try {
              let liftBox = elementDrag.box ?? {
                  w: 320,
                  h: 200,
                  ew: 320,
                  eh: 200,
                  ox: 0,
                  oy: 0,
                  gx: 160,
                  gy: 100,
                },
                markup = sourceEntry.serializeSelection(elementDrag.tids, {
                  lift: liftBox,
                });
              if (!markup) {
                deps.feedback.showDragToast(
                  uiMessage("canvas.designCanvas.nothingMovedRepeatedOrRoot"),
                );
                return;
              }
              let files = deps.document.doc.content().files;
              if (
                Object.keys(files).length >=
                PlatformFileContentFilesValue
              ) {
                deps.feedback.showToast(
                  uiMessage("canvas.designCanvas.couldnTMakeANew") +
                    String(PlatformFileContentFilesValue) +
                    "-file limit; delete something first",
                  "error",
                );
                return;
              }
              await sourceEntry.flushPending();
              let homeSource =
                  (await getKvClient().get(
                    projectFileKey(elementDrag.file),
                  )) ??
                  files[elementDrag.file] ??
                  "",
                newFile = uniqueArtboardFile(
                  files,
                  "Piece",
                  deps.document.supportsLoadState,
                ),
                newDocument = buildDcDocument(
                  markup,
                  typeof homeSource == "string" ? homeSource : "",
                );
              await getKvClient().set(
                projectFileKey(newFile),
                newDocument,
              );
              deps.document.markArtboardDropped(newFile);
              let state = {
                  file: newFile,
                  x: Math.round(dropX - liftBox.gx),
                  y: Math.round(dropY - liftBox.gy),
                  w: Math.min(
                    maxArtboardSize,
                    Math.max(
                      minArtboardSize,
                      liftBox.w,
                    ),
                  ),
                  h: Math.min(
                    maxArtboardSize,
                    Math.max(
                      minArtboardSize,
                      liftBox.h,
                    ),
                  ),
                  title: uniqueElementArtboardTitle(
                    elementDrag.label,
                    deps.document.manifest.current.artboards,
                  ),
                  frameless: true,
                  ...deps.document.savePageSelection(),
                },
                historyToken = isCopy
                  ? undefined
                  : randomSessionToken();
              isCopy ||
                (releaseLock = deps.session.runSelectionCommand(dragDropLockKind));
              deps.history.recordManifestHistory.current(
                {
                  kind: "add",
                  entries: [
                    {
                      file: newFile,
                      src: newDocument,
                      spec: state,
                    },
                  ],
                },
                new Set([newFile]),
                undefined,
                historyToken,
              );
              deps.document.persistManifest({
                artboards: [
                  ...deps.document.manifest.current.artboards.filter(
                    (candidate) => candidate.file !== newFile,
                  ),
                  state,
                ],
              });
              if (!isCopy) {
                let historyGroup = deps.history.inlineHistory.current?.group(
                    [elementDrag.file],
                    {
                      bound: historyToken,
                      atomic: true,
                    },
                  ),
                  didRemove = false;
                try {
                  didRemove = await sourceEntry.removeSelection(elementDrag.tids);
                } finally {
                  historyGroup?.end();
                }
                if (!didRemove) {
                  deps.feedback.showDragToast(
                    uiMessage("canvas.designCanvas.copiedOntoTheCanvasThe"),
                  );
                  return;
                }
              }
              deps.feedback.clearDragToast((isCopy ? "Copied" : "Moved") + " onto the canvas");
              deps.selection.abandonGesture();
              deps.selection.clearFramePick();
              deps.selection.setSelection(
                selectionFromArtboards(new Set([newFile])),
              );
            } catch (error) {
              deps.feedback.showToast(
                uiMessage("canvas.designCanvas.couldnTFinishTheDrop2") + String(error),
                "error",
              );
            } finally {
              releaseLock?.();
              deps.session.dropInProgress.current = false;
            }
          })();
          return;
        }
        if (targetArtboard.file === elementDrag.file) {
          deps.feedback.showDragToast(
            uiMessage("canvas.designCanvas.releasedOverTheSameArtboard"),
          );
          return;
        }
        let entry = deps.target.artboardEntries.current.get(elementDrag.file),
          targetFrameEntry = deps.target.artboardEntries.current.get(targetArtboard.file);
        if (!entry || !targetFrameEntry || deps.session.dropInProgress.current || deps.session.pendingSelectionCommands.current > 0) {
          closeHoverTarget();
          return;
        }
        deps.session.dropInProgress.current = true;
        (async (): Promise<void> => {
          let isHoverTarget = hoverSession?.target?.file === targetArtboard.file,
            historyGroup,
            releaseLock;
          try {
            let markup = entry.serializeSelection(elementDrag.tids, {
              bakeProps: true,
              vals: await entry.renderDefaults(),
            });
            if (!markup) {
              deps.feedback.showDragToast(
                uiMessage("canvas.designCanvas.nothingMovedRepeatedOrRoot"),
              );
              return;
            }
            let box = elementDrag.box,
              localX = dropX - targetArtboard.x,
              localY = dropY - targetArtboard.y,
              geometry = box
                ? pastedElementGeometry(markup, box)
                : null,
              useAbsolutePosition = false;
            if (
              geometry &&
              canFreezeSinglePaste(
                isCopy,
                elementDrag.tids,
                markup,
                false,
              ) &&
              canFreezeSinglePaste(
                isCopy,
                elementDrag.tids,
                markup,
                await targetFrameEntry.isFreeCanvas(markup),
              )
            ) {
              let dragSessionToken =
                isHoverTarget && hoverSession
                  ? hoverSession.token
                  : randomSessionToken();
              isHoverTarget = false;
              let deadline = Date.now() + 1500,
                timedOutMarker = Symbol(uiMessage("canvas.designCanvas.timedOut")),
                withDeadline = (task: Promise<unknown>): Promise<unknown> => {
                  let index = 0,
                    promise = new Promise(
                      (resolve) => {
                        index = window.setTimeout(
                          () => resolve(timedOutMarker),
                          Math.max(0, deadline - Date.now()),
                        );
                      },
                    );
                  return Promise.race([
                    task.catch(() => timedOutMarker),
                    promise,
                  ]).finally(
                    () => window.clearTimeout(index),
                  );
                },
                didCommit = false;
              try {
                let openResult = await withDeadline(
                    (
                      hoverSession?.closing.get(targetArtboard.file) ??
                      Promise.resolve()
                    ).then(() => targetFrameEntry.moveHost(dragSessionToken, "open")),
                  ),
                  dropPlan =
                    openResult === true
                      ? await withDeadline(
                          targetFrameEntry.dropPlanAt(
                            dragSessionToken,
                            {
                              x: localX,
                              y: localY,
                            },
                            [geometry],
                            elementDrag.ctrl ? "keep" : "flow",
                          ),
                        )
                      : openResult;
                if (dropPlan === timedOutMarker) {
                  deps.feedback.showDragToast(
                    uiMessage("canvas.designCanvas.nothingMoved2") +
                      deps.target.getArtboardTitle(targetArtboard.file) +
                      " did not answer; try the drag again.",
                  );
                  return;
                }
                let landingItem = (dropPlan as DropPlan | null)
                  ? ((dropPlan as DropPlan).landing.find(
                      (item: DropPlanLanding) => item.tid === 0,
                    ) ?? null)
                  : null;
                useAbsolutePosition = !landingItem;
                if (dropPlan && landingItem) {
                  let commitResult = await deps.document.dropCanvasObject({
                    token: dragSessionToken,
                    plans: new Map(),
                    unanswered: [],
                    canvasMoved: false,
                    copy: false,
                    canvas: (): void => {},
                    travel: {
                      target: targetArtboard.file,
                      pureTarget: true,
                      plan: dropPlan as DropPlan,
                      travellers: [
                        {
                          file: elementDrag.file,
                          members: [
                            {
                              tid: elementDrag.tids[0],
                              index: 0,
                            },
                          ],
                        },
                      ],
                      endHome: () => {},
                    },
                  });
                  deps.target.recordDropTarget(targetArtboard.file);
                  didCommit = commitResult.written.includes(targetArtboard.file);
                  didCommit && targetFrameEntry.dropPlanClear(dragSessionToken, true);
                  didCommit &&
                    commitResult.written.includes(elementDrag.file) &&
                    deps.feedback.clearDragToast(uiMessage("canvas.designCanvas.movedTo") + deps.target.getArtboardTitle(targetArtboard.file));
                  return;
                }
              } finally {
                let closeMoveHost = () => {
                  targetFrameEntry.dropPlanClear(dragSessionToken);
                  targetFrameEntry.moveHost(dragSessionToken, "close");
                };
                didCommit
                  ? window.setTimeout(closeMoveHost, 150)
                  : closeMoveHost();
              }
            }
            let pasteOffset = box
              ? {
                  ew: box.ew,
                  ox: localX - box.gx + box.ox,
                  oy: localY - box.gy + box.oy,
                }
              : {
                  ox: localX,
                  oy: localY,
                };
            isCopy ||
              ((historyGroup = deps.history.inlineHistory.current?.group(
                [targetArtboard.file, elementDrag.file],
                {
                  atomic: true,
                  holder: targetArtboard.file,
                  waiting: [elementDrag.file],
                },
              )),
              (releaseLock = deps.session.runSelectionCommand(dragDropLockKind)));
            let insertedTids = useAbsolutePosition
              ? await targetFrameEntry.insertHtml(
                  positionPastedHtml(markup, pasteOffset),
                  "root-end",
                )
              : await targetFrameEntry.insertHtml(markup, "root-end", pasteOffset);
            deps.target.recordDropTarget(targetArtboard.file);
            if (insertedTids.length === 0) {
              deps.feedback.showDragToast(uiMessage("canvas.designCanvas.couldNotMoveNothingChanged"));
              return;
            }
            if (isCopy)
              deps.feedback.clearDragToast(
                uiMessage("canvas.designCanvas.copiedTo") + targetArtboard.file.replace(/\.dc\.html$/, ""),
              );
            else {
              historyGroup?.admit(elementDrag.file);
              if (!(await entry.removeSelection(elementDrag.tids))) {
                historyGroup?.end();
                let discardHistory =
                    historyGroup?.discard(targetArtboard.file) ?? null,
                  didUndo = discardHistory
                    ? await targetFrameEntry
                        .applyHistory(deps.target.componentName(targetArtboard.file), "undo")
                        .catch(() => false)
                    : false;
                discardHistory && !didUndo && discardHistory();
                didUndo && targetFrameEntry.dropRedo();
                deps.feedback.showDragToast(
                  didUndo
                    ? uiMessage("canvas.designCanvas.couldNotMoveReverted")
                    : uiMessage("canvas.designCanvas.moveFailedHalfwayCheckBoth"),
                );
                return;
              }
              deps.feedback.clearDragToast(uiMessage("canvas.designCanvas.movedTo") + deps.target.getArtboardTitle(targetArtboard.file));
            }
            deps.selection.abandonGesture();
            deps.selection.setSelection(
              setCanvasElementSelection(
                emptyCanvasSelection,
                targetArtboard.file,
                {
                  name: deps.target.componentName(targetArtboard.file),
                  tids: insertedTids,
                  rect: null,
                  count: insertedTids.length,
                },
                false,
              ),
            );
            targetFrameEntry.setShownSelection(insertedTids, deps.target.componentName(targetArtboard.file));
          } finally {
            historyGroup?.end();
            releaseLock?.();
            if (isHoverTarget && hoverSession) {
              targetFrameEntry.dropPlanClear(hoverSession.token);
              let target = hoverSession.target;
              hoverSession.closing.set(
                targetArtboard.file,
                (target?.opened ?? Promise.resolve(true))
                  .then(
                    () => targetFrameEntry.moveHost(hoverSession.token, "close"),
                  )
                  .catch(() => false),
              );
            }
            deps.session.dropInProgress.current = false;
          }
        })();
      }

/** 画板 iframe 上报元素拖动事件（arm/move/exit/finish/cancel）时运行：维护拖出会话状态，松手时调用 dropElementDragAtCanvasPoint。 */
export function handleFrameElementDragEvent(
  deps: FrameDragDependencies,
  file: string,
  dragEvent: FrameDragEvent,
): void {
        let activeDrag = deps.session.frameDrag.current;
        if (dragEvent.type === "arm") {
          if (
            file !== deps.target.focusedFile.current ||
            deps.session.hostGesturing.current ||
            (activeDrag &&
              activeDrag.file === file &&
              activeDrag.key !== dragEvent.key &&
              deps.session.clearFrameDrag(),
            deps.session.finishDragSession(),
            !dragEvent.tids)
          )
            return;
          let pickedSelection = deps.selection.describeSelection(file, dragEvent.tids);
          if (!pickedSelection) return;
          deps.session.draggedArtboard.current = {
            key: dragEvent.key,
            file: file,
            tids: pickedSelection.tids,
            alt: dragEvent.alt,
            box: dragEvent.box,
            label: pickedSelection.label,
          };
          deps.preview.prepareDragGhost(deps.session.draggedArtboard.current);
          deps.session.startHoverSession(deps.session.draggedArtboard.current);
          deps.session.setStreamDragFile(file);
          deps.session.dragTimer.current && clearTimeout(deps.session.dragTimer.current);
          deps.session.dragTimer.current = setTimeout(deps.session.finishDragSession, 6e4);
          return;
        }
        if (dragEvent.type === "disarm") {
          let armedDrag = deps.session.draggedArtboard.current;
          armedDrag &&
            armedDrag.file === file &&
            armedDrag.key === dragEvent.key &&
            deps.session.finishDragSession();
          activeDrag && activeDrag.file === file && activeDrag.key === dragEvent.key
            ? (activeDrag.pendingDrop &&
                deps.feedback.showDragToast(
                  uiMessage("canvas.designCanvas.nothingMovedTheArtboardEnded"),
                ),
              deps.session.clearFrameDrag())
            : !activeDrag && !deps.session.draggedArtboard.current && deps.session.setStreamDragFile(null);
          return;
        }
        if (dragEvent.type === "exit") {
          if (file !== deps.target.focusedFile.current) return;
          if (activeDrag) {
            if (activeDrag.file === file) {
              if (activeDrag.key !== dragEvent.key) return;
              activeDrag.echoed = true;
              let pendingDrop = activeDrag.pendingDrop;
              if (!pendingDrop) {
                deps.preview.prepareDragGhost(activeDrag);
                return;
              }
              deps.session.clearFrameDrag(true);
              deps.target.artboardEntries.current.get(file)?.hostDrag("finish", activeDrag.key);
              deps.session.handleElementDrag(
                activeDrag,
                pendingDrop.cx,
                pendingDrop.cy,
                pendingDrop.alt,
              );
              return;
            }
            deps.session.clearFrameDrag();
          }
          if (deps.session.hostGesturing.current) return;
          let pickedSelection = deps.selection.describeSelection(file, dragEvent.tids!);
          if (!pickedSelection) return;
          deps.session.frameDrag.current = {
            key: dragEvent.key,
            file: file,
            tids: pickedSelection.tids,
            alt: dragEvent.alt,
            ctrl: false,
            box: dragEvent.box,
            label: pickedSelection.label,
            moves: [],
            latched: false,
            startedAt: Date.now(),
            echoed: true,
            pendingDrop: null,
          };
          deps.preview.prepareDragGhost(deps.session.frameDrag.current);
          deps.session.setStreamDragFile(file);
          deps.session.dragTimer.current && clearTimeout(deps.session.dragTimer.current);
          deps.session.dragTimer.current = setTimeout(deps.session.cancelFrameDrag, 3e4);
          return;
        }
        if (
          !activeDrag ||
          activeDrag.key !== dragEvent.key ||
          activeDrag.file !== file
        )
          return;
        if (dragEvent.type === "cancel") {
          deps.session.clearFrameDrag();
          return;
        }
        let artboard = deps.document.manifest.artboards.find(
          (candidate) => candidate.file === file,
        ) as (CanvasArtboard & { x: number; y: number }) | undefined;
        if (!artboard) return;
        let canvasX = artboard.x + dragEvent.x,
          canvasY = artboard.y + dragEvent.y;
        if (activeDrag.pendingDrop) return;
        if (dragEvent.type === "move") {
          let now = Date.now();
          for (
            activeDrag.moves.push(now);
            activeDrag.moves.length > 0 &&
            (activeDrag.moves[0] < now - 1e3 ||
              activeDrag.moves.length > 240);

          )
            activeDrag.moves.shift();
          activeDrag.moves.length > 120 && (activeDrag.latched = true);
          deps.session.dragTimer.current && clearTimeout(deps.session.dragTimer.current);
          deps.session.dragTimer.current = setTimeout(deps.session.cancelFrameDrag, 3e4);
          activeDrag.latched ||
            deps.preview.setDragPreview(deps.preview.describeDragPreview(activeDrag, canvasX, canvasY, dragEvent.alt));
          activeDrag.ctrl = dragEvent.ctrl;
          deps.session.updateHoverTarget(activeDrag, canvasX, canvasY, dragEvent.alt);
          return;
        }
        let hasMoved = activeDrag.moves.length > 0;
        deps.session.clearFrameDrag(hasMoved);
        hasMoved &&
          ((activeDrag.ctrl = dragEvent.ctrl),
          deps.session.handleElementDrag(activeDrag, canvasX, canvasY, dragEvent.alt));
      }

/** 外壳侧指针接管元素拖动后运行（onHostDrag：stale/move/exit/cancel/finish）：更新拖出会话与幽灵位置，松手时提交落点。 */
export function handleHostElementDragEvent(
  deps: HostDragDependencies,
  eventType: "stale" | "move" | "exit" | "cancel" | "finish",
  pointX: number,
  pointY: number,
  isAlt?: boolean,
  isCtrl: boolean = false,
): void {
        let activeDrag = deps.session.frameDrag.current,
          armedDrag = deps.session.draggedArtboard.current,
          dragSession = activeDrag ?? armedDrag,
          frameEntry = dragSession
            ? deps.target.artboardEntries.current.get(dragSession.file)
            : undefined;
        if (!activeDrag?.pendingDrop) {
          if (eventType === "stale") {
            deps.session.cancelFrameDrag();
            return;
          }
          if (eventType === "move") {
            if (!activeDrag) {
              if (!armedDrag || armedDrag.file !== deps.target.focusedFile.current)
                return;
              activeDrag = {
                ...armedDrag,
                alt: isAlt,
                ctrl: isCtrl,
                moves: [],
                latched: false,
                startedAt: Date.now(),
                echoed: false,
                pendingDrop: null,
              };
              deps.session.frameDrag.current = activeDrag;
              frameEntry?.hostDrag("exit", armedDrag.key, isAlt);
            }
            activeDrag.moves.push(Date.now());
            activeDrag.moves.length > 240 && activeDrag.moves.shift();
            deps.session.dragTimer.current && clearTimeout(deps.session.dragTimer.current);
            deps.session.dragTimer.current = setTimeout(deps.session.cancelFrameDrag, 3e4);
            deps.preview.setDragPreview(deps.preview.describeDragPreview(activeDrag, pointX, pointY, isAlt));
            activeDrag.ctrl = isCtrl;
            deps.session.updateHoverTarget(activeDrag, pointX, pointY, isAlt);
            return;
          }
          deps.session.finishDragSession();
          if (!activeDrag) {
            armedDrag && frameEntry?.hostDrag("cancel", armedDrag.key);
            return;
          }
          activeDrag.ctrl = isCtrl;
          if (eventType === "cancel" || activeDrag.moves.length === 0) {
            deps.session.clearFrameDrag();
            frameEntry?.hostDrag("cancel", activeDrag.key);
            return;
          }
          if (!activeDrag.echoed) {
            activeDrag.pendingDrop = {
              cx: pointX,
              cy: pointY,
              alt: isAlt,
            };
            deps.preview.setDragPreview(null);
            deps.session.dragTimer.current && clearTimeout(deps.session.dragTimer.current);
            deps.session.dragTimer.current = setTimeout(() => {
              deps.session.frameDrag.current?.pendingDrop &&
                deps.feedback.showDragToast(
                  uiMessage("canvas.designCanvas.nothingMovedTheArtboardDid"),
                );
              deps.session.cancelFrameDrag();
            }, 1500);
            return;
          }
          deps.session.clearFrameDrag(true);
          frameEntry?.hostDrag("finish", activeDrag.key);
          deps.session.handleElementDrag(activeDrag, pointX, pointY, isAlt);
        }
      }
