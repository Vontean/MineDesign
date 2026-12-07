/** Restored application module; prepare first, initialize in original order. */
import { initializeCdsIndex } from "@minedesign/cds/index";
import { load_react, load_react_jsx_runtime } from "../../dependencies";
import { ChromeResizeGripCurrentState, reactChromeResizeGrip } from "./resize-grip";
import { toModuleNamespace } from "../../module-helpers";

var reactChromePanelClose: typeof import("react") & { default: typeof import("react") };
var jsxChromePanelClose: typeof import("react/jsx-runtime") & { default: typeof import("react/jsx-runtime") };
const ChromePanelCloseClassNames = "[&_[role=radio]]:px-0 [&_[role=radio]]:min-w-[calc(var(--cds-h-control)_-_2px)]";
const compactSegmentedControlClassName = "[&_[data-cds=SegmentedControl]]:gap-0 [&_[data-cds=SegmentedControl]]:p-0 [&_[role=radio]]:px-0 [&_[role=radio]]:min-w-[var(--cds-h-control)]";
// 只判断真假：调用方传的是当前对话对象（有对象即打开）。
function usePanelClose(isOpen: unknown, isOpenNowCheck?: () => boolean) {
  let latestStateRef = (0, reactChromeResizeGrip.useRef)({
    open: isOpen,
    isOpenNow: isOpenNowCheck,
  });
  latestStateRef.current = {
    open: isOpen,
    isOpenNow: isOpenNowCheck,
  };
  let isMountedRef = (0, reactChromeResizeGrip.useRef)(false);
  (0, reactChromeResizeGrip.useEffect)(
    () => (
      (isMountedRef.current = true),
      () => {
        isMountedRef.current = false;
      }
    ),
    [],
  );
  (0, reactChromeResizeGrip.useEffect)(() => {
    if (isOpen)
      return () => {
        ChromeResizeGripCurrentState !== null &&
          requestAnimationFrame(() => {
            let { open: current, isOpenNow: latestIsOpenNowCheck } =
              latestStateRef.current;
            (latestIsOpenNowCheck ? latestIsOpenNowCheck() : isMountedRef.current && current) ||
              panelCanRestoreFocus();
          });
      };
  }, [isOpen]);
}
function panelCanRestoreFocus(): boolean {
  if (
    ChromeResizeGripCurrentState === null ||
    !document.hasFocus()
  )
    return false;
  let activeElement = document.activeElement;
  if (
    !(
      activeElement === null ||
      activeElement === document.body ||
      activeElement === document.documentElement
    )
  )
    return false;
  let focusTarget = ChromeResizeGripCurrentState();
  return focusTarget === null ||
    !focusTarget.isConnected ||
    focusTarget.closest('[inert], [aria-hidden="true"]') !== null
    ? false
    : (focusTarget.focus({
        preventScroll: true,
      }),
      document.activeElement === focusTarget);
}
export {
  ChromePanelCloseClassNames,
  compactSegmentedControlClassName,
  jsxChromePanelClose,
  panelCanRestoreFocus,
  reactChromePanelClose,
  usePanelClose,
};
// 保留 install（spec 例外 ① 懒加载：经 load_react、load_react_jsx_runtime 取得 React 运行时命名空间，须在启动注入 React 后执行；并调用 initializeCdsIndex）
export function installEditorChromePanelClose(): () => void {
  return () => {
    reactChromePanelClose = toModuleNamespace(
      load_react(),
      1,
    );
    jsxChromePanelClose = toModuleNamespace(
      load_react_jsx_runtime(),
      1,
    );
    initializeCdsIndex();
  };
}
