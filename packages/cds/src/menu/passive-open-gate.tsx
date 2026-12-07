import type {
  PassiveGateProps,
  PassiveOpenCell,
  PassivePopupProps,
  PassivePopupTransform,
} from "../contracts/ui";
import * as React from "react";
import * as jsxMenuPassiveOpenGate from "react/jsx-runtime";
import * as reactDomMenuPassiveOpenGate from "react-dom";
import { initializeHooksStableCallback } from "../hooks/stable-callback";
import { initializeMenuPopupInputSelectors, PassiveOpenGate } from "./popup";
import { initializeScrollAreaStableCallback } from "../sheets/scroll-area";

const reactMenuPassiveOpenGate = React;
const TriggerHoverValue: string = "trigger-hover";
const FocusOutValue: string = "focus-out";
const PassiveOpenCellContext: React.Context<PassiveOpenCell | null> =
  React.createContext<PassiveOpenCell | null>(null);
const PassiveOpenDisabledContext: React.Context<boolean> =
  React.createContext(false);
const MenuPassiveOpenGateTabIndexConfig: Pick<PassivePopupProps, "tabIndex"> = {
  tabIndex: undefined,
};
const MenuPassiveOpenGateRegistry: Pick<PassivePopupProps, "tabIndex"> = {};
const MenuPassiveOpenGateArrowDownArrowUpHomeSet: Set<string> = new Set([
  "ArrowDown",
  "ArrowUp",
  "Home",
  "End",
]);
const MenuPassiveOpenGateSubscribers: Set<string> = new Set([
  "Shift",
  "Control",
  "Alt",
  "Meta",
  "AltGraph",
  "CapsLock",
  "NumLock",
  "ScrollLock",
  "Fn",
  "FnLock",
  "Hyper",
  "Super",
  "Symbol",
  "SymbolLock",
]);
const MenuPassiveOpenGateHandler: (listener: () => void) => () => void =
  () => () => {};
const MenuPassiveOpenGateDefaultText: () => "off" = () => "off";
const passThroughPopupProps: PassivePopupTransform = (
  popupProps: PassivePopupProps,
): PassivePopupProps => popupProps;
/** 保留给调用方在各自初始化阶段调用。 */
function initializeMenuPassiveOpenGate(): void {
  initializeHooksStableCallback();
  initializeScrollAreaStableCallback();
  initializeMenuPopupInputSelectors();
  // 普通函数组件也是可调用对象，FunctionComponent 只额外声明了 displayName 等元数据。
  (PassiveOpenGate as React.FunctionComponent<PassiveGateProps>).displayName = "PassiveOpenGate";
}
export {
  FocusOutValue,
  initializeMenuPassiveOpenGate,
  jsxMenuPassiveOpenGate,
  MenuPassiveOpenGateArrowDownArrowUpHomeSet,
  MenuPassiveOpenGateDefaultText,
  MenuPassiveOpenGateHandler,
  passThroughPopupProps,
  MenuPassiveOpenGateRegistry,
  MenuPassiveOpenGateSubscribers,
  MenuPassiveOpenGateTabIndexConfig,
  PassiveOpenCellContext,
  PassiveOpenDisabledContext,
  reactDomMenuPassiveOpenGate,
  reactMenuPassiveOpenGate,
  TriggerHoverValue,
};
