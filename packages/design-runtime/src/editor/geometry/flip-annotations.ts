import { uiMessage } from '@minedesign/contracts/ui-messages';
import type { CanvasAnnotation, PenAnnotation } from "../../contracts/canvas";
import { FlippingThisWayWouldnTChangeItMessage, type FlipAxis } from "./flip-elements";
import { annotationRotation, normalizeRotationDegrees, sanitizePenPath } from "../../platform/file-content";

export const GeometryFlipAnnotationsLabel = (): string => uiMessage("inspector.flipAnnotations.notesAndTitlesCanT");
export const ThisDrawingHasTooManyPointsMessage = (): string => uiMessage("inspector.flipAnnotations.thisDrawingHasTooMany");
export const ThisDrawingSSavedPathCouldnTBeMessage = (): string => uiMessage("inspector.flipAnnotations.thisDrawingSSavedPath");
export const artboardFlipRefusalMessage = (): string => uiMessage("inspector.flipAnnotations.artboardsCanTBeFlipped");
export const PartOfTheSelectionCouldnTBeMessage = (): string => uiMessage("inspector.flipAnnotations.partOfTheSelectionCouldn");
export const flipStillInProgressMessage = (): string => uiMessage("inspector.flipAnnotations.stillFinishingTheLastFlip");
// 拒绝原因 -> 被拒绝对象的描述；读取时取值，切换语言后立即生效
export const GeometryFlipAnnotationsWytKytYtConfig = (): Record<string, string> => ({
  [GeometryFlipAnnotationsLabel()]: uiMessage("inspector.flipAnnotations.describeNoteOrTitle"),
  [ThisDrawingHasTooManyPointsMessage()]: uiMessage("inspector.flipAnnotations.describeTooManyPoints"),
  [ThisDrawingSSavedPathCouldnTBeMessage()]: uiMessage("inspector.flipAnnotations.describeUnreadablePath"),
});
export const CropDoesNotWorkWhileThisMessage = (): string => uiMessage("inspector.flipAnnotations.cropDoesNotWorkWhile");

/** 一个标注翻转前后需要写回的字段；to 里值为 undefined 表示清除该字段。 */
export interface AnnotationFlip {
  id: string;
  from: Record<string, number | string | boolean | undefined>;
  to: Record<string, number | string | boolean | undefined>;
}

const numberPattern = /\d+(?:\.\d+)?/g;
/** 笔迹路径坐标最多保留的小数位数。 */
const penPathDecimals = 6;
const roundToHundredth = (value: number): number => Math.round(value * 100) / 100 || 0;

/**
 * 翻转手绘笔迹：把路径坐标在外框内镜像，并取反旋转角；旋转过的笔迹同时补偿外框位置。
 * 返回 "same"（翻转后没有变化）、null（翻转后的路径无法保存）或要写回的字段。
 */
function flipAnnotationPen(penAnnotation: PenAnnotation, axis: FlipAxis): AnnotationFlip | "same" | null {
  const coordParity = axis === "horizontal" ? 0 : 1;
  const numberTexts = penAnnotation.d.match(numberPattern) ?? [];
  const axisCoords = numberTexts.map(Number).filter((_coord, coordIndex) => coordIndex % 2 === coordParity);
  const [minCoord, maxCoord] = [Math.min(...axisCoords), Math.max(...axisCoords)];
  const decimals = Math.min(
    penPathDecimals,
    Math.max(0, ...numberTexts.map((numberText) => (numberText.split(".")[1] ?? "").length)),
  );
  const formatNumber = (value: number): string =>
    decimals > 0 ? value.toFixed(decimals).replace(/\.?0+$/, "") : value.toFixed(0);
  let index = 0;
  const flippedPath = penAnnotation.d.replace(numberPattern, (matchedNumber) =>
    index++ % 2 === coordParity ? formatNumber(minCoord + maxCoord - Number(matchedNumber)) : matchedNumber,
  );
  const rotation: number = annotationRotation(penAnnotation);
  const flippedRotation: number = normalizeRotationDegrees(-annotationRotation(penAnnotation));
  if (flippedPath === penAnnotation.d && flippedRotation === rotation) return "same";
  if (sanitizePenPath(flippedPath) !== flippedPath) return null;
  const fromState: AnnotationFlip["from"] = {
    d: penAnnotation.d,
    ...(flippedRotation !== rotation ? { rotate: rotation } : {}),
  };
  const toState: AnnotationFlip["to"] = {
    d: flippedPath,
    ...(flippedRotation !== rotation ? { rotate: flippedRotation } : {}),
  };
  const allCoords = numberTexts.map(Number);
  const xCoords = allCoords.filter((_coord, coordIndex) => coordIndex % 2 === 0);
  const yCoords = allCoords.filter((_coord, coordIndex) => coordIndex % 2 === 1);
  const centerOffset = (coords: number[], size: number): number =>
    ((Math.min(...coords) + Math.max(...coords)) / 2 / Math.max(1, ...coords) - 0.5) * size;
  const sinRotation = Math.sin((rotation * Math.PI) / 180);
  const [shiftX, shiftY] = [
    roundToHundredth(-2 * centerOffset(yCoords, penAnnotation.h) * sinRotation),
    roundToHundredth(2 * centerOffset(xCoords, penAnnotation.w) * sinRotation),
  ];
  if (shiftX !== 0) [fromState.x, toState.x] = [penAnnotation.x, roundToHundredth(penAnnotation.x + shiftX)];
  if (shiftY !== 0) [fromState.y, toState.y] = [penAnnotation.y, roundToHundredth(penAnnotation.y + shiftY)];
  return { id: penAnnotation.id, from: fromState, to: toState };
}

/** 单个标注的翻转：返回要写回的字段、null（翻转后没有变化），或拒绝原因（字符串）。 */
function flipAnnotation(source: CanvasAnnotation, axis: FlipAxis): AnnotationFlip | string | null {
  switch (source.kind) {
    case "note":
      return GeometryFlipAnnotationsLabel();
    case "pen":
      try {
        const penFlip = flipAnnotationPen(source, axis);
        return penFlip === "same" ? null : (penFlip ?? ThisDrawingHasTooManyPointsMessage());
      } catch {
        return ThisDrawingSSavedPathCouldnTBeMessage();
      }
    case "line":
    case "arrow":
      return (axis === "horizontal" ? source.x === source.x2 : source.y === source.y2)
        ? null
        : axis === "horizontal"
          ? { id: source.id, from: { x: source.x, x2: source.x2 }, to: { x: source.x2, x2: source.x } }
          : { id: source.id, from: { y: source.y, y2: source.y2 }, to: { y: source.y2, y2: source.y } };
    default: {
      const flipKey = axis === "horizontal" ? "flipX" : "flipY";
      const rotation: number = annotationRotation(source);
      const flippedRotation: number = normalizeRotationDegrees(-annotationRotation(source));
      return {
        id: source.id,
        from: { [flipKey]: source[flipKey], ...(flippedRotation !== rotation ? { rotate: rotation } : {}) },
        to: {
          [flipKey]: source[flipKey] === true ? undefined : true,
          ...(flippedRotation !== rotation ? { rotate: flippedRotation } : {}),
        },
      };
    }
  }
}

/**
 * 翻转一批标注（便签、线条、图形、手绘）。
 * 返回 flips（每个有变化的标注要写回的 from/to 字段），以及 refused：
 * 有标注无法翻转时是第一条拒绝原因；全部翻转后都没有变化时是“翻转不会有变化”的提示；否则没有 refused。
 * 部分标注被拒绝时 flips 仍包含其余标注。
 */
export function flipAnnotations(
  annotations: readonly CanvasAnnotation[],
  axis: FlipAxis,
): { flips: AnnotationFlip[]; refused?: string } {
  const flipResults = annotations.map((annotation) => flipAnnotation(annotation, axis));
  const refusal =
    flipResults.find((flipResult): flipResult is string => typeof flipResult == "string") ??
    (flipResults.length > 0 && flipResults.every((flipResult) => flipResult === null)
      ? FlippingThisWayWouldnTChangeItMessage()
      : undefined);
  const flips = flipResults.filter(
    (flipResult): flipResult is AnnotationFlip => flipResult !== null && typeof flipResult != "string",
  );
  return refusal === undefined ? { flips } : { flips, refused: refusal };
}

/** 图片翻转对应的 CSS transform；没有翻转时返回 undefined。 */
export function imageFlipCss(image: { flipX?: boolean; flipY?: boolean }): { transform: string } | undefined {
  return image.flipX === true || image.flipY === true
    ? { transform: "scale(" + (image.flipX === true ? "-1" : "1") + ", " + (image.flipY === true ? "-1" : "1") + ")" }
    : undefined;
}
