import { sameTidList } from "../inspector/editor";
import { applyElementUndo } from "../undo/elements";
import { emitEditorEvent } from "../events/runtime";
import { setPickerSelection } from "../picker/bridge";
import type { ElementUndoState, UndoElementModel } from "../undo/elements";
import type { SessionSelection } from "../../contracts/canvas";
import type { PreviewTarget, Ref } from "./selection-state";

/** 撤销需要读写的元素模型与模板字段。 */
interface HistoryModel extends UndoElementModel {
  element(tid: number): Element | null | undefined;
}

interface HistoryTemplateState extends ElementUndoState {
  model: HistoryModel;
  readonly path: string;
}

/** 撤销时同步的组件属性状态。 */
interface HistoryDcProps {
  readonly values: Record<string, unknown>;
  setProp(prop: string, value: string | undefined): void;
}

interface StepSessionUndoRedoDependencies {
  readonly dcPropsRef: Ref<HistoryDcProps>;
  readonly incrementSessionEpoch: () => void;
  readonly markModelDirty: (templateName: string) => void;
  readonly modelRef: Ref<{ state(templateName: string): import("../../contracts/editor-model").EditorModelEntry | null | undefined }>;
  readonly onHistoryApply?: (direction: "undo" | "redo") => void;
  readonly onHistoryDrop?: (direction: "undo" | "redo") => void;
  readonly pushLiveModel: (templateName: string, state: import("../../contracts/editor-model").EditorModelEntry) => void;
  readonly readOnlyRef: Ref<boolean>;
  readonly rootName: string;
  readonly pendingPropSnapshotsRef: Ref<Record<string, unknown>>;
  readonly selectElements: (templateName: string, tids: number[], tag?: string, instances?: number, select?: boolean) => unknown;
  readonly setSelection: (selection: SessionSelection | null) => void;
  readonly selectionRef: Ref<SessionSelection | null>;
  readonly advanceSelectionSequence: () => number;
  readonly undoEditGroupRef: Ref<unknown>;
  readonly lastEditedTemplateRef: Ref<string | null>;
  readonly getPreviewFrame: () => PreviewTarget | null | undefined;
}

/** 在编辑会话中按撤销或重做时运行：回放元素模型的一步历史，同步组件属性值或脚本的暂存内容，推送实时模型、标脏并恢复该步对应的选中。 */
export function stepSessionUndoRedo(deps: StepSessionUndoRedoDependencies, direction?: "undo" | "redo"): void {
        if (deps.readOnlyRef.current) return;
        // 调用方只在撤销/重做动作中传入方向；缺失时原实现会在读取栈时抛错。
        let artboardName: string =
            deps.lastEditedTemplateRef.current ?? deps.selectionRef.current?.name ?? deps.rootName,
          modelState = deps.modelRef.current.state(artboardName);
        if (!modelState) return;
        let model = modelState.model,
          // 保持原实现：缺失时与原来一样抛错。
          stackLengthBefore = modelState[direction!].length,
          redoLengthBefore = modelState.redo.length,
          undoResult = applyElementUndo(modelState, direction!, {
            overrides: deps.dcPropsRef.current.values,
          });
        if (!undoResult) {
          deps.undoEditGroupRef.current = null;
          // 保持原实现：缺失时与原来一样抛错。
          if (modelState[direction!].length < stackLengthBefore) {
            if (direction === "undo")
              for (
                let redoLength = modelState.redo.length;
                redoLength < redoLengthBefore;
                redoLength++
              )
                deps.onHistoryDrop?.("redo");
            // 保持原实现：缺失时与原来一样抛错。
            deps.onHistoryDrop?.(direction!);
          }
          deps.incrementSessionEpoch();
          return;
        }
        // 保持原实现：缺失时与原来一样抛错。
        deps.onHistoryApply?.(direction!);
        deps.undoEditGroupRef.current = null;
        if (undoResult.kind === "prop") {
          if (undoResult.episode === "closed")
            delete deps.pendingPropSnapshotsRef.current[undoResult.prop];
          else if (undoResult.episode === "reopened") {
            let dcProps = deps.dcPropsRef.current;
            deps.pendingPropSnapshotsRef.current[undoResult.prop] = Object.hasOwn(
              dcProps.values,
              undoResult.prop,
            )
              ? {
                  had: true,
                  value: dcProps.values[undoResult.prop],
                }
              : {
                  had: false,
                };
          }
          deps.dcPropsRef.current.setProp(undoResult.prop, undoResult.liveValue);
          deps.markModelDirty(artboardName);
          deps.incrementSessionEpoch();
          return;
        }
        if (undoResult.kind === "script") {
          emitEditorEvent("dc-update", {
            name: artboardName,
            path: modelState.path,
            kind: "js",
            content: undoResult.js,
            streaming: false,
            viewportKey: "dc-model",
          });
          deps.markModelDirty(artboardName);
          deps.incrementSessionEpoch();
          return;
        }
        deps.pushLiveModel(artboardName, modelState);
        deps.markModelDirty(artboardName);
        let currentSelection = deps.selectionRef.current;
        if (currentSelection?.name === artboardName) {
          let validTids: number[] = modelState.model.sameSkeleton(model)
            ? currentSelection.tids.filter(
                (tid: number): boolean =>
                  modelState.model.element(tid) != null,
              )
            : [];
          if (validTids.length > 0) {
            deps.selectElements(artboardName, validTids, undefined, undefined, true);
            let pickerTarget = deps.getPreviewFrame();
            pickerTarget &&
              setTimeout((): void => {
                let latestSelection = deps.selectionRef.current;
                latestSelection?.name === currentSelection.name &&
                  sameTidList(
                    latestSelection.tids,
                    validTids,
                  ) &&
                  setPickerSelection(
                    pickerTarget,
                    validTids,
                    currentSelection.name,
                  );
              }, 60);
          } else {
            deps.advanceSelectionSequence();
            deps.setSelection(null);
            let pickerTarget = deps.getPreviewFrame();
            pickerTarget && setPickerSelection(pickerTarget, null, null);
          }
        }
        deps.incrementSessionEpoch();
      }
