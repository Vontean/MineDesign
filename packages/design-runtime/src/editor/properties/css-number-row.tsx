import { uiMessage } from '@minedesign/contracts/ui-messages';
import { useUiLocale } from '../../ui-locale.ts';
import type * as React from "react";
import { TextInput } from "@minedesign/cds/components/text-input";
import { cn } from "@minedesign/cds/theme/class-names";
import { classifyStyleValue, formatCssNumber, getFineUnitStep, parseCssNumber, roundCssNumber } from "../css/values";
import { PropertyCssTextRow } from "./css-value-row";
import { inspectorFieldDisplay, emDashPlaceholder } from "./inherited-field";
import { useLiveStyleScrub } from "./live-scrub";
import { NumericInput } from "./numeric-input";
import { PropertyRow, type PropertyRowProps } from "./row";
import type { InheritedField } from "./inherited-field";
import * as reactForPropertyInspectorField from "react";

export interface NumericFieldSpec {
  unit?: string;
  min?: number;
  max?: number;
  step?: number;
  scrubFrom?: number;
  defaultValue?: string;
  scrub?: number;
  hint?: string;
  options?: string[];
  optionLabels?: Record<string, string>;
}

export interface CssNumberRowState extends InheritedField {
  prop: string;
  spec?: NumericFieldSpec;
}

export interface PropertyCssNumberRowProps {
  state: CssNumberRowState;
  onCommit(prop: string, value: unknown): void;
  shell: Omit<PropertyRowProps, "label">;
}

function fieldUnitBounds(currentUnit: string | undefined, spec?: NumericFieldSpec): { min?: number; max?: number } {
  let isDefaultUnit = currentUnit === (spec?.unit ?? "");
  return {
    min: isDefaultUnit
      ? spec?.min
      : spec?.min != null && spec.min >= 0
        ? 0
        : undefined,
    max: isDefaultUnit ? spec?.max : spec?.max === 0 ? 0 : undefined,
  };
}
export interface PropertyTextInputProps {
  display: string;
  placeholder?: string;
  hint?: string;
  title?: string;
  disabled?: boolean;
  fullWidth?: boolean;
  className?: string;
  "aria-label"?: string;
  onCommitText(text: string): void;
  onArrowStep?(text: string, step: number, event: React.KeyboardEvent<HTMLInputElement>): string | null | undefined;
}

function PropertyTextInput({
  display: display,
  placeholder: placeholder,
  hint: hint,
  title: title,
  disabled: isDisabled,
  fullWidth: fullWidth,
  className: className,
  "aria-label": ariaLabel,
  onCommitText: onCommitText,
  onArrowStep: onArrowStep,
}: PropertyTextInputProps) {
  useUiLocale();
  let [text, setText] = (0,
    reactForPropertyInspectorField.useState)(display) as [
      string,
      React.Dispatch<React.SetStateAction<string>>,
    ],
    isFocusedRef = (0, reactForPropertyInspectorField.useRef)(
      false,
    ),
    isCancelledRef = (0, reactForPropertyInspectorField.useRef)(
      false,
    ),
    arrowCommittedTextRef = (0, reactForPropertyInspectorField.useRef)(
      null,
    ) as React.MutableRefObject<string | null>,
    isEditedRef = (0, reactForPropertyInspectorField.useRef)(
      false,
    );
  (0, reactForPropertyInspectorField.useEffect)((): void => {
    (!isFocusedRef.current || !isEditedRef.current) && setText(display);
  }, [display]);
  let hasEmptyPlaceholder: boolean = placeholder === emDashPlaceholder || placeholder === "";
  return (
    <TextInput
      type={"text"}
      value={text}
      placeholder={hasEmptyPlaceholder && hint !== undefined ? (hint) : (placeholder)}
      title={title}
      disabled={isDisabled}
      aria-label={ariaLabel}
      fullWidth={fullWidth}
      className={cn(
        placeholder !== "Mixed" &&
          !hasEmptyPlaceholder &&
          "placeholder:text-primary [&_input]:placeholder:text-primary",
        className,
      )}
      onFocus={(event: React.FocusEvent<HTMLInputElement>): void => {
        isFocusedRef.current = true;
        isEditedRef.current = false;
        event.target.select();
      }}
      onChange={(event: React.ChangeEvent<HTMLInputElement>): void => {
        arrowCommittedTextRef.current = null;
        isEditedRef.current = true;
        setText(event.target.value);
      }}
      onBlur={(): void => {
        isFocusedRef.current = false;
        let wasCancelled: boolean = isCancelledRef.current;
        isCancelledRef.current = false;
        let wasEdited: boolean = isEditedRef.current;
        isEditedRef.current = false;
        let wasArrowCommitted: boolean = arrowCommittedTextRef.current === text;
        arrowCommittedTextRef.current = null;
        wasEdited &&
          !wasCancelled &&
          !wasArrowCommitted &&
          text !== display &&
          onCommitText(text);
        setText(display);
      }}
      onKeyDown={(event: React.KeyboardEvent<HTMLInputElement>): void => {
        if (event.key === "Enter" || event.key === "Escape") {
          event.key === "Escape" &&
            ((isCancelledRef.current = true), setText(display));
          (event.target as HTMLInputElement).blur();
          return;
        }
        if (
          onArrowStep &&
          (event.key === "ArrowUp" || event.key === "ArrowDown")
        ) {
          if (event.metaKey || event.ctrlKey || event.nativeEvent.isComposing)
            return;
          let steppedText = onArrowStep(
            text,
            event.key === "ArrowUp" ? 1 : -1,
            event,
          );
          if (steppedText == null) return;
          event.preventDefault();
          arrowCommittedTextRef.current = steppedText;
          isEditedRef.current = true;
          setText(steppedText);
          onCommitText(steppedText);
          let target = event.target as HTMLInputElement;
          requestAnimationFrame((): void => target.select());
        }
      }}
    />
  );
}
function useFieldNumericArrowStep(props: PropertyCssNumberRowProps): React.ReactNode {
  let { text: text, isLiteral: isLiteral } = inspectorFieldDisplay(props.state),
    isNumeric: boolean =
      !text ||
      (isLiteral && parseCssNumber(text) != null) ||
      (classifyStyleValue(text).kind === "var" &&
        parseCssNumber(props.state.fallback) != null),
    containerRef = (0, reactForPropertyInspectorField.useRef)(
      null,
    ) as React.MutableRefObject<HTMLDivElement | null>,
    hasFocusRef = (0, reactForPropertyInspectorField.useRef)(
      false,
    ),
    wasNumericRef = (0, reactForPropertyInspectorField.useRef)(
      isNumeric,
    );
  (0,
  reactForPropertyInspectorField.useLayoutEffect)((): void => {
    if (
      wasNumericRef.current === isNumeric ||
      ((wasNumericRef.current = isNumeric), !hasFocusRef.current)
    )
      return;
    let inputElement = containerRef.current?.querySelector(
      'input:not([aria-hidden="true"])',
    ) as HTMLInputElement | null;
    inputElement?.focus();
    inputElement?.select();
  }, [isNumeric]);
  return (
    <div
      ref={containerRef}
      className={"contents"}
      onFocusCapture={(): boolean => (hasFocusRef.current = true)}
      onBlurCapture={(blurEvent: React.FocusEvent<HTMLDivElement>): boolean => {
        containerRef.current?.contains(blurEvent.relatedTarget as Node | null) ||
          (hasFocusRef.current = false);
        return false;
      }}
    >
      {isNumeric ? (<PropertyCssNumberRow {...props} />) : (<PropertyCssTextRow {...props} />)}
    </div>
  );
}
function PropertyCssNumberRow({
  state: state,
  onCommit: onCommit,
  shell: shell,
}: PropertyCssNumberRowProps) {
  useUiLocale();
  let { text: text, placeholder: placeholderText } = inspectorFieldDisplay(state),
    spec = state.spec,
    isVar =
      !!text && classifyStyleValue(text).kind === "var",
    parsedValue =
      text && !isVar ? parseCssNumber(text) : null,
    displayNumber = parseCssNumber(
      isVar ? (state.fallback ?? "") : placeholderText,
    );
  if (!displayNumber && placeholderText && !state.mixed) {
    let scrubStart =
      spec?.scrubFrom ??
      parseCssNumber(spec?.defaultValue)?.value;
    scrubStart != null &&
      (displayNumber = {
        value: scrubStart,
        unit: spec?.unit ?? "",
      });
  }
  let isPointerDownRef = (0, reactForPropertyInspectorField.useRef)(
      false,
    ),
    unit =
      parsedValue != null
        ? parsedValue.unit || spec?.unit || ""
        : spec?.unit === ""
          ? ""
          : displayNumber?.unit || spec?.unit || "",
    isFallbackUnit = displayNumber != null && displayNumber.unit === unit,
    isDefaultUnit = unit === (spec?.unit ?? ""),
    hasFineUnitStep =
      getFineUnitStep(unit, undefined) != null,
    step = isDefaultUnit ? (spec?.step ?? 1) : hasFineUnitStep ? 0.1 : 1,
    smallStep =
      unit === "" && Number.isInteger(step) && step >= 1
        ? step
        : hasFineUnitStep
          ? 0.01
          : undefined,
    bounds = fieldUnitBounds(unit, spec),
    currentNumber =
      state.mixed || parsedValue == null
        ? undefined
        : state.varSource
          ? roundCssNumber(parsedValue.value, unit)
          : parsedValue.value,
    commitScrubbed = (scrubbedNumber?: number): void =>
      onCommit(state.prop, formatCssNumber(scrubbedNumber, unit)),
    commitNumber = (nextNumber?: number): void => {
      let formattedValue = formatCssNumber(nextNumber, unit);
      formattedValue !== (state.varSource ?? state.value ?? "") &&
        onCommit(state.prop, formattedValue);
    },
    fallbackNumber = isFallbackUnit
      // isFallbackUnit 为 true 时 displayNumber 必然非空。
      ? roundCssNumber(displayNumber!.value, displayNumber!.unit)
      : (spec?.scrubFrom ?? 0),
    { start: startScrub, live: liveValue } = useLiveStyleScrub({
      value: currentNumber ?? fallbackNumber ?? 0,
      step: isDefaultUnit
        ? getFineUnitStep(unit, spec?.scrub)
        : hasFineUnitStep
          ? 0.01
          : 1,
      min: bounds.min,
      max: bounds.max,
      disabled: state.disabled || state.mixed,
      onScrub: commitScrubbed,
    }),
    scrubLabelProps =
      state.disabled || state.mixed
        ? undefined
        : {
            onPointerDown: (pointerEvent: React.PointerEvent<HTMLElement>): void => {
              isPointerDownRef.current = true;
              try {
                startScrub(pointerEvent);
              } finally {
                isPointerDownRef.current = false;
              }
            },
            className: "cursor-ew-resize touch-none",
          };
  return (
    <PropertyRow {...shell} labelProps={scrubLabelProps}>
      <NumericInput
        value={liveValue ?? currentNumber}
        mixed={state.mixed && liveValue == null}
        placeholder={
          displayNumber ? (String(roundCssNumber(displayNumber.value, displayNumber.unit)) + (isFallbackUnit ? "" : displayNumber.unit)) : (placeholderText === emDashPlaceholder ? (undefined) : (placeholderText))
        }
        hint={emDashPlaceholder}
        unit={
          unit && !state.mixed && (parsedValue != null || displayNumber != null)
            ? unit
            : undefined
        }
        unitScrubs={false}
        refuseLetters={true}
        ownUnit={unit}
        step={step}
        smallStep={smallStep}
        min={bounds.min}
        max={bounds.max}
        emptyStepFrom={state.mixed ? null : (currentNumber ?? fallbackNumber)}
        clearable={true}
        title={spec?.hint}
        aria-label={state.label}
        disabled={state.disabled}
        onValue={(nextNumber?: number): void => {
          if (nextNumber === undefined) {
            if (isPointerDownRef.current) return;
            onCommit(state.prop, null);
          } else commitNumber(nextNumber);
        }}
      />
    </PropertyRow>
  );
}
export {
  fieldUnitBounds,
  PropertyCssNumberRow,
  PropertyTextInput,
  useFieldNumericArrowStep,
};

