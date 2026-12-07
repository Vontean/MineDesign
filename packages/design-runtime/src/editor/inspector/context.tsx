/** Restored application module; prepare first, initialize in original order. */
import type { Context, Dispatch, SetStateAction } from "react";
import { initializeNpm_usehooks_ts_p0, load_react, npm_useLocalStorage_QP } from "../../dependencies";
import { initializeOnce, toModuleNamespace } from "../../module-helpers";

/** 属性面板展开状态：布尔值与本地存储 setter。 */
type InspectorOpenState = [boolean, Dispatch<SetStateAction<boolean>>];
var reactInspectorContext: typeof import("react");
var inspectorPanelId: string;
var editorToolbarId: string;
var inspectorToggleId: string;
var linkPopoverAttribute: string;
var inspectorOpenStorageKey: string;
var DcEditorModeKey: string;
var DcEditorGuidesVisibleKey: string;
var defaultInspectorOpen: boolean;
var InspectorOpenContext: Context<InspectorOpenState | null>;
export let InspectorCommentsContext: Context<{
  selected: boolean;
  setSelected(selected: boolean): void;
  adding: boolean;
  exitAdding(): void;
  artboards: readonly string[];
  editRequest: { id: string } | null;
  consumeEditRequest(request: { id: string }): void;
} | null>;
var initializeInspectorContext: () => void;
function getTweakSelection(
  isInspectorOpen: boolean | undefined,
  hasSelection: boolean | undefined,
  mode: string | null | undefined,
  selection: string | null,
): string | null {
  return isInspectorOpen && hasSelection && mode === "tweaks" ? selection : null;
}
function useInspectorOpen(): InspectorOpenState {
  let storedOpenState = npm_useLocalStorage_QP(
    inspectorOpenStorageKey,
    defaultInspectorOpen,
  );
  return (
    (0, reactInspectorContext.useContext)(InspectorOpenContext) ?? [
      storedOpenState[0],
      storedOpenState[1],
    ]
  );
}
function hasInspectorOpenProvider(): boolean {
  return (0, reactInspectorContext.useContext)(InspectorOpenContext) != null;
}
export {
  DcEditorGuidesVisibleKey,
  DcEditorModeKey,
  defaultInspectorOpen,
  editorToolbarId,
  getTweakSelection,
  hasInspectorOpenProvider,
  initializeInspectorContext,
  InspectorOpenContext,
  inspectorOpenStorageKey,
  inspectorPanelId,
  inspectorToggleId,
  linkPopoverAttribute,
  reactInspectorContext,
  useInspectorOpen,
};
// 保留 install（spec 例外 ① 懒加载：initializeOnce 包装的延迟初始化，首次使用时才执行；并调用 initializeNpm_usehooks_ts_p0、访问 window）
export function installEditorInspectorContext(): () => void {
  return () => {
    initializeInspectorContext = initializeOnce((): void => {
      "use strict";

      reactInspectorContext = toModuleNamespace(
        load_react(),
        1,
      );
      initializeNpm_usehooks_ts_p0();
      inspectorPanelId = "dc-panel-aside";
      editorToolbarId = "dc-toolbar-tools";
      inspectorToggleId = "dc-props-toggle";
      linkPopoverAttribute = "data-dc-link-popover";
      inspectorOpenStorageKey = "dc-editor-props-open-v3";
      DcEditorModeKey = "dc-editor-mode";
      DcEditorGuidesVisibleKey = "dc-editor-guides-visible";
      // 与设计稿骨架屏（>=600px 显示右侧 312px 面板）保持一致：宽视口默认展开，窄视口默认收起
      defaultInspectorOpen =
        typeof window === "undefined" ? true : window.innerWidth >= 600;
      InspectorOpenContext = (0, reactInspectorContext.createContext)<InspectorOpenState | null>(null);
      InspectorCommentsContext = reactInspectorContext.createContext<{
        selected: boolean;
        setSelected(selected: boolean): void;
        adding: boolean;
        exitAdding(): void;
        artboards: readonly string[];
        editRequest: { id: string } | null;
        consumeEditRequest(request: { id: string }): void;
      } | null>(null);
    });
  };
}
