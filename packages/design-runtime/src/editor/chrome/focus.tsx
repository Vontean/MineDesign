/** Restored application module; prepare first, initialize in original order. */
import type * as React from "react";
import { load_react, load_react_dom, load_react_jsx_runtime } from "../../dependencies";
import { reactChromeOverlayState } from "./overlay-state";
import { toModuleNamespace } from "../../module-helpers";

const editableElementSelector = 'input, select, textarea, [contenteditable="true"], [contenteditable=""], [contenteditable="plaintext-only"], [role="textbox"]';
const preventInputEnterSubmit = (event: React.KeyboardEvent<Element>): void => {
  event.key === "Enter" &&
    event.target instanceof HTMLInputElement &&
    event.preventDefault();
};
var ChromeFocusContext: React.Context<"top" | "bottom" | undefined>;
const ChromeFocusConstant = 320;
var reactChromeFocus: typeof import("react") & { default: typeof import("react") };
var reactDomChromeFocus: typeof import("react-dom") & { default: typeof import("react-dom") };
var jsxChromeFocus: typeof import("react/jsx-runtime") & { default: typeof import("react/jsx-runtime") };
/** 弹层可用的四个方向。 */
export type ChromePopoverSide = "top" | "bottom" | "left" | "right";

function choosePopoverPlacement(
  anchorElement: Element | null | undefined,
  desiredHeight: number,
  preferredSide: ChromePopoverSide = "bottom",
  minHeight: number = desiredHeight,
): { side: ChromePopoverSide; maxHeight: number | undefined } {
  if (!anchorElement)
    return {
      side: preferredSide,
      maxHeight: undefined,
    };
  let bounds = anchorElement.getBoundingClientRect(),
    spaceBelow =
      (anchorElement.ownerDocument.defaultView?.innerHeight ?? bounds.bottom) -
      bounds.bottom -
      16,
    spaceAbove = bounds.top - 16,
    [preferredSpace, otherSpace] =
      preferredSide === "top" ? [spaceAbove, spaceBelow] : [spaceBelow, spaceAbove],
    side =
      preferredSpace >= Math.min(desiredHeight, minHeight) || preferredSpace >= otherSpace
        ? preferredSide
        : preferredSide === "top"
          ? "bottom"
          : "top",
    availableSpace = side === "bottom" ? spaceBelow : spaceAbove;
  return {
    side: side,
    maxHeight: availableSpace < desiredHeight ? Math.max(availableSpace, 120) : undefined,
  };
}
function blurPopoverTextInput(): void {
  // 保持原实现：非 HTMLElement 的 activeElement 读 isContentEditable 得 undefined，按假值处理。
  let activeElement = document.activeElement as HTMLElement | null;
  if (!activeElement?.closest("[data-mc-popover], [data-mc-menu]")) return;
  (activeElement.tagName === "INPUT" ||
    activeElement.tagName === "TEXTAREA" ||
    activeElement.isContentEditable) &&
    activeElement.blur();
}
export {
  blurPopoverTextInput,
  choosePopoverPlacement,
  ChromeFocusConstant,
  ChromeFocusContext,
  editableElementSelector,
  jsxChromeFocus,
  preventInputEnterSubmit,
  reactChromeFocus,
  reactDomChromeFocus,
};
// 保留 install（spec 例外 ① 懒加载：经 load_react、load_react_dom、load_react_jsx_runtime 取得 React 运行时命名空间，须在启动注入 React 后执行；并读取 reactChromeOverlayState）
export function installEditorChromeFocus(): () => void {
  return () => {
    ChromeFocusContext = (0, reactChromeOverlayState.createContext)(
      undefined,
      // Context 的类型参数只在编译期存在；运行时值与 undefined 初值一致。
    ) as React.Context<"top" | "bottom" | undefined>;
    reactChromeFocus = toModuleNamespace(
      load_react(),
      1,
    );
    reactDomChromeFocus = toModuleNamespace(
      load_react_dom(),
      1,
    );
    jsxChromeFocus = toModuleNamespace(
      load_react_jsx_runtime(),
      1,
    );
  };
}
