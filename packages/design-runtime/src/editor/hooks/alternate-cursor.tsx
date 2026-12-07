/** Restored application module; prepare first, initialize in original order. */
import { load_react } from "../../dependencies";
import { DcTplAttribute } from "../html/authoring";
import { toModuleNamespace } from "../../module-helpers";

var reactHooksAlternateCursor: typeof import("react") & { default: typeof import("react") };
var HooksAlternateCursorProgressCrosshairConfig: Record<string, number>;
var HooksAlternateCursorRegistry: Record<string, HTMLStyleElement>;
var cursorOverrideStyles: Record<string, string>;
const HooksAlternateCursorCrosshairProgressValues = ["crosshair", "progress"];
const HooksAlternateCursorHandler = (element: Element): number =>
  parseInt(element?.getAttribute(DcTplAttribute) ?? "-1", 10);
const HooksAlternateCursorSubscribers = new Set([
  "stroke",
  "stroke-width",
  "@stroke",
  "@stroke-width",
]);
// 正则已保证文本是数字；缺失时与原来一样交给 parseFloat 处理。
// 调用方传入字符串长度；非字符串时与原来一样在 trim 处抛错。
// 保持原实现：运行时值形状由上方判断或调用方保证，断言不改变行为。
const HooksAlternateCursorTest = (lengthText?: string | number | null): number | null =>
  /^\d*\.?\d+(px)?$/.test(((lengthText as string | undefined) ?? "").trim()) ? parseFloat(lengthText as string) : null;
function reservedShapeRenderHook(shape?: { filePath?: string; onSent?: () => void }): null {
  return null;
}
function getAlternateCursorStyle(cursorKind: string): HTMLStyleElement {
  let styleElement: HTMLStyleElement | undefined = HooksAlternateCursorRegistry[cursorKind];
  styleElement ||
    ((styleElement = document.createElement("style")),
    styleElement.setAttribute("data-alt-cursor", cursorKind),
    (styleElement.textContent =
      cursorOverrideStyles[cursorKind]),
    (HooksAlternateCursorRegistry[cursorKind] = styleElement));
  return styleElement;
}
function refreshAlternateCursors(): void {
  for (let cursorKind of HooksAlternateCursorCrosshairProgressValues)
    HooksAlternateCursorRegistry[cursorKind]?.remove();
  for (let cursorKind of HooksAlternateCursorCrosshairProgressValues)
    HooksAlternateCursorProgressCrosshairConfig[cursorKind] > 0 &&
      document.head.appendChild(getAlternateCursorStyle(cursorKind));
}
function useAlternateCursor(cursorKind: string, isActive?: boolean): void {
  (0, reactHooksAlternateCursor.useEffect)((): (() => void) | undefined => {
    if (isActive) {
      HooksAlternateCursorProgressCrosshairConfig[cursorKind]++;
      refreshAlternateCursors();
      return (): void => {
        HooksAlternateCursorProgressCrosshairConfig[cursorKind]--;
        refreshAlternateCursors();
      };
    }
  }, [cursorKind, isActive]);
}
function useProgressCursor(isActive?: boolean): void {
  useAlternateCursor("progress", isActive);
}
export {
  getAlternateCursorStyle,
  HooksAlternateCursorCrosshairProgressValues,
  HooksAlternateCursorHandler,
  HooksAlternateCursorProgressCrosshairConfig,
  cursorOverrideStyles,
  HooksAlternateCursorRegistry,
  HooksAlternateCursorSubscribers,
  HooksAlternateCursorTest,
  reactHooksAlternateCursor,
  refreshAlternateCursors,
  reservedShapeRenderHook,
  useAlternateCursor,
  useProgressCursor,
};
export function installEditorHooksAlternateCursor(): () => void {
  return () => {
    reactHooksAlternateCursor = toModuleNamespace(
      load_react(),
      1,
    );
    HooksAlternateCursorProgressCrosshairConfig = {
      progress: 0,
      crosshair: 0,
    };
    HooksAlternateCursorRegistry = {};
    cursorOverrideStyles = {
      progress: "* { cursor: progress !important; }",
      crosshair: "* { cursor: crosshair !important; }",
    };
  };
}
