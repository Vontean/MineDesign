import { useUiLocale } from '../ui-locale.ts';
import { uiMessage } from '@minedesign/contracts/ui-messages';
/** 把画布元素的样式读写绑定到快捷面板组件。 */
import { cssVariableName } from "../canvas/working-state";
import { showEditorToast } from "../editor/chrome/pending-toasts";
import { normalizeStyleEdits } from "../editor/css/edit-validation";
import { useBackgroundEditor } from "../editor/properties/background-editor";
import { samePaint } from "../editor/properties/color-swatches";
import { PropertyColorRow } from "../editor/properties/rows";
import { PropertyOptionIcon } from "../editor/properties/tool-options";
import { CropValue, PropertiesTooltipNameViewBoxPathsConfig as borderWeightIcon, cornerRadiusIcon as cornerRadiusIcon, spacingIcon as spacingIcon } from "../editor/properties/tooltip";
import { SessionActionsPopover, SessionImageReplaceButton, SessionPopup } from "../editor/session-strip/popups";
import { SessionStripButton, SessionStripDivider, SessionStripGroup } from "../editor/session-strip/session-strip";
import { normalizeHexColor } from "../editor/typography/census";
import { BorderQuickPanel, quickPanelPopoverOptions, RadiusQuickPanel, SpacingQuickPanel, type BorderQuickPanelChange } from "./quick-panels";
import * as jsx_il from "react/jsx-runtime";
import * as react_mEt from "react";

/** 一次样式编辑：属性名与新的 CSS 值；undefined 表示清除该属性。 */
export interface QuickPanelStyleEdit {
  prop: string;
  value?: string | null;
}

/** 快捷面板需要的样式读写接口。 */
export interface QuickPanelStyleIo {
  get(prop: string): string | undefined;
  set(edits: Array<[string, string | undefined]>, isLive?: boolean): void;
  settle(): void;
  rendered?: {
    background?: string | null;
    stroke?: string | null;
  };
}

/** 色板项；picks 指向设计系统里的原始颜色。 */
export interface QuickPanelSwatch {
  name: string;
  color: string;
  label?: string;
  picks?: string;
  empty?: boolean;
  [key: string]: unknown;
}

interface BackgroundQuickPanelProps {
  io: QuickPanelStyleIo;
  swatches: QuickPanelSwatch[];
  defined?: Set<string>;
  faces?: boolean;
  testid?: string;
  editsAreUndoSteps?: boolean;
}
interface CssBorderQuickPanelProps {
  io: QuickPanelStyleIo;
  swatches: QuickPanelSwatch[];
  defined?: Set<string>;
  compact?: boolean;
  faces?: boolean;
  editsAreUndoSteps?: boolean;
}
interface SvgPaintQuickPanelProps {
  io: QuickPanelStyleIo;
  swatches: QuickPanelSwatch[];
  defined?: Set<string>;
}
interface ImageQuickPanelProps {
  io: QuickPanelStyleIo;
  src?: string;
  onReplace(): void;
  replaceReason?: string;
  replaceTitle?: string;
  ownAsset?: boolean;
  onCrop?(): void;
  cropping?: boolean;
  cropReason?: string;
  noun?: string;
}
interface LineStrokeQuickPanelProps {
  io: QuickPanelStyleIo;
  swatches: QuickPanelSwatch[];
  defined?: Set<string>;
}

const cssBoxSides = ["top", "right", "bottom", "left"];
/** 把 CSS 颜色归一成十六进制；无法解析时返回 undefined。 */
const parseQuickPanelColor = (cssValue?: string | null): string | undefined =>
  cssValue == null
    ? undefined
    : (normalizeHexColor(cssValue) ?? undefined);
/** 只让 data:/blob: 图片直接显示；其他地址返回 undefined。 */
const inlineImageUrl = (src?: string): string | undefined =>
  src !== undefined && /^(data:image\/|blob:)/i.test(src)
    ? src
    : undefined;
const radiusCssProperties: Record<string, string> = {
  tl: "border-top-left-radius",
  tr: "border-top-right-radius",
  br: "border-bottom-right-radius",
  bl: "border-bottom-left-radius",
};
/** 读取可选的像素值；没有单位或不是纯数字时返回 undefined。 */
const parseOptionalPixelValue = (cssValue?: string): number | undefined => {
  if (cssValue === undefined) return;
  let pixelMatch = /^\s*(-?\d+(?:\.\d+)?)(?:px)?\s*$/.exec(cssValue);
  return pixelMatch ? parseFloat(pixelMatch[1]) : undefined;
};
/** 把像素值写成一位小数的 CSS 文本；undefined 保持清除。 */
const serializeOptionalPixelValue = (pixels?: number): string | undefined =>
  pixels === undefined
    ? undefined
    : String(Math.round(pixels * 10) / 10) + "px";
/** 设计系统色板名的 CSS 变量形式；不是设计系统色板时返回 undefined。 */
const designSwatchCssVariable = (swatchName: string): string | undefined => {
  let variableSuffix = /^ds:\d+:(.+)$/.exec(swatchName)?.[1];
  return variableSuffix === undefined ? undefined : "--" + variableSuffix;
};
/** 把编辑对象转成样式 IO 需要的属性对。 */
const editListToStylePairs = (
  edits: QuickPanelStyleEdit[],
): Array<[string, string | undefined]> =>
  edits.map(
    (edit: QuickPanelStyleEdit): [string, string | undefined] => [edit.prop, edit.value ?? undefined],
  );
/** 校验每次编辑都能通过样式白名单；不通过时面板提示不支持。 */
const areStyleEditsSupported = (edits: QuickPanelStyleEdit[]): boolean =>
  normalizeStyleEdits(
    edits.map((edit: QuickPanelStyleEdit): [string, string | null | undefined] => [edit.prop, edit.value]),
  ).length === edits.length;
/** 把面板写入适配成带校验与提示的样式 IO。 */
const quickPanelStyleIo = (io: QuickPanelStyleIo) => ({
  commit: (edits: QuickPanelStyleEdit[]): void => {
    areStyleEditsSupported(edits)
      ? io.set(editListToStylePairs(edits))
      : showEditorToast(unsupportedQuickPanelValueMessage());
  },
  live: (edits: QuickPanelStyleEdit[]): void => {
    areStyleEditsSupported(edits) &&
      io.set(editListToStylePairs(edits), true);
  },
  settle: (): void => io.settle(),
});
const emptyQuickPanelStyleEdits: unknown[] = [];

const unsupportedQuickPanelValueMessage = (): string => uiMessage("inspector.quickPanelBindings.thatValueCanTBe");

/** 读取四边宽度；缺省的单边退回统一 border-width。 */
function readBorderSideWidths(styleIo: QuickPanelStyleIo): Record<string, number | undefined> {
  let uniformWidth = parseOptionalPixelValue(styleIo.get("border-width")),
    readSideWidth = (side: string): number | undefined =>
      parseOptionalPixelValue(styleIo.get("border-" + side + "-width")) ??
      uniformWidth;
  return {
    top: readSideWidth("top"),
    right: readSideWidth("right"),
    bottom: readSideWidth("bottom"),
    left: readSideWidth("left"),
  };
}
/** 四个非零宽度一致时返回该宽度，否则 undefined。 */
function uniformNonzeroBorderWidth(widths: Record<string, number | undefined>): number | undefined {
  let nonzeroWidths = cssBoxSides
    .map((side) => widths[side])
    .filter((sideWidth) => sideWidth !== undefined && sideWidth > 0);
  if (nonzeroWidths.length !== 0)
    return nonzeroWidths.every((sideWidth) => sideWidth === nonzeroWidths[0])
      ? nonzeroWidths[0]
      : undefined;
}
/** 只有部分边有宽度时返回这些边；全有或全无返回 undefined。 */
function activeBorderSides(widths: Record<string, number | undefined>): string[] | undefined {
  let activeSides = cssBoxSides.filter(
    (side) => (widths[side] ?? 0) > 0,
  );
  return activeSides.length === 0 || activeSides.length === 4 ? undefined : activeSides;
}
/** 只把出现的侧边转换成样式属性对。 */
function sideStyleChanges(
  prefix: string,
  sides: Record<string, number | undefined>,
): Array<[string, string | undefined]> {
  return cssBoxSides
    .filter((side) => side in sides)
    .map(
      (side): [string, string | undefined] => [
        prefix + "-" + side,
        serializeOptionalPixelValue(sides[side]),
      ],
    );
}
/** 按颜色或 CSS 变量找出匹配的画板色板名；没有匹配返回 null。 */
function matchingDesignSwatchName(
  swatches: QuickPanelSwatch[],
  cssValue: string | undefined,
  definedVariables?: Set<string>,
): string | null {
  if (cssValue === undefined) return null;
  let variableName = cssVariableName(cssValue.trim());
  if (variableName !== null)
    return (
      swatches.find(
        (swatch: QuickPanelSwatch): boolean =>
          designSwatchCssVariable(swatch.name) === variableName,
      )?.name ?? null
    );
  let matchingSwatch = swatches.find(
    (swatch: QuickPanelSwatch): boolean =>
      !swatch.empty &&
      !(
        definedVariables?.has(
          designSwatchCssVariable(swatch.picks ?? swatch.name) ?? "",
        ) ?? false
      ) &&
      samePaint(swatch.color, cssValue),
  );
  return matchingSwatch === undefined ? null : (matchingSwatch.picks ?? matchingSwatch.name);
}
/** 取色板对应的写入值：无变量冲突时用 var()，否则用颜色本身。 */
function valueForDesignSwatch(
  swatches: QuickPanelSwatch[],
  swatchName: string,
  definedVariables?: Set<string>,
): string | undefined {
  let swatch = swatches.find(
    (candidate: QuickPanelSwatch): boolean => candidate.name === swatchName,
  );
  if (swatch === undefined) return;
  let variableName = designSwatchCssVariable(swatch.name);
  return variableName === undefined ||
    definedVariables?.has(variableName) !== true ||
    swatches.some(
      (other: QuickPanelSwatch): boolean =>
        other !== swatch &&
        designSwatchCssVariable(other.name) === variableName &&
        !samePaint(other.color, swatch.color),
    )
    ? swatch.color
    : "var(" + variableName + ")";
}
/** 背景色与渐变弹层。 */
function BackgroundQuickPanel({
  io: io,
  swatches: swatches,
  defined: defined,
  faces = true,
  testid = "mega-qp-bg",
  editsAreUndoSteps: editsAreUndoSteps,
}: BackgroundQuickPanelProps) {
  useUiLocale();
  let backgroundColor = io.get("background-color"),
    [isOpen, setIsOpen] = (0, react_mEt.useState)(false),
    backgroundEditor = useBackgroundEditor({
      value: io.get("background") ?? null,
      companionValue: backgroundColor ?? null,
      fallback: io.rendered?.background ?? undefined,
      writer: quickPanelStyleIo(io),
      open: isOpen,
      tokens: emptyQuickPanelStyleEdits,
    }),
    previewPaint =
      backgroundEditor.mode === "gradient"
        ? backgroundEditor.previewCss
        : (parseQuickPanelColor(backgroundColor) ??
          parseQuickPanelColor(io.rendered?.background));
  return (
    <SessionActionsPopover
      testid={testid}
      editsAreUndoSteps={editsAreUndoSteps}
      title={uiMessage("inspector.quickPanelBindings.backgroundColor")}
      paint={previewPaint}
      swatches={[
        {
          name: "none",
          get label() { return uiMessage("inspector.quickPanelBindings.noFill"); },
          color: "transparent",
          empty: true,
        },
        ...swatches,
      ]}
      value={
        (backgroundEditor.mode !== "color" && backgroundEditor.mode !== "none") ||
        backgroundColor === undefined
          ? null
          : backgroundColor === "transparent"
            ? "none"
            : matchingDesignSwatchName(swatches, backgroundColor, defined)
      }
      onSwatch={(swatchName: string): void => {
        let swatchValue =
          swatchName === "none"
            ? "transparent"
            : valueForDesignSwatch(swatches, swatchName, defined);
        swatchValue !== undefined &&
          io.set(editListToStylePairs(backgroundEditor.solidEdits(swatchValue)));
      }}
      custom={{
        seed:
          parseQuickPanelColor(backgroundEditor.solid) ??
          parseQuickPanelColor(backgroundColor) ??
          parseQuickPanelColor(io.rendered?.background) ??
          "#FFFFFF",
        unset: !backgroundEditor.solid,
        onChange: (pickedColor: string): void =>
          io.set(editListToStylePairs(backgroundEditor.solidEdits(pickedColor)), true),
        onPickEnd: () => io.settle(),
      }}
      {...(faces
        ? {
            kind: backgroundEditor.kind,
            face: backgroundEditor.face,
          }
        : {})}
      onOpenChange={(isOpenNext: boolean): void => {
        setIsOpen(isOpenNext);
        isOpenNext || backgroundEditor.endSession();
      }}
    />
  );
}
/** 圆角弹层；统一圆角与四角独立编辑共用。 */
function CornerRadiusQuickPanel({ io: io }: { io: QuickPanelStyleIo }) {
  useUiLocale();
  let cornerRadii: Record<string, number | undefined> = {
      tl: parseOptionalPixelValue(io.get(radiusCssProperties.tl)),
      tr: parseOptionalPixelValue(io.get(radiusCssProperties.tr)),
      br: parseOptionalPixelValue(io.get(radiusCssProperties.br)),
      bl: parseOptionalPixelValue(io.get(radiusCssProperties.bl)),
    },
    setCorners = (changedCorners: Record<string, number | undefined>, isLive?: boolean): void =>
      io.set(
        Object.keys(changedCorners).map(
          (corner: string): [string, string | undefined] => [
            radiusCssProperties[corner],
            serializeOptionalPixelValue(changedCorners[corner]),
          ],
        ),
        isLive,
      );
  return (
    <SessionPopup
      testid={"mega-qp-corner"}
      title={uiMessage("inspector.quickPanelBindings.cornerRadius")}
      icon={cornerRadiusIcon}
    >
      <RadiusQuickPanel
        radius={parseOptionalPixelValue(io.get("border-radius"))}
        max={400}
        onChange={(radius: number): void =>
          io.set([
            ["border-radius", serializeOptionalPixelValue(radius)],
            ...Object.values(radiusCssProperties).map(
              (cornerProperty: string): [string, undefined] => [cornerProperty, undefined],
            ),
          ])
        }
        onLive={(radius: number): void =>
          io.set(
            [
              ["border-radius", serializeOptionalPixelValue(radius)],
              ...Object.values(radiusCssProperties).map(
                (cornerProperty: string): [string, undefined] => [cornerProperty, undefined],
              ),
            ],
            true,
          )
        }
        onLiveEnd={io.settle}
        corners={{
          value: cornerRadii,
          onChange: (changedCorners: Record<string, number | undefined>): void => setCorners(changedCorners),
          onLive: (changedCorners: Record<string, number | undefined>): void => setCorners(changedCorners, true),
          onLiveEnd: io.settle,
        }}
      />
    </SessionPopup>
  );
}
/** CSS 边框、背景、圆角与间距的组合快捷面板。 */
function CssBorderQuickPanel({
  io: io,
  swatches: swatches,
  defined: defined,
  compact: compact,
  faces: faces,
  editsAreUndoSteps: editsAreUndoSteps,
}: CssBorderQuickPanelProps) {
  useUiLocale();
  let borderStyleValue = io.get("border-style"),
    borderStyle: string | undefined =
      borderStyleValue === "double"
        ? "solid"
        : /^(none|solid|dashed|dotted)$/.test(borderStyleValue ?? "")
          ? borderStyleValue
          : undefined,
    hasBorderStyle = borderStyle !== undefined && borderStyle !== "none",
    sideWidths = readBorderSideWidths(io),
    hasSideWidth = (side: string): boolean =>
      (sideWidths[side] ?? 0) > 0,
    hasPartialSides = activeBorderSides(sideWidths) !== undefined,
    defaultBorderColor = "#141413",
    borderColor = parseQuickPanelColor(io.get("border-color")),
    borderSwatchName = matchingDesignSwatchName(
      swatches,
      io.get("border-color"),
      defined,
    ),
    borderPaint: string | undefined =
      borderColor ??
      (borderSwatchName !== null
        ? parseQuickPanelColor(
            swatches.find((swatch: QuickPanelSwatch): boolean => swatch.name === borderSwatchName)
              ?.color,
          )
        : undefined),
    keepBorderColor = (shouldKeep?: boolean): Array<[string, string | undefined]> =>
      shouldKeep && borderColor !== undefined ? [["border-color", borderColor]] : [],
    sideWidthChanges = (changedWidths: Record<string, number | undefined>): Array<[string, string | undefined]> => [
      ...cssBoxSides.map(
        (side: string): [string, string | undefined] => [
          "border-" + side + "-width",
          serializeOptionalPixelValue(
            side in changedWidths ? (changedWidths[side] ?? 0) : (sideWidths[side] ?? 0),
          ),
        ],
      ),
      ...(hasBorderStyle ? [["border-style", borderStyle] as [string, string | undefined]] : []),
      ...keepBorderColor(
        cssBoxSides.some(
          (side: string): boolean =>
            (changedWidths[side] ?? 0) > 0 && !hasSideWidth(side),
        ),
      ),
    ],
    paddingSides: Record<string, number | undefined> = {
      top: parseOptionalPixelValue(io.get("padding-top")),
      right: parseOptionalPixelValue(io.get("padding-right")),
      bottom: parseOptionalPixelValue(io.get("padding-bottom")),
      left: parseOptionalPixelValue(io.get("padding-left")),
    },
    marginSides: Record<string, number | undefined> = {
      top: parseOptionalPixelValue(io.get("margin-top")),
      right: parseOptionalPixelValue(io.get("margin-right")),
      bottom: parseOptionalPixelValue(io.get("margin-bottom")),
      left: parseOptionalPixelValue(io.get("margin-left")),
    };
  return (
    <jsx_il.Fragment>
      <SessionStripGroup wrap={true}>
        <BackgroundQuickPanel
          io={io}
          swatches={swatches}
          defined={defined}
          faces={faces}
          editsAreUndoSteps={editsAreUndoSteps}
        />
        <SessionPopup
          testid={"mega-qp-border"}
          title={uiMessage("inspector.quickPanelBindings.border")}
          icon={borderWeightIcon}
          editsAreUndoSteps={editsAreUndoSteps}
        >
          <BorderQuickPanel
            style={borderStyle}
            width={uniformNonzeroBorderWidth(sideWidths)}
            sides={activeBorderSides(sideWidths)}
            color={
              <PropertyColorRow
                testid={"mega-qp-border-color"}
                editsAreUndoSteps={editsAreUndoSteps}
                label={uiMessage("inspector.quickPanelBindings.borderColor")}
                title={uiMessage("inspector.quickPanelBindings.borderColor")}
                value={borderPaint}
                swatches={swatches}
                fold={true}
                current={borderSwatchName}
                onSwatch={(swatchName: string): void => {
                  let swatchValue = valueForDesignSwatch(
                    swatches,
                    swatchName,
                    defined,
                  );
                  swatchValue !== undefined && io.set([["border-color", swatchValue]]);
                }}
                disabled={!hasBorderStyle}
                disabledReason={uiMessage("inspector.quickPanelBindings.pickABorderStyleFirst")}
                onChange={(pickedColor: string): void => {
                  pickedColor !== undefined && io.set([["border-color", pickedColor]]);
                }}
                onLive={(pickedColor: string): void =>
                  io.set([["border-color", pickedColor]], true)
                }
                onLiveEnd={io.settle}
                keepFocus={true}
                popover={quickPanelPopoverOptions}
              />
            }
            onChange={(borderChange: BorderQuickPanelChange): void => {
              if ("style" in borderChange) {
                borderChange.style === undefined || borderChange.style === "none"
                  ? io.set([["border-style", "none"]])
                  : io.set([
                      ["border-style", borderChange.style],
                      ...(cssBoxSides.every(
                        (side: string): boolean => !hasSideWidth(side),
                      )
                        ? [["border-width", "1px"] as [string, string]]
                        : hasPartialSides
                          ? cssBoxSides
                              .filter(
                                (side: string): boolean =>
                                  !hasSideWidth(side),
                              )
                              .map(
                                (side: string): [string, string] => [
                                  "border-" + side + "-width",
                                  "0px",
                                ],
                              )
                          : []),
                      ...(io.get("border-color") === undefined
                        ? [["border-color", defaultBorderColor] as [string, string]]
                        : []),
                    ]);
                return;
              }
              "width" in borderChange &&
                io.set([
                  [
                    "border-width",
                    serializeOptionalPixelValue(borderChange.width ?? 0),
                  ],
                  ...cssBoxSides.map(
                    (side: string): [string, undefined] => [
                      "border-" + side + "-width",
                      undefined,
                    ],
                  ),
                  ...keepBorderColor(hasPartialSides && (borderChange.width ?? 0) > 0),
                ]);
              "sides" in borderChange &&
                borderChange.sides === undefined &&
                io.set([
                  [
                    "border-width",
                    serializeOptionalPixelValue(
                      Math.max(
                        1,
                        ...cssBoxSides.map(
                          (side: string): number => sideWidths[side] ?? 0,
                        ),
                      ),
                    ),
                  ],
                  ...(hasBorderStyle ? [["border-style", borderStyle] as [string, string | undefined]] : []),
                  ...cssBoxSides.map(
                    (side: string): [string, undefined] => [
                      "border-" + side + "-width",
                      undefined,
                    ],
                  ),
                  ...keepBorderColor(hasPartialSides),
                ]);
            }}
            onLive={(borderChange: BorderQuickPanelChange): void => {
              borderChange.width !== undefined &&
              io.set(
                [
                  ["border-width", serializeOptionalPixelValue(borderChange.width)],
                  ...cssBoxSides.map(
                    (side: string): [string, undefined] => [
                      "border-" + side + "-width",
                      undefined,
                    ],
                  ),
                  ...keepBorderColor(hasPartialSides && borderChange.width > 0),
                ],
                true,
              );
            }}
            onLiveEnd={io.settle}
            widths={{
              value: sideWidths,
              onChange: (changedWidths: Record<string, number | undefined>): void =>
                io.set(sideWidthChanges(changedWidths)),
              onLive: (changedWidths: Record<string, number | undefined>): void =>
                io.set(sideWidthChanges(changedWidths), true),
              onLiveEnd: io.settle,
            }}
            supports={{
              styles: ["none", "solid", "dashed", "dotted"],
              sides: true,
              widthMax: 32,
            }}
          />
        </SessionPopup>
      </SessionStripGroup>
      {compact ? (null) : (<SessionStripDivider />)}
      <SessionStripGroup wrap={true}>
        <CornerRadiusQuickPanel io={io} />
        <SessionPopup
          testid={"mega-qp-spacing"}
          title={uiMessage("inspector.quickPanelBindings.spacing")}
          icon={spacingIcon}
        >
          <SpacingQuickPanel
            padding={paddingSides}
            max={400}
            onChange={(changedSides: Record<string, number | undefined>): void =>
              io.set(sideStyleChanges("padding", changedSides))
            }
            onLive={(changedSides: Record<string, number | undefined>): void =>
              io.set(sideStyleChanges("padding", changedSides), true)
            }
            onLiveEnd={io.settle}
            margin={{
              value: marginSides,
              max: 400,
              onChange: (changedSides: Record<string, number | undefined>): void =>
                io.set(sideStyleChanges("margin", changedSides)),
              onLive: (changedSides: Record<string, number | undefined>): void =>
                io.set(sideStyleChanges("margin", changedSides), true),
              onLiveEnd: io.settle,
            }}
          />
        </SessionPopup>
      </SessionStripGroup>
      {compact ? (null) : (<SessionStripDivider />)}
    </jsx_il.Fragment>
  );
}
/** SVG 填充与描边快捷面板。 */
function SvgPaintQuickPanel({
  io: io,
  swatches: swatches,
  defined: defined,
}: SvgPaintQuickPanelProps) {
  useUiLocale();
  let fillValue = io.get("fill") ?? io.get("background-color"),
    strokeValue = io.get("stroke"),
    dashArray = io.get("stroke-dasharray"),
    strokeWidth = parseOptionalPixelValue(io.get("stroke-width")),
    strokeStyle =
      strokeValue === undefined || strokeValue === "none"
        ? undefined
        : dashArray === undefined || dashArray === "none"
          ? "solid"
          : /^[0-2](px)?[ ,]/.test(dashArray)
            ? "dotted"
            : "dashed";
  return (
    <SessionStripGroup wrap={true}>
      <SessionActionsPopover
        testid={"mega-qp-fill"}
        title={uiMessage("inspector.quickPanelBindings.fillColor")}
        paint={
          parseQuickPanelColor(fillValue) ??
          parseQuickPanelColor(io.rendered?.background)
        }
        swatches={[
          {
            name: "none",
            get label() { return uiMessage("inspector.quickPanelBindings.noFill"); },
            color: "transparent",
            empty: true,
          },
          ...swatches,
        ]}
        value={
          fillValue === undefined
            ? null
            : fillValue === "none"
              ? "none"
              : matchingDesignSwatchName(swatches, fillValue, defined)
        }
        onSwatch={(swatchName: string): void => {
          let fillSwatchValue =
            swatchName === "none"
              ? "none"
              : valueForDesignSwatch(swatches, swatchName, defined);
          fillSwatchValue !== undefined && io.set([["fill", fillSwatchValue]]);
        }}
        custom={{
          seed:
            parseQuickPanelColor(fillValue) ??
            parseQuickPanelColor(io.rendered?.background) ??
            "#d97757",
          unset: fillValue === undefined,
          onChange: (pickedColor: string): void =>
            io.set([["fill", pickedColor]], true),
          onPickEnd: () => io.settle(),
        }}
      />
      <SessionPopup
        testid={"mega-qp-stroke"}
        title={uiMessage("inspector.quickPanelBindings.stroke")}
        icon={borderWeightIcon}
      >
        <BorderQuickPanel
          style={strokeStyle}
          width={strokeWidth}
          sides={undefined}
          color={
            <PropertyColorRow
              testid={"mega-qp-stroke-color"}
              label={uiMessage("inspector.quickPanelBindings.strokeColor")}
              title={uiMessage("inspector.quickPanelBindings.strokeColor")}
              value={
                strokeValue === "none"
                  ? undefined
                  : (parseQuickPanelColor(strokeValue) ??
                    parseQuickPanelColor(
                      swatches.find(
                        (swatch: QuickPanelSwatch): boolean =>
                          swatch.name ===
                          matchingDesignSwatchName(swatches, strokeValue, defined),
                      )?.color,
                    ) ??
                    parseQuickPanelColor(io.rendered?.stroke))
              }
              swatches={swatches}
              fold={true}
              current={
                strokeValue === "none"
                  ? null
                  : matchingDesignSwatchName(
                      swatches,
                      strokeValue ?? io.rendered?.stroke ?? undefined,
                      defined,
                    )
              }
              onSwatch={(swatchName: string): void => {
                let swatchValue = valueForDesignSwatch(
                  swatches,
                  swatchName,
                  defined,
                );
                swatchValue !== undefined && io.set([["stroke", swatchValue]]);
              }}
              disabled={strokeStyle === undefined}
              disabledReason={uiMessage("inspector.quickPanelBindings.pickAStrokeStyleFirst")}
              onChange={(pickedColor: string): void => {
                pickedColor !== undefined && io.set([["stroke", pickedColor]]);
              }}
              onLive={(pickedColor: string): void =>
                io.set([["stroke", pickedColor]], true)
              }
              onLiveEnd={io.settle}
              keepFocus={true}
              popover={quickPanelPopoverOptions}
            />
          }
          onChange={(strokeChange: BorderQuickPanelChange): void => {
            "style" in strokeChange &&
              (strokeChange.style === undefined || strokeChange.style === "none"
                ? io.set([["stroke", "none"]])
                : io.set([
                    [
                      "stroke",
                      strokeValue === undefined || strokeValue === "none"
                        ? "#141413"
                        : strokeValue,
                    ],
                    [
                      "stroke-dasharray",
                      strokeChange.style === "solid"
                        ? undefined
                        : strokeChange.style === "dashed"
                          ? "6 4"
                          : "1 3",
                    ],
                    ...(strokeWidth === undefined
                      ? [["stroke-width", "2px"] as [string, string]]
                      : []),
                  ]));
            "width" in strokeChange &&
              io.set([
                ["stroke-width", serializeOptionalPixelValue(strokeChange.width)],
              ]);
          }}
          onLive={(strokeChange: BorderQuickPanelChange): void => {
            strokeChange.width !== undefined &&
            io.set(
              [["stroke-width", serializeOptionalPixelValue(strokeChange.width)]],
              true,
            );
          }}
          onLiveEnd={io.settle}
          supports={{
            styles: ["none", "solid", "dashed", "dotted"],
            sides: "An SVG stroke outlines the whole shape",
            widthMax: 32,
          }}
        />
      </SessionPopup>
    </SessionStripGroup>
  );
}
/** 图片或视频的替换、裁剪与圆角快捷面板。 */
function ImageQuickPanel({
  io: io,
  src: src,
  onReplace: onReplace,
  replaceReason: replaceReason,
  replaceTitle = uiMessage("inspector.quickPanelBindings.replaceImage"),
  ownAsset = false,
  onCrop: onCrop,
  cropping: cropping,
  cropReason: cropReason,
  noun = "image",
}: ImageQuickPanelProps) {
  useUiLocale();
  return (
    <SessionStripGroup wrap={true}>
      <SessionImageReplaceButton
        src={ownAsset ? src : inlineImageUrl(src)}
        title={replaceReason ?? (replaceTitle)}
        onClick={onReplace}
        disabled={replaceReason !== undefined}
      />
      {onCrop && (<SessionStripButton
          data-testid={"mega-qp-crop"}
          data-media-crop-keep={""}
          icon={<PropertyOptionIcon icon={CropValue} />}
          title={
            cropReason ?? (cropping ? (uiMessage("inspector.quickPanelBindings.doneCroppingOrPressEnter")) : (uiMessage("inspector.quickPanelBindings.cropOrDoubleClickThe", { object: String(noun) })))
          }
          aria-label={uiMessage("inspector.quickPanelBindings.crop")}
          aria-pressed={cropping === true}
          onClick={onCrop}
          disabled={cropReason !== undefined}
        />)}
      <CornerRadiusQuickPanel io={io} />
    </SessionStripGroup>
  );
}
/** 线条描边颜色快捷面板。 */
function LineStrokeQuickPanel({
  io: io,
  swatches: swatches,
  defined: defined,
}: LineStrokeQuickPanelProps) {
  useUiLocale();
  let strokeValue = io.get("stroke") ?? io.get("border-color");
  return (
    <SessionStripGroup>
      <SessionActionsPopover
        testid={"mega-qp-stroke-line"}
        title={uiMessage("inspector.quickPanelBindings.strokeColor")}
        paint={
          parseQuickPanelColor(strokeValue) ??
          parseQuickPanelColor(io.rendered?.stroke) ??
          "#141413"
        }
        swatches={swatches}
        value={matchingDesignSwatchName(swatches, strokeValue, defined)}
        onSwatch={(swatchName: string): void => {
          let swatchValue = valueForDesignSwatch(
            swatches,
            swatchName,
            defined,
          );
          swatchValue !== undefined &&
            io.set([
              ["stroke", swatchValue],
              ["border-color", swatchValue],
            ]);
        }}
        custom={{
          seed:
            parseQuickPanelColor(strokeValue) ??
            parseQuickPanelColor(io.rendered?.stroke) ??
            "#141413",
          onChange: (pickedColor: string): void =>
            io.set(
              [
                ["stroke", pickedColor],
                ["border-color", pickedColor],
              ],
              true,
            ),
          onPickEnd: () => io.settle(),
        }}
      />
    </SessionStripGroup>
  );
}
export {
  activeBorderSides,
  areStyleEditsSupported,
  BackgroundQuickPanel,
  CornerRadiusQuickPanel,
  CssBorderQuickPanel,
  cssBoxSides,
  designSwatchCssVariable,
  editListToStylePairs,
  emptyQuickPanelStyleEdits,
  ImageQuickPanel,
  inlineImageUrl,
  jsx_il,
  LineStrokeQuickPanel,
  matchingDesignSwatchName,
  parseOptionalPixelValue,
  parseQuickPanelColor,
  quickPanelStyleIo,
  radiusCssProperties,
  readBorderSideWidths,
  serializeOptionalPixelValue,
  sideStyleChanges,
  SvgPaintQuickPanel,
  uniformNonzeroBorderWidth,
  unsupportedQuickPanelValueMessage,
  valueForDesignSwatch,
};
