/** Restored application module; prepare first, initialize in original order. */

interface FeatureFlagApi {
  ready(): unknown;
  get(key: string, fallback: unknown): unknown;
  all(): unknown;
}

const AppifactFlagsValue = "__appifact_flags";
const DesignArtboardsAtAddressValue = "design_artboards_at_address";
var PlatformFeatureFlagsThenValue: Promise<unknown> | undefined;
let artboardAddressFlagResolved = false;
const PlatformFeatureFlagsSubscribers: Set<() => void> = new Set();
function getFeatureFlags(): FeatureFlagApi | undefined {
  // globalThis 是对象，这里是页面注入的全局标志对象。
  let candidate: unknown = (globalThis as Record<string, unknown>)[
    AppifactFlagsValue
  ];
  if (typeof candidate != "object" || candidate === null) return;
  // 下面的 typeof 检查确认三个方法都存在。
  let flagApi = candidate as FeatureFlagApi;
  // 上面的检查已确认 ready、get、all 都是函数。
  return typeof flagApi.ready == "function" &&
    typeof flagApi.get == "function" &&
    typeof flagApi.all == "function"
    ? (candidate as FeatureFlagApi)
    : undefined;
}
function matchesFeatureFlagType(
  flagValue?: unknown,
  fallbackValue?: unknown,
): boolean {
  return fallbackValue === null
    ? true
    : Array.isArray(fallbackValue)
      ? Array.isArray(flagValue)
      : typeof fallbackValue == "object"
        ? typeof flagValue == "object" && flagValue !== null && !Array.isArray(flagValue)
        : typeof flagValue == typeof fallbackValue;
}
async function awaitFeatureFlag<T>(
  flagKey: string,
  fallbackValue: T,
): Promise<T> {
  try {
    let flagApi = getFeatureFlags();
    if (flagApi === undefined) return fallbackValue;
    try {
      await flagApi.ready();
    } catch {}
    let flagValue = flagApi.get(flagKey, fallbackValue);
    // matchesFeatureFlagType 已确认返回值与默认值同类，可按默认值类型读取。
    return matchesFeatureFlagType(flagValue, fallbackValue)
      ? (flagValue as T)
      : fallbackValue;
  } catch {
    return fallbackValue;
  }
}
function getFeatureFlag<T>(flagKey: string, fallbackValue: T): T {
  try {
    let flagValue = getFeatureFlags()?.get(flagKey, fallbackValue);
    return flagValue !== undefined && matchesFeatureFlagType(flagValue, fallbackValue)
      ? (flagValue as T)
      : fallbackValue;
  } catch {
    return fallbackValue;
  }
}
function artboardsAtAddressEnabled(): boolean {
  return getFeatureFlag(DesignArtboardsAtAddressValue, false);
}
function subscribeArtboardsAtAddressFlag(listener: () => void): () => void {
  return artboardAddressFlagResolved || artboardsAtAddressEnabled()
    ? () => {}
    : (PlatformFeatureFlagsSubscribers.add(listener),
      (PlatformFeatureFlagsThenValue ??= awaitFeatureFlag(
        DesignArtboardsAtAddressValue,
        false,
      ).then((isEnabled: boolean): boolean => {
        artboardAddressFlagResolved = true;
        let listeners = [...PlatformFeatureFlagsSubscribers];
        PlatformFeatureFlagsSubscribers.clear();
        if (isEnabled)
          for (let notify of listeners)
            try {
              notify();
            } catch {}
        return isEnabled;
      })),
      () => {
        PlatformFeatureFlagsSubscribers.delete(listener);
      });
}
export {
  AppifactFlagsValue,
  artboardAddressFlagResolved,
  artboardsAtAddressEnabled,
  awaitFeatureFlag,
  DesignArtboardsAtAddressValue,
  getFeatureFlag,
  getFeatureFlags,
  matchesFeatureFlagType,
  PlatformFeatureFlagsSubscribers,
  PlatformFeatureFlagsThenValue,
  subscribeArtboardsAtAddressFlag,
};
