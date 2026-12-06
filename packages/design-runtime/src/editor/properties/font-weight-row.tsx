import { uiMessage } from '@minedesign/contracts/ui-messages';
import { useUiLocale } from '../../ui-locale.ts';
import { PropertyCssTextRow } from "./css-value-row";
import { inspectorFieldDisplay, emDashPlaceholder, type InheritedField } from "./inherited-field";
import { PropertyRow, type PropertyRowProps } from "./row";
import { PropertySelect } from "./select";
import { fontVariantKey, fontVariantLabel, includeCurrentFontVariant, parseFontVariantKey, TypographyFontVariantsFlatMapValue } from "../typography/font-variants";

export interface FontWeightRowState extends InheritedField {
  prop: string;
  companionValue?: string | null;
  companionFallback?: string | null;
  companionMixed?: boolean;
  faces?: unknown;
}

interface FontWeightRowProps {
  state: FontWeightRowState;
  onCommit(prop: string, value: unknown): void;
  onCommitMany?(commits: Array<{ prop: string; value: unknown }>): void;
  onFacesOpen?(): void;
  shell: Omit<PropertyRowProps, "label">;
}

function PropertyFontWeightRow({
  state: state,
  onCommit: onCommit,
  onCommitMany: onCommitMany,
  onFacesOpen: onFacesOpen,
  shell: shell,
}: FontWeightRowProps) {
  useUiLocale();
  let { text: value, isLiteral: isLiteral } = inspectorFieldDisplay(state),
    parseWeight = (weightText?: string): number | undefined =>
      weightText === "bold"
        ? 700
        : weightText === "normal"
          ? 400
          : /^\d+(\.\d+)?$/.test(weightText as string)
            ? Number(weightText)
            : undefined;
  if (value && (!isLiteral || parseWeight(value.trim()) === undefined))
    return (
      <PropertyCssTextRow
        state={state}
        onCommit={onCommit}
        shell={shell}
      />
    );
  let companionStyle = (state.companionValue ?? "").trim(),
    isItalic = /^(italic|oblique)/.test(
      companionStyle || (state.companionFallback ?? "").trim(),
    ),
    variant = {
      weight:
        parseWeight(value.trim()) ??
        parseWeight((state.fallback ?? "").trim()) ??
        400,
      italic: isItalic,
    },
    hasExplicitValue = value !== "" || companionStyle !== "",
    isMixed = state.mixed || state.companionMixed;
  return (
    <PropertyRow {...shell}>
      <PropertySelect
        aria-label={state.label}
        items={includeCurrentFontVariant(
          state.faces ?? TypographyFontVariantsFlatMapValue,
          variant,
        )}
        value={
          isMixed || !hasExplicitValue
            ? null
            : fontVariantKey(variant.weight, variant.italic)
        }
        placeholder={
          isMixed ? (uiMessage("inspector.fontWeightRow.mixed")) : (fontVariantLabel(variant.weight, variant.italic))
        }
        hint={emDashPlaceholder}
        title={
          !hasExplicitValue && !isMixed && !state.inheritedFrom ? (uiMessage("inspector.fontWeightRow.inheritedRightClickToKeep")) : (undefined)
        }
        disabled={state.disabled}
        onOpenChange={(isOpen: boolean): void => {
          isOpen && onFacesOpen?.();
        }}
        onChange={(variantKey: string): void => {
          let pickedVariant = parseFontVariantKey(variantKey);
          if (
            pickedVariant === undefined ||
            (hasExplicitValue &&
              !isMixed &&
              pickedVariant.weight === variant.weight &&
              pickedVariant.italic === variant.italic)
          )
            return;
          let fontStyleValue = pickedVariant.italic
              ? "italic"
              : isItalic
                ? "normal"
                : companionStyle || null,
            items: Array<{ prop: string; value: unknown }> = [
              {
                prop: state.prop,
                value: String(pickedVariant.weight),
              },
              {
                prop: "font-style",
                value: fontStyleValue,
              },
            ];
          if (onCommitMany) onCommitMany(items);
          else
            for (let commit of items)
              onCommit(commit.prop, commit.value);
        }}
      />
    </PropertyRow>
  );
}
export {
  PropertyFontWeightRow,
};

