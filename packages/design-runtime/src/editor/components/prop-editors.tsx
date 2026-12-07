import { uiMessage } from '@minedesign/contracts/ui-messages';
import { useUiLocale } from '../../ui-locale.ts';
import { TextInput } from "@minedesign/cds/components/text-input";
import { cn } from "@minedesign/cds/theme/class-names";
import { designSystemColorOptions, useDesignSystems } from "../../design-system/store";
import { hsvaToRgbaHex, parseHsvaColor } from "../color/picker-primitives";
import { getSupportedTool, isToolNameList, reactForPropColorInput } from "../inspector/context-part-2";
import { PropertiesRowsLimit, PropertyBooleanRow, PropertyEnumRow, PropertyHexRow, PropertyNumberRow, PropertyRangeRow, PropertySelectRow, PropertyTextRow } from "../properties/rows";
import { sanitizeCssBackground, sanitizeCssColor } from "../../platform/css-sanitization";
import type { PropMetadata } from "./props";

/** 一个枚举或颜色选项在面板里的显示形态。 */
export interface PropOptionItem {
  value: unknown;
  label: string;
}

interface PropColorOption {
  name?: unknown;
  value: string;
  label?: unknown;
}

export interface PropPaletteCardsProps {
  options: unknown[];
  value: unknown;
  onChange(value: unknown): void;
  size?: "card" | "row";
  "aria-label"?: string;
}

export interface PropRangeInputProps {
  name: string;
  cur: unknown;
  min: number;
  max: number;
  step: number;
  unit?: string;
  onChange(value: number): void;
  onReset?(): void;
}

export interface PropColorInputProps {
  name: string;
  cur: unknown;
  swatches: string[];
  onChange(value: unknown): void;
  onReset?(): void;
  tweak?: boolean;
}

export interface ComponentPropInputProps {
  name: string;
  meta: PropMetadata;
  value: unknown;
  onChange(value: unknown): void;
  onReset?(): void;
  tweak?: boolean;
  unsetHint?: string;
}

const ComponentsPropEditorsDataTweakPopupConfig = {
  "data-tweak-popup": "",
};
const ComponentsPropEditorsPattern = /^#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i;
const ComponentsPropEditors234Config: Record<number, number> = {
  2: 12,
  3: 7,
  4: 4,
};

/** 把基本类型属性值转成显示文本；对象与空值显示为空。 */
function primitivePropText(value: unknown): string {
  return value == null || typeof value == "object" ? "" : String(value);
}
/** 把数字或数字文本读成有限数字；其他值返回 undefined。 */
function numericPropValue(value: unknown): number | undefined {
  if (typeof value == "number")
    return Number.isFinite(value) ? value : undefined;
  if (typeof value == "string" && value.trim() !== "") {
    let parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : undefined;
  }
}
/** 从步长文本读出小数位数；科学计数法按 0 位处理。 */
function propStepDecimalPlaces(step: unknown): number {
  let stepText = String(step),
    dotIndex = stepText.indexOf(".");
  return dotIndex === -1 || stepText.includes("e") ? 0 : stepText.length - dotIndex - 1;
}
/** 把数值按步长对齐并限制在 min 与 max 之间；步长不为正时只限制范围。 */
function clampPropStep(
  value: number,
  min: number,
  max: number,
  step: number,
): number {
  if (!(step > 0)) return Math.min(max, Math.max(min, value));
  let decimals = Math.max(
      propStepDecimalPlaces(step),
      propStepDecimalPlaces(min),
    ),
    snapped = Number(
      (Math.round((value - min) / step) * step + min).toFixed(
        decimals,
      ),
    );
  return Math.min(max, Math.max(min, snapped));
}
/** 把枚举选项整理成统一的 value/label 显示项。 */
function propOptionItems(options: unknown): PropOptionItem[] {
  return ((options ?? []) as unknown[]).map(
    (option: unknown): PropOptionItem =>
      option != null && typeof option == "object" && "value" in option
        ? {
            value: (option as { value: unknown; label?: unknown }).value,
            label: String((option as { value: unknown; label?: unknown }).label ?? (option as { value: unknown }).value),
          }
        : {
            value: option,
            label: String(option),
          },
  );
}
/** 十六进制颜色是否偏亮，决定选中勾用黑还是白。 */
function isLightHexColor(hex: string): boolean {
  let digits = hex.replace("#", ""),
    fullHex =
      digits.length === 3
        ? digits.replace(/./g, (digit: string): string => digit + digit)
        : digits.padEnd(6, "0"),
    rgb = parseInt(fullHex.slice(0, 6), 16);
  if (Number.isNaN(rgb)) return true;
  let red = (rgb >> 16) & 255,
    green = (rgb >> 8) & 255,
    blue = rgb & 255;
  return red * 299 + green * 587 + blue * 114 > 148e3;
}
/** 多色块调色板；每个选项可以是单个颜色或一组颜色。 */
function PropPaletteCards({
  options: options,
  value: value,
  onChange: onChange,
  size = "card",
  "aria-label": ariaLabel,
}: PropPaletteCardsProps) {
  useUiLocale();
  let toKey = (option: unknown): string =>
      String(JSON.stringify(option)).toLowerCase(),
    selectedKey = toKey(value),
    isRowSize = size === "row";
  return (
    <div
      className={cn(
        "flex min-w-0 flex-1 gap-1.5",
        isRowSize && "flex-wrap gap-1 py-0.5",
      )}
      role={"radiogroup"}
      aria-label={ariaLabel}
    >
      {options.map((option: unknown, index: number) => {
        let colors = (Array.isArray(option) ? option : [option]).map(
            String,
          ),
          [mainColor = "#000", ...sideColors] = colors,
          visibleSideColors = sideColors.slice(0, isRowSize ? 3 : 4),
          isSelected = toKey(option) === selectedKey;
        return (
          <button
            key={index}
            type={"button"}
            role={"radio"}
            aria-checked={isSelected}
            aria-label={colors.join(", ")}
            title={colors.join(" \xB7 ")}
            onClick={() => onChange(option)}
            className={cn(
              "relative min-w-0 cursor-default overflow-hidden border-0 p-0",
              isRowSize
                ? "h-control basis-[calc((100%-0.5rem)/3)] rounded pointer-coarse:h-10"
                : "h-[46px] flex-1 rounded-md",
              "transition-[transform,box-shadow] duration-[120ms] ease-[cubic-bezier(.3,.7,.4,1)]",
              isSelected
                ? "shadow-[0_0_0_1.5px_var(--cds-text-primary),0_2px_6px_rgba(0,0,0,0.15)]"
                : cn(
                    "shadow-card-ring hover:shadow-field-hover",
                    !isRowSize && "hover:-translate-y-px",
                  ),
            )}
            style={{
              background: sanitizeCssBackground(mainColor),
            }}
          >
            {visibleSideColors.length > 0 && (<span
                className={
                  "absolute inset-y-0 right-0 flex w-[34%] flex-col shadow-[-1px_0_0_rgba(0,0,0,0.1)]"
                }
              >
                {visibleSideColors.map(
                  (sideColor, sideIndex) => (
                    <i
                      key={sideIndex}
                      className={cn(
                        "flex-1",
                        sideIndex > 0 &&
                          "shadow-[0_-1px_0_color-mix(in_srgb,var(--cds-text-primary)_18%,transparent)]",
                      )}
                      style={{
                        background: sanitizeCssBackground(
                          sideColor,
                        ),
                      }}
                    />
                  ),
                )}
              </span>)}
            {isSelected && (<svg
                viewBox={"0 0 14 14"}
                aria-hidden={"true"}
                className={cn(
                  "absolute drop-shadow-[0_1px_1px_rgba(0,0,0,0.3)]",
                  isRowSize
                    ? "left-1 top-1 h-[11px] w-[11px]"
                    : "left-1.5 top-1.5 h-[13px] w-[13px]",
                )}
              >
                <path
                  d={"M3 7.2 5.8 10 11 4.2"}
                  fill={"none"}
                  strokeWidth={"2.2"}
                  strokeLinecap={"round"}
                  strokeLinejoin={"round"}
                  stroke={
                    isLightHexColor(mainColor) ? "rgba(0,0,0,.78)" : "#fff"
                  }
                />
              </svg>)}
          </button>
        );
      })}
    </div>
  );
}
/** 选项里有多色数组时用调色板卡片，否则用单色输入。 */
function propColorEditorKind(items: unknown[]): "palette-cards" | "color-well" {
  return items.length > 0 &&
    !items.every((option: unknown): boolean => typeof option == "string")
    ? "palette-cards"
    : "color-well";
}
/** 把颜色归一成 rgba 十六进制文本。 */
function canonicalPropHexColor(color: string): string {
  return hsvaToRgbaHex(parseHsvaColor(color));
}
/** 为每个颜色生成可比较的键；无法唯一标识的颜色用占位键。 */
function propColorOptionKeys(colors: string[]): string[] {
  return colors.map((color: string, index: number): string => {
    let trimmed = color.trim();
    return ComponentsPropEditorsPattern.test(trimmed)
      ? canonicalPropHexColor(trimmed)
      : /\bvar\s*\(/i.test(trimmed)
        ? `\0unkeyable-${index}`
        : /^(?:inherit|initial|unset|revert|revert-layer|currentcolor)$/i.test(
              trimmed,
            )
          ? `\0unkeyable-${index}`
          : typeof CSS !== "undefined" &&
              typeof CSS.supports == "function" &&
              CSS.supports("color", trimmed)
            ? canonicalPropHexColor(trimmed)
            : `\0unkeyable-${index}`;
  });
}
/** 从归一颜色找回原始选项；找不到时返回小写颜色。 */
function restorePropColorOption(
  swatches: string[],
  swatchKeys: string[],
  pickedColor: string,
): string {
  let keyIndex = swatchKeys.indexOf(canonicalPropHexColor(pickedColor));
  return keyIndex >= 0 ? swatches[keyIndex] : pickedColor.toLowerCase();
}
/** 把设计系统颜色并入画板色板，并标注来源。 */
function designSystemPropColorOptions(
  swatches: string[],
  swatchKeys: string[],
  designSystems: unknown,
): Array<string | PropColorOption> {
  let systemOptions = designSystemColorOptions(designSystems) as Array<{
      name?: unknown;
      value: string;
      label?: unknown;
    }>,
    entries = new Map<string, unknown>();
  for (let systemOption of systemOptions) {
    if (
      typeof systemOption == "string" ||
      !ComponentsPropEditorsPattern.test(systemOption.value) ||
      parseHsvaColor(systemOption.value).a < 1
    )
      continue;
    let hex = canonicalPropHexColor(systemOption.value);
    entries.has(hex) || entries.set(hex, systemOption.label ?? systemOption.name);
  }
  return [
    ...swatches.map((swatch: string, index: number): string | PropColorOption => {
      let label = ComponentsPropEditorsPattern.test(swatch.trim())
        ? entries.get(swatchKeys[index])
        : undefined;
      return label === undefined
        ? swatch
        : {
            name: swatch,
            value: swatch,
            label: label,
          };
    }),
    ...systemOptions,
  ];
}
/** 带刻度对齐的 range 属性输入。 */
function PropRangeInput({
  name: name,
  cur: cur,
  min: minValue,
  max: max,
  step: step,
  unit: unit,
  onChange: onChange,
  onReset: onReset,
}: PropRangeInputProps) {
  useUiLocale();
  let currentValue = numericPropValue(cur) ?? minValue,
    lastValueRef = reactForPropColorInput.useRef(currentValue);
  lastValueRef.current = currentValue;
  return (
    <PropertyRangeRow
      label={name}
      value={currentValue}
      min={minValue}
      max={max}
      step={step}
      unit={unit}
      onValue={(nextValue: number): void => {
        let clamped = clampPropStep(nextValue, minValue, max, step);
        clamped !== lastValueRef.current &&
          ((lastValueRef.current = clamped), onChange(clamped));
      }}
      onReset={onReset}
    />
  );
}
/** 颜色属性输入：保留画板色板并合并设计系统色板。 */
function PropColorInput({
  name: name,
  cur: cur,
  swatches: swatches,
  onChange: onChange,
  onReset: onReset,
  tweak: tweak,
}: PropColorInputProps) {
  useUiLocale();
  let trimmed = typeof cur == "string" ? cur.trim() : "",
    validColor =
      trimmed !== "" && sanitizeCssColor(trimmed) === trimmed
        ? trimmed
        : undefined,
    stableSwatches = reactForPropColorInput.useMemo(
      () => swatches,
      [swatches.join("\0"), swatches.length],
    ),
    swatchKeys = reactForPropColorInput.useMemo(
      () => propColorOptionKeys(stableSwatches),
      [stableSwatches],
    ),
    designSystems = useDesignSystems(),
    allSwatches = reactForPropColorInput.useMemo(
      () => designSystemPropColorOptions(stableSwatches, swatchKeys, designSystems),
      [stableSwatches, swatchKeys, designSystems],
    );
  return (
    <PropertyHexRow
      label={name}
      value={validColor}
      swatches={allSwatches}
      onReset={onReset}
      popupAttrs={
        tweak ? ComponentsPropEditorsDataTweakPopupConfig : undefined
      }
      onChange={(pickedColor: string | undefined): void => {
        pickedColor !== undefined &&
          onChange(restorePropColorOption(stableSwatches, swatchKeys, pickedColor));
      }}
    />
  );
}
/** 选项数量与标签长度是否适合分段控件。 */
function propOptionsFitSegments(items: PropOptionItem[]): boolean {
  return items.length < 2 || items.length > PropertiesRowsLimit
    ? false
    : items.reduce(
        (maxLength: number, item: PropOptionItem): number =>
          Math.max(maxLength, item.label.length),
        0,
      ) <= (ComponentsPropEditors234Config[items.length] ?? 0);
}
/** 按属性元数据选择并渲染对应的属性编辑器。 */
function ComponentPropInput({
  name: name,
  meta: meta,
  value: value,
  onChange: onChange,
  onReset: onReset,
  tweak = false,
  unsetHint: unsetHint,
}: ComponentPropInputProps) {
  useUiLocale();
  let currentValue =
    value === undefined &&
    (unsetHint === undefined || meta.editor === "boolean")
      ? meta.default
      : value;
  switch (meta.editor) {
    case "boolean":
      return (
        <PropertyBooleanRow
          label={name}
          checked={!!currentValue}
          onChange={onChange}
          onReset={onReset}
        />
      );
    case "int":
    case "float": {
      let isInt = meta.editor === "int",
        step = isInt
          ? Math.max(1, Math.trunc((meta.step ?? 1) as number))
          : ((meta.step ?? 1) as number);
      return (
        <PropertyNumberRow
          label={name}
          value={numericPropValue(currentValue)}
          min={meta.min as number | undefined}
          max={meta.max as number | undefined}
          step={step}
          smallStep={isInt ? step : undefined}
          unit={meta.unit as React.ReactNode}
          placeholder={unsetHint}
          clearable={true}
          onValue={(nextValue: number | undefined): void => {
            if (nextValue === undefined) return onChange(undefined);
            onChange(isInt ? Math.trunc(nextValue) : nextValue);
          }}
          onReset={onReset}
        />
      );
    }
    case "range":
      return (
        <PropRangeInput
          name={name}
          cur={currentValue}
          min={(meta.min ?? 0) as number}
          max={(meta.max ?? 100) as number}
          step={(meta.step ?? 1) as number}
          unit={meta.unit as string | undefined}
          onChange={onChange}
          onReset={onReset}
        />
      );
    case "color": {
      let colorOptions = (
        Array.isArray(meta.options) ? meta.options : []
      ).slice(0, 64);
      return propColorEditorKind(colorOptions) === "palette-cards" ? (
        <PropertyTextRow label={name} onReset={onReset}>
          <PropPaletteCards
            size={"row"}
            aria-label={name}
            options={colorOptions}
            value={currentValue}
            onChange={onChange}
          />
        </PropertyTextRow>
      ) : (
        <PropColorInput
          name={name}
          cur={currentValue}
          swatches={colorOptions as string[]}
          onChange={onChange}
          onReset={onReset}
          tweak={tweak}
        />
      );
    }
    case "enum": {
      let optionItems = propOptionItems(meta.options),
        selectItems = optionItems.map(
          (item: PropOptionItem, index: number): { value: string; label: string } => ({
            value: String(index),
            label: item.label,
          }),
        ),
        selectedValue =
          currentValue ?? (unsetHint === undefined ? optionItems[0]?.value : undefined),
        selectedIndex = optionItems.findIndex(
          (item: PropOptionItem): boolean => item.value === selectedValue,
        );
      selectedIndex < 0 &&
        (selectedIndex = optionItems.findIndex(
          (item: PropOptionItem): boolean =>
            String(item.value) === primitivePropText(selectedValue),
        ));
      let handleSelect = (indexText: string): void => {
        let chosenItem = optionItems[Number(indexText)];
        chosenItem !== undefined && onChange(chosenItem.value);
      };
      if (
        propOptionsFitSegments(optionItems) &&
        !(unsetHint !== undefined && currentValue === undefined)
      )
        return (
          <PropertyEnumRow
            label={name}
            options={selectItems}
            popupAttrs={
              tweak ? ComponentsPropEditorsDataTweakPopupConfig : undefined
            }
            value={String(selectedIndex)}
            onChange={handleSelect}
            onReset={onReset}
          />
        );
      let isToolList = isToolNameList(
          optionItems.map((item: PropOptionItem): unknown => item.value),
        ),
        selectItemsWithIcons = isToolList
          ? selectItems.map(
              (item: { value: string; label: string }, index: number): {
                value: string;
                label: string;
                icon: unknown;
              } => ({
                ...item,
                icon:
                  getSupportedTool(optionItems[index].value) ??
                  null,
              }),
            )
          : selectItems;
      return (
        <PropertySelectRow
          label={name}
          options={selectItemsWithIcons}
          popupAttrs={
            tweak ? ComponentsPropEditorsDataTweakPopupConfig : undefined
          }
          value={selectedIndex < 0 ? "" : String(selectedIndex)}
          placeholder={
            currentValue === undefined && unsetHint !== undefined ? (undefined) : (primitivePropText(selectedValue))
          }
          hint={unsetHint}
          searchable={selectItems.length > 12}
          searchLabel={isToolList ? "Search icons" : undefined}
          onChange={handleSelect}
          onReset={onReset}
        />
      );
    }
    default:
      return (
        <PropertyTextRow
          label={name}
          onReset={onReset}
          onPress={(element: Element) =>
            element.querySelector("input")?.focus()
          }
        >
          <TextInput
            aria-label={name}
            value={primitivePropText(currentValue)}
            onChange={(event) =>
              onChange(event.target.value)
            }
          />
        </PropertyTextRow>
      );
  }
}
export {
  canonicalPropHexColor,
  clampPropStep,
  ComponentPropInput,
  ComponentsPropEditors234Config,
  ComponentsPropEditorsDataTweakPopupConfig,
  ComponentsPropEditorsPattern,
  designSystemPropColorOptions,
  isLightHexColor,
  numericPropValue,
  primitivePropText,
  propColorEditorKind,
  PropColorInput,
  propColorOptionKeys,
  propOptionItems,
  propOptionsFitSegments,
  PropPaletteCards,
  PropRangeInput,
  propStepDecimalPlaces,
  restorePropColorOption,
};
