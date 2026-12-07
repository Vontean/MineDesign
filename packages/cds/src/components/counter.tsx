import { uiMessage } from '@minedesign/contracts/ui-messages';
import { useUiLocale } from "../hooks/use-ui-locale";
import type { ControlSize, Density } from "../contracts/ui";
import type * as React from "react";
import * as reactComponentsCounter from "react";
import * as reactForCounter from "react";
import * as reactForAlert from "react";
import * as reactForLinkElement from "react";
import * as jsxComponentsCounter from "react/jsx-runtime";
import * as jsxForCounter from "react/jsx-runtime";
import * as jsxForLinkElement from "react/jsx-runtime";
import { Button, initializeButtonButton } from "../button/button";
import { ComponentsCollapsibleRootTriggerPanelConfig, initializeComponentsCollapsible } from "./collapsible";
import { Icon, initializeIconSizeMetrics, isIconName } from "./icon";
import { initializeLinkRouter, pickRouterOptions, routerOptionKeys, useLinkProps } from "../links";
import { initializeLabelsProviderContext, useLabel } from "../sheets/styles";
import { cn, initializeClassNames } from "../theme/class-names";
import { getControlSizeRank, getSizeAttribute, initializeCdsRoot, useDensity } from "../theme/root";
import { getResizeObserver, initializeTooltipTriggerPlaceholder } from "../tooltip/trigger";
import { Button as R_npm_Button_Dye } from "@base-ui/react";
import { useRender as npm_useRender_LL } from "@base-ui/react/use-render";

export type CounterVariant = "neutral" | "accent" | "success" | "warning" | "danger";
export type ComposerKeyline = "glyph" | "text";
type ElementProps = React.HTMLAttributes<HTMLElement> & Record<string, unknown>;

export interface AlertProps {
  variant?: CounterVariant;
  icon?: React.ReactNode | boolean;
  action?: React.ReactNode | boolean;
  actionAlign?: "first-line" | "center";
  details?: React.ReactNode | boolean;
  defaultDetailsOpen?: boolean;
  detailsOpen?: boolean;
  onDetailsOpenChange?: (open: boolean) => void;
  onDismiss?: () => void;
  dismissLabel?: string;
  role?: "status" | "alert" | "none";
  composerCalibration?: boolean | ComposerKeyline;
  className?: string;
  /** 覆盖警告图标名；默认使用 cds 的本地化取法。 */
  warningIconName?: string;
  "data-testid"?: string;
  children?: React.ReactNode;
}

export interface CounterProps extends React.HTMLAttributes<HTMLSpanElement> {
  value: number;
  max?: number;
  showZero?: boolean;
  dot?: boolean;
  variant?: CounterVariant;
  size?: ControlSize;
}

export interface LinkInput {
  href?: string;
  routerOptions?: Record<string, unknown>;
  target?: string;
  rel?: string;
  download?: string | boolean;
}

export interface LinkElementProps {
  stamp: Record<string, string | number | boolean | undefined>;
  forwardedRef?: React.Ref<HTMLElement>;
  linkInput: LinkInput;
  render?: React.ReactElement;
  body: React.ReactNode;
  className?: string;
  actionClassName?: string;
  actionDisabled?: boolean;
  rest: ElementProps;
}

export const ComponentsCounterForValue = Symbol.for("react.memo");
export const ComponentsCounterForwardRefSymbol = Symbol.for("react.forward_ref");
export const ComponentsCounterClassNames = "rounded-composer";
export const ComponentsCounterNeutralAccentSuccessConfig: Record<CounterVariant, string> = {
  neutral: "bg-neutral text-secondary",
  accent: "bg-fill-accent text-on-accent",
  success: "bg-green-500 text-gray-0",
  warning: "bg-fill-warning text-yellow-750",
  danger: "bg-fill-danger text-on-danger",
};
export const ComponentsCounterDotVariantClassNames: Record<CounterVariant, string> = {
  neutral: "bg-fill-control",
  accent: "bg-fill-accent",
  success: "bg-green-500",
  warning: "bg-fill-warning",
  danger: "bg-fill-danger",
};
export const ComponentsCounterGlyphTextConfig: Record<ComposerKeyline, string> = {
  glyph: "ml-[6px] compact:ml-[6px] comfortable:ml-[4px]",
  text: "ml-[4px] compact:ml-[4px] comfortable:ml-[2px]",
};
export const ComponentsCounterActionStartMarginClassNames: Record<ComposerKeyline, string> = {
  glyph: "-ml-[6px] compact:-ml-[6px] comfortable:-ml-[4px]",
  text: "-ml-[4px] compact:-ml-[4px] comfortable:-ml-[2px]",
};
export const ComponentsCounterGlyphValue = ComponentsCounterGlyphTextConfig.glyph;
export const ComponentsCounterDismissMarginClassNames: Record<ComposerKeyline, string> = {
  glyph: "-mr-[4px]",
  text: "-mr-[2px] compact:-mr-[2px] comfortable:-mr-[4px]",
};
export const ComponentsCounterDismissGlyphMarginClassName = ComponentsCounterDismissMarginClassNames.glyph;
export const ComponentsCounterActionEndMarginClassNames: Record<ComposerKeyline, string> = {
  glyph:
    "me-[calc(8px-var(--cds-pad-md))] compact:me-[calc(8px-var(--cds-pad-md))] comfortable:me-[calc(4px-var(--cds-pad-md))]",
  text: "me-[calc(6px-var(--cds-pad-md))] compact:me-[calc(6px-var(--cds-pad-md))] comfortable:me-[calc(5px-var(--cds-pad-md))]",
};
export const ComponentsCounterActionEndGlyphMarginClassName = ComponentsCounterActionEndMarginClassNames.glyph;
export const ComponentsCounterComfortableCompactConfig: Record<Density, ControlSize> = {
  comfortable: "sm",
  compact: "base",
};
export const ComponentsCounterConstant = 64;
export const ComponentsCounterNeutralWarningDangerConfig: Record<"neutral" | "warning" | "danger", string> = {
  neutral:
    "bg-surface-1 text-primary shadow-card-ring [--cds-prose-code-color:var(--cds-text-danger)] [--cds-prose-marker-color:var(--cds-text-secondary)]",
  warning:
    "bg-warning text-warning shadow-ring-warning [--cds-prose-code-color:currentColor] [--cds-prose-marker-color:currentColor]",
  danger:
    "bg-danger text-danger shadow-ring-danger [--cds-prose-code-color:currentColor] [--cds-prose-marker-color:currentColor]",
};
export const ComponentsCounterIconClassNames: Record<"neutral" | "warning" | "danger", string> = {
  neutral: "text-secondary",
  warning: "",
  danger: "",
};
export const ComponentsCounterIconNames: Record<"neutral" | "warning" | "danger", string> = {
  neutral: "Info",
  get warning() { return uiMessage("canvas.counter.warning"); },
  get danger() { return uiMessage("canvas.counter.warning"); },
};
export const ComponentsCounterHrefRouterOptionsTargetValues = [
  "href",
  "routerOptions",
  "target",
  "rel",
  "download",
];

export function isPictogramElement(element: React.ReactNode): boolean {
  return !(0, reactComponentsCounter.isValidElement)(element) ||
    typeof element.type == "string"
    ? false
    : isCdsPictogram(element.type);
}

export function isCdsPictogram(component: unknown): boolean {
  let current: unknown = component;
  for (
    let index = 0;
    index < 4 && current !== null && current !== undefined;
    index++
  ) {
    let wrapper = current as {
      isCdsPictogram?: boolean;
      $$typeof?: symbol;
      type?: unknown;
      render?: unknown;
    };
    if (wrapper.isCdsPictogram === true) return true;
    if (wrapper.$$typeof === ComponentsCounterForValue) current = wrapper.type;
    else if (wrapper.$$typeof === ComponentsCounterForwardRefSymbol)
      current = wrapper.render;
    else return false;
  }
  return false;
}

export function Alert({
  variant,
  icon,
  action,
  actionAlign = "first-line",
  details,
  defaultDetailsOpen = false,
  detailsOpen,
  onDetailsOpenChange,
  onDismiss,
  dismissLabel,
  role,
  composerCalibration,
  className,
  warningIconName,
  "data-testid": dataTestid,
  children,
}: AlertProps): React.ReactElement {
  useUiLocale();
  let defaultDismissLabel = useLabel("dismiss", "Dismiss"),
    resolvedDismissLabel = dismissLabel ?? defaultDismissLabel,
    density: Density = useDensity(),
    state = {
      "data-step": getControlSizeRank(
        density,
        ComponentsCounterComfortableCompactConfig[density],
      ),
    },
    resolvedVariant: CounterVariant = variant ?? "neutral",
    composerKeyline: ComposerKeyline | undefined =
      composerCalibration === true
        ? "glyph"
        : composerCalibration === false
          ? undefined
          : composerCalibration,
    hasComposerKeyline = composerKeyline !== undefined,
    hasCustomIcon = icon != null && typeof icon != "boolean",
    isPictogramIcon = isPictogramElement(icon),
    hasDetails = details != null && typeof details != "boolean",
    resolvedRole = role ?? (hasDetails ? "none" : "status"),
    [uncontrolledDetailsOpen, setUncontrolledDetailsOpen] = (0, reactForAlert.useState)(
      defaultDetailsOpen,
    ),
    [isActionWrapped, setIsActionWrapped] = (0, reactForAlert.useState)(
      false,
    ),
    bannerRef = (0, reactForAlert.useRef)<HTMLDivElement | null>(null),
    contentRef = (0, reactForAlert.useRef)<HTMLDivElement | null>(null),
    actionRef = (0, reactForAlert.useRef)<HTMLSpanElement | null>(null),
    stackedWidthRef = (0, reactForAlert.useRef)(0),
    hasAction = action != null && typeof action != "boolean",
    isActionCentered =
      !hasDetails && (isPictogramIcon || (actionAlign === "center" && !hasComposerKeyline)),
    canWrapAction = !hasDetails && !isActionCentered && hasAction,
    isWrappedLayout = canWrapAction && isActionWrapped,
    isStackedLayout = hasComposerKeyline && isWrappedLayout;
  (0, reactForAlert.useLayoutEffect)((): (() => void) | undefined => {
    (!hasComposerKeyline || !canWrapAction) && (stackedWidthRef.current = 0);
    if (!canWrapAction) return;
    let bannerNode = bannerRef.current,
      ResizeObserverClass = getResizeObserver(bannerNode);
    if (bannerNode === null || ResizeObserverClass === undefined) return;
    let measureLayout = (): void => {
      if (isStackedLayout) {
        bannerNode.offsetWidth > stackedWidthRef.current + ComponentsCounterConstant &&
          setIsActionWrapped(false);
        return;
      }
      let contentNode = contentRef.current,
        actionNode = actionRef.current;
      if (contentNode === null || actionNode === null) return;
      let lineHeight = Number.parseFloat(
        getComputedStyle(contentNode).lineHeight,
      );
      if (!Number.isFinite(lineHeight) || lineHeight <= 0) return;
      let isActionBelowFirstLine =
        actionNode.getBoundingClientRect().top -
          contentNode.getBoundingClientRect().top >
        lineHeight / 2;
      isActionBelowFirstLine && hasComposerKeyline && (stackedWidthRef.current = bannerNode.offsetWidth);
      setIsActionWrapped(isActionBelowFirstLine);
    };
    measureLayout();
    let observer = new ResizeObserverClass(measureLayout);
    observer.observe(bannerNode);
    return (): void => observer.disconnect();
  }, [canWrapAction, hasComposerKeyline, isStackedLayout]);
  let isDetailsOpen = detailsOpen ?? uncontrolledDetailsOpen,
    handleDetailsOpenChange = (nextOpen: boolean): void => {
      setUncontrolledDetailsOpen(nextOpen);
      onDetailsOpenChange?.(nextOpen);
    },
    isIconOnFirstLine = hasDetails || !isPictogramIcon,
    actionSlot = action ? (
      <span
        ref={actionRef}
        {...state}
        className={cn(
          "flex shrink-0 items-center gap-xs",
          !isWrappedLayout && "h-[1lh]",
          isStackedLayout && "basis-full",
          !isWrappedLayout && "-ms-[2px]",
          isStackedLayout && composerKeyline && ComponentsCounterActionStartMarginClassNames[composerKeyline],
          composerKeyline !== undefined &&
            !onDismiss &&
            ComponentsCounterActionEndMarginClassNames[composerKeyline],
          !hasComposerKeyline && !onDismiss && "-me-[calc(var(--cds-pad-md)-2px)]",
        )}
      >
        {action}
      </span>
    ) : null;
  return (
    <div
      data-cds={"Banner"}
      data-icon-layout={isIconOnFirstLine ? "first-line" : "centered"}
      data-cta-layout={isStackedLayout ? "stacked" : isWrappedLayout ? "wrapped" : "inline"}
      data-action-align={isActionCentered ? "center" : "first-line"}
      data-composer-keyline={composerKeyline}
      data-testid={dataTestid}
      role={resolvedRole === "none" ? undefined : resolvedRole}
      ref={bannerRef}
      className={cn(
        "flex",
        isIconOnFirstLine ? "items-start" : "items-center",
        "gap-xs py-md font-sans text-body font-normal",
        hasComposerKeyline ? "px-md" : "px-lg",
        isWrappedLayout && !isStackedLayout && "pb-lg",
        hasComposerKeyline ? ComponentsCounterClassNames : "rounded-card",
        ComponentsCounterNeutralWarningDangerConfig[resolvedVariant as "neutral" | "warning" | "danger"],
        className,
      )}
    >
      {icon !== null && !isStackedLayout && (<span
          className={cn(
            isIconOnFirstLine ? "flex min-h-[1lh] shrink-0 items-center" : "shrink-0",
            ComponentsCounterIconClassNames[resolvedVariant as "neutral" | "warning" | "danger"],
            hasComposerKeyline && "ms-[4px] -me-[4px]",
          )}
        >
          {hasCustomIcon ? (icon as React.ReactNode) : (<Icon
              name={resolvedVariant === "warning" && warningIconName !== undefined ? warningIconName : ComponentsCounterIconNames[resolvedVariant as "neutral" | "warning" | "danger"]}
              size={"auto"}
            />)}
        </span>)}
      {hasDetails ? (<div
          className={cn(
            "flex min-w-0 flex-1 flex-col",
            composerKeyline && ComponentsCounterGlyphTextConfig[composerKeyline],
          )}
        >
          <ComponentsCollapsibleRootTriggerPanelConfig.Root
            className={"contents"}
            open={isDetailsOpen}
            onOpenChange={handleDetailsOpenChange}
          >
            <div
              className={
                "flex min-w-0 flex-wrap items-start gap-y-sm gap-x-md"
              }
            >
              <ComponentsCollapsibleRootTriggerPanelConfig.Trigger
                render={
                  <button
                    type={"button"}
                    className={
                      "cds-reset flex min-w-0 grow select-none items-center gap-x-[2px] border-0 text-start outline-none focus-visible:shadow-focus focus-visible:outline-hidden rounded transition-shadow duration-fast"
                    }
                  >
                    <div className={"min-w-0"}>{children}</div>
                    <Icon
                      name={"CaretDown"}
                      size={"sm"}
                      className={`shrink-0 text-secondary transition-transform ${isDetailsOpen ? "rotate-0" : "-rotate-90"}`}
                    />
                  </button>
                }
              />
              {actionSlot}
            </div>
            <ComponentsCollapsibleRootTriggerPanelConfig.Panel
              className={"w-full text-secondary"}
            >
              <div className={"pt-[var(--cds-gap-sm)]"}>{details}</div>
            </ComponentsCollapsibleRootTriggerPanelConfig.Panel>
          </ComponentsCollapsibleRootTriggerPanelConfig.Root>
        </div>) : (<div
          className={cn(
            "flex min-w-0 flex-wrap",
            isActionCentered ? "items-center" : "items-start",
            "gap-y-sm gap-x-md flex-1",
            isStackedLayout && "gap-y-xs",
            composerKeyline && ComponentsCounterGlyphTextConfig[composerKeyline],
          )}
        >
          <div
            ref={contentRef}
            className={
              isActionCentered
                ? "min-w-[min(20ch,100%)] flex-1"
                : "max-w-full min-w-0 flex-auto"
            }
          >
            {children}
          </div>
          {actionSlot}
        </div>)}
      {onDismiss && (<span
          {...state}
          className={`${composerKeyline !== undefined ? ComponentsCounterDismissMarginClassNames[composerKeyline] : "-me-[calc(var(--cds-pad-md)-2px)]"} flex h-[1lh] shrink-0 items-center`}
        >
          <Button
            variant={"ghost"}
            iconOnly={true}
            icon={"X"}
            aria-label={resolvedDismissLabel}
            tooltip={false}
            onClick={onDismiss}
          />
        </span>)}
    </div>
  );
}

export function omitProperties(
  source: ElementProps,
  omittedKeys: readonly string[],
): ElementProps {
  let state: ElementProps = {};
  for (let key of Object.keys(source))
    omittedKeys.includes(key) || (state[key] = source[key]);
  return state;
}

export function LinkElement({
  stamp,
  forwardedRef,
  linkInput,
  render,
  body,
  className,
  actionClassName,
  actionDisabled,
  rest,
}: LinkElementProps): React.ReactElement | null {
  useUiLocale();
  let isRenderElement = (0, reactForLinkElement.isValidElement)(render),
    routerLinkProps = useLinkProps({
      ...linkInput,
      ...pickRouterOptions(rest),
      href: isRenderElement ? undefined : linkInput.href,
    }),
    elementProps = omitProperties(rest, [
      ...ComponentsCounterHrefRouterOptionsTargetValues,
      "disabled",
    ]),
    renderedElement = npm_useRender_LL({
      enabled: isRenderElement,
      render: render,
      ref: forwardedRef,
      props: {
        ...elementProps,
        ...stamp,
        className: className,
        children: body,
      },
    }) as React.ReactElement | null;
  if (isRenderElement) return renderedElement;
  if (linkInput.href !== undefined) {
    let anchorProps = omitProperties(rest, [
      ...ComponentsCounterHrefRouterOptionsTargetValues,
      ...routerOptionKeys,
    ]);
    return (
      <a
        ref={forwardedRef as React.Ref<HTMLAnchorElement>}
        {...stamp}
        {...anchorProps}
        {...routerLinkProps}
        className={className}
      >
        {body}
      </a>
    );
  }
  let buttonProps = omitProperties(rest, ["href", "disabled"]);
  return (
    <R_npm_Button_Dye
      render={<span {...stamp} />}
      nativeButton={false}
      {...(actionDisabled !== undefined
        ? {
            disabled: actionDisabled,
          }
        : {})}
      ref={forwardedRef}
      {...buttonProps}
      className={actionClassName}
    >
      {body}
    </R_npm_Button_Dye>
  );
}

export function TextLinkIcon(icon?: React.ReactNode): React.ReactElement {
  useUiLocale();
  return isIconName(icon) ? (
    <Icon
      name={icon}
      size={"sm"}
      className={"self-center"}
      style={{
        fontSize: "1lh",
      }}
    />
  ) : (
    <span className={"self-center"}>{icon}</span>
  );
}

export const Counter = reactForCounter.forwardRef<HTMLSpanElement, CounterProps>(
  (
    {
      value: count,
      max = 99,
      showZero = false,
      dot: isDot = false,
      variant = "danger",
      size,
      className,
      ...props
    },
    forwardedRef,
  ): React.ReactElement | null => {
    if (isDot)
      return (
        <span
          ref={forwardedRef}
          data-cds={"Counter"}
          aria-hidden={"true"}
          {...props}
          className={cn(
            "inline-block size-2 shrink-0 rounded-full align-middle",
            ComponentsCounterDotVariantClassNames[variant],
            className,
          )}
        />
      );
    if (!Number.isFinite(count)) return null;
    let clampedCount = Math.max(0, Math.floor(count));
    if (clampedCount === 0 && !showZero) return null;
    let label = clampedCount > max ? `${max}+` : `${clampedCount}`;
    return (
      <span
        ref={forwardedRef}
        data-cds={"Counter"}
        {...getSizeAttribute(size)}
        {...props}
        className={cn(
          "inline-flex shrink-0 items-center justify-center align-middle",
          "h-control-nested min-w-[var(--cds-h-control-nested)] rounded-full",
          label.length === 1
            ? "px-0"
            : "px-[calc(var(--cds-h-control-nested)*0.3)]",
          "font-sans text-caption font-medium proportional-nums",
          ComponentsCounterNeutralAccentSuccessConfig[variant],
          className,
        )}
      >
        {label}
      </span>
    );
  },
);
Counter.displayName = "Counter";

/** Counter 的常量与组件已提升为模块声明，保留空初始化供旧调用方使用。 */
export function initializeComponentsCounter(): void {}
export function initializeCounterRadiusClassName(): void {}
export function initializeCounter(): void {
  initializeClassNames();
  initializeCdsRoot();
}
export function initializeCounterMarginClassNames(): void {}
export function initializeAlert(): void {
  initializeClassNames();
  initializeLabelsProviderContext();
  initializeCdsRoot();
  initializeIconSizeMetrics();
  initializeTooltipTriggerPlaceholder();
  initializeComponentsCollapsible();
  initializeButtonButton();
  initializeComponentsCounter();
  initializeCounterRadiusClassName();
  initializeCounterMarginClassNames();
}
export function initializeLinkElement(): void {
  initializeLinkRouter();
}

export { reactComponentsCounter, reactForCounter, reactForAlert, reactForLinkElement, jsxComponentsCounter, jsxForCounter, jsxForLinkElement };

/** 保留启动调用，维持依赖模块初始化在原有顺序发生。 */
