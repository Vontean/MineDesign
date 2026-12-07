import { uiMessage } from '@minedesign/contracts/ui-messages';
/** Restored application module; prepare first, initialize in original order. */
import { blockingOverlaySelector } from "../chrome/overlay-state";
import { isApplePlatform } from "./shortcuts";

/** 键盘事件的元素目标；Document 目标在读取 tagName 等字段时与原来一样为 undefined。 */
type FindKeyboardTarget = EventTarget & Partial<Element> & {
  readonly isContentEditable?: boolean;
  readonly type?: string;
};
/** 查找框元素注册的键盘处理函数。 */
type FindOwnerHandler = (event: KeyboardEvent) => unknown;
/** 当前获得焦点的 outline 行。 */
export interface FocusedOutlineRow {
  readonly name: string;
  readonly onRow: boolean;
}

const DataPropertyRowDataTweaksSurfaceRoleSeparatorValue = '[data-property-row],[data-tweaks-surface],[role="separator"]';
const McFindAttribute = "data-mc-find";
const KeyboardFindXCVValues = ["x", "c", "v", "z", "y", "a", "d"];
const KeyboardFindElementCache: WeakMap<Element, FindOwnerHandler> = new WeakMap();
const KeyboardFindObservedElements = new WeakSet<EventTarget>();
const KeyboardFindRangeCheckboxPattern = /^(range|checkbox|radio|button|submit|reset|color|file|image)$/;
const DcKeyBrowsedAttribute = "data-dc-key-browsed";
function isPropertyEditorTarget(eventTarget?: FindKeyboardTarget | null): boolean {
  let targetElement: FindKeyboardTarget | null | undefined = eventTarget;
  return (
    targetElement != null &&
    typeof targetElement.closest == "function" &&
    targetElement.closest(DataPropertyRowDataTweaksSurfaceRoleSeparatorValue) != null
  );
}
function shortcutMatchesLetter(event: KeyboardEvent, letter: string): boolean {
  return event.key.toLowerCase() === letter
    ? true
    : event.code === "Key" + letter.toUpperCase() &&
        /^[\p{L}\p{M}]$/u.test(event.key) &&
        !/\p{Script=Latin}/u.test(event.key);
}
function registerFindOwner(
  element: Element,
  handler: FindOwnerHandler,
): () => void {
  KeyboardFindElementCache.set(element, handler);
  return (): void => {
    KeyboardFindElementCache.delete(element);
  };
}
function handleFindKeyboardEvent(event: KeyboardEvent): void {
  let target: FindKeyboardTarget | null = event.target,
    findRoot: Element | null =
      typeof target?.closest == "function"
        ? target.closest("[" + McFindAttribute + "]")
        : null;
  if (findRoot === null || target === null || event.key === "F6") return;
  let handledByOwner: boolean = false;
  try {
    handledByOwner =
      event.type === "keydown" &&
      KeyboardFindElementCache.get(findRoot)?.(event) === true;
  } catch {
    handledByOwner = false;
  }
  if (
    handledByOwner === false &&
    (target.tagName === "INPUT" ||
      (shortcutMatchesLetter(event, "s") &&
        isPlatformModifier(event, isApplePlatform())))
  )
    return;
  event.stopImmediatePropagation();
  let isPlainTyping: boolean =
      !event.ctrlKey &&
      !event.metaKey &&
      !event.altKey &&
      !/^F\d+$/.test(event.key) &&
      event.key !== "Tab" &&
      event.key !== "Enter" &&
      event.key !== " ",
    isEditShortcut: boolean =
      (event.ctrlKey || event.metaKey) &&
      !event.altKey &&
      KeyboardFindXCVValues.some(
        (letter: string): boolean => shortcutMatchesLetter(event, letter),
      );
  !handledByOwner &&
    event.type === "keydown" &&
    (isPlainTyping || isEditShortcut) &&
    event.preventDefault();
}
function handleFindClipboardEvent(event: ClipboardEvent): void {
  let target: FindKeyboardTarget | null = event.target;
  target === null ||
    typeof target.closest != "function" ||
    target.tagName === "INPUT" ||
    (target.closest("[" + McFindAttribute + "]") !== null &&
      (event.stopImmediatePropagation(), event.preventDefault()));
}
function installFindKeyboardHandlers(target: EventTarget): void {
  if (!KeyboardFindObservedElements.has(target)) {
    KeyboardFindObservedElements.add(target);
    for (let eventName of ["keydown", "keyup", "keypress"])
      // 事件名已限定为键盘事件，监听器收到的是 KeyboardEvent。
      target.addEventListener(eventName, handleFindKeyboardEvent as EventListener, true);
    for (let eventName of ["cut", "copy", "paste"])
      // 事件名已限定为剪贴板事件，监听器收到的是 ClipboardEvent。
      target.addEventListener(eventName, handleFindClipboardEvent as EventListener, true);
  }
}
function isPlatformModifier(event: KeyboardEvent, isApple: boolean): boolean {
  return (
    !event.altKey &&
    (isApple
      ? event.metaKey && !event.ctrlKey
      : event.ctrlKey && !event.metaKey)
  );
}
function isFindShortcut(
  event: KeyboardEvent,
  isApple: boolean = isApplePlatform(),
): boolean {
  return (
    isPlatformModifier(event, isApple) &&
    !event.shiftKey &&
    shortcutMatchesLetter(event, "f")
  );
}
function addNativeEventListener(
  target: EventTarget,
  eventName: string,
  listener: EventListener,
  listenerOptions?: boolean | AddEventListenerOptions,
): () => void {
  let boundListener: EventListener = listener;
  try {
    EventTarget.prototype.addEventListener.call(
      target,
      eventName,
      boundListener,
      listenerOptions,
    );
    return (): void =>
      EventTarget.prototype.removeEventListener.call(
        target,
        eventName,
        boundListener,
        listenerOptions,
      );
  } catch {
    target.addEventListener(eventName, boundListener, listenerOptions);
    return (): void => target.removeEventListener(eventName, boundListener, listenerOptions);
  }
}
function guardedNativeEventHandler(
  findController: {
    findKey(): unknown;
    isOpen(): boolean;
    step(direction: number, event: KeyboardEvent): unknown;
    ownsStepChord?(event: KeyboardEvent): unknown;
  },
  isEventAllowed: (event: KeyboardEvent) => unknown = (event: KeyboardEvent): unknown => event.isTrusted,
  isBubbleOwner: () => unknown = (): unknown => true,
): (event: KeyboardEvent) => void {
  return (event: KeyboardEvent): void => {
    try {
      let isBubbling: boolean = !isBubbleOwner();
      if (
        (event.eventPhase === 1) !== isBubbling ||
        !isEventAllowed(event) ||
        event.defaultPrevented
      )
        return;
      if (event.isComposing) {
        (isFindShortcut(event) ||
          findDirectionShortcut(event) !== undefined) &&
          event.preventDefault();
        return;
      }
      let consumeEvent: () => void = (): void => {
        event.preventDefault();
        isBubbling && event.stopImmediatePropagation();
      };
      if (isFindShortcut(event)) {
        findController.findKey() && consumeEvent();
        return;
      }
      let direction = findDirectionShortcut(event);
      if (
        direction === undefined ||
        (event.key !== "F3" && findController.ownsStepChord?.(event) === true)
      )
        return;
      if (!findController.isOpen()) {
        findController.findKey() && consumeEvent();
        return;
      }
      consumeEvent();
      findController.step(direction, event);
    } catch {
      return;
    }
  };
}
function findDirectionShortcut(
  event: KeyboardEvent,
  isApple: boolean = isApplePlatform(),
): -1 | 1 | undefined {
  if (
    event.key === "F3"
      ? !event.altKey && !event.metaKey && !event.ctrlKey
      : isPlatformModifier(event, isApple) &&
        shortcutMatchesLetter(event, "g")
  )
    return event.shiftKey ? -1 : 1;
}
function isTextEditableTarget(element: HTMLElement): boolean {
  let tagName: string = element.tagName;
  return (
    tagName === "TEXTAREA" ||
    element.isContentEditable === true ||
    (tagName === "INPUT" &&
      // tagName 已限定为 INPUT，运行时元素是输入框。
      !KeyboardFindRangeCheckboxPattern.test((element as HTMLInputElement).type))
  );
}
function blurTextOutsideFind(
  root: Document = document,
  exemptSelector?: string,
  extraBlurSelector?: string,
): void {
  // activeElement 来自文档焦点；保持原实现，非 HTMLElement 时与原来一样抛错。
  let activeElement: HTMLElement | null = root.activeElement as HTMLElement | null;
  activeElement === null ||
    activeElement.closest("[" + McFindAttribute + "]") !== null ||
    (!isTextEditableTarget(activeElement) &&
      (extraBlurSelector === undefined || activeElement.closest(extraBlurSelector) === null)) ||
    ((exemptSelector === undefined || activeElement.closest(exemptSelector) === null) &&
      activeElement.blur());
}
function isEditingInputTarget(target?: FindKeyboardTarget | null): boolean {
  let targetElement: FindKeyboardTarget | null | undefined = target;
  return targetElement == null || typeof targetElement.closest != "function"
    ? false
    // 保持原实现：非元素目标缺失 tagName 时与原来一样按 undefined 读取。
    : /^(INPUT|TEXTAREA|SELECT)$/.test(targetElement.tagName!) ||
        targetElement.isContentEditable === true ||
        targetElement.closest(
          DataPropertyRowDataTweaksSurfaceRoleSeparatorValue +
            ',[data-mega-chrome="tweaks"],[data-note-typing-strip],[data-link-mode],[' +
            McFindAttribute +
            "]," +
            blockingOverlaySelector,
        ) != null;
}
function focusedOutlineRow(
  target?: FindKeyboardTarget | null,
): FocusedOutlineRow | null {
  let targetElement: FindKeyboardTarget | null | undefined = target;
  if (targetElement == null || typeof targetElement.closest != "function") return null;
  let ancestor: Element | null = targetElement.closest('[role="treeitem"]');
  return ancestor == null ||
    ancestor.getAttribute("aria-selected") === "true" ||
    ancestor.closest("[" + DcKeyBrowsedAttribute + "]") == null
    ? null
    : {
        name: ancestor.getAttribute("aria-label") || uiMessage("inspector.find.thisRow"),
        onRow: ancestor === targetElement,
      };
}
export {
  addNativeEventListener,
  blurTextOutsideFind,
  DataPropertyRowDataTweaksSurfaceRoleSeparatorValue,
  DcKeyBrowsedAttribute,
  findDirectionShortcut,
  focusedOutlineRow,
  guardedNativeEventHandler,
  handleFindClipboardEvent,
  handleFindKeyboardEvent,
  installFindKeyboardHandlers,
  isEditingInputTarget,
  isFindShortcut,
  isPlatformModifier,
  isPropertyEditorTarget,
  isTextEditableTarget,
  KeyboardFindElementCache,
  KeyboardFindObservedElements,
  KeyboardFindRangeCheckboxPattern,
  KeyboardFindXCVValues,
  McFindAttribute,
  registerFindOwner,
  shortcutMatchesLetter,
};
// 保留 install（spec 例外 ④ 宿主 API：访问宿主 API window）
export function installEditorKeyboardFind(): () => void {
  return () => {
    typeof window !== "undefined" && installFindKeyboardHandlers(window);
  };
}
