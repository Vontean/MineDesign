import type { Point, Rectangle } from "../../contracts/geometry";
import { rectangleSnapGuides, snapTranslation, type SnapGuide } from "./snapping";

/** 等间距吸附时显示的间距标注：在 axis 方向上从 from 到 to，标注线画在另一轴的 at 处。 */
export interface GapGuide {
  axis: "x" | "y";
  from: number;
  to: number;
  at: number;
  label: string;
}

/** 画布拖动的吸附结果：dx、dy 是吸附后的位移。 */
export interface CanvasSnapResult {
  dx: number;
  dy: number;
  guides: SnapGuide[];
  gaps: GapGuide[];
}

/** 画布拖动开始时记录的吸附环境：被拖动对象的外框、参考线，以及用于等间距吸附的静止对象外框。 */
export interface CanvasSnapState {
  box: Rectangle;
  lines: readonly SnapGuide[];
  boxes?: readonly Rectangle[] | null;
}

/** 可作为吸附参考的画布对象：画板（有 file）或便签与标注（有 id）。 */
export type SnapReferenceObject = Rectangle & ({ file: string } | { id: string });

interface EqualGapSnap {
  dx: number;
  dy: number;
  gaps: GapGuide[];
}

/**
 * 拖动画板或便签时的吸附：先对齐参考线，再吸附到与邻近对象等间距的位置。
 * 同一轴上参考线与等间距都命中时取位移更小的一个（相差 0.5 以内两者都显示）。
 * snapState 为空或 snapDisabled 为真时不吸附，原样返回 dx、dy。
 */
export function snapCanvasDrag(
  dx: number,
  dy: number,
  snapState: CanvasSnapState | null | undefined,
  tolerance: number,
  snapDisabled?: boolean,
): CanvasSnapResult {
  if (!snapState || snapDisabled) return { dx, dy, guides: [], gaps: [] };
  const box = snapState.box;
  const moved: Rectangle = { x: box.x + dx, y: box.y + dy, w: box.w, h: box.h };
  const guideSnap = snapTranslation(moved, snapState.lines, tolerance);
  const gapSnap: EqualGapSnap = snapState.boxes
    ? snapEqualObjectGaps(moved, snapState.boxes, tolerance, { x: guideSnap.dx, y: guideSnap.dy })
    : { dx: 0, dy: 0, gaps: [] };
  const computedSnap: CanvasSnapResult = { dx, dy, guides: [], gaps: [] };
  for (const axis of ["x", "y"] as const) {
    const guide = guideSnap.guides.find((candidate) => candidate.axis === axis);
    const matchingGaps = gapSnap.gaps.filter((gap) => gap.axis === axis);
    const [guideDelta, gapDelta] = axis === "x" ? [guideSnap.dx, gapSnap.dx] : [guideSnap.dy, gapSnap.dy];
    if (!guide && matchingGaps.length === 0) continue;
    const hasGuide = guide && (matchingGaps.length === 0 || Math.abs(guideDelta) <= Math.abs(gapDelta) + 0.5);
    const snapDelta = hasGuide ? guideDelta : gapDelta;
    axis === "x" ? (computedSnap.dx += snapDelta) : (computedSnap.dy += snapDelta);
    guide && (hasGuide || Math.abs(guideDelta - snapDelta) <= 0.5) && computedSnap.guides.push(guide);
    matchingGaps.length > 0 &&
      (!hasGuide || Math.abs(gapDelta - snapDelta) <= 0.5) &&
      computedSnap.gaps.push(...matchingGaps);
  }
  return computedSnap;
}

/** 吸附后的位置如果只是对原坐标四舍五入的结果，就保留原来的小数坐标，避免拖动一下就把位置取整。 */
export function preserveUnroundedDragPosition(original: Point, point: Point): Point {
  return {
    x: point.x === Math.round(original.x) ? original.x : point.x,
    y: point.y === Math.round(original.y) ? original.y : point.y,
  };
}

/** 吸附参考对象：全部画板与便签，includeSelected 为 false 时排除正在拖动的（复制拖动时要包含）。 */
export function canvasSnapReferenceObjects(
  artboards: ReadonlyArray<Rectangle & { file: string }>,
  annotations: ReadonlyArray<Rectangle & { id: string }>,
  selection: { files: ReadonlySet<string>; notes: ReadonlySet<string> },
  includeSelected: boolean,
): SnapReferenceObject[] {
  return [
    ...artboards.filter((board) => includeSelected || !selection.files.has(board.file)),
    ...annotations.filter((annotation) => includeSelected || !selection.notes.has(annotation.id)),
  ];
}

/** 吸附参考线：由吸附参考对象的边缘与中线组成。 */
export function canvasSnapReferenceLines(
  artboards: ReadonlyArray<Rectangle & { file: string }>,
  annotations: ReadonlyArray<Rectangle & { id: string }>,
  selection: { files: ReadonlySet<string>; notes: ReadonlySet<string> },
  includeSelected: boolean,
): SnapGuide[] {
  return rectangleSnapGuides(canvasSnapReferenceObjects(artboards, annotations, selection, includeSelected));
}

interface GapCandidate {
  adjust: number;
  between: boolean;
  gaps: GapGuide[];
}

/**
 * 等间距吸附：让 box 与周围对象之间的间隔和已有的间隔相等。
 * 两种情形：放在左右（上下）两个邻居正中间；或与已有一对邻居的间隔相同（延续一排）。
 * shift 是已经应用的参考线吸附位移，用来判断另一轴上有哪些邻居与 box 重叠。
 * 每个轴在 tolerance 内取位移最小的候选，相差 0.5 以内时优先“正中间”。
 */
export function snapEqualObjectGaps(
  box: Rectangle,
  neighbors: readonly Rectangle[],
  tolerance: number,
  shift: Point = { x: 0, y: 0 },
): EqualGapSnap {
  const state: EqualGapSnap = { dx: 0, dy: 0, gaps: [] };
  for (const axis of ["x", "y"] as const) {
    // 主轴（求间隔的方向）与交叉轴（判断是否并排）
    const [mainKey, sizeKey, crossKey, crossSizeKey] = axis === "x" ? (["x", "w", "y", "h"] as const) : (["y", "h", "x", "w"] as const);
    const mainStart = (rect: Rectangle): number => rect[mainKey];
    const mainEnd = (rect: Rectangle): number => rect[mainKey] + rect[sizeKey];
    const crossStart = (rect: Rectangle): number => rect[crossKey];
    const crossEnd = (rect: Rectangle): number => rect[crossKey] + rect[crossSizeKey];
    const boxSize = box[sizeKey];
    const [boxCrossStart, boxCrossEnd] = [crossStart(box) + shift[crossKey], crossEnd(box) + shift[crossKey]];
    const overlappingNeighbors = neighbors.filter(
      (neighbor) => crossStart(neighbor) < boxCrossEnd && crossEnd(neighbor) > boxCrossStart,
    );
    // 主轴上把 box 整个包住的邻居
    const enclosesBox = (neighbor: Rectangle): boolean =>
      mainStart(neighbor) <= mainStart(box) && mainEnd(neighbor) >= mainEnd(box);
    const nearestEnclosing = overlappingNeighbors
      .filter(enclosesBox)
      .reduce<Rectangle | null>(
        (candidate, current) => (candidate === null || current[sizeKey] < candidate[sizeKey] ? current : candidate),
        null,
      );
    const alignedNeighbors = overlappingNeighbors.filter(
      (neighbor) =>
        !enclosesBox(neighbor) &&
        (!nearestEnclosing ||
          (mainStart(neighbor) >= mainStart(nearestEnclosing) && mainEnd(neighbor) <= mainEnd(nearestEnclosing))),
    );
    const center = (mainStart(box) + mainEnd(box)) / 2;
    const beforeNeighbors = alignedNeighbors.filter((neighbor) => (mainStart(neighbor) + mainEnd(neighbor)) / 2 < center);
    const afterNeighbors = alignedNeighbors.filter((neighbor) => (mainStart(neighbor) + mainEnd(neighbor)) / 2 >= center);
    const closestBefore = (list: readonly Rectangle[]): Rectangle | null =>
      list.reduce<Rectangle | null>((best, candidate) => (best === null || mainEnd(candidate) > mainEnd(best) ? candidate : best), null);
    const closestAfter = (list: readonly Rectangle[]): Rectangle | null =>
      list.reduce<Rectangle | null>((best, candidate) => (best === null || mainStart(candidate) < mainStart(best) ? candidate : best), null);
    // box 前面最近的邻居与再往前一个；后面同理
    const before = closestBefore(beforeNeighbors);
    const beforeFar =
      before && closestBefore(beforeNeighbors.filter((neighbor) => neighbor !== before && mainEnd(neighbor) <= mainStart(before)));
    const after = closestAfter(afterNeighbors);
    const afterFar =
      after && closestAfter(afterNeighbors.filter((neighbor) => neighbor !== after && mainStart(neighbor) >= mainEnd(after)));
    // 间隔标注线画在两端对象共同覆盖的交叉轴范围的中点
    const crossMidpoint = (first: Rectangle | null, second: Rectangle | null): number => {
      const [rangeStart, rangeEnd] = [
        Math.max(first ? crossStart(first) : boxCrossStart, second ? crossStart(second) : boxCrossStart),
        Math.min(first ? crossEnd(first) : boxCrossEnd, second ? crossEnd(second) : boxCrossEnd),
      ];
      return rangeStart <= rangeEnd ? (rangeStart + rangeEnd) / 2 : (boxCrossStart + boxCrossEnd) / 2;
    };
    const makeGuide = (from: number, to: number, at: number, label: string = String(Math.round(to - from))): GapGuide => ({
      axis,
      from,
      to,
      at,
      label,
    });
    const candidates: GapCandidate[] = [];
    if (before && after) {
      const centerOffset = (mainStart(after) - mainEnd(before) - boxSize) / 2;
      const snapCoordinate = Math.round(mainEnd(before) + centerOffset);
      Math.round(snapCoordinate - mainEnd(before)) >= 1 &&
        Math.round(mainStart(after) - snapCoordinate - boxSize) >= 1 &&
        candidates.push({
          adjust: snapCoordinate - mainStart(box),
          between: true,
          gaps: [
            makeGuide(mainEnd(before), snapCoordinate, crossMidpoint(before, null)),
            makeGuide(snapCoordinate + boxSize, mainStart(after), crossMidpoint(null, after)),
          ],
        });
    }
    // 范围 [start, end] 内没有别的邻居横插进来
    const isClearRange = (start: number, end: number): boolean =>
      !alignedNeighbors.some(
        (candidate) =>
          mainStart(candidate) < end &&
          mainEnd(candidate) > start &&
          !(mainStart(candidate) <= start && mainEnd(candidate) >= end),
      );
    if (before && beforeFar && isClearRange(mainEnd(beforeFar), mainStart(before))) {
      const gapSize = mainStart(before) - mainEnd(beforeFar);
      const snapCoordinate = Math.round(mainEnd(before) + gapSize);
      if (Math.round(gapSize) >= 1 && Math.round(snapCoordinate - mainEnd(before)) >= 1) {
        const existingGap = makeGuide(mainEnd(beforeFar), mainStart(before), crossMidpoint(beforeFar, before));
        candidates.push({
          adjust: snapCoordinate - mainStart(box),
          between: false,
          gaps: [
            existingGap,
            makeGuide(mainEnd(before), snapCoordinate, crossMidpoint(before, null), existingGap.label),
          ],
        });
      }
    }
    if (after && afterFar && isClearRange(mainEnd(after), mainStart(afterFar))) {
      const gapSize = mainStart(afterFar) - mainEnd(after);
      const snapCoordinate = Math.round(mainStart(after) - gapSize - boxSize);
      if (Math.round(gapSize) >= 1 && Math.round(mainStart(after) - snapCoordinate - boxSize) >= 1) {
        const existingGap = makeGuide(mainEnd(after), mainStart(afterFar), crossMidpoint(after, afterFar));
        candidates.push({
          adjust: snapCoordinate - mainStart(box),
          between: false,
          gaps: [
            makeGuide(snapCoordinate + boxSize, mainStart(after), crossMidpoint(null, after), existingGap.label),
            existingGap,
          ],
        });
      }
    }
    let bestSnap: GapCandidate | null = null;
    for (const candidate of candidates)
      Math.abs(candidate.adjust) <= tolerance &&
        (!bestSnap ||
          Math.abs(candidate.adjust) < Math.abs(bestSnap.adjust) - 0.5 ||
          (Math.abs(Math.abs(candidate.adjust) - Math.abs(bestSnap.adjust)) <= 0.5 && candidate.between && !bestSnap.between)) &&
        (bestSnap = candidate);
    if (bestSnap) {
      axis === "x" ? (state.dx = bestSnap.adjust) : (state.dy = bestSnap.adjust);
      state.gaps.push(...bestSnap.gaps);
    }
  }
  return state;
}
