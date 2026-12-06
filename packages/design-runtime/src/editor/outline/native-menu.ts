import { uiMessage } from '@minedesign/contracts/ui-messages';
/** Restored application module; prepare first, initialize in original order. */
import {
  type Dynamic,
} from "../../runtime-types";
import { nativeContextMenuTimeout, OutlineDcOutlineConstant, OutlineDcOutlineLongSuppressDelay, OutlineDcOutlineRemoveEventListener, OutlineDcOutlineTarget } from "./dc-outline";

import { set_nativeContextMenuTimeout } from "./dc-outline";
const OutlineNativeMenuTitle1RectOvalConfig: Dynamic = {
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
const OutlineNativeMenuLabelGlyphConfig: Dynamic = {
  get label() { return uiMessage("inspector.nativeMenu.note"); },
  glyph: "note",
};
const OutlineNativeMenuVideoLabelGlyphConfig: Dynamic = {
  get label() { return uiMessage("inspector.nativeMenu.video"); },
  glyph: "image",
};
const OutlineNativeMenuLimit: Dynamic = 26;
const OutlineNativeMenuReplace: Dynamic = (text: string): Dynamic =>
  text.trim().replace(/\s+/g, " ");
const OutlineNativeMenuSlice: Dynamic = (text: string): Dynamic => {
  let value: Dynamic = OutlineNativeMenuReplace(text);
  return value.length > OutlineNativeMenuLimit
    ? `${value.slice(0, OutlineNativeMenuLimit)}\u2026`
    : value;
};
function suppressNativeContextMenu(isLongSuppress?: Dynamic): Dynamic {
  nativeContextMenuTimeout != null &&
    clearTimeout(nativeContextMenuTimeout);
  (window as Dynamic).addEventListener(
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
