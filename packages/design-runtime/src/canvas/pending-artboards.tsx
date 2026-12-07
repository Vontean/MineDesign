import { uiMessage } from '@minedesign/contracts/ui-messages';
import { useUiLocale } from '../ui-locale.ts';
/** Restored application module; prepare first, initialize in original order. */
import type { ReactElement } from "react";
import { useViewportStore } from "./viewport-store";
import { load_react_jsx_runtime } from "../dependencies";
import { joinClassNames } from "../editor/chrome/overlay-state";
import { toModuleNamespace } from "../module-helpers";
import { artboardRadiusCss } from "../platform/file-content";
import type { Artboard } from "../contracts/canvas";

/** 生成中的画板：规格与是否正在生成。 */
export interface PendingBoard {
  spec: Artboard;
  active: boolean;
}

/** 标题配色：按画板阶段取类名。 */
type PendingTitleTone = "active" | "waiting" | "arrived" | "component";

/** 标题是否该隐藏的状态。 */
interface ArtboardTitleState {
  phoneCanvas: boolean;
  selected: boolean;
  renaming: boolean;
  playing: boolean;
  tweaksOpen: boolean;
  armedByTouch: boolean;
  hovered: boolean;
}

var jsxCanvasPendingArtboards: typeof import("react/jsx-runtime");
var CanvasPendingArtboardsActiveWaitingArrivedConfig: Record<PendingTitleTone, string>;
var CanvasPendingArtboardsElementCache: WeakMap<readonly Artboard[], Map<string, number>>;
function PendingArtboardTitle({
  spec: spec,
  tone: tone,
  className: className,
}: {
  spec: Artboard;
  tone: PendingTitleTone;
  className?: string;
}): ReactElement {
  useUiLocale();
  let viewportStore = useViewportStore();
  return (
    <div
      ref={viewportStore.stamp}
      aria-hidden={"true"}
      data-mega-pending-title={""}
      data-testid={"mega-pending-title-" + spec.file}
      className={joinClassNames(
        "pointer-events-none absolute bottom-full left-0 flex h-6 items-center text-xs select-none",
        CanvasPendingArtboardsActiveWaitingArrivedConfig[tone],
        className,
      )}
      style={{
        width: `calc(${spec.w}px * var(--mega-scale))`,
        transform: "scale(var(--mega-inv-scale))",
        transformOrigin: "left bottom",
        marginBottom: "calc(4px * var(--mega-inv-scale))",
      }}
    >
      <span className={"truncate"}>
        {spec.title ?? (spec.file.replace(/\.dc\.html$/, ""))}
      </span>
    </div>
  );
}
function PendingArtboardFace({
  spec: spec,
  sheen: sheen,
  className: className,
}: {
  spec: Artboard;
  sheen?: boolean;
  className?: string;
}): ReactElement {
  useUiLocale();
  return (
    <div
      aria-hidden={"true"}
      data-testid={"mega-pending-face-" + spec.file}
      className={joinClassNames(
        "pointer-events-none absolute inset-0 bg-om-bg-canvas mc-claude-box",
        sheen && "mc-claude-sheen",
        className,
      )}
      style={{
        borderRadius: artboardRadiusCss(spec.radius),
      }}
    />
  );
}
function PendingArtboards({
  boards: boards,
  sheen: sheen,
}: {
  boards: readonly PendingBoard[];
  sheen?: boolean;
}): ReactElement[] {
  useUiLocale();
  return boards.map(
    (pending: PendingBoard): ReactElement =>
      (() => {
        const _Component = "div";
        const _props = {
          "data-mega-pending": pending.spec.file,
          "data-active": pending.active ? "" : undefined,
          className: "pointer-events-none absolute",
          style: {
            left: pending.spec.x,
            top: pending.spec.y,
            width: pending.spec.w,
            height: pending.spec.h,
          },
          children: [
            <PendingArtboardTitle
              spec={pending.spec}
              tone={pending.active ? "active" : "waiting"}
            />,
            <PendingArtboardFace
              spec={pending.spec}
              sheen={sheen && pending.active}
            />,
          ],
        } as const;
        const _key = pending.spec.file;
        return <_Component key={_key} {..._props} />;
      })(),
  );
}
function artboardAboveDistances(artboards: Artboard[]): Map<string, number> {
  let cachedDistances = CanvasPendingArtboardsElementCache.get(artboards);
  if (cachedDistances) return cachedDistances;
  let distances: Map<string, number> = new Map();
  for (let artboard of artboards) {
    if (artboard.frameless) continue;
    let minDistance: number = 1 / 0;
    for (let otherArtboard of artboards) {
      if (
        otherArtboard === artboard ||
        otherArtboard.x >= artboard.x + artboard.w ||
        otherArtboard.x + otherArtboard.w <= artboard.x
      )
        continue;
      let gap: number = artboard.y - (otherArtboard.y + otherArtboard.h);
      gap >= 0 && gap < minDistance && (minDistance = gap);
    }
    minDistance !== 1 / 0 && distances.set(artboard.file, minDistance);
  }
  CanvasPendingArtboardsElementCache.set(artboards, distances);
  return distances;
}
function artboardTitleHeight(zoomScale: number): number {
  return 28 / zoomScale;
}
function shouldHideArtboardTitle(titleState: ArtboardTitleState): boolean {
  return !(
    titleState.phoneCanvas ||
    titleState.selected ||
    titleState.renaming ||
    titleState.playing ||
    titleState.tweaksOpen ||
    titleState.armedByTouch ||
    titleState.hovered
  );
}
function isAboveTitleRect(
  pointerX: number,
  pointerY: number,
  titleRect: { left: number; right: number; top: number },
): boolean {
  return (
    pointerX >= titleRect.left &&
    pointerX <= titleRect.right &&
    pointerY <= titleRect.top &&
    pointerY >= titleRect.top - 4
  );
}
export {
  artboardAboveDistances,
  artboardTitleHeight,
  CanvasPendingArtboardsActiveWaitingArrivedConfig,
  CanvasPendingArtboardsElementCache,
  isAboveTitleRect,
  jsxCanvasPendingArtboards,
  PendingArtboardFace,
  PendingArtboards,
  PendingArtboardTitle,
  shouldHideArtboardTitle,
};
export function installCanvasPendingArtboards(): () => void {
  return () => {
    jsxCanvasPendingArtboards = toModuleNamespace(
      load_react_jsx_runtime(),
      1,
    );
    CanvasPendingArtboardsActiveWaitingArrivedConfig = {
      active: "text-primary",
      waiting: "text-muted",
      arrived: "text-secondary",
      component: "text-pro",
    };
    CanvasPendingArtboardsElementCache = new WeakMap();
  };
}
