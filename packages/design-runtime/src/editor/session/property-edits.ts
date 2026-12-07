import { linkRemovedMessage } from "../accessibility/announcements";
import { DcTplAttribute } from "../html/authoring";
import { sameTidList } from "../inspector/editor";
import { contrastAffectingProperties } from "../inspector/editor";
import { MediaObjectCropTest } from "../media/object-crop";
import { SvgArrowPropertiesHeadStartHeadEndConfig } from "../svg/arrow-properties";
import { SvgArrowPropertiesNoneOpenFilledConfig } from "../svg/arrow-properties";
import { addContrastToAnnouncement } from "../accessibility/announcements";
import { announce } from "../accessibility/announcer";
import { arrowSnapshotsForPropertyChange } from "../svg/arrow-editing";
import { changeSelectedArrowHeads } from "../svg/arrow-editing";
import { firstFontFamily } from "../typography/font-family";
import { isProtectedAttribute } from "../attribute-validation";
import { knownWebFontFamily } from "../../fonts/font-catalog";
import { propertyEditAnnouncement } from "../accessibility/announcements";
import { restoreArrowSnapshots } from "../svg/arrow-editing";
import { setPickerSelection } from "../picker/bridge";
import { uiMessage } from "@minedesign/contracts/ui-messages";
import { validateAttributeEdit } from "../attribute-validation";
import type { SessionSelection } from "../../contracts/canvas";
import type { PreviewTarget } from "./selection-state";

/** 属性面板的一项修改：prop 以 "@" 开头是属性，"__text" 是文字内容，其余是样式；value 为空表示清除。 */
export interface PropertyEdit {
  prop: string;
  value?: string | null;
}

/** 写入模型后传给实时预览的样式补丁；值为 null 表示清除该样式。 */
export type StylePatch = Record<string, string | null | undefined>;

/** 属性写入用到的编辑模型子集；元素不存在时 tagName 与 element 返回 null。 */
export interface PropertyEditModel {
  element(tid: number): Element | null;
  tagName(tid: number): string | null;
  setText(tid: number, text: string): boolean;
  setAttribute(tid: number, name: string, value: string | null | undefined): boolean;
  setStyleProperty(tid: number, property: string, value: string | null | undefined): boolean;
  inlineStyleValue(tid: number, property: string): string;
  inlineStyleAttr(tid: number): string;
  /** 解开元素保留内容；返回被解出的元素，无法解开时返回 null。 */
  unwrapElement(tid: number): Element[] | null;
  ensureWebfontLink(fontFamily: string): boolean;
  /** 重新给元素编号，写入网页字体或箭头头部后调用。 */
  restamp(): void;
}

/** 一个画板的模型状态：编辑模型加重做栈。 */
export interface PropertyEditDocState {
  readonly path: string;
  readonly model: PropertyEditModel;
  redo: unknown[];
}

type Ref<T> = { current: T };
type ContrastPreview = [ground: unknown, resolveColor?: (color: unknown) => unknown];

/** 批量与单项修改共用的依赖。 */
export interface PropertyEditsDependencies {
  readonly inspector: {
    readonly resolveContrastPreview: (inspection: unknown, previousGround: unknown) => ContrastPreview;
    readonly scheduleInspectorRefresh: (onRefresh?: (inspection?: unknown) => void) => void;
    readonly contrastGroundRef: Ref<unknown>;
  };
  readonly model: {
    readonly modelRef: Ref<{ state(name: string): import("../../contracts/editor-model").EditorModelEntry | null | undefined }>;
    readonly readOnlyRef: Ref<boolean>;
    readonly rootName: string;
    readonly applyModelStyleChanges: (selection: SessionSelection, docState: import("../../contracts/editor-model").EditorModelEntry, stylePatch?: StylePatch) => void;
  };
  readonly feedback: {
    readonly showToast: (message: string) => void;
    readonly cacheFeedbackLabel: (label: string, key?: string) => void;
  };
  readonly history: {
    readonly pushUndoEdit: (name: string, editKey: string, docState: import("../../contracts/editor-model").EditorModelEntry) => boolean;
  };
  readonly selection: {
    readonly selectionRef: Ref<SessionSelection | null>;
  };
}

/** 单项修改额外需要的依赖：清空链接与改箭头头部会重选元素、刷新预览。 */
export type PropertyEditDependencies = PropertyEditsDependencies & {
  readonly inspector: { readonly computedSelectionStyle: { stroke?: string; strokeWidth?: string } };
  readonly feedback: { readonly incrementSessionEpoch: () => void };
  readonly model: {
    readonly markModelDirty: (name: string) => void;
    readonly pushLiveModel: (name: string, docState: import("../../contracts/editor-model").EditorModelEntry) => void;
    readonly lastEditedTemplateRef: Ref<string | null>;
  };
  readonly history: {
    readonly revokeUndoEdit: (docState: import("../../contracts/editor-model").EditorModelEntry, didPush: boolean, previousRedo: unknown[]) => void;
  };
  readonly selection: {
    readonly selectElements: (name: string, tids: number[]) => void;
    readonly retargetSelection: (docState: import("../../contracts/editor-model").EditorModelEntry, tids: number[]) => void;
    readonly setSelection: (selection: SessionSelection | null) => void;
    readonly advanceSelectionSequence: () => void;
  };
  readonly view: { readonly getPreviewFrame: () => PreviewTarget | null };
};

/** 当前选区与它在模型里仍存在的元素。 */
interface EditTarget {
  current: SessionSelection;
  docState: import("../../contracts/editor-model").EditorModelEntry;
  selectedTids: number[];
}

/** 只读、选区不在根画板或元素都已不存在时返回 null。 */
function resolveEditTarget(deps: PropertyEditsDependencies): EditTarget | null {
  const current = deps.selection.selectionRef.current;
  if (!current || deps.model.readOnlyRef.current || current.name !== deps.model.rootName) return null;
  const docState = deps.model.modelRef.current.state(current.name);
  if (!docState) return null;
  const selectedTids = current.tids.filter((tid) => docState.model.element(tid) != null);
  return selectedTids.length === 0 ? null : { current, docState, selectedTids };
}

/** 校验一项修改：受保护属性清空时改为清除，非法值弹出提示并返回 null。 */
function validateEdit(deps: PropertyEditsDependencies, edit: PropertyEdit, tagNames: (string | null)[]): PropertyEdit | null {
  if (edit.value == null) return edit;
  if (edit.value.trim() === "" && isProtectedAttribute(edit.prop, tagNames)) return { prop: edit.prop, value: null };
  const validation = validateAttributeEdit(edit.prop, edit.value, tagNames);
  if (!validation.ok) {
    deps.feedback.showToast(validation.message);
    return null;
  }
  return { prop: edit.prop, value: validation.value };
}

/** 记录撤销并取下箭头快照，写入后用来还原箭头头部。 */
function beginEdits(deps: PropertyEditsDependencies, target: EditTarget, edits: PropertyEdit[]): unknown {
  const props = edits.map((edit) => edit.prop);
  deps.history.pushUndoEdit(target.current.name, props.join("+"), target.docState);
  return arrowSnapshotsForPropertyChange(target.docState.model, target.selectedTids, props);
}

/** 为字体族补上网页字体链接；有新增时返回 true。 */
function ensureWebfontLinks(model: PropertyEditModel, edits: PropertyEdit[]): boolean {
  let added = false;
  for (const edit of edits) {
    if (edit.prop !== "font-family" || !edit.value) continue;
    const family = knownWebFontFamily(firstFontFamily(edit.value));
    if (family !== undefined && model.ensureWebfontLink(family)) {
      model.restamp();
      added = true;
    }
  }
  return added;
}

interface FinishOptions {
  /** 实时拖动中的修改不补网页字体，也不播报。 */
  live: boolean;
  /** 箭头或网页字体改写了元素时不能原地打补丁。 */
  stylePatch: (rebuilt: boolean) => StylePatch | undefined;
  /** "set " 之后的描述。 */
  summary: string;
  /** 反馈键里的修改名。 */
  feedbackName: string;
}

/** 写入完成后的收尾：还原箭头、补字体、更新预览与选区框、播报并登记反馈。 */
function finishEdits(deps: PropertyEditsDependencies, target: EditTarget, edits: PropertyEdit[], arrowSnapshots: unknown, options: FinishOptions): void {
  const { current, docState, selectedTids } = target;
  const restoredArrows = restoreArrowSnapshots(docState.model, arrowSnapshots);
  const addedWebfontLink = options.live ? false : ensureWebfontLinks(docState.model, edits);
  const tagName = docState.model.tagName(selectedTids[0]) ?? "element";
  deps.model.applyModelStyleChanges(current, docState, options.stylePatch(Boolean(addedWebfontLink || restoredArrows)));
  if (!options.live) {
    const previousGround = deps.inspector.contrastGroundRef.current;
    const announceEdit = (inspection?: unknown): void =>
      announce(
        addContrastToAnnouncement(
          propertyEditAnnouncement(edits),
          edits,
          ...deps.inspector.resolveContrastPreview(inspection, previousGround),
        ),
      );
    if (selectedTids.length === 1 && edits.some((edit) => contrastAffectingProperties.has(edit.prop)))
      deps.inspector.scheduleInspectorRefresh(announceEdit);
    else announceEdit();
  }
  deps.feedback.cacheFeedbackLabel(
    `${docState.path}: set ${options.summary} on ${selectedTids.length > 1 ? `${selectedTids.length}\xD7 ${tagName}` : tagName}`,
    `${docState.path}:${options.feedbackName}:${selectedTids.join(",")}`,
  );
}

/** 清空 a 元素的链接目标时拆掉链接、保留内容；没有可拆的 a 元素时撤回撤销记录。 */
function unwrapLinks(deps: PropertyEditDependencies, target: EditTarget): void {
  const { current, docState, selectedTids } = target;
  const redo = docState.redo;
  const undoEntry = deps.history.pushUndoEdit(current.name, `link-unwrap-${Date.now()}`, docState);
  const unwrappedElements: Element[] = [];
  let didUnwrap = false;
  for (const tid of selectedTids) {
    if (docState.model.tagName(tid) !== "a") continue;
    const unwrapped = docState.model.unwrapElement(tid);
    if (unwrapped) {
      unwrappedElements.push(...unwrapped);
      didUnwrap = true;
    }
  }
  if (!didUnwrap) {
    deps.history.revokeUndoEdit(docState, undoEntry, redo);
    return;
  }
  docState.model.restamp();
  deps.model.lastEditedTemplateRef.current = current.name;
  deps.model.pushLiveModel(current.name, docState);
  deps.model.markModelDirty(current.name);
  deps.feedback.incrementSessionEpoch();
  const unwrappedTids = unwrappedElements
    .map((element) => parseInt(element.getAttribute("data-dc-tpl") ?? "-1", 10))
    .filter((tid) => tid >= 0);
  if (unwrappedTids.length > 0) deps.selection.selectElements(current.name, unwrappedTids);
  else {
    const previewFrame = deps.view.getPreviewFrame();
    previewFrame && setPickerSelection(previewFrame, null, null);
    deps.selection.advanceSelectionSequence();
    deps.selection.setSelection(null);
  }
  announce(linkRemovedMessage());
  deps.feedback.cacheFeedbackLabel(`${docState.path}: removed link on destination clear (kept content)`);
}

/** 修改箭头起点或终点的样式（none、open、filled）；改动会替换箭头元素，所以要按新元素重选。 */
function changeArrowHead(deps: PropertyEditDependencies, target: EditTarget, prop: "__headStart" | "__headEnd", value: string): void {
  const { current, docState, selectedTids } = target;
  const redo = docState.redo;
  const undoEntry = deps.history.pushUndoEdit(current.name, prop, docState);
  const previousElements = current.tids.map((tid) => docState.model.element(tid));
  const computedStyle = deps.inspector.computedSelectionStyle;
  const headChange = changeSelectedArrowHeads(
    docState.model,
    selectedTids,
    prop === "__headStart" ? "start" : "end",
    value,
    selectedTids.length === 1 ? { stroke: computedStyle.stroke, strokeWidth: computedStyle.strokeWidth } : {},
  );
  if (!headChange) {
    deps.history.revokeUndoEdit(docState, undoEntry, redo);
    return;
  }
  const newTids = previousElements
    .map((element) => parseInt((element && (headChange.replaced.get(element) ?? element))?.getAttribute(DcTplAttribute) ?? "-1", 10))
    .filter((tid) => tid >= 0);
  deps.model.lastEditedTemplateRef.current = current.name;
  deps.model.pushLiveModel(current.name, docState);
  deps.model.markModelDirty(current.name);
  deps.feedback.incrementSessionEpoch();
  deps.selection.retargetSelection(docState, newTids);
  deps.selection.selectElements(current.name, newTids);
  const previewFrame = deps.view.getPreviewFrame();
  previewFrame &&
    setTimeout(() => {
      const currentSelection = deps.selection.selectionRef.current;
      currentSelection?.name === current.name &&
        sameTidList(currentSelection.tids, newTids) &&
        setPickerSelection(previewFrame, newTids, current.name);
    }, 60);
  const headLabel = (SvgArrowPropertiesHeadStartHeadEndConfig as Record<string, string>)[prop];
  const kindLabel = (SvgArrowPropertiesNoneOpenFilledConfig as Record<string, string>)[value];
  announce(`${headLabel} arrowhead: ${kindLabel}`);
  deps.feedback.cacheFeedbackLabel(
    `${docState.path}: set ${headLabel} arrowhead to ${kindLabel} on ${headChange.changed > 1 ? `${headChange.changed} lines or arrows` : uiMessage("inspector.session.aLineOrArrow")}`,
    `${docState.path}:${prop}:${selectedTids.join(",")}`,
  );
}

/**
 * 属性面板修改单个属性：对所有选中元素写入该属性，记录撤销、推送实时模型并播报。
 * 特殊处理：清空 a 元素的 href 时拆掉链接保留内容；`__headStart`/`__headEnd` 改箭头头部；
 * `__text` 写文字内容；`object-fit` 改离 cover 或改 `@src` 时清掉图片裁剪；`font-family` 补网页字体链接。
 * 只读、选区不在根画板、元素已不存在、值未通过校验（弹出提示）或没有任何变化时静默返回，不记录撤销。
 *
 * @param prop 样式名；"@" 前缀表示属性；"__text"、"__headStart"、"__headEnd" 是特殊字段。
 * @param propValue 新值；空或 undefined 表示清除。
 */
export function applySelectionPropertyEdit(deps: PropertyEditDependencies, prop: string, propValue?: string | null): void {
  const target = resolveEditTarget(deps);
  if (!target) return;
  const { docState, selectedTids } = target;
  const lowerProp = prop.toLowerCase();
  if (
    (propValue == null || propValue.trim() === "") &&
    (lowerProp === "@href" || lowerProp.endsWith(":href")) &&
    selectedTids.some((tid) => docState.model.tagName(tid) === "a")
  ) {
    unwrapLinks(deps, target);
    return;
  }
  const tagNames = selectedTids.map((tid) => docState.model.tagName(tid));
  const validated = validateEdit(deps, { prop, value: propValue }, tagNames);
  if (!validated) return;
  const value = validated.value;
  if (prop === "__headStart" || prop === "__headEnd") {
    if (value === "none" || value === "open" || value === "filled") changeArrowHead(deps, target, prop, value);
    return;
  }
  const edit: PropertyEdit = { prop, value };
  const arrowSnapshots = beginEdits(deps, target, [edit]);
  const model = docState.model;
  const resetsCrop = (prop === "object-fit" && value !== "cover") || prop === "@src";
  const cropResetTids = resetsCrop
    ? selectedTids.filter((tid) => MediaObjectCropTest((styleProp: string) => model.inlineStyleValue(tid, styleProp)))
    : [];
  const clearCrop = (tid: number): void => {
    if (!cropResetTids.includes(tid)) return;
    for (const cropProp of ["object-view-box", "object-position"]) model.setStyleProperty(tid, cropProp, null);
  };
  let didChange = false;
  for (const tid of selectedTids) {
    if (prop === "__text") didChange = model.setText(tid, value ?? "") || didChange;
    else if (prop.startsWith("@")) {
      const didSetAttribute = model.setAttribute(tid, prop.slice(1), value);
      if (didSetAttribute) clearCrop(tid);
      didChange = didSetAttribute || didChange;
    } else {
      didChange = model.setStyleProperty(tid, prop, value) || didChange;
      clearCrop(tid);
    }
  }
  if (!didChange) return;
  finishEdits(deps, target, [edit], arrowSnapshots, {
    live: false,
    stylePatch: (rebuilt) => (rebuilt || prop === "__text" || prop.startsWith("@") ? undefined : { [prop]: value }),
    summary: `${prop}${value != null ? `=${value}` : " (unset)"}`,
    feedbackName: prop,
  });
}

/**
 * 属性面板一次提交多项属性：先逐项校验，任一项非法就弹出提示并整体放弃；
 * 通过后对所有选中元素批量写入属性与样式，记录一条撤销，并在非实时修改时补网页字体、播报属性变化与文字对比度。
 * 只读、选区不在根画板、元素已不存在、edits 为空或没有任何变化时静默返回。
 *
 * @param edits 要写入的修改；value 为空表示清除。
 * @param editOptions live 为 true 表示拖动中的实时修改，不补网页字体也不播报。
 */
export function applySelectionPropertyEdits(deps: PropertyEditsDependencies, edits: PropertyEdit[], editOptions: { live?: boolean } = {}): void {
  if (edits.length === 0) return;
  const target = resolveEditTarget(deps);
  if (!target) return;
  const { docState, selectedTids } = target;
  const model = docState.model;
  const tagNames = selectedTids.map((tid) => model.tagName(tid));
  const validatedEdits: PropertyEdit[] = [];
  for (const edit of edits) {
    const validated = validateEdit(deps, edit, tagNames);
    if (!validated) return;
    validatedEdits.push(validated);
  }
  const arrowSnapshots = beginEdits(deps, target, validatedEdits);
  const appliedStyles: StylePatch = {};
  let didChange = false;
  for (const edit of validatedEdits) {
    let didRemoveStyle = false;
    for (const tid of selectedTids)
      if (edit.prop.startsWith("@")) didChange = model.setAttribute(tid, edit.prop.slice(1), edit.value) || didChange;
      else {
        const styleBefore = edit.value == null ? model.inlineStyleAttr(tid) : "";
        didChange = model.setStyleProperty(tid, edit.prop, edit.value) || didChange;
        if (edit.value == null && model.inlineStyleAttr(tid) !== styleBefore) didRemoveStyle = true;
      }
    if (edit.value != null || didRemoveStyle) appliedStyles[edit.prop] = edit.value;
  }
  if (!didChange) return;
  const editLabel = validatedEdits.map((edit) => edit.prop).join("/");
  finishEdits(deps, target, validatedEdits, arrowSnapshots, {
    live: Boolean(editOptions.live),
    stylePatch: (rebuilt) => (!rebuilt && validatedEdits.every((edit) => !edit.prop.startsWith("@")) ? appliedStyles : undefined),
    summary: editLabel,
    feedbackName: editLabel,
  });
}
