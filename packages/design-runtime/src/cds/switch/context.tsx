import type { FlipGeometry, FlipIndicatorState } from "@minedesign/cds/contracts/ui";
import type * as React from "react";
import * as reactSwitchContext from "react";
import { prefersReducedMotion } from "../sheets/popup-stack";

export const HeldValue = "held";
export const SwitchContextConstant = 1e3;
export const SwitchContextElementCache = new WeakMap<HTMLElement, Animation>();
export const FlipIndicatorContext =
  reactSwitchContext.createContext<FlipIndicatorState | null>(null);
export const CdsStashedAttribute = "data-cds-stashed";
export const TabsMenuTriggerValue = "tabs-menu-trigger";
export const TabsMenuLabelValue = "tabs-menu-label";

/** 翻转指示器常量已提升为模块声明，保留空初始化供旧调用方使用。 */
export function initializeSwitchContext(): void {}
export function initializeFlipIndicatorContext(): void {}
function animateFlipIndicator(
  indicator: HTMLElement,
  container: Element,
  targetGeometry: FlipGeometry | null,
  {
    correction: isCorrection = false,
  }: {
    correction?: boolean;
  } = {},
): void {
  if (targetGeometry === null || targetGeometry.width <= 0) {
    cancelElementAnimations(indicator);
    indicator.style.visibility = "";
    indicator.style.willChange = "";
    delete indicator.dataset.flipAt;
    return;
  }
  let flipKey = `${targetGeometry.left},${targetGeometry.width}`,
    flipAt = indicator.dataset.flipAt;
  if (flipAt === flipKey) return;
  let bounds = indicator.getBoundingClientRect(),
    left = container.getBoundingClientRect().left,
    computedStyle = getComputedStyle(indicator),
    durationMs = cssTimeMilliseconds(computedStyle, "--cds-dur-base"),
    easing = computedStyle.getPropertyValue("--cds-ease-snap").trim() || "linear",
    hasAlpha = backgroundHasAlpha(computedStyle),
    isCorrectionOnly = isCorrection && !hasRunningAnimations(indicator);
  cancelElementAnimations(indicator);
  indicator.dataset.flipAt = flipKey;
  indicator.style.width = `${targetGeometry.width}px`;
  indicator.style.transform = `translateX(${targetGeometry.left}px)`;
  indicator.style.visibility = "inherit";
  hasAlpha || (indicator.style.willChange = "");
  if (
    !(
      flipAt === undefined ||
      !supportsElementAnimations(indicator) ||
      prefersReducedMotion()
    ) &&
    !isCorrectionOnly
  )
    try {
      indicator.animate(
        {
          transform: [
            `translateX(${bounds.left - left}px) scaleX(${bounds.width / targetGeometry.width})`,
            `translateX(${targetGeometry.left}px) scaleX(1)`,
          ],
        },
        {
          duration: durationMs,
          easing: easing,
        },
      );
      durationMs > 0 && setTransformWillChange(indicator, hasAlpha);
    } catch {}
}
function cssTimeMilliseconds(
  style: CSSStyleDeclaration,
  propertyName: string,
): number {
  let value = style.getPropertyValue(propertyName).trim(),
    unitMultiplier = value.endsWith("ms") ? 1 : value.endsWith("s") ? 1e3 : 0;
  return Math.max(0, parseFloat(value) * unitMultiplier) || 0;
}
function supportsElementAnimations(element: Element): boolean {
  return (
    typeof element.animate == "function" &&
    typeof element.getAnimations == "function"
  );
}
function backgroundHasAlpha(style: CSSStyleDeclaration): boolean {
  return /^rgba\(|\//.test(style.backgroundColor);
}
function setTransformWillChange(element: HTMLElement, hasAlpha: boolean): void {
  element.style.willChange = hasAlpha ? "transform" : "";
}
function hasRunningAnimations(element: Element): boolean {
  return (
    supportsElementAnimations(element) &&
    element.getAnimations().some((animation) => animation.playState === "running")
  );
}
function cancelElementAnimations(element: Element): void {
  if (supportsElementAnimations(element))
    for (let value of element.getAnimations()) value.cancel();
}
function hasFlipAnimation(indicator: HTMLElement): boolean {
  return indicator.dataset.flipAt !== undefined;
}
function seekFlipAnimation(
  indicator: HTMLElement,
  progress: number,
  readGeometries: () => readonly FlipGeometry[],
): void {
  if (
    !Number.isFinite(progress) ||
    !hasFlipAnimation(indicator) ||
    !supportsElementAnimations(indicator)
  )
    return;
  let entry = SwitchContextElementCache.get(indicator);
  if (entry?.playState !== "paused") {
    let value = readGeometries();
    if (value.length < 2 || value.some((geometry) => geometry.width <= 0)) return;
    let targetWidth = parseFloat(indicator.style.width),
      hasAlpha = backgroundHasAlpha(getComputedStyle(indicator));
    entry = indicator.animate(
      value.map((geometry) => ({
        transform: `translateX(${geometry.left}px) scaleX(${geometry.width / targetWidth})`,
      })),
      {
        duration: (value.length - 1) * SwitchContextConstant,
        fill: "both",
      },
    );
    entry.pause();
    setTransformWillChange(indicator, hasAlpha);
    SwitchContextElementCache.set(indicator, entry);
    indicator.dataset.flipAt = HeldValue;
  }
  entry.currentTime = progress * SwitchContextConstant;
}
function isFlipIndicatorEntering(indicator: HTMLElement): boolean {
  return indicator.dataset.flipAt === HeldValue;
}
function useFlipIndicatorContext(): FlipIndicatorState | null {
  return (0, reactSwitchContext.useContext)(FlipIndicatorContext);
}
function preventRepeatedEnter(
  event: Pick<React.KeyboardEvent, "repeat" | "key" | "preventDefault">,
): void {
  event.repeat && event.key === "Enter" && event.preventDefault();
}
export {
  animateFlipIndicator,
  backgroundHasAlpha,
  cancelElementAnimations,
  cssTimeMilliseconds,
  hasFlipAnimation,
  hasRunningAnimations,
  isFlipIndicatorEntering,
  preventRepeatedEnter,
  seekFlipAnimation,
  setTransformWillChange,
  supportsElementAnimations,
  useFlipIndicatorContext,
};
