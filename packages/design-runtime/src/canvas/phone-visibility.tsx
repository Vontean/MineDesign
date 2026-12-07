/** Restored application module; prepare first, initialize in original order. */
import { getViewportMemoryScope } from "./viewport-memory";
import { initializeNpm_usehooks_ts_p0, load_react } from "../dependencies";
import { toModuleNamespace } from "../module-helpers";

/** 窗口上挂的文档标记：字符串索引读取，值类型未知。 */
type PhoneCanvasWindow = Window & { [key: string]: unknown };

var react_uPt: typeof import("react") & { default: typeof import("react") };
// 会话存储里的状态标记，是协议值而不是界面文案，不随语言变化
const phoneCanvasShowingPrefix = "showing ";
var phoneCanvasKilledMarker: string;
var phoneCanvasDocumentMarker: string;
var phoneCanvasDocumentId: string;
var getPhoneCanvasStorage: () => Storage | undefined;
var phoneCanvasStorageKey: () => string;
function isPhoneCanvasDocumentAlive(
  documentId: string,
  rootWindow?: Window | null,
): boolean {
  let remainingBudget: number = 2e3,
    containsDocument: (frameWindow: Window, depth: number) => boolean = (frameWindow: Window, depth: number): boolean => {
      if (remainingBudget-- <= 0) return false;
      try {
        // 画板窗口可能带手机画布标记字段；跨源访问会抛错并被 catch。
        if ((frameWindow as PhoneCanvasWindow)[phoneCanvasDocumentMarker] === documentId) return true;
      } catch {}
      if (depth === 5) return false;
      try {
        for (
          let index: number = 0,
            childCount: number = Math.min(frameWindow.length, 100);
          index < childCount;
          index++
        )
          if (containsDocument(frameWindow[index], depth + 1)) return true;
      } catch {}
      return false;
    };
  try {
    return containsDocument(rootWindow ?? window.top ?? window, 0);
  } catch {
    return false;
  }
}
function wasPhoneCanvasKilled(
  storage: Storage | undefined,
  storageKey: string,
  isDocumentAlive: (documentId: string) => boolean = isPhoneCanvasDocumentAlive,
): boolean {
  try {
    let storedValue: string | null = storage?.getItem(storageKey) ?? null;
    if (storedValue === phoneCanvasKilledMarker) return true;
    if (storedValue === null || !storedValue.startsWith(phoneCanvasShowingPrefix))
      return false;
    let storedDocumentId: string = storedValue.slice(phoneCanvasShowingPrefix.length);
    return storedDocumentId === phoneCanvasDocumentId || isDocumentAlive(storedDocumentId)
      ? false
      : (storage?.setItem(storageKey, phoneCanvasKilledMarker), true);
  } catch {
    return false;
  }
}
function markPhoneCanvasVisibility(
  storage: Storage | undefined,
  storageKey: string,
  isVisible?: boolean,
): void {
  try {
    let storedValue: string | null = storage?.getItem(storageKey) ?? null;
    if (storage == null || storedValue === phoneCanvasKilledMarker) return;
    isVisible
      ? storage.setItem(
          storageKey,
          phoneCanvasShowingPrefix + phoneCanvasDocumentId,
        )
      : storedValue === phoneCanvasShowingPrefix + phoneCanvasDocumentId &&
        storage.removeItem(storageKey);
  } catch {}
}
function usePhoneCanvasVisibility(isEnabled?: boolean): void {
  (0, react_uPt.useLayoutEffect)((): (() => void) | undefined => {
    if (!isEnabled) return;
    let storage = getPhoneCanvasStorage(),
      storageKey = phoneCanvasStorageKey(),
      markVisibilityFromDocument: () => void = (): void =>
        markPhoneCanvasVisibility(
          storage,
          storageKey,
          document.visibilityState !== "hidden",
        ),
      markHidden: () => void = (): void =>
        markPhoneCanvasVisibility(storage, storageKey, false),
      handleStorageEvent: (storageEvent: StorageEvent) => void = (storageEvent: StorageEvent): void => {
        storageEvent.key === storageKey && storageEvent.newValue === null && markVisibilityFromDocument();
      };
    markVisibilityFromDocument();
    document.addEventListener("visibilitychange", markVisibilityFromDocument);
    window.addEventListener("pageshow", markVisibilityFromDocument);
    window.addEventListener("pagehide", markHidden);
    window.addEventListener("storage", handleStorageEvent);
    return (): void => {
      document.removeEventListener("visibilitychange", markVisibilityFromDocument);
      window.removeEventListener("pageshow", markVisibilityFromDocument);
      window.removeEventListener("pagehide", markHidden);
      window.removeEventListener("storage", handleStorageEvent);
      markHidden();
    };
  }, [isEnabled]);
}
export {
  getPhoneCanvasStorage,
  isPhoneCanvasDocumentAlive,
  markPhoneCanvasVisibility,
  phoneCanvasDocumentId,
  phoneCanvasDocumentMarker,
  phoneCanvasKilledMarker,
  phoneCanvasShowingPrefix,
  phoneCanvasStorageKey,
  react_uPt,
  usePhoneCanvasVisibility,
  wasPhoneCanvasKilled,
};
export function installCanvasPhoneVisibility(): () => void {
  return () => {
    initializeNpm_usehooks_ts_p0();
    react_uPt = toModuleNamespace(load_react(), 1);
    phoneCanvasKilledMarker = "killed";
    phoneCanvasDocumentMarker = "__designPhoneCanvasDocument";
    phoneCanvasDocumentId =
      Math.random().toString(36).slice(2) + Date.now().toString(36);
    typeof window !== "undefined" &&
      Object.assign(window, {
        [phoneCanvasDocumentMarker]: phoneCanvasDocumentId,
      });
    getPhoneCanvasStorage = (): Storage | undefined => {
      try {
        return (
          (typeof sessionStorage === "undefined"
            ? undefined
            : sessionStorage) ?? undefined
        );
      } catch {
        return;
      }
    };
    phoneCanvasStorageKey = (): string =>
      "design-phone-canvas/" + getViewportMemoryScope();
  };
}
