import { PickerBridgeInspectTimeoutMs as pickerInspectTimeoutMs } from "../../editor/picker/bridge";
import { TokenBucket } from "../../platform/rate-limiter";

/**
 * 画布入口与 design-canvas/ 子模块、canvas/load-state、editor/session 共用的常量、纯函数与占位值。
 *
 * 这些是 `export let`：由入口的 installCanvasDesignCanvas 在启动时调用 installCanvasShared() 赋值
 * （赋值依赖其他安装步骤先就绪，所以不在导入时求值），使用方在调用时读取（ESM live binding）。
 */
export let noopCanvasSubscription: () => () => void;
export let zeroCanvasRevision: () => number;
export let artboardRevealSettleTimeoutMs: number;
/** emptyCanvasSelectionFiles 与 emptyCanvasFileSet 是同一个共享的空集合实例。 */
export let emptyCanvasFileSet: Set<string>;
export let emptyCanvasSelectionFiles: Set<string>;
export let singleCanvasCaptureSemaphore: InstanceType<typeof TokenBucket>;
export let parallelCanvasCaptureSemaphore: InstanceType<typeof TokenBucket>;
export let hasActiveUserGesture: () => boolean;

export function installCanvasShared(): void {
  noopCanvasSubscription = (): (() => void) => () => {};
  zeroCanvasRevision = (): number => 0;
  artboardRevealSettleTimeoutMs = 2 * pickerInspectTimeoutMs + 2e3;
  emptyCanvasFileSet = new Set();
  emptyCanvasSelectionFiles = emptyCanvasFileSet;
  singleCanvasCaptureSemaphore = new TokenBucket(1, 1);
  parallelCanvasCaptureSemaphore = new TokenBucket(6, 6);
  hasActiveUserGesture = (): boolean =>
    navigator.userActivation?.isActive === true;
}

export async function readCanvasClipboardText(): Promise<string> {
  try {
    return (await navigator.clipboard?.readText()) ?? "";
  } catch {
    return "";
  }
}

/**
 * 每 30 毫秒检查一次条件，成立时执行 `onReady`；最多重试 `attempts` 次。
 * 用于等待宿主或画板进入可提交状态。
 */
export function runWhenConditionReady(
  condition: () => boolean,
  onReady: () => void,
  attempts: number = 100,
): void {
  if (condition()) {
    onReady();
    return;
  }
  attempts > 0 &&
    setTimeout(
      () => runWhenConditionReady(condition, onReady, attempts - 1),
      30,
    );
}

import type { CanvasSelection } from "../../editor/selection/canvas-selection";

export function canvasSelectionsEqual(first: CanvasSelection, second: CanvasSelection): boolean {
  return first === second
    ? true
    : first.artboards.size !== second.artboards.size ||
        first.notes.size !== second.notes.size ||
        first.elements.size !== second.elements.size
      ? false
      : [...first.artboards].every(
          (artboardId) => second.artboards.has(artboardId),
        ) &&
        [...first.notes].every(
          (noteId) => second.notes.has(noteId),
        ) &&
        [...first.elements].every(
          ([elementId, element]) =>
            second.elements.get(elementId)?.tids.join() === element.tids.join(),
        );
}
