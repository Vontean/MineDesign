import { canvasShapeReact as React } from "../../canvas/shape";
import { modifierOnlyKeys } from "../inspector/editor";
import { isOutlineKeyboardFocus } from "../inspector/modes";
import { consumeOutlineRefocus } from "../outline/rename";
import { focusProModeButton } from "../tools";
import type { SessionSelection } from "../../contracts/canvas";
import type { OutlineCursor } from "../../contracts/outline";

/** 管理检查器标签、输入方式和图层选区变化后的焦点恢复。 */
/** 检查器面板当前的布局姿态。 */
type InspectorPosture = "wide" | "sheet";

interface InspectorFocusContext {
  posture: InspectorPosture;
  panelAside: HTMLElement | null | undefined;
}

/** 管理检查器标签、输入方式和图层选区变化后的焦点恢复。 */
export function useInspectorFocus(
  layoutPosture: InspectorPosture,
  inspectorHost: HTMLElement | null | undefined,
  isInspectorOpen: boolean,
  outlineArtboards: import("../../contracts/outline").OutlineArtboards | undefined,
  selection: SessionSelection | null,
) {
  let [inspectorSheetTab, setInspectorSheetTab]: [string, (value: string) => void] = (0,
    React.useState)("edit"),
    lastInputWasPointerRef = (0, React.useRef)(false);
  (0, React.useEffect)((): void | (() => void) => {
    if (layoutPosture === "wide") return;
    let recordPointerInput = (): void => {
        lastInputWasPointerRef.current = true;
      },
      recordKeyboardInput = (keyEvent: KeyboardEvent): void => {
        keyEvent.repeat ||
          keyEvent.key === "AltGraph" ||
          modifierOnlyKeys.has(keyEvent.key) ||
          (lastInputWasPointerRef.current = false);
      };
    document.addEventListener("pointerdown", recordPointerInput, true);
    document.addEventListener("keydown", recordKeyboardInput, true);
    return (): void => {
      document.removeEventListener(
        "pointerdown",
        recordPointerInput,
        true,
      );
      document.removeEventListener("keydown", recordKeyboardInput, true);
    };
  }, [layoutPosture]);
  let inspectorFocusContextRef = (0, React.useRef)({
    posture: layoutPosture,
    panelAside: inspectorHost,
  });
  inspectorFocusContextRef.current = {
    posture: layoutPosture,
    panelAside: inspectorHost,
  };
  let lastInspectorSelectionKeyRef = (0, React.useRef)<string | null>(null);
  (0, React.useEffect)((): void => {
    let nextSelectionKey: string | null =
        selection == null
          ? null
          : selection.name +
            ":" +
            [...selection.tids]
              .sort(
                (earlierTid: number, laterTid: number): number =>
                  earlierTid - laterTid,
              )
              .join(","),
      didSelectionChange = nextSelectionKey !== lastInspectorSelectionKeyRef.current;
    lastInspectorSelectionKeyRef.current = nextSelectionKey;
    if (selection == null || !didSelectionChange) return;
    let focusContext: InspectorFocusContext = inspectorFocusContextRef.current;
    focusContext.posture !== "wide" &&
      // isOutlineKeyboardFocus 用可选链处理 null/undefined，二者等价。
      isOutlineKeyboardFocus(
        // 保持原实现：类型声明与运行时不一致，断言不改变运行时行为。
        document.activeElement as Element | undefined,
        lastInputWasPointerRef.current,
      ) &&
      focusProModeButton(focusContext.panelAside);
    setInspectorSheetTab("edit");
  }, [selection]);
  let didCheckOutlineRefocusRef = (0, React.useRef)(false);
  (0, React.useEffect)((): void => {
    // 运行时保证：画布传进来的 outlineArtboards 带 cursor；这里按导出类型读取。
    let outlineCursor = outlineArtboards?.cursor as OutlineCursor | undefined;
    didCheckOutlineRefocusRef.current ||
      layoutPosture === "wide" ||
      inspectorHost == null ||
      !isInspectorOpen ||
      outlineCursor == null ||
      ((didCheckOutlineRefocusRef.current = true),
      consumeOutlineRefocus(outlineCursor) &&
        requestAnimationFrame((): void => {
          (document.activeElement == null ||
            document.activeElement ===
              document.body) &&
            !lastInputWasPointerRef.current &&
            focusProModeButton(inspectorHost);
        }));
  }, [outlineArtboards, layoutPosture, inspectorHost, isInspectorOpen]);
  return { inspectorSheetTab, setInspectorSheetTab, lastInspectorSelectionKeyRef };
}
