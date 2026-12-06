/** MineDesign: the desktop app is told apart by Electron alone. */
export const PlatformRuntimeClaudeNestPattern = /\bElectron\//i;

export function detectRuntimePlatform(): "web" | "desktop" {
  return typeof navigator === "undefined"
    ? "web"
    : PlatformRuntimeClaudeNestPattern.test(navigator.userAgent)
      ? "desktop"
      : "web";
}

/** 平台检测常量已提升为模块声明，保留空初始化供旧调用方使用。 */
export function initializePlatformRuntime(): void {}
