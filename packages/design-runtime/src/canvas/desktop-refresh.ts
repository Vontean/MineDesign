/** Restored application module; prepare first, initialize in original order. */
/** 导出前要结算的会话句柄；没有进行中的会话时为 null。 */
interface SettleSessionRef {
  current: (() => Promise<unknown>) | null;
}
function beforeExport(beforeExportHook: SettleSessionRef, restoreAfterExport: () => Promise<unknown> | void): () => Promise<void> {
  return async (): Promise<void> => {
    await beforeExportHook.current?.();
    await restoreAfterExport();
  };
}
function refreshDesktopRendering(headerElement?: HTMLElement | null): void {
  let documentElement: HTMLElement = document.documentElement;
  documentElement.style.outline = "1px solid rgba(0,0,0,0.02)";
  let previousBorderBottom: string = headerElement ? headerElement.style.borderBottom : "";
  headerElement && (headerElement.style.borderBottom = "0.5px solid transparent");
  requestAnimationFrame((): void => {
    documentElement.style.outline = "";
    headerElement && (headerElement.style.borderBottom = previousBorderBottom);
  });
}
function scheduleDesktopRenderingRefresh(getHeaderElement: () => HTMLElement | null): () => void {
  let timerIds: number[] = [150, 700, 2e3, 5e3].map(
    (delayMs: number): number =>
      window.setTimeout(
        (): void => refreshDesktopRendering(getHeaderElement()),
        delayMs,
      ),
  );
  return (): void =>
    timerIds.forEach(
      (timerId: number): void => window.clearTimeout(timerId),
    );
}
export {
  beforeExport,
  refreshDesktopRendering,
  scheduleDesktopRenderingRefresh,
};
