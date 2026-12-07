import { useUiLocale } from '../../ui-locale.ts';
/** Restored application module; prepare first, initialize in original order. */
import type { PointerEvent as ReactPointerEvent } from "react";
import type { Point } from "../../contracts/geometry";
import type { VectorAnchor, VectorContour, VectorPath, VectorPointSelection } from "../../contracts/vector";
import type { VectorPathView } from "../../contracts/vector-editor";
import { focusCanvasDocument } from "../../canvas/focus";
import { load_react_jsx_runtime } from "../../dependencies";
import { reactForVectorPathEditor } from "../hooks/latest-callback";
import { hasBlockingEditorOverlay } from "../text/typing-target";
import { VectorAnnotationPenEditorOverflowTouchActionConfig } from "./annotation-pen-editor";
import { VectorPathControls } from "./path-controls";
import { showVectorControls } from "./path-editing";
import { deleteVectorAnchorKeepingCurve } from "./path-parsing";
import { useVectorEditor } from "./use-vector-editor";
import { toModuleNamespace } from "../../module-helpers";

/** jsx 运行时命名空间；由 install 阶段注入。 */
var jsxVectorPathEditor: Record<string, unknown>;
const VectorPathEditorConstant = 10;
const TOUCH_CONTROL_PADDING_PX = 20;
const AppifactPenAnchorClaimKey = "appifact-pen-anchor-claim";
/** 一个锚点手柄：唯一 key、屏幕坐标与光标形状。 */
interface VectorPathHandleItem {
  key: string;
  s: Point;
  cursor: string;
}
/** 一次指针拖拽的收尾句柄。 */
interface VectorPathGesture {
  end(reason?: string): void;
}
/** document.activeElement 需要的最小形状；IFRAME 分支必有 blur。 */
interface VectorPathActiveElement {
  tagName: string;
  blur(): void;
}
/** keydown 的 target 只需读标签名与 contentEditable。 */
interface VectorPathKeyTarget {
  tagName?: string;
  isContentEditable?: boolean;
}
/** 路径编辑层：渲染锚点手柄，并把指针手势交给编辑会话。 */
export interface VectorPathEditorProps {
  path: VectorPath;
  scale: number;
  origin: Point;
  onLive: (path: VectorPath) => void;
  onCommit: (path: VectorPath, nextPath: VectorPath, isFinal?: boolean) => void;
  onCancel: () => void;
  onGesture?: (active: boolean) => void;
  testId?: string;
}
function VectorPathEditor({
  path: path,
  scale: scale,
  origin: origin,
  onLive: onLive,
  onCommit: onCommit,
  onCancel: onCancel,
  onGesture: onGesture,
  testId: testId,
}: VectorPathEditorProps) {
  useUiLocale();
  let [value, setSelected]: [VectorPointSelection | undefined, (next: VectorPointSelection | undefined) => void] = (0,
// 保持原实现：运行时值形状由上方判断或调用方保证，断言不改变行为。
    reactForVectorPathEditor.useState)(undefined as VectorPointSelection | undefined),
    editorRef: { current: SVGSVGElement | null } = (0, reactForVectorPathEditor.useRef)(null),
    pathRef: { current: VectorPath } = (0, reactForVectorPathEditor.useRef)(path);
  pathRef.current = path;
  let livePathRef: { current: VectorPath | null } = (0, reactForVectorPathEditor.useRef)(null),
    committedPathRef: { current: VectorPath | null } = (0, reactForVectorPathEditor.useRef)(null),
    hoveredPointRef: { current: Point | null } = (0, reactForVectorPathEditor.useRef)(null),
    selectedPoint = value,
    selectedAnchor = selectedPoint
      ? path.contours[selectedPoint.contour]?.anchors[selectedPoint.anchor]
      : undefined;
  if (selectedPoint && path !== committedPathRef.current && path !== livePathRef.current) {
    let current: Point | null = hoveredPointRef.current;
    if (
      current &&
      (!selectedAnchor ||
        Math.abs(selectedAnchor.x - current.x) > 0.25 ||
        Math.abs(selectedAnchor.y - current.y) > 0.25)
    ) {
      let part = selectedPoint.part;
      selectedPoint = undefined;
      path.contours.forEach(
        (contour: VectorContour, contourIndex: number): void =>
          contour.anchors.forEach(
            (anchor: VectorAnchor, anchorIndex: number) => {
              Math.abs(anchor.x - current.x) <= 0.25 &&
                Math.abs(anchor.y - current.y) <= 0.25 &&
                (selectedPoint = {
                  contour: contourIndex,
                  anchor: anchorIndex,
                  part:
                    part !== "anchor" && anchor.seg.kind !== "cubic"
                      ? "anchor"
                      : part,
                });
            },
          ),
      );
    } else selectedAnchor || (selectedPoint = undefined);
    let selectedCandidate = selectedPoint;
    selectedCandidate
      // selectedCandidate 非空即说明它来自进入本块时的 value，value 必然存在。
      ? (selectedCandidate.contour !== value!.contour ||
          selectedCandidate.anchor !== value!.anchor ||
          selectedCandidate.part !== value!.part) &&
        setSelected(selectedCandidate)
      : setSelected(undefined);
  }
  let selectedPointState = selectedPoint,
    selectedAnchorState = selectedPointState
      ? path.contours[selectedPointState.contour]?.anchors[selectedPointState.anchor]
      : undefined;
  hoveredPointRef.current = selectedAnchorState
    ? {
        x: selectedAnchorState.x,
        y: selectedAnchorState.y,
      }
    : null;
  committedPathRef.current = path;
  let viewportRef: { current: { left: number; top: number } } = (0, reactForVectorPathEditor.useRef)({
      left: 0,
      top: 0,
    }),
    viewTransform: VectorPathView = (0, reactForVectorPathEditor.useMemo)(
      (): VectorPathView => ({
        scale: scale,
        toScreen: (point: Point): Point => ({
          x: (point.x - origin.x) * scale,
          y: (point.y - origin.y) * scale,
        }),
        toModel: (screenX: number, screenY: number): Point => {
          let canvasBounds: DOMRect | undefined = editorRef.current?.getBoundingClientRect();
          return {
            x:
              origin.x +
              (screenX - (canvasBounds?.left ?? 0) + viewportRef.current.left) / scale,
            y:
              origin.y +
              (screenY - (canvasBounds?.top ?? 0) + viewportRef.current.top) / scale,
          };
        },
      }),
      [scale, origin.x, origin.y],
    ),
    interactionRef: { current: object } = (0, reactForVectorPathEditor.useRef)({});
  (0, reactForVectorPathEditor.useEffect)(() => {
    let handleSelectionChange: (selection: Event) => void = (selection: Event): void => {
      // detail 是本模块用 CustomEvent 派发的交互令牌。
      (selection as CustomEvent<object>).detail !== interactionRef.current && setSelected(undefined);
    };
    (window).addEventListener(
      AppifactPenAnchorClaimKey,
      handleSelectionChange,
    );
    return () =>
      (window).removeEventListener(
        AppifactPenAnchorClaimKey,
        handleSelectionChange,
      );
  }, []);
  let editorSession = useVectorEditor({
      path: path,
      onLive: (liveSelection: VectorPath): void => {
        livePathRef.current = liveSelection;
        onLive(liveSelection);
      },
      onCommit: (committedSelection: VectorPath, committedPath: VectorPath): void => {
        livePathRef.current = committedPath;
        onCommit(committedSelection, committedPath);
      },
      tool: "select",
      selected: selectedPointState,
      onSelect: (selection: VectorPointSelection | undefined) => {
        selection &&
          (window).dispatchEvent(
            new CustomEvent(AppifactPenAnchorClaimKey, {
              detail: interactionRef.current,
            }),
          );
        setSelected(selection);
      },
      view: viewTransform,
      controls: "selected",
    }),
    { handles: pointerHandlers } = editorSession,
    gestureRef: { current: VectorPathGesture | null } = (0, reactForVectorPathEditor.useRef)(null),
    interactionHandlers: { current: { onCancel: () => void; onGesture?: (active: boolean) => void } } = (0, reactForVectorPathEditor.useRef)({
      onCancel: onCancel,
      onGesture: onGesture,
    });
  interactionHandlers.current = {
    onCancel: onCancel,
    onGesture: onGesture,
  };
  (0, reactForVectorPathEditor.useEffect)(
    (): (() => void) => (): void => gestureRef.current?.end("cancel"),
    [],
  );
  (0, reactForVectorPathEditor.useEffect)(() => {
    let activeSelection = selectedPointState;
    if (!activeSelection) return;
    let handleKeyDown = (event: KeyboardEvent): void => {
      if (event.key !== "Delete" && event.key !== "Backspace") return;
      // keydown 在文档内触发，target 是具备 tagName/isContentEditable 的节点。
      let target: VectorPathKeyTarget | null = event.target as VectorPathKeyTarget | null;
      if (
        (target &&
          (target.tagName === "INPUT" ||
            target.tagName === "TEXTAREA" ||
            target.isContentEditable)) ||
        hasBlockingEditorOverlay()
      )
        return;
      let nextSelection: VectorPath | null =
        activeSelection.part === "anchor"
          ? deleteVectorAnchorKeepingCurve(
              pathRef.current,
              activeSelection,
            )
          : pathRef.current;
      nextSelection &&
        (event.preventDefault(),
        event.stopImmediatePropagation(),
        activeSelection.part === "anchor" &&
          (gestureRef.current?.end("cancel"),
          editorSession.cancelSession(),
          setSelected(undefined),
          (livePathRef.current = nextSelection),
          onCommit(pathRef.current, nextSelection, true)));
    };
    (window).addEventListener("keydown", handleKeyDown, true);
    return () =>
      (window).removeEventListener("keydown", handleKeyDown, true);
  }, [selectedPointState?.contour, selectedPointState?.anchor, selectedPointState?.part, onCommit]);
  let callback = (pointerDownEvent: ReactPointerEvent<SVGElement>): void => {
      if (pointerDownEvent.button !== 0 || gestureRef.current) return;
      pointerDownEvent.stopPropagation();
      // document.activeElement 是元素；只在 IFRAME 分支调用 blur，该分支必然有 blur。
      let activeElement: VectorPathActiveElement | null = (document).activeElement as VectorPathActiveElement | null;
      activeElement &&
        activeElement.tagName === "IFRAME" &&
        activeElement.blur();
      focusCanvasDocument();
      pointerHandlers.onPointerDown(pointerDownEvent);
      let pointerId: number = pointerDownEvent.pointerId,
        handlePointerCancel: (pointerEvent: PointerEvent) => void = (pointerEvent: PointerEvent): void => {
          pointerEvent.pointerId === pointerId && gestureRef.current?.end("cancel");
        };
      gestureRef.current = {
        end: (endReason?: string): void => {
          gestureRef.current = null;
          (window).removeEventListener("pointerup", handlePointerCancel);
          (window).removeEventListener("pointercancel", handlePointerCancel);
          endReason === "cancel" &&
            (editorSession.cancelSession(), interactionHandlers.current.onCancel());
          interactionHandlers.current.onGesture?.(false);
        },
      };
      (window).addEventListener("pointerup", handlePointerCancel);
      (window).addEventListener("pointercancel", handlePointerCancel);
      onGesture?.(true);
    },
    handlePointerUp: (pointerEvent: ReactPointerEvent<SVGElement>) => void = (pointerEvent: ReactPointerEvent<SVGElement>): void => {
      pointerHandlers.onPointerUp(pointerEvent);
      gestureRef.current?.end("up");
    },
    handlePointerCancelEvent: (pointerEvent: ReactPointerEvent<SVGElement>) => void = (pointerEvent: ReactPointerEvent<SVGElement>): void => {
      pointerHandlers.onPointerCancel(pointerEvent);
      gestureRef.current?.end("cancel");
    },
    state = {
      onPointerDown: callback,
      onPointerMove: pointerHandlers.onPointerMove,
      onPointerUp: handlePointerUp,
      onPointerCancel: handlePointerCancelEvent,
    },
    controlPadding =
      editorSession.hitRadiusPx === TOUCH_CONTROL_PADDING_PX
        ? TOUCH_CONTROL_PADDING_PX
        : VectorPathEditorConstant,
    items: VectorPathHandleItem[] = [],
    [minX, minY, maxX, maxY] = [
      1 / 0,
      1 / 0,
      -1 / 0,
      -1 / 0,
    ];
  path.contours.forEach(
    (contour: VectorContour, contourIndex: number): void =>
      contour.anchors.forEach(
        (anchor: VectorAnchor, anchorIndex: number) => {
          let renderControl = (
            controlPoint: string,
            hoverPoint: Point,
            cursor: string,
          ): void => {
            let screenPoint: Point = viewTransform.toScreen(hoverPoint);
            [minX, minY, maxX, maxY] = [
              Math.min(minX, screenPoint.x),
              Math.min(minY, screenPoint.y),
              Math.max(maxX, screenPoint.x),
              Math.max(maxY, screenPoint.y),
            ];
            items.push({
              key: controlPoint,
              s: screenPoint,
              cursor: cursor,
            });
          };
          anchorIndex > 0 &&
            anchor.seg.kind === "cubic" &&
            (showVectorControls(
              "selected",
              contour,
              contourIndex,
              anchorIndex,
              "c",
              selectedPointState,
            ) &&
              renderControl(
                `c1${String(contourIndex)}:${String(anchorIndex)}`,
                anchor.seg.c1,
                "crosshair",
              ),
            showVectorControls(
              "selected",
              contour,
              contourIndex,
              anchorIndex,
              "c2",
              selectedPointState,
            ) &&
              renderControl(
                `c2${String(contourIndex)}:${String(anchorIndex)}`,
                anchor.seg.c2,
                "crosshair",
              ));
          renderControl(
            `a${String(contourIndex)}:${String(anchorIndex)}`,
            anchor,
            "move",
          );
        },
      ),
  );
  let canvasRect = items.length
    ? {
        left: minX - controlPadding - 2,
        top: minY - controlPadding - 2,
        w: maxX - minX + 2 * controlPadding + 4,
        h: maxY - minY + 2 * controlPadding + 4,
      }
    : {
        left: 0,
        top: 0,
        w: 1,
        h: 1,
      };
  viewportRef.current = canvasRect;
  return (
    <svg
      ref={editorRef}
      data-mega-chrome={"pen-anchors"}
      data-testid={testId}
      className={"pointer-events-none absolute select-none"}
      width={canvasRect.w}
      height={canvasRect.h}
      style={{
        ...VectorAnnotationPenEditorOverflowTouchActionConfig,
        left: canvasRect.left,
        top: canvasRect.top,
      }}
    >
      <g
        transform={`translate(${String(-canvasRect.left)} ${String(-canvasRect.top)})`}
      >
        <VectorPathControls
          path={path}
          selected={selectedPointState}
          draft={editorSession.draft}
          hover={undefined}
          view={viewTransform}
          hitRadiusPx={editorSession.hitRadiusPx}
          controls={"selected"}
        />
        {items.map(
          ({ key: key, s: s, cursor: cursor }: VectorPathHandleItem) => (
            <circle
              key={key}
              data-pen-part={key}
              cx={s.x}
              cy={s.y}
              r={controlPadding}
              fill={"transparent"}
              style={{
                pointerEvents: "auto",
                cursor: cursor,
                touchAction: "none",
              }}
              {...state}
            />
          ),
        )}
      </g>
    </svg>
  );
}
export {
  AppifactPenAnchorClaimKey,
  jsxVectorPathEditor,
  VectorPathEditor,
  VectorPathEditorConstant,
  TOUCH_CONTROL_PADDING_PX,
};
// 保留 install（spec 例外 ① 懒加载：经 load_react_jsx_runtime 取得 React 运行时命名空间，须在启动注入 React 后执行）
export function installEditorVectorPathEditor(): () => void {
  return () => {
    jsxVectorPathEditor = toModuleNamespace(
      load_react_jsx_runtime(),
      1,
    );
  };
}
