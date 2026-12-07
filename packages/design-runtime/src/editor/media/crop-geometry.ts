/** Restored application module; prepare first, initialize in original order. */
import type * as React from "react";
import type { AnnotationCrop } from "../../contracts/canvas";
import type { Point, Rectangle, Size } from "../../contracts/geometry";

/** img 或 video 元素上裁剪需要的尺寸字段；非媒体元素取不到时按 0 处理。 */
interface MediaSizeSource {
  tagName?: string;
  videoWidth?: number;
  videoHeight?: number;
  naturalWidth?: number;
  naturalHeight?: number;
}

const defaultImageCrop: AnnotationCrop = {
  zoom: 1,
  x: 0.5,
  y: 0.5,
};
const maxCropZoom = 50;
const clamp = (unclamped: number, lower: number, upper: number): number =>
  Math.min(upper, Math.max(lower, unclamped));
const roundToDecimals = (unrounded: number, digits: number): number =>
  Math.round(unrounded * 10 ** digits) / 10 ** digits;
const overflowEpsilon = 1e-6;
const sameImageCrop = (cropA?: AnnotationCrop, cropB?: AnnotationCrop): boolean => {
  let [a, b] = [
    cropA ?? defaultImageCrop,
    cropB ?? defaultImageCrop,
  ];
  return (
    a.zoom === b.zoom &&
    a.x === b.x &&
    a.y === b.y
  );
};
const cropCoverScale = (frame: Size, natural: Size): number =>
  Math.max(frame.w / natural.w, frame.h / natural.h);
const imageCropZoomLimit = (crop: AnnotationCrop): number =>
  Math.max(maxCropZoom, crop.zoom);
function normalizeImageCrop(rawCrop?: unknown): AnnotationCrop | undefined {
  if (rawCrop === null || typeof rawCrop != "object") return;
  // 上一行的 typeof 判断已保证 rawCrop 是非空对象，按字典读取未知字段。
  let source = rawCrop as Record<string, unknown>,
    readNumber = (key: string): number | null =>
      typeof source[key] == "number" && Number.isFinite(source[key])
        // typeof 判断已保证同一表达式是 number。
        ? (source[key] as number)
        : null,
    [zoom, x, y] = [
      readNumber("zoom"),
      readNumber("x"),
      readNumber("y"),
    ];
  if (zoom === null || x === null || y === null) return;
  let normalized: AnnotationCrop = {
    zoom: roundToDecimals(
      clamp(zoom, 1, maxCropZoom),
      4,
    ),
    x: roundToDecimals(clamp(x, 0, 1), 5),
    y: roundToDecimals(clamp(y, 0, 1), 5),
  };
  return sameImageCrop(normalized, defaultImageCrop) ? undefined : normalized;
}
function imageCropRect(
  frame: Size,
  natural: Size,
  crop: AnnotationCrop,
): Rectangle {
  let scale = cropCoverScale(frame, natural) * crop.zoom,
    [width, height] = [natural.w * scale, natural.h * scale];
  return {
    x: (frame.w - width) * crop.x + 0,
    y: (frame.h - height) * crop.y + 0,
    w: width,
    h: height,
  };
}
function cropFromImageRect(
  frame: Size,
  natural: Size,
  rect: Rectangle,
  previousCrop: AnnotationCrop,
  maxZoom: number = imageCropZoomLimit(previousCrop),
): AnnotationCrop {
  let zoom = clamp(
      rect.w / (natural.w * cropCoverScale(frame, natural)),
      1,
      maxZoom,
    ),
    scale = cropCoverScale(frame, natural) * zoom,
    [overflowX, overflowY] = [
      natural.w * scale - frame.w,
      natural.h * scale - frame.h,
    ];
  return {
    zoom: zoom,
    x:
      overflowX > overflowEpsilon
        ? clamp(-rect.x / overflowX, 0, 1)
        : previousCrop.x,
    y:
      overflowY > overflowEpsilon
        ? clamp(-rect.y / overflowY, 0, 1)
        : previousCrop.y,
  };
}
function translateImageCrop(
  frame: Size,
  natural: Size,
  crop: AnnotationCrop,
  deltaX: number,
  deltaY: number,
): AnnotationCrop {
  let rect = imageCropRect(frame, natural, crop);
  return cropFromImageRect(
    frame,
    natural,
    {
      ...rect,
      x: rect.x + deltaX,
      y: rect.y + deltaY,
    },
    crop,
  );
}
function resizeImageCropCorner(
  frame: Size,
  natural: Size,
  crop: AnnotationCrop,
  corner: string,
  deltaX: number,
  deltaY: number,
): AnnotationCrop {
  let rect = imageCropRect(frame, natural, crop),
    [signX, signY] = [
      corner === "ne" || corner === "se" ? 1 : -1,
      corner === "sw" || corner === "se" ? 1 : -1,
    ],
    anchor: Point = {
      x: signX > 0 ? rect.x : rect.x + rect.w,
      y: signY > 0 ? rect.y : rect.y + rect.h,
    },
    diagonal = Math.hypot(rect.w, rect.h),
    projectedDelta =
      ((signX * rect.w + deltaX) * signX * rect.w +
        (signY * rect.h + deltaY) * signY * rect.h) /
      diagonal,
    baseWidth = natural.w * cropCoverScale(frame, natural),
    availableWidth = signX > 0 ? frame.w - anchor.x : anchor.x,
    availableHeight = signY > 0 ? frame.h - anchor.y : anchor.y,
    minWidth = Math.max(
      baseWidth,
      availableWidth,
      (availableHeight * rect.w) / rect.h,
    ),
    newWidth = clamp(
      (rect.w * projectedDelta) / diagonal,
      minWidth,
      Math.max(minWidth, baseWidth * imageCropZoomLimit(crop)),
    ),
    newHeight = (newWidth * rect.h) / rect.w;
  return cropFromImageRect(
    frame,
    natural,
    {
      x: signX > 0 ? anchor.x : anchor.x - newWidth,
      y: signY > 0 ? anchor.y : anchor.y - newHeight,
      w: newWidth,
      h: newHeight,
    },
    crop,
  );
}
function resizeImageCropFrame(
  frame: Size,
  natural: Size,
  crop: AnnotationCrop,
  handle: string,
  deltaX: number,
  deltaY: number,
  minSize: number = 1,
): { frame: Rectangle; crop: AnnotationCrop } {
  let rect = imageCropRect(frame, natural, crop),
    zoom = Math.max(maxCropZoom, crop.zoom),
    [minWidth, minHeight] = [
      Math.min(frame.w, Math.max(minSize, rect.w / zoom)),
      Math.min(frame.h, Math.max(minSize, rect.h / zoom)),
    ],
    [left, top, right, bottom] = [0, 0, frame.w, frame.h];
  handle.includes("w") &&
    (left = clamp(deltaX, rect.x, right - minWidth));
  handle.includes("e") &&
    (right = clamp(
      frame.w + deltaX,
      left + minWidth,
      rect.x + rect.w,
    ));
  handle.includes("n") &&
    (top = clamp(deltaY, rect.y, bottom - minHeight));
  handle.includes("s") &&
    (bottom = clamp(
      frame.h + deltaY,
      top + minHeight,
      rect.y + rect.h,
    ));
  let newFrame: Rectangle = {
    x: left + 0,
    y: top + 0,
    w: right - left,
    h: bottom - top,
  };
  return {
    frame: newFrame,
    crop: cropIntoFrame(frame, natural, crop, newFrame),
  };
}
function cropIntoFrame(
  oldFrame: Size,
  natural: Size,
  crop: AnnotationCrop,
  newFrame: Rectangle,
): AnnotationCrop {
  let rect = imageCropRect(oldFrame, natural, crop);
  return cropFromImageRect(
    newFrame,
    natural,
    {
      x: rect.x - newFrame.x,
      y: rect.y - newFrame.y,
      w: rect.w,
      h: rect.h,
    },
    crop,
    Math.max(maxCropZoom, crop.zoom),
  );
}
function rotatedCropFrame(
  frame: Rectangle,
  angle: number,
  box: Rectangle,
): Rectangle {
  let [offsetX, offsetY] = [
      box.x + box.w / 2 - frame.w / 2,
      box.y + box.h / 2 - frame.h / 2,
    ],
    [cosAngle, sinAngle] = [Math.cos(angle), Math.sin(angle)],
    [centerX, centerY] = [
      frame.x + frame.w / 2 + offsetX * cosAngle - offsetY * sinAngle,
      frame.y + frame.h / 2 + offsetX * sinAngle + offsetY * cosAngle,
    ];
  return {
    x: centerX - box.w / 2,
    y: centerY - box.h / 2,
    w: box.w,
    h: box.h,
  };
}
function zoomImageCrop(
  frame: Size,
  natural: Size,
  crop: AnnotationCrop,
  factor: number,
  origin?: Point,
): AnnotationCrop {
  let rect = imageCropRect(frame, natural, crop),
    baseWidth = natural.w * cropCoverScale(frame, natural),
    scale =
      clamp(
        rect.w * factor,
        baseWidth,
        baseWidth * imageCropZoomLimit(crop),
      ) / rect.w,
    [originX, originY] = [
      origin?.x ?? frame.w / 2,
      origin?.y ?? frame.h / 2,
    ];
  return cropFromImageRect(
    frame,
    natural,
    {
      x: originX + (rect.x - originX) * scale,
      y: originY + (rect.y - originY) * scale,
      w: rect.w * scale,
      h: rect.h * scale,
    },
    crop,
  );
}
function normalizeCenteredImageCrop(
  frame: Size,
  natural: Size,
  crop: AnnotationCrop,
): AnnotationCrop | undefined {
  let rect = imageCropRect(frame, natural, crop);
  return normalizeImageCrop({
    zoom: crop.zoom,
    x: rect.w - frame.w < 0.5 ? 0.5 : crop.x,
    y: rect.h - frame.h < 0.5 ? 0.5 : crop.y,
  });
}
function imageCropVisibleRect(
  frame: Size,
  natural: Size,
  crop: AnnotationCrop,
): Rectangle {
  let rect = imageCropRect(frame, natural, crop);
  return {
    x: -rect.x / rect.w,
    y: -rect.y / rect.h,
    w: frame.w / rect.w,
    h: frame.h / rect.h,
  };
}
function imageCropCss(crop: AnnotationCrop): React.CSSProperties {
  let toPercent = (fraction: number): string =>
    String(roundToDecimals(fraction * 100, 4)) + "%";
  return {
    position: "absolute",
    width: toPercent(crop.zoom),
    height: toPercent(crop.zoom),
    left: toPercent(-(crop.zoom - 1) * crop.x),
    top: toPercent(-(crop.zoom - 1) * crop.y),
    maxWidth: "none",
    maxHeight: "none",
    objectFit: "cover",
    objectPosition: toPercent(crop.x) + " " + toPercent(crop.y),
  };
}
function mediaNaturalDimensions(media?: MediaSizeSource | null): Size | null {
  let mediaElement = media,
    tagName = mediaElement?.tagName?.toLowerCase(),
    [width, height] =
      tagName === "video"
        ? [mediaElement?.videoWidth ?? 0, mediaElement?.videoHeight ?? 0]
        : tagName === "img"
          ? [mediaElement?.naturalWidth ?? 0, mediaElement?.naturalHeight ?? 0]
          : [0, 0];
  return width > 0 && height > 0
    ? {
        w: width,
        h: height,
      }
    : null;
}
export {
  cropCoverScale,
  cropFromImageRect,
  cropIntoFrame,
  defaultImageCrop,
  imageCropCss,
  imageCropRect,
  imageCropVisibleRect,
  imageCropZoomLimit,
  maxCropZoom as MediaCropGeometryConstant,
  roundToDecimals as MediaCropGeometryHandler,
  overflowEpsilon as MediaCropGeometryLimit,
  clamp as MediaCropGeometryMin,
  mediaNaturalDimensions,
  normalizeCenteredImageCrop,
  normalizeImageCrop,
  resizeImageCropCorner,
  resizeImageCropFrame,
  rotatedCropFrame,
  sameImageCrop,
  translateImageCrop,
  zoomImageCrop,
};
