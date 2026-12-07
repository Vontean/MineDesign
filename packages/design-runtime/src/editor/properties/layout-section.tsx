import { useUiLocale } from '../../ui-locale.ts';
import { uiMessage } from '@minedesign/contracts/ui-messages';
import type * as React from "react";
import { Button, Button as Button_r } from "@minedesign/cds/button/button";
import { cn } from "@minedesign/cds/theme/class-names";
import { parseEqualGridColumns, serializeEqualGridColumns } from "../css/grid";
import { parseCssTransform, serializeCssTransform } from "../css/transforms";
import { parseCssNumber } from "../css/values";
import { jsxMediaPlaybackControls, PropertiesInheritedFieldMixedAlias, PropertiesInheritedFieldValueAlias, reactForInspectorLayoutSection } from "../media/playback-controls";
import { PropertiesBoxLayoutStaticRelativeAbsoluteConfig, PropertyBoxSides, PropertyFlexAlignment, PropertyPositionXY } from "./box-layout";
import { inheritedFieldForEdit, inheritedFieldsDescription, inheritedFieldsDisabledReason } from "./inherited-field";
import { NumericInput } from "./numeric-input";
import { secondaryIconButtonClassName, PropertyActions } from "./primitives";
import { PropertyRow } from "./row";
import { PropertySection } from "./section";
import { PropertiesSizingRowLeftHcenterRightConfig } from "./sizing-row";
import { PropertyOptionIcon } from "./tool-options";
import { tableColumnsIcon, tableRowsIcon, type PropertiesTooltipIcon } from "./tooltip";
import type { PropertyActionItem } from "./primitives";

/** 布局面板读取的一行样式属性。 */
export interface LayoutStyleRow {
  prop: string;
  value?: string | null;
  fallback?: string | null;
  mixed?: boolean;
  disabled?: boolean;
  inheritedFrom?: string;
  spec?: {
    editor?: string;
    optionLabels?: Record<string, string>;
    longTail?: boolean;
    [key: string]: unknown;
  };
  [key: string]: unknown;
}

/** 一条待提交的样式属性。 */
export interface LayoutCommit {
  prop: string;
  value: unknown;
}

interface LayoutSectionProps {
  rows: readonly LayoutStyleRow[];
  parentDisplay?: string;
  display?: string;
  multi?: boolean;
  standaloneTranslate?: boolean;
  disabledAll?: boolean;
  disabledWhy?: string;
  noMargins?: string;
  onCommitMany(commits: LayoutCommit[]): void;
}

function LayoutSection({
  rows: rows,
  parentDisplay: parentDisplay,
  display: display,
  multi: multi,
  standaloneTranslate: standaloneTranslate,
  disabledAll: disabledAll,
  disabledWhy: disabledWhy,
  noMargins: noMargins,
  onCommitMany: onCommitMany,
}: LayoutSectionProps): React.ReactNode {
  useUiLocale();
  let entries: Map<string, LayoutStyleRow> = new Map(
      rows.map((row) => [row.prop, row]),
    ),
    readRowValue = (prop: string, defaultValue = ""): string => {
      let rowEntry = entries.get(prop);
      return (
        (rowEntry && !rowEntry.mixed ? (rowEntry.value ?? "") : "") ||
        rowEntry?.fallback ||
        defaultValue
      )
        .trim()
        .toLowerCase();
    },
    positionEntry = entries.get("position"),
    positionValue: string =
      (multi
        ? (positionEntry && !positionEntry.mixed ? (positionEntry.value ?? "") : "")
            .trim()
            .toLowerCase()
        : readRowValue("position")) || "static",
    isAbsolute: boolean = positionValue === "absolute" || positionValue === "fixed",
    parentDisplayText: string = (parentDisplay ?? "").toLowerCase(),
    isPlacedByParent: boolean =
      parentDisplay === undefined ||
      parentDisplayText.includes("flex") ||
      parentDisplayText.includes("grid"),
    hasPartialSize = (sizeEntry?: LayoutStyleRow): boolean => {
      if (!sizeEntry || !PropertiesInheritedFieldValueAlias(sizeEntry))
        return false;
      let parsedSize = parseCssNumber(
        (sizeEntry.value ?? "").trim(),
      );
      return (
        parsedSize != null && !(parsedSize.unit === "%" && parsedSize.value >= 100)
      );
    },
    hasFixedWidth: boolean = hasPartialSize(entries.get("width")),
    hasFixedHeight: boolean = hasPartialSize(entries.get("height")),
    isPositionMixed: boolean = !!entries.get("position")?.mixed,
    isTransformMixed: boolean = !!entries.get("transform")?.mixed,
    displayText: string = (
      readRowValue("display", "") ||
      (display ?? "")
    ).toLowerCase(),
    isBlockLevel: boolean =
      /^(block|flex|grid|flow-root|table|list-item)(\s|$)/.test(displayText),
    canAlignWithMargins: boolean = !multi && !isPlacedByParent && hasFixedWidth && isBlockLevel,
    isAlignBlocked: boolean =
      !!disabledAll || isPositionMixed || isTransformMixed || !!standaloneTranslate,
    canAlignHorizontally: boolean = !isAlignBlocked && (isAbsolute || (canAlignWithMargins && !noMargins)),
    canAlignVertically: boolean = !isAlignBlocked && isAbsolute,
    canCenterHorizontally: boolean = canAlignHorizontally && hasFixedWidth && !noMargins,
    canCenterVertically: boolean = canAlignVertically && hasFixedHeight && !noMargins,
    disabledReason: string | undefined = disabledAll
      ? (disabledWhy ?? "Read-only selection")
      : noMargins && !isAbsolute
        ? noMargins
        : isPositionMixed
          ? uiMessage("inspector.layoutSection.theSelectionMixesPositionedAnd")
          : isTransformMixed
            ? uiMessage("inspector.layoutSection.theSelectedElementsCarryDifferent")
            : standaloneTranslate
              ? uiMessage("inspector.layoutSection.thisElementIsShiftedWith")
              : isPlacedByParent && !isAbsolute
                ? uiMessage("inspector.layoutSection.placedByItsParentSelect")
                : multi && !isAbsolute
                  ? "In-flow elements align one at a time \u2014 select one"
                  : !isAbsolute && !isBlockLevel
                    ? uiMessage("inspector.layoutSection.anInlineElementIgnoresAuto")
                    : !isAbsolute && !hasFixedWidth
                      ? uiMessage("inspector.layoutSection.giveItAFixedWidth")
                      : undefined,
    resetTranslateEdits = (
      axis: "x" | "y",
      force: boolean = false,
    ): LayoutCommit[] => {
      if (!isAbsolute && !force) return [];
      let transformEntry = entries.get("transform");
      if (
        !PropertiesInheritedFieldValueAlias(transformEntry) ||
        transformEntry!.mixed
      )
        return [];
      let parsedTransform = parseCssTransform(transformEntry!.value as string);
      if (!parsedTransform || parsedTransform[axis].value === 0) return [];
      let serializedTransform: string = serializeCssTransform({
        ...parsedTransform,
        [axis]: {
          value: 0,
          unit: "px",
        },
      });
      return [
        {
          prop: "transform",
          value: serializedTransform === "none" || serializedTransform === "" ? "none" : serializedTransform,
        },
      ];
    },
    resetTranslateX: LayoutCommit[] = resetTranslateEdits("x"),
    resetTranslateY: LayoutCommit[] = resetTranslateEdits("y"),
    isRelative: boolean = positionValue === "relative",
    setOffsetEdit = (prop: string, newValue: unknown): LayoutCommit[] =>
      noMargins && prop.startsWith("margin-")
        ? []
        : isAbsolute ||
            isRelative ||
            PropertiesInheritedFieldValueAlias(
              entries.get(prop),
            )
          ? [
              {
                prop: prop,
                value: newValue,
              },
            ]
          : [],
    inFlowResetEdits: LayoutCommit[] = [
      ...(isRelative
        ? [...setOffsetEdit("left", "0px"), ...setOffsetEdit("right", "auto")]
        : []),
      ...resetTranslateEdits("x", true),
    ],
    horizontalEdits: Record<string, LayoutCommit[]> = isAbsolute
      ? {
          left: [
            {
              prop: "left",
              value: "0px",
            },
            ...setOffsetEdit("right", "auto"),
            ...setOffsetEdit("margin-left", "0px"),
            ...setOffsetEdit("margin-right", "0px"),
            ...resetTranslateX,
          ],
          hcenter: [
            {
              prop: "left",
              value: "0px",
            },
            {
              prop: "right",
              value: "0px",
            },
            {
              prop: "margin-left",
              value: "auto",
            },
            {
              prop: "margin-right",
              value: "auto",
            },
            ...resetTranslateX,
          ],
          right: [
            {
              prop: "right",
              value: "0px",
            },
            ...setOffsetEdit("left", "auto"),
            ...setOffsetEdit("margin-left", "0px"),
            ...setOffsetEdit("margin-right", "0px"),
            ...resetTranslateX,
          ],
        }
      : {
          left: [
            {
              prop: "margin-left",
              value: "0px",
            },
            {
              prop: "margin-right",
              value: "auto",
            },
            ...inFlowResetEdits,
          ],
          hcenter: [
            {
              prop: "margin-left",
              value: "auto",
            },
            {
              prop: "margin-right",
              value: "auto",
            },
            ...inFlowResetEdits,
          ],
          right: [
            {
              prop: "margin-left",
              value: "auto",
            },
            {
              prop: "margin-right",
              value: "0px",
            },
            ...inFlowResetEdits,
          ],
        },
    verticalEdits: Record<string, LayoutCommit[]> = {
      top: [
        {
          prop: "top",
          value: "0px",
        },
        ...setOffsetEdit("bottom", "auto"),
        ...setOffsetEdit("margin-top", "0px"),
        ...setOffsetEdit("margin-bottom", "0px"),
        ...resetTranslateY,
      ],
      vcenter: [
        {
          prop: "top",
          value: "0px",
        },
        {
          prop: "bottom",
          value: "0px",
        },
        {
          prop: "margin-top",
          value: "auto",
        },
        {
          prop: "margin-bottom",
          value: "auto",
        },
        ...resetTranslateY,
      ],
      bottom: [
        {
          prop: "bottom",
          value: "0px",
        },
        ...setOffsetEdit("top", "auto"),
        ...setOffsetEdit("margin-top", "0px"),
        ...setOffsetEdit("margin-bottom", "0px"),
        ...resetTranslateY,
      ],
    },
    isSameLength = (first?: string | null, second?: unknown): boolean => {
      if (first === second) return true;
      let parsedFirst = parseCssNumber(first as string),
        parsedSecond = parseCssNumber(second as string);
      return (
        !!parsedFirst &&
        !!parsedSecond &&
        parsedFirst.value === parsedSecond.value &&
        (parsedFirst.value === 0 ||
          (parsedFirst.unit || "px") === (parsedSecond.unit || "px"))
      );
    },
    filterChangedEdits = (edits: LayoutCommit[]): LayoutCommit[] =>
      edits.filter((edit) => {
        let rowEntry = entries.get(edit.prop);
        if (rowEntry?.mixed) return true;
        let currentValue: string = (rowEntry?.value ?? "").trim();
        if (edit.value == null) return currentValue !== "";
        let effectiveValue: string =
          currentValue ||
          (!multi && !isAbsolute && !isRelative
            ? (rowEntry?.fallback ?? "").trim()
            : "");
        return !isSameLength(effectiveValue, edit.value);
      }),
    alignDisabledReason = (alignKey?: string): string =>
      disabledReason ??
      ((alignKey === "hcenter" || alignKey === "vcenter") && noMargins
        ? noMargins
        : alignKey === "hcenter" && canAlignHorizontally && !hasFixedWidth
          ? entries.get("width")?.mixed
            ? uiMessage("inspector.layoutSection.theSelectedElementsNeedOne")
            : uiMessage("inspector.layoutSection.giveItAFixedWidth2")
          : alignKey === "vcenter" && canAlignVertically && !hasFixedHeight
            ? entries.get("height")?.mixed
              ? uiMessage("inspector.layoutSection.theSelectedElementsNeedOne2")
              : uiMessage("inspector.layoutSection.giveItAFixedHeight")
            : (alignKey === "top" ||
                  alignKey === "vcenter" ||
                  alignKey === "bottom") &&
                !isAbsolute
              ? uiMessage("inspector.layoutSection.positionItFirstAbsoluteOr")
              : ""),
    alignActions = [
      {
        key: "left",
        get label() { return uiMessage("inspector.layoutSection.alignLeft"); },
        glyph: PropertiesSizingRowLeftHcenterRightConfig.left,
        on: canAlignHorizontally,
        edits: horizontalEdits.left,
      },
      {
        key: "hcenter",
        get label() { return uiMessage("inspector.layoutSection.alignHorizontalCenters"); },
        glyph: PropertiesSizingRowLeftHcenterRightConfig.hcenter,
        on: canCenterHorizontally,
        edits: horizontalEdits.hcenter,
      },
      {
        key: "right",
        get label() { return uiMessage("inspector.layoutSection.alignRight"); },
        glyph: PropertiesSizingRowLeftHcenterRightConfig.right,
        on: canAlignHorizontally,
        edits: horizontalEdits.right,
      },
      {
        key: "top",
        get label() { return uiMessage("inspector.layoutSection.alignTop"); },
        glyph: PropertiesSizingRowLeftHcenterRightConfig.top,
        on: canAlignVertically,
        edits: verticalEdits.top,
      },
      {
        key: "vcenter",
        get label() { return uiMessage("inspector.layoutSection.alignVerticalCenters"); },
        glyph: PropertiesSizingRowLeftHcenterRightConfig.vcenter,
        on: canCenterVertically,
        edits: verticalEdits.vcenter,
      },
      {
        key: "bottom",
        get label() { return uiMessage("inspector.layoutSection.alignBottom"); },
        glyph: PropertiesSizingRowLeftHcenterRightConfig.bottom,
        on: canAlignVertically,
        edits: verticalEdits.bottom,
      },
    ];
  return (
    <PropertyRow
      data-testid={"dc-align-actions"}
      title={disabledReason}
      className={"[--prop-row-h:28px] pointer-coarse:[--prop-row-h:40px]"}
    >
      <div
        className={cn(
          "flex min-w-0 flex-1 items-center justify-between",
          secondaryIconButtonClassName,
        )}
      >
        {alignActions.map(
          (action) =>
            (() => {
              const _Component = Button;
              const _props = {
                variant: "ghost",
                iconOnly: true,
                icon: <PropertyOptionIcon icon={action.glyph} />,
                "aria-label": action.label,
                tooltip: action.label,
                get disabledReason() { return ((action.label) + (" \u2014 ")) + (alignDisabledReason(action.key)); },
                disabled: !action.on,
                "data-testid": `dc-align-${action.key}`,
                onClick: (): void => {
                  let pendingEdits = filterChangedEdits(action.edits);
                  pendingEdits.length > 0 && onCommitMany(pendingEdits);
                },
              } as const;
              const _key = action.key;
              return <_Component key={_key} {..._props} />;
            })(),
        )}
      </div>
    </PropertyRow>
  );
}
interface PropertyFlexWrapProps {
  wrap: LayoutStyleRow;
  onCommitMany(commits: LayoutCommit[]): void;
}

function PropertyFlexWrap({
  wrap: wrap,
  onCommitMany: onCommitMany,
}: PropertyFlexWrapProps) {
  useUiLocale();
  let wrapField = inheritedFieldForEdit(wrap) as LayoutStyleRow,
    isWrapping: boolean = (
      (wrapField.mixed ? "" : (wrapField.value ?? "")) ||
      wrapField.fallback ||
      "nowrap"
    )
      .trim()
      .toLowerCase()
      .startsWith("wrap"),
    hasOwnWrapValue: boolean = PropertiesInheritedFieldValueAlias(wrapField);
  return (
    <Button_r
      variant={"ghost"}
      iconOnly={true}
      icon={"ArrowReturn"}
      aria-label={uiMessage("inspector.layoutSection.wrap")}
      tooltip={
        (isWrapping ? uiMessage("inspector.layoutSection.wrapsOntoNewLines") : uiMessage("inspector.layoutSection.noWrap")) + (hasOwnWrapValue ? "" : wrap.inheritedFrom && !wrap.mixed ? ` (from ${wrap.inheritedFrom})` : uiMessage("inspector.layoutSection.inherited"))
      }
      pressed={isWrapping}
      data-inherited={isWrapping && !hasOwnWrapValue ? "" : undefined}
      className={"shrink-0"}
      disabled={wrapField.disabled}
      data-testid={"dc-wrap-toggle"}
      onClick={() =>
        onCommitMany([
          {
            prop: "flex-wrap",
            value: isWrapping ? (hasOwnWrapValue ? null : "nowrap") : "wrap",
          },
        ])
      }
    />
  );
}
interface PropertyGridTracksProps {
  cols: LayoutStyleRow;
  rows: LayoutStyleRow;
  renderRows(rows: readonly LayoutStyleRow[]): React.ReactNode;
  onCommitMany(commits: LayoutCommit[]): void;
}

function PropertyGridTracks({
  cols: cols,
  rows: rows,
  renderRows: renderRows,
  onCommitMany: onCommitMany,
}: PropertyGridTracksProps) {
  useUiLocale();
  let isEqualGridField = (field: LayoutStyleRow): boolean =>
    !field.mixed &&
    (!(field.value ?? "").trim() ||
      parseEqualGridColumns(field.value as string) != null);
  if (!isEqualGridField(cols) || !isEqualGridField(rows))
    return (
      <jsxMediaPlaybackControls.Fragment>
        {renderRows([cols, rows])}
      </jsxMediaPlaybackControls.Fragment>
    );
  let disabledReason = inheritedFieldsDisabledReason(cols, rows),
    description = inheritedFieldsDescription(cols, rows);
  cols = inheritedFieldForEdit(cols) as LayoutStyleRow;
  rows = inheritedFieldForEdit(rows) as LayoutStyleRow;
  let renderCountInput = (
      trackField: LayoutStyleRow,
      icon: string | PropertiesTooltipIcon,
      ariaLabel: string,
      autoPlaceholder: string,
    ): React.ReactNode => (
      <NumericInput
        aria-label={ariaLabel}
        prefix={<PropertyOptionIcon icon={icon} />}
        value={parseEqualGridColumns(trackField.value) ?? undefined}
        placeholder={
          trackField.mixed ? (undefined) : (parseEqualGridColumns(trackField.fallback ?? "") != null ? (String(
                  parseEqualGridColumns(trackField.fallback ?? ""),
                )) : (autoPlaceholder))
        }
        mixed={trackField.mixed}
        min={1}
        max={12}
        step={1}
        smallStep={1}
        clearable={true}
        steppers={false}
        disabled={trackField.disabled}
        onValue={(count?: number) =>
          onCommitMany([
            {
              prop: trackField.prop,
              value:
                count === undefined
                  ? null
                  : serializeEqualGridColumns(
                      Math.round(count),
                    ),
            },
          ])
        }
      />
    ),
    hasMixedTrack =
      PropertiesInheritedFieldMixedAlias(cols) ||
      PropertiesInheritedFieldMixedAlias(rows);
  return (
    <PropertyRow
      label={uiMessage("inspector.layoutSection.grid")}
      data-testid={"dc-grid-row"}
      title={
        uiMessage("inspector.layoutSection.columnsRowsAsCountsOf", { disabledReasonPrefix: String(disabledReason ? (disabledReason + ". ") : ("")) })
      }
      description={description}
      onReset={
        hasMixedTrack
          ? () =>
              onCommitMany([
                {
                  prop: cols.prop,
                  value: null,
                },
                {
                  prop: rows.prop,
                  value: null,
                },
              ])
          : undefined
      }
      onPress={(element: Element) =>
        (element.querySelector("input") as HTMLElement | null)?.focus()
      }
    >
      <div className={"grid min-w-0 flex-1 grid-cols-2 gap-2"}>
        {renderCountInput(
          cols,
          tableColumnsIcon,
          "Columns",
          "auto",
        )}
        {renderCountInput(
          rows,
          tableRowsIcon,
          "Rows",
          "auto",
        )}
      </div>
    </PropertyRow>
  );
}
export interface InspectorLayoutSectionConfig {
  id: string;
  title: string;
  mode?: "grid" | "flex";
  rows: readonly LayoutStyleRow[];
}

interface InspectorLayoutSectionProps {
  sec: InspectorLayoutSectionConfig;
  selKey: string;
  isNested?: boolean;
  readOnly?: boolean;
  renderRows(rows: readonly LayoutStyleRow[]): React.ReactNode;
  renderRow(row: LayoutStyleRow, overrides?: { onCommit?: (prop: string, value: unknown) => void; trailing?: React.ReactNode }): React.ReactNode;
  addItemsFor(rows: readonly LayoutStyleRow[]): PropertyActionItem[];
  onCommitMany(commits: LayoutCommit[]): void;
}

function InspectorLayoutSection({
  sec: sec,
  selKey: selKey,
  isNested: isNested,
  readOnly = false,
  renderRows: renderRows,
  renderRow: renderRow,
  addItemsFor: addItemsFor,
  onCommitMany: onCommitMany,
}: InspectorLayoutSectionProps): React.ReactNode {
  useUiLocale();
  let entries: Map<string, LayoutStyleRow> = new Map(
      sec.rows.map((row) => [row.prop, row]),
    ),
    sizeRows: LayoutStyleRow[] = sec.rows.filter(
      (row) =>
        row.prop === "width" || row.prop === "height",
    ),
    limitRows: LayoutStyleRow[] = sec.rows.filter(
      (row) => /^(min|max)-/.test(row.prop),
    ),
    positionEntry = entries.get("position"),
    topEntry = entries.get("top"),
    leftEntry = entries.get("left"),
    farEdgeEntries: LayoutStyleRow[] = ["bottom", "right"]
      .map((edgeName) => entries.get(edgeName))
      .filter((edgeEntry): edgeEntry is LayoutStyleRow => !!edgeEntry),
    items: string[] = ["grid-column", "grid-row", "flex-grow"],
    itemRows: LayoutStyleRow[] = sec.rows.filter(
      (row) => items.includes(row.prop),
    ),
    hasPaddingRows: boolean = sec.rows.some(
      (row) => row.prop === "padding-top",
    ),
    hasMarginRows: boolean = sec.rows.some(
      (row) => row.prop === "margin-top",
    ),
    displayEntry = entries.get("display"),
    directionEntry = entries.get("flex-direction"),
    wrapEntry = entries.get("flex-wrap"),
    wrapValue: string = (wrapEntry && !wrapEntry.mixed ? (wrapEntry.value ?? "") : "")
      .trim()
      .toLowerCase(),
    isSimpleWrap: boolean =
      wrapValue === "" || wrapValue === "wrap" || wrapValue === "nowrap",
    gridColumnsEntry = entries.get("grid-template-columns"),
    gridRowsEntry = entries.get("grid-template-rows"),
    justifyEntry =
      entries.get("justify-content") ?? entries.get("justify-items"),
    alignEntry = entries.get("align-items"),
    gapEntry = entries.get("gap"),
    isColumnDirection: boolean = (
      (directionEntry?.mixed ? "" : (directionEntry?.value ?? "")) ||
      directionEntry?.fallback ||
      "row"
    ).startsWith("column"),
    hasMarginValue: boolean = sec.rows.some(
      (row) =>
        row.prop.startsWith("margin-") &&
        PropertiesInheritedFieldValueAlias(row),
    ),
    [marginEditorKey, setMarginEditorKey] =
      reactForInspectorLayoutSection.default.useState("") as [
        string,
        React.Dispatch<React.SetStateAction<string>>,
      ],
    showMarginBox: boolean = hasMarginRows && (hasMarginValue || marginEditorKey === selKey),
    isUnexpectedValue = (entry: LayoutStyleRow, expectedValues: readonly string[]): boolean =>
      PropertiesInheritedFieldValueAlias(entry) &&
      !entry.mixed &&
      !expectedValues.includes((entry.value ?? "").trim().toLowerCase()),
    positionValue: string = (
      (positionEntry?.mixed ? "" : (positionEntry?.value ?? "")) ||
      positionEntry?.fallback ||
      "static"
    )
      .trim()
      .toLowerCase(),
    isPositioned: boolean = !!positionEntry && !positionEntry.mixed && positionValue !== "static",
    positionRow: LayoutStyleRow | undefined = positionEntry && {
      ...positionEntry,
      get label() { return uiMessage("inspector.layoutSection.position"); },
      spec: {
        ...positionEntry.spec,
        get label() { return uiMessage("inspector.layoutSection.position"); },
        editor: "select",
        optionLabels: PropertiesBoxLayoutStaticRelativeAbsoluteConfig,
      },
    },
    commitPosition = (prop: string, newValue: unknown): void => {
      if (newValue === "static") {
        let resetEdits: LayoutCommit[] = [
          ...(positionValue !== "static" ||
          PropertiesInheritedFieldValueAlias(positionEntry)
            ? [
                {
                  prop: "position",
                  value: "static",
                },
              ]
            : []),
          ...["top", "left", "bottom", "right"]
            .filter(
              (edge) =>
                PropertiesInheritedFieldValueAlias(
                  entries.get(edge),
                ),
            )
            .map(
              (edge) => ({
                prop: edge,
                value: null,
              }),
            ),
        ];
        resetEdits.length > 0 && onCommitMany(resetEdits);
      } else
        onCommitMany([
          {
            prop: prop,
            value: newValue,
          },
        ]);
    },
    gridAlignRows: LayoutStyleRow[] =
      sec.mode === "grid"
        ? [justifyEntry, alignEntry].filter((row): row is LayoutStyleRow => !!row)
        : [],
    addMenuItems: PropertyActionItem[] = isNested
      ? []
      : [
          ...addItemsFor(limitRows),
          ...(isPositioned ? addItemsFor(farEdgeEntries) : []),
          ...addItemsFor(gridAlignRows),
          ...(hasMarginRows && !showMarginBox
            ? [
                {
                  get label() { return uiMessage("inspector.layoutSection.margin"); },
                  onSelect: (): void => setMarginEditorKey(selKey),
                },
              ]
            : []),
        ];
  return (
    <PropertySection
      title={sec.title}
      iconColumn={sec.id === "sizing"}
      actions={
        isNested ? undefined : (
          <PropertyActions
            section={sec.title}
            data-testid={`dc-add-${sec.id}`}
            items={addMenuItems}
            disabled={readOnly}
          />
        )
      }
    >
      {renderRows(sizeRows)}
      {renderRows(limitRows)}
      {positionRow && (renderRow(positionRow, {
          onCommit: commitPosition,
        }))}
      {positionEntry &&
        topEntry &&
        leftEntry &&
        (isPositioned ||
          PropertiesInheritedFieldValueAlias(topEntry) ||
          PropertiesInheritedFieldValueAlias(leftEntry)) && (<PropertyPositionXY
            key={`${selKey}|offset`}
            left={leftEntry}
            top={topEntry}
            renderRows={renderRows}
            onCommitMany={onCommitMany}
          />)}
      {!positionEntry && (renderRows(
          [topEntry, leftEntry].filter(
            (row): row is LayoutStyleRow =>
              !!row &&
              PropertiesInheritedFieldValueAlias(row),
          ),
        ))}
      {renderRows(
        isPositioned
          ? farEdgeEntries
          : farEdgeEntries.filter(PropertiesInheritedFieldValueAlias),
      )}
      {renderRows(itemRows)}
      {displayEntry && (renderRow(displayEntry))}
      {directionEntry && (renderRow(directionEntry, {
          trailing:
            wrapEntry && isSimpleWrap ? (
              <PropertyFlexWrap wrap={wrapEntry} onCommitMany={onCommitMany} />
            ) : undefined,
        }))}
      {wrapEntry &&
        !isSimpleWrap && (renderRows([
          {
            ...wrapEntry,
            spec: {
              ...wrapEntry.spec,
              editor: "string",
            },
          },
        ]))}
      {gridColumnsEntry && gridRowsEntry ? (<PropertyGridTracks
          key={`${selKey}|grid`}
          cols={gridColumnsEntry}
          rows={gridRowsEntry}
          renderRows={renderRows}
          onCommitMany={onCommitMany}
        />) : (renderRows(
          [gridColumnsEntry, gridRowsEntry].filter((row): row is LayoutStyleRow => !!row),
        ))}
      {sec.mode === "flex" && justifyEntry && alignEntry && (<PropertyFlexAlignment
          key={`${selKey}|align`}
          justify={justifyEntry}
          align={alignEntry}
          stack={true}
          vertical={isColumnDirection}
          onCommitMany={onCommitMany}
        />)}
      {sec.mode === "flex" &&
        justifyEntry &&
        isUnexpectedValue(justifyEntry, [
          "flex-start",
          "center",
          "flex-end",
          "start",
          "end",
          "left",
          "right",
          "normal",
          "space-between",
          "legacy",
        ]) && (renderRows([
          {
            ...justifyEntry,
            get label() { return uiMessage("inspector.layoutSection.justify"); },
            spec: {
              ...justifyEntry.spec,
              editor: "string",
            },
          },
        ]))}
      {sec.mode === "flex" &&
        alignEntry &&
        isUnexpectedValue(alignEntry, [
          "flex-start",
          "center",
          "flex-end",
          "start",
          "end",
          "self-start",
          "self-end",
        ]) && (renderRows([
          {
            ...alignEntry,
            get label() { return uiMessage("inspector.layoutSection.align"); },
            spec: {
              ...alignEntry.spec,
              editor: "string",
            },
          },
        ]))}
      {sec.mode === undefined &&
        !justifyEntry &&
        alignEntry && (renderRows([
          {
            ...alignEntry,
            spec: {
              ...alignEntry.spec,
              longTail: false,
            },
          },
        ]))}
      {gapEntry && (renderRows([gapEntry]))}
      {renderRows(gridAlignRows)}
      {hasPaddingRows && (<PropertyBoxSides
          key={`${selKey}|padding`}
          label={uiMessage("inspector.layoutSection.padding")}
          base={"padding"}
          rows={sec.rows}
          renderRows={renderRows}
          onCommitMany={onCommitMany}
        />)}
      {showMarginBox && (<PropertyBoxSides
          key={`${selKey}|margin`}
          label={uiMessage("inspector.layoutSection.margin")}
          base={"margin"}
          rows={sec.rows}
          renderRows={renderRows}
          onCommitMany={onCommitMany}
        />)}
    </PropertySection>
  );
}
export {
  InspectorLayoutSection,
  LayoutSection,
  PropertyFlexWrap,
  PropertyGridTracks,
};
