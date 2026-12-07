import { useUiLocale } from '../../ui-locale.ts';
/** Restored application module; prepare first, initialize in original order. */
import type * as React from "react";
import { initializeCdsIndex } from "@minedesign/cds/index";
import { load_react, load_react_jsx_runtime } from "../../dependencies";
import { toModuleNamespace } from "../../module-helpers";

/** 读屏消息：字符串或延迟取值的回调。 */
type AnnouncementSource = string | (() => string | null);
/** announce 的选项：只在空闲时播报。 */
interface AnnounceOptions {
  ifIdle?: boolean;
}
var reactAccessibilityAnnouncer: typeof import("react") & { default: typeof import("react") };
var reactForScreenReaderAnnouncer: typeof import("react") & { default: typeof import("react") };
var jsxAccessibilityAnnouncer: typeof import("react/jsx-runtime") & { default: typeof import("react/jsx-runtime") };
const AccessibilityAnnouncerSubscribers = new Set<(message: AnnouncementSource, options: AnnounceOptions) => void>();
const AccessibilityAnnouncerConstant = 350;
const defaultClearMs = 5e3;
const AccessibilityAnnouncerLimit = 120;
function announce(message?: unknown, announceOptions: unknown = {}): void {
  // 运行时保证：订阅方按约定接收字符串/函数与选项对象。
  for (let subscriber of AccessibilityAnnouncerSubscribers)
    subscriber(message as AnnouncementSource, announceOptions as AnnounceOptions);
}
function subscribeAnnouncements(subscriber?: (message: AnnouncementSource, options: AnnounceOptions) => void): () => void {
  // 保持原实现：调用方总传入订阅函数，缺失时与原来一样存下 undefined。
  AccessibilityAnnouncerSubscribers.add(subscriber!);
  return (): void => {
    AccessibilityAnnouncerSubscribers.delete(subscriber!);
  };
}
/** 读屏播报区域的属性。 */
interface ScreenReaderAnnouncerProps {
  settleMs?: number;
  clearMs?: number;
}
function ScreenReaderAnnouncer({
  settleMs = AccessibilityAnnouncerConstant,
  clearMs = defaultClearMs,
}: ScreenReaderAnnouncerProps): React.JSX.Element {
  useUiLocale();
  let [announcement, setAnnouncement]: [string, React.Dispatch<React.SetStateAction<string>>] = (0, reactForScreenReaderAnnouncer.useState)(
    "",
  );
  (0, reactForScreenReaderAnnouncer.useEffect)((): (() => void) => {
    let settleTimer: ReturnType<typeof setTimeout> | undefined,
      isIdleOnlyPending: boolean = false,
      clearTimer: ReturnType<typeof setTimeout> | undefined,
      unsubscribe: () => void = subscribeAnnouncements(
        (message: AnnouncementSource, announceOptions: AnnounceOptions): void => {
          if (settleTimer !== undefined) {
            if (announceOptions.ifIdle && !isIdleOnlyPending) return;
            clearTimeout(settleTimer);
          }
          isIdleOnlyPending = announceOptions.ifIdle === true;
          clearTimer !== undefined && clearTimeout(clearTimer);
          clearTimer = undefined;
          setAnnouncement("");
          settleTimer = setTimeout((): void => {
            settleTimer = undefined;
            let messageText: string | null =
              typeof message == "function" ? message() : message;
            if (messageText == null || messageText === "") return;
            let displayText: string =
              messageText.length > AccessibilityAnnouncerLimit
                ? messageText
                    .slice(0, AccessibilityAnnouncerLimit - 1)
                    .replace(/[\uD800-\uDBFF]$/, "") + "\u2026"
                : messageText;
            setAnnouncement(displayText);
            clearTimer = setTimeout((): void => {
              clearTimer = undefined;
              setAnnouncement("");
            }, clearMs);
          }, settleMs);
        },
      );
    return (): void => {
      unsubscribe();
      settleTimer !== undefined && clearTimeout(settleTimer);
      clearTimer !== undefined && clearTimeout(clearTimer);
    };
  }, [settleMs, clearMs]);
  return (
    <span
      className={"sr-only"}
      role={"status"}
      aria-live={"polite"}
      aria-atomic={"true"}
      data-kit={"live-announcer"}
    >
      {announcement}
    </span>
  );
}
export {
  AccessibilityAnnouncerConstant,
  defaultClearMs,
  AccessibilityAnnouncerLimit,
  AccessibilityAnnouncerSubscribers,
  announce,
  jsxAccessibilityAnnouncer,
  reactAccessibilityAnnouncer,
  reactForScreenReaderAnnouncer,
  ScreenReaderAnnouncer,
  subscribeAnnouncements,
};
// 保留 install（spec 例外 ① 懒加载：经 load_react、load_react_jsx_runtime 取得 React 运行时命名空间，须在启动注入 React 后执行；并调用 initializeCdsIndex）
export function installEditorAccessibilityAnnouncer(): () => void {
  return () => {
    reactAccessibilityAnnouncer = toModuleNamespace(
      load_react(),
      1,
    );
    initializeCdsIndex();
    reactForScreenReaderAnnouncer = toModuleNamespace(
      load_react(),
      1,
    );
    jsxAccessibilityAnnouncer = toModuleNamespace(
      load_react_jsx_runtime(),
      1,
    );
  };
}
