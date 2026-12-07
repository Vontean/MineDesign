import { reactChromeTheme as React } from "../../editor/chrome/theme";
import { equalPropValues } from "../../editor/components/prop-validation";
import { ModelModelStateLimit } from "../../editor/model/model-state";
import type { CanvasHistoryOp, CanvasManifest, HistoryDirection } from "../manifest-history";
import {
  applyCanvasHistoryStep,
  applyUndoRedoStep,
  createManifestHistoryStacks,
  recordCanvasHistoryStep,
  type ApplyHistoryHost,
  type HistoryFrame,
  type ManifestHistoryEntry,
  type ManifestHistoryStacks,
} from "./history";

type Ref<T> = { current: T };

/** 画板内历史的桥：作品级历史借它与画板内的撤销联动。 */
interface InlineHistoryBridge {
  busy(): boolean;
  headBound(direction: HistoryDirection): unknown;
  undo(): void;
  redo(): void;
}

interface ManifestHistoryOptions {
  doc: ApplyHistoryHost["doc"];
  manifest: CanvasManifest;
  latestManifest: Ref<CanvasManifest>;
  savedManifest: Ref<CanvasManifest>;
  page: Ref<string>;
  frames: Ref<Map<string, HistoryFrame>>;
  hostGesturing: Ref<boolean>;
  textEdit: Ref<unknown>;
  pendingRecords: Ref<Map<unknown, () => void>>;
  boundRecordMergers: Ref<Map<unknown, (step: CanvasHistoryOp) => void>>;
  switchPage(page: string, file?: string): void;
  persist(next: Partial<CanvasManifest>, base?: CanvasManifest): void;
  showToast(message: unknown, kind?: unknown): void;
  say(message: string): void;
  clearInlineRedo(): (() => void) | undefined;
  clearKeptRedo(): (() => void) | undefined;
  inlineHistory(): InlineHistoryBridge | null | undefined;
  whenReady(condition: () => boolean, action: () => void): void;
}

/**
 * 作品级历史：记录画板、页面与批注的变更，并以各画板本地历史的深度判断一步现在能否撤销。
 * 栈、深度与"正在应用"的状态由本 hook 保管，调用方只通过返回的操作使用。
 *
 * - record(step, excluded, extras?, bound?)：记录一步（清空重做栈）；excluded 是本步新建、不记深度的画板。
 * - recordTweak(file, before, after, merge?)：记录画板 Tweaks 的改动，短时间内同一项的连续改动并入一步。
 * - apply(direction, linkedStepAlreadyApplied?)：撤销或重做，返回是否已处理。
 * - reachable(direction)：该方向上现在可达的那一步，不可达时为 null。
 * - mark() / depth()：当前历史的指纹与总深度，用来判断两次读取之间历史是否变过。
 */
export function useCanvasManifestHistory(options: ManifestHistoryOptions) {
  const { useRef, useState, useCallback } = React;
  const stacksRef: Ref<ManifestHistoryStacks | null> = useRef(null);
  stacksRef.current ??= createManifestHistoryStacks();
  const stacks = stacksRef.current;
  const revokedPush: Ref<{ file: string; restore(): void } | null> = useRef(null);
  const markIds: Ref<WeakMap<ManifestHistoryEntry, number>> = useRef(new WeakMap());
  const nextMarkId: Ref<number> = useRef(1);
  const [revision, setRevision] = useState(0);
  const notify = useCallback(() => setRevision((previous: number) => previous + 1), []);

  const undoTip = useCallback(() => stacks.undo.at(-1), []);
  const removeUndoTip = useCallback(() => {
    stacks.undo.pop();
    notify();
  }, [notify]);
  const localDepth = useCallback((file: string) => stacks.localDepths.get(file) ?? 0, []);
  const adjustLocalDepth = useCallback((file: string, delta: number) => {
    stacks.localDepths.set(file, localDepth(file) + delta);
  }, [localDepth]);
  const invalidateRedo = useCallback(() => {
    const before = ++stacks.generation;
    revokedPush.current = null;
    const previousRedo = stacks.redo;
    stacks.redo = [];
    const rollsBack = [
      options.clearInlineRedo() ?? (() => {}),
      options.clearKeptRedo() ?? (() => {}),
    ];
    for (const frame of options.frames.current.values()) rollsBack.push(frame.dropRedo());
    if (previousRedo.length > 0) notify();
    return () => {
      if (stacks.generation === before) stacks.generation = before - 1;
      if (stacks.redo.length === 0) stacks.redo = previousRedo;
      for (const rollBack of rollsBack) rollBack();
      notify();
    };
  }, [notify]);
  const rememberLocalPush = useCallback((file: string) => {
    revokedPush.current = { file, restore: invalidateRedo() };
    adjustLocalDepth(file, 1);
  }, [invalidateRedo, adjustLocalDepth]);
  const revokeLocalPush = useCallback((file: string) => {
    const pending = revokedPush.current;
    revokedPush.current = null;
    if (pending?.file === file) pending.restore();
  }, []);
  const adjustForLocalEviction = useCallback((file: string, direction: HistoryDirection) => {
    const currentDepth = localDepth(file);
    const firstAffectedDepth = direction === "undo" ? currentDepth : currentDepth + 1;
    const entries = [...stacks.undo, ...stacks.redo, ...(stacks.applying ? [stacks.applying] : [])];
    for (const { depths } of entries) {
      for (const depth of depths) {
        if (depth[0] === file && depth[1] != null && depth[1] >= firstAffectedDepth) depth[1]--;
      }
    }
    notify();
    if (direction !== "redo") stacks.localDepths.set(file, currentDepth - 1);
  }, [localDepth, notify]);

  const { manifest, persist, switchPage, say, showToast, whenReady } = options;
  const record = useCallback((step: CanvasHistoryOp, excluded: Set<string>, extras?: Iterable<string>, bound?: unknown) =>
    recordCanvasHistoryStep(stacks, {
      pendingRecords: options.pendingRecords,
      boundRecordMergers: options.boundRecordMergers,
      textEdit: options.textEdit,
      manifest,
      notify,
      invalidateRedo,
    }, step, excluded, extras, bound), [manifest, notify, invalidateRedo]);

  const reachable = useCallback((direction: HistoryDirection) => {
    const entry = (direction === "undo" ? stacks.undo : stacks.redo).at(-1);
    if (!entry || entry.depths.some(([file, depth]) => localDepth(file) !== (depth ?? 0))) return null;
    return entry;
  }, [localDepth]);

  const recordTweak = useCallback((file: string, before: Record<string, unknown>, after: Record<string, unknown>, merge = true) => {
    const previous = undoTip();
    const changed = Object.keys(after);
    const key = changed.length === 1 ? changed[0] : undefined;
    const previousOp = previous?.op.kind === "tweak" ? previous.op : undefined;
    const priorKeys = previousOp ? Object.keys(previousOp.to) : [];
    if (merge && key !== undefined && previous && previousOp && !previous.sealed &&
      previousOp.file === file && priorKeys.length === 1 && priorKeys[0] === key &&
      Date.now() - previous.at < ModelModelStateLimit && reachable("undo") === previous) {
      previous.op = { ...previousOp, to: after };
      previous.at = Date.now();
      invalidateRedo();
      if (equalPropValues(previousOp.from[key], after[key])) removeUndoTip();
      return;
    }
    record({ kind: "tweak", file, from: before, to: after }, new Set<string>());
    const added = undoTip();
    if (!merge && added) added.sealed = true;
  }, [undoTip, reachable, record, invalidateRedo, removeUndoTip]);

  const discardBound = useCallback((key: unknown) => {
    function discard() {
      const previousLength = stacks.undo.length + stacks.redo.length;
      stacks.undo = stacks.undo.filter((step) => step.bound !== key);
      stacks.redo = stacks.redo.filter((step) => step.bound !== key);
      if (stacks.undo.length + stacks.redo.length !== previousLength) notify();
    }
    if (stacks.applying?.bound === key) whenReady(() => stacks.applying === null, discard);
    else discard();
  }, [whenReady, notify]);

  const applyToDocument = useCallback((step: CanvasHistoryOp, direction: HistoryDirection) => applyCanvasHistoryStep({
    doc: options.doc,
    frames: options.frames,
    switchPage,
    savedManifest: options.savedManifest,
    activePage: options.page,
    persist,
  }, step, direction), [persist, switchPage]);

  const applyBound = useCallback((key: unknown, direction: HistoryDirection, onSkipped?: () => void) => {
    const bridge = options.inlineHistory();
    if (!bridge) {
      onSkipped?.();
      return;
    }
    whenReady(() => !bridge.busy(), () => {
      if (bridge.headBound(direction) !== key) {
        onSkipped?.();
        return;
      }
      if (direction === "undo") bridge.undo();
      else bridge.redo();
    });
  }, [whenReady]);

  const apply = useCallback((direction: HistoryDirection, linkedStepAlreadyApplied = false) => applyUndoRedoStep(stacks, {
    showToast, say, hostGesturing: options.hostGesturing, notify,
    applyToDocument, reachable, applyBound, latestManifest: options.latestManifest,
  }, direction, linkedStepAlreadyApplied), [showToast, say, notify, applyToDocument, reachable, applyBound]);

  const mark = useCallback(() => {
    const tail = undoTip();
    if (tail && !markIds.current.has(tail)) markIds.current.set(tail, nextMarkId.current++);
    const depths = [...stacks.localDepths]
      .filter(([, depth]) => depth !== 0)
      .map(([file, depth]) => file + "=" + String(depth)).sort().join(",");
    const lastId = tail === undefined ? "" : String(markIds.current.get(tail));
    return String(stacks.undo.length) + ":" + lastId + "/" + String(stacks.redo.length) + "|" + depths + "#" + String(stacks.generation);
  }, [undoTip]);
  const depth = useCallback(() => stacks.trimmedUndoCount + stacks.undo.length +
    [...stacks.localDepths.values()].reduce((sum, count) => sum + count, 0), []);
  const isApplying = useCallback(() => stacks.applying !== null, []);

  return {
    revision,
    // 运行时保证：记录器只按步骤内容读取，调用方按各自更宽松的形状传入同一类步骤。
    record: record as (step: unknown, excluded: unknown, extras?: unknown, bound?: unknown) => void,
    recordTweak, apply, reachable, isApplying, discardBound,
    undoTip, removeUndoTip, invalidateRedo, notify, mark, depth,
    localDepth, adjustLocalDepth, rememberLocalPush, revokeLocalPush, adjustForLocalEviction,
  };
}
