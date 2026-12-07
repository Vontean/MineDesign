import type { Rectangle, ResizeHandle } from "../../contracts/geometry";

/** 一条对齐参考线：axis 为 x 是竖线（位置是 x 坐标）。kind 区分元素边缘与中线。 */
export interface SnapGuide {
  axis: "x" | "y";
  pos: number;
  kind: "edge" | "center";
}

/** 吸附结果：dx、dy 是吸附后的位移，guides 是起作用的参考线。 */
export interface SnapResult {
  dx: number;
  dy: number;
  guides: SnapGuide[];
}

/** 生成元素编辑 id：时间戳加随机串，再接序号。 */
export function createElementEditId(editIndex: number | string): string {
  return "d" + Date.now().toString(36) + Math.random().toString(36).slice(2, 8) + "-" + String(editIndex);
}

const isUsablePosition = (guide: SnapGuide): boolean => typeof guide.pos == "number" && isFinite(guide.pos);

/**
 * 移动时让矩形的边缘或中线吸附到参考线。
 * 每个轴在 threshold 内取最近的一条参考线（距离相同时中线优先）；enabledAxes 里关掉的轴不吸附。
 * 返回吸附修正量 dx、dy（只有吸附到才非 0）与起作用的参考线。
 */
export function snapTranslation(
  rect: Rectangle,
  guides: readonly SnapGuide[],
  threshold: number,
  enabledAxes?: { x?: boolean; y?: boolean } | null,
): SnapResult {
  const state: SnapResult = { dx: 0, dy: 0, guides: [] };
  for (const axis of ["x", "y"] as const) {
    if (enabledAxes && !enabledAxes[axis]) continue;
    const start = axis === "x" ? rect.x : rect.y;
    const size = axis === "x" ? rect.w : rect.h;
    const movingLines: Array<{ kind: SnapGuide["kind"]; at: number }> = [
      { kind: "edge", at: start },
      { kind: "center", at: start + size / 2 },
      { kind: "edge", at: start + size },
    ];
    let bestSnap: { adjust: number; dist: number; line: SnapGuide } | null = null;
    for (const guide of guides)
      if (!(guide.axis !== axis || !isUsablePosition(guide)))
        for (const movingLine of movingLines) {
          if (movingLine.kind !== guide.kind) continue;
          const adjustment = guide.pos - movingLine.at;
          const distance = Math.abs(adjustment);
          distance <= threshold &&
            (!bestSnap ||
              distance < bestSnap.dist ||
              (distance === bestSnap.dist && guide.kind === "center" && bestSnap.line.kind !== "center")) &&
            (bestSnap = { adjust: adjustment, dist: distance, line: guide });
        }
    if (bestSnap) {
      axis === "x" ? (state.dx = bestSnap.adjust) : (state.dy = bestSnap.adjust);
      state.guides.push(bestSnap.line);
    }
  }
  return state;
}

/**
 * 缩放时让正在拖动的边吸附到参考线（只认边缘线）。handle 为 null 的方向不处理。
 * 返回的 dx、dy 是吸附后的拖动位移；没有吸附到时保持传入的 dx、dy。
 */
export function snapResize(
  rect: Rectangle,
  handle: ResizeHandle,
  dx: number,
  dy: number,
  guides: readonly SnapGuide[],
  threshold: number,
): SnapResult {
  const state: SnapResult = { dx, dy, guides: [] };
  for (const axis of ["x", "y"] as const) {
    const handleSide = axis === "x" ? handle.x : handle.y;
    if (handleSide === null) continue;
    const delta = axis === "x" ? dx : dy;
    const movingEdge =
      (axis === "x"
        ? handleSide === "left"
          ? rect.x
          : rect.x + rect.w
        : handleSide === "top"
          ? rect.y
          : rect.y + rect.h) + delta;
    let bestSnap: { adjust: number; dist: number; line: SnapGuide } | null = null;
    for (const guide of guides) {
      if (guide.axis !== axis || guide.kind !== "edge" || !isUsablePosition(guide)) continue;
      const adjustment = guide.pos - movingEdge;
      const distance = Math.abs(adjustment);
      distance <= threshold && (!bestSnap || distance < bestSnap.dist) && (bestSnap = { adjust: adjustment, dist: distance, line: guide });
    }
    if (bestSnap) {
      axis === "x" ? (state.dx = delta + bestSnap.adjust) : (state.dy = delta + bestSnap.adjust);
      state.guides.push(bestSnap.line);
    }
  }
  return state;
}

/** 缩放结束后仍与正在拖动的边对齐（误差 0.5 以内）的参考线，用于继续显示。 */
export function activeResizeGuides(rect: Rectangle, handle: ResizeHandle, guides: readonly SnapGuide[]): SnapGuide[] {
  return guides.filter((guide) => {
    const handleSide = guide.axis === "x" ? handle.x : handle.y;
    if (handleSide === null) return false;
    const edgePosition =
      guide.axis === "x"
        ? handleSide === "left"
          ? rect.x
          : rect.x + rect.w
        : handleSide === "top"
          ? rect.y
          : rect.y + rect.h;
    return Math.abs(edgePosition - guide.pos) <= 0.5;
  });
}

/** 每个矩形贡献 x、y 方向各三条参考线：两条边缘和一条中线。 */
export function rectangleSnapGuides(rects: readonly Rectangle[]): SnapGuide[] {
  const guides: SnapGuide[] = [];
  for (const rect of rects)
    guides.push(
      { axis: "x", pos: rect.x, kind: "edge" },
      { axis: "x", pos: rect.x + rect.w / 2, kind: "center" },
      { axis: "x", pos: rect.x + rect.w, kind: "edge" },
      { axis: "y", pos: rect.y, kind: "edge" },
      { axis: "y", pos: rect.y + rect.h / 2, kind: "center" },
      { axis: "y", pos: rect.y + rect.h, kind: "edge" },
    );
  return guides;
}
