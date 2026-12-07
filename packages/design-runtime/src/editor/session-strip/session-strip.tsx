import { uiMessage } from '@minedesign/contracts/ui-messages';
import { useUiLocale } from '../../ui-locale.ts';
/** Restored application module; prepare first, initialize in original order. */
import type * as React from "react";
import { Button } from "@minedesign/cds/button/button";
import { Icon } from "@minedesign/cds/components/icon";
import { Surface } from "@minedesign/cds/components/surface";
import { CdsRoot } from "@minedesign/cds/theme/root";
import { Tooltip, TooltipGroup } from "@minedesign/cds/tooltip/tooltip";
import { ChromeFocusContext, editableElementSelector } from "../chrome/focus";
import { joinClassNames } from "../chrome/overlay-state";
import { observeSessionStripPointers, reactSessionStripPointerState, recordSessionStripOcclusion, SessionStripContext, sessionStripPointerDeadline, SessionStripPointerStateCurrentState, SessionStripPointerStateLimit, SessionStripPointerStateNow, SessionStripPointerStateSubscribers, suppressSessionStripClick } from "./pointer-state";
import { useTouchToolbar } from "../toolbar/layout";
import { useDisabledToolbarItem, useToolbarPress } from "../toolbar/primitives";
import { PopoverValue } from "../../platform/frame-host-bridge";

import { set_SessionStripPointerStateCurrentState } from "./pointer-state";
/** 会话工具条按钮的公共属性；调用处仍可传任意额外属性。 */
export interface SessionStripButtonProps {
  className?: string;
  type?: "button" | "submit" | "reset";
  onMouseDown?(event: React.MouseEvent<HTMLElement>): void;
  onClick?(event: React.MouseEvent<HTMLElement>): void;
  chevron?: boolean;
  icon?: React.ReactNode;
  children?: React.ReactNode;
  title?: string;
  disabled?: boolean;
  pressed?: boolean;
  variant?: string;
  "aria-pressed"?: boolean | "true" | "false";
  "aria-label"?: string;
  "aria-expanded"?: boolean | "true" | "false";
  "aria-describedby"?: string;
  ref?: React.Ref<HTMLElement>;
  [key: string]: unknown;
}
var SessionStripButton: React.ForwardRefExoticComponent<
  Omit<SessionStripButtonProps, "ref"> & React.RefAttributes<HTMLButtonElement>
>;
function updateSessionStripScrollAttrs(
  strip: HTMLElement,
  row: HTMLElement,
): void {
  strip.toggleAttribute("data-mc-more-start", row.scrollLeft > 1);
  strip.toggleAttribute(
    "data-mc-more-end",
    row.scrollLeft < row.scrollWidth - row.clientWidth - 1,
  );
}
function refreshSessionStripPointers(): void {
  SessionStripPointerStateCurrentState !== null &&
    clearTimeout(SessionStripPointerStateCurrentState);
  set_SessionStripPointerStateCurrentState(null);
  let now: number | null = SessionStripPointerStateNow(),
    index = 0;
  for (let stripElement of SessionStripPointerStateSubscribers) {
    let deadline: number =
      now === null
        ? 0
        : sessionStripPointerDeadline(stripElement, now);
    now !== null && now < deadline
      ? (stripElement.setAttribute("data-mc-through", String(Math.ceil(deadline))),
        (index = Math.max(index, deadline)))
      : stripElement.removeAttribute("data-mc-through");
  }
  now !== null &&
    index > 0 &&
    (set_SessionStripPointerStateCurrentState(setTimeout(
      refreshSessionStripPointers,
      Math.min(
        SessionStripPointerStateLimit,
        Math.max(0, index - now),
      ) + 1,
    )));
}
/** 会话工具条的属性；额外属性透传给 Surface。 */
export interface SessionStripProps {
  className?: string;
  onPointerDown?(event: React.PointerEvent<HTMLElement>): void;
  onMouseDown?(event: React.MouseEvent<HTMLElement>): void;
  onMouseDownCapture?(event: React.MouseEvent<HTMLElement>): void;
  onClickCapture?(event: React.MouseEvent<HTMLElement>): void;
  onScroll?(event: React.UIEvent<HTMLElement>): void;
  children?: React.ReactNode;
  surface?: string;
  placed?: "above" | "below";
  coversSelection?: boolean;
  wrap?: boolean;
  [key: string]: unknown;
}

function SessionStrip({
  className: className,
  onPointerDown: onPointerDown,
  onMouseDown: onMouseDown,
  onMouseDownCapture: onMouseDownCapture,
  onClickCapture: onClickCapture,
  onScroll: onScroll,
  children: children,
  surface = "panel",
  placed = "above",
  coversSelection: coversSelection,
  wrap = false,
  ...props
}: SessionStripProps) {
  useUiLocale();
  (0, reactSessionStripPointerState.useEffect)(
    (): void => observeSessionStripPointers(document),
    [],
  );
  let stripRef: { current: HTMLDivElement | null } = (0, reactSessionStripPointerState.useRef)(
      null,
    ),
    rowRef: { current: HTMLDivElement | null } = (0, reactSessionStripPointerState.useRef)(null),
    isTouchToolbar: boolean = useTouchToolbar();
  (0, reactSessionStripPointerState.useLayoutEffect)(() => {
    let current: HTMLDivElement | null = stripRef.current;
    if (current !== null) {
      SessionStripPointerStateSubscribers.add(current);
      return () => {
        SessionStripPointerStateSubscribers.delete(current);
        SessionStripPointerStateSubscribers.size === 0 &&
          SessionStripPointerStateCurrentState !== null &&
          (clearTimeout(SessionStripPointerStateCurrentState),
          (set_SessionStripPointerStateCurrentState(null)));
      };
    }
  }, []);
  (0, reactSessionStripPointerState.useLayoutEffect)(() => {
    stripRef.current !== null &&
      recordSessionStripOcclusion(
        stripRef.current,
        coversSelection === true,
      );
    refreshSessionStripPointers();
    stripRef.current !== null &&
      rowRef.current !== null &&
      updateSessionStripScrollAttrs(stripRef.current, rowRef.current);
  });
  (0, reactSessionStripPointerState.useLayoutEffect)(() => {
    let current: HTMLDivElement | null = stripRef.current,
      rowElement: HTMLDivElement | null = rowRef.current;
    if (
      current === null ||
      rowElement === null ||
      typeof ResizeObserver === "undefined"
    )
      return;
    let observer = new ResizeObserver(
      () => updateSessionStripScrollAttrs(current, rowElement),
    );
    observer.observe(rowElement);
    return () => observer.disconnect();
  }, []);
  (0, reactSessionStripPointerState.useLayoutEffect)(() => {
    let current: HTMLDivElement | null = stripRef.current,
      rowElement: HTMLDivElement | null = rowRef.current;
    if (
      surface !== "popover" ||
      current === null ||
      rowElement === null ||
      typeof ResizeObserver === "undefined"
    )
      return;
    let updateWrapped = (): void => {
        let element: HTMLElement | null = rowElement.querySelector<HTMLElement>('[data-cds="Button"]'),
          rowStyle: CSSStyleDeclaration = getComputedStyle(rowElement),
          singleLineHeight: number =
            (element?.offsetHeight ?? 0) +
            (parseFloat(rowStyle.paddingTop) || 0) +
            (parseFloat(rowStyle.paddingBottom) || 0);
        current.toggleAttribute(
          "data-mc-wrapped",
          element !== null && rowElement.clientHeight > singleLineHeight + 1,
        );
      },
      observer = new ResizeObserver(updateWrapped);
    observer.observe(rowElement);
    updateWrapped();
    return () => observer.disconnect();
  }, [surface]);
  return (
    <CdsRoot
      density={surface === "popover" && isTouchToolbar ? "comfortable" : "compact"}
      render={
        <Surface
          elevation={PopoverValue}
          role={"toolbar"}
          data-mc-strip={""}
          data-mc-surface={surface}
          onPointerDown={(event: React.PointerEvent<HTMLElement>): void => {
            event.stopPropagation();
            onPointerDown?.(event);
          }}
          onMouseDownCapture={(event: React.MouseEvent<HTMLElement>): void => {
            // React 的 target 是 DOM 节点；非节点时 contains 与原来一样按原值处理。
            event.currentTarget.contains(event.target as Node) &&
              suppressSessionStripClick(event) &&
              (event.preventDefault(), event.stopPropagation());
            onMouseDownCapture?.(event);
          }}
          onClickCapture={(event: React.MouseEvent<HTMLElement>): void => {
            // React 的 target 是 DOM 节点；非节点时 contains 与原来一样按原值处理。
            event.currentTarget.contains(event.target as Node) &&
              suppressSessionStripClick(event) &&
              (event.preventDefault(), event.stopPropagation());
            onClickCapture?.(event);
          }}
          onMouseDown={(event: React.MouseEvent<HTMLElement>): void => {
            // 原实现直接把事件目标当元素读取；非元素时与原来一样抛错。
            (event.target as Element).closest(editableElementSelector) ||
              event.preventDefault();
            onMouseDown?.(event);
          }}
          className={joinClassNames(
            "z-selection flex items-center",
            surface === "popover"
              ? "[--mc-group-gap:2px] [--mc-strip-gap:4px] [--mc-strip-pad:5px] pointer-coarse:rounded-xl pointer-coarse:[--mc-group-gap:8px] pointer-coarse:[--mc-strip-gap:8px] pointer-coarse:[--mc-strip-pad:6px] [&_[data-mc-divider]]:mx-0"
              : "[--mc-strip-gap:2px] [--mc-strip-pad:4px] [--mc-group-gap:4px]",
            "max-w-[calc(100vw-16px)] overflow-clip",
            className,
          )}
          {...props}
          ref={stripRef}
        />
      }
    >
      <div className={"relative min-w-0 flex-auto rounded-[inherit]"}>
        <div
          ref={rowRef}
          data-mc-row={""}
          onScroll={(event: React.UIEvent<HTMLElement>): void => {
            stripRef.current !== null &&
              updateSessionStripScrollAttrs(
                stripRef.current,
                event.currentTarget,
              );
            onScroll?.(event);
          }}
          className={joinClassNames(
            "flex min-w-0 items-center gap-[var(--mc-strip-gap)] rounded-[inherit] p-[var(--mc-strip-pad)]",
            wrap
              ? "flex-wrap"
              : "overflow-x-auto [clip-path:inset(0_1px)] [scrollbar-width:none] [&>*]:shrink-0",
          )}
        >
          <ChromeFocusContext.Provider
            value={placed === "below" ? "bottom" : "top"}
          >
            <SessionStripContext.Provider value={wrap}>
              <TooltipGroup>{children}</TooltipGroup>
            </SessionStripContext.Provider>
          </ChromeFocusContext.Provider>
        </div>
        <span
          aria-hidden={"true"}
          data-tb-fade={"start"}
          className={
            "pointer-events-none absolute inset-y-px left-px z-10 w-12"
          }
        >
          <span
            className={
              "pointer-events-auto absolute inset-y-0 left-0 w-[30%]"
            }
          />
        </span>
        <span
          aria-hidden={"true"}
          data-tb-fade={"end"}
          className={
            "pointer-events-none absolute inset-y-px right-px z-10 w-12"
          }
        >
          <span
            className={
              "pointer-events-auto absolute inset-y-0 right-0 w-[30%]"
            }
          />
        </span>
      </div>
    </CdsRoot>
  );
}
/** 工具条分组属性；额外属性透传给 span。 */
export interface SessionStripGroupProps {
  wrap?: boolean;
  fields?: boolean;
  className?: string;
  children?: React.ReactNode;
  [key: string]: unknown;
}

function SessionStripGroup({
  wrap = false,
  fields = false,
  className: className,
  ...props
}: SessionStripGroupProps) {
  useUiLocale();
  let isWrapContext: boolean = (0, reactSessionStripPointerState.useContext)(
    SessionStripContext,
  );
  return (
    <span
      data-mc-group={""}
      className={joinClassNames(
        "flex items-center gap-y-1",
        fields ? "gap-x-1" : "gap-x-[var(--mc-group-gap,4px)]",
        wrap && isWrapContext && "max-w-full shrink-0 flex-wrap",
        className,
      )}
      {...props}
    />
  );
}
function SessionStripDivider() {
  useUiLocale();
  return (
    <span
      aria-hidden={"true"}
      data-mc-divider={""}
      className={"mx-0.5 h-[18px] w-px bg-border-line"}
    />
  );
}
export {
  refreshSessionStripPointers,
  SessionStrip,
  SessionStripButton,
  SessionStripDivider,
  SessionStripGroup,
  updateSessionStripScrollAttrs,
};
// 保留 install（spec 例外 ③ 跨模块调用：调用其他模块的 useDisabledToolbarItem、useToolbarPress、joinClassNames；并读取 reactSessionStripPointerState、ChromeFocusContext 等）
export function installEditorSessionStripSessionStrip(): () => void {
  return () => {
    SessionStripButton = (0, reactSessionStripPointerState.forwardRef)(
      function (
        {
          className: className,
          type: type,
          onMouseDown: onMouseDown,
          chevron: chevron,
          icon: icon,
          children: children,
          title: title,
          disabled: disabledProp,
          "aria-pressed": ariaPressed,
          "aria-label": ariaLabel,
          "aria-expanded": ariaExpanded,
          "aria-describedby": ariaDescribedby,
          ...props
        }: SessionStripButtonProps,
        forwardedRef?: React.Ref<HTMLButtonElement>,
      ) {
        let isPressed: boolean | undefined =
            ariaPressed === undefined
              ? undefined
              : ariaPressed === true || ariaPressed === "true",
          handleMouseDown = (event: React.MouseEvent<HTMLElement>): void => {
            event.preventDefault();
            onMouseDown?.(event);
          },
          isDisabled: boolean = disabledProp === true,
          tooltipSide: "top" | "bottom" =
            (0, reactSessionStripPointerState.useContext)(
              ChromeFocusContext,
            ) ?? "top",
          accessibleName: string | undefined =
            ariaLabel ?? (typeof children == "string" ? children : undefined),
          // 保持原实现：aria 字符串值原样传给工具条状态判断，非布尔的真值行为不变。
          disabledItem = useDisabledToolbarItem({
            disabled: isDisabled && title !== undefined,
            name: accessibleName ?? title ?? "",
            reason: title,
            pressed: ariaPressed as boolean,
            expanded: ariaExpanded as boolean,
            hasPopup: props["aria-haspopup"] as React.AriaAttributes["aria-haspopup"],
          }),
          wrapperRef: { current: HTMLElement | null } = (0, reactSessionStripPointerState.useRef)(
            null,
          );
        useToolbarPress(wrapperRef, isDisabled && title !== undefined);
        let hintId: string = (0,
          reactSessionStripPointerState.useId)(),
          hasDisabledHint: boolean =
            !isDisabled && !!title && accessibleName?.startsWith(title) !== true,
          describedBy: string | undefined =
            [ariaDescribedby, hasDisabledHint ? hintId : undefined]
              .filter(Boolean)
              .join(" ") || undefined,
          buttonProps: React.ComponentProps<typeof Button> = {
            ref: forwardedRef,
            variant: "ghost",
            type: type ?? "button",
            pressed: isPressed,
            disabled: disabledProp,
            "aria-expanded": ariaExpanded,
            "aria-describedby": describedBy,
            onMouseDown: handleMouseDown,
            className: joinClassNames("shrink-0", className),
            // 调用方透传的额外属性原样交给 Button；与原来一样由 Button 决定是否使用。
            ...(props as React.ComponentProps<typeof Button>),
            "data-mc-item": "",
            ...disabledItem.inner,
          },
          button =
            icon !== undefined && children == null ? (
              <Button
                {...buttonProps}
                iconOnly={true}
                icon={icon}
                aria-label={ariaLabel ?? ("")}
                tooltip={false}
              />
            ) : (
              <Button {...buttonProps} icon={icon} aria-label={ariaLabel}>
                {children}
                {chevron === true ? (<Icon
                    name={"CaretDown"}
                    size={"sm"}
                    className={"shrink-0 opacity-60"}
                  />) : (null)}
              </Button>
            );
        return title === undefined ? (
          button
        ) : (
          <Tooltip
            content={title}
            side={tooltipSide}
            hoverable={false}
            open={
              (ariaExpanded === true || ariaExpanded === "true") && !isDisabled
                ? false
                : undefined
            }
          >
            <span
              ref={wrapperRef}
              tabIndex={isDisabled ? 0 : -1}
              {...disabledItem.props}
              data-tip={title}
              className={
                "relative inline-flex shrink-0 rounded align-top outline-none focus-visible:outline-hidden focus-visible:shadow-focus"
              }
            >
              {button}
              {hasDisabledHint ? (<span hidden={true} id={hintId}>
                  {title}
                </span>) : (null)}
              {disabledItem.mirror}
            </span>
          </Tooltip>
        );
      },
    );
  };
}
