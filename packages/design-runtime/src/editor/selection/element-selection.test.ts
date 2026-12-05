import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { installEditorCssTransforms } from "../css/transforms";
import { selectionActionFailureMessage } from "./actions";
import { containsUneditableSelection, copySelectedElementsHtml, promoteSvgShapeToRoot, selectedElementsInDocumentOrder, selectedRootElementIds } from "./element-order";
import { ancestorTransformScale, canMovePositionedSelection, hasPositionedSelectionAxes, nudgeModelSelection } from "./nudge";
import { createFixtureModel } from "./selection-model.fixture";
import { canReorderSelection, reorderModelSelection, selectionAtStackBoundary, SelectionStackingEvery } from "./stacking";
import {
  clientPointToArtboard,
  navigableChildIds,
  selectionAdjacentSiblings,
  selectionChildren,
  selectionParents,
  selectionSiblingIds,
} from "./tree-navigation";

// 样式元数据的 install 依赖整个运行时，这里只需要 SVG 形状标签表
vi.mock("../inspector/style-metadata", () => ({ svgShapeTags: new Set(["path", "rect", "circle"]) }));
// 变换解析的常量由 install 赋值
beforeAll(() => installEditorCssTransforms()());
afterEach(() => vi.unstubAllGlobals());

// 1 ─ 2 ─ 3、4（顶层）；5 是 1 的子元素；6 是 helmet
const tree = () =>
  createFixtureModel({
    1: { parent: null },
    2: { parent: 1 },
    3: { parent: 1 },
    4: { parent: null },
    5: { parent: 2 },
    6: { parent: 1, tag: "helmet" },
  });

describe("选区元素整理", () => {
  it("选中根：丢掉位于其他已选元素之内的元素", () => {
    expect(selectedRootElementIds(tree(), [5, 1, 4, 2])).toEqual([1, 4]);
  });

  it("含不存在的元素时不能复制", () => {
    expect(containsUneditableSelection(tree(), [1, 99])).toBe(true);
    expect(containsUneditableSelection(tree(), [1, 2])).toBe(false);
    expect(copySelectedElementsHtml(tree(), [1, 99])).toBeNull();
    expect(copySelectedElementsHtml(tree(), [])).toBeNull();
  });

  it("复制：只取选中根，按换行连接", () => {
    expect(copySelectedElementsHtml(tree(), [1, 2, 4])).toBe('<div id="1"></div>\n<div id="4"></div>');
  });

  it("SVG 形状提升到所属 svg 根", () => {
    const withSvg = {
      ...tree(),
      element: (tid: number) =>
        ({ tagName: tid === 5 ? "PATH" : "DIV", closest: () => ({ getAttribute: () => "4" }) }) as unknown as Element,
    };
    expect(promoteSvgShapeToRoot(withSvg, 5)).toBe(4);
    expect(promoteSvgShapeToRoot(withSvg, 2)).toBe(2);
  });

  it("按文档顺序排列，丢弃不存在的元素", () => {
    const model = tree();
    const position = new Map([[4, 0], [1, 1], [2, 2]]);
    vi.stubGlobal("Node", { DOCUMENT_POSITION_FOLLOWING: 4 });
    const withOrder = {
      ...model,
      element: (tid: number) =>
        position.has(tid)
          ? ({ compareDocumentPosition: (other: { tid: number }) => (position.get(other.tid)! > position.get(tid)! ? 4 : 2), tid } as unknown as Element)
          : null,
    };
    expect(selectedElementsInDocumentOrder(withOrder, [2, 99, 4, 1])).toEqual([4, 1, 2]);
  });
});

describe("树导航", () => {
  it("进入子元素时跳过 helmet 等辅助标签并去重", () => {
    expect(navigableChildIds(tree(), 1)).toEqual([2, 3]);
    expect(selectionChildren(tree(), [1, 1])).toEqual([2, 3]);
  });

  it("回到父元素；顶层元素没有父元素", () => {
    expect(selectionParents(tree(), [2, 3, 4])).toEqual([1]);
  });

  it("同级循环切换", () => {
    expect(selectionAdjacentSiblings(tree(), [2], "next")).toEqual([3]);
    expect(selectionAdjacentSiblings(tree(), [3], "next")).toEqual([2]);
    expect(selectionAdjacentSiblings(tree(), [2], "previous")).toEqual([3]);
    expect(selectionAdjacentSiblings(tree(), [5], "next")).toEqual([5]);
  });

  it("同级全部元素取第一个选中元素所在层级", () => {
    expect(selectionSiblingIds(tree(), [3])).toEqual([2, 3]);
    expect(selectionSiblingIds(tree(), [])).toEqual([1, 4]);
  });

  it("画板内的点击位置换算后限制在画板范围内", () => {
    const rect = { left: 100, top: 50, right: 300, bottom: 250, width: 200 };
    expect(clientPointToArtboard(10, 20, rect, 400)).toEqual({ x: 105, y: 60 });
    expect(clientPointToArtboard(1000, 1000, rect)).toEqual({ x: 300, y: 250 });
    expect(clientPointToArtboard(NaN, 0, rect)).toBeNull();
    expect(clientPointToArtboard(2e6, 0, rect)).toBeNull();
  });
});

describe("堆叠顺序", () => {
  const siblings = () => createFixtureModel({ 1: { parent: null }, 2: { parent: null }, 3: { parent: null }, 4: { parent: null } });

  it("前移一层", () => {
    const model = siblings();
    const moved = reorderModelSelection(model, [2], 1);
    expect(moved).toHaveLength(1);
    expect(model.order(null)).toEqual([1, 3, 2, 4]);
  });

  it("多选移到最前保持彼此顺序", () => {
    const model = siblings();
    reorderModelSelection(model, [1, 2], 1, true);
    expect(model.order(null)).toEqual([3, 4, 1, 2]);
  });

  it("已在边缘时不移动并返回 null", () => {
    const model = siblings();
    expect(reorderModelSelection(model, [4], 1, true)).toBeNull();
    expect(reorderModelSelection(model, [1], -1)).toBeNull();
    expect(model.order(null)).toEqual([1, 2, 3, 4]);
  });

  it("判断能否继续移动与是否已贴边", () => {
    const model = siblings();
    expect(canReorderSelection(model, [4], 1)).toBe(false);
    expect(canReorderSelection(model, [4], -1)).toBe(true);
    expect(selectionAtStackBoundary(model, [3, 4], 4, 1)).toBe(true);
    expect(selectionAtStackBoundary(model, [2, 4], 4, 1)).toBe(false);
    expect(SelectionStackingEvery(model, [1, 2], -1)).toBe(true);
  });
});

describe("方向键微移", () => {
  const positioned = () =>
    createFixtureModel({
      1: { parent: null, style: { position: "absolute", left: "10px", top: "20px" } },
      2: { parent: null, style: { position: "absolute", right: "5px", bottom: "5px" } },
      3: { parent: null },
    });

  it("只有 absolute 或 fixed 定位的元素才能微移；单选可用画板里量到的定位兜底", () => {
    expect(canMovePositionedSelection(positioned(), [1, 2])).toBe(true);
    expect(canMovePositionedSelection(positioned(), [1, 3])).toBe(false);
    expect(canMovePositionedSelection(positioned(), [3], "fixed")).toBe(true);
    expect(canMovePositionedSelection(positioned(), [3, 1], "fixed")).toBe(false);
    expect(canMovePositionedSelection(positioned(), [])).toBe(false);
  });

  it("写回 left/top；使用 right/bottom 定位的元素反向写回", () => {
    const model = positioned();
    nudgeModelSelection(model, [1, 2], 4, -2);
    expect([model.style(1, "left"), model.style(1, "top")]).toEqual(["14px", "18px"]);
    expect([model.style(2, "right"), model.style(2, "bottom")]).toEqual(["1px", "7px"]);
  });

  it("位移为 0 的方向不写样式", () => {
    const model = positioned();
    nudgeModelSelection(model, [1], 3, 0);
    expect(model.style(1, "top")).toBe("20px");
    expect(model.style(1, "left")).toBe("13px");
  });

  it("祖先水平镜像时移动方向相反", () => {
    const model = createFixtureModel({
      1: { parent: null, computed: { transform: "scaleX(-1)" } },
      2: { parent: 1, style: { position: "absolute", left: "10px", top: "0px" } },
    });
    expect(ancestorTransformScale(model, 2)).toEqual({ x: -1, y: 1 });
    nudgeModelSelection(model, [2], 4, 0);
    expect(model.style(2, "left")).toBe("6px");
  });

  it("祖先带旋转或单独的 rotate 属性时放弃判断", () => {
    const rotated = createFixtureModel({ 1: { parent: null, computed: { rotate: "30deg" } }, 2: { parent: 1 } });
    expect(ancestorTransformScale(rotated, 2)).toEqual({ x: 1, y: 1 });
  });

  it("需要移动的方向上都已有行内定位才算可微移", () => {
    expect(hasPositionedSelectionAxes(positioned(), [1, 2], 1, 1)).toBe(true);
    expect(hasPositionedSelectionAxes(positioned(), [1, 3], 1, 0)).toBe(false);
    expect(hasPositionedSelectionAxes(positioned(), [3], 0, 0)).toBe(true);
  });
});

describe("删除与复制失败提示", () => {
  it("整体被别人的改动抢先", () => {
    expect(selectionActionFailureMessage("duplicate", 0, false)).toContain("duplicate the elements you selected");
  });

  it("部分画板冲突时说明受影响的画板数", () => {
    expect(selectionActionFailureMessage("duplicate", 2, true)).toContain("except in 2 artboards");
    expect(selectionActionFailureMessage("delete", 2, true)).toMatch(/^Deleted, except in 2 artboards/);
  });
});
