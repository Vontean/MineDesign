import { uiMessage } from '@minedesign/contracts/ui-messages';
import type { ForwardComponent, TextInputProps } from "../contracts/ui";
import type * as React from "react";
import * as reactComponentsTextInput from "react";
import * as jsxComponentsTextInput from "react/jsx-runtime";
/** Restored application module; prepare first, initialize in original order. */
import { Button, fieldHoverShadowClassName, inlineInputClassName, ButtonButtonCss, initializeButtonButton, initializeFieldBoxClassNames } from "../button/button";
import { initializeDomRefComposition, useMergedRefs } from "../dom/ref-composition";
import { initializeFieldContext, useFieldDisabled, useFieldInvalid } from "../field/context";
import { initializeMenuPopupInteractiveSelector, useClickToFocus } from "../menu/popup";
import { initializeLabelsProviderContext, useLabel } from "../sheets/styles";
import { cn, initializeClassNames } from "../theme/class-names";
import { getSizeAttribute, initializeCdsRoot } from "../theme/root";
import { Field as npm_Field_qg } from "@base-ui/react";

var ButtonButtonCssAlias: string;
var ButtonButtonClassNamesAlias: string;
const ComponentsTextInputClassNames: string =
  "[&_[data-cds=Button]:not([data-cds-ghost])]:h-[var(--fhn)] [&_[data-cds=Button]:not([data-cds-ghost])]:rounded-[calc(var(--fr)-(var(--fh)-var(--fhn))/2)] [&_[data-cds=Button][data-cds-icon-only]:not([data-cds-ghost])]:w-[var(--fhn)]";
const endSlotButtonPaddingClassName: string =
  "has-[[data-cds-end-slot]_[data-cds=Button]:not([data-cds-ghost])]:pr-[calc((var(--cds-h-control)-var(--cds-h-control-nested))/2)]";
const TextInput: ForwardComponent<HTMLInputElement, TextInputProps> = reactComponentsTextInput.forwardRef<
  HTMLInputElement,
  TextInputProps
>(
  (
    {
      className: className,
      size: size,
      fullWidth = true,
      slotStart: slotStart,
      slotEnd: slotEnd,
      clearable = false,
      onClear: onClear,
      clearLabel: clearLabel,
      onChange: onChange,
      onKeyDown: onKeyDown,
      clearOnEscape = false,
      paddedClearSlot = false,
      minWidthWhenFullWidth = false,
      ...props
    }: TextInputProps,
    forwardedRef: React.ForwardedRef<HTMLInputElement>,
  ): React.ReactElement => {
    let {
        id: inputId,
        "aria-describedby": ariaDescribedBy,
        "aria-invalid": ariaInvalidProp,
        disabled: disabledProp,
        ...inputProps
      } = props,
      fieldControlProps = {
        id: inputId,
        "aria-describedby": ariaDescribedBy,
        disabled: disabledProp,
      },
      defaultClearLabel = useLabel("clear", "Clear"),
      clearAriaLabel = clearLabel ?? defaultClearLabel,
      isFieldInvalid = useFieldInvalid(),
      isInvalid = isFieldInvalid || ariaInvalidProp,
      isFieldDisabled = useFieldDisabled(),
      isDisabled = disabledProp || isFieldDisabled,
      widthClass = fullWidth ? "w-full" : "",
      inputRef = (0,
      reactComponentsTextInput.useRef)<HTMLInputElement | null>(null),
      { clickToFocusProps: clickToFocusHandlers } = useClickToFocus(
        () => inputRef.current?.focus(),
        {
          disabled: isDisabled,
          readOnly: inputProps.readOnly,
        },
      ),
      mergedInputRef = useMergedRefs(inputRef, forwardedRef),
      isControlled = inputProps.value !== undefined,
      [hasUncontrolledText, setHasUncontrolledText] = (0, reactComponentsTextInput.useState)(
        () =>
          inputProps.defaultValue !== undefined &&
          String(inputProps.defaultValue).length > 0,
      ),
      hasText = isControlled
        ? inputProps.value !== undefined && String(inputProps.value).length > 0
        : hasUncontrolledText,
      handleChange = (event: React.ChangeEvent<HTMLInputElement>): void => {
        clearable && !isControlled && setHasUncontrolledText(event.target.value.length > 0);
        onChange?.(event);
      },
      clearInput = (): void => {
        let current = inputRef.current;
        !isControlled &&
          current &&
          (Object.getOwnPropertyDescriptor(
            window.HTMLInputElement.prototype,
            "value",
          )?.set?.call(current, ""),
          current.dispatchEvent(
            new Event("input", {
              bubbles: true,
            }),
          ),
          setHasUncontrolledText(false));
        onClear?.();
        current?.focus();
      },
      showClearButton =
        (clearable === "always" || (clearable && hasText)) && !isDisabled,
      canClearText =
        clearOnEscape &&
        showClearButton &&
        hasText &&
        (!isControlled || onClear !== undefined) &&
        !inputProps.readOnly,
      handledEscapeRef = (0, reactComponentsTextInput.useRef)(false),
      suppressEscape = (event: React.KeyboardEvent<HTMLInputElement>): void => {
        event.preventDefault();
        event.stopPropagation();
        event.nativeEvent.stopImmediatePropagation();
      },
      handleInputKeyDown = (event: React.KeyboardEvent<HTMLInputElement>): void => {
        onKeyDown?.(event);
        if (!clearOnEscape) {
          return;
        }
        if (event.key === "Escape" && !event.repeat) {
          handledEscapeRef.current = false;
        }
        if (
          !(
            event.key === "Escape" &&
            !(
              event.metaKey ||
              event.ctrlKey ||
              event.altKey ||
              event.shiftKey
            ) &&
            !event.nativeEvent.isComposing &&
            event.nativeEvent.keyCode !== 229 &&
            !event.defaultPrevented &&
            !event.isPropagationStopped()
          )
        ) {
          return;
        }
        if (event.repeat) {
          if (handledEscapeRef.current) {
            suppressEscape(event);
          }
          return;
        }
        handledEscapeRef.current = canClearText && event.currentTarget.value !== "";
        if (handledEscapeRef.current) {
          suppressEscape(event);
          clearInput();
        }
      },
      clearButton = showClearButton ? (
        <Button
          iconOnly={true}
          variant={"ghost"}
          size={size === "sm" || size === "xs" ? "xs" : "sm"}
          className={
            "!size-[var(--fhn)] !rounded-[calc(var(--fr)-(var(--fh)-var(--fhn))/2)]"
          }
          icon={"X"}
          aria-label={clearAriaLabel}
          tooltip={false}
          tabIndex={canClearText ? -1 : undefined}
          onMouseDown={(event: React.MouseEvent<HTMLElement>) =>
            event.preventDefault()
          }
          onClick={clearInput}
        />
      ) : null;
    if (slotStart || slotEnd || clearable) {
      let isClearOnly = clearButton && !slotEnd,
        paddingRightClass = paddedClearSlot
          ? clearButton
            ? "pr-[calc((var(--cds-h-control)-var(--cds-h-control-nested))/2)]"
            : "pr-md"
          : isClearOnly
            ? "pr-0"
            : "pr-md",
        cssVarsClass =
          "[--fh:var(--cds-h-control)] [--fr:var(--cds-radius)] [--fhn:var(--cds-h-control-nested)]",
        endSlotClass = paddedClearSlot
          ? `flex shrink-0 items-center gap-[var(--cds-pad-sm,6px)] text-muted ${cssVarsClass} ${ComponentsTextInputClassNames}`
          : isClearOnly
            ? `flex aspect-square h-control shrink-0 items-center justify-center ${cssVarsClass}`
            : `flex shrink-0 items-center gap-[var(--cds-pad-sm,6px)] text-muted ${cssVarsClass} ${ComponentsTextInputClassNames}`;
      return (
        <div
          data-cds={"TextInput"}
          {...getSizeAttribute(size)}
          data-invalid={isFieldInvalid || undefined}
          onMouseDown={clickToFocusHandlers.onMouseDown}
          className={cn(
            ButtonButtonCssAlias,
            paddingRightClass,
            endSlotButtonPaddingClassName,
            "inline-flex",
            minWidthWhenFullWidth ? (fullWidth ? "w-full min-w-0" : "") : widthClass,
            isDisabled ? "cursor-default" : "cursor-text",
            "items-center gap-[var(--cds-pad-sm,6px)] has-[:focus-visible]:shadow-focus",
            "has-[input:disabled]:opacity-disabled",
            isDisabled ? undefined : fieldHoverShadowClassName,
            className,
          )}
        >
          {slotStart ? (<span className={"flex shrink-0 items-center text-muted"}>
              {slotStart}
            </span>) : (null)}
          <npm_Field_qg.Control
            {...fieldControlProps}
            render={
              <input
                ref={mergedInputRef}
                aria-invalid={isInvalid}
                {...inputProps}
                onChange={handleChange}
                onKeyDown={handleInputKeyDown}
                className={cn(
                  ButtonButtonClassNamesAlias,
                  "disabled:opacity-100",
                )}
              />
            }
          />
          {clearButton || slotEnd ? (<span data-cds-end-slot={""} className={endSlotClass}>
              {paddedClearSlot ? [slotEnd, clearButton] : [clearButton, slotEnd]}
            </span>) : (null)}
        </div>
      );
    }
    return (
      <npm_Field_qg.Control
        ref={forwardedRef}
        {...fieldControlProps}
        render={
          <input
            data-cds={"TextInput"}
            {...getSizeAttribute(size)}
            data-invalid={isFieldInvalid || undefined}
            aria-invalid={isInvalid}
            {...inputProps}
            onChange={handleChange}
            onKeyDown={handleInputKeyDown}
            className={cn(
              "cds-input cds-reset",
              ButtonButtonCssAlias,
              "pr-md",
              widthClass,
              "placeholder:text-muted outline-none focus-visible:outline-hidden enabled:[&:hover:not(:focus):not([data-invalid])]:shadow-field-hover focus-visible:shadow-focus disabled:opacity-disabled",
              className,
            )}
          />
        }
      />
    );
  },
);
TextInput.displayName = "TextInput";
/** 组件与固定样式已提升；按钮样式与依赖初始化保持原调用方的第一次调用时机。 */
export function initializeComponentsTextInput(): void {
  initializeClassNames();
  initializeLabelsProviderContext();
  initializeCdsRoot();
  initializeMenuPopupInteractiveSelector();
  initializeDomRefComposition();
  initializeButtonButton();
  initializeFieldBoxClassNames();
  initializeFieldContext();
  ButtonButtonCssAlias = ButtonButtonCss;
  ButtonButtonClassNamesAlias = inlineInputClassName;
}

export {
  ButtonButtonClassNamesAlias,
  ButtonButtonCssAlias,
  ComponentsTextInputClassNames,
  endSlotButtonPaddingClassName,
  jsxComponentsTextInput,
  reactComponentsTextInput,
  TextInput,
};
