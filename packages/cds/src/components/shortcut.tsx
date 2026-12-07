import { uiMessage } from '@minedesign/contracts/ui-messages';
import { useUiLocale } from "../hooks/use-ui-locale";
import type * as React from "react";
import * as reactComponentsShortcut from "react";
import * as jsxComponentsShortcut from "react/jsx-runtime";
import { cn } from "../theme/class-names";

export type ShortcutVariant = "keycap" | "text";
/** 快捷键：字符串以空格分隔多段组合键；数组每项是一段（项内也可再用空格分隔）。 */
export type ShortcutKeys = string | readonly string[];
export interface ShortcutProps extends React.ComponentPropsWithoutRef<"span"> {
  keys: ShortcutKeys;
  variant?: ShortcutVariant;
  onFill?: boolean;
  /** 覆盖屏幕阅读器朗读的按键名；默认使用按当前语言本地化的文案。 */
  spokenLabels?: Readonly<Record<string, string>>;
}
export interface ShortcutKey {
  label: string;
  spoken?: string;
}

export const ComponentsShortcutClassNames =
  "inline-flex shrink-0 items-center justify-center h-[calc(1em+6px)] rounded-[var(--cds-keycap-radius,4px)] [color:var(--cds-shortcut-cap-ink)] bg-[color:var(--cds-shortcut-cap-fill)] border border-[color:var(--cds-shortcut-cap-line)] font-inherit [font-variation-settings:inherit] [line-height:1]";
export const singleKeyWidthClassName = "w-[calc(1em+6px)] px-0";
export const multiKeyMinWidthClassName = "min-w-[calc(1em+6px)] px-[3px]";
export const ComponentsShortcutLabel =
  "font-inherit [font-variation-settings:inherit] [color:var(--cds-shortcut-cap-ink)]";
export const ComponentsShortcutKeycapTextConfig: Record<ShortcutVariant, string> = {
  keycap: "inline-flex shrink-0 items-center gap-[2px] text-caption",
  text: "inline-flex shrink-0 items-baseline gap-[0.3em] text-caption",
};
export const ThenValue = "then";
export const Value = "+";
export const ComponentsShortcutIphoneIpadPattern = /mac|iphone|ipad|ipod/i;
export const ComponentsShortcutHandler = (): (() => void) => () => {};
export const ComponentsShortcutCmdCommandMetaValues = [
  "cmd",
  "command",
  "meta",
  "ctrl",
  "control",
  "alt",
  "option",
  "shift",
];
export const ComponentsShortcutIncludes = (token: string): boolean =>
  ComponentsShortcutCmdCommandMetaValues.includes(token);
export const ComponentsShortcutCtrlControlAltValues = [
  "ctrl",
  "control",
  "alt",
  "option",
  "shift",
  "cmd",
  "command",
  "meta",
];
export const ComponentsShortcutCtrlControlAltConfig: Record<string, string> = {
  ctrl: "\u2303",
  control: "\u2303",
  alt: "\u2325",
  option: "\u2325",
  shift: "\u21E7",
  cmd: "\u2318",
  command: "\u2318",
  meta: "\u2318",
};
export const pcModifierLabels: Record<string, string> = {
  ctrl: "Ctrl",
  control: "Ctrl",
  alt: "Alt",
  option: "Alt",
  shift: "Shift",
  cmd: "Ctrl",
  command: "Ctrl",
  meta: "Ctrl",
};
export const ComponentsShortcutSpaceEnterReturnConfig: Record<string, string> = {
  space: "\u2423",
  enter: "\u23CE",
  return: "\u23CE",
  delete: "\u232B",
  backspace: "\u232B",
  escape: "Esc",
  esc: "Esc",
  tab: "\u21E5",
  up: "\u2191",
  down: "\u2193",
  left: "\u2190",
  right: "\u2192",
  pageup: "Page Up",
  pagedown: "Page Down",
  home: "Home",
  end: "End",
  insert: "Insert",
};
export const pcKeyLabels: Record<string, string> = {
  space: "Space",
  enter: "\u23CE",
  return: "\u23CE",
  delete: "Backspace",
  backspace: "Backspace",
  escape: "Esc",
  esc: "Esc",
  tab: "Tab",
  up: "\u2191",
  down: "\u2193",
  left: "\u2190",
  right: "\u2192",
  pageup: "Page Up",
  pagedown: "Page Down",
  home: "Home",
  end: "End",
  insert: "Insert",
};
export const ComponentsShortcutCmdCommandMetaConfig: Record<string, string> = {
  cmd: "Command",
  command: "Command",
  meta: "Command",
  get ctrl() { return uiMessage("canvas.shortcut.control"); },
  get control() { return uiMessage("canvas.shortcut.control"); },
  alt: "Option",
  option: "Option",
  shift: "Shift",
  enter: "Enter",
  return: "Enter",
  space: "Space",
  tab: "Tab",
  get delete() { return uiMessage("canvas.shortcut.delete"); },
  get backspace() { return uiMessage("canvas.shortcut.delete"); },
  up: "Up",
  down: "Down",
  left: "Left",
  right: "Right",
};
export const eventKeyNames: Record<string, string> = {
  get ctrl() { return uiMessage("canvas.shortcut.control"); },
  get control() { return uiMessage("canvas.shortcut.control"); },
  alt: "Alt",
  option: "Alt",
  shift: "Shift",
  enter: "Enter",
  return: "Enter",
  escape: "Escape",
  esc: "Escape",
  space: "Space",
  tab: "Tab",
  delete: "Backspace",
  backspace: "Backspace",
  up: "ArrowUp",
  down: "ArrowDown",
  left: "ArrowLeft",
  right: "ArrowRight",
  home: "Home",
  end: "End",
  pageup: "PageUp",
  pagedown: "PageDown",
  insert: "Insert",
};

export function shortcutKeycapClassName(label?: string): string {
  return `${ComponentsShortcutClassNames} ${Array.from(label ?? "").length === 1 ? singleKeyWidthClassName : multiKeyMinWidthClassName}`;
}

export function Shortcut({
  keys,
  variant = "keycap",
  onFill = false,
  spokenLabels,
  className,
  ...props
}: ShortcutProps): React.ReactElement {
  useUiLocale();
  let isAppleKeyboard = useAppleKeyboard(),
    chords = splitShortcutChords(keys).map(
      (chord) => formatShortcutChord(chord, isAppleKeyboard, spokenLabels),
    ),
    isPlainText = variant === "text" && !isAppleKeyboard;
  return (
    <span
      {...props}
      data-cds={"Shortcut"}
      data-variant={variant}
      className={cn(
        ComponentsShortcutKeycapTextConfig[variant],
        onFill && "[--cds-shortcut-cap-ink:currentColor]",
        className,
      )}
    >
      {chords.map(
        (chord, chordIndex) => (
          <reactComponentsShortcut.Fragment key={chordIndex}>
            {chordIndex > 0 && (<span
                className={"px-[2px] [color:var(--cds-shortcut-cap-ink)]"}
              >
                {ThenValue}
              </span>)}
            {chord.map(
              (
                { label, spoken }: ShortcutKey,
                keyIndex,
              ) => (
                <reactComponentsShortcut.Fragment key={keyIndex}>
                  {isPlainText && keyIndex > 0 && (<span
                      className={
                        "mx-[-0.3em] [color:var(--cds-shortcut-cap-ink)]"
                      }
                    >
                      {Value}
                    </span>)}
                  <kbd
                    className={
                      variant === "text"
                        ? ComponentsShortcutLabel
                        : shortcutKeycapClassName(label)
                    }
                  >
                    {spoken === undefined ? (label) : (isPlainText ? (spoken) : (<jsxComponentsShortcut.Fragment>
                        <span aria-hidden={"true"}>{label}</span>
                        <span className={"sr-only select-none"}>
                          {spoken}
                        </span>
                      </jsxComponentsShortcut.Fragment>))}
                  </kbd>
                </reactComponentsShortcut.Fragment>
              ),
            )}
          </reactComponentsShortcut.Fragment>
        ),
      )}
    </span>
  );
}

export function useAppleKeyboard(): boolean {
  return (0, reactComponentsShortcut.useSyncExternalStore)(
    ComponentsShortcutHandler,
    (): boolean =>
      ComponentsShortcutIphoneIpadPattern.test(navigator.userAgent),
    (): boolean => false,
  );
}

export function getOwnPropertyValue(
  table: Record<string, string>,
  key: string,
): string | undefined {
  return Object.hasOwn(table, key) ? table[key] : undefined;
}

export function getShortcutKeyLabel(key: string, isApple?: boolean): string {
  let mappedLabel = getOwnPropertyValue(
    isApple
      ? ComponentsShortcutSpaceEnterReturnConfig
      : pcKeyLabels,
    key,
  );
  return mappedLabel !== undefined
    ? mappedLabel
    : /^f\d+$/.test(key) || key.length === 1
      ? key.toUpperCase()
      : key.charAt(0).toUpperCase() + key.slice(1);
}

export function splitShortcutChords(shortcut: ShortcutKeys): string[] {
  if (typeof shortcut !== "string") return shortcut.flatMap(splitShortcutChords);
  let normalized = shortcut.trim().replace(/\s*\+\s*/g, "+");
  return normalized ? normalized.split(/\s+/) : [];
}

interface ParsedShortcutChord {
  modifiers: string[];
  keys: string[];
}

export function parseShortcutChord(chord: string, isApple?: boolean): ParsedShortcutChord {
  let tokens = chord
      .toLowerCase()
      .split("+")
      .map((token) => token.trim())
      .filter((token) => token !== ""),
    modifierTokens: string[] = [],
    keyTokens: string[] = [];
  for (let token of tokens)
    ComponentsShortcutIncludes(token)
      ? modifierTokens.push(token)
      : keyTokens.push(token);
  let modifierOrder = (token: string): number =>
    ComponentsShortcutCtrlControlAltValues.indexOf(
      !isApple &&
        (token === "cmd" || token === "command" || token === "meta")
        ? "ctrl"
        : token,
    );
  modifierTokens.sort(
    (first, second) => modifierOrder(first) - modifierOrder(second),
  );
  return {
    modifiers: modifierTokens,
    keys: keyTokens,
  };
}

export function formatShortcutChord(
  chord: string,
  isApple?: boolean,
  spokenLabels?: Readonly<Record<string, string>>,
): ShortcutKey[] {
  let { modifiers, keys } = parseShortcutChord(
      chord,
      isApple,
    ),
    modifierLabels = isApple
      ? ComponentsShortcutCtrlControlAltConfig
      : pcModifierLabels,
    toKeycap = (token: string, label: string): ShortcutKey => {
      if (/^[A-Za-z0-9 ]+$/.test(label))
        return {
          label: label,
        };
      let spoken =
        getOwnPropertyValue(spokenLabels ?? {}, token) ??
        getOwnPropertyValue(ComponentsShortcutCmdCommandMetaConfig, token);
      return spoken === undefined
        ? {
            label: label,
          }
        : {
            label: label,
            spoken: spoken,
          };
    };
  return [
    ...modifiers.map(
      (token) => toKeycap(token, modifierLabels[token] as string),
    ),
    ...keys.map(
      (token) =>
        toKeycap(token, getShortcutKeyLabel(token, isApple)),
    ),
  ];
}

export function parseSingleShortcut(
  shortcut: ShortcutKeys,
  isApple?: boolean,
  ariaLabels?: Readonly<Record<string, string>>,
): string | undefined {
  let [firstChord, ...extraChords] = splitShortcutChords(shortcut);
  if (firstChord === undefined || extraChords.length > 0) return;
  let { modifiers, keys } = parseShortcutChord(
    firstChord,
    isApple,
  );
  if (keys.length !== 1) return;
  let commandKey = isApple ? "Meta" : "Control",
    toEventKey = (token: string): string =>
      token === "cmd" || token === "command" || token === "meta"
        ? commandKey
        : (getOwnPropertyValue(ariaLabels ?? {}, token) ??
          getOwnPropertyValue(eventKeyNames, token) ??
          (/^f\d+$/.test(token)
            ? token.toUpperCase()
            : token.length === 1
              ? token
              : token.charAt(0).toUpperCase() + token.slice(1)));
  return [...modifiers, ...keys].map(toEventKey).join("+");
}

/** 快捷键标签与解析器已提升为模块声明，保留空初始化供旧调用方使用。 */
export function initializeComponentsShortcut(): void {}

export { reactComponentsShortcut, jsxComponentsShortcut };
