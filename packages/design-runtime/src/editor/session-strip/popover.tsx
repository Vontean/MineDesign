import { uiMessage } from '@minedesign/contracts/ui-messages';
import { useUiLocale } from '../../ui-locale.ts';
/** Restored application module; prepare first, initialize in original order. */
import type * as React from "react";
import { Button } from "@minedesign/cds/button/button";
import { initializeCdsIndex } from "@minedesign/cds/index";
import { MenuMenuAssignValue } from "@minedesign/cds/menu/menu";
import { Tooltip } from "@minedesign/cds/tooltip/tooltip";
import { reactForSessionStripPopover } from "../../collaboration/peer-badge";
import { load_react, load_react_jsx_runtime } from "../../dependencies";
import { joinClassNames } from "../chrome/overlay-state";
import { ToolbarCaret, toolbarItemTooltip, ToolbarPrimitivesContext, useDisabledToolbarItem, useToolbarItemAccessibility, useToolbarPress } from "../toolbar/primitives";
import { toModuleNamespace } from "../../module-helpers";

/** 会话工具条里的弹出菜单触发器。 */
export interface SessionStripPopoverProps {
  label: string;
  tip?: string;
  descriptionSuffix?: string;
  children?: React.ReactNode;
  align?: "start" | "center" | "end";
  side?: "top" | "bottom" | "left" | "right";
  open?: boolean;
  onOpenChange?(open: boolean): void;
  disabled?: boolean;
  disabledTip?: string;
  finalFocus?: boolean;
  className?: string;
  icon?: string;
  glyph?: React.ReactNode;
  readout?: string | number;
  readoutSizer?: string;
  pressed?: boolean;
  emphasis?: boolean;
  iconOnly?: boolean;
  caret?: boolean;
  "data-testid"?: string;
  [key: string]: unknown;
}

var jsxSessionStripPopover: typeof import("react/jsx-runtime") & { default: typeof import("react/jsx-runtime") };
var reactSessionStripPopover: typeof import("react") & { default: typeof import("react") };
function SessionStripPopover(props: SessionStripPopoverProps) {
  useUiLocale();
  let {
      label: label,
      tip: tip,
      descriptionSuffix: descriptionSuffix,
      children: children,
      align: align = "start",
      side: side = "bottom",
      open: controlledOpen,
      onOpenChange: onOpenChange,
      disabled: disabled = false,
      disabledTip: disabledTip,
      finalFocus: finalFocus,
      className: className,
      "data-testid": testId,
    } = props,
    isToolbarContext = (0, reactForSessionStripPopover.useContext)(
      ToolbarPrimitivesContext,
    ),
    wrapperRef: { current: HTMLElement | null } = (0, reactForSessionStripPopover.useRef)(
      null,
    ),
    popupRef: { current: HTMLElement | null } = (0, reactForSessionStripPopover.useRef)(
      null,
    ),
    [uncontrolledOpen, setUncontrolledOpen] = (0,
    reactForSessionStripPopover.useState)(false),
    isOpenValue: boolean = controlledOpen ?? uncontrolledOpen,
    [isFocusWithin, setIsFocusWithin] = (0,
    reactForSessionStripPopover.useState)(false),
    popupFinalFocus: boolean | undefined = finalFocus === true ? undefined : finalFocus,
    pendingFocusRef: { current: boolean } = (0, reactForSessionStripPopover.useRef)(
      false,
    ),
    latestPropsRef: {
      current: { disabled: boolean; popupFinalFocus: boolean | undefined };
    } = (0, reactForSessionStripPopover.useRef)({
      disabled: disabled,
      popupFinalFocus: popupFinalFocus,
    });
  latestPropsRef.current = {
    disabled: disabled,
    popupFinalFocus: popupFinalFocus,
  };
  let hadFocusVisibleRef: { current: boolean } = (0, reactForSessionStripPopover.useRef)(
      false,
    ),
    popupRefCallback = (0, reactForSessionStripPopover.useCallback)(
      (element: HTMLElement | null): void => {
        popupRef.current = element;
        element === null &&
          setTimeout(() => {
            pendingFocusRef.current = false;
            let current: HTMLElement | null = wrapperRef.current;
            if (
              !hadFocusVisibleRef.current ||
              !latestPropsRef.current.disabled ||
              current === null ||
              latestPropsRef.current.popupFinalFocus === false ||
              !current.ownerDocument.hasFocus()
            )
              return;
            let activeElement: Element | null = current.ownerDocument.activeElement;
            (activeElement === null ||
              activeElement === current.ownerDocument.body ||
              !activeElement.isConnected) &&
              current.focus({
                preventScroll: true,
              });
          }, 0);
      },
      [],
    ),
    iconName: React.ReactNode = props.icon ?? props.glyph,
    accessibleName: string =
      props.readout === undefined || props.readout === ""
        ? label
        : props.readout + ", " + label,
    isPressed: boolean | undefined =
      props.readout === undefined ? props.pressed : undefined,
    isEmphasized: boolean = props.readout === undefined && props.emphasis === true,
    isIconOnly: boolean = props.iconOnly === true || (isToolbarContext && !isEmphasized),
    disabledItem = useDisabledToolbarItem({
      disabled: disabled,
      name: accessibleName,
      reason: disabledTip ?? tip,
      pressed: isPressed,
      expanded: false,
      hasPopup: "menu",
    });
  useToolbarPress(wrapperRef, disabled);
  let content = toolbarItemTooltip({
      label: label,
      tip: tip,
      disabledTip: disabledTip,
      disabled: disabled,
    }).content,
    accessibility = useToolbarItemAccessibility({
      disabled: disabled,
      name: accessibleName,
      tip: content,
      descriptionSuffix: descriptionSuffix,
    }),
    trigger =
      props.readout !== undefined ? (
        <MenuMenuAssignValue.Trigger
          render={
            <Button
              variant={"ghost"}
              disabled={disabled}
              aria-label={accessibleName}
              aria-describedby={accessibility.describedBy}
              {...disabledItem.inner}
              data-testid={testId}
              className={"shrink-0 tabular-nums"}
            >
              {props.readoutSizer === undefined ? (props.readout) : (<span
                  data-sizer={props.readoutSizer}
                  className={
                    "inline-flex flex-col items-center before:invisible before:h-0 before:content-[attr(data-sizer)]"
                  }
                >
                  {props.readout}
                </span>)}
              <ToolbarCaret />
            </Button>
          }
        />
      ) : (
        <MenuMenuAssignValue.Trigger
          render={
            isIconOnly && props.caret !== true ? (
              <Button
                iconOnly={true}
                variant={"ghost"}
                icon={iconName}
                pressed={isPressed}
                disabled={disabled}
                aria-label={label}
                aria-describedby={accessibility.describedBy}
                {...disabledItem.inner}
                data-testid={testId}
                className={"shrink-0"}
              />
            ) : (
              <Button
                variant={
                  isEmphasized ? (disabled ? "secondary" : "primary") : "ghost"
                }
                icon={iconName}
                pressed={isPressed}
                disabled={disabled}
                aria-label={label}
                aria-describedby={accessibility.describedBy}
                {...disabledItem.inner}
                data-testid={testId}
                className={"shrink-0"}
              >
                {isIconOnly ? (null) : (label)}
                {props.caret === true ? (<ToolbarCaret inherit={isEmphasized && !disabled} />) : (null)}
              </Button>
            )
          }
        />
      ),
    wrapperClassName: string = joinClassNames(
      "relative inline-flex shrink-0 rounded align-top outline-none focus-visible:outline-hidden focus-visible:shadow-focus",
      className,
    );
  (0, reactForSessionStripPopover.useLayoutEffect)(() => {
    disabled &&
      isOpenValue &&
      (controlledOpen === undefined && setUncontrolledOpen(false), onOpenChange?.(false));
    setIsFocusWithin(
      !disabled &&
        wrapperRef.current !== null &&
        wrapperRef.current.contains(wrapperRef.current.ownerDocument.activeElement),
    );
  }, [disabled]);
  let isEffectivelyOpen: boolean = isOpenValue && !disabled,
    wasOpenRef: { current: boolean } = (0, reactForSessionStripPopover.useRef)(
      false,
    );
  (0, reactForSessionStripPopover.useLayoutEffect)(() => {
    wasOpenRef.current &&
      !isEffectivelyOpen &&
      (hadFocusVisibleRef.current =
        popupRef.current?.querySelector(":focus-visible") != null);
    if (wasOpenRef.current && !isEffectivelyOpen && !disabled && popupFinalFocus !== false) {
      let current: HTMLElement | null = wrapperRef.current;
      current !== null &&
      current.contains(current.ownerDocument.activeElement)
        ? setIsFocusWithin(true)
        : (pendingFocusRef.current = true);
    }
    wasOpenRef.current = isEffectivelyOpen;
  }, [isEffectivelyOpen]);
  return (
    <MenuMenuAssignValue.Root
      open={isEffectivelyOpen}
      disabled={disabled}
      onOpenChange={(nextOpen: boolean): void => {
        controlledOpen === undefined && setUncontrolledOpen(nextOpen);
        onOpenChange?.(nextOpen);
      }}
    >
      <Tooltip
        content={content}
        side={side}
        hoverable={false}
        open={!disabled && (isOpenValue || isFocusWithin) ? false : undefined}
      >
        <span
          ref={wrapperRef}
          tabIndex={disabled ? 0 : -1}
          {...disabledItem.props}
          onPointerEnter={isFocusWithin ? (): void => setIsFocusWithin(false) : undefined}
          onBlur={isFocusWithin ? (): void => setIsFocusWithin(false) : undefined}
          onFocus={(event: React.FocusEvent<HTMLElement>): void => {
            let relatedTarget: EventTarget | null = event.relatedTarget,
              isFocusFromOutside: boolean =
                relatedTarget !== null &&
                // 焦点目标是 DOM 节点；与原来一样按节点读取。
                (relatedTarget as Node).isConnected &&
// 保持原实现：运行时值形状由上方判断或调用方保证，断言不改变行为。
                !popupRef.current?.contains(relatedTarget as Node) &&
                !wrapperRef.current?.contains(relatedTarget as Node);
            pendingFocusRef.current
              ? ((pendingFocusRef.current = false),
                !isFocusFromOutside && !disabled && setIsFocusWithin(true))
              : isFocusWithin && isFocusFromOutside && setIsFocusWithin(false);
          }}
          data-tb-icon={
            props.readout === undefined && props.caret !== true && isIconOnly
              ? ""
              : undefined
          }
          data-tb-readout={props.readout !== undefined ? "" : undefined}
          className={wrapperClassName}
        >
          {trigger}
          {accessibility.mirror}
          {disabledItem.mirror}
        </span>
      </Tooltip>
      <MenuMenuAssignValue.Popup
        ref={popupRefCallback}
        side={side}
        align={align}
        finalFocus={popupFinalFocus}
      >
        {children}
      </MenuMenuAssignValue.Popup>
    </MenuMenuAssignValue.Root>
  );
}
export {
  jsxSessionStripPopover,
  reactSessionStripPopover,
  SessionStripPopover,
};
// 保留 install（spec 例外 ① 懒加载：经 load_react_jsx_runtime、load_react 取得 React 运行时命名空间，须在启动注入 React 后执行；并调用 initializeCdsIndex）
export function installEditorSessionStripPopover(): () => void {
  return () => {
    jsxSessionStripPopover = toModuleNamespace(
      load_react_jsx_runtime(),
      1,
    );
    reactSessionStripPopover = toModuleNamespace(
      load_react(),
      1,
    );
    initializeCdsIndex();
  };
}
