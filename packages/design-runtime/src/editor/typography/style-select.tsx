import { useUiLocale } from '../../ui-locale.ts';
import { uiMessage } from '@minedesign/contracts/ui-messages';
/** Restored application module; prepare first, initialize in original order. */
import type * as ReactTypes from "react";
import { Button } from "@minedesign/cds/button/button";
import type { PropertySelectOption } from "../properties/select";
import { PropertySelectRow } from "../properties/rows";
import { PropertySegmentsRow } from "../properties/segments";
import { SessionStripTextItems } from "../session-strip/text";
import type { TypographySessionOption } from "./session-model";

/** 文字样式下拉读取的会话模型。 */
export interface TypographyStyleSelectModel {
  options: readonly TypographySessionOption[];
  value: string | null;
  mixed: boolean;
  matchedName: string | null;
  editsFor(fontSize?: string): [string, string | undefined][];
}
/** 文字样式下拉的入参。 */
export interface TypographyStyleSelectProps {
  model: TypographyStyleSelectModel;
  attached: boolean;
  disabled: boolean;
  onApply(edits: [string, string | undefined][]): void;
  onDetach(): void;
}
/** 文字列表样式的入参。 */
export interface TypographyVariantSelectProps {
  value: string;
  mixed: boolean;
  disabled: boolean;
  disabledReason: string | null | undefined;
  onChange(value: string): void;
  onReset?(): void;
}

function TypographyStyleSelect({
  model: model,
  attached: attached,
  disabled: isDisabled,
  onApply: onApply,
  onDetach: onDetach,
}: TypographyStyleSelectProps): ReactTypes.JSX.Element {
  useUiLocale();
  let value: PropertySelectOption[] = model.options.map(
    (styleOption: TypographySessionOption): PropertySelectOption => ({
      value: styleOption.value,
      label: styleOption.text,
      hint: styleOption.hint,
      labelStyle: styleOption.labelStyle,
      ...(styleOption.group !== undefined
        ? {
            group: styleOption.group,
          }
        : {}),
      ...(styleOption.subgroup !== undefined
        ? {
            subgroup: styleOption.subgroup,
          }
        : {}),
      ...(styleOption.title !== undefined
        ? {
            title: styleOption.title,
          }
        : {}),
    }),
  );
  return (
    <PropertySelectRow
      label={uiMessage("inspector.styleSelect.textStyle")}
      icon={attached ? "TextAa" : undefined}
      options={value}
      value={attached ? (model.value ?? "") : ""}
      placeholder={model.mixed ? (uiMessage("inspector.styleSelect.mixed")) : (attached ? ("") : (uiMessage("inspector.styleSelect.custom")))}
      title={
        value.length === 0 ? (uiMessage("inspector.styleSelect.noTypeStylesInThis")) : (!attached && !model.mixed && model.matchedName !== null ? (uiMessage("inspector.styleSelect.customMatches", { style: String(model.matchedName) })) : (undefined))
      }
      searchable={true}
      searchLabel={"Search styles"}
      disabled={isDisabled || value.length === 0}
      trailing={
        attached ? (
          <Button
            variant={"ghost"}
            iconOnly={true}
            icon={"Minus"}
            aria-label={uiMessage("inspector.styleSelect.detachFromTheTextStyle")}
            tooltip={
              uiMessage("inspector.styleSelect.detachEditFontWeightSizeLineHeightAndLetterSpacingOnThisText")
            }
            data-testid={"dc-text-detach"}
            disabled={isDisabled}
            onClick={onDetach}
          />
        ) : undefined
      }
      onChange={(selectedStyle?: string): void => onApply(model.editsFor(selectedStyle))}
    />
  );
}
function TypographyVariantSelect({
  value: selectedVariant,
  mixed: mixed,
  disabled: isDisabled,
  disabledReason: disabledReason,
  onChange: onChange,
  onReset: onReset,
}: TypographyVariantSelectProps): ReactTypes.JSX.Element {
  useUiLocale();
  return (
    <div
      className={"contents"}
      onMouseDown={(event: ReactTypes.MouseEvent<HTMLDivElement>): void => event.preventDefault()}
    >
      <PropertySegmentsRow
        label={uiMessage("inspector.styleSelect.list")}
        data-testid={"dc-text-list"}
        options={SessionStripTextItems}
        value={selectedVariant}
        mixed={mixed}
        disabled={isDisabled || disabledReason != null}
        title={disabledReason ?? (undefined)}
        onReset={onReset}
        onChange={onChange}
      />
    </div>
  );
}
export {
  TypographyStyleSelect,
  TypographyVariantSelect,
};
