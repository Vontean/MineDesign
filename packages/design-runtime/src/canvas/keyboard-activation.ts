/** Restored application module; prepare first, initialize in original order. */
import type { FocusEvent, KeyboardEvent } from "react";

var spaceActivatedElements: WeakSet<EventTarget>;
function buttonKeyboardActivation<Target extends Element>(onActivate: (event: KeyboardEvent<Target>) => void): {
  onKeyDown(event: KeyboardEvent<Target>): void;
  onKeyUp(event: KeyboardEvent<Target>): void;
  onBlur(blurEvent: FocusEvent<Target>): void;
} {
  return {
    onKeyDown(event: KeyboardEvent<Target>): void {
      (event.key !== "Enter" && event.key !== " ") ||
        event.altKey ||
        event.ctrlKey ||
        event.defaultPrevented ||
        (event.preventDefault(),
        !event.repeat &&
          (event.key === "Enter"
            ? onActivate(event)
            : spaceActivatedElements.add(event.currentTarget)));
    },
    onKeyUp(event: KeyboardEvent<Target>): void {
      event.key !== " " ||
        !spaceActivatedElements.delete(event.currentTarget) ||
        event.altKey ||
        event.ctrlKey ||
        event.defaultPrevented ||
        (event.preventDefault(), onActivate(event));
    },
    onBlur(blurEvent: FocusEvent<Target>): void {
      spaceActivatedElements.delete(blurEvent.currentTarget);
    },
  };
}
export {
  buttonKeyboardActivation,
  spaceActivatedElements,
};
export function installCanvasKeyboardActivation(): () => void {
  return () => {
    spaceActivatedElements = new WeakSet();
  };
}
