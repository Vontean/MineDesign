import { uiMessage } from '@minedesign/contracts/ui-messages';
import { useUiLocale } from '../ui-locale.ts';
/** Restored application module; prepare first, initialize in original order. */
import { initializeCdsIndex } from "@minedesign/cds/index";
import { tokens } from "@minedesign/cds/theme/tokens";
import { load_react, load_react_jsx_runtime } from "../dependencies";
import { toModuleNamespace, type ModuleNamespace } from "../module-helpers";
import { cachedRoomCapability, hasRoomCapability, roomPeersStore } from "../platform/file-content";
import { getUserNames } from "../platform/user-capabilities";
import type { ComponentType, ReactNode } from "react";

/** 房间成员（文件内容层维护的 peer 记录）。 */
type RoomPeer = ReturnType<typeof roomPeersStore.getSnapshot>[number];
/** 一条待显示的远端光标。 */
export interface PeerCursor {
  peer: string;
  x: number;
  y: number;
  name: string;
  collaborator: number;
  idleMs: number;
  message: string;
}
/** 光标位置（上报与本地缓存共用）。 */
interface PeerPosition {
  s: string;
  x: number;
  y: number;
}
/** 带上报时间的光标位置。 */
interface PeerSentPosition extends PeerPosition {
  at: number;
}
/** presence 上报的载荷。 */
type PresencePayload =
  | {
      cursor: {
        s: string;
        x: number;
        y: number;
        t: number;
        m?: string;
      } | null;
    }
  | {
      who: {
        n: string;
        c: string;
      };
    };
/** 本机光标的上报器。 */
export interface PresenceReporter {
  move(surfaceId: string, x: number, y: number): void;
  say(message: string): void | boolean;
  live(): boolean;
  clear(): void;
  setWho(name: string, color: string): void;
  dispose(): void;
}
/** 消息气泡的淡入模式下共享的 CSS 时长变量。 */
type PeerChatTimingStyle = Record<"--mc-chat-hold" | "--mc-chat-fade" | "--mc-chat-exit", string>;

var reactCollaborationPeerCursors: ModuleNamespace<typeof import("react")>;
var reactForUsePeerSelectionGroups: ModuleNamespace<typeof import("react")>;
var reactForUsePresenceComposer: ModuleNamespace<typeof import("react")>;
var jsxCollaborationPeerCursors: ModuleNamespace<typeof import("react/jsx-runtime")>;
var CollaborationPeerCursorsResolvedValue: number;
var CollaborationPeerCursorsLimit: number;
var CollaborationPeerCursorsDelayMs: number;
var CollaborationPeerCursorsItems: string[];
var CollaborationPeerCursorsPattern: RegExp;
var CollaborationPeerCursorsCache: Map<string, number>;
var CollaborationPeerCursorsConstant: number;
var peerMessageMaxLength: number;
var peerChatHoldMs: number;
var peerChatFadeMs: number;
var peerChatExitDelayMs: number;
var CollaborationPeerCursorsMcChatHoldMcChatFadeMcChatExitConfig: PeerChatTimingStyle;
var PeerCursorLabel: ComponentType<{
  name: string;
  color: string;
  message: string;
  dim: boolean;
  working: boolean;
}>;
var emptyPeerUserNames: Map<string, string>;
function PeerCursorGlyph({ color: color }: { color: string }): ReactNode {
  useUiLocale();
  return (
    <svg
      aria-hidden={"true"}
      width={"16"}
      height={"16"}
      viewBox={"0 0 16 16"}
      className={"mc-peer-cursor-arrow"}
    >
      <path
        d={"M1.5 1.2 L14 7.2 L8.4 8.6 L6.4 14.5 Z"}
        fill={color}
        stroke={"#fff"}
        strokeWidth={"1.2"}
        strokeLinejoin={"round"}
      />
    </svg>
  );
}
function peerColor(items: string): string {
  let index: number = 0;
  for (let charIndex = 0; charIndex < items.length; charIndex++)
    index = (index * 31 + items.charCodeAt(charIndex)) >>> 0;
  return (
    CollaborationPeerCursorsItems[
      index % CollaborationPeerCursorsItems.length
    ] ?? "#788c5d"
  );
}
function peerCollaboratorIndex(colorHex: unknown, peerId: string): number {
  return (
    (typeof colorHex == "string" && CollaborationPeerCursorsPattern.test(colorHex)
      ? CollaborationPeerCursorsCache.get(colorHex.toLowerCase())
      : undefined) ??
    CollaborationPeerCursorsCache.get(peerColor(peerId)) ??
    1
  );
}
function peerCollaboratorToken(collaboratorIndex: number): string {
  return (
    tokens.editor.collaborator[collaboratorIndex]?.cssVar ??
    tokens.editor.collaborator[1].cssVar
  );
}
function peerMotionReduced(): boolean {
  return (
    typeof matchMedia == "function" &&
    matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}
function usePeerMessageVisibility(messageShape?: string): { current: HTMLSpanElement | null } {
  let elementRef: { current: HTMLSpanElement | null } = (0, reactForUsePresenceComposer.useRef)(null),
    lastLayoutRef: { current: { w: number; h: number; shape?: string } | null } = (0, reactForUsePresenceComposer.useRef)(null),
    current = elementRef.current,
    isFaded: boolean =
      current != null &&
      typeof getComputedStyle == "function" &&
      parseFloat(getComputedStyle(current).opacity) < 0.2;
  (0, reactForUsePresenceComposer.useLayoutEffect)((): void => {
    let element = elementRef.current;
    if (!element) return;
    let state = {
        w: element.offsetWidth,
        h: element.offsetHeight,
        shape: messageShape,
      },
      previousLayout = lastLayoutRef.current;
    lastLayoutRef.current = state;
    if (
      !previousLayout ||
      previousLayout.shape === messageShape ||
      !state.w ||
      !state.h ||
      typeof element.animate != "function"
    )
      return;
    for (let animation of element.getAnimations?.() ?? [])
      // 动画由光标气泡的 CSS keyframes 生成，运行时可读 animationName。
      (animation as CSSAnimation).animationName || animation.cancel();
    if (isFaded || peerMotionReduced()) {
      element.animate(
        [
          {
            opacity: 0,
          },
          {
            opacity: 1,
          },
        ],
        {
          duration: 160,
          easing: "ease-out",
        },
      );
      return;
    }
    let startScale: number = Math.min(
        2,
        Math.max(
          0.5,
          Math.sqrt((previousLayout.w / state.w) * (previousLayout.h / state.h)),
        ),
      ),
      isLineShape: boolean = messageShape === "line";
    element.animate(
      [
        {
          transform: "scale(" + startScale + ")",
          transformOrigin: "0 0",
        },
        {
          transform: "scale(1)",
          transformOrigin: "0 0",
        },
      ],
      {
        duration: isLineShape ? 200 : 160,
        easing: isLineShape ? "cubic-bezier(.2,.9,.3,1.15)" : "ease-in",
      },
    );
  });
  return elementRef;
}
function normalizePeerMessage(message: string): string {
  let normalized: string = Array.from(
    message
      .replace(/[\p{Cc}\p{Zl}\p{Zp}\s]+/gu, " ")
      .replace(/[^\P{Cf}\u200C\u200D]+/gu, ""),
  )
    .slice(0, peerMessageMaxLength)
    .join("");
  return /^[\s\u200C\u200D\p{Variation_Selector}]*$/u.test(normalized)
    ? ""
    : normalized;
}
function createPresenceReporter(reporterOptions: {
  now?: () => number;
  minDelta?: number;
  idleNullMs?: number;
} = {}): PresenceReporter {
  let getNow: () => number = reporterOptions.now ?? ((): number => Date.now()),
    minDelta: number = reporterOptions.minDelta ?? 0.002,
    idleNullMs: number =
      reporterOptions.idleNullMs ?? CollaborationPeerCursorsResolvedValue,
    isDisabled: boolean = !hasRoomCapability(),
    lastSent: PeerSentPosition | undefined,
    lastPosition: PeerPosition | undefined,
    pendingTimer: ReturnType<typeof setTimeout> | undefined,
    pendingMove: PeerPosition | undefined,
    idleTimer: ReturnType<typeof setTimeout> | undefined,
    flag: boolean = false,
    text: string = "";
  async function sendPresence(payload: PresencePayload): Promise<void> {
    if (isDisabled) return;
    let roomCapability = await cachedRoomCapability();
    if (typeof roomCapability?.presence != "function") {
      isDisabled = true;
      return;
    }
    try {
      await roomCapability.presence.call(roomCapability, payload);
    } catch (error: unknown) {
      // 宿主错误是带 code 的对象；非对象按无 code 处理。
      let errorCode: unknown =
        // 宿主错误是带 code 的对象；非对象按无 code 处理。
        typeof error == "object" && error !== null ? (error as { code?: unknown }).code : "";
      errorCode !== "upstream_error" &&
        errorCode !== "invalid_argument" &&
        (isDisabled = true);
    }
  }
  function clearPresence(): void {
    idleTimer !== undefined && clearTimeout(idleTimer);
    idleTimer = undefined;
    pendingMove = undefined;
    lastSent = undefined;
    flag &&
      ((flag = false),
      sendPresence({
        cursor: null,
      }));
  }
  function reportCursor(
    surfaceId: string,
    x: number,
    y: number,
  ): void {
    let timestamp: number = getNow();
    lastSent = {
      s: surfaceId,
      x: x,
      y: y,
      at: timestamp,
    };
    lastPosition = {
      s: surfaceId,
      x: x,
      y: y,
    };
    flag = true;
    let roundCoordinate = (coordinate: number): number =>
      Math.round(coordinate * 1e4) / 1e4;
    sendPresence({
      cursor: {
        s: surfaceId.slice(0, CollaborationPeerCursorsConstant),
        x: roundCoordinate(x),
        y: roundCoordinate(y),
        t: timestamp,
        ...(text === ""
          ? {}
          : {
              m: text,
            }),
      },
    });
    idleTimer !== undefined && clearTimeout(idleTimer);
    idleTimer = setTimeout(clearPresence, idleNullMs);
  }
  let callback = (): void => state.clear();
  typeof addEventListener == "function" &&
    addEventListener("pagehide", callback);
  let state: PresenceReporter = {
    move(surfaceId: string, x: number, y: number): void {
      if (
        isDisabled ||
        !Number.isFinite(x) ||
        !Number.isFinite(y) ||
        (lastSent &&
          lastSent.s === surfaceId &&
          Math.abs(lastSent.x - x) < minDelta &&
          Math.abs(lastSent.y - y) < minDelta)
      )
        return;
      let timestamp: number = getNow();
      if (
        lastSent &&
        lastSent.s === surfaceId &&
        timestamp - lastSent.at < CollaborationPeerCursorsDelayMs
      ) {
        pendingMove = {
          s: surfaceId,
          x: x,
          y: y,
        };
        pendingTimer ??= setTimeout((): void => {
          pendingTimer = undefined;
          let pendingPosition = pendingMove;
          pendingMove = undefined;
          pendingPosition && reportCursor(pendingPosition.s, pendingPosition.x, pendingPosition.y);
        }, CollaborationPeerCursorsDelayMs);
        return;
      }
      pendingMove = undefined;
      reportCursor(surfaceId, x, y);
    },
    say(message: string): boolean {
      let normalizedMessage: string = normalizePeerMessage(message);
      if (isDisabled || normalizedMessage === text || !lastPosition) return false;
      text = normalizedMessage;
      let position: PeerPosition = pendingMove ?? lastPosition;
      pendingMove = undefined;
      reportCursor(position.s, position.x, position.y);
      return true;
    },
    live: (): boolean => !isDisabled && lastPosition !== undefined,
    clear(): void {
      clearPresence();
    },
    setWho(name: string, color: string): void {
      let displayName: string = Array.from(name).slice(0, 40).join(""),
        colorHex: string = CollaborationPeerCursorsPattern.test(color)
          ? color
          : "";
      (displayName === "" && colorHex === "") ||
        sendPresence({
          who: {
            n: displayName,
            c: colorHex,
          },
        });
    },
    dispose(): void {
      clearPresence();
      isDisabled = true;
      pendingTimer !== undefined && clearTimeout(pendingTimer);
      typeof removeEventListener == "function" &&
        removeEventListener("pagehide", callback);
    },
  };
  return state;
}
function getPeerCursors(
  peers: readonly RoomPeer[],
  surfaceId: string,
  nowMs: number,
  userNames: Map<string, string> = emptyPeerUserNames,
): PeerCursor[] {
  let items: PeerCursor[] = [];
  for (let peer of peers) {
    if (peer.sameTab) continue;
    let cursor: unknown = peer.presence.cursor;
    if (typeof cursor != "object" || cursor === null) continue;
    // presence.cursor 由本模块写入，字段在下面逐个校验。
    let peerCursor: Record<string, unknown> = cursor as Record<string, unknown>;
    if (peerCursor.s !== surfaceId) continue;
    let t: unknown = peerCursor.t,
      reportedAt: number =
        typeof t == "number" && Number.isFinite(t)
          ? Math.min(t, nowMs)
          : peer.updatedAt,
      ageMs: number = nowMs - reportedAt;
    if (ageMs >= CollaborationPeerCursorsResolvedValue) continue;
    let x: unknown = peerCursor.x,
      y3: unknown = peerCursor.y;
    if (
      typeof x != "number" ||
      typeof y3 != "number" ||
      !Number.isFinite(x) ||
      !Number.isFinite(y3)
    )
      continue;
    let who: unknown = peer.presence.who,
      // presence.who 由本模块写入，字段在下面逐个校验。
      whoInfo: Record<string, unknown> = typeof who == "object" && who !== null ? who as Record<string, unknown> : {},
      displayName: string = (
        (peer.by !== null && userNames.get(peer.by)) ||
        (typeof whoInfo.n == "string" ? whoInfo.n : "")
      ).slice(0, 40),
      collaboratorIndex: number = peerCollaboratorIndex(whoInfo.c, peer.peer),
      messageAgeMs: number =
        peer.updatedAt > 0 ? nowMs - peer.updatedAt : ageMs,
      message: string =
        typeof peerCursor.m == "string" &&
        messageAgeMs <
          peerChatHoldMs +
            peerChatFadeMs
          ? normalizePeerMessage(peerCursor.m).trim()
          : "";
    items.push({
      peer: peer.peer,
      x: x,
      y: y3,
      name: displayName,
      collaborator: collaboratorIndex,
      idleMs: Math.max(0, ageMs),
      message: message,
    });
  }
  return items;
}
function usePeerProfiles(peers: readonly RoomPeer[]): Map<string, string> {
  let userIdsKey: string = [
      ...new Set(
        peers.flatMap(
          (peer: RoomPeer): string[] =>
            peer.by !== null && !peer.sameTab ? [peer.by] : [],
        ),
      ),
    ].sort().join(`
`),
    [userNames, setUserNames] = (0, reactForUsePresenceComposer.useState)(
      emptyPeerUserNames,
    );
  (0, reactForUsePresenceComposer.useEffect)((): (() => void) | undefined => {
    if (userIdsKey === "") return;
    let flag: boolean = true;
    getUserNames(
      userIdsKey.split(`
`),
    ).then((names: Map<string, string>): void => {
      flag && setUserNames(names);
    });
    return (): void => {
      flag = false;
    };
  }, [userIdsKey]);
  return userNames;
}
function usePeerCursors(
  surfaceId: string,
  getNow: () => number = Date.now,
): PeerCursor[] {
  let peers = (0,
    reactForUsePresenceComposer.useSyncExternalStore)(
      roomPeersStore.subscribe,
      roomPeersStore.getSnapshot,
      roomPeersStore.getSnapshot,
    ),
    userNames: Map<string, string> = usePeerProfiles(peers),
    [, setTick] = (0, reactForUsePresenceComposer.useState)(0);
  (0, reactForUsePresenceComposer.useEffect)((): (() => void) => {
    let intervalId = setInterval(
      (): void => setTick((tick: number): number => tick + 1),
      5e3,
    );
    return (): void => clearInterval(intervalId);
  }, []);
  return getPeerCursors(peers, surfaceId, getNow(), userNames);
}
function PeerCursors({
  surface: surface,
  toLocal: toLocal,
  glyphScale: glyphScale,
  className: className,
  now: now,
  working: working,
}: {
  surface: string;
  toLocal: (x: number, y: number) => { left: number; top: number } | null;
  glyphScale?: number;
  className?: string;
  now?: () => number;
  working?: Set<string>;
}): ReactNode {
  useUiLocale();
  let cursors: PeerCursor[] = usePeerCursors(surface, now),
    glyphScaleFactor: number =
      glyphScale !== undefined &&
      Number.isFinite(glyphScale) &&
      glyphScale > 0
        ? glyphScale
        : 1;
  return (
    <div
      aria-hidden={"true"}
      className={"mc-peer-cursors " + (className ?? "")}
    >
      {cursors.map((cursor: PeerCursor): ReactNode => {
        let localPosition: { left: number; top: number } | null = toLocal(cursor.x, cursor.y);
        if (localPosition === null) return null;
        let isIdle: boolean = cursor.idleMs >= CollaborationPeerCursorsLimit,
          cursorColor: string = peerCollaboratorToken(cursor.collaborator);
        return (() => {
          const _Component = "div";
          const _props = {
            className: "mc-peer-cursor",
            "data-idle": isIdle ? "true" : undefined,
            style: {
              transform:
                "translate(" +
                localPosition.left +
                "px," +
                localPosition.top +
                "px)" +
                (glyphScaleFactor === 1 ? "" : " scale(" + glyphScaleFactor + ")"),
              transformOrigin: "0 0",
            },
            children: [
              <PeerCursorGlyph color={cursorColor} />,
              <PeerCursorLabel
                name={cursor.name}
                color={cursorColor}
                message={cursor.message}
                dim={isIdle}
                working={working?.has(cursor.peer) === true}
              />,
            ],
          } as const;
          const _key = cursor.peer;
          return <_Component key={_key} {..._props} />;
        })();
      })}
    </div>
  );
}
export {
  CollaborationPeerCursorsCache,
  emptyPeerUserNames,
  CollaborationPeerCursorsConstant,
  peerMessageMaxLength,
  peerChatHoldMs,
  peerChatFadeMs,
  CollaborationPeerCursorsDelayMs,
  peerChatExitDelayMs,
  CollaborationPeerCursorsItems,
  CollaborationPeerCursorsLimit,
  CollaborationPeerCursorsMcChatHoldMcChatFadeMcChatExitConfig,
  CollaborationPeerCursorsPattern,
  CollaborationPeerCursorsResolvedValue,
  createPresenceReporter,
  getPeerCursors,
  jsxCollaborationPeerCursors,
  normalizePeerMessage,
  peerCollaboratorIndex,
  peerCollaboratorToken,
  peerColor,
  PeerCursorGlyph,
  PeerCursorLabel,
  PeerCursors,
  peerMotionReduced,
  reactCollaborationPeerCursors,
  reactForUsePeerSelectionGroups,
  reactForUsePresenceComposer,
  usePeerCursors,
  usePeerMessageVisibility,
  usePeerProfiles,
};
export function installCollaborationPeerCursors(): () => void {
  return () => {
    reactCollaborationPeerCursors = toModuleNamespace(
      load_react(),
      1,
    );
    reactForUsePeerSelectionGroups = toModuleNamespace(
      load_react(),
      1,
    );
    initializeCdsIndex();
    reactForUsePresenceComposer = toModuleNamespace(
      load_react(),
      1,
    );
    initializeCdsIndex();
    jsxCollaborationPeerCursors = toModuleNamespace(
      load_react_jsx_runtime(),
      1,
    );
    CollaborationPeerCursorsResolvedValue = 15 * 6e4;
    CollaborationPeerCursorsLimit = 6e4;
    CollaborationPeerCursorsDelayMs = 33;
    CollaborationPeerCursorsItems = [
      "#62744c",
      "#b04e72",
      "#5b7596",
      "#a3651f",
      "#7a6ba8",
      "#3f7a75",
    ];
    CollaborationPeerCursorsPattern = /^#[0-9a-f]{6}$/i;
    CollaborationPeerCursorsCache = new Map([
      ["#7a6ba8", 1],
      ["#b04e72", 2],
      ["#3f7a75", 3],
      ["#62744c", 4],
      ["#a3651f", 5],
      ["#5b7596", 6],
      ["#c7c9d1", 6],
    ]);
    CollaborationPeerCursorsConstant = 128;
    peerMessageMaxLength = 50;
    peerChatHoldMs = 5e3;
    peerChatFadeMs = 600;
    peerChatExitDelayMs = 150;
    CollaborationPeerCursorsMcChatHoldMcChatFadeMcChatExitConfig = {
      get "--mc-chat-hold"() { return (peerChatHoldMs) + ("ms"); },
      get "--mc-chat-fade"() { return (peerChatFadeMs) + ("ms"); },
      get "--mc-chat-exit"() { return (peerChatExitDelayMs) + ("ms"); },
    };
    PeerCursorLabel = (0, reactForUsePresenceComposer.memo)(function ({
      name: name,
      color: color,
      message: message,
      dim: dim,
      working: working,
    }: {
      name: string;
      color: string;
      message: string;
      dim: boolean;
      working: boolean;
    }): ReactNode {
      let messageStateRef: { current: { m: string; n: number } } = (0, reactForUsePresenceComposer.useRef)({
        m: "",
        n: 0,
      });
      message !== messageStateRef.current.m &&
        (messageStateRef.current = {
          m: message,
          n: message === "" ? messageStateRef.current.n : messageStateRef.current.n + 1,
        });
      let [seenBeat, setSeenBeat] = (0,
        reactForUsePresenceComposer.useState)(0),
        mode = message !== "" && seenBeat !== messageStateRef.current.n ? "line" : "name",
        labelRef = usePeerMessageVisibility(mode);
      return dim && mode === "name" && !working ? null : (
        <span
          ref={labelRef}
          className={
            "mc-peer-tag " +
            (mode === "name" ? "mc-peer-cursor-label" : "mc-cursor-chat")
          }
          data-mode={mode}
          data-working={working && mode === "name" ? "true" : undefined}
          data-beat={mode === "line" ? messageStateRef.current.n % 2 : undefined}
          style={{
            background: color,
            ...CollaborationPeerCursorsMcChatHoldMcChatFadeMcChatExitConfig,
          }}
          onAnimationEnd={(event): void => {
            event.target === event.currentTarget &&
              event.animationName ===
                "mc-cursor-chat-fade-" + (messageStateRef.current.n % 2) &&
              setSeenBeat(messageStateRef.current.n);
          }}
        >
          {mode === "name" ? (<span key={"name"} className={"mc-peer-tag-name"}>
              {(name || "Someone").slice(0, 16)}
            </span>) : (<span key={"line"} className={"mc-peer-tag-line"}>
              {message}
            </span>)}
          {working && mode === "name" ? (<span className={"mc-peer-tag-dots"}>
              <i />
              <i />
              <i />
            </span>) : (null)}
        </span>
      );
    });
    emptyPeerUserNames = new Map();
  };
}
