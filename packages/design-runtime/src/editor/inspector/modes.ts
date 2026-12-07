/** Restored application module; prepare first, initialize in original order. */
/** 检查器模式：属性、微调、代码与只读大纲。 */
type InspectorMode = "pro" | "tweaks" | "code" | "outline";
/** 模式切换后落到面板与页签的状态。 */
interface InspectorModeState {
  mode: "pro" | "tweaks" | "code";
  sheetTab: "edit" | "outline" | null;
}
const OutlineValue = "outline";
function getInspectorMode(
  requestedMode?: string,
  layout?: string,
  sheetTab?: string,
): InspectorMode {
  return requestedMode === "tweaks"
    ? "tweaks"
    : requestedMode === "code"
      ? "code"
      : layout !== "wide" && sheetTab === "outline"
        ? "outline"
        : "pro";
}
/** 切换检查器分区后要写入的编辑模式与面板分区；未知分区为 undefined。 */
type InspectorModeChange =
  | { mode: "tweaks"; sheetTab: null }
  | { mode: "code" | "pro"; sheetTab: "edit" | "outline" };
function inspectorModeState(mode?: string): InspectorModeChange | undefined {
  switch (mode) {
    case "tweaks":
      return {
        mode: "tweaks",
        sheetTab: null,
      };
    case "code":
      return {
        mode: "code",
        sheetTab: "edit",
      };
    case "outline":
      return {
        mode: "pro",
        sheetTab: "outline",
      };
    case "pro":
      return {
        mode: "pro",
        sheetTab: "edit",
      };
  }
}
function isOutlineKeyboardFocus(element?: Element, isSuppressed?: unknown): boolean {
  return isSuppressed ||
    element?.closest(
      `[data-testid="dc-outline"], [data-menu-owner="${OutlineValue}"]`,
    ) == null
    ? false
    : element.matches(":focus-visible") &&
        !element.matches("input, textarea, [contenteditable]");
}
export {
  getInspectorMode,
  inspectorModeState,
  isOutlineKeyboardFocus,
  OutlineValue,
};
