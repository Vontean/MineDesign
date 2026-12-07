/**
 * 设计系统编辑器的快捷键读屏文案。
 * 设计系统改造前始终使用英文按键名；canvas 保持 cds 的按语言本地化文案。
 */
export const designSystemShortcutSpokenLabels: Readonly<Record<string, string>> = {
  cmd: "Command",
  command: "Command",
  meta: "Command",
  ctrl: "Control",
  control: "Control",
  alt: "Option",
  option: "Option",
  shift: "Shift",
  enter: "Enter",
  return: "Enter",
  space: "Space",
  tab: "Tab",
  delete: "Delete",
  backspace: "Delete",
  up: "Up",
  down: "Down",
  left: "Left",
  right: "Right",
};

/** 设计系统编辑器的 aria-keyshortcuts 名称，与改造前逐字一致。 */
export const designSystemShortcutAriaLabels: Readonly<Record<string, string>> = {
  ctrl: "Control",
  control: "Control",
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

export const designSystemShortcutVariants = {
  spokenLabels: designSystemShortcutSpokenLabels,
  ariaLabels: designSystemShortcutAriaLabels,
} as const;
