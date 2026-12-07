/** Restored application module; prepare first, initialize in original order. */
import type { TypingQuietScheduler } from "./picker-messages";

/** 调度器在文字编辑期间的内部盒子：展示内容、待开编辑目标与节拍计数。 */
interface TypingQuietBox {
  shown: unknown;
  newBox: number | null;
  beat: number;
  asked: number;
  waits: number;
}

/** 调度器依赖的宿主能力，全部在调用时才读取。 */
interface TypingQuietHost {
  readonly quietMs: number;
  theirsOnItsWay?(): boolean;
  closeBox(): Promise<unknown>;
  give(releaseReason?: string): void;
  caretInFrame(): boolean;
}

/** 文字编辑结束后可用的调度器：基础四方法之上还有待开编辑与拖拽状态。 */
interface SessionTypingQuietScheduler extends TypingQuietScheduler {
  gone(): void;
  replaced(shownBox: unknown, newBox?: number | null): void;
  shown(): unknown;
  newBox(): number | null;
  holds(kind: string): boolean;
  owes(): boolean;
}

function createTypingQuietScheduler(host: TypingQuietHost): SessionTypingQuietScheduler {
  let activeBox: TypingQuietBox | null = null,
    isDragLive: boolean = false,
    pendingKind: string | null | undefined = null,
    quietTimer: ReturnType<typeof setTimeout> | undefined,
    checkQuiet: () => void = (): void => {
      clearTimeout(quietTimer);
      if (!activeBox || pendingKind === null) return;
      let remainingMs = activeBox.beat + host.quietMs - Date.now();
      if (remainingMs > 0) {
        quietTimer = setTimeout(checkQuiet, remainingMs);
        return;
      }
      if (
        activeBox.asked === 0 &&
        activeBox.beat > 0 &&
        host.theirsOnItsWay?.() &&
        Date.now() - (activeBox.waits ||= Date.now()) < host.quietMs
      ) {
        quietTimer = setTimeout(checkQuiet, 100);
        return;
      }
      if (activeBox.asked === 2) return closeBoxNow();
      activeBox.asked++;
      activeBox.beat = Date.now();
      host.closeBox().then(checkQuiet, checkQuiet);
    },
    flushPending: () => void = (): void => {
      if (activeBox || isDragLive || pendingKind === null) return;
      let flushedKind = pendingKind;
      pendingKind = null;
      host.give(flushedKind);
    },
    requestSync: (kind?: string) => void = (kind?: string): void => {
      let wasIdle = pendingKind === null;
      (wasIdle || kind === "rebuild") && (pendingKind = kind);
      wasIdle && activeBox && !host.caretInFrame() && (activeBox.beat = 0);
      wasIdle && checkQuiet();
    },
    closeBoxNow: () => void = (): void => {
      clearTimeout(quietTimer);
      activeBox = null;
      flushPending();
    };
  return {
    boxOpen(): void {
      activeBox = {
        shown: activeBox?.shown ?? null,
        newBox: activeBox?.newBox ?? null,
        beat: Date.now(),
        asked: 0,
        waits: 0,
      };
    },
    beat(): void {
      activeBox &&
        (activeBox = {
          ...activeBox,
          beat: Date.now(),
          asked: 0,
          waits: 0,
        });
    },
    boxClosed: closeBoxNow,
    dragLive(isDragging: boolean): void {
      isDragLive = isDragging;
      flushPending();
    },
    gone(): void {
      isDragLive = false;
      closeBoxNow();
    },
    replaced(shownBox: unknown, newBox: number | null = null): void {
      !activeBox ||
        !shownBox ||
        (activeBox.shown || (activeBox.newBox = newBox),
        (activeBox.shown ??= shownBox),
        requestSync("push"));
    },
    shown: (): unknown => activeBox?.shown ?? null,
    newBox: (): number | null => activeBox?.newBox ?? null,
    holds(kind: string): boolean {
      return (kind === "push" ? !activeBox?.shown : !activeBox && !isDragLive)
        ? false
        : (requestSync(kind), true);
    },
    owes: (): boolean => pendingKind !== null,
  };
}
export {
  createTypingQuietScheduler,
};
