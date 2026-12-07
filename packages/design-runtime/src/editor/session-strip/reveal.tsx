/** Restored application module; prepare first, initialize in original order. */
import { initializeCdsIndex } from "@minedesign/cds/index";
import { load_react, load_react_jsx_runtime } from "../../dependencies";
import { toModuleNamespace } from "../../module-helpers";

const SessionStripRevealConstant = 48;
var reactSessionStripReveal: typeof import("react") & { default: typeof import("react") };
var jsxSessionStripReveal: typeof import("react/jsx-runtime") & { default: typeof import("react/jsx-runtime") };
var reactForDocumentLoadGate: typeof import("react") & { default: typeof import("react") };
var jsxForDocumentLoadGate: typeof import("react/jsx-runtime") & { default: typeof import("react/jsx-runtime") };
function getSessionStripScrollRow(element: Element): Element {
  return element.querySelector("[data-mc-row]") ?? element;
}
function revealSessionStripControl(
  strip: Element | null | undefined,
  control: Element,
): void {
  // 保持原实现：strip 缺失时与原来一样在读取时抛错。
  let scrollRow: Element = getSessionStripScrollRow(strip!),
    controlRect: DOMRect = control.getBoundingClientRect(),
    rowRect: DOMRect = scrollRow.getBoundingClientRect();
  controlRect.left < rowRect.left + SessionStripRevealConstant
    ? (scrollRow.scrollLeft -=
        rowRect.left + SessionStripRevealConstant - controlRect.left)
    : controlRect.right > rowRect.right - SessionStripRevealConstant &&
      (scrollRow.scrollLeft +=
        controlRect.right - (rowRect.right - SessionStripRevealConstant));
}
export {
  getSessionStripScrollRow,
  jsxSessionStripReveal,
  jsxForDocumentLoadGate,
  reactSessionStripReveal,
  reactForDocumentLoadGate,
  revealSessionStripControl,
  SessionStripRevealConstant,
};
// 保留 install（spec 例外 ① 懒加载：经 load_react、load_react_jsx_runtime 取得 React 运行时命名空间，须在启动注入 React 后执行；并调用 initializeCdsIndex）
export function installEditorSessionStripReveal(): () => void {
  return () => {
    reactSessionStripReveal = toModuleNamespace(
      load_react(),
      1,
    );
    initializeCdsIndex();
    jsxSessionStripReveal = toModuleNamespace(
      load_react_jsx_runtime(),
      1,
    );
    reactForDocumentLoadGate = toModuleNamespace(
      load_react(),
      1,
    );
    initializeCdsIndex();
    jsxForDocumentLoadGate = toModuleNamespace(
      load_react_jsx_runtime(),
      1,
    );
  };
}
