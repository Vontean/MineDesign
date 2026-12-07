import { uiMessage } from '@minedesign/contracts/ui-messages';
/** Restored application module; prepare first, initialize in original order. */
import type { ComponentType, KeyboardEvent as ReactKeyboardEvent, ReactElement, ReactNode } from "react";
import { canvasShapeReact as React } from "../../canvas/shape";
import { MenuMenuAssignValue } from "@minedesign/cds/menu/menu";
import { TooltipGroup } from "@minedesign/cds/tooltip/tooltip";
import { useUiText } from "../../comments/feedback-panel";
import { ChromeToolIconsRectOvalConfig } from "./tool-icons";
import { jsxInspectorEditor } from "../inspector/editor";
import { SessionStripPopover } from "../session-strip/popover";
import { SessionTouchAndHistoryJsxValue as TextToolGlyph, frameToolGlyph as FrameToolGlyph } from "../session/touch-and-history";
import { usePhoneCanvas } from "../toolbar/layout";
import { setNoteVariant, useNoteVariant, type NoteVariant } from "../note-variant";
import { ToolbarCaret, ToolbarPrimitivesComponent } from "../toolbar/primitives";
import { designToolForShortcut, designToolIcons, designToolLabels, insertDesignTools, insertMenuIcon, isHostOnlyDesignTool, shapeDesignTools, ShapeToolGlyph } from "../tools";

type MarkupToolId = "text" | "note" | "draw";
type ShapeToolId = "rect" | "oval" | "arrow" | "line";

/** 工具按钮的图标来源：lucide 名称或自绘 glyph。 */
interface ToolButtonIconProps {
  icon?: ReactNode;
  glyph?: ReactNode;
}

/** 工具菜单项请求。 */
interface ToolMenuItemRequest {
  tool: string;
  label: ReactNode;
  shortcut?: string;
  icon?: ReactNode;
  checked?: boolean;
  onSelect?(): void;
}

interface CanvasToolSelectorProps {
  tool: string | null;
  onPick(tool: string): void;
  canvasTools?: boolean;
}

var CanvasToolSelector: ComponentType<CanvasToolSelectorProps>;
export {
  CanvasToolSelector,
};
// 保留 install（spec 例外 ③ 跨模块调用：调用其他模块的 useNoteVariant、setNoteVariant、useUiText 等；并读取 React、insertDesignTools 等）
export function installEditorChromeToolSelector(): () => void {
  return () => {
    CanvasToolSelector = (0, React.memo)(function ({
      tool: tool,
      onPick: onPick,
      canvasTools = true,
    }: CanvasToolSelectorProps): ReactElement {
      let noteVariant = useNoteVariant(),
        // 便签与设计说明共用便签工具：两者之间切换只换类型，再点当前那个才退回选择工具
        pickNoteVariant = (variant: NoteVariant): void => {
          if (tool === "note" && noteVariant !== variant) {
            setNoteVariant(variant);
            return;
          }
          setNoteVariant(variant);
          pickTool("note");
        },
        t = useUiText(),
        isPhoneCanvas: boolean = usePhoneCanvas(),
        menuTools: string[] = isPhoneCanvas
          ? insertDesignTools
          : shapeDesignTools,
        [isMenuOpen, setIsMenuOpen]: [boolean, (next: boolean) => void] = (0, React.useState)(
          false,
        ),
        [isMarkupMenuOpen, setIsMarkupMenuOpen]: [boolean, (next: boolean) => void] = (0, React.useState)(
          false,
        ),
        [activeMarkupTool, setActiveMarkupTool]: [MarkupToolId, (next: MarkupToolId) => void] = (
          0,
          React.useState
        )<MarkupToolId>("text"),
        [activeShapeTool, setActiveShapeTool]: [ShapeToolId, (next: ShapeToolId) => void] = (
          0,
          React.useState
        )<ShapeToolId>("arrow");

      // 快捷键或其他入口切换工具时，同步更新对应 Split 组的主图标
      (0, React.useEffect)(() => {
        if (tool === "text" || tool === "draw") {
          setActiveMarkupTool(tool);
        } else if (tool === "note" && noteVariant !== "spec") {
          setActiveMarkupTool("note");
        } else if (
          tool === "rect" ||
          tool === "oval" ||
          tool === "arrow" ||
          tool === "line"
        ) {
          setActiveShapeTool(tool);
        }
      }, [tool, noteVariant]);

      let pickTool = (pickedTool: string): void => {
          setIsMenuOpen(false);
          setIsMarkupMenuOpen(false);
          onPick(pickedTool);
        },
        pickMarkupTool = (picked: MarkupToolId): void => {
          setActiveMarkupTool(picked);
          setIsMarkupMenuOpen(false);
          if (picked === "note") {
            pickNoteVariant("note");
          } else {
            onPick(picked);
          }
        },
        pickShapeTool = (picked: ShapeToolId): void => {
          setActiveShapeTool(picked);
          setIsMenuOpen(false);
          onPick(picked);
        },
        frameDisabledReason: string | undefined = undefined,
        handDisabledReason: string | undefined = undefined,
        getDisabledReason = (toolName: string): string | undefined =>
          toolName === "hand"
            ? handDisabledReason
            : isHostOnlyDesignTool(toolName)
              ? frameDisabledReason
              : undefined,
        handleMenuKeyDown = (event: ReactKeyboardEvent<Element>): void => {
          if (
            (!isMenuOpen && !isMarkupMenuOpen) ||
            event.metaKey ||
            event.ctrlKey ||
            event.altKey
          )
            return;
          let shortcutTool: string | null = designToolForShortcut(
            event.key,
            event.shiftKey,
          );
          shortcutTool !== null &&
            (event.preventDefault(),
            event.stopPropagation(),
            getDisabledReason(shortcutTool) === undefined && pickTool(shortcutTool));
        },
        renderToolButton = (
          toolName: string,
          label: string,
          shortcut?: string,
          iconProps?: ToolButtonIconProps,
          disabledReason?: string,
        ): ReactElement => (
          <ToolbarPrimitivesComponent
            {...iconProps}
            iconOnly={true}
            label={label}
            shortcut={shortcut}
            tipSide={"top"}
            pressed={
              tool === toolName || (toolName === "select" && tool === "vector")
            }
            disabled={disabledReason !== undefined}
            disabledTip={disabledReason}
            data-testid={"dc-tool-" + toolName}
            onClick={(): void => pickTool(toolName)}
          />
        ),
        renderMenuItem = (request: ToolMenuItemRequest): ReactElement => {
          let disabledReason = getDisabledReason(request.tool);
          return (() => {
            const _Component = MenuMenuAssignValue.Item;
            const _props = {
              "data-testid": "dc-tool-" + request.tool,
              icon: request.icon,
              shortcut: request.shortcut,
              disabled: disabledReason !== undefined,
              disabledReason: disabledReason ?? null,
              onClick: (): void =>
                request.onSelect ? request.onSelect() : pickTool(request.tool),
              children: request.label,
            } as const;
            const _key = request.tool;
            return <_Component key={_key} {..._props} />;
          })();
        },
        markupOptions: Record<
          MarkupToolId,
          { label: string; shortcut: string; iconProps: ToolButtonIconProps }
        > = {
          text: {
            label: t.toolText,
            shortcut: "t",
            iconProps: { glyph: TextToolGlyph },
          },
          note: {
            label: t.toolNote,
            shortcut: "n",
            iconProps: { icon: "Note" },
          },
          draw: {
            label: t.toolDraw,
            shortcut: "p",
            iconProps: { icon: "Edit" },
          },
        },
        shapeOptions: Record<
          ShapeToolId,
          { label: string; shortcut: string; iconProps: ToolButtonIconProps }
        > = {
          rect: {
            label: t.shapeRect,
            shortcut: "r",
            iconProps: {
              glyph: ShapeToolGlyph(ChromeToolIconsRectOvalConfig.rect),
            },
          },
          oval: {
            label: t.shapeOval,
            shortcut: "o",
            iconProps: {
              glyph: ShapeToolGlyph(ChromeToolIconsRectOvalConfig.oval),
            },
          },
          arrow: {
            label: t.shapeArrow,
            shortcut: "shift+l",
            iconProps: { icon: "ArrowLine" },
          },
          line: {
            label: t.shapeLine,
            shortcut: "l",
            iconProps: { icon: "LineSegment" },
          },
        },
        currentMarkup = markupOptions[activeMarkupTool],
        currentShape = shapeOptions[activeShapeTool],
        isMarkupActive =
          tool === "text" ||
          tool === "draw" ||
          (tool === "note" && noteVariant !== "spec"),
        isShapeActive =
          tool === "rect" ||
          tool === "oval" ||
          tool === "arrow" ||
          tool === "line";

      return (
        <TooltipGroup>
          {renderToolButton("select", t.toolSelect, "esc", {
            icon: "Cursor",
          })}
          {isPhoneCanvas ? (
            <span className={"contents"} onKeyDownCapture={handleMenuKeyDown}>
              {/* 保持原实现：tool 为 null 时索引得 undefined、includes 得 false，与原来一样走回退。 */}
              <SessionStripPopover
                {...(designToolIcons[tool!] ?? insertMenuIcon)}
                iconOnly={true}
                caret={true}
                label={
                  designToolLabels[tool!]
                    ? t.toolTools + ": " + designToolLabels[tool!]
                    : t.toolTools
                }
                tip={t.toolsTip}
                pressed={menuTools.includes(tool!)}
                data-testid={"dc-tool-add"}
                open={isMenuOpen}
                onOpenChange={setIsMenuOpen}
              >
                <MenuMenuAssignValue.Group
                  aria-label={t.toolTools}
                  data-dc-tool-menu={""}
                >
                  {renderMenuItem({
                    tool: "hand",
                    get label() {
                      return t.toolHand;
                    },
                    shortcut: "h",
                    icon: "Hand",
                  })}
                  <MenuMenuAssignValue.Separator />
                  {renderMenuItem({
                    tool: "frame",
                    get label() {
                      return t.toolFrame;
                    },
                    shortcut: "f",
                    icon: "ArtboardFrame",
                  })}
                  {renderMenuItem({
                    tool: "design-note",
                    get label() {
                      return uiMessage("inspector.tools.designNote");
                    },
                    icon: "DesignNote",
                    checked: tool === "note" && noteVariant === "spec",
                    onSelect: () => {
                      setIsMenuOpen(false);
                      pickNoteVariant("spec");
                    },
                  })}
                  <MenuMenuAssignValue.Separator />
                  {renderMenuItem({
                    tool: "text",
                    get label() {
                      return t.toolText;
                    },
                    shortcut: "t",
                    icon: TextToolGlyph,
                  })}
                  {renderMenuItem({
                    tool: "note",
                    get label() {
                      return t.toolNote;
                    },
                    shortcut: "n",
                    icon: "Note",
                    checked: tool === "note" && noteVariant !== "spec",
                    onSelect: () => {
                      setIsMenuOpen(false);
                      pickNoteVariant("note");
                    },
                  })}
                  {renderMenuItem({
                    tool: "draw",
                    get label() {
                      return t.toolDraw;
                    },
                    shortcut: "p",
                    icon: "Edit",
                  })}
                  <MenuMenuAssignValue.Separator />
                  {renderMenuItem({
                    tool: "rect",
                    get label() {
                      return t.shapeRect;
                    },
                    shortcut: "r",
                    icon: ShapeToolGlyph(ChromeToolIconsRectOvalConfig.rect),
                  })}
                  {renderMenuItem({
                    tool: "oval",
                    get label() {
                      return t.shapeOval;
                    },
                    shortcut: "o",
                    icon: ShapeToolGlyph(ChromeToolIconsRectOvalConfig.oval),
                  })}
                  {renderMenuItem({
                    tool: "arrow",
                    get label() {
                      return t.shapeArrow;
                    },
                    shortcut: "shift+l",
                    icon: "ArrowLine",
                  })}
                  {renderMenuItem({
                    tool: "line",
                    get label() {
                      return t.shapeLine;
                    },
                    shortcut: "l",
                    icon: "LineSegment",
                  })}
                </MenuMenuAssignValue.Group>
              </SessionStripPopover>
            </span>
          ) : (
            <jsxInspectorEditor.Fragment>
              {renderToolButton(
                "hand",
                t.toolHand,
                "h",
                {
                  icon: "Hand",
                },
                handDisabledReason,
              )}
              {renderToolButton(
                "frame",
                t.toolFrame,
                "f",
                {
                  icon: "ArtboardFrame",
                },
                frameDisabledReason,
              )}
              <ToolbarPrimitivesComponent
                icon={"DesignNote"}
                iconOnly={true}
                label={uiMessage("inspector.tools.designNote")}
                tipSide={"top"}
                pressed={tool === "note" && noteVariant === "spec"}
                disabled={frameDisabledReason !== undefined}
                disabledTip={frameDisabledReason}
                data-testid={"dc-tool-design-note"}
                onClick={(): void => pickNoteVariant("spec")}
              />

              {/* 标注 Split 组：文本 / 便签 / 画笔，默认展示文本 */}
              <span
                className={"mdn-tool-split"}
                onKeyDownCapture={handleMenuKeyDown}
              >
                <ToolbarPrimitivesComponent
                  {...currentMarkup.iconProps}
                  iconOnly={true}
                  label={currentMarkup.label}
                  shortcut={currentMarkup.shortcut}
                  tipSide={"top"}
                  pressed={isMarkupActive}
                  disabled={getDisabledReason(activeMarkupTool) !== undefined}
                  disabledTip={getDisabledReason(activeMarkupTool)}
                  data-testid={"dc-tool-" + activeMarkupTool}
                  onClick={(): void => pickMarkupTool(activeMarkupTool)}
                />
                <MenuMenuAssignValue.Root
                  open={isMarkupMenuOpen}
                  onOpenChange={setIsMarkupMenuOpen}
                >
                  <MenuMenuAssignValue.Trigger
                    render={
                      <button
                        type={"button"}
                        className={"mdn-tool-split-caret"}
                        aria-label={t.toolText}
                        data-testid={"dc-tool-markup-menu"}
                        data-open={isMarkupMenuOpen ? "" : undefined}
                      >
                        <ToolbarCaret />
                      </button>
                    }
                  />
                  <MenuMenuAssignValue.Popup
                    side={"top"}
                    align={"center"}
                    sideOffset={8}
                    finalFocus={false}
                  >
                    <MenuMenuAssignValue.Group
                      aria-label={t.toolText}
                      data-dc-tool-menu={""}
                    >
                      {renderMenuItem({
                        tool: "text",
                        get label() {
                          return t.toolText;
                        },
                        shortcut: "t",
                        icon: TextToolGlyph,
                        checked: tool === "text",
                        onSelect: () => pickMarkupTool("text"),
                      })}
                      {renderMenuItem({
                        tool: "note",
                        get label() {
                          return t.toolNote;
                        },
                        shortcut: "n",
                        icon: "Note",
                        checked: tool === "note" && noteVariant !== "spec",
                        onSelect: () => pickMarkupTool("note"),
                      })}
                      {renderMenuItem({
                        tool: "draw",
                        get label() {
                          return t.toolDraw;
                        },
                        shortcut: "p",
                        icon: "Edit",
                        checked: tool === "draw",
                        onSelect: () => pickMarkupTool("draw"),
                      })}
                    </MenuMenuAssignValue.Group>
                  </MenuMenuAssignValue.Popup>
                </MenuMenuAssignValue.Root>
              </span>

              {/* 形状 Split 组：矩形 / 椭圆 / 箭头 / 线条，默认展示矩形 */}
              <span
                className={"mdn-tool-split"}
                onKeyDownCapture={handleMenuKeyDown}
              >
                <ToolbarPrimitivesComponent
                  {...currentShape.iconProps}
                  iconOnly={true}
                  label={currentShape.label}
                  shortcut={currentShape.shortcut}
                  tipSide={"top"}
                  pressed={isShapeActive}
                  disabled={getDisabledReason(activeShapeTool) !== undefined}
                  disabledTip={getDisabledReason(activeShapeTool)}
                  data-testid={"dc-tool-" + activeShapeTool}
                  onClick={(): void => pickShapeTool(activeShapeTool)}
                />
                <MenuMenuAssignValue.Root
                  open={isMenuOpen}
                  onOpenChange={setIsMenuOpen}
                >
                  <MenuMenuAssignValue.Trigger
                    render={
                      <button
                        type={"button"}
                        className={"mdn-tool-split-caret"}
                        aria-label={t.toolShapes}
                        data-testid={"dc-tool-shapes"}
                        data-open={isMenuOpen ? "" : undefined}
                      >
                        <ToolbarCaret />
                      </button>
                    }
                  />
                  <MenuMenuAssignValue.Popup
                    side={"top"}
                    align={"center"}
                    sideOffset={8}
                    finalFocus={false}
                  >
                    <MenuMenuAssignValue.Group
                      aria-label={t.shapesTip}
                      data-dc-tool-menu={""}
                    >
                      {renderMenuItem({
                        tool: "rect",
                        get label() {
                          return t.shapeRect;
                        },
                        shortcut: "r",
                        icon: ShapeToolGlyph(
                          ChromeToolIconsRectOvalConfig.rect,
                        ),
                        onSelect: () => pickShapeTool("rect"),
                      })}
                      {renderMenuItem({
                        tool: "oval",
                        get label() {
                          return t.shapeOval;
                        },
                        shortcut: "o",
                        icon: ShapeToolGlyph(
                          ChromeToolIconsRectOvalConfig.oval,
                        ),
                        onSelect: () => pickShapeTool("oval"),
                      })}
                      <MenuMenuAssignValue.Separator />
                      {renderMenuItem({
                        tool: "arrow",
                        get label() {
                          return t.shapeArrow;
                        },
                        shortcut: "shift+l",
                        icon: "ArrowLine",
                        onSelect: () => pickShapeTool("arrow"),
                      })}
                      {renderMenuItem({
                        tool: "line",
                        get label() {
                          return t.shapeLine;
                        },
                        shortcut: "l",
                        icon: "LineSegment",
                        onSelect: () => pickShapeTool("line"),
                      })}
                    </MenuMenuAssignValue.Group>
                  </MenuMenuAssignValue.Popup>
                </MenuMenuAssignValue.Root>
              </span>
            </jsxInspectorEditor.Fragment>
          )}
        </TooltipGroup>
      );
    });
  };
}
