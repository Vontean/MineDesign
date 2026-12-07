import { uiMessage } from '@minedesign/contracts/ui-messages';
/** Restored application module; prepare first, initialize in original order. */
import {
  type Dynamic,
} from "../../runtime-types";
import { initializeCdsIndex } from "@minedesign/cds/index";
import { load_react, load_react_jsx_runtime } from "../../dependencies";
import { toModuleNamespace } from "../../module-helpers";
import { initializePlatformCdsIsland } from "../../platform/cds-island";

var reactKeyboardEditActions: typeof import("react") & { default: typeof import("react") };
var jsxKeyboardEditActions: typeof import("react/jsx-runtime") & { default: typeof import("react/jsx-runtime") };
// 标签在画布上下文菜单里与数字拼接比较，原本由动态类型掩盖；保留动态边界并记录缺陷。
var KeyboardEditActionsCutCopyPasteConfig: Record<string, { label: Dynamic; shortcut: string }>;
/** 只读取按键与 Shift 状态；DOM 与 React 键盘事件都满足。 */
interface ContextMenuKeyEvent {
  readonly key: string;
  readonly shiftKey: boolean;
}
const isContextMenuShortcut = (keyEvent?: ContextMenuKeyEvent): boolean =>
  // 调用方来自键盘事件；保持原实现，缺失时与原来一样抛错。
  keyEvent!.key === "ContextMenu" || (keyEvent!.key === "F10" && keyEvent!.shiftKey);
export {
  isContextMenuShortcut,
  jsxKeyboardEditActions,
  KeyboardEditActionsCutCopyPasteConfig,
  reactKeyboardEditActions,
};
export function installEditorKeyboardEditActions(): () => void {
  return () => {
    reactKeyboardEditActions = toModuleNamespace(
      load_react(),
      1,
    );
    initializeCdsIndex();
    initializePlatformCdsIsland();
    initializeCdsIndex();
    jsxKeyboardEditActions = toModuleNamespace(
      load_react_jsx_runtime(),
      1,
    );
    KeyboardEditActionsCutCopyPasteConfig = {
      cut: {
        get label() { return uiMessage("inspector.editActions.cut"); },
        shortcut: "cmd+x",
      },
      copy: {
        get label() { return uiMessage("inspector.editActions.copy"); },
        shortcut: "cmd+c",
      },
      paste: {
        get label() { return uiMessage("inspector.editActions.paste"); },
        shortcut: "cmd+v",
      },
      duplicate: {
        get label() { return uiMessage("inspector.editActions.duplicate"); },
        shortcut: "cmd+d",
      },
      front: {
        get label() { return uiMessage("inspector.editActions.bringToFront"); },
        shortcut: "]",
      },
      back: {
        get label() { return uiMessage("inspector.editActions.sendToBack"); },
        shortcut: "[",
      },
      group: {
        get label() { return uiMessage("inspector.editActions.group"); },
        shortcut: "cmd+g",
      },
      ungroup: {
        get label() { return uiMessage("inspector.editActions.ungroup"); },
        shortcut: "shift+cmd+g",
      },
      delete: {
        get label() { return uiMessage("inspector.editActions.delete"); },
        shortcut: "backspace",
      },
      "select-all": {
        get label() { return uiMessage("inspector.editActions.selectAll"); },
        shortcut: "cmd+a",
      },
    };
    initializeCdsIndex();
  };
}
