import { uiMessage } from '@minedesign/contracts/ui-messages';
import type { Point } from "../../contracts/geometry";
import { getStyleProperty } from "../css/declarations";
import { parseCssTransform, serializeCssTransform } from "../css/transforms";
import { DcTplAttribute } from "../html/authoring";
import { selectedRootElementIds } from "../selection/element-order";
import type { SelectionModel } from "../selection/selection-model";
import { inspectSvgArrow } from "../svg/arrows";
import { setSvgLineEndpoints } from "../svg/layout";

export const GeometryFlipElementsLabel = (): string => uiMessage("inspector.flipElements.aComponentInstanceCanT");
export const ThisComponentManagesItselfSoItMessage = (): string => uiMessage("inspector.flipElements.thisComponentManagesItselfSo");
export const conditionalGroupFlipMessage = (): string => uiMessage("inspector.flipElements.aConditionalOrRepeatingGroup");
export const ThisOnlyWrapsOtherLayersSoMessage = (): string => uiMessage("inspector.flipElements.thisOnlyWrapsOtherLayers");
export const ThisHasNoWidthOfItsMessage = (): string => uiMessage("inspector.flipElements.thisHasNoWidthOf");
export const ThisHasNoHeightOfItsMessage = (): string => uiMessage("inspector.flipElements.thisHasNoHeightOf");
export const ThisIsnTShownOnThePageMessage = (): string => uiMessage("inspector.flipElements.thisIsnTShownOn");
export const codedTransformFlipMessage = (): string => uiMessage("inspector.flipElements.itsRotationOrScaleIs");
export const inlineTextFlipMessage = (): string => uiMessage("inspector.flipElements.partOfALineOf");
export const codedPositionFlipMessage = (): string => uiMessage("inspector.flipElements.itsPositionIsSetIn");
export const ThisRepeatedElementCanTBeFlippedMessage = (): string => uiMessage("inspector.flipElements.thisRepeatedElementCanT");
export const FlippingThisWayWouldnTChangeItMessage = (): string => uiMessage("inspector.flipElements.flippingThisWayWouldnT");
export const FinishEditingThisDrawingSPointsToMessage = (): string => uiMessage("inspector.flipElements.finishEditingThisDrawingS");
export const finishCroppingToFlipMessage = (): string => uiMessage("inspector.flipElements.finishCroppingToFlip");
export const CouldnTFlipRightNowTryAgainMessage = (): string => uiMessage("inspector.flipElements.couldnTFlipRightNow");
// 拒绝原因 -> 被拒绝对象的描述；读取时取值，切换语言后立即生效
export const GeometryFlipElementsYtMytOytConfig = (): Record<string, string> => ({
  [GeometryFlipElementsLabel()]: uiMessage("inspector.flipElements.describeComponentInstance"),
  [ThisComponentManagesItselfSoItMessage()]: uiMessage("inspector.flipElements.describeSelfManagedComponent"),
  [conditionalGroupFlipMessage()]: uiMessage("inspector.flipElements.describeConditionalGroup"),
  [ThisOnlyWrapsOtherLayersSoMessage()]: uiMessage("inspector.flipElements.describeWrapperLayer"),
  [ThisHasNoWidthOfItsMessage()]: uiMessage("inspector.flipElements.describeNoWidthLayer"),
  [ThisHasNoHeightOfItsMessage()]: uiMessage("inspector.flipElements.describeNoHeightLayer"),
  [ThisIsnTShownOnThePageMessage()]: uiMessage("inspector.flipElements.describeHiddenLayer"),
  [codedTransformFlipMessage()]: uiMessage("inspector.flipElements.describeCodedTransform"),
  [inlineTextFlipMessage()]: uiMessage("inspector.flipElements.describeInlineText"),
  [codedPositionFlipMessage()]: uiMessage("inspector.flipElements.describeCodedPosition"),
  [ThisRepeatedElementCanTBeFlippedMessage()]: uiMessage("inspector.flipElements.describeRepeatedElement"),
});

/** 翻转方向：horizontal 左右翻转，vertical 上下翻转。 */
export type FlipAxis = "horizontal" | "vertical";

/**
 * 画板里量到的元素状态（解析自画板脚本的回报）：
 * boxless 无外框，unrendered 未显示，其余字段描述翻转前需要知道的布局。
 */
export interface FlipInspection {
  boxless?: true;
  unrendered?: true;
  /** 元素中心相对自身变换原点的偏移。 */
  centre?: Point;
  inline?: true;
  flat?: { x: boolean; y: boolean };
  /** 计算样式里有 transform。 */
  transformed?: true;
  /** 计算样式里用了独立的 rotate、scale 或 translate 属性。 */
  axisProps?: true;
}

/** 向画板量取元素翻转所需的计算样式与姿态；suppressTransform 为 true 时在去掉 transform 的状态下量。 */
export type FlipMeasure = (tid: number, properties: string[], suppressTransform: boolean) => Promise<unknown>;

/** 翻转结果：flipped 是已翻转的元素；refused 是被拒绝的原因（部分元素被拒绝时 flipped 仍包含其余元素）。 */
export interface FlipOutcome {
  flipped: number[];
  refused?: string;
}

interface FlipTransform {
  x: { value: number; unit: string };
  y: { value: number; unit: string };
  rotate: { value: number; unit: string };
  scaleX: number;
  scaleY: number;
}

interface SvgFlipEndpoints {
  /** 箭头杆的检查结果。 */
  arrow: { shaft: Element; sx: number; sy: number; ex: number; ey: number; legacy?: boolean };
  shaftTid: number;
  x: number;
  y: number;
  w: number;
  h: number;
}

/** 向画板量取的计算样式。 */
const measuredProperties = ["transform", "rotate", "scale", "translate"];
/** 坐标的合理上限，超出视为无效数据。 */
const coordinateLimit = 1e5;
/** 偏移小于这个值（像素）时翻转不需要补偿位置。 */
const minimumFlipOffset = 1;
/** 变换函数在 CSS 中允许的先后顺序：平移、旋转、缩放。 */
const transformFunctionOrder: Record<string, number> = {
  translate: 0,
  translatex: 0,
  translatey: 0,
  rotate: 1,
  scale: 2,
  scalex: 2,
  scaley: 2,
};
/** 角度单位换算成弧度的系数。 */
const angleUnitToRadians: Record<string, number> = {
  deg: Math.PI / 180,
  rad: 1,
  turn: 2 * Math.PI,
  grad: Math.PI / 200,
};
const roundToHundredth = (amount: number): number => Math.round(amount * 100) / 100 || 0;
const groupTagPattern = /^(sc-if|sc-for|helmet|sc-helmet)$/i;

const asRecord = (value: unknown): Record<string, unknown> | null =>
  typeof value == "object" && value !== null ? (value as Record<string, unknown>) : null;

/** 把画板脚本回报的元素状态整理成 FlipInspection；格式不对（缺字段、坐标无效）时返回 null。 */
function parseFlipInspection(rawInspection: unknown): FlipInspection | null {
  const inspection = asRecord(rawInspection);
  if (inspection === null) return null;
  const pose = asRecord(inspection.pose);
  if (pose !== null && pose.boxless === true) return { boxless: true };
  if (inspection.missing === true || inspection.rendered === false) return { unrendered: true };
  const computed = asRecord(inspection.computed);
  if (computed === null || pose === null) return null;
  const flatAxes = asRecord(pose.flat) ?? {};
  const centrePoint = asRecord(pose.centre) ?? {};
  const isValidCoordinate = (candidate: unknown): candidate is number =>
    typeof candidate == "number" && Number.isFinite(candidate) && Math.abs(candidate) <= coordinateLimit;
  if (!isValidCoordinate(centrePoint.x) || !isValidCoordinate(centrePoint.y) || typeof pose.inline != "boolean")
    return null;
  const hasComputedValue = (property: string): boolean => {
    const value = computed[property];
    return typeof value == "string" && !["", "none"].includes(value.trim());
  };
  return {
    centre: { x: centrePoint.x, y: centrePoint.y },
    ...(pose.inline ? { inline: true as const } : {}),
    ...(flatAxes.x === true || flatAxes.y === true ? { flat: { x: flatAxes.x === true, y: flatAxes.y === true } } : {}),
    ...(hasComputedValue("transform") ? { transformed: true as const } : {}),
    ...(hasComputedValue("rotate") || hasComputedValue("scale") || hasComputedValue("translate")
      ? { axisProps: true as const }
      : {}),
  };
}

/**
 * 向画板量取要翻转的元素。已有 transform 的状态与计算样式对不上时，去掉 transform 再量一次。
 * 返回量到的元素状态，量取失败或格式无效的元素不在结果里。
 */
export async function inspectFlipSelection(
  model: SelectionModel,
  selection: readonly number[],
  measure: FlipMeasure,
): Promise<Map<number, FlipInspection>> {
  const inspectTarget = async (tid: number, isTransformSuppressed: boolean): Promise<FlipInspection | null> =>
    parseFlipInspection(await measure(tid, measuredProperties, isTransformSuppressed).catch(() => null));
  const needsReinspection = (tid: number, inspection: FlipInspection | null): boolean =>
    inspection != null &&
    inspection.unrendered !== true &&
    (inspection.transformed === true) === ["", "none"].includes(model.effectiveStyleValue(tid, "transform").trim());
  const targets = flipSelectionTargets(model, selection);
  const inspections = await Promise.all(
    targets.map(async (tid) => {
      const firstInspection = await inspectTarget(tid, false);
      return needsReinspection(tid, firstInspection) ? inspectTarget(tid, true) : firstInspection;
    }),
  );
  return new Map(targets.flatMap((tid, targetIndex): Array<[number, FlipInspection]> => {
    const inspection = inspections[targetIndex];
    return inspection ? [[tid, inspection]] : [];
  }));
}

/** transform 里的函数是否按平移、旋转、缩放的顺序出现（其他顺序翻转后会改变视觉效果）。 */
function isOrderedSimpleTransform(transformText: string): boolean {
  let index = 0;
  for (const [, functionName] of transformText.matchAll(/([a-zA-Z]+)\(/g)) {
    const lowerFunctionName = functionName!.toLowerCase();
    if (!Object.hasOwn(transformFunctionOrder, lowerFunctionName) || transformFunctionOrder[lowerFunctionName]! < index)
      return false;
    index = transformFunctionOrder[lowerFunctionName]!;
  }
  return true;
}

function serializeFlipTransform(transform: FlipTransform): string {
  const formatNumber = (amount: number, unit: string): string =>
    (/e/i.test(String(amount)) ? amount.toFixed(12).replace(/\.?0+$/, "") : String(amount || 0)) + unit;
  const parts: string[] = [];
  (transform.x.value !== 0 || transform.y.value !== 0) &&
    parts.push(
      "translate(" +
        formatNumber(transform.x.value, transform.x.unit || "px") +
        ", " +
        formatNumber(transform.y.value, transform.y.unit || "px") +
        ")",
    );
  transform.rotate.value !== 0 &&
    parts.push("rotate(" + formatNumber(transform.rotate.value, transform.rotate.unit || "deg") + ")");
  (transform.scaleX !== 1 || transform.scaleY !== 1) &&
    parts.push(
      transform.scaleX === transform.scaleY
        ? "scale(" + formatNumber(transform.scaleX, "") + ")"
        : transform.scaleY === 1
          ? "scaleX(" + formatNumber(transform.scaleX, "") + ")"
          : transform.scaleX === 1
            ? "scaleY(" + formatNumber(transform.scaleY, "") + ")"
            : "scale(" + formatNumber(transform.scaleX, "") + ", " + formatNumber(transform.scaleY, "") + ")",
    );
  return parts.join(" ");
}

/**
 * 翻转后的 transform 文本：取反旋转与对应轴的缩放，并按元素中心 centre 补偿平移，使元素留在原处。
 * 返回 null 表示 transform 写法太复杂无法翻转；返回 "offset" 表示需要补偿位移但平移不是 px 单位。
 */
function flipElementTransform(transformText: string, axis: FlipAxis, centre?: Point | null): string | null {
  const parsed: FlipTransform | null = parseCssTransform(transformText);
  if (!parsed || !isOrderedSimpleTransform(transformText ?? "")) return null;
  const finiteOrZero = (candidate: unknown): number =>
    typeof candidate == "number" && Number.isFinite(candidate) && Math.abs(candidate) <= coordinateLimit ? candidate : 0;
  const radians = parsed.rotate.value * (angleUnitToRadians[parsed.rotate.unit.toLowerCase() || "deg"] ?? Math.PI / 180);
  const [centreX, centreY] = [finiteOrZero(centre?.x) * parsed.scaleX, finiteOrZero(centre?.y) * parsed.scaleY];
  const offsetShift =
    axis === "horizontal"
      ? 2 * (Math.cos(radians) * centreX - Math.sin(radians) * centreY)
      : 2 * (Math.sin(radians) * centreX + Math.cos(radians) * centreY);
  const needsOffset = Math.abs(offsetShift) >= minimumFlipOffset;
  const offsetAxis = axis === "horizontal" ? parsed.x : parsed.y;
  if (needsOffset && offsetAxis.value !== 0 && offsetAxis.unit.toLowerCase() !== "px") return "offset";
  const offsetState = { value: roundToHundredth(offsetAxis.value + offsetShift), unit: "px" };
  return serializeFlipTransform({
    x: needsOffset && axis === "horizontal" ? offsetState : parsed.x,
    y: needsOffset && axis === "vertical" ? offsetState : parsed.y,
    rotate: { value: -parsed.rotate.value || 0, unit: parsed.rotate.unit },
    scaleX: axis === "horizontal" ? -parsed.scaleX || 0 : parsed.scaleX,
    scaleY: axis === "vertical" ? -parsed.scaleY || 0 : parsed.scaleY,
  });
}

/**
 * 实际要翻转的元素：选中根；picture 翻转它里面的 img，位于 svg 内的元素翻转最外层 svg。
 */
function flipSelectionTargets(model: SelectionModel, selection: readonly number[]): number[] {
  const resolveTarget = (tid: number): number => {
    const element = model.element(tid);
    let flipTarget: Element | null =
      element?.tagName.toLowerCase() === "picture" ? element.querySelector("img[" + DcTplAttribute + "]") : null;
    for (let ancestor = element?.parentElement ?? null; ancestor; ancestor = ancestor.parentElement)
      ancestor.tagName.toLowerCase() === "svg" && (flipTarget = ancestor);
    const resolvedTid = flipTarget ? parseInt(flipTarget.getAttribute(DcTplAttribute) ?? "", 10) : NaN;
    return Number.isFinite(resolvedTid) ? resolvedTid : tid;
  };
  return selectedRootElementIds(model, [
    ...new Set<number>(selection.filter((tid) => model.element(tid) != null).map(resolveTarget)),
  ]);
}

/** 画板里的 svg 直线或箭头：翻转时直接改端点而不是加 transform。不是这类 svg 时返回 null。 */
function getSvgFlipEndpoints(model: SelectionModel, tid: number): SvgFlipEndpoints | null {
  const svgElement = model.tagName(tid) === "svg" ? model.element(tid) : null;
  const arrow: SvgFlipEndpoints["arrow"] | null = svgElement ? inspectSvgArrow(svgElement) : null;
  const transform = parseCssTransform(model.effectiveStyleValue(tid, "transform"));
  if (!arrow || !transform || serializeCssTransform(transform) !== "") return null;
  const shaftTid = parseInt(arrow.shaft.getAttribute(DcTplAttribute) ?? "", 10);
  const attributes = model.attributes(tid);
  const viewBox = (attributes.viewBox ?? "").trim().split(/[\s,]+/).map(Number);
  return !Number.isFinite(shaftTid) ||
    viewBox.length !== 4 ||
    viewBox.some((coordinate) => !Number.isFinite(coordinate)) ||
    !(viewBox[2]! > 0) ||
    !(viewBox[3]! > 0) ||
    !/^(none|xMidYMid)\b/.test((attributes.preserveAspectRatio ?? "xMidYMid").trim())
    ? null
    : { arrow, shaftTid, x: viewBox[0]!, y: viewBox[1]!, w: viewBox[2]!, h: viewBox[3]! };
}

/**
 * 单个元素不能翻转的原因（已本地化的提示文案）；可以翻转时返回 undefined。
 * “翻转不会有变化”也算一种原因。inspection 为空表示还没有量到元素状态。
 */
function elementFlipRefusal(
  model: SelectionModel,
  tid: number,
  inspection: FlipInspection | null | undefined,
  axis: FlipAxis,
): string | undefined {
  const tagName = model.tagName(tid) ?? "";
  if (tagName === "dc-import" || tagName === "x-import") return GeometryFlipElementsLabel();
  if (groupTagPattern.test(tagName)) return conditionalGroupFlipMessage();
  if (model.isUneditable(tid)) return ThisComponentManagesItselfSoItMessage();
  if (!inspection) return CouldnTFlipRightNowTryAgainMessage();
  if (inspection.boxless) return ThisOnlyWrapsOtherLayersSoMessage();
  if (inspection.unrendered) return ThisIsnTShownOnThePageMessage();
  const transformText = model.effectiveStyleValue(tid, "transform");
  if (inspection.axisProps || (inspection.transformed && ["", "none"].includes(transformText.trim())))
    return codedTransformFlipMessage();
  const endpoints = getSvgFlipEndpoints(model, tid);
  if (endpoints)
    return (
      axis === "horizontal"
        ? endpoints.arrow.sx === endpoints.arrow.ex && 2 * endpoints.x + endpoints.w === 2 * endpoints.arrow.sx
        : endpoints.arrow.sy === endpoints.arrow.ey && 2 * endpoints.y + endpoints.h === 2 * endpoints.arrow.sy
    )
      ? FlippingThisWayWouldnTChangeItMessage()
      : undefined;
  if (inspection.inline) return inlineTextFlipMessage();
  if (axis === "horizontal" ? inspection.flat?.x : inspection.flat?.y)
    return axis === "horizontal" ? ThisHasNoWidthOfItsMessage() : ThisHasNoHeightOfItsMessage();
  const flippedTransform = flipElementTransform(transformText, axis, inspection.centre);
  return flippedTransform === null
    ? codedTransformFlipMessage()
    : flippedTransform === "offset"
      ? codedPositionFlipMessage()
      : model.isLoopDriven(tid) && flippedTransform !== flipElementTransform(transformText, axis)
        ? ThisRepeatedElementCanTBeFlippedMessage()
        : undefined;
}

/** 选区能否翻转的第一条拒绝原因；只要有一个元素可以翻转就返回 undefined。 */
function selectionFlipRefusal(
  model: SelectionModel,
  selection: readonly number[],
  axis: FlipAxis,
  inspections: ReadonlyMap<number, FlipInspection>,
): string | undefined {
  let firstRefusal: string | undefined;
  for (const tid of flipSelectionTargets(model, selection)) {
    const refusal = elementFlipRefusal(model, tid, inspections.get(tid), axis);
    if (refusal === undefined) return;
    firstRefusal ??= refusal;
  }
  return firstRefusal;
}

/**
 * 不向画板量取状态，先按元素类型、样式写法判断选区能否翻转（用于启用或禁用菜单项）。
 * 可以翻转返回 undefined，否则返回第一条拒绝原因。位置补偿要等量取后才知道，这里按中心在原点估计。
 */
export function canFlipSelection(model: SelectionModel, selection: readonly number[], axis: FlipAxis): string | undefined {
  return selectionFlipRefusal(
    model,
    selection,
    axis,
    new Map(flipSelectionTargets(model, selection).map((tid): [number, FlipInspection] => [tid, { centre: { x: 0, y: 0 } }])),
  );
}

/** 是否有元素只因为还没量取状态而无法判断（需要先调用 inspectFlipSelection）。 */
export function selectionNeedsFlipInspection(
  model: SelectionModel,
  selection: readonly number[],
  inspections: ReadonlyMap<number, FlipInspection>,
): boolean {
  return flipSelectionTargets(model, selection).some(
    (tid) => elementFlipRefusal(model, tid, inspections.get(tid), "horizontal") === CouldnTFlipRightNowTryAgainMessage(),
  );
}

/**
 * 翻转选区里的元素：普通元素改写 transform（取反缩放与旋转并补偿位置），svg 直线与箭头改端点。
 * 返回 flipped（已翻转的元素）与 refused：
 * 有元素还没量到状态时整体不翻转并要求重试；否则无法翻转的元素被跳过，refused 是第一条非“没有变化”的原因，
 * 全部没有翻转时取第一条原因。
 */
export function flipModelSelection(
  model: SelectionModel,
  selection: readonly number[],
  axis: FlipAxis,
  inspections: ReadonlyMap<number, FlipInspection>,
): FlipOutcome {
  const targets = flipSelectionTargets(model, selection);
  const refusals = targets.map((tid) => elementFlipRefusal(model, tid, inspections.get(tid), axis));
  if (refusals.includes(CouldnTFlipRightNowTryAgainMessage()))
    return { flipped: [], refused: CouldnTFlipRightNowTryAgainMessage() };
  const flippedTids: number[] = [];
  const roundCoordinate = (amount: number): number => Math.round(amount * 1e4) / 1e4 || 0;
  const flipXCoordinate = (endpoints: SvgFlipEndpoints, x: number): number =>
    axis === "horizontal" ? roundCoordinate(2 * endpoints.x + endpoints.w - x) : x;
  const flipYCoordinate = (endpoints: SvgFlipEndpoints, y: number): number =>
    axis === "vertical" ? roundCoordinate(2 * endpoints.y + endpoints.h - y) : y;
  targets.forEach((tid, targetIndex) => {
    if (refusals[targetIndex] !== undefined) return;
    const endpoints = getSvgFlipEndpoints(model, tid);
    if (endpoints) {
      const { shaft, sx: startX, sy: startY, ex: endX, ey: endY, legacy: isLegacy } = endpoints.arrow;
      if (isLegacy) {
        const pathNumbers = (shaft.getAttribute("d") ?? "").match(/[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?/g)!.map(Number);
        const pathPoint = (pointIndex: number): string =>
          String(flipXCoordinate(endpoints, pathNumbers[2 * pointIndex]!)) +
          " " +
          String(flipYCoordinate(endpoints, pathNumbers[2 * pointIndex + 1]!));
        model.setAttribute(
          endpoints.shaftTid,
          "d",
          "M " + pathPoint(0) + " L " + pathPoint(1) + " M " + pathPoint(2) + " L " + pathPoint(3) + " L " + pathPoint(4),
        );
      } else
        setSvgLineEndpoints(
          model,
          endpoints.shaftTid,
          flipXCoordinate(endpoints, startX),
          flipYCoordinate(endpoints, startY),
          flipXCoordinate(endpoints, endX),
          flipYCoordinate(endpoints, endY),
        );
    } else {
      const flippedTransform = flipElementTransform(
        model.effectiveStyleValue(tid, "transform"),
        axis,
        inspections.get(tid)?.centre,
      );
      const hadAuthoredTransform = getStyleProperty(model.classOnlyStyleAttr(tid), "transform") !== "";
      model.setStyleProperty(tid, "transform", flippedTransform || (hadAuthoredTransform ? "none" : null));
    }
    flippedTids.push(tid);
  });
  const refusal =
    refusals.find((candidate) => candidate !== undefined && candidate !== FlippingThisWayWouldnTChangeItMessage()) ??
    (flippedTids.length === 0 ? refusals.find((candidate) => candidate !== undefined) : undefined);
  return refusal === undefined ? { flipped: flippedTids } : { flipped: flippedTids, refused: refusal };
}

/**
 * 部分元素被拒绝时给用户的提示：hasFlipped 为 true 说明其余元素已翻转，提示哪类对象没翻转；
 * 否则直接给出拒绝原因（补句号）。reasons 补充 GeometryFlipElementsYtMytOytConfig 里没有的原因描述。
 */
export function partialFlipMessage(reason: string, hasFlipped: boolean, reasons: Record<string, string> = {}): string {
  const description = GeometryFlipElementsYtMytOytConfig()[reason] ?? reasons[reason];
  return hasFlipped
    ? description !== undefined
      ? uiMessage("inspector.flipElements.couldnTFlipPart", { what: description })
      : uiMessage("inspector.flipElements.partOfTheSelectionCouldn")
    : reason.endsWith(".")
      ? reason
      : reason + ".";
}
