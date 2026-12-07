/** Restored application module; prepare first, initialize in original order. */
import type { FrozenStyleStore } from "../../contracts/layout-group";

import type { PickerPayload } from "../../contracts/session-editor";

/** 校验时会就地删除不合格字段，所以按可写的可选视图处理。 */
type WritablePickerPayload = {
  -readonly [K in keyof PickerPayload]: PickerPayload[K];
};

/** 归一化后的放置消息；type 与 rect 可能被删掉，交由下游按缺省处理。 */
type NormalizedPickerPayload = Omit<
  { -readonly [K in keyof PickerPayload]: PickerPayload[K] },
  "type" | "rect" | "path" | "dir" | "targetTid" | "position"
> & {
  type?: string;
  rect?: Record<string, number> | null;
  path?: { readonly d: string } | null;
  dir?: { readonly x?: number; readonly y?: number } | null;
  targetTid?: number | null;
  position?: string | null;
};

const FrozenStyleCache: new () => FrozenStyleStore = class {
  key: string = "";
  styles: Map<number, string> = new Map();
  clear(): void {
    this.key = "";
    this.styles.clear();
  }
  capture(key: string, tid: number, readStyle: () => string): void {
    key !== this.key && (this.clear(), (this.key = key));
    this.styles.has(tid) || this.styles.set(tid, readStyle());
  }
  baselineFor(key: string, tid: number): string | undefined {
    return key === this.key ? this.styles.get(tid) : undefined;
  }
  tids(key: string): number[] {
    return key === this.key ? [...this.styles.keys()] : [];
  }
  forget(key: string): void {
    key === this.key && this.clear();
  }
};
const LayoutFrozenStyleMmLlHhVvCcSsQqTtAaZzPattern: RegExp = /^[MmLlHhVvCcSsQqTtAaZz0-9\s,.eE+-]+$/;
function isSafeSvgPath(pathData?: unknown): boolean {
  return (
    typeof pathData == "string" &&
    pathData.length > 0 &&
    pathData.length <= 1e5 &&
    LayoutFrozenStyleMmLlHhVvCcSsQqTtAaZzPattern.test(pathData)
  );
}
function isFiniteRect(rect?: { x?: unknown; y?: unknown; w?: unknown; h?: unknown }): boolean {
  return typeof rect != "object" || rect == null
    ? false
    : (["x", "y", "w", "h"] as const).every((key): boolean => {
        let coordinate = rect[key];
        return (
          typeof coordinate == "number" &&
          Number.isFinite(coordinate) &&
          Math.abs(coordinate) < 1e6
        );
      });
}
function validateResizeMessage(message: PickerPayload): PickerPayload | null {
  let isSaneNumber = (candidate?: unknown): boolean =>
    typeof candidate == "number" &&
    Number.isFinite(candidate) &&
    Math.abs(candidate) < 1e6;
  if (
    (message.width == null && message.height == null) ||
    (message.width != null && !isSaneNumber(message.width)) ||
    (message.height != null && !isSaneNumber(message.height))
  )
    return null;
  let sanitized: WritablePickerPayload = {
    ...message,
  };
  for (let side of ["left", "top", "right", "bottom"] as const)
    sanitized[side] != null && !isSaneNumber(sanitized[side]) && delete sanitized[side];
  sanitized.left != null && delete sanitized.right;
  sanitized.top != null && delete sanitized.bottom;
  return sanitized;
}
function validateRotateMessage(message: PickerPayload): PickerPayload | null {
  let angle = message.angle;
  return typeof angle == "number" &&
    Number.isFinite(angle) &&
    Math.abs(angle) <= 360
    ? message
    : null;
}
function normalizePickerPayload(payload?: PickerPayload): NormalizedPickerPayload {
  let sanitized: NormalizedPickerPayload = {
    ...payload,
  };
  sanitized.rect != null && !isFiniteRect(sanitized.rect) && delete sanitized.rect;
  sanitized.path != null &&
    !(typeof sanitized.path == "object" && isSafeSvgPath(sanitized.path.d)) &&
    delete sanitized.path;
  sanitized.dir != null &&
    !(
      (sanitized.dir.x === 1 || sanitized.dir.x === -1) &&
      (sanitized.dir.y === 1 || sanitized.dir.y === -1)
    ) &&
    delete sanitized.dir;
  sanitized.targetTid != null &&
    !Number.isInteger(sanitized.targetTid) &&
    (sanitized.targetTid = null);
  let position = sanitized.position;
  position !== "before" &&
    position !== "after" &&
    position !== "into" &&
    position !== "root-end" &&
    (sanitized.position = "root-end");
  return sanitized;
}
export {
  FrozenStyleCache,
  isFiniteRect,
  isSafeSvgPath,
  LayoutFrozenStyleMmLlHhVvCcSsQqTtAaZzPattern,
  normalizePickerPayload,
  validateResizeMessage,
  validateRotateMessage,
};
