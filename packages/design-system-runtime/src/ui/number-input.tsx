import { isHtmlElement } from "./interactions";
import { applyTabFlexCorrection, parsePixelCssValue } from "./tabs";

const findBarListenerWindows: WeakSet<Document> = new WeakSet();
function isUnwrappedHorizontalFlex(element: HTMLElement) {
  let value = getComputedStyle(element);
  return (
    value.display.endsWith("flex") &&
    !value.flexDirection.startsWith("column") &&
    !value.flexWrap.startsWith("wrap")
  );
}
function getInnerElementWidth(element: HTMLElement) {
  let value = getComputedStyle(element);
  return (
    element.getBoundingClientRect().width -
    (Number.parseFloat(value.paddingLeft) || 0) -
    (Number.parseFloat(value.paddingRight) || 0) -
    (Number.parseFloat(value.borderLeftWidth) || 0) -
    (Number.parseFloat(value.borderRightWidth) || 0)
  );
}
function getTabOverflowWidth(
  container: HTMLElement,
  tabList: HTMLElement,
  tabWidth: number,
) {
  return (
    tabWidth +
    measureVisibleSiblingWidth(
      container,
      tabList,
      Number.parseFloat(getComputedStyle(container).columnGap) || 0,
    )
  );
}
function measureVisibleSiblingWidth(
  container: HTMLElement,
  excludedElement: HTMLElement,
  gap: number,
) {
  let index = 0;
  for (let value of Array.from<Element>(container.children)) {
    if (value === excludedElement || !isHtmlElement(value)) {
      continue;
    }
    let childStyle = getComputedStyle(value);
    if (
      childStyle.position === "absolute" ||
      childStyle.position === "fixed" ||
      childStyle.display === "none"
    ) {
      continue;
    }
    if (childStyle.display === "contents") {
      index += measureVisibleSiblingWidth(
        value as HTMLElement,
        excludedElement,
        gap,
      );
      continue;
    }
    if (childStyle.flexShrink === "0" && childStyle.flexGrow === "0") {
      index += value.getBoundingClientRect().width + gap;
      continue;
    }
    let flexBasis: number = parsePixelCssValue(childStyle.flexBasis),
      attribute = value.getAttribute("style"),
      cssText = (value as HTMLElement).style.cssText;
    (value as HTMLElement).style.flex = "0 0 auto";
    (value as HTMLElement).style.width = "min-content";
    let width = value.getBoundingClientRect().width;
    applyTabFlexCorrection(value, attribute, cssText);
    index += Math.max(width, flexBasis) + gap;
  }
  return index;
}
export {
  findBarListenerWindows,
  getInnerElementWidth,
  getTabOverflowWidth,
  isUnwrappedHorizontalFlex,
  measureVisibleSiblingWidth,
};
