import { uiMessage } from '@minedesign/contracts/ui-messages';
import { useUiLocale } from '../../ui-locale.ts';
/** Restored application module; prepare first, initialize in original order. */
import type * as React from "react";
import { Icon } from "@minedesign/cds/components/icon";
import { cn } from "@minedesign/cds/theme/class-names";
import { load_react_jsx_runtime } from "../../dependencies";
import { blockingOverlaySelector } from "../chrome/overlay-state";
import { editorThemeTokens } from "../chrome/theme";
import { toModuleNamespace } from "../../module-helpers";
import type { OutlineGlyphIcon, OutlineMenuEntry, OutlineMenuSourceItem } from "../../contracts/outline";

// MineDesign: user-facing copy calls the agent "the agent", not Claude.
const CanTReadThisArtboardSFileAskMessage = (): string => uiMessage("inspector.glyphs.canTReadThisArtboard");
const OutlineGlyphsTest = (source: string): boolean =>
  /<x-dc[\s/>]/i.test(source);
var jsxOutlineGlyphs: typeof import("react/jsx-runtime");
var OutlineGlyphsResolvedValue: string;
const OutlineGlyphsConstant = 72;
const layersListMaxSize = 480;
const layersListDefaultSize = 168;
const OutlineGlyphsClassNames = "-ml-1 mr-1.5 inline-flex h-4 w-4 shrink-0 items-center justify-center";
var OutlineGlyphsColorConfig: { color: string };
const OutlineGlyphsScForScIfDcImportSet = new Set([
  "sc-for",
  "sc-if",
  "dc-import",
  "x-import",
  "helmet",
]);
const outlineRowClassName = "group flex h-control select-none items-center rounded pr-1 text-footnote outline-none focus-visible:outline-hidden focus-visible:shadow-focus forced-colors:focus-visible:-outline-offset-2";
const outlineTreeRowClasses = "forced-colors:bg-[color:Highlight] forced-colors:text-[color:HighlightText] forced-colors:focus-visible:outline-[color:HighlightText] forced-colors:[&_button:focus-visible]:outline-[color:HighlightText] forced-colors:[&_input:focus-visible]:outline-[color:HighlightText] forced-colors:[&_input]:bg-[color:Canvas]";
const outlineSelectedRowForcedColorsClassName = "forced-colors:group-aria-selected:forced-color-adjust-none forced-colors:group-aria-selected:text-[color:HighlightText]!";
const selectedRowClasses = "bg-fill-ghost-selected font-medium text-primary " +
  outlineTreeRowClasses;
const outlineGhostButtonClassName = "bg-transparent text-secondary hover:bg-fill-ghost-hover";
const selectedRowSecondaryClasses = "bg-fill-ghost-selected text-secondary " + outlineTreeRowClasses;
const treeRowBaseIndent = 6;
const treeIndentPerLevel = 16;
const treeToggleColumnWidth = 20;
const OutlineGlyphsSubscribers: Set<number> = new Set();
const OutlineGlyphsNativeEvent = (event: React.MouseEvent): { x: number; y: number; keyboard: boolean } => {
  let value =
    "pointerType" in event.nativeEvent &&
    ["touch", "pen"].includes(String(event.nativeEvent.pointerType));
  if (
    (event.clientX !== 0 || event.clientY !== 0) &&
    (event.button >= 0 || value)
  )
    return {
      x: event.clientX,
      y: event.clientY,
      keyboard: false,
    };
  let bounds = event.currentTarget.getBoundingClientRect();
  return {
    x: bounds.left + treeToggleColumnWidth,
    y: bounds.bottom,
    keyboard: true,
  };
};
const OutlineGlyphsLabel = (menuItem: OutlineMenuSourceItem): OutlineMenuEntry => ({
  get label() { return menuItem.label; },
  shortcut: menuItem.hotkey,
  disabled: menuItem.disabled,
  disabledReason: menuItem.disabledReason,
  separatorBefore: menuItem.separatorBefore,
  variant: menuItem.danger === true ? "danger" : undefined,
  onSelect: menuItem.onClick,
});
function OutlineElementGlyph({ dimmed: dimmed }: { dimmed: boolean }): React.ReactElement {
  useUiLocale();
  return (
    <span
      aria-hidden={true}
      className={cn(
        OutlineGlyphsClassNames,
        dimmed ? "opacity-50" : "opacity-100",
      )}
    >
      <span
        className={cn(
          "box-border h-[9px] w-[9px] border border-dotted border-strong",
          outlineSelectedRowForcedColorsClassName,
          "forced-colors:group-aria-selected:border-[color:HighlightText]",
        )}
      />
    </span>
  );
}
function OutlineIconGlyph({
  icon: icon,
  dimmed: dimmed,
  ink: ink,
}: {
  icon: OutlineGlyphIcon;
  dimmed: boolean;
  ink?: string;
}): React.ReactElement {
  useUiLocale();
  let value = cn(
      OutlineGlyphsClassNames,
      dimmed ? "opacity-50" : "opacity-100",
    ),
    iconClassName = cn(
      ink == null && "text-disabled",
      outlineSelectedRowForcedColorsClassName,
    ),
    iconStyle =
      ink != null
        ? {
            color: ink,
          }
        : undefined;
  return (
    <span aria-hidden={true} className={value}>
      {icon.custom ? (<Icon
          customIcon={icon.custom}
          size={"xs"}
          className={iconClassName}
          style={iconStyle}
        />) : (<Icon
          name={icon.name}
          size={"xs"}
          className={iconClassName}
          style={iconStyle}
        />)}
    </span>
  );
}
export {
  CanTReadThisArtboardSFileAskMessage,
  jsxOutlineGlyphs,
  OutlineElementGlyph,
  OutlineGlyphsClassNames,
  outlineRowClassName,
  outlineSelectedRowForcedColorsClassName,
  outlineGhostButtonClassName,
  OutlineGlyphsColorConfig,
  OutlineGlyphsConstant,
  layersListMaxSize,
  layersListDefaultSize,
  treeRowBaseIndent,
  treeIndentPerLevel,
  treeToggleColumnWidth,
  OutlineGlyphsLabel,
  OutlineGlyphsNativeEvent,
  OutlineGlyphsResolvedValue,
  selectedRowClasses,
  selectedRowSecondaryClasses,
  OutlineGlyphsScForScIfDcImportSet,
  OutlineGlyphsSubscribers,
  OutlineGlyphsTest,
  OutlineIconGlyph,
  outlineTreeRowClasses,
};
// 保留 install（spec 例外 ① 懒加载：经 load_react_jsx_runtime 取得 React 运行时命名空间，须在启动注入 React 后执行；并读取 blockingOverlaySelector、editorThemeTokens）
export function installEditorOutlineGlyphs(): () => void {
  return () => {
    jsxOutlineGlyphs = toModuleNamespace(
      load_react_jsx_runtime(),
      1,
    );
    OutlineGlyphsResolvedValue =
      blockingOverlaySelector + ',[aria-hidden="true"]';
    OutlineGlyphsColorConfig = {
      color: editorThemeTokens.accent.componentText,
    };
  };
}
