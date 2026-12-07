import { uiMessage } from '@minedesign/contracts/ui-messages';
import { useUiLocale } from '../../ui-locale.ts';
/** Restored application module; prepare first, initialize in original order. */
import type * as React from "react";
import { Button } from "@minedesign/cds/button/button";
import { Counter } from "@minedesign/cds/components/counter";
import { Icon } from "@minedesign/cds/components/icon";
import { parseSingleShortcut, useAppleKeyboard } from "@minedesign/cds/components/shortcut";
import { Tooltip } from "@minedesign/cds/tooltip/tooltip";
import { load_react, load_react_jsx_runtime } from "../../dependencies";
import { joinClassNames } from "../chrome/overlay-state";
import { toModuleNamespace } from "../../module-helpers";
import { reactPlatformFrameHostBridge } from "../../platform/frame-host-bridge";

/** 工具提示朝向取自 Tooltip 组件。 */
type ToolbarTipSide = React.ComponentProps<typeof Tooltip>["side"];

/** 工具栏按钮读取的展示字段。 */
interface ToolbarItemState {
  label?: string;
  tip?: string;
  disabledTip?: string;
  disabled?: boolean;
  name?: string;
  shortcut?: string;
  reason?: string;
  pressed?: boolean;
  expanded?: boolean;
  hasPopup?: React.AriaAttributes["aria-haspopup"];
  describedBy?: string;
  descriptionSuffix?: string;
}

/** 禁用按钮的替代属性与说明。 */
interface DisabledToolbarItemResult {
  props: {
    role?: "button";
    "aria-disabled"?: true;
    "aria-label"?: string;
    "aria-describedby"?: string;
    "aria-pressed"?: boolean;
    "aria-expanded"?: boolean;
    "aria-haspopup"?: React.AriaAttributes["aria-haspopup"];
  };
  inner: { "aria-hidden"?: true };
  mirror: React.ReactNode;
}

/** 工具栏按钮的可访问性属性。 */
interface ToolbarItemAccessibility {
  describedBy: string | undefined;
  keyShortcuts: string | undefined;
  mirror: React.ReactNode;
}

/** 工具栏按钮组件的属性。 */
interface ToolbarPrimitivesProps extends React.HTMLAttributes<HTMLElement> {
  disabled?: boolean;
  icon?: React.ReactNode;
  glyph?: React.ReactNode;
  label: string;
  tip?: string;
  disabledTip?: string;
  shortcut?: string;
  descriptionSuffix?: string;
  pressed?: boolean;
  expanded?: boolean;
  count?: number;
  iconOnly?: boolean;
  caret?: boolean;
  tipSide?: ToolbarTipSide;
  variant?: React.ComponentProps<typeof Button>["variant"];
  "aria-expanded"?: boolean;
  "aria-describedby"?: string;
}

var jsxToolbarPrimitives: typeof import("react/jsx-runtime") & { default: typeof import("react/jsx-runtime") };
var ToolbarPrimitivesContext: React.Context<boolean>;
var toolbarReadOnlyContext: React.Context<boolean>;
const ToolbarPrimitivesCtrlControlAltConfig = {
  get ctrl() { return [uiMessage("inspector.primitives.control"), "Ctrl"]; },
  get control() { return [uiMessage("inspector.primitives.control"), "Ctrl"]; },
  alt: ["Option", "Alt"],
  option: ["Option", "Alt"],
  shift: ["Shift", "Shift"],
  cmd: ["Command", "Ctrl"],
  command: ["Command", "Ctrl"],
  meta: ["Command", "Ctrl"],
};
const ToolbarPrimitivesControlCtrlOptionValues = [
  "Control",
  "Ctrl",
  "Option",
  "Alt",
  "Shift",
  "Command",
];
const ToolbarPrimitivesEscEscapeEnterConfig = {
  esc: "Escape",
  escape: "Escape",
  enter: ["Return", "Enter"],
  return: ["Return", "Enter"],
  get delete() { return [uiMessage("inspector.primitives.delete"), "Backspace"]; },
  get backspace() { return [uiMessage("inspector.primitives.delete"), "Backspace"]; },
  space: "Space",
  tab: "Tab",
  up: "Up Arrow",
  down: "Down Arrow",
  left: "Left Arrow",
  right: "Right Arrow",
  pageup: "Page Up",
  pagedown: "Page Down",
  "\\": "Backslash",
  "/": "Slash",
  "-": "Minus",
  "=": "Equals",
  ",": "Comma",
  ".": "Period",
  ";": "Semicolon",
  "'": "Apostrophe",
  "`": "Backtick",
  "[": "Left Bracket",
  "]": "Right Bracket",
};
const ToolbarPrimitivesHandler = (dictionary: Record<string, string | string[]>, key: string): string | string[] | undefined =>
  Object.hasOwn(dictionary, key) ? dictionary[key] : undefined;
const ToolbarPrimitivesItems: Array<[RegExp, string, string]> = [
  [/⌘/g, "Command ", "Ctrl "],
  [/⇧/g, "Shift ", "Shift "],
  [/⌥/g, "Option ", "Alt "],
  [/⌃/g, "Control ", "Ctrl "],
  [/⏎/g, "Return", "Enter"],
  [/⌫/g, "Delete", "Backspace"],
];
var ToolbarPrimitivesComponent: React.ForwardRefExoticComponent<ToolbarPrimitivesProps & React.RefAttributes<HTMLButtonElement>>;
var reactToolbarPrimitives: typeof import("react") & { default: typeof import("react") };
const ToolbarPrimitivesMediaQuery = "(pointer: coarse)";
const ToolbarPrimitivesLabel = "(pointer: coarse) and (max-width: 599px)";
function ToolbarCaret({ inherit: inheritIcon = false }: { inherit?: boolean } = {}) {
  useUiLocale();
  return (
    <Icon
      name={"CaretDown"}
      size={"xs"}
      className={joinClassNames(
        "-mx-0.5 shrink-0",
        !inheritIcon && "text-fg-muted",
      )}
    />
  );
}
function toolbarItemTooltip(item: ToolbarItemState): { content: string | undefined; shortcut: string | undefined } {
  return item.disabled
    ? {
        content: item.disabledTip ?? item.tip ?? item.label,
        shortcut: undefined,
      }
    : {
        content: item.tip ?? item.label,
        shortcut: item.shortcut,
      };
}
function useDisabledToolbarItem(item: ToolbarItemState): DisabledToolbarItemResult {
  let value = (0, reactPlatformFrameHostBridge.useId)();
  if (!item.disabled)
    return {
      props: {},
      inner: {},
      mirror: null,
    };
  let hasReason = !!item.reason && item.reason !== item.name;
  return {
    props: {
      role: "button",
      "aria-disabled": true,
      "aria-label": item.name,
      "aria-describedby": hasReason ? value : undefined,
      "aria-pressed": item.pressed,
      "aria-expanded": item.expanded,
      "aria-haspopup": item.hasPopup,
    },
    inner: {
      "aria-hidden": true,
    },
    mirror: hasReason ? (
      <span hidden={true} id={value}>
        {item.reason}
      </span>
    ) : null,
  };
}
function useToolbarPress(buttonRef: { current: Element | null }, pressOptions: boolean): void {
  let value: { current: boolean } = (0, reactPlatformFrameHostBridge.useRef)(
    pressOptions,
  );
  value.current = pressOptions;
  let focusVisibleRef: { current: boolean | undefined } = (0, reactPlatformFrameHostBridge.useRef)(
      undefined,
    ),
    isPressedRef: { current: boolean } = (0, reactPlatformFrameHostBridge.useRef)(false),
    current: (event: Event) => void = (0, reactPlatformFrameHostBridge.useRef)(
      (event: Event): void => {
        // 运行时保证：监听器挂在元素上，currentTarget 是元素节点。
        let currentTarget: Node = event.currentTarget as Node;
        if (event.type === "pointerdown") focusVisibleRef.current = false;
        else if (event.type === "focusout") {
          // 运行时保证：focusout 事件带 relatedTarget（FocusEvent）。
          let relatedTarget: EventTarget | null = (event as FocusEvent).relatedTarget;
          event.target === currentTarget &&
            relatedTarget instanceof Node &&
            relatedTarget.isConnected &&
            !currentTarget.contains(relatedTarget) &&
            (isPressedRef.current = false);
        } else {
          focusVisibleRef.current =
            event.target instanceof Element &&
            event.target.matches(":focus-visible");
          event.type === "focusin" &&
            event.target === currentTarget &&
            value.current &&
            (isPressedRef.current = focusVisibleRef.current);
        }
      },
    ).current,
    handleFocusReset: () => void = (0, reactPlatformFrameHostBridge.useRef)(
      (): void => {
        isPressedRef.current = false;
      },
    ).current,
    elementRef: { current: Element | null } = (0, reactPlatformFrameHostBridge.useRef)(null),
    callback = (element: Element | null): void => {
      let currentElement: Element | null = elementRef.current;
      if (element === currentElement) return;
      let items: string[] = ["focusin", "focusout", "keydown", "pointerdown"];
      if (currentElement !== null) {
        for (let eventName of items)
          currentElement.removeEventListener(eventName, current);
        currentElement.ownerDocument.removeEventListener(
          "pointerdown",
          handleFocusReset,
          true,
        );
      }
      elementRef.current = element;
      if (element !== null) {
        for (let eventName of items)
          element.addEventListener(eventName, current);
        element.ownerDocument.addEventListener("pointerdown", handleFocusReset, true);
      }
    };
  (0, reactPlatformFrameHostBridge.useLayoutEffect)(
    (): void => callback(buttonRef.current),
  );
  (0, reactPlatformFrameHostBridge.useLayoutEffect)(
    (): (() => void) => (): void => callback(null),
    [],
  );
  (0, reactPlatformFrameHostBridge.useLayoutEffect)(() => {
    // 运行时保证：工具栏按钮是 HTMLElement。
    let currentElement: HTMLElement | null = buttonRef.current as HTMLElement | null;
    if (currentElement === null) return;
    let ownerDocument: Document = currentElement.ownerDocument,
      activeElement: Element | null =
        ownerDocument.activeElement instanceof HTMLElement ||
        ownerDocument.activeElement instanceof SVGElement
          ? ownerDocument.activeElement
          : null,
      isOutside: boolean =
        activeElement === null ||
        activeElement === ownerDocument.body ||
        activeElement === ownerDocument.documentElement;
    if (pressOptions)
      ownerDocument.hasFocus() &&
        !isOutside &&
        activeElement !== currentElement &&
        // 运行时保证：isOutside 为 false 表示存在活动元素。
        currentElement.contains(activeElement!) &&
        (focusVisibleRef.current ?? activeElement!.matches(":focus-visible")) &&
        currentElement.focus({
          preventScroll: true,
        });
    else {
      let isFocused: boolean = isPressedRef.current;
      isPressedRef.current = false;
      isFocused &&
        (activeElement === currentElement || (isOutside && ownerDocument.hasFocus())) &&
        currentElement.querySelector<HTMLButtonElement>("button")?.focus({
          preventScroll: true,
        });
    }
  }, [pressOptions]);
}
function formatToolbarShortcut(shortcut: string, isApple?: boolean): string | undefined {
  let value: string = shortcut.trim().replace(/\s*\+\s*/g, "+");
  if (value === "" || /\s/.test(value)) return;
  let items: string[] = [],
    secondaryShortcuts: string[] = [];
  for (let shortcutPart of value.split("+")) {
    let normalizedPart: string = shortcutPart.toLowerCase();
    if (normalizedPart === "") continue;
    let shortcutPair: string | string[] | undefined = ToolbarPrimitivesHandler(
      ToolbarPrimitivesCtrlControlAltConfig,
      normalizedPart,
    );
    if (shortcutPair !== undefined) {
      let displayShortcut: string = shortcutPair[isApple ? 0 : 1];
      items.includes(displayShortcut) || items.push(displayShortcut);
      continue;
    }
    let fallbackShortcut: string | string[] | undefined = ToolbarPrimitivesHandler(
      ToolbarPrimitivesEscEscapeEnterConfig,
      normalizedPart,
    );
    secondaryShortcuts.push(
      fallbackShortcut !== undefined
        ? typeof fallbackShortcut == "string"
          ? fallbackShortcut
          : fallbackShortcut[isApple ? 0 : 1]
        : normalizedPart.length === 1
          ? normalizedPart.toUpperCase()
          : normalizedPart.charAt(0).toUpperCase() + normalizedPart.slice(1),
    );
  }
  if (secondaryShortcuts.length !== 0) {
    items.sort(
      (leftShortcut: string, rightShortcut: string): number =>
        ToolbarPrimitivesControlCtrlOptionValues.indexOf(leftShortcut) -
        ToolbarPrimitivesControlCtrlOptionValues.indexOf(rightShortcut),
    );
    return [...items, ...secondaryShortcuts].join("+");
  }
}
function normalizeToolbarTooltip(
  tooltip: string,
  isApple?: boolean,
): string {
  let value: string = tooltip;
  for (let [token, appleLabel, standardLabel] of ToolbarPrimitivesItems)
    value = value.replace(token, isApple ? appleLabel : standardLabel);
  return value.replace(/ {2,}/g, " ").trim();
}
function useToolbarItemAccessibility(item: ToolbarItemState): ToolbarItemAccessibility {
  let value: string = (0, reactPlatformFrameHostBridge.useId)(),
    isAppleKeyboard: boolean = useAppleKeyboard(),
    isEnabled: boolean = !item.disabled,
    hasTip: boolean = item.tip !== "" && !item.name!.includes(item.tip!),
    descriptionSuffix: string | undefined =
      isEnabled && item.shortcut !== undefined
        ? formatToolbarShortcut(item.shortcut, isAppleKeyboard)
        : undefined,
    keyShortcuts: string | undefined =
      isEnabled && item.shortcut !== undefined
        ? parseSingleShortcut(item.shortcut, isAppleKeyboard)
        : undefined,
    shortcutLabel =
      isEnabled && item.descriptionSuffix ? item.descriptionSuffix : undefined,
    describedById =
      isEnabled && (hasTip || descriptionSuffix !== undefined || shortcutLabel !== undefined),
    describedBy =
      [item.describedBy, describedById ? value : undefined]
        .filter(Boolean)
        .join(" ") || undefined;
  if (!describedById)
    return {
      describedBy: describedBy,
      keyShortcuts: keyShortcuts,
      mirror: null,
    };
  let accessibleLabel: string = [
      // 运行时保证：tip 非空才会进入提示文案拼接。
      hasTip ? normalizeToolbarTooltip(item.tip!, isAppleKeyboard) : undefined,
      descriptionSuffix !== undefined ? "Shortcut: " + descriptionSuffix : undefined,
    ]
      .filter(Boolean)
      .join(". "),
    finalLabel: string =
      shortcutLabel === undefined
        ? accessibleLabel
        : accessibleLabel === ""
          ? shortcutLabel
          : accessibleLabel + (/[.!?]$/.test(accessibleLabel) ? " " : ". ") + shortcutLabel;
  return {
    describedBy: describedBy,
    keyShortcuts: keyShortcuts,
    mirror: (
      <span hidden={true} id={value}>
        {finalLabel}
      </span>
    ),
  };
}
export {
  formatToolbarShortcut,
  jsxToolbarPrimitives,
  normalizeToolbarTooltip,
  reactToolbarPrimitives,
  ToolbarCaret,
  toolbarItemTooltip,
  ToolbarPrimitivesComponent,
  ToolbarPrimitivesContext,
  toolbarReadOnlyContext,
  ToolbarPrimitivesControlCtrlOptionValues,
  ToolbarPrimitivesCtrlControlAltConfig,
  ToolbarPrimitivesEscEscapeEnterConfig,
  ToolbarPrimitivesHandler,
  ToolbarPrimitivesItems,
  ToolbarPrimitivesLabel,
  ToolbarPrimitivesMediaQuery,
  useDisabledToolbarItem,
  useToolbarItemAccessibility,
  useToolbarPress,
};
// 保留 install（spec 例外 ① 懒加载：经 load_react_jsx_runtime、load_react 取得 React 运行时命名空间，须在启动注入 React 后执行；并调用 joinClassNames、读取 reactPlatformFrameHostBridge、Tooltip 等）
export function installEditorToolbarPrimitives(): () => void {
  return () => {
    jsxToolbarPrimitives = toModuleNamespace(
      load_react_jsx_runtime(),
      1,
    );
    ToolbarPrimitivesContext = (0,
    reactPlatformFrameHostBridge.createContext)(false);
    toolbarReadOnlyContext = (0,
    reactPlatformFrameHostBridge.createContext)(false);
    ToolbarPrimitivesComponent = (0,
    reactPlatformFrameHostBridge.forwardRef)(function (
      {
        icon: icon,
        glyph: glyph,
        label: label,
        tip: tip,
        disabledTip: disabledTip,
        shortcut: shortcut,
        descriptionSuffix: descriptionSuffix,
        children: children,
        pressed: pressed,
        expanded: expanded,
        count: count,
        iconOnly: iconOnly,
        caret: caret,
        tipSide = "bottom",
        className: className,
        variant = "ghost",
        "aria-expanded": ariaExpanded,
        "aria-describedby": ariaDescribedby,
        ...props
      }: ToolbarPrimitivesProps,
      buttonRef?: React.ForwardedRef<HTMLButtonElement>,
    ): React.JSX.Element {
      let value = (0, reactPlatformFrameHostBridge.useContext)(
          ToolbarPrimitivesContext,
        ),
        isDisabled = props.disabled === true,
        buttonLabel = count ? label + " (" + String(count) + ")" : label,
        buttonIcon = icon ?? glyph,
        tooltip = toolbarItemTooltip({
          label: label,
          tip: tip,
          disabledTip: disabledTip,
          shortcut: shortcut,
          disabled: isDisabled,
        }),
        accessibility = useToolbarItemAccessibility({
          disabled: isDisabled,
          name: buttonLabel,
          tip: tooltip.content,
          shortcut: tooltip.shortcut,
          describedBy: ariaDescribedby,
          descriptionSuffix: descriptionSuffix,
        }),
        disabledProps = useDisabledToolbarItem({
          disabled: isDisabled,
          name: buttonLabel,
          reason: disabledTip ?? tip,
          pressed: pressed,
          expanded: expanded ?? ariaExpanded,
          hasPopup: props["aria-haspopup"],
        }),
        buttonElementRef = (0, reactPlatformFrameHostBridge.useRef)(
          null,
        );
      useToolbarPress(buttonElementRef, isDisabled);
      let state = {
          ...props,
          ref: buttonRef,
          variant: variant,
          pressed: pressed,
          "aria-expanded": expanded ?? ariaExpanded,
          "aria-label": buttonLabel,
          "aria-describedby": accessibility.describedBy,
          "aria-keyshortcuts":
            props["aria-keyshortcuts"] ?? accessibility.keyShortcuts,
          ...disabledProps.inner,
        },
        isIconOnly = iconOnly === true || (value && variant !== "primary"),
        showIconOnly = isIconOnly && caret !== true;
      return (
        <Tooltip
          content={tooltip.content}
          shortcut={tooltip.shortcut}
          side={tipSide}
          hoverable={false}
        >
          <span
            ref={buttonElementRef}
            tabIndex={isDisabled ? 0 : -1}
            {...disabledProps.props}
            data-tb-icon={showIconOnly ? "" : undefined}
            className={joinClassNames(
              "relative inline-flex shrink-0 rounded align-top outline-none focus-visible:outline-hidden focus-visible:shadow-focus",
              className,
            )}
          >
            {isIconOnly ? (caret === true ? (<Button {...state} icon={buttonIcon}>
                  <ToolbarCaret />
                </Button>) : (<Button
                  {...state}
                  iconOnly={true}
                  icon={buttonIcon}
                  tooltip={false}
                />)) : (<Button {...state} icon={buttonIcon}>
                {label}
                {children}
                {caret === true ? (<ToolbarCaret inherit={variant === "primary"} />) : (null)}
              </Button>)}
            {count ? (<span
                aria-hidden={"true"}
                className={
                  "pointer-events-none absolute -top-0.5 -right-0.5 flex"
                }
              >
                <Counter value={count} variant={"accent"} size={"xs"} />
              </span>) : (null)}
            {accessibility.mirror}
            {disabledProps.mirror}
          </span>
        </Tooltip>
      );
    });
    reactToolbarPrimitives = toModuleNamespace(
      load_react(),
      1,
    );
  };
}
