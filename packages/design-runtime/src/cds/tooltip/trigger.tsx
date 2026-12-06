import type {
  BrowserWindow,
  TooltipDelay,
  TooltipImplementation,
} from "@minedesign/cds/contracts/ui";
import * as React from "react";

const reactTooltipTrigger = React;
const reactForUseTooltipDelay = React;
const TooltipTriggerContext = React.createContext(false);
const TooltipImplementationContext =
  React.createContext<TooltipImplementation | null>(null);
const TooltipTriggerElementCache = new WeakMap<Document, Range>();

function useTooltipTrigger(): boolean {
  return React.useContext(TooltipTriggerContext);
}
function getResizeObserver(
  element?: Element | null,
): typeof ResizeObserver | undefined {
  return (
    element?.ownerDocument.defaultView as BrowserWindow | null | undefined
  )?.ResizeObserver;
}
function measureContentRect(element: Element): boolean {
  let ownerDocument = element.ownerDocument,
    entry = TooltipTriggerElementCache.get(ownerDocument);
  entry === undefined &&
    ((entry = ownerDocument.createRange()),
    TooltipTriggerElementCache.set(ownerDocument, entry));
  entry.selectNodeContents(element);
  let value = entry.getBoundingClientRect?.();
  entry.setStart(ownerDocument, 0);
  entry.collapse(true);
  if (value === undefined || value.width === 0) return false;
  let bounds = element.getBoundingClientRect();
  return value.right - bounds.right > 0.1 || bounds.left - value.left > 0.1;
}
function useTooltipDelay(): TooltipDelay {
  let value: React.RefObject<number | undefined> = React.useRef(undefined),
    cancelDelay = React.useCallback(() => {
      window.clearTimeout(value.current);
      value.current = undefined;
    }, []),
    startDelay = React.useCallback(
      (delayMs: number, onElapsed: () => void): void => {
        cancelDelay();
        value.current = window.setTimeout(onElapsed, delayMs);
      },
      [cancelDelay],
    );
  React.useEffect(() => cancelDelay, [cancelDelay]);
  return React.useMemo(
    () => ({
      start: startDelay,
      cancel: cancelDelay,
    }),
    [startDelay, cancelDelay],
  );
}
/** 调用方在自身初始化阶段调用；这里已无初始化工作。 */
function initializeTooltipTriggerPlaceholder(): void {}
/** 保留给按钮等调用方在各自初始化阶段调用；这里已无初始化工作。 */
function initializeTooltipTrigger(): void {}
export {
  getResizeObserver,
  initializeTooltipTrigger,
  initializeTooltipTriggerPlaceholder,
  measureContentRect,
  reactForUseTooltipDelay,
  reactTooltipTrigger,
  TooltipImplementationContext,
  TooltipTriggerContext,
  TooltipTriggerElementCache,
  useTooltipDelay,
  useTooltipTrigger,
};
