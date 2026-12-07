import { textUpdatedMessage } from "../accessibility/announcements";
import { emptyTextBoxRemovedMessage } from "../accessibility/announcements";
import { ClipboardLayoutSnapshotsScriptStyleXmpSet } from "../clipboard/layout-snapshots";
import { DcLinkNewAttribute } from "../picker/runtime-script";
import { announce } from "../accessibility/announcer";
import { collectTemplateTextValues } from "../components/text-edits";
import { emitEditorEvent } from "../events/runtime";
import { getDcPropsJson } from "../html/dc-props";
import { isOtherSelection } from "../model/selection-relocation";
import { normalizeComponentPropEdit } from "../components/props";
import { normalizeComponentTextEdit } from "../components/text-edits";
import { parseDcHtmlDocument } from "../html/dc-document";
import { placeholderTextElement } from "../text/placeholder";
import { quoteScriptString } from "../code/script-literals";
import { relocateTextEditTarget } from "../model/selection-relocation";
import { sanitizePastedHtml } from "../clipboard/html-sanitization";
import { selectionReadyAnnouncement } from "../accessibility/announcements";
import { setPickerSelection } from "../picker/bridge";
import { tokenizeScriptLiterals } from "../code/script-literals";
import { uiMessage } from "@minedesign/contracts/ui-messages";
import type { ComponentTextOption } from "../components/text-edits";
import type { PropMetadataMap } from "../components/props";
import type { SessionSelection } from "../../contracts/canvas";
import type { TypingQuietScheduler } from "./picker-messages";
import type { PreviewFrame, PreviewTarget, Ref } from "./selection-state";

/** 脚本字面量 token；start/end 是原脚本中的范围，quote 是引号类型。 */
interface ScriptLiteralToken {
  readonly start: number;
  readonly end: number;
  readonly quote: string;
  readonly value: string;
}

/** 导入组件的文字目标：key 标明文字位置，words 是编辑前的文字。 */
interface TextEditImportTarget {
  readonly key: string;
  readonly words: string;
}

/** 组件属性文字目标：prop 是属性名，value 是编辑前的值。 */
interface TextEditPropTarget {
  readonly prop: string;
  readonly value: string;
}

/** 脚本字符串目标：范围、引号和编辑前的值用于确认脚本没有被改动。 */
interface TextEditScriptTarget extends ScriptLiteralToken {}

/** 画板完成一次文字编辑后提交的载荷。 */
export interface FinishedTextEdit {
  readonly tid: number;
  readonly name?: string | null;
  readonly html?: string | null;
  readonly text?: string | null;
  readonly importTarget?: TextEditImportTarget;
  readonly propTarget?: TextEditPropTarget;
  readonly scriptTarget?: TextEditScriptTarget;
  readonly restarted?: boolean;
}

/** 文字编辑读取的模板模型；只声明本模块用到的方法。 */
export interface TextEditModel {
  element(tid: number): unknown;
  rebuild(html: string): TextEditModel;
  serialize(): string;
  importTextTargets(tid: number, importOptions: Set<string>): ComponentTextOption[];
  isTextEditable(tid: number): boolean;
  tagName(tid: number): string | null;
  text(tid: number): string | null;
  setText(tid: number, text: string): unknown;
  setAttribute(tid: number, name: string, value: string): unknown;
  setInnerHtml(tid: number, html: string): unknown;
  takeMarkerAttr(attributeName: string, tid: number): number | null;
  setTagName(tid: number, tag: string): unknown;
  removeElement(tid: number): unknown;
}

/** 模板的编辑状态：模型加待写回的脚本与组件属性。 */
import type { EditorModelEntry } from "../../contracts/editor-model";
import type { PropUndoEntry, ScriptUndoEntry, UndoEntry } from "../undo/history";
/** 模板的编辑状态：直接使用契约里的模型条目。 */
export type TemplateState = EditorModelEntry;

/** 组件实例属性面板的当前数据。 */
export interface ComponentPropsState {
  readonly propsMeta: PropMetadataMap;
  readonly values: Record<string, unknown>;
  setProp(name: string, value: string): void;
}

/** 首次编辑某个属性前的快照，用于撤销时恢复面板原值。 */
type PendingPropSnapshot =
  | { readonly had: true; readonly value: string }
  | { readonly had: false };

/** 打字静默调度器在文字编辑里用到的部分。 */
interface TextEditQuietScheduler extends TypingQuietScheduler {
  owes(): boolean;
  shown(): unknown;
  newBox(): number | null;
}

export interface TextEditDependencies {
  readonly model: {
    readonly dcPropsRef: Ref<ComponentPropsState>;
    readonly markModelDirty: (templateName: string, options?: { readonly now?: boolean }) => void;
    readonly modelRef: Ref<{
      state(templateName: string): import("../../contracts/editor-model").EditorModelEntry | null | undefined;
    }>;
    readonly pushLiveModel: (templateName: string, state: import("../../contracts/editor-model").EditorModelEntry) => void;
    readonly readOnlyRef: Ref<boolean>;
    readonly rootName: string;
    readonly lastEditedTemplateRef: Ref<string | null>;
  };
  readonly feedback: {
    readonly incrementSessionEpoch: () => void;
    readonly showToast: (message: string) => void;
  };
  readonly view: {
    readonly onTextEditEndedRef: Ref<(() => void) | undefined>;
    readonly pendingTextTargetTidRef: Ref<number | null>;
    readonly didAdoptTextEditModelRef: Ref<boolean>;
    readonly typingQuietScheduler: TextEditQuietScheduler;
    readonly getPreviewFrame: () => PreviewTarget | null | undefined;
    readonly previewFrameRef: Ref<PreviewFrame | null>;
  };
  readonly history: {
    readonly pendingPropSnapshotsRef: Ref<Record<string, PendingPropSnapshot>>;
    readonly pushUndoEdit: (templateName: string, key: string, state: import("../../contracts/editor-model").EditorModelEntry, detail?: unknown) => unknown;
    readonly combineUndoEdit: (
      templateName: string,
      key: string,
      state: import("../../contracts/editor-model").EditorModelEntry,
      detail: PropUndoEntry | ScriptUndoEntry,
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
    readonly selectionRef: Ref<SessionSelection | null>;
    readonly advanceSelectionSequence: () => number;
    readonly getLatestSelection: () => SessionSelection | null | undefined;
    readonly isCurrentSelection: (templateName: string, selectedTids: number[]) => boolean;
    readonly requestPickerSelectionSync: () => void;
    readonly clearSelection: () => void;
  };
}

/** 三个写回函数共享的已定位编辑现场。 */
export interface TextEditWritebackContext {
  readonly deps: TextEditDependencies;
  readonly docState: EditorModelEntry;
  /** 编辑开始时定位到的模型；写回前可能被 adoptModel 重建并换成 docState.model。 */
  readonly model: TextEditModel;
  readonly edit: FinishedTextEdit;
  /** 非空表示这次编辑来自导入组件的文字。 */
  readonly templateTextValues: Set<string> | null;
  readonly owesSync: boolean;
  readonly isNewBox: boolean;
  readonly announceEdit: (message: string) => void;
  readonly adoptModel: () => void;
  readonly currentSelection: () => SessionSelection | null;
  readonly reselect: () => void;
  readonly reselectAndHighlight: () => void;
}

/** 从作品源码里取脚本；没有 dc 文档时为空串。 */
function documentScript(source: string): string {
  const parsed = parseDcHtmlDocument(source) as { js?: string } | null | undefined;
  return parsed?.js ?? "";
}

/** 编辑前的脚本内容：有未写回的脚本时用它，否则取作品源码里的脚本。 */
function currentScript(docState: EditorModelEntry): string {
  return docState.pendingScript ?? documentScript(docState.src);
}

/**
 * 写回普通元素文字：导入组件的文字改写模型文字或属性；普通文字改写内部 HTML 或纯文字。
 * 空占位文字框会被移除，取消选中并播报。只更新与编辑结果相关的副作用。
 */
export function writeElementText(context: TextEditWritebackContext): void {
  const { deps, docState, model, edit, templateTextValues } = context;
  if (templateTextValues) {
    const importTarget = edit.importTarget;
    if (!importTarget) return;
    const importEdit = normalizeComponentTextEdit(
      importTarget,
      edit.text,
      model.importTextTargets(edit.tid, templateTextValues),
    );
    if (importEdit.kind === "drop" || importEdit.kind === "noop") return;
    if (importEdit.kind !== "commit") {
      deps.feedback.showToast(
        importEdit.kind === "toolong"
          ? uiMessage("inspector.session.tooMuchTextTryFewer")
          : uiMessage("inspector.session.yourWordsWerenTKept"),
      );
      deps.feedback.incrementSessionEpoch();
      return;
    }
    const { key: importKey, text: importText } = importEdit;
    deps.history.pushUndoEdit(
      deps.model.rootName,
      `textedit-import-${edit.tid}-${importKey}`,
      docState,
    );
    context.adoptModel();
    importKey === "__text"
      ? docState.model.setText(edit.tid, importText)
      : docState.model.setAttribute(edit.tid, importKey.slice(1), importText);
    deps.model.lastEditedTemplateRef.current = deps.model.rootName;
    deps.model.pushLiveModel(deps.model.rootName, docState);
    deps.model.markModelDirty(deps.model.rootName, {
      now: true,
    });
    deps.feedback.incrementSessionEpoch();
    context.announceEdit(textUpdatedMessage());
    const selection = context.currentSelection();
    const previewFrame = deps.view.getPreviewFrame();
    if (selection && previewFrame)
      setTimeout((): void => {
        deps.selection.isCurrentSelection(selection.name, selection.tids) &&
          setPickerSelection(previewFrame, selection.tids, selection.name);
      }, 60);
    if (selection) deps.selection.selectElements(deps.model.rootName, [...selection.tids]);
    return;
  }

  const currentText = model.text(edit.tid);
  const rawHtml = edit.html ?? "";
  const cleanHtml: string = rawHtml.includes("<")
    ? sanitizePastedHtml(rawHtml)
    : rawHtml;
  const newPlainText = edit.text ?? "";
  const isEmpty =
    newPlainText.trim() === "" && !/<(img|svg|video|iframe)/i.test(cleanHtml);
  if (isEmpty && (model !== docState.model || context.isNewBox)) return;
  const placeholderTid: number | null = placeholderTextElement(
    docState.model,
    deps.view.pendingTextTargetTidRef.current,
  );
  deps.view.pendingTextTargetTidRef.current === edit.tid &&
    (deps.view.pendingTextTargetTidRef.current = null);
  if (placeholderTid === edit.tid && isEmpty) {
    deps.history.pushUndoEdit(deps.model.rootName, `textedit-${edit.tid}`, docState);
    docState.model.removeElement(edit.tid);
    docState.model = docState.model.rebuild(docState.model.serialize());
    context.owesSync && deps.selection.requestPickerSelectionSync();
    deps.model.lastEditedTemplateRef.current = deps.model.rootName;
    deps.model.pushLiveModel(deps.model.rootName, docState);
    deps.model.markModelDirty(deps.model.rootName, {
      now: true,
    });
    const previewFrame = deps.view.getPreviewFrame();
    previewFrame && setPickerSelection(previewFrame, null, null);
    deps.selection.advanceSelectionSequence();
    deps.selection.setSelection(null);
    deps.feedback.incrementSessionEpoch();
    context.announceEdit(emptyTextBoxRemovedMessage());
    return;
  }
  const hasHtmlMarkup = /<[a-z][\s\S]*>/i.test(cleanHtml);
  if (!hasHtmlMarkup && newPlainText === currentText) {
    deps.model.pushLiveModel(deps.model.rootName, docState);
    context.reselect();
    return;
  }
  deps.history.pushUndoEdit(deps.model.rootName, `textedit-${edit.tid}`, docState);
  context.adoptModel();
  docState.model.tagName(edit.tid) === "p" &&
    /<(ul|ol|div|p|h[1-6]|blockquote|pre|table)\b/i.test(cleanHtml) &&
    docState.model.setTagName(edit.tid, "div");
  let newLinkTid: number | null = null;
  hasHtmlMarkup || currentText == null
    ? (docState.model.setInnerHtml(edit.tid, cleanHtml),
      (docState.model = docState.model.rebuild(docState.model.serialize())),
      (newLinkTid = docState.model.takeMarkerAttr(DcLinkNewAttribute, edit.tid)),
      context.owesSync &&
        edit.restarted !== true &&
        (deps.selection.requestPickerSelectionSync(),
        newLinkTid == null &&
          isOtherSelection(
            deps.selection.getLatestSelection(),
            deps.model.rootName,
            edit.tid,
          ) &&
          deps.selection.clearSelection()))
    : docState.model.setText(edit.tid, newPlainText);
  deps.model.lastEditedTemplateRef.current = deps.model.rootName;
  deps.model.pushLiveModel(deps.model.rootName, docState);
  deps.model.markModelDirty(deps.model.rootName, {
    now: true,
  });
  deps.feedback.incrementSessionEpoch();
  context.announceEdit(textUpdatedMessage());
  if (newLinkTid != null) {
    const linkTid: number = newLinkTid;
    const previewFrame = deps.view.getPreviewFrame();
    previewFrame &&
      setTimeout((): void => {
        (!context.owesSync || deps.selection.isCurrentSelection(deps.model.rootName, [linkTid])) &&
          setPickerSelection(previewFrame, [linkTid], deps.model.rootName);
      }, 60);
    deps.selection.selectElements(deps.model.rootName, [linkTid], "a", 1);
    return;
  }
  context.reselectAndHighlight();
}

/** 把组件实例的属性文字写回面板数据与待提交属性，并合并撤销记录。 */
export function writeComponentProp(context: TextEditWritebackContext): void {
  const { deps, docState, edit } = context;
  const propTarget = edit.propTarget;
  if (!propTarget) return;
  const current = deps.model.dcPropsRef.current;
  const propEdit = normalizeComponentPropEdit(
    propTarget,
    edit.text,
    current.propsMeta,
    current.values,
  );
  if (propEdit.kind === "drop" || propEdit.kind === "noop") return;
  if (propEdit.kind === "toolong") {
    deps.feedback.showToast(uiMessage("inspector.session.thatTextIsTooLong"));
    deps.feedback.incrementSessionEpoch();
    return;
  }
  if (propEdit.kind === "refuse") {
    deps.feedback.showToast(
      uiMessage("inspector.session.theComponentSPropsChanged"),
    );
    deps.feedback.incrementSessionEpoch();
    return;
  }
  const { prop: propName, text: propText } = propEdit;
  const isFirstPropEdit = !Object.hasOwn(docState.pendingProps ?? {}, propName);
  isFirstPropEdit &&
    (deps.history.pendingPropSnapshotsRef.current[propName] = Object.hasOwn(
      current.values,
      propName,
    )
      ? {
          had: true,
          // 运行时保证：组件属性的值都是字符串。
          value: current.values[propName] as string,
        }
      : {
          had: false,
        });
  current.setProp(propName, propText);
  docState.pendingPropsBase ??= getDcPropsJson(docState.src) ?? "";
  deps.history.combineUndoEdit(deps.model.rootName, `textedit-prop-${edit.tid}`, docState, {
    kind: "prop",
    prop: propName,
    before: isFirstPropEdit ? undefined : docState.pendingProps?.[propName],
    after: propText,
    base: docState.pendingPropsBase,
    display: propTarget.value,
    ...(isFirstPropEdit
      ? {
          liveBefore: deps.history.pendingPropSnapshotsRef.current[propName],
        }
      : {}),
  });
  docState.pendingProps = {
    ...docState.pendingProps,
    [propName]: propText,
  };
  deps.model.lastEditedTemplateRef.current = deps.model.rootName;
  deps.model.markModelDirty(deps.model.rootName, {
    now: true,
  });
  context.announceEdit(textUpdatedMessage());
}

/** 把脚本里的字符串字面量换成新文字；脚本已在编辑期间变化时提示并放弃。 */
export function writeScriptText(context: TextEditWritebackContext): void {
  const { deps, docState, edit } = context;
  const scriptTarget = edit.scriptTarget;
  if (!scriptTarget) return;
  const {
    start: scriptStart,
    end: scriptEnd,
    quote: scriptQuote,
    value: scriptValue,
  } = scriptTarget;
  const scriptSource = currentScript(docState);
  const literal = (
    tokenizeScriptLiterals(scriptSource) as ScriptLiteralToken[]
  ).find((token) => token.start === scriptStart && token.end === scriptEnd);
  if (!literal || literal.quote !== scriptQuote || literal.value !== scriptValue) {
    deps.feedback.showToast(
      uiMessage("inspector.session.theComponentSCodeChanged"),
    );
    deps.feedback.incrementSessionEpoch();
    return;
  }
  const newText = edit.text ?? "";
  if (newText === literal.value) return;
  const newScript =
    scriptSource.slice(0, scriptStart) +
    quoteScriptString(newText, scriptQuote) +
    scriptSource.slice(scriptEnd);
  if (newScript === scriptSource) return;
  docState.pendingScriptBase ??= documentScript(docState.src);
  deps.history.combineUndoEdit(deps.model.rootName, `textedit-script-${edit.tid}`, docState, {
    kind: "script",
    before: docState.pendingScript,
    after: newScript,
    base: docState.pendingScriptBase,
  });
  docState.pendingScript = newScript;
  deps.model.lastEditedTemplateRef.current = deps.model.rootName;
  emitEditorEvent("dc-update", {
    name: deps.model.rootName,
    path: docState.path,
    kind: "js",
    content: newScript,
    streaming: false,
    viewportKey: "dc-model",
  });
  deps.model.markModelDirty(deps.model.rootName, {
    now: true,
  });
  deps.feedback.incrementSessionEpoch();
  context.announceEdit(textUpdatedMessage());
}

/** 画板里的文字编辑提交时运行：定位编辑目标，按普通文字、组件属性、脚本三种目标写回作品，失效或超长时提示并放弃。 */
export function commitFinishedTextEdit(
  deps: TextEditDependencies,
  edit: FinishedTextEdit,
): void {
  edit.restarted !== true &&
    (deps.view.previewFrameRef.current?.blur(),
    document.hasFocus() && window.focus(),
    deps.view.onTextEditEndedRef.current?.());
  const announceEdit = (message: string): void =>
    announce(
      edit.restarted === true ? selectionReadyAnnouncement(message) : message,
    );
  if (
    deps.model.readOnlyRef.current ||
    (edit.name || deps.model.rootName) !== deps.model.rootName ||
    (edit.html != null && typeof edit.html != "string") ||
    (edit.text != null && typeof edit.text != "string")
  )
    return;
  const docState = deps.model.modelRef.current.state(deps.model.rootName);
  if (!docState) return;
  const templateTextValues = edit.importTarget
    ? collectTemplateTextValues(
        tokenizeScriptLiterals(currentScript(docState)),
        deps.model.dcPropsRef.current,
      )
    : null;
  const owesSync = deps.view.typingQuietScheduler.owes();
  const isNewBox = deps.view.typingQuietScheduler.newBox() === edit.tid;
  const relocation: { readonly into: TextEditModel; readonly tid: number } =
    relocateTextEditTarget(
      deps.view.typingQuietScheduler.shown(),
      docState.model,
      edit.tid,
      templateTextValues
        ? (candidateModel: TextEditModel, candidateTid: number): boolean =>
            normalizeComponentTextEdit(
              edit.importTarget,
              edit.text,
              candidateModel.importTextTargets(candidateTid, templateTextValues),
            ).kind === "commit"
        : undefined,
    );
  const targetModel = relocation.into;
  const targetEdit: FinishedTextEdit = {
    ...edit,
    tid: relocation.tid,
  };
  if (!targetModel.element(targetEdit.tid)) return;
  const adoptModel = (): void => {
    targetModel !== docState.model &&
      ((docState.model = docState.model.rebuild(targetModel.serialize())),
      (deps.view.didAdoptTextEditModelRef.current = true),
      deps.selection.requestPickerSelectionSync(),
      deps.selection.clearSelection());
  };
  const currentSelection = (): SessionSelection | null => {
    const selection = owesSync
      ? deps.selection.getLatestSelection()
      : deps.selection.selectionRef.current;
    return selection?.name === deps.model.rootName &&
      selection.tids.includes(targetEdit.tid)
      ? selection
      : null;
  };
  const reselect = (): void => {
    const selection = currentSelection();
    const previewFrame = deps.view.getPreviewFrame();
    selection &&
      previewFrame &&
      setTimeout((): void => {
        (!owesSync || deps.selection.isCurrentSelection(selection.name, selection.tids)) &&
          setPickerSelection(previewFrame, selection.tids, selection.name);
      }, 60);
  };
  const reselectAndHighlight = (): void => {
    reselect();
    const selection = currentSelection();
    selection && deps.selection.selectElements(deps.model.rootName, [...selection.tids]);
  };
  const context: TextEditWritebackContext = {
    deps,
    docState,
    model: targetModel,
    edit: targetEdit,
    templateTextValues,
    owesSync,
    isNewBox,
    announceEdit,
    adoptModel,
    currentSelection,
    reselect,
    reselectAndHighlight,
  };
  if (templateTextValues) {
    writeElementText(context);
    return;
  }
  if (
    !targetModel.isTextEditable(targetEdit.tid) ||
    ClipboardLayoutSnapshotsScriptStyleXmpSet.has(
      targetModel.tagName(targetEdit.tid) ?? "",
    )
  )
    return;
  if (targetEdit.propTarget) {
    writeComponentProp(context);
    return;
  }
  if (targetEdit.scriptTarget) {
    writeScriptText(context);
    return;
  }
  writeElementText(context);
}
