import { parseCssTransform } from "../css/transforms";
import type { SelectionModel } from "./selection-model";

/** 角度单位换算成半圈数（180deg = 1）。 */
const rotationUnitToHalfTurns: Record<string, number> = {
  deg: 1 / 180,
  rad: 1 / Math.PI,
  turn: 2,
  grad: 1 / 200,
};

/**
 * 选中的元素是否都能用方向键微移：每个元素都必须是 absolute 或 fixed 定位。
 * 只选一个元素时，行内样式没写 position 可以用 singleElementPosition（画板里量到的定位）兜底。
 */
export function canMovePositionedSelection(
  model: SelectionModel,
  items: readonly number[],
  singleElementPosition?: string,
): boolean {
  if (items.length === 0) return false;
  for (const tid of items) {
    const position =
      model.inlineStyleValue(tid, "position") || (items.length === 1 ? (singleElementPosition ?? "") : "") || "";
    if (position !== "absolute" && position !== "fixed") return false;
  }
  return true;
}

/**
 * 祖先链上的缩放与翻转对坐标轴方向的影响：返回 x、y 各为 1（同向）或 -1（镜像）。
 * 遇到旋转、非等比或无法解析的变换时放弃判断，返回 { x: 1, y: 1 }。
 */
export function ancestorTransformScale(model: SelectionModel, tid: number): { x: 1 | -1; y: 1 | -1 } {
  let scaleX = 1;
  let scaleY = 1;
  for (let currentTid = model.parentTid(tid); currentTid != null; currentTid = model.parentTid(currentTid)) {
    if (
      ["rotate", "scale", "translate"].some(
        (property) => !["", "none"].includes(model.effectiveStyleValue(currentTid, property).trim()),
      )
    )
      return { x: 1, y: 1 };
    const transform = model.effectiveStyleValue(currentTid, "transform").trim();
    if (transform === "" || transform === "none") continue;
    const matrixValues = /^matrix\(([^)]*)\)$/i
      .exec(transform)?.[1]!
      .split(",")
      .map((part) => (/^\s*[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?\s*$/i.test(part) ? Number(part) : NaN));
    if (matrixValues) {
      if (
        matrixValues.length !== 6 ||
        matrixValues.some((component) => !Number.isFinite(component)) ||
        matrixValues[1] !== 0 ||
        matrixValues[2] !== 0 ||
        matrixValues[0] === 0 ||
        matrixValues[3] === 0
      )
        return { x: 1, y: 1 };
      scaleX *= Math.sign(matrixValues[0]!);
      scaleY *= Math.sign(matrixValues[3]!);
      continue;
    }
    const parsedTransform = parseCssTransform(transform);
    const rotationTurns: number = parsedTransform
      ? parsedTransform.rotate.value * (rotationUnitToHalfTurns[parsedTransform.rotate.unit.toLowerCase() || "deg"] ?? NaN)
      : NaN;
    if (!parsedTransform || !(Math.abs(Math.sin(rotationTurns * Math.PI)) <= 1e-4)) return { x: 1, y: 1 };
    const flipSign = Math.round(rotationTurns) % 2 === 0 ? 1 : -1;
    scaleX *= flipSign * Math.sign(parsedTransform.scaleX || 1);
    scaleY *= flipSign * Math.sign(parsedTransform.scaleY || 1);
  }
  return { x: scaleX < 0 ? -1 : 1, y: scaleY < 0 ? -1 : 1 };
}

/**
 * 把每个选中元素沿 (deltaX, deltaY) 微移，写回 left/top（已用 right/bottom 定位的元素写回 right/bottom）。
 * 祖先的镜像翻转会反转移动方向；某个方向的位移为 0 时不写该方向。
 * fallbackStyles 只在单选时生效，提供行内样式里没写的偏移当前值。
 */
export function nudgeModelSelection(
  model: SelectionModel,
  tids: readonly number[],
  deltaX: number,
  deltaY: number,
  fallbackStyles?: Record<string, string> | null,
): void {
  const isSingleSelection = tids.length === 1;
  for (const tid of tids) {
    const axisScale = ancestorTransformScale(model, tid);
    const [offsetX, offsetY] = [deltaX * axisScale.x, deltaY * axisScale.y];
    const readOffset = (property: string): number => {
      const inlineValue = model.inlineStyleValue(tid, property);
      const numericValue = parseFloat(
        inlineValue || (isSingleSelection && fallbackStyles ? (fallbackStyles[property] ?? "") : "") || "0",
      );
      return Number.isFinite(numericValue) ? numericValue : 0;
    };
    const hasInlineStyle = (property: string): boolean => !!model.inlineStyleValue(tid, property);
    const horizontalSide = hasInlineStyle("right") && !hasInlineStyle("left") ? "right" : "left";
    const verticalSide = hasInlineStyle("bottom") && !hasInlineStyle("top") ? "bottom" : "top";
    offsetX !== 0 &&
      model.setStyleProperty(
        tid,
        horizontalSide,
        `${readOffset(horizontalSide) + (horizontalSide === "right" ? -offsetX : offsetX)}px`,
      );
    offsetY !== 0 &&
      model.setStyleProperty(
        tid,
        verticalSide,
        `${readOffset(verticalSide) + (verticalSide === "bottom" ? -offsetY : offsetY)}px`,
      );
  }
}

/** 每个选中元素在需要移动的方向上都已有行内定位（left/right 与 top/bottom）；位移为 0 的方向不要求。 */
export function hasPositionedSelectionAxes(
  model: SelectionModel,
  tids: readonly number[],
  deltaX: number,
  deltaY: number,
): boolean {
  const hasInlineStyle = (tid: number, property: string): boolean => !!model.inlineStyleValue(tid, property);
  return tids.every(
    (tid) =>
      (deltaX === 0 || hasInlineStyle(tid, "left") || hasInlineStyle(tid, "right")) &&
      (deltaY === 0 || hasInlineStyle(tid, "top") || hasInlineStyle(tid, "bottom")),
  );
}
