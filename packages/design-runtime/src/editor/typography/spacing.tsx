import { useUiLocale } from '../../ui-locale.ts';
import { uiMessage } from '@minedesign/contracts/ui-messages';
/** Restored application module; prepare first, initialize in original order. */
import type * as ReactTypes from "react";
import { load_react_jsx_runtime } from "../../dependencies";
import { formatCssNumber, parseCssNumber, roundCssNumber } from "../css/values";
import { inheritedFieldForEdit, inheritedFieldsDescription, inheritedFieldsDisabledReason, PropertiesInheritedFieldMixed } from "../properties/inherited-field";
import type { CssNumberRowState } from "../properties/css-number-row";
import { useStyleCommitScrub } from "../properties/live-scrub";
import { NumericInput } from "../properties/numeric-input";
import { PropertyRow } from "../properties/row";
import { PropertyOptionIcon } from "../properties/tool-options";
import { LineHeightValue } from "../properties/tooltip";
import { toModuleNamespace } from "../../module-helpers";

/** 一次数值改动：属性名与新值（null 表示清空）。 */
export interface SpacingCommit {
  prop: string;
  value: string | null;
}
/** 解析后的 CSS 数值与单位。 */
interface ParsedCssNumber {
  value: number;
  unit: string;
}
/** 字段当前值：原文、已解析数值与回落值。 */
interface SpacingValue {
  v: string;
  n: ParsedCssNumber | null;
  fb: ParsedCssNumber | null;
}
/** 行高/字距两行的入参。 */
export interface PropertyTextSpacingProps {
  lh: CssNumberRowState;
  ls: CssNumberRowState;
  renderRows(rows: readonly object[]): ReactTypes.ReactNode;
  onCommitMany(commits: SpacingCommit[]): void;
}

var jsxTypographySpacing: typeof import("react/jsx-runtime");
var INHERITED_SPACING_FIELD_MIXED: typeof PropertiesInheritedFieldMixed;
function PropertyTextSpacing({
  lh: lh,
  ls: ls,
  renderRows: renderRows,
  onCommitMany: onCommitMany,
}: PropertyTextSpacingProps): ReactTypes.ReactNode {
  useUiLocale();
  let value = useStyleCommitScrub(
      (commitValues: SpacingCommit[]): void => onCommitMany(commitValues),
    ),
    disabledReason: string | undefined = inheritedFieldsDisabledReason(lh, ls),
    description: string | undefined = inheritedFieldsDescription(lh, ls),
    // 传进来的就是行状态；inheritedFieldForEdit 原样返回（或返回其展开副本），调用方保证 lh/ls 存在。
    lineHeightField: CssNumberRowState = inheritedFieldForEdit(lh) as CssNumberRowState,
    letterSpacingField: CssNumberRowState = inheritedFieldForEdit(ls) as CssNumberRowState,
    callback = (field: CssNumberRowState): SpacingValue => {
      let trimmedValue = (field.mixed ? "" : (field.value ?? "")).trim();
      return {
        v: trimmedValue,
        n: parseCssNumber(trimmedValue),
        fb: parseCssNumber(field.fallback ?? ""),
      };
    },
    lineHeightValue: SpacingValue = callback(lineHeightField),
    letterSpacingValue: SpacingValue = callback(letterSpacingField),
    isValidParsedValue = (parsedValue: SpacingValue, field: CssNumberRowState): boolean =>
      field.mixed || !parsedValue.v || parsedValue.n != null;
  if (!isValidParsedValue(lineHeightValue, lineHeightField) || !isValidParsedValue(letterSpacingValue, letterSpacingField))
    return (
      <jsxTypographySpacing.Fragment>
        {renderRows([lh, ls])}
      </jsxTypographySpacing.Fragment>
    );
  let resolveUnit = (parsedValue: SpacingValue, fallbackUnit: string): string =>
      parsedValue.n
        ? parsedValue.n.unit || fallbackUnit
        : fallbackUnit === ""
          ? ""
          : parsedValue.fb?.unit || fallbackUnit,
    formatFallbackValue = (
      property: SpacingValue,
      unit: string,
      field: CssNumberRowState,
    ): string =>
      property.fb
        ? formatCssNumber(
            roundCssNumber(property.fb.value, property.fb.unit),
            property.fb.unit === resolveUnit(property, unit) ? "" : property.fb.unit,
          )
        : field.fallback || "",
    getEmptyStep = (
      property: SpacingValue,
      unit: string,
      field: CssNumberRowState,
    ): number | null =>
      field.mixed
        ? null
        : property.fb && property.fb.unit === resolveUnit(property, unit)
          ? property.fb.value
          : (field.spec?.scrubFrom ?? (unit === "" ? 1.2 : 0)),
    getStepSize = (
      property: CssNumberRowState,
      parsedValue: SpacingValue,
      unit: string,
    ): number => {
      let resolvedUnit = resolveUnit(parsedValue, unit);
      return resolvedUnit === (property.spec?.unit ?? unit)
        ? (property.spec?.step ?? 1)
        : /^(em|rem|ch|ex|lh|rlh)$/.test(resolvedUnit)
          ? 0.1
          : 1;
    },
    renderNumericField = (
      property: CssNumberRowState,
      parsedValue: SpacingValue,
      prefixIcon: ReactTypes.ReactNode,
      ariaLabel: string,
      unit: string,
    ): ReactTypes.JSX.Element => (
      <NumericInput
        aria-label={ariaLabel}
        title={ariaLabel}
        prefix={prefixIcon}
        value={parsedValue.n ? parsedValue.n.value : undefined}
        min={property.spec?.min}
        max={property.spec?.max}
        emptyStepFrom={getEmptyStep(parsedValue, unit, property)}
        placeholder={
          property.mixed ? (undefined) : (formatFallbackValue(parsedValue, unit, property))
        }
        mixed={property.mixed}
        step={getStepSize(property, parsedValue, unit)}
        smallStep={getStepSize(property, parsedValue, unit)}
        clearable={true}
        refuseLetters={true}
        ownUnit={resolveUnit(parsedValue, unit)}
        unit={
          (parsedValue.n || parsedValue.fb) && resolveUnit(parsedValue, unit)
            ? resolveUnit(parsedValue, unit)
            : undefined
        }
        unitScrubs={false}
        steppers={false}
        disabled={property.disabled}
        onValue={(nextValue?: number): void =>
          onCommitMany([
            {
              prop: property.prop,
              value:
                nextValue === undefined
                  ? null
                  : formatCssNumber(
                      nextValue,
                      resolveUnit(parsedValue, unit),
                    ),
            },
          ])
        }
        onScrub={(scrubbedValue?: number): void =>
          value.onScrub([
            {
              prop: property.prop,
              value: formatCssNumber(
                scrubbedValue,
                resolveUnit(parsedValue, unit),
              ),
            },
          ])
        }
        onScrubEnd={value.onScrubEnd}
      />
    ),
    hasMixedValue: boolean =
      INHERITED_SPACING_FIELD_MIXED(lineHeightField) ||
      INHERITED_SPACING_FIELD_MIXED(letterSpacingField);
  return (
    <PropertyRow
      label={uiMessage("inspector.spacing.spacing")}
      data-testid={"dc-text-spacing"}
      disabled={lineHeightField.disabled || letterSpacingField.disabled}
      title={
        uiMessage("inspector.spacing.lineHeightLetterSpacing", { disabledReasonSuffix: String(disabledReason ? (" \u2014 " + disabledReason) : ("")) })
      }
      description={description}
      onReset={
        hasMixedValue
          ? (): void =>
              onCommitMany([
                {
                  prop: lineHeightField.prop,
                  value: null,
                },
                {
                  prop: letterSpacingField.prop,
                  value: null,
                },
              ])
          : undefined
      }
      onPress={(element: Element): void =>
        element.querySelector("input")?.focus()
      }
    >
      <div className={"grid min-w-0 flex-1 grid-cols-2 gap-2"}>
        {renderNumericField(
          lineHeightField,
          lineHeightValue,
          <PropertyOptionIcon icon={LineHeightValue} />,
          uiMessage("inspector.spacing.lineHeight"),
          "",
        )}
        {renderNumericField(
          letterSpacingField,
          letterSpacingValue,
          <PropertyOptionIcon icon={"LetterSpacing"} />,
          uiMessage("inspector.spacing.letterSpacing"),
          "px",
        )}
      </div>
    </PropertyRow>
  );
}
export {
  jsxTypographySpacing,
  INHERITED_SPACING_FIELD_MIXED,
  PropertyTextSpacing,
};
// 保留 install（spec 例外 ① 懒加载：经 load_react_jsx_runtime 取得 React 运行时命名空间，须在启动注入 React 后执行；并读取 PropertiesInheritedFieldMixed）
export function installEditorTypographySpacing(): () => void {
  return () => {
    jsxTypographySpacing = toModuleNamespace(
      load_react_jsx_runtime(),
      1,
    );
    INHERITED_SPACING_FIELD_MIXED =
      PropertiesInheritedFieldMixed;
  };
}
