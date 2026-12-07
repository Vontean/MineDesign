import { beforeEach, describe, expect, it, vi } from "vitest";

const announced: unknown[] = [];
const pickerCalls: unknown[][] = [];

vi.mock("../accessibility/announcer", () => ({ announce: (message: unknown) => announced.push(message) }));
vi.mock("../accessibility/announcements", () => ({
  linkRemovedMessage: () => "link removed",
  propertyEditAnnouncement: (edits: { prop: string }[]) => `edited ${edits.map((edit) => edit.prop).join(",")}`,
  addContrastToAnnouncement: (message: string) => message,
}));
vi.mock("../svg/arrow-editing", () => ({
  arrowSnapshotsForPropertyChange: () => [],
  restoreArrowSnapshots: () => false,
  changeSelectedArrowHeads: () => null,
}));
vi.mock("../svg/arrow-properties", () => ({
  SvgArrowPropertiesHeadStartHeadEndConfig: {},
  SvgArrowPropertiesNoneOpenFilledConfig: {},
}));
vi.mock("../media/object-crop", () => ({ MediaObjectCropTest: () => true }));
vi.mock("../inspector/editor", () => ({
  sameTidList: () => true,
  contrastAffectingProperties: new Set(["color"]),
}));
vi.mock("../picker/bridge", () => ({ setPickerSelection: (...args: unknown[]) => pickerCalls.push(args) }));
vi.mock("../html/authoring", () => ({ DcTplAttribute: "data-dc-tpl" }));
vi.mock("../typography/font-family", () => ({ firstFontFamily: (value: string) => value.split(",")[0].trim() }));
vi.mock("../../fonts/font-catalog", () => ({ knownWebFontFamily: (family: string) => (family === "Inter" ? "Inter" : undefined) }));
vi.mock("../attribute-validation", () => ({
  isProtectedAttribute: (prop: string) => prop === "@id",
  validateAttributeEdit: (_prop: string, value: string) =>
    value === "bad" ? { ok: false, message: "invalid value" } : { ok: true, value: value.trim() },
}));

import {
  applySelectionPropertyEdit,
  applySelectionPropertyEdits,
  type PropertyEditDependencies,
  type PropertyEditDocState,
  type PropertyEditModel,
} from "./property-edits";

/** 内存模型：元素 1、2 是 div，3 是 a；记录样式、属性与文字。 */
function makeModel() {
  const styles = new Map<number, Record<string, string>>();
  const attributes = new Map<number, Record<string, string>>();
  const tags: Record<number, string> = { 1: "div", 2: "div", 3: "a" };
  const calls: string[] = [];
  const model: PropertyEditModel = {
    element: (tid) => (tags[tid] ? ({ tid } as unknown as Element) : null),
    tagName: (tid) => tags[tid] ?? null,
    setText: (tid, text) => {
      calls.push(`text:${tid}:${text}`);
      return true;
    },
    setAttribute: (tid, name, value) => {
      attributes.set(tid, { ...attributes.get(tid), [name]: value ?? "" });
      calls.push(`attr:${tid}:${name}=${value}`);
      return true;
    },
    setStyleProperty: (tid, property, value) => {
      const before = styles.get(tid) ?? {};
      if (value == null) {
        if (!(property in before)) return false;
        const { [property]: _removed, ...rest } = before;
        styles.set(tid, rest);
      } else {
        if (before[property] === value) return false;
        styles.set(tid, { ...before, [property]: value });
      }
      calls.push(`style:${tid}:${property}=${value}`);
      return true;
    },
    inlineStyleValue: (tid, property) => styles.get(tid)?.[property] ?? "",
    inlineStyleAttr: (tid) => JSON.stringify(styles.get(tid) ?? {}),
    unwrapElement: (tid) => (tags[tid] === "a" ? [{ getAttribute: () => "7" } as unknown as Element] : null),
    ensureWebfontLink: (family) => {
      calls.push(`webfont:${family}`);
      return true;
    },
    restamp: () => {
      calls.push("restamp");
    },
  };
  return { model, styles, attributes, calls };
}

function makeDeps(selection: { name: string; tids: number[] } | null = { name: "root", tids: [1, 2] }) {
  const fixture = makeModel();
  const docState: PropertyEditDocState = { path: "root.html", model: fixture.model, redo: [] };
  const log: string[] = [];
  const patches: unknown[] = [];
  const labels: (string | undefined)[][] = [];
  const toasts: string[] = [];
  const deps: PropertyEditDependencies = {
    inspector: {
      resolveContrastPreview: () => [undefined],
      scheduleInspectorRefresh: (onRefresh) => {
        log.push("scheduleRefresh");
        onRefresh?.(undefined);
      },
      contrastGroundRef: { current: undefined },
      computedSelectionStyle: {},
    },
    model: {
      // 类型收窄依据：测试夹具只构造编辑路径会读取的字段，其余字段由真实模型提供。
      modelRef: { current: { state: (name: string) => (name === "root" ? docState as import("../../contracts/editor-model").EditorModelEntry : undefined) } },
      readOnlyRef: { current: false },
      rootName: "root",
      applyModelStyleChanges: (_selection, _docState, patch) => {
        patches.push(patch);
      },
      markModelDirty: (name) => log.push(`dirty:${name}`),
      pushLiveModel: (name) => log.push(`live:${name}`),
      lastEditedTemplateRef: { current: null },
    },
    feedback: {
      showToast: (message) => toasts.push(message),
      cacheFeedbackLabel: (label, key) => labels.push([label, key]),
      incrementSessionEpoch: () => log.push("epoch"),
    },
    history: {
      pushUndoEdit: (_name, key) => {
        log.push(`undo:${key}`);
        return true;
      },
      revokeUndoEdit: () => log.push("revoke"),
    },
    selection: {
      selectionRef: { current: selection },
      selectElements: (name, tids) => log.push(`select:${name}:${tids.join(",")}`),
      retargetSelection: () => log.push("retarget"),
      setSelection: (next) => log.push(`setSelection:${next}`),
      advanceSelectionSequence: () => log.push("advance"),
    },
    view: { getPreviewFrame: () => null },
  };
  return { deps, log, patches, labels, toasts, ...fixture };
}

beforeEach(() => {
  announced.length = 0;
  pickerCalls.length = 0;
});

describe("applySelectionPropertyEdit", () => {
  it("样式写入全部选中元素，记录撤销、补丁、播报与反馈", () => {
    const t = makeDeps();
    applySelectionPropertyEdit(t.deps, "opacity", "0.5");
    expect(t.styles.get(1)).toEqual({ opacity: "0.5" });
    expect(t.styles.get(2)).toEqual({ opacity: "0.5" });
    expect(t.log).toEqual(["undo:opacity"]);
    expect(t.patches).toEqual([{ opacity: "0.5" }]);
    expect(announced).toEqual(["edited opacity"]);
    expect(t.labels).toEqual([["root.html: set opacity=0.5 on 2× div", "root.html:opacity:1,2"]]);
  });

  it("清除样式带 (unset)，补丁里值为空", () => {
    const t = makeDeps();
    applySelectionPropertyEdit(t.deps, "opacity", "0.5");
    t.labels.length = 0;
    applySelectionPropertyEdit(t.deps, "opacity", null);
    expect(t.styles.get(1)).toEqual({});
    expect(t.patches.at(-1)).toEqual({ opacity: null });
    expect(t.labels[0][0]).toBe("root.html: set opacity (unset) on 2× div");
  });

  it("文字与属性修改不打样式补丁", () => {
    const t = makeDeps({ name: "root", tids: [1] });
    applySelectionPropertyEdit(t.deps, "__text", "hello");
    applySelectionPropertyEdit(t.deps, "@alt", "x");
    expect(t.calls).toContain("text:1:hello");
    expect(t.calls).toContain("attr:1:alt=x");
    expect(t.patches).toEqual([undefined, undefined]);
  });

  it("改成非 cover 的 object-fit 与改 @src 时清掉裁剪样式", () => {
    const t = makeDeps({ name: "root", tids: [1] });
    applySelectionPropertyEdit(t.deps, "object-fit", "contain");
    expect(t.calls).toContain("style:1:object-fit=contain");
    expect(t.calls.filter((call) => call.startsWith("style:1:object-"))).toHaveLength(1);
    applySelectionPropertyEdit(t.deps, "@src", "a.png");
    expect(t.calls).toContain("attr:1:src=a.png");
  });

  it("对比度相关属性且只选一个元素时延后到检查器刷新后播报", () => {
    const t = makeDeps({ name: "root", tids: [1] });
    applySelectionPropertyEdit(t.deps, "color", "red");
    expect(t.log).toEqual(["undo:color", "scheduleRefresh"]);
    expect(announced).toEqual(["edited color"]);
  });

  it("font-family 命中网页字体时补链接并重编号，不再打补丁", () => {
    const t = makeDeps({ name: "root", tids: [1] });
    applySelectionPropertyEdit(t.deps, "font-family", "Inter, sans-serif");
    expect(t.calls).toEqual(["style:1:font-family=Inter, sans-serif", "webfont:Inter", "restamp"]);
    expect(t.patches).toEqual([undefined]);
  });

  it("值未通过校验时弹出提示，不记录撤销也不写入", () => {
    const t = makeDeps();
    applySelectionPropertyEdit(t.deps, "opacity", "bad");
    expect(t.toasts).toEqual(["invalid value"]);
    expect(t.log).toEqual([]);
    expect(t.calls).toEqual([]);
  });

  it("受保护属性清空时改为清除", () => {
    const t = makeDeps({ name: "root", tids: [1] });
    applySelectionPropertyEdit(t.deps, "@id", "  ");
    expect(t.calls).toEqual(["attr:1:id=null"]);
  });

  it("没有变化时不收尾也不播报", () => {
    const t = makeDeps();
    applySelectionPropertyEdit(t.deps, "opacity", null);
    expect(t.patches).toEqual([]);
    expect(announced).toEqual([]);
  });

  it("只读、非根画板或没有选区时什么都不做", () => {
    const readOnly = makeDeps();
    readOnly.deps.model.readOnlyRef.current = true;
    applySelectionPropertyEdit(readOnly.deps, "opacity", "1");
    const other = makeDeps({ name: "other", tids: [1] });
    applySelectionPropertyEdit(other.deps, "opacity", "1");
    const none = makeDeps(null);
    applySelectionPropertyEdit(none.deps, "opacity", "1");
    for (const t of [readOnly, other, none]) expect(t.log).toEqual([]);
  });

  it("清空 a 元素的 href 时拆掉链接并重选解出的元素", () => {
    const t = makeDeps({ name: "root", tids: [3] });
    applySelectionPropertyEdit(t.deps, "@href", "");
    expect(t.calls).toEqual(["restamp"]);
    expect(t.log).toEqual([expect.stringMatching(/^undo:link-unwrap-/), "live:root", "dirty:root", "epoch", "select:root:7"]);
    expect(announced).toEqual(["link removed"]);
    expect(t.labels).toEqual([["root.html: removed link on destination clear (kept content)", undefined]]);
    expect(t.deps.model.lastEditedTemplateRef.current).toBe("root");
  });
});

describe("applySelectionPropertyEdits", () => {
  it("批量写入一次记录撤销，补丁只含实际生效的样式", () => {
    const t = makeDeps();
    applySelectionPropertyEdits(t.deps, [
      { prop: "opacity", value: "0.5" },
      { prop: "color", value: null },
    ]);
    expect(t.log).toEqual(["undo:opacity+color"]);
    expect(t.patches).toEqual([{ opacity: "0.5" }]);
    expect(t.labels).toEqual([["root.html: set opacity/color on 2× div", "root.html:opacity/color:1,2"]]);
    expect(announced).toEqual(["edited opacity,color"]);
  });

  it("清除确实删掉了样式时补丁里带 null", () => {
    const t = makeDeps();
    applySelectionPropertyEdits(t.deps, [{ prop: "opacity", value: "1" }]);
    applySelectionPropertyEdits(t.deps, [{ prop: "opacity", value: null }]);
    expect(t.patches.at(-1)).toEqual({ opacity: null });
  });

  it("含属性修改时不能原地打补丁", () => {
    const t = makeDeps();
    applySelectionPropertyEdits(t.deps, [
      { prop: "@alt", value: "x" },
      { prop: "opacity", value: "1" },
    ]);
    expect(t.patches).toEqual([undefined]);
  });

  it("任一项非法时整体放弃并弹出提示", () => {
    const t = makeDeps();
    applySelectionPropertyEdits(t.deps, [
      { prop: "opacity", value: "1" },
      { prop: "width", value: "bad" },
    ]);
    expect(t.toasts).toEqual(["invalid value"]);
    expect(t.log).toEqual([]);
    expect(t.calls).toEqual([]);
  });

  it("live 修改不补网页字体也不播报", () => {
    const t = makeDeps({ name: "root", tids: [1] });
    applySelectionPropertyEdits(t.deps, [{ prop: "font-family", value: "Inter" }], { live: true });
    expect(t.calls).toEqual(["style:1:font-family=Inter"]);
    expect(announced).toEqual([]);
    expect(t.patches).toEqual([{ "font-family": "Inter" }]);
    expect(t.labels).toHaveLength(1);
  });

  it("非 live 的 font-family 补网页字体", () => {
    const t = makeDeps({ name: "root", tids: [1] });
    applySelectionPropertyEdits(t.deps, [{ prop: "font-family", value: "Inter" }]);
    expect(t.calls).toEqual(["style:1:font-family=Inter", "webfont:Inter", "restamp"]);
    expect(t.patches).toEqual([undefined]);
  });

  it("空列表、只读或没有变化时静默返回", () => {
    const empty = makeDeps();
    applySelectionPropertyEdits(empty.deps, []);
    expect(empty.log).toEqual([]);
    const unchanged = makeDeps();
    applySelectionPropertyEdits(unchanged.deps, [{ prop: "opacity", value: null }]);
    expect(unchanged.patches).toEqual([]);
    expect(announced).toEqual([]);
  });
});
