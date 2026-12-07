import { reactChromeTheme as React } from "./chrome/theme";

/**
 * 便签工具放下的是普通便签还是设计说明。底部工具栏可能由画布或聚焦画板的编辑会话渲染，
 * 两处共用便签工具，所以类型放在这一处，而不是随 props 传。
 */
export type NoteVariant = "note" | "spec";

let current: NoteVariant = "note";
const listeners = new Set<() => void>();

export function getNoteVariant(): NoteVariant {
  return current;
}

export function setNoteVariant(next: NoteVariant): void {
  if (next === current) return;
  current = next;
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useNoteVariant(): NoteVariant {
  return React.useSyncExternalStore(subscribe, getNoteVariant, getNoteVariant);
}
