import { cancelPickerLinkEdit } from "../picker/bridge";
import { relocateSelectedTextElement } from "../model/selection-relocation";
import { setPickerSelection } from "../picker/bridge";
import { uiMessage } from "@minedesign/contracts/ui-messages";
import { validateAttributeEdit } from "../attribute-validation";
import type { SessionSelection } from "../../contracts/canvas";
import type { PreviewFrame, PreviewTarget, Ref } from "./selection-state";
import type { EditorModelEntry } from "../../contracts/editor-model";
type TemplateState = EditorModelEntry;

/** 链接编辑读取的模板模型；只声明本模块用到的方法。 */
interface LinkEditModel {
  element(tid: number): unknown;
  tagName(tid: number): string | null;
  unwrapElement(tid: number): Element[] | null;
  restamp(): unknown;
  setAttribute(tid: number, name: string, value: string): unknown;
}

/** 模板的编辑状态：模型加撤销栈与路径。 */
type LinkEditTemplateState = import("../../contracts/editor-model").EditorModelEntry;

/** 链接编辑读取的打字静默调度器。 */
interface LinkEditQuietScheduler {
  shown(): unknown;
}

/** 属性校验结果；失败时带可展示的提示。 */
type AttributeEditResult =
  | { readonly ok: true; readonly value: string }
  | { readonly ok: false; readonly message: string };

export interface LinkEditDependencies {
  readonly feedback: {
    readonly incrementSessionEpoch: () => void;
    readonly showToast: (message: string) => void;
    readonly cacheFeedbackLabel: (label: string) => void;
  };
  readonly model: {
    readonly markModelDirty: (templateName: string) => void;
    readonly modelRef: Ref<{
      state(templateName: string): LinkEditTemplateState | null | undefined;
    }>;
    readonly pushLiveModel: (templateName: string, state: LinkEditTemplateState) => void;
    readonly rootName: string;
    readonly lastEditedTemplateRef: Ref<string | null>;
  };
  readonly view: {
    readonly onTextEditEndedRef: Ref<(() => void) | undefined>;
    readonly didAdoptTextEditModelRef: Ref<boolean>;
    readonly finishOpenTextEditRef: Ref<(shouldClassifyEdit?: boolean, onResolveEditedTid?: (tid: number | null | undefined) => void) => Promise<string | boolean | undefined>>;
    readonly typingQuietScheduler: LinkEditQuietScheduler;
    readonly getPreviewFrame: () => PreviewTarget | null | undefined;
    readonly previewFrameRef: Ref<PreviewFrame | null>;
  };
  readonly history: {
    readonly pushUndoEdit: (
      templateName: string,
      key: string,
      state: LinkEditTemplateState,
    ) => unknown;
    readonly revokeUndoEdit: (
      state: LinkEditTemplateState,
      didPushUndo: boolean,
      previousRedoEntries: import("../undo/history").UndoEntry[],
    ) => unknown;
  };
  readonly selection: {
    readonly selectElements: (
      templateName: string,
      tids: number[],
      tag?: string,
      instances?: number,
    ) => unknown;
    readonly setSelection: (selection: SessionSelection | null) => void;
    readonly advanceSelectionSequence: () => number;
  };
}

/**
 * 链接编辑结束时运行：结束画板内的文字编辑后，链接地址为空就拆掉 <a> 保留其内容，
 * 否则校验并改写 href，记录撤销、推送实时模型并重新选中；失败时提示重试。
 */
export async function commitLinkEditResult(
  deps: LinkEditDependencies,
  tid: number,
  templateName?: string | null,
  href?: string | null,
  source?: string,
): Promise<void> {
  if ((templateName || deps.model.rootName) !== deps.model.rootName) {
    const frameForCancel = deps.view.getPreviewFrame();
    frameForCancel && cancelPickerLinkEdit(frameForCancel);
    return;
  }
  const previewFrame = deps.view.getPreviewFrame();
  let resolvedTid: number | null = tid;
  const shownBox = deps.view.typingQuietScheduler.shown();
  deps.view.didAdoptTextEditModelRef.current = false;
  if (previewFrame) {
    await deps.view.finishOpenTextEditRef.current(
      undefined,
      (renderedState: unknown): void => {
        const latestModel = deps.model.modelRef.current.state(
          deps.model.rootName,
        )?.model;
        latestModel &&
          source === "frame" &&
          (resolvedTid = relocateSelectedTextElement(
            deps.view.typingQuietScheduler.shown() ?? shownBox,
            latestModel,
            tid,
            renderedState,
          ));
      },
    );
    deps.view.previewFrameRef.current?.blur();
    window.focus();
    deps.view.onTextEditEndedRef.current?.();
  }
  const docState = deps.model.modelRef.current.state(deps.model.rootName);
  if (
    deps.view.didAdoptTextEditModelRef.current
      ? source === "model"
      : resolvedTid === null
  ) {
    deps.feedback.showToast(
      href == null
        ? uiMessage("inspector.session.linkNotRemovedTryAgain")
        : uiMessage("inspector.session.linkNotChangedTryAgain"),
    );
    return;
  }
  if (!deps.view.didAdoptTextEditModelRef.current && resolvedTid !== null) {
    tid = resolvedTid;
  }
  if (
    !docState ||
    !docState.model.element(tid) ||
    docState.model.tagName(tid) !== "a"
  )
    return;
  if (href == null) {
    const redo = docState.redo;
    const undoEntry = deps.history.pushUndoEdit(
      deps.model.rootName,
      `link-unwrap-${Date.now()}`,
      docState,
    );
    const unwrappedElements = docState.model.unwrapElement(tid);
    if (!unwrappedElements) {
      // 运行时保证：撤销条目在写回路径里是布尔标记。
      deps.history.revokeUndoEdit(docState, undoEntry as boolean, redo);
      return;
    }
    docState.model.restamp();
    deps.model.lastEditedTemplateRef.current = deps.model.rootName;
    deps.model.pushLiveModel(deps.model.rootName, docState);
    deps.model.markModelDirty(deps.model.rootName);
    deps.feedback.incrementSessionEpoch();
    const unwrappedTids: number[] = unwrappedElements
      .map((element: Element): number =>
        parseInt(element.getAttribute("data-dc-tpl") ?? "-1", 10),
      )
      .filter((tidNumber: number): boolean => tidNumber >= 0);
    if (unwrappedTids.length > 0) {
      deps.selection.selectElements(deps.model.rootName, unwrappedTids);
    } else {
      previewFrame && setPickerSelection(previewFrame, null, null);
      deps.selection.advanceSelectionSequence();
      deps.selection.setSelection(null);
    }
    deps.feedback.cacheFeedbackLabel(`${docState.path}: removed link (kept content)`);
    return;
  }
  const hrefEdit = validateAttributeEdit("@href", href, [
    docState.model.tagName(tid),
  ]) as AttributeEditResult;
  if (!hrefEdit.ok) {
    deps.feedback.showToast(hrefEdit.message);
    return;
  }
  deps.history.pushUndoEdit(deps.model.rootName, `link-href-${tid}`, docState);
  docState.model.setAttribute(tid, "href", hrefEdit.value);
  deps.model.lastEditedTemplateRef.current = deps.model.rootName;
  deps.model.pushLiveModel(deps.model.rootName, docState);
  deps.model.markModelDirty(deps.model.rootName);
  deps.feedback.incrementSessionEpoch();
  deps.selection.selectElements(deps.model.rootName, [tid], "a", 1);
  previewFrame &&
    setTimeout((): void => setPickerSelection(previewFrame, [tid], deps.model.rootName), 120);
  deps.feedback.cacheFeedbackLabel(
    `${docState.path}: set link destination ${hrefEdit.value}`,
  );
}
