import { useUiLocale } from '../../ui-locale.ts';
/** Restored application module; prepare first, initialize in original order. */
import type * as React from "react";
import type { Density } from "@minedesign/cds/contracts/ui";
import { reactCanvasMeasurements } from "../../canvas/measurements";
import { load_react_jsx_runtime } from "../../dependencies";
import { reactToolbarPrimitives, ToolbarPrimitivesLabel, ToolbarPrimitivesMediaQuery } from "./primitives";
import { toModuleNamespace } from "../../module-helpers";

var jsxToolbarLayout: typeof import("react/jsx-runtime") & { default: typeof import("react/jsx-runtime") };

/** 工具栏可见性判断的选项。 */
interface ToolbarVisibilityOptions {
  skip?: (element: Element) => boolean;
  pinFixed?: boolean;
}
const ToolbarLayoutLimit = 1e3;
const ToolbarLayoutConstant = 896;
const touchPinWidthThreshold = 1072;
const ToolbarLayoutLabel = "[hidden], [aria-hidden='true'], [data-quiet], [data-tb-paddle], [data-tb-fade], .tb-divider";
const visibleToolbarContentSelector = "button, input, select, textarea, a[href], img, svg, video, canvas, [data-cds]:not([data-cds='Surface']), [data-tb-status], [data-tb-shows]";
const ToolbarLayoutPresentationNoneGroupSet = new Set([
  "presentation",
  "none",
  "group",
  "toolbar",
  "separator",
  "region",
]);
const ToolbarLayoutMatches = (element: Element): boolean =>
  element.matches(".tb-sync-dot, [data-tb-save]");
const ToolbarLayoutHasAttribute = (
  element: Element,
  attributeName: string,
  enabled: boolean,
): void => {
  enabled !== element.hasAttribute(attributeName) &&
    element.toggleAttribute(attributeName, enabled);
};
const minYieldContentWidth = 48;
function useToolbarMediaQuery(query: string): boolean {
  let value = (0, reactToolbarPrimitives.useCallback)(
    (listener: (event: MediaQueryListEvent) => void): (() => void) => {
      if (typeof matchMedia != "function") return (): void => {};
      let mediaQuery = matchMedia(query);
      mediaQuery.addEventListener("change", listener);
      return (): void => mediaQuery.removeEventListener("change", listener);
    },
    [query],
  );
  return (0, reactToolbarPrimitives.useSyncExternalStore)(
    value,
    () =>
      typeof matchMedia == "function" && matchMedia(query).matches,
    () => false,
  );
}
function useTouchToolbar() {
  return useToolbarMediaQuery(ToolbarPrimitivesMediaQuery);
}
function usePhoneCanvas() {
  return useToolbarMediaQuery(ToolbarPrimitivesLabel);
}
function hasVisibleToolbarContent(
  element: Element,
  visibilityOptions: ToolbarVisibilityOptions = {},
): boolean {
  let attribute = element.getAttribute("role");
  if (
    visibilityOptions.skip?.(element) ||
    (visibilityOptions.pinFixed && element.classList.contains("tb-pin-scroll"))
  )
    return false;
  if (element.hasAttribute("data-tb-shows") && !element.closest("[hidden]"))
    return true;
  if (element.matches(ToolbarLayoutLabel) || attribute === "separator")
    return false;
  if (
    element.matches(visibleToolbarContentSelector) ||
    (attribute !== null &&
      !ToolbarLayoutPresentationNoneGroupSet.has(attribute))
  )
    return true;
  for (let value of element.childNodes as NodeListOf<ChildNode>)
    if (
      (value.nodeType === 3 && value.textContent?.trim()) ||
      // 运行时保证：nodeType === 1 即元素节点。
      (value.nodeType === 1 && hasVisibleToolbarContent(value as Element, visibilityOptions))
    )
      return true;
  return false;
}
function visibleToolbarSeatCount(
  element: Element,
  visibilityOptions?: ToolbarVisibilityOptions,
): number {
  let index = 0;
  for (let value of element.children)
    index += value.matches("[data-tb-seat], .contents")
      ? visibleToolbarSeatCount(value, visibilityOptions)
      : hasVisibleToolbarContent(value, visibilityOptions)
        ? 1
        : 0;
  return index;
}
function updateToolbarEmptySlots(element: Element) {
  let state = {
    pinFixed: element.hasAttribute("data-pin-fixed"),
  };
  for (let value of element.querySelectorAll(
    ".tb-slot, .tb-tail, .tb-publish",
  ))
    ToolbarLayoutHasAttribute(
      value,
      "data-tb-empty",
      !hasVisibleToolbarContent(value, state),
    );
  for (let value of element.querySelectorAll(".tb-tail"))
    ToolbarLayoutHasAttribute(
      value,
      "data-tb-only-dot",
      !hasVisibleToolbarContent(value, {
        ...state,
        skip: ToolbarLayoutMatches,
      }),
    );
  for (let value of element.querySelectorAll(".tb-publish"))
    ToolbarLayoutHasAttribute(
      value,
      "data-tb-has-save",
      [...value.querySelectorAll("[data-tb-save]")].some(
        (childElement: Element): boolean => hasVisibleToolbarContent(childElement, state),
      ),
    );
  for (let value of element.querySelectorAll(".tb-card"))
    ToolbarLayoutHasAttribute(
      value,
      "data-tb-empty",
      !hasVisibleToolbarContent(value, state),
    );
  let startCard = element.querySelector(".tb-card-start");
  if (startCard) {
    let index = 0;
    for (let value of startCard.querySelectorAll(
      ".tb-scroll > .tb-slot",
    ))
      index += visibleToolbarSeatCount(value, state);
    ToolbarLayoutHasAttribute(startCard, "data-tb-floor", index >= 3);
  }
}
function updateToolbarPinnedWords(element: Element) {
  let scrollContainer = element.querySelector(".tb-scroll");
  if (!scrollContainer) return;
  if (!scrollContainer.querySelector(".tb-lock-words"))
    return scrollContainer.removeAttribute("data-tb-lock-words");
  if (scrollContainer.scrollLeft > 1 && !scrollContainer.hasAttribute("data-tb-lock-words"))
    return;
  let yieldContainer = scrollContainer.querySelector(".tb-yields"),
    value = yieldContainer ? "yield" : "";
  scrollContainer.getAttribute("data-tb-lock-words") !== value &&
    scrollContainer.setAttribute("data-tb-lock-words", value);
  let hasOverflow =
    yieldContainer != null &&
    yieldContainer.clientWidth < minYieldContentWidth &&
    yieldContainer.scrollWidth > yieldContainer.clientWidth;
  (scrollContainer.scrollWidth > scrollContainer.clientWidth + 1 || hasOverflow) &&
    scrollContainer.removeAttribute("data-tb-lock-words");
}
function toolbarDensity(density: Density = "compact"): Density {
  return useTouchToolbar() ? "comfortable" : density;
}
function useToolbarOverlaySize(): [number, React.Dispatch<React.SetStateAction<HTMLElement | null>>, number] {
  let [value, setOverlayHeight]: [number, React.Dispatch<React.SetStateAction<number>>] = (0,
    reactCanvasMeasurements.useState)(0),
    [isOverlayVisible, setOverlayVisible]: [number, React.Dispatch<React.SetStateAction<number>>] = (0, reactCanvasMeasurements.useState)(
      0,
    ),
    [toolbarRoot, setToolbarRoot]: [HTMLElement | null, React.Dispatch<React.SetStateAction<HTMLElement | null>>] = (0, reactCanvasMeasurements.useState)<HTMLElement | null>(
      null,
    );
  (0, reactCanvasMeasurements.useLayoutEffect)(() => {
    let overlayRoot = null;
    for (
      let parentElement = toolbarRoot?.parentElement;
      parentElement && !overlayRoot;
      parentElement = parentElement.parentElement
    )
      overlayRoot = parentElement.querySelector(":scope > .tb-root");
    if (!toolbarRoot || !overlayRoot) {
      setOverlayHeight(0);
      setOverlayVisible(0);
      return;
    }
    let overlayElement = overlayRoot,
      callback = () => {
        if (!overlayElement.hasAttribute("data-tb-overlay")) {
          setOverlayHeight(0);
          setOverlayVisible(0);
          return;
        }
        let bounds = overlayElement.getBoundingClientRect();
        setOverlayHeight(
          Math.max(
            0,
            Math.round(bounds.bottom - toolbarRoot.getBoundingClientRect().top),
          ),
        );
        let cards: number[] = [...overlayElement.querySelectorAll(".tb-card")]
          .map((card: Element): DOMRect => card.getBoundingClientRect())
          .filter((card: DOMRect): boolean => card.width > 0)
          .flatMap(
            (rect: DOMRect): number[] => [
              rect.left - bounds.left,
              bounds.right - rect.right,
            ],
          );
        setOverlayVisible(
          cards.length > 0
            ? Math.max(0, Math.round(Math.min(...cards)))
            : 0,
        );
      };
    callback();
    let resizeObserver =
      typeof MutationObserver === "undefined"
        ? null
        : new MutationObserver(callback);
    resizeObserver?.observe(overlayElement, {
      attributes: true,
      attributeFilter: ["data-tb-overlay"],
    });
    let mutationObserver =
      typeof ResizeObserver === "undefined"
        ? null
        : new ResizeObserver(callback);
    mutationObserver?.observe(overlayElement);
    mutationObserver?.observe(toolbarRoot);
    return () => {
      resizeObserver?.disconnect();
      mutationObserver?.disconnect();
    };
  }, [toolbarRoot]);
  return [value, setToolbarRoot, isOverlayVisible];
}
function toolbarOverlayHeight(element: Element) {
  return (
    parseFloat(getComputedStyle(element).getPropertyValue("--tb-overlay-h")) ||
    0
  );
}
function ToolbarDivider(): React.JSX.Element {
  useUiLocale();
  return (
    <span
      aria-hidden={"true"}
      className={
        "tb-divider mx-0.5 h-[18px] w-px shrink-0 self-center bg-border-line"
      }
    />
  );
}
export {
  hasVisibleToolbarContent,
  jsxToolbarLayout,
  toolbarDensity,
  ToolbarDivider,
  ToolbarLayoutConstant,
  touchPinWidthThreshold,
  ToolbarLayoutHasAttribute,
  ToolbarLayoutLabel,
  visibleToolbarContentSelector,
  ToolbarLayoutLimit,
  minYieldContentWidth,
  ToolbarLayoutMatches,
  ToolbarLayoutPresentationNoneGroupSet,
  toolbarOverlayHeight,
  updateToolbarEmptySlots,
  updateToolbarPinnedWords,
  usePhoneCanvas,
  useToolbarMediaQuery,
  useToolbarOverlaySize,
  useTouchToolbar,
  visibleToolbarSeatCount,
};
// 保留 install（spec 例外 ① 懒加载：经 load_react_jsx_runtime 取得 React 运行时命名空间，须在启动注入 React 后执行）
export function installEditorToolbarLayout(): () => void {
  return () => {
    jsxToolbarLayout = toModuleNamespace(
      load_react_jsx_runtime(),
      1,
    );
  };
}
