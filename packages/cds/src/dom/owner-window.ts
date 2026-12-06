import type * as React from "react";
export const accentColorNames: string[] = [
  "red",
  "orange",
  "yellow",
  "green",
  "aqua",
  "blue",
  "violet",
  "magenta",
];

/** 色板名单已提升为模块声明，保留空初始化供旧调用方使用。 */
export function initializeDomOwnerWindow(): void {}
export function initializeAccentColorNames(): void {}
function getOwnerWindow(element?: Element | null): Window | undefined {
  return element?.ownerDocument.defaultView ?? globalThis.window;
}
function isDetachedElement(element?: Element): boolean {
  return (
    element !== undefined &&
    (!element.isConnected || element.ownerDocument.defaultView === null)
  );
}
function getConnectedOwnerWindow(element?: Element): Window | undefined {
  if (!isDetachedElement(element)) return getOwnerWindow(element);
}
export {
  getConnectedOwnerWindow,
  getOwnerWindow,
  isDetachedElement,
};
