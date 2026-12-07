import { uiMessage } from '@minedesign/contracts/ui-messages';
/** Restored application module; prepare first, initialize in original order. */
import type { ContrastSentenceState, DetailedContrastState, SummarizedContrastState } from "../../contracts/color";
import { initializeCdsIndex } from "@minedesign/cds/index";
import { load_react } from "../../dependencies";
import { toModuleNamespace } from "../../module-helpers";

var reactColorContrastCopy: typeof import("react") & { default: typeof import("react") };
const ResetValue = "Reset";
const ColorContrastCopyLabel = (): string => uiMessage("inspector.contrastCopy.moreActions");
const ColorContrastCopyHandler = (section?: string): string =>
  uiMessage("inspector.contrastCopy.addToSection", { section: String(section) });
const CloseValue = "Close";
const TypeValue = "Type";
const MixedValue = "Mixed";
const ColorValue = "Color";
const ColorContrastCopySearchColorsLabel = (): string => uiMessage("inspector.contrastCopy.searchColors");
const ColorContrastCopyNoMatchesLabel = (): string => uiMessage("inspector.contrastCopy.noMatches");
const InThisArtboardMessage = (): string => uiMessage("inspector.contrastCopy.inThisArtboard");
const ColorContrastCopyInTheseArtboardsLabel = (): string => uiMessage("inspector.contrastCopy.inTheseArtboards");
const ColorContrastCopySearchStylesLabel = (): string => uiMessage("inspector.contrastCopy.searchStyles");
const IncreaseValue = "Increase";
const DecreaseValue = "Decrease";
const InheritedValue = "inherited";
const ColorContrastCopyPerSideLabel = (): string => uiMessage("inspector.contrastCopy.perSide");
const ColorContrastCopyPerCornerLabel = (): string => uiMessage("inspector.contrastCopy.perCorner");
const EditValue = "Edit";
const HideValue = "Hide";
const ColorContrastCopyValuesDifferLabel = (): string => uiMessage("inspector.contrastCopy.theValuesDifferMakeThem");
const ColorContrastCopyTopRightBottomValues = ["Top", "Right", "Bottom", "Left"];
const OnValue = "on";
const ColorContrastCopyGoodContrastLabel = (): string => uiMessage("inspector.contrastCopy.goodContrast");
const ColorContrastCopyPoorContrastLabel = (): string => uiMessage("inspector.contrastCopy.poorContrast");
const ColorContrastCopyUseReadableShadeLabel = (): string => uiMessage("inspector.contrastCopy.useAReadableShade");
function invalidNumericValueMessage(
  fieldName?: string | undefined,
  unitHint?: string | undefined,
) {
  return (
    uiMessage("inspector.contrastCopy.nothingChanged") +
    (fieldName ?? uiMessage("inspector.contrastCopy.thisField")) +
    " takes a number " +
    (unitHint ? uiMessage("inspector.contrastCopy.in") + unitHint : "only") +
    "."
  );
}
function additionalPassingGroundsMessage(count: number) {
  return count > 0
    ? "; " +
        String(count) +
        (count === 1 ? " more ground passes" : " more grounds pass")
    : "";
}
function contrastSentence(result: ContrastSentenceState): string {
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
function detailedContrastSentence(result: DetailedContrastState): string {
  let sentence = contrastSentence(result),
    failingGrounds: string[] = result.alsoFailing ?? [];
  failingGrounds.length > 0 &&
    (sentence += "; also below " + result.min + " on " + failingGrounds.join(" and "));
  return sentence + additionalPassingGroundsMessage(result.alsoPassing ?? 0);
}
function summarizedContrastSentence(result: SummarizedContrastState): string {
  let failingCount: number = result.alsoFailing ?? 0;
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
function readableShadeDescription(shade: { hex: string; ratio: string; ground: string }): string {
  return (
    uiMessage("inspector.contrastCopy.changesTheColorTo") +
    shade.hex +
    ", contrast " +
    shade.ratio +
    " on " +
    shade.ground
  );
}
function colorContrastCornerLabels(): string[] {
  return [
    uiMessage("inspector.contrastCopy.topLeft"),
    uiMessage("inspector.contrastCopy.topRight"),
    uiMessage("inspector.contrastCopy.bottomRight"),
    uiMessage("inspector.contrastCopy.bottomLeft"),
  ];
}
export {
  additionalPassingGroundsMessage,
  CloseValue,
  ColorContrastCopyHandler,
  colorContrastCornerLabels,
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
// 保留 install（spec 例外 ① 懒加载：经 load_react 取得 React 运行时命名空间，须在启动注入 React 后执行；并调用 initializeCdsIndex）
export function installEditorColorContrastCopy(): () => void {
  return () => {
    reactColorContrastCopy = toModuleNamespace(
      load_react(),
      1,
    );
    initializeCdsIndex();
  };
}
