import { uiMessage } from '@minedesign/contracts/ui-messages';
/** Restored application module; prepare first, initialize in original order. */
import type { AnnotationCrop } from "../../contracts/canvas";
import type { Size } from "../../contracts/geometry";
import { imageCropVisibleRect } from "./crop-geometry";
import { isSafeProjectPath } from "../../platform/file-content";

/** object-position 解析后的单个轴坐标：数值加单位。 */
export interface ObjectPositionValue {
  v: number;
  unit: string;
}

/** 从元素样式读出的裁剪输入：object-fit、两轴位置、object-view-box 的 inset 分数。 */
export interface ObjectCropStyles {
  fit?: string | null;
  pos?: readonly ObjectPositionValue[] | null;
  box?: readonly number[] | null;
}

const supportsObjectViewBox = (): boolean =>
  typeof CSS !== "undefined" &&
  typeof CSS.supports == "function" &&
  CSS.supports("object-view-box", "inset(0%)");
const ThisBrowserCanTZoomAPictureMessage = (): string => uiMessage("inspector.objectCrop.thisBrowserCanTZoom");
const YouCanTCropAnyFurtherAtMessage = (): string => uiMessage("inspector.objectCrop.youCanTCropAny");
const ThePageLayoutPlacesTheTopMessage = (): string => uiMessage("inspector.objectCrop.thePageLayoutPlacesThe");
const objectPositionPattern = /^(-?\d+(?:\.\d+)?)(%|px)$/;
const insetClipPathPattern = /^inset\(((?:\d+(?:\.\d+)?% ?){1,4})\)$/;
const clampUnit = (rawFraction: number): number =>
  Math.min(1, Math.max(0, rawFraction));
const positionToFraction = (position: ObjectPositionValue | undefined, overflow: number): number =>
  position === undefined || Math.abs(overflow) < 1e-6
    ? 0.5
    : clampUnit(
        position.unit === "%" ? position.v / 100 : position.v / overflow,
      );
const isObjectCropStyle = (readStyle: (property: string) => string | null | undefined): boolean =>
  readStyle("object-fit") === "cover" &&
  (!!readStyle("object-view-box") ||
    /^\d{1,3}(\.\d{1,4})?% \d{1,3}(\.\d{1,4})?%$/.test(
      (readStyle("object-position") ?? "").trim(),
    ));
const minVisibleFraction = 0.01;
const maxCropZoom = (frame: Size, naturalSize: Size): number => {
  let coverScale = Math.max(frame.w / naturalSize.w, frame.h / naturalSize.h);
  return Math.max(
    1,
    Math.min(frame.w / (naturalSize.w * coverScale), frame.h / (naturalSize.h * coverScale)) /
      minVisibleFraction,
  );
};
const exceedsMaxZoom = (
  frame: Size,
  naturalSize: Size,
  crop: AnnotationCrop,
): boolean =>
  crop.zoom > maxCropZoom(frame, naturalSize) * (1 + 1e-9);
const clampCropToBounds = (
  frame: Size,
  naturalSize: Size,
  crop: AnnotationCrop,
): AnnotationCrop =>
  [crop.zoom, crop.x, crop.y].every(Number.isFinite)
    ? exceedsMaxZoom(frame, naturalSize, crop)
      ? {
          ...crop,
          zoom: maxCropZoom(frame, naturalSize),
        }
      : crop
    : {
        zoom: 1,
        x: 0.5,
        y: 0.5,
      };
const formatPercent = (fraction: number): string =>
  String(Math.round(clampUnit(fraction) * 1e6) / 1e4) + "%";
function isEditableComponentName(name: string): boolean {
  return (
    typeof name == "string" &&
    name.length > 0 &&
    name.length <= 128 &&
    !name.includes("/") &&
    isSafeProjectPath(name + ".dc.html")
  );
}
function parseObjectPosition(text: string): ObjectPositionValue[] | null {
  let matches = text
    .trim()
    .split(/\s+/)
    .map((token: string): RegExpExecArray | null => objectPositionPattern.exec(token));
  if (matches.length !== 2 || !matches[0] || !matches[1]) return null;
  let toCoordinate = (match: RegExpExecArray): ObjectPositionValue => ({
    v: parseFloat(match[1]),
    unit: match[2],
  });
  return [toCoordinate(matches[0]), toCoordinate(matches[1])];
}
function parseObjectClipPath(text: string): number[] | null | undefined {
  if (text === "" || text === "none") return null;
  let insetMatch = insetClipPathPattern.exec(text.trim());
  if (!insetMatch) return;
  let fractions = insetMatch[1]
      .trim()
      .split(" ")
      .map((token: string): number => parseFloat(token) / 100),
    [top, right, bottom, left] = [
      fractions[0],
      fractions[1] ?? fractions[0],
      fractions[2] ?? fractions[0],
      fractions[3] ?? fractions[1] ?? fractions[0],
    ];
  return top + bottom < 1 && left + right < 1
    ? [top, right, bottom, left]
    : undefined;
}
function cropFromObjectStyles(
  frame: Size,
  naturalSize: Size,
  styles: ObjectCropStyles,
): AnnotationCrop {
  let coverScale = Math.max(frame.w / naturalSize.w, frame.h / naturalSize.h),
    [boxX, boxY, boxWidth, boxHeight] = styles.box
      ? [
          styles.box[3] * naturalSize.w,
          styles.box[0] * naturalSize.h,
          naturalSize.w * (1 - styles.box[3] - styles.box[1]),
          naturalSize.h * (1 - styles.box[0] - styles.box[2]),
        ]
      : [0, 0, naturalSize.w, naturalSize.h],
    boxScale = Math.max(frame.w / boxWidth, frame.h / boxHeight),
    visibleX =
      boxX +
      (boxWidth - frame.w / boxScale) *
        positionToFraction(styles.pos?.[0], frame.w - boxWidth * boxScale),
    visibleY =
      boxY +
      (boxHeight - frame.h / boxScale) *
        positionToFraction(styles.pos?.[1], frame.h - boxHeight * boxScale),
    zoom = Math.max(1, boxScale / coverScale),
    [overflowX, overflowY] = [
      naturalSize.w * coverScale * zoom - frame.w,
      naturalSize.h * coverScale * zoom - frame.h,
    ];
  return {
    zoom: zoom,
    x:
      overflowX > 1e-6
        ? clampUnit((visibleX * coverScale * zoom) / overflowX)
        : 0.5,
    y:
      overflowY > 1e-6
        ? clampUnit((visibleY * coverScale * zoom) / overflowY)
        : 0.5,
  };
}
function imageCropStyleEdits(
  frame: Size,
  naturalSize: Size,
  crop: AnnotationCrop,
  supportsViewBox: boolean = supportsObjectViewBox(),
): Array<[string, string | null]> {
  let visibleRect = imageCropVisibleRect(
      frame,
      naturalSize,
      crop,
    ),
    clipPath =
      crop.zoom > 1
        ? "inset(" +
          [
            visibleRect.y,
            1 - visibleRect.x - visibleRect.w,
            1 - visibleRect.y - visibleRect.h,
            visibleRect.x,
          ]
            .map(formatPercent)
            .join(" ") +
          ")"
        : null;
  return [
    ["object-fit", "cover"],
    [
      "object-position",
      formatPercent(crop.x) +
        " " +
        formatPercent(crop.y),
    ],
    // 字面量是 [属性名, 值] 两元素条目，与上方条目同形
    ...(supportsViewBox ? [["object-view-box", clipPath] as [string, string | null]] : []),
  ];
}
export {
  cropFromObjectStyles,
  imageCropStyleEdits,
  isEditableComponentName,
  positionToFraction as MediaObjectCropAbs,
  minVisibleFraction as MediaObjectCropConstant,
  clampCropToBounds as MediaObjectCropEvery,
  formatPercent as MediaObjectCropHandler,
  insetClipPathPattern as MediaObjectCropInsetPattern,
  maxCropZoom as MediaObjectCropMax,
  clampUnit as MediaObjectCropMin,
  objectPositionPattern as MediaObjectCropPattern,
  supportsObjectViewBox as MediaObjectCropSupports,
  isObjectCropStyle as MediaObjectCropTest,
  exceedsMaxZoom as MediaObjectCropZoom,
  parseObjectClipPath,
  parseObjectPosition,
  ThePageLayoutPlacesTheTopMessage,
  ThisBrowserCanTZoomAPictureMessage,
  YouCanTCropAnyFurtherAtMessage,
};
