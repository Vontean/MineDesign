import type { BrowserWindow, CloseWatcherHandle } from "../../contracts/ui";
import * as reactOverlaysAndroidCloseWatcher from "react";
import { initializeCdsRoot, useCdsWindow } from "../theme/root";

/** React 命名空间已改为直接 import，保留空初始化供旧调用方使用。 */
export function initializeOverlaysAndroidCloseWatcher(): void {}
function isAndroidWindow(browserWindow: BrowserWindow): boolean {
  let windowNavigator = browserWindow.navigator,
    platformName = windowNavigator.userAgentData?.platform ?? "";
  return (
    /android/i.test(platformName) || /android/i.test(windowNavigator.userAgent ?? "")
  );
}
function useAndroidCloseWatcher(isEnabled: boolean, onClose?: () => void): void {
  let cdsWindow = useCdsWindow();
  (0, reactOverlaysAndroidCloseWatcher.useEffect)(() => {
    if (!isEnabled || cdsWindow === undefined || onClose === undefined) return;
    let CloseWatcher = cdsWindow.CloseWatcher;
    if (CloseWatcher === undefined || !isAndroidWindow(cdsWindow)) return;
    let closeWatcher: CloseWatcherHandle | null = null,
      isDisposed = false,
      createCloseWatcher = () => {
        try {
          closeWatcher = new CloseWatcher();
        } catch {
          closeWatcher = null;
          return;
        }
        closeWatcher.onclose = () => {
          onClose();
          cdsWindow.addEventListener("pointerup", rearmCloseWatcher, {
            capture: true,
            once: true,
          });
          cdsWindow.addEventListener("keydown", rearmCloseWatcher, {
            capture: true,
            once: true,
          });
        };
      },
      rearmCloseWatcher = () => {
        cdsWindow.removeEventListener("pointerup", rearmCloseWatcher, {
          capture: true,
        });
        cdsWindow.removeEventListener("keydown", rearmCloseWatcher, {
          capture: true,
        });
        isDisposed || (closeWatcher?.destroy(), createCloseWatcher());
      };
    createCloseWatcher();
    return () => {
      isDisposed = true;
      cdsWindow.removeEventListener("pointerup", rearmCloseWatcher, {
        capture: true,
      });
      cdsWindow.removeEventListener("keydown", rearmCloseWatcher, {
        capture: true,
      });
      closeWatcher?.destroy();
    };
  }, [isEnabled, cdsWindow, onClose]);
}
export { isAndroidWindow, useAndroidCloseWatcher };

/** 保留启动调用，维持 root 初始化在原有顺序发生。 */
export function installCdsOverlaysAndroidCloseWatcher(): () => void {
  return () => {
    initializeCdsRoot();
  };
}
