import { uiMessage } from '@minedesign/contracts/ui-messages';
import type { ControlSize, FlipIndicatorState, TabsListMenuProps, TooltipProps } from "@minedesign/cds/contracts/ui";
import * as React from "react";
import * as jsxTabsTabs from "react/jsx-runtime";
import type * as BaseTabs from "@base-ui/react/tabs";
import { initializeButtonContext, useButtonGroup } from "../button/context";
import { elementInnerWidth, flexContentBounds, flexRowWidth, initializeButtonGroupObserver, isSingleRowFlex } from "../button/group";
import { initializeTabsListMenu, TabsListMenu } from "../components/number-input";
import { getInertProps, initializeDomInert } from "../dom/inert";
import { initializeDomRefComposition, initializeXmlNamespaceUris, isHtmlElement, useMergedRefs } from "../dom/ref-composition";
import { initializeDomSelectionPrevention, withSelectionPrevention } from "../dom/selection-prevention";
import { initializeHooksLayoutEffect, useIsomorphicLayoutEffect } from "../hooks/layout-effect";
import { CdsStashedAttribute, FlipIndicatorContext, initializeFlipIndicatorContext, useFlipIndicatorContext } from "../switch/context";
import { cn, initializeClassNames } from "../theme/class-names";
import { getSizeAttribute, initializeCdsRoot } from "../theme/root";
import { DisabledReasonDescription, hasDisabledReason, initializeTooltipDisabledReason } from "../tooltip/disabled-reason";
import { initializeTooltipTooltip, Tooltip } from "../tooltip/tooltip";
import { getResizeObserver, initializeTooltipTriggerPlaceholder } from "../tooltip/trigger";
import { initializeNpm__base_ui_react_oQe, npm_Tabs_C1 } from "../../dependencies";

interface TabsListProps extends BaseTabs.TabsListProps {
  flush?: boolean;
  size?: ControlSize;
}
interface TabsTabProps extends BaseTabs.TabsTabProps {
  disabledReason?: React.ReactNode;
  disabledReasonSide?: TooltipProps["side"];
}
const reactTabsTabs = React;
const TabsTabsClassNames: string = "flex items-center font-sans";
const DataOrientationHorizontalRoleTabFirstChildBefValue: string =
  "data-[orientation=horizontal]:[&>[role=tab]:first-child]:before:start-0";
const DataOrientationHorizontalRoleTabLastChildBefoValue: string =
  "data-[orientation=horizontal]:[&>[role=tab]:last-child]:before:end-0";
const MlPadMdValue: string = "-ml-pad-md";
const hiddenMeasureClassName: string =
  "invisible absolute size-0 min-h-0 min-w-0 max-w-none overflow-hidden";
const TabsTabsLimit: number = 500;
const tabsListClasses: string =
  "relative isolate inline-flex shrink-0 items-center justify-center gap-1.5 rounded-none h-control px-md cds-reset whitespace-nowrap select-none outline-none focus-visible:outline-hidden bg-transparent text-body font-medium text-muted before:absolute before:inset-y-0 before:inset-x-px before:rounded before:-z-[1] before:transition-shadow before:duration-fast [&:not([data-active]):not([data-disabled])]:hover:text-secondary [&:not([data-active]):not([data-disabled])]:hover:before:bg-fill-ghost-hover data-[active]:text-primary data-[active]:before:bg-fill-ghost-hover focus-visible:before:shadow-focus data-[disabled]:opacity-disabled data-[disabled]:pointer-events-none";
const DataDisabledPointerEventsAutoValue: string =
  "data-[disabled]:pointer-events-auto";
function hasHorizontalScrollAncestor(
  startElement?: Element | null,
  boundary?: Element | null,
): boolean {
  for (
    let value: Element | null = startElement as Element | null;
    value !== null && value !== boundary;
    value = value.parentElement
  ) {
    let { overflowX: overflowX } = getComputedStyle(value);
    if (overflowX === "auto" || overflowX === "scroll") return true;
  }
  return false;
}
function tabListCanShrink(tabsRoot: Element, tabListElement: Element): boolean {
  if (getComputedStyle(tabsRoot).display === "contents") return true;
  for (let value of Array.from(tabsRoot.children)) {
    if (
      value === tabListElement ||
      value.contains(tabListElement) ||
      !isHtmlElement(value) ||
      value.getAttribute("data-cds-part") === "tabs-menu-trigger"
    )
      continue;
    let childStyle = getComputedStyle(value);
    if (
      childStyle.display !== "none" &&
      childStyle.position !== "absolute" &&
      childStyle.position !== "fixed"
    )
      return true;
  }
  return false;
}
function useResponsiveTabList(
  listRef: React.RefObject<HTMLDivElement | null>,
  label?: string,
  isCompact?: boolean,
  isExactFit?: boolean,
): boolean {
  let [isCollapsed, setIsCollapsed] = React.useState(false),
    widthCountsRef = React.useRef(new Map<number, number>()),
    lastMeasureTimeRef = React.useRef(0),
    pendingWidthRef = React.useRef(NaN),
    compactRef = React.useRef(isCompact),
    exactFitRef = React.useRef(isExactFit);
  useIsomorphicLayoutEffect((): (() => void) | void => {
    let current = listRef.current,
      tabsRootElement = current?.closest<HTMLElement>('[data-cds="Tabs"]') ?? null,
      tabsContainer = tabsRootElement?.parentElement ?? null;
    if (current === null || tabsRootElement === null || tabsContainer === null) return;
    let ResizeObserverClass = getResizeObserver(tabsContainer);
    if (ResizeObserverClass === undefined) return;
    let hasConfigChanged: boolean =
      compactRef.current !== isCompact || exactFitRef.current !== isExactFit;
    compactRef.current = isCompact;
    exactFitRef.current = isExactFit;
    let settleTimer: ReturnType<typeof setTimeout>,
      callback = (
        shouldCollapse: boolean,
        availableWidth: number,
        isForced: boolean | undefined,
      ): void => {
        let now = Date.now(),
          widthCounts = widthCountsRef.current;
        now - lastMeasureTimeRef.current > TabsTabsLimit && widthCounts.clear();
        let roundedWidth = Math.round(availableWidth),
          widthCount = widthCounts.get(roundedWidth) ?? 0;
        if (!shouldCollapse && !isForced && widthCount >= 2) {
          pendingWidthRef.current !== roundedWidth &&
            ((pendingWidthRef.current = roundedWidth),
            clearTimeout(settleTimer),
            (settleTimer = setTimeout((): void => measureTabList(false), 550)));
          return;
        }
        roundedWidth !== pendingWidthRef.current && (pendingWidthRef.current = NaN);
        shouldCollapse || widthCounts.set(roundedWidth, widthCount + 1);
        lastMeasureTimeRef.current = now;
        setIsCollapsed(shouldCollapse);
      },
      shouldSkipCollapse: () => boolean =
        () =>
          tabsRootElement.getAttribute("data-orientation") === "vertical" ||
          tabListCanShrink(tabsRootElement, current) ||
          hasHorizontalScrollAncestor(current, tabsRootElement) ||
          !isSingleRowFlex(tabsContainer),
      measureTabList = (isForced?: boolean): void => {
        if (shouldSkipCollapse()) {
          isCollapsed && setIsCollapsed(false);
          return;
        }
        let containerWidth = elementInnerWidth(tabsContainer);
        if (containerWidth <= 0) return;
        let contentWidth = flexContentBounds(current);
        if (contentWidth <= 0) return;
        let listStyle = getComputedStyle(current),
          rootStyle = getComputedStyle(tabsRootElement),
          fullContentWidth: number =
            contentWidth +
            (Number.parseFloat(listStyle.marginLeft) || 0) +
            (Number.parseFloat(listStyle.marginRight) || 0) +
            (Number.parseFloat(rootStyle.paddingLeft) || 0) +
            (Number.parseFloat(rootStyle.paddingRight) || 0) +
            (Number.parseFloat(rootStyle.borderLeftWidth) || 0) +
            (Number.parseFloat(rootStyle.borderRightWidth) || 0),
          requiredRowWidth = flexRowWidth(
            tabsContainer,
            tabsRootElement,
            fullContentWidth,
          );
        if (isCollapsed) {
          !isCompact &&
            containerWidth >= requiredRowWidth + (isExactFit ? 0 : 64) &&
            callback(false, containerWidth, isForced);
          return;
        }
        containerWidth + 0.5 < requiredRowWidth &&
          ((): void => {
            label === undefined && undefined;
            return callback(true, containerWidth, isForced);
          })();
      };
    measureTabList(hasConfigChanged);
    let resizeObserver = new ResizeObserverClass((): void => measureTabList(false));
    resizeObserver.observe(tabsContainer);
    resizeObserver.observe(current);
    let contentObserver: MutationObserver | null =
      typeof MutationObserver === "undefined"
        ? null
        : new MutationObserver((): void => measureTabList(true));
    contentObserver?.observe(current, {
      childList: true,
      subtree: true,
      characterData: true,
    });
    let containerObserver: MutationObserver | null =
      typeof MutationObserver === "undefined"
        ? null
        : new MutationObserver((): void => measureTabList(false));
    containerObserver?.observe(tabsContainer, {
      childList: true,
    });
    return (): void => {
      clearTimeout(settleTimer);
      resizeObserver.disconnect();
      contentObserver?.disconnect();
      containerObserver?.disconnect();
    };
  }, [isCollapsed, isExactFit, isCompact, label, listRef]);
  return isCollapsed;
}
const TabsList = React.forwardRef<HTMLDivElement, TabsListProps>(function (
  {
    className,
    flush,
    size,
    activateOnFocus = true,
    ...props
  }: TabsListProps,
  forwardedRef: React.ForwardedRef<HTMLDivElement>,
): React.ReactElement {
  let value = React.useRef<HTMLDivElement | null>(null),
    mergedRef = useMergedRefs(forwardedRef, value),
    buttonGroup = useButtonGroup(),
    isCollapsed = useResponsiveTabList(
      value,
      props["aria-label"] ?? props["aria-labelledby"],
      buttonGroup.compact,
      buttonGroup.exactFit === true,
    ),
    setCollapsed = useFlipIndicatorContext()?.setCollapsed;
  useIsomorphicLayoutEffect(
    (): void | (() => void) => (setCollapsed?.(isCollapsed), (): void => setCollapsed?.(false)),
    [isCollapsed, setCollapsed],
  );
  let triggerHadFocusRef = React.useRef(false);
  useIsomorphicLayoutEffect((): void => {
    !isCollapsed &&
      triggerHadFocusRef.current &&
      ((triggerHadFocusRef.current = false),
      value.current
        ?.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]')
        ?.focus());
  }, [isCollapsed]);
  return (
    <jsxTabsTabs.Fragment>
      <npm_Tabs_C1.List
        ref={mergedRef}
        activateOnFocus={activateOnFocus}
        {...props}
        {...getSizeAttribute(size)}
        {...(getInertProps(isCollapsed) as { inert?: boolean })}
        {...(isCollapsed
          ? {
              [CdsStashedAttribute]: "",
            }
          : null)}
        className={cn(
          TabsTabsClassNames,
          DataOrientationHorizontalRoleTabFirstChildBefValue,
          DataOrientationHorizontalRoleTabLastChildBefoValue,
          flush ? MlPadMdValue : "",
          className,
          isCollapsed && hiddenMeasureClassName,
        )}
      />
      {isCollapsed ? (<TabsListMenu
          size={size}
          aria-label={props["aria-label"]}
          aria-labelledby={props["aria-labelledby"]}
          listRef={value}
          triggerHadFocusRef={triggerHadFocusRef}
        />) : (null)}
    </jsxTabsTabs.Fragment>
  );
});
TabsList.displayName = "Tabs.List";
const TabsTab = React.forwardRef<HTMLButtonElement, TabsTabProps>(function (
  {
    className,
    children,
    disabledReason,
    disabledReasonSide,
    "aria-describedby": ariaDescribedby,
    ...props
  }: TabsTabProps,
  forwardedRef: React.ForwardedRef<HTMLButtonElement>,
): React.ReactElement {
  let value = React.useId(),
    isDisabledWithReason: boolean =
      !!props.disabled &&
      hasDisabledReason(disabledReason),
    registerTab = useFlipIndicatorContext()?.registerTab,
    { value: tabValue } = props,
    tabElementRef = React.useRef<HTMLButtonElement | null>(null),
    setTabElement = React.useCallback(
      (tabElement: HTMLButtonElement | null): void => {
        registerTab?.(tabValue, tabElement, tabElementRef.current);
        tabElementRef.current = tabElement;
      },
      [registerTab, tabValue],
    ),
    mergedRef = useMergedRefs(forwardedRef, setTabElement),
    tabNode = (
      <npm_Tabs_C1.Tab
        ref={mergedRef}
        {...props}
        aria-describedby={
          isDisabledWithReason
            ? [ariaDescribedby, value].filter(Boolean).join(" ")
            : ariaDescribedby
        }
        className={cn(
          tabsListClasses,
          isDisabledWithReason ? DataDisabledPointerEventsAutoValue : undefined,
          className,
        )}
        onMouseDown={withSelectionPrevention(
          props.onMouseDown,
        )}
      >
        {children}
        {disabledReason !== undefined && (<DisabledReasonDescription
            id={value}
            reason={isDisabledWithReason ? disabledReason : undefined}
          />)}
      </npm_Tabs_C1.Tab>
    );
  return disabledReason === undefined ? (
    tabNode
  ) : (
    <Tooltip
      content={isDisabledWithReason ? disabledReason : undefined}
      side={disabledReasonSide}
      multiline={true}
      hoverable={false}
      closeOnClick={false}
      openOnHandedBackFocus={true}
    >
      {tabNode}
    </Tooltip>
  );
});
TabsTab.displayName = "Tabs.Tab";
const TabsPanel = React.forwardRef<HTMLDivElement, BaseTabs.TabsPanelProps>(function (
  { className, ...props }: BaseTabs.TabsPanelProps,
  forwardedRef: React.ForwardedRef<HTMLDivElement>,
): React.ReactElement {
  return (
    <npm_Tabs_C1.Panel
      ref={forwardedRef}
      {...props}
      className={cn(
        "cds-reset outline-none focus-visible:outline-hidden",
        className,
      )}
    />
  );
});
TabsPanel.displayName = "Tabs.Panel";
const TabsRoot = React.forwardRef<HTMLDivElement, BaseTabs.TabsRootProps>(function (
  props: BaseTabs.TabsRootProps,
  forwardedRef: React.ForwardedRef<HTMLDivElement>,
): React.ReactElement {
  let {
      value,
      defaultValue,
      onValueChange,
    } = props,
    [uncontrolledValue, setUncontrolledValue] = React.useState<BaseTabs.TabsTab.Value>(
      defaultValue === undefined ? 0 : defaultValue,
    ),
    currentValue = value === undefined ? uncontrolledValue : value,
    handleValueChange = React.useCallback(
      (
        nextValue: BaseTabs.TabsTab.Value,
        eventDetails: BaseTabs.TabsRoot.ChangeEventDetails,
      ): void => {
        onValueChange?.(nextValue, eventDetails);
        eventDetails.isCanceled || setUncontrolledValue(nextValue);
      },
      [onValueChange],
    ),
    tabElementsRef = React.useRef(new Map<BaseTabs.TabsTab.Value, HTMLElement>()),
    registerTab = React.useCallback(
      (
        tabValue: unknown,
        tabElement: HTMLElement | null,
        previousElement: HTMLElement | null,
      ): void => {
        if (tabElement === null) {
          tabElementsRef.current.get(tabValue as BaseTabs.TabsTab.Value) === previousElement &&
            tabElementsRef.current.delete(tabValue as BaseTabs.TabsTab.Value);
          return;
        }
        tabElementsRef.current.set(tabValue as BaseTabs.TabsTab.Value, tabElement);
      },
      [],
    ),
    getTabs = React.useCallback(
      (): ReadonlyMap<unknown, HTMLElement> => tabElementsRef.current,
      [],
    ),
    activateTab = React.useCallback(
      (tabValue: unknown): void => {
        tabElementsRef.current.get(tabValue as BaseTabs.TabsTab.Value)?.click();
      },
      [],
    ),
    [isCollapsed, setIsCollapsed] = React.useState(false),
    contextValue: FlipIndicatorState = React.useMemo(
      (): FlipIndicatorState => ({
        value: currentValue,
        registerTab: registerTab,
        tabs: getTabs,
        activate: activateTab,
        setCollapsed: setIsCollapsed,
      }),
      [currentValue, registerTab, getTabs, activateTab],
    ),
    className = props.className;
  return (
    <FlipIndicatorContext.Provider value={contextValue}>
      <npm_Tabs_C1.Root
        ref={forwardedRef}
        data-cds={"Tabs"}
        data-collapsed={isCollapsed ? "" : undefined}
        {...props}
        className={
          typeof className == "function"
            ? (state): string =>
                cn(
                  isCollapsed && "min-w-0 max-w-full",
                  className(state),
                )
            : cn(
                isCollapsed && "min-w-0 max-w-full",
                className,
              )
        }
        onValueChange={handleValueChange}
      />
    </FlipIndicatorContext.Provider>
  );
});
TabsRoot.displayName = "Tabs.Root";
const TabsTabsRootListTabConfig = {
  Root: TabsRoot,
  List: TabsList,
  Tab: TabsTab,
  Panel: TabsPanel,
};
/** 保留给调用方在各自初始化阶段调用。 */
function initializeTabsTabs(): void {
  initializeHooksLayoutEffect();
  initializeClassNames();
  initializeCdsRoot();
  initializeDomSelectionPrevention();
  initializeXmlNamespaceUris();
  initializeDomRefComposition();
  initializeTooltipTriggerPlaceholder();
  initializeTooltipDisabledReason();
  initializeTooltipTooltip();
  initializeButtonContext();
  initializeDomInert();
  initializeButtonGroupObserver();
  initializeFlipIndicatorContext();
  initializeTabsListMenu();
  initializeNpm__base_ui_react_oQe();
}
export {
  DataDisabledPointerEventsAutoValue,
  DataOrientationHorizontalRoleTabFirstChildBefValue,
  DataOrientationHorizontalRoleTabLastChildBefoValue,
  hasHorizontalScrollAncestor,
  initializeTabsTabs,
  jsxTabsTabs,
  MlPadMdValue,
  reactTabsTabs,
  tabListCanShrink,
  TabsList,
  tabsListClasses,
  TabsPanel,
  TabsRoot,
  TabsTab,
  TabsTabsClassNames,
  hiddenMeasureClassName,
  TabsTabsLimit,
  TabsTabsRootListTabConfig,
  useResponsiveTabList,
};
