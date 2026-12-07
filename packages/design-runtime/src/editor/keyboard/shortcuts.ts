/** Restored application module; prepare first, initialize in original order. */
function isApplePlatform(): boolean {
  return typeof navigator === "undefined"
    ? false
    : /Mac|iPhone|iPad/i.test(navigator.platform || navigator.userAgent);
}
function keyboardShortcutLabel(
  key?: string,
  { shift: withShift = false }: { shift?: boolean } = {},
): string {
  return isApplePlatform()
    ? (withShift ? "\u21E7\u2318" : "\u2318") + key
    : "Ctrl+" + (withShift ? "Shift+" : "") + key;
}
function isDuplicateShortcut(event: KeyboardEvent): boolean {
  return (
    (event.key === "d" || event.key === "D") &&
    !event.shiftKey &&
    !event.altKey &&
    (isApplePlatform() ? event.metaKey && !event.ctrlKey : event.ctrlKey)
  );
}
export {
  isApplePlatform,
  isDuplicateShortcut,
  keyboardShortcutLabel,
};
