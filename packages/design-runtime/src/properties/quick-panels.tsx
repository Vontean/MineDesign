import { useUiLocale } from '../ui-locale.ts';
import { uiMessage } from '@minedesign/contracts/ui-messages';
/** 选区快捷条里的边框、圆角与间距弹层。 */
import type { ReactNode } from "react";
import { SegmentedControl } from "@minedesign/cds/components/selection-points";
import { editableElementSelector } from "../editor/chrome/focus";
import { joinClassNames } from "../editor/chrome/overlay-state";
import { NumericInput } from "../editor/properties/numeric-input";
import { PropertyOptionIcon } from "../editor/properties/tool-options";
import { PropertiesTooltipNameViewBoxPathsConfig as borderWeightIcon, borderSidesIcon as borderSidesIcon, cornerEachIcon as cornerEachIcon, strokeSolidIcon as strokeSolidIcon, strokeDashedIcon as strokeDashedIcon, strokeDottedIcon as strokeDottedIcon, type PropertiesTooltipIcon } from "../editor/properties/tooltip";
import { SessionStripButton } from "../editor/session-strip/session-strip";
import * as react_mB from "react";
import * as jsx_os from "react/jsx-runtime";

const borderSideMenuOrder = ["top", "right", null, "bottom", "left", null];
const borderSides = ["top", "right", "bottom", "left"];
const borderSideLabels: Record<string, string> = {
  top: "Top",
  right: "Right",
  bottom: "Bottom",
  left: "Left",
};
const borderSideInitials: Record<string, string> = {
  top: "T",
  right: "R",
  bottom: "B",
  left: "L",
};
const borderStyleOptions = ["none", "solid", "dashed", "dotted"];
const borderStyleLabels: Record<string, string> = {
  get none() { return uiMessage("inspector.quickPanels.none"); },
  solid: "Solid",
  get dashed() { return uiMessage("inspector.quickPanels.dashed"); },
  get dotted() { return uiMessage("inspector.quickPanels.dotted"); },
};
const quickPanelBodyClass = "flex w-[184px] flex-col gap-1.5";
const quickPanelPopoverOptions = {
  side: "right",
  anchor: (element: Element): Element | null => element.closest("[data-quick-panel]"),
};
const quickPanelHintClass = "px-0.5 pt-0.5 text-footnote text-muted select-none";
const radiusCorners = ["tl", "tr", "bl", "br"];
const radiusCornerLabels: Record<string, string> = {
  get tl() { return uiMessage("inspector.quickPanels.topLeft"); },
  get tr() { return uiMessage("inspector.quickPanels.topRight"); },
  get bl() { return uiMessage("inspector.quickPanels.bottomLeft"); },
  get br() { return uiMessage("inspector.quickPanels.bottomRight"); },
};

/** 三种边框样式对应的图标；在 install 阶段填入，避免模块求值时读其他模块的常量。 */
var borderStyleGlyphs: Record<string, PropertiesTooltipIcon>;

export interface QuickPanelIconButtonProps {
  icon: string | PropertiesTooltipIcon;
  label: string;
  pressed?: boolean;
  disabledReason?: string | boolean;
  hint?: string;
  onClick(): void;
}

export interface BorderQuickPanelChange {
  style?: string;
  width?: number;
  sides?: string[];
}

interface SideWidthBinding {
  value: Record<string, number | undefined>;
  onChange(changed: Record<string, number | undefined>): void;
  onLive?(changed: Record<string, number | undefined>): void;
  onLiveEnd?(): void;
}

export interface BorderQuickPanelProps {
  style?: string;
  width?: number;
  sides?: string[];
  color: ReactNode;
  onChange(change: BorderQuickPanelChange): void;
  onLive?(change: BorderQuickPanelChange): void;
  onLiveEnd?(): void;
  supports: {
    styles: string[];
    sides: boolean | string;
    widthMax: number;
    styleReason?: string;
  };
  widths?: SideWidthBinding;
}

export interface RadiusQuickPanelProps {
  radius?: number;
  max: number;
  onChange(radius: number): void;
  onLive?(radius: number): void;
  onLiveEnd?(): void;
  individualReason?: string;
  corners?: SideWidthBinding;
}

export interface SpacingQuickPanelProps {
  padding: Record<string, number | undefined>;
  max: number;
  onChange(changed: Record<string, number | undefined>): void;
  onLive?(changed: Record<string, number | undefined>): void;
  onLiveEnd?(): void;
  margin?: SideWidthBinding & { max?: number };
}

/** 阻止快捷面板里的普通点击抢走输入框焦点，但允许可编辑控件自己处理。 */
function preserveQuickPanelInputFocus(event: React.MouseEvent<HTMLDivElement>): void {
  (event.target as Element).closest(editableElementSelector) ||
    event.preventDefault();
}
/** 快捷面板里的图标按钮；disabledReason 同时作为禁用时的提示。 */
function QuickPanelIconButton({
  icon: icon,
  label: label,
  pressed: pressed,
  disabledReason: disabledReason,
  hint: hint,
  onClick: onClick,
}: QuickPanelIconButtonProps) {
  useUiLocale();
  return (
    <SessionStripButton
      icon={<PropertyOptionIcon icon={icon} />}
      aria-label={label}
      aria-pressed={pressed}
      title={(disabledReason ?? hint) as string | undefined}
      disabled={disabledReason !== undefined}
      onClick={onClick}
    />
  );
}
/** 边框样式、颜色、宽度与各边开关的弹层。 */
function BorderQuickPanel({
  style: style,
  width: width,
  sides: sides,
  color: color,
  onChange: onChange,
  onLive: onLive,
  onLiveEnd: onLiveEnd,
  supports: supports,
  widths: widths,
}: BorderQuickPanelProps) {
  useUiLocale();
  let nonzeroWidths =
      widths !== undefined
        ? borderSides
            .map((side) => widths.value[side] ?? 0)
            .filter((sideWidth) => sideWidth > 0)
        : [],
    hasMixedWidths = new Set(nonzeroWidths).size > 1,
    [isIndividualOpen, setIsIndividualOpen] = (0, react_mB.useState)(
      sides !== undefined || hasMixedWidths,
    ),
    isStyleNone = (style ?? "none") === "none",
    drawnSides = sides ?? borderSides,
    showsIndividualSides =
      supports.sides === true && (isIndividualOpen || sides !== undefined || hasMixedWidths),
    toggleSide = (toggledSide: string): void => {
      let nextSides = borderSides.filter(
        (side) =>
          side === toggledSide
            ? !drawnSides.includes(toggledSide)
            : drawnSides.includes(side),
      );
      onChange({
        sides: nextSides.length === borderSides.length ? undefined : nextSides,
      });
    },
    renderIndividualToggle = () => (
      <QuickPanelIconButton
        icon={borderSidesIcon}
        label={uiMessage("inspector.quickPanels.individualBorders")}
        pressed={showsIndividualSides}
        hint={
          widths !== undefined
            ? "Set each side\u2019s width"
            : "Choose which sides draw"
        }
        disabledReason={
          supports.sides === true ? (isStyleNone ? (uiMessage("inspector.quickPanels.pickABorderStyleFirst")) : (undefined)) : (supports.sides)
        }
        onClick={() => {
          showsIndividualSides
            ? (setIsIndividualOpen(false),
              (sides !== undefined || hasMixedWidths) &&
                onChange({
                  sides: undefined,
                }))
            : setIsIndividualOpen(true);
        }}
      />
    );
  return (
    <div
      className={quickPanelBodyClass}
      onMouseDown={preserveQuickPanelInputFocus}
      data-quick-panel={"border"}
    >
      <SegmentedControl
        aria-label={uiMessage("inspector.quickPanels.borderStyle")}
        fullWidth={true}
        value={style ?? "none"}
        onChange={(nextStyle: string): void =>
          onChange({
            style: nextStyle,
          })
        }
        segments={borderStyleOptions.map(
          (styleOption) => ({
            value: styleOption,
            ...(styleOption === "none"
              ? {
                  icon: "Prohibit",
                }
              : {
                  label: (
                    <jsx_os.Fragment>
                      <PropertyOptionIcon
                        icon={borderStyleGlyphs[styleOption]}
                      />
                      <span className={"sr-only"}>
                        {borderStyleLabels[styleOption]}
                      </span>
                    </jsx_os.Fragment>
                  ),
                }),
            tooltip: borderStyleLabels[styleOption],
            disabled: !supports.styles.includes(styleOption),
            disabledReason: supports.styleReason,
          }),
        )}
      />
      <fieldset
        disabled={isStyleNone}
        className={joinClassNames(
          "m-0 flex min-w-0 flex-col gap-1.5 border-0 p-0",
          isStyleNone && "opacity-60",
        )}
      >
        <div className={"min-w-0"}>{color}</div>
        <div
          className={"grid grid-cols-[1fr_1fr_auto] items-center gap-1.5"}
          role={"group"}
          aria-label={
            showsIndividualSides && widths !== undefined ? (uiMessage("inspector.quickPanels.sideWidths")) : (undefined)
          }
        >
          {showsIndividualSides && widths !== undefined ? (borderSideMenuOrder.map(
              (side, slotIndex) =>
                side === null ? (
                  slotIndex === 2 ? (
                    <react_mB.Fragment key={"toggle"}>
                      {renderIndividualToggle()}
                    </react_mB.Fragment>
                  ) : (
                    <span key={"gap"} />
                  )
                ) : (
                  <NumericInput
                    key={side}
                    prefix={borderSideInitials[side]}
                    aria-label={uiMessage("inspector.quickPanels.borderWidth", { side: String(borderSideLabels[side]) })}
                    title={
                      uiMessage("inspector.quickPanels.borderWidthPx0None", { side: String(borderSideLabels[side]) })
                    }
                    value={widths.value[side]}
                    min={0}
                    max={supports.widthMax}
                    step={1}
                    disabled={isStyleNone}
                    onValue={(sideWidth: number | undefined): void =>
                      widths.onChange({
                        [side]: sideWidth ?? 0,
                      })
                    }
                    onScrub={
                      widths.onLive
                        ? (sideWidth: number): void =>
                            widths.onLive?.({
                              [side]: sideWidth,
                            })
                        : undefined
                    }
                    onScrubEnd={widths.onLiveEnd}
                  />
                ),
            )) : (<jsx_os.Fragment>
              <div className={"col-span-2 min-w-0"}>
                <NumericInput
                  prefix={
                    <PropertyOptionIcon
                      icon={borderWeightIcon}
                    />
                  }
                  aria-label={uiMessage("inspector.quickPanels.borderWeight")}
                  unit={"px"}
                  title={uiMessage("inspector.quickPanels.borderWeight")}
                  value={hasMixedWidths ? undefined : width}
                  min={1}
                  max={supports.widthMax}
                  step={1}
                  clearable={!hasMixedWidths}
                  placeholder={hasMixedWidths ? (uiMessage("inspector.quickPanels.mixed")) : ("0")}
                  disabled={isStyleNone}
                  onValue={(nextWidth: number | undefined): void => {
                    (nextWidth !== undefined || !hasMixedWidths) &&
                      onChange({
                        width: nextWidth,
                      });
                  }}
                  onScrub={
                    onLive
                      ? (nextWidth: number): void =>
                          onLive?.({
                            width: nextWidth,
                          })
                      : undefined
                  }
                  onScrubEnd={onLiveEnd}
                />
              </div>
              {renderIndividualToggle()}
            </jsx_os.Fragment>)}
        </div>
        {showsIndividualSides && widths === undefined && (<div
            className={
              "grid grid-cols-4 gap-0.5 rounded-md bg-fill-field p-0.5"
            }
            role={"group"}
            aria-label={uiMessage("inspector.quickPanels.sides")}
          >
            {borderSides.map((side) => {
              let isDrawn = drawnSides.includes(side),
                isLastDrawnSide = isDrawn && drawnSides.length === 1;
              return (
                <SessionStripButton
                  key={side}
                  aria-label={uiMessage("inspector.quickPanels.border", { side: String(borderSideLabels[side]) })}
                  aria-pressed={isDrawn}
                  className={"justify-center"}
                  disabled={isStyleNone || isLastDrawnSide}
                  title={
                    isLastDrawnSide ? (uiMessage("inspector.quickPanels.setTheStyleToNone")) : (uiMessage("inspector.quickPanels.border", { side: String(borderSideLabels[side]) }))
                  }
                  onClick={() => toggleSide(side)}
                >
                  {borderSideInitials[side]}
                </SessionStripButton>
              );
            })}
          </div>)}
      </fieldset>
    </div>
  );
}
/** 单个圆角的数值输入。 */
function RadiusCornerInput(
  cornersBinding: SideWidthBinding,
  corner: string,
  maxRadius: number,
  fallbackRadius?: number,
) {
  useUiLocale();
  return (
    <NumericInput
      prefix={corner.toUpperCase()}
      aria-label={uiMessage("inspector.quickPanels.radius", { corner: String(radiusCornerLabels[corner]) })}
      title={uiMessage("inspector.quickPanels.radius", { corner: String(radiusCornerLabels[corner]) })}
      value={cornersBinding.value[corner]}
      min={0}
      max={maxRadius}
      step={1}
      clearable={true}
      placeholder={String(fallbackRadius ?? 0)}
      onValue={(cornerRadius: number | undefined): void =>
        cornersBinding.onChange({
          [corner]: cornerRadius,
        })
      }
      onScrub={
        cornersBinding.onLive
          ? (cornerRadius: number): void =>
              cornersBinding.onLive?.({
                [corner]: cornerRadius,
              })
          : undefined
      }
      onScrubEnd={cornersBinding.onLiveEnd}
    />
  );
}
/** 统一圆角或四角独立输入的弹层。 */
function RadiusQuickPanel({
  radius: radius,
  max: max,
  onChange: onChange,
  onLive: onLive,
  onLiveEnd: onLiveEnd,
  individualReason: individualReason,
  corners: corners,
}: RadiusQuickPanelProps) {
  useUiLocale();
  let hasMixedCorners =
      corners !== undefined &&
      new Set(
        radiusCorners.map((corner) => corners.value[corner]),
      ).size > 1,
    [isIndividualOpen, setIsIndividualOpen] = (0, react_mB.useState)(hasMixedCorners),
    showsIndividualCorners = corners !== undefined && isIndividualOpen,
    individualToggle = (
      <QuickPanelIconButton
        icon={cornerEachIcon}
        label={uiMessage("inspector.quickPanels.individualCorners")}
        pressed={showsIndividualCorners}
        hint={"Set each corner"}
        disabledReason={
          corners === undefined ? (individualReason ?? (uiMessage("inspector.quickPanels.oneRadiusForEveryCorner"))) : (undefined)
        }
        onClick={() => {
          showsIndividualCorners &&
            hasMixedCorners &&
            corners !== undefined &&
            onChange(
              Math.max(
                ...radiusCorners.map(
                  (corner) => corners.value[corner] ?? 0,
                ),
              ),
            );
          setIsIndividualOpen(!showsIndividualCorners);
        }}
      />
    );
  return (
    <div
      className={quickPanelBodyClass}
      onMouseDown={preserveQuickPanelInputFocus}
      data-quick-panel={"corner"}
    >
      {showsIndividualCorners && corners !== undefined ? (<div className={"grid grid-cols-[1fr_1fr_auto] items-center gap-1.5"}>
          {RadiusCornerInput(corners, "tl", max, radius)}
          {RadiusCornerInput(corners, "tr", max, radius)}
          {individualToggle}
          {RadiusCornerInput(corners, "bl", max, radius)}
          {RadiusCornerInput(corners, "br", max, radius)}
          <span />
        </div>) : (<div className={"flex items-center gap-1.5"}>
          <div className={"min-w-0 flex-1"}>
            <NumericInput
              aria-label={uiMessage("inspector.quickPanels.cornerRadius")}
              unit={"px"}
              title={uiMessage("inspector.quickPanels.cornerRadius")}
              value={hasMixedCorners ? undefined : radius}
              min={0}
              max={max}
              step={1}
              clearable={!hasMixedCorners}
              placeholder={hasMixedCorners ? (uiMessage("inspector.quickPanels.mixed")) : ("0")}
              onValue={onChange}
              onScrub={onLive}
              onScrubEnd={onLiveEnd}
            />
          </div>
          {individualToggle}
        </div>)}
    </div>
  );
}
/** 内边距与可选外边距的弹层。 */
function SpacingQuickPanel({
  padding: padding,
  max: max,
  onChange: onChange,
  onLive: onLive,
  onLiveEnd: onLiveEnd,
  margin: margin,
}: SpacingQuickPanelProps) {
  useUiLocale();
  return (
    <div
      className={quickPanelBodyClass}
      onMouseDown={preserveQuickPanelInputFocus}
      data-quick-panel={"spacing"}
    >
      <SpacingSidesEditor
        title={uiMessage("inspector.quickPanels.padding")}
        max={max}
        binding={{
          value: padding,
          onChange: onChange,
          onLive: onLive,
          onLiveEnd: onLiveEnd,
        }}
      />
      {margin !== undefined && (<SpacingSidesEditor
          title={uiMessage("inspector.quickPanels.margin")}
          max={margin.max ?? max}
          binding={margin}
        />)}
    </div>
  );
}
/** 统一编辑四边或左右/上下两侧的数值。 */
function SpacingSidesEditor({
  title: title,
  max: max,
  binding: binding,
}: {
  title: string;
  max: number;
  binding: SideWidthBinding;
}) {
  useUiLocale();
  let {
      value: sideValues,
      onChange: onSidesChange,
      onLive: onSidesLive,
      onLiveEnd: onSidesLiveEnd,
    } = binding,
    [isIndividualOpen, setIsIndividualOpen] = (0, react_mB.useState)(
      sideValues.left !== sideValues.right || sideValues.top !== sideValues.bottom,
    ),
    renderSideInput = (
      prefixLetter: string,
      sideLabel: string,
      sideKeys: string[],
    ): ReactNode => {
      let currentValues = sideKeys.map(
          (side: string): number | undefined => sideValues[side],
        ),
        isUniform = currentValues.every(
          (sideValue: number | undefined): boolean => sideValue === currentValues[0],
        ),
        spreadToSides = (nextValue: number | undefined): Record<string, number | undefined> =>
          Object.fromEntries(
            sideKeys.map((side: string): [string, number | undefined] => [side, nextValue]),
          );
      return (
        <NumericInput
          key={prefixLetter}
          prefix={prefixLetter}
          aria-label={((title) + (" ")) + (sideLabel)}
          title={((title) + (" ")) + (sideLabel)}
          value={isUniform ? currentValues[0] : undefined}
          placeholder={isUniform ? ("0") : (uiMessage("inspector.quickPanels.mixed"))}
          min={0}
          max={max}
          step={1}
          clearable={isUniform}
          onValue={(nextValue: number | undefined): void => {
            (nextValue !== undefined || isUniform) && onSidesChange(spreadToSides(nextValue));
          }}
          onScrub={
            onSidesLive
              ? (nextValue: number): void => onSidesLive?.(spreadToSides(nextValue))
              : undefined
          }
          onScrubEnd={onSidesLiveEnd}
        />
      );
    },
    individualToggle = (
      <QuickPanelIconButton
        icon={borderSidesIcon}
        label={uiMessage("inspector.quickPanels.individual", { property: String(title.toLowerCase()) })}
        pressed={isIndividualOpen}
        hint={"Set each side"}
        onClick={() => setIsIndividualOpen(!isIndividualOpen)}
      />
    );
  return (
    <div
      className={"flex flex-col gap-1.5"}
      role={"group"}
      aria-label={title}
    >
      <div className={quickPanelHintClass}>{title}</div>
      <div className={"grid grid-cols-[1fr_1fr_auto] items-center gap-1.5"}>
        {isIndividualOpen ? (<jsx_os.Fragment>
            {renderSideInput("T", "top", ["top"])}
            {renderSideInput("R", "right", ["right"])}
            {individualToggle}
            {renderSideInput("B", "bottom", ["bottom"])}
            {renderSideInput("L", "left", ["left"])}
            <span />
          </jsx_os.Fragment>) : (<jsx_os.Fragment>
            {renderSideInput("H", uiMessage("inspector.quickPanels.leftAndRight"), ["left", "right"])}
            {renderSideInput("V", uiMessage("inspector.quickPanels.topAndBottom"), ["top", "bottom"])}
            {individualToggle}
          </jsx_os.Fragment>)}
      </div>
    </div>
  );
}
export {
  BorderQuickPanel,
  borderSideInitials,
  borderSideLabels,
  borderSideMenuOrder,
  borderSides,
  borderStyleGlyphs,
  borderStyleLabels,
  borderStyleOptions,
  jsx_os,
  preserveQuickPanelInputFocus,
  quickPanelBodyClass,
  quickPanelHintClass,
  QuickPanelIconButton,
  quickPanelPopoverOptions,
  RadiusCornerInput,
  radiusCornerLabels,
  radiusCorners,
  RadiusQuickPanel,
  react_mB,
  SpacingQuickPanel,
  SpacingSidesEditor,
};

/** 等图标常量所在模块求值完成后填入边框样式图标；返回清理函数。 */
// 保留 install（spec 例外 ② 跨模块读取：读取其他模块的 strokeSolidIcon、strokeDashedIcon、strokeDottedIcon）
export function installPropertiesQuickPanels(): () => void {
  return () => {
    borderStyleGlyphs = {
      solid: strokeSolidIcon,
      dashed: strokeDashedIcon,
      dotted: strokeDottedIcon,
    };
  };
}
