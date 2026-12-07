import { uiMessage } from "@minedesign/contracts/ui-messages";
import { artboardComponentName } from "../editor/html/dc-document";
import type { DcEditorModelInstance } from "../contracts/editor-model";
import { adoptModelAndRelocateSelection } from "../editor/model/adoption";
import { resetModelBaselines } from "../editor/model/model-state";
import { useDcModel } from "../editor/model/use-dc-model";
import { fileCapFailureMessage } from "../platform/file-content";
import { reactCanvasShape } from "./shape";
import { CanvasWorkingStateContext } from "./working-state";
import type { ModelHistoryKeeper } from "../contracts/editor-model";

/** 编辑会话事件处理器：由内嵌的编辑会话挂到同一个 ref 上，用到什么写什么。 */
interface FrameHoldHandlers {
  holdFrame?(kind?: string): boolean;
  heldComponent?(): string | null;
  onPushLive?(name: string): void;
  onBeforeMutate?(templateName?: string, mutationKey?: unknown, templateState?: unknown, shouldClearSelection?: unknown): void;
  onExternalReparse?(name: string, previousModel: unknown): void;
  onPendingPropsDropped?(name: string, props: unknown): void;
  onPendingPropsSettled?(name: string, props: unknown): void;
  onSavedAdopted?(name: string, options: unknown): void;
  onWriteError?(error: unknown): void;
  onTemplateRestored?(name: string, previousModel: unknown): void;
}

/** 选区跟随函数：把旧模板序号映射到新模型。 */
type SelectionRelocation = (ids: number[]) => (number | null)[];
/** 把选区跟随函数交给宿主，并可在首次就绪时校验。 */
type SelectionArm = (ids: number[], armOptions?: (ready: () => boolean) => void) => void;

interface ArtboardEditSessionOptions {
  file: string;
  hasLoadState: boolean;
  panelMounted: boolean;
  canEditPreview: boolean;
  editing: boolean;
  sessionEpoch?: number;
  onLocalEdit?(file: string): void;
  onHistoryPush?(file: string): void;
  onModelReparsed?(file: string, relocate: SelectionRelocation | null, arm: SelectionArm | null): void;
  showToast(message: string, type: "error"): void;
}

interface PendingAdoption {
  notify(stillValid: () => boolean): void;
  stillValid(model: DcEditorModelInstance | null | undefined): boolean;
}

/** Keep the preview and editor session aligned when a model changes or is written. */
export function useArtboardEditSession({
  file, hasLoadState, panelMounted, canEditPreview, editing, sessionEpoch,
  onLocalEdit, onHistoryPush, onModelReparsed, showToast,
}: ArtboardEditSessionOptions) {
  const frameHoldRef: { current: FrameHoldHandlers } = (0, reactCanvasShape.useRef)({});
  const frameUpdateCountRef: { current: number } = (0, reactCanvasShape.useRef)(0);
  const pendingAdoptions: { current: Map<string, PendingAdoption> } = (0, reactCanvasShape.useRef)(new Map());
  // CanvasWorkingStateContext 由 working-state 提供历史保管器；不在 Provider 内时为 null。
  const historyKeeper = (0, reactCanvasShape.useContext)(CanvasWorkingStateContext) as ModelHistoryKeeper | null;
  const modelEpoch = (0, reactCanvasShape.useRef)(historyKeeper?.peekEpoch(file));

  function adopt(name: string, previousModel: DcEditorModelInstance | null, install: () => void) {
    // 保持原实现：prev 为空时 adoption 跳过选区迁移，与原来一样。
    adoptModelAndRelocateSelection({
      adopt: install,
      own() {
        const state = componentSessionRef.current.state(name);
        return name === artboardComponentName(file) && state?.path === file ? state.model : undefined;
      },
      // adoption 内部先判空；类型声明 prev 非空，这里按原实现传入可能为空的值。
      prev: previousModel as DcEditorModelInstance,
      heldElsewhere() {
        const held = frameHoldRef.current.heldComponent?.();
        return held != null && held !== name;
      },
      pending: {
        drop() {
          pendingAdoptions.current.delete(name);
        },
        arm(notify: (ready: () => boolean) => void, stillValid: (model: DcEditorModelInstance) => boolean) {
          pendingAdoptions.current.set(name, { notify, stillValid });
        },
      },
      tellHost: (relocate: SelectionRelocation | null, arm: SelectionArm | null) => onModelReparsed?.(file, relocate, arm),
      log: (message: string, details: unknown) =>
        console.error("[artboard] adopting an outside edit: " + message + ":", details),
    });
  }

  const modelRuntime = useDcModel("appifact", file, {
    enabled: true,
    historyKeeper: historyKeeper ?? undefined,
    get historyEpoch() {
      return modelEpoch.current;
    },
    sessionHeld: panelMounted,
    get liveStore() {
      return hasLoadState || false;
    },
    onAdopted() {},
    onLocalEdit() {
      frameUpdateCountRef.current++;
      onLocalEdit?.(file);
    },
    holdPush: (name: string) => name === artboardComponentName(file) && frameHoldRef.current.holdFrame?.("push") === true,
    onPushLive(name: string) {
      frameUpdateCountRef.current++;
      frameHoldRef.current.onPushLive?.(name);
      const pending = pendingAdoptions.current.get(name);
      pendingAdoptions.current.delete(name);
      pending?.notify(() => pending.stillValid(componentSessionRef.current.state(name)?.model));
    },
    onBeforeMutate(name, options, context, held) {
      onHistoryPush?.(file);
      // 保持原实现：名为 undefined 时仍按原实现删除空键。
      if (held) pendingAdoptions.current.delete(name!);
      frameHoldRef.current.onBeforeMutate?.(name, options, context, held);
    },
    onExternalReparse(name: string, previous: DcEditorModelInstance | null) {
      frameUpdateCountRef.current++;
      adopt(name, previous, () => frameHoldRef.current.onExternalReparse?.(name, previous));
    },
    onPendingPropsDropped: (name: string, props: string[]) => frameHoldRef.current.onPendingPropsDropped?.(name, props),
    onPendingPropsSettled: (name: string, props: Record<string, string>) => frameHoldRef.current.onPendingPropsSettled?.(name, props),
    writes: {
      onSavedAdopted(name: string, options: string) {
        frameUpdateCountRef.current++;
        adopt(name, componentSessionRef.current.state(name)?.model ?? null, () =>
          frameHoldRef.current.onSavedAdopted?.(name, options),
        );
      },
      onWriteError(error: unknown) {
        const hold = frameHoldRef.current;
        if (hold.onWriteError) {
          hold.onWriteError(error);
        } else {
          showToast(fileCapFailureMessage(error) ??
            uiMessage("canvas.artboardFrame.couldnTSaveEditsIn") + file + " — focus that artboard to retry.", "error");
        }
      },
      onWriteConflict() {
        showToast(uiMessage("canvas.artboardFrame.saveConflictedWithAnotherChange"), "error");
      },
      onWriteReverted(_error: unknown, details: unknown) {
        showToast(fileCapFailureMessage(details) ?? uiMessage("canvas.artboardFrame.couldnTSaveThatChange"), "error");
      },
      awaitWriteClearance: async () => {},
    },
  });
  const componentSessionRef = (0, reactCanvasShape.useRef)(modelRuntime);
  componentSessionRef.current = modelRuntime;

  (0, reactCanvasShape.useEffect)(() => {
    if (
      (panelMounted || (canEditPreview && editing)) &&
      sessionEpoch !== undefined &&
      modelEpoch.current !== sessionEpoch
    ) {
      modelEpoch.current = sessionEpoch;
      resetModelBaselines(componentSessionRef.current);
    }
  }, [panelMounted, canEditPreview, editing, sessionEpoch]);

  return {
    frameHoldRef, frameUpdateCountRef, modelRuntime, componentSessionRef,
    clearPendingAdoptions: () => pendingAdoptions.current.clear(),
  };
}
