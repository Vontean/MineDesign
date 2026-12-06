import { pastedElementGeometry } from '../../editor/insert/drop-targets';
import { randomSessionToken } from '../working-state';
import type { Point } from "../../contracts/geometry";

type PlacementMode = "keep" | "flow" | null;

interface DropPlanLanding {
  tid: number;
}

interface DropPlan {
  landing: DropPlanLanding[];
}

interface HoverArtboardEntry {
  isFreeCanvas(html: string): Promise<boolean>;
  dropPlanAt(token: string, point: Point, members: unknown[], mode: PlacementMode): Promise<DropPlan | null>;
  dropPlanClear(token: string): void;
  moveHost(token: string, mode: "open" | "close"): Promise<boolean>;
}

interface HoverTarget {
  file: string;
  opened: Promise<boolean>;
}

interface HoverSession {
  gestureKey: string;
  token: string;
  html: string | null;
  member: unknown;
  laidOut: Map<string, Promise<boolean>>;
  target: HoverTarget | null;
  closing: Map<string, Promise<boolean>>;
  inFlight: Promise<void> | null;
  pending: { cx: number; cy: number; mode: PlacementMode } | null;
}

interface DropPreviewDependencies {
  readonly artboardEntries: { current: ReadonlyMap<string, HoverArtboardEntry> };
  readonly hoverSession: { current: HoverSession | null };
  readonly requestPreview: (event: HoverSession, target: HoverTarget, x: number, y: number, mode: PlacementMode) => void;
  readonly pageContents: { current: { artboards: { file: string; x: number; y: number }[] } };
}

interface ObjectHoverDependencies {
  readonly artboardEntries: { current: ReadonlyMap<string, HoverArtboardEntry> };
  readonly dropInProgress: { current: boolean };
  readonly hoverSession: { current: HoverSession | null };
  readonly closeHoverTarget: (keepFile?: string) => void;
  readonly requestPreview: (event: HoverSession, target: HoverTarget, x: number, y: number, mode: PlacementMode) => void;
  readonly readObjectHtml: (object: HoveredObject) => Promise<string | null>;
  readonly playingFile: { current: string | null };
  readonly fullscreenActive: { current: boolean };
}

interface HoveredObject {
  file?: string;
  note?: string;
}

interface ObjectHoverEvent {
  key: string;
  target: string | null;
  at: { x: number; y: number; w: number; h: number };
  point: Point;
  object: HoveredObject;
  ctrl: boolean;
}

/** 画布对象悬停在目标画板上时运行：在目标画板中计算落点计划（dropPlanAt）并显示插入预览，请求进行中时只保留最新坐标排队。 */
export function requestDropPlanPreview(
  deps: DropPreviewDependencies,
  event: HoverSession,
  target: HoverTarget,
  pointX: number,
  pointY: number,
  placementMode: PlacementMode,
): void {
  if (event.inFlight) {
    event.pending = {
      cx: pointX,
      cy: pointY,
      mode: placementMode,
    };
    return;
  }
  const html = event.html;
  const member = event.member;
  if (!html || !member) return;
  const entry = deps.artboardEntries.current.get(target.file);
  const artboard = deps.pageContents.current.artboards.find(
      (candidate) => candidate.file === target.file,
    );
  if (!entry || !artboard) return;
  let isLaidOutPromise = event.laidOut.get(target.file);
  isLaidOutPromise ||
    ((isLaidOutPromise = entry.isFreeCanvas(html).then(
      (isFree) => !isFree,
      (): boolean => false,
    )),
    event.laidOut.set(target.file, isLaidOutPromise));
  event.inFlight = Promise.all([target.opened, isLaidOutPromise])
    .then(
      ([isOpened, isLaidOut]) =>
        isOpened && isLaidOut
          ? entry.dropPlanAt(
              event.token,
              {
                x: pointX - artboard.x,
                y: pointY - artboard.y,
              },
              [member],
              placementMode,
            )
          : null,
    )
    .then(
      (plan) => {
        event.target === target &&
          (!plan ||
            !plan.landing.some(
              (landingItem) => landingItem.tid === 0,
            )) &&
          entry.dropPlanClear(event.token);
      },
      (): void => {},
    )
    .finally((): void => {
      event.inFlight = null;
      const pending = event.pending;
      event.pending = null;
      pending &&
        event.target &&
        deps.hoverSession.current === event &&
        deps.requestPreview(
          event,
          event.target,
          pending.cx,
          pending.cy,
          pending.mode,
        );
    });
}

/** 把画布对象（说明、图形或无框画板）拖过其他画板时运行：建立拖动会话、打开目标画板的移动宿主，并刷新落点预览。 */
export function trackObjectHoverOverArtboard(
  deps: ObjectHoverDependencies,
  event: ObjectHoverEvent,
): void {
  let session = deps.hoverSession.current;
  session &&
    session.gestureKey !== event.key &&
    (deps.closeHoverTarget(), (session = null));
  const isOtherGestureActive = deps.dropInProgress.current || deps.fullscreenActive.current;
  if (!session) {
    if (!event.target || isOtherGestureActive) return;
    const state = {
        ew: event.at.w,
        eh: event.at.h,
        ox: 0,
        oy: 0,
        gx: event.point.x - event.at.x,
        gy: event.point.y - event.at.y,
      };
    const newSession: HoverSession = {
        gestureKey: event.key,
        token: randomSessionToken(),
        html: null,
        member: null,
        laidOut: new Map(),
        target: null,
        closing: new Map(),
        inFlight: null,
        pending: null,
      };
    deps.hoverSession.current = newSession;
    session = newSession;
    deps.readObjectHtml(event.object)
      .then((objectHtml) => {
        deps.hoverSession.current === newSession &&
          ((newSession.html = objectHtml),
          (newSession.member = objectHtml
            ? pastedElementGeometry(objectHtml, state)
            : null));
      })
      .catch((): void => {});
  }
  const hoverTarget =
    event.target &&
    !isOtherGestureActive &&
    event.target !== deps.playingFile.current &&
    event.target !== (event.object.file ?? null)
      ? event.target
      : null;
  session.target && session.target.file !== hoverTarget && deps.closeHoverTarget();
  if (!!hoverTarget) {
    const activeSession = session;
    if (!activeSession.target) {
      const entry = deps.artboardEntries.current.get(hoverTarget);
      const sessionAtOpen = activeSession;
      activeSession.target = {
        file: hoverTarget,
        opened: (activeSession.closing.get(hoverTarget) ?? Promise.resolve())
          .then(
            (): Promise<boolean> =>
              entry?.moveHost(sessionAtOpen.token, "open") ?? Promise.resolve(false),
          )
          .catch((): false => false),
      };
    }
    deps.requestPreview(
      activeSession,
      activeSession.target,
      event.point.x,
      event.point.y,
      event.ctrl ? "keep" : "flow",
    );
  }
}
