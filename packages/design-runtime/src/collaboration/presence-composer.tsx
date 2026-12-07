import { uiMessage } from '@minedesign/contracts/ui-messages';
/** Restored application module; prepare first, initialize in original order. */
import { peerMessageMaxLength, peerChatHoldMs, peerChatFadeMs, peerChatExitDelayMs, CollaborationPeerCursorsMcChatHoldMcChatFadeMcChatExitConfig, normalizePeerMessage, peerCollaboratorIndex, peerCollaboratorToken, reactForUsePresenceComposer, type PresenceReporter } from "./peer-cursors";
import { hasBlockingOverlay } from "../editor/chrome/overlay-state";
import { roomPeersStore } from "../platform/file-content";
import type { CSSProperties, ChangeEvent, ReactNode } from "react";

/** 输入框的锚点（指针位置）。 */
interface PresenceAnchorPoint {
  x: number;
  y: number;
}
/** 编辑器传入的 presence 组合器参数。 */
interface PresenceComposerOptions {
  reporter: () => PresenceReporter | null;
  color: string;
  canOpen?: (event: KeyboardEvent) => boolean;
  idleMs?: number;
}

const CollaborationPresenceComposerJoin: (text: string) => string = (text: string): string =>
  Array.from(text)
    .slice(0, peerMessageMaxLength)
    .join("");
function isPeerTextInput(target?: unknown): boolean {
  // 事件目标可能是元素；字段在下面逐个校验。
  let element = target as { tagName?: unknown; isContentEditable?: unknown } | null | undefined;
  return (
    element != null &&
    typeof element.tagName == "string" &&
    (/^(INPUT|TEXTAREA|SELECT)$/.test(element.tagName) ||
      element.isContentEditable === true)
  );
}
function usePresenceComposer({
  reporter: reporter,
  color: color,
  canOpen: canOpen,
  idleMs = peerChatHoldMs,
}: PresenceComposerOptions): ReactNode {
  let [isOpen, setIsOpen] = (0,
    reactForUsePresenceComposer.useState)(false),
    [isLeaving, setIsLeaving] = (0,
    reactForUsePresenceComposer.useState)(false),
    [draft, setDraft] = (0,
    reactForUsePresenceComposer.useState)(""),
    [isFading, setIsFading] = (0,
    reactForUsePresenceComposer.useState)(false),
    closeTimerRef: { current: ReturnType<typeof setTimeout> | undefined } = (0, reactForUsePresenceComposer.useRef)(
      undefined,
    ),
    [bubbleColor, setBubbleColor] = (0,
    reactForUsePresenceComposer.useState)(""),
    // 初始没有锚点；anchors 的类型为 PresenceAnchorPoint | null。
    [anchorPoint, setAnchorPoint] = (0,
    // 初始没有锚点；anchorPoint 的类型为 PresenceAnchorPoint | null。
    reactForUsePresenceComposer.useState)(null as PresenceAnchorPoint | null),
    pointerRef: { current: PresenceAnchorPoint | null } = (0, reactForUsePresenceComposer.useRef)(
      null,
    ),
    isActiveRef: { current: boolean } = (0, reactForUsePresenceComposer.useRef)(
      false,
    );
  isActiveRef.current = isOpen && !isLeaving;
  let bubbleRef: { current: HTMLDivElement | null } = (0, reactForUsePresenceComposer.useRef)(
      null,
    ),
    inputRef: { current: HTMLInputElement | null } = (0, reactForUsePresenceComposer.useRef)(
      null,
    ),
    previousFocusRef: { current: HTMLElement | null } = (0, reactForUsePresenceComposer.useRef)(
      null,
    ),
    timersRef: { current: ReturnType<typeof setTimeout>[] } = (0, reactForUsePresenceComposer.useRef)(
      [],
    ),
    latestPropsRef: {
      current: {
        reporter: () => PresenceReporter | null;
        canOpen?: (event: KeyboardEvent) => boolean;
        idleMs: number;
        color: string;
      };
    } = (0, reactForUsePresenceComposer.useRef)({
      reporter: reporter,
      canOpen: canOpen,
      idleMs: idleMs,
      color: color,
    });
  latestPropsRef.current = {
    reporter: reporter,
    canOpen: canOpen,
    idleMs: idleMs,
    color: color,
  };
  let clearTimers = (): void => {
      for (let timerId of timersRef.current) clearTimeout(timerId);
      timersRef.current = [];
    },
    closeComposer = (): void => {
      clearTimers();
      latestPropsRef.current.reporter()?.say("");
      setIsLeaving(true);
      clearTimeout(closeTimerRef.current);
      closeTimerRef.current = setTimeout((): void => {
        setIsOpen(false);
        setIsLeaving(false);
        setDraft("");
        setIsFading(false);
      }, peerChatExitDelayMs);
      let current: HTMLElement | null = previousFocusRef.current;
      previousFocusRef.current = null;
      let activeElement: Element | null = document.activeElement;
      (activeElement === inputRef.current ||
        activeElement === null ||
        activeElement === document.body) &&
        document.hasFocus() &&
        current?.isConnected &&
        typeof current.focus == "function" &&
        current.focus();
      document.activeElement === inputRef.current &&
        inputRef.current?.blur();
    },
    closeComposerRef: { current: () => void } = (0, reactForUsePresenceComposer.useRef)(
      closeComposer,
    );
  closeComposerRef.current = closeComposer;
  let restartIdleTimers = (): void => {
      clearTimers();
      setIsFading(false);
      let currentIdleMs: number = latestPropsRef.current.idleMs;
      timersRef.current = [
        setTimeout((): void => setIsFading(true), currentIdleMs),
        setTimeout(
          (): void => closeComposerRef.current(),
          currentIdleMs + peerChatFadeMs,
        ),
      ];
    },
    reportMessage = (message: string): void => {
      latestPropsRef.current
        .reporter()
        ?.say(normalizePeerMessage(message).trim());
    };
  (0, reactForUsePresenceComposer.useEffect)((): (() => void) => {
    let handlePointerMove = (event: PointerEvent): void => {
        pointerRef.current = {
          x: event.clientX,
          y: event.clientY,
        };
        isActiveRef.current && setAnchorPoint(pointerRef.current);
      },
      handleSlashKeyDown = (event: KeyboardEvent): void => {
        if (
          event.key !== "/" ||
          event.metaKey ||
          event.ctrlKey ||
          event.altKey ||
          event.repeat ||
          event.defaultPrevented ||
          event.isComposing
        )
          return;
        let {
          reporter: getPresenceReporter,
          canOpen: canOpenComposer,
          color: peerColorHex,
        } = latestPropsRef.current;
        if (
          isPeerTextInput(event.target) ||
          (canOpenComposer !== undefined && !canOpenComposer(event))
        )
          return;
        if (isActiveRef.current) {
          document.activeElement !== inputRef.current &&
            (event.preventDefault(), inputRef.current?.focus(), restartIdleTimers());
          return;
        }
        if (getPresenceReporter()?.live() !== true) return;
        event.preventDefault();
        // document.activeElement 在页面上是 HTMLElement。
        previousFocusRef.current = document.activeElement as HTMLElement | null;
        let selfPeer = roomPeersStore
          .getSnapshot()
          .find((peer): boolean => peer.sameTab);
        setBubbleColor(
          peerCollaboratorToken(
            peerCollaboratorIndex(peerColorHex, selfPeer?.peer ?? ""),
          ),
        );
        setAnchorPoint(pointerRef.current);
        setDraft("");
        setIsFading(false);
        clearTimeout(closeTimerRef.current);
        setIsLeaving(false);
        setIsOpen(true);
        restartIdleTimers();
        inputRef.current?.focus();
      },
      flag: boolean = false,
      handleEscapeKeyDown = (event: KeyboardEvent): void => {
        if (event.key === "Escape") {
          if (!event.repeat) {
            let hasModifier: boolean =
              event.metaKey ||
              event.ctrlKey ||
              event.altKey ||
              event.shiftKey;
            flag =
              isActiveRef.current &&
              !event.defaultPrevented &&
              !event.isComposing &&
              event.keyCode !== 229 &&
              !hasModifier &&
              !isPeerTextInput(event.target) &&
              !hasBlockingOverlay();
          }
          flag &&
            (event.preventDefault(),
            event.stopPropagation(),
            event.repeat || closeComposerRef.current());
        }
      },
      resetEscapeGuard = (event: Event & { key?: string }): void => {
        (event.type === "blur" || event.key === "Escape") && (flag = false);
      };
    window.addEventListener("pointermove", handlePointerMove, true);
    window.addEventListener("keydown", handleSlashKeyDown);
    window.addEventListener("keydown", handleEscapeKeyDown, true);
    window.addEventListener("keyup", resetEscapeGuard, true);
    window.addEventListener("blur", resetEscapeGuard);
    return (): void => {
      window.removeEventListener("pointermove", handlePointerMove, true);
      window.removeEventListener("keydown", handleSlashKeyDown);
      window.removeEventListener("keydown", handleEscapeKeyDown, true);
      window.removeEventListener("keyup", resetEscapeGuard, true);
      window.removeEventListener("blur", resetEscapeGuard);
    };
  }, []);
  (0, reactForUsePresenceComposer.useEffect)(
    (): (() => void) => (): void => {
      for (let timerId of timersRef.current) clearTimeout(timerId);
      clearTimeout(closeTimerRef.current);
      latestPropsRef.current.reporter()?.say("");
    },
    [],
  );
  (0, reactForUsePresenceComposer.useLayoutEffect)(
    (): void => {
      let current: HTMLDivElement | null = bubbleRef.current;
      if (!current) return;
      let anchor: PresenceAnchorPoint = anchorPoint ?? {
          x: window.innerWidth / 2,
          y: window.innerHeight / 2,
        },
        offsetWidth: number = current.offsetWidth,
        offsetHeight: number = current.offsetHeight,
        left: number = Math.max(
          4,
          Math.min(
            anchor.x + 10,
            window.innerWidth - offsetWidth - 4,
          ),
        ),
        top: number =
          anchor.y + 16 + offsetHeight > window.innerHeight - 4
            ? Math.max(4, anchor.y - 12 - offsetHeight)
            : anchor.y + 16;
      current.style.transform =
        "translate(" + left + "px," + top + "px)";
    },
  );
  return isOpen ? (
    <div
      ref={bubbleRef}
      className={"mc-cursor-chat-self"}
      data-fading={isFading ? "true" : undefined}
      data-leaving={isLeaving ? "true" : undefined}
      // 光标气泡的自定义 CSS 变量由 peer-cursors 的样式定义。
      style={{
        ...CollaborationPeerCursorsMcChatHoldMcChatFadeMcChatExitConfig,
        "--mc-chat-hold": idleMs + "ms",
        // 光标气泡的自定义 CSS 变量由 peer-cursors 的样式定义。
      } as CSSProperties}
    >
      <label
        className={"mc-cursor-chat"}
        style={{
          background: bubbleColor,
        }}
      >
        <span className={"mc-cursor-chat-sizer"} aria-hidden={"true"}>
          {draft || (" ")}
        </span>
        <input
          ref={inputRef}
          className={"mc-cursor-chat-input"}
          aria-label={uiMessage("canvas.presenceComposer.cursorChat")}
          autoFocus={true}
          autoComplete={"off"}
          spellCheck={false}
          size={1}
          readOnly={isLeaving}
          value={draft}
          onChange={(event: ChangeEvent<HTMLInputElement>): void => {
            restartIdleTimers();
            let trimmedText: string = CollaborationPresenceComposerJoin(
              event.target.value,
            );
            setDraft(trimmedText);
            reportMessage(trimmedText);
          }}
          onKeyDown={(event): void => {
            isLeaving ||
              event.nativeEvent.isComposing ||
              (restartIdleTimers(),
              event.key === "Escape"
                ? (event.preventDefault(),
                  event.stopPropagation(),
                  draft === ""
                    ? closeComposer()
                    : (setDraft(""), reportMessage(""), restartIdleTimers()))
                : event.key === "Enter"
                  ? (event.preventDefault(), setDraft(""))
                  : event.key === "/" &&
                    event.repeat &&
                    draft === "" &&
                    event.preventDefault());
          }}
        />
      </label>
    </div>
  ) : null;
}
export {
  CollaborationPresenceComposerJoin,
  isPeerTextInput,
  usePresenceComposer,
};
