import type * as React from "react";
import type { Density, LabelResolver } from "../contracts/ui";
import type { LinkRouter } from "../links";
import { LinkRouterContext } from "../links";
import { LabelsProviderContext } from "../sheets/styles";
import {
  ColorModeContext,
  DensityContext,
  ExperimentalSettingsContext,
  FontContext,
  LabelsContext,
  LocaleContext,
  PageBackgroundContext,
  PlatformContext,
  ThemeRootContext,
  themeDensityOverrideContext,
  type ColorModeStore,
  type RuntimePlatform,
} from "./root";

export interface CdsHostContextValue {
  density: Density;
  densityOverride?: Density;
  colorModeStore: ColorModeStore;
  platform: RuntimePlatform;
  /** 根字体标识（cds 内部以 LocaleContext 传递）。 */
  font?: string;
  fontMono?: string | null;
  /** 页面底色标识，同时用于 data-page-bg 与弹层回退。 */
  pageBackground?: string;
  /** 区域设置，供数字与货币格式化使用。 */
  locale?: string;
  router?: LinkRouter;
  labels?: LabelResolver;
  naturalImageTiles?: boolean;
}

/**
 * 让共享控件读取宿主编辑器根节点已解析的主题值。
 * 只提供上下文，不产生 DOM。
 */
export function CdsHostContexts({
  density,
  densityOverride,
  colorModeStore,
  platform,
  font,
  fontMono,
  pageBackground,
  locale,
  router,
  labels,
  naturalImageTiles,
  children,
}: CdsHostContextValue & { children: React.ReactNode }): React.ReactElement {
  return (
    <DensityContext.Provider value={density}>
      <ColorModeContext.Provider value={colorModeStore}>
        <PlatformContext.Provider value={platform}>
          <LocaleContext.Provider value={font}>
            <FontContext.Provider value={fontMono}>
              <LabelsContext.Provider value={pageBackground}>
                <PageBackgroundContext.Provider value={pageBackground}>
                  <ExperimentalSettingsContext.Provider value={locale}>
                    <LinkRouterContext.Provider value={router}>
                      <LabelsProviderContext.Provider value={labels}>
                        <ThemeRootContext.Provider value={naturalImageTiles}>
                          <themeDensityOverrideContext.Provider value={densityOverride}>
                            {children}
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
