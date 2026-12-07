import { emitEditorEvent } from "../editor/events/runtime";
import { applyElementUndo, type ElementUndoState } from "../editor/undo/elements";
import { trimUndoHistory } from "../editor/undo/history";
import { reactCanvasShape } from "./shape";

type HistoryDirection = "undo" | "redo";

/** 画板组件的编辑会话状态：撤销历史加上写回与实时预览需要的字段。 */
interface ComponentHistoryState extends Omit<ElementUndoState, "liveStampsStale"> {
  /** 编辑模型里是可选项；应用撤销前总会写入布尔值。 */
  liveStampsStale?: boolean;
  dirty: boolean;
  path: string;
  stampGen?: number;
}

/** 编辑会话里历史应用要用到的写回与实时预览操作。 */
interface ComponentSession {
  writeNow(name: string): Promise<unknown>;
  pushLive(name: string): void;
}

interface ArtboardHistoryOptions {
  artboardComponentId: string;
  previewFile: string;
  componentSessionRef: { current: ComponentSession };
  resolveComponentState(name: string): ComponentHistoryState | null | undefined;
  tweakPropertiesRef: { current: { values: Record<string, unknown>; setProp(prop: string, value: string | undefined): void } };
  panelMountedRef: { current: boolean };
  frameHoldRef: { current: { onTemplateRestored?(name: string, previousModel: unknown): void } };
  onHistoryApply?(file: string, direction: HistoryDirection): void;
  onHistoryDrop?(file: string, direction: HistoryDirection): void;
}

/**
 * 把作品级历史的操作接到一块画板的编辑会话与实时预览上。
 *
 * - getUndoDepth / getRedoDepth / getUndoFloor：画板自己撤销栈、重做栈的长度与已被挤出的条数；会话不存在时为 null。
 * - trimUndoHistoryForComponent(count)：从最旧一端裁掉 count 条撤销条目，并计入已被挤出的条数。
 * - dropRedoHistory(historyIndex?)：按作品级历史的位置裁剪重做栈，只留靠近栈顶的那部分；
 *   不给 historyIndex 时全部丢掉。返回撤回函数，仅在重做栈仍为空时恢复原样。
 * - flushPendingWrites()：等待待写入的改动写回文件。
 * - applyHistoryEntry(name, direction)：应用该画板一步撤销或重做，成功返回 true；
 *   栈空、条目失效或写回失败返回 false。条目被丢弃时通过 onHistoryDrop 通知，成功时通过 onHistoryApply 通知。
 */
export function useArtboardHistory({
  artboardComponentId,
  previewFile,
  componentSessionRef,
  resolveComponentState,
  tweakPropertiesRef,
  panelMountedRef,
  frameHoldRef,
  onHistoryApply,
  onHistoryDrop,
}: ArtboardHistoryOptions) {
  const getUndoDepth = (0, reactCanvasShape.useCallback)(
    (): number | null => resolveComponentState(artboardComponentId)?.undo.length ?? null,
    [resolveComponentState, artboardComponentId],
  );
  const getUndoFloor = (0, reactCanvasShape.useCallback)((): number | null => {
    const state = resolveComponentState(artboardComponentId);
    return state ? state.undoFloor ?? 0 : null;
  }, [resolveComponentState, artboardComponentId]);
  const getRedoDepth = (0, reactCanvasShape.useCallback)(
    (): number | null => resolveComponentState(artboardComponentId)?.redo.length ?? null,
    [resolveComponentState, artboardComponentId],
  );
  const trimUndoHistoryForComponent = (0, reactCanvasShape.useCallback)((keepCount: number) => {
    const state = resolveComponentState(artboardComponentId);
    if (state) trimUndoHistory(state, keepCount);
  }, [resolveComponentState, artboardComponentId]);
  const dropRedoHistory = (0, reactCanvasShape.useCallback)((historyIndex?: number) => {
    const state = resolveComponentState(artboardComponentId);
    if (!state?.redo.length) return () => {};
    const redo = state.redo;
    const dropCount = historyIndex === undefined ? 0 : historyIndex - 1 - state.undo.length;
    if (dropCount < 0 || dropCount >= redo.length) return () => {};
    state.redo = redo.slice(redo.length - dropCount);
    return () => {
      if (state.redo.length === 0) state.redo = redo;
    };
  }, [resolveComponentState, artboardComponentId]);
  const flushPendingWrites = (0, reactCanvasShape.useCallback)(async () => {
    await componentSessionRef.current.writeNow(artboardComponentId);
  }, [artboardComponentId, previewFile]);

  const applyHistoryEntry = (0, reactCanvasShape.useCallback)(
    async (name: string, direction: HistoryDirection) => {
      const state = resolveComponentState(name);
      if (!state) return false;
      const depth = state[direction].length;
      const redoDepth = state.redo.length;
      const previousModel = state.model;
      // 保持原实现：撤销前 liveStampsStale 已由编辑会话写成布尔值。
      const restored = applyElementUndo(state as ComponentHistoryState & { liveStampsStale: boolean }, direction, { overrides: tweakPropertiesRef.current.values });
      if (!restored) {
        if (state[direction].length < depth) {
          if (direction === "undo") {
            for (let index = state.redo.length; index < redoDepth; index++) {
              onHistoryDrop?.(previewFile, "redo");
            }
          }
          onHistoryDrop?.(previewFile, direction);
        }
        return false;
      }

      onHistoryApply?.(previewFile, direction);
      if (restored.kind === "prop" || restored.kind === "script") {
        if (restored.kind === "prop") {
          tweakPropertiesRef.current.setProp(restored.prop, restored.liveValue);
        } else {
          emitEditorEvent("dc-update", {
            name,
            path: state.path,
            kind: "js",
            content: restored.js,
            streaming: false,
            viewportKey: "dc-model",
          });
        }
        state.dirty = true;
        return panelMountedRef.current ? true : (await componentSessionRef.current.writeNow(name)) !== "failed";
      }

      state.dirty = true;
      if (!panelMountedRef.current) componentSessionRef.current.writeNow(name);
      state.stampGen = (state.stampGen ?? -1) + 1;
      state.liveStampsStale = false;
      componentSessionRef.current.pushLive(name);
      frameHoldRef.current.onTemplateRestored?.(name, previousModel);
      return (await componentSessionRef.current.writeNow(name)) !== "failed";
    },
    [],
  );

  return {
    getUndoDepth, getUndoFloor, getRedoDepth, trimUndoHistoryForComponent,
    dropRedoHistory, flushPendingWrites, applyHistoryEntry,
  };
}
