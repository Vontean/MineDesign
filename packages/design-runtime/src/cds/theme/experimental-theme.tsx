import type * as React from "react";
import * as reactThemeExperimentalTheme from "react";
import { useIsomorphicLayoutEffect } from "../hooks/layout-effect";

/** 实验性主题的最小身份；其余字段由主题包自行解释。 */
export interface ExperimentalTheme {
  id: string;
  [key: string]: unknown;
}

/** `<CdsRoot experimental.theme>` 接收的主题设置。 */
export interface ExperimentalThemeSettings {
  theme: ExperimentalTheme;
  resolve?: (theme: ExperimentalTheme) => unknown;
  apply?: (
    theme: ExperimentalTheme,
    options: { target: Element },
  ) => (() => void) | undefined;
}

export interface ExperimentalThemeSnapshot {
  theme: ExperimentalTheme;
  resolved: unknown;
}

export interface ExperimentalThemeStore {
  subscribe(listener: () => void): () => void;
  getSnapshot(): ExperimentalThemeSnapshot | undefined;
  getServerSnapshot(): ExperimentalThemeSnapshot | undefined;
  getId(): string | undefined;
  set(settings?: ExperimentalThemeSettings): void;
}

export const reportedCdsWarnings = new Set<string>();
export const ExperimentalThemeContext =
  reactThemeExperimentalTheme.createContext<ExperimentalThemeStore | undefined>(
    undefined,
  );

/** 解析主题设置；解析器抛错时只提示一次并退回无主题值。 */
export function resolveExperimentalTheme(
  settings: ExperimentalThemeSettings,
): unknown {
  try {
    return settings.resolve?.(settings.theme);
  } catch (value) {
    warnCdsOnce(
      '<CdsRoot experimental.theme> could not resolve the theme "' +
        String(settings.theme.id) +
        '", so useTokenValue returns unthemed values. ' +
        (value instanceof Error ? value.message : String(value)),
    );
    return;
  }
}

/** 只在主题对象或解析结果变化时生成新快照，保持引用稳定。 */
function resolveThemeSnapshot(
  settings?: ExperimentalThemeSettings,
  previousSnapshot?: ExperimentalThemeSnapshot,
): ExperimentalThemeSnapshot | undefined {
  if (settings == null || settings.theme === undefined || settings.theme === null)
    return;
  let value = resolveExperimentalTheme(settings);
  return previousSnapshot !== undefined &&
    previousSnapshot.theme === settings.theme &&
    previousSnapshot.resolved === value
    ? previousSnapshot
    : {
        theme: settings.theme,
        resolved: value,
      };
}

export function createThemeStore(
  settings?: ExperimentalThemeSettings,
): ExperimentalThemeStore {
  let listeners = new Set<() => void>(),
    snapshot = resolveThemeSnapshot(settings),
    serverSnapshot = snapshot,
    notify = (): void => {
      for (let value of listeners) value();
    };
  return {
    subscribe: (listener) => (
      listeners.add(listener),
      (): void => {
        listeners.delete(listener);
      }
    ),
    getSnapshot: () => snapshot,
    getServerSnapshot: () => serverSnapshot,
    getId: () => snapshot?.theme.id,
    set: (nextSettings) => {
      let value = resolveThemeSnapshot(nextSettings, snapshot);
      value !== snapshot && ((snapshot = value), notify());
    },
  };
}

export const defaultThemeStore = createThemeStore(undefined);

export function useThemeId(): string | undefined {
  let value =
    (0, reactThemeExperimentalTheme.useContext)(ExperimentalThemeContext) ??
    defaultThemeStore;
  return (0, reactThemeExperimentalTheme.useSyncExternalStore)(
    value.subscribe,
    value.getId,
    (): string | undefined => value.getServerSnapshot()?.theme.id,
  );
}

export function warnCdsOnce(message?: string): void {
  message !== undefined &&
    !reportedCdsWarnings.has(message) &&
    (reportedCdsWarnings.add(message), console.error("cds: " + message));
}

export function warnThemeApplyFailure(themeId?: string, error?: unknown): void {
  warnCdsOnce(
    '<CdsRoot experimental.theme> could not put the theme "' +
      themeId +
      '" on the page, so the page keeps what it had (no theme, or the previous one) while useTokenValue and useCdsTheme answer for "' +
      themeId +
      '". ' +
      (error instanceof Error ? error.message : String(error)),
  );
}

export function cleanupAppliedTheme(
  cleanupRef: React.MutableRefObject<(() => void) | undefined>,
): void {
  let cleanup = cleanupRef.current;
  cleanupRef.current = undefined;
  try {
    cleanup?.();
  } catch {}
}

export function useExperimentalTheme(
  settings?: ExperimentalThemeSettings,
  rootRef?: React.RefObject<Element | null>,
): ExperimentalThemeStore {
  let value = (0, reactThemeExperimentalTheme.useContext)(
      ExperimentalThemeContext,
    ),
    [themeStore] = (0, reactThemeExperimentalTheme.useState)(
      (): ExperimentalThemeStore =>
        value === undefined ? createThemeStore(settings) : defaultThemeStore,
    ),
    ownsStore = value === undefined,
    theme = settings?.theme ?? undefined,
    resolve = settings?.resolve,
    apply = settings?.apply,
    applyRef = (0, reactThemeExperimentalTheme.useRef)(apply);
  useIsomorphicLayoutEffect((): void => {
    applyRef.current = apply;
  }, [apply]);
  let hasApply = apply !== undefined,
    cleanupRef = (0, reactThemeExperimentalTheme.useRef)<(() => void) | undefined>(
      undefined,
    );
  useIsomorphicLayoutEffect((): void => {
    ownsStore &&
      themeStore.set(
        theme === undefined
          ? undefined
          : {
              theme: theme,
              resolve: resolve,
            },
      );
  }, [ownsStore, themeStore, theme, resolve]);
  useIsomorphicLayoutEffect((): void => {
    let current = rootRef?.current,
      applyTheme = applyRef.current;
    if (
      ownsStore &&
      theme !== undefined &&
      applyTheme !== undefined &&
      current !== null &&
      current !== undefined
    )
      try {
        cleanupRef.current = applyTheme(theme, {
          target: current,
        });
      } catch (error) {
        warnThemeApplyFailure(theme.id, error);
      }
    else cleanupAppliedTheme(cleanupRef);
  }, [ownsStore, theme, hasApply, rootRef]);
  useIsomorphicLayoutEffect(
    (): (() => void) => (): void => cleanupAppliedTheme(cleanupRef),
    [],
  );
  (0, reactThemeExperimentalTheme.useEffect)((): void => {}, [
    settings === null,
    theme,
    hasApply,
    value,
    rootRef,
  ]);
  return value ?? themeStore;
}

/** 主题 store 已在模块求值时创建，保留空初始化供旧调用方使用。 */
export function initializeExperimentalTheme(): void {}

export { reactThemeExperimentalTheme };
