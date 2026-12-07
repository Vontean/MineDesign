/** Restored application module; prepare first, initialize in original order. */
import type * as React from "react";
import { initializeCdsIndex } from "@minedesign/cds/index";
import { useToastManager } from "@minedesign/cds/toast/toast";
import { load_react } from "../../dependencies";
import { toModuleNamespace } from "../../module-helpers";

/** 编辑器排队中的一条 toast。 */
interface PendingEditorToast {
  id: number;
  text?: string;
  durationMs: number;
  action?: React.ReactNode;
  onClose?(): void;
}

/** setPinned 的入参形状，取自 CDS toast manager。 */
type ChromePinnedToast = Parameters<ReturnType<typeof useToastManager>["setPinned"]>[0];

var reactChromePendingToasts: typeof import("react") & { default: typeof import("react") };
let ChromePendingToastsFilterValue: PendingEditorToast[] = [];
var ChromePendingToastsCurrentState: null;
let ChromePendingToastsConstant = 1;
const ChromePendingToastsSubscribers = new Set<(toasts: PendingEditorToast[]) => void>();
const pinnedStateListeners = new Set<(pinned: ChromePinnedToast) => void>();
function notifyPendingToasts(): void {
  for (let listener of ChromePendingToastsSubscribers)
    listener(ChromePendingToastsFilterValue);
}
function showEditorToast(text?: string, durationMs = 6e3) {
  let toastId = ChromePendingToastsConstant++;
  ChromePendingToastsFilterValue = [
    ...ChromePendingToastsFilterValue,
    {
      id: toastId,
      text: text,
      durationMs: durationMs,
    },
  ];
  notifyPendingToasts();
  return toastId;
}
function showEditorActionToast(
  text?: string,
  action?: unknown,
  onClose?: () => void,
) {
  let toastId = ChromePendingToastsConstant++;
  ChromePendingToastsFilterValue = [
    ...ChromePendingToastsFilterValue,
    {
      id: toastId,
      text: text,
      durationMs: 0,
      // action 来自未类型化调用处的不透明值：保持原实现，非渲染值同样会在渲染时报错。
      action: action as React.ReactNode,
      ...(onClose
        ? {
            onClose: onClose,
          }
        : {}),
    },
  ];
  notifyPendingToasts();
  return toastId;
}
function closeEditorToast(toastId: number) {
  ChromePendingToastsFilterValue.some(
    (toast: PendingEditorToast): boolean => toast.id === toastId,
  ) &&
    ((ChromePendingToastsFilterValue = ChromePendingToastsFilterValue.filter(
      (toast: PendingEditorToast): boolean => toast.id !== toastId,
    )),
    notifyPendingToasts());
}
function subscribeEditorToasts(listener: (toasts: PendingEditorToast[]) => void) {
  ChromePendingToastsSubscribers.add(listener);
  listener(ChromePendingToastsFilterValue);
  return () => {
    ChromePendingToastsSubscribers.delete(listener);
  };
}
function PendingEditorToasts() {
  let {
      add: addToast,
      close: closeToast,
      setPinned: setPinned,
    } = useToastManager(),
    toastHandles: { current: Map<number, string> } = (0, reactChromePendingToasts.useRef)(new Map());
  (0, reactChromePendingToasts.useEffect)(() => {
    let forwardPinned = (pinned: ChromePinnedToast) => setPinned(pinned);
    pinnedStateListeners.add(forwardPinned);
    ChromePendingToastsCurrentState !== null &&
      forwardPinned(ChromePendingToastsCurrentState);
    return () => {
      pinnedStateListeners.delete(forwardPinned);
    };
  }, [setPinned]);
  (0, reactChromePendingToasts.useEffect)(() => {
    let current = toastHandles.current;
    return subscribeEditorToasts((toasts: PendingEditorToast[]) => {
      let activeIds = new Set(
        toasts.map((toast: PendingEditorToast): number => toast.id),
      );
      for (let toast of toasts) {
        if (current.has(toast.id)) continue;
        let handle = addToast({
          title: toast.text,
          action: toast.action,
          timeout: Math.max(0, toast.durationMs),
          dedupe: false,
          onClose: () => {
            current.delete(toast.id);
            closeEditorToast(toast.id);
            toast.onClose?.();
          },
        });
        current.set(toast.id, handle);
      }
      for (let [toastId, handle] of [...current])
        activeIds.has(toastId) || (current.delete(toastId), closeToast(handle));
    });
  }, [addToast, closeToast]);
  return null;
}
export {
  ChromePendingToastsConstant,
  ChromePendingToastsCurrentState,
  ChromePendingToastsFilterValue,
  ChromePendingToastsSubscribers,
  pinnedStateListeners,
  closeEditorToast,
  notifyPendingToasts,
  PendingEditorToasts,
  reactChromePendingToasts,
  showEditorActionToast,
  showEditorToast,
  subscribeEditorToasts,
};
// 保留 install（spec 例外 ① 懒加载：经 load_react 取得 React 运行时命名空间，须在启动注入 React 后执行；并调用 initializeCdsIndex）
export function installEditorChromePendingToasts(): () => void {
  return () => {
    reactChromePendingToasts = toModuleNamespace(
      load_react(),
      1,
    );
    initializeCdsIndex();
    ChromePendingToastsCurrentState = null;
  };
}
