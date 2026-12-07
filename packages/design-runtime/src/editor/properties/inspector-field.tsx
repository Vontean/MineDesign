import { useUiLocale } from '../../ui-locale.ts';
import { uiMessage } from '@minedesign/contracts/ui-messages';
import type * as React from "react";
import { cn } from "@minedesign/cds/theme/class-names";
import { EditorMenu } from "../chrome/context-menu";
import { ContrastLockup, summarizeContrastResults } from "../color/contrast-ui";
import { evaluateColorContrast } from "../color/contrast";
import { parseEqualGridColumns } from "../css/grid";
import { parseCssNumber } from "../css/values";
import { useInspectorContext } from "../inspector/context-part-2";
import { InspectorPropertySchemaBackdropFilterConfig, InspectorPropertySchemaBackgroundFontWeightFontStyleConfig } from "../inspector/property-schema";
import { PropertyAlignmentRow, PropertyCssSegmentsRow } from "./alignment-row";
import { PropertyImageRow } from "./asset-picker";
import { PropertyBackgroundRow } from "./background-editor";
import { PropertiesColorRowSizeFillShadowSet, PropertyCssColorRow, type PropertyCssColorRowProps } from "./color-row";
import { useFieldNumericArrowStep as R_useFieldNumericArrowStep } from "./css-number-row";
import { PropertyCssEnumRow, PropertyCssTextRow, propertyOptionLabel } from "./css-value-row";
import { PropertyFontFamilyRow } from "./font-family-row";
import { PropertyFontWeightRow } from "./font-weight-row";
import { parseGridSpan, PropertyGridColumnsRow, PropertyGridSpanRow } from "./grid-row";
import { inheritedFieldDescription, inheritedFieldForEdit, inheritedFieldTooltip, inspectorFieldDisplay, isInheritedInspectorField, PropertyToggleRow } from "./inherited-field";
import { PropertyRow } from "./row";
import { PropertyShadowRow } from "./shadow-row";
import { PropertySizingRow } from "./sizing-row";
import { PropertyTransformRow } from "./transform-row";
import type { PropertyActionItem } from "./primitives";
import * as jsxPropertiesSizingRow from "react/jsx-runtime";
import * as reactForPropertyInspectorField from "react";

const PropertiesInspectorFieldPattern = /^\s*\{\{([\s\S]+?)\}\}\s*$/;
const numericValuePattern = /^-?\d+(\.\d+)?$/;
const eventPropertyPattern = /^on(-|[A-Z])/;
const PropertiesInspectorFieldReplace = (cssName: string): string =>
  cssName.replace(
    /-([a-z])/g,
    (match: string, letter: string): string => letter.toUpperCase(),
  );
const PropertiesInspectorFieldTest = (name: string) =>
  /^(aria|data)-/.test(name)
    ? name
    : PropertiesInspectorFieldReplace(name);
const PropertiesInspectorFieldNameComponentFromSet = new Set([
  "name",
  "component",
  "from",
]);

/** 一条属性提交；value 为 null 表示取消该属性。 */
export interface InspectorFieldCommit {
  prop: string;
  value: unknown;
}

/** 一个属性字段在面板里的当前状态。 */
export interface InspectorFieldState {
  prop: string;
  label?: string;
  value?: string | null;
  companionValue?: string | null;
  fallback?: string | null;
  varSource?: string;
  companionVarSource?: string;
  varPartial?: string;
  companionVarPartial?: string;
  disabled?: boolean;
  mixed?: boolean;
  companionMixed?: boolean;
  stale?: boolean;
  whyDisabled?: string;
  inheritedFrom?: string;
  spec?: {
    editor?: string;
    options?: string[];
    optionLabels?: Record<string, string>;
    boolOnValue?: string;
    label?: string;
  };
  textFill?: {
    clipped?: boolean;
    transparentInk?: unknown;
  };
  noHug?: boolean;
  fixedSizeReason?: string;
  fillNoImageReason?: string;
  imageUploadOnlyReason?: string;
  alsoCommit?: InspectorFieldCommit[];
  alsoCommitOnClear?: InspectorFieldCommit[];
}

/** 属性字段编排器接收的回调与行级覆盖。 */
export interface PropertyInspectorFieldProps {
  state: InspectorFieldState;
  onCommit(prop: string, value: unknown): void;
  onCommitMany?(commits: InspectorFieldCommit[]): void;
  onRemoveRow?(): void;
  extraMenuItems?: PropertyActionItem[];
  trailing?: React.ReactNode;
  onPickImageFile?: (file: File) => void;
  [key: string]: unknown;
}

interface TextContrastState {
  ink: string;
  against: unknown;
  role: unknown;
}

interface InspectorMenuEntry {
  label: React.ReactNode;
  onSelect?: () => void;
  disabled?: boolean;
  variant?: "default" | "danger";
}

interface RowShell {
  label?: string;
  "data-testid"?: string;
  title?: string;
  description?: string;
  onReset?: () => void;
  trailing?: React.ReactNode;
  resetLabel?: string;
  onContextMenu?: (event: React.MouseEvent<HTMLElement>) => void;
}

function PropertyInspectorField(props: PropertyInspectorFieldProps): React.ReactNode {
  useUiLocale();
  let [menuPosition, setMenuPosition] = (0,
    reactForPropertyInspectorField.useState)(null) as [
    { x: number; y: number } | null,
    React.Dispatch<React.SetStateAction<{ x: number; y: number } | null>>,
  ],
    { textContrast: textContrast = null } = useInspectorContext() as {
      textContrast?: TextContrastState | null;
    },
    [isEditingAsText, setIsEditingAsText] = (0,
    reactForPropertyInspectorField.useState)(false) as [
    boolean,
    React.Dispatch<React.SetStateAction<boolean>>,
  ],
    isInherited: boolean = isInheritedInspectorField(props.state),
    effectiveProps: PropertyInspectorFieldProps =
      isInherited &&
      !props.state.stale &&
      (isEditingAsText ||
        !PropertiesColorRowSizeFillShadowSet.has(
          props.state.spec?.editor ?? "string",
        ))
        ? {
            ...props,
            state: inheritedFieldForEdit(props.state) as InspectorFieldState,
          }
        : props,
    { state: fieldState } = effectiveProps,
    shouldRefocusRef = (0, reactForPropertyInspectorField.useRef)(
      false,
    );
  (0, reactForPropertyInspectorField.useEffect)((): (() => void) | void => {
    if (!isEditingAsText && !shouldRefocusRef.current) return;
    let shouldRefocus: boolean = shouldRefocusRef.current;
    shouldRefocusRef.current = false;
    let focusInput = (): void => {
      let fieldElement = document.querySelector(
          `[data-testid="dc-prop-${fieldState.prop.replace(/["\\]/g, "\\$&")}"]`,
        ),
        activeElement = document.activeElement;
      if (
        shouldRefocus &&
        activeElement &&
        activeElement !== document.body &&
        !fieldElement?.contains(activeElement)
      )
        return;
      let inputElement = fieldElement?.querySelector(
        'input:not([aria-hidden="true"])',
      ) as HTMLInputElement | null;
      inputElement?.focus();
      inputElement?.select();
    };
    if (!shouldRefocus) return focusInput();
    let focusTimer = setTimeout(focusInput, 0);
    return (): void => clearTimeout(focusTimer);
  }, [isEditingAsText, fieldState.prop]);
  let { alsoCommit: alsoCommit, alsoCommitOnClear: alsoCommitOnClear } = fieldState,
    { onCommit: onCommit, onCommitMany: onCommitMany } = effectiveProps,
    commitProp = (0,
    reactForPropertyInspectorField.useCallback)(
      (prop: string, nextValue: unknown): void => {
        let prefixedProp: string | undefined =
            prop === fieldState.prop &&
            Object.hasOwn(
              InspectorPropertySchemaBackdropFilterConfig,
              prop,
            )
              ? InspectorPropertySchemaBackdropFilterConfig[prop]
              : undefined,
          extraCommits: InspectorFieldCommit[] = [
            ...(prefixedProp
              ? [
                  {
                    prop: prefixedProp,
                    value: nextValue,
                  },
                ]
              : []),
            ...((nextValue != null ? alsoCommit : alsoCommitOnClear) ?? []),
          ];
        if (extraCommits.length > 0) {
          if (onCommitMany)
            onCommitMany([
              {
                prop: prop,
                value: nextValue,
              },
              ...extraCommits,
            ]);
          else
            for (let commit of [
              {
                prop: prop,
                value: nextValue,
              },
              ...extraCommits,
            ])
              onCommit(commit.prop, commit.value);
        } else onCommit(prop, nextValue);
      },
      [alsoCommit, alsoCommitOnClear, onCommit, onCommitMany, fieldState.prop],
    ),
    copyDeclaration = (0,
    reactForPropertyInspectorField.useCallback)((): void => {
      let declarationValue: string = fieldState.mixed
        ? ""
        : (fieldState.varSource ?? fieldState.value ?? fieldState.fallback ?? "");
      navigator.clipboard
        ?.writeText(`${fieldState.prop}: ${declarationValue};`)
        .catch((): void => {});
    }, [fieldState]),
    companionProp: string | null = Object.hasOwn(
      InspectorPropertySchemaBackgroundFontWeightFontStyleConfig,
      fieldState.prop,
    )
      ? InspectorPropertySchemaBackgroundFontWeightFontStyleConfig[
          fieldState.prop
        ]
      : null,
    unsetProperty = (): void => {
      setIsEditingAsText(false);
      companionProp
        ? commitMany([
            {
              prop: fieldState.prop,
              value: null,
            },
            {
              prop: companionProp,
              value: null,
            },
          ])
        : commitProp(fieldState.prop, null);
    },
    hasValue: boolean =
      (((fieldState.value != null && fieldState.value !== "") ||
        (companionProp != null &&
          fieldState.companionValue != null &&
          fieldState.companionValue !== "")) &&
        !isInherited) ||
      (!!fieldState.mixed && !fieldState.inheritedFrom) ||
      !!fieldState.companionMixed,
    isHeadProp: boolean =
      fieldState.prop === "__headStart" || fieldState.prop === "__headEnd",
    menuItems: Array<InspectorMenuEntry | "separator"> = isHeadProp
      ? []
      : [
          {
            get label() { return uiMessage("inspector.inspectorField.unsetProperty"); },
            onSelect: unsetProperty,
            disabled: !hasValue || !!fieldState.disabled,
          },
          {
            get label() { return uiMessage("inspector.inspectorField.editAsText"); },
            onSelect: (): void => setIsEditingAsText(true),
            disabled: !!fieldState.disabled,
          },
          {
            get label() { return uiMessage("inspector.inspectorField.copyDeclaration"); },
            onSelect: copyDeclaration,
          },
          ...((effectiveProps.onRemoveRow && !isInherited && !fieldState.disabled) ||
          effectiveProps.extraMenuItems?.length
            ? (["separator"] as const)
            : []),
          ...(effectiveProps.onRemoveRow && !isInherited && !fieldState.disabled
            ? [
                {
                  get label() { return uiMessage("inspector.inspectorField.removeRow"); },
                  variant: "danger" as const,
                  onSelect: (): void => {
                    hasValue && unsetProperty();
                    effectiveProps.onRemoveRow?.();
                  },
                },
              ]
            : []),
          ...(effectiveProps.extraMenuItems ?? []),
        ],
    commitMany = (0,
    reactForPropertyInspectorField.useCallback)(
      (commits: InspectorFieldCommit[]): void => {
        let leftoverCommits: InspectorFieldCommit[] = (
            commits.some((commit) => commit.value != null)
              ? (alsoCommit ?? [])
              : []
          ).filter(
            (leftover) =>
              !commits.some(
                (commit) => commit.prop === leftover.prop,
              ),
          ),
          allCommits: InspectorFieldCommit[] = [...commits, ...leftoverCommits];
        if (onCommitMany) onCommitMany(allCommits);
        else
          for (let commit of allCommits)
            onCommit(commit.prop, commit.value);
      },
      [alsoCommit, onCommitMany, onCommit],
    ),
    resetHandler: (() => void) | undefined =
      (hasValue && !fieldState.disabled && fieldState.prop !== "__text" && !isHeadProp) ||
      (effectiveProps.onRemoveRow && !fieldState.disabled && !isInherited)
        ? (): void => {
            hasValue && unsetProperty();
            effectiveProps.onRemoveRow?.();
          }
        : undefined,
    rowShell: RowShell = {
      label: fieldState.label || undefined,
      "data-testid": `dc-prop-${fieldState.prop}`,
      title:
        fieldState.whyDisabled ??
        inheritedFieldTooltip(props.state) ??
        (fieldState.varSource
          ? uiMessage("inspector.inspectorField.authoredAsResolvedValue", { source: String(fieldState.varSource) })
          : undefined),
      description: inheritedFieldDescription(props.state),
      onReset: resetHandler,
      trailing: effectiveProps.trailing,
      resetLabel: effectiveProps.onRemoveRow
        ? hasValue
          ? uiMessage("inspector.inspectorField.unsetAndRemoveRow", { label: String(fieldState.label) })
          : uiMessage("inspector.inspectorField.removeNamedRow", { label: String(fieldState.label) })
        : uiMessage("inspector.inspectorField.unsetUseInherited", { label: String(fieldState.label) }),
      onContextMenu: isHeadProp
        ? undefined
        : (event: React.MouseEvent<HTMLElement>): void => {
            event.preventDefault();
            setMenuPosition({
              x: event.clientX,
              y: event.clientY,
            });
          },
    },
    rowProps: PropertyCssColorRowProps & Record<string, unknown> = {
      ...effectiveProps,
      onCommit:
        isEditingAsText && fieldState.spec?.editor === "number"
          ? (prop: string, nextValue: unknown): void => {
              commitProp(prop, nextValue);
              prop === fieldState.prop &&
                (nextValue == null ||
                  parseCssNumber(nextValue) != null) &&
                setTimeout((): void => {
                  shouldRefocusRef.current = true;
                  setIsEditingAsText(false);
                }, 0);
            }
          : commitProp,
      onCommitMany: commitMany,
      shell: rowShell,
    },
    { isLiteral: isLiteral } = inspectorFieldDisplay(
      props.state,
    ),
    currentValue = props.state.value,
    editorKind: string = isEditingAsText ? "string" : (fieldState.spec?.editor ?? "string"),
    row: React.ReactNode;
  if (fieldState.stale && !isEditingAsText) {
    let displayValue: string =
        fieldState.varSource ?? (fieldState.value || fieldState.companionValue || ""),
      isKnownOption: boolean =
        !!fieldState.spec?.options?.includes(displayValue) ||
        (fieldState.spec?.optionLabels != null &&
          Object.hasOwn(fieldState.spec.optionLabels, displayValue)),
      staleLabel: string = fieldState.mixed
        ? "Mixed"
        : isKnownOption
          ? propertyOptionLabel(fieldState.spec, displayValue)
          : displayValue;
    return (
      <jsxPropertiesSizingRow.Fragment>
        <PropertyRow
          {...rowShell}
          title={
            isInherited ? (uiMessage("inspector.inspectorField.sourceHasNoRow", { source: String(fieldState.inheritedFrom) })) : (rowShell.title ?? (uiMessage("inspector.inspectorField.setOnThisElementIt")))
          }
        >
          <span
            data-testid={`dc-stale-${fieldState.prop}`}
            className={cn(
              "min-w-0 truncate px-1 text-footnote",
              fieldState.mixed && "text-muted",
            )}
          >
            {staleLabel}
          </span>
        </PropertyRow>
        <EditorMenu
          at={menuPosition}
          onClose={(): void => setMenuPosition(null)}
          items={menuItems}
          minWidth={170}
          label={uiMessage("inspector.inspectorField.actions", { label: String(fieldState.label || (fieldState.prop)) })}
        />
      </jsxPropertiesSizingRow.Fragment>
    );
  }
  switch (editorKind) {
    case "bool": {
      let boolText: string = fieldState.mixed ? "" : (fieldState.value ?? "").trim(),
        boolOnValue: string | undefined = fieldState.spec?.boolOnValue;
      if (boolOnValue) {
        let effectiveText: string =
          boolText || (fieldState.mixed ? "" : (fieldState.fallback ?? "").trim());
        row = (
          <PropertyToggleRow
            shell={rowShell}
            label={fieldState.label}
            on={effectiveText.toLowerCase() === boolOnValue.toLowerCase()}
            disabled={fieldState.disabled}
            onToggle={(isOn: boolean): void =>
              commitProp(fieldState.prop, isOn ? boolOnValue : null)
            }
          />
        );
      } else {
        let offValue: string = fieldState.spec?.options?.[0] ?? "none";
        row = (
          <PropertyToggleRow
            shell={rowShell}
            label={fieldState.label}
            on={boolText !== offValue}
            disabled={fieldState.disabled}
            onToggle={(isOn: boolean): void =>
              commitProp(fieldState.prop, isOn ? null : offValue)
            }
          />
        );
      }
      break;
    }
    case "number":
      row =
        isInherited &&
        currentValue &&
        isLiteral &&
        parseCssNumber(currentValue) == null ? (
          <PropertyCssTextRow {...rowProps} />
        ) : (
          <R_useFieldNumericArrowStep {...rowProps} />
        );
      break;
    case "color": {
      if (fieldState.textFill === undefined) {
        row = <PropertyCssColorRow {...rowProps} />;
        break;
      }
      let contrastSpec: { against: unknown; role: unknown } | undefined =
          textContrast &&
          !fieldState.mixed &&
          !fieldState.disabled &&
          !fieldState.textFill.clipped &&
          fieldState.textFill.transparentInk === undefined
            ? {
                against: textContrast.against,
                role: textContrast.role,
              }
            : undefined,
        contrastResults: unknown =
          textContrast && contrastSpec !== undefined
            ? evaluateColorContrast(textContrast.ink, contrastSpec)
            : undefined,
        contrastSentence: string | undefined =
          contrastResults === undefined
            ? undefined
            : summarizeContrastResults(contrastResults).sentence,
        colorRow: React.ReactNode = (
          <PropertyRow
            {...rowShell}
            description={
              contrastSentence === undefined ? (rowShell.description) : (rowShell.description ? (rowShell.description.replace(/\.?\s*$/, ". ") + contrastSentence) : (contrastSentence))
            }
          >
            <PropertyBackgroundRow
              label={fieldState.label}
              value={fieldState.value}
              varSource={fieldState.varSource}
              varPartial={fieldState.varPartial}
              fallback={fieldState.fallback}
              disabled={fieldState.disabled}
              mixed={fieldState.mixed}
              inherited={!!fieldState.inheritedFrom}
              textFill={fieldState.textFill}
              contrast={contrastSpec}
              testId={`dc-color-${fieldState.prop}`}
              onCommitMany={commitMany}
            />
          </PropertyRow>
        );
      row = (
        <div data-dc={"contrast-row"}>
          {colorRow}
          {contrastResults !== undefined && textContrast ? (<PropertyRow
              label={""}
              className={"-mt-0.5 pb-1 [--prop-row-h:0px]"}
            >
              <ContrastLockup fg={textContrast.ink} results={contrastResults} />
            </PropertyRow>) : (null)}
        </div>
      );
      break;
    }
    case "select":
      row = <PropertyCssEnumRow {...rowProps} />;
      break;
    case "flexSeg":
      row = <PropertyCssSegmentsRow {...rowProps} />;
      break;
    case "typeStyle":
      row = <PropertyAlignmentRow {...rowProps} />;
      break;
    case "fontFace":
      row = <PropertyFontWeightRow {...rowProps} />;
      break;
    case "gridTracks":
      row =
        currentValue &&
        (!isLiteral || parseEqualGridColumns(currentValue) == null) ? (
          <PropertyCssTextRow {...rowProps} />
        ) : (
          <PropertyGridColumnsRow {...rowProps} />
        );
      break;
    case "gridSpan":
      row =
        currentValue &&
        (!isLiteral || parseGridSpan(currentValue) == null) ? (
          <PropertyCssTextRow {...rowProps} />
        ) : (
          <PropertyGridSpanRow {...rowProps} />
        );
      break;
    case "transform":
      row = <PropertyTransformRow {...rowProps} />;
      break;
    case "font":
      row = <PropertyFontFamilyRow {...rowProps} />;
      break;
    case "fill":
      row =
        !isLiteral && currentValue ? (
          <PropertyCssTextRow {...rowProps} />
        ) : (
          <PropertyRow {...rowShell}>
            <PropertyBackgroundRow
              label={fieldState.label}
              value={fieldState.value}
              companionValue={fieldState.companionValue}
              companionAuthored={fieldState.companionVarSource}
              valueAuthored={fieldState.varSource}
              varPartial={fieldState.varPartial}
              companionVarPartial={fieldState.companionVarPartial}
              fallback={fieldState.fallback}
              disabled={fieldState.disabled}
              mixed={fieldState.mixed || fieldState.companionMixed}
              inherited={!!fieldState.inheritedFrom}
              noImageReason={fieldState.fillNoImageReason}
              onCommitMany={commitMany}
            />
          </PropertyRow>
        );
      break;
    case "shadow":
      row =
        !isLiteral && currentValue ? (
          <PropertyCssTextRow {...rowProps} />
        ) : (
          <PropertyRow {...rowShell}>
            <PropertyShadowRow
              label={fieldState.label}
              prop={fieldState.prop}
              value={fieldState.value}
              fallback={fieldState.fallback}
              disabled={fieldState.disabled}
              mixed={fieldState.mixed}
              inherited={!!fieldState.inheritedFrom}
              onCommitMany={commitMany}
            />
          </PropertyRow>
        );
      break;
    case "image":
      row = (
        <PropertyRow {...rowShell}>
          <PropertyImageRow
            label={fieldState.label}
            value={fieldState.mixed ? null : fieldState.value}
            mixed={fieldState.mixed}
            disabled={fieldState.disabled}
            onCommit={(nextValue?: unknown): void =>
              commitProp(fieldState.prop, nextValue)
            }
            onPickFile={effectiveProps.onPickImageFile}
            uploadOnlyReason={fieldState.imageUploadOnlyReason}
          />
        </PropertyRow>
      );
      break;
    case "size":
      row = (
        <PropertySizingRow
          shell={rowShell}
          label={fieldState.label}
          prop={fieldState.prop}
          value={fieldState.value}
          fallback={fieldState.fallback}
          disabled={fieldState.disabled}
          mixed={fieldState.mixed}
          noHug={fieldState.noHug}
          fixedOnlyReason={fieldState.fixedSizeReason}
          onCommitMany={
            fieldState.inheritedFrom
              ? (commits: InspectorFieldCommit[]): void =>
                  commitMany(
                    commits.map(
                      (commit) =>
                        commit.prop === fieldState.prop && commit.value == null
                          ? {
                              ...commit,
                              value: "auto",
                            }
                          : commit,
                    ),
                  )
              : commitMany
          }
        />
      );
      break;
    default:
      row = <PropertyCssTextRow {...rowProps} />;
      break;
  }
  return (
    <jsxPropertiesSizingRow.Fragment>
      {row}
      <EditorMenu
        at={menuPosition}
        onClose={(): void => setMenuPosition(null)}
        items={menuItems}
        minWidth={170}
        label={uiMessage("inspector.inspectorField.actions", { label: String(fieldState.label || (fieldState.prop)) })}
      />
    </jsxPropertiesSizingRow.Fragment>
  );
}
export {
  PropertiesInspectorFieldNameComponentFromSet,
  PropertiesInspectorFieldPattern,
  numericValuePattern,
  eventPropertyPattern,
  PropertiesInspectorFieldReplace,
  PropertiesInspectorFieldTest,
  PropertyInspectorField,
};
