import { uiMessage } from "@minedesign/contracts/ui-messages";
import {
  NothingChangedThatStepNoLongerMessage,
  clipboardActionFailureMessage,
  pageUndoFailureMessage,
} from "../../editor/accessibility/announcements";
import { announce } from "../../editor/accessibility/announcer";
import {
  createPageId,
  defaultDesignPageLimit as pageLimit,
  getKvClient,
  isShapeAnnotation,
  maxAnnotations as annotationLimit,
  moveAnnotation,
  projectFileKey,
} from "../../platform/file-content";
import { errorMessage } from "../../platform/rate-limiter";
import {
  applyCanvasManifestHistory,
  canvasHistoryAnnouncementMode,
  compatibleRestoredCanvasLaunch,
  repairCanvasLaunchAfterDeletion,
  type ArtboardAddStep,
  type ArtboardDeleteStep,
  type CanvasArtboard,
  type CanvasHistoryOp,
  type CanvasManifest,
  type HistoryDirection,
} from "../manifest-history";
import {
  assignImplicitFirstCanvasPage,
  neighboringCanvasPageId,
  remainingCanvasPageObjects,
  restoreCanvasPageSpec,
  retargetCanvasPageHistory,
} from "../page-operations";
import { isTextEditHistoryKind, updateTextEditHistoryCounts, type TextEditHistoryCounts } from "../working-state";
import { emptyCanvasSelectionFiles } from "./shared";

type Ref<T> = { current: T };

/** 作品级历史最多保留的步数。 */
const historyLimit = 50;

/** 一步发生时各画板的会话历史深度；用来判断这一步现在是否仍可撤销。 */
export type HistoryDepth = [file: string, depth: number | null | undefined];

/** 作品级历史里的一条记录。 */
export interface ManifestHistoryEntry {
  op: CanvasHistoryOp;
  at: number;
  depths: HistoryDepth[];
  /** 与画板内历史绑定时的绑定键 */
  bound?: unknown;
  sealed?: boolean;
  nudgeKey?: string;
  cssKey?: string;
  duringTextEdit?: unknown;
}

/** 作品级历史自己保管的状态：撤销栈、重做栈与各画板的本地深度。 */
export interface ManifestHistoryStacks {
  undo: ManifestHistoryEntry[];
  redo: ManifestHistoryEntry[];
  /** 正在应用的那一步；非空时再次撤销或重做直接忽略 */
  applying: ManifestHistoryEntry | null;
  /** 每次清空重做栈加一，用来发现应用期间历史已被改写 */
  generation: number;
  /** 因超过上限被挤出撤销栈的步数 */
  trimmedUndoCount: number;
  localDepths: Map<string, number>;
}

export function createManifestHistoryStacks(): ManifestHistoryStacks {
  return { undo: [], redo: [], applying: null, generation: 0, trimmedUndoCount: 0, localDepths: new Map() };
}

/** 记录一步时用到的外部状态。 */
export interface RecordHistoryHost {
  pendingRecords: Ref<Map<unknown, () => void>>;
  boundRecordMergers: Ref<Map<unknown, (step: CanvasHistoryOp) => void>>;
  textEdit: Ref<unknown>;
  manifest: CanvasManifest;
  notify(): void;
  invalidateRedo(): () => void;
}

/**
 * 画布操作完成后记录一步：推入撤销栈（最多 50 条），并记下各画板此刻的会话历史深度；清空重做栈。
 * 带 boundKey 的新增步骤若已有对应的合并器，则并入那一条而不新增。
 * excludedFiles 里的画板不记深度（本步新建的），extraFiles 是要额外记深度的画板。
 */
export function recordCanvasHistoryStep(
  stacks: ManifestHistoryStacks,
  host: RecordHistoryHost,
  step: CanvasHistoryOp,
  excludedFiles: Set<string>,
  extraFiles?: Iterable<string>,
  boundKey?: unknown,
): void {
  const mergeIntoBound = boundKey !== undefined && (step.kind === "add" || step.kind === "ann-add")
    ? host.boundRecordMergers.current.get(boundKey)
    : undefined;
  if (mergeIntoBound) {
    mergeIntoBound(step);
    host.pendingRecords.current.get(boundKey)?.();
    host.pendingRecords.current.delete(boundKey);
    return;
  }
  host.invalidateRedo();
  // 断言依据：文字编辑引用里存的就是带计数的编辑记录。
  if (host.textEdit.current !== null) updateTextEditHistoryCounts(host.textEdit.current as TextEditHistoryCounts, "clear-redo");
  const sessionDepths: HistoryDepth[] = host.manifest.artboards
    .filter((artboard) => !excludedFiles.has(artboard.file))
    .map((artboard) => [artboard.file, stacks.localDepths.get(artboard.file) ?? 0]);
  if (step.kind === "add")
    for (const file of new Set([...step.entries.map((entry) => entry.file), ...(extraFiles ?? [])]))
      sessionDepths.push([file, stacks.localDepths.get(file) ?? 0]);
  if (stacks.undo.length >= historyLimit) stacks.trimmedUndoCount += 1;
  stacks.undo = [
    ...stacks.undo,
    {
      op: step,
      at: Date.now(),
      depths: sessionDepths,
      ...(boundKey !== undefined ? { bound: boundKey } : {}),
      ...(host.textEdit.current !== null && isTextEditHistoryKind(step.kind) ? { duringTextEdit: host.textEdit.current } : {}),
    },
  ].slice(-historyLimit);
  host.notify();
  if (boundKey !== undefined) {
    host.pendingRecords.current.get(boundKey)?.();
    host.pendingRecords.current.delete(boundKey);
  }
}

/** 应用一步历史时能操作的画板。 */
export interface HistoryFrame {
  setTweaks(values: Record<string, unknown>): void;
  flushPending(): unknown;
  dropRedo(): () => void;
}

/** 应用一步历史时用到的外部状态。 */
export interface ApplyHistoryHost {
  doc: { content(): { files: Record<string, unknown> } };
  frames: Ref<Map<string, HistoryFrame>>;
  savedManifest: Ref<CanvasManifest>;
  activePage: Ref<string>;
  switchPage(page: string, file?: string): void;
  persist(next: Partial<CanvasManifest>, base?: CanvasManifest): void;
}

/** 应用一步的结果：false 表示目标画板没打开，"nothing" 表示没有变化，"full" 表示批注已满。 */
export type ApplyHistoryOutcome = "nothing" | "full" | false | undefined;

/** 在作品里应用一步（撤销或重做）：按步骤类型恢复 Tweaks、清单变化、页面增删或画板文件增删。 */
export async function applyCanvasHistoryStep(
  host: ApplyHistoryHost,
  step: CanvasHistoryOp,
  direction: HistoryDirection,
): Promise<ApplyHistoryOutcome> {
  const manifest = host.savedManifest.current;
  const commitManifest = (next: Partial<CanvasManifest>, base: CanvasManifest = manifest): void => host.persist(next, base);
  if (step.kind === "tweak") {
    const frame = host.frames.current.get(step.file);
    if (!frame) return false;
    frame.setTweaks(direction === "undo" ? step.from : step.to);
    return;
  }
  if (step.kind !== "add" && step.kind !== "delete") {
    const changed = applyCanvasManifestHistory(manifest, step, direction);
    if (changed === "nothing" || changed === "full") return changed;
    if (step.kind === "page-add" && direction === "undo") {
      const repairedLaunch = repairCanvasLaunchAfterDeletion(manifest, emptyCanvasSelectionFiles, step.page.id);
      if (repairedLaunch !== undefined) step.launch = repairedLaunch;
    }
    if (step.kind === "page-add" && direction === "redo") {
      const restoredLaunch = compatibleRestoredCanvasLaunch(step.launch, manifest.launch);
      commitManifest(restoredLaunch !== undefined ? { ...changed, launch: restoredLaunch } : changed);
      delete step.launch;
      return;
    }
    commitManifest(changed);
    return;
  }
  return applyArtboardFileStep(host, manifest, commitManifest, step, direction);
}

/** 画板的增删：恢复时写回文件与清单，撤掉时删除文件并整理清单、切换页面。 */
async function applyArtboardFileStep(
  host: ApplyHistoryHost,
  manifest: CanvasManifest,
  commitManifest: (next: Partial<CanvasManifest>, base?: CanvasManifest) => void,
  step: ArtboardAddStep | ArtboardDeleteStep,
  direction: HistoryDirection,
): Promise<ApplyHistoryOutcome> {
  const isRestoring = step.kind === "delete" ? direction === "undo" : direction === "redo";
  const boardMoves = step.kind === "add" ? step.moves : undefined;
  const noteMoves = step.kind === "add" ? step.annMoves : undefined;
  const applyArtboardMoves = (artboards: CanvasArtboard[]): CanvasArtboard[] => {
    if (!boardMoves) return artboards;
    const targets = new Map(boardMoves.map((move) => [move.file, isRestoring ? move.to : move.from]));
    return artboards.map((artboard) => {
      const target = targets.get(artboard.file);
      return target ? { ...artboard, x: target.x, y: target.y } : artboard;
    });
  };
  const applyAnnotationMoves = <T extends { id: string }>(annotations: T[]): T[] => {
    if (!noteMoves) return annotations;
    const targets = new Map(noteMoves.map((move) => [move.id, isRestoring ? move.to : move.from]));
    return annotations.map((annotation) => {
      const target = targets.get(annotation.id);
      return target ? moveAnnotation(annotation, target.x, target.y) : annotation;
    });
  };
  const hasMoves = step.kind === "add" && ((step.moves?.length ?? 0) > 0 || (step.annMoves?.length ?? 0) > 0);

  if (!isRestoring && step.kind === "delete" && step.page !== undefined) {
    const page = step.page;
    if (!(manifest.pages ?? []).some((pageSpec) => pageSpec.id !== page.spec.id)) throw new Error("it is the only page left.");
    // 确认期间页里新出现的对象也一并带走
    const remaining = remainingCanvasPageObjects(
      manifest,
      page.spec.id,
      new Set(step.entries.map((deletedEntry) => deletedEntry.file)),
      new Set((step.anns ?? []).map((annotation) => annotation.spec.id)),
    );
    for (const remainingArtboard of remaining.artboards) {
      await host.frames.current.get(remainingArtboard.file)?.flushPending();
      const fileContent = (await getKvClient().get(projectFileKey(remainingArtboard.file))) ??
        host.doc.content().files[remainingArtboard.file] ?? "";
      step.entries.push({
        file: remainingArtboard.file,
        src: fileContent,
        spec: remainingArtboard,
        index: manifest.artboards.findIndex((loaded) => loaded.file === remainingArtboard.file),
      });
    }
    if (remaining.notes.length > 0)
      step.anns = [
        ...(step.anns ?? []),
        ...(manifest.annotations ?? []).flatMap((annotation, annotationIndex) =>
          remaining.notes.includes(annotation.id) ? [{ spec: annotation, index: annotationIndex }] : []),
      ];
  }
  if (!isRestoring) {
    const deletedFiles = new Set(step.entries.map((deletedEntry) => deletedEntry.file));
    if (manifest.cover !== undefined && deletedFiles.has(manifest.cover as string)) step.cover = manifest.cover;
    const launchAfterDeletion = repairCanvasLaunchAfterDeletion(
      manifest,
      deletedFiles,
      step.kind === "delete" ? step.page?.spec.id : undefined,
    );
    if (launchAfterDeletion !== undefined) step.launch = launchAfterDeletion;
  }
  const items = [...(manifest.annotations ?? [])];
  const annotationEntries = step.kind === "delete"
    ? (step.anns ?? [])
    : (step.anns ?? []).map((annotation, offset) => ({ spec: annotation, index: items.length + offset }));
  const missingAnnotationCount = isRestoring
    ? annotationEntries.filter((entry) => !items.some((existing) => existing.id === entry.spec.id)).length
    : 0;
  if (missingAnnotationCount > 0 && items.length + missingAnnotationCount > annotationLimit) return "full";
  if (isRestoring && step.kind === "delete" && step.page !== undefined) {
    const page = step.page;
    const pageStillListed = (manifest.pages ?? []).some((pageItem) => pageItem.id === page.spec.id);
    if (!(pageStillListed && page.relisted === true)) {
      if ((manifest.pages ?? []).length >= pageLimit)
        throw new Error("this canvas is at its page limit (" + String(pageLimit) + ").");
      // 页面 id 已被占用时换新 id 恢复
      if (pageStillListed) retargetCanvasPageHistory(step, createPageId(manifest.pages ?? [], true));
    }
  }
  const deletedPage = step.kind === "delete" ? step.page : undefined;

  if (isRestoring) {
    const isFirstPage = deletedPage !== undefined && deletedPage.index === 0;
    if (isFirstPage) items.splice(0, items.length, ...assignImplicitFirstCanvasPage(items, manifest.pages));
    const restoredArtboards = isFirstPage
      ? assignImplicitFirstCanvasPage(manifest.artboards, manifest.pages)
      : [...manifest.artboards];
    if (step.kind === "delete") {
      for (const artboardEntry of [...step.entries].sort((left, right) => left.index - right.index)) {
        if (!restoredArtboards.some((artboard) => artboard.file === artboardEntry.file))
          restoredArtboards.splice(Math.min(artboardEntry.index, restoredArtboards.length), 0, artboardEntry.spec);
      }
    } else restoredArtboards.push(...step.entries.map((addedEntry) => addedEntry.spec));
    for (const noteEntry of [...annotationEntries].sort((left, right) => left.index - right.index)) {
      if (!items.some((annotation) => annotation.id === noteEntry.spec.id))
        items.splice(Math.min(noteEntry.index, items.length), 0, noteEntry.spec);
    }
    const mergedLaunch = compatibleRestoredCanvasLaunch(step.launch, manifest.launch);
    commitManifest({
      ...manifest,
      artboards: applyArtboardMoves(restoredArtboards),
      ...(annotationEntries.length > 0 || hasMoves || isFirstPage ? { annotations: applyAnnotationMoves(items) } : {}),
      ...(step.cover !== undefined && (step.kind === "delete" || manifest.cover === undefined) ? { cover: step.cover } : {}),
      ...(deletedPage !== undefined ? { pages: restoreCanvasPageSpec(manifest.pages, deletedPage) } : {}),
      ...(mergedLaunch !== undefined ? { launch: mergedLaunch } : {}),
    });
    if (deletedPage !== undefined) deletedPage.relisted = true;
    if (step.kind === "add")
      for (const fileEntry of step.files ?? [])
        if ((host.doc.content().files[fileEntry.path] ?? fileEntry.src) === fileEntry.src)
          await getKvClient().set(projectFileKey(fileEntry.path), fileEntry.src);
    for (const artboardEntry of step.entries) await getKvClient().set(projectFileKey(artboardEntry.file), artboardEntry.src);
    if (deletedPage !== undefined) host.switchPage(deletedPage.spec.id);
    delete step.cover;
    delete step.launch;
    return;
  }

  for (const artboardEntry of step.entries) {
    await host.frames.current.get(artboardEntry.file)?.flushPending();
    await getKvClient().delete(projectFileKey(artboardEntry.file));
  }
  if (step.kind === "add")
    for (const fileEntry of step.files ?? [])
      if (host.doc.content().files[fileEntry.path] === fileEntry.src) await getKvClient().delete(projectFileKey(fileEntry.path));
  const latestManifest = host.savedManifest.current;
  const remainingPages = deletedPage !== undefined
    ? (latestManifest.pages ?? []).filter((pageItem) => pageItem.id !== deletedPage.spec.id)
    : [];
  const nextPageId = deletedPage !== undefined && remainingPages.length > 0 && host.activePage.current === deletedPage.spec.id
    ? (neighboringCanvasPageId(latestManifest.pages ?? [], deletedPage.spec.id) ?? remainingPages[0].id)
    : undefined;
  commitManifest(
    {
      ...latestManifest,
      artboards: applyArtboardMoves(
        latestManifest.artboards.filter((artboard) => !step.entries.some((removed) => removed.file === artboard.file)),
      ),
      ...(annotationEntries.length > 0 || hasMoves
        ? {
            annotations: applyAnnotationMoves(
              (latestManifest.annotations ?? []).filter(
                (annotation) => !annotationEntries.some((removed) => removed.spec.id === annotation.id),
              ),
            ),
          }
        : {}),
      ...(remainingPages.length > 0 ? { pages: remainingPages } : {}),
    },
    latestManifest,
  );
  if (deletedPage !== undefined) deletedPage.relisted = remainingPages.length === 0;
  if (nextPageId !== undefined) host.switchPage(nextPageId);
}

/** 执行撤销或重做时用到的外部状态。 */
export interface UndoRedoHost {
  showToast(message: unknown, kind?: unknown): void;
  say(message: string): void;
  hostGesturing: Ref<boolean>;
  notify(): void;
  applyToDocument(step: CanvasHistoryOp, direction: HistoryDirection): Promise<ApplyHistoryOutcome>;
  reachable(direction: HistoryDirection): ManifestHistoryEntry | null;
  applyBound(key: unknown, direction: HistoryDirection, onSkipped?: () => void): void;
  latestManifest: Ref<CanvasManifest>;
}

const historyStateLabels: Record<string, string> = {
  rename: "Artboard rename",
  resize: "Artboard resize",
  print: "Print mode change",
  paper: "Paper change",
  guides: "Layout guide change",
  radius: "Corner radius change",
  cover: "Thumbnail change",
  order: "Artboard order change",
  "ann-add": "New note",
  "ann-delete": "Note delete",
  "ann-move": "Note move",
  "ann-resize": "Note resize",
  "ann-text": "Note edit",
  "ann-spec": "Linked artboards",
  "ann-style": "Note style",
  "ann-box": "Shape move/resize",
  "ann-path": "Edit path",
  "ann-color": "Shape color",
  "ann-css": "Style",
  "ann-heads": "Arrowhead change",
  "ann-src": "Picture replace",
  "ann-crop": "Crop",
  "page-add": "Page change",
  "page-rename": "Page change",
  tweak: "Tweak",
};

/** 播报用的操作名；"undone." 或 "redone." 由调用方追加。 */
function historyActionLabel(op: CanvasHistoryOp, annotations: CanvasManifest["annotations"]): string {
  const countLabels = {
    move: [uiMessage("canvas.designCanvas.artboardMove"), uiMessage("canvas.designCanvas.artboardMoves")],
    add: [uiMessage("canvas.designCanvas.newArtboard"), uiMessage("canvas.designCanvas.newArtboards")],
    delete: [uiMessage("canvas.designCanvas.artboardDelete"), uiMessage("canvas.designCanvas.artboardDeletes")],
  };
  const withNotesLabels = { move: "Move", add: "Duplicate", delete: "Delete" };
  if (op.kind === "delete" && op.page !== undefined) return uiMessage("canvas.designCanvas.pageDelete");
  if (op.kind === "move" || op.kind === "add" || op.kind === "delete") {
    const affectedCount = op.kind === "move" ? op.moves.length : op.entries.length;
    if ((op.anns?.length ?? 0) > 0) return (op.kind === "add" && op.label) || withNotesLabels[op.kind];
    return affectedCount === 1 ? countLabels[op.kind][0] : String(affectedCount) + " " + countLabels[op.kind][1];
  }
  if ((op.kind === "ann-add" || op.kind === "ann-delete") && isShapeAnnotation(op.spec)) {
    const added = op.kind === "ann-add";
    if (op.spec.kind !== "image") return added ? uiMessage("canvas.designCanvas.newShape") : uiMessage("canvas.designCanvas.shapeDelete");
    if (op.spec.video !== undefined) return added ? uiMessage("canvas.designCanvas.newVideo") : uiMessage("canvas.designCanvas.videoDelete");
    return added ? uiMessage("canvas.designCanvas.newPicture") : uiMessage("canvas.designCanvas.pictureDelete");
  }
  if (op.kind === "transform") return op.label as string;
  if (op.kind === "ann-box" && "w" in op.from && "w" in op.to &&
    op.from.x === op.to.x && op.from.y === op.to.y && op.from.w === op.to.w && op.from.h === op.to.h) return "Rotate";
  if (op.kind === "ann-src" && (op.from.video !== undefined || op.to.video !== undefined))
    return uiMessage("canvas.designCanvas.videoReplace");
  if (op.kind === "ann-box") {
    const target = (annotations ?? []).find((source) => source.id === op.id && source.kind === "image");
    if (target) return target.video !== undefined
      ? uiMessage("canvas.designCanvas.videoMoveResize")
      : uiMessage("canvas.designCanvas.pictureMoveResize");
  }
  return historyStateLabels[op.kind];
}

/**
 * 执行一次撤销或重做：取出方向上可达的那一步并应用。
 * 返回 false 表示没有可达的步骤；返回 true 表示已处理（含正在应用、页面删除手势中而忽略）。
 * 应用失败或批注已满时把步骤放回原栈并提示；成功时把步骤放进对侧栈并播报具体操作。
 * linkedStepAlreadyApplied 为 true（画板内历史的联动步骤已先行应用）时，"没有变化"不播报，批注已满的提示改为"其余部分"。
 */
export function applyUndoRedoStep(
  stacks: ManifestHistoryStacks,
  host: UndoRedoHost,
  direction: HistoryDirection,
  linkedStepAlreadyApplied: boolean = false,
): boolean {
  if (stacks.applying) return true;
  const step = host.reachable(direction);
  if (!step) return false;
  if (step.op.kind === "delete" && step.op.page !== undefined && host.hostGesturing.current) return true;
  stacks.applying = step;
  const generationAtStart = stacks.generation;
  // 应用期间栈可能被整个替换，放回时要取当时的栈
  const sourceStack = (): ManifestHistoryEntry[] => (direction === "undo" ? stacks.undo : stacks.redo);
  const stepIndex = sourceStack().lastIndexOf(step);
  if (stepIndex >= 0) sourceStack().splice(stepIndex, 1);
  const putBackAndNotify = (message: unknown, toastKind: unknown): void => {
    stacks.applying = null;
    sourceStack().push(step);
    host.notify();
    host.showToast(message, toastKind);
  };
  const pageFailureMessage = (): string | undefined => {
    const deletedPage = step.op.kind === "delete" ? step.op.page : undefined;
    return deletedPage === undefined
      ? undefined
      : pageUndoFailureMessage(
          direction,
          deletedPage.relisted === true && (host.latestManifest.current.pages ?? []).some((pageItem) => pageItem.id === deletedPage.spec.id),
        );
  };
  host.applyToDocument(step.op, direction)
    .then((outcome) => {
      if (outcome === "full") {
        putBackAndNotify(
          clipboardActionFailureMessage(
            direction,
            annotationLimit,
            step.op.kind === "ann-add" || step.op.kind === "ann-delete" ? step.op.spec : undefined,
            pageFailureMessage(),
            linkedStepAlreadyApplied,
          ),
          "warning",
        );
        return;
      }
      if (outcome === "nothing") {
        stacks.applying = null;
        host.notify();
        const mode = canvasHistoryAnnouncementMode(direction, step.bound !== undefined, linkedStepAlreadyApplied);
        const announceNothingChanged = (): void => announce(NothingChangedThatStepNoLongerMessage());
        if (mode === "partner") host.applyBound(step.bound, direction, announceNothingChanged);
        else if (mode === "say") announceNothingChanged();
        return;
      }
      // 撤销删除后，恢复出来的画板按此刻的本地深度重记，避免立刻变成不可达
      const op = step.op;
      const sealedStep: ManifestHistoryEntry = op.kind === "delete" && direction === "undo"
        ? {
            ...step,
            depths: [
              ...step.depths.filter(([file]) => !op.entries.some((deletedEntry) => deletedEntry.file === file)),
              ...op.entries.map((restoredEntry): HistoryDepth => [restoredEntry.file, stacks.localDepths.get(restoredEntry.file) ?? 0]),
            ],
          }
        : step;
      if (direction === "redo" || stacks.generation === generationAtStart)
        (direction === "undo" ? stacks.redo : stacks.undo).push({ ...sealedStep, sealed: true });
      host.notify();
      host.say(
        outcome === false
          ? uiMessage("canvas.designCanvas.thatArtboardIsnTOpen")
          : historyActionLabel(op, host.latestManifest.current.annotations) + (direction === "undo" ? " undone." : " redone."),
      );
      stacks.applying = null;
      if (step.bound !== undefined && outcome !== false && stacks.generation === generationAtStart)
        host.applyBound(step.bound, direction);
    })
    .catch((error: unknown) => {
      const pageFailure = pageFailureMessage();
      putBackAndNotify(
        pageFailure !== undefined
          ? pageFailure + errorMessage(error)
          : uiMessage("canvas.designCanvas.couldnTUndoTheArtboard") + String(error),
        "error",
      );
    });
  return true;
}
