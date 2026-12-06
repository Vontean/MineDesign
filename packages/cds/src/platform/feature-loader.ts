/** 应用按需加载功能的覆盖入口；未设置时直接调用调用方给的加载函数。 */
export interface FeatureLoaderOverride {
  <T>(featureName: string, loadFeature: () => Promise<T>): Promise<T>;
}

export let featureLoaderOverride: FeatureLoaderOverride | undefined;

/** 按需加载一个功能模块；覆盖加载器同步抛出的错误会转成 rejected Promise。 */
export function loadApplicationFeature<T>(
  featureName: string,
  loadFeature: () => Promise<T>,
): Promise<T> {
  try {
    return featureLoaderOverride
      ? Promise.resolve(featureLoaderOverride(featureName, loadFeature))
      : loadFeature();
  } catch (error) {
    return Promise.reject(
      error instanceof Error ? error : new Error(String(error)),
    );
  }
}

/** 加载器覆盖已改为模块级 live binding，保留空初始化供旧调用方使用。 */
export function initializePlatformFeatureLoader(): void {}
