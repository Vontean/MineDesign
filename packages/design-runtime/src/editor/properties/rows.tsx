import { useUiLocale } from '../../ui-locale.ts';
import { uiMessage } from '@minedesign/contracts/ui-messages';
import type * as React from "react";
import { Button } from "@minedesign/cds/button/button";
import { Icon } from "@minedesign/cds/components/icon";
import { SegmentedControl } from "@minedesign/cds/components/selection-points";
import { Switch } from "@minedesign/cds/components/switch";
import { CdsRoot } from "@minedesign/cds/theme/root";
import { preventInputEnterSubmit } from "../chrome/focus";
import { joinClassNames } from "../chrome/overlay-state";
import { EditorPopover } from "../chrome/popover";
import { CloseValue, MixedValue } from "../color/contrast-copy";
import { ContrastMark, summarizeContrastResults } from "../color/contrast-ui";
import { evaluateColorContrast } from "../color/contrast";
import { hsvaToRgbHex, parseHsvaColor } from "../color/picker-primitives";
import { ColorPickerConstant, ColorPickerLabel } from "../color/picker";
import { ColorPickerWithSwatches } from "./color-picker";
import type { ColorKindConfig, ColorSwatchSource } from "./color-swatches";
import { NumericInput } from "./numeric-input";
import { captureNumericPointer, stepNumericValue, useNumericScrub } from "./numeric-scrubber";
import { isNestedPropertyControl, colorSwatchClassName, PropertyColorWell, PropertyPickerButton } from "./primitives";
import { PropertyRow } from "./row";
import type { PropertySelectOption } from "./select";
import { PropertySelect } from "./select";
import * as jsxPropertiesColorPicker from "react/jsx-runtime";
import * as reactPropertiesSection from "react";

/** 枚举行使用分段控件时最多容纳的选项数；超过则改用下拉。 */
const PropertiesRowsLimit = 4;
/** 识别十六进制或 rgba() 颜色文本；输入非字符串时由 test 按原语义处理。 */
const PropertiesRowsRgbaPattern = /^(?:#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})|rgba?\(\s*[\d.]+[\s,]+[\d.]+[\s,]+[\d.]+(?:[\s,/]+[\d.]+)?\s*\))$/i;

/** 只读事件接口：用于需要阻止默认行为的处理函数。 */
interface PreventDefaultEvent {
  preventDefault(): void;
}

/** 阻止事件的默认行为，返回无；事件对象必须提供 preventDefault。 */
const PropertiesRowsPreventDefault = (event: PreventDefaultEvent): void => {
  event.preventDefault();
};

/** 通用属性面板根节点 props：接受普通 div 属性，交给内部容器渲染。 */
interface PropertyPanelRootProps extends React.HTMLAttributes<HTMLDivElement> {
  className?: string;
}

/** 渲染属性面板的根容器，返回套用紧凑密度主题的 React 节点。 */
function PropertyPanelRoot({
  className: className,
  children: children,
  ...props
}: PropertyPanelRootProps) {
  useUiLocale();
  return (
    <CdsRoot
      density={"compact"}
      render={
        <div
          className={joinClassNames(
            "flex flex-col",
            "[--prop-row-h:32px] pointer-coarse:[--prop-row-h:40px]",
            className,
          )}
          {...props}
        />
      }
    >
      {children}
    </CdsRoot>
  );
}
/** 文本属性行 props：标签、重置与按压缩放回调以及行尾内容。 */
interface PropertyTextRowProps {
  label?: React.ReactNode;
  onReset?(): void;
  title?: string;
  description?: React.ReactNode;
  onPress?(element: HTMLElement): void;
  disabled?: boolean;
  trailing?: React.ReactNode;
  children?: React.ReactNode;
}

/** 渲染文本属性行，返回带标签与可选行尾的 React 节点。 */
function PropertyTextRow({
  label: label,
  onReset: onReset,
  title: title,
  description: description,
  onPress: onPress,
  disabled: isDisabled,
  trailing: trailing,
  children: children,
}: PropertyTextRowProps) {
  useUiLocale();
  return (
    <PropertyRow
      label={label}
      onReset={onReset}
      onPress={onPress}
      disabled={isDisabled}
      title={title}
      description={description}
      trailing={trailing}
    >
      {children}
    </PropertyRow>
  );
}
/** 数字属性行 props：数值、步进、单位选择与拖拽回调。 */
interface PropertyNumberRowProps {
  key?: React.Key;
  label?: string;
  value?: number;
  onValue(value?: number): void;
  onScrub?(value?: number): void;
  onScrubEnd?(): void;
  min?: number;
  max?: number;
  step?: number;
  smallStep?: number;
  placeholder?: string;
  hint?: string;
  emptyStepFrom?: number | null;
  clearable?: boolean;
  prefix?: React.ReactNode;
  unit?: React.ReactNode;
  units?: readonly string[];
  onUnit?(unit: string): void;
  mixed?: boolean;
  adornment?: React.ReactNode;
  trailing?: React.ReactNode;
  onReset?(): void;
  disabled?: boolean;
  title?: string;
  description?: React.ReactNode;
}

/** 渲染数字属性行，返回数字输入与可选的单位选择器。 */
function PropertyNumberRow({
  label: label,
  value: currentValue,
  onValue: onValue,
  onScrub: onScrub,
  onScrubEnd: onScrubEnd,
  min: minValue,
  max: max,
  step: step,
  smallStep: smallStep,
  placeholder: placeholder,
  hint: hint,
  emptyStepFrom: emptyStepFrom,
  clearable: clearable,
  prefix: prefix,
  unit: unit,
  units: units,
  onUnit: onUnit,
  mixed: mixed,
  adornment: adornment,
  trailing: trailing,
  onReset: onReset,
  disabled: isDisabled,
  title: title,
  description: description,
}: PropertyNumberRowProps) {
  useUiLocale();
  let justScrubbedRef = (0, reactPropertiesSection.useRef)(false),
    handleScrubEnd = () => {
      justScrubbedRef.current = true;
      setTimeout(() => {
        justScrubbedRef.current = false;
      }, 0);
      onScrubEnd?.();
    },
    placeholderNumber =
      onScrub &&
      emptyStepFrom !== null &&
      placeholder !== undefined &&
      /^-?\d+(\.\d+)?$/.test(placeholder)
        ? Number(placeholder)
        : undefined,
    scrubBaseValue =
      currentValue ??
      (typeof emptyStepFrom == "number" && Number.isFinite(emptyStepFrom)
        ? emptyStepFrom
        : placeholderNumber),
    canScrub = !isDisabled && !mixed && scrubBaseValue !== undefined,
    startScrub = useNumericScrub({
      value: scrubBaseValue ?? NaN,
      step: step,
      min: minValue,
      max: max,
      disabled: !canScrub,
      onScrub: (scrubbedValue?: number): void => (onScrub ?? onValue)(scrubbedValue),
      onScrubEnd: handleScrubEnd,
    }),
    hasUnitSelect = units !== undefined && onUnit !== undefined;
  return (
    <PropertyRow
      label={label}
      title={title}
      description={description}
      disabled={isDisabled}
      onReset={onReset}
      trailing={trailing}
      labelProps={{
        onMouseDown: canScrub ? startScrub : undefined,
        onPointerDown: canScrub ? captureNumericPointer : undefined,
        className: canScrub ? "cursor-ew-resize" : undefined,
      }}
      onPress={(element: Element) => {
        justScrubbedRef.current || element.querySelector("input")?.focus();
      }}
    >
      <NumericInput
        aria-label={label}
        prefix={prefix}
        unit={hasUnitSelect ? undefined : unit}
        value={currentValue}
        onValue={onValue}
        onScrub={onScrub}
        onScrubEnd={handleScrubEnd}
        min={minValue}
        max={max}
        step={step}
        smallStep={smallStep}
        placeholder={placeholder}
        hint={hint}
        emptyStepFrom={emptyStepFrom}
        clearable={clearable}
        mixed={mixed}
        disabled={isDisabled}
      />
      {hasUnitSelect ? (<PropertySelect
          compact={true}
          aria-label={uiMessage("inspector.rows.unitForProperty", { label: String(label) })}
          title={uiMessage("inspector.rows.unit")}
          items={units!.map(
            (unitOption: string): { value: string; label: string } => ({
              value: unitOption,
              label: unitOption,
            }),
          )}
          value={(unit as string) ?? units![0] ?? null}
          onChange={onUnit!}
          disabled={isDisabled}
          align={"end"}
        />) : (null)}
      {adornment}
    </PropertyRow>
  );
}
/**
 * 把数值映射到 0–1 的区间比例。
 * 输入为当前值、最小值、最大值；max ≤ min 时返回 0。
 * 缺少数值参与运算时返回 NaN，不抛错。
 */
function rangeFraction(
  currentValue?: number,
  minValue?: number,
  maxValue?: number,
): number {
  return maxValue! <= minValue!
    ? 0
    : Math.max(0, Math.min(1, (currentValue! - minValue!) / (maxValue! - minValue!)));
}
/**
 * 把 0–1 的比例换算成区间内的数值，并按步长与小数精度取整。
 * fraction 会被夹到 0–1；step 为 0 或未给出时直接返回未取整结果。
 * 结果再被 min/max 夹住；缺少数值时返回 NaN，不抛错。
 */
function rangeValue(
  fraction?: number,
  minValue?: number,
  maxValue?: number,
  step?: number,
): number {
  let rawValue =
    minValue! + Math.max(0, Math.min(1, fraction!)) * (maxValue! - minValue!);
  if (!step || step <= 0) return rawValue;
  let snapped =
      Math.round((rawValue - minValue!) / step) * step + minValue!,
    countDecimals = (numericValue?: number): number => {
      let text = String(numericValue),
        dotIndex = text.indexOf(".");
      return dotIndex === -1 ? 0 : text.length - dotIndex - 1;
    },
    precision = Math.max(countDecimals(step), countDecimals(minValue)),
    rounded = precision === 0 ? snapped : Number(snapped.toFixed(precision));
  return Math.max(minValue!, Math.min(maxValue!, rounded));
}
/** 范围属性行 props：最小/最大/步长、实时拖动回调与混选状态。 */
interface PropertyRangeRowProps {
  label?: string;
  value?: number;
  onValue(value: number): void;
  onLive?(value: number): void;
  onLiveEnd?(value?: number): void;
  min?: number;
  max?: number;
  step?: number;
  unit?: React.ReactNode;
  adornment?: React.ReactNode;
  mixed?: boolean;
  onReset?(): void;
  disabled?: boolean;
  title?: string;
  description?: React.ReactNode;
}

/** 渲染带滑块的数字范围行，返回数字输入与可拖拽轨道。 */
function PropertyRangeRow({
  label: label,
  value: currentValue,
  onValue: onValue,
  onLive: onLive,
  onLiveEnd: onLiveEnd,
  min: minValue = 0,
  max = 100,
  step = 1,
  unit: unit,
  adornment: adornment,
  mixed = false,
  onReset: onReset,
  disabled: isDisabled,
  title: title,
  description: description,
}: PropertyRangeRowProps) {
  useUiLocale();
  let cleanupCallbacksRef = (0, reactPropertiesSection.useRef)(new Set<() => void>()),
    latestLiveEndRef = (0, reactPropertiesSection.useRef)(onLiveEnd);
  latestLiveEndRef.current = onLiveEnd;
  let latestValueRef = (0, reactPropertiesSection.useRef)(currentValue);
  (0, reactPropertiesSection.useEffect)(
    () => () => {
      for (let cleanup of cleanupCallbacksRef.current) cleanup();
      cleanupCallbacksRef.current.clear();
    },
    [],
  );
  let handlePointerDown = (event: React.PointerEvent<HTMLDivElement>): void => {
      if (isDisabled || event.button !== 0) return;
      let currentTarget = event.currentTarget,
        bounds = currentTarget.getBoundingClientRect(),
        pointerId = event.pointerId;
      try {
        currentTarget.setPointerCapture(pointerId);
      } catch {}
      currentTarget.focus();
      let lastValue = currentValue,
        hasChanged = false,
        applyPosition = (clientX?: number): void => {
          let newValue = rangeValue(
            (clientX! - bounds.left - 6) / (bounds.width - 12),
            minValue,
            max,
            step,
          );
          newValue !== lastValue &&
            ((lastValue = newValue), (hasChanged = true), (onLive ?? onValue)(newValue));
        };
      applyPosition(event.clientX);
      let handlePointerMove = (moveEvent: PointerEvent): void => {
          moveEvent.pointerId === pointerId && applyPosition(moveEvent.clientX);
        },
        removeWindowListeners = (): void => {
          window.removeEventListener("pointermove", handlePointerMove);
          window.removeEventListener("pointerup", handlePointerEnd);
          window.removeEventListener("pointercancel", handlePointerEnd);
        },
        finishDrag = (): void => {
          cleanupCallbacksRef.current.delete(finishDrag);
          removeWindowListeners();
          hasChanged && ((hasChanged = false), latestLiveEndRef.current?.(lastValue));
        },
        handlePointerEnd = (endEvent: PointerEvent): void => {
          endEvent.pointerId === pointerId && finishDrag();
        };
      window.addEventListener("pointermove", handlePointerMove);
      window.addEventListener("pointerup", handlePointerEnd);
      window.addEventListener("pointercancel", handlePointerEnd);
      cleanupCallbacksRef.current.add(finishDrag);
    },
    handleKeyDown = (event: React.KeyboardEvent<HTMLDivElement>): void => {
      if (isDisabled) return;
      let nextValue: number | undefined;
      if (event.key === "ArrowRight" || event.key === "ArrowUp")
        nextValue = stepNumericValue(currentValue!, 1, event, {
          step: step,
          min: minValue,
          max: max,
        });
      else if (event.key === "ArrowLeft" || event.key === "ArrowDown")
        nextValue = stepNumericValue(currentValue!, -1, event, {
          step: step,
          min: minValue,
          max: max,
        });
      else if (event.key === "Home") nextValue = minValue;
      else if (event.key === "End") nextValue = max;
      else if (event.key === " ") {
        event.preventDefault();
        return;
      }
      nextValue !== undefined &&
        (event.preventDefault(), nextValue !== currentValue && onValue(nextValue));
    },
    thumbFraction = rangeFraction(currentValue, minValue, max);
  return (
    <PropertyRow
      label={label}
      title={title}
      description={description}
      disabled={isDisabled}
      onReset={onReset}
    >
      <div className={"w-[68px] shrink-0"}>
        <NumericInput
          aria-label={label}
          value={mixed ? undefined : currentValue}
          mixed={mixed}
          emptyStepFrom={mixed ? null : undefined}
          onValue={(enteredValue?: number): void => {
            enteredValue !== undefined && onValue(enteredValue);
          }}
          onScrub={(scrubbedValue?: number): void => {
            latestValueRef.current = scrubbedValue;
            (onLive ?? onValue)(scrubbedValue as number);
          }}
          onScrubEnd={() => latestLiveEndRef.current?.(latestValueRef.current)}
          min={minValue}
          max={max}
          step={step}
          scrubOrigin={minValue}
          unit={unit}
          steppers={false}
          disabled={isDisabled}
        />
      </div>
      <div
        role={"slider"}
        aria-label={label}
        aria-valuemin={minValue}
        aria-valuemax={max}
        aria-valuenow={mixed ? undefined : currentValue}
        aria-valuetext={mixed ? MixedValue : undefined}
        aria-disabled={isDisabled || undefined}
        tabIndex={isDisabled ? -1 : 0}
        onPointerDown={handlePointerDown}
        onKeyDown={handleKeyDown}
        className={
          "group/track relative ml-1 flex h-control min-w-8 flex-1 touch-none select-none items-center px-1.5 outline-none focus-visible:outline-hidden aria-disabled:opacity-50 pointer-coarse:h-10"
        }
      >
        <div className={"h-0.5 w-full rounded-full bg-alpha-2"}>
          {mixed ? (null) : (<div
              className={"h-full rounded-full bg-fill-accent"}
              style={{
                width: String(thumbFraction * 100) + "%",
              }}
            />)}
        </div>
        {mixed ? (null) : (<div
            data-kit={"slider-thumb"}
            className={joinClassNames(
              "pointer-events-none absolute h-3 w-3 -translate-x-1/2 rounded-full",
              "bg-surface-3 shadow-panel-sm group-focus-visible/track:shadow-focus",
            )}
            style={{
              left: "calc(" + String(thumbFraction) + " * (100% - 12px) + 6px)",
            }}
          />)}
      </div>
      {adornment}
    </PropertyRow>
  );
}
/** 布尔属性行 props：开关状态与切换回调。 */
interface PropertyBooleanRowProps {
  label?: string;
  checked: boolean;
  onChange(checked: boolean): void;
  onReset?(): void;
  disabled?: boolean;
  title?: string;
  description?: React.ReactNode;
}

/** 渲染布尔开关行，返回带标签与重置按钮的开关行。 */
function PropertyBooleanRow({
  label: label,
  checked: checked,
  onChange: onChange,
  onReset: onReset,
  disabled: isDisabled,
  title: title,
  description: description,
}: PropertyBooleanRowProps) {
  useUiLocale();
  return (
    <PropertyRow
      label={label}
      title={title}
      description={description}
      disabled={isDisabled}
      onReset={onReset}
      onPress={() => onChange(!checked)}
    >
      <Switch
        checked={checked}
        onCheckedChange={(isChecked?: boolean) => onChange(isChecked as boolean)}
        aria-label={label}
        disabled={isDisabled}
      />
    </PropertyRow>
  );
}
/** 枚举选项：显示文案、可选图标与禁用原因。 */
interface PropertyEnumChoice {
  value: string;
  label: string;
  icon?: React.ReactNode;
  title?: string;
  whyDisabled?: string;
}

/** 枚举属性行 props：选项、当前值与变更回调。 */
interface PropertyEnumRowProps {
  label?: string;
  options: readonly PropertyEnumChoice[];
  value?: string;
  onChange(value: string): void;
  popupAttrs?: Record<string, unknown>;
  onReset?(): void;
  disabled?: boolean;
  title?: string;
  description?: React.ReactNode;
}

/** 渲染枚举属性行：选项多于 4 个用下拉，否则用分段控件。 */
function PropertyEnumRow({
  label: label,
  options: choices,
  value: selectedValue,
  onChange: onChange,
  popupAttrs: popupAttrs,
  onReset: onReset,
  disabled: isDisabled,
  title: title,
  description: description,
}: PropertyEnumRowProps) {
  useUiLocale();
  let usesDropdown = choices.length > PropertiesRowsLimit;
  return (
    <PropertyRow
      label={label}
      title={title}
      description={description}
      disabled={isDisabled}
      onReset={onReset}
      onPress={
        usesDropdown
          ? (element: HTMLElement): void =>
              element.querySelector<HTMLElement>('[data-kit="PropertySelect"]')?.click()
          : undefined
      }
    >
      {usesDropdown ? (<PropertySelect
          aria-label={label}
          items={choices.map(
            (option: PropertyEnumChoice): { value: string; label: string } => ({
              value: option.value,
              label: option.label,
            }),
          )}
          value={selectedValue}
          onChange={onChange}
          disabled={isDisabled}
          popupAttrs={popupAttrs}
        />) : (<SegmentedControl
          aria-label={label}
          fullWidth={
            !choices.every(
              (option: PropertyEnumChoice): boolean => option.icon !== undefined,
            )
          }
          segments={choices.map((option: PropertyEnumChoice): {
            value: string;
            icon?: React.ReactNode;
            label?: string;
            tooltip?: string;
            disabled: boolean;
            disabledReason?: string;
          } => {
            let disabledState = {
              disabled: isDisabled || option.whyDisabled !== undefined,
              disabledReason: option.whyDisabled,
            };
            return option.icon !== undefined
              ? {
                  value: option.value,
                  icon: option.icon,
                  tooltip: option.title ?? option.label,
                  ...disabledState,
                }
              : {
                  value: option.value,
                  label: option.label,
                  tooltip: option.title,
                  ...disabledState,
                };
          })}
          value={selectedValue}
          onChange={isDisabled ? () => {} : onChange}
        />)}
    </PropertyRow>
  );
}
/** 选择器属性行 props：选项列表、当前值与可搜索配置。 */
interface PropertySelectRowProps {
  label?: string;
  icon?: React.ReactNode;
  hint?: string;
  options: readonly PropertySelectOption[];
  value?: string | null;
  onChange(value: string): void;
  placeholder?: string;
  popupAttrs?: Record<string, unknown>;
  searchable?: boolean;
  searchLabel?: string;
  onOpenChange?(open: boolean): void;
  trailing?: React.ReactNode;
  onReset?(): void;
  disabled?: boolean;
  title?: string;
  description?: React.ReactNode;
}

/** 渲染下拉选择属性行，返回带标签与选择器的行。 */
function PropertySelectRow({
  label: label,
  icon: icon,
  hint: hint,
  options: choices,
  value: selectedValue,
  onChange: onChange,
  placeholder: placeholder,
  popupAttrs: popupAttrs,
  searchable: searchable,
  searchLabel: searchLabel,
  onOpenChange: onOpenChange,
  trailing: trailing,
  onReset: onReset,
  disabled: isDisabled,
  title: title,
  description: description,
}: PropertySelectRowProps) {
  useUiLocale();
  return (
    <PropertyRow
      label={label}
      title={title}
      description={description}
      disabled={isDisabled}
      onReset={onReset}
      trailing={trailing}
      onPress={(element: HTMLElement): void =>
        element.querySelector<HTMLElement>('[data-kit="PropertySelect"]')?.click()
      }
    >
      <PropertySelect
        aria-label={label}
        icon={icon}
        hint={hint}
        items={choices}
        value={selectedValue}
        onChange={onChange}
        placeholder={placeholder}
        disabled={isDisabled}
        popupAttrs={popupAttrs}
        searchable={searchable}
        searchLabel={searchLabel}
        onOpenChange={onOpenChange}
      />
    </PropertyRow>
  );
}
/** 色块预览 props：十六进制颜色、透明度百分比与附加类名。 */
interface ColorWellFaceProps {
  hex: string | null;
  alpha?: number;
  className?: string;
}

/** 渲染左右两半的色块预览；hex 为 null 时返回空色块。 */
function ColorWellFace({
  hex: hex,
  alpha = 100,
  className: className,
}: ColorWellFaceProps) {
  useUiLocale();
  return (
    <span
      aria-hidden={"true"}
      className={joinClassNames(
        colorSwatchClassName,
        className,
      )}
    >
      {hex !== null ? (<jsxPropertiesColorPicker.Fragment>
          <span
            className={"absolute inset-y-0 left-0 w-1/2"}
            style={{
              backgroundColor: hex,
            }}
          />
          <span
            className={"absolute inset-y-0 right-0 w-1/2"}
            style={{
              backgroundColor: hex,
              opacity: Math.round(alpha * 100) / 1e4,
            }}
          />
        </jsxPropertiesColorPicker.Fragment>) : (null)}
    </span>
  );
}
/**
 * 计算前景色与背景清单的对比度结果。
 * 输入为对比度设置与颜色文本；任一缺失时返回 undefined。
 * 对比度评估失败时由底层评估函数返回 undefined，不抛错。
 */
function useColorContrast(contrast?: unknown, colorText?: string): unknown {
  let contrastKey =
    contrast === undefined ? undefined : JSON.stringify(contrast);
  return (0, reactPropertiesSection.useMemo)(
    () =>
      contrast === undefined || colorText === undefined
        ? undefined
        : evaluateColorContrast(colorText, contrast),
    [contrastKey, colorText],
  );
}
/** 色板来源：作品变量或设计系统色板；string 表示直接色值。 */
type PropertyColorSwatch = ColorSwatchSource | string;

/** 颜色属性行 props：取色值、色板、对比度与弹层配置。 */
interface PropertyColorRowProps {
  label?: string;
  value?: string;
  onChange(value?: string): void;
  onLive?(value: string): void;
  onLiveEnd?(value?: string): void;
  swatches?: readonly unknown[];
  current?: string | null;
  onSwatch?(swatchName: string): void;
  fold?: boolean;
  opaque?: boolean;
  description?: string;
  contrast?: unknown;
  contrastMark?: boolean;
  placeholder?: string;
  clearLabel?: string;
  popupAttrs?: Record<string, unknown>;
  mixed?: boolean;
  unset?: boolean;
  valueName?: string | null;
  chip?: {
    text: string;
    css?: string;
  };
  headerTabs?: ColorKindConfig & {
    colorTab?: string;
  };
  panel?: React.ReactNode;
  closeLabel?: string;
  popoverTitle?: string;
  allowNone?: boolean;
  onNone?(): void;
  isNone?: boolean;
  noneDisabledReason?: string;
  disabled?: boolean;
  disabledReason?: string;
  keepFocus?: boolean;
  editsAreUndoSteps?: boolean;
  popover?: {
    anchor?(element: HTMLElement): Element | null | undefined;
    side?: string;
  };
  open?: boolean;
  onOpenChange?(open: boolean): void;
  title?: string;
  testid?: string;
}

/** 渲染带取色弹层的颜色属性行，返回取色按钮与说明文本。 */
function PropertyColorRow({
  label: label,
  value: colorValue,
  onChange: onChange,
  onLive: onLive,
  onLiveEnd: onLiveEnd,
  swatches: swatchesInput,
  current: current,
  onSwatch: onSwatch,
  fold: fold,
  opaque: opaque,
  description: description,
  contrast: contrast,
  contrastMark = false,
  placeholder: placeholder,
  clearLabel: clearLabel,
  popupAttrs: popupAttrs,
  mixed = false,
  unset = false,
  valueName: valueName,
  chip: chip,
  headerTabs: headerTabs,
  panel: panel,
  closeLabel = CloseValue,
  popoverTitle: popoverTitle,
  allowNone: allowNone,
  onNone: onNone,
  isNone: isNone,
  noneDisabledReason: noneDisabledReason,
  disabled: isDisabled,
  disabledReason: disabledReason,
  keepFocus = false,
  editsAreUndoSteps: editsAreUndoSteps,
  popover: popover,
  open: open,
  onOpenChange: onOpenChange,
  title: title,
  testid: testid,
}: PropertyColorRowProps) {
  useUiLocale();
  let swatches = swatchesInput as readonly PropertyColorSwatch[] | undefined;
  let [isOpenInternal, setIsOpenInternal] = (0,
    reactPropertiesSection.useState)(false),
    isOpen = open ?? isOpenInternal,
    setOpen = (nextOpen: boolean): void => {
      setIsOpenInternal(nextOpen);
      onOpenChange?.(nextOpen);
    },
    [shouldFocusOnOpen, setShouldFocusOnOpen] = (0, reactPropertiesSection.useState)(
      false,
    ),
    openedByKeyboardRef = (0, reactPropertiesSection.useRef)(false),
    triggerRef = (0, reactPropertiesSection.useRef)<HTMLSpanElement | null>(null),
    anchorOf = popover?.anchor,
    getAnchor =
      anchorOf === undefined
        ? undefined
        : () =>
            triggerRef.current === null ? null : anchorOf(triggerRef.current),
    parsedColor = (0,
    reactPropertiesSection.useMemo)(() => {
      let sourceColor = colorValue ?? placeholder;
      if (sourceColor === undefined) return;
      let parsedHsva = parseHsvaColor(sourceColor);
      return {
        solid: hsvaToRgbHex(parsedHsva),
        alpha: parsedHsva.a,
      };
    }, [colorValue, placeholder]),
    isHexColor =
      colorValue !== undefined && PropertiesRowsRgbaPattern.test(colorValue),
    swatchLabel = (0,
    reactPropertiesSection.useMemo)(() => {
      if (!isHexColor || parsedColor === undefined) return;
      if (valueName !== undefined) return valueName ?? undefined;
      if (swatches === undefined) return;
      if (current !== undefined) {
        if (current === null) return;
        let matchedSwatch = swatches.find(
          (swatch: PropertyColorSwatch): boolean =>
            typeof swatch != "string" &&
            (swatch.name === current ||
              ("picks" in swatch && swatch.picks === current)),
        );
        return matchedSwatch !== undefined &&
          typeof matchedSwatch != "string" &&
          matchedSwatch.label !== undefined &&
          matchedSwatch.label.trim() !== ""
          ? matchedSwatch.label
          : undefined;
      }
      let solidHex = parsedColor.solid.toLowerCase();
      for (let swatch of swatches) {
        let swatchValue =
          typeof swatch == "string"
            ? swatch
            : "value" in swatch
              ? swatch.value
              : swatch.color;
        if (!PropertiesRowsRgbaPattern.test(swatchValue as string)) continue;
        let swatchHsva = parseHsvaColor(swatchValue);
        if (
          !(swatchHsva.a < 1) &&
          hsvaToRgbHex(swatchHsva).toLowerCase() === solidHex
        )
          return typeof swatch != "string" &&
            swatch.label !== undefined &&
            swatch.label.trim() !== ""
            ? swatch.label
            : undefined;
      }
    }, [isHexColor, parsedColor, swatches, current, valueName]),
    displayText =
      colorValue !== undefined
        ? typeof valueName == "string"
          ? valueName
          : isHexColor && parsedColor !== undefined
            ? (swatchLabel ?? parsedColor.solid.toUpperCase())
            : colorValue
        : (clearLabel ?? placeholder ?? "None"),
    alphaText =
      isHexColor && parsedColor !== undefined && parsedColor.alpha < 1
        ? Math.round(parsedColor.alpha * 100) + "%"
        : undefined,
    contrastColor =
      mixed || chip !== undefined ? undefined : (colorValue ?? placeholder),
    contrastResults = useColorContrast(contrast, contrastColor),
    contrastSentence = (0, reactPropertiesSection.useMemo)(
      () =>
        contrastResults === undefined
          ? undefined
          : summarizeContrastResults(contrastResults).sentence,
      [contrastResults],
    ),
    fullDescription =
      description !== undefined && description !== ""
        ? contrastSentence !== undefined
          ? description.replace(/\.?\s*$/, ". ") + contrastSentence
          : description
        : contrastSentence,
    descriptionId = (0, reactPropertiesSection.useId)(),
    hasSwatches = swatches !== undefined && swatches.length > 0,
    isColorTab =
      headerTabs === undefined ||
      headerTabs.value === (headerTabs.colorTab ?? "color"),
    [swatchTab, setSwatchTab] = (0,
    reactPropertiesSection.useState)("system"),
    [wasOpen, setWasOpen] = (0,
    reactPropertiesSection.useState)(isOpen);
  isOpen !== wasOpen &&
    (setWasOpen(isOpen),
    isOpen &&
      (setSwatchTab(hasSwatches && isColorTab ? "system" : "custom"),
      setShouldFocusOnOpen(openedByKeyboardRef.current),
      (openedByKeyboardRef.current = false)));
  let pickerContent = (
    <ColorPickerWithSwatches
      testid={testid !== undefined ? testid + "-menu" : undefined}
      title={popoverTitle ?? (label)}
      swatches={swatches}
      current={current as string | undefined}
      onSwatch={onSwatch}
      fold={fold}
      value={colorValue ?? placeholder ?? "#000000"}
      unset={colorValue === undefined || mixed || !isColorTab || unset}
      repick={unset && current != null}
      opaque={opaque}
      contrast={contrastColor !== undefined ? contrast : undefined}
      onChange={onLive ?? onChange}
      onPickEnd={onLive ? onLiveEnd : undefined}
      none={
        allowNone
          ? {
              current:
                isNone ??
                (colorValue === undefined &&
                  placeholder === undefined &&
                  chip === undefined &&
                  !mixed),
              onPick: () => {
                onNone ? onNone() : onChange(undefined);
                setOpen(false);
              },
              ...(noneDisabledReason !== undefined
                ? {
                    disabledReason: noneDisabledReason,
                  }
                : {}),
            }
          : undefined
      }
      kind={
        headerTabs !== undefined
          ? {
              value: headerTabs.value,
              options: headerTabs.options,
              onChange: headerTabs.onChange,
              label: headerTabs.label ?? label,
              colorValue: headerTabs.colorTab,
            }
          : undefined
      }
      face={panel}
      tab={hasSwatches ? swatchTab : undefined}
      onTab={setSwatchTab}
      heading={popoverTitle ?? label}
      headerEnd={
        hasSwatches || headerTabs !== undefined || popoverTitle !== undefined ? (
          <Button
            variant={"ghost"}
            size={"sm"}
            iconOnly={true}
            icon={
              <Icon
                name={"X"}
                size={"sm"}
                className={"text-secondary"}
              />
            }
            aria-label={closeLabel}
            onClick={() => setOpen(false)}
            className={"relative shrink-0"}
          />
        ) : undefined
      }
    />
  );
  return (
    <span
      ref={triggerRef}
      className={"relative flex min-w-0 flex-1"}
      title={isDisabled ? (disabledReason) : (undefined)}
    >
      <EditorPopover
        open={isOpen}
        onOpen={() => setOpen(true)}
        onClose={() => setOpen(false)}
        trigger={
          <PropertyPickerButton
            data-testid={testid}
            title={isDisabled ? (disabledReason ?? (title)) : (title)}
            aria-label={
              label + ": " + (mixed ? MixedValue : chip !== undefined ? chip.text : colorValue !== undefined ? displayText + (alphaText !== undefined ? " " + alphaText : "") : clearLabel !== undefined && /[\p{L}\p{N}]/u.test(clearLabel) ? clearLabel : clearLabel !== undefined ? uiMessage("inspector.rows.none") : uiMessage("inspector.rows.unset"))
            }
            aria-describedby={fullDescription !== undefined ? descriptionId : undefined}
            disabled={isDisabled}
            onClick={(event: React.MouseEvent<HTMLButtonElement>): void => {
              isOpen || (openedByKeyboardRef.current = event.detail === 0);
            }}
            onMouseDown={keepFocus ? PropertiesRowsPreventDefault : undefined}
            muted={mixed}
            chip={
              mixed ? (
                <PropertyColorWell data-kit={"swatch-mixed"}>
                  <span
                    className={"absolute inset-y-0 left-0 w-1/2"}
                    style={{
                      backgroundColor: "#ffffff",
                    }}
                  />
                  <span
                    className={"absolute inset-y-0 right-0 w-1/2"}
                    style={{
                      backgroundColor: "#141413",
                    }}
                  />
                </PropertyColorWell>
              ) : chip !== undefined ? (
                <PropertyColorWell
                  data-kit={"swatch-chip"}
                  background={chip.css}
                />
              ) : (
                <ColorWellFace
                  hex={parsedColor?.solid ?? null}
                  alpha={(parsedColor?.alpha ?? 1) * 100}
                />
              )
            }
            caption={!mixed && chip === undefined ? alphaText : undefined}
            trailing={
              contrastMark && contrastResults !== undefined ? (
                <ContrastMark
                  results={contrastResults}
                  sentence={false}
                  className={"ml-auto pl-1"}
                />
              ) : undefined
            }
          >
            {mixed ? (MixedValue) : (chip !== undefined ? (chip.text) : (displayText))}
          </PropertyPickerButton>
        }
        align={"left"}
        side={popover?.side}
        positionAnchor={getAnchor}
        padding={"none"}
        aria-label={popoverTitle ?? (label)}
        className={ColorPickerLabel}
        popupAttrs={popupAttrs}
        editsAreUndoSteps={editsAreUndoSteps}
        focusOnOpen={shouldFocusOnOpen}
        keepFocus={keepFocus}
        planHeight={
          hasSwatches || headerTabs !== undefined
            ? ColorPickerConstant
            : undefined
        }
      >
        {keepFocus ? (<div
            data-session-strip={""}
            onKeyDownCapture={preventInputEnterSubmit}
          >
            {pickerContent}
          </div>) : (pickerContent)}
      </EditorPopover>
      {fullDescription !== undefined ? (<span id={descriptionId} hidden={true} data-kit={"field-description"}>
          {fullDescription}
        </span>) : (null)}
    </span>
  );
}
/** 十六进制颜色行 props：颜色值、清空回调与透传给颜色行的配置。 */
interface PropertyHexRowProps
  extends Omit<PropertyColorRowProps, "value" | "onChange" | "open" | "onOpenChange"> {
  value?: string;
  onChange(value?: string): void;
  adornment?: React.ReactNode;
  trailing?: React.ReactNode;
  onReset?(): void;
}

/** 渲染十六进制颜色行，返回带内联取色弹层的颜色行。 */
function PropertyHexRow({
  label: label,
  value: hexValue,
  onChange: onChange,
  contrast: contrast,
  placeholder: placeholder,
  clearLabel: clearLabel,
  adornment: adornment,
  trailing: trailing,
  mixed = false,
  chip: chip,
  onReset: onReset,
  disabled: isDisabled,
  title: title,
  description: description,
  ...props
}: PropertyHexRowProps) {
  useUiLocale();
  let [isOpen, setIsOpen] = (0,
  reactPropertiesSection.useState)(false);
  return (
    <PropertyRow
      label={label}
      title={title}
      disabled={isDisabled}
      onReset={
        onReset ??
        (clearLabel !== undefined && hexValue !== undefined
          ? () => onChange(undefined)
          : undefined)
      }
      trailing={trailing}
      onPress={() => {
        isDisabled || setIsOpen(!isOpen);
      }}
      onPointerDown={(event: React.PointerEvent<HTMLDivElement>): void => {
        isOpen &&
          !isNestedPropertyControl(
            event.currentTarget,
            event.target as Element,
          ) &&
          event.stopPropagation();
      }}
    >
      <PropertyColorRow
        {...props}
        label={label}
        value={hexValue}
        onChange={onChange}
        description={description}
        contrast={contrast}
        placeholder={placeholder}
        clearLabel={clearLabel}
        mixed={mixed}
        chip={chip}
        disabled={isDisabled}
        open={isOpen}
        onOpenChange={setIsOpen}
      />
      {adornment}
    </PropertyRow>
  );
}
export {
  ColorWellFace,
  PropertiesRowsLimit,
  PropertiesRowsPreventDefault,
  PropertiesRowsRgbaPattern,
  PropertyBooleanRow,
  PropertyColorRow,
  PropertyEnumRow,
  PropertyHexRow,
  PropertyNumberRow,
  PropertyPanelRoot,
  PropertyRangeRow,
  PropertySelectRow,
  PropertyTextRow,
  rangeFraction,
  rangeValue,
  useColorContrast,
};
