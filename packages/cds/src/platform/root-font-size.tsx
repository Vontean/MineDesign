import { useUiLocale } from "../hooks/use-ui-locale";
import type { Density, DesignStyle, SurfaceBackground } from "../contracts/ui";
import type * as React from "react";
import * as reactPlatformRootFontSize from "react";
import * as jsxPlatformRootFontSize from "react/jsx-runtime";
import * as jsxForIconFontMetadata from "react/jsx-runtime";
import * as reactForUseRootFontSize from "react";
import { ensureDocumentInputObserver, initializeDomInputObservation } from "../dom/input-observation";
import { DisabledContext, handleModalCatcherDismissal, initializeActivityVisibilityContext, initializeDisabledContext, initializeDomEventRestoreState, initializeDomRefComposition, preventModalCatcherMouseFocus, preventModalCatcherPointerFocus, useCloseOnHiddenActivity, useMergedRefs } from "../dom/ref-composition";
import { cn, initializeClassNames } from "../theme/class-names";
import { initializeExperimentalTheme, useThemeId } from "../theme/experimental-theme";
import { DensityContextAlias, PageBackgroundContext, RootPresenceContext, initializeCdsRoot, monoFontOverrideStyle, pageBackgroundStyle, useCdsFont, useCdsLabels, useColorMode, useDensity, useLocale, usePageBackground, usePlatform } from "../theme/root";
import { iconFontMetadata, type IconFontMetadata } from "./icon-font-metadata";
import { rootRemScaleProperty, scaleCssPixels } from "./scale-css-pixels";

export { rootRemScaleProperty, scaleCssPixels } from "./scale-css-pixels";

export { iconFontMetadata, type IconFontMetadata } from "./icon-font-metadata";

/** 骨架屏共享的动作状态；由 Skeleton 组件创建并放进上下文。 */
export interface SkeletonMotionStore {
  getSnapshot(): { shown: boolean };
  subscribe(listener: () => void): () => void;
  markShown(): void;
  reset(): void;
}

export const SkeletonDecorativeContext = reactPlatformRootFontSize.createContext(false);
export const SkeletonElementContext = reactPlatformRootFontSize.createContext<"div" | "span">("div");
export const PlatformRootFontSizeContext = reactPlatformRootFontSize.createContext<number | null>(null);
export const SkeletonMotionContext = reactPlatformRootFontSize.createContext<SkeletonMotionStore | null>(null);

export const PlatformRootFontSizeConstant = 16;
export const PlatformRootFontSizeCss = `calc(${PlatformRootFontSizeConstant}rem * var(${rootRemScaleProperty}, 1))`;
export const rootFontSizeProbeStyle = `position:fixed;top:0;left:0;width:${PlatformRootFontSizeCss};min-width:0;max-width:none;height:0;font-size:${PlatformRootFontSizeCss};-webkit-text-size-adjust:none;text-size-adjust:none;visibility:hidden;pointer-events:none;`;
export const CdsRootFontSizeProbeAttribute = "data-cds-root-font-size-probe";

export let PlatformRootFontSizeIsConnectedRemoveState: HTMLElement | null = null;
export let rootFontSizeObserver: ResizeObserver | null = null;
export let rootFontSizeSnapshot: number | null = null;
export const rootFontSizeSubscribers = new Set<() => void>();

function ResetSkeletonContext({ children }: React.PropsWithChildren): React.ReactElement {
  useUiLocale();
  return (
    <SkeletonDecorativeContext.Provider value={false}>
      <SkeletonElementContext.Provider value={"div"}>
        <SkeletonMotionContext.Provider value={null}>
          <PlatformRootFontSizeContext.Provider value={null}>
            {children}
          </PlatformRootFontSizeContext.Provider>
        </SkeletonMotionContext.Provider>
      </SkeletonElementContext.Provider>
    </SkeletonDecorativeContext.Provider>
  );
}

interface PopupSurfaceProps extends React.PropsWithChildren {
  className?: string;
  style?: DesignStyle;
  surface?: SurfaceBackground | (string & {});
  density?: Density | (string & {});
  companionModalCatcher?: boolean;
  closeOnActivityHide?: boolean;
}

function PopupSurface({
  children,
  className,
  style,
  surface,
  density,
  companionModalCatcher: isCompanionModalCatcher = false,
  closeOnActivityHide = false,
}: PopupSurfaceProps): React.ReactElement {
  useUiLocale();
  let value = useCloseOnHiddenActivity(closeOnActivityHide),
    mergedRef = useMergedRefs(ensureDocumentInputObserver, value),
    inheritedDensity: Density = useDensity(),
    effectiveDensity: Density | (string & {}) = density ?? inheritedDensity,
    colorMode: string | undefined = useColorMode(),
    themeId: string | undefined = useThemeId(),
    platform: string = usePlatform(),
    locale: string | undefined = useLocale(),
    cdsFont: string | null | undefined = useCdsFont(),
    cdsLabels = useCdsLabels(),
    inheritedPageBackground: string | undefined = usePageBackground(),
    effectivePageBackground: string | undefined = surface ?? inheritedPageBackground,
    surfaceStyle: DesignStyle | undefined =
      effectivePageBackground || cdsFont !== undefined || style
        ? {
            ...pageBackgroundStyle(effectivePageBackground),
            ...monoFontOverrideStyle(cdsFont),
            ...style,
          }
        : undefined;
  return (
    <div
      ref={mergedRef}
      className={cn("cds-root pointer-events-auto", className)}
      data-cds-portal={""}
      data-density={effectiveDensity}
      data-mode={colorMode}
      data-cds-theme={themeId}
      data-platform={platform}
      data-font={locale}
      data-page-bg={cdsLabels}
      style={surfaceStyle}
      onPointerDown={
        isCompanionModalCatcher
          ? preventModalCatcherPointerFocus
          : undefined
      }
      onMouseDown={
        isCompanionModalCatcher
          ? preventModalCatcherMouseFocus
          : undefined
      }
      onDragStart={
        isCompanionModalCatcher
          ? handleModalCatcherDismissal
          : undefined
      }
    >
      <DensityContextAlias.Provider value={effectiveDensity as Density}>
        <PageBackgroundContext.Provider value={effectivePageBackground}>
          <RootPresenceContext.Provider value={true}>
            <DisabledContext.Provider value={false}>
              <ResetSkeletonContext>{children}</ResetSkeletonContext>
            </DisabledContext.Provider>
          </RootPresenceContext.Provider>
        </PageBackgroundContext.Provider>
      </DensityContextAlias.Provider>
    </div>
  );
}

function rootFontSizeProbe(): HTMLElement {
  (PlatformRootFontSizeIsConnectedRemoveState === null ||
    !PlatformRootFontSizeIsConnectedRemoveState.isConnected) &&
    (PlatformRootFontSizeIsConnectedRemoveState !== null &&
      (rootFontSizeObserver?.unobserve(
        PlatformRootFontSizeIsConnectedRemoveState,
      ),
      PlatformRootFontSizeIsConnectedRemoveState.remove()),
    (PlatformRootFontSizeIsConnectedRemoveState =
      document.documentElement.querySelector<HTMLElement>(
        `:scope > [${CdsRootFontSizeProbeAttribute}]`,
      ) ?? document.createElement("div")),
    PlatformRootFontSizeIsConnectedRemoveState.setAttribute(
      "aria-hidden",
      "true",
    ),
    PlatformRootFontSizeIsConnectedRemoveState.setAttribute(
      CdsRootFontSizeProbeAttribute,
      "",
    ),
    (PlatformRootFontSizeIsConnectedRemoveState.style.cssText =
      rootFontSizeProbeStyle),
    PlatformRootFontSizeIsConnectedRemoveState.isConnected ||
      document.documentElement.appendChild(
        PlatformRootFontSizeIsConnectedRemoveState,
      ),
    rootFontSizeObserver?.observe(
      PlatformRootFontSizeIsConnectedRemoveState,
    ));
  return PlatformRootFontSizeIsConnectedRemoveState;
}

function measureRootRemScale(probe: HTMLElement): number {
  let fontSizeMatch = /^([\d.]+)px$/.exec(
      getComputedStyle(probe).fontSize,
    ),
    scale =
      fontSizeMatch === null
        ? NaN
        : Number(fontSizeMatch[1]) / PlatformRootFontSizeConstant;
  return scale > 0
    ? scale
    : parseFloat(
        getComputedStyle(document.documentElement).fontSize,
      ) || 16;
}

function readRootFontSize(): number {
  return typeof document === "undefined"
    ? 16
    : measureRootRemScale(rootFontSizeProbe());
}

function getRootFontSizeSnapshot(): number {
  rootFontSizeSnapshot ??= readRootFontSize();
  return rootFontSizeSnapshot;
}

function getServerRootFontSize(): number {
  return 16;
}

function subscribeRootFontSize(onRootFontSizeChange: () => void): () => void {
  rootFontSizeSubscribers.add(onRootFontSizeChange);
  if (
    rootFontSizeObserver === null &&
    typeof document !== "undefined" &&
    typeof ResizeObserver !== "undefined"
  ) {
    let value = rootFontSizeProbe();
    rootFontSizeObserver = new ResizeObserver(() => {
      let currentRootFontSize = readRootFontSize();
      if (currentRootFontSize !== rootFontSizeSnapshot) {
        rootFontSizeSnapshot = currentRootFontSize;
        for (let notifySubscriber of rootFontSizeSubscribers) notifySubscriber();
      }
    });
    rootFontSizeObserver.observe(value);
  }
  return () => {
    rootFontSizeSubscribers.delete(onRootFontSizeChange);
    rootFontSizeSubscribers.size === 0 &&
      (rootFontSizeObserver?.disconnect(),
      (rootFontSizeObserver = null),
      (rootFontSizeSnapshot = null));
  };
}

function useRootFontSize(): number {
  return (0, reactForUseRootFontSize.useSyncExternalStore)(
    subscribeRootFontSize,
    getRootFontSizeSnapshot,
    getServerRootFontSize,
  );
}

/** 字体探针与图标元数据已提升；依赖初始化保持原调用方的第一次调用时机。 */
export function initializePlatformRootFontSize(): void {}
export function initializeRootFontSizeHooks(): void {
  initializeDomInputObservation();
  initializeExperimentalTheme();
  initializeClassNames();
  initializeCdsRoot();
  initializeActivityVisibilityContext();
  initializeDomEventRestoreState();
  initializeDisabledContext();
  initializeDomRefComposition();
  initializePlatformRootFontSize();
}
export function initializeRootFontScaleProbe(): void {}
export function initializeIconFontMetadata(): void {}

export {
  getRootFontSizeSnapshot,
  getServerRootFontSize,
  jsxPlatformRootFontSize,
  jsxForIconFontMetadata,
  measureRootRemScale,
  PopupSurface,
  reactPlatformRootFontSize,
  reactForUseRootFontSize,
  readRootFontSize,
  ResetSkeletonContext,
  rootFontSizeProbe,
  subscribeRootFontSize,
  useRootFontSize,
};

/** 保留启动调用，维持依赖模块初始化在原有顺序发生。 */
