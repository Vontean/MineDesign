/** Restored application module; prepare first, initialize in original order. */

/** 重开提示用到的存储与计时器端口。 */
interface ReopenNote {
  why: string;
  at: number;
  focus?: string;
}
interface ReopenTimers {
  now(): number;
  setTimeout(callback: () => void, delayMs: number): unknown;
}
interface ReopenAnnouncement {
  timers: ReopenTimers;
  leadMs?: number;
  maxHoldMs?: number;
  say(message: string): void;
  message: string;
  isTyping?(): boolean;
  hasUnsentEdits?(): boolean;
  reopen(): void;
  note?: {
    store: Pick<globalThis.Storage, "setItem"> | null | undefined;
    why: string;
    focus?: string;
  };
}
interface ReopenedAnnouncement {
  store?: Pick<globalThis.Storage, "getItem" | "removeItem"> | null;
  now: number;
  say(message: string): void;
  message(note: ReopenNote): string;
  focus(id?: string): void;
}

const AppifactReopenedKey = "appifact-reopened";
function scheduleTypingAwareAnnouncement(
  announcement: ReopenAnnouncement,
): Promise<void> {
  let timers = announcement.timers,
    leadMs = announcement.leadMs ?? 2500,
    typingDeadlineMs = leadMs + (announcement.maxHoldMs ?? 15e3),
    announcedAt = timers.now();
  try {
    announcement.say(announcement.message);
  } catch {}
  let isTyping = () => {
      try {
        return announcement.isTyping?.() === true;
      } catch {
        return false;
      }
    },
    hasUnsentEdits = () => {
      try {
        return announcement.hasUnsentEdits?.() === true;
      } catch {
        return false;
      }
    };
  return new Promise((resolve: () => void) => {
    let reopen = () => {
        if (announcement.note !== undefined)
          try {
            announcement.note.store?.setItem(
              AppifactReopenedKey,
              JSON.stringify({
                why: announcement.note.why,
                at: timers.now(),
                ...(announcement.note.focus !== undefined
                  ? {
                      focus: announcement.note.focus,
                    }
                  : {}),
              }),
            );
          } catch {}
        try {
          announcement.reopen();
        } finally {
          resolve();
        }
      },
      checkReopen = () => {
        let elapsedMs = timers.now() - announcedAt;
        if (
          elapsedMs >= leadMs &&
          !hasUnsentEdits() &&
          (!isTyping() || elapsedMs >= typingDeadlineMs)
        ) {
          reopen();
          return;
        }
        timers.setTimeout(
          checkReopen,
          elapsedMs < leadMs ? Math.min(leadMs - elapsedMs, 250) : 250,
        );
      };
    checkReopen();
  });
}
function consumeReopenMessage(
  storage:
    | Pick<globalThis.Storage, "getItem" | "removeItem">
    | null
    | undefined,
  now: number,
): ReopenNote | undefined {
  let value: string | null = null;
  try {
    value = storage?.getItem(AppifactReopenedKey) ?? null;
  } catch {
    return;
  }
  if (value !== null) {
    try {
      storage?.removeItem(AppifactReopenedKey);
    } catch {}
    try {
      let note: { why?: unknown; at?: unknown; focus?: unknown } | null =
        JSON.parse(value);
      return note === null ||
        typeof note.why != "string" ||
        typeof note.at != "number" ||
        now - note.at > 6e4 ||
        now < note.at - 1e3
        ? undefined
        : {
            why: note.why,
            at: note.at,
            ...(typeof note.focus == "string"
              ? {
                  focus: note.focus,
                }
              : {}),
          };
    } catch {
      return;
    }
  }
}
function announceReopenedArtifact(
  announcement: ReopenedAnnouncement,
): boolean {
  let value = consumeReopenMessage(announcement.store, announcement.now);
  if (value === undefined) return false;
  try {
    announcement.focus(value.focus);
  } catch {}
  try {
    announcement.say(announcement.message(value));
  } catch {}
  return true;
}
export {
  announceReopenedArtifact,
  AppifactReopenedKey,
  consumeReopenMessage,
  scheduleTypingAwareAnnouncement,
};
