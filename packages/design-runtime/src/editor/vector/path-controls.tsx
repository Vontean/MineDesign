import { useUiLocale } from '../../ui-locale.ts';
/** Restored application module; prepare first, initialize in original order. */
import type { ReactElement } from "react";
import type { Point } from "../../contracts/geometry";
import type {
  VectorAnchor,
  VectorContour,
  VectorPath,
  VectorPointSelection,
} from "../../contracts/vector";
import type {
  VectorControlsVisibility,
  VectorPathView,
} from "../../contracts/vector-editor";
import { previousContourAnchor, showVectorControls, VectorPathEditingConstant } from "./path-editing";

const VectorPathControlsLabel = "var(--t-fg-muted, #73726c)";
const activeControlColor = "var(--t-app-accent, #2a78d6)";
/** 路径控制层：把模型坐标的控制点与锚点画成 SVG 手柄。 */
export interface VectorPathControlsProps {
  path: VectorPath;
  selected?: VectorPointSelection;
  draft: Point[];
  hover?: Point;
  view: VectorPathView;
  hitRadiusPx: number;
  controls: VectorControlsVisibility;
}
function VectorPathControls({
  path: path,
  selected: selected,
  draft: draft,
  hover: hover,
  view: view,
  hitRadiusPx: hitRadiusPx,
  controls: controls,
}: VectorPathControlsProps): ReactElement {
  useUiLocale();
  let controlRadius = Math.max(3.5, hitRadiusPx * 0.45),
    items: ReactElement[] = [];
  path.contours.forEach((contour: VectorContour, contourIndex: number) => {
    contour.anchors.forEach((anchor: VectorAnchor, anchorIndex: number) => {
      let screenAnchor: Point = view.toScreen(anchor),
        isSelectedAnchor =
          selected &&
          selected.contour === contourIndex &&
          selected.anchor === anchorIndex,
        renderControlHandle = (
          controlPoint: Point,
          previousPoint: Point,
          controlKey: string,
        ): void => {
          let screenControlPoint: Point = view.toScreen(controlPoint),
            screenPreviousPoint: Point = view.toScreen(previousPoint);
          items.push(
            <line
              key={controlKey}
              x1={screenPreviousPoint.x}
              y1={screenPreviousPoint.y}
              x2={screenControlPoint.x}
              y2={screenControlPoint.y}
              stroke={VectorPathControlsLabel}
              strokeDasharray={"3 3"}
              opacity={0.7}
            />,
          );
        },
        renderControlPoint = (
          controlPoint: Point,
          controlPart: string,
          controlKey: string,
        ): void => {
          let screenControlPoint: Point = view.toScreen(controlPoint),
            // isSelectedAnchor 为真即说明 selected 存在（上一行由 selected 自身算出）。
            isSelectedControl = isSelectedAnchor && selected!.part === controlPart;
          items.push(
            <circle
              key={controlKey}
              cx={screenControlPoint.x}
              cy={screenControlPoint.y}
              r={isSelectedControl ? controlRadius + 1 : controlRadius - 0.5}
              fill={
                isSelectedControl ? activeControlColor : "var(--t-panel, #fff)"
              }
              stroke={
                isSelectedControl ? activeControlColor : VectorPathControlsLabel
              }
              strokeWidth={1.25}
            />,
          );
        },
        previousAnchor = previousContourAnchor(contour, anchorIndex),
        isControlVisible = (controlPart: string): boolean =>
          showVectorControls(
            controls,
            contour,
            contourIndex,
            anchorIndex,
            controlPart,
            selected,
          );
      anchor.seg.kind === "quad" && previousAnchor && isControlVisible("c")
        ? (renderControlHandle(anchor.seg.c, previousAnchor, `t${contourIndex}:${anchorIndex}a`),
          renderControlHandle(anchor.seg.c, anchor, `t${contourIndex}:${anchorIndex}b`),
          renderControlPoint(anchor.seg.c, "c", `q${contourIndex}:${anchorIndex}`))
        : anchor.seg.kind === "cubic" &&
          previousAnchor &&
          (isControlVisible("c") &&
            (renderControlHandle(anchor.seg.c1, previousAnchor, `t${contourIndex}:${anchorIndex}a`),
            renderControlPoint(anchor.seg.c1, "c", `c1${contourIndex}:${anchorIndex}`)),
          isControlVisible("c2") &&
            (renderControlHandle(anchor.seg.c2, anchor, `t${contourIndex}:${anchorIndex}b`),
            renderControlPoint(anchor.seg.c2, "c2", `c2${contourIndex}:${anchorIndex}`)));
      // 同上：isSelectedAnchor 为真时 selected 必然存在。
      let isAnchorSelected = isSelectedAnchor && selected!.part === "anchor";
      items.push(
        <rect
          key={`a${contourIndex}:${anchorIndex}`}
          x={screenAnchor.x - (isAnchorSelected ? controlRadius + 1 : controlRadius)}
          y={screenAnchor.y - (isAnchorSelected ? controlRadius + 1 : controlRadius)}
          width={2 * (isAnchorSelected ? controlRadius + 1 : controlRadius)}
          height={2 * (isAnchorSelected ? controlRadius + 1 : controlRadius)}
          fill={isAnchorSelected ? activeControlColor : "var(--t-panel, #fff)"}
          stroke={isAnchorSelected ? activeControlColor : "var(--t-fg, #141413)"}
          strokeWidth={1.25}
        />,
      );
    });
  });
  if (draft.length > 0) {
    let screenDraft: Point[] = draft.map(
        (draftPoint: Point): Point => view.toScreen(draftPoint),
      ),
      draftStart: Point = screenDraft[0],
      draftPath =
        "M" +
        screenDraft
          .map((draftPoint: Point) => `${draftPoint.x} ${draftPoint.y}`)
          .join(" L") +
        (hover
          ? ` L${view.toScreen(hover).x} ${view.toScreen(hover).y}`
          : "");
    items.push(
      <path
        key={"draft"}
        d={draftPath}
        fill={"none"}
        stroke={activeControlColor}
        strokeWidth={1.5}
        strokeDasharray={"4 3"}
      />,
    );
    draftStart &&
      draft.length >= 3 &&
      items.push(
        <circle
          key={"draft-close"}
          cx={draftStart.x}
          cy={draftStart.y}
          r={VectorPathEditingConstant}
          fill={"none"}
          stroke={activeControlColor}
          strokeWidth={1.5}
        />,
      );
    for (let [draftIndex, draftPoint] of screenDraft.entries())
      items.push(
        <rect
          key={`d${draftIndex}`}
          x={draftPoint.x - controlRadius + 1}
          y={draftPoint.y - controlRadius + 1}
          width={2 * controlRadius - 2}
          height={2 * controlRadius - 2}
          fill={activeControlColor}
        />,
      );
  }
  return <g>{items}</g>;
}
export {
  VectorPathControls,
  VectorPathControlsLabel,
  activeControlColor,
};
