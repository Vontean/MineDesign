import { uiMessage } from '@minedesign/contracts/ui-messages';
import { useUiLocale } from '../../ui-locale.ts';
import type { ControlSize, DesignStyle, MenuEntry, MenuItems, MenuItemsContent, TooltipProps } from "@minedesign/cds/contracts/ui";
import * as React from "react";
import * as jsxButtonGroup from "react/jsx-runtime";
import * as jsxForSplitButton from "react/jsx-runtime";
import * as jsxForButtonGroup from "react/jsx-runtime";
import { Button, Button as Button_r, ButtonGroupOptionsContext, buttonIconPadding, initializeButtonButton, useButtonIconSize } from "./button";
import { Icon, initializeIconSizeMetrics } from "../components/icon";
import { initializeXmlNamespaceUris, isHtmlElement, isSvgElement } from "../dom/ref-composition";
import { initializeHooksLayoutEffect, useIsomorphicLayoutEffect } from "../hooks/layout-effect";
import { initializeMenuComponents, menuCaretSize, MenuMenuAssignValue } from "../menu/menu";
import { initializeLabelsProviderContext, useLabel } from "../sheets/styles";
import { cn, initializeClassNames } from "../theme/class-names";
import { getSizeAttribute, initializeCdsRoot, useDensity } from "../theme/root";
import { initializeTooltipTooltip, TooltipGroup } from "../tooltip/tooltip";
import { getResizeObserver, initializeTooltipTriggerPlaceholder } from "../tooltip/trigger";
import { initializeNpm_clsx_xh, npm_clsx_Ea } from "../../dependencies";

type ButtonVariant = "primary" | "secondary" | "ghost" | "danger" | "brand";
type GroupOption = NonNullable<React.ContextType<typeof ButtonGroupOptionsContext>>;
interface ButtonGroupLayoutProps extends Omit<React.ComponentPropsWithoutRef<"div">, "children"> {
  variant?: "spaced" | "joined";
  orientation?: "horizontal" | "vertical";
  size?: ControlSize;
  buttonVariant?: ButtonVariant;
  className?: string;
  children?: React.ReactNode;
}
interface SplitButtonProps {
  variant?: ButtonVariant;
  size?: ControlSize;
  label?: React.ReactNode;
  icon?: React.ReactNode;
  shortcut?: string | readonly string[];
  tooltip?: React.ReactNode | false;
  tooltipSide?: TooltipProps["side"];
  "aria-label"?: string;
  "aria-expanded"?: boolean;
  "aria-haspopup"?: React.AriaAttributes["aria-haspopup"];
  "aria-controls"?: string;
  "aria-keyshortcuts"?: string;
  onPrimaryClick?: React.MouseEventHandler<HTMLButtonElement>;
  onPrimaryPointerDown?: React.PointerEventHandler<HTMLButtonElement>;
  onPrimaryMouseDown?: React.MouseEventHandler<HTMLButtonElement>;
  pressed?: boolean;
  menuLabel?: string;
  items: MenuItemsContent;
  disabled?: boolean;
  busy?: boolean;
  status?: React.ReactNode;
  caretSize?: "sm" | "md";
  side?: import("@base-ui/react/menu").Menu.Positioner.Props["side"];
  align?: import("@base-ui/react/menu").Menu.Positioner.Props["align"];
  collisionPadding?: import("@base-ui/react/menu").Menu.Positioner.Props["collisionPadding"];
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  className?: string;
}
interface ParsedButtonProps {
  href?: string;
  icon?: React.ReactNode;
  iconOnly?: boolean;
  "aria-label"?: string;
  children?: React.ReactNode;
  onClick?: React.MouseEventHandler<HTMLButtonElement>;
  type?: string;
  render?: unknown;
  pressed?: boolean;
  disabled?: boolean;
  variant?: ButtonVariant;
  shortcut?: string | readonly string[];
  items?: MenuItemsContent;
  trigger?: "label" | "icon";
  label?: React.ReactNode;
}
interface ParsedPrimaryButton {
  label: React.ReactNode;
  icon?: string;
  iconOnly: boolean;
  onClick: React.MouseEventHandler<HTMLButtonElement>;
  pressed?: boolean;
  disabled?: boolean;
  variant?: ButtonVariant;
}
interface ParsedButtonGroup {
  primary: ParsedPrimaryButton;
  overflow: MenuItems;
}
type ParsedButtonGroupChildren = ParsedButtonGroup | "unrecognised" | null;
const reactButtonGroup = React;
const reactForSplitButton = React;
const reactForButtonGroup = React;
const ButtonGroupClassNames: string =
  "after:pointer-events-none after:absolute after:inset-0 after:rounded-[inherit] after:[box-shadow:inset_0_0_0_1px_var(--cds-fill-secondary-ring)]";
const ButtonGroupSecondaryPrimaryDangerConfig: Partial<Record<
  ButtonVariant,
  { seam: string; line: string }
>> = {
  secondary: {
    seam: "bg-fill-secondary",
    line: "bg-border",
  },
  primary: {
    seam: "bg-fill-primary",
    line: "bg-[var(--cds-on-primary)] opacity-25",
  },
  danger: {
    seam: "bg-fill-danger",
    line: "bg-[var(--cds-on-danger)] opacity-25",
  },
  brand: {
    seam: "bg-fill-brand",
    line: "bg-[var(--cds-on-brand)] opacity-25",
  },
};
const buttonGroupJoinClasses: string =
  "[[data-cds-segment]:hover+&>[data-cds-seam-line]]:opacity-0 [&:has(+[data-cds-segment]:hover)>[data-cds-seam-line]]:opacity-0 [[data-cds-segment]:has([aria-haspopup][aria-expanded=true])+&>[data-cds-seam-line]]:opacity-0 [&:has(+[data-cds-segment]_[aria-haspopup][aria-expanded=true])>[data-cds-seam-line]]:opacity-0 [[data-cds-segment]:has([aria-pressed=true])+&>[data-cds-seam-line]]:opacity-0 [&:has(+[data-cds-segment]_[aria-pressed=true])>[data-cds-seam-line]]:opacity-0";
const ButtonGroupLabel: string =
  "[[data-cds-segment]:has(:disabled:not([aria-busy]))+&:has(+[data-cds-segment]_:disabled:not([aria-busy]))]:opacity-disabled";
const ButtonGroupAspectRatioPaddingInlineMinWidthConfig: DesignStyle = {
  get aspectRatio() { return uiMessage("canvas.group.auto"); },
  paddingInline: 4,
  minWidth: 0,
};
const ButtonGroupWidthConfig: DesignStyle = {
  ...ButtonGroupAspectRatioPaddingInlineMinWidthConfig,
  width: "auto",
};
const ButtonGroupPaddingInlineEndConfig: DesignStyle = {
  paddingInlineEnd: 5,
};
const splitLabelShrinkClassName: string = "min-w-0 shrink";
const splitStatusPaddingStyle: DesignStyle = {
  paddingInlineEnd: 4,
};
const ButtonGroupPrimarySecondaryGhostConfig: Record<ButtonVariant, string> = {
  primary: "peer-hover/slot:bg-fill-primary-hover",
  secondary: "peer-hover/slot:bg-fill-secondary-hover",
  ghost: "peer-hover/slot:bg-fill-ghost-hover",
  danger: "peer-hover/slot:bg-fill-danger-hover",
  brand: "peer-hover/slot:bg-fill-brand-hover",
};
const splitStatusTransitionClassName: string = "transition-colors duration-fast ease-out";
const PeerDisabledNotAriaBusySlotOpacityDisabledValue: string =
  "peer-[:disabled:not([aria-busy])]/slot:opacity-disabled";
const ButtonGroupPaddingInlineStartConfig: DesignStyle = {
  ...ButtonGroupWidthConfig,
  paddingInlineStart: 0,
};
const splitSeparatorHitAreaClassName: string =
  "after:absolute after:inset-y-0 after:start-0 after:-end-2 after:content-['']";
const splitCaretGhostHitAreaClassName: string =
  "pointer-events-none after:pointer-events-auto after:start-[calc(var(--cds-split-caret-tuck)-1px)] after:-end-[calc(3px+var(--cds-split-caret-tuck))]";
const GroupDataPopupOpenSplitPointerEventsNoneValue: string =
  "group-data-[popup-open]/split:pointer-events-none";
const squareEndRadiusClassName: string = "rounded-e-none";
const roundedEndClassName: string = "rounded-e";
const ButtonGroupJoinValue: string = [
  "shadow-[inset_0_0_0_1px_var(--cds-split-ring,transparent)] transition-[box-shadow] duration-fast ease-out",
  "[&:not([data-disabled])]:hover:[--cds-split-ring:var(--cds-border)]",
  "data-[popup-open]:[--cds-split-ring:var(--cds-border)]",
  "[&:not([data-disabled])]:has-[[aria-pressed=true]]:[--cds-split-ring:var(--cds-border)]",
  "[&_[data-cds-part=paint]]:p-(--cds-split-inset) [&_[data-cds-part=paint]]:bg-clip-content",
].join(" ");
const splitJoinedSegmentPaddingClassName: string =
  "[&>[data-cds-segment]:first-child_[data-cds-part=paint]]:pe-0 [&>[data-cds-segment]:last-child_[data-cds-part=paint]]:ps-0";
const ButtonGroupObservedElements: WeakSet<Document> = new WeakSet();
function ButtonGroupDivider({ variant }: { variant: ButtonVariant }): React.ReactElement {
  useUiLocale();
  let seamStyle = ButtonGroupSecondaryPrimaryDangerConfig[variant];
  if (!seamStyle)
    return (
      <span aria-hidden={true} className={"w-px shrink-0 self-stretch"} />
    );
  let seamOpacityClassName = variant === "secondary" ? "" : ButtonGroupLabel;
  return (
    <span
      aria-hidden={true}
      className={`relative w-px shrink-0 self-stretch ${seamStyle.seam} ${buttonGroupJoinClasses} ${seamOpacityClassName}`}
    >
      <span
        data-cds-seam-line={""}
        className={`absolute inset-x-0 inset-y-[4px] ${seamStyle.line}`}
      />
    </span>
  );
}
function ButtonGroupLayout({
  "aria-label": ariaLabel,
  variant = "spaced",
  orientation = "horizontal",
  size,
  buttonVariant = "secondary",
  className,
  children,
  ...props
}: ButtonGroupLayoutProps): React.ReactElement {
  useUiLocale();
  let isJoined: boolean = variant === "joined",
    childArray = React.Children.toArray(children),
    lastChildIndex = childArray.length - 1,
    hasJoinedSeams: boolean = isJoined && lastChildIndex > 0,
    optionsByPosition: Record<
      "start" | "middle" | "end",
      {
        size?: ControlSize;
        buttonVariant?: ButtonVariant;
        enforceVariant?: boolean;
        joined?: "start" | "middle" | "end";
      }
    > = React.useMemo((): Record<
      "start" | "middle" | "end",
      {
        size?: ControlSize;
        buttonVariant?: ButtonVariant;
        enforceVariant?: boolean;
        joined?: "start" | "middle" | "end";
      }
    > => {
      let state = {
        size: size,
        buttonVariant: buttonVariant,
        enforceVariant: isJoined,
      };
      return {
        start: {
          ...state,
          joined: hasJoinedSeams ? "start" : undefined,
        },
        middle: {
          ...state,
          joined: hasJoinedSeams ? "middle" : undefined,
        },
        end: {
          ...state,
          joined: hasJoinedSeams ? "end" : undefined,
        },
      };
    }, [size, buttonVariant, isJoined, hasJoinedSeams]);
  return (
    <div
      data-cds={"ButtonGroup"}
      {...props}
      role={"group"}
      aria-label={ariaLabel}
      {...getSizeAttribute(size)}
      className={cn(
        "relative inline-flex w-fit shrink-0",
        orientation === "vertical"
          ? "flex-col items-stretch"
          : "items-stretch",
        hasJoinedSeams
          ? `rounded ${buttonVariant === "secondary" ? `shadow-field-drop ${ButtonGroupClassNames}` : ""}`
          : isJoined
            ? ""
            : "gap-xs",
        className,
      )}
    >
      <TooltipGroup>
        {childArray.map((childElement, childIndex) => {
          let segmentPosition: "start" | "middle" | "end" =
            childIndex === 0 ? "start" : childIndex === lastChildIndex ? "end" : "middle";
          return (() => {
            const _Component = React.Fragment;
            const _props = {
              children: [
                hasJoinedSeams && childIndex > 0 && (
                  <ButtonGroupDivider variant={buttonVariant} />
                ),
                <ButtonGroupOptionsContext.Provider
                  value={optionsByPosition[segmentPosition] as unknown as GroupOption}
                >
                  <div data-cds-segment={""} className={"contents"}>
                    {childElement}
                  </div>
                </ButtonGroupOptionsContext.Provider>,
              ],
            } as const;
            const _key = React.isValidElement(childElement)
              ? childElement.key
              : childIndex;
            return <_Component key={_key} {..._props} />;
          })();
        })}
      </TooltipGroup>
    </div>
  );
}
function SplitButton({
  variant = "secondary",
  size,
  label,
  icon,
  shortcut,
  tooltip = false,
  tooltipSide,
  "aria-label": ariaLabel,
  "aria-expanded": ariaExpanded,
  "aria-haspopup": ariaHaspopup,
  "aria-controls": ariaControls,
  "aria-keyshortcuts": ariaKeyshortcuts,
  onPrimaryClick: onPrimaryClick,
  onPrimaryPointerDown: onPrimaryPointerDown,
  onPrimaryMouseDown: onPrimaryMouseDown,
  pressed,
  menuLabel,
  items,
  disabled: isDisabled,
  busy,
  status,
  caretSize,
  side,
  align = "end",
  collisionPadding,
  open,
  onOpenChange,
  className,
}: SplitButtonProps): React.ReactElement {
  useUiLocale();
  let defaultMenuLabel = useLabel("moreOptions", "More options"),
    resolvedMenuLabel = menuLabel ?? defaultMenuLabel,
    density = useDensity(),
    resolvedCaretSize = caretSize ?? menuCaretSize(density, size),
    isCaretMuted: boolean =
      !isDisabled && (variant === "secondary" || variant === "ghost"),
    [internalOpen, setInternalOpen] = React.useState(false),
    isOpen: boolean = open ?? internalOpen,
    handleOpenChange = (nextOpen: boolean): void => {
      setInternalOpen(nextOpen);
      onOpenChange?.(nextOpen);
    },
    hasStatus: boolean = status != null && status !== false,
    isGhostWithLabel: boolean = variant === "ghost" && label !== undefined && !hasStatus,
    isGhostIconOnly: boolean = variant === "ghost" && label === undefined && !hasStatus,
    isGhostWithStatus: boolean = variant === "ghost" && hasStatus,
    isGhostCompact: boolean = isGhostWithLabel || isGhostIconOnly,
    iconPadding = buttonIconPadding(
      useButtonIconSize(size),
    ),
    caretButtonStyle: DesignStyle | undefined =
      variant !== "ghost"
        ? ButtonGroupAspectRatioPaddingInlineMinWidthConfig
        : isGhostWithLabel
          ? ButtonGroupPaddingInlineStartConfig
          : isGhostIconOnly
            ? {
                ...ButtonGroupWidthConfig,
                "--cds-split-caret-tuck": iconPadding,
                marginInlineStart: `calc(-1 * ${iconPadding})`,
              }
            : ButtonGroupWidthConfig,
    primarySegment = (
      <div className={"contents"}>
        {label === undefined ? (<Button
            busy={busy}
            disabled={isDisabled}
            pressed={pressed}
            onClick={onPrimaryClick}
            onPointerDown={onPrimaryPointerDown}
            onMouseDown={onPrimaryMouseDown}
            icon={icon}
            iconOnly={true}
            aria-label={ariaLabel ?? ("")}
            aria-expanded={ariaExpanded}
            aria-haspopup={ariaHaspopup}
            aria-controls={ariaControls}
            {...(ariaKeyshortcuts !== undefined
              ? {
                  "aria-keyshortcuts": ariaKeyshortcuts,
                }
              : undefined)}
            tooltip={tooltip}
            tooltipSide={tooltipSide}
            className={npm_clsx_Ea(
              hasStatus && "peer/slot",
              isGhostWithStatus && squareEndRadiusClassName,
              isGhostIconOnly && GroupDataPopupOpenSplitPointerEventsNoneValue,
            )}
          />) : (<Button
            busy={busy}
            disabled={isDisabled}
            pressed={pressed}
            onClick={onPrimaryClick}
            onPointerDown={onPrimaryPointerDown}
            onMouseDown={onPrimaryMouseDown}
            aria-expanded={ariaExpanded}
            aria-haspopup={ariaHaspopup}
            aria-controls={ariaControls}
            {...(ariaKeyshortcuts !== undefined
              ? {
                  "aria-keyshortcuts": ariaKeyshortcuts,
                }
              : undefined)}
            icon={icon}
            shortcut={shortcut}
            className={npm_clsx_Ea(
              splitLabelShrinkClassName,
              hasStatus && "peer/slot",
              isGhostWithStatus && squareEndRadiusClassName,
            )}
            style={
              isGhostWithLabel
                ? ButtonGroupPaddingInlineEndConfig
                : hasStatus
                  ? splitStatusPaddingStyle
                  : undefined
            }
          >
            {label}
          </Button>)}
        {hasStatus && (<span
            className={cn(
              "flex shrink-0 items-center self-stretch pe-md",
              isGhostWithStatus && roundedEndClassName,
              ButtonGroupSecondaryPrimaryDangerConfig[variant]?.seam,
              ButtonGroupPrimarySecondaryGhostConfig[variant],
              splitStatusTransitionClassName,
              PeerDisabledNotAriaBusySlotOpacityDisabledValue,
            )}
          >
            {status}
          </span>)}
      </div>
    );
  return (
    <ButtonGroupLayout
      data-cds={"SplitDropdownButton"}
      aria-label={typeof label == "string" ? (label) : (ariaLabel ?? (resolvedMenuLabel))}
      variant={"joined"}
      buttonVariant={variant}
      size={size}
      className={cn(
        "group/split",
        isGhostCompact && ButtonGroupJoinValue,
        isGhostWithLabel && splitJoinedSegmentPaddingClassName,
        className,
      )}
      data-popup-open={isOpen ? "" : undefined}
      data-disabled={isDisabled || undefined}
      style={
        isGhostCompact
          ? {
              "--cds-split-inset": `min(calc(${iconPadding} / 2), calc(0.1875rem * var(--cds-rem-scale, 1)))`,
            } as DesignStyle
          : undefined
      }
    >
      {primarySegment}
      <MenuMenuAssignValue
        iconOnly={true}
        icon={
          <Icon
            name={"CaretDown"}
            size={resolvedCaretSize}
            className={isCaretMuted ? "text-muted" : undefined}
          />
        }
        aria-label={resolvedMenuLabel}
        tooltip={false}
        disabled={isDisabled}
        className={
          variant === "ghost"
            ? cn(
                splitSeparatorHitAreaClassName,
                isGhostIconOnly && splitCaretGhostHitAreaClassName,
              )
            : undefined
        }
        items={items}
        side={side}
        align={align}
        collisionPadding={collisionPadding}
        open={open}
        onOpenChange={handleOpenChange}
        style={caretButtonStyle}
      />
    </ButtonGroupLayout>
  );
}
function isSingleRowFlex(element: Element): boolean {
  let computedStyle = getComputedStyle(element);
  return (
    computedStyle.display.endsWith("flex") &&
    !computedStyle.flexDirection.startsWith("column") &&
    !computedStyle.flexWrap.startsWith("wrap")
  );
}
function elementInnerWidth(element: Element): number {
  let computedStyle = getComputedStyle(element);
  return (
    element.getBoundingClientRect().width -
    (Number.parseFloat(computedStyle.paddingLeft) || 0) -
    (Number.parseFloat(computedStyle.paddingRight) || 0) -
    (Number.parseFloat(computedStyle.borderLeftWidth) || 0) -
    (Number.parseFloat(computedStyle.borderRightWidth) || 0)
  );
}
function flexRowWidth(
  container: Element,
  excludedElement: Element,
  firstChildWidth: number,
): number {
  return (
    firstChildWidth +
    flexSiblingWidth(
      container,
      excludedElement,
      Number.parseFloat(getComputedStyle(container).columnGap) || 0,
    )
  );
}
function flexSiblingWidth(
  container: Element,
  excludedElement: Element,
  gap: number,
): number {
  let index = 0;
  for (let child of Array.from(container.children)) {
    if (child === excludedElement || !isHtmlElement(child)) continue;
    let childStyle = getComputedStyle(child);
    if (
      childStyle.position === "absolute" ||
      childStyle.position === "fixed" ||
      childStyle.display === "none"
    )
      continue;
    if (childStyle.display === "contents") {
      index += flexSiblingWidth(child, excludedElement, gap);
      continue;
    }
    if (childStyle.flexShrink === "0" && childStyle.flexGrow === "0") {
      index += child.getBoundingClientRect().width + gap;
      continue;
    }
    let flexBasisWidth = parsePixelLength(childStyle.flexBasis),
      attribute = child.getAttribute("style"),
      cssText = child.style.cssText;
    child.style.flex = "0 0 auto";
    child.style.width = "min-content";
    let width = child.getBoundingClientRect().width;
    restoreFlexInlineStyle(child, attribute, cssText);
    index += Math.max(width, flexBasisWidth) + gap;
  }
  return index;
}
function restoreFlexInlineStyle(
  element: HTMLElement,
  originalStyleAttribute: string | null,
  originalCssText: string,
): void {
  if (originalStyleAttribute === null) {
    element.removeAttribute("style");
    return;
  }
  let cssText = element.style.cssText;
  if (!ButtonGroupObservedElements.has(element.ownerDocument)) {
    element.setAttribute("style", originalStyleAttribute);
    if (!(cssText !== originalCssText && element.style.cssText === cssText)) return;
    ButtonGroupObservedElements.add(element.ownerDocument);
  }
  element.style.cssText = originalCssText;
}
function parsePixelLength(cssLength?: string): number {
  return /^\d*\.?\d+px$/.test(cssLength as string) ? Number.parseFloat(cssLength as string) : 0;
}
function flexContentBounds(container: Element): number {
  let minLeft = Number.POSITIVE_INFINITY,
    maxRight = Number.NEGATIVE_INFINITY;
  for (let child of Array.from(container.children)) {
    if (
      !isHtmlElement(child) &&
      !isSvgElement(child)
    )
      continue;
    let position = getComputedStyle(child).position;
    if (position === "absolute" || position === "fixed") continue;
    let bounds = child.getBoundingClientRect();
    (bounds.width <= 0 && bounds.height <= 0) ||
      ((minLeft = Math.min(minLeft, bounds.left)),
      (maxRight = Math.max(maxRight, bounds.right)));
  }
  if (maxRight < minLeft) return 0;
  let containerStyle = getComputedStyle(container);
  return (
    maxRight -
    minLeft +
    (Number.parseFloat(containerStyle.paddingLeft) || 0) +
    (Number.parseFloat(containerStyle.paddingRight) || 0)
  );
}
function ButtonGroup(groupProps?: ButtonGroupLayoutProps): React.ReactElement {
  useUiLocale();
  let {
      variant = "spaced",
      orientation = "horizontal",
      children,
      size,
      buttonVariant = "secondary",
    } = groupProps!,
    isSpacedHorizontal: boolean = variant === "spaced" && orientation === "horizontal",
    parsedChildren: ParsedButtonGroupChildren = React.useMemo(
      (): ParsedButtonGroupChildren => (isSpacedHorizontal ? parseButtonGroupChildren(children) : null),
      [isSpacedHorizontal, children],
    ),
    isCollapsible: boolean = parsedChildren !== null && parsedChildren !== "unrecognised";
  parsedChildren === "unrecognised" && undefined;
  let containerRef = React.useRef<HTMLSpanElement | null>(null),
    [isCollapsed, setIsCollapsed] = React.useState(false),
    expandedWidthRef = React.useRef(0);
  useIsomorphicLayoutEffect((): (() => void) | void => {
    if (!isCollapsible) return;
    let current = containerRef.current,
      parentElement = current?.parentElement ?? null;
    if (current === null || parentElement === null) return;
    let ResizeObserverClass = getResizeObserver(parentElement);
    if (ResizeObserverClass === undefined) return;
    let checkOverflow = (): void => {
      let availableWidth = elementInnerWidth(parentElement);
      if (availableWidth <= 0) return;
      if (!isSingleRowFlex(parentElement)) {
        isCollapsed && setIsCollapsed(false);
        return;
      }
      if (isCollapsed) {
        availableWidth >= expandedWidthRef.current + 64 && setIsCollapsed(false);
        return;
      }
      let firstSegment = current.firstElementChild;
      if (!isHtmlElement(firstSegment)) return;
      let requiredWidth = flexRowWidth(
        parentElement,
        current,
        firstSegment.getBoundingClientRect().width,
      );
      expandedWidthRef.current = requiredWidth;
      availableWidth < requiredWidth && setIsCollapsed(true);
    };
    checkOverflow();
    let observer = new ResizeObserverClass(checkOverflow);
    observer.observe(parentElement);
    let firstElementChild = current.firstElementChild;
    isHtmlElement(firstElementChild) &&
      observer.observe(firstElementChild);
    return (): void => observer.disconnect();
  }, [isCollapsible, isCollapsed]);
  if (!isSpacedHorizontal) return <ButtonGroupLayout {...groupProps} />;
  let showsCollapsed: boolean = isCollapsible && isCollapsed;
  return (
    <span
      ref={containerRef}
      className={"contents"}
      data-cds-collapsing={isCollapsible ? "" : undefined}
      data-collapsed={showsCollapsed ? "" : undefined}
    >
      {showsCollapsed ? (<SplitButton
          {...((parsedChildren as ParsedButtonGroup).primary.iconOnly && (parsedChildren as ParsedButtonGroup).primary.icon !== undefined
            ? {
                icon: (parsedChildren as ParsedButtonGroup).primary.icon,
                "aria-label": (parsedChildren as ParsedButtonGroup).primary.label as string,
              }
            : {
                label: (parsedChildren as ParsedButtonGroup).primary.label,
              })}
          variant={(parsedChildren as ParsedButtonGroup).primary.variant ?? buttonVariant}
          size={size}
          pressed={(parsedChildren as ParsedButtonGroup).primary.pressed}
          disabled={(parsedChildren as ParsedButtonGroup).primary.disabled}
          onPrimaryClick={(parsedChildren as ParsedButtonGroup).primary.onClick}
          items={(parsedChildren as ParsedButtonGroup).overflow}
          className={groupProps!.className}
        />) : (<ButtonGroupLayout {...groupProps} />)}
    </span>
  );
}
function componentHasDisplayName(
  element: React.ReactElement<unknown>,
  displayName: string,
): boolean {
  return (element.type as { displayName?: string } | undefined)?.displayName === displayName;
}
function sameComponentType(element: React.ReactElement<unknown>, componentType: { displayName?: string }): boolean {
  let displayName = (element.type as { displayName?: string } | undefined)?.displayName;
  return element.type === componentType || (!!displayName && displayName === componentType.displayName);
}
function flattenReactFragments(children?: React.ReactNode): React.ReactNode[] {
  return React.Children.toArray(children).flatMap(
    (child): React.ReactNode[] =>
      React.isValidElement(child) &&
      child.type === React.Fragment
        ? React.Children.toArray((child.props as { children?: React.ReactNode }).children)
        : [child],
  );
}
function parseButtonGroupChildren(children?: React.ReactNode): ParsedButtonGroupChildren {
  let flatChildren = flattenReactFragments(children);
  if (flatChildren.length < 2) return null;
  let items: MenuEntry[] = [],
    primaryButton: ParsedPrimaryButton | null = null;
  for (let child of flatChildren) {
    if (!React.isValidElement(child))
      return "unrecognised";
    if (sameComponentType(child, Button_r)) {
      let props = child.props as ParsedButtonProps;
      if ("href" in props && props.href !== undefined) return "unrecognised";
      let iconName: string | undefined =
          typeof props.icon == "string" ? props.icon : undefined,
        buttonLabel: React.ReactNode =
          props.iconOnly === true
            ? props["aria-label"]
            : typeof props.children == "string"
              ? props.children
              : null;
      if (buttonLabel === null) return "unrecognised";
      let onClick = props.onClick;
      if (
        onClick === undefined ||
        props.type === "submit" ||
        props.type === "reset" ||
        "render" in props
      )
        return null;
      primaryButton === null
        ? (primaryButton = {
            label: buttonLabel,
            icon: iconName,
            iconOnly: props.iconOnly === true,
            onClick: onClick,
            pressed: props.pressed,
            disabled: props.disabled,
            variant: props.variant,
          })
        : items.push({
            icon: iconName,
            label: buttonLabel,
            disabled: props.disabled,
            onSelect: onClick as unknown as MenuEntry["onSelect"],
            shortcut: "shortcut" in props ? props.shortcut : undefined,
            ...(props.pressed !== undefined && {
              checked: props.pressed,
              checkedRole: "checkbox",
              keepOpen: true,
            }),
          });
    } else if (componentHasDisplayName(child, "DropdownButton")) {
      let props = child.props as ParsedButtonProps;
      if (!Array.isArray(props.items)) return "unrecognised";
      let dropdownLabel: React.ReactNode =
        props.trigger === "label" || props.trigger === undefined
          ? typeof props.label == "string"
            ? props.label
            : null
          : props["aria-label"];
      if (dropdownLabel === null) return "unrecognised";
      items.push({
        icon: "icon" in props ? props.icon : undefined,
        label: dropdownLabel,
        disabled: props.disabled,
        items: props.items,
      });
    } else return "unrecognised";
  }
  return primaryButton === null ||
    (primaryButton.disabled === true &&
      items.some((item) => item.disabled !== true))
    ? null
    : {
        primary: primaryButton,
        overflow: items,
      };
}
/** 保留给调用方在各自初始化阶段调用。 */
function initializeButtonGroup(): void {
  initializeClassNames();
  initializeCdsRoot();
  initializeTooltipTooltip();
  initializeButtonButton();
}
/** 保留给调用方在各自初始化阶段调用。 */
function initializeSplitButton(): void {
  initializeClassNames();
  initializeLabelsProviderContext();
  initializeCdsRoot();
  initializeIconSizeMetrics();
  initializeButtonButton();
  initializeMenuComponents();
  initializeButtonGroup();
  initializeNpm_clsx_xh();
}
/** 保留给调用方在各自初始化阶段调用。 */
function initializeButtonGroupObserver(): void {
  initializeXmlNamespaceUris();
}
/** 保留给调用方在各自初始化阶段调用。 */
function initializeButtonGroupComponent(): void {
  initializeHooksLayoutEffect();
  initializeXmlNamespaceUris();
  initializeTooltipTriggerPlaceholder();
  initializeButtonButton();
  initializeButtonGroupObserver();
  initializeButtonGroup();
  initializeSplitButton();
  (ButtonGroup as React.FC<ButtonGroupLayoutProps>).displayName = "ButtonGroup";
}
export {
  ButtonGroup,
  ButtonGroupAspectRatioPaddingInlineMinWidthConfig,
  ButtonGroupClassNames,
  splitSeparatorHitAreaClassName,
  squareEndRadiusClassName,
  roundedEndClassName,
  ButtonGroupDivider,
  buttonGroupJoinClasses,
  ButtonGroupJoinValue,
  ButtonGroupLabel,
  ButtonGroupLayout,
  ButtonGroupObservedElements,
  ButtonGroupPaddingInlineEndConfig,
  ButtonGroupPaddingInlineStartConfig,
  ButtonGroupPrimarySecondaryGhostConfig,
  ButtonGroupSecondaryPrimaryDangerConfig,
  ButtonGroupWidthConfig,
  componentHasDisplayName,
  elementInnerWidth,
  flattenReactFragments,
  flexContentBounds,
  flexRowWidth,
  flexSiblingWidth,
  GroupDataPopupOpenSplitPointerEventsNoneValue,
  initializeButtonGroup,
  initializeSplitButton,
  initializeButtonGroupObserver,
  initializeButtonGroupComponent,
  isSingleRowFlex,
  jsxButtonGroup,
  jsxForSplitButton,
  jsxForButtonGroup,
  parseButtonGroupChildren,
  parsePixelLength,
  PeerDisabledNotAriaBusySlotOpacityDisabledValue,
  reactButtonGroup,
  reactForSplitButton,
  reactForButtonGroup,
  restoreFlexInlineStyle,
  sameComponentType,
  SplitButton,
};
