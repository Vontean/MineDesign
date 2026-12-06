import type { ButtonGroupState } from "@minedesign/cds/contracts/ui";
import * as React from "react";

const reactButtonContext = React;
const reactForUseButtonAnimation = React;
const ButtonGroupContext: React.Context<ButtonGroupState> =
  React.createContext<ButtonGroupState>({
    compact: false,
  });
const CdsCompactableAttribute: string = "data-cds-compactable";
const ButtonContextClassNames: string = "absolute -z-[1] rounded-[inherit]";
const focusRingClassName: string =
  "focus-visible:shadow-focus [&[data-initial-focus]:focus]:shadow-focus";
const dangerFocusRingClassName: string =
  "focus-visible:shadow-focus-danger [&[data-initial-focus]:focus]:shadow-focus-danger";
const focusInsetOverlayClassName: string =
  "absolute inset-0 rounded-[inherit] transition-[background-color,box-shadow,color] duration-fast ease-out group-focus-visible/btn:shadow-[inset_0_0_0_1px_var(--cds-page-bg)] group-[[data-initial-focus]:focus]/btn:shadow-[inset_0_0_0_1px_var(--cds-page-bg)]";
const CdsBtnSquishValue: string = "cds-btn-squish";
const pressedFieldShadowClassName: string =
  "shadow-field group-aria-pressed/btn:shadow-field-pressed group-focus-visible/btn:group-aria-pressed/btn:shadow-[inset_0_0_0_1px_var(--cds-page-bg)]";
const pressedAccentBackgroundClassName: string =
  "group-aria-pressed/btn:bg-accent group-hover/btn:group-aria-pressed/btn:bg-accent";
const secondaryFillClassName: string =
  "bg-fill-secondary group-hover/btn:bg-fill-secondary-hover group-[[aria-haspopup][aria-expanded=true]]/btn:bg-fill-secondary-hover";
const hairlineInsetClassName: string = "inset-[0.5px]";
/** 保留给选项卡等调用方在各自初始化阶段调用；这里已无初始化工作。 */
function initializeButtonContext(): void {}
/** 保留给选择环等调用方在各自初始化阶段调用；这里已无初始化工作。 */
function initializeButtonAnimationReact(): void {}
function useButtonGroup(): ButtonGroupState {
  return React.useContext(ButtonGroupContext);
}
function useButtonAnimation(
  ref: React.RefObject<HTMLElement | null>,
  variant: "Button" | "SegmentedControl",
): void {
  React.useEffect(() => {}, [ref, variant]);
}
function buttonBackgroundClassName(state: {
  joined?: boolean;
  solid?: boolean;
}): string {
  return `${ButtonContextClassNames} ${!state.joined && state.solid ? hairlineInsetClassName : "inset-0"} ${state.joined ? "" : CdsBtnSquishValue}`;
}
export {
  buttonBackgroundClassName,
  ButtonContextClassNames,
  focusRingClassName,
  dangerFocusRingClassName,
  focusInsetOverlayClassName,
  pressedFieldShadowClassName,
  pressedAccentBackgroundClassName,
  secondaryFillClassName,
  hairlineInsetClassName,
  ButtonGroupContext,
  CdsBtnSquishValue,
  CdsCompactableAttribute,
  initializeButtonContext,
  initializeButtonAnimationReact,
  reactButtonContext,
  reactForUseButtonAnimation,
  useButtonAnimation,
  useButtonGroup,
};
