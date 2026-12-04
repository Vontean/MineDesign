/** Restored application module; prepare first, initialize in original order. */
import type { Context } from "react";
import {
  type Dynamic,
} from "../../runtime-types";
import { initializeNpm_usehooks_ts_p0, load_react, npm_useLocalStorage_QP } from "../../dependencies";
import { initializeOnce, toModuleNamespace } from "../../module-helpers";

var reactInspectorContext: Dynamic;
var inspectorPanelId: Dynamic;
var editorToolbarId: Dynamic;
var inspectorToggleId: Dynamic;
var linkPopoverAttribute: Dynamic;
var inspectorOpenStorageKey: Dynamic;
var DcEditorModeKey: Dynamic;
var DcEditorGuidesVisibleKey: Dynamic;
var defaultInspectorOpen: Dynamic;
var InspectorOpenContext: Dynamic;
export let InspectorCommentsContext: Context<{
  selected: boolean;
  setSelected(selected: boolean): void;
  adding: boolean;
  exitAdding(): void;
  artboards: readonly string[];
  editRequest: { id: string } | null;
  consumeEditRequest(request: { id: string }): void;
} | null>;
var initializeInspectorContext: Dynamic;
function getTweakSelection(
  isInspectorOpen?: Dynamic,
  hasSelection?: Dynamic,
  mode?: Dynamic,
  selection?: Dynamic,
): Dynamic {
  return isInspectorOpen && hasSelection && mode === "tweaks" ? selection : null;
}
function useInspectorOpen(): Dynamic {
  let storedOpenState: Dynamic = npm_useLocalStorage_QP(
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
function hasInspectorOpenProvider(): Dynamic {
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
export function installEditorInspectorContext(): () => void {
  return () => {
    initializeInspectorContext = initializeOnce((): Dynamic => {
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
      InspectorOpenContext = (0, reactInspectorContext.createContext)(null);
      InspectorCommentsContext = reactInspectorContext.createContext(null);
    });
  };
}
