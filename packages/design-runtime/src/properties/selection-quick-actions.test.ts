import { describe, expect, it } from "vitest";
import {
  hasSelectionQuickActions,
  parseQuickActionNumber,
  propertySidebarActionState,
  quickActionPaintAndSeed,
  selectionQuickActionsProps,
  toggleUnderlineDecoration,
} from "./selection-quick-actions";

describe("属性侧栏按钮状态", () => {
  it("侧栏已显示时隐藏，跨文件时禁用并说明原因", () => {
    expect(propertySidebarActionState(true, false)).toBe("hidden");
    expect(propertySidebarActionState(false, true)).toBe("disabled-with-reason");
    expect(propertySidebarActionState(false, false)).toBe("enabled");
  });
});

describe("是否需要快捷操作条", () => {
  const empty = {
    text: 0,
    shape: 0,
    line: 0,
    sidebarVisible: false,
  };

  it("有文字编辑、跨文件或任意类型选中时显示", () => {
    expect(hasSelectionQuickActions({ ...empty, textEdit: { formats: {} } })).toBe(true);
    expect(hasSelectionQuickActions({ ...empty, crossFile: {} })).toBe(true);
    expect(hasSelectionQuickActions({ ...empty, text: 1 })).toBe(true);
    expect(hasSelectionQuickActions({ ...empty, box: 1 })).toBe(true);
    expect(hasSelectionQuickActions({ ...empty, image: 1 })).toBe(true);
    expect(hasSelectionQuickActions({ ...empty, other: 1 })).toBe(true);
  });

  it("没有选中内容时由属性按钮是否可见决定", () => {
    expect(hasSelectionQuickActions(empty)).toBe(true);
    expect(hasSelectionQuickActions({ ...empty, sidebarVisible: true })).toBe(false);
  });
});

describe("颜色画笔与色板", () => {
  it("显式颜色优先于继承颜色", () => {
    expect(quickActionPaintAndSeed("#ff0000", "#00ff00", "#000000")).toEqual({
      paint: "#ff0000",
      seed: "#ff0000",
    });
  });

  it("非字面量颜色退回继承颜色与种子", () => {
    expect(quickActionPaintAndSeed("var(--x)", "#00ff00", "#000000")).toEqual({
      paint: "#00ff00",
      seed: "#00ff00",
    });
    expect(quickActionPaintAndSeed(undefined, undefined, "#123456")).toEqual({
      paint: undefined,
      seed: "#123456",
    });
  });

  it("透明颜色不画笔，但仍保留字面量种子", () => {
    expect(quickActionPaintAndSeed("rgba(0,0,0,0)", "#00ff00", "#000000")).toEqual({
      paint: undefined,
      seed: "rgba(0,0,0,0)",
    });
  });

});

describe("小的文本工具", () => {
  it("读取数字或数字文本", () => {
    expect(parseQuickActionNumber("12px")).toBe(12);
    expect(parseQuickActionNumber(3)).toBe(3);
    expect(parseQuickActionNumber(null)).toBeUndefined();
  });

  it("切换下划线时保留删除线与上划线", () => {
    expect(toggleUnderlineDecoration("none")).toBe("underline");
    expect(toggleUnderlineDecoration("underline line-through")).toBe("line-through");
    expect(toggleUnderlineDecoration("overline")).toBe("underline overline");
  });
});

describe("快捷操作条属性组装", () => {
  const noop = () => {};
  const base = {
    quickProps: null,
    editQuickText: noop,
    openPropsPanel: noop,
    applyQuickProps: async () => true,
    handleQuickGesture: noop,
    handleTextFormat: noop,
    composeElementCommentLatest: noop,
  };

  it("没有选区条件操作时使用计数默认值并隐藏条件按钮", () => {
    const props = selectionQuickActionsProps(base);
    expect(props.text).toBe(0);
    expect(props.shape).toBe(0);
    expect(props.box).toBe(0);
    expect(props.image).toBe(0);
    expect(props.other).toBe(0);
    expect(props.line).toBe(0);
    expect(props.primaryTag).toBe("");
    expect(props.crossFile).toBeNull();
    expect(props.onEditText).toBeNull();
    expect(props.onCrop).toBeUndefined();
    expect(props.onReplaceImage).toBeUndefined();
    expect(props.onReplaceVideo).toBeUndefined();
    expect(props.findVideo).toBeUndefined();
    expect(props.onElementLink).toBeUndefined();
    expect(props.onComment).toBeUndefined();
    expect(props.sidebarVisible).toBe(false);
  });

  it("按选区快照转发计数、种子、文字状态与手势回调", () => {
    const seed = { color: "#123456" };
    const textEdit = { formats: { bold: true, italic: false, underline: false, link: false } };
    const props = selectionQuickActionsProps({
      ...base,
      anchorPosition: { x: 1, y: 2 },
      quickProps: { text: 1, shape: 2, box: 3, image: 4, other: 5, line: 6, primaryTag: "div" },
      part: "title",
      seed,
      textEditState: textEdit,
      crossFile: { elements: 1, artboards: 2, objects: 3, onDuplicate: noop, onDelete: noop },
      hasTouchToolbar: true,
      isInspectorSheet: true,
    });
    expect(props.at).toEqual({ x: 1, y: 2 });
    expect(props.text).toBe(1);
    expect(props.shape).toBe(2);
    expect(props.box).toBe(3);
    expect(props.image).toBe(4);
    expect(props.other).toBe(5);
    expect(props.line).toBe(6);
    expect(props.primaryTag).toBe("div");
    expect(props.part).toBe("title");
    expect(props.seed).toBe(seed);
    expect(props.textEdit).toBe(textEdit);
    expect(props.crossFile).toEqual({ elements: 1, artboards: 2, objects: 3, onDuplicate: noop, onDelete: noop });
    expect(props.coarse).toBe(true);
    expect(props.compact).toBe(true);
  });

  it("只有选区提供对应条件时才接上替换、裁剪、视频与链接操作", () => {
    const editQuickText = () => {};
    const replaceQuickImage = () => {};
    const cropQuickImage = () => {};
    const replaceQuickVideo = () => {};
    const findQuickVideo = () => null;
    const linkQuickElement = () => {};
    const props = selectionQuickActionsProps({
      ...base,
      editQuickText,
      replaceQuickImage,
      cropQuickImage,
      replaceQuickVideo,
      findQuickVideo,
      linkQuickElement,
      quickProps: {
        onEditText: true,
        onReplaceImage: true,
        onCrop: true,
        onReplaceVideo: true,
        findVideo: true,
        onElementLink: true,
        cropping: true,
        cropReason: "loading",
      },
    });
    expect(props.onEditText).toBe(editQuickText);
    expect(props.onReplaceImage).toBe(replaceQuickImage);
    expect(props.onCrop).toBe(cropQuickImage);
    expect(props.onReplaceVideo).toBe(replaceQuickVideo);
    expect(props.findVideo).toBe(findQuickVideo);
    expect(props.onElementLink).toBe(linkQuickElement);
    expect(props.cropping).toBe(true);
    expect(props.cropReason).toBe("loading");
  });

  it("有评论入口时才接上批注操作", () => {
    const composeElementCommentLatest = () => {};
    expect(selectionQuickActionsProps(base).onComment).toBeUndefined();
    expect(
      selectionQuickActionsProps({
        ...base,
        composeElementCommentLatest,
        composeElementComment: true,
      }).onComment,
    ).toBe(composeElementCommentLatest);
  });
});
