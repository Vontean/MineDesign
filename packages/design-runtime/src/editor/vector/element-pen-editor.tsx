import { useUiLocale } from '../../ui-locale.ts';
/** Restored application module; prepare first, initialize in original order. */
import type { ReactElement } from "react";
import type { ChromePen } from "../../canvas/frame-payloads";
import type { Point } from "../../contracts/geometry";
import type { VectorPath, VectorPathBounds } from "../../contracts/vector";
import type { VectorPenPathState } from "../../contracts/vector-editor";
import {
  type Dynamic,
} from "../../runtime-types";
import { reactForVectorPathEditor } from "../hooks/latest-callback";
import { simplifyVectorPath } from "./annotation-pen-editor";
import { VectorPathEditor } from "./path-editor";
import { mapVectorPath, serializeVectorPath, serializeVectorPathBounds } from "./path-parsing";
import { maxCanvasItemDimension as MAX_CANVAS_ITEM_DIMENSION } from "../../platform/file-content";

const VectorElementPenEditorLimit = 24e3;
const VectorElementPenEditorXYConfig = {
  x: 0,
  y: 0,
};
/** 画板元素钢笔编辑：把元素内的笔画作为锚点编辑，并回写预览与提交。 */
export interface ElementPenEditorProps {
  pen: ChromePen;
  scale: number;
  /** artboard-frame 把回调标注为可选的 ForwardedCallback（范围外），故保留动态类型。 */
  onPreview: Dynamic;
  /** 同上：调用方 artboard-frame 标注为可选的 ForwardedCallback。 */
  onCommitStroke: Dynamic;
  onGesture?: (active: boolean) => void;
}
function ElementPenEditor({
  pen: pen,
  scale: scale,
  onPreview: onPreview,
  onCommitStroke: onCommitStroke,
  onGesture: onGesture,
}: ElementPenEditorProps): ReactElement {
  useUiLocale();
  let pathSignature =
      pen.d + "|" + [pen.x, pen.y, pen.w, pen.h, pen.vbW, pen.vbH].join(","),
    [pathState, setPathState]: [VectorPenPathState, (next: VectorPenPathState | ((previous: VectorPenPathState) => VectorPenPathState)) => void] = (0,
    reactForVectorPathEditor.useState)(
      (): VectorPenPathState => ({
        source: pathSignature,
        path: elementVectorPath(pen),
      }),
    );
  pathState.source !== pathSignature &&
    setPathState({
      source: pathSignature,
      path: elementVectorPath(pen),
    });
  let animationFrameRef: { current: number } = (0, reactForVectorPathEditor.useRef)(0),
    tid: number = pen.tid,
    previewRef: { current: (tid: number, path: string | null) => void } = (0, reactForVectorPathEditor.useRef)(
      onPreview,
    );
  previewRef.current = onPreview;
  (0, reactForVectorPathEditor.useEffect)(
    () => () => {
      cancelAnimationFrame(animationFrameRef.current);
      previewRef.current(tid, null);
    },
    [tid],
  );
  let callback = (path: VectorPath): void => {
      cancelAnimationFrame(animationFrameRef.current);
      animationFrameRef.current = requestAnimationFrame(() => {
        onPreview(
          pen.tid,
          serializeVectorPath(
            mapVectorPath(
              path,
              (point: Point) => ({
                x: ((point.x - pen.x) * pen.vbW) / pen.w,
                y: ((point.y - pen.y) * pen.vbH) / pen.h,
              }),
            ),
            1,
          ),
        );
      });
    },
    cancelEditing = (): void => {
      cancelAnimationFrame(animationFrameRef.current);
      setPathState({
        source: pathSignature,
        path: elementVectorPath(pen),
      });
      onPreview(pen.tid, null);
    },
    serializeStroke = (
      candidatePath: VectorPath,
      includeClose = false,
    ): VectorPathBounds | null => {
      let serializedStroke: VectorPathBounds | null = serializeVectorPathBounds(
        mapVectorPath(
          candidatePath,
          (point: Point) => ({
            x: point.x * pen.kx,
            y: point.y * pen.ky,
          }),
        ),
        1,
        !includeClose,
      );
      return serializedStroke &&
        /[LC]/.test(serializedStroke.d) &&
        serializedStroke.d.length <= VectorElementPenEditorLimit &&
        serializedStroke.w <= MAX_CANVAS_ITEM_DIMENSION &&
        serializedStroke.h <= MAX_CANVAS_ITEM_DIMENSION
        ? serializedStroke
        : null;
    };
  return (
    <VectorPathEditor
      testId={"mega-pen-anchors-artboard"}
      path={pathState.path}
      scale={scale}
      origin={VectorElementPenEditorXYConfig}
      onGesture={onGesture}
      onLive={(livePath: VectorPath) => {
        serializeStroke(livePath) &&
          (setPathState(
            (previousState: VectorPenPathState): VectorPenPathState => ({
              ...previousState,
              path: livePath,
            }),
          ),
          callback(livePath));
      }}
      onCommit={(
        committedPath: VectorPath,
        commitOptions: VectorPath,
        isFinal?: boolean,
      ) => {
        cancelAnimationFrame(animationFrameRef.current);
        let committedStroke: VectorPathBounds | null = serializeStroke(commitOptions, isFinal);
        if (!committedStroke) return cancelEditing();
        setPathState(
          (nextState: VectorPenPathState): VectorPenPathState => ({
            ...nextState,
            path: commitOptions,
          }),
        );
        onCommitStroke(
          pen.tid,
          {
            x: committedStroke.x / pen.kx,
            y: committedStroke.y / pen.ky,
            w: Math.max(2, committedStroke.w),
            h: Math.max(2, committedStroke.h),
          },
          committedStroke.d,
        );
      }}
      onCancel={cancelEditing}
    />
  );
}
function elementVectorPath(bounds: ChromePen): VectorPath {
  return simplifyVectorPath(
    bounds.d,
    {
      ox: bounds.x,
      oy: bounds.y,
      sx: bounds.w / bounds.vbW,
      sy: bounds.h / bounds.vbH,
    },
    VectorElementPenEditorLimit / Math.max(bounds.kx, bounds.ky, 1),
  );
}
export {
  ElementPenEditor,
  elementVectorPath,
  VectorElementPenEditorLimit,
  VectorElementPenEditorXYConfig,
};
