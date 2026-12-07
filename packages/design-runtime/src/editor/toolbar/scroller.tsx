import { uiMessage } from '@minedesign/contracts/ui-messages';
import { useUiLocale } from '../../ui-locale.ts';
/** Restored application module; prepare first, initialize in original order. */
import type * as React from "react";
import { reactCanvasMeasurements } from "../../canvas/measurements";
import { Button } from "@minedesign/cds/button/button";
import { getFocusableElements } from "../chrome/menu-item";
import { joinClassNames } from "../chrome/overlay-state";
import { clearEscapeReleaseSuppression } from "../chrome/popover";
import { jsxToolbarLayout, updateToolbarPinnedWords, useTouchToolbar } from "./layout";

const ToolbarScrollerClassNames = "absolute inset-y-0 z-10 flex w-6 items-center justify-center pointer-coarse:w-10";
function toolbarScrollPosition(
  direction: number,
  scrollPosition: number,
  viewportWidth: number,
  contentWidth: number,
  edgePadding: number,
): number {
  let maxScroll = Math.max(0, contentWidth - viewportWidth),
    step = Math.max(viewportWidth - 2 * edgePadding, 48),
    nextPosition = scrollPosition + direction * step;
  direction === 1 && maxScroll - nextPosition <= edgePadding && (nextPosition = maxScroll);
  direction === -1 && nextPosition <= edgePadding && (nextPosition = 0);
  return Math.min(maxScroll, Math.max(0, nextPosition));
}
function isKeyboardFocused(element: Element): boolean {
  try {
    return element.matches(":focus-visible");
  } catch {
    return false;
  }
}
/** 滚动按钮的属性。 */
interface ToolbarScrollPaddleProps {
  dir: number;
  onPress: (keyboardNavigation?: boolean) => void;
  onLetGo: () => void;
}
function ToolbarScrollPaddle({
  dir: dir,
  onPress: onPress,
  onLetGo: onLetGo,
}: ToolbarScrollPaddleProps): React.JSX.Element {
  useUiLocale();
  let value: string =
    dir === -1 ? uiMessage("inspector.scroller.scrollToolbarLeft") : uiMessage("inspector.scroller.scrollToolbarRight");
  return (
    <div
      data-tb-paddle={""}
      onClick={(event: React.MouseEvent<HTMLDivElement>): void => onPress(event.detail === 0)}
      className={joinClassNames(
        ToolbarScrollerClassNames,
        dir === -1 ? "left-0" : "right-0",
      )}
    >
      <Button
        iconOnly={true}
        size={"xs"}
        variant={"ghost"}
        icon={dir === -1 ? "CaretLeft" : "CaretRight"}
        aria-label={value}
        tooltip={false}
        onBlur={onLetGo}
        onPointerDown={onLetGo}
      />
    </div>
  );
}
/** 工具栏滚动区的属性。 */
interface ToolbarScrollerProps {
  leading?: React.ReactNode;
  revealLeading?: string | null;
  children?: React.ReactNode;
}
function ToolbarScroller({
  leading: leading,
  revealLeading: revealLeading,
  children: children,
}: ToolbarScrollerProps): React.JSX.Element {
  useUiLocale();
  let value: { current: HTMLDivElement | null } = (0, reactCanvasMeasurements.useRef)(null),
    scrollerRef: { current: HTMLDivElement | null } = (0, reactCanvasMeasurements.useRef)(null),
    [hasLeadingOverflow, setLeadingOverflow]: [boolean, React.Dispatch<React.SetStateAction<boolean>>] = (0, reactCanvasMeasurements.useState)(
      false,
    ),
    [hasTrailingOverflow, setTrailingOverflow]: [boolean, React.Dispatch<React.SetStateAction<boolean>>] = (0, reactCanvasMeasurements.useState)(
      false,
    ),
    isTouchToolbar: boolean = useTouchToolbar(),
    revealLeadingRef: { current: string | null | undefined } = (0, reactCanvasMeasurements.useRef)(undefined),
    isKeyboardNavigationRef: { current: boolean } = (0, reactCanvasMeasurements.useRef)(false),
    isPointerNavigationRef: { current: boolean } = (0, reactCanvasMeasurements.useRef)(false);
  (0, reactCanvasMeasurements.useEffect)(() => {
    revealLeading != null &&
      revealLeading !== revealLeadingRef.current &&
      value.current?.scrollTo({
        left: 0,
        behavior: "smooth",
      });
    revealLeadingRef.current = revealLeading;
  }, [revealLeading]);
  let scheduleUpdate = (0,
  reactCanvasMeasurements.useCallback)((): void => {
    let current: HTMLDivElement | null = value.current;
    if (!current) return;
    let hasScrolledLeft: boolean =
        (scrollerRef.current?.clientWidth ?? current.clientWidth) >=
        (isTouchToolbar ? 80 : 48),
      hasScrolledRight: boolean = hasScrolledLeft && current.scrollLeft > 1,
      isAtEnd: boolean =
        hasScrolledLeft &&
        current.scrollLeft + current.clientWidth < current.scrollWidth - 1,
      scrollContainer: HTMLDivElement | null = scrollerRef.current,
      activeElement: Element | null = current.ownerDocument.activeElement,
      paddle: Element | null | undefined = activeElement?.closest("[data-tb-paddle]");
    if (
      scrollContainer &&
      activeElement &&
      paddle?.parentElement === scrollContainer &&
      (isKeyboardNavigationRef.current || isKeyboardFocused(activeElement))
    ) {
      let isLastPaddle: boolean = paddle === scrollContainer.lastElementChild;
      if (!(isLastPaddle ? isAtEnd : hasScrolledRight)) {
        let focusableElements: HTMLElement[] = getFocusableElements(current);
        isPointerNavigationRef.current = true;
        try {
          for (let element of (isLastPaddle
            ? focusableElements.reverse()
            : focusableElements))
            if (
              !element.hasAttribute("data-base-ui-focus-guard") &&
              (element.focus({
                preventScroll: true,
              }),
              !paddle.contains(current.ownerDocument.activeElement))
            ) {
              clearEscapeReleaseSuppression();
              break;
            }
        } finally {
          isPointerNavigationRef.current = false;
        }
      }
    }
    setLeadingOverflow(hasScrolledRight);
    setTrailingOverflow(isAtEnd);
  }, [isTouchToolbar]);
  (0, reactCanvasMeasurements.useEffect)(() => {
    let current: HTMLDivElement | null = value.current;
    if (!current) return;
    scheduleUpdate();
    let ancestor: Element | null = current.closest(".tb-root"),
      index: number = 0,
      observer: ResizeObserver = new ResizeObserver(() => {
        scheduleUpdate();
        cancelAnimationFrame(index);
        ancestor &&
          (index = requestAnimationFrame(
            (): void => updateToolbarPinnedWords(ancestor!),
          ));
      });
    observer.observe(current);
    for (let child of current.children)
      observer.observe(child);
    let endCard: Element | null | undefined = ancestor?.querySelector(".tb-card-end");
    ancestor && observer.observe(ancestor);
    endCard && observer.observe(endCard);
    let handleWheel = (event: WheelEvent): void => {
      if (
        (event.ctrlKey && current.closest("[data-tb-overlay]")) ||
        current.scrollWidth <= current.clientWidth
      )
        return;
      let wheelDelta =
        Math.abs(event.deltaX) > Math.abs(event.deltaY)
          ? event.deltaX
          : event.deltaY;
      wheelDelta !== 0 &&
        ((current.scrollLeft += wheelDelta), event.preventDefault());
    };
    current.addEventListener("wheel", handleWheel, {
      passive: false,
    });
    let handleFocusIn = (event: FocusEvent): void => {
      let target: EventTarget | null = event.target,
        scrollContainer = scrollerRef.current;
      if (
        !scrollContainer ||
        isPointerNavigationRef.current ||
        !(target instanceof Element) ||
        target.hasAttribute("data-base-ui-focus-guard") ||
        !isKeyboardFocused(target)
      )
        return;
      let bounds = target.getBoundingClientRect();
      if (bounds.width <= 1) return;
      let containerBounds = scrollContainer.getBoundingClientRect(),
        getPaddleBounds = (selector: string): number =>
          scrollContainer.querySelector(":scope > " + selector)?.getBoundingClientRect()
            .width ?? 0,
        paddleWidth = getPaddleBounds("[data-tb-paddle]"),
        edgeOffset =
          containerBounds.width - 2 * (paddleWidth + getPaddleBounds("[data-tb-fade]")) >=
          bounds.width
            ? paddleWidth + getPaddleBounds("[data-tb-fade]")
            : paddleWidth,
        visibleStart = containerBounds.left + edgeOffset,
        visibleEnd = containerBounds.right - edgeOffset,
        scrollDelta =
          bounds.left < visibleStart || bounds.width > visibleEnd - visibleStart
            ? bounds.left - visibleStart
            : bounds.right > visibleEnd
              ? bounds.right - visibleEnd
              : 0;
      if (Math.round(scrollDelta) === 0) return;
      let maxScroll = current.scrollWidth - current.clientWidth,
        targetScroll = current.scrollLeft + scrollDelta;
      targetScroll <= edgeOffset && bounds.right - scrollDelta + targetScroll <= visibleEnd
        ? (targetScroll = 0)
        : maxScroll - targetScroll <= edgeOffset &&
          bounds.left - scrollDelta - (maxScroll - targetScroll) >= visibleStart &&
          (targetScroll = maxScroll);
      current.scrollLeft = Math.round(targetScroll);
    };
    current.addEventListener("focusin", handleFocusIn);
    return () => {
      cancelAnimationFrame(index);
      observer.disconnect();
      current.removeEventListener("wheel", handleWheel);
      current.removeEventListener("focusin", handleFocusIn);
    };
  }, [scheduleUpdate]);
  let callback = () => {
      isKeyboardNavigationRef.current = false;
    },
    scrollBy = (direction: number, keyboardNavigation?: boolean): void => {
      let current: HTMLDivElement | null = value.current;
      if (!current) return;
      let leadingPaddle = scrollerRef.current?.querySelector<HTMLElement>(
          ":scope > [data-tb-paddle]",
        ),
        trailingPaddle = scrollerRef.current?.querySelector<HTMLElement>(
          ":scope > span[aria-hidden]",
        ),
        scrollStep =
          (leadingPaddle?.offsetWidth ?? 24) + (trailingPaddle?.offsetWidth ?? 24),
        viewportWidth: number = scrollerRef.current?.clientWidth ?? current.clientWidth,
        availableWidth: number = current.clientWidth - viewportWidth;
      isKeyboardNavigationRef.current = keyboardNavigation!;
      current.scrollTo({
        left: toolbarScrollPosition(
          direction,
          current.scrollLeft,
          viewportWidth,
          current.scrollWidth - availableWidth,
          scrollStep,
        ),
        behavior: "smooth",
      });
    };
  return (
    <div
      ref={scrollerRef}
      className={"relative flex min-w-0 flex-1 items-center self-stretch"}
    >
      <div
        ref={value}
        onScroll={scheduleUpdate}
        className={
          "tb-scroll flex min-w-0 flex-1 items-center gap-1 self-stretch overflow-x-auto pointer-coarse:gap-1.5"
        }
      >
        {leading != null ? (<span
            data-tb-cluster={""}
            className={
              "tb-slot flex shrink-0 items-center gap-1 pointer-coarse:gap-1.5"
            }
          >
            {leading}
          </span>) : (null)}
        <div
          className={
            "tb-slot flex min-w-max items-center gap-1 pointer-coarse:gap-1.5"
          }
        >
          {children}
        </div>
      </div>
      {hasLeadingOverflow ? (<jsxToolbarLayout.Fragment>
          <ToolbarScrollPaddle
            dir={-1}
            onPress={(event?: boolean): void => scrollBy(-1, event)}
            onLetGo={callback}
          />
          <span
            aria-hidden={"true"}
            data-tb-fade={"start"}
            className={
              "pointer-events-none absolute inset-y-0 left-6 z-10 w-6 pointer-coarse:left-10"
            }
          />
        </jsxToolbarLayout.Fragment>) : (null)}
      {hasTrailingOverflow ? (<jsxToolbarLayout.Fragment>
          <span
            aria-hidden={"true"}
            data-tb-fade={"end"}
            className={
              "pointer-events-none absolute inset-y-0 right-6 z-10 w-6 pointer-coarse:right-10"
            }
          />
          <ToolbarScrollPaddle
            dir={1}
            onPress={(event?: boolean): void => scrollBy(1, event)}
            onLetGo={callback}
          />
        </jsxToolbarLayout.Fragment>) : (null)}
    </div>
  );
}
export {
  isKeyboardFocused,
  ToolbarScroller,
  ToolbarScrollerClassNames,
  ToolbarScrollPaddle,
  toolbarScrollPosition,
};
