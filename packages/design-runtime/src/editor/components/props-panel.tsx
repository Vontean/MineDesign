import { useUiLocale } from '../../ui-locale.ts';
import { uiMessage } from '@minedesign/contracts/ui-messages';
/** 组件属性面板：把可编辑的 data-props 按 section 分组显示。 */
import { Button } from "@minedesign/cds/button/button";
import { ChromeScrollbarLabel, FloatingScrollbar } from "../chrome/scrollbar";
import { ComponentPropInput } from "./prop-editors";
import { equalPropValues, isEditablePropMetadata } from "./prop-validation";
import type { PropMetadata } from "./props";
import type { DcPropsState } from "./use-dc-props";
import { PropertySection } from "../properties/section";
import * as jsxPropertiesRows from "react/jsx-runtime";

const ComponentsPropsPanelCategorical1Categorical2Categorical3Values = [
  "categorical-1",
  "categorical-2",
  "categorical-3",
  "categorical-4",
  "categorical-5",
  "categorical-6",
  "categorical-7",
  "categorical-8",
];
const ComponentsPropsPanelMutedValues = [
  ...ComponentsPropsPanelCategorical1Categorical2Categorical3Values,
  "muted",
];

interface ComponentPropGroup {
  section: string | null;
  rows: Array<[string, PropMetadata]>;
}

/** 按元数据里的 section 把属性分组；没有 section 的属性排在最前。 */
function groupComponentProps(propEntries: Array<[string, PropMetadata]>): ComponentPropGroup[] {
  let items: ComponentPropGroup[] = [],
    entries = new Map<string, Array<[string, PropMetadata]>>(),
    looseRows: Array<[string, PropMetadata]> = [];
  for (let propEntry of propEntries) {
    let section = propEntry[1].section;
    if (typeof section == "string" && section !== "") {
      let entry = entries.get(section);
      entry ||
        ((entry = []),
        entries.set(section, entry),
        items.push({
          section: section,
          rows: entry,
        }));
      entry.push(propEntry);
    } else looseRows.push(propEntry);
  }
  return looseRows.length > 0
    ? [
        {
          section: null,
          rows: looseRows,
        },
        ...items,
      ]
    : items;
}
function ComponentPropsPanel({
  dcProps: dcProps,
  children: extra,
}: {
  dcProps: DcPropsState & { autoSavesDefaults?: boolean };
  children?: React.ReactNode;
}) {
  useUiLocale();
  let editableEntries = (Object.entries(dcProps.propsMeta) as Array<[string, PropMetadata]>).filter(
    ([, meta]) =>
      isEditablePropMetadata(meta),
  );
  if (editableEntries.length === 0 && !extra)
    return (
      <div className={"px-lg py-4 text-center text-caption text-muted"}>
        {uiMessage("inspector.propsPanel.thisComponentHasNoTweakableProps")}
      </div>
    );
  let groups = groupComponentProps(editableEntries);
  return (
    <jsxPropertiesRows.Fragment>
      <div
        data-testid={"dc-props-panel"}
        data-tweaks-surface={""}
        className={
          "flex min-h-0 flex-col overflow-y-auto pt-1 " +
          ChromeScrollbarLabel
        }
      >
        {groups.map(
          (group) =>
            (() => {
              const _Component = PropertySection;
              const _props = {
                title: group.section ?? undefined,
                "data-testid":
                  group.section != null ? "dc-props-section" : undefined,
                children: group.rows.map(
                  ([propName, meta]: [string, PropMetadata]) => (
                    <ComponentPropInput
                      key={propName}
                      name={propName}
                      meta={meta}
                      value={dcProps.values[propName]}
                      onChange={(newValue: unknown): void =>
                        dcProps.setProp(propName, newValue)
                      }
                      tweak={true}
                      onReset={
                        !dcProps.saving &&
                        dcProps.values[propName] !== undefined &&
                        !equalPropValues(
                          dcProps.values[propName],
                          meta.default,
                        )
                          ? () => dcProps.setProp(propName, undefined)
                          : undefined
                      }
                    />
                  ),
                ),
              } as const;
              const _key = group.section ?? "__loose";
              return <_Component key={_key} {..._props} />;
            })(),
        )}
        {extra}
        <FloatingScrollbar />
      </div>
      {dcProps.dirty && !dcProps.autoSavesDefaults && (<div
          data-tweaks-surface={""}
          className={
            "flex shrink-0 justify-end gap-1.5 border-t border-alpha-2 px-md py-3"
          }
        >
          <Button
            variant={"ghost"}
            onClick={dcProps.reset}
            disabled={dcProps.saving}
          >
            {uiMessage("inspector.propsPanel.reset")}
          </Button>
          <Button
            variant={"primary"}
            busy={dcProps.saving}
            busyLabel={"Saving\u2026"}
            onClick={() => {
              dcProps.saveAsDefaults();
            }}
          >
            {uiMessage("inspector.propsPanel.saveAsDefaults")}
          </Button>
        </div>)}
    </jsxPropertiesRows.Fragment>
  );
}
export {
  ComponentPropsPanel,
  ComponentsPropsPanelCategorical1Categorical2Categorical3Values,
  ComponentsPropsPanelMutedValues,
  groupComponentProps,
};
