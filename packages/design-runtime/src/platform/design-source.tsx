/** Restored application module; prepare first, initialize in original order. */
import { load_react } from "../dependencies";
import { toModuleNamespace } from "../module-helpers";

interface DesignSource {
  url: string;
  projectId: string;
  exportedAt: string;
  [key: string]: unknown;
}
interface FramePreambleWindow extends Window {
  __FRAME_PREAMBLE?: { origins?: unknown };
}

var reactPlatformDesignSource: typeof import("react");
var defaultTrustedOrigins: never[];
var getTrustedHostOriginsValue: string[];
var designSource: DesignSource | null;
var sourceFile: unknown;
const sourceListeners: Set<() => void> = new Set();
function getTrustedHostOrigins(
  frameWindow: FramePreambleWindow | undefined = typeof window == "object"
    ? window
    : undefined,
): string[] {
  try {
    let preambleOrigins = frameWindow?.__FRAME_PREAMBLE?.origins;
    if (Array.isArray(preambleOrigins))
      return preambleOrigins.filter(
        (origin: unknown): origin is string => typeof origin == "string",
      );
  } catch {}
  return defaultTrustedOrigins;
}
function setDesignSource(nextSource: DesignSource | null): void {
  if (
    !(
      nextSource === designSource ||
      (nextSource !== null &&
        designSource !== null &&
        nextSource.url === designSource.url &&
        nextSource.projectId === designSource.projectId &&
        nextSource.exportedAt === designSource.exportedAt)
    )
  ) {
    designSource = nextSource;
    for (let notify of sourceListeners) notify();
  }
}
function updateDesignSourceFile(nextSourceFile?: unknown): void {
  nextSourceFile !== sourceFile &&
    ((sourceFile = nextSourceFile), setDesignSource(null));
}
function getDesignSource(): DesignSource | null {
  return designSource;
}
function subscribeDesignSource(listener: () => void): () => void {
  sourceListeners.add(listener);
  return () => {
    sourceListeners.delete(listener);
  };
}
function useDesignSource(): DesignSource | null {
  return (0, reactPlatformDesignSource.useSyncExternalStore)(
    subscribeDesignSource,
    getDesignSource,
    getDesignSource,
  );
}
export {
  getDesignSource,
  getTrustedHostOrigins,
  getTrustedHostOriginsValue,
  designSource as PlatformDesignSourceAlias,
  defaultTrustedOrigins as PlatformDesignSourceItems,
  sourceListeners as PlatformDesignSourceSubscribers,
  reactPlatformDesignSource,
  setDesignSource,
  subscribeDesignSource,
  updateDesignSourceFile,
  useDesignSource,
};
// 保留 install（spec 例外 ① 懒加载：经 load_react 取得 React 命名空间，并在启动时读取宿主可信来源）
export function installPlatformDesignSource(): () => void {
  return () => {
    reactPlatformDesignSource = toModuleNamespace(
      load_react(),
      1,
    );
    // MineDesign: no host frame is trusted by default; a page that needs one declares origins in __FRAME_PREAMBLE.
    defaultTrustedOrigins = [];
    getTrustedHostOriginsValue = getTrustedHostOrigins();
    designSource = null;
  };
}
