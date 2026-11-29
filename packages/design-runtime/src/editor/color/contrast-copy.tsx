import { uiMessage } from '@minedesign/contracts/ui-messages';
/** Restored application module; prepare first, initialize in original order. */
import {
  type Dynamic,
} from "../../runtime-types";
import { initializeCdsIndex } from "../../cds/index";
import { load_react } from "../../dependencies";
import { toModuleNamespace } from "../../module-helpers";

var reactColorContrastCopy: Dynamic;
var ResetValue: Dynamic;
const ColorContrastCopyLabel = (): string => uiMessage("inspector.contrastCopy.moreActions");
const ColorContrastCopyHandler = (section?: Dynamic): string =>
  uiMessage("inspector.contrastCopy.addToSection", { section: String(section) });
var CloseValue: Dynamic;
var TypeValue: Dynamic;
var MixedValue: Dynamic;
var ColorValue: Dynamic;
const ColorContrastCopySearchColorsLabel = (): string => uiMessage("inspector.contrastCopy.searchColors");
const ColorContrastCopyNoMatchesLabel = (): string => uiMessage("inspector.contrastCopy.noMatches");
const InThisArtboardMessage = (): string => uiMessage("inspector.contrastCopy.inThisArtboard");
const ColorContrastCopyInTheseArtboardsLabel = (): string => uiMessage("inspector.contrastCopy.inTheseArtboards");
const ColorContrastCopySearchStylesLabel = (): string => uiMessage("inspector.contrastCopy.searchStyles");
var IncreaseValue: Dynamic;
var DecreaseValue: Dynamic;
var InheritedValue: Dynamic;
const ColorContrastCopyPerSideLabel = (): string => uiMessage("inspector.contrastCopy.perSide");
const ColorContrastCopyPerCornerLabel = (): string => uiMessage("inspector.contrastCopy.perCorner");
var EditValue: Dynamic;
var HideValue: Dynamic;
const ColorContrastCopyValuesDifferLabel = (): string => uiMessage("inspector.contrastCopy.theValuesDifferMakeThem");
var ColorContrastCopyTopRightBottomValues: Dynamic;
var ColorContrastCopyItems: Dynamic;
var OnValue: Dynamic;
const ColorContrastCopyGoodContrastLabel = (): string => uiMessage("inspector.contrastCopy.goodContrast");
const ColorContrastCopyPoorContrastLabel = (): string => uiMessage("inspector.contrastCopy.poorContrast");
const ColorContrastCopyUseReadableShadeLabel = (): string => uiMessage("inspector.contrastCopy.useAReadableShade");
function invalidNumericValueMessage(
  fieldName?: Dynamic,
  unitHint?: Dynamic,
): Dynamic {
  return (
    uiMessage("inspector.contrastCopy.nothingChanged") +
    (fieldName ?? uiMessage("inspector.contrastCopy.thisField")) +
    " takes a number " +
    (unitHint ? uiMessage("inspector.contrastCopy.in") + unitHint : "only") +
    "."
  );
}
function additionalPassingGroundsMessage(count?: Dynamic): Dynamic {
  return count > 0
    ? "; " +
        String(count) +
        (count === 1 ? " more ground passes" : " more grounds pass")
    : "";
}
function contrastSentence(result?: Dynamic): Dynamic {
  return (
    (result.passes ? ColorContrastCopyGoodContrastLabel() : ColorContrastCopyPoorContrastLabel()) +
    ", " +
    result.ratio +
    " " +
    OnValue +
    " " +
    result.ground +
    (result.passes ? "" : ", below " + result.min)
  );
}
function detailedContrastSentence(result?: Dynamic): Dynamic {
  let sentence: Dynamic = contrastSentence(result),
    failingGrounds: Dynamic = result.alsoFailing ?? [];
  failingGrounds.length > 0 &&
    (sentence += "; also below " + result.min + " on " + failingGrounds.join(" and "));
  return sentence + additionalPassingGroundsMessage(result.alsoPassing ?? 0);
}
function summarizedContrastSentence(result?: Dynamic): Dynamic {
  let failingCount: Dynamic = result.alsoFailing ?? 0;
  return (
    contrastSentence(result) +
    (failingCount > 0
      ? "; also too low on " +
        String(failingCount) +
        (failingCount === 1 ? " more ground" : " more grounds")
      : "") +
    additionalPassingGroundsMessage(result.alsoPassing ?? 0)
  );
}
function readableShadeDescription(shade?: Dynamic): Dynamic {
  return (
    uiMessage("inspector.contrastCopy.changesTheColorTo") +
    shade.hex +
    ", contrast " +
    shade.ratio +
    " on " +
    shade.ground
  );
}
export {
  additionalPassingGroundsMessage,
  CloseValue,
  ColorContrastCopyHandler,
  ColorContrastCopyItems,
  ColorContrastCopyLabel,
  ColorContrastCopyPoorContrastLabel,
  ColorContrastCopyUseReadableShadeLabel,
  ColorContrastCopySearchColorsLabel,
  ColorContrastCopyNoMatchesLabel,
  ColorContrastCopyInTheseArtboardsLabel,
  ColorContrastCopySearchStylesLabel,
  ColorContrastCopyPerSideLabel,
  ColorContrastCopyPerCornerLabel,
  ColorContrastCopyValuesDifferLabel,
  ColorContrastCopyGoodContrastLabel,
  ColorContrastCopyTopRightBottomValues,
  ColorValue,
  contrastSentence,
  DecreaseValue,
  detailedContrastSentence,
  EditValue,
  HideValue,
  IncreaseValue,
  InheritedValue,
  InThisArtboardMessage,
  invalidNumericValueMessage,
  MixedValue,
  OnValue,
  reactColorContrastCopy,
  readableShadeDescription,
  ResetValue,
  summarizedContrastSentence,
  TypeValue,
};
export function installEditorColorContrastCopy(): () => void {
  return () => {
    reactColorContrastCopy = toModuleNamespace(
      load_react(),
      1,
    );
    initializeCdsIndex();
    ResetValue = "Reset";
    CloseValue = "Close";
    TypeValue = "Type";
    MixedValue = "Mixed";
    ColorValue = "Color";
    IncreaseValue = "Increase";
    DecreaseValue = "Decrease";
    InheritedValue = "inherited";
    EditValue = "Edit";
    HideValue = "Hide";
    ColorContrastCopyTopRightBottomValues = ["Top", "Right", "Bottom", "Left"];
    ColorContrastCopyItems = [
      uiMessage("inspector.contrastCopy.topLeft"),
      uiMessage("inspector.contrastCopy.topRight"),
      uiMessage("inspector.contrastCopy.bottomRight"),
      uiMessage("inspector.contrastCopy.bottomLeft"),
    ];
    OnValue = "on";
  };
}
