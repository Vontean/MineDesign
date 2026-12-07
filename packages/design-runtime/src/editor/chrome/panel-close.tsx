/** Restored application module; prepare first, initialize in original order. */
import {
  type Dynamic,
} from "../../runtime-types";
import { initializeCdsIndex } from "@minedesign/cds/index";
import { load_react, load_react_jsx_runtime } from "../../dependencies";
import { ChromeResizeGripCurrentState, reactChromeResizeGrip } from "./resize-grip";
import { toModuleNamespace } from "../../module-helpers";

var reactChromePanelClose: Dynamic;
var jsxChromePanelClose: Dynamic;
const ChromePanelCloseClassNames = "[&_[role=radio]]:px-0 [&_[role=radio]]:min-w-[calc(var(--cds-h-control)_-_2px)]";
const compactSegmentedControlClassName = "[&_[data-cds=SegmentedControl]]:gap-0 [&_[data-cds=SegmentedControl]]:p-0 [&_[role=radio]]:px-0 [&_[role=radio]]:min-w-[var(--cds-h-control)]";
function usePanelClose(isOpen?: Dynamic, isOpenNowCheck?: Dynamic) {
  let latestStateRef: Dynamic = (0, reactChromeResizeGrip.useRef)({
    open: isOpen,
    isOpenNow: isOpenNowCheck,
  });
  latestStateRef.current = {
    open: isOpen,
    isOpenNow: isOpenNowCheck,
  };
  let isMountedRef: Dynamic = (0, reactChromeResizeGrip.useRef)(false);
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
            let { open: current, isOpenNow: latestIsOpenNowCheck }: Dynamic =
              latestStateRef.current;
            (latestIsOpenNowCheck ? latestIsOpenNowCheck() : isMountedRef.current && current) ||
              panelCanRestoreFocus();
          });
      };
  }, [isOpen]);
}
function panelCanRestoreFocus() {
  if (
    ChromeResizeGripCurrentState === null ||
    !(document).hasFocus()
  )
    return false;
  let activeElement = (document).activeElement;
  if (
    !(
      activeElement === null ||
      activeElement === (document).body ||
      activeElement === (document).documentElement
    )
  )
    return false;
  let focusTarget: Dynamic = ChromeResizeGripCurrentState();
  return focusTarget === null ||
    !focusTarget.isConnected ||
    focusTarget.closest('[inert], [aria-hidden="true"]') !== null
    ? false
    : (focusTarget.focus({
        preventScroll: true,
      }),
      (document).activeElement === focusTarget);
}
export {
  ChromePanelCloseClassNames,
  compactSegmentedControlClassName,
  jsxChromePanelClose,
  panelCanRestoreFocus,
  reactChromePanelClose,
  usePanelClose,
};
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
