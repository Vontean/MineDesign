/** Restored application module; prepare first, initialize in original order. */
import {
  type Dynamic,
} from "../../runtime-types";
import { initializeCdsIndex } from "@minedesign/cds/index";
import { useToastManager } from "@minedesign/cds/toast/toast";
import { load_react } from "../../dependencies";
import { toModuleNamespace } from "../../module-helpers";

var reactChromePendingToasts: Dynamic;
var ChromePendingToastsFilterValue: Dynamic;
var ChromePendingToastsCurrentState: null;
let ChromePendingToastsConstant = 1;
const ChromePendingToastsSubscribers = new Set();
const pinnedStateListeners = new Set();
function notifyPendingToasts(): Dynamic {
  for (let listener of ChromePendingToastsSubscribers as Dynamic)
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
  onClose?: Dynamic,
) {
  let toastId = ChromePendingToastsConstant++;
  ChromePendingToastsFilterValue = [
    ...ChromePendingToastsFilterValue,
    {
      id: toastId,
      text: text,
      durationMs: 0,
      action: action,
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
function closeEditorToast(toastId?: Dynamic) {
  ChromePendingToastsFilterValue.some(
    (toast?: Dynamic) => toast.id === toastId,
  ) &&
    ((ChromePendingToastsFilterValue = ChromePendingToastsFilterValue.filter(
      (toast?: Dynamic) => toast.id !== toastId,
    )),
    notifyPendingToasts());
}
function subscribeEditorToasts(listener?: Dynamic) {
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
    toastHandles: Dynamic = (0, reactChromePendingToasts.useRef)(new Map());
  (0, reactChromePendingToasts.useEffect)(() => {
    let forwardPinned: Dynamic = (pinned?: Dynamic) => setPinned(pinned);
    pinnedStateListeners.add(forwardPinned);
    ChromePendingToastsCurrentState !== null &&
      forwardPinned(ChromePendingToastsCurrentState);
    return () => {
      pinnedStateListeners.delete(forwardPinned);
    };
  }, [setPinned]);
  (0, reactChromePendingToasts.useEffect)(() => {
    let current: Dynamic = toastHandles.current;
    return subscribeEditorToasts((toasts?: Dynamic) => {
      let activeIds = new Set(
        toasts.map((toast?: Dynamic): Dynamic => toast.id),
      );
      for (let toast of toasts as Dynamic) {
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
      for (let [toastId, handle] of [...current] as Dynamic)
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
export function installEditorChromePendingToasts(): () => void {
  return () => {
    reactChromePendingToasts = toModuleNamespace(
      load_react(),
      1,
    );
    initializeCdsIndex();
    ChromePendingToastsFilterValue = [];
    ChromePendingToastsCurrentState = null;
  };
}
