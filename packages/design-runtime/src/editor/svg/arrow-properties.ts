import { uiMessage } from '@minedesign/contracts/ui-messages';
/** Restored application module; prepare first, initialize in original order. */

import type { ElementInspectorInput, ElementInspectorRow } from "../inspector/element";

const SvgArrowPropertiesHeadStartHeadEndConfig: Record<string, string> = {
  __headStart: "Start",
  __headEnd: "End",
};
const SvgArrowPropertiesNoneOpenFilledConfig: Record<string, string> = {
  get none() { return uiMessage("inspector.arrowProperties.none"); },
  get open() { return uiMessage("inspector.arrowProperties.open"); },
  filled: "Filled",
};
const SvgArrowPropertiesLabel = (): string => uiMessage("inspector.arrowProperties.toChooseAnArrowheadFirst");
const allArrowsNeedThicknessMessage = (): string => uiMessage("inspector.arrowProperties.toChooseAnArrowheadFirst2");
function findSvgShaft(svgRoot: Element, isShaftNode: (node: Element) => boolean): boolean {
  let state: Record<string, number> = {
      defs: 1,
      marker: 1,
      metadata: 1,
      title: 1,
      desc: 1,
      style: 1,
    },
    callback = (node: Element): boolean => {
      for (let index = 0; index < node.children.length; index++) {
        let value = node.children[index],
          tagName = (value.tagName || "").toLowerCase();
        if (
          !(state[tagName] === 1 || isShaftNode(value)) &&
          !(tagName === "g" && callback(value))
        )
          return false;
      }
      return true;
    };
  return callback(svgRoot);
}
function arrowHeadPropertyRows(arrowData: ElementInspectorInput): ElementInspectorRow[] {
  let heads = arrowData.heads;
  return heads
    ? ["__headStart", "__headEnd"].map((headProperty: string): ElementInspectorRow => {
        let value =
            heads[headProperty === "__headStart" ? "start" : "end"],
          headLabel = SvgArrowPropertiesHeadStartHeadEndConfig[headProperty];
        return {
          prop: headProperty,
          label: headLabel,
          spec: {
            prop: headProperty,
            label: headLabel,
            editor: "flexSeg",
            section: "stroke",
            options: Object.keys(SvgArrowPropertiesNoneOpenFilledConfig),
            optionLabels: SvgArrowPropertiesNoneOpenFilledConfig,
          },
          value: value === "unknown" ? null : value,
          disabled: arrowData.disabled || heads.width == null,
          ...(heads.width == null && !arrowData.disabled
            ? {
                whyDisabled: SvgArrowPropertiesLabel(),
              }
            : {}),
        };
      })
    : [];
}
export {
  arrowHeadPropertyRows,
  findSvgShaft,
  SvgArrowPropertiesHeadStartHeadEndConfig,
  SvgArrowPropertiesLabel,
  allArrowsNeedThicknessMessage,
  SvgArrowPropertiesNoneOpenFilledConfig,
};
