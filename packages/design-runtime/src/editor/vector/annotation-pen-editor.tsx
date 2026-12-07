import { uiMessage } from '@minedesign/contracts/ui-messages';
import { useUiLocale } from '../../ui-locale.ts';
/** Restored application module; prepare first, initialize in original order. */
import type { ReactElement } from "react";
import type { PenAnnotation } from "../../contracts/canvas";
import type { Size } from "../../contracts/geometry";
import type { VectorPath, VectorPathBounds } from "../../contracts/vector";
import type { VectorPenPathState } from "../../contracts/vector-editor";
import { reactForVectorPathEditor } from "../hooks/latest-callback";
import { VectorPathEditor } from "./path-editor";
import { parseVectorPath, serializeVectorPathBounds } from "./path-parsing";
import { minShapeDimension as MIN_SHAPE_DIMENSION, maxCanvasItemDimension as MAX_CANVAS_ITEM_DIMENSION, maxPenPathChars as MAX_PEN_PATH_CHARS, sanitizePenPath as normalizePenPath } from "../../platform/file-content";

const VectorAnnotationPenEditorOverflowTouchActionConfig = {
  overflow: "visible",
  get touchAction() { return uiMessage("inspector.annotationPenEditor.none"); },
};
const VectorAnnotationPenEditorConstant = 1.25;
/** 标注钢笔编辑：把笔画路径显示为可编辑锚点。 */
export interface AnnotationPenEditorProps {
  spec: PenAnnotation;
  ext: Size;
  scale: number;
  onChange: (bounds: VectorPathBounds, isFinal: boolean) => void;
  onGesture: (kind: string, isActive: boolean) => void;
  armWindowGestureEnd: (kind: string) => void;
}
const annotationVectorKey = (bounds: VectorPathBounds): string =>
  [bounds.x, bounds.y, bounds.w, bounds.h].join(",") + "|" + bounds.d;
function simplifyVectorPath(
  pathData: string,
  transform: { ox: number; oy: number; sx: number; sy: number },
  maxPathLength: number,
): VectorPath {
  let scaleFactor =
      Math.max(Math.abs(transform.sx), Math.abs(transform.sy)) || 1,
    simplifiedPath: VectorPath = parseVectorPath(
      pathData,
      transform,
      VectorAnnotationPenEditorConstant * scaleFactor,
    );
  for (
    let tolerance = 2 * VectorAnnotationPenEditorConstant;
    tolerance <= 64 * VectorAnnotationPenEditorConstant &&
    /L/.test(pathData) &&
    (serializeVectorPathBounds(simplifiedPath, 1)?.d.length ?? 0) >
      maxPathLength;
    tolerance *= 2
  )
    simplifiedPath = parseVectorPath(pathData, transform, tolerance * scaleFactor);
  return simplifiedPath;
}
function AnnotationPenEditor({
  spec: spec,
  ext: extension,
  scale: scale,
  onChange: onChange,
  onGesture: onGesture,
  armWindowGestureEnd: armWindowGestureEnd,
}: AnnotationPenEditorProps): ReactElement {
  useUiLocale();
  let sourceKey: string = annotationVectorKey(spec),
    [pathState, setPathState]: [VectorPenPathState, (next: VectorPenPathState | ((previous: VectorPenPathState) => VectorPenPathState)) => void] = (0,
    reactForVectorPathEditor.useState)(
      (): VectorPenPathState => ({
        source: sourceKey,
        path: annotationVectorPath(spec, extension),
      }),
    );
  pathState.source !== sourceKey &&
    setPathState({
      source: sourceKey,
      path: annotationVectorPath(spec, extension),
    });
  let gestureRef: { current: VectorPathBounds | null } = (0, reactForVectorPathEditor.useRef)(null),
    callback = (bounds: VectorPathBounds): VectorPathBounds => ({
      x: bounds.x,
      y: bounds.y,
      w: Math.max(MIN_SHAPE_DIMENSION, bounds.w),
      h: Math.max(MIN_SHAPE_DIMENSION, bounds.h),
      d: bounds.d,
    }),
    commitPath = (
      bounds: VectorPathBounds,
      path: VectorPath,
      isFinal: boolean,
    ): void => {
      setPathState({
        source: annotationVectorKey(bounds),
        path: path,
      });
      onChange(bounds, isFinal);
    },
    restoreOriginal = (): void => {
      let currentBounds: VectorPathBounds = gestureRef.current ?? {
        x: spec.x,
        y: spec.y,
        w: spec.w,
        h: spec.h,
        d: spec.d,
      };
      setPathState({
        source: annotationVectorKey(currentBounds),
        path: annotationVectorPath(currentBounds, annotationPenViewBox(currentBounds)),
      });
      onChange(currentBounds, false);
    },
    serializeCandidate = (
      path: VectorPath,
      includeCommands = false,
    ): VectorPathBounds | null => {
      let serializedBounds: VectorPathBounds | null = serializeVectorPathBounds(
        path,
        1,
        !includeCommands,
      );
      return !serializedBounds ||
        serializedBounds.w > MAX_CANVAS_ITEM_DIMENSION ||
        serializedBounds.h > MAX_CANVAS_ITEM_DIMENSION ||
        normalizePenPath(serializedBounds.d) === null
        ? null
        : {
            ...serializedBounds,
            x: Math.round(serializedBounds.x * 10) / 10,
            y: Math.round(serializedBounds.y * 10) / 10,
          };
    };
  return (
    <VectorPathEditor
      testId={"mega-pen-anchors-" + spec.id}
      path={pathState.path}
      scale={scale}
      origin={{
        x: spec.x,
        y: spec.y,
      }}
      onGesture={(gestureBounds: boolean) => {
        gestureRef.current = gestureBounds
          ? {
              x: spec.x,
              y: spec.y,
              w: spec.w,
              h: spec.h,
              d: spec.d,
            }
          : null;
        onGesture("ann-anchor", gestureBounds);
        gestureBounds && armWindowGestureEnd("ann-anchor");
      }}
      onLive={(liveBounds: VectorPath) => {
        let liveSerializedBounds: VectorPathBounds | null = serializeCandidate(liveBounds);
        liveSerializedBounds && commitPath(callback(liveSerializedBounds), liveBounds, false);
      }}
      onCommit={(
        committedBounds: VectorPath,
        committedPath: VectorPath,
        isFinal?: boolean,
      ) => {
        let committedSerializedBounds: VectorPathBounds | null = serializeCandidate(committedPath, isFinal);
        if (!committedSerializedBounds) return restoreOriginal();
        let normalizedBounds: VectorPathBounds = callback(committedSerializedBounds);
        commitPath(
          normalizedBounds,
          annotationVectorPath(normalizedBounds, annotationPenViewBox(normalizedBounds)),
          true,
        );
      }}
      onCancel={restoreOriginal}
    />
  );
}
function annotationPenViewBox(pathBounds: VectorPathBounds): Size {
  let value: number[] = (pathBounds.d.match(/\d+(?:\.\d+)?/g) ?? []).map(Number),
    [items, maxHeight] = [1, 1];
  for (let index = 0; index + 1 < value.length; index += 2)
    [items, maxHeight] = [
      Math.max(items, value[index]),
      Math.max(maxHeight, value[index + 1]),
    ];
  return {
    w: items,
    h: maxHeight,
  };
}
function annotationVectorPath(bounds: VectorPathBounds, viewBox: Size): VectorPath {
  return simplifyVectorPath(
    bounds.d,
    {
      ox: bounds.x,
      oy: bounds.y,
      sx: bounds.w / viewBox.w,
      sy: bounds.h / viewBox.h,
    },
    MAX_PEN_PATH_CHARS,
  );
}
export {
  AnnotationPenEditor,
  annotationPenViewBox,
  annotationVectorKey,
  annotationVectorPath,
  simplifyVectorPath,
  VectorAnnotationPenEditorConstant,
  VectorAnnotationPenEditorOverflowTouchActionConfig,
};
