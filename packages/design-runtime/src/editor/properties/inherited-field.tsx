import { useUiLocale } from '../../ui-locale.ts';
import { uiMessage } from '@minedesign/contracts/ui-messages';
import { Switch } from "../../cds/components/switch";
import { classifyStyleValue } from "../css/values";
import { PropertyRow, type PropertyRowProps } from "./row";

/** 属性面板读取的字段状态，可由继承编辑临时改写。 */
export interface InheritedField {
  prop?: string;
  label?: string;
  value?: string | null;
  fallback?: string | null;
  mixed?: boolean;
  inheritedFrom?: string;
  varSource?: string;
  disabled?: boolean;
  whyDisabled?: string;
  companionValue?: string | null;
  companionFallback?: string | null;
}

const emDashPlaceholder = "\u2014";
/** 字段是否有作者值或混合值。 */
const PropertiesInheritedFieldValue = (field?: InheritedField): boolean =>
  !!field && ((field.value != null && field.value !== "") || !!field.mixed);
/** 字段是否显示为“从上层继承”，不包含上层混合值。 */
const PropertiesInheritedFieldMixed = (field?: InheritedField): boolean =>
  PropertiesInheritedFieldValue(field) &&
  !(field!.mixed && field!.inheritedFrom);

interface PropertyToggleRowProps {
  shell?: Omit<PropertyRowProps, "label">;
  label?: string;
  on: boolean;
  disabled?: boolean;
  onToggle(on: boolean): void;
}

function PropertyToggleRow({
  shell: shell,
  label: label,
  on: on,
  disabled: isDisabled,
  onToggle: onToggle,
}: PropertyToggleRowProps) {
  useUiLocale();
  return (
    <PropertyRow
      label={label}
      {...shell}
      onPress={isDisabled ? undefined : () => onToggle(!on)}
    >
      <span
        data-testid={`dc-bool-${label?.toLowerCase()}`}
        className={"inline-flex"}
      >
        <Switch
          checked={on}
          onCheckedChange={onToggle}
          aria-label={label}
          disabled={isDisabled}
        />
      </span>
    </PropertyRow>
  );
}
function inspectorFieldDisplay(field: InheritedField): { text: string; placeholder: string; isLiteral: boolean } {
  if (field.mixed)
    return {
      text: "",
      get placeholder() { return uiMessage("inspector.inheritedField.mixed"); },
      isLiteral: false,
    };
  let fieldValue = field.value ?? "",
    valueKind = classifyStyleValue(fieldValue);
  return valueKind.kind === "unset"
    ? {
        text: "",
        placeholder: field.fallback || emDashPlaceholder,
        isLiteral: true,
      }
    : {
        text: fieldValue,
        placeholder: "",
        isLiteral: valueKind.kind === "literal",
      };
}
function isInheritedInspectorField(field?: InheritedField): field is InheritedField {
  return !!field && !!field.inheritedFrom && !field.mixed;
}
function inheritedFieldForEdit(field?: InheritedField): InheritedField | undefined {
  if (!field || !isInheritedInspectorField(field)) return field;
  let literalOrUndefined = (candidate?: string | null): string | undefined =>
    candidate != null &&
    candidate !== "" &&
    classifyStyleValue(candidate).kind === "literal"
      ? candidate
      : undefined;
  return {
    ...field,
    value: null,
    fallback: literalOrUndefined(field.value) ?? (field.fallback || field.value || ""),
    companionValue: null,
    companionFallback:
      literalOrUndefined(field.companionValue) ?? field.companionFallback,
  };
}
function inheritedFieldTooltip(field?: InheritedField): string | undefined {
  if (!isInheritedInspectorField(field)) return;
  let varSuffix = field.varSource ? ` (${field.varSource})` : "";
  return uiMessage("inspector.inheritedField.sourceEditToOverride", { source: String(field.inheritedFrom), variableSuffix: String(varSuffix) });
}
function inheritedFieldDescription(field?: InheritedField): string | undefined {
  if (isInheritedInspectorField(field))
    return uiMessage("inspector.inheritedField.inheritedFromEditToOverride", { source: String(field.inheritedFrom) });
}
function inheritedFieldsDisabledReason(...fields: Array<InheritedField | undefined>): string | undefined {
  let explicitReason = fields.find(
    (field?) => field?.disabled && field.whyDisabled,
  )?.whyDisabled;
  if (explicitReason !== undefined) return explicitReason;
  let { names: inheritedNames, partly: isPartly } =
    summarizeInheritedFields(fields);
  return inheritedNames.length > 0
    ? `${isPartly ? uiMessage("inspector.inheritedField.partlyFrom") : "From"} ${inheritedNames.join(", ")} \u2014 edit to override it here`
    : undefined;
}
function inheritedFieldsDescription(...fields: Array<InheritedField | undefined>): string | undefined {
  let { names: inheritedNames, partly: isPartly } =
    summarizeInheritedFields(fields);
  return inheritedNames.length > 0
    ? `${isPartly ? uiMessage("inspector.inheritedField.partlyInherited") : "Inherited"} from ${inheritedNames.join(", ")} \u2014 edit to override`
    : undefined;
}
function summarizeInheritedFields(fields: ReadonlyArray<InheritedField | undefined>): { names: string[]; partly: boolean } {
  let items = [
      ...new Set(
        fields
          .map(
            (field): string | undefined =>
              field && !field.mixed ? field.inheritedFrom : undefined,
          )
          .filter((source): source is string => !!source)
          .flatMap((sources): string[] => sources.split(", ")),
      ),
    ],
    hasOwnValue = fields.some(
      (field) =>
        field &&
        !field.mixed &&
        !field.inheritedFrom &&
        field.value != null &&
        field.value !== "",
    );
  return {
    names: items,
    partly: hasOwnValue,
  };
}
export {
  inheritedFieldDescription,
  inheritedFieldForEdit,
  inheritedFieldsDescription,
  inheritedFieldsDisabledReason,
  inheritedFieldTooltip,
  inspectorFieldDisplay,
  isInheritedInspectorField,
  PropertiesInheritedFieldMixed,
  PropertiesInheritedFieldValue,
  PropertyToggleRow,
  summarizeInheritedFields,
  emDashPlaceholder,
};
