import type { Rectangle } from "../../contracts/geometry";

/** 画布 CSS 像素下的四边边界；与 selection-chrome 传入的 selection 同形。 */
interface GuideBounds {
  l: number;
  t: number;
  r: number;
  b: number;
}
/** 一根测距线；ext 标记延伸到目标边缘的短线。 */
interface GuideLine {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  ext?: number;
}
/** 距离文字，axis 决定标签沿哪条轴排版。 */
interface GuideLabel {
  x: number;
  y: number;
  text: string;
  axis: "x" | "y";
}
/** 一侧元素的测距结果。 */
export interface DistanceGuides {
  lines: GuideLine[];
  labels: GuideLabel[];
}
/** 吸附候选：居中或边缘对齐，pos 为画布 CSS 像素坐标。 */
export interface SnapCandidate {
  axis: "x" | "y";
  pos: number;
  kind: "center" | "edge";
}
/** 吸附结果，guides 是命中的候选线。 */
export interface SnapAdjustment {
  dx: number;
  dy: number;
  guides: SnapCandidate[];
}

export const buildDistanceGuides = function (
  this: unknown,
  anchorBounds: GuideBounds,
  targetBounds: GuideBounds,
  viewportScale: number,
  ..._unusedArgs: unknown[]
): DistanceGuides {
  const guides: DistanceGuides = {
    lines: [],
    labels: [],
  };
  const scale = viewportScale > 0 && isFinite(viewportScale) ? viewportScale : 1;
  const containsBounds = (
    innerBounds: GuideBounds,
    outerBounds: GuideBounds,
    ..._unusedContainsArgs: unknown[]
  ): boolean =>
    outerBounds.l <= innerBounds.l + 0.01 &&
    outerBounds.t <= innerBounds.t + 0.01 &&
    outerBounds.r >= innerBounds.r - 0.01 &&
    outerBounds.b >= innerBounds.b - 0.01;
  if (containsBounds(targetBounds, anchorBounds)) {
    const originalAnchor = anchorBounds;
    anchorBounds = targetBounds;
    targetBounds = originalAnchor;
  }
  const targetContainsAnchor = containsBounds(anchorBounds, targetBounds);
  const overlapMidpoint = (
    firstStart: number,
    firstEnd: number,
    secondStart: number,
    secondEnd: number,
    ..._unusedOverlapArgs: unknown[]
  ): number | null => {
    const overlapStart = Math.max(firstStart, secondStart);
    const overlapEnd = Math.min(firstEnd, secondEnd);
    return overlapEnd > overlapStart ? (overlapStart + overlapEnd) / 2 : null;
  };
  const addDistanceGuide = (
    axis: "x" | "y",
    from: number,
    to: number,
    crossPosition: number,
    targetCrossStart: number,
    targetCrossEnd: number,
    ..._unusedGuideArgs: unknown[]
  ): void => {
    const distance = Math.round(Math.abs(to - from) / scale);
    if (distance < 1) return;
    const label = String(distance);
    if (axis === "x") {
      guides.lines.push({
        x1: Math.min(from, to),
        y1: crossPosition,
        x2: Math.max(from, to),
        y2: crossPosition,
      });
      guides.labels.push({
        x: (from + to) / 2,
        y: crossPosition,
        text: label,
        axis: axis,
      });
      if (crossPosition < targetCrossStart) {
        guides.lines.push({
          x1: to,
          y1: crossPosition,
          x2: to,
          y2: targetCrossStart,
          ext: 1,
        });
      } else {
        if (crossPosition > targetCrossEnd) {
          guides.lines.push({
            x1: to,
            y1: targetCrossEnd,
            x2: to,
            y2: crossPosition,
            ext: 1,
          });
        }
      }
    } else {
      guides.lines.push({
        x1: crossPosition,
        y1: Math.min(from, to),
        x2: crossPosition,
        y2: Math.max(from, to),
      });
      guides.labels.push({
        x: crossPosition,
        y: (from + to) / 2,
        text: label,
        axis: axis,
      });
      if (crossPosition < targetCrossStart) {
        guides.lines.push({
          x1: crossPosition,
          y1: to,
          x2: targetCrossStart,
          y2: to,
          ext: 1,
        });
      } else {
        if (crossPosition > targetCrossEnd) {
          guides.lines.push({
            x1: targetCrossEnd,
            y1: to,
            x2: crossPosition,
            y2: to,
            ext: 1,
          });
        }
      }
    }
  };
  const verticalOverlapCenter = overlapMidpoint(
    anchorBounds.t,
    anchorBounds.b,
    targetBounds.t,
    targetBounds.b,
  );
  const guideY = verticalOverlapCenter ?? (anchorBounds.t + anchorBounds.b) / 2;
  const horizontalOverlapCenter = overlapMidpoint(
    anchorBounds.l,
    anchorBounds.r,
    targetBounds.l,
    targetBounds.r,
  );
  const guideX = horizontalOverlapCenter ?? (anchorBounds.l + anchorBounds.r) / 2;
  return targetContainsAnchor
    ? (addDistanceGuide("x", anchorBounds.l, targetBounds.l, guideY, targetBounds.t, targetBounds.b),
      addDistanceGuide("x", anchorBounds.r, targetBounds.r, guideY, targetBounds.t, targetBounds.b),
      addDistanceGuide("y", anchorBounds.t, targetBounds.t, guideX, targetBounds.l, targetBounds.r),
      addDistanceGuide("y", anchorBounds.b, targetBounds.b, guideX, targetBounds.l, targetBounds.r),
      guides)
    : (targetBounds.r <= anchorBounds.l
        ? addDistanceGuide("x", anchorBounds.l, targetBounds.r, guideY, targetBounds.t, targetBounds.b)
        : targetBounds.l >= anchorBounds.r &&
          addDistanceGuide("x", anchorBounds.r, targetBounds.l, guideY, targetBounds.t, targetBounds.b),
      targetBounds.b <= anchorBounds.t
        ? addDistanceGuide("y", anchorBounds.t, targetBounds.b, guideX, targetBounds.l, targetBounds.r)
        : targetBounds.t >= anchorBounds.b &&
          addDistanceGuide(
            "y",
            anchorBounds.b,
            targetBounds.t,
            guideX,
            targetBounds.l,
            targetBounds.r,
          ),
      guides);
};
export const findBoxSnapAdjustment = function (
  this: unknown,
  box: Rectangle,
  candidates: readonly SnapCandidate[],
  tolerance: number,
  allowedAxes?: { x?: boolean; y?: boolean },
  ..._unusedArgs: unknown[]
): SnapAdjustment {
  const result: SnapAdjustment = {
    dx: 0,
    dy: 0,
    guides: [],
  };
  for (const axis of ["x", "y"] as const) {
    if (allowedAxes && !allowedAxes[axis]) continue;
    const leadingEdge = axis === "x" ? box.x : box.y;
    const size = axis === "x" ? box.w : box.h;
    const snapPoints = [
      {
        kind: "edge",
        at: leadingEdge,
      },
      {
        kind: "center",
        at: leadingEdge + size / 2,
      },
      {
        kind: "edge",
        at: leadingEdge + size,
      },
    ];
    let bestSnap: { adjust: number; dist: number; line: SnapCandidate } | null = null;
    for (const candidate of candidates)
      if (
        !(
          candidate.axis !== axis ||
          !(typeof candidate.pos == "number" && isFinite(candidate.pos))
        )
      )
        for (const snapPoint of snapPoints) {
          if (snapPoint.kind !== candidate.kind) continue;
          const adjustment = candidate.pos - snapPoint.at;
          const distance = Math.abs(adjustment);
          if (
            distance <= tolerance &&
            (!bestSnap ||
              distance < bestSnap.dist ||
              (distance === bestSnap.dist &&
                candidate.kind === "center" &&
                bestSnap.line.kind !== "center"))
          ) {
            bestSnap = {
              adjust: adjustment,
              dist: distance,
              line: candidate,
            };
          }
        }
    if (bestSnap) {
      if (axis === "x") {
        result.dx = bestSnap.adjust;
      } else {
        result.dy = bestSnap.adjust;
      }
      result.guides.push(bestSnap.line);
    }
  }
  return result;
};
