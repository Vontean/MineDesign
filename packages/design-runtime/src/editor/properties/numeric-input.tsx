import { uiMessage } from '@minedesign/contracts/ui-messages';
import { useUiLocale } from '../../ui-locale.ts';
import type * as React from "react";
import { NumberInput } from "@minedesign/cds/components/number-field";
import { announce } from "../accessibility/announcer";
import { joinClassNames } from "../chrome/overlay-state";
import { DecreaseValue, IncreaseValue, invalidNumericValueMessage, MixedValue } from "../color/contrast-copy";
import { captureNumericPointer, numericInputDecimalPlaces, numericInputFormatter, PropertiesNumericScrubberClassNames, scrubberStepButtonClassName, PropertiesNumericScrubberResolvedValue, PropertiesNumericScrubberUseGroupingConfig, useNumericScrub, type NumericStepModifiers } from "./numeric-scrubber";
import { EditorIcon } from "./primitives";
import * as reactPropertiesToolOptions from "react";

const PropertiesNumericInputLimit = 12;

/** 数值输入框的外部参数。 */
export interface NumericInputProps {
  value?: number;
  onValue(value?: number): void;
  onScrub?(value?: number): void;
  onScrubEnd?(): void;
  prefix?: React.ReactNode;
  unit?: React.ReactNode | false;
  unitScrubs?: boolean;
  refuseLetters?: boolean;
  ownUnit?: string;
  min?: number;
  max?: number;
  step?: number;
  scrubOrigin?: number;
  smallStep?: number;
  emptyStepFrom?: number | null;
  placeholder?: string;
  hint?: string;
  clearable?: boolean;
  mixed?: boolean;
  steppers?: boolean;
  fullWidth?: boolean;
  disabled?: boolean;
  title?: string;
  "aria-label"?: string;
  inputRef?: ((instance: HTMLInputElement | null) => void) | React.MutableRefObject<HTMLInputElement | null>;
  className?: string;
}

interface NumericKeyEvent extends React.KeyboardEvent<HTMLInputElement> {
  preventBaseUIHandler?: () => void;
}

interface ScrubPreview {
  from: number | undefined;
  v: number | undefined;
  hostMoved: boolean;
}

function NumericInput({
  value: currentValue,
  onValue: onValue,
  onScrub: onScrub,
  onScrubEnd: onScrubEnd,
  prefix: prefix,
  unit: unit,
  unitScrubs = true,
  refuseLetters = false,
  ownUnit = typeof unit == "string" ? unit : undefined,
  min: minValue,
  max: max,
  step: step,
  scrubOrigin: scrubOrigin,
  smallStep: smallStep,
  emptyStepFrom: emptyStepFrom,
  placeholder: placeholder,
  hint: hint,
  clearable: clearable,
  mixed = false,
  steppers = true,
  fullWidth = true,
  disabled: isDisabled,
  title: title,
  "aria-label": ariaLabel,
  inputRef: inputRef,
  className: className,
}: NumericInputProps) {
  useUiLocale();
  let inputElementRef = (0, reactPropertiesToolOptions.useRef)(null) as React.MutableRefObject<HTMLInputElement | null>,
    setInputRef = (0, reactPropertiesToolOptions.useCallback)(
      (element: HTMLInputElement | null): void => {
        inputElementRef.current = element;
        typeof inputRef == "function"
          ? inputRef(element)
          : inputRef && (inputRef.current = element);
      },
      [inputRef],
    ),
    hasUnit: boolean = unit != null && unit !== false && unit !== "",
    placeholderNumber: number | undefined =
      currentValue === undefined &&
      !mixed &&
      emptyStepFrom !== null &&
      placeholder !== undefined &&
      /^-?\d+(\.\d+)?$/.test(placeholder)
        ? Number(placeholder)
        : undefined,
    effectiveValue: number | undefined = currentValue ?? placeholderNumber,
    isCancelingRef = (0, reactPropertiesToolOptions.useRef)(false),
    keepSelectionRef = (0, reactPropertiesToolOptions.useRef)(false),
    isProgrammaticBlurRef = (0, reactPropertiesToolOptions.useRef)(false),
    typedLettersRef = (0, reactPropertiesToolOptions.useRef)(""),
    skipNextCommitRef = (0, reactPropertiesToolOptions.useRef)(false),
    consumeInvalidLetters = (): boolean => {
      let typedLetters: string = typedLettersRef.current.toLowerCase();
      typedLettersRef.current = "";
      return !refuseLetters ||
        !typedLetters ||
        typedLetters === (ownUnit ?? "").toLowerCase()
        ? false
        : (isProgrammaticBlurRef.current && (skipNextCommitRef.current = true), true);
    },
    stepSize: number = step ?? 1,
    fineStep: number = smallStep ?? Math.min(0.1, stepSize),
    accessibleName: string | undefined =
      ariaLabel ||
      (typeof prefix == "string" && prefix !== "" ? prefix : undefined),
    commitValue = (committedValue?: number | null): void => {
      if (!isCancelingRef.current) {
        if (consumeInvalidLetters()) {
          announce(
            invalidNumericValueMessage(accessibleName, ownUnit),
          );
          return;
        }
        if (committedValue === null) {
          clearable &&
            !mixed &&
            currentValue !== undefined &&
            !(isProgrammaticBlurRef.current && emptyStepFrom !== undefined) &&
            onValue(undefined);
          return;
        }
        currentValue === undefined &&
          minValue !== undefined &&
          (committedValue = Math.max(minValue, committedValue!));
        currentValue === undefined &&
          max !== undefined &&
          (committedValue = Math.min(max, committedValue!));
        (mixed || committedValue !== currentValue) && onValue(committedValue);
      }
    },
    handleKeyDown = (event: NumericKeyEvent): void => {
      keepSelectionRef.current = false;
      skipNextCommitRef.current = false;
      !event.metaKey &&
        !event.ctrlKey &&
        (/^[a-zA-Z%]$/.test(event.key)
          ? (typedLettersRef.current += event.key)
          : /^[0-9.\-]$/.test(event.key) && (typedLettersRef.current = ""));
      if (event.key === "Enter") {
        event.preventDefault();
        let inputElement = inputElementRef.current;
        inputElement?.blur();
        inputElement?.focus();
        inputElement?.select();
        keepSelectionRef.current = true;
        queueMicrotask((): void => {
          !keepSelectionRef.current ||
            !inputElement ||
            ((keepSelectionRef.current = false),
            inputElement.ownerDocument.activeElement === inputElement &&
              inputElement.select());
        });
        return;
      }
      if (event.key === "Escape") {
        event.preventDefault();
        typedLettersRef.current = "";
        isCancelingRef.current = true;
        inputElementRef.current?.blur();
        isCancelingRef.current = false;
        return;
      }
      if (event.key === "ArrowUp" || event.key === "ArrowDown") {
        if (
          emptyStepFrom !== undefined &&
          (inputElementRef.current?.value ?? "").trim() === ""
        ) {
          let preventBaseUIHandler = event.preventBaseUIHandler;
          preventBaseUIHandler && preventBaseUIHandler.call(event);
          event.preventDefault();
          event.stopPropagation();
          stepBy(event.key === "ArrowUp" ? 1 : -1, event);
        }
        let inputElement = inputElementRef.current;
        keepSelectionRef.current = true;
        setTimeout((): void => {
          !keepSelectionRef.current ||
            !inputElement ||
            ((keepSelectionRef.current = false),
            inputElement.ownerDocument.activeElement === inputElement &&
              inputElement.select());
        }, 0);
        return;
      }
      if (event.key === "Home" || event.key === "End") {
        let preventBaseUIHandler = event.preventBaseUIHandler;
        preventBaseUIHandler
          ? preventBaseUIHandler.call(event)
          : event.preventDefault();
        event.stopPropagation();
        return;
      }
      event.stopPropagation();
    },
    scrubBaseValue: number | undefined =
      currentValue ??
      (typeof emptyStepFrom == "number" && Number.isFinite(emptyStepFrom)
        ? emptyStepFrom
        : onScrub
          ? placeholderNumber
          : undefined),
    canScrub: boolean = !isDisabled && !mixed && scrubBaseValue !== undefined,
    [scrubPreview, setScrubPreview] = (0,
    reactPropertiesToolOptions.useState)(null) as [
    ScrubPreview | null,
    React.Dispatch<React.SetStateAction<ScrubPreview | null>>,
  ],
    startScrub = useNumericScrub({
      value: scrubBaseValue ?? NaN,
      step: step,
      min: minValue,
      max: max,
      origin: scrubOrigin,
      disabled: !canScrub,
      onScrub: (scrubbedValue?: number): void => {
        setScrubPreview(
          (previousPreview): ScrubPreview => ({
            from: previousPreview ? previousPreview.from : currentValue,
            v: scrubbedValue,
            hostMoved:
              !!previousPreview &&
              (previousPreview.hostMoved || !Object.is(currentValue, previousPreview.from)),
          }),
        );
        (onScrub ?? onValue)(scrubbedValue);
      },
      onScrubEnd: (): void => {
        setScrubPreview(null);
        onScrubEnd?.();
      },
    }),
    handleScrubMouseDown = (event: React.MouseEvent<HTMLElement>): void => {
      startScrub(event);
      event.stopPropagation();
    },
    focusInput = (): void => {
      let inputElement = inputElementRef.current;
      if (inputElement) {
        skipNextCommitRef.current = false;
        if (inputElement.ownerDocument.activeElement === inputElement) {
          isProgrammaticBlurRef.current = true;
          try {
            inputElement.blur();
          } finally {
            isProgrammaticBlurRef.current = false;
          }
        }
        inputElement.focus({
          preventScroll: true,
        });
      }
    },
    stepBy = (direction: number, modifiers: NumericStepModifiers): void => {
      let displayedText: string =
          effectiveValue === undefined || mixed
            ? ""
            : numericInputFormatter.format(effectiveValue),
        consumeSkipFlag = (): boolean =>
          skipNextCommitRef.current
            ? ((skipNextCommitRef.current = false), (typedLettersRef.current = ""), true)
            : false;
      if (consumeSkipFlag()) return;
      let inputElement = inputElementRef.current;
      inputElement &&
        inputElement.ownerDocument.activeElement === inputElement &&
        inputElement.value !== displayedText &&
        focusInput();
      if (consumeSkipFlag()) return;
      typedLettersRef.current = "";
      let typedText: string = inputElementRef.current?.value ?? "",
        parsedTyped: number =
          typedText !== displayedText ? Number.parseFloat(typedText) : Number.NaN,
        isTypedEmpty: boolean = mixed || typedText.trim() === "";
      if (isTypedEmpty && !Number.isFinite(parsedTyped) && emptyStepFrom === null)
        return;
      let baseValue: number = Number.isFinite(parsedTyped)
          ? parsedTyped
          : isTypedEmpty
            ? (emptyStepFrom ?? minValue ?? 0)
            : (effectiveValue ?? 0),
        stepAmount: number = modifiers.altKey
          ? fineStep
          : stepSize * (modifiers.shiftKey ? 10 : 1),
        decimalPlaces: number = Math.min(
          20,
          Math.max(
            numericInputDecimalPlaces(baseValue),
            numericInputDecimalPlaces(stepSize),
            modifiers.altKey
              ? numericInputDecimalPlaces(fineStep)
              : 0,
          ),
        ),
        steppedValue: number = Number(
          (baseValue + direction * stepAmount).toFixed(decimalPlaces),
        );
      minValue !== undefined && (steppedValue = Math.max(minValue, steppedValue));
      max !== undefined && (steppedValue = Math.min(max, steppedValue));
      (mixed || steppedValue !== effectiveValue) && onValue(steppedValue);
    },
    inputProps: React.ComponentPropsWithRef<typeof NumberInput> = {
      ref: setInputRef,
      value: mixed
        ? null
        : ((scrubPreview && !scrubPreview.hostMoved && Object.is(scrubPreview.from, currentValue)
            ? scrubPreview.v
            : effectiveValue) ?? null),
      onValueCommitted: commitValue,
      min: minValue,
      max: max,
      step: stepSize,
      largeStep: stepSize * 10,
      smallStep: fineStep,
      format: PropertiesNumericScrubberUseGroupingConfig,
      locale: "en-US",
      inputMode: "decimal",
      "aria-label": accessibleName,
      disabled: isDisabled,
      placeholder: mixed ? MixedValue : (placeholder ?? hint),
      onKeyDown: handleKeyDown,
      onFocus: (event: React.FocusEvent<HTMLInputElement>): void => {
        event.preventDefault();
        event.currentTarget.select();
        typedLettersRef.current = "";
      },
    },
    showSteppers: boolean = steppers;
  return (
    <NumberInput
      {...inputProps}
      title={title}
      fullWidth={fullWidth}
      className={joinClassNames(
        "group/field min-w-12",
        !mixed &&
          placeholderNumber === undefined &&
          placeholder !== undefined &&
          placeholder !== MixedValue &&
          "[&_input]:placeholder:text-primary",
        className,
      )}
      slotStart={
        prefix !== undefined && prefix !== "" ? (
          <span
            data-scrub={""}
            onMouseDown={canScrub ? handleScrubMouseDown : undefined}
            onPointerDown={
              canScrub ? captureNumericPointer : undefined
            }
            className={joinClassNames(
              PropertiesNumericScrubberClassNames,
              "inline-flex items-center text-caption-medium",
              canScrub && "cursor-ew-resize",
            )}
          >
            {prefix}
          </span>
        ) : undefined
      }
      slotEnd={
        hasUnit || showSteppers ? (
          <span className={"flex items-center gap-2"}>
            {hasUnit ? (<span
                data-scrub={""}
                onMouseDown={canScrub && unitScrubs ? handleScrubMouseDown : undefined}
                onPointerDown={
                  canScrub && unitScrubs
                    ? captureNumericPointer
                    : undefined
                }
                className={joinClassNames(
                  PropertiesNumericScrubberResolvedValue,
                  canScrub && unitScrubs && "cursor-ew-resize",
                )}
              >
                {unit}
              </span>) : (null)}
            {showSteppers ? (<span
                className={
                  "hidden flex-col group-focus-within/field:flex pointer-coarse:hidden!"
                }
              >
                <button
                  type={"button"}
                  tabIndex={-1}
                  aria-label={
                    accessibleName ? (((IncreaseValue) + (" ")) + (accessibleName)) : (IncreaseValue)
                  }
                  className={scrubberStepButtonClassName}
                  disabled={isDisabled}
                  onMouseDown={(event: React.MouseEvent<HTMLButtonElement>): void => {
                    event.preventDefault();
                    event.button === 0 && focusInput();
                  }}
                  onMouseLeave={(): void => {
                    skipNextCommitRef.current = false;
                  }}
                  onClick={(event: React.MouseEvent<HTMLButtonElement>): void => stepBy(1, event)}
                >
                  <EditorIcon name={"CaretUp"} size={12} />
                </button>
                <button
                  type={"button"}
                  tabIndex={-1}
                  aria-label={
                    accessibleName ? (((DecreaseValue) + (" ")) + (accessibleName)) : (DecreaseValue)
                  }
                  className={scrubberStepButtonClassName}
                  disabled={isDisabled}
                  onMouseDown={(event: React.MouseEvent<HTMLButtonElement>): void => {
                    event.preventDefault();
                    event.button === 0 && focusInput();
                  }}
                  onMouseLeave={(): void => {
                    skipNextCommitRef.current = false;
                  }}
                  onClick={(event: React.MouseEvent<HTMLButtonElement>): void => stepBy(-1, event)}
                >
                  <EditorIcon name={"CaretDown"} size={12} />
                </button>
              </span>) : (null)}
          </span>
        ) : undefined
      }
    />
  );
}
export {
  NumericInput,
  PropertiesNumericInputLimit,
};
