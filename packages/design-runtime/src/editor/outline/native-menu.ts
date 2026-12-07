import { uiMessage } from '@minedesign/contracts/ui-messages';
/** Restored application module; prepare first, initialize in original order. */
import { nativeContextMenuTimeout, OutlineDcOutlineConstant, OutlineDcOutlineLongSuppressDelay, OutlineDcOutlineRemoveEventListener, OutlineDcOutlineTarget } from "./dc-outline";

import { set_nativeContextMenuTimeout } from "./dc-outline";
/** 原生菜单项：显示名与图标键。 */
interface OutlineMenuGlyph {
  label: string;
  glyph: string;
}

const OutlineNativeMenuTitle1RectOvalConfig: Record<string, OutlineMenuGlyph> = {
  title1: {
    get label() { return uiMessage("inspector.nativeMenu.title"); },
    glyph: "title",
  },
  rect: {
    get label() { return uiMessage("inspector.nativeMenu.rectangle"); },
    glyph: "rect",
  },
  oval: {
    get label() { return uiMessage("inspector.nativeMenu.oval"); },
    glyph: "oval",
  },
  line: {
    get label() { return uiMessage("inspector.nativeMenu.line"); },
    glyph: "line",
  },
  arrow: {
    get label() { return uiMessage("inspector.nativeMenu.arrow"); },
    glyph: "arrow",
  },
  pen: {
    get label() { return uiMessage("inspector.nativeMenu.drawing"); },
    glyph: "pen",
  },
  image: {
    get label() { return uiMessage("inspector.nativeMenu.image"); },
    glyph: "image",
  },
};
const OutlineNativeMenuLabelGlyphConfig: OutlineMenuGlyph = {
  get label() { return uiMessage("inspector.nativeMenu.note"); },
  glyph: "note",
};
const OutlineNativeMenuVideoLabelGlyphConfig: OutlineMenuGlyph = {
  get label() { return uiMessage("inspector.nativeMenu.video"); },
  glyph: "image",
};
const OutlineNativeMenuLimit: number = 26;
const OutlineNativeMenuReplace = (text: string): string =>
  text.trim().replace(/\s+/g, " ");
const OutlineNativeMenuSlice = (text: string): string => {
  let value = OutlineNativeMenuReplace(text);
  return value.length > OutlineNativeMenuLimit
    ? `${value.slice(0, OutlineNativeMenuLimit)}\u2026`
    : value;
};
function suppressNativeContextMenu(isLongSuppress?: boolean): void {
  nativeContextMenuTimeout != null &&
    clearTimeout(nativeContextMenuTimeout);
  window.addEventListener(
    "contextmenu",
    OutlineDcOutlineTarget,
    true,
  );
  set_nativeContextMenuTimeout(setTimeout(
    OutlineDcOutlineRemoveEventListener,
    isLongSuppress
      ? OutlineDcOutlineLongSuppressDelay
      : OutlineDcOutlineConstant,
  ));
}
export {
  OutlineNativeMenuLabelGlyphConfig,
  OutlineNativeMenuVideoLabelGlyphConfig,
  OutlineNativeMenuLimit,
  OutlineNativeMenuReplace,
  OutlineNativeMenuSlice,
  OutlineNativeMenuTitle1RectOvalConfig,
  suppressNativeContextMenu,
};
