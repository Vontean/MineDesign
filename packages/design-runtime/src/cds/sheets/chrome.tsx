import { uiMessage } from '@minedesign/contracts/ui-messages';
import { useUiLocale } from '../../ui-locale.ts';
import type {
  OverlayChangeDetails,
  SheetChrome,
  SheetFrameContext,
  SheetPopupResult,
  SheetRenderState,
  SheetStackState,
} from "../../contracts/ui";
import * as React from "react";
import * as jsxSheetsChrome from "react/jsx-runtime";
import { sheetFrameHeight } from "../dom/inert";
import { initializeHooksLayoutEffect, useIsomorphicLayoutEffect } from "../hooks/layout-effect";
import { initializeOverlaysAndroidCloseWatcher, useAndroidCloseWatcher } from "../overlays/android-close-watcher";
import { initializeSheetsKeyboardViewport, isTextInputElement } from "./keyboard-viewport";
import { getSheetFixedPosition, getSheetFrameStyle, initializeSheetsLayout, SheetsLayoutConstant, halfHeightFraction, SheetsLayoutCss, halfHeightViewportCss } from "./layout";
import { getInertPropsValue, initializeSheetsPopupStack, SheetPopupBridgeContext, SheetPopupContext, SheetStackContext, useSheetState } from "./popup-stack";
import { CdsSheetControlHeldAttribute, CdsSheetPressedAttribute, coveredSheetAttribute, initializeSheetsPresentation, sheetContainsTextInput, sheetNeedsScrolling, sheetScrollAttribute } from "./presentation";
import { clearSheetTransition, initializeSheetsStyles, initializeLabelsProviderContext, useLabel, useSheetPartProps } from "./styles";
import { cn, initializeClassNames } from "../theme/class-names";
import { getSizeAttribute, initializeCdsRoot, useCdsWindow } from "../theme/root";
import { initializeNpm_clsx_xh, npm_clsx_Ea } from "../../dependencies";

interface MeasuredFrame {
  contentHeight: number;
  written: number;
  chromeAtPin: number;
  chromeSettled: number;
  grows: boolean;
}
interface SheetChromeConfig {
  Handle: typeof SheetHandle;
  TitleBar: typeof SheetHeading;
  DismissButton: typeof SheetChromeButton;
  Body: typeof SheetBody;
}
interface SheetDismissButtonProps {
  as?: React.ElementType;
  onDismiss?: () => void;
  label?: string;
  className?: string;
  [property: string]: unknown;
}
interface SheetHeadingProps {
  leading?: React.ReactNode | false;
  title?: React.ReactNode | false;
}
const reactSheetsChrome = React;
const reactForUseSheetDismissal = React;
const reactForUseSheetPopupHost = React;
function SheetHandle({ drawPill = true }: { drawPill?: boolean }): React.ReactElement {
  useUiLocale();
  let handleProps = useSheetPartProps();
  return (
    <div
      aria-hidden={true}
      data-cds-sheet-handle={""}
      {...handleProps}
      className={
        "flex min-h-8 shrink-0 touch-none items-center justify-center select-none"
      }
    >
      <div
        className={npm_clsx_Ea(
          "h-1 w-9 rounded-full bg-border",
          !drawPill && "opacity-0",
        )}
      />
    </div>
  );
}
function SheetHeading({ leading, title }: SheetHeadingProps): React.ReactElement | null {
  useUiLocale();
  let headingProps = useSheetPartProps(),
    hasLeading: boolean = leading != null && leading !== false;
  return !hasLeading &&
    !(title != null && title !== false && title !== "") ? null : (
    <div
      {...headingProps}
      className={
        "order-first flex min-h-control shrink-0 touch-none items-center gap-xs px-1.5 pb-1 select-none"
      }
    >
      {hasLeading && (<span className={"-me-2.5 shrink-0"}>{leading}</span>)}
      <span
        aria-hidden={true}
        className={npm_clsx_Ea(
          "min-w-0 flex-1 truncate text-start text-heading font-semibold text-primary",
          !hasLeading && "ps-2.5",
        )}
      >
        {title}
      </span>
    </div>
  );
}
function SheetBody({
  className,
  children,
}: {
  className?: string;
  children?: React.ReactNode;
}): React.ReactElement {
  useUiLocale();
  return (
    <div
      className={cn(
        "flex min-h-0 flex-auto flex-col",
        className,
      )}
    >
      {children}
    </div>
  );
}
function useSheetTextFocus(
  element: HTMLElement | null,
  sheetFrame: SheetFrameContext | null,
): void {
  let setDetent = sheetFrame?.setDetent,
    holdTextEntryFocus = sheetFrame?.holdTextEntryFocus;
  React.useEffect((): (() => void) | void => {
    if (element === null || setDetent === undefined || holdTextEntryFocus === undefined)
      return;
    let releaseTextEntryFocus: (() => void) | null = null,
      holdFocus = (): void => {
        releaseTextEntryFocus === null && (releaseTextEntryFocus = holdTextEntryFocus());
      },
      releaseFocus = (): void => {
        releaseTextEntryFocus?.();
        releaseTextEntryFocus = null;
      },
      pointerDownTime = 0,
      isTextEntryTarget = (target?: EventTarget | null): boolean => {
        if (!(target instanceof Element)) return false;
        if (isTextInputElement(target)) return true;
        let ancestor = target.closest<HTMLElement>(
          '[data-cds="TextInput"], label',
        );
        if (ancestor === null) return false;
        let labelControl: Element | null =
          ancestor instanceof HTMLLabelElement ? ancestor.control : null;
        return (
          isTextInputElement(labelControl) ||
          ancestor.querySelector(
            'input:not([type=button],[type=checkbox],[type=radio],[type=range],[type=submit],[type=reset],[type=color],[type=file],[type=image],[type=hidden],[readonly]), textarea:not([readonly]), [contenteditable=""], [contenteditable="true"], [contenteditable="plaintext-only"]',
          ) !== null
        );
      },
      handlePointerDown = (event: PointerEvent): void => {
        isTextEntryTarget(event.target) && (pointerDownTime = event.timeStamp || Date.now());
      },
      handleFocusIn = (event: FocusEvent): void => {
        isTextInputElement(event.target as Element) &&
          (holdFocus(),
          pointerDownTime > 0 &&
            (event.timeStamp || Date.now()) - pointerDownTime < 1e3 &&
            ((pointerDownTime = 0), setDetent("tall")));
      },
      handleClick = (event: MouseEvent): void => {
        pointerDownTime > 0 && isTextEntryTarget(event.target) && ((pointerDownTime = 0), setDetent("tall"));
      },
      handleFocusOut = (event: FocusEvent): void => {
        isTextInputElement(event.target as Element) && releaseFocus();
      };
    element.addEventListener("pointerdown", handlePointerDown);
    element.addEventListener("focusin", handleFocusIn);
    element.addEventListener("focusout", handleFocusOut);
    element.addEventListener("click", handleClick);
    element.contains(element.ownerDocument.activeElement) &&
      isTextInputElement(element.ownerDocument.activeElement) &&
      holdFocus();
    return (): void => {
      element.removeEventListener("pointerdown", handlePointerDown);
      element.removeEventListener("focusin", handleFocusIn);
      element.removeEventListener("focusout", handleFocusOut);
      element.removeEventListener("click", handleClick);
      releaseFocus();
    };
  }, [element, setDetent, holdTextEntryFocus]);
}
function useCoveredSheetState(element: HTMLElement | null): void {
  React.useEffect((): (() => void) | void => {
    if (element === null) return;
    let ownerDocument = element.ownerDocument,
      heldControl: Element | null = null,
      clearPressed = (): void => {
        element.removeAttribute(CdsSheetPressedAttribute);
        heldControl?.removeAttribute(CdsSheetControlHeldAttribute);
        heldControl = null;
        ownerDocument.removeEventListener("click", clearPressed, true);
        ownerDocument.removeEventListener("pointercancel", clearPressed, true);
        ownerDocument.removeEventListener("keydown", clearPressed, true);
      },
      markPressed = (): void => {
        ownerDocument.addEventListener("click", clearPressed, true);
        ownerDocument.addEventListener("pointercancel", clearPressed, true);
        ownerDocument.addEventListener("keydown", clearPressed, true);
        element.setAttribute(CdsSheetPressedAttribute, "");
        let control = element.querySelector<HTMLElement>(
          "[data-cds-sheet-control]",
        );
        control?.matches(":focus-visible, [data-highlighted]") &&
          ((heldControl = control),
          control.setAttribute(CdsSheetControlHeldAttribute, ""));
      };
    element.addEventListener("pointerdown", markPressed, true);
    return (): void => {
      element.removeEventListener("pointerdown", markPressed, true);
      clearPressed();
    };
  }, [element]);
}
function sheetMutationIsScrollOnly(
  mutations: MutationRecord[] | undefined,
  isGrowing: boolean,
): boolean {
  if (!isGrowing) return false;
  let scrollSelector = `[${sheetScrollAttribute}]`,
    addedCount = 0,
    removedCount = 0;
  for (let mutation of mutations ?? []) {
    let target = mutation.target,
      mutationElement: Element | null =
        target.nodeType === Node.ELEMENT_NODE ? (target as Element) : (target.parentElement);
    if (mutationElement === null || mutationElement.closest(scrollSelector) === null) return false;
    addedCount += mutation.addedNodes.length;
    removedCount += mutation.removedNodes.length;
  }
  return addedCount > 0 && removedCount > 0 && removedCount <= addedCount;
}
function sheetNaturalHeight(element: Element): number {
  let height = element.getBoundingClientRect().height,
    scrollAreas: HTMLElement[] = Array.from(
      element.querySelectorAll<HTMLElement>(`[${sheetScrollAttribute}]`),
    );
  if (scrollAreas.length === 0) return height;
  let naturalHeight = height;
  for (let scrollArea of scrollAreas) {
    let firstElementChild = scrollArea.firstElementChild;
    for (
      ;
      firstElementChild !== null &&
      firstElementChild.getClientRects().length === 0;

    )
      firstElementChild = firstElementChild.nextElementSibling;
    let lastElementChild = scrollArea.lastElementChild;
    for (
      ;
      lastElementChild !== null &&
      lastElementChild.getClientRects().length === 0;

    )
      lastElementChild = lastElementChild.previousElementSibling;
    let computedStyle = element.ownerDocument.defaultView?.getComputedStyle(scrollArea),
      verticalPadding =
        parseFloat(computedStyle?.paddingTop ?? "0") +
        parseFloat(computedStyle?.paddingBottom ?? "0"),
      contentHeight =
        firstElementChild !== null && lastElementChild !== null
          ? lastElementChild.getBoundingClientRect().bottom -
            firstElementChild.getBoundingClientRect().top +
            verticalPadding
          : verticalPadding;
    naturalHeight += contentHeight - scrollArea.clientHeight;
  }
  return Math.max(0, naturalHeight);
}
function sheetScrollMetrics(sheetElement: HTMLElement): {
  visible: number;
  overflowContent: number;
} {
  let visibleHeight = 0,
    overflowContentHeight = 0;
  for (let value of Array.from(
    sheetElement.querySelectorAll<HTMLElement>(`[${sheetScrollAttribute}]`),
  )) {
    visibleHeight += value.clientHeight;
    value.scrollHeight > value.clientHeight + 1 &&
      (overflowContentHeight += value.scrollHeight);
  }
  return {
    visible: visibleHeight,
    overflowContent: overflowContentHeight,
  };
}
function sheetFocusedElementBottom(
  element: Element,
  focusedElement: Element | null,
): number {
  let defaultView = element.ownerDocument.defaultView;
  if (defaultView === null || focusedElement === null || !element.contains(focusedElement))
    return 0;
  let position = defaultView.getComputedStyle(focusedElement).position;
  if (position === "absolute" || position === "fixed") return 0;
  let overflow = 0,
    currentElement: Element | null = focusedElement;
  while (currentElement !== null && currentElement !== element) {
    let parentElement: Element | null = currentElement.parentElement;
    if (parentElement === null) break;
    let style = defaultView.getComputedStyle(parentElement),
      parentContentBottom =
        parentElement.getBoundingClientRect().bottom -
        parseFloat(style.paddingBottom) -
        parseFloat(style.borderBottomWidth),
      marginBottom = parseFloat(
        defaultView.getComputedStyle(currentElement).marginBottom,
      );
    overflow += Math.max(
      0,
      currentElement.getBoundingClientRect().bottom +
        Math.max(0, marginBottom) -
        parentContentBottom +
        parentElement.scrollTop,
    );
    currentElement = parentElement;
  }
  return overflow;
}
function useSheetDismissal(
  element: HTMLElement | null,
  sheetFrame: SheetFrameContext | null,
  isCovered: boolean,
): void {
  let isCoveredRef = React.useRef(isCovered);
  React.useEffect((): void => {
    isCoveredRef.current = isCovered;
  }, [isCovered]);
  let isOpen: boolean = sheetFrame?.open ?? false,
    dismiss = sheetFrame?.dismiss,
    treeId = sheetFrame?.treeId;
  React.useEffect((): (() => void) | void => {
    if (
      element === null ||
      !isOpen ||
      dismiss === undefined ||
      treeId === undefined
    )
      return;
    let ownerDocument = element.ownerDocument,
      defaultView = ownerDocument.defaultView,
      animationFrameId = 0,
      checkFocusLeft = (): void => {
        animationFrameId !== 0 ||
          defaultView === null ||
          (animationFrameId = defaultView.requestAnimationFrame((): void => {
            animationFrameId = 0;
            let activeElement = ownerDocument.activeElement;
            isCoveredRef.current ||
              activeElement === null ||
              activeElement === ownerDocument.body ||
              element.contains(activeElement) ||
              activeElement.closest(
                `[data-sheet-tree="${CSS.escape(treeId)}"]`,
              ) !== null ||
              activeElement.closest(
                '[aria-modal="true"], [data-cds="Dialog"]',
              ) === null ||
              dismiss();
          }));
      };
    element.addEventListener("focusout", checkFocusLeft);
    return (): void => {
      element.removeEventListener("focusout", checkFocusLeft);
      animationFrameId !== 0 && defaultView?.cancelAnimationFrame(animationFrameId);
    };
  }, [element, isOpen, dismiss, treeId]);
}
function sheetMeasuredFrame(
  sheetElement: HTMLElement,
  height: number,
  grows: boolean,
): MeasuredFrame {
  let roundedHeight = Math.round(height),
    chromeHeight = height - sheetScrollMetrics(sheetElement).visible;
  return {
    contentHeight: roundedHeight,
    written: roundedHeight,
    chromeAtPin: chromeHeight,
    chromeSettled: chromeHeight,
    grows: grows,
  };
}
function useSheetPopupHost(): SheetRenderState {
  "use no memo";

  let sheetState: SheetPopupResult<OverlayChangeDetails>["state"] = useSheetState(),
    [hasTextInput, setHasTextInput] = React.useState(false),
    hasTextInputRef = React.useRef(false),
    pinnedFrameRef = React.useRef<MeasuredFrame | null>(null),
    pinnedElementRef = React.useRef<HTMLElement | null>(null),
    updateHasTextInput = React.useCallback(
      (hasInput: boolean): void => {
        hasTextInputRef.current = hasInput;
        setHasTextInput(hasInput);
      },
      [],
    ),
    [sheetElement, setSheetElement] = React.useState<HTMLElement | null>(null),
    { sheet: isSheet } = sheetState,
    sheetFrame = React.useContext(
      SheetPopupContext,
    ),
    parentStack = React.useContext(
      SheetStackContext,
    ),
    sheetElementRef = React.useRef<HTMLElement | null>(null),
    pinHeight = sheetFrame?.pinHeight,
    setSheetRef = React.useCallback(
      (element: HTMLElement | null): void => {
        sheetElementRef.current = isSheet ? element : null;
        setSheetElement(isSheet ? element : null);
        (element === null || !isSheet) && updateHasTextInput(false);
        if (element !== null && isSheet) {
          let containsTextInput = sheetContainsTextInput(element);
          if (containsTextInput) {
            let textEntryHeight = `min(${halfHeightViewportCss}, ${SheetsLayoutCss})`;
            element.style.minHeight = textEntryHeight;
            element.style.maxHeight = textEntryHeight;
          }
          updateHasTextInput(containsTextInput);
          let height = element.getBoundingClientRect().height,
            needsScrolling = sheetNeedsScrolling(element);
          pinHeight?.(height, needsScrolling);
          pinnedElementRef.current !== element &&
            ((pinnedElementRef.current = element),
            (pinnedFrameRef.current = sheetMeasuredFrame(element, height, needsScrolling)));
        }
      },
      [isSheet, pinHeight, updateHasTextInput],
    ),
    frameHeight = sheetFrame?.height;
  useIsomorphicLayoutEffect((): void => {
    let current = sheetElementRef.current;
    if (!isSheet || frameHeight !== undefined || current === null) return;
    clearSheetTransition(current);
    let height = current.getBoundingClientRect().height,
      needsScrolling = sheetNeedsScrolling(current);
    pinHeight?.(height, needsScrolling);
    pinnedElementRef.current = current;
    pinnedFrameRef.current = sheetMeasuredFrame(current, height, needsScrolling);
  }, [isSheet, frameHeight, pinHeight]);
  let repinHeight = sheetFrame?.repinHeight,
    drag = sheetFrame?.drag,
    isOpen: boolean = sheetFrame?.open ?? false;
  React.useEffect((): (() => void) | void => {
    if (!isSheet || !isOpen || sheetElement === null || repinHeight === undefined)
      return;
    let defaultView = sheetElement.ownerDocument.defaultView;
    if (
      defaultView === null ||
      typeof defaultView.MutationObserver === "undefined"
    )
      return;
    let animationFrameId = 0,
      isGrowing = false,
      shouldRepin = false,
      observedControl: Element | null = null,
      resizeObserver: ResizeObserver | null =
        typeof defaultView.ResizeObserver === "undefined"
          ? null
          : new defaultView.ResizeObserver((): void => {
              scheduleMeasure();
            }),
      observeControl = (): void => {
        let element = sheetElement.querySelector<HTMLElement>(
          "[data-cds-sheet-control]",
        );
        element === observedControl ||
          resizeObserver === null ||
          (observedControl !== null && resizeObserver.unobserve(observedControl),
          (observedControl = element),
          element !== null && resizeObserver.observe(element));
      },
      measureAndRepin = (): void => {
        animationFrameId = 0;
        if (drag !== undefined && drag.get() !== null) {
          animationFrameId = defaultView.requestAnimationFrame(measureAndRepin);
          return;
        }
        observeControl();
        if (sheetContainsTextInput(sheetElement)) {
          hasTextInputRef.current ||
            (updateHasTextInput(true),
            repinHeight(
              defaultView.innerHeight * halfHeightFraction,
              true,
            ));
          shouldRepin = false;
          return;
        }
        let focusedBottom = sheetFocusedElementBottom(sheetElement, observedControl),
          scrollMetrics = sheetScrollMetrics(sheetElement),
          chromeHeight =
            sheetElement.getBoundingClientRect().height + focusedBottom - scrollMetrics.visible,
          maxHeight = defaultView.innerHeight * SheetsLayoutConstant;
        if (shouldRepin) {
          shouldRepin = false;
          let contentHeight = Math.round(
            Math.max(
              sheetNaturalHeight(sheetElement) + focusedBottom,
              scrollMetrics.overflowContent > 0
                ? chromeHeight + scrollMetrics.overflowContent
                : 0,
            ),
          );
          isGrowing = contentHeight > maxHeight;
          pinnedFrameRef.current = {
            contentHeight: contentHeight,
            written: Math.min(contentHeight, maxHeight),
            chromeAtPin: chromeHeight,
            chromeSettled: chromeHeight,
            grows: isGrowing,
          };
          repinHeight(Math.min(contentHeight, maxHeight), isGrowing);
          return;
        }
        let current = pinnedFrameRef.current;
        if (current === null || Math.abs(chromeHeight - current.chromeSettled) < 1)
          return;
        current.chromeSettled = chromeHeight;
        if (Math.abs(chromeHeight - current.chromeAtPin) < 1) {
          repinHeight(current.written, current.grows);
          return;
        }
        let grownContentHeight =
          current.contentHeight + chromeHeight - current.chromeAtPin;
        repinHeight(
          Math.min(grownContentHeight, maxHeight),
          grownContentHeight > maxHeight || current.grows,
        );
      },
      scheduleMeasure = (): void => {
        animationFrameId === 0 && (animationFrameId = defaultView.requestAnimationFrame(measureAndRepin));
      };
    observeControl();
    let mutationObserver = new defaultView.MutationObserver(
      (mutations: MutationRecord[]): void => {
        (animationFrameId !== 0 && shouldRepin) ||
          sheetMutationIsScrollOnly(mutations, isGrowing) ||
          ((shouldRepin = true), scheduleMeasure());
      },
    );
    mutationObserver.observe(sheetElement, {
      childList: true,
      subtree: true,
    });
    return (): void => {
      mutationObserver.disconnect();
      resizeObserver?.disconnect();
      animationFrameId !== 0 && defaultView.cancelAnimationFrame(animationFrameId);
      pinnedElementRef.current === sheetElement &&
        ((pinnedFrameRef.current = null), (pinnedElementRef.current = null));
    };
  }, [isSheet, isOpen, sheetElement, repinHeight, drag, updateHasTextInput]);
  useSheetTextFocus(sheetElement, sheetFrame);
  useCoveredSheetState(sheetElement);
  useSheetDismissal(sheetElement, sheetFrame, sheetState.covered);
  useAndroidCloseWatcher(
    isSheet && (sheetFrame?.open ?? false),
    sheetFrame?.dismiss,
  );
  let bridgeCover = React.useContext(
      SheetPopupBridgeContext,
    ),
    cdsWindow = useCdsWindow(),
    frameHeightPx = sheetFrameHeight(
      sheetFrame as unknown as { detent?: "tall" | "default"; height: number } | null,
      cdsWindow,
    ),
    stack: SheetStackState | null = React.useMemo(
      (): SheetStackState | null =>
        isSheet && bridgeCover !== null
          ? {
              depth: sheetState.depth,
              frameHeight: frameHeightPx,
              cover: bridgeCover,
            }
          : null,
      [isSheet, bridgeCover, sheetState.depth, frameHeightPx],
    ),
    isCovered: boolean = isSheet && sheetState.covered,
    isInert: boolean = isSheet && sheetState.inert,
    frameStyle = isSheet
      ? getSheetFrameStyle(sheetFrame, {
          floor: hasTextInput ? "half" : "content",
          parentFrameHeight: parentStack?.frameHeight,
        })
      : undefined;
  return {
    sheet: isSheet,
    concealed: false,
    chrome: SheetsChromeHandleTitleBarDismissButtonConfig,
    ref: setSheetRef,
    style: frameStyle,
    positionerStyle: isSheet
      ? getSheetFixedPosition(sheetFrame)
      : undefined,
    attrs: {
      ...(isSheet ? getSizeAttribute("lg") : {}),
      "data-presentation": isSheet ? "sheet" : undefined,
      "data-sheet-tree": isSheet ? sheetFrame?.treeId : undefined,
      [coveredSheetAttribute]: isCovered ? "" : undefined,
      "data-cds-sheet-depth": isSheet ? String(sheetState.depth) : undefined,
      "data-cds-sheet-detent": isSheet ? sheetFrame?.detent : undefined,
      "aria-hidden": isInert ? "true" : undefined,
      ...(isInert ? getInertPropsValue : {}),
    } as unknown as React.HTMLAttributes<HTMLElement>,
    frame: sheetFrame as unknown as SheetRenderState["frame"],
    state: sheetState,
    stack: stack as unknown as SheetRenderState["stack"],
  };
}
function MobileSheetsSheetPopupHost({
  children,
}: {
  children: (state: SheetRenderState) => React.ReactNode;
}): React.ReactNode {
  return children(useSheetPopupHost());
}
const SheetChromeButton = React.forwardRef<HTMLElement, SheetDismissButtonProps>(function (
  {
    as = "button",
    onDismiss: onDismiss,
    label: label,
    className: className,
    ...props
  }: SheetDismissButtonProps,
  forwardedRef: React.ForwardedRef<HTMLElement>,
): React.ReactElement {
  let defaultLabel = useLabel("close", "Close"),
    resolvedLabel = label ?? defaultLabel;
  const _Component = as;
  return (
    <_Component
      ref={forwardedRef}
      type={"button"}
      data-cds-sheet-control={""}
      onClick={onDismiss}
      {...props}
      className={cn(
        "cds-reset mx-1 mb-1 block shrink-0 rounded px-2 text-start text-body font-normal text-primary outline-none select-none focus-visible:bg-fill-ghost-hover focus-visible:outline-hidden [&:not(:focus-visible):not([data-cds-sheet-control-held])]:sr-only",
        "min-h-control",
        className,
      )}
    >
      {resolvedLabel}
    </_Component>
  );
});
const SheetsChromeHandleTitleBarDismissButtonConfig: SheetChromeConfig = {
  Handle: SheetHandle,
  TitleBar: SheetHeading,
  DismissButton: SheetChromeButton,
  Body: SheetBody,
};
/** 保留给调用方在各自初始化阶段调用。 */
function initializeSheetsChrome(): void {
  initializeClassNames();
  initializeLabelsProviderContext();
  initializeSheetsStyles();
  initializeNpm_clsx_xh();
}
/** 保留给调用方在各自初始化阶段调用。 */
function initializeSheetDismissalReact(): void {
  initializeSheetsKeyboardViewport();
  initializeSheetsPresentation();
}
/** 保留给调用方在各自初始化阶段调用。 */
function initializeSheetPopupHostHook(): void {
  initializeHooksLayoutEffect();
  initializeCdsRoot();
  initializeOverlaysAndroidCloseWatcher();
  initializeSheetsLayout();
  initializeSheetsPresentation();
  initializeSheetsPopupStack();
  initializeSheetsStyles();
  initializeSheetsChrome();
  initializeSheetDismissalReact();
}
export {
  initializeSheetsChrome,
  initializeSheetDismissalReact,
  initializeSheetPopupHostHook,
  jsxSheetsChrome,
  MobileSheetsSheetPopupHost,
  reactSheetsChrome,
  reactForUseSheetDismissal,
  reactForUseSheetPopupHost,
  SheetBody,
  SheetChromeButton,
  sheetFocusedElementBottom,
  SheetHandle,
  SheetHeading,
  sheetMeasuredFrame,
  sheetMutationIsScrollOnly,
  sheetNaturalHeight,
  SheetsChromeHandleTitleBarDismissButtonConfig,
  sheetScrollMetrics,
  useCoveredSheetState,
  useSheetDismissal,
  useSheetPopupHost,
  useSheetTextFocus,
};
