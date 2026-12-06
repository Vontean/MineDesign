import { uiMessage } from "@minedesign/contracts/ui-messages";
import { useCallback, useRef, useState } from "react";
import { canFreezeSinglePaste, pastedElementGeometry } from "../../editor/insert/drop-targets";
import { randomSessionToken } from "../working-state";
import type { ProjectFiles } from "../../preview/asset-rewriting";
import type { RuntimeAssets } from "../../preview/runtime-loading";
import type { BoardSelection, CanvasSelection } from "../../editor/selection/canvas-selection";
import type { CanvasAnnotation as ManifestAnnotation, CanvasManifest } from "../manifest-history";
import { annotationToElementHtml } from "./annotations";
import {
  dropCanvasObjectIntoArtboard,
  dropElementDragAtCanvasPoint,
  handleFrameElementDragEvent,
  handleHostElementDragEvent,
} from "./drag";
import { buildDragGhostPreview } from "./drag-ghost";
import { requestDropPlanPreview, trackObjectHoverOverArtboard } from "./drag-hover";
import type { Artboard } from "../../contracts/canvas";
import type {
  CanvasObjectDropDrag,
  CommitResult,
  DragArtboardEntry,
  DragGhost,
  DragHoverSession,
  DragPreviewState,
  DragStart,
  ElementDragSource,
  FrameDrag,
  HoverableArtboard,
  InlineHistoryKeeper,
  RecordManifestHistory,
  Ref,
} from "./drag-types";

/** 一个画布对象（说明或无框画板）的拖动数据。 */
type DraggedObject = { file?: string; note?: string };

/** 从元素拖动进入画板拖动时，画板元素的操作与序列化入口。 */
interface CanvasDragEntry extends DragArtboardEntry {}

/**
 * 画板与画布对象的拖动会话：拖动状态、悬停落点、落点历史（含 3.5 秒撤销超时）与清理。
 *
 * deps 按 project / target / session / history / document / selection / feedback 分组；
 * 每项都是 getter，保证惰性读取（入口里声明靠后的函数和 ref 在事件触发时才取值）。
 */
export interface CanvasDragSessionDependencies {
  project: { assets: RuntimeAssets; doc: { content(): { files: ProjectFiles } } };
  target: {
    artboardEntries: Ref<ReadonlyMap<string, CanvasDragEntry>>;
    pageContents: Ref<{ artboards: HoverableArtboard[] }>;
    activeArtboard: Ref<string | null>;
    playingFile: Ref<string | null>;
    fullscreenActive: Ref<boolean>;
    focusedFile: Ref<string | null>;
    getArtboardTitle: (fileKey: string) => string;
    componentName: (file: string) => string | null;
    recordDropTarget: (file: string) => void;
  };
  session: {
    pendingSelectionCommands: Ref<number>;
    waitForBoundOperation: (key: unknown) => Promise<unknown>;
    runSelectionCommand: (timeoutMs: number) => () => void;
    hostGesturing: Ref<boolean>;
  };
  history: {
    inlineHistory: Ref<InlineHistoryKeeper | null>;
    recordManifestHistory: Ref<RecordManifestHistory>;
    runWhenConditionReady: (condition: () => boolean, onReady: () => void, attempts?: number) => void;
  };
  document: {
    manifest: Ref<CanvasManifest>;
    manifestState: CanvasManifest;
    dropCanvasObject: (drag: CanvasObjectDropDrag) => Promise<CommitResult>;
    deleteCanvasObjects: Ref<(selection: BoardSelection, token: string) => boolean>;
    savePageSelection: (pageId?: string) => { page?: string };
    supportsLoadState: boolean;
    persistManifest: (nextState: CanvasManifest, baseState?: CanvasManifest) => void;
    markArtboardDropped: (file: string) => unknown;
  };
  selection: {
    current: Ref<CanvasSelection>;
    setSelection: (selection: CanvasSelection) => void;
    setShownFrameSelection: (file: string, tids: number[] | null) => void;
    abandonGesture: () => void;
    clearFramePick: () => void;
  };
  feedback: {
    showToast: (message: string, variant?: string) => unknown;
    showDragToast: (message: string) => void;
    clearDragToast: (message?: string) => void;
    showDragToastRef: Ref<(message: string) => void>;
  };
}

export function useCanvasDragSession(deps: CanvasDragSessionDependencies) {
  const { project, target, session, history, document: documentDeps, selection, feedback } = deps;
  const frameDragRef = useRef<FrameDrag | null>(null);
  const [dragPreview, setDragPreview] = useState<DragPreviewState | null>(null);
  const dragGhostRef = useRef<{ key: string; ghost: DragGhost | null } | null>(null);
  const describeDragPreview = useCallback(
    (input: DragStart | FrameDrag, x: number, y: number, altText?: boolean): DragPreviewState => ({
      key: input.key,
      x,
      y,
      label: input.label,
      alt: altText,
      box: input.box,
      ghost: dragGhostRef.current?.key === input.key ? dragGhostRef.current.ghost : null,
    }),
    [],
  );
  const prepareDragGhost = useCallback(
    (dragStart: DragStart) =>
      buildDragGhostPreview(
        { assets: project.assets, doc: project.doc, artboardEntriesRef: target.artboardEntries, setDragPreview: (update) => setDragPreview(update as unknown as DragPreviewState | null), dragGhostRef },
        dragStart,
      ),
    [project.doc, project.assets],
  );
  const [streamDragFile, setStreamDragFile] = useState<string | null>(null);
  const dragTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const dropInProgressRef = useRef(false);
  const dragHoverSessionRef = useRef<DragHoverSession | null>(null);
  const closeDragHoverTarget = useCallback((keepFile?: string): void => {
    const hoverSession = dragHoverSessionRef.current;
    if (!hoverSession) return;
    const hoverTarget = hoverSession.target;
    if (hoverTarget && hoverTarget.file !== keepFile) {
      const entry = target.artboardEntries.current.get(hoverTarget.file);
      entry?.dropPlanClear(hoverSession.token);
      hoverSession.closing.set(
        hoverTarget.file,
        hoverTarget.opened
          .then((): Promise<boolean> => entry?.moveHost(hoverSession.token, "close") ?? Promise.resolve(false))
          .catch((): false => false),
      );
      hoverSession.target = null;
    }
    hoverSession.pending = null;
  }, []);
  const startDragHoverSession = useCallback(
    (input: DragStart): void => {
      if (dragHoverSessionRef.current?.gestureKey === input.key) return;
      closeDragHoverTarget();
      const state: DragHoverSession = {
        gestureKey: input.key,
        token: randomSessionToken(),
        html: null,
        member: null,
        laidOut: new Map(),
        closing: new Map(),
        target: null,
        inFlight: null,
        pending: null,
      };
      dragHoverSessionRef.current = state;
      const entry = target.artboardEntries.current.get(input.file);
      if (!entry || !input.box || input.tids.length !== 1) return;
      const box = input.box;
      entry
        .renderDefaults()
        .then((defaults): void => {
          if (dragHoverSessionRef.current !== state) return;
          const selectionHtml = entry.serializeSelection(input.tids, {
            bakeProps: true,
            vals: defaults,
          });
          state.html = selectionHtml || null;
          state.member =
            selectionHtml && canFreezeSinglePaste(false, input.tids, selectionHtml, false)
              ? pastedElementGeometry(selectionHtml, box)
              : null;
        })
        .catch((): void => {});
    },
    [closeDragHoverTarget],
  );
  const requestDragDropPreview = useCallback(
    (event: DragHoverSession, hoverTarget: { file: string; opened: Promise<boolean> }, x: number, y: number, mode: "keep" | "flow"): void =>
      requestDropPlanPreview(
        {
          artboardEntries: target.artboardEntries,
          hoverSession: dragHoverSessionRef,
          requestPreview: requestDragDropPreview,
          pageContents: target.pageContents,
        },
        event,
        hoverTarget,
        x,
        y,
        mode,
      ),
    [],
  );
  const updateDragHoverTarget = useCallback(
    (input: FrameDrag, x: number, y: number, suppressTarget?: boolean): void => {
      const hoverSession = dragHoverSessionRef.current;
      if (!hoverSession || hoverSession.gestureKey !== input.key) return;
      const candidateArtboard: Artboard | undefined =
        suppressTarget || input.tids.length !== 1 || target.fullscreenActive.current
          ? undefined
          : [...target.pageContents.current.artboards]
              .reverse()
              .find(
                (artboard) =>
                  !(artboard.frameless && artboard.file !== target.activeArtboard.current) &&
                  x >= artboard.x &&
                  x <= artboard.x + artboard.w &&
                  y >= artboard.y &&
                  y <= artboard.y + artboard.h,
              );
      const targetFile =
        candidateArtboard &&
        candidateArtboard.file !== input.file &&
        candidateArtboard.file !== target.playingFile.current
          ? candidateArtboard.file
          : null;
      hoverSession.target && hoverSession.target.file !== targetFile && closeDragHoverTarget();
      if (!!targetFile) {
        if (!hoverSession.target) {
          const entry = target.artboardEntries.current.get(targetFile);
          hoverSession.target = {
            file: targetFile,
            opened: (hoverSession.closing.get(targetFile) ?? Promise.resolve())
              .then((): Promise<boolean> => entry?.moveHost(hoverSession.token, "open") ?? Promise.resolve(false))
              .catch((): false => false),
          };
        }
        requestDragDropPreview(hoverSession, hoverSession.target, x, y, input.ctrl ? "keep" : "flow");
      }
    },
    [closeDragHoverTarget, requestDragDropPreview],
  );
  const draggedArtboardRef = useRef<DragStart | null>(null);
  const clearFrameDrag = useCallback(
    (keepHoverSession: boolean = false): void => {
      frameDragRef.current = null;
      dragTimerRef.current && clearTimeout(dragTimerRef.current);
      setDragPreview(null);
      setStreamDragFile(draggedArtboardRef.current?.file ?? null);
      keepHoverSession || (closeDragHoverTarget(), (dragHoverSessionRef.current = null));
    },
    [closeDragHoverTarget],
  );
  const finishDragSession = useCallback((): void => {
    draggedArtboardRef.current = null;
    frameDragRef.current ||
      (dragTimerRef.current && clearTimeout(dragTimerRef.current),
      setStreamDragFile(null),
      (dragGhostRef.current = null),
      (dragHoverSessionRef.current = null));
  }, []);
  const cancelFrameDrag = useCallback((): void => {
    const activeDrag = frameDragRef.current ?? draggedArtboardRef.current;
    activeDrag && target.artboardEntries.current.get(activeDrag.file)?.hostDrag("cancel", activeDrag.key);
    draggedArtboardRef.current = null;
    clearFrameDrag();
  }, [clearFrameDrag]);
  const annotationToHtml = (annotation: ManifestAnnotation): string | null =>
    annotationToElementHtml({}, annotation);
  const readDraggedObjectHtml = useCallback(async (input: DraggedObject): Promise<string | null> => {
    if ("note" in input && input.note !== undefined) {
      const draggedAnnotation = (documentDeps.manifest.current.annotations ?? []).find(
        (annotation) => annotation.id === input.note,
      );
      return draggedAnnotation ? annotationToElementHtml({}, draggedAnnotation) : null;
    }
    const entry = input.file ? target.artboardEntries.current.get(input.file) : undefined;
    return entry &&
      documentDeps.manifest.current.artboards.find((artboard) => artboard.file === input.file)?.frameless
      ? await entry.pieceContent()
      : null;
  }, []);
  const handleCanvasObjectHover = useCallback(
    (event: { key: string; target: string | null; at: { x: number; y: number; w: number; h: number }; point: { x: number; y: number }; object: DraggedObject; ctrl: boolean }): void =>
      trackObjectHoverOverArtboard(
        {
          artboardEntries: target.artboardEntries,
          dropInProgress: dropInProgressRef,
          hoverSession: dragHoverSessionRef,
          closeHoverTarget: closeDragHoverTarget,
          requestPreview: requestDragDropPreview,
          readObjectHtml: readDraggedObjectHtml,
          playingFile: target.playingFile,
          fullscreenActive: target.fullscreenActive,
        },
        event,
      ),
    [closeDragHoverTarget, requestDragDropPreview, readDraggedObjectHtml],
  );
  const waitForDropHistory = useCallback(
    async (command: string, historyEntry: unknown, commandContext: string): Promise<void> => {
      const historyKeeper = history.inlineHistory.current;
      (await new Promise<boolean>((resolve) => {
        let resolved = false;
        const finishUndo = (didApply: boolean): void => {
          resolved || ((resolved = true), resolve(didApply));
        };
        if (!historyKeeper || historyKeeper.headBound("undo") !== historyEntry) return finishUndo(false);
        history.runWhenConditionReady(
          (): boolean => resolved || !historyKeeper.busy(),
          (): void => {
            if (resolved || historyKeeper.headBound("undo") !== historyEntry) return finishUndo(false);
            const undoResult = historyKeeper.undo();
            undoResult === "applied" && historyKeeper.clearRedo();
            finishUndo(undoResult === "applied");
          },
        );
        setTimeout((): void => finishUndo(false), 3500);
      })) ||
        feedback.showDragToastRef.current(
          uiMessage("canvas.designCanvas.couldnTUndoTheMove") +
            target.getArtboardTitle(command) +
            ". The " +
            commandContext +
            " may now be in both places.",
        );
    },
    [],
  );
  const dropCanvasObjectInto = useCallback(
    (objectDrop: Parameters<typeof dropCanvasObjectIntoArtboard>[1]): boolean =>
      dropCanvasObjectIntoArtboard(
        {
          target,
          session: {
            dropInProgress: dropInProgressRef,
            hoverSession: dragHoverSessionRef,
            closeHoverTarget: closeDragHoverTarget,
            pendingSelectionCommands: session.pendingSelectionCommands,
            waitForBoundOperation: session.waitForBoundOperation,
          },
          history: {
            waitForDropHistory,
            inlineHistory: history.inlineHistory,
          },
          document: {
            annotationToHtml: annotationToHtml,
            dropCanvasObject: documentDeps.dropCanvasObject,
            deleteCanvasObjects: documentDeps.deleteCanvasObjects,
            manifest: documentDeps.manifest,
          },
          selection: {
            focusedFile: target.focusedFile,
            current: selection.current,
            setSelection: selection.setSelection,
            setShownFrameSelection: selection.setShownFrameSelection,
          },
          feedback,
        },
        objectDrop,
      ),
    [
      feedback.showDragToast,
      feedback.showToast,
      feedback.clearDragToast,
      documentDeps.dropCanvasObject,
      waitForDropHistory,
      closeDragHoverTarget,
      selection.setShownFrameSelection,
    ],
  );
  const handleElementDrag = useCallback(
    (elementDrag: ElementDragSource, dropX: number, dropY: number, isCopy: boolean): void =>
      dropElementDragAtCanvasPoint(
        {
          target,
          session: {
            dropInProgress: dropInProgressRef,
            hoverSession: dragHoverSessionRef,
            pendingSelectionCommands: session.pendingSelectionCommands,
            runSelectionCommand: session.runSelectionCommand,
          },
          history: {
            recordManifestHistory: history.recordManifestHistory,
            inlineHistory: history.inlineHistory,
          },
          document: {
            savePageSelection: documentDeps.savePageSelection,
            doc: project.doc,
            supportsLoadState: documentDeps.supportsLoadState,
            manifest: documentDeps.manifest,
            persistManifest: documentDeps.persistManifest,
            markArtboardDropped: documentDeps.markArtboardDropped,
            dropCanvasObject: documentDeps.dropCanvasObject,
          },
          selection: {
            abandonGesture: selection.abandonGesture,
            setSelection: selection.setSelection,
            clearFramePick: selection.clearFramePick,
          },
          feedback,
        },
        elementDrag,
        dropX,
        dropY,
        isCopy,
      ),
    [
      documentDeps.manifestState,
      project.doc,
      documentDeps.persistManifest,
      selection.clearFramePick,
      feedback.showToast,
      feedback.clearDragToast,
      selection.abandonGesture,
      documentDeps.dropCanvasObject,
      session.runSelectionCommand,
    ],
  );
  const describeSelection = useCallback((fileKey: string, selectedIds: number[]): { tids: number[]; label: string } | null => {
    const entry = selection.current.current.elements.get(fileKey);
    if (!entry) return null;
    const values = new Set(entry.tids);
    const selectedTids = selectedIds.filter((id) => values.has(id));
    if (selectedTids.length === 0) return null;
    const selectedKinds = target.artboardEntries.current.get(fileKey)?.describeTids(selectedTids) ?? [];
    const selectionLabel: string =
      selectedKinds.length === 1
        ? selectedKinds[0].kind === "other"
          ? "element"
          : selectedKinds[0].kind
        : selectedKinds.length + " elements";
    return { tids: selectedTids, label: selectionLabel };
  }, []);
  const handleCanvasDrag = useCallback(
    (file: string, dragEvent: Parameters<typeof handleFrameElementDragEvent>[2]): void =>
      handleFrameElementDragEvent(
        {
          target: {
            focusedFile: target.focusedFile,
            artboardEntries: target.artboardEntries,
          },
          session: {
            frameDrag: frameDragRef,
            setStreamDragFile,
            dragTimer: dragTimerRef,
            startHoverSession: startDragHoverSession,
            updateHoverTarget: updateDragHoverTarget,
            clearFrameDrag: clearFrameDrag,
            finishDragSession: finishDragSession,
            cancelFrameDrag: cancelFrameDrag,
            handleElementDrag,
            draggedArtboard: draggedArtboardRef,
            hostGesturing: session.hostGesturing,
          },
          preview: {
            setDragPreview,
            describeDragPreview,
            prepareDragGhost,
          },
          selection: { describeSelection },
          document: { manifest: documentDeps.manifestState },
          feedback: { showDragToast: feedback.showDragToast },
        },
        file,
        dragEvent,
      ),
    [
      documentDeps.manifestState,
      clearFrameDrag,
      finishDragSession,
      cancelFrameDrag,
      handleElementDrag,
      describeSelection,
      prepareDragGhost,
      startDragHoverSession,
      updateDragHoverTarget,
      describeDragPreview,
      feedback.showDragToast,
    ],
  );
  const handleHostDrag = useCallback(
    (eventType: "stale" | "move" | "exit" | "cancel" | "finish", pointX: number, pointY: number, isAlt?: boolean, isCtrl: boolean = false): void =>
      handleHostElementDragEvent(
        {
          target: {
            focusedFile: target.focusedFile,
            artboardEntries: target.artboardEntries,
          },
          session: {
            frameDrag: frameDragRef,
            dragTimer: dragTimerRef,
            updateHoverTarget: updateDragHoverTarget,
            clearFrameDrag: clearFrameDrag,
            finishDragSession: finishDragSession,
            cancelFrameDrag: cancelFrameDrag,
            handleElementDrag,
            draggedArtboard: draggedArtboardRef,
          },
          preview: {
            setDragPreview,
            describeDragPreview,
          },
          feedback: { showDragToast: feedback.showDragToast },
        },
        eventType,
        pointX,
        pointY,
        isAlt,
        isCtrl,
      ),
    [clearFrameDrag, finishDragSession, cancelFrameDrag, handleElementDrag, describeDragPreview, updateDragHoverTarget, feedback.showDragToast],
  );
  return {
    frameDragRef,
    dragPreview,
    streamDragFile,
    setStreamDragFile,
    dropInProgressRef,
    draggedArtboardRef,
    clearFrameDrag,
    handleCanvasDrag,
    handleHostDrag,
    handleCanvasObjectHover,
    dropCanvasObjectInto,
  };
}
