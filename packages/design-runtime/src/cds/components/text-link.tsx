import { uiMessage } from '@minedesign/contracts/ui-messages';
import type { KeyboardInset } from "@minedesign/cds/contracts/ui";
import type * as React from "react";
import * as reactComponentsTextLink from "react";
import * as reactForUseDialogKeyboardViewport from "react";
import * as jsxComponentsTextLink from "react/jsx-runtime";
import { LinkElement, TextLinkIcon } from "./counter";
import { DialogDialogCurrentState, set_DialogDialogCurrentState } from "../dialog/dialog";
import { DisabledContext, initializeDisabledContext } from "../dom/ref-composition";
import { initializeHooksLayoutEffect, useIsomorphicLayoutEffect } from "../hooks/layout-effect";
import { asElement } from "../hooks/stable-callback";
import { getLinkRel, initializeCdsLinks, initializeLinkRouter, initializeLinkTargetPatterns, isBlockedHref, isNewBrowsingContext, sanitizeHref } from "../links";
import { initializeSheetsKeyboardViewport, isTextInputElement, useKeyboardViewport } from "../sheets/keyboard-viewport";
import { initializeLabelsProviderContext, useLabel } from "../sheets/styles";
import { cn, initializeClassNames } from "../theme/class-names";
import { initializeNpm_clsx_xh, npm_clsx_Ea } from "../../dependencies";
import { initializeIconSizeMetrics } from "./icon";
import { initializeLinkElement } from "./counter";

export interface TextLinkProps
  extends Omit<React.ComponentPropsWithoutRef<"a">, "children"> {
  children?: React.ReactNode;
  icon?: React.ReactNode;
  iconPosition?: "start" | "end";
  external?: boolean | "with-icon";
  inheritColor?: boolean;
  render?: React.ReactElement;
  routerOptions?: Record<string, unknown>;
  disabled?: boolean;
}

interface StyleProperty {
  value: string;
  priority: string;
}

interface DialogOwnedStyles {
  node: HTMLElement;
  baseline: Record<string, StyleProperty>;
  intended: Record<string, string>;
  written: Record<string, string>;
  cap: string;
}

export const ComponentsTextLinkClassNames = "cds-reset cds-text-link";
export const textLinkUnderlineClassName = "cds-text-link-underline";
export const ComponentsTextLinkCss = `${ComponentsTextLinkClassNames} ${textLinkUnderlineClassName} inline`;
export const textLinkTransitionClassName =
  "text-inherit [transition-property:text-decoration-color,box-shadow]";
export const textLinkColorTransitionClassName =
  "[transition-property:text-decoration-color]";
export const inlineTextLinkClassName = `${ComponentsTextLinkClassNames} inline-flex items-baseline`;
export const ComponentsTextLinkClassNamesAlias = textLinkUnderlineClassName;
export const ComponentsTextLinkConstant = 8;
export const dialogBottomInsetCss = `max(${ComponentsTextLinkConstant}px, env(safe-area-inset-bottom, 0px))`;
export const ComponentsTextLinkLimit = 240;
export const ComponentsTextLinkTopMaxHeightMinHeightValues = [
  "top",
  "max-height",
  "min-height",
];
export const ComponentsTextLinkBottomInsetTranslateValues = [
  "bottom",
  "inset",
  "translate",
  "transform",
];
export const ComponentsTextLinkTopValues = [
  "top",
  ...ComponentsTextLinkBottomInsetTranslateValues,
];

export function readStyleProperty(
  style: CSSStyleDeclaration,
  property: string,
): StyleProperty {
  return {
    value: style.getPropertyValue(property),
    priority: style.getPropertyPriority(property),
  };
}

export function isOwnedImportantStyle(
  style: CSSStyleDeclaration,
  property: string,
  writtenValue?: string,
): boolean {
  return (
    writtenValue !== undefined &&
    style.getPropertyPriority(property) === "important" &&
    style.getPropertyValue(property) === writtenValue
  );
}

export function restoreOwnedDialogStyles(owned: DialogOwnedStyles): void {
  let style = owned.node.style;
  for (let property of ComponentsTextLinkTopMaxHeightMinHeightValues)
    if (isOwnedImportantStyle(style, property, owned.written[property])) {
      let { value: baselineValue, priority: baselinePriority } =
        owned.baseline[property];
      style.setProperty(property, baselineValue, baselinePriority);
    }
}

export function dialogKeyboardFrame(
  viewport: KeyboardInset | null,
): { top: string; maxHeight: string } | undefined {
  if (!(viewport === null || viewport.visible < ComponentsTextLinkLimit))
    return {
      top: `calc(${viewport.offset + (viewport.visible + ComponentsTextLinkConstant) / 2}px - ${dialogBottomInsetCss} / 2)`,
      maxHeight: `calc(${viewport.visible - ComponentsTextLinkConstant}px - ${dialogBottomInsetCss})`,
    };
}

export function scrollDialogInputIntoView(
  element: HTMLElement,
  focusedElement: HTMLElement,
): void {
  let defaultView = element.ownerDocument.defaultView;
  if (defaultView !== null)
    for (
      let parentElement: HTMLElement | null = focusedElement.parentElement;
      parentElement !== null;
      parentElement =
        parentElement === element ? null : parentElement.parentElement
    ) {
      if (parentElement.scrollHeight <= parentElement.clientHeight) continue;
      let { overflowY: style } =
        defaultView.getComputedStyle(parentElement);
      if (style !== "auto" && style !== "scroll") continue;
      let containerBounds = parentElement.getBoundingClientRect(),
        inputBounds = focusedElement.getBoundingClientRect();
      inputBounds.bottom > containerBounds.bottom
        ? (parentElement.scrollTop +=
            inputBounds.bottom - containerBounds.bottom + ComponentsTextLinkConstant)
        : inputBounds.top < containerBounds.top &&
          (parentElement.scrollTop -=
            containerBounds.top - inputBounds.top + ComponentsTextLinkConstant);
    }
}

export function preventDialogMouseSelection(
  event: Pick<React.SyntheticEvent, "preventDefault">,
): void {
  event.preventDefault();
}

export function preserveDialogFocus(
  event: React.MouseEvent<HTMLElement>,
): void {
  if (event.button !== 0) {
    event.preventDefault();
    return;
  }
  let currentTarget = event.currentTarget,
    parentElement = currentTarget.parentElement,
    ownerDocument = currentTarget.ownerDocument,
    focusedElement = asElement(ownerDocument.activeElement);
  if (
    parentElement === null ||
    focusedElement === null ||
    !parentElement.contains(focusedElement)
  )
    return;
  DialogDialogCurrentState?.abort();
  let abortController = new (ownerDocument.defaultView?.AbortController ??
    AbortController)();
  set_DialogDialogCurrentState(abortController);
  let { signal } = abortController;
  signal.addEventListener(
    "abort",
    (): void => {
      DialogDialogCurrentState === abortController &&
        (set_DialogDialogCurrentState(null));
    },
    {
      once: true,
    },
  );
  ownerDocument.addEventListener("mousedown", (): void => abortController.abort(), {
    capture: true,
    once: true,
    signal: signal,
  });
  ownerDocument.addEventListener(
    "mouseup",
    (mouseUpEvent): void => {
      abortController.abort();
      mouseUpEvent.target !== currentTarget &&
        ownerDocument.activeElement === ownerDocument.body &&
        focusedElement.isConnected &&
        (focusedElement as HTMLElement).focus({
          preventScroll: true,
        });
    },
    {
      capture: true,
      once: true,
      signal: signal,
    },
  );
}

export function useDialogKeyboardViewport(
  isEnabled?: boolean,
): React.Dispatch<React.SetStateAction<HTMLElement | null>> {
  let [dialogNode, setDialogNode] = (0, reactForUseDialogKeyboardViewport.useState)<HTMLElement | null>(
      null,
    ),
    [viewport, setViewport] = (0, reactForUseDialogKeyboardViewport.useState)<KeyboardInset | null>(null),
    subscribeToFocus = (0, reactForUseDialogKeyboardViewport.useCallback)(
      (onChange: () => void): (() => void) =>
        !isEnabled || dialogNode === null
          ? (): void => {}
          : (dialogNode.addEventListener("focusin", onChange),
            dialogNode.addEventListener("focusout", onChange),
            (): void => {
              dialogNode.removeEventListener("focusin", onChange);
              dialogNode.removeEventListener("focusout", onChange);
            }),
      [isEnabled, dialogNode],
    ),
    getIsInputFocused = (0,
    reactForUseDialogKeyboardViewport.useCallback)((): boolean => {
      if (!isEnabled || dialogNode === null) return false;
      let activeElement = dialogNode.ownerDocument.activeElement;
      return (
        dialogNode.contains(activeElement) &&
        isTextInputElement(activeElement)
      );
    }, [isEnabled, dialogNode]),
    isInputFocused = (0, reactForUseDialogKeyboardViewport.useSyncExternalStore)(
      subscribeToFocus,
      getIsInputFocused,
      (): boolean => false,
    );
  useKeyboardViewport(
    (isEnabled as boolean) && (isInputFocused || viewport !== null),
    setViewport,
  );
  let keyboardFrame = (0, reactForUseDialogKeyboardViewport.useMemo)(
      () => dialogKeyboardFrame(viewport),
      [viewport],
    ),
    ownedStylesRef = (0, reactForUseDialogKeyboardViewport.useRef)<DialogOwnedStyles | null>(null);
  useIsomorphicLayoutEffect((): void => {
    let staleOwned = ownedStylesRef.current;
    staleOwned !== null &&
      (staleOwned.node !== dialogNode || keyboardFrame === undefined) &&
      (restoreOwnedDialogStyles(staleOwned), (ownedStylesRef.current = null));
    if (dialogNode === null || keyboardFrame === undefined) return;
    let style = dialogNode.style,
      targetStyles: Record<string, string> = {
        top: keyboardFrame.top,
        "max-height": keyboardFrame.maxHeight,
        "min-height": "0px",
      },
      owned = ownedStylesRef.current;
    if (owned === null) {
      if (
        ComponentsTextLinkTopValues.some(
          (property) =>
            style.getPropertyValue(property) !== "",
        )
      )
        return;
      owned = {
        node: dialogNode,
        baseline: {
          top: readStyleProperty(style, "top"),
          "max-height": readStyleProperty(style, "max-height"),
          "min-height": readStyleProperty(style, "min-height"),
        },
        intended: {},
        written: {},
        cap: "",
      };
      ownedStylesRef.current = owned;
    } else {
      let hasForeignPositioning =
        ComponentsTextLinkBottomInsetTranslateValues.some(
          (property) =>
            style.getPropertyValue(property) !== "",
        );
      for (let property of ComponentsTextLinkTopMaxHeightMinHeightValues)
        if (
          !isOwnedImportantStyle(style, property, owned.written[property])
        ) {
          let currentValue = readStyleProperty(style, property);
          owned.baseline[property] = currentValue;
          property === "top" && currentValue.value !== "" && (hasForeignPositioning = true);
        }
      if (hasForeignPositioning) {
        restoreOwnedDialogStyles(owned);
        ownedStylesRef.current = null;
        return;
      }
    }
    for (let property of ComponentsTextLinkTopMaxHeightMinHeightValues)
      (owned.intended[property] !== targetStyles[property] ||
        !isOwnedImportantStyle(style, property, owned.written[property])) &&
        (style.setProperty(property, targetStyles[property], "important"),
        (owned.intended[property] = targetStyles[property]),
        (owned.written[property] = style.getPropertyValue(property)));
    if (owned.cap !== keyboardFrame.maxHeight) {
      owned.cap = keyboardFrame.maxHeight;
      let activeElement = dialogNode.ownerDocument.activeElement,
        defaultView = dialogNode.ownerDocument.defaultView;
      defaultView !== null &&
        activeElement instanceof defaultView.HTMLElement &&
        activeElement !== dialogNode &&
        dialogNode.contains(activeElement) &&
        scrollDialogInputIntoView(dialogNode, activeElement);
    }
  });
  useIsomorphicLayoutEffect(
    (): (() => void) => (): void => {
      ownedStylesRef.current !== null &&
        (restoreOwnedDialogStyles(ownedStylesRef.current), (ownedStylesRef.current = null));
    },
    [],
  );
  return setDialogNode;
}

export const TextLink = reactComponentsTextLink.forwardRef<
  HTMLAnchorElement,
  TextLinkProps
>(function TextLink(
  {
    className,
    children,
    icon,
    iconPosition = "end",
    external,
    inheritColor,
    render,
    "aria-describedby": ariaDescribedby,
    ...props
  },
  forwardedRef,
): React.ReactElement {
  let hasHref = "href" in props && props.href !== undefined,
    isDisabledContext = (0, reactComponentsTextLink.useContext)(
      DisabledContext,
    ),
    shouldInheritColor = inheritColor ?? isDisabledContext,
    externalMode =
      external &&
      !(
        hasHref &&
        !(0, reactComponentsTextLink.isValidElement)(render) &&
        isBlockedHref(
          props.href,
          sanitizeHref(props.href),
        )
      )
        ? external
        : false,
    target = hasHref
      ? (props.target ?? (externalMode ? "_blank" : undefined))
      : undefined,
    rel = hasHref
      ? (props.rel ??
        (externalMode &&
        target !== undefined &&
        !isNewBrowsingContext(target)
          ? getLinkRel(props.href, target)
          : undefined))
      : undefined,
    hintId = (0, reactComponentsTextLink.useId)(),
    newTabHint = (
      <span id={hintId} hidden={true} className={"sr-only"}>
        {useLabel("opensInNewTab", "(opens in new tab)")}
      </span>
    ),
    iconName =
      icon || (externalMode === "with-icon" ? "ArrowUpRight" : undefined),
    hasIcon = !!iconName,
    linkClassName = `${cn(hasIcon ? npm_clsx_Ea(inlineTextLinkClassName, icon ? "gap-[0.25em]" : "gap-0") : ComponentsTextLinkCss, shouldInheritColor && textLinkTransitionClassName)}`,
    linkBody = hasIcon ? (
      <jsxComponentsTextLink.Fragment>
        {iconPosition === "start" && (TextLinkIcon(iconName))}
        <span
          className={npm_clsx_Ea(
            ComponentsTextLinkClassNamesAlias,
            shouldInheritColor && textLinkColorTransitionClassName,
          )}
        >
          {children}
        </span>
        {iconPosition === "end" && (TextLinkIcon(iconName))}
        {externalMode && (newTabHint)}
      </jsxComponentsTextLink.Fragment>
    ) : externalMode ? (
      <jsxComponentsTextLink.Fragment>
        {children}
        {newTabHint}
      </jsxComponentsTextLink.Fragment>
    ) : (
      children
    ),
    bodyClassName = cn(
      linkClassName,
      "cursor-pointer",
      className,
    ),
    isDisabled = props.disabled ?? false;
  return (
    <LinkElement
      stamp={{
        "data-cds": "TextLink",
      }}
      forwardedRef={forwardedRef}
      linkInput={{
        href: hasHref ? props.href : undefined,
        routerOptions: hasHref ? props.routerOptions : undefined,
        target: target,
        rel: rel,
        download: hasHref ? props.download : undefined,
      }}
      render={render}
      body={linkBody}
      className={bodyClassName}
      actionClassName={cn(
        linkClassName,
        isDisabled ? "cursor-default opacity-disabled" : "cursor-pointer",
        className,
      )}
      actionDisabled={isDisabled}
      rest={{
        ...props,
        ...(shouldInheritColor && {
          "data-inherit-color": "",
        }),
        "aria-describedby":
          [ariaDescribedby, externalMode ? hintId : undefined]
            .filter(Boolean)
            .join(" ") || undefined,
      }}
    />
  );
});
TextLink.displayName = "TextLink";

/** TextLink 的样式与键盘避让常量已提升；依赖初始化保持原调用方的第一次调用时机。 */
export function initializeComponentsTextLink(): void {
  initializeClassNames();
  initializeLabelsProviderContext();
  initializeCdsLinks();
  initializeLinkTargetPatterns();
  initializeLinkRouter();
  initializeDisabledContext();
  initializeIconSizeMetrics();
  initializeLinkElement();
  initializeNpm_clsx_xh();
}
export function initializeDialogKeyboardViewport(): void {
  initializeHooksLayoutEffect();
  initializeSheetsKeyboardViewport();
}

export { reactComponentsTextLink, reactForUseDialogKeyboardViewport, jsxComponentsTextLink };

/** 保留启动调用，维持依赖模块初始化在原有顺序发生。 */
