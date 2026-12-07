import type { PickerDropItem } from "../contracts/picker-bridge";
import type { DcEditorModelInstance } from "../editor/model/dc-editor-model";
import { equivalentDesignImportTags } from "./compilation-cache";
import { reactCanvasShape } from "./shape";
import { parseElementMoveSnapshot, parseGroupMoveSnapshot } from "../editor/clipboard/layout-snapshots";
import { emptyArtboardDropTarget } from "../editor/insert/drop-targets";
import { beginPickerMove, cancelPickerMove, clearPickerDropPlan, exitPickerMove, finishPickerMove, pickerMoveHold, planPickerDrop, returnPickerMove, settlePickerMove, touchPickerMove, updatePickerMove } from "../editor/picker/bridge";
import { createPreviewHandle } from "../preview/evaluation";
import { modelHasEmptyStage } from "./artboard-picker-selection";
import { canDropHtml, type ArtboardMoveOptions } from "./artboard-element-moves";
import type { SessionSelection } from "../contracts/canvas";

interface PickerPoint {
  x: number;
  y: number;
}

interface PickerRect extends PickerPoint {
  w: number;
  h: number;
}

function readMoveBounds(value: unknown): PickerRect | null {
  if (value === null || typeof value !== "object") return null;
  const bounds = value as Record<string, unknown>;
  const isCoordinate = (coordinate: unknown): coordinate is number =>
    typeof coordinate === "number" && Number.isFinite(coordinate) && Math.abs(coordinate) < 1e6;
  const { x, y, w, h } = bounds;
  return isCoordinate(x) && isCoordinate(y) && isCoordinate(w) && isCoordinate(h) ? { x, y, w, h } : null;
}

/** 一次移动起点：模板序号、起点矩形、放置模式与成员。 */
export interface PickerMoveStart {
  tids: number[];
  rect: PickerRect;
  mode: "abs" | "flow";
  members: { tid: number; tag: string; rect: PickerRect }[];
}

/** 移动中记录的指针修饰键。 */
interface PickerMoveModifiers {
  alt?: boolean;
  ctrl?: boolean;
  meta?: boolean;
  shift?: boolean;
}

function parseMoveStart(result: unknown, tid: number, allowedIds: readonly number[], readModel: () => DcEditorModelInstance | null | undefined): PickerMoveStart | null {
  if (result === null || typeof result !== "object") return null;
  const payload = result as Record<string, unknown>;
  const { tids, tag, mode, members } = payload;
  if (!Array.isArray(tids) || tids.length === 0 || tids.length > 500) return null;
  const validIds = tids.filter((id: unknown): id is number => Number.isInteger(id) && (id as number) >= 0);
  if (validIds.length !== tids.length || !validIds.every((id) => allowedIds.includes(id))) return null;
  const model = readModel();
  if (!model || validIds.some((id) => !model.element(id)) || typeof tag !== "string") return null;
  if (!equivalentDesignImportTags(model.tagName(tid)?.toLowerCase() ?? "", tag)) return null;
  const rect = readMoveBounds(payload.rect);
  if (!rect) return null;

  const parsedMembers: { tid: number; tag: string; rect: PickerRect }[] = [];
  if (Array.isArray(members)) {
    for (const member of members.slice(0, 500)) {
      if (member === null || typeof member !== "object" ||
        !Number.isInteger(member.tid) || !validIds.includes(member.tid) ||
        typeof member.tag !== "string" || !/^[a-z][a-z0-9-]{0,63}$/.test(member.tag) ||
        !equivalentDesignImportTags(model.tagName(member.tid)?.toLowerCase() ?? "", member.tag)) continue;
      const memberRect = readMoveBounds(member.rect);
      if (memberRect) parsedMembers.push({ tid: member.tid, tag: member.tag, rect: memberRect });
    }
  }
  return { tids: validIds, rect, mode: mode === "abs" ? "abs" : "flow", members: parsedMembers };
}

/** Drive the preview picker and validate move snapshots before they reach the model. */
export function useArtboardPickerMoves({
  iframeRef,
  componentSessionRef,
  artboardComponentId,
  resolveComponentState,
}: Omit<ArtboardMoveOptions, "previewFile">) {
  const moveStart = (0, reactCanvasShape.useCallback)(
    async (
      gestureKey: string,
      tid: number,
      point: PickerPoint | null,
      modifiers: PickerMoveModifiers,
      allowedIds: number[],
    ) => {
      const preview = createPreviewHandle(iframeRef.current);
      if (
        !preview ||
        !allowedIds.includes(tid) ||
        !(await componentSessionRef.current.ensureModel(artboardComponentId))
      ) return null;

      const raw = await beginPickerMove(preview, gestureKey, tid, point?.x ?? null, point?.y ?? null, modifiers);
      const parsed = parseMoveStart(raw, tid, allowedIds, () => componentSessionRef.current.state(artboardComponentId)?.model);
      if (parsed === null) cancelPickerMove(preview, gestureKey);
      return parsed;
    },
    [artboardComponentId],
  ),
  moveMove = (0, reactCanvasShape.useCallback)(
    (gestureKey: string, point: PickerPoint, modifiers: PickerMoveModifiers) => {
      const preview = createPreviewHandle(iframeRef.current);
      if (preview) updatePickerMove(preview, gestureKey, point.x, point.y, modifiers);
    },
    [],
  ),
  moveCancel = (0, reactCanvasShape.useCallback)((gestureKey: string) => {
    const preview = createPreviewHandle(iframeRef.current);
    if (preview) cancelPickerMove(preview, gestureKey);
  }, []),
  moveSettle = (0, reactCanvasShape.useCallback)(() => {
    const preview = createPreviewHandle(iframeRef.current);
    if (preview) settlePickerMove(preview);
  }, []),
  moveEnd = (0, reactCanvasShape.useCallback)(
    async (gestureKey: string, point: PickerPoint, modifiers: PickerMoveModifiers, fallback: number[]) => {
      const preview = createPreviewHandle(iframeRef.current);
      if (!preview) return null;
      const result = await finishPickerMove(preview, gestureKey, point.x, point.y, modifiers);
      return result == null || typeof result !== "object" || result.plan == null
        ? null
        : parseElementMoveSnapshot(result.plan, fallback);
    },
    [],
  ),
  stageIsEmpty = (0, reactCanvasShape.useCallback)(async () => {
    if (!(await componentSessionRef.current.ensureModel(artboardComponentId))) return false;
    const state = componentSessionRef.current.state(artboardComponentId);
    return state ? modelHasEmptyStage(state.model) : false;
  }, [artboardComponentId]),
  isFreeCanvas: (point?: string) => Promise<boolean> = (0, reactCanvasShape.useCallback)(
    async (point?: string): Promise<boolean> => {
      if (!(await componentSessionRef.current.ensureModel(artboardComponentId))) return false;
      let componentState = componentSessionRef.current.state(artboardComponentId);
      return (
        componentState != null &&
        emptyArtboardDropTarget(componentState.model, point) !=
          null
      );
    },
    [artboardComponentId],
  ),
  moveHost: (selection?: SessionSelection, point?: string) => Promise<boolean> = (0, reactCanvasShape.useCallback)(
    async (selection?: SessionSelection, point?: string): Promise<boolean> => {
      let previewHandle = createPreviewHandle(
        iframeRef.current,
      );
      return previewHandle
        ? pickerMoveHold(previewHandle, selection, point)
        : false;
    },
    [],
  ),
  moveExit: (reason: string) => void = (0, reactCanvasShape.useCallback)(
    (reason: string): void => {
      let previewHandle = createPreviewHandle(
        iframeRef.current,
      );
      previewHandle && exitPickerMove(previewHandle, reason);
    },
    [],
  ),
  moveReturn: (reason: string) => void = (0, reactCanvasShape.useCallback)(
    (reason: string): void => {
      let previewHandle = createPreviewHandle(
        iframeRef.current,
      );
      previewHandle && returnPickerMove(previewHandle, reason);
    },
    [],
  ),
  moveTouch: (touch: string) => void = (0, reactCanvasShape.useCallback)(
    (touch: string): void => {
      let previewHandle = createPreviewHandle(
        iframeRef.current,
      );
      previewHandle && touchPickerMove(previewHandle, touch);
    },
    [],
  ),
  dropPlanAt: (selection: SessionSelection | undefined, point: PickerPoint, movingMembers: PickerDropItem[], dropContext?: string) => Promise<{ container: number | null; landing: unknown[]; refused: number[] } | null> = (0, reactCanvasShape.useCallback)(
    async (
      selection: SessionSelection | undefined,
      point: PickerPoint,
      movingMembers: PickerDropItem[],
      dropContext?: string,
    ): Promise<{ container: number | null; landing: unknown[]; refused: number[] } | null> => {
      let previewHandle = createPreviewHandle(
        iframeRef.current,
      );
      if (!previewHandle || movingMembers.length > 500) return null;
      let dropPlan = await planPickerDrop(
          previewHandle,
          selection,
          point.x,
          point.y,
          movingMembers,
          dropContext,
        ),
        groupMovePlan = parseGroupMoveSnapshot(
          dropPlan,
          movingMembers.map((element: PickerDropItem): number => element.tid),
        );
      if (!groupMovePlan) return null;
      let model = (await componentSessionRef.current.ensureModel(
        artboardComponentId,
      ))
        ? resolveComponentState(artboardComponentId)
        : null;
      if (!model) return null;
      let refusedTids: number[] = [...groupMovePlan.refused],
        landingTids = groupMovePlan.landing.filter(
          (element): boolean => {
            let landingEntry: string =
                movingMembers.find(
                  (landing: PickerDropItem): boolean =>
                    landing.tid === element.tid,
                )?.tag ?? "div",
              dropPreview: boolean = canDropHtml(
                model.model,
                element,
                landingEntry,
                null,
              );
            dropPreview || refusedTids.push(element.tid);
            return dropPreview;
          },
        );
      return {
        container: groupMovePlan.container,
        landing: landingTids,
        refused: refusedTids,
      };
    },
    [resolveComponentState, artboardComponentId],
  ),
  dropPlanClear: (reason: string, force?: boolean) => void = (0, reactCanvasShape.useCallback)(
    (reason: string, force: boolean = false): void => {
      let previewHandle = createPreviewHandle(
        iframeRef.current,
      );
      previewHandle &&
        clearPickerDropPlan(previewHandle, reason, force);
    },
    [],
  );

  return {
    moveStart, moveMove, moveCancel, moveSettle, moveEnd,
    stageIsEmpty, isFreeCanvas, moveHost, moveExit, moveReturn, moveTouch,
    dropPlanAt, dropPlanClear,
  };
}
