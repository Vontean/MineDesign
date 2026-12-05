import { beforeAll, describe, expect, it, vi } from "vitest";
import { installEditorCssDeclarations } from "../css/declarations";
import { installEditorCssTransforms } from "../css/transforms";
import { createFixtureModel } from "../selection/selection-model.fixture";
import type { SelectionModel } from "../selection/selection-model";
import {
  CouldnTFlipRightNowTryAgainMessage,
  ThisComponentManagesItselfSoItMessage,
  ThisHasNoWidthOfItsMessage,
  ThisOnlyWrapsOtherLayersSoMessage,
  codedTransformFlipMessage,
  conditionalGroupFlipMessage,
  flipModelSelection,
  canFlipSelection,
  inspectFlipSelection,
  partialFlipMessage,
  selectionNeedsFlipInspection,
  type FlipInspection,
} from "./flip-elements";

vi.mock("../html/authoring", () => ({ DcTplAttribute: "data-dc-tpl" }));

beforeAll(() => {
  installEditorCssTransforms()();
  installEditorCssDeclarations()();
});

const centred: FlipInspection = { centre: { x: 0, y: 0 } };
const inspections = (entries: Record<number, FlipInspection>): Map<number, FlipInspection> =>
  new Map(Object.entries(entries).map(([tid, inspection]) => [Number(tid), inspection]));

describe("canFlipSelection", () => {
  it("普通元素可以翻转", () => {
    const model = createFixtureModel({ 1: { parent: null }, 2: { parent: 1 } });
    expect(canFlipSelection(model, [2], "horizontal")).toBeUndefined();
  });

  it("组件实例、条件分组与托管组件给出对应原因", () => {
    const model = createFixtureModel({
      1: { parent: null },
      2: { parent: 1, tag: "dc-import" },
      3: { parent: 1, tag: "sc-if" },
    });
    expect(canFlipSelection(model, [2], "horizontal")).toBeDefined();
    expect(canFlipSelection(model, [3], "vertical")).toBe(conditionalGroupFlipMessage());
    const managed: SelectionModel = { ...model, isUneditable: () => true };
    expect(canFlipSelection(managed, [1], "horizontal")).toBe(ThisComponentManagesItselfSoItMessage());
  });

  it("多个元素只要有一个能翻转就可以", () => {
    const model = createFixtureModel({ 1: { parent: null }, 2: { parent: 1, tag: "sc-if" }, 3: { parent: 1 } });
    expect(canFlipSelection(model, [2, 3], "horizontal")).toBeUndefined();
    expect(canFlipSelection(model, [2], "horizontal")).toBe(conditionalGroupFlipMessage());
  });
});

describe("flipModelSelection", () => {
  it("没有 transform 的元素左右翻转写入 scaleX(-1)", () => {
    const model = createFixtureModel({ 1: { parent: null } });
    expect(flipModelSelection(model, [1], "horizontal", inspections({ 1: centred }))).toEqual({ flipped: [1] });
    expect(model.style(1, "transform")).toBe("scaleX(-1)");
  });

  it("上下翻转写入 scaleY(-1)", () => {
    const model = createFixtureModel({ 1: { parent: null } });
    flipModelSelection(model, [1], "vertical", inspections({ 1: centred }));
    expect(model.style(1, "transform")).toBe("scaleY(-1)");
  });

  it("已有旋转与缩放时取反并保持顺序", () => {
    const model = createFixtureModel({ 1: { parent: null, style: { transform: "rotate(30deg) scale(2)" } } });
    flipModelSelection(model, [1], "horizontal", inspections({ 1: { ...centred, transformed: true } }));
    expect(model.style(1, "transform")).toBe("rotate(-30deg) scale(-2, 2)");
  });

  it("翻转两次回到原样（用空 transform 表示）", () => {
    const model = createFixtureModel({ 1: { parent: null } });
    flipModelSelection(model, [1], "horizontal", inspections({ 1: centred }));
    const flippedAgain = flipModelSelection(model, [1], "horizontal", inspections({ 1: { ...centred, transformed: true } }));
    expect(flippedAgain.flipped).toEqual([1]);
    expect(model.style(1, "transform")).toBe("");
  });

  it("还没量到状态时整体不翻转并要求重试", () => {
    const model = createFixtureModel({ 1: { parent: null }, 2: { parent: null } });
    expect(flipModelSelection(model, [1, 2], "horizontal", inspections({ 1: centred }))).toEqual({
      flipped: [],
      refused: CouldnTFlipRightNowTryAgainMessage(),
    });
    expect(model.style(1, "transform")).toBe("");
  });

  it("部分元素被拒绝时其余照常翻转，refused 给第一条原因", () => {
    const model = createFixtureModel({ 1: { parent: null }, 2: { parent: null }, 3: { parent: null } });
    const result = flipModelSelection(
      model,
      [1, 2, 3],
      "horizontal",
      inspections({ 1: centred, 2: { boxless: true }, 3: { ...centred, flat: { x: true, y: false } } }),
    );
    expect(result).toEqual({ flipped: [1], refused: ThisOnlyWrapsOtherLayersSoMessage() });
    expect(model.style(2, "transform")).toBe("");
  });

  it("全部被拒绝时取第一条原因", () => {
    const model = createFixtureModel({ 1: { parent: null } });
    expect(flipModelSelection(model, [1], "horizontal", inspections({ 1: { ...centred, flat: { x: true, y: false } } }))).toEqual({
      flipped: [],
      refused: ThisHasNoWidthOfItsMessage(),
    });
  });

  it("用独立 rotate、scale 属性写的变换不翻转", () => {
    const model = createFixtureModel({ 1: { parent: null } });
    expect(flipModelSelection(model, [1], "horizontal", inspections({ 1: { ...centred, axisProps: true } })).refused).toBe(
      codedTransformFlipMessage(),
    );
  });

  it("元素中心偏离变换原点时补偿平移，元素留在原处", () => {
    const model = createFixtureModel({ 1: { parent: null } });
    flipModelSelection(model, [1], "horizontal", inspections({ 1: { centre: { x: 20, y: 0 } } }));
    expect(model.style(1, "transform")).toBe("translate(40px, 0px) scaleX(-1)");
  });
});

describe("selectionNeedsFlipInspection", () => {
  it("有元素没量到状态时需要先量取", () => {
    const model = createFixtureModel({ 1: { parent: null } });
    expect(selectionNeedsFlipInspection(model, [1], new Map())).toBe(true);
    expect(selectionNeedsFlipInspection(model, [1], inspections({ 1: centred }))).toBe(false);
  });
});

describe("inspectFlipSelection", () => {
  const report = (extra: Record<string, unknown> = {}) => ({
    pose: { centre: { x: 1, y: 2 }, inline: false },
    computed: { transform: "none" },
    ...extra,
  });

  it("整理画板回报的元素状态，量取失败或格式无效的元素不在结果里", async () => {
    const model = createFixtureModel({ 1: { parent: null }, 2: { parent: null }, 3: { parent: null } });
    const measure = async (tid: number): Promise<unknown> => {
      if (tid === 1) return report();
      if (tid === 2) throw new Error("fail");
      return { pose: { centre: { x: "bad", y: 0 }, inline: false }, computed: {} };
    };
    const result = await inspectFlipSelection(model, [1, 2, 3], measure);
    expect([...result.keys()]).toEqual([1]);
    expect(result.get(1)).toEqual({ centre: { x: 1, y: 2 } });
  });

  it("没有外框与未显示的元素有各自的标记", async () => {
    const model = createFixtureModel({ 1: { parent: null }, 2: { parent: null } });
    const measure = async (tid: number): Promise<unknown> => (tid === 1 ? { pose: { boxless: true } } : { missing: true });
    const result = await inspectFlipSelection(model, [1, 2], measure);
    expect(result.get(1)).toEqual({ boxless: true });
    expect(result.get(2)).toEqual({ unrendered: true });
  });

  it("计算样式里的 transform 与作者写的对不上时去掉 transform 再量一次", async () => {
    const model = createFixtureModel({ 1: { parent: null } });
    const calls: boolean[] = [];
    const measure = async (_tid: number, _properties: string[], suppressTransform: boolean): Promise<unknown> => {
      calls.push(suppressTransform);
      return report({ computed: { transform: suppressTransform ? "none" : "matrix(1, 0, 0, 1, 0, 0)" } });
    };
    await inspectFlipSelection(model, [1], measure);
    expect(calls).toEqual([false, true]);
  });
});

describe("partialFlipMessage", () => {
  it("没有任何元素被翻转时直接给出拒绝原因，并补句号", () => {
    expect(partialFlipMessage("Nope", false)).toBe("Nope.");
    expect(partialFlipMessage("Nope.", false)).toBe("Nope.");
  });

  it("部分被翻转时说明哪类没翻转", () => {
    expect(partialFlipMessage(conditionalGroupFlipMessage(), true)).not.toBe(conditionalGroupFlipMessage());
    expect(partialFlipMessage("custom", true, { custom: "自定义对象" })).toContain("自定义对象");
  });
});
