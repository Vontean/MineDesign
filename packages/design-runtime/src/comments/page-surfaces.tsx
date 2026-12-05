import { useSyncExternalStore } from "react";
import { useUiLocale } from '../ui-locale.ts';
import { ViewportScale } from "../canvas/viewport-store";
import { PeerCursors } from "../collaboration/peer-cursors";
import { stableAnchorHash } from "./anchor-codec";
import { embedMemoryPrefix } from "../platform/file-content";

/** 画板内页面的滚动位置。 */
export interface PageScroll {
  x: number;
  y: number;
}

const zeroPageScroll: PageScroll = { x: 0, y: 0 };

/** 各画板页面滚动位置的外部存储，供 useSyncExternalStore 订阅。 */
export interface PageScrollStore {
  get(file: string): PageScroll;
  /** 位置有变化才通知订阅者。 */
  set(file: string, x: number, y: number): void;
  subscribe(listener: () => void): () => void;
}

export function createPageScrollStore(): PageScrollStore {
  const entries = new Map<string, PageScroll>();
  const listeners = new Set<() => void>();
  return {
    get: (file) => entries.get(file) ?? zeroPageScroll,
    set(file, x, y) {
      const currentScroll = entries.get(file) ?? zeroPageScroll;
      if (!(currentScroll.x === x && currentScroll.y === y)) {
        entries.set(file, { x, y });
        for (const listener of [...listeners]) listener();
      }
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

/**
 * 监听画板页面里的滚动和指针：滚动时报告 (scrollX, scrollY)，并把最近的指针位置换成页面坐标报告。
 * 只处理受信任的指针事件；窗口不可监听时返回 null，否则返回停止监听的函数。
 */
export function observePageScrollAndPointer(
  targetWindow: Window,
  onPointer: (x: number, y: number) => void,
  onScroll: (x: number, y: number) => void,
): (() => void) | null {
  const toFiniteNumber = (candidate: unknown): number =>
    typeof candidate == "number" && Number.isFinite(candidate) ? candidate : 0;
  let lastPointer: { x: number; y: number } | null = null;
  const reportScrollAndPointer = (): void => {
    try {
      const scrollX = toFiniteNumber(targetWindow.scrollX);
      const scrollY = toFiniteNumber(targetWindow.scrollY);
      onScroll(scrollX, scrollY);
      lastPointer && onPointer(lastPointer.x + scrollX, lastPointer.y + scrollY);
    } catch {}
  };
  const handlePointerMove = (rawEvent: Event): void => {
    const pointerEvent = rawEvent as PointerEvent;
    pointerEvent.isTrusted &&
      ((lastPointer = { x: pointerEvent.clientX, y: pointerEvent.clientY }), reportScrollAndPointer());
  };
  const handlePointerOut = (rawEvent: Event): void => {
    const pointerEvent = rawEvent as PointerEvent;
    pointerEvent.isTrusted && pointerEvent.relatedTarget == null && (lastPointer = null);
  };
  const state = { capture: true, passive: true };
  try {
    targetWindow.addEventListener("pointermove", handlePointerMove, state);
    targetWindow.addEventListener("pointerout", handlePointerOut, state);
    targetWindow.addEventListener("scroll", reportScrollAndPointer, { passive: true });
  } catch {
    return null;
  }
  reportScrollAndPointer();
  return () => {
    try {
      targetWindow.removeEventListener("pointermove", handlePointerMove, state);
      targetWindow.removeEventListener("pointerout", handlePointerOut, state);
      targetWindow.removeEventListener("scroll", reportScrollAndPointer);
    } catch {}
  };
}

/** 指针（视口坐标）换成画板页面内的位置；落在页面外时为 null。 */
export function pagePointerWithinBox(
  clientX: number,
  clientY: number,
  scroll: PageScroll,
  box: { w: number; h: number },
): { left: number; top: number } | null {
  const left = clientX - scroll.x;
  const top = clientY - scroll.y;
  return left < 0 || top < 0 || left > box.w || top > box.h ? null : { left, top };
}

/** 协作光标在某个画板页面内的 key，对应 presence 里的 surface。 */
export function pageCommentSurfaceKey(file: string): string {
  return embedMemoryPrefix() + "page:" + stableAnchorHash(file);
}

/** 画板页面内的协作光标图层。 */
export function PageCommentSurface({ file, box, store }: {
  file: string;
  box: { w: number; h: number };
  store: PageScrollStore;
}) {
  useUiLocale();
  const pageScroll = useSyncExternalStore(
    store.subscribe,
    () => store.get(file),
    () => store.get(file),
  );
  return (
    <ViewportScale>
      {(scale: number) => (
        <PeerCursors
          surface={pageCommentSurfaceKey(file)}
          toLocal={(clientX: number, clientY: number) => pagePointerWithinBox(clientX, clientY, pageScroll, box)}
          glyphScale={1 / scale}
        />
      )}
    </ViewportScale>
  );
}
