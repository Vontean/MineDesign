import type { BackgroundEditorState } from "../editor/properties/background-editor";
import { useUiLocale } from '../ui-locale.ts';
import { uiMessage } from '@minedesign/contracts/ui-messages';
/** 选中画板元素时显示的快捷操作条（文字、颜色、边框、图片与评论）。 */
import { designSystemTypographyOptions, hasDesignSystems, useDesignSystems } from "../design-system/store";
import { colorTokenGroupLabels } from "../design-system/type-declarations";
import { textContrastContext } from "../editor/accessibility/announcements";
import { sanitizeEditableLink } from "../editor/attribute-validation";
import { ColorContrastCopyInTheseArtboardsLabel as inTheseArtboardsLabel, InThisArtboardMessage } from "../editor/color/contrast-copy";
import { parseHsvaColor } from "../editor/color/picker-primitives";
import { InspectorComputedDataPattern } from "../editor/inspector/computed-data";
import { hasTextBackgroundClip, InspectorPropertySchemaItems } from "../editor/inspector/property-schema";
import { isTransparentColor } from "../editor/inspector/style-metadata";
import { keyboardShortcutLabel } from "../editor/keyboard/shortcuts";
import { VideoPlayControl } from "../editor/media/playback-controls";
import { useBackgroundEditor } from "../editor/properties/background-editor";
import { mergeDesignSystemSwatches } from "../editor/properties/color-swatches";
import { fontFamilyPickerOptions, normalizedFontFamilyOption } from "../editor/properties/font-family-row";
import { SessionActionsPopover, SessionTypographyPopup } from "../editor/session-strip/popups";
import type { SessionActionsPopoverProps } from "../contracts/session-strip-popups";
import type { SessionTypographyPopupProps } from "../contracts/session-strip-popups";
import { SessionStripButton, SessionStripDivider, SessionStripGroup } from "../editor/session-strip/session-strip";
import { TextSessionStrip } from "../editor/session-strip/text";
import { listKindToTag } from "../editor/text/list-state";
import { normalizeHexColor } from "../editor/typography/census";
import { ensureWebFonts, TypographyFontCatalogMapValue } from "../fonts/font-catalog";
import { displayFontFamily } from "../editor/typography/font-family";
import { getAvailableFontVariants, resolveFontVariants } from "../editor/typography/font-variants";
import { resolvedTypographyMetrics } from "../editor/typography/metrics";
import { typographyCensusOptions, typographySessionModel, type TypographySessionModel, type TypographySessionOption } from "../editor/typography/session-model";
import { sanitizeCssBackground } from "../platform/css-sanitization";
import { CssBorderQuickPanel, ImageQuickPanel, LineStrokeQuickPanel, matchingDesignSwatchName, quickPanelStyleIo, SvgPaintQuickPanel, valueForDesignSwatch, type QuickPanelStyleIo, type QuickPanelSwatch } from "./quick-panel-bindings";
import * as react_Gw from "react";
import * as jsx_Ki from "react/jsx-runtime";

interface TypographyOption {
  value: unknown;
  text: string;
  labelStyle?: Record<string, string>;
  hint?: string;
  title?: string;
  group?: unknown;
  subgroup?: unknown;
}

interface TypographyModel {
  value: unknown;
  chipText: unknown;
  options: TypographyOption[];
  editsFor(value: unknown): Array<[string, string | undefined]>;
}

/** 文字编辑状态里快捷条读取的格式。 */
export interface SelectionTextFormats {
  bold: boolean;
  italic: boolean;
  underline: boolean;
  link: boolean;
  ol?: boolean;
  ul?: boolean;
}

/** 当前正在编辑的文字。 */
export interface SelectionTextEdit {
  formats: SelectionTextFormats | null;
}

/** 跨画板选区与批量操作。 */
export interface CrossFileSelection {
  elements: number;
  artboards: number;
  objects: number;
  onDuplicate(): void;
  onDelete(): void;
}

/** 选中元素的渲染快照，快捷条据此显示当前颜色与字体。 */
export interface SelectionQuickActionSeed {
  epoch?: number;
  more?: Record<string, string | undefined>;
  background?: string | null;
  stroke?: string | null;
  color?: string | null;
  colors?: string[];
  artboardColors?: string[];
  definedVars?: Set<string>;
  fontSize?: string | null;
  fontSizes?: (string | null)[];
  fontFamily?: string | null;
  sizes?: string[];
  sizeRoles?: unknown;
  sizeFamilies?: unknown;
  fonts?: string[];
  webfonts?: string[];
  faces?: unknown[];
  list?: string;
  href?: string | null;
  imageSrc?: string | null;
  onFacesOpen?(): void;
  rendered?: {
    background?: string | null;
    stroke?: string | null;
    color?: string | null;
    box?: Record<string, string | undefined>;
    textClip?: boolean;
    fontSizePx?: string;
    fontWeight?: string | number;
    fontStyle?: string;
    textDecoration?: string;
    textAlign?: string;
    fontFamily?: string;
    lineHeight?: string;
    ground?: { behind?: string; [key: string]: unknown };
  };
}

export interface SelectionQuickActionsProps {
  /** 快捷条锚点，由定位包装组件使用。 */
  at?: unknown;
  text: number;
  shape: number;
  box?: number;
  image?: number;
  other?: number;
  line: number;
  primaryTag?: string;
  part?: string;
  seed?: SelectionQuickActionSeed | null;
  crossFile?: CrossFileSelection | null;
  sidebarVisible: boolean;
  onOpenProps(): void;
  onEditText?: (() => void) | null;
  onApply(edits: Array<[string, string | null]>, options: { live?: boolean }): Promise<boolean>;
  contrastRef?: { current: { check: unknown; resolve(cssColor: string): string } | undefined };
  onGesture(action: "start" | "end"): void;
  textEdit?: SelectionTextEdit | null;
  onFormat(verb: string): void;
  onComment?(anchor: Element): void;
  onReplaceImage?(): void;
  onCrop?(): void;
  cropping?: boolean;
  cropReason?: string;
  onReplaceVideo?(): void;
  findVideo?: () => Element | null;
  onElementLink?(href: string | null): void;
  coarse?: boolean;
  compact?: boolean;
}

const emptySelectionPropertyItems: unknown[] = [];
const defaultQuickActionInk = "#141413";
const literalQuickActionColorPattern = /^(?:#(?:[0-9a-fA-F]{3,4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})|rgba?\(\s*[\d.]+[\s,]+[\d.]+[\s,]+[\d.]+(?:[\s,/]+[\d.]+)?\s*\))$/;
const textAlignmentValues: Record<string, string> = {
  left: "start",
  start: "start",
  center: "center",
  right: "end",
  end: "end",
  justify: "justify",
};
/** 读取数字或数字文本；无效值返回 undefined。 */
const parseQuickActionNumber = (rawValue?: string | number | null): number | undefined => {
  if (rawValue == null) return;
  let parsedNumber = parseFloat(String(rawValue));
  return Number.isFinite(parsedNumber) ? parsedNumber : undefined;
};

/** 属性按钮在侧栏可见、跨文件选区时的状态。 */
function propertySidebarActionState(
  sidebarVisible: boolean,
  crossFile?: boolean,
): "hidden" | "disabled-with-reason" | "enabled" {
  return sidebarVisible
    ? "hidden"
    : crossFile
      ? "disabled-with-reason"
      : "enabled";
}
/** 当前选区是否需要显示快捷操作条。 */
function hasSelectionQuickActions(selection: {
  textEdit?: { formats: unknown } | null;
  crossFile?: unknown;
  text: number;
  shape: number;
  line: number;
  box?: number;
  image?: number;
  other?: number;
  editDoor?: unknown;
  commentDoor?: unknown;
  sidebarVisible: boolean;
}): boolean {
  return selection.textEdit?.formats ||
    selection.crossFile ||
    selection.text > 0 ||
    selection.shape > 0 ||
    selection.line > 0 ||
    (selection.box ?? 0) > 0 ||
    (selection.image ?? 0) > 0 ||
    (selection.other ?? 0) > 0 ||
    selection.editDoor ||
    selection.commentDoor
    ? true
    : propertySidebarActionState(
        selection.sidebarVisible,
        !!selection.crossFile,
      ) !== "hidden";
}
/** 根据显式颜色、继承颜色与兜底色给出画笔与取色器种子。 */
function quickActionPaintAndSeed(
  explicitColor?: string | null,
  inheritedColor?: string | null,
  seed?: string,
): { paint: string | undefined; seed: string | undefined } {
  let trimmedColor = explicitColor?.trim() ?? null,
    literalColor =
      trimmedColor != null && literalQuickActionColorPattern.test(trimmedColor)
        ? trimmedColor
        : null,
    effectiveColor = literalColor ?? inheritedColor;
  return effectiveColor == null
    ? {
        paint: undefined,
        seed: seed,
      }
    : parseHsvaColor(effectiveColor).a === 0
      ? {
          paint: undefined,
          seed: literalColor ?? seed,
        }
      : {
          paint: effectiveColor,
          seed: effectiveColor,
        };
}
interface QuickActionDesignSystem {
  colors: Array<{ name: string; value: string }>;
  [key: string]: unknown;
}

/** 合并画板色板与设计系统色板；没有设计系统时只用当前颜色。 */
function buildQuickActionSwatches(
  colors?: string[],
  artboardColors?: string[],
  isCrossFile?: boolean,
  themes?: QuickActionDesignSystem[],
): QuickPanelSwatch[] {
  if (!hasDesignSystems(themes))
    return (colors ?? []).map(
      (colorValue: string): QuickPanelSwatch => ({
        name: colorValue,
        color: colorValue,
        label: colorValue.startsWith("#") ? colorValue.toUpperCase() : colorValue,
      }),
    );
  let designSystemSwatches = (themes as QuickActionDesignSystem[]).flatMap(
      (designSystem: QuickActionDesignSystem, systemIndex: number): QuickPanelSwatch[] =>
        designSystem.colors.map(
          (colorToken: { name: string; value: string }): QuickPanelSwatch => ({
            name: "ds:" + String(systemIndex) + ":" + colorToken.name,
            color: colorToken.value,
            label: colorToken.name,
            ...(colorTokenGroupLabels(designSystem, colorToken) as Record<string, unknown>),
          }),
        ),
    ),
    artboardSwatches = artboardColors ?? [];
  return mergeDesignSystemSwatches(
    artboardSwatches.length > 0
      ? {
          label: isCrossFile
            ? inTheseArtboardsLabel()
            : InThisArtboardMessage(),
          colors: artboardSwatches,
        }
      : undefined,
    designSystemSwatches,
  ) as QuickPanelSwatch[];
}
/** 选区当前是否有可见的背景、边框或渲染背景。 */
function selectionHasVisiblePaint(style: {
  textClip?: boolean;
  bg?: string | null;
  borderWidth?: string;
  borderStyle?: string | null;
  renderedBg?: string | null;
}): boolean {
  let hasBackground =
      style.textClip !== true &&
      style.bg !== undefined &&
      normalizeHexColor(style.bg) !== null,
    isBorderWidthZero =
      style.borderWidth !== undefined &&
      style.borderWidth
        .trim()
        .split(/\s+/)
        .every(
          (widthPart: string): boolean => /^0+(?:\.0+)?[a-z%]*$/i.test(widthPart),
        ),
    hasBorder =
      style.borderStyle !== undefined &&
      style.borderStyle !== "none" &&
      !isBorderWidthZero,
    hasRenderedBackground =
      style.textClip !== true &&
      style.renderedBg != null &&
      normalizeHexColor(style.renderedBg) !== null;
  return hasBackground || hasBorder || hasRenderedBackground;
}
/** 切换下划线，同时保留删除线与上划线。 */
function toggleUnderlineDecoration(decoration: string): string {
  let otherLines = decoration
      .split(/\s+/)
      .filter(
        (decorationLine: string): boolean =>
          decorationLine === "line-through" || decorationLine === "overline",
      ),
    nextLines = decoration.includes("underline")
      ? otherLines
      : ["underline", ...otherLines];
  return nextLines.length > 0 ? nextLines.join(" ") : "none";
}
/** 选中元素时的快捷操作条：文字、颜色、边框、图片、视频、评论与属性。 */
function SelectionQuickActions({
  text: text,
  shape: shape,
  box = 0,
  image = 0,
  other = 0,
  line: line,
  primaryTag = "",
  part: part,
  seed: seed,
  crossFile: crossFile,
  sidebarVisible: sidebarVisible,
  onOpenProps: onOpenProps,
  onEditText: onEditText,
  onApply: onApply,
  contrastRef: contrastRef,
  onGesture: onGesture,
  textEdit: textEdit,
  onFormat: onFormat,
  onComment: onComment,
  onReplaceImage: onReplaceImage,
  onCrop: onCrop,
  cropping: cropping,
  cropReason: cropReason,
  onReplaceVideo: onReplaceVideo,
  findVideo: findVideo,
  onElementLink: onElementLink,
  coarse = false,
  compact = false,
}: SelectionQuickActionsProps) {
  useUiLocale();
  let [pendingStyles, setPendingStyles] = react_Gw.useState<Record<string, string | undefined>>({}),
    [seedEpoch, setSeedEpoch] = react_Gw.useState<number | undefined>(seed?.epoch);
  seedEpoch !== seed?.epoch &&
    (setSeedEpoch(seed?.epoch), Object.keys(pendingStyles).length > 0 && setPendingStyles({}));
  let isGestureActiveRef = react_Gw.useRef(false),
    hasVisiblePaintRef = react_Gw.useRef(false),
    [pendingFormat, setPendingFormat] = react_Gw.useState<{ verb: string; at: number } | null>(null),
    isEditingText = textEdit?.formats != null;
  react_Gw.useEffect((): (() => void) | void => {
    if (pendingFormat === null) return;
    if (isEditingText) {
      onFormat(pendingFormat.verb);
      setPendingFormat(null);
      return;
    }
    let remainingMs = 1500 - (Date.now() - pendingFormat.at);
    if (remainingMs <= 0) return setPendingFormat(null);
    let timeoutId = window.setTimeout(
      (): void => setPendingFormat(null),
      remainingMs,
    );
    return (): void => window.clearTimeout(timeoutId);
  }, [pendingFormat, isEditingText, onFormat]);
  let requestTextFormat = (formatVerb: string): void => {
      onEditText &&
        (setPendingFormat({
          verb: formatVerb,
          at: Date.now(),
        }),
        onEditText());
    },
    styleIo: QuickPanelStyleIo = {
      get: (prop: string): string | undefined =>
        prop in pendingStyles
          ? pendingStyles[prop]
          : (seed?.more?.[prop] ??
            (prop === "background-color"
              ? seed?.background
              : prop === "stroke"
                ? seed?.stroke
                : prop === "color"
                  ? seed?.color
                  : undefined) ??
            (prop === "fill" ? undefined : seed?.rendered?.box?.[prop]) ??
            undefined),
      set: (styleEntries: Array<[string, string | undefined]>, isLive?: boolean): void => {
        setPendingStyles(
          (previous: Record<string, string | undefined>): Record<string, string | undefined> => ({
            ...previous,
            ...Object.fromEntries(styleEntries),
          }),
        );
        isLive &&
          !isGestureActiveRef.current &&
          ((isGestureActiveRef.current = true), onGesture("start"));
        let edits: Array<[string, string | null]> = styleEntries.map(
          ([prop, cssValue]: [string, string | undefined]): [string, string | null] => [prop, cssValue ?? null],
        );
        edits.length > 0 &&
          onApply(edits, {
            live: isLive,
          }).then((isApplied: boolean): void => {
            !isApplied &&
              !isLive &&
              setPendingStyles((previous: Record<string, string | undefined>): Record<string, string | undefined> => {
                let remaining: Record<string, string | undefined> = {
                  ...previous,
                };
                for (let [editedProp] of edits)
                  delete remaining[editedProp];
                return remaining;
              });
          });
      },
      settle: (): void => {
        isGestureActiveRef.current && ((isGestureActiveRef.current = false), onGesture("end"));
      },
      rendered: {
        background: seed?.rendered?.background ?? null,
        stroke: seed?.rendered?.stroke ?? null,
      },
    },
    designSystems: QuickActionDesignSystem[] = useDesignSystems() as QuickActionDesignSystem[];
  contrastRef && (contrastRef.current = undefined);
  let colorSwatches = react_Gw.useMemo(
      (): QuickPanelSwatch[] =>
        buildQuickActionSwatches(
          seed?.colors,
          seed?.artboardColors,
          crossFile !== null,
          designSystems,
        ),
      [seed?.colors, seed?.artboardColors, crossFile !== null, designSystems],
    ),
    definedVariables: Set<string> | undefined = crossFile ? undefined : seed?.definedVars,
    hasInlineTextClip = hasTextBackgroundClip(
      (prop: string): string | undefined => styleIo.get(prop),
    ),
    isTextClipped = hasInlineTextClip || seed?.rendered?.textClip === true,
    renderedColor = seed?.rendered?.color ?? null,
    [isTextFillOpen, setIsTextFillOpen] = react_Gw.useState(false),
    textFillEditor: BackgroundEditorState = useBackgroundEditor({
      value: styleIo.get("color") ?? null,
      fallback: renderedColor ?? undefined,
      textFill: {
        clipped: isTextClipped,
        inlineClip: hasInlineTextClip,
        layer:
          styleIo.get("background-image") ?? styleIo.get("background") ?? null,
        size: styleIo.get("background-size") ?? null,
        ...(isTransparentColor(
          (styleIo.get("color") ?? "").trim().toLowerCase(),
        )
          ? {
              transparentInk: "inline",
            }
          : renderedColor !== null && parseHsvaColor(renderedColor).a === 0
            ? {
                transparentInk: "computed",
              }
            : {}),
      },
      writer: quickPanelStyleIo(styleIo),
      open: isTextFillOpen,
      tokens: emptySelectionPropertyItems,
    }),
    isInheritedTextClip =
      isTextClipped &&
      !hasInlineTextClip &&
      styleIo.get("background-image") === undefined &&
      styleIo.get("background") === undefined,
    inheritedClipReason: string =
      uiMessage("inspector.selectionQuickActions.thisTextSFillComes"),
    textFillPopoverProps: Record<string, unknown> = {
      kind: isInheritedTextClip
        ? {
            ...textFillEditor.kind,
            options: textFillEditor.kind.options.map(
              (kindOption) =>
                kindOption.value === "color"
                  ? kindOption
                  : {
                      ...kindOption,
                      disabledReason: inheritedClipReason,
                    },
            ),
          }
        : textFillEditor.kind,
      face: textFillEditor.face,
      onOpenChange: (isOpenNext: boolean): void => {
        setIsTextFillOpen(isOpenNext);
        isOpenNext || textFillEditor.endSession();
      },
    },
    sidebarActionState = propertySidebarActionState(
      sidebarVisible,
      !!crossFile,
    ),
    openComment = onComment
      ? (anchor: Element): void => onComment(anchor)
      : null,
    trailingGroup: react_Gw.ReactNode =
      openComment === null && sidebarActionState === "hidden" ? null : (
        <SessionStripGroup>
          {openComment !== null && (<SessionStripButton
              icon={"ChatAdd"}
              data-testid={"mega-sel-comment"}
              title={uiMessage("inspector.selectionQuickActions.commentOnThisElement")}
              aria-label={uiMessage("inspector.selectionQuickActions.comment")}
              onClick={(event: React.MouseEvent<HTMLButtonElement>): void =>
                openComment(event.currentTarget)
              }
            />)}
          {sidebarActionState !== "hidden" && (<SessionStripButton
              icon={"DotsVertical"}
              data-testid={"mega-sel-props"}
              title={
                sidebarActionState === "disabled-with-reason" ? (uiMessage("inspector.selectionQuickActions.propertiesEditsOneArtboardAt")) : (uiMessage("inspector.selectionQuickActions.openThePropertiesPanel"))
              }
              aria-label={uiMessage("inspector.selectionQuickActions.properties")}
              disabled={sidebarActionState === "disabled-with-reason"}
              onClick={(): void => {
                crossFile || onOpenProps();
              }}
            />)}
        </SessionStripGroup>
      ),
    kindCount: number = [
      text > 0,
      box > 0,
      shape > 0,
      image > 0,
      line > 0,
      other > 0,
    ].filter(Boolean).length,
    isMultiple = text + box + shape + image + line + other > 1,
    textFormats = textEdit?.formats ?? null,
    editsAreUndoable = textEdit == null,
    crossFileSummary: string = crossFile
      ? crossFile.elements +
        (crossFile.elements === 1 ? " element" : " elements") +
        (crossFile.artboards === 1
          ? ""
          : " on " + crossFile.artboards + " artboards") +
        (crossFile.objects > 0
          ? " and " +
            crossFile.objects +
            (crossFile.objects === 1 ? " canvas object" : " canvas objects")
          : "")
      : "",
    crossFileActions: react_Gw.ReactNode = crossFile ? (
      <SessionStripGroup>
        <SessionStripButton
          data-testid={"mega-sel-duplicate"}
          icon={"Copy"}
          title={
            uiMessage("inspector.selectionQuickActions.duplicateWithShortcut", { selection: String(crossFileSummary), shortcut: String(keyboardShortcutLabel("D")) })
          }
          aria-label={uiMessage("inspector.selectionQuickActions.duplicate")}
          onClick={crossFile.onDuplicate}
        />
        <SessionStripButton
          data-testid={"mega-sel-delete"}
          icon={"Trash"}
          title={uiMessage("inspector.selectionQuickActions.deleteSelection", { selection: String(crossFileSummary) })}
          aria-label={uiMessage("inspector.selectionQuickActions.delete")}
          onClick={crossFile.onDelete}
        />
      </SessionStripGroup>
    ) : null,
    crossFileDivider: react_Gw.ReactNode =
      crossFileActions !== null && trailingGroup !== null && !compact ? (
        <SessionStripDivider />
      ) : null;
  if (other > 0 && !isMultiple && primaryTag === "video")
    return (
      <jsx_Ki.Fragment>
        {findVideo && (<SessionStripGroup>
            <VideoPlayControl find={findVideo} />
          </SessionStripGroup>)}
        <ImageQuickPanel
          io={styleIo}
          src={undefined}
          onReplace={(): void => onReplaceVideo?.()}
          replaceTitle={"Replace video"}
          replaceReason={
            onReplaceVideo
              ? undefined
              : "This video can't be replaced from here."
          }
          onCrop={onCrop}
          cropping={cropping}
          cropReason={cropping ? undefined : cropReason}
          noun={"video"}
        />
        {compact || (crossFileActions === null && trailingGroup === null) ? (null) : (<SessionStripDivider />)}
        {crossFileActions}
        {crossFileDivider}
        {trailingGroup}
      </jsx_Ki.Fragment>
    );
  if (!textFormats && (kindCount > 1 || (kindCount === 1 && other > 0))) {
    let textPaint = quickActionPaintAndSeed(
      styleIo.get("color") ?? null,
      seed?.rendered?.color ?? null,
      defaultQuickActionInk,
    );
    return (
      <jsx_Ki.Fragment>
        {text + box + shape + line > 0 && ((() => {
            let colorProps: string[] = [
                ...(text > 0 ? ["color"] : []),
                ...(box > 0 || shape > 0 ? ["background-color", "fill"] : []),
                ...(line > 0 ? ["stroke", "border-color"] : []),
              ],
              groupPaint =
                text > 0
                  ? textPaint
                  : quickActionPaintAndSeed(
                      styleIo.get("background-color") ??
                        styleIo.get("fill") ??
                        null,
                      seed?.rendered?.background ??
                        seed?.rendered?.stroke ??
                        null,
                      defaultQuickActionInk,
                    );
            return (
              <SessionStripGroup>
                <SessionActionsPopover
                  testid={"mega-qp-color"}
                  title={uiMessage("inspector.selectionQuickActions.color")}
                  paint={groupPaint.paint}
                  swatches={colorSwatches}
                  value={null}
                  onSwatch={(swatchName: string): void => {
                    let swatchValue = valueForDesignSwatch(
                      colorSwatches,
                      swatchName,
                      definedVariables,
                    );
                    swatchValue !== undefined &&
                      styleIo.set(
                        colorProps.map(
                          (prop: string): [string, string] => [prop, swatchValue],
                        ),
                      );
                  }}
                  custom={{
                    seed: groupPaint.seed,
                    onChange: (pickedColor: string): void =>
                      styleIo.set(
                        colorProps.map(
                          (prop: string): [string, string] => [prop, pickedColor],
                        ),
                        true,
                      ),
                    onPickEnd: (): void => styleIo.settle(),
                  }}
                />
              </SessionStripGroup>
            );
          })())}
        {crossFileActions !== null && !compact && text + box + shape + line > 0 ? (<SessionStripDivider />) : (null)}
        {crossFileActions}
        {crossFileDivider}
        {trailingGroup}
      </jsx_Ki.Fragment>
    );
  }
  if (textFormats || text > 0) {
    let isRichTextEditing = textFormats !== null,
      parsePixels = (cssValue?: string | null): number | undefined => {
        let pixelMatch =
          cssValue == null ? null : /^\s*(-?\d+(?:\.\d+)?)px\s*$/.exec(cssValue);
        return pixelMatch ? parseFloat(pixelMatch[1]) : undefined;
      },
      parseUnitless = (cssValue?: string): number | undefined => {
        let numberMatch =
          cssValue == null ? null : /^\s*(\d+(?:\.\d+)?)\s*$/.exec(cssValue);
        return numberMatch ? parseFloat(numberMatch[1]) : undefined;
      },
      currentFontSizePx: number | undefined =
        parsePixels(styleIo.get("font-size")) ??
        parsePixels(seed?.fontSize) ??
        parsePixels(seed?.rendered?.fontSizePx),
      fontWeightValue: string | number | undefined =
        styleIo.get("font-weight") ?? seed?.rendered?.fontWeight ?? undefined,
      parsedFontWeight: number | undefined =
        fontWeightValue === "bold"
          ? 700
          : fontWeightValue === "normal"
            ? 400
            : parseQuickActionNumber(fontWeightValue),
      currentFontWeight = parsedFontWeight ?? 400,
      currentFontStyle: string =
        styleIo.get("font-style") ?? seed?.rendered?.fontStyle ?? "normal",
      currentDecoration: string =
        styleIo.get("text-decoration-line") ??
        seed?.rendered?.textDecoration ??
        "",
      currentTextAlign: string =
        styleIo.get("text-align") ?? seed?.rendered?.textAlign ?? "start",
      {
        sizes: censusSizes,
        sizeNames: censusSizeNames,
        sizeFamilies: censusSizeFamilies,
      }: { sizes: number[]; sizeNames: Map<number, string>; sizeFamilies: Map<number, string> } = typographyCensusOptions({
        sizes: seed?.sizes ?? [],
        sizeRoles: seed?.sizeRoles,
        sizeFamilies: seed?.sizeFamilies,
      }),
      fontFamilyValue: string =
        styleIo.get("font-family") ??
        seed?.fontFamily ??
        seed?.rendered?.fontFamily ??
        "",
      pickableFamily = InspectorComputedDataPattern.test(fontFamilyValue)
        ? fontFamilyValue
        : "",
      faceFamily = pickableFamily || (seed?.rendered?.fontFamily ?? ""),
      isItalic = /^(italic|oblique)/.test(currentFontStyle),
      familyOptions: Array<{ value: string; label: string; labelStyle?: Record<string, string> }> = fontFamilyPickerOptions(
        (seed?.fonts ?? []).filter(
          (font: string): boolean =>
            InspectorComputedDataPattern.test(font),
        ),
      ) as Array<{ value: string; label: string; labelStyle?: Record<string, string> }>,
      matchedFamilyOption = familyOptions.find(
        (option): boolean =>
          option.value.toLowerCase() ===
          displayFontFamily(pickableFamily).toLowerCase(),
      ),
      familyPickerOptions: Array<{ value: string; label: string; labelStyle?: Record<string, string> }> =
        matchedFamilyOption || !pickableFamily
          ? familyOptions
          : [
              {
                value: pickableFamily,
                label: displayFontFamily(pickableFamily),
                labelStyle: {
                  fontFamily: pickableFamily,
                },
              },
              ...familyOptions,
            ],
      textPaintAndSeed = quickActionPaintAndSeed(
        styleIo.get("color") ?? null,
        seed?.rendered?.color ?? null,
        defaultQuickActionInk,
      ),
      textGround = seed?.rendered?.ground,
      contrastCheck: unknown =
        textGround != null && !isMultiple && !isTextClipped
          ? textContrastContext(
              textGround.behind,
              parsePixels(seed?.rendered?.fontSizePx) ?? currentFontSizePx ?? null,
              parseQuickActionNumber(seed?.rendered?.fontWeight) ??
                parsedFontWeight ??
                null,
            )
          : undefined;
    contrastRef &&
      contrastCheck &&
      (contrastRef.current = {
        check: contrastCheck,
        resolve: (cssColor: string): string =>
          colorSwatches.find(
            (swatch: QuickPanelSwatch): boolean =>
              swatch.name ===
              matchingDesignSwatchName(colorSwatches, cssColor, definedVariables),
          )?.color ?? cssColor,
      });
    let isBoundText = textEdit != null && textFormats === null,
      listKind = seed?.list ?? "none",
      textEditRefusal: string | null = isBoundText
        ? uiMessage("inspector.selectionQuickActions.thisTextIsBoundTo")
        : isMultiple && !isRichTextEditing
          ? uiMessage("inspector.selectionQuickActions.oneTextAtATime")
          : !isRichTextEditing && !onEditText
            ? uiMessage("inspector.selectionQuickActions.thisTextIsNotEditable")
            : null,
      isSizeMixed =
        !isRichTextEditing &&
        (seed?.fontSizes?.length ?? 0) > 1 &&
        new Set(seed?.fontSizes).size > 1;
    selectionHasVisiblePaint({
      bg: styleIo.get("background-color"),
      borderStyle: styleIo.get("border-style"),
      borderWidth: styleIo.get("border-width") ?? styleIo.get("border-top-width"),
      renderedBg: seed?.rendered?.background ?? null,
      textClip: isTextClipped,
    }) && (hasVisiblePaintRef.current = true);
    let showsBoxPanel = hasVisiblePaintRef.current,
      textClipBackground: string = isTextClipped
        ? sanitizeCssBackground(
            styleIo.get("background-image") ?? styleIo.get("background") ?? "",
          )
        : "transparent",
      gradientPaint: string | undefined = /gradient\(/.test(textClipBackground) ? textClipBackground : undefined,
      clearTextClipEdits: Array<[string, string | undefined]> = isTextClipped
        ? [
            [
              "background",
              hasInlineTextClip &&
              (styleIo.get("background-image") !== undefined ||
                styleIo.get("background") !== undefined)
                ? undefined
                : "none",
            ],
            ...InspectorPropertySchemaItems.map(
              (prop: string): [string, string | undefined] => [
                prop,
                prop === "-webkit-text-fill-color" && !hasInlineTextClip
                  ? "currentcolor"
                  : undefined,
              ],
            ),
          ]
        : [],
      roundTenth = (amount: number): number =>
        Math.round(amount * 10) / 10,
      ownFontFamily: string | undefined =
        styleIo.get("font-family") ?? seed?.fontFamily ?? undefined,
      typographySystemRows: ReturnType<typeof designSystemTypographyOptions> = designSystemTypographyOptions(designSystems),
      typographyModel: TypographySessionModel = typographySessionModel({
        metrics: resolvedTypographyMetrics(styleIo, seed),
        sizeMixed: isSizeMixed,
        ownFamily: ownFontFamily,
        family: pickableFamily,
        sizes: censusSizes,
        sizeNames: censusSizeNames,
        sizeFamilies: censusSizeFamilies,
        systemRows: typographySystemRows,
        hasSystem: hasDesignSystems(designSystems),
        single: (seed?.fontSizes?.length ?? 1) <= 1,
      }),
      typographyPopupProps: SessionTypographyPopupProps = {
        value: typographyModel.value,
        chipText: typographyModel.chipText,
        options: typographyModel.options.map(
          (option: TypographySessionOption) => ({
            value: option.value,
            text: option.text,
            label: (
              <span className={"min-w-0 truncate"} style={option.labelStyle}>
                {option.text}
              </span>
            ),
            hint: option.hint,
            title: option.title,
            group: option.group,
            subgroup: option.subgroup,
          }),
        ),
        onChange: (optionValue: string): void =>
          styleIo.set(typographyModel.editsFor(optionValue)),
        custom: {
          family: {
            value: matchedFamilyOption?.value ?? pickableFamily,
            options: familyPickerOptions,
            searchable: true,
            onOpenChange: (isOpenNext: boolean): void => {
              isOpenNext &&
              ensureWebFonts([
                ...TypographyFontCatalogMapValue,
                ...(seed?.webfonts ?? []),
              ]);
            },
            onChange: (pickedFamily: string): void =>
              styleIo.set([
                [
                  "font-family",
                  pickedFamily === pickableFamily
                    ? pickedFamily
                    : normalizedFontFamilyOption(pickedFamily),
                ],
              ]),
          },
          face: {
            weight: currentFontWeight,
            italic: isItalic,
            faces: resolveFontVariants(
              faceFamily,
              getAvailableFontVariants(
                seed?.faces ?? [],
                faceFamily,
              ),
            ),
            onOpenChange: (isOpenNext: boolean): void => {
              isOpenNext && seed?.onFacesOpen?.();
            },
            onChange: (pickedWeight: number, pickedItalic: boolean): void =>
              styleIo.set(
                pickedItalic === isItalic
                  ? [["font-weight", String(pickedWeight)]]
                  : [
                      ["font-weight", String(pickedWeight)],
                      ["font-style", pickedItalic ? "italic" : "normal"],
                    ],
              ),
          },
          size: {
            value: isSizeMixed ? undefined : currentFontSizePx,
            mixed: isSizeMixed,
            min: 1,
            max: 999,
            onValue: (sizeValue: number | undefined): void =>
              styleIo.set([
                [
                  "font-size",
                  sizeValue === undefined
                    ? undefined
                    : String(roundTenth(sizeValue)) + "px",
                ],
              ]),
            onScrub: (sizeValue: number): void =>
              styleIo.set(
                [["font-size", String(Math.round(sizeValue)) + "px"]],
                true,
              ),
            onScrubEnd: styleIo.settle,
          },
          lineHeight: {
            value: parseUnitless(styleIo.get("line-height")),
            get placeholder() { return seed?.rendered?.lineHeight ?? (uiMessage("inspector.selectionQuickActions.auto")); },
            clearable: true,
            min: 0.5,
            max: 4,
            step: 0.05,
            onValue: (lineHeightValue: number | undefined): void =>
              styleIo.set([
                [
                  "line-height",
                  lineHeightValue === undefined
                    ? undefined
                    : String(Math.round(lineHeightValue * 100) / 100),
                ],
              ]),
            onScrub: (lineHeightValue: number): void =>
              styleIo.set(
                [["line-height", String(Math.round(lineHeightValue * 100) / 100)]],
                true,
              ),
            onScrubEnd: styleIo.settle,
          },
          letterSpacing: {
            value: parsePixels(styleIo.get("letter-spacing")),
            placeholder: "0",
            clearable: true,
            min: -10,
            max: 40,
            step: 0.5,
            onValue: (spacingValue: number | undefined): void =>
              styleIo.set([
                [
                  "letter-spacing",
                  spacingValue === undefined
                    ? undefined
                    : String(roundTenth(spacingValue)) + "px",
                ],
              ]),
            onScrub: (spacingValue: number): void =>
              styleIo.set(
                [["letter-spacing", String(roundTenth(spacingValue)) + "px"]],
                true,
              ),
            onScrubEnd: styleIo.settle,
          },
        },
      },
      textColorPopupProps: SessionActionsPopoverProps = {
        get title() { return uiMessage("inspector.selectionQuickActions.textColor"); },
        editsAreUndoSteps: editsAreUndoable,
        paint: gradientPaint ?? textPaintAndSeed.paint,
        swatches: colorSwatches,
        value: isTextClipped
          ? null
          : matchingDesignSwatchName(
              colorSwatches,
              styleIo.get("color"),
              definedVariables,
            ),
        onSwatch: (swatchName: string): void => {
          let swatchValue = valueForDesignSwatch(
            colorSwatches,
            swatchName,
            definedVariables,
          );
          swatchValue !== undefined &&
            styleIo.set([["color", swatchValue], ...clearTextClipEdits]);
        },
        custom: {
          seed: textPaintAndSeed.seed,
          unset: textPaintAndSeed.paint === undefined,
          onChange: (pickedColor: string): void =>
            styleIo.set([["color", pickedColor], ...clearTextClipEdits], true),
          onPickEnd: (): void => styleIo.settle(),
          contrast: contrastCheck,
          quietSwatch: true,
        },
        ...(isMultiple ? {} : textFillPopoverProps),
      };
    if (showsBoxPanel && !isMultiple && !isRichTextEditing && part !== "text")
      return (
        <jsx_Ki.Fragment>
          <SessionStripGroup wrap={true}>
            <SessionTypographyPopup
              testid={"mega-text-style"}
              {...typographyPopupProps}
            />
            <SessionActionsPopover
              testid={"mega-text-color"}
              {...textColorPopupProps}
            />
          </SessionStripGroup>
          {compact ? (null) : (<SessionStripDivider />)}
          <CssBorderQuickPanel
            io={styleIo}
            swatches={colorSwatches}
            defined={definedVariables}
            compact={compact}
            editsAreUndoSteps={editsAreUndoable}
          />
          {crossFileActions}
          {crossFileDivider}
          {coarse && onEditText ? (<SessionStripButton
              data-testid={"mega-text-edit"}
              icon={"Edit"}
              title={uiMessage("inspector.selectionQuickActions.editTheText")}
              aria-label={uiMessage("inspector.selectionQuickActions.editText")}
              onClick={onEditText}
            />) : (null)}
          {trailingGroup}
        </jsx_Ki.Fragment>
      );
    let linkProps: Record<string, unknown> = isRichTextEditing
      ? {
          pressed: textFormats!.link,
          onClick: (): void => onFormat("link"),
        }
      : primaryTag === "a" && onElementLink !== undefined && !isMultiple
        ? {
            href: seed?.href ?? undefined,
            editable: true,
            normalize: sanitizeEditableLink,
            invalidHint:
              "Enter a link: https://\u2026, a #section, a page path, mailto: or tel:",
            onChange: (nextHref: string | undefined): void =>
              onElementLink(nextHref ?? null),
          }
        : {
            pressed: false,
            onClick: (): void => requestTextFormat("link"),
            disabledReason: textEditRefusal,
          };
    return (
      <jsx_Ki.Fragment>
        <TextSessionStrip
          selKey={"sel"}
          compact={compact}
          testidPrefix={"mega-text"}
          shortcuts={isRichTextEditing}
          tailTestids={{
            comment: "mega-sel-comment",
            more: "mega-sel-props",
          }}
          style={typographyPopupProps}
          color={textColorPopupProps}
          bold={{
            pressed: isRichTextEditing ? textFormats!.bold : currentFontWeight >= 600,
            onClick: (): void =>
              isRichTextEditing
                ? onFormat("bold")
                : styleIo.set([
                    ["font-weight", currentFontWeight >= 600 ? "400" : "700"],
                  ]),
            disabledReason: isBoundText ? textEditRefusal : null,
          }}
          italic={{
            pressed: isRichTextEditing ? textFormats!.italic : currentFontStyle === "italic",
            onClick: (): void =>
              isRichTextEditing
                ? onFormat("italic")
                : styleIo.set([
                    [
                      "font-style",
                      currentFontStyle === "italic" ? "normal" : "italic",
                    ],
                  ]),
            disabledReason: isBoundText ? textEditRefusal : null,
          }}
          underline={{
            pressed: isRichTextEditing
              ? textFormats!.underline
              : currentDecoration.includes("underline"),
            onClick: (): void =>
              isRichTextEditing
                ? onFormat("underline")
                : styleIo.set([
                    [
                      "text-decoration-line",
                      isMultiple
                        ? currentDecoration.includes("underline")
                          ? "none"
                          : "underline"
                        : toggleUnderlineDecoration(currentDecoration),
                    ],
                  ]),
            disabledReason: isBoundText ? textEditRefusal : null,
          }}
          link={linkProps}
          list={{
            value: isRichTextEditing
              ? textFormats!.ol
                ? "number"
                : textFormats!.ul
                  ? "bullet"
                  : "none"
              : isMultiple
                ? null
                : listKind,
            get disabledReason() { return textEditRefusal !== null ? (isMultiple && !isRichTextEditing ? (uiMessage("inspector.selectionQuickActions.makeListsOneTextAt")) : (textEditRefusal)) : (null); },
            onChange: (nextListKind: string): void => {
              let listTag = listKindToTag(
                nextListKind,
                isRichTextEditing
                  ? textFormats!.ol
                    ? "number"
                    : textFormats!.ul
                      ? "bullet"
                      : "none"
                  : listKind,
              );
              listTag !== null &&
                (isRichTextEditing ? onFormat(listTag) : requestTextFormat(listTag));
            },
          }}
          align={{
            value: isMultiple ? null : (textAlignmentValues[currentTextAlign] ?? "start"),
            onChange: (nextAlign: string): void =>
              styleIo.set([["text-align", nextAlign]]),
          }}
          onEdit={coarse && !isRichTextEditing && onEditText ? onEditText : undefined}
          trailing={crossFileActions}
          onComment={crossFile ? null : openComment}
          onOpenInspector={
            sidebarActionState === "enabled" ? (): void => onOpenProps() : undefined
          }
          inspectorDisabledReason={
            sidebarActionState === "disabled-with-reason"
              ? "Properties edits one artboard at a time \u2014 narrow the selection"
              : undefined
          }
        />
      </jsx_Ki.Fragment>
    );
  }
  if (box > 0)
    return (
      <jsx_Ki.Fragment>
        <CssBorderQuickPanel
          io={styleIo}
          swatches={colorSwatches}
          defined={definedVariables}
          compact={compact}
          faces={!isMultiple}
          editsAreUndoSteps={editsAreUndoable}
        />
        {crossFileActions}
        {crossFileDivider}
        {trailingGroup}
      </jsx_Ki.Fragment>
    );
  let trailingDivider: react_Gw.ReactNode =
    compact || (crossFileActions === null && trailingGroup === null) ? null : (
      <SessionStripDivider />
    );
  return shape > 0 ? (
    <jsx_Ki.Fragment>
      <SvgPaintQuickPanel
        io={styleIo}
        swatches={colorSwatches}
        defined={definedVariables}
      />
      {trailingDivider}
      {crossFileActions}
      {crossFileDivider}
      {trailingGroup}
    </jsx_Ki.Fragment>
  ) : image > 0 ? (
    <jsx_Ki.Fragment>
      <ImageQuickPanel
        io={styleIo}
        src={seed?.imageSrc ?? undefined}
        onReplace={(): void => onReplaceImage?.()}
        replaceReason={
          isMultiple
            ? "Replace one image at a time"
            : onReplaceImage
              ? undefined
              : "This view can't replace images"
        }
        onCrop={(): void => onCrop?.()}
        cropping={cropping}
        cropReason={
          isMultiple
            ? "Crop one image at a time"
            : onCrop
              ? cropping
                ? undefined
                : cropReason
              : "This view can't crop images"
        }
      />
      {trailingDivider}
      {crossFileActions}
      {crossFileDivider}
      {trailingGroup}
    </jsx_Ki.Fragment>
  ) : line > 0 ? (
    <jsx_Ki.Fragment>
      <LineStrokeQuickPanel
        io={styleIo}
        swatches={colorSwatches}
        defined={definedVariables}
      />
      {trailingDivider}
      {crossFileActions}
      {crossFileDivider}
      {trailingGroup}
    </jsx_Ki.Fragment>
  ) : (
    <jsx_Ki.Fragment>
      {crossFileActions}
      {crossFileDivider}
      {trailingGroup}
    </jsx_Ki.Fragment>
  );
}
/** 画布快捷操作条读取的选区计数与条件操作。 */
export interface QuickActionSelectionProps {
  text?: number;
  shape?: number;
  box?: number;
  image?: number;
  other?: number;
  line?: number;
  primaryTag?: string;
  onEditText?: unknown;
  onReplaceImage?: unknown;
  onCrop?: unknown;
  cropping?: boolean;
  cropReason?: string;
  onReplaceVideo?: unknown;
  findVideo?: unknown;
  onElementLink?: unknown;
  contrastRef?: SelectionQuickActionsProps["contrastRef"];
}

/** 组装快捷操作条需要的选区、操作与展示开关。 */
export interface SelectionQuickActionsSource {
  anchorPosition?: unknown;
  quickProps?: QuickActionSelectionProps | null;
  part?: string;
  seed?: SelectionQuickActionSeed | null;
  editQuickText(): void;
  crossFile?: CrossFileSelection | null;
  openPropsPanel(): void;
  applyQuickProps: SelectionQuickActionsProps["onApply"];
  handleQuickGesture: SelectionQuickActionsProps["onGesture"];
  textEditState?: SelectionTextEdit | null;
  replaceQuickImage?(): void;
  cropQuickImage?(): void;
  replaceQuickVideo?(): void;
  findQuickVideo?(): Element | null;
  linkQuickElement?(href: string | null): void;
  hasTouchToolbar?: boolean;
  isInspectorSheet?: boolean;
  handleTextFormat(verb: string): void;
  composeElementComment?: unknown;
  composeElementCommentLatest(anchor: Element): void;
}

/**
 * 从画布选区构造快捷操作条属性。
 * @param source 选区计数、条件操作与展示开关；缺少某个条件操作时对应按钮不显示。
 * @returns 直接交给 SelectionQuickActions（经定位包装）的属性；本函数不抛错。
 */
function selectionQuickActionsProps(
  source: SelectionQuickActionsSource,
): SelectionQuickActionsProps {
  const quickProps = source.quickProps;
  return {
    at: source.anchorPosition,
    text: quickProps?.text ?? 0,
    shape: quickProps?.shape ?? 0,
    box: quickProps?.box ?? 0,
    image: quickProps?.image ?? 0,
    other: quickProps?.other ?? 0,
    line: quickProps?.line ?? 0,
    primaryTag: quickProps?.primaryTag ?? "",
    part: source.part,
    seed: source.seed,
    onEditText: quickProps?.onEditText ? source.editQuickText : null,
    crossFile: source.crossFile ?? null,
    sidebarVisible: false,
    onOpenProps: source.openPropsPanel,
    onApply: source.applyQuickProps,
    onGesture: source.handleQuickGesture,
    textEdit: source.textEditState,
    onReplaceImage: quickProps?.onReplaceImage
      ? source.replaceQuickImage
      : undefined,
    onCrop: quickProps?.onCrop ? source.cropQuickImage : undefined,
    cropping: quickProps?.cropping,
    cropReason: quickProps?.cropReason,
    onReplaceVideo: quickProps?.onReplaceVideo
      ? source.replaceQuickVideo
      : undefined,
    findVideo: quickProps?.findVideo ? source.findQuickVideo : undefined,
    onElementLink: quickProps?.onElementLink
      ? source.linkQuickElement
      : undefined,
    contrastRef: quickProps?.contrastRef,
    coarse: source.hasTouchToolbar,
    compact: source.isInspectorSheet,
    onFormat: source.handleTextFormat,
    onComment: source.composeElementComment
      ? source.composeElementCommentLatest
      : undefined,
  };
}
export {
  buildQuickActionSwatches,
  defaultQuickActionInk,
  emptySelectionPropertyItems,
  hasSelectionQuickActions,
  jsx_Ki,
  literalQuickActionColorPattern,
  parseQuickActionNumber,
  propertySidebarActionState,
  quickActionPaintAndSeed,
  react_Gw,
  selectionHasVisiblePaint,
  SelectionQuickActions,
  selectionQuickActionsProps,
  textAlignmentValues,
  toggleUnderlineDecoration,
};
