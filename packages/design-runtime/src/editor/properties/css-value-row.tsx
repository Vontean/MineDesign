import { uiCssLabel } from '@minedesign/contracts/ui-value';
import { uiMessage } from '@minedesign/contracts/ui-messages';
import { useUiLocale } from '../../ui-locale.ts';
import { normalizePropertyNumber } from "../inspector/property-schema";
import { PropertyTextInput } from "./css-number-row";
import { inspectorFieldDisplay, emDashPlaceholder, type InheritedField } from "./inherited-field";
import { PropertyRow, type PropertyRowProps } from "./row";
import { PropertySelect } from "./select";

export interface CssValueRowState extends InheritedField {
  prop: string;
  hint?: string;
  spec?: {
    options?: string[];
    optionLabels?: Record<string, string>;
  };
}

export interface CssValueRowProps {
  state: CssValueRowState;
  onCommit(prop: string, value: unknown): void;
  shell: Omit<PropertyRowProps, "label">;
}

function PropertyCssTextRow({
  state: state,
  onCommit: onCommit,
  shell: shell,
}: CssValueRowProps) {
  useUiLocale();
  let { text: value, placeholder: placeholder } = inspectorFieldDisplay(state);
  return (
    <PropertyRow {...shell}>
      <PropertyTextInput
        display={value}
        placeholder={placeholder}
        hint={state.hint}
        aria-label={state.label}
        disabled={state.disabled}
        onCommitText={(text: string) =>
          onCommit(
            state.prop,
            text.trim()
              ? normalizePropertyNumber(state.prop, text.trim())
              : null,
          )
        }
      />
    </PropertyRow>
  );
}
function propertyOptionLabel(spec: CssValueRowState["spec"] | undefined, optionName: string): string {
  let value = spec?.optionLabels?.[optionName];
  if (value) return uiCssLabel(optionName, value);
  let spacedName = optionName.replace(/-/g, " ");
  return uiCssLabel(optionName, spacedName.charAt(0).toUpperCase() + spacedName.slice(1));
}
function PropertyCssEnumRow({
  state: state,
  onCommit: onCommit,
  shell: shell,
}: CssValueRowProps) {
  useUiLocale();
  let { text: value, isLiteral: isLiteral } = inspectorFieldDisplay(state);
  if (!isLiteral && value)
    return (
      <PropertyCssTextRow state={state} onCommit={onCommit} shell={shell} />
    );
  let specOptions = state.spec?.options ?? [],
    currentValue = value || "",
    fallbackValue = (state.fallback ?? "").trim(),
    isInherited = currentValue === "" && !state.mixed,
    isCustomValue = currentValue !== "" && !specOptions.includes(currentValue),
    items = [...(isCustomValue ? [currentValue] : []), ...specOptions],
    toItemLabel = (optionValue: string): string =>
      isCustomValue && optionValue === currentValue
        ? optionValue
        : propertyOptionLabel(state.spec, optionValue),
    fallbackLabel = specOptions.includes(fallbackValue)
      ? propertyOptionLabel(state.spec, fallbackValue)
      : fallbackValue;
  return (
    <PropertyRow {...shell}>
      <PropertySelect
        aria-label={state.label}
        items={items.map(
          (optionValue: string) => ({
            value: optionValue,
            label: toItemLabel(optionValue),
          }),
        )}
        value={state.mixed ? null : currentValue || null}
        placeholder={state.mixed ? (uiMessage("inspector.cssValueRow.mixed")) : (fallbackValue ? (fallbackLabel) : (undefined))}
        hint={emDashPlaceholder}
        title={
          isInherited && !state.inheritedFrom ? (uiMessage("inspector.cssValueRow.inheritedRightClickToKeep")) : (undefined)
        }
        disabled={state.disabled}
        onChange={(nextValue: string): void => {
          (nextValue || null) !== (currentValue || null) &&
            onCommit(state.prop, nextValue || null);
        }}
      />
    </PropertyRow>
  );
}
export {
  PropertyCssEnumRow,
  PropertyCssTextRow,
  propertyOptionLabel,
};

