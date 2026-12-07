import { uiMessage } from '@minedesign/contracts/ui-messages';
/** Restored application module; prepare first, initialize in original order. */
import { hasBlockingOverlay } from "../chrome/overlay-state";
import { isEditingInputTarget } from "./find";

/** 图片粘贴被拒绝时通知的接收方。 */
type ImagePasteRefusal =
  | { to: "chrome" }
  | { to: "nobody"; say: string }
  | { to: "canvas" };

const KeyboardPasteLabel = (): string => uiMessage("inspector.paste.theImageWasnTPasted");
const imagePasteFailureMessage = (): string => uiMessage("inspector.paste.theImageWasnTPasted2");
const KeyboardPasteReplace = (message: string): string =>
  message.replace(uiMessage("inspector.paste.theImage"), uiMessage("inspector.paste.theVideo"));
var KeyboardPasteJoinValue: string;
const menuAndListboxSelector = '[role="menu"], [role="menuitem"], [role="menuitemradio"], [role="menuitemcheckbox"], [role="listbox"], [role="option"]';
const menuTriggerGroupSelector = '[role="tablist"], [role="radiogroup"], [aria-haspopup="menu"], [aria-haspopup="listbox"]';
const RoleSwitchValue = '[role="switch"]';
const KeyboardPasteSubscribers = new Set([
  "ArrowUp",
  "ArrowDown",
  "ArrowLeft",
  "ArrowRight",
  "Home",
  "End",
  "Enter",
  " ",
]);
function imagePasteRefusal(
  target?: (EventTarget & Partial<HTMLElement>) | null,
  isImagePaste?: boolean,
  typedText: string = "",
  mediaKind: string = "image",
): ImagePasteRefusal {
  let targetElement: (EventTarget & Partial<HTMLElement>) | null | undefined = target,
    isTextEntry: boolean =
      targetElement != null &&
      (targetElement.tagName === "TEXTAREA" || targetElement.isContentEditable === true),
    isTypingSurface: boolean =
      isTextEntry ||
      targetElement?.closest?.("[data-note-typing-strip],[data-link-mode]") != null;
  if ((isTextEntry || targetElement?.tagName === "INPUT") && typedText.trim() !== "")
    return {
      to: "chrome",
    };
  let localizeMessage: (message: string) => string = (message: string): string =>
    mediaKind === "video" ? KeyboardPasteReplace(message) : message;
  return hasBlockingOverlay(targetElement?.ownerDocument ?? document)
    ? isImagePaste
      ? {
          to: "nobody",
          say: localizeMessage(KeyboardPasteLabel()),
        }
      : {
          to: "chrome",
        }
    : isImagePaste
      ? isTypingSurface
        ? {
            to: "nobody",
            say: localizeMessage(imagePasteFailureMessage()),
          }
        : {
            to: "canvas",
          }
      : {
          to: isEditingInputTarget(target) ? "chrome" : "canvas",
        };
}
function isControlTarget(target?: (EventTarget & Partial<HTMLElement>) | null): boolean {
  let targetElement: (EventTarget & Partial<HTMLElement>) | null | undefined = target;
  return (
    targetElement != null &&
    typeof targetElement.matches == "function" &&
    targetElement.matches(KeyboardPasteJoinValue)
  );
}
function shouldKeepLocalKeyboardEvent(event?: KeyboardEvent): boolean {
  // 调用方来自键盘事件；保持原实现，缺失时与原来一样抛错。
  if (event!.defaultPrevented) return true;
// 保持原实现：缺失时与原来一样抛错。
  let target: (EventTarget & Partial<HTMLElement>) | null = event!.target;
  return target == null ||
    typeof target.closest != "function" ||
// 保持原实现：缺失时与原来一样抛错。
    event!.metaKey ||
    event!.ctrlKey
    ? false
    : target.closest(menuAndListboxSelector) != null
      ? true
// 保持原实现：缺失时与原来一样抛错。
      : event!.shiftKey || event!.altKey
        ? false
// 保持原实现：缺失时与原来一样抛错。
        : (event!.key === "Enter" &&
              target.closest('button, [role="button"]') != null) ||
// 保持原实现：缺失时与原来一样抛错。
            ((event!.key === "Enter" || event!.key === " ") &&
              target.closest(RoleSwitchValue) != null)
          ? true
// 保持原实现：缺失时与原来一样抛错。
          : KeyboardPasteSubscribers.has(event!.key) &&
            target.closest(menuTriggerGroupSelector) != null;
}
function isCanvasEnterAction(event?: KeyboardEvent): boolean {
  // 调用方来自键盘事件；保持原实现，缺失时与原来一样抛错。
  return event!.key !== "Enter" ||
// 保持原实现：缺失时与原来一样抛错。
    event!.repeat ||
    event!.metaKey ||
    event!.ctrlKey ||
    event!.altKey ||
    !(event!.target instanceof Element)
    ? false
// 保持原实现：缺失时与原来一样抛错。
    : event!.target.matches(
        '[data-posture="sheet"] [data-testid="dc-mode-pro"][aria-selected="true"]',
      );
}
export {
  imagePasteRefusal,
  isCanvasEnterAction,
  isControlTarget,
  KeyboardPasteJoinValue,
  KeyboardPasteLabel,
  imagePasteFailureMessage,
  menuAndListboxSelector,
  menuTriggerGroupSelector,
  KeyboardPasteReplace,
  KeyboardPasteSubscribers,
  RoleSwitchValue,
  shouldKeepLocalKeyboardEvent,
};
export function installEditorKeyboardPaste(): () => void {
  return () => {
    KeyboardPasteJoinValue = [
      "button",
      "summary",
      '[role="button"]',
      '[role="checkbox"]',
      '[role="radio"]',
      '[role="switch"]',
      '[role="tab"]',
      '[role="menuitem"]',
      '[role="menuitemcheckbox"]',
      '[role="menuitemradio"]',
      '[role="option"]',
      '[role="combobox"]',
    ]
      .map((selector: string): string => selector + ':not([aria-disabled="true"])')
      .join(", ");
  };
}
