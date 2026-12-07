import { uiMessage } from '@minedesign/contracts/ui-messages';
import { useUiLocale } from '../../ui-locale.ts';
import { parseEqualGridColumns, serializeEqualGridColumns } from "../css/grid";
import { PropertyTextInput } from "./css-number-row";
import { PropertyRow, type PropertyRowProps } from "./row";
import type { InheritedField } from "./inherited-field";

export interface GridRowState extends InheritedField {
  prop: string;
  spec?: {
    min?: number;
    max?: number;
    hint?: string;
  };
}

interface GridRowProps {
  state: GridRowState;
  onCommit(prop: string, value: unknown): void;
  shell: Omit<PropertyRowProps, "label">;
}

function PropertyGridColumnsRow({
  state: state,
  onCommit: onCommit,
  shell: shell,
}: GridRowProps) {
  useUiLocale();
  let columnCount = parseEqualGridColumns(
      state.mixed ? null : state.value,
    ),
    fallbackColumnCount = parseEqualGridColumns(state.fallback),
    minColumns = state.spec?.min ?? 1,
    maxColumns = state.spec?.max ?? 12,
    commitColumnsText = (text: string) => {
      let trimmedText = text.trim();
      if (!trimmedText) {
        onCommit(state.prop, null);
        return;
      }
      let parsedCount = /^\d{1,3}$/.test(trimmedText)
        ? parseInt(trimmedText, 10)
        : null;
      onCommit(
        state.prop,
        parsedCount != null && parsedCount >= 1
          ? serializeEqualGridColumns(
              Math.min(maxColumns, Math.max(minColumns, parsedCount)),
            )
          : trimmedText,
      );
    };
  return (
    <PropertyRow {...shell}>
      <PropertyTextInput
        display={state.mixed || columnCount == null ? "" : String(columnCount)}
        placeholder={
          state.mixed ? (uiMessage("inspector.gridRow.mixed")) : (fallbackColumnCount != null ? (String(fallbackColumnCount)) : (uiMessage("inspector.gridRow.auto")))
        }
        title={state.spec?.hint}
        aria-label={state.label}
        disabled={state.disabled}
        onCommitText={commitColumnsText}
        onArrowStep={(text: string, step: number): string | null => {
          if (state.mixed) return null;
          let baseCount = /^\d{1,3}$/.test(text.trim())
            ? parseInt(text.trim(), 10)
            : (columnCount ?? fallbackColumnCount ?? 1);
          return String(Math.min(maxColumns, Math.max(minColumns, baseCount + step)));
        }}
      />
    </PropertyRow>
  );
}
function parseGridSpan(spanText?: string | null): number | null {
  let normalizedText = (spanText ?? "").trim().toLowerCase(),
    spanMatch = /^span\s+(\d{1,2})$/.exec(normalizedText);
  if (!spanMatch) return null;
  let spanCount = parseInt(spanMatch[1], 10);
  return spanCount >= 1 ? spanCount : null;
}
function PropertyGridSpanRow({
  state: state,
  onCommit: onCommit,
  shell: shell,
}: GridRowProps) {
  useUiLocale();
  let span = parseGridSpan(state.mixed ? null : state.value),
    fallbackSpan = state.inheritedFrom
      ? parseGridSpan(state.fallback ?? null)
      : null,
    minSpan = state.spec?.min ?? 1,
    maxSpan = state.spec?.max ?? 12,
    commitSpan = (spanCount: number): void =>
      onCommit(
        state.prop,
        spanCount <= 1 ? (state.inheritedFrom ? "auto" : null) : `span ${spanCount}`,
      );
  return (
    <PropertyRow {...shell}>
      <PropertyTextInput
        display={state.mixed || span == null ? "" : String(span)}
        placeholder={
          state.mixed ? (uiMessage("inspector.gridRow.mixed")) : (String(parseGridSpan(state.fallback ?? null) ?? 1))
        }
        aria-label={state.label}
        disabled={state.disabled}
        onCommitText={(text: string) => {
          let trimmedText = text.trim();
          if (!trimmedText) return commitSpan(1);
          let parsedSpan = /^\d{1,2}$/.test(trimmedText)
            ? parseInt(trimmedText, 10)
            : null;
          parsedSpan != null
            ? commitSpan(Math.min(maxSpan, Math.max(minSpan, parsedSpan)))
            : onCommit(state.prop, trimmedText);
        }}
        onArrowStep={(text: string, step: number): string | null => {
          if (state.mixed) return null;
          let baseSpan = /^\d{1,2}$/.test(text.trim())
            ? parseInt(text.trim(), 10)
            : (span ?? fallbackSpan ?? 1);
          return String(Math.min(maxSpan, Math.max(minSpan, baseSpan + step)));
        }}
      />
    </PropertyRow>
  );
}
export {
  parseGridSpan,
  PropertyGridColumnsRow,
  PropertyGridSpanRow,
};

