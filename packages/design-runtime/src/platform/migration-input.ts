/** Restored application module; prepare first, initialize in original order. */
import { PlatformMigrationStateAlias } from "./migration-state";

const PlatformMigrationInputTest = (key?: string) =>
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
const PlatformMigrationInputStartsWith = (
  event: Event & Partial<Pick<KeyboardEvent, "key">>,
): void => {
  PlatformMigrationInputConstant !== 0 &&
    ((event.type.startsWith("key") &&
      PlatformMigrationInputTest(event.key)) ||
      (event.stopImmediatePropagation(),
      event.cancelable && event.preventDefault()));
};
var PlatformMigrationInputCurrentState: HTMLElement | null;
const CouldnTOpenTheCurrentVersionOfMessage = "Couldn\u2019t open the current version of this canvas. Reload to try again.";
const CouldnTLoadThisCanvasReloadToMessage = "Couldn\u2019t load this canvas. Reload to try again.";
var PlatformMigrationInputAlias: string | undefined;
const PlatformMigrationInputSubscribers: Set<() => void> = new Set();
const getCanvasLoadFailure = () => PlatformMigrationInputAlias;
function installMigrationInputBlocker(
  targetWindow = typeof window === "undefined" ? undefined : window,
) {
  for (let eventName of PlatformMigrationInputKeydownKeypressKeyupValues)
    targetWindow?.addEventListener(eventName, PlatformMigrationInputStartsWith, {
      capture: true,
    });
}
function clearMigrationInputBlocker(): void {
  PlatformMigrationInputConstant = 0;
  PlatformMigrationInputCurrentState?.removeAttribute("inert");
  PlatformMigrationInputCurrentState?.removeAttribute("aria-busy");
}
function isMovedToFiles() {
  return PlatformMigrationStateAlias;
}
function setCanvasLoadFailure(failure?: string): void {
  if (PlatformMigrationInputAlias !== failure) {
    PlatformMigrationInputAlias = failure;
    for (let listener of [...PlatformMigrationInputSubscribers])
      try {
        listener();
      } catch {}
  }
}
function subscribeCanvasLoadFailure(listener: () => void): () => void {
  PlatformMigrationInputSubscribers.add(listener);
  return () => {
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
// 保留 install（spec 例外 ③ 副作用：启动时安装迁移期间的输入拦截）
export function installPlatformMigrationInput(): () => void {
  return () => {
    installMigrationInputBlocker();
    PlatformMigrationInputCurrentState = null;
  };
}
