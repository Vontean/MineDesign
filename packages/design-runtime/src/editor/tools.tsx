import { uiMessage } from '@minedesign/contracts/ui-messages';
import { useUiLocale } from '../ui-locale.ts';
/** Restored application module; prepare first, initialize in original order. */
import type * as React from "react";
import { Icon, type CustomIconData } from "@minedesign/cds/components/icon";
import { npm_useEventListener_bc } from "../dependencies";
import { ChromeToolIconsRectOvalConfig } from "./chrome/tool-icons";
import { CanvasToolSelector } from "./chrome/tool-selector";
import { useLatestCallback } from "./hooks/latest-callback";
import { isPropertyEditorTarget } from "./keyboard/find";
import { shouldKeepLocalKeyboardEvent } from "./keyboard/paste";
import { B6b0a7Value, defaultAnnotationStrokeColor } from "./media/video-playback";
import { SessionTouchAndHistoryJsxValue, frameToolGlyph as frameHashGlyph } from "./session/touch-and-history";
import { lineDrawingHtml } from "./svg/drawing";
import { setNoteVariant } from "./note-variant";
import { TextPlaceholderLabel } from "./text/placeholder";
import { hasBlockingEditorOverlay } from "./text/typing-target";
import { toolbarDensity } from "./toolbar/layout";
import { CdsIsland } from "../platform/cds-island";

const isHostOnlyDesignTool = (tool?: string): boolean =>
  tool === "frame" || tool === "note" || tool === "hand";
const runtimeDesignTool = (tool: string): string =>
  tool === "note" || tool === "hand" ? "select" : tool;
const shapeDesignTools = ["rect", "oval", "arrow", "line"];
var insertDesignTools: string[];
var designToolLabels: Record<string, string>;
var ShapeToolGlyph: (iconName: CustomIconData) => React.ReactElement;
const shapesMenuIcon = {
  icon: "Shapes",
};
var insertMenuIcon: { icon: string };
var designToolIcons: Record<string, { icon?: string; glyph?: React.ReactNode }>;
const defaultRectangleSize = 120;
const defaultOvalSize = 96;
const defaultLineLength = 160;
const drawToolExitGracePeriodMs = 5e3;
var defaultToolTemplates: Record<string, string>;
const passiveEditorEvents = new Set([
  "select",
  "chrome",
  "directiveState",
  "zoom",
  "panZoom",
  "pointerPresence",
  "pointerAt",
  "dragState",
  "canvasPointerDown",
  "contextMenu",
]);
const clickPlacementTools = new Set(["text", "rect", "oval", "arrow", "line"]);
var defaultClickPlacementSizes: Record<string, number[]>;
function DesignToolToolbar({
  tool: tool,
  onTool: onTool,
}: {
  tool: string | null;
  onTool(tool: string): void;
}): React.ReactNode {
  useUiLocale();
  let value: Parameters<typeof CdsIsland>[0]["density"] = toolbarDensity(),
    pickTool = useLatestCallback(
      (nextTool: string): void =>
        onTool(nextTool === tool && nextTool !== "select" ? "select" : nextTool),
    );
  npm_useEventListener_bc(
    "keydown",
    (event: KeyboardEvent): void => {
      if (
        event.defaultPrevented ||
        event.repeat ||
        event.metaKey ||
        event.ctrlKey ||
        event.altKey
      )
        return;
      let eventTarget: HTMLElement | null =
        event.target instanceof HTMLElement ? event.target : null;
      if (
        eventTarget !== null &&
        (/^(INPUT|TEXTAREA|SELECT)$/.test(eventTarget.tagName) ||
          eventTarget.isContentEditable)
      )
        return;
      if (event.key === "Escape") {
        if (tool === "select" || hasBlockingEditorOverlay())
          return;
        event.preventDefault();
        onTool("select");
        return;
      }
      if (
        isPropertyEditorTarget(eventTarget) ||
        eventTarget?.closest("[data-mega-selection-strip]") != null ||
        shouldKeepLocalKeyboardEvent(event) ||
        hasBlockingEditorOverlay()
      )
        return;
      let shortcutTool: string | null = designToolForShortcut(event.key, event.shiftKey);
      shortcutTool === "note" && setNoteVariant("note");
      shortcutTool !== null && (event.preventDefault(), pickTool(shortcutTool));
    },
  );
  return (
    <CdsIsland density={value} className={"contents"}>
      <CanvasToolSelector tool={tool} onPick={pickTool} />
    </CdsIsland>
  );
}
function designToolForShortcut(key: string, shiftKey?: boolean): string | null {
  let value: string = key.toLowerCase();
  if (shiftKey) return value === "l" ? "arrow" : null;
  switch (value) {
    case "h":
      return "hand";
    case "r":
      return "rect";
    case "f":
      return "frame";
    case "n":
      return "note";
    case "o":
      return "oval";
    case "t":
      return "text";
    case "l":
      return "line";
    case "p":
      return "draw";
    default:
      return null;
  }
}
function supportsClickPlacement(tool?: string | null): boolean {
  return tool != null && clickPlacementTools.has(tool);
}
function focusProModeButton(editorRoot?: Element | null): void {
  document.hasFocus() &&
    editorRoot?.querySelector<HTMLElement>('[data-testid="dc-mode-pro"]')?.focus({
      preventScroll: true,
    });
}
export {
  clickPlacementTools,
  defaultClickPlacementSizes,
  defaultLineLength,
  defaultOvalSize,
  defaultRectangleSize,
  defaultToolTemplates,
  designToolForShortcut,
  designToolIcons,
  designToolLabels,
  DesignToolToolbar,
  drawToolExitGracePeriodMs,
  focusProModeButton,
  insertDesignTools,
  insertMenuIcon,
  isHostOnlyDesignTool,
  passiveEditorEvents,
  runtimeDesignTool,
  shapeDesignTools,
  shapesMenuIcon,
  ShapeToolGlyph,
  supportsClickPlacement,
};
export function installEditorTools(): () => void {
  return () => {
    insertDesignTools = [
      "hand",
      "text",
      "frame",
      "note",
      "draw",
      ...shapeDesignTools,
    ];
    designToolLabels = {
      get hand() { return uiMessage("inspector.tools.hand"); },
      get text() { return uiMessage("inspector.tools.text"); },
      get frame() { return uiMessage("inspector.tools.frame"); },
      get note() { return uiMessage("inspector.tools.note"); },
      get draw() { return uiMessage("inspector.tools.draw"); },
      get rect() { return uiMessage("inspector.tools.rectangle"); },
      get oval() { return uiMessage("inspector.tools.oval"); },
      get arrow() { return uiMessage("inspector.tools.arrow"); },
      get line() { return uiMessage("inspector.tools.line"); },
    };
    ShapeToolGlyph = (iconName: CustomIconData): React.ReactElement => (
      <Icon customIcon={iconName} size={"auto"} className={"shrink-0"} />
    );
    insertMenuIcon = {
      icon: "Add",
    };
    designToolIcons = {
      hand: {
        icon: "Hand",
      },
      text: {
        glyph: SessionTouchAndHistoryJsxValue,
      },
      frame: {
        glyph: frameHashGlyph,
      },
      note: {
        icon: "Note",
      },
      draw: {
        icon: "Edit",
      },
      rect: {
        glyph: (
          <Icon
            customIcon={ChromeToolIconsRectOvalConfig.rect}
            size={"auto"}
          />
        ),
      },
      oval: {
        glyph: (
          <Icon
            customIcon={ChromeToolIconsRectOvalConfig.oval}
            size={"auto"}
          />
        ),
      },
      arrow: {
        icon: "ArrowLine",
      },
      line: {
        icon: "LineSegment",
      },
    };
    defaultToolTemplates = {
      rect: `<div style="box-sizing: border-box; display: flex; flex-direction: column; width: ${defaultRectangleSize}px; height: ${defaultRectangleSize}px; background-color: ${B6b0a7Value}; border-radius: 8px"></div>`,
      frame:
        '<div style="box-sizing: border-box; display: flex; flex-direction: column; gap: 12px; padding: 16px; background-color: #ffffff; border-radius: 2px; box-shadow: 0 1px 3px rgba(0, 0, 0, 0.08)"></div>',
      grid: '<div style="box-sizing: border-box; display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; padding: 16px; background-color: #ffffff; border-radius: 2px; box-shadow: 0 1px 3px rgba(0, 0, 0, 0.08)"></div>',
      oval: `<div style="box-sizing: border-box; display: flex; flex-direction: column; align-items: center; justify-content: center; width: ${defaultOvalSize}px; height: ${defaultOvalSize}px; background-color: ${B6b0a7Value}; border-radius: 50%"></div>`,
      get text() { return `<div style="font-size: 16px; line-height: 1">${TextPlaceholderLabel()}</div>`; },
      arrow: "",
      line: lineDrawingHtml(
        defaultLineLength,
        0,
        1,
        1,
        "",
        defaultAnnotationStrokeColor,
      ),
      draw: "",
      note: "",
      interact: "",
      vector: "",
    };
    defaultClickPlacementSizes = {
      text: [0, 0],
      rect: [defaultRectangleSize, defaultRectangleSize],
      oval: [defaultOvalSize, defaultOvalSize],
      arrow: [defaultLineLength, 0],
      line: [defaultLineLength, 0],
    };
  };
}
