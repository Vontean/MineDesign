/** Restored application module; prepare first, initialize in original order. */
import type { ReactElement, ReactNode } from "react";
import { Icon } from "@minedesign/cds/components/icon";
import { initializeCdsIndex } from "@minedesign/cds/index";
import { load_react_jsx_runtime } from "../../dependencies";
import { initializeInspectorContext } from "../inspector/context";
import { toModuleNamespace } from "../../module-helpers";

/** 长按手势只读取触点列表、变更触点并阻止默认行为。 */
interface TouchLikeEvent {
  readonly touches: TouchList;
  readonly changedTouches: TouchList;
  preventDefault(): void;
}

/** 快照历史桥：面板读取的撤销/重做入口，实际回放交给会话历史。 */
interface SnapshotHistoryStore {
  apply(direction: "undo" | "redo"): unknown;
  depths(): { undo: number; redo: number };
}

interface SnapshotHistoryBridge {
  notify(): void;
  stack: {
    exec(): never;
    seed(): never;
    undo(): unknown;
    redo(): unknown;
    canUndo(): boolean;
    canRedo(): boolean;
    redoDepth(): number;
    clear(): void;
    subscribe(listener: () => void): () => boolean;
  };
}

var jsxSessionTouchAndHistory: typeof import("react/jsx-runtime");
const SessionTouchAndHistoryJsx = (iconName: ReactNode): ReactElement => (
  <Icon name={iconName} size={"auto"} className={"shrink-0"} />
);
var SessionTouchAndHistoryJsxValue: ReactElement;
var frameToolGlyph: ReactElement;
function longTouchHandler(onLongTouch: () => void): {
  onTouchStart(event: TouchLikeEvent): void;
  onTouchEnd(event: TouchLikeEvent): void;
  onTouchCancel(): void;
} {
  let value: { x: number; y: number } | null = null;
  return {
    onTouchStart: (touchEvent: TouchLikeEvent): void => {
      if (touchEvent.touches.length !== 1) {
        value = null;
        return;
      }
      let firstTouch = touchEvent.touches[0];
      value = {
        x: firstTouch.clientX,
        y: firstTouch.clientY,
      };
    },
    onTouchEnd: (event: TouchLikeEvent): void => {
      let touchStart = value;
      value = null;
      if (touchStart == null) return;
      let touchEnd = event.changedTouches[0];
      touchEnd != null &&
        (Math.hypot(touchEnd.clientX - touchStart.x, touchEnd.clientY - touchStart.y) >
          12 ||
          (event.preventDefault(), onLongTouch()));
    },
    onTouchCancel: (): void => {
      value = null;
    },
  };
}
function createSnapshotHistoryBridge(historyStore: SnapshotHistoryStore): SnapshotHistoryBridge {
  let values: Set<() => void> = new Set();
  return {
    notify(): void {
      for (let value of values) value();
    },
    stack: {
      exec(): never {
        throw new Error(
          "design-editor history is snapshot-based \u2014 record via the panel edit paths, not UndoStack.exec",
        );
      },
      seed(): never {
        throw new Error(
          "design-editor history is snapshot-based \u2014 record via the panel edit paths, not UndoStack.seed",
        );
      },
      undo: (): unknown => historyStore.apply("undo"),
      redo: (): unknown => historyStore.apply("redo"),
      canUndo: (): boolean => historyStore.depths().undo > 0,
      canRedo: (): boolean => historyStore.depths().redo > 0,
      redoDepth: (): number => historyStore.depths().redo,
      clear(): void {},
      subscribe(listener: () => void): () => boolean {
        values.add(listener);
        return (): boolean => values.delete(listener);
      },
    },
  };
}
export {
  createSnapshotHistoryBridge,
  jsxSessionTouchAndHistory,
  longTouchHandler,
  SessionTouchAndHistoryJsx,
  SessionTouchAndHistoryJsxValue,
  frameToolGlyph,
};
// 保留 install（spec 例外 ① 懒加载：经 load_react_jsx_runtime 取得 React 运行时命名空间，须在启动注入 React 后执行；并调用 initializeCdsIndex、initializeInspectorContext）
export function installEditorSessionTouchAndHistory(): () => void {
  return () => {
    initializeCdsIndex();
    jsxSessionTouchAndHistory = toModuleNamespace(
      load_react_jsx_runtime(),
      1,
    );
    SessionTouchAndHistoryJsxValue = SessionTouchAndHistoryJsx("TextT");
    frameToolGlyph = SessionTouchAndHistoryJsx("FrameHash");
    initializeCdsIndex();
    initializeInspectorContext();
  };
}
