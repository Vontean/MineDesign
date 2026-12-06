import * as reactPlatformReducedMotion from "react";

export const reducedMotionMediaQuery = "(prefers-reduced-motion: reduce)";
export const reducedMotionAttribute = "data-reduce-motion";
export const DurationSheetValue = "duration-sheet";
export const PlatformReducedMotionCss = `${DurationSheetValue} ease-out motion-reduce:transition-none`;
export const PlatformReducedMotionClassNames = "rounded-t-card rounded-b-none";
export const bottomSheetPanelClassName = `group/sheet relative w-full min-w-0 max-w-none overflow-hidden ${PlatformReducedMotionClassNames} pb-[max(env(safe-area-inset-bottom),0.5rem)] transition-[translate,height,scale] ${PlatformReducedMotionCss} [&_[data-cds-sheet-scroll]]:overscroll-contain [&[data-cds-sheet-pressed]_[data-cds-sheet-scroll]]:[scroll-padding-block:0px]`;
export const PlatformReducedMotionLabel = "calc(100% + 1.5rem)";
export const sheetDrillContentClassName = `flex min-h-0 flex-1 flex-col transition-[translate] ${PlatformReducedMotionCss} group-data-[cds-sheet-drilled]/sheet:-translate-x-full rtl:group-data-[cds-sheet-drilled]/sheet:translate-x-full`;
export const sheetBackdropClassName = `draggable-none fixed inset-0 bg-backdrop transition-opacity ${PlatformReducedMotionCss} data-[starting-style]:opacity-0 data-[ending-style]:opacity-0`;
export const transparentBackdropClassName =
  "draggable-none fixed inset-0 bg-transparent";
export const sheetOverscrollFillClassName =
  "after:pointer-events-none after:absolute after:inset-x-0 after:top-full after:h-[100dvh] after:bg-surface-3";
export const ClipPathInset00200vh0Value = "[clip-path:inset(0_0_-200vh_0)]";
export const sheetHeaderClassName =
  "[&_[role=separator]]:-mx-1 [&_[role=separator]]:mt-0";

/** 动效常量已提升为模块声明，保留空初始化供旧调用方使用。 */
export function initializePlatformReducedMotion(): void {}
export function initializeSheetMotionClassNames(): void {}
export { reactPlatformReducedMotion };
