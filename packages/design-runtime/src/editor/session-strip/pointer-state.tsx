/** Restored application module; prepare first, initialize in original order. */
import type * as React from "react";
import { initializeCdsIndex } from "@minedesign/cds/index";
import { load_react, load_react_jsx_runtime } from "../../dependencies";
import { blockingOverlaySelector } from "../chrome/overlay-state";
import { refreshSessionStripPointers } from "./session-strip";
import { ToolbarPrimitivesMediaQuery } from "../toolbar/primitives";
import { toModuleNamespace } from "../../module-helpers";

/** 指针轨迹上的时间与坐标。 */
interface SessionStripPointerPoint {
  x: number;
  y: number;
  at: number;
  perf: number | null;
}
/** 一次指针按下到抬起的记录。 */
export interface SessionStripPointerRecord {
  onStrip: boolean;
  inPopup: boolean;
  mouse: boolean;
  began: SessionStripPointerPoint;
  ended: SessionStripPointerPoint | null;
  runAt?: number;
  early?: boolean;
  stray?: boolean;
  end?: number;
}
/** 遮挡跟踪的边界缓存。 */
interface SessionStripOcclusionEntry {
  left: number;
  top: number;
  end: number;
  since: number;
  movedAt: number;
}

var reactSessionStripPointerState: typeof import("react") & { default: typeof import("react") };
var jsxSessionStripPointerState: typeof import("react/jsx-runtime") & { default: typeof import("react/jsx-runtime") };
var lastStripPointer: SessionStripPointerRecord | null;
const SessionStripPointerStateObservedElements = new WeakSet<Document>();
const SessionStripPointerStateNow = (): number | null =>
  typeof performance === "undefined" ? null : performance.now();
const SessionStripPointerStateLimit = 500;
const pointerMoveThresholdPx = 8;
const pointerSettleWindowMs = 1e3;
const pointerEventMaxAgeMs = 5e3;
const SessionStripPointerStateConstant = 3e3;
const stripHoldMaxDurationMs = 8e3;
const SessionStripPointerStateGetBoundingClientRect = (
  element: Element,
  pointX: number,
  pointY: number,
): boolean => {
  let bounds: DOMRect = element.getBoundingClientRect();
  return (
    bounds.width > 0 &&
    bounds.height > 0 &&
    pointX >= bounds.left &&
    pointX <= bounds.right &&
    pointY >= bounds.top &&
    pointY <= bounds.bottom
  );
};
/** 指针事件里用于时间与坐标比较的字段；DOM 与 React 事件都满足。 */
interface SessionStripPointerEvent {
  readonly timeStamp: number;
  readonly clientX: number;
  readonly clientY: number;
  readonly detail: number;
}
const SessionStripPointerStateAbs = (
  event: SessionStripPointerEvent,
  startAt: number,
  startX: number,
  startY: number,
): boolean =>
  Math.abs(event.timeStamp - startAt) <= SessionStripPointerStateLimit &&
  Math.abs(event.clientX - startX) <= pointerMoveThresholdPx &&
  Math.abs(event.clientY - startY) <= pointerMoveThresholdPx;
const SessionStripPointerStateSubscribers = new Set<Element>();
var SessionStripPointerStateCurrentState: ReturnType<typeof setTimeout> | null;
var pointerSuppressionDeadline: number | null;
const SessionStripPointerStateHandler = (callback: FrameRequestCallback): void => {
  typeof requestAnimationFrame == "function" &&
    requestAnimationFrame(() => requestAnimationFrame(callback));
};
const elementMovementThresholdPx = 4;
const SessionStripPointerStateElementCache: WeakMap<Element, SessionStripOcclusionEntry> = new WeakMap();
var SessionStripContext: React.Context<boolean>;
function recentStripPointer(
  pointer: SessionStripPointerRecord | null,
  allowStray = false,
): SessionStripPointerRecord | null {
  return pointer === null ||
    pointer.ended === null ||
    (pointer.onStrip && !(allowStray && pointer.stray === true)) ||
    pointer.inPopup ||
    pointer.mouse ||
    !(pointer.ended.at - pointer.began.at >= 0)
    ? null
    : pointer;
}
function observeSessionStripPointers(root: Document): void {
  SessionStripPointerStateObservedElements.has(root) ||
    (SessionStripPointerStateObservedElements.add(root),
    root.addEventListener(
      "pointerdown",
      (event: PointerEvent): void => {
        if (event.isPrimary === false) return;
        let now: number | null = SessionStripPointerStateNow();
        for (let element of Array.from(
          root.querySelectorAll("[data-mc-through]"),
        )) {
          let expiresAt: number = Number(
            element.getAttribute("data-mc-through") || Number.NaN,
          );
          (now !== null &&
            now < expiresAt &&
            expiresAt - now <= stripHoldMaxDurationMs) ||
            element.removeAttribute("data-mc-through");
        }
        let target: (EventTarget & Partial<Element>) | null = event.target,
          stripElement: Element | null = target?.closest?.("[data-mc-strip]") ?? null,
          pointerRecord: SessionStripPointerRecord = {
            onStrip: stripElement !== null,
            inPopup:
              target?.closest?.(blockingOverlaySelector) != null,
            mouse: event.pointerType === "mouse",
            began: {
              x: event.clientX,
              y: event.clientY,
              at: event.timeStamp,
              perf: now,
            },
            ended: null,
          },
          eventAgeMs: number = now === null ? -1 : now - event.timeStamp;
        stripElement !== null &&
          event.pointerType !== "mouse" &&
          eventAgeMs >= 0 &&
          eventAgeMs <= pointerEventMaxAgeMs &&
          (pointerRecord.early = event.timeStamp < sessionStripHoldUntil(stripElement));
        // recentStripPointer 只返回 ended 非空的记录。
        let previousPointer: SessionStripPointerRecord | null = recentStripPointer(
            lastStripPointer,
            true,
          ),
          sincePreviousEndMs: number =
// 保持原实现：缺失时与原来一样抛错。
            previousPointer === null ? -1 : event.timeStamp - previousPointer.ended!.at,
          previousRunAt: number =
// 保持原实现：缺失时与原来一样抛错。
            previousPointer === null ? 0 : (previousPointer.runAt ?? previousPointer.ended!.at);
        previousPointer !== null &&
          sincePreviousEndMs >= 0 &&
          sincePreviousEndMs <= SessionStripPointerStateLimit &&
          event.timeStamp - previousRunAt < pointerSettleWindowMs &&
          ((pointerRecord.runAt = previousRunAt),
          (pointerRecord.stray =
            event.pointerType !== "mouse" &&
            stripElement !== null &&
            SessionStripPointerStateGetBoundingClientRect(
              stripElement,
// 保持原实现：缺失时与原来一样抛错。
              previousPointer.ended!.x,
              previousPointer.ended!.y,
            )));
        lastStripPointer = pointerRecord;
      },
      true,
    ),
    root.addEventListener(
      "pointerup",
      (event: PointerEvent): void => {
        event.isPrimary !== false &&
          lastStripPointer !== null &&
          (lastStripPointer.ended = {
            at: event.timeStamp,
            x: event.clientX,
            y: event.clientY,
            perf: SessionStripPointerStateNow(),
          });
        refreshSessionStripPointers();
      },
      true,
    ));
}
function suppressSessionStripClick(event: SessionStripPointerEvent): boolean {
  let pointer: SessionStripPointerRecord | null = lastStripPointer;
  return event.detail === 0 || pointer === null
    ? false
    : pointer.stray === true || pointer.early === true
      ? SessionStripPointerStateAbs(
          event,
          pointer.began.at,
          pointer.began.x,
          pointer.began.y,
        ) ||
        (pointer.ended !== null &&
          SessionStripPointerStateAbs(
            event,
            pointer.ended.at,
            pointer.ended.x,
            pointer.ended.y,
          ))
      : !pointer.onStrip &&
        pointer.ended !== null &&
        SessionStripPointerStateAbs(
          event,
          pointer.ended.at,
          pointer.ended.x,
          pointer.ended.y,
        );
}
function sessionStripUsesTouch(): boolean {
  try {
    return (
      typeof matchMedia == "function" &&
      matchMedia(ToolbarPrimitivesMediaQuery)?.matches === true
    );
  } catch {
    return false;
  }
}
function recordSessionStripOcclusion(
  strip: Element,
  shouldTrack?: boolean,
): void {
  let entry: SessionStripOcclusionEntry | undefined = SessionStripPointerStateElementCache.get(strip);
  if (!shouldTrack) {
    entry !== undefined && SessionStripPointerStateElementCache.delete(strip);
    return;
  }
  let now = SessionStripPointerStateNow(),
    bounds: DOMRect = strip.getBoundingClientRect(),
    hasMoved: boolean =
      entry === undefined ||
      Math.abs(bounds.left - entry.left) > elementMovementThresholdPx ||
      Math.abs(bounds.top - entry.top) > elementMovementThresholdPx,
    lastPointer: SessionStripPointerRecord | null = lastStripPointer,
    lastPointerAt: number | null =
      lastPointer === null
        ? null
        : lastPointer.ended === null
          ? lastPointer.began.perf
          : lastPointer.ended.perf,
    sinceLastPointerMs: number = now === null || lastPointerAt === null ? -1 : now - lastPointerAt,
    isStripPointerSettling: boolean =
      lastPointer !== null &&
      ((lastPointer.onStrip && lastPointer.stray !== true && lastPointer.early !== true) ||
        lastPointer.inPopup) &&
      sinceLastPointerMs >= 0 &&
      sinceLastPointerMs <=
        (lastPointer.ended === null
          ? pointerSettleWindowMs
          : SessionStripPointerStateLimit);
  isStripPointerSettling &&
    entry !== undefined &&
    ([entry.left, entry.top] = [bounds.left, bounds.top]);
  if (
    !hasMoved ||
    now === null ||
    !(bounds.width > 0 && bounds.height > 0) ||
    !sessionStripUsesTouch()
  )
    return;
  if (isStripPointerSettling) {
    entry === undefined &&
      SessionStripPointerStateElementCache.set(strip, {
        left: bounds.left,
        top: bounds.top,
        end: 0,
        since: now,
        movedAt: 0,
      });
    return;
  }
  let since: number =
      entry !== undefined &&
      (now < entry.end ||
        now - entry.movedAt <= pointerSettleWindowMs)
        ? entry.since
        : now,
    nextEntry: SessionStripOcclusionEntry = {
      left: bounds.left,
      top: bounds.top,
      end: Math.min(
        now +
          SessionStripPointerStateConstant +
          SessionStripPointerStateLimit,
        since + stripHoldMaxDurationMs,
      ),
      since: since,
      movedAt: now,
    };
  SessionStripPointerStateElementCache.set(strip, nextEntry);
  SessionStripPointerStateHandler(() => {
    let currentTime = SessionStripPointerStateNow();
    currentTime !== null &&
      SessionStripPointerStateElementCache.get(strip) === nextEntry &&
      (nextEntry.end = Math.min(
        nextEntry.end,
        currentTime + SessionStripPointerStateLimit,
      ));
    refreshSessionStripPointers();
  });
}
function sessionStripHoldUntil(strip: Element): number {
  let pointer: SessionStripPointerRecord | null = recentStripPointer(lastStripPointer),
    pointerHoldUntil: number =
      pointer !== null &&
      pointer.end !== undefined &&
      // recentStripPointer 只返回 ended 非空的记录。
      SessionStripPointerStateGetBoundingClientRect(
        strip,
// 保持原实现：缺失时与原来一样抛错。
        pointer.ended!.x,
        pointer.ended!.y,
      )
        ? pointer.end
        : 0;
  return Math.max(
    SessionStripPointerStateElementCache.get(strip)?.end ?? 0,
    pointerHoldUntil,
  );
}
function sessionStripPointerDeadline(
  strip: Element,
  now: number,
): number {
  return Math.max(
    SessionStripPointerStateElementCache.get(strip)?.end ?? 0,
    sessionStripReleaseDeadline(strip, now),
  );
}
function sessionStripReleaseDeadline(
  strip: Element,
  now: number,
): number {
  // recentStripPointer 只返回 ended 非空的记录。
  let pointer: SessionStripPointerRecord | null = recentStripPointer(lastStripPointer);
// 保持原实现：缺失时与原来一样抛错。
  if (pointer === null || pointer.ended!.perf === null) return 0;
  if (pointer.end === undefined) {
// 保持原实现：缺失时与原来一样抛错。
    let sinceReleaseMs = now - pointer.ended!.perf;
    if (
      !(sinceReleaseMs >= 0 && sinceReleaseMs <= pointerEventMaxAgeMs) ||
      !SessionStripPointerStateGetBoundingClientRect(
        strip,
// 保持原实现：缺失时与原来一样抛错。
        pointer.ended!.x,
        pointer.ended!.y,
      )
    )
      return 0;
    let beganBeforeFloor =
      pointerSuppressionDeadline !== null &&
      pointer.began.perf !== null &&
      pointer.began.perf < pointerSuppressionDeadline;
    beganBeforeFloor ||
      (pointerSuppressionDeadline =
        now +
        SessionStripPointerStateConstant +
        pointerSettleWindowMs);
    let floorDeadline: number = pointerSuppressionDeadline ?? 0;
    pointer.end = Math.min(
      now +
        SessionStripPointerStateConstant +
        SessionStripPointerStateLimit,
      floorDeadline,
    );
    SessionStripPointerStateHandler(() => {
      let currentTime = SessionStripPointerStateNow();
      currentTime !== null &&
        !beganBeforeFloor &&
        pointerSuppressionDeadline === floorDeadline &&
        (pointerSuppressionDeadline = Math.min(
          floorDeadline,
          currentTime + pointerSettleWindowMs,
        ));
      currentTime !== null &&
        pointer.end !== undefined &&
        (pointer.end = Math.min(
          pointer.end,
          currentTime + SessionStripPointerStateLimit,
          pointerSuppressionDeadline ?? 0,
        ));
      refreshSessionStripPointers();
    });
  }
  // 上方分支已为 pointer.end 赋值。
  return now < pointer.end! &&
    SessionStripPointerStateGetBoundingClientRect(
      strip,
// 保持原实现：缺失时与原来一样抛错。
      pointer.ended!.x,
      pointer.ended!.y,
    )
    ? pointer.end
    : 0;
}
export {
  jsxSessionStripPointerState,
  observeSessionStripPointers,
  reactSessionStripPointerState,
  recentStripPointer,
  recordSessionStripOcclusion,
  SessionStripContext,
  sessionStripHoldUntil,
  sessionStripPointerDeadline,
  SessionStripPointerStateAbs,
  lastStripPointer as SessionStripPointerStateAlias,
  SessionStripPointerStateConstant,
  SessionStripPointerStateCurrentState,
  SessionStripPointerStateElementCache,
  SessionStripPointerStateGetBoundingClientRect,
  SessionStripPointerStateHandler,
  SessionStripPointerStateLimit,
  pointerMoveThresholdPx,
  pointerSettleWindowMs,
  pointerEventMaxAgeMs,
  stripHoldMaxDurationMs,
  elementMovementThresholdPx,
  pointerSuppressionDeadline as SessionStripPointerStateMinValue,
  SessionStripPointerStateNow,
  SessionStripPointerStateObservedElements,
  SessionStripPointerStateSubscribers,
  sessionStripReleaseDeadline,
  sessionStripUsesTouch,
  suppressSessionStripClick,
};
export function set_SessionStripPointerStateCurrentState(nextState: any): any {
  SessionStripPointerStateCurrentState = nextState;
  return nextState;
}
// 保留 install（spec 例外 ① 懒加载：经 load_react、load_react_jsx_runtime 取得 React 运行时命名空间，须在启动注入 React 后执行；并调用 initializeCdsIndex、访问 document）
export function installEditorSessionStripPointerState(): () => void {
  return () => {
    reactSessionStripPointerState = toModuleNamespace(
      load_react(),
      1,
    );
    initializeCdsIndex();
    jsxSessionStripPointerState = toModuleNamespace(
      load_react_jsx_runtime(),
      1,
    );
    lastStripPointer = null;
    typeof document !== "undefined" && observeSessionStripPointers(document);
    SessionStripPointerStateCurrentState = null;
    pointerSuppressionDeadline = null;
    SessionStripContext = (0, reactSessionStripPointerState.createContext)(
      true,
    );
  };
}
