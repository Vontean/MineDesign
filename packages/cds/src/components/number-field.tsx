import { useExperimentalSettings, getSizeAttribute, initializeCdsRoot } from "../theme/root";
import type { ControlSize } from "../contracts/ui";
import type * as React from "react";
import * as ReactRuntime from "react";
import { ButtonButtonCss, initializeFieldBoxClassNames, inlineInputClassName } from "../button/button";
import { initializeDomRefComposition, useMergedRefs } from "../dom/ref-composition";
import { initializeFieldContext, useFieldDisabled, useFieldInvalid } from "../field/context";
import { initializeMenuPopupInteractiveSelector, useClickToFocus } from "../menu/popup";
import { cn, initializeClassNames } from "../theme/class-names";
import { NumberField as BaseNumberField } from "@base-ui/react";

const CdsCurrencyCodes = new Set(["SGD", "AUD", "NZD"]);
const CdsCurrencyNumberPartTypes = new Set<Intl.NumberFormatPartTypes>([
  "integer",
  "group",
  "decimal",
  "fraction",
  "minusSign",
  "plusSign",
  "nan",
  "infinity",
]);
type NumberFieldRootProps = React.ComponentProps<typeof BaseNumberField.Root>;
const CdsNumberInputHandler = (): void => {};
const subscribeNoopNumberHydration = (): (() => void) => CdsNumberInputHandler;

export interface CurrencyAffix {
  symbol: string;
  side: "start" | "end";
}

export function currencySymbol(
  currencyCode: string,
  locale?: Intl.LocalesArgument,
): CurrencyAffix {
  let upperCode = currencyCode.toUpperCase();
  try {
    let parts = new Intl.NumberFormat(locale, {
        style: "currency",
        currency: upperCode,
        currencyDisplay: CdsCurrencyCodes.has(upperCode)
          ? "code"
          : "symbol",
      }).formatToParts(1),
      currencyIndex = parts.findIndex(
        (part) => part.type === "currency",
      ),
      currencyPart = parts[currencyIndex];
    if (currencyPart === undefined)
      return {
        symbol: upperCode,
        side: "start",
      };
    let side: "start" | "end" = parts
      .slice(0, currencyIndex)
      .some((part) => CdsCurrencyNumberPartTypes.has(part.type))
      ? "end"
      : "start";
    return {
      symbol: currencyPart.value,
      side: side,
    };
  } catch {
    return {
      symbol: upperCode,
      side: "start",
    };
  }
}

export function useHydratedNumberInput(): boolean {
  return ReactRuntime.useSyncExternalStore(
    subscribeNoopNumberHydration,
    (): boolean => true,
    (): boolean => false,
  );
}

export interface NumberInputProps
  extends Omit<
    React.InputHTMLAttributes<HTMLInputElement>,
    "size" | "value" | "defaultValue" | "min" | "max" | "step" | "name" | "form" | "required" | "disabled" | "readOnly"
  > {
  size?: ControlSize;
  fullWidth?: boolean;
  fullWidthClassName?: string;
  currency?: string;
  slotStart?: React.ReactNode;
  slotEnd?: React.ReactNode;
  value?: number | null;
  defaultValue?: number;
  onValueChange?: NumberFieldRootProps["onValueChange"];
  onValueCommitted?: NumberFieldRootProps["onValueCommitted"];
  format?: Intl.NumberFormatOptions;
  locale?: Intl.LocalesArgument;
  /** 覆盖上下文语言；设计系统编辑器使用自己的 CdsRoot 语言来源。 */
  contextLocale?: string;
  min?: number;
  max?: number;
  step?: NumberFieldRootProps["step"];
  smallStep?: NumberFieldRootProps["smallStep"];
  largeStep?: NumberFieldRootProps["largeStep"];
  snapOnStep?: boolean;
  allowOutOfRange?: boolean;
  required?: boolean;
  disabled?: boolean;
  readOnly?: boolean;
  name?: string;
  form?: string;
  id?: string;
  "aria-invalid"?: React.AriaAttributes["aria-invalid"];
  onBlur?: React.FocusEventHandler<HTMLInputElement>;
}

export const NumberInput = ReactRuntime.forwardRef<
  HTMLInputElement,
  NumberInputProps
>(function NumberInput(
  {
    className,
    size,
    fullWidth = true,
    fullWidthClassName = "w-full",
    currency,
    slotStart,
    slotEnd,
    value,
    defaultValue,
    onValueChange,
    onValueCommitted,
    format,
    locale,
    contextLocale: contextLocaleProp,
    min: minValue,
    max,
    step,
    smallStep,
    largeStep,
    snapOnStep,
    allowOutOfRange,
    required,
    disabled: disabledProp,
    readOnly,
    name,
    form,
    ...props
  },
  forwardedRef,
): React.ReactElement {
  "use no memo";

  let { id: inputId, ...inputProps } = props,
    settingsLocale: string | undefined = useExperimentalSettings(),
    contextLocale = contextLocaleProp ?? settingsLocale,
    preferredLocale = locale ?? contextLocale,
    isHydrated = useHydratedNumberInput(),
    formatLocale = preferredLocale ?? (isHydrated ? undefined : "en-US"),
    currencyAffix = ReactRuntime.useMemo(
      (): CurrencyAffix | null =>
        currency !== undefined &&
        slotStart === undefined &&
        slotEnd === undefined
          ? currencySymbol(currency, formatLocale)
          : null,
      [currency, formatLocale, slotStart, slotEnd],
    ),
    startContent: React.ReactNode =
      slotStart ?? (currencyAffix?.side === "start" ? currencyAffix.symbol : null),
    endContent: React.ReactNode =
      slotEnd ?? (currencyAffix?.side === "end" ? currencyAffix.symbol : null),
    affixAriaHidden = currencyAffix !== null || undefined,
    isFieldInvalid = useFieldInvalid(),
    isFieldDisabled = useFieldDisabled(),
    widthClass = fullWidth ? fullWidthClassName : "",
    inputRef = ReactRuntime.useRef<HTMLInputElement | null>(null),
    { clickToFocusProps: clickToFocusHandlers } = useClickToFocus(
      (): void => inputRef.current?.focus(),
      {
        disabled: disabledProp || isFieldDisabled,
        readOnly: readOnly,
      },
    ),
    [, forceRerender] = ReactRuntime.useReducer(
      (renderCount: number): number => renderCount + 1,
      0,
    ),
    handleBlur = (event: React.FocusEvent<HTMLInputElement>): void => {
      inputProps.onBlur?.(event);
      forceRerender();
    },
    mergedInputRef = useMergedRefs(inputRef, forwardedRef);
  return (
    <BaseNumberField.Root
      data-cds={"NumberInput"}
      {...getSizeAttribute(size)}
      data-invalid={isFieldInvalid || undefined}
      id={inputId}
      value={value}
      defaultValue={defaultValue}
      onValueChange={onValueChange}
      onValueCommitted={onValueCommitted}
      format={format}
      locale={preferredLocale}
      min={minValue}
      max={max}
      step={step}
      smallStep={smallStep}
      largeStep={largeStep}
      snapOnStep={snapOnStep}
      allowOutOfRange={allowOutOfRange}
      required={required}
      disabled={disabledProp}
      readOnly={readOnly}
      name={name}
      form={form}
      onMouseDown={clickToFocusHandlers.onMouseDown}
      className={cn(
        ButtonButtonCss,
        "pr-md",
        "inline-flex",
        widthClass,
        "cursor-text items-center gap-[var(--cds-pad-sm,6px)] has-[:focus-visible]:shadow-focus",
        "data-[disabled]:opacity-disabled",
        !disabledProp &&
          "[&:hover:not(:focus-visible):not(:has(:focus-visible)):not([data-invalid]):not([data-disabled])]:shadow-field-hover",
        className,
      )}
    >
      {startContent ? (<span
          aria-hidden={affixAriaHidden}
          className={"flex shrink-0 items-center text-muted"}
        >
          {startContent}
        </span>) : (null)}
      <BaseNumberField.Input
        ref={mergedInputRef}
        aria-invalid={
          inputProps["aria-invalid"] ?? (isFieldInvalid || undefined)
        }
        {...inputProps}
        onBlur={handleBlur}
        className={cn(
          inlineInputClassName,
          "disabled:opacity-100",
        )}
      />
      {endContent ? (<span
          aria-hidden={affixAriaHidden}
          className={"flex shrink-0 items-center text-muted"}
        >
          {endContent}
        </span>) : (null)}
    </BaseNumberField.Root>
  );
});
NumberInput.displayName = "NumberInput";

/** 数字输入常量已提升为模块声明，保留空初始化供旧调用方使用。 */
export function initializeNumberInput(): void {
  initializeClassNames();
  initializeCdsRoot();
  initializeMenuPopupInteractiveSelector();
  initializeDomRefComposition();
  initializeFieldBoxClassNames();
  initializeFieldContext();
  initializeNumberFormatParts();
}
export function initializeNumberFormatParts(): void {}
