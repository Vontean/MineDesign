/** Restored application module; prepare first, initialize in original order. */
import { load_react } from "../dependencies";
import { toModuleNamespace } from "../module-helpers";

type ClaudeActivity = "working" | "idle" | "unknown";
interface ClaudeActivityStore {
  get(): ClaudeActivity;
  subscribe(subscriber: () => void): () => void;
  dispose(): void;
}
interface ClaudeActivityWindows {
  ownWindow: Window;
  parentWindow: Window | null;
}

var reactPlatformClaudeActivity: typeof import("react");
const FrameClaudeActivityAskValue = "__frame_claude_activity_ask";
const FrameClaudeActivityValue = "__frame_claude_activity";
var createClaudeActivityStoreValue: ClaudeActivityStore | null;
const claudeActivityStore: Pick<ClaudeActivityStore, "get" | "subscribe"> = {
  get: (): ClaudeActivity => getClaudeActivityStore().get(),
  subscribe: (subscriber: () => void): () => void =>
    getClaudeActivityStore().subscribe(subscriber),
};
function createClaudeActivityStore(
  windows: ClaudeActivityWindows,
): ClaudeActivityStore {
  let parentWindow = windows.parentWindow,
    values: Set<() => void> = new Set(),
    text: ClaudeActivity = "unknown",
    flag = false,
    callback = (activityText: ClaudeActivity): void => {
      if (activityText !== text) {
        text = activityText;
        for (let value of [...values])
          try {
            value();
          } catch {}
      }
    },
    handleMessage = (dataset: MessageEvent): void => {
      if (parentWindow === null || dataset.source !== parentWindow) return;
      let data = dataset.data;
      // 上面的判断确认 data 是非空对象，可按消息字段读取。
      typeof data != "object" ||
        data === null ||
        (data as Record<string, unknown>)[FrameClaudeActivityValue] !== true ||
        ((data as { working?: unknown }).working === true
          ? callback("working")
          : (data as { working?: unknown }).working === false && callback("idle"));
    },
    notifySubscribers = (): void => {
      if (!(flag || parentWindow === null)) {
        flag = true;
        try {
          windows.ownWindow.addEventListener("message", handleMessage);
          parentWindow.postMessage(
            {
              [FrameClaudeActivityAskValue]: true,
            },
            "*",
          );
        } catch {}
      }
    };
  return {
    get: (): ClaudeActivity => text,
    subscribe(subscriber: () => void): () => void {
      values.add(subscriber);
      notifySubscribers();
      return () => {
        values.delete(subscriber);
      };
    },
    dispose() {
      flag && windows.ownWindow.removeEventListener("message", handleMessage);
      flag = false;
      values.clear();
      text = "unknown";
    },
  };
}
function getClaudeActivityStore(): ClaudeActivityStore {
  createClaudeActivityStoreValue === null &&
    (createClaudeActivityStoreValue = createClaudeActivityStore({
      ownWindow: window,
      parentWindow:
        (window).parent !== window
          ? (window).parent
          : null,
    }));
  return createClaudeActivityStoreValue;
}
function useClaudeActivity(): ClaudeActivity {
  return (0, reactPlatformClaudeActivity.useSyncExternalStore)(
    claudeActivityStore.subscribe,
    claudeActivityStore.get,
    () => "unknown",
  );
}
export {
  claudeActivityStore,
  createClaudeActivityStore,
  createClaudeActivityStoreValue,
  FrameClaudeActivityAskValue,
  FrameClaudeActivityValue,
  getClaudeActivityStore,
  reactPlatformClaudeActivity,
  useClaudeActivity,
};
// 保留 install（spec 例外 ① 懒加载：经 load_react 取得 React 命名空间）
export function installPlatformClaudeActivity(): () => void {
  return () => {
    reactPlatformClaudeActivity = toModuleNamespace(
      load_react(),
      1,
    );
    createClaudeActivityStoreValue = null;
  };
}
