import { useUiLocale } from '../../ui-locale.ts';
/** Restored application module; prepare first, initialize in original order. */
import type * as React from "react";
import { initializeCdsIndex } from "@minedesign/cds/index";
import { useToastManager } from "@minedesign/cds/toast/toast";
import { load_react, load_react_jsx_runtime } from "../../dependencies";
import { toModuleNamespace } from "../../module-helpers";

/** 编辑器 toast 的变体到 CDS 配色名的映射。 */
type ChromeToastVariant = "neutral" | "warning" | "danger";

interface EditorToastOptions {
  description?: unknown;
  action?: React.ReactNode;
  pinned?: boolean;
  onClose?(): void;
}

/** 编辑器 toast 接口：showToast 返回可用于 hideToast 的 id。 */
interface EditorToastApi {
  showToast(title?: unknown, variant?: unknown, toastOptions?: EditorToastOptions): string;
  hideToast(toastId: string): void;
}

var reactChromeToast: typeof import("react") & { default: typeof import("react") };
var jsxChromeToast: typeof import("react/jsx-runtime") & { default: typeof import("react/jsx-runtime") };
const ChromeToastInfoSuccessWarningConfig: Record<string, ChromeToastVariant> = {
  info: "neutral",
  success: "neutral",
  warning: "warning",
  error: "danger",
};
var EditorToastContext: React.Context<EditorToastApi | null>;
// 标题与描述按不透明值传入：保持原实现，非渲染值同样会在渲染时报错。
function EditorToastProvider({ children: children }: { children?: React.ReactNode }) {
  useUiLocale();
  let toastManager = useToastManager(),
    toastManagerRef = (0, reactChromeToast.useRef)(toastManager);
  (0, reactChromeToast.useLayoutEffect)((): void => {
    toastManagerRef.current = toastManager;
  }, [toastManager]);
  let pinnedToastRef: { current: { seq: number; id: string | null } } = (0, reactChromeToast.useRef)({
      seq: 0,
      id: null,
    }),
    toastApi: EditorToastApi = (0, reactChromeToast.useMemo)(
      (): EditorToastApi => ({
        showToast: (
          title?: unknown,
          variant: unknown = "info",
          toastOptions?: EditorToastOptions,
        ): string => {
          if (toastOptions?.pinned) {
            let current = pinnedToastRef.current,
              pinnedId = "pinned:" + String(++current.seq);
            current.id = pinnedId;
            toastManagerRef.current.setPinned({
              // 标题与描述来自未类型化调用处的不透明值；保持原实现按可渲染内容透传。
              title: title as React.ReactNode,
              description: toastOptions.description as React.ReactNode,
              variant: ChromeToastInfoSuccessWarningConfig[variant as string],
              action: toastOptions.action,
              dismissible: true,
              onClose: (): void => {
                current.id === pinnedId && (current.id = null);
                toastOptions.onClose?.();
              },
            });
            return pinnedId;
          }
          return toastManagerRef.current.add({
            // 同上：标题与描述按可渲染内容透传。
            title: title as React.ReactNode,
            description: toastOptions?.description as React.ReactNode | undefined,
            variant: ChromeToastInfoSuccessWarningConfig[variant as string],
            action: toastOptions?.action,
            onClose: toastOptions?.onClose,
          });
        },
        hideToast: (toastId: string): void => {
          if (toastId.startsWith("pinned:")) {
            pinnedToastRef.current.id === toastId && toastManagerRef.current.setPinned(null);
            return;
          }
          toastManagerRef.current.close(toastId);
        },
      }),
      [],
    );
  return (
    <EditorToastContext.Provider value={toastApi}>
      {children}
    </EditorToastContext.Provider>
  );
}
function useToast(): EditorToastApi {
  let toastApi = (0, reactChromeToast.useContext)(EditorToastContext);
  if (!toastApi)
    throw new Error("useToast must be used within EditorToastProvider");
  return toastApi;
}
export {
  ChromeToastInfoSuccessWarningConfig,
  EditorToastContext,
  EditorToastProvider,
  jsxChromeToast,
  reactChromeToast,
  useToast,
};
// 保留 install（spec 例外 ① 懒加载：经 load_react、load_react_jsx_runtime 取得 React 运行时命名空间，须在启动注入 React 后执行；并调用 initializeCdsIndex）
export function installEditorChromeToast(): () => void {
  return () => {
    reactChromeToast = toModuleNamespace(
      load_react(),
      1,
    );
    initializeCdsIndex();
    jsxChromeToast = toModuleNamespace(
      load_react_jsx_runtime(),
      1,
    );
    // Context 的类型参数只在编译期存在；运行时与 null 初值一致。
    EditorToastContext = (0, reactChromeToast.createContext)(null) as React.Context<EditorToastApi | null>;
  };
}
