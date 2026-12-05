import { uiMessage } from '@minedesign/contracts/ui-messages';
import type * as React from "react";
import type * as Color from "../contracts/color-controls";
/** Restored application module; prepare first, initialize in original order. */
import { loadReactNamespace } from "../dependencies";
import { toModuleNamespace } from "../module-helpers";

const reactForUiContrastControls: typeof import("react") = toModuleNamespace(
  loadReactNamespace(),
  1,
);
const RESET_LABEL: string = "Reset";
const MORE_ACTIONS_LABEL: string = "More actions";
const DEFAULT_CLOSE_LABEL: string = "Close";
const TYPE_LABEL: string = "Type";
const MIXED_LABEL: string = "Mixed";
const COLOR_LABEL: string = "Color";
const COLOR_SEARCH_LABEL: string = "Search colors";
const NO_COLOR_MATCHES_LABEL: string = "No matches";
const INCREASE_LABEL: string = "Increase";
const DECREASE_LABEL: string = "Decrease";
const CONTRAST_GROUND_PREPOSITION: string = "on";
const CONTRAST_POOR_GROUND_PREPOSITION: string = "hard to read on";
const CONTRAST_PASSES_LABEL: string = "Good contrast";
const CONTRAST_FAILS_LABEL: string = "Poor contrast";
const COLOR_FIX_LABEL: string = "Use a readable shade";
const UNDO_COMPLETE_LABEL: string = "Undone";
const REDO_COMPLETE_LABEL: string = "Redone";
const UNDO_UNAVAILABLE_LABEL: string = "Nothing to undo";
const REDO_UNAVAILABLE_LABEL: string = "Nothing to redo";
function numberChangeRefusalMessage(label?: string, unit?: string): string {
  return (
    uiMessage("design-system.propertyLabels.nothingChanged") +
    (label ?? uiMessage("design-system.propertyLabels.thisField")) +
    " takes a number " +
    (unit ? uiMessage("design-system.propertyLabels.in") + unit : "only") +
    "."
  );
}
function additionalPassingGroundsMessage(count: number): string {
  if (count > 0) {
    return (
      "; " +
      String(count) +
      (count === 1 ? " more ground passes" : " more grounds pass")
    );
  } else {
    return "";
  }
}
function contrastResultSummary(result: Color.ContrastSentence): string {
  return (
    (result.passes ? uiMessage("design-system.propertyLabels.goodContrast") : uiMessage("design-system.propertyLabels.poorContrast")) +
    ", " +
    result.ratio +
    " " +
    CONTRAST_GROUND_PREPOSITION +
    " " +
    result.ground +
    (result.passes ? "" : ", below " + result.min)
  );
}
function contrastResultDetails(
  result: Color.ContrastDetailsSentence,
): string {
  let value = contrastResultSummary(result),
    failingGrounds = result.alsoFailing ?? [];
  if (failingGrounds.length > 0) {
    value += "; also below " + result.min + " on " + failingGrounds.join(" and ");
  }
  return value + additionalPassingGroundsMessage(result.alsoPassing ?? 0);
}
function contrastResultCountSummary(
  result: Color.ContrastCountSentence,
): string {
  let value = result.alsoFailing ?? 0;
  return (
    contrastResultSummary(result) +
    (value > 0
      ? "; also too low on " +
        String(value) +
        (value === 1 ? " more ground" : " more grounds")
      : "") +
    additionalPassingGroundsMessage(result.alsoPassing ?? 0)
  );
}
function contrastFixDescription(fix: {
  hex: string;
  ratio: string;
  ground: string;
}): string {
  return (
    uiMessage("design-system.propertyLabels.changesTheColorTo") +
    fix.hex +
    ", contrast " +
    fix.ratio +
    " on " +
    fix.ground
  );
}
function get_MORE_ACTIONS_LABEL() {
  return uiMessage("design-system.propertyLabels.moreActions");
}
function get_COLOR_SEARCH_LABEL() {
  return uiMessage("design-system.propertyLabels.searchColors");
}
function get_NO_COLOR_MATCHES_LABEL() {
  return uiMessage("design-system.propertyLabels.noMatches");
}
function get_CONTRAST_POOR_GROUND_PREPOSITION() {
  return uiMessage("design-system.propertyLabels.hardToReadOn");
}
function get_CONTRAST_PASSES_LABEL() {
  return uiMessage("design-system.propertyLabels.goodContrast");
}
function get_CONTRAST_FAILS_LABEL() {
  return uiMessage("design-system.propertyLabels.poorContrast");
}
function get_COLOR_FIX_LABEL() {
  return uiMessage("design-system.propertyLabels.useAReadableShade");
}
function get_UNDO_UNAVAILABLE_LABEL() {
  return uiMessage("design-system.propertyLabels.nothingToUndo");
}
function get_REDO_UNAVAILABLE_LABEL() {
  return uiMessage("design-system.propertyLabels.nothingToRedo");
}
export {
  additionalPassingGroundsMessage,
  get_COLOR_FIX_LABEL,
  COLOR_LABEL,
  get_COLOR_SEARCH_LABEL,
  get_CONTRAST_FAILS_LABEL,
  CONTRAST_GROUND_PREPOSITION,
  get_CONTRAST_PASSES_LABEL,
  get_CONTRAST_POOR_GROUND_PREPOSITION,
  contrastFixDescription,
  contrastResultCountSummary,
  contrastResultDetails,
  contrastResultSummary,
  DECREASE_LABEL,
  DEFAULT_CLOSE_LABEL,
  INCREASE_LABEL,
  MIXED_LABEL,
  get_MORE_ACTIONS_LABEL,
  get_NO_COLOR_MATCHES_LABEL,
  numberChangeRefusalMessage,
  reactForUiContrastControls,
  REDO_COMPLETE_LABEL,
  get_REDO_UNAVAILABLE_LABEL,
  RESET_LABEL,
  TYPE_LABEL,
  UNDO_COMPLETE_LABEL,
  get_UNDO_UNAVAILABLE_LABEL,
};
