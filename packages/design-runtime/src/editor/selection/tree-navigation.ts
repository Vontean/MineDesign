import { promoteSvgShapeToRoot } from "./element-order";
import type { SelectionModel } from "./selection-model";

/** 导航时跳过的辅助标签（不在画面里显示，也不能被选中）。 */
const helperTagPattern = /^(helmet|sc-helmet|script|style|link|noscript|template)$/i;

const isNavigable = (model: SelectionModel, tid: number): boolean => !helperTagPattern.test(model.tagName(tid) ?? "");

/** 丢弃已不存在的元素。 */
const existingTids = (model: SelectionModel, tids: readonly number[]): number[] =>
  tids.filter((tid) => model.element(tid) != null);

const uniqueTids = (tids: readonly number[]): number[] => [...new Set(tids)];

/**
 * 把预览帧内的点击位置换算到画板上，并限制在画板范围内。
 * frameWidth 是预览帧的内部宽度，用来还原缩放；坐标不是有限数或绝对值不小于 1e6 时返回 null。
 */
export function clientPointToArtboard(
  clientX: unknown,
  clientY: unknown,
  artboardRect: Pick<DOMRect, "left" | "top" | "right" | "bottom" | "width">,
  frameWidth?: number,
): { x: number; y: number } | null {
  const isUsableCoordinate = (coordinate: unknown): coordinate is number =>
    typeof coordinate == "number" && Number.isFinite(coordinate) && Math.abs(coordinate) < 1e6;
  if (!isUsableCoordinate(clientX) || !isUsableCoordinate(clientY)) return null;
  const scale = frameWidth ? artboardRect.width / frameWidth : 1;
  return {
    x: Math.min(artboardRect.right, Math.max(artboardRect.left, clientX * scale + artboardRect.left)),
    y: Math.min(artboardRect.bottom, Math.max(artboardRect.top, clientY * scale + artboardRect.top)),
  };
}

/** parentTid 下可以被方向键导航到的子元素（parentTid 为 null 表示顶层）。 */
export function navigableChildIds(model: SelectionModel, parentTid: number | null): number[] {
  return model.childTids(parentTid).filter((tid) => isNavigable(model, tid));
}

/** 选中元素的所有可导航子元素（进入下一层）；去重。 */
export function selectionChildren(model: SelectionModel, tids: readonly number[]): number[] {
  return uniqueTids(existingTids(model, tids).flatMap((tid) => navigableChildIds(model, tid)));
}

/** 选中元素的父元素（回到上一层）；去重，顶层元素没有父元素。 */
export function selectionParents(model: SelectionModel, tids: readonly number[]): number[] {
  return uniqueTids(
    existingTids(model, tids)
      .map((tid) => model.parentTid(tid))
      .filter((parentTid): parentTid is number => parentTid != null),
  );
}

/**
 * 在同级里循环切换到下一个（direction 为 "next"）或上一个（其他值）元素；只有一个同级、或元素不在可导航列表里时保持不变。
 */
export function selectionAdjacentSiblings(
  model: SelectionModel,
  tids: readonly number[],
  direction: string,
): number[] {
  return uniqueTids(
    existingTids(model, tids).map((tid) => {
      const siblings = navigableChildIds(model, model.parentTid(tid));
      const index = siblings.indexOf(tid);
      return index < 0 || siblings.length < 2
        ? tid
        : siblings[(index + (direction === "next" ? 1 : siblings.length - 1)) % siblings.length]!;
    }),
  );
}

/** 第一个选中元素所在层级的全部可导航元素；选区为空时取顶层。 */
export function selectionSiblingIds(model: SelectionModel, tids: readonly number[]): number[] {
  const firstTid = existingTids(model, tids)[0];
  return navigableChildIds(model, firstTid == null ? null : model.parentTid(firstTid));
}

/**
 * 把选区里的 SVG 形状提升到所属 svg 根。
 * targets 是提升后去重的结果，promoted 表示结果与原选区是否不同。
 */
export function promotedSvgSelection(
  model: SelectionModel,
  tids: readonly number[],
): { targets: number[]; promoted: boolean } {
  const validTids = existingTids(model, tids);
  const targets = uniqueTids(validTids.map((tid) => promoteSvgShapeToRoot(model, tid)));
  const hasPromoted = targets.length !== validTids.length || targets.some((target, index) => target !== validTids[index]);
  return { targets, promoted: hasPromoted };
}
