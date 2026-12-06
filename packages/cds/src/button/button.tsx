import { uiMessage } from '@minedesign/contracts/ui-messages';
import type { ButtonGroupState, ControlSize, DesignStyle, ForwardComponent, TooltipProps } from "../contracts/ui";
import * as React from "react";
import * as jsxButtonButton from "react/jsx-runtime";
import { buttonBackgroundClassName, focusRingClassName, dangerFocusRingClassName, focusInsetOverlayClassName, pressedFieldShadowClassName, pressedAccentBackgroundClassName, secondaryFillClassName, CdsCompactableAttribute, initializeButtonContext, initializeButtonAnimationReact, useButtonAnimation, useButtonGroup } from "./context";
import { Icon, iconSizeMetrics, initializeIconSizeMetrics, isIconName, useIconSize, type IconSize, type IconSizeInput } from "../components/icon";
import { initializeComponentsShortcut, parseSingleShortcut, Shortcut, useAppleKeyboard } from "../components/shortcut";
import { initializeComponentsSpinner, Spinner } from "../components/spinner";
import { initializeDomSelectionPrevention, withSelectionPrevention } from "../dom/selection-prevention";
import { initializeLinkRouter, pickRouterOptions, useLinkProps, type RouterOptions } from "../links";
import { initializeRootFontScaleProbe, scaleCssPixels } from "../platform/root-font-size";
import { cn, initializeClassNames } from "../theme/class-names";
import { getSizeAttribute, initializeCdsRoot } from "../theme/root";
import { DeferredDisabledReasonTooltip, DeferredTooltip, initializeTooltipDeferredProvider } from "../tooltip/deferred-provider";
import { initializeTooltipTrigger, useTooltipTrigger } from "../tooltip/trigger";
import { clsx as npm_clsx_Ea } from "clsx";
import { cva as npm_cva_Kj } from "class-variance-authority";
import { useRender as npm_useRender_LL } from "@base-ui/react/use-render";

const reactButtonButton = React;
type ButtonVariant = "primary" | "secondary" | "ghost" | "danger" | "brand" | "onContent" | "onAccent";
type ButtonFlush = "start" | "end" | "both";
interface ButtonGroupOptions extends ButtonGroupState {
  size?: ControlSize;
  enforceVariant?: boolean;
  buttonVariant?: ButtonVariant;
  joined?: "start" | "end" | "middle";
}
interface ButtonProps extends Omit<React.ComponentPropsWithoutRef<"button">, "disabled" | "style" | "children"> {
  variant?: ButtonVariant;
  size?: ControlSize;
  icon?: React.ReactNode;
  iconOnly?: boolean;
  iconPosition?: "start" | "end";
  tooltip?: React.ReactNode | false;
  tooltipSide?: TooltipProps["side"];
  indicator?: React.ReactNode;
  shortcut?: string | readonly string[];
  busy?: boolean;
  busyLabel?: React.ReactNode;
  pressed?: boolean | "mixed";
  flush?: boolean | ButtonFlush;
  style?: React.CSSProperties | ((state: never) => React.CSSProperties | undefined);
  disabled?: boolean;
  disabledReason?: React.ReactNode;
  disabledReasonSide?: TooltipProps["side"];
  href?: string;
  routerOptions?: RouterOptions;
  target?: string;
  rel?: string;
  download?: string | boolean;
  render?: React.ReactElement | ((props: React.HTMLAttributes<HTMLElement>, state: never) => React.ReactElement);
  children?: React.ReactNode;
  className?: string;
  [attribute: `data-${string}`]: string | number | boolean | undefined;
}
const ButtonButtonClassNames: string =
  "text-primary font-medium focus-visible:shadow-[0_0_0_2px_rgb(255_255_255/0.7)] [&[data-initial-focus]:focus]:shadow-[0_0_0_2px_rgb(255_255_255/0.7)]";
const MeCalcVarCdsHControl1em6px2VarCdsPadMdValue: string =
  "me-[calc((var(--cds-h-control)-1em-6px)/2-var(--cds-pad-md))]";
const buttonContentClassNames = npm_cva_Kj(
  "cds-reset group/btn relative isolate inline-flex shrink-0 items-center justify-center gap-1.5 whitespace-nowrap select-none cursor-[var(--cds-cursor-interactive)] aria-disabled:cursor-default data-[disabled]:cursor-default border-0 outline-none focus-visible:outline-hidden [&[data-initial-focus]:focus]:outline-hidden rounded h-control font-sans text-body [&:disabled:not([aria-busy])]:opacity-disabled disabled:pointer-events-none transition-shadow duration-fast",
  {
    variants: {
      variant: {
        primary: `text-on-primary font-medium [--cds-shortcut-cap-ink:currentColor] ${focusRingClassName}`,
        secondary: `text-primary font-normal aria-pressed:text-accent ${focusRingClassName}`,
        ghost: `text-primary font-normal aria-pressed:text-accent ${focusRingClassName}`,
        danger: `text-on-danger font-medium [--cds-shortcut-cap-ink:currentColor] ${dangerFocusRingClassName}`,
        brand: `text-on-brand font-medium [--cds-shortcut-cap-ink:currentColor] ${focusRingClassName}`,
        onContent: ButtonButtonClassNames,
        onAccent: ButtonButtonClassNames,
      },
      iconOnly: {
        true: "aspect-square w-control px-0",
        false: "px-md",
      },
    },
    defaultVariants: {
      variant: "secondary",
      iconOnly: false,
    },
  },
) as (options?: { variant?: ButtonVariant; iconOnly?: boolean }) => string;
const buttonStyleVariants: string =
  "bg-[var(--cds-button-on-content)] backdrop-blur-md shadow-[inset_0_0_0_1px_var(--cds-button-on-content-ring)] group-focus-visible/btn:!shadow-[inset_0_0_0_1px_var(--cds-button-on-content-ring)] group-[[data-initial-focus]:focus]/btn:!shadow-[inset_0_0_0_1px_var(--cds-button-on-content-ring)] group-hover/btn:bg-[var(--cds-button-on-content-hover)] group-[[aria-haspopup][aria-expanded=true]]/btn:bg-[var(--cds-button-on-content-hover)]";
const buttonIconOnlyVariants = npm_cva_Kj(
  focusInsetOverlayClassName,
  {
    variants: {
      variant: {
        primary:
          "bg-fill-primary group-hover/btn:bg-fill-primary-hover group-[[aria-haspopup][aria-expanded=true]]/btn:bg-fill-primary-hover",
        secondary: secondaryFillClassName,
        ghost:
          "bg-transparent group-hover/btn:bg-fill-ghost-hover group-[[aria-haspopup][aria-expanded=true]]/btn:bg-fill-ghost-hover",
        danger:
          "bg-fill-danger group-hover/btn:bg-fill-danger-hover group-[[aria-haspopup][aria-expanded=true]]/btn:bg-fill-danger-hover",
        brand:
          "bg-fill-brand group-hover/btn:bg-fill-brand-hover group-[[aria-haspopup][aria-expanded=true]]/btn:bg-fill-brand-hover",
        onContent: buttonStyleVariants,
        onAccent: buttonStyleVariants,
      },
    },
    defaultVariants: {
      variant: "secondary",
    },
  },
) as (options?: { variant?: ButtonVariant }) => string;
const ButtonGroupOptionsContext: React.Context<ButtonGroupOptions | null> =
  React.createContext<ButtonGroupOptions | null>(null);
const ButtonButtonStartEndMiddleConfig: Record<"start" | "end" | "middle", string> = {
  start: "rounded-e-none",
  end: "rounded-s-none",
  middle: "rounded-none",
};
const ButtonButtonStartEndBothConfig: Record<ButtonFlush, string> = {
  start: "ms-outset",
  end: "me-outset",
  both: "mx-outset",
};
const ButtonButtonCdsOutsetXConfig: Record<"--cds-outset-x", string> = {
  "--cds-outset-x": "var(--cds-pad-md)",
};
const ButtonIconSizeContext: React.Context<IconSize | undefined> =
  React.createContext<IconSize | undefined>(undefined);
const fieldSurfaceClassName: string =
  "bg-fill-field shadow-field-ring data-[invalid]:shadow-field-invalid";
const fieldHoverShadowClassName: string =
  "[&:hover:not(:focus-visible):not(:has(:focus-visible)):not([data-invalid]):not([data-disabled])]:shadow-field-hover";
const ButtonButtonCss: string = `h-control pl-md rounded ${fieldSurfaceClassName} font-sans text-body font-normal text-primary transition duration-fast`;
const inlineInputClassName: string =
  "cds-input cds-reset min-w-0 flex-1 h-full bg-transparent border-0 p-0 outline-none focus-visible:outline-hidden text-body font-normal text-primary focus-visible:shadow-none placeholder:text-muted disabled:opacity-disabled";
const fieldBoxClassName: string = `rounded ${fieldSurfaceClassName} px-md py-sm transition duration-fast`;
const fieldFocusWithinClassName: string = `${fieldBoxClassName} [&:hover:not(:focus-within):not([data-invalid]):not([data-disabled])]:shadow-field-hover focus-within:shadow-focus font-sans text-body text-primary`;
function ButtonButtonPreventDefault(event?: React.SyntheticEvent): void {
  event!.preventDefault();
  event!.stopPropagation();
}
function isButtonActivationKey(
  event: Pick<React.KeyboardEvent, "key">,
): boolean {
  return event.key === "Enter" || event.key === " ";
}
function isUnmodifiedButtonActivationKey(
  event: Pick<
    React.KeyboardEvent,
    "key" | "ctrlKey" | "metaKey" | "altKey" | "shiftKey"
  >,
): boolean {
  return (
    isButtonActivationKey(event) &&
    !event.ctrlKey &&
    !event.metaKey &&
    !event.altKey &&
    !event.shiftKey
  );
}
function useButtonGroupOptions(): ButtonGroupOptions | null {
  return React.useContext(ButtonGroupOptionsContext);
}
function buttonSizeToIconSize(
  size?: ControlSize,
): "auto-sm" | "md" | "auto" {
  return size === "xs" || size === "xxs"
    ? "auto-sm"
    : size === "lg"
      ? "md"
      : "auto";
}
function useButtonIconSize(size?: ControlSize): IconSize {
  let groupOptions = useButtonGroupOptions(),
    inheritedIconSize: IconSizeInput | undefined = React.useContext(
      ButtonIconSizeContext,
    );
  return useIconSize(
    size !== undefined
      ? buttonSizeToIconSize(size)
      : (inheritedIconSize ??
          (groupOptions?.size !== undefined
            ? buttonSizeToIconSize(groupOptions.size)
            : "auto")),
  );
}
function buttonIconPadding(iconSize: IconSize): string {
  return `calc((var(--cds-h-control) - ${scaleCssPixels(iconSizeMetrics[iconSize].px)}) / 2)`;
}
const Button: ForwardComponent<HTMLButtonElement, ButtonProps> = React.forwardRef<
  HTMLButtonElement,
  ButtonProps
>(function Button(
  {
    variant,
    size,
    icon,
    iconOnly = false,
    iconPosition = "start",
    tooltip,
    tooltipSide,
    indicator,
    shortcut,
    busy = false,
    busyLabel,
    pressed,
    flush = false,
    style,
    disabled: isDisabled,
    disabledReason,
    disabledReasonSide,
    type,
    href,
    routerOptions,
    target,
    rel,
    download,
    render,
    className,
    children,
    "aria-label": ariaLabel,
    ...props
  }: ButtonProps,
  forwardedRef: React.ForwardedRef<HTMLButtonElement>,
): React.ReactElement {
  let groupOptions = useButtonGroupOptions(),
    joinedPosition = groupOptions?.joined;
  groupOptions &&
    ((size = size ?? groupOptions.size),
    groupOptions.enforceVariant
      ? (variant = groupOptions.buttonVariant)
      : (variant = variant ?? groupOptions.buttonVariant));
  let resolvedVariant: ButtonVariant = variant ?? "secondary",
    buttonGroup = useButtonGroup(),
    groupIcon = iconOnly === true ? undefined : buttonGroup.icon,
    isCompact = groupIcon !== undefined && buttonGroup.compact,
    isIconOnly = iconOnly === true || isCompact,
    resolvedIcon = isCompact ? groupIcon : icon,
    compactLabel = isCompact ? (
      <span data-cds-part={"compact-name"} className={"contents"}>
        {children}
      </span>
    ) : null,
    flushPosition: ButtonFlush | true | undefined =
      flush === true ? "start" : flush === false ? undefined : flush,
    validFlushPosition: ButtonFlush | undefined =
      flushPosition !== undefined &&
      Object.hasOwn(ButtonButtonStartEndBothConfig, flushPosition)
        ? flushPosition
        : undefined,
    outsetPosition: ButtonFlush | undefined =
      validFlushPosition !== undefined && !joinedPosition && resolvedVariant === "ghost"
        ? validFlushPosition
        : undefined,
    isAppleKeyboard = useAppleKeyboard(),
    paintRef = React.useRef<HTMLSpanElement | null>(null);
  useButtonAnimation(paintRef, "Button");
  let iconSize = useButtonIconSize(size),
    iconOnlyContent =
      isIconOnly && resolvedIcon ? (
        isIconName(resolvedIcon) ? (
          <Icon name={resolvedIcon} size={iconSize} />
        ) : (
          resolvedIcon
        )
      ) : null,
    tooltipTrigger = useTooltipTrigger(),
    hasTooltip =
      (isIconOnly && ariaLabel && tooltip !== false) ||
      groupIcon !== undefined,
    tooltipContent =
      groupIcon !== undefined
        ? isCompact
          ? compactLabel
          : undefined
        : typeof tooltip == "string"
          ? tooltip
          : ariaLabel,
    showsDisabledReason: boolean =
      href === undefined && !!isDisabled && !!disabledReason,
    isNativeButton: boolean = href === undefined && render === undefined,
    isBusyBlocked: boolean = busy && isNativeButton,
    handleKeyDown: React.KeyboardEventHandler<HTMLButtonElement> = (event) => {
      if (isButtonActivationKey(event)) {
        if (isBusyBlocked && isUnmodifiedButtonActivationKey(event)) {
          event.preventDefault();
          event.stopPropagation();
          return;
        }
        event.repeat && isNativeButton && event.preventDefault();
      }
      props.onKeyDown?.(event);
    },
    handleKeyUp: React.KeyboardEventHandler<HTMLButtonElement> = (event) => {
      if (isBusyBlocked && isUnmodifiedButtonActivationKey(event)) {
        event.preventDefault();
        event.stopPropagation();
        return;
      }
      props.onKeyUp?.(event);
    },
    outsetStyle: DesignStyle | undefined =
      outsetPosition === undefined
        ? undefined
        : isIconOnly
          ? {
              "--cds-outset-x": buttonIconPadding(iconSize),
            }
          : ButtonButtonCdsOutsetXConfig,
    buttonClassName = cn(
      buttonContentClassNames({
        variant: variant,
        iconOnly: isIconOnly,
      }),
      isBusyBlocked ? "pointer-events-none" : "",
      outsetPosition ? ButtonButtonStartEndBothConfig[outsetPosition] : "",
      joinedPosition && resolvedVariant !== "ghost"
        ? ButtonButtonStartEndMiddleConfig[joinedPosition]
        : "",
      className,
    ),
    buttonContent = (
      <jsxButtonButton.Fragment>
        <span
          aria-hidden={true}
          className={buttonBackgroundClassName({
            joined: !!joinedPosition,
            solid:
              resolvedVariant === "primary" ||
              resolvedVariant === "danger" ||
              resolvedVariant === "brand",
          })}
        >
          <span
            ref={paintRef}
            data-cds-part={"paint"}
            className={`${buttonIconOnlyVariants({
              variant: resolvedVariant,
            })} ${pressedAccentBackgroundClassName} ${resolvedVariant === "secondary" && !joinedPosition ? pressedFieldShadowClassName : ""}`}
          />
        </span>
        <span
          className={`inline-flex min-w-0 items-center gap-1 ${busy ? "opacity-0" : ""}`}
        >
          <ButtonIconSizeContext.Provider value={iconSize}>
            {iconOnlyContent ? (indicator ? (<span className={"grid"}>
                  <span
                    className={
                      "col-start-1 row-start-1 [--btn-dot-r:calc(0.1875rem*var(--cds-rem-scale,1))] [--btn-dot-x:calc(100%_-_var(--btn-dot-r)_+_1px)] [&:dir(rtl)]:[--btn-dot-x:calc(var(--btn-dot-r)_-_1px)] not-forced-colors:has-[~[data-cds-part=indicator]>[data-cds=Pulse]]:[mask-image:radial-gradient(circle_at_var(--btn-dot-x)_calc(var(--btn-dot-r)_-_1px),transparent_calc(var(--btn-dot-r)_+_2px),black_calc(var(--btn-dot-r)_+_2.5px))]"
                    }
                  >
                    {iconOnlyContent}
                  </span>
                  <span
                    aria-hidden={true}
                    data-cds-part={"indicator"}
                    className={
                      "relative col-start-1 row-start-1 -me-px -mt-px self-start justify-self-end has-[>[data-cds=Pulse]]:[--cds-page-bg:transparent]"
                    }
                  >
                    {indicator}
                  </span>
                </span>) : (isCompact ? (<jsxButtonButton.Fragment>
                  {iconOnlyContent}
                  <span className={"sr-only"}>{compactLabel}</span>
                </jsxButtonButton.Fragment>) : (iconOnlyContent))) : (<jsxButtonButton.Fragment>
                {resolvedIcon &&
                  iconPosition === "start" && (isIconName(resolvedIcon) ? (<Icon
                      name={resolvedIcon}
                      size={iconSize}
                      className={"-ms-1"}
                    />) : (<span className={"-ms-1 inline-flex"}>
                      {resolvedIcon}
                    </span>))}
                {children}
                {resolvedIcon &&
                  iconPosition === "end" && (isIconName(resolvedIcon) ? (<Icon
                      name={resolvedIcon}
                      size={iconSize}
                      className={"-me-1"}
                    />) : (<span className={"-me-1 inline-flex"}>
                      {resolvedIcon}
                    </span>))}
                {shortcut && (<Shortcut
                    // Shortcut 只实现空格分隔的字符串形式，仓库内调用方也只传字符串。
                    keys={shortcut as string}
                    aria-hidden={true}
                    className={npm_clsx_Ea(
                      "pointer-coarse:hidden ms-1",
                      (!joinedPosition || joinedPosition === "end") &&
                        MeCalcVarCdsHControl1em6px2VarCdsPadMdValue,
                    )}
                  />)}
              </jsxButtonButton.Fragment>)}
          </ButtonIconSizeContext.Provider>
        </span>
        {busy && (<span
            className={
              "absolute inset-0 grid place-items-center leading-[0]"
            }
          >
            <Spinner
              size={"sm"}
              inheritColor={true}
              label={busyLabel}
            />
          </span>)}
      </jsxButtonButton.Fragment>
    ),
    linkProps = useLinkProps({
      href: href,
      routerOptions: routerOptions,
      target: target,
      rel: rel,
      download: download,
      ...pickRouterOptions(props),
    }),
    renderedButton = npm_useRender_LL({
      render:
        render ??
        (href !== undefined ? (
          <a />
        ) : (
          <button type={type ?? "button"} disabled={isDisabled} />
        )),
      ref: forwardedRef,
      props: {
        "data-cds": "Button",
        ...(isIconOnly
          ? {
              "data-cds-icon-only": "",
            }
          : undefined),
        ...(groupIcon !== undefined
          ? {
              [CdsCompactableAttribute]: "",
            }
          : undefined),
        ...(resolvedVariant === "ghost"
          ? {
              "data-cds-ghost": "",
            }
          : undefined),
        ...(size === "xxs"
          ? {
              "data-step": "1",
            }
          : getSizeAttribute(size)),
        className: buttonClassName,
        style: outsetStyle
          ? {
              ...outsetStyle,
              ...style,
            }
          : style,
        "aria-busy": busy || undefined,
        "aria-pressed": href === undefined ? pressed : undefined,
        "aria-disabled": isBusyBlocked || undefined,
        "aria-label": ariaLabel,
        "aria-keyshortcuts": shortcut
          ? parseSingleShortcut(shortcut as string, isAppleKeyboard)
          : undefined,
        children: buttonContent,
        ...props,
        onMouseDown: withSelectionPrevention(
          props.onMouseDown,
        ),
        onClick: isBusyBlocked ? ButtonButtonPreventDefault : props.onClick,
        onKeyDown: handleKeyDown,
        onKeyUp: handleKeyUp,
        ...(href !== undefined ? linkProps : undefined),
      },
    }),
    buttonWithTooltip = hasTooltip ? (
      <DeferredTooltip
        side={tooltipSide}
        hoverable={false}
        content={tooltipTrigger || showsDisabledReason ? undefined : tooltipContent}
        shortcut={shortcut}
      >
        {renderedButton}
      </DeferredTooltip>
    ) : (
      renderedButton
    );
  return disabledReason === undefined || href !== undefined ? (
    buttonWithTooltip
  ) : (
    <DeferredDisabledReasonTooltip
      side={disabledReasonSide}
      reason={showsDisabledReason ? disabledReason : undefined}
    >
      {buttonWithTooltip}
    </DeferredDisabledReasonTooltip>
  );
});
Button.displayName = "Button";
/** 保留给调用方在各自初始化阶段调用。 */
function initializeButtonButton(): void {
  initializeClassNames();
  initializeLinkRouter();
  initializeCdsRoot();
  initializeDomSelectionPrevention();
  initializeRootFontScaleProbe();
  initializeIconSizeMetrics();
  initializeComponentsShortcut();
  initializeTooltipTrigger();
  initializeButtonContext();
  initializeButtonAnimationReact();
  initializeComponentsSpinner();
  initializeTooltipDeferredProvider();
}
/** 保留给调用方在各自初始化阶段调用；这里已无初始化工作。 */
function initializeFieldBoxClassNames(): void {}
export {
  Button,
  ButtonButtonCdsOutsetXConfig,
  ButtonButtonClassNames,
  fieldSurfaceClassName,
  fieldHoverShadowClassName,
  inlineInputClassName,
  ButtonButtonCss,
  fieldBoxClassName,
  fieldFocusWithinClassName,
  ButtonButtonPreventDefault,
  ButtonButtonStartEndBothConfig,
  ButtonButtonStartEndMiddleConfig,
  buttonContentClassNames,
  ButtonGroupOptionsContext,
  buttonIconOnlyVariants,
  buttonIconPadding,
  ButtonIconSizeContext,
  buttonSizeToIconSize,
  buttonStyleVariants,
  initializeButtonButton,
  initializeFieldBoxClassNames,
  isButtonActivationKey,
  isUnmodifiedButtonActivationKey,
  jsxButtonButton,
  MeCalcVarCdsHControl1em6px2VarCdsPadMdValue,
  reactButtonButton,
  useButtonGroupOptions,
  useButtonIconSize,
};
