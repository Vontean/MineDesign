import { uiMessage } from '@minedesign/contracts/ui-messages';
import { useUiLocale } from "../hooks/use-ui-locale";
import type {
  CheckboxGlyphProps,
  CheckboxVisualProps,
  ControlSize,
} from "../contracts/ui";
import type * as React from "react";
import * as reactComponentsCheckbox from "react";
import * as jsxComponentsCheckbox from "react/jsx-runtime";
/** Restored application module; prepare first, initialize in original order. */
import { Field } from "../field/field";
import { asElement } from "../hooks/stable-callback";
import { DisabledReasonTooltip } from "../tooltip/tooltip";
import { preventMultipleClickSelection, withSelectionPrevention } from "../dom/selection-prevention";
import { cn } from "../theme/class-names";
import { getSizeAttribute } from "../theme/root";
import { Icon } from "./icon";
import { clsx as npm_clsx_Ea } from "clsx";
import { Checkbox as npm_Checkbox } from "@base-ui/react";

export type CheckboxProps = Omit<
  import("@base-ui/react/checkbox").Checkbox.Root.Props,
  "className"
> & {
  className?: string;
  label?: React.ReactNode;
  description?: React.ReactNode;
  size?: ControlSize;
  disabledReason?: React.ReactNode;
};

export type FieldCheckboxProps = CheckboxProps & {
  hint?: React.ReactNode;
  error?: React.ReactNode;
  fieldClassName?: string;
  children?: React.ReactNode;
};

export const ComponentsCheckboxClassNames =
  "flex shrink-0 size-[var(--cds-checkbox)] items-center justify-center rounded-[var(--cds-checkbox-radius)] border border-strong bg-transparent";
export const ComponentsCheckboxControlLabelClassNames =
  "inline-flex gap-xs text-start font-sans text-body font-normal text-primary";
export const ComponentsCheckboxLabelAlignmentClassNames =
  "mt-[calc((1lh_-_var(--cds-checkbox,1rem))_/_2)]";
const ComponentsCheckboxIndicatorClassNames: string = `${ComponentsCheckboxClassNames} transition-colors duration-fast ease-out motion-reduce:transition-none group-data-[unchecked]/cb:group-hover/cb:border-stronger group-data-[checked]/cb:bg-fill-accent group-data-[checked]/cb:border-transparent group-data-[indeterminate]/cb:bg-fill-accent group-data-[indeterminate]/cb:border-transparent group-data-[checked]/cb:group-hover/cb:bg-fill-accent-hover group-data-[indeterminate]/cb:group-hover/cb:bg-fill-accent-hover group-data-[disabled]/cb:group-data-[unchecked]/cb:group-hover/cb:border-strong group-focus-visible/cb:shadow-focus`;

/** 控件层只复用共享视觉块；模块内没有需要启动时赋值的变量。 */
export function initializeComponentsCheckbox(): void {}
function CheckboxGlyph({
  indeterminate = false,
}: CheckboxGlyphProps): React.ReactElement {
  useUiLocale();
  return (
    <Icon
      name={indeterminate ? "Minus" : "Check"}
      size={"sm"}
      bold={true}
      style={{
        fontSize: "var(--cds-checkbox-glyph)",
      }}
    />
  );
}
function CheckboxVisual({
  checked: checked,
  indeterminate = false,
  className: className,
}: CheckboxVisualProps): React.ReactElement {
  useUiLocale();
  let value = checked || indeterminate;
  return (
    <span
      data-checked={checked && !indeterminate ? "" : undefined}
      data-indeterminate={indeterminate ? "" : undefined}
      data-unchecked={value ? undefined : ""}
      className={cn(
        ComponentsCheckboxClassNames,
        value && "bg-fill-accent border-transparent",
        className,
      )}
    >
      {value && (<span className={"text-on-accent"}>
          <CheckboxGlyph indeterminate={indeterminate} />
        </span>)}
    </span>
  );
}
const Checkbox = reactComponentsCheckbox.forwardRef<
  HTMLElement,
  CheckboxProps
>(function Checkbox(
  {
    label: label,
    description: description,
    size: size,
    className: className,
    disabledReason: disabledReason,
    "aria-describedby": ariaDescribedby,
    "aria-labelledby": ariaLabelledby,
    onMouseDown: onMouseDown,
    ...props
  }: CheckboxProps,
  forwardedRef: React.ForwardedRef<HTMLElement>,
): React.ReactElement {
  useUiLocale();
  let value = reactComponentsCheckbox.useId(),
    descriptionId = reactComponentsCheckbox.useId(),
    hasLabel =
      label !== null &&
      label !== undefined &&
      typeof label !== "boolean" &&
      label !== "",
    hasDescription = hasLabel && !!description,
    [previousIndeterminate, setPreviousIndeterminate] =
      reactComponentsCheckbox.useState(props.indeterminate ?? false),
    isIndeterminate =
      props.indeterminate === true ||
      (props.checked === false && previousIndeterminate);
  if (isIndeterminate !== previousIndeterminate) {
    setPreviousIndeterminate(isIndeterminate);
  }
  let checkbox = (
    <npm_Checkbox.Root
      ref={forwardedRef}
      data-cds={"Checkbox"}
      aria-labelledby={
        ariaLabelledby ||
        (hasDescription && !props["aria-label"] ? value : undefined)
      }
      aria-describedby={
        [ariaDescribedby, hasDescription ? descriptionId : undefined]
          .filter(Boolean)
          .join(" ") || undefined
      }
      {...props}
      {...(size === "xxs"
        ? {
            "data-size": "xxs",
          }
        : getSizeAttribute(size))}
      onMouseDown={withSelectionPrevention(
        onMouseDown,
      )}
      className={cn(
        "cds-reset group/cb border-0 outline-none focus-visible:outline-hidden data-[disabled]:opacity-disabled",
        ComponentsCheckboxControlLabelClassNames,
        hasLabel ? "items-start" : "items-center",
        size === "xxs" &&
          "[--cds-checkbox:var(--cds-checkbox-xxs)] [--cds-checkbox-radius:var(--cds-checkbox-xxs-radius)] [--cds-checkbox-glyph:var(--cds-checkbox-xxs-glyph)]",
        className,
      )}
    >
      {[<span
          className={npm_clsx_Ea(
            ComponentsCheckboxIndicatorClassNames,
            hasLabel && ComponentsCheckboxLabelAlignmentClassNames,
          )}
        >
          <span
            className={
              "text-on-accent [clip-path:inset(0_100%_0_0)] transition-[clip-path] duration-snap ease-out motion-reduce:transition-none group-data-[checked]/cb:[clip-path:inset(0)] group-data-[checked]/cb:duration-base group-data-[indeterminate]/cb:[clip-path:inset(0)] group-data-[indeterminate]/cb:duration-base"
            }
          >
            <CheckboxGlyph indeterminate={isIndeterminate} />
          </span>
        </span>, hasLabel &&
          (hasDescription ? (
            <span className={"flex min-w-0 flex-col"}>
              {[<span id={value}>{label}</span>, <span
                  id={descriptionId}
                  className={"text-footnote leading-snug text-muted"}
                >
                  {description}
                </span>]}
            </span>
          ) : (
            <span>{label}</span>
          ))]}
    </npm_Checkbox.Root>
  );
  if (disabledReason === undefined) {
    return checkbox;
  }
  return (
    <DisabledReasonTooltip
      reason={props.disabled ? disabledReason : undefined}
    >
      {checkbox}
    </DisabledReasonTooltip>
  );
});
Checkbox.displayName = "Checkbox";
const FieldCheckbox = reactComponentsCheckbox.forwardRef<
  HTMLElement,
  FieldCheckboxProps
>(function FieldCheckbox(
  {
    label: label,
    description: description,
    error: error,
    fieldClassName: fieldClassName,
    className: className,
    "aria-labelledby": ariaLabelledby,
    "aria-describedby": ariaDescribedby,
    ...props
  }: FieldCheckboxProps,
  forwardedRef: React.ForwardedRef<HTMLElement>,
): React.ReactElement {
  useUiLocale();
  let value = reactComponentsCheckbox.useId(),
    descriptionId = reactComponentsCheckbox.useId();
  return (
    <Field error={error} fieldClassName={fieldClassName}>
      <label
        {...getSizeAttribute(props.size)}
        onMouseDown={preventMultipleClickSelection}
        onClick={preserveFieldCheckboxFocus}
        className={cn(
          ComponentsCheckboxControlLabelClassNames,
          "group/cb items-start self-start",
          props.disabled ? "cursor-default" : "cursor-interactive",
          className,
        )}
      >
        {[<span
            className={npm_clsx_Ea(
              "flex",
              ComponentsCheckboxLabelAlignmentClassNames,
            )}
          >
            <Checkbox
              ref={forwardedRef}
              aria-labelledby={ariaLabelledby || value}
              aria-describedby={
                [ariaDescribedby, description ? descriptionId : undefined]
                  .filter(Boolean)
                  .join(" ") || undefined
              }
              {...props}
            />
          </span>, <span
            className={cn(
              "flex min-w-0 flex-col",
              props.disabled && "text-disabled",
            )}
          >
            {[<span id={value}>{label}</span>, !!description && (
                <span
                  id={descriptionId}
                  className={cn(
                    "text-footnote leading-snug text-muted",
                    props.disabled && "text-disabled",
                  )}
                >
                  {description}
                </span>
              )]}
          </span>]}
      </label>
    </Field>
  );
});
FieldCheckbox.displayName = "Field.Checkbox";
function preserveFieldCheckboxFocus(
  event: React.MouseEvent<HTMLLabelElement>,
): void {
  if (
    asElement(event.target)
      ?.closest('label, [role="button"]')
      ?.matches('[role="button"]:not(a[href])')
  ) {
    event.preventDefault();
  }
}
export {
  Checkbox,
  CheckboxGlyph,
  CheckboxVisual,
  FieldCheckbox,
  jsxComponentsCheckbox,
  preserveFieldCheckboxFocus,
};
