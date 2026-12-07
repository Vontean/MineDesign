import { canvasShapeReact as React } from "../../canvas/shape";
import { captureHistoryRebaseNow } from "../model/history-rebase";
import { finishPickerEdit } from "../picker/bridge";
import { classifyTextListEdit } from "../text/list-state";
import { SessionBusyError, UnsettledEditsError } from "./errors";
import type { TextEditState, TypingQuietScheduler } from "./picker-messages";
import type { PreviewTarget, Ref } from "./selection-state";
import type { PickerEditResult } from "../../contracts/picker-bridge";

/** 文字编辑收尾时读到的编辑状态，用于判断列表编辑是否需要分类。 */
interface CapturedEditState {
  readonly undoLength: number;
  readonly template: string;
  readonly pendingScript: unknown;
  readonly pendingProps: unknown;
  readonly pendingPropsJson: string;
}

interface SessionSettlementOptions {
  readonly getPreviewFrame: () => PreviewTarget | null | undefined;
  readonly readOnlyRef: Ref<boolean>;
  readonly pendingTextStateRef: Ref<TextEditState | null>;
  /** begin 登记一次待决的文字请求，返回的函数结束该登记。 */
  readonly pendingTextRequestCounter: { begin(hasPendingText: boolean): () => void };
  readonly modelRef: Ref<{ state(templateName: string): import("../../contracts/editor-model").EditorModelEntry | null | undefined }>;
  readonly rootName: string;
  readonly finishTextEdit: (edit: import("./text-edit").FinishedTextEdit) => unknown;
  readonly typingQuietScheduler: TypingQuietScheduler;
  readonly isReloadSuppressedRef: Ref<boolean>;
  readonly resolveReloadDecisionRef: Ref<unknown>;
  readonly hasUnsavedChanges: () => boolean;
  readonly flushSessionEdits: (options?: { eject?: boolean }) => Promise<unknown>;
  /** 外部持有的收敛入口；会话活跃时写入，卸载时清空。 */
  readonly settleSessionRef: Ref<(() => Promise<void>) | null> | undefined;
  readonly active: boolean;
}

/** 结束画板文字编辑、收敛保存并保护会话退出。 */
export function useSessionSettlement({
  getPreviewFrame,
  readOnlyRef,
  pendingTextStateRef,
  pendingTextRequestCounter,
  modelRef,
  rootName,
  finishTextEdit,
  typingQuietScheduler,
  isReloadSuppressedRef,
  resolveReloadDecisionRef,
  hasUnsavedChanges,
  flushSessionEdits,
  settleSessionRef,
  active,
}: SessionSettlementOptions) {
  let settlePromiseRef: Ref<Promise<void> | null> = (0, React.useRef)(null),
    finishOpenTextEdit = (0, React.useCallback)(
      async (shouldClassifyEdit?: boolean, onResolveEditedTid?: (tid: number | null | undefined) => void): Promise<string | boolean | undefined> => {
        let previewFrame = getPreviewFrame();
        if (!previewFrame || readOnlyRef.current) return shouldClassifyEdit && "none";
        pendingTextStateRef.current !== null &&
          captureHistoryRebaseNow();
        let endPendingTextRequest = pendingTextRequestCounter.begin(
          pendingTextStateRef.current !== null,
        );
        try {
          let pickerEdit: PickerEditResult | null = await finishPickerEdit(
            previewFrame,
          );
          onResolveEditedTid?.(
            pickerEdit && !("foreign" in pickerEdit) ? pickerEdit.tid : null,
          );
          if (shouldClassifyEdit) {
            if (!pickerEdit) return "none";
            if ("foreign" in pickerEdit) return "refused";
            let captureEditState = (): CapturedEditState | null => {
                let rootTemplateState = modelRef.current.state(rootName);
                return rootTemplateState
                  ? {
                      undoLength: rootTemplateState.undo.length,
                      template: rootTemplateState.model.serialize(),
                      pendingScript: rootTemplateState.pendingScript,
                      pendingProps: rootTemplateState.pendingProps,
                      pendingPropsJson: JSON.stringify(
                        rootTemplateState.pendingProps ?? null,
                      ),
                    }
                  : null;
              },
              editStateBeforeCommit = captureEditState();
            // 运行时保证：预览帧的文本编辑结果带完整编辑字段。
            finishTextEdit({
              type: "textEdit",
              ...pickerEdit,
            /* 预览帧回传的文本编辑结果带完整编辑字段，展开后就是 FinishedTextEdit。 */
            } as import("./text-edit").FinishedTextEdit);
            return classifyTextListEdit(editStateBeforeCommit, captureEditState());
          }
          pickerEdit &&
            !("foreign" in pickerEdit) &&
            // 运行时保证：预览帧的文本编辑结果带完整编辑字段。
            finishTextEdit({
              type: "textEdit",
              ...pickerEdit,
            /* 预览帧回传的文本编辑结果带完整编辑字段，展开后就是 FinishedTextEdit。 */
            } as import("./text-edit").FinishedTextEdit);
          return;
        } finally {
          endPendingTextRequest();
          pendingTextStateRef.current === null && typingQuietScheduler.boxClosed();
        }
      },
      [getPreviewFrame, finishTextEdit, rootName, pendingTextRequestCounter, typingQuietScheduler],
    ),
    settlePendingEdits: () => Promise<void> = (0,
    React.useCallback)(async (): Promise<void> => {
      if (isReloadSuppressedRef.current || resolveReloadDecisionRef.current !== null) return;
      if (settlePromiseRef.current) return settlePromiseRef.current;
      let settlePromise = (async (): Promise<void> => {
        await Promise.resolve();
        await finishOpenTextEdit();
        hasUnsavedChanges() &&
          (await flushSessionEdits({
            eject: true,
          }));
      })();
      settlePromiseRef.current = settlePromise;
      try {
        await settlePromise;
      } finally {
        settlePromiseRef.current = null;
      }
    }, [finishOpenTextEdit, flushSessionEdits, hasUnsavedChanges]),
    requireSettledEdits: () => Promise<void> = (0,
    React.useCallback)(async (): Promise<void> => {
      if (isReloadSuppressedRef.current || resolveReloadDecisionRef.current !== null)
        throw new SessionBusyError();
      let wasSettling = settlePromiseRef.current !== null;
      await settlePendingEdits();
      wasSettling && hasUnsavedChanges() && (await settlePendingEdits());
      if (hasUnsavedChanges()) throw new UnsettledEditsError();
    }, [settlePendingEdits, hasUnsavedChanges]);
  (0, React.useEffect)((): void | (() => void) => {
    if (settleSessionRef) {
      settleSessionRef.current = active ? requireSettledEdits : null;
      return (): void => {
        settleSessionRef.current = null;
      };
    }
  }, [settleSessionRef, active, requireSettledEdits]);
  let exitGuardPromiseRef: Ref<Promise<boolean> | null> = (0, React.useRef)(null),
    prepareSessionExit: () => Promise<boolean> = (0,
    React.useCallback)((): Promise<boolean> => {
      if (exitGuardPromiseRef.current) return exitGuardPromiseRef.current;
      isReloadSuppressedRef.current = true;
      let exitGuardPromise = (async (): Promise<boolean> => {
        try {
          await finishOpenTextEdit();
          !settlePromiseRef.current &&
            hasUnsavedChanges() &&
            flushSessionEdits().catch((): void => {});
          return true;
        } finally {
          isReloadSuppressedRef.current = false;
          exitGuardPromiseRef.current = null;
        }
      })();
      exitGuardPromiseRef.current = exitGuardPromise;
      return exitGuardPromise;
    }, [finishOpenTextEdit, flushSessionEdits, hasUnsavedChanges]);
  return { finishOpenTextEdit, prepareSessionExit };
}
