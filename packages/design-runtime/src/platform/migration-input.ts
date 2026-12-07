/** Restored application module; prepare first, initialize in original order. */
import {
  type Dynamic,
} from "../runtime-types";
import { PlatformMigrationStateAlias } from "./migration-state";

const PlatformMigrationInputTest = (key?: Dynamic): Dynamic =>
  key === "Escape" || key === "Tab" || /^F\d{1,2}$/.test(key ?? "");
const PlatformMigrationInputKeydownKeypressKeyupValues = [
  "keydown",
  "keypress",
  "keyup",
  "beforeinput",
  "paste",
  "cut",
  "copy",
  "drop",
  "dragover",
  "pointerdown",
  "mousedown",
  "touchstart",
];
let PlatformMigrationInputConstant = 0;
const PlatformMigrationInputStartsWith = (event?: Dynamic): Dynamic => {
  PlatformMigrationInputConstant !== 0 &&
    ((event.type.startsWith("key") &&
      PlatformMigrationInputTest(event.key)) ||
      (event.stopImmediatePropagation(),
      event.cancelable && event.preventDefault()));
};
var PlatformMigrationInputCurrentState: Dynamic;
const CouldnTOpenTheCurrentVersionOfMessage = "Couldn\u2019t open the current version of this canvas. Reload to try again.";
const CouldnTLoadThisCanvasReloadToMessage = "Couldn\u2019t load this canvas. Reload to try again.";
var PlatformMigrationInputAlias: Dynamic;
const PlatformMigrationInputSubscribers = new Set();
const getCanvasLoadFailure = (): Dynamic => PlatformMigrationInputAlias;
function installMigrationInputBlocker(
  targetWindow: Dynamic = typeof window === "undefined" ? undefined : window,
): Dynamic {
  for (let eventName of PlatformMigrationInputKeydownKeypressKeyupValues as Dynamic)
    targetWindow?.addEventListener(eventName, PlatformMigrationInputStartsWith, {
      capture: true,
    });
}
function clearMigrationInputBlocker(): Dynamic {
  PlatformMigrationInputConstant = 0;
  PlatformMigrationInputCurrentState?.removeAttribute("inert");
  PlatformMigrationInputCurrentState?.removeAttribute("aria-busy");
}
function isMovedToFiles(): Dynamic {
  return PlatformMigrationStateAlias;
}
function setCanvasLoadFailure(failure?: Dynamic): Dynamic {
  if (PlatformMigrationInputAlias !== failure) {
    PlatformMigrationInputAlias = failure;
    for (let listener of [...PlatformMigrationInputSubscribers] as Dynamic)
      try {
        listener();
      } catch {}
  }
}
function subscribeCanvasLoadFailure(listener?: Dynamic): Dynamic {
  PlatformMigrationInputSubscribers.add(listener);
  return (): Dynamic => {
    PlatformMigrationInputSubscribers.delete(listener);
  };
}
export {
  clearMigrationInputBlocker,
  CouldnTLoadThisCanvasReloadToMessage,
  CouldnTOpenTheCurrentVersionOfMessage,
  getCanvasLoadFailure,
  installMigrationInputBlocker,
  isMovedToFiles,
  PlatformMigrationInputAlias,
  PlatformMigrationInputConstant,
  PlatformMigrationInputCurrentState,
  PlatformMigrationInputKeydownKeypressKeyupValues,
  PlatformMigrationInputStartsWith,
  PlatformMigrationInputSubscribers,
  PlatformMigrationInputTest,
  setCanvasLoadFailure,
  subscribeCanvasLoadFailure,
};
export function installPlatformMigrationInput(): () => void {
  return () => {
    installMigrationInputBlocker();
    PlatformMigrationInputCurrentState = null;
  };
}
