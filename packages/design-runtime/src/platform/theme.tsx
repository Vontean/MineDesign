/** Restored application module; prepare first, initialize in original order. */
import { load_react } from "../dependencies";
import { initializeOnce, toModuleNamespace } from "../module-helpers";

type DocumentTheme = "light" | "dark";
var reactPlatformTheme: typeof import("react");
var darkColorSchemeMediaQuery: string;
var documentThemePinned: boolean;
var PlatformThemeCurrentState: DocumentTheme | null;
var documentThemeSubscribers: Set<() => void>;
var documentThemeSnapshot: DocumentTheme;
var initializePlatformTheme: () => void;
function readDocumentTheme(): DocumentTheme | null {
  let value =
    typeof document !== "undefined"
      ? (document).documentElement.getAttribute("data-theme")
      : null;
  return value === "dark" || value === "light" ? value : null;
}
function readSystemTheme(): DocumentTheme {
  return typeof matchMedia !== "undefined" &&
    matchMedia(darkColorSchemeMediaQuery).matches
    ? "dark"
    : "light";
}
function writeDocumentTheme(theme: DocumentTheme): void {
  PlatformThemeCurrentState = theme;
  (document).documentElement.setAttribute("data-theme", theme);
}
function refreshThemeSnapshot() {
  let value: DocumentTheme = documentThemePinned
    ? (readDocumentTheme() ?? readSystemTheme())
    : readSystemTheme();
  !documentThemePinned &&
    readDocumentTheme() !== value &&
    writeDocumentTheme(value);
  if (value !== documentThemeSnapshot) {
    documentThemeSnapshot = value;
    for (let listener of documentThemeSubscribers) listener();
  }
}
function subscribeDocumentTheme(listener: () => void) {
  documentThemeSubscribers.add(listener);
  return () => documentThemeSubscribers.delete(listener);
}
function useDocumentTheme(): { resolved: DocumentTheme } {
  return {
    resolved: (0, reactPlatformTheme.useSyncExternalStore)(
      subscribeDocumentTheme,
      (): DocumentTheme => documentThemeSnapshot,
      () => "light",
    ),
  };
}
export {
  darkColorSchemeMediaQuery,
  documentThemePinned,
  documentThemeSnapshot,
  documentThemeSubscribers,
  initializePlatformTheme,
  PlatformThemeCurrentState,
  reactPlatformTheme,
  readDocumentTheme,
  readSystemTheme,
  refreshThemeSnapshot,
  subscribeDocumentTheme,
  useDocumentTheme,
  writeDocumentTheme,
};
// 保留 install（spec 例外 ① 懒加载：initializeOnce 包装的延迟初始化，首次使用时才读取主题并注册监听）
export function installPlatformTheme(): () => void {
  return () => {
    initializePlatformTheme = initializeOnce(() => {
      "use strict";

      reactPlatformTheme = toModuleNamespace(
        load_react(),
        1,
      );
      darkColorSchemeMediaQuery = "(prefers-color-scheme: dark)";
      documentThemePinned = false;
      PlatformThemeCurrentState = null;
      documentThemeSubscribers = new Set();
      documentThemeSnapshot = "light";
      if (
        typeof document !== "undefined" &&
        typeof matchMedia !== "undefined"
      ) {
        let value = readDocumentTheme();
        value !== null &&
          value !== readSystemTheme() &&
          (documentThemePinned = true);
        documentThemeSnapshot = value ?? readSystemTheme();
        documentThemePinned || writeDocumentTheme(documentThemeSnapshot);
        matchMedia(darkColorSchemeMediaQuery).addEventListener(
          "change",
          refreshThemeSnapshot,
        );
        new MutationObserver(() => {
          let theme = readDocumentTheme();
          theme !== null &&
            theme !== PlatformThemeCurrentState &&
            (documentThemePinned = true);
          refreshThemeSnapshot();
        }).observe((document).documentElement, {
          attributes: true,
          attributeFilter: ["data-theme"],
        });
      }
    });
  };
}
