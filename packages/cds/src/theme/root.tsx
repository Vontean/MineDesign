import { useUiLocale } from "../hooks/use-ui-locale";
import type {
  BrowserWindow,
  ColorMode,
  ControlSize,
  Density,
  DesignStyle,
  LabelResolver,
} from "../contracts/ui";
import type * as React from "react";
import * as reactThemeRoot from "react";
import * as jsxThemeRoot from "react/jsx-runtime";
import { initializeDomInputObservation, observeDocumentInput } from "../dom/input-observation";
import { accentColorNames, getOwnerWindow, initializeAccentColorNames, initializeDomOwnerWindow } from "../dom/owner-window";
import { initializeHooksLayoutEffect, useIsomorphicLayoutEffect } from "../hooks/layout-effect";
import { coarsePointerMediaQuery, useWindowMediaQuery } from "../hooks/media-query";
import { initializeLinkRouter, LinkRouterContext, useLinkRouter, type LinkRouter } from "../links";
import { detectRuntimePlatform, initializePlatformRuntime } from "../platform/runtime";
import { initializeMobileSheetPreload, useMobileSheetPreload } from "../sheets/lazy-loader";
import { initializeLabelsProviderContext, LabelsProviderContext } from "../sheets/styles";
import { cn, initializeClassNames } from "./class-names";
import { ExperimentalThemeContext, initializeExperimentalTheme, useExperimentalTheme, type ExperimentalThemeSettings } from "./experimental-theme";
import { useRender as npm_useRender_LL } from "@base-ui/react/use-render";

export type RuntimePlatform = "web" | "desktop";
export type ThemeModeSetting = ColorMode | "auto" | "system";

export interface ColorModeStore {
  setElement(element: Element | null): void;
  subscribe(listener: () => void): () => void;
  getSnapshot(): ColorMode | undefined;
  getServerSnapshot(): ColorMode | undefined;
  getAttrSnapshot(): string | undefined;
  getServerAttrSnapshot(): string | undefined;
  getSettingSnapshot(): string | undefined;
  getServerSettingSnapshot(): string | undefined;
}

interface ColorModeState {
  mode: ThemeModeSetting | undefined;
  scope: ColorModeStore;
}

export interface CdsExperimentalSettings {
  densityOverride?: Density;
  naturalImageTiles?: boolean;
  theme?: ExperimentalThemeSettings;
}

export interface CdsRootProps extends React.PropsWithChildren {
  density?: Density;
  mode?: ThemeModeSetting;
  platform?: RuntimePlatform;
  font?: string;
  fontMono?: string | null;
  pageBackground?: string;
  locale?: string;
  router?: LinkRouter;
  labels?: LabelResolver;
  experimental?: CdsExperimentalSettings;
  render?: React.ReactNode;
  className?: string;
  /** 触屏（pointer: coarse）时改用 comfortable 密度。 */
  densityFromCoarsePointer?: boolean;
  /** 是否在触屏设备预载移动端 Sheet 组件。 */
  preloadMobileSheets?: boolean;
}

export let stylesheetsInspected = false;
export const ThemeRootMediaQuery = "(prefers-color-scheme: dark)";
export const ThemeRootCompactComfortableConfig: Record<Density, number> = {
  compact: 2,
  comfortable: 4,
};
export const ThemeRootXsSmBaseConfig = {
  xs: -2,
  sm: -1,
  base: 0,
  lg: 1,
} as Record<ControlSize, number>;
export const ThemeRootHandler = (): (() => void) => () => {};
export const ThemeRootDefaultText = (): RuntimePlatform => "web";
export const ThemeRootSurface0Surface1Surface2Set = new Set([
  "surface-0",
  "surface-1",
  "surface-2",
  "surface-3",
  "fill-accent",
]);
export let ThemeRootFromEntriesValue: DesignStyle = {};

export const DensityContext = reactThemeRoot.createContext<Density>("comfortable");
export const DensityContextAlias = DensityContext;
export const ColorModeContext = reactThemeRoot.createContext<ColorModeStore | undefined>(undefined);
export const PlatformContext = reactThemeRoot.createContext<RuntimePlatform | undefined>(undefined);
export const LocaleContext = reactThemeRoot.createContext<string | undefined>(undefined);
export const FontContext = reactThemeRoot.createContext<string | null | undefined>(undefined);
export const LabelsContext = reactThemeRoot.createContext<string | undefined>(undefined);
export const ThemeRootContext = reactThemeRoot.createContext<boolean | undefined>(undefined);
export const themeDensityOverrideContext = reactThemeRoot.createContext<Density | undefined>(undefined);
export const PageBackgroundContext = reactThemeRoot.createContext<string | undefined>(undefined);
export const ExperimentalSettingsContext = reactThemeRoot.createContext<string | undefined>(undefined);
export const RootElementContext = reactThemeRoot.createContext<HTMLElement | undefined>(undefined);
export const OverlayRootContext = reactThemeRoot.createContext<HTMLElement | undefined>(undefined);
export const RootPresenceContext = reactThemeRoot.createContext(false);

export const defaultColorModeStore: ColorModeStore = {
  setElement: (): void => {},
  subscribe: (): (() => void) => () => {},
  getSnapshot: (): undefined => undefined,
  getServerSnapshot: (): undefined => undefined,
  getAttrSnapshot: (): undefined => undefined,
  getServerAttrSnapshot: (): undefined => undefined,
  getSettingSnapshot: (): undefined => undefined,
  getServerSettingSnapshot: (): undefined => undefined,
};

export function rootUsesCdsFont(element: Element): boolean {
  return (
    element === element.ownerDocument.documentElement &&
    (element as HTMLElement).style.fontSize.includes("--cds-font-size-body")
  );
}

export function inspectCdsStylesheets(): void {
  if (!(stylesheetsInspected || typeof document === "undefined")) {
    stylesheetsInspected = true;
    try {
      let items: string[] = [],
        values = new Set<string>(),
        callback = (layerName?: string | null): void => {
          if (!layerName) return;
          let rootLayerName = layerName.split(".")[0] ?? layerName;
          values.has(rootLayerName) || (values.add(rootLayerName), items.push(rootLayerName));
        },
        collectLayers = (styleSheet?: CSSStyleSheet): void => {
          let cssRules: CSSRuleList;
          try {
            cssRules = styleSheet!.cssRules;
          } catch {
            return;
          }
          for (let rule of cssRules) {
            let name = rule.constructor.name;
            if (name === "CSSLayerStatementRule") {
              let layeredRule = rule as CSSRule & { nameList?: string[] };
              for (let nestedLayerName of layeredRule.nameList as string[])
                callback(nestedLayerName);
            } else if (name === "CSSLayerBlockRule") {
              callback((rule as CSSRule & { name?: string }).name);
            } else if (name === "CSSImportRule") {
              let importRule = rule as CSSImportRule;
              callback(importRule.layerName);
              importRule.styleSheet && collectLayers(importRule.styleSheet);
            }
          }
        };
      for (let styleSheet of document.styleSheets)
        collectLayers(styleSheet);
      let value = items.indexOf("utilities");
      if (value === -1) return;
      let cardIndex = items.indexOf("cds-card");
      (cardIndex === -1 || cardIndex > value) &&
        console.error(
          "cds: the `cds-card` cascade layer is " +
            (cardIndex === -1 ? "not declared" : "declared after `utilities`") +
            " in this document, so Card's stretched-link lift rules outrank consumer positioning utilities \u2014 `absolute`/`z-*` on interactive children inside <Card> will silently lose, and a `backgroundClassName` surface override stops applying, since the fill layer's resting color and hover step sit in the same layer and must rank below consumer utilities to be overridable. Fix: add `@layer cds-card;` before the `@import \"tailwindcss\"` line in this app's Tailwind entry CSS (see packages/cds/src/component-base.css \xA7 cds-card).",
        );
    } catch {}
  }
}

export function getSizeAttribute(size?: ControlSize): {
  "data-size"?: Exclude<ControlSize, "base">;
} {
  return size && size !== "base"
    ? {
        "data-size": size,
      }
    : {};
}

export function getControlSizeRank(density: Density, size?: ControlSize): number {
  let value =
    ThemeRootCompactComfortableConfig[density] +
    ThemeRootXsSmBaseConfig[size ?? "base"];
  return value < 1 ? 1 : value > 5 ? 5 : value;
}

export function normalizeThemeModeSetting(
  setting?: string | null,
): ThemeModeSetting | undefined {
  return setting === "dark" || setting === "light"
    ? setting
    : setting === "auto" || setting === "system"
      ? "system"
      : undefined;
}

export function createColorModeStore(
  modeSetting?: ThemeModeSetting,
): ColorModeStore {
  let value: Element | null = null,
    inheritedMode: string | null =
      modeSetting === undefined && typeof document !== "undefined"
        ? document.documentElement.getAttribute("data-mode")
        : null,
    callback = (): ThemeModeSetting | undefined => modeSetting ?? normalizeThemeModeSetting(inheritedMode),
    toMode = (isDark: boolean): ColorMode =>
      isDark ? "dark" : "light",
    mediaQuery: MediaQueryList | undefined,
    systemMode: ColorMode | undefined,
    flag = false,
    initMediaQuery = (): void => {
      flag ||
        ((flag = true),
        (mediaQuery =
          modeSetting !== "light" &&
          modeSetting !== "dark" &&
          typeof window !== "undefined" &&
          typeof window.matchMedia == "function"
            ? window.matchMedia(ThemeRootMediaQuery)
            : undefined),
        (systemMode = mediaQuery ? toMode(mediaQuery.matches) : undefined));
    },
    readInheritedMode = (): void => {
      value &&
        (inheritedMode =
          value.closest("[data-mode]")?.getAttribute("data-mode") ??
          (value.isConnected
            ? null
            : document.documentElement.getAttribute(
                "data-mode",
              )));
    },
    toExplicitMode = (mode?: string): ColorMode | undefined =>
      mode === "light" || mode === "dark" ? mode : undefined,
    values = new Set<() => void>(),
    notifyListeners = (): void =>
      values.forEach((listener) => listener()),
    hasPendingNotify = false,
    startListening = (): (() => void) => {
      let items: (() => void)[] = [];
      initMediaQuery();
      let mediaQueryList = mediaQuery;
      if (mediaQueryList) {
        let handleMediaChange = (): void => {
          systemMode = toMode(mediaQueryList.matches);
          notifyListeners();
        };
        mediaQueryList.addEventListener("change", handleMediaChange);
        items.push(
          (): void => mediaQueryList.removeEventListener("change", handleMediaChange),
        );
        let nextSystemMode = toMode(mediaQueryList.matches);
        nextSystemMode !== systemMode && ((systemMode = nextSystemMode), (hasPendingNotify = true));
      }
      if (modeSetting === undefined && typeof MutationObserver !== "undefined") {
        let previousInherited = inheritedMode;
        readInheritedMode();
        inheritedMode !== previousInherited && (hasPendingNotify = true);
        let observer = new MutationObserver((): void => {
          let observedPrevious = inheritedMode;
          readInheritedMode();
          inheritedMode !== observedPrevious && notifyListeners();
        });
        observer.observe(document.documentElement, {
          attributes: true,
          attributeFilter: ["data-mode"],
          subtree: true,
        });
        items.push((): void => observer.disconnect());
      }
      hasPendingNotify && ((hasPendingNotify = false), queueMicrotask(notifyListeners));
      return (): void =>
        items.forEach((cleanup) => cleanup());
    },
    stopListening: (() => void) | undefined;
  return {
    setElement: (element: Element | null): void => {
      value = element;
      if (modeSetting === undefined && element !== null) {
        let previousInherited = inheritedMode;
        readInheritedMode();
        inheritedMode !== previousInherited && values.size === 0 && (hasPendingNotify = true);
        notifyListeners();
      }
    },
    subscribe: (listener: () => void): (() => void) => (
      values.size === 0 && (stopListening = startListening()),
      values.add(listener),
      (): void => {
        values.delete(listener);
        values.size === 0 && (stopListening?.(), (stopListening = undefined));
      }
    ),
    getSnapshot: (): ColorMode | undefined => (
      initMediaQuery(),
      toExplicitMode(callback()) ?? systemMode
    ),
    getServerSnapshot: (): ColorMode | undefined => toExplicitMode(modeSetting),
    getAttrSnapshot: (): string | undefined => (
      initMediaQuery(),
      modeSetting !== undefined ? (toExplicitMode(modeSetting) ?? systemMode ?? modeSetting) : undefined
    ),
    getServerAttrSnapshot: (): string | undefined => modeSetting,
    getSettingSnapshot: (): string | undefined => callback(),
    getServerSettingSnapshot: (): string | undefined => modeSetting,
  };
}

export function useCdsLabels(): string | undefined {
  return (0, reactThemeRoot.useContext)(LabelsContext);
}

export function useDensity(): Density {
  return (0, reactThemeRoot.useContext)(DensityContext);
}

export function useResolvedColorMode(): ColorMode {
  return useColorMode() ?? "light";
}

export function useColorMode(): ColorMode | undefined {
  let value =
    (0, reactThemeRoot.useContext)(ColorModeContext) ?? defaultColorModeStore;
  return (0, reactThemeRoot.useSyncExternalStore)(
    value.subscribe,
    value.getSnapshot,
    value.getServerSnapshot,
  );
}

export function usePlatform(): RuntimePlatform {
  return (0, reactThemeRoot.useContext)(PlatformContext) ?? "web";
}

export function useLocale(): string | undefined {
  return (0, reactThemeRoot.useContext)(LocaleContext);
}

export function useCdsFont(): string | null | undefined {
  return (0, reactThemeRoot.useContext)(FontContext);
}

export function monoFontOverrideStyle(fontMono?: string | null): DesignStyle {
  if (fontMono === null)
    return {
      "--cds-font-mono-override": "initial",
    };
  let value = fontMono?.trim();
  return value
    ? {
        "--cds-font-mono-override": `"${value
            .replaceAll(/[\u0000-\u001f\u007f]/g, "")
            .replaceAll("\\", "\\\\")
            .replaceAll('"', '\\"')}",`,
      }
    : {};
}

export function usePageBackground(): string | undefined {
  return (0, reactThemeRoot.useContext)(PageBackgroundContext);
}

export function pageBackgroundStyle(pageBackground?: string): DesignStyle {
  return pageBackground
    ? {
        "--cds-page-bg": isBackgroundToken(pageBackground)
          ? `var(--cds-${pageBackground})`
          : sanitizeBackgroundValue(pageBackground),
        ...(isFillBackgroundToken(pageBackground) ? ThemeRootFromEntriesValue : {}),
      }
    : {};
}

export function isFillBackgroundToken(token: string): boolean {
  return isBackgroundToken(token) && token.startsWith("fill-");
}

export function sanitizeBackgroundValue(cssValue: string): string {
  return cssValue.replaceAll(/[\u0000-\u001f\u007f;{}*]/g, "");
}

export function isBackgroundToken(token: string): boolean {
  return ThemeRootSurface0Surface1Surface2Set.has(token);
}

export function useExperimentalSettings(): string | undefined {
  return (0, reactThemeRoot.useContext)(ExperimentalSettingsContext);
}

export function useCdsRootElement(): HTMLElement | undefined {
  return (0, reactThemeRoot.useContext)(RootElementContext);
}

export function useOverlayRoot(): HTMLElement | undefined {
  let value = (0, reactThemeRoot.useContext)(RootElementContext),
    overlayRoot = (0, reactThemeRoot.useContext)(OverlayRootContext),
    hasRootPresence = (0, reactThemeRoot.useContext)(RootPresenceContext);
  return value ?? (hasRootPresence ? undefined : overlayRoot);
}

export function useCdsWindow(): BrowserWindow | undefined {
  return getOwnerWindow(
    (0, reactThemeRoot.useContext)(RootElementContext),
  ) as BrowserWindow | undefined;
}

export function CdsRoot({
  density,
  mode,
  platform,
  font,
  fontMono,
  pageBackground,
  locale,
  router,
  labels,
  experimental,
  render,
  className,
  densityFromCoarsePointer = false,
  preloadMobileSheets = true,
  children,
}: CdsRootProps): React.ReactElement {
  useUiLocale();
  let value = (0, reactThemeRoot.useContext)(DensityContext),
    inheritedPlatform = (0, reactThemeRoot.useContext)(PlatformContext),
    inheritedLocale = (0, reactThemeRoot.useContext)(LocaleContext),
    inheritedPageBackground = (0, reactThemeRoot.useContext)(LabelsContext),
    inheritedRouter = useLinkRouter(),
    inheritedLabelResolver = (0, reactThemeRoot.useContext)(
      LabelsProviderContext,
    ),
    inheritedDensityOverride = (0, reactThemeRoot.useContext)(themeDensityOverrideContext),
    coarsePointer = useWindowMediaQuery(
      densityFromCoarsePointer && typeof window !== "undefined" ? window : undefined,
      coarsePointerMediaQuery,
    ),
    densityOverride = experimental?.densityOverride ?? inheritedDensityOverride,
    resolvedDensity: Density = densityOverride ?? (coarsePointer ? "comfortable" : (density ?? value)),
    resolvedRouter = router ?? inheritedRouter,
    mergedLabels = (0, reactThemeRoot.useMemo)(
      (): LabelResolver | undefined =>
        labels && inheritedLabelResolver
          ? (
              key: string,
              fallback: string,
              values?: Record<string, string | number>,
            ): string | undefined =>
              labels(key, fallback, values) ||
              inheritedLabelResolver(key, fallback, values)
          : (labels ?? inheritedLabelResolver),
      [labels, inheritedLabelResolver],
    ),
    inheritedNaturalImageTiles = (0, reactThemeRoot.useContext)(ThemeRootContext),
    naturalImageTiles = experimental?.naturalImageTiles ?? inheritedNaturalImageTiles;
  useMobileSheetPreload(preloadMobileSheets && inheritedLocale === undefined, useCdsWindow());
  let resolvedFont: string = font ?? inheritedLocale ?? "anthropic",
    inheritedFontMono = (0, reactThemeRoot.useContext)(FontContext),
    resolvedFontMono: string | null | undefined =
      fontMono === null
        ? null
        : ((fontMono?.trim() ? fontMono.trim() : undefined) ?? inheritedFontMono),
    pageBackgroundAttribute: string | undefined = pageBackground ?? inheritedPageBackground,
    inheritedPageBackgroundContext = (0, reactThemeRoot.useContext)(PageBackgroundContext),
    styledPageBackground: string | undefined = pageBackground ?? inheritedPageBackgroundContext,
    inheritedExperimentalSettings = (0, reactThemeRoot.useContext)(
      ExperimentalSettingsContext,
    ),
    trimmedLocale = locale?.trim() ? locale.trim() : undefined,
    resolvedExperimentalSettings = trimmedLocale ?? inheritedExperimentalSettings,
    detectedPlatform = (0, reactThemeRoot.useSyncExternalStore)(
      ThemeRootHandler,
      detectRuntimePlatform,
      ThemeRootDefaultText,
    ),
    resolvedPlatform: RuntimePlatform = platform ?? inheritedPlatform ?? detectedPlatform,
    rootRef = (0, reactThemeRoot.useRef)<HTMLElement | null>(null),
    inheritedColorModeStore = (0, reactThemeRoot.useContext)(ColorModeContext),
    ownsColorMode = mode !== undefined || inheritedColorModeStore === undefined,
    [colorModeState, setColorModeState] = (0, reactThemeRoot.useState)(
      (): ColorModeState | null =>
        ownsColorMode
          ? {
              mode: mode,
              scope: createColorModeStore(mode),
            }
          : null,
    ),
    reusedColorModeStore = ownsColorMode ? undefined : inheritedColorModeStore,
    colorModeStore: ColorModeStore;
  reusedColorModeStore !== undefined
    ? (colorModeStore = reusedColorModeStore)
    : colorModeState !== null && colorModeState.mode === mode
      ? (colorModeStore = colorModeState.scope)
      : ((colorModeStore = createColorModeStore(mode)),
        setColorModeState({
          mode: mode,
          scope: colorModeStore,
        }));
  useIsomorphicLayoutEffect((): void => {
    observeDocumentInput(rootRef.current?.ownerDocument);
  }, []);
  useIsomorphicLayoutEffect((): (() => void) | undefined => {
    if (ownsColorMode) {
      colorModeStore.setElement(rootRef.current);
      return (): void => colorModeStore.setElement(null);
    }
  }, [ownsColorMode, colorModeStore]);
  let experimentalTheme = useExperimentalTheme(
      experimental?.theme,
      rootRef,
    ),
    colorModeAttribute: string | undefined = (0, reactThemeRoot.useSyncExternalStore)(
      colorModeStore.subscribe,
      ownsColorMode ? colorModeStore.getAttrSnapshot : colorModeStore.getSnapshot,
      ownsColorMode ? colorModeStore.getServerAttrSnapshot : colorModeStore.getServerSnapshot,
    );
  (0, reactThemeRoot.useEffect)((): void => {}, [trimmedLocale]);
  let flag = false;
  (0, reactThemeRoot.useEffect)((): void => {}, [flag]);
  (0, reactThemeRoot.useEffect)((): void => {}, []);
  let renderProp: React.ReactNode = render;
  typeof renderProp == "object" &&
    renderProp !== null &&
    (renderProp as { $$typeof?: symbol }).$$typeof === Symbol.for("react.lazy") &&
    (renderProp = reactThemeRoot.Children.toArray(renderProp)[0]);
  let isHtmlRender =
      (0, reactThemeRoot.isValidElement)(renderProp) && renderProp.type === "html",
    renderedRoot = npm_useRender_LL({
      render: renderProp as React.ReactElement | undefined,
      defaultTagName: "div",
      ref: rootRef,
      props: {
        className: cn("cds-root text-primary", className),
        "data-density": resolvedDensity,
        "data-mode": colorModeAttribute,
        "data-platform": resolvedPlatform,
        "data-font": resolvedFont,
        "data-page-bg": pageBackgroundAttribute,
        style: {
          ...(!isHtmlRender && {
            fontSize: "var(--cds-font-size-body)",
          }),
          ...pageBackgroundStyle(styledPageBackground),
          ...monoFontOverrideStyle(resolvedFontMono),
        },
        children: children,
      },
    });
  return (
    <DensityContext.Provider value={resolvedDensity}>
      <ColorModeContext.Provider value={colorModeStore}>
        <PlatformContext.Provider value={resolvedPlatform}>
          <LocaleContext.Provider value={resolvedFont}>
            <FontContext.Provider value={resolvedFontMono}>
              <LabelsContext.Provider value={pageBackgroundAttribute}>
                <PageBackgroundContext.Provider value={styledPageBackground}>
                  <ExperimentalSettingsContext.Provider value={resolvedExperimentalSettings}>
                    <LinkRouterContext.Provider value={resolvedRouter}>
                      <LabelsProviderContext.Provider value={mergedLabels}>
                        <ThemeRootContext.Provider value={naturalImageTiles}>
                          <themeDensityOverrideContext.Provider value={densityOverride}>
                            <ExperimentalThemeContext.Provider
                              value={experimentalTheme}
                            >
                              {renderedRoot}
                            </ExperimentalThemeContext.Provider>
                          </themeDensityOverrideContext.Provider>
                        </ThemeRootContext.Provider>
                      </LabelsProviderContext.Provider>
                    </LinkRouterContext.Provider>
                  </ExperimentalSettingsContext.Provider>
                </PageBackgroundContext.Provider>
              </LabelsContext.Provider>
            </FontContext.Provider>
          </LocaleContext.Provider>
        </PlatformContext.Provider>
      </ColorModeContext.Provider>
    </DensityContext.Provider>
  );
}

/** 根上下文与颜色模式 store 已提升为模块声明；保留初始化以计算色板映射并维持旧调用顺序。 */
export function initializeCdsRoot(): void {
  initializeAccentColorNames();
  initializeDomInputObservation();
  initializeMobileSheetPreload();
  initializeHooksLayoutEffect();
  initializeExperimentalTheme();
  initializeClassNames();
  initializeLabelsProviderContext();
  initializePlatformRuntime();
  initializeLinkRouter();
  initializeDomOwnerWindow();
  ThemeRootFromEntriesValue = Object.fromEntries(
    accentColorNames.map(
      (colorName) => [
        `--cds-bg-tint-${colorName}`,
        `var(--cds-bg-tint-${colorName}-opaque)`,
      ],
    ),
  );
}
