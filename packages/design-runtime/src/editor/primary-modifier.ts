/** Restored application module; prepare first, initialize in original order. */
import {
  type Dynamic,
} from "../runtime-types";
import { isDesktopMac as InspectorColorPickIsMac } from "./inspector/color-pick";

var primaryModifierKey: string;
let primaryModifierHeld = false;
const primaryModifierSubscribers = new Set();
let primaryModifierListenersInstalled = false;
var pendingPrimaryModifierState: boolean | null | undefined;
let primaryModifierAnimationFrame = 0;
function publishPrimaryModifierState(held?: Dynamic): Dynamic {
  primaryModifierHeld = held;
  pendingPrimaryModifierState = null;
  for (let value of primaryModifierSubscribers as Dynamic) value(held);
}
function installPrimaryModifierListeners() {
  if (primaryModifierListenersInstalled || typeof window === "undefined")
    return;
  primaryModifierListenersInstalled = true;
  let callback: Dynamic = (event?: Dynamic) => {
    event.key === primaryModifierKey &&
      !event.repeat &&
      publishPrimaryModifierState(event.type === "keydown");
  };
  (window).addEventListener("keydown", callback, true);
  (window).addEventListener("keyup", callback, true);
  (window).addEventListener("blur", () => {
    !(document).hasFocus() &&
      primaryModifierHeld &&
      publishPrimaryModifierState(false);
  });
}
function getPrimaryModifierHeld() {
  installPrimaryModifierListeners();
  return primaryModifierHeld;
}
function setPrimaryModifierHeld(held?: Dynamic) {
  installPrimaryModifierListeners();
  pendingPrimaryModifierState = null;
  primaryModifierHeld !== held && publishPrimaryModifierState(held);
}
function schedulePrimaryModifierHeld(held?: boolean) {
  installPrimaryModifierListeners();
  pendingPrimaryModifierState = held;
  !primaryModifierAnimationFrame &&
    (primaryModifierAnimationFrame = requestAnimationFrame(() => {
      primaryModifierAnimationFrame = 0;
      if (pendingPrimaryModifierState == null) return;
      let value = pendingPrimaryModifierState;
      pendingPrimaryModifierState = null;
      primaryModifierHeld !== value && publishPrimaryModifierState(value);
    }));
}
function subscribePrimaryModifierHeld(listener?: Dynamic) {
  installPrimaryModifierListeners();
  primaryModifierSubscribers.add(listener);
  return () => {
    primaryModifierSubscribers.delete(listener);
  };
}
export {
  getPrimaryModifierHeld,
  installPrimaryModifierListeners,
  pendingPrimaryModifierState,
  primaryModifierAnimationFrame,
  primaryModifierHeld,
  primaryModifierKey,
  primaryModifierListenersInstalled,
  primaryModifierSubscribers,
  publishPrimaryModifierState,
  schedulePrimaryModifierHeld,
  setPrimaryModifierHeld,
  subscribePrimaryModifierHeld,
};
export function installEditorPrimaryModifier(): () => void {
  return () => {
    primaryModifierKey = InspectorColorPickIsMac
      ? "Meta"
      : "Control";
    pendingPrimaryModifierState = null;
  };
}
