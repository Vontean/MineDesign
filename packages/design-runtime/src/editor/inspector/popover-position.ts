/** Restored application module; prepare first, initialize in original order. */
import type { Point, Size } from "../../contracts/geometry";
import { InspectorStyleMetadataTextTspanTextpathSet } from "./style-metadata";

/** 画布可视区边界（CSS 像素）。 */
interface CanvasBounds {
  left: number;
  top: number;
  right: number;
  bottom: number;
}
var InspectorPopoverPositionGUseSet: Set<string>;
const InspectorPopoverPositionPropConfig = {
  prop: "background-color",
};
function clampPopoverToCanvas(
  point: Point,
  canvasRect: CanvasBounds,
  popupSize: Size,
): Point {
  return {
    x: Math.max(
      canvasRect.left + 8,
      Math.min(canvasRect.right - popupSize.w, point.x),
    ),
    y: Math.max(
      canvasRect.top + 8,
      Math.min(canvasRect.bottom - popupSize.h, point.y),
    ),
  };
}
function clampPopoverAnchorTop(
  anchorY: number,
  canvasRect: CanvasBounds,
  titleHeight: number,
): number {
  return Math.max(
    canvasRect.top + 12 + titleHeight,
    Math.min(canvasRect.bottom - 8, anchorY),
  );
}
export {
  clampPopoverAnchorTop,
  clampPopoverToCanvas,
  InspectorPopoverPositionGUseSet,
  InspectorPopoverPositionPropConfig,
};
// 保留 install（spec 例外 ② 跨模块读取：读取其他模块的 InspectorStyleMetadataTextTspanTextpathSet）
export function installEditorInspectorPopoverPosition(): () => void {
  return () => {
    InspectorPopoverPositionGUseSet = new Set([
      "g",
      "use",
      ...InspectorStyleMetadataTextTspanTextpathSet,
    ]);
  };
}
