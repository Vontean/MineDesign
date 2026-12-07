import { uiMessage } from '@minedesign/contracts/ui-messages';
import { useUiLocale } from "../hooks/use-ui-locale";
import type { ComboboxKey, ComboboxProps, FieldState, TextAreaProps, TextInputProps } from "../contracts/ui";
import * as React from "react";
import * as jsxFieldField from "react/jsx-runtime";
import * as jsxForFieldTextInput from "react/jsx-runtime";
import * as jsxForFieldTextArea from "react/jsx-runtime";
import * as jsxForFieldNumberInput from "react/jsx-runtime";
import * as jsxForFieldCombobox from "react/jsx-runtime";
import { ComboboxComboboxAssignValue, initializeComboboxFieldClassNames } from "../combobox/combobox";
import { Icon, initializeIconSizeMetrics } from "../components/icon";
import { initializeNumberInput, NumberInput } from "../components/number-field";
import { initializeComponentsTextArea, TextArea } from "../components/text-area";
import { initializeComponentsTextInput, TextInput } from "../components/text-input";
import { FieldStateContext, initializeFieldContext } from "./context";
import { cn, initializeClassNames } from "../theme/class-names";
import { Field as npm_Field_qg } from "@base-ui/react";
import { useLabelableContext } from "@base-ui/react/internals/labelable-provider";

interface FieldWrapProps {
  label?: React.ReactNode;
  hint?: React.ReactNode;
  error?: React.ReactNode;
  fieldClassName?: string;
  children?: React.ReactNode;
}
interface FieldRootProps extends React.ComponentPropsWithoutRef<"div"> {
  validationMode?: "onBlur" | "onChange" | "onSubmit";
  invalid?: boolean;
}
interface FieldTextInputProps extends FieldWrapProps, TextInputProps {
  required?: boolean;
}
interface FieldTextAreaProps extends FieldWrapProps, TextAreaProps {
  required?: boolean;
}
interface FieldNumberInputProps extends FieldWrapProps {
  required?: boolean;
  [property: string]: unknown;
}
interface FieldComboboxProps extends FieldWrapProps {
  required?: boolean;
  mode?: "select" | "input";
  triggerMode?: "summary" | "chips";
  [property: string]: unknown;
}
interface FieldExportsValue {
  Combobox: typeof FieldCombobox;
  Control: typeof FieldControl;
  Description: typeof FieldDescription;
  Error: typeof FieldError;
  Label: typeof FieldLabel;
  NumberInput: typeof FieldNumberInput;
  Root: typeof FieldRoot;
  TextArea: typeof FieldTextArea;
  TextInput: typeof FieldTextInput;
  Validity: typeof FieldValidity;
}
const reactFieldField = React;
const reactForFieldTextInput = React;
const reactForFieldTextArea = React;
const reactForFieldNumberInput = React;
const FieldFieldFalseTrueConfig: Record<string, Record<string, FieldState>> = {
  false: {
    false: {
      invalid: false,
      disabled: false,
    },
    true: {
      invalid: true,
      disabled: false,
    },
  },
  true: {
    false: {
      invalid: false,
      disabled: true,
    },
    true: {
      invalid: true,
      disabled: true,
    },
  },
};
function FieldCombobox({
  label,
  hint,
  error,
  required,
  fieldClassName,
  ...props
}: FieldComboboxProps): React.ReactElement {
  useUiLocale();
  return label == null &&
    hint == null &&
    !error &&
    fieldClassName === undefined &&
    props.mode !== "input" &&
    props.triggerMode !== "chips" ? (
    <ComboboxComboboxAssignValue required={required} {...(props as unknown as ComboboxProps<ComboboxKey>)} />
  ) : (
    <Field
      label={label}
      hint={hint}
      error={error}
      fieldClassName={fieldClassName}
    >
      <ComboboxComboboxAssignValue required={required} {...(props as unknown as ComboboxProps<ComboboxKey>)} />
    </Field>
  );
}
const FieldRoot = React.forwardRef<
  HTMLDivElement,
  FieldRootProps
>(function (
  {
    className,
    validationMode = "onBlur",
    ...props
  }: FieldRootProps,
  forwardedRef: React.ForwardedRef<HTMLDivElement>,
): React.ReactElement {
  return (
    <npm_Field_qg.Root
      ref={forwardedRef}
      data-cds={"Field"}
      validationMode={validationMode}
      {...props}
      className={cn(
        "flex flex-col gap-xs font-sans",
        className,
      )}
      render={(domProps, fieldState): React.ReactElement => (
        <FieldStateContext.Provider
          value={
            FieldFieldFalseTrueConfig[`${fieldState.disabled}`][
              `${fieldState.valid === false}`
            ]
          }
        >
          <div {...domProps} />
        </FieldStateContext.Provider>
      )}
    />
  );
});
FieldRoot.displayName = "Field.Root";
function useFieldLabelId(): string | undefined {
  let { labelId, controlId }: { labelId?: string; controlId?: string | null } =
    useLabelableContext();
  return labelId ?? (controlId ? `${controlId}-label` : undefined);
}
const FieldLabel = React.forwardRef<
  HTMLLabelElement,
  React.ComponentPropsWithoutRef<"label">
>(function (
  { className, id, ...props }: React.ComponentPropsWithoutRef<"label">,
  forwardedRef: React.ForwardedRef<HTMLLabelElement>,
): React.ReactElement {
  let fieldLabelId = useFieldLabelId();
  return (
    <npm_Field_qg.Label
      ref={forwardedRef}
      id={id ?? fieldLabelId}
      {...props}
      className={cn(
        "text-body font-medium leading-none text-primary",
        className,
      )}
    />
  );
});
FieldLabel.displayName = "Field.Label";
const FieldDescription = React.forwardRef<
  HTMLParagraphElement,
  React.ComponentPropsWithoutRef<"p">
>(function (
  { className, ...props }: React.ComponentPropsWithoutRef<"p">,
  forwardedRef: React.ForwardedRef<HTMLParagraphElement>,
): React.ReactElement {
  return (
    <npm_Field_qg.Description
      ref={forwardedRef}
      {...props}
      className={cn(
        "text-footnote font-normal leading-snug text-muted",
        className,
      )}
    />
  );
});
FieldDescription.displayName = "Field.Description";
const FieldError = React.forwardRef<
  HTMLDivElement,
  React.ComponentPropsWithoutRef<"div"> & { match?: boolean }
>(function (
  { className, children, ...props }: React.ComponentPropsWithoutRef<"div"> & { match?: boolean },
  forwardedRef: React.ForwardedRef<HTMLDivElement>,
): React.ReactElement {
  return (
    <npm_Field_qg.Error
      ref={forwardedRef}
      {...props}
      className={cn(
        "flex items-start gap-1 text-footnote font-normal leading-snug text-danger",
        className,
      )}
      render={(domProps): React.ReactElement => (
        <div {...domProps}>
          <Icon
            name={"WarningCircle"}
            size={"sm"}
            className={"mt-px shrink-0"}
          />
          <span>{children ?? (domProps.children)}</span>
        </div>
      )}
    />
  );
});
FieldError.displayName = "Field.Error";
function Field({
  label,
  hint,
  error,
  fieldClassName,
  children,
}: FieldWrapProps): React.ReactElement {
  return (
    <FieldRoot invalid={!!error || undefined} className={fieldClassName}>
      {label != null && (<FieldLabel>{label}</FieldLabel>)}
      {children}
      {hint != null && (<FieldDescription>{hint}</FieldDescription>)}
      {!!error && (<FieldError match={true}>{error}</FieldError>)}
    </FieldRoot>
  );
}
const FieldControl = npm_Field_qg.Control;
const FieldValidity = npm_Field_qg.Validity;
const FieldTextInput = React.forwardRef<
  HTMLInputElement,
  FieldTextInputProps
>(function (
  {
    label,
    hint,
    error,
    required,
    fieldClassName,
    ...props
  }: FieldTextInputProps,
  forwardedRef: React.ForwardedRef<HTMLInputElement>,
): React.ReactElement {
  return (
    <Field
      label={label}
      hint={hint}
      error={error}
      fieldClassName={fieldClassName}
    >
      <TextInput ref={forwardedRef} required={required} {...props} />
    </Field>
  );
});
FieldTextInput.displayName = "Field.TextInput";
const FieldTextArea = React.forwardRef<
  HTMLTextAreaElement,
  FieldTextAreaProps
>(function (
  {
    label,
    hint,
    error,
    required,
    fieldClassName,
    ...props
  }: FieldTextAreaProps,
  forwardedRef: React.ForwardedRef<HTMLTextAreaElement>,
): React.ReactElement {
  return (
    <Field
      label={label}
      hint={hint}
      error={error}
      fieldClassName={fieldClassName}
    >
      <TextArea ref={forwardedRef} required={required} {...props} />
    </Field>
  );
});
FieldTextArea.displayName = "Field.TextArea";
const FieldNumberInput = React.forwardRef<
  HTMLInputElement,
  FieldNumberInputProps
>(function (
  {
    label,
    hint,
    error,
    required,
    fieldClassName,
    ...props
  }: FieldNumberInputProps,
  forwardedRef: React.ForwardedRef<HTMLInputElement>,
): React.ReactElement {
  return (
    <Field
      label={label}
      hint={hint}
      error={error}
      fieldClassName={fieldClassName}
    >
      <NumberInput ref={forwardedRef} required={required} {...props} />
    </Field>
  );
});
FieldNumberInput.displayName = "Field.NumberInput";
FieldCombobox.displayName = "Field.Combobox";
const FieldExports: FieldExportsValue = {
  get Combobox() {
    return FieldCombobox;
  },
  get Control() {
    return FieldControl;
  },
  get Description() {
    return FieldDescription;
  },
  get Error() {
    return FieldError;
  },
  get Label() {
    return FieldLabel;
  },
  get NumberInput() {
    return FieldNumberInput;
  },
  get Root() {
    return FieldRoot;
  },
  get TextArea() {
    return FieldTextArea;
  },
  get TextInput() {
    return FieldTextInput;
  },
  get Validity() {
    return FieldValidity;
  },
};
/** 保留给调用方在各自初始化阶段调用。 */
function initializeFieldField(): void {
  initializeClassNames();
  initializeIconSizeMetrics();
  initializeFieldContext();
}
/** 保留给调用方在各自初始化阶段调用。 */
function initializeFieldTextInput(): void {
  initializeComponentsTextInput();
  initializeFieldField();
}
/** 保留给调用方在各自初始化阶段调用。 */
function initializeFieldTextArea(): void {
  initializeComponentsTextArea();
  initializeFieldField();
}
/** 保留给调用方在各自初始化阶段调用。 */
function initializeFieldNumberInput(): void {
  initializeNumberInput();
  initializeFieldField();
}
/** 保留给调用方在各自初始化阶段调用。 */
function initializeFieldCombobox(): void {
  initializeComboboxFieldClassNames();
  initializeFieldField();
}
/** 保留给调用方在各自初始化阶段调用。 */
function initializeFieldComponents(): void {
  initializeFieldField();
  initializeFieldTextInput();
  initializeFieldTextArea();
  initializeFieldNumberInput();
  initializeFieldCombobox();
}
export {
  Field,
  FieldCombobox,
  FieldControl,
  FieldDescription,
  FieldError,
  FieldExports,
  FieldFieldFalseTrueConfig,
  FieldLabel,
  FieldNumberInput,
  FieldRoot,
  FieldTextArea,
  FieldTextInput,
  FieldValidity,
  initializeFieldField,
  initializeFieldTextInput,
  initializeFieldTextArea,
  initializeFieldNumberInput,
  initializeFieldCombobox,
  initializeFieldComponents,
  jsxFieldField,
  jsxForFieldTextInput,
  jsxForFieldTextArea,
  jsxForFieldNumberInput,
  jsxForFieldCombobox,
  reactFieldField,
  reactForFieldTextInput,
  reactForFieldTextArea,
  reactForFieldNumberInput,
};
