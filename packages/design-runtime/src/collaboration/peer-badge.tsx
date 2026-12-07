import { useUiLocale } from '../ui-locale.ts';
/** Restored application module; prepare first, initialize in original order. */
import { initializeCdsIndex } from "@minedesign/cds/index";
import { PeerCursorGlyph } from "./peer-cursors";
import { load_react, load_react_jsx_runtime } from "../dependencies";
import { toModuleNamespace, type ModuleNamespace } from "../module-helpers";
import type { CSSProperties, ReactNode } from "react";

/** 跨淡入文字的两行状态。 */
interface CrossfadeLines {
  a: string;
  b: string;
  front: "a" | "b";
  [key: string]: string;
}
/** 量到的标签宽度。 */
interface CrossfadeMeasuredSize {
  width: number;
  narrows: boolean;
}
/** 协作徽标显示的名字或状态文字。 */
export interface PeerBadgeLabelValue {
  kind: "name" | "words";
  text: string;
  index?: number;
  outMs?: number;
  inMs?: number;
  shimmer?: boolean;
}

var reactCollaborationPeerBadge: ModuleNamespace<typeof import("react")>;
var jsxCollaborationPeerBadge: ModuleNamespace<typeof import("react/jsx-runtime")>;
const CollaborationPeerBadgeConstant: number = 80;
const defaultCrossfadeInMs: number = 120;
var reactForSessionStripPopover: ModuleNamespace<typeof import("react")>;
function CrossfadeLabel({
  text: text,
  outMs: outMs,
  inMs: inMs,
  shimmer: shimmer,
}: {
  text: string;
  outMs: number;
  inMs: number;
  shimmer: boolean;
}): ReactNode {
  useUiLocale();
  // 初始两行文字的状态：第一行显示传入的文字。
  let [value, setLines] = (0, reactCollaborationPeerBadge.useState)({
      a: text,
      b: "",
      front: "a",
      // 初始两行文字的状态由 CrossfadeLines 描述。
    } as CrossfadeLines),
    sizerRef: { current: HTMLSpanElement | null } = (0, reactCollaborationPeerBadge.useRef)(null),
    // 初始还没量到宽度；measuredSize 的类型为 CrossfadeMeasuredSize | null。
    [measuredSize, setMeasuredSize] = (0, reactCollaborationPeerBadge.useState)(
      // 初始还没量到宽度；measuredSize 的类型为 CrossfadeMeasuredSize | null。
      null as CrossfadeMeasuredSize | null,
    ),
    [fontsReadyTick, setFontsReadyTick] = (0, reactCollaborationPeerBadge.useState)(0);
  (0, reactCollaborationPeerBadge.useEffect)((): void => {
    setLines(
      (current): CrossfadeLines =>
        (current.front === "a" ? current.a : current.b) === text
          ? current
          : current.front === "a"
            ? {
                ...current,
                b: text,
                front: "b",
              }
            : {
                ...current,
                a: text,
                front: "a",
              },
    );
  }, [text]);
  (0, reactCollaborationPeerBadge.useEffect)((): (() => void) => {
    let flag: boolean = true;
    (typeof document !== "undefined"
      ? document.fonts?.ready
      : undefined
    )?.then((): void => {
      flag && setFontsReadyTick((count: number): number => count + 1);
    });
    return (): void => {
      flag = false;
    };
  }, []);
  (0, reactCollaborationPeerBadge.useLayoutEffect)((): void => {
    if (!sizerRef.current) return;
    let measuredWidth: number = sizerRef.current.offsetWidth + 1;
    setMeasuredSize(
      (previous): CrossfadeMeasuredSize =>
        previous !== null && previous.width === measuredWidth
          ? previous
          : {
              width: measuredWidth,
              narrows: previous !== null && measuredWidth < previous.width,
            },
    );
  }, [value, fontsReadyTick]);
  let containerTransitionStyle: CSSProperties =
      measuredSize?.narrows === true
        ? {
            transitionDuration: inMs + "ms",
            transitionDelay: outMs + "ms",
          }
        : {
            transitionDuration: outMs + "ms",
            transitionDelay: "0ms",
          },
    callback = (isFront: boolean): CSSProperties =>
      isFront
        ? {
            transitionDuration: inMs + "ms",
            transitionDelay: outMs + "ms",
          }
        : {
            transitionDuration: outMs + "ms",
            transitionDelay: "0ms",
          },
    frontText: string = value.front === "a" ? value.a : value.b;
  return (
    <span
      className={"mc-tip-fade"}
      style={{
        width: measuredSize === null ? undefined : measuredSize.width,
        ...containerTransitionStyle,
      }}
    >
      <span ref={sizerRef} className={"mc-tip-sizer"} aria-hidden={"true"}>
        {frontText}
      </span>
      {["a", "b"].map(
        (lineKey: string): ReactNode => (
          <span
            key={lineKey}
            className={shimmer ? "mc-tip-line mc-tip-shimmer" : "mc-tip-line"}
            data-front={value.front === lineKey ? "true" : undefined}
            style={callback(value.front === lineKey)}
          >
            {value[lineKey]}
          </span>
        ),
      )}
    </span>
  );
}
function PeerBadgeLabel({ tint: tint, label: label }: { tint: string; label: PeerBadgeLabelValue }): ReactNode {
  useUiLocale();
  let value: string = "var(--cds-" + tint + "-500)";
  return label.kind === "name" ? (
    <span
      aria-hidden={"true"}
      className={"mc-peer-tag mc-peer-cursor-label mc-claude-tag-name"}
      style={{
        background: value,
      }}
    >
      {label.text}
    </span>
  ) : (
    <span
      aria-hidden={"true"}
      className={"mc-peer-tag mc-cursor-chat"}
      style={{
        background: value,
      }}
    >
      <CrossfadeLabel
        text={label.text}
        outMs={label.outMs ?? CollaborationPeerBadgeConstant}
        inMs={label.inMs ?? defaultCrossfadeInMs}
        shimmer={label.shimmer === true}
      />
    </span>
  );
}
function PeerBadge({
  tint: tint,
  label: label,
  at: at,
  align = "arrow",
  glideMs = 0,
  glyphScale: glyphScale,
  hidden = false,
  arrowRef: arrowRef,
}: {
  tint: string;
  label: PeerBadgeLabelValue;
  at?: { left: number; top: number };
  align?: "arrow" | "centre";
  glideMs?: number;
  glyphScale?: number;
  hidden?: boolean;
  arrowRef?: { current: HTMLDivElement | null };
}): ReactNode {
  useUiLocale();
  let value: number =
      glyphScale !== undefined &&
      Number.isFinite(glyphScale) &&
      glyphScale > 0
        ? glyphScale
        : 1,
    isGliding: boolean = at !== undefined && glideMs > 0,
    scaleSuffix: string = value === 1 ? "" : " scale(" + String(value) + ")",
    cursorStyle: CSSProperties | undefined =
      at !== undefined
        ? // 光标气泡的自定义 CSS 变量由协作样式定义。
          ({
            transform:
              "translate(" +
              String(at.left) +
              "px," +
              String(at.top) +
              "px)" +
              scaleSuffix,
            transformOrigin: "0 0",
            ...(isGliding
              ? {
                  "--mc-claude-glide": String(glideMs) + "ms",
                }
              : {}),
            // 光标气泡的自定义 CSS 变量由协作样式定义。
          } as CSSProperties)
        : value === 1
          ? undefined
          : {
              transform: scaleSuffix.trim(),
              transformOrigin: "0 0",
            };
  return (
    <div
      aria-hidden={"true"}
      className={"mc-claude-cursor"}
      data-flow={at === undefined ? "" : undefined}
      data-align={
        at !== undefined && align === "centre" ? "centre" : undefined
      }
      data-glide={isGliding ? "" : undefined}
      data-hidden={hidden ? "" : undefined}
      style={cursorStyle}
    >
      <div className={"mc-claude-cursor-unit"}>
        <div ref={arrowRef} className={"mc-claude-cursor-arrow"}>
          <PeerCursorGlyph color={"var(--cds-" + tint + "-500)"} />
        </div>
        <PeerBadgeLabel tint={tint} label={label} />
      </div>
    </div>
  );
}
export {
  CollaborationPeerBadgeConstant,
  CrossfadeLabel,
  jsxCollaborationPeerBadge,
  PeerBadge,
  PeerBadgeLabel,
  reactCollaborationPeerBadge,
  reactForSessionStripPopover,
};
// 保留 install（spec 例外 ① 懒加载：经 load_react、load_react_jsx_runtime 取得 React 运行时命名空间，须在启动注入 React 后执行；并调用 initializeCdsIndex）
export function installCollaborationPeerBadge(): () => void {
  return () => {
    reactCollaborationPeerBadge = toModuleNamespace(
      load_react(),
      1,
    );
    jsxCollaborationPeerBadge = toModuleNamespace(
      load_react_jsx_runtime(),
      1,
    );
    reactForSessionStripPopover = toModuleNamespace(
      load_react(),
      1,
    );
    initializeCdsIndex();
  };
}
