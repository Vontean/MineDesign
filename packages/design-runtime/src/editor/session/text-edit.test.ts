import { describe, expect, it, vi } from "vitest";
import { uiMessage } from "@minedesign/contracts/ui-messages";
import type { PropMetadataMap } from "../components/props";
import { tokenizeScriptLiterals } from "../code/script-literals";
import {
  writeComponentProp,
  writeElementText,
  writeScriptText,
  type ComponentPropsState,
  type FinishedTextEdit,
  type TemplateState,
  type TextEditDependencies,
  type TextEditModel,
  type TextEditWritebackContext,
} from "./text-edit";

const { emitEditorEvent } = vi.hoisted(() => ({ emitEditorEvent: vi.fn() }));
vi.mock("../events/runtime", () => ({ emitEditorEvent }));
vi.mock("../html/dc-props", () => ({ getDcPropsJson: () => null }));

/** 只实现文字编辑会读到的方法；其余方法按成功返回。 */
function createModel(overrides: Partial<TextEditModel> = {}): TextEditModel {
  const model: TextEditModel = {
    element: () => ({}),
    rebuild: () => model,
    serialize: () => "",
    importTextTargets: () => [],
    isTextEditable: () => true,
    tagName: () => "div",
    text: () => null,
    setText: () => true,
    setAttribute: () => true,
    setInnerHtml: () => true,
    takeMarkerAttr: () => null,
    setTagName: () => true,
    removeElement: () => true,
  };
  return { ...model, ...overrides };
}

/** 一次写回所需的依赖与调用现场；测试只通过返回的对象观察外部结果。 */
function createHarness(options: {
  readonly model?: Partial<TextEditModel>;
  readonly edit: FinishedTextEdit;
  readonly templateTextValues?: Set<string> | null;
  readonly docState?: Partial<TemplateState>;
  readonly propsMeta?: PropMetadataMap;
  readonly propValues?: Record<string, unknown>;
}) {
  const model = createModel(options.model);
  // 运行时保证：测试夹具只构造编辑路径会读取的字段，其余字段由真实模型提供。
  const docState: TemplateState = {
    model,
    src: "",
    path: "index.html",
    ...options.docState,
  /* 夹具展开真实 model/src/path，其余 TemplateState 字段在写回路径中不会被读取，断言只补齐测试需要的形状。 */
  } as TemplateState;
  const propsState: ComponentPropsState = {
    propsMeta: options.propsMeta ?? {},
    values: options.propValues ?? {},
    setProp: vi.fn<(name: string, value: string) => void>(),
  };
  const deps: TextEditDependencies = {
    model: {
      dcPropsRef: { current: propsState },
      markModelDirty: vi.fn(),
      modelRef: { current: { state: () => docState } },
      pushLiveModel: vi.fn(),
      readOnlyRef: { current: false },
      rootName: "page",
      lastEditedTemplateRef: { current: null },
    },
    feedback: {
      incrementSessionEpoch: vi.fn(),
      showToast: vi.fn(),
    },
    view: {
      onTextEditEndedRef: { current: undefined },
      pendingTextTargetTidRef: { current: null },
      didAdoptTextEditModelRef: { current: false },
      typingQuietScheduler: {
        owes: () => false,
        shown: () => null,
        newBox: () => null,
        boxOpen: vi.fn(),
        boxClosed: vi.fn(),
        dragLive: vi.fn(),
        beat: vi.fn(),
      },
      getPreviewFrame: () => null,
      previewFrameRef: { current: null },
    },
    history: {
      pendingPropSnapshotsRef: { current: {} },
      pushUndoEdit: vi.fn(),
      combineUndoEdit: vi.fn(),
    },
    selection: {
      selectElements: vi.fn(),
      setSelection: vi.fn(),
      selectionRef: { current: null },
      advanceSelectionSequence: vi.fn(),
      getLatestSelection: () => null,
      isCurrentSelection: () => false,
      requestPickerSelectionSync: vi.fn(),
      clearSelection: vi.fn(),
    },
  };
  const announceEdit = vi.fn();
  const context: TextEditWritebackContext = {
    deps,
    docState,
    model,
    edit: options.edit,
    templateTextValues: options.templateTextValues ?? null,
    owesSync: false,
    isNewBox: false,
    announceEdit,
    adoptModel: () => {
      model !== docState.model &&
        (docState.model = docState.model.rebuild(model.serialize()));
    },
    currentSelection: () => null,
    reselect: vi.fn(),
    reselectAndHighlight: vi.fn(),
  };
  return { context, deps, docState, model, propsState, announceEdit };
}

describe("writeElementText", () => {
  it("把普通文字写回元素并推送、标脏、播报", () => {
    const setText = vi.fn(() => true);
    const { context, deps, docState } = createHarness({
      edit: { tid: 7, text: "新文字", html: "" },
      model: { text: () => "旧文字", setText },
    });
    writeElementText(context);
    expect(setText).toHaveBeenCalledWith(7, "新文字");
    expect(deps.history.pushUndoEdit).toHaveBeenCalledWith("page", "textedit-7", docState);
    expect(deps.model.pushLiveModel).toHaveBeenCalledWith("page", docState);
    expect(deps.model.markModelDirty).toHaveBeenCalledWith("page", { now: true });
    expect(deps.feedback.incrementSessionEpoch).toHaveBeenCalledTimes(1);
    expect(context.announceEdit).toHaveBeenCalledWith(
      uiMessage("inspector.announcements.textUpdated"),
    );
  });

  it("导入组件的文字按 __text 写回模型文字", () => {
    const setText = vi.fn(() => true);
    const { context, deps, docState } = createHarness({
      edit: {
        tid: 3,
        text: "新文字",
        importTarget: { key: "__text", words: "旧文字" },
      },
      templateTextValues: new Set(["旧文字"]),
      model: {
        importTextTargets: () => [{ key: "__text", words: "旧文字" }],
        setText,
      },
    });
    writeElementText(context);
    expect(setText).toHaveBeenCalledWith(3, "新文字");
    expect(deps.history.pushUndoEdit).toHaveBeenCalledWith(
      "page",
      "textedit-import-3-__text",
      docState,
    );
    expect(deps.model.pushLiveModel).toHaveBeenCalledWith("page", docState);
    expect(context.announceEdit).toHaveBeenCalledTimes(1);
  });

  it("导入组件的文字按属性写回标签属性", () => {
    const setAttribute = vi.fn(() => true);
    const { context } = createHarness({
      edit: {
        tid: 4,
        text: "新标题",
        importTarget: { key: "@title", words: "旧标题" },
      },
      templateTextValues: new Set(["旧标题"]),
      model: {
        importTextTargets: () => [{ key: "@title", words: "旧标题" }],
        setAttribute,
      },
    });
    writeElementText(context);
    expect(setAttribute).toHaveBeenCalledWith(4, "title", "新标题");
  });

  it("清空占位文字框时移除元素并取消选中", () => {
    const removeElement = vi.fn(() => true);
    const { context, deps, docState } = createHarness({
      edit: { tid: 5, text: "", html: "" },
      model: {
        text: () => uiMessage("inspector.placeholder.yourTextHere"),
        removeElement,
      },
    });
    deps.view.pendingTextTargetTidRef.current = 5;
    writeElementText(context);
    expect(removeElement).toHaveBeenCalledWith(5);
    expect(deps.selection.advanceSelectionSequence).toHaveBeenCalledTimes(1);
    expect(deps.selection.setSelection).toHaveBeenCalledWith(null);
    expect(deps.model.pushLiveModel).toHaveBeenCalledWith("page", docState);
    expect(context.announceEdit).toHaveBeenCalledWith(
      uiMessage("inspector.announcements.emptyTextBoxRemoved"),
    );
  });
});

describe("writeComponentProp", () => {
  it("把属性文字写回面板值并合并撤销记录", () => {
    const { context, deps, docState, propsState } = createHarness({
      edit: { tid: 8, text: "新值", propTarget: { prop: "title", value: "旧值" } },
      docState: { src: "<x-dc></x-dc>" },
      propsMeta: { title: { editor: "text" } },
      propValues: { title: "旧值" },
    });
    writeComponentProp(context);
    expect(propsState.setProp).toHaveBeenCalledWith("title", "新值");
    expect(docState.pendingProps).toEqual({ title: "新值" });
    expect(deps.history.combineUndoEdit).toHaveBeenCalledWith(
      "page",
      "textedit-prop-8",
      docState,
      expect.objectContaining({
        kind: "prop",
        prop: "title",
        after: "新值",
        display: "旧值",
      }),
    );
    expect(deps.model.markModelDirty).toHaveBeenCalledWith("page", { now: true });
    expect(context.announceEdit).toHaveBeenCalledTimes(1);
  });

  it("文字过长时提示并放弃写回", () => {
    const { context, deps, docState, propsState } = createHarness({
      edit: { tid: 8, text: "x".repeat(16 * 1024 + 1), propTarget: { prop: "title", value: "旧值" } },
      propsMeta: { title: { editor: "text" } },
      propValues: { title: "旧值" },
    });
    writeComponentProp(context);
    expect(propsState.setProp).not.toHaveBeenCalled();
    expect(docState.pendingProps).toBeUndefined();
    expect(deps.feedback.showToast).toHaveBeenCalledWith(
      uiMessage("inspector.session.thatTextIsTooLong"),
    );
    expect(deps.feedback.incrementSessionEpoch).toHaveBeenCalledTimes(1);
  });
});

describe("writeScriptText", () => {
  const script = 'const label = "旧值";';
  const token = tokenizeScriptLiterals(script)[0] as {
    start: number;
    end: number;
    quote: string;
    value: string;
  };

  it("按字面量范围替换脚本并发出 dc-update", () => {
    const { context, deps, docState } = createHarness({
      edit: { tid: 9, text: "新值", scriptTarget: token },
      docState: { pendingScript: script },
    });
    writeScriptText(context);
    expect(docState.pendingScript).toBe('const label = "新值";');
    expect(deps.history.combineUndoEdit).toHaveBeenCalledWith(
      "page",
      "textedit-script-9",
      docState,
      expect.objectContaining({ kind: "script", after: 'const label = "新值";' }),
    );
    expect(emitEditorEvent).toHaveBeenCalledWith(
      "dc-update",
      expect.objectContaining({ kind: "js", content: 'const label = "新值";' }),
    );
    expect(deps.model.markModelDirty).toHaveBeenCalledWith("page", { now: true });
    expect(context.announceEdit).toHaveBeenCalledTimes(1);
  });

  it("脚本在编辑期间变化时提示并放弃", () => {
    const { context, deps, docState } = createHarness({
      edit: {
        tid: 9,
        text: "新值",
        scriptTarget: { ...token, value: "已变化" },
      },
      docState: { pendingScript: script },
    });
    writeScriptText(context);
    expect(docState.pendingScript).toBe(script);
    expect(deps.history.combineUndoEdit).not.toHaveBeenCalled();
    expect(deps.feedback.showToast).toHaveBeenCalledWith(
      uiMessage("inspector.session.theComponentSCodeChanged"),
    );
    expect(deps.feedback.incrementSessionEpoch).toHaveBeenCalledTimes(1);
  });
});
