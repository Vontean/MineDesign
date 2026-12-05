import type { Artboard, CanvasAnnotation } from "../../contracts/canvas";
import type { Point, Rectangle, ResizeMember, Size, SizeLimits } from "../../contracts/geometry";
import {
  annotationBounds,
  annotationGeometry,
  annotationRotation,
  isShapeAnnotation,
  maxCanvasItemDimension,
  minEmbeddedArtboardDimension,
  minImageDimension,
  minShapeDimension,
  normalizeRotationDegrees,
} from "../../platform/file-content";
import { selectionResizeLimits, transformPointBetweenRects, transformRectBetweenRects } from "./resize";
import { rotatePoint } from "./rotation";

/** 对象被变换后需要写回的坐标与尺寸字段（x、y、w、h、x2、y2、rotate）。 */
export type TransformValues = Record<string, number>;

/** 变换涉及的轴：{ x, y } 标明哪些轴上的字段会被改动，"rotate" 表示旋转。 */
export type TransformAxes = "rotate" | { x?: boolean; y?: boolean };

/**
 * 记录一个对象在选区里的位置：at 是坐标（x、y，线条还有 x2、y2），
 * fixed 是平移时不应变化的量（尺寸、旋转角）。
 */
export interface SelectionTransformMember {
  id: string;
  at: number[];
  fixed: number[];
}

/** 选区变换的快照：选区外框与各成员的位置记录。 */
export interface SelectionTransformSnapshot {
  box: Rectangle;
  members: SelectionTransformMember[];
}

/** 选区外框相对手柄命中区的最小尺寸。 */
const transformHandleHitPadding = 8;

const transformAxisProperties = {
  x: ["x", "w", "x2"],
  y: ["y", "h", "y2"],
};

/** 非形状的标注（便签）只有位置，没有尺寸变化。 */
export function annotationTransformSnapshot(annotation: CanvasAnnotation): TransformValues {
  return isShapeAnnotation(annotation)
    ? annotationGeometry(annotation)
    : { x: annotation.x, y: annotation.y, rotate: annotation.rotate ?? 0 };
}

/** 无外框的画板只有位置。 */
export function artboardTransformSnapshot(board: Artboard): TransformValues {
  return board.frameless
    ? { x: board.x, y: board.y }
    : { x: board.x, y: board.y, w: board.w, h: board.h };
}

/** 本次变换会写入的字段集合：axes 为 "rotate" 时是位置与旋转，否则按启用的轴取坐标与尺寸字段。 */
export function transformTouchedProperties(axes: TransformAxes): Set<string> {
  return new Set(
    axes === "rotate"
      ? ["x", "y", "x2", "y2", "rotate"]
      : [...(axes.x ? transformAxisProperties.x : []), ...(axes.y ? transformAxisProperties.y : [])],
  );
}

/** 缩放结果限制在 [min, max] 内；原来就比范围更小或更大的尺寸保持允许。 */
const clampResizedDimension = (resized: number, current: number, min: number, max: number): number =>
  Math.min(Math.max(max, current), Math.max(Math.min(min, current), resized));

/**
 * 只保留 touched 里的字段并取整；取整后与原值（previous）相同的字段沿用原值，避免小数坐标被无谓改写。
 */
function preserveRoundedTransformValues(
  values: Record<string, number | undefined>,
  previous: Record<string, number | undefined>,
  touched: ReadonlySet<string>,
): TransformValues {
  const state: TransformValues = {};
  for (const propertyName of Object.keys(values)) {
    const propertyValue = values[propertyName];
    if (!touched.has(propertyName) || propertyValue === undefined) continue;
    const rounded = Math.round(propertyValue);
    const previousValue = previous[propertyName];
    state[propertyName] = previousValue !== undefined && Math.round(previousValue) === rounded ? previousValue : rounded;
  }
  return state;
}

/**
 * 画板在选区变换（把 fromRect 映射为 toRect）后的新位置与尺寸；只返回 axes 涉及且取整后有变化的字段。
 * 无外框的画板只有位置变化；尺寸限制在 120 到画布上限之间。
 */
export function transformArtboardBounds(
  artboard: Artboard,
  fromRect: Rectangle,
  toRect: Rectangle,
  axes: TransformAxes,
): TransformValues {
  const mapped = transformRectBetweenRects(artboard, fromRect, toRect);
  const next = artboard.frameless
    ? { x: mapped.x, y: mapped.y }
    : {
        x: mapped.x,
        y: mapped.y,
        w: clampResizedDimension(mapped.w, artboard.w, minEmbeddedArtboardDimension, maxCanvasItemDimension),
        h: clampResizedDimension(mapped.h, artboard.h, minEmbeddedArtboardDimension, maxCanvasItemDimension),
      };
  return preserveRoundedTransformValues(next, artboardTransformSnapshot(artboard), transformTouchedProperties(axes));
}

/**
 * 标注在选区变换（fromRect 映射为 toRect）后的新位置与尺寸，规则同 transformArtboardBounds。
 * 便签只移动位置；线条映射两个端点；图片、矩形、椭圆、手绘限制最小与最大尺寸。
 */
export function transformAnnotationBounds(
  annotation: CanvasAnnotation,
  fromRect: Rectangle,
  toRect: Rectangle,
  axes: TransformAxes,
): TransformValues {
  const touched = transformTouchedProperties(axes);
  switch (annotation.kind) {
    case "note": {
      const moved = transformPointBetweenRects(annotation, fromRect, toRect);
      return preserveRoundedTransformValues({ x: moved.x, y: moved.y }, annotationTransformSnapshot(annotation), touched);
    }
    case "line":
    case "arrow": {
      const start = transformPointBetweenRects(annotation, fromRect, toRect);
      const end = transformPointBetweenRects({ x: annotation.x2, y: annotation.y2 }, fromRect, toRect);
      return preserveRoundedTransformValues(
        { x: start.x, y: start.y, x2: end.x, y2: end.y },
        annotationGeometry(annotation),
        touched,
      );
    }
    case "image":
    case "rect":
    case "oval":
    case "pen": {
      const mapped = transformRectBetweenRects(annotationBounds(annotation), fromRect, toRect);
      const minDimension = annotation.kind === "image" ? minImageDimension : minShapeDimension;
      return preserveRoundedTransformValues(
        {
          x: mapped.x,
          y: mapped.y,
          w: clampResizedDimension(mapped.w, annotation.w, minDimension, maxCanvasItemDimension),
          h: clampResizedDimension(mapped.h, annotation.h, minDimension, maxCanvasItemDimension),
        },
        annotationGeometry(annotation),
        touched,
      );
    }
  }
}

/**
 * 标注绕 pivot 旋转 degrees 度后的新位置与旋转角。
 * 线条旋转两个端点；其他标注移动中心点并累加旋转角。box 是标注当前的外框。
 */
export function rotateAnnotationAboutPoint(
  annotation: CanvasAnnotation,
  box: Rectangle,
  pivot: Point,
  degrees: number,
): TransformValues {
  const touched = transformTouchedProperties("rotate");
  if (annotation.kind === "line" || annotation.kind === "arrow") {
    const start = rotatePoint(annotation, pivot, degrees);
    const end = rotatePoint({ x: annotation.x2, y: annotation.y2 }, pivot, degrees);
    return preserveRoundedTransformValues(
      { x: start.x, y: start.y, x2: end.x, y2: end.y },
      annotationGeometry(annotation),
      touched,
    );
  }
  const center = { x: box.x + box.w / 2, y: box.y + box.h / 2 };
  const rotatedCenter = rotatePoint(center, pivot, degrees);
  return preserveRoundedTransformValues(
    {
      x: annotation.x + rotatedCenter.x - center.x,
      y: annotation.y + rotatedCenter.y - center.y,
      rotate: normalizeRotationDegrees(annotationRotation(annotation) + degrees),
    },
    annotationTransformSnapshot(annotation),
    touched,
  );
}

const uniformSize = (dimension: number): Size => ({ w: dimension, h: dimension });

/**
 * 多选整体缩放的尺寸范围：由有框画板和非线条标注各自的最小、最大尺寸反推。
 * 最小值不低于手柄命中区（选区外框更小时取外框尺寸）。annotations 里 spec 是标注本身，box 是它当前外框。
 */
export function selectionScaleLimits(
  selectionBox: Size,
  artboards: readonly Artboard[],
  annotations: ReadonlyArray<{ spec: CanvasAnnotation; box: Size }>,
): SizeLimits {
  const members: ResizeMember[] = [
    ...artboards
      .filter((board) => !board.frameless)
      .map((board) => ({
        w: board.w,
        h: board.h,
        min: uniformSize(minEmbeddedArtboardDimension),
        max: uniformSize(maxCanvasItemDimension),
      })),
    ...annotations.flatMap(({ spec, box }): ResizeMember[] =>
      isShapeAnnotation(spec) && spec.kind !== "line" && spec.kind !== "arrow"
        ? [
            {
              w: box.w,
              h: box.h,
              min: uniformSize(spec.kind === "image" ? minImageDimension : minShapeDimension),
              max: uniformSize(maxCanvasItemDimension),
            },
          ]
        : [],
    ),
  ];
  const { min, max } = selectionResizeLimits(selectionBox, members);
  return {
    min: {
      w: Math.max(min.w, Math.min(transformHandleHitPadding, selectionBox.w)),
      h: Math.max(min.h, Math.min(transformHandleHitPadding, selectionBox.h)),
    },
    max,
  };
}

/** 记录选区里每个成员的位置，用于判断选区是否只发生了平移（见 translatedSelectionTransform）。 */
export function selectionTransformMembers(
  artboards: readonly Artboard[],
  annotations: readonly CanvasAnnotation[],
): SelectionTransformMember[] {
  return [
    ...artboards.map((member) => ({
      id: "board:" + member.file,
      at: [member.x, member.y],
      fixed: [member.w, member.h],
    })),
    ...annotations.map((source): SelectionTransformMember => {
      switch (source.kind) {
        case "line":
        case "arrow":
          return { id: source.id, at: [source.x, source.y, source.x2, source.y2], fixed: [] };
        case "note":
          return { id: source.id, at: [source.x, source.y], fixed: [source.w, annotationRotation(source)] };
        default: {
          const bounds = annotationBounds(source);
          return { id: source.id, at: [source.x, source.y], fixed: [bounds.w, bounds.h, annotationRotation(source)] };
        }
      }
    }),
  ];
}

/**
 * 当前成员相对快照是否只是整体平移（同一批成员、尺寸与旋转不变、每个坐标位移一致，误差 0.5 内）。
 * 是则返回外框同步平移后的快照（没有位移时是快照本身），否则返回 null。
 */
export function translatedSelectionTransform<T extends SelectionTransformSnapshot>(
  snapshot: T,
  members: readonly SelectionTransformMember[],
): T | null {
  if (members.length !== snapshot.members.length || members.length === 0) return null;
  const offsetX = members[0]!.at[0]! - snapshot.members[0]!.at[0]!;
  const offsetY = members[0]!.at[1]! - snapshot.members[0]!.at[1]!;
  for (let index = 0; index < members.length; index++) {
    const previousMember = snapshot.members[index]!;
    const currentMember = members[index]!;
    if (
      previousMember.id !== currentMember.id ||
      previousMember.at.length !== currentMember.at.length ||
      previousMember.fixed.some((coordinate, axisIndex) => coordinate !== currentMember.fixed[axisIndex])
    )
      return null;
    for (let coordinateIndex = 0; coordinateIndex < previousMember.at.length; coordinateIndex += 2)
      if (
        Math.abs(currentMember.at[coordinateIndex]! - previousMember.at[coordinateIndex]! - offsetX) > 0.5 ||
        Math.abs(currentMember.at[coordinateIndex + 1]! - previousMember.at[coordinateIndex + 1]! - offsetY) > 0.5
      )
        return null;
  }
  return offsetX === 0 && offsetY === 0
    ? snapshot
    : { ...snapshot, box: { ...snapshot.box, x: snapshot.box.x + offsetX, y: snapshot.box.y + offsetY } };
}

/** 以 origin 为中心的 1×1 矩形缩放成以 point 为中心、边长为 scale 的矩形：等比缩放用的变换起止矩形。 */
export function selectionUniformScaleTransform(
  origin: Point,
  point: Point,
  scale: number,
): { from: Rectangle; to: Rectangle } {
  return {
    from: { x: origin.x, y: origin.y, w: 1, h: 1 },
    to: { x: point.x, y: point.y, w: scale, h: scale },
  };
}
