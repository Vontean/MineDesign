import { useUiLocale } from '../../ui-locale.ts';
import { uiMessage } from '@minedesign/contracts/ui-messages';
import type * as React from "react";
import { PropertyActions, type PropertyActionItem } from "./primitives";
import { PropertySection } from "./section";
import { BlurEffectRow, setOptionalEffectField, ShadowEffectRow } from "./shadow-effects";
import { asStyleRecord, createStyleBagEditor, defaultShadowValue, InnerShadowNeedsAFillOrMessage, NotOnDiamondOrArrowShapesMessage, ownStyleBagValue, PropertiesStyleBagConstant, PropertiesStyleBagFilterBackdropFilterConfig, propertyEffectLabel, shadowEffectLabel, styleRecordList } from "./style-bag";
import { propertyAppliesToNode } from "../style-schema/validation";
import { StyleSchemaValuesLimit } from "../style-schema/values";
import type { StyleBag, StyleBagEditor, StyleBagEditorOptions } from "./style-bag";
import * as reactPropertiesStyleBag from "react";

const PropertiesEffectsSectionBoxShadowFilterBackdropFilterValues = [
  "boxShadow",
  "filter",
  "backdropFilter",
];

function propertyEffectAddItems(
  nodeKind: string,
  styleBag: StyleBag | undefined,
  commitProperty: (prop: string, value: unknown) => void,
  shadowTarget: string = "box",
  dropShadowDisabledReason?: string,
  hasSilhouette: boolean = false,
  silhouetteReason: string = NotOnDiamondOrArrowShapesMessage(),
): PropertyActionItem[] {
  let items: PropertyActionItem[] = [],
    shadowProperty = getShadowProperty(nodeKind, shadowTarget);
  if (propertyAppliesToNode(shadowProperty, nodeKind)) {
    let shadowList = styleRecordList(
        ownStyleBagValue(styleBag, shadowProperty),
      ),
      limitDisabled =
        shadowList.length >= StyleSchemaValuesLimit
          ? {
              disabledReason: uiMessage("inspector.effectsSection.atMostPerElement", { limit: String(StyleSchemaValuesLimit) }),
            }
          : {},
      createAddShadow =
        (isInset: boolean): (() => void) =>
        () =>
          commitProperty(shadowProperty, [
            ...shadowList,
            defaultShadowValue(shadowProperty, isInset),
          ]),
      dropShadowReason =
        dropShadowDisabledReason ??
        (shadowList.length >= StyleSchemaValuesLimit
          ? uiMessage("inspector.effectsSection.atMostPerElement", { limit: String(StyleSchemaValuesLimit) })
          : undefined);
    items.push(
      dropShadowReason !== undefined
        ? {
            get label() { return uiMessage("inspector.effectsSection.dropShadow"); },
            onSelect: () => {},
            disabledReason: dropShadowReason,
          }
        : {
            get label() { return uiMessage("inspector.effectsSection.dropShadow"); },
            onSelect: createAddShadow(false),
          },
    );
    items.push(
      shadowProperty === "textShadow"
        ? {
            get label() { return uiMessage("inspector.effectsSection.innerShadow"); },
            onSelect: () => {},
            disabledReason: hasSilhouette
              ? silhouetteReason
              : InnerShadowNeedsAFillOrMessage(),
          }
        : {
            get label() { return uiMessage("inspector.effectsSection.innerShadow"); },
            onSelect: createAddShadow(true),
            ...limitDisabled,
            ...(hasSilhouette
              ? {
                  disabledReason: silhouetteReason,
                }
              : {}),
          },
    );
  }
  for (let filterKey of ["filter", "backdropFilter"]) {
    let filterRecord = asStyleRecord(
      ownStyleBagValue(styleBag, filterKey),
    );
    !propertyAppliesToNode(filterKey, nodeKind) ||
      filterRecord?.blur !== undefined ||
      items.push({
        label:
          PropertiesStyleBagFilterBackdropFilterConfig[filterKey] ??
          propertyEffectLabel(filterKey),
        onSelect: () =>
          commitProperty(
            filterKey,
            setOptionalEffectField(
              filterRecord,
              "blur",
              PropertiesStyleBagConstant,
            ),
          ),
        ...(hasSilhouette && filterKey === "backdropFilter"
          ? {
              disabledReason: silhouetteReason,
            }
          : {}),
      });
  }
  return items;
}
function getShadowProperty(nodeKind: string, shadowTarget?: string): "textShadow" | "boxShadow" {
  return shadowTarget === "text" &&
    propertyAppliesToNode("textShadow", nodeKind)
    ? "textShadow"
    : "boxShadow";
}
interface EditorTarget {
  key: string;
  index: number;
}

export interface EffectsSectionProps extends Omit<StyleBagEditorOptions, "bag"> {
  bag?: StyleBag;
  subsection?: boolean;
  blurRows?: boolean;
  children?: React.ReactNode;
  shadowTarget?: "box" | "text" | "shape";
  dropShadowDisabledReason?: string;
  silhouette?: boolean;
  silhouetteReason?: string;
  openEditor?: EditorTarget;
  setOpenEditor?: React.Dispatch<React.SetStateAction<EditorTarget | undefined>>;
  addItems?: PropertyActionItem[];
}

function EffectsSection(props: EffectsSectionProps) {
  useUiLocale();
  let {
      kind: nodeKind,
      bag: styleBag,
      subsection: subsection,
      blurRows: showBlurRows = true,
      children: extraChildren,
      shadowTarget: shadowTarget = "box",
      dropShadowDisabledReason: dropShadowDisabledReason,
    } = props,
    localOpenEditor = (0, reactPropertiesStyleBag.useState)(
      undefined,
    ) as [EditorTarget | undefined, React.Dispatch<React.SetStateAction<EditorTarget | undefined>>],
    [openEditor, setOpenEditor] =
      props.setOpenEditor !== undefined
        ? [props.openEditor, props.setOpenEditor]
        : localOpenEditor,
    state: StyleBagEditor & { openEditor?: EditorTarget; setOpenEditor?: React.Dispatch<React.SetStateAction<EditorTarget | undefined>> } = {
      ...createStyleBagEditor(props as StyleBagEditorOptions),
      openEditor: openEditor,
      setOpenEditor: setOpenEditor,
    },
    items = [
      ...propertyEffectAddItems(
        nodeKind,
        styleBag,
        (propKey: string, records: unknown): void => {
          Array.isArray(records) &&
            setOpenEditor({
              key: propKey,
              index: records.length - 1,
            });
          state.commit(propKey, records);
        },
        shadowTarget,
        dropShadowDisabledReason,
        props.silhouette,
        props.silhouetteReason,
      ),
      ...(props.addItems ?? []),
    ];
  if (
    items.length === 0 &&
    styleBag === undefined &&
    extraChildren === undefined &&
    !PropertiesEffectsSectionBoxShadowFilterBackdropFilterValues.some(
      (propKey) =>
        propertyAppliesToNode(propKey, nodeKind),
    )
  )
    return null;
  let shadowPropKeys =
      getShadowProperty(nodeKind, shadowTarget) === "textShadow"
        ? ["boxShadow", "textShadow"]
        : ["boxShadow"],
    shadowLabel = (propKey: string, record: StyleBag): string =>
      shadowTarget !== "text"
        ? shadowEffectLabel(propKey, record)
        : propKey === "textShadow"
          ? uiMessage("inspector.effectsSection.dropShadow")
          : propKey === "boxShadow"
            ? asStyleRecord(record)?.inset === true
              ? uiMessage("inspector.effectsSection.innerShadow")
              : uiMessage("inspector.effectsSection.boxShadow")
            : shadowEffectLabel(propKey, record);
  return (
    <PropertySection
      title={uiMessage("inspector.effectsSection.effects")}
      subsection={subsection}
      iconColumn={true}
      actions={
        <PropertyActions
          section={"Effects"}
          items={items}
          disabled={state.disabled}
        />
      }
    >
      {shadowPropKeys.flatMap((propKey) => {
        let records = styleRecordList(
          ownStyleBagValue(styleBag, propKey),
        );
        return records.map(
          (record, index) =>
            (() => {
              const _Component = ShadowEffectRow;
              const _props = {
                propKey: propKey,
                list: records,
                index: index,
                rec: record,
                ed: state,
                label: shadowLabel(propKey, record),
              } as const;
              const _key = propKey + String(index);
              return <_Component key={_key} {..._props} />;
            })(),
        );
      })}
      {showBlurRows && (["filter", "backdropFilter"].map((propKey) => {
          let record = asStyleRecord(
            ownStyleBagValue(styleBag, propKey),
          );
          return record?.blur !== undefined &&
            propertyAppliesToNode(propKey, nodeKind) ? (
            <BlurEffectRow
              key={propKey}
              label={
                PropertiesStyleBagFilterBackdropFilterConfig[
                  propKey
                ] ?? (propertyEffectLabel(propKey))
              }
              propKey={propKey}
              rec={record}
              ed={state}
            />
          ) : null;
        }))}
      {extraChildren}
    </PropertySection>
  );
}
export {
  EffectsSection,
  getShadowProperty,
  PropertiesEffectsSectionBoxShadowFilterBackdropFilterValues,
  propertyEffectAddItems,
};
