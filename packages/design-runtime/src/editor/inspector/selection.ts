import { uiMessage } from '@minedesign/contracts/ui-messages';
/** Restored application module; prepare first, initialize in original order. */
import { type Dynamic } from "../../runtime-types";
import { parseStyleDeclarations } from "../css/declarations";
import { getElementInspector } from "./element";
import type { ElementInspectorInput, ElementInspectorResult, ElementInspectorRow, ElementInspectorSection, ElementInspectorTextFill } from "./element";
import { InspectorPropertySchemaBackgroundFontWeightFontStyleConfig, InspectorPropertySchemaCursorPointerEventsObjectFitValues } from "./property-schema";
import { InspectorStyleMetadataStrokeStrokeWidthFillValues, InspectorStyleMetadataSubscribers, InspectorStyleMetadataTextTspanTextpathSet, svgShapeTags } from "./style-metadata";
import { SvgArrowPropertiesLabel, allArrowsNeedThicknessMessage as mixedArrowheadReason } from "../svg/arrow-properties";

const InspectorSelectionSubscribers = new Set([
  "width",
  "height",
  "position",
  "top",
  "left",
  "bottom",
  "right",
  "inset",
  "z-index",
  "transform",
  "__text",
]);
function orderInspectorSections(sections: ElementInspectorSection[]): void {
  let sectionRank: Record<string, number> = {
      size: 0,
      sizing: 1,
      text: !sections.some(
        (section: ElementInspectorSection): boolean =>
          ![
            "size",
            "sizing",
            "appearance",
            "text",
            "effects",
            "link",
          ].includes(section.id),
      )
        ? 2
        : 4,
      appearance: 3,
      effects: 5,
    },
    rankOf = (sectionId: string): number => sectionRank[sectionId] ?? 2;
  sections.sort(
    (sectionA: ElementInspectorSection, sectionB: ElementInspectorSection): number =>
      rankOf(sectionA.id) - rankOf(sectionB.id),
  );
}
function resolveInspectorInheritedValues(
  sections: ElementInspectorSection[],
  advancedRows: ElementInspectorRow[],
  classSources: Record<string, string> | undefined,
  authoredValues: Map<string, string>,
): void {
  if (!classSources) return;
  let hasValue = (rawValue: unknown): boolean =>
      rawValue != null && rawValue !== "",
    classSourceFor = (prop: string): string | undefined =>
      Object.hasOwn(classSources, prop) ? classSources[prop] : undefined,
    resolveRowInheritance = (row: ElementInspectorRow): void => {
      let ownInherited: string | undefined = hasValue(row.value)
        ? classSourceFor(row.prop)
        : undefined;
      if (hasValue(row.value) && !ownInherited) return;
      let companionProp: string | undefined = Object.hasOwn(
          InspectorPropertySchemaBackgroundFontWeightFontStyleConfig,
          row.prop,
        )
          ? InspectorPropertySchemaBackgroundFontWeightFontStyleConfig[
              row.prop
            ]
          : undefined,
        needsCompanion: boolean =
          !!companionProp &&
          (hasValue(row.companionValue) || hasValue(authoredValues.get(companionProp))),
        companionInherited: string | undefined = companionProp && needsCompanion ? classSourceFor(companionProp) : undefined;
      if (needsCompanion && !companionInherited) return;
      let inheritedFrom: string | undefined = ownInherited ?? companionInherited;
      inheritedFrom && (row.inheritedFrom = inheritedFrom);
    };
  for (let section of sections) section.rows.forEach(resolveRowInheritance);
  advancedRows.forEach(resolveRowInheritance);
}
function inspectSingleElement(element: ElementInspectorInput): ElementInspectorResult {
  return getElementInspector(element);
}
function filterLayoutInspectorRows(inspector: ElementInspectorResult): ElementInspectorResult {
  let isFilled = (row: ElementInspectorRow): boolean =>
    (row.value != null && row.value !== "") || !!row.mixed;
  return {
    sections: inspector.sections.flatMap((section: ElementInspectorSection): ElementInspectorSection[] => {
      let value: ElementInspectorRow[] = section.rows.filter(
        (row: ElementInspectorRow): boolean =>
          InspectorSelectionSubscribers.has(row.prop) &&
          (section.id === "size" || section.id === "text" || isFilled(row)),
      );
      return value.length > 0
        ? [
            {
              ...section,
              rows: value,
            },
          ]
        : [];
    }),
    advanced: inspector.advanced.filter(
      (row: ElementInspectorRow): boolean =>
        InspectorSelectionSubscribers.has(row.prop) && isFilled(row),
    ),
  };
}
// session 用 unknown[] 读取合并后的分区行，返回值沿用宽松类型以保持其现有断言。
function inspectElementSelection(elements: ElementInspectorInput[]): Dynamic {
  if (elements.length === 0)
    return {
      sections: [],
      advanced: [],
    };
  if (elements.length === 1) return inspectSingleElement(elements[0]);
  let hasAuthoredProp = (element: ElementInspectorInput, prop: string): boolean =>
      svgShapeTags.has(element.tag) &&
      parseStyleDeclarations(element.authoredStyle).some(
        (declaration: { prop: string; value: string }): boolean => declaration.prop === prop,
      ),
    authoredPaintProps: Set<string> = new Set(
      InspectorStyleMetadataStrokeStrokeWidthFillValues.filter(
        (prop: string): boolean =>
          elements.some((element: ElementInspectorInput): boolean => hasAuthoredProp(element, prop)),
      ),
    ),
    perElementInspectors: ElementInspectorResult[] = elements.map(
      (element: ElementInspectorInput): ElementInspectorResult =>
        getElementInspector(element, {
          forMulti: true,
          cssPaint: authoredPaintProps,
        }),
    ),
    mergeRows = (rowsPerElement: ElementInspectorRow[][]): ElementInspectorRow[] =>
      rowsPerElement[0]
        .map((baseRow: ElementInspectorRow): ElementInspectorRow | null => {
          // find 结果统一在下方判空。
          let matchingRows: ElementInspectorRow[] = rowsPerElement.map(
            (elementRows: ElementInspectorRow[]): ElementInspectorRow =>
              elementRows.find(
                (candidate: ElementInspectorRow): boolean => candidate.prop === baseRow.prop,
                // 结果统一在下方判空。
              )!,
          );
          if (matchingRows.some((row: ElementInspectorRow): boolean => row == null))
            return null;
          let values: string[] = matchingRows.map(
              (row: ElementInspectorRow): string => row.value ?? "",
            ),
            companionValues: string[] = matchingRows.map(
              (row: ElementInspectorRow): string => row.companionValue ?? "",
            ),
            valuesAgree: boolean = values.every(
              (item: string): boolean => item === values[0],
            ),
            companionAgree: boolean = companionValues.every(
              (item: string): boolean => item === companionValues[0],
            ),
            commitsAgree: boolean = matchingRows.every(
              (row: ElementInspectorRow): boolean =>
                JSON.stringify(row.alsoCommit ?? null) ===
                  JSON.stringify(matchingRows[0].alsoCommit ?? null) &&
                JSON.stringify(row.alsoCommitOnClear ?? null) ===
                  JSON.stringify(matchingRows[0].alsoCommitOnClear ?? null),
            ),
            mergedRow: ElementInspectorRow = {
              ...baseRow,
              value: (valuesAgree && values[0]) || null,
              companionValue: (companionAgree && companionValues[0]) || null,
              mixed: !valuesAgree,
              companionMixed: !companionAgree,
            };
          if (
            !commitsAgree &&
            (delete mergedRow.alsoCommit,
            delete mergedRow.alsoCommitOnClear,
            mergedRow.prop === "@target")
          )
            return null;
          matchingRows.some((row: ElementInspectorRow): unknown => row?.noHug) &&
            (mergedRow.noHug = true);
          if (mergedRow.textFill !== undefined) {
            let textFills: ElementInspectorTextFill[] = matchingRows.map(
              // 已检查 mergedRow.textFill，各行的 textFill 来自同一构建。
              (textFill: ElementInspectorRow): ElementInspectorTextFill => textFill.textFill!,
            );
            if (
              textFills.some(
                (textFill: ElementInspectorTextFill): boolean =>
                  textFill === undefined ||
                  textFill.clipped !== textFills[0].clipped ||
                  textFill.inlineClip !== textFills[0].inlineClip ||
                  textFill.transparentInk !== textFills[0].transparentInk,
              )
            )
              delete mergedRow.textFill;
            else if (
              textFills.some(
                (textFill: ElementInspectorTextFill): boolean =>
                  (textFill.layer ?? "") !== (textFills[0].layer ?? ""),
              )
            ) {
              let { computedLayer: computedLayer, ...textFillWithoutComputed }: ElementInspectorTextFill =
                textFills[0];
              mergedRow.textFill = {
                ...textFillWithoutComputed,
                layer: null,
              };
            }
          }
          matchingRows.some(
            (row: ElementInspectorRow): boolean =>
              row.whyDisabled !== mergedRow.whyDisabled,
          ) &&
            (mergedRow.whyDisabled !== undefined &&
              (mergedRow.disabled = matchingRows.some(
                (row: ElementInspectorRow): boolean =>
                  row.disabled === true &&
                  row.whyDisabled === undefined,
              )),
            delete mergedRow.whyDisabled);
          matchingRows.some(
            (row: ElementInspectorRow): boolean =>
              row.whyDisabled === SvgArrowPropertiesLabel(),
          ) &&
            Object.assign(mergedRow, {
              disabled: true,
              whyDisabled: matchingRows.every(
                (row: ElementInspectorRow): boolean =>
                  row.whyDisabled === SvgArrowPropertiesLabel(),
              )
                ? SvgArrowPropertiesLabel()
                : mixedArrowheadReason(),
            });
          mergedRow.spec?.longTail &&
            matchingRows.some(
              (row: ElementInspectorRow): boolean => !row.spec?.longTail,
            ) &&
            (mergedRow.spec = {
              // mergedRow.spec?.longTail 已确认 spec 存在。
              ...mergedRow.spec!,
              longTail: false,
            });
          let fallbacks: string[] = matchingRows.map(
            (fallback: ElementInspectorRow): string => fallback.fallback ?? "",
          );
          fallbacks.every(
            (fallback: string): boolean => fallback === fallbacks[0],
          ) || delete mergedRow.fallback;
          delete mergedRow.companionFallback;
          let varSources: string[] = matchingRows
            .map((row: ElementInspectorRow): string | undefined => row.varSource)
            .filter((varSource: string | undefined): varSource is string => !!varSource);
          valuesAgree && varSources.length > 0
            ? ((mergedRow.varSource = varSources[0]),
              varSources.length < matchingRows.length ||
              varSources.some(
                (varSource: string): boolean => varSource !== varSources[0],
              )
                ? (mergedRow.varPartial = true)
                : delete mergedRow.varPartial)
            : (delete mergedRow.varSource, delete mergedRow.varPartial);
          let companionVarSources: string[] = matchingRows
            .map((row: ElementInspectorRow): string | undefined => row.companionVarSource)
            .filter((varSource: string | undefined): varSource is string => !!varSource);
          companionAgree && companionVarSources.length > 0
            ? ((mergedRow.companionVarSource = companionVarSources[0]),
              companionVarSources.length < matchingRows.length ||
              companionVarSources.some(
                (varSource: string): boolean => varSource !== companionVarSources[0],
              )
                ? (mergedRow.companionVarPartial = true)
                : delete mergedRow.companionVarPartial)
            : (delete mergedRow.companionVarSource,
              delete mergedRow.companionVarPartial);
          let inheritedFroms: Array<string | undefined> = matchingRows.map(
            (row: ElementInspectorRow): string | undefined => row.inheritedFrom,
          );
          companionAgree && inheritedFroms.every((inheritedFrom: string | undefined): boolean => !!inheritedFrom)
            ? (mergedRow.inheritedFrom = [...new Set(inheritedFroms)].join(", "))
            : delete mergedRow.inheritedFrom;
          return mergedRow;
        })
        .filter((row: ElementInspectorRow | null): row is ElementInspectorRow => row != null),
    mergedSections: ElementInspectorSection[] = [];
  for (let section of perElementInspectors[0].sections) {
    let sectionsAcrossElements: ElementInspectorSection[] = perElementInspectors.map(
      (inspector: ElementInspectorResult): ElementInspectorSection =>
        inspector.sections.find(
          (candidate: ElementInspectorSection): boolean => candidate.id === section.id,
          // 下方立即对缺失分区 continue。
        )!,
    );
    if (sectionsAcrossElements.some((candidateSection: ElementInspectorSection): boolean => candidateSection == null)) continue;
    let modes: Set<string | undefined> = new Set(
        sectionsAcrossElements.map((candidateSection: ElementInspectorSection): string | undefined => candidateSection.mode),
      ),
      mergedRows: ElementInspectorRow[] = mergeRows(
        sectionsAcrossElements.map((candidateSection: ElementInspectorSection): ElementInspectorRow[] => candidateSection.rows),
      ),
      mergedSection: ElementInspectorSection = {
        ...section,
        rows: mergedRows,
        ...(modes.size > 1
          ? {
              mode: undefined,
            }
          : {}),
      };
    sectionsAcrossElements.every(
      (candidateSection: ElementInspectorSection): boolean => candidateSection.shadowTarget === "shape",
    ) || delete mergedSection.shadowTarget;
    delete mergedSection.dropShadowReason;
    mergedSections.push(mergedSection);
  }
  let sectionKind = (inspector: ElementInspectorResult, element: ElementInspectorInput): string =>
    inspector.sections.find(
      (candidate: ElementInspectorSection): boolean =>
        !["size", "sizing", "appearance", "text", "effects"].includes(
          candidate.id,
        ),
    )?.id ??
    (InspectorStyleMetadataSubscribers.has(element.tag) ||
    InspectorStyleMetadataTextTspanTextpathSet.has(element.tag)
      ? "text"
      : "container");
  if (
    perElementInspectors
      .map(
        (kind: ElementInspectorResult, index: number): string =>
          sectionKind(kind, elements[index]),
      )
      .every((kind: string): boolean => kind === "text")
  ) {
    let textIndex: number = mergedSections.findIndex(
      (section: ElementInspectorSection): boolean => section.id === "text",
    );
    textIndex >= 0 &&
      (mergedSections[textIndex] = {
        ...mergedSections[textIndex],
        title: uiMessage("inspector.selection.text", { count: String(elements.length) }),
      });
  }
  orderInspectorSections(mergedSections);
  if (
    !(
      mergedSections
        .find((section: ElementInspectorSection): boolean => section.id === "link")
        ?.rows.some((row: ElementInspectorRow): boolean => row.prop === "@target") ??
      false
    )
  )
    for (let inspector of perElementInspectors) {
      let targetRow = inspector.sections
        .find((section: ElementInspectorSection): boolean => section.id === "link")
        ?.rows.find((row: ElementInspectorRow): boolean => row.prop === "@target");
      targetRow &&
        targetRow.value != null &&
        targetRow.value !== "" &&
        !inspector.advanced.some(
          (row: ElementInspectorRow): boolean => row.prop === "@target",
        ) &&
        inspector.advanced.push({
          prop: "@target",
          get label() { return uiMessage("inspector.selection.target"); },
          value: targetRow.value,
          disabled: targetRow.disabled,
        });
    }
  let mergedProps: Set<string> = new Set(
      mergedSections.flatMap(
        (section: ElementInspectorSection): string[] =>
          section.rows.map((row: ElementInspectorRow): string => row.prop),
      ),
    ),
    hasSvgText: boolean = elements.some(
      (element: ElementInspectorInput): boolean =>
        InspectorStyleMetadataTextTspanTextpathSet.has(element.tag),
    );
  perElementInspectors.forEach((inspector: ElementInspectorResult, index: number): void => {
    for (let row of inspector.sections.flatMap(
      (section: ElementInspectorSection): ElementInspectorRow[] => section.rows,
    )) {
      if (
        !(
          InspectorStyleMetadataStrokeStrokeWidthFillValues.includes(
            row.prop,
          ) ||
          (hasSvgText && row.prop === "color")
        ) ||
        mergedProps.has(row.prop) ||
        row.value == null ||
        row.value === ""
      )
        continue;
      let isAuthored: boolean = parseStyleDeclarations(
          elements[index].authoredStyle,
        ).some((declaration: { prop: string; value: string }): boolean => declaration.prop === row.prop),
        advancedProp: string = isAuthored ? row.prop : `@${row.prop}`;
      inspector.advanced.some(
        (candidate: ElementInspectorRow): boolean => candidate.prop === advancedProp,
      ) ||
        inspector.advanced.push({
          prop: advancedProp,
          label: advancedProp,
          value: row.value,
          ...(row.varSource
            ? {
                varSource: row.varSource,
              }
            : {}),
          ...(isAuthored && row.inheritedFrom
            ? {
                inheritedFrom: row.inheritedFrom,
              }
            : {}),
          disabled: row.disabled,
        });
    }
  });
  let advancedByProp: Map<string, ElementInspectorRow[]> = new Map(),
    mergedSectionProps: Set<string> = new Set(
      perElementInspectors.flatMap(
        (inspector: ElementInspectorResult): string[] =>
          inspector.sections.flatMap(
            (section: ElementInspectorSection): string[] =>
              section.rows.map((row: ElementInspectorRow): string => row.prop),
          ),
      ),
    );
  for (let inspector of perElementInspectors)
    for (let advancedRow of inspector.advanced) {
      if (advancedRow.stale && mergedSectionProps.has(advancedRow.prop)) continue;
      let rowsForProp: ElementInspectorRow[] = advancedByProp.get(advancedRow.prop) ?? [];
      rowsForProp.push(advancedRow);
      advancedByProp.set(advancedRow.prop, rowsForProp);
    }
  let orderByProp: Map<string, number> = new Map(
      InspectorPropertySchemaCursorPointerEventsObjectFitValues.map(
        (prop: string, order: number): [string, number] => [prop, order],
      ),
    ),
    propGroup = (prop: string): number =>
      prop.startsWith("@") ? 2 : orderByProp.has(prop) ? 1 : 0,
    mergedAdvanced: ElementInspectorRow[] = [...advancedByProp.keys()]
      .sort(
        (propA: string, propB: string): number =>
          propGroup(propA) - propGroup(propB) ||
          (orderByProp.get(propA) ?? 0) - (orderByProp.get(propB) ?? 0),
      )
      .map((prop: string): ElementInspectorRow => {
        // 键来自 advancedByProp.keys()，必定存在。
        let entry: ElementInspectorRow[] = advancedByProp.get(prop)!,
          firstRow: ElementInspectorRow = entry[0],
          rowValues: string[] = entry.map(
            (row: ElementInspectorRow): string => row.value ?? "",
          ),
          mergedAdvancedRow: ElementInspectorRow =
            entry.length === perElementInspectors.length &&
            rowValues.every((rowValue: string): boolean => rowValue === rowValues[0])
              ? {
                  ...firstRow,
                }
              : {
                  ...firstRow,
                  prop: prop,
                  value: null,
                  mixed: true,
                },
          advancedInheritedFroms: Array<string | undefined> = entry.map(
            (row: ElementInspectorRow): string | undefined => row.inheritedFrom,
          );
        entry.length === perElementInspectors.length &&
        advancedInheritedFroms.every((inheritedFrom: string | undefined): boolean => !!inheritedFrom)
          ? (mergedAdvancedRow.inheritedFrom = [...new Set(advancedInheritedFroms)].join(", "))
          : delete mergedAdvancedRow.inheritedFrom;
        return mergedAdvancedRow;
      });
  return {
    sections: mergedSections,
    advanced: mergedAdvanced,
  };
}

export {
  filterLayoutInspectorRows,
  inspectElementSelection,
  InspectorSelectionSubscribers,
  inspectSingleElement,
  orderInspectorSections,
  resolveInspectorInheritedValues,
};
