import { useUiLocale } from '../../ui-locale.ts';
/** Restored application module; prepare first, initialize in original order. */
import type * as React from "react";
import { initializeCdsIndex } from "@minedesign/cds/index";
import { CdsRoot } from "@minedesign/cds/theme/root";
import { ToastProvider } from "@minedesign/cds/toast/toast";
import { TooltipImplProvider } from "@minedesign/cds/tooltip/tooltip";
import { load_react, load_react_dom, load_react_jsx_runtime } from "../../dependencies";
import { toModuleNamespace } from "../../module-helpers";
import { defaultDensity } from "../../platform/document-theme";

var jsxChromeRoot: typeof import("react/jsx-runtime") & { default: typeof import("react/jsx-runtime") };
var reactChromeRoot: typeof import("react") & { default: typeof import("react") };
var reactDomChromeRoot: typeof import("react-dom") & { default: typeof import("react-dom") };
function EditorChromeRoot({ children: children }: { children?: React.ReactNode }) {
  useUiLocale();
  return (
    <CdsRoot
      density={defaultDensity}
      font={"anthropic"}
      className={"contents"}
    >
      <TooltipImplProvider>
        <ToastProvider>{children}</ToastProvider>
      </TooltipImplProvider>
    </CdsRoot>
  );
}
export {
  EditorChromeRoot,
  jsxChromeRoot,
  reactChromeRoot,
  reactDomChromeRoot,
};
// 保留 install（spec 例外 ① 懒加载：经 load_react_jsx_runtime、load_react、load_react_dom 取得 React 运行时命名空间，须在启动注入 React 后执行；并调用 initializeCdsIndex）
export function installEditorChromeRoot(): () => void {
  return () => {
    jsxChromeRoot = toModuleNamespace(
      load_react_jsx_runtime(),
      1,
    );
    reactChromeRoot = toModuleNamespace(
      load_react(),
      1,
    );
    initializeCdsIndex();
    reactDomChromeRoot = toModuleNamespace(
      load_react_dom(),
      1,
    );
    initializeCdsIndex();
  };
}
