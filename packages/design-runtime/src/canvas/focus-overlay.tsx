/** 画板标题的键盘焦点外壳：把标题渲染成可聚焦的按钮，处理进入、逐级下钻、步进和退出画板的按键。 */
import { memo, type KeyboardEvent, type MouseEvent } from "react";
import { isCanvasReservedShortcut } from "./interaction-geometry";
import { buttonKeyboardActivation } from "./keyboard-activation";
import { joinClassNames } from "../editor/chrome/overlay-state";

/** 画板内部的键盘导航回调；有它时，Enter 进入画板、再按下钻，Escape 退出。 */
export interface ArtboardFocusKeys {
  onEnter(file: string): void;
  onDescend(file: string): void;
  onAscend(file: string): void;
  onLeave(file: string): void;
  onStep(file: string, direction: "prev" | "next" | "first" | "last"): void;
  /** 吞掉画板内不该冒泡的按键；返回 true 表示已处理 */
  holdKey(file: string): boolean;
}

export interface ArtboardFocusOverlayProps {
  file: string;
  title: string;
  /** 朗读名称 */
  name: string;
  hintId?: string;
  selected: boolean;
  /** 键盘焦点已在画板内部 */
  inside?: boolean;
  testId: string;
  inert?: boolean;
  /** 激活画板；toggle 为 true 时切换选中而不是进入 */
  onActivate(file: string, toggle: boolean): void;
  keys?: ArtboardFocusKeys;
  /** 返回 true 时，Escape 交给外层处理 */
  yieldsEscape?(): boolean;
}

export const ArtboardFocusOverlay = memo(function ArtboardFocusOverlay({
  file,
  title,
  name,
  hintId,
  selected,
  inside = false,
  testId,
  inert,
  onActivate,
  keys,
  yieldsEscape,
}: ArtboardFocusOverlayProps) {
  const activateDefault = (): void =>
    keys ? (inside ? keys.onDescend(file) : keys.onEnter(file)) : onActivate(file, false);
  const keyboardActivation = buttonKeyboardActivation((keyEvent: KeyboardEvent) => {
    (inside && keys) || onActivate(file, keyEvent.shiftKey || keyEvent.metaKey);
  });
  return (
    <span
      data-mega-title-text={true}
      role={"button"}
      tabIndex={0}
      aria-pressed={selected}
      aria-label={name}
      aria-describedby={inside ? undefined : hintId}
      data-mega-inside={inside ? "" : undefined}
      data-testid={testId}
      inert={inert ? true : undefined}
      className={joinClassNames(
        "peer min-w-16 truncate rounded-sm outline-none group-data-[proto]/hdr:@max-[7.25rem]/hdr:min-w-8 focus-visible:outline-hidden focus-visible:shadow-focus",
        inside && "focus:outline-hidden focus:shadow-focus",
      )}
      onKeyDown={(event: KeyboardEvent) => {
        if (event.defaultPrevented) return;
        if (event.key === " ") {
          inside && keys
            ? !event.altKey && !event.ctrlKey && event.preventDefault()
            : keyboardActivation.onKeyDown(event);
          return;
        }
        if (event.ctrlKey && !(inside && keys)) return;
        if (event.key === "Enter" && !event.ctrlKey) {
          if (event.altKey || (event.preventDefault(), event.repeat))
            return;
          inside && keys
            ? event.metaKey
              ? onActivate(file, true)
              : event.shiftKey
                ? keys.onAscend(file)
                : keys.onDescend(file)
            : event.shiftKey || event.metaKey
              ? onActivate(file, true)
              : activateDefault();
          return;
        }
        if (!inside || !keys) return;
        if (event.key === "Tab" && !event.metaKey && !event.ctrlKey) {
          event.preventDefault();
          keys.onStep(file, event.shiftKey ? "prev" : "next");
          return;
        }
        const hasModifierKey = event.altKey || event.metaKey || event.ctrlKey;
        if (
          !hasModifierKey &&
          (event.key === "Home" || event.key === "End") &&
          !event.shiftKey
        ) {
          event.preventDefault();
          keys.onStep(file, event.key === "Home" ? "first" : "last");
          return;
        }
        if (
          !hasModifierKey &&
          (event.key === "ArrowDown" ||
            event.key === "ArrowRight" ||
            event.key === "ArrowUp" ||
            event.key === "ArrowLeft")
        ) {
          event.preventDefault();
          keys.onStep(
            file,
            event.key === "ArrowDown" || event.key === "ArrowRight"
              ? "next"
              : "prev",
          );
          return;
        }
        if (!hasModifierKey && event.key === "Escape" && !event.shiftKey) {
          if (yieldsEscape?.()) return;
          event.preventDefault();
          event.repeat || keys.onLeave(file);
          return;
        }
        !isCanvasReservedShortcut(event) &&
          keys.holdKey(file) &&
          (event.preventDefault(), event.stopPropagation());
      }}
      onKeyUp={keyboardActivation.onKeyUp}
      onBlur={keyboardActivation.onBlur}
      onClick={(clickEvent: MouseEvent) => {
        clickEvent.detail === 0 &&
          (clickEvent.shiftKey || clickEvent.metaKey
            ? onActivate(file, true)
            : activateDefault());
      }}
    >
      {title}
    </span>
  );
});
