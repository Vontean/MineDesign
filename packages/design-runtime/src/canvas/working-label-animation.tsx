import { uiMessage } from '@minedesign/contracts/ui-messages';
import { useUiLocale } from '../ui-locale.ts';
/** Restored application module; prepare first, initialize in original order. */
import type { ReactElement, ReactNode, RefObject } from "react";
import { PeerCursorGlyph } from "../collaboration/peer-cursors";
import { load_react, load_react_jsx_runtime } from "../dependencies";
import { toModuleNamespace, type ModuleNamespace } from "../module-helpers";

interface WorkingLabelPoint {
  x: number;
  y: number;
}
interface WorkingLabelRadii {
  rx: number;
  ry: number;
}
interface WorkingLabelStroke {
  t0: number;
  T: number;
  dx: number;
  dy: number;
  bend: number;
}
interface WorkingLabelSweep {
  from: WorkingLabelPoint;
  rest: WorkingLabelPoint;
  strokes: WorkingLabelStroke[];
}
interface WorkingLabelWander {
  strokes: WorkingLabelStroke[];
  rest: WorkingLabelPoint;
}
var reactCanvasWorkingLabelAnimation: ModuleNamespace<typeof import("react")>;
var reactForClaudeWorkingLabel: ModuleNamespace<typeof import("react")>;
var CanvasWorkingLabelAnimationHandler: (t: number) => number;
var CanvasWorkingLabelAnimationPow: (t: number) => number;
var pulseEnvelope: (t: number) => number;
var CanvasWorkingLabelAnimationReduce: (strokeList: WorkingLabelStroke[]) => number;
var jsxCanvasWorkingLabelAnimation: ModuleNamespace<typeof import("react/jsx-runtime")>;
const CanvasWorkingLabelAnimationLabel = (): string => uiMessage("canvas.workingLabelAnimation.theAgentIsWorking");
var labelBoxWidth: number;
var labelBoxHeight: number;
var edgePadding: number;
var springStiffness: number;
var springDamping: number;
var wanderDelayMin: number;
var wanderDelayJitter: number;
function createSeededRandom(seed: number): () => number {
  let state: number = seed >>> 0;
  return (): number => {
    state = (state + 1831565813) >>> 0;
    let mixed: number = Math.imul(state ^ (state >>> 15), state | 1);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}
function workingLabelPosition(
  origin: WorkingLabelPoint,
  strokes: WorkingLabelStroke[],
  time: number,
): WorkingLabelPoint {
  let x: number = origin.x,
    y: number = origin.y;
  for (let stroke of strokes) {
    let progress: number = (time - stroke.t0) / stroke.T;
    if (progress <= 0) continue;
    let eased: number = CanvasWorkingLabelAnimationPow(progress);
    x += stroke.dx * eased;
    y += stroke.dy * eased;
    let length: number = Math.hypot(stroke.dx, stroke.dy);
    if (length > 0 && stroke.bend !== 0 && progress < 1) {
      let bendScale: number =
        (stroke.bend * pulseEnvelope(progress)) / length;
      x += -stroke.dy * bendScale;
      y += stroke.dx * bendScale;
    }
  }
  return {
    x: x,
    y: y,
  };
}
function workingLabelTravel(
  random: () => number,
  fromPoint: WorkingLabelPoint,
  toPoint: WorkingLabelPoint,
  startTime: number,
  bendSign: number,
): WorkingLabelStroke[] {
  let dx: number = toPoint.x - fromPoint.x,
    dy: number = toPoint.y - fromPoint.y,
    distance: number = Math.hypot(dx, dy),
    stretch: number =
      random() < 0.75 ? 0.05 + 0.08 * random() : -(0.05 + 0.06 * random()),
    skew: number = (random() - 0.5) * 0.1,
    state: WorkingLabelStroke = {
      t0: startTime,
      T: 0.9 + 0.25 * random() + Math.min(0.2, distance / 600),
      dx: dx * (1 + stretch) - dy * skew,
      dy: dy * (1 + stretch) + dx * skew,
      bend: bendSign * (0.1 + 0.1 * random()) * distance,
    };
  return [
    state,
    {
      t0: startTime + (0.7 + 0.08 * random()) * state.T,
      T: 0.5 + 0.2 * random(),
      dx: dx - state.dx,
      dy: dy - state.dy,
      bend: 0,
    },
  ];
}
function workingLabelSweep(
  random: () => number,
  { rx: rx, ry: ry }: WorkingLabelRadii,
): WorkingLabelSweep {
  let direction: number = random() < 0.65 ? 1 : -1,
    restPoint: WorkingLabelPoint = {
      x: (random() - 0.5) * 0.3 * rx,
      y: (random() - 0.3) * 0.4 * ry,
    },
    bendSign: number = random() < 0.7 ? direction : -direction,
    yOffset: number = bendSign === direction ? 0 : 0.2,
    startPoint: WorkingLabelPoint = {
      x: direction * (0.72 + 0.2 * random()) * rx,
      y: (0.65 - yOffset + 0.3 * random()) * ry,
    };
  if (random() < 0.6)
    return {
      from: startPoint,
      strokes: workingLabelTravel(random, startPoint, restPoint, 0, bendSign),
      rest: restPoint,
    };
  let reversePoint: WorkingLabelPoint = {
      x: restPoint.x + direction * (0.1 + 0.3 * random()) * rx,
      y: restPoint.y - (0.4 + 0.4 * random()) * ry,
    },
    firstStroke: WorkingLabelStroke = {
      t0: 0,
      T: 0.85 + 0.2 * random(),
      dx: reversePoint.x - startPoint.x,
      dy: reversePoint.y - startPoint.y,
      bend:
        bendSign * 0.12 * Math.hypot(reversePoint.x - startPoint.x, reversePoint.y - startPoint.y),
    };
  return {
    from: startPoint,
    strokes: [
      firstStroke,
      ...workingLabelTravel(
        random,
        reversePoint,
        restPoint,
        (0.5 + 0.1 * random()) * firstStroke.T,
        -bendSign,
      ),
    ],
    rest: restPoint,
  };
}
function workingLabelWander(
  random: () => number,
  fromPoint: WorkingLabelPoint,
  { rx: rx, ry: ry }: WorkingLabelRadii,
  startTime: number,
): WorkingLabelWander {
  let clamp: (amount: number, limit: number) => number = (amount: number, limit: number): number =>
      Math.min(limit, Math.max(-limit, amount)),
    farthestPoint: WorkingLabelPoint = fromPoint,
    farthestDistance: number = -1;
  for (let index: number = 0; index < 8 && farthestDistance < 30; index++) {
    let angle: number = random() * 2 * Math.PI,
      radius: number = 30 + 50 * random(),
      candidate: WorkingLabelPoint = {
        x: clamp(fromPoint.x + radius * Math.cos(angle), 0.62 * rx),
        y: clamp(fromPoint.y + 0.6 * radius * Math.sin(angle), 0.5 * ry),
      },
      candidateDistance: number = Math.hypot(candidate.x - fromPoint.x, candidate.y - fromPoint.y);
    candidateDistance > farthestDistance && ((farthestDistance = candidateDistance), (farthestPoint = candidate));
  }
  return {
    strokes: workingLabelTravel(
      random,
      fromPoint,
      farthestPoint,
      startTime,
      random() < 0.5 ? 1 : -1,
    ),
    rest: farthestPoint,
  };
}
function animateWorkingLabel(
  labelElement: HTMLElement,
  cursorElement: HTMLElement,
  tagElement: HTMLElement,
  prefersReducedMotion: boolean,
): () => void {
  let isStatic: boolean = prefersReducedMotion || typeof requestAnimationFrame != "function",
    clientWidth: number = labelElement.clientWidth,
    clientHeight: number = labelElement.clientHeight,
    getRadii: () => WorkingLabelRadii = (): WorkingLabelRadii => ({
      rx: Math.max(
        0,
        (clientWidth -
          labelBoxWidth -
          2 * edgePadding) /
          2,
      ),
      ry: Math.max(
        0,
        (clientHeight -
          labelBoxHeight -
          2 * edgePadding) /
          2,
      ),
    }),
    random: () => number = createSeededRandom(Math.random() * 4294967296),
    sweep: WorkingLabelSweep = workingLabelSweep(random, getRadii()),
    from: WorkingLabelPoint = sweep.from,
    strokes: WorkingLabelStroke[] = sweep.strokes,
    tagX: number = Number.NaN,
    tagY: number = 0,
    tagVelocityX: number = 0,
    tagVelocityY: number = 0,
    elapsed: number = 0.18,
    lastTimestamp: number = -1,
    frameHandle: number = 0,
    idleTimer: ReturnType<typeof setTimeout> | undefined,
    tick: (timestamp: number) => boolean = (timestamp: number): boolean => {
      let deltaTime: number =
        lastTimestamp < 0 ? 0 : Math.min(0.05, Math.max(0, (timestamp - lastTimestamp) / 1e3));
      lastTimestamp = timestamp;
      elapsed += deltaTime;
      let { rx: radiusX, ry: radiusY }: WorkingLabelRadii = getRadii(),
        targetOffset: WorkingLabelPoint = isStatic
          ? sweep.rest
          : workingLabelPosition(from, strokes, elapsed),
        cursorX: number =
          edgePadding +
          radiusX +
          Math.min(radiusX, Math.max(-radiusX, targetOffset.x)),
        cursorY: number =
          edgePadding +
          radiusY +
          Math.min(radiusY, Math.max(-radiusY, targetOffset.y));
      (isStatic || Number.isNaN(tagX)) && ((tagX = cursorX), (tagY = cursorY));
      for (let remaining: number = deltaTime; remaining > 0; remaining -= 0.008) {
        let stepTime: number = Math.min(0.008, remaining);
        tagVelocityX +=
          (springStiffness * (cursorX - tagX) -
            springDamping * tagVelocityX) *
          stepTime;
        tagVelocityY +=
          (springStiffness * (cursorY - tagY) -
            springDamping * tagVelocityY) *
          stepTime;
        tagX += tagVelocityX * stepTime;
        tagY += tagVelocityY * stepTime;
      }
      let isMoving: boolean =
        !isStatic &&
        (elapsed < CanvasWorkingLabelAnimationReduce(strokes) ||
          Math.abs(cursorX - tagX) + Math.abs(cursorY - tagY) > 0.05 ||
          Math.abs(tagVelocityX) + Math.abs(tagVelocityY) > 1);
      isMoving || ((tagX = cursorX), (tagY = cursorY), (tagVelocityX = tagVelocityY = 0));
      cursorElement.style.transform =
        "translate(" +
        cursorX.toFixed(2) +
        "px," +
        cursorY.toFixed(2) +
        "px)";
      tagElement.style.transform =
        "translate(" + tagX.toFixed(2) + "px," + tagY.toFixed(2) + "px)";
      return isMoving;
    },
    handleFrame: (timestamp: number) => void = (timestamp: number): void => {
      frameHandle = tick(timestamp) ? requestAnimationFrame(handleFrame) : 0;
      frameHandle === 0 && scheduleWander();
    },
    startFrames: () => void = (): void => {
      lastTimestamp = -1;
      frameHandle = requestAnimationFrame(handleFrame);
    },
    scheduleWander: () => void = (): void => {
      idleTimer = setTimeout(
        (): void => {
          from = workingLabelPosition(from, strokes, elapsed);
          strokes = workingLabelWander(
            random,
            from,
            getRadii(),
            elapsed,
          ).strokes;
          startFrames();
        },
        (wanderDelayMin +
          wanderDelayJitter * random()) *
          1e3,
      );
    },
    resizeObserver: ResizeObserver | null =
      typeof ResizeObserver == "function"
        ? new ResizeObserver((): void => {
            clientWidth = labelElement.clientWidth;
            clientHeight = labelElement.clientHeight;
            frameHandle === 0 && ((tagX = Number.NaN), tick(lastTimestamp));
          })
        : null;
  resizeObserver?.observe(labelElement);
  tick(typeof performance == "object" ? performance.now() : 0);
  isStatic || startFrames();
  return (): void => {
    frameHandle !== 0 && cancelAnimationFrame(frameHandle);
    clearTimeout(idleTimer);
    resizeObserver?.disconnect();
  };
}
interface ClaudeWorkingLabelProps {
  working: boolean;
  tint: string;
  idle: ReactNode;
  action: ReactNode;
  busy?: boolean;
}
function ClaudeWorkingLabel({
  working: working,
  tint: tint,
  idle: idle,
  action: action,
  busy: busy,
}: ClaudeWorkingLabelProps): ReactElement {
  useUiLocale();
  let containerRef: RefObject<HTMLDivElement | null> = (0, reactForClaudeWorkingLabel.useRef)(null),
    cursorRef: RefObject<HTMLDivElement | null> = (0, reactForClaudeWorkingLabel.useRef)(null),
    tagRef: RefObject<HTMLDivElement | null> = (0, reactForClaudeWorkingLabel.useRef)(null);
  (0, reactForClaudeWorkingLabel.useLayoutEffect)((): (() => void) | undefined => {
    let containerElement: HTMLDivElement | null = containerRef.current,
      cursorElement: HTMLDivElement | null = cursorRef.current,
      tagElement: HTMLDivElement | null = tagRef.current;
    if (!working || !containerElement || !cursorElement || !tagElement) return;
    let motionQuery: MediaQueryList | null =
        typeof matchMedia == "function"
          ? matchMedia("(prefers-reduced-motion: reduce)")
          : null,
      stopAnimation: () => void = animateWorkingLabel(
        containerElement,
        cursorElement,
        tagElement,
        motionQuery?.matches === true,
      ),
      handleMotionChange: () => void = (): void => {
        stopAnimation();
        stopAnimation = animateWorkingLabel(
          containerElement,
          cursorElement,
          tagElement,
          motionQuery?.matches === true,
        );
      };
    motionQuery?.addEventListener?.("change", handleMotionChange);
    return (): void => {
      motionQuery?.removeEventListener?.("change", handleMotionChange);
      stopAnimation();
    };
  }, [working]);
  let tintColor: string = "var(--cds-" + tint + "-500)";
  return (
    <div
      data-kit={"claude-working-empty-state"}
      data-working={working ? "true" : undefined}
      className={"mc-claude-empty flex flex-col items-center gap-3"}
    >
      <div className={"relative"} aria-busy={busy ? true : undefined}>
        <div
          className={"mc-claude-empty-idle flex flex-col items-center gap-3"}
          aria-hidden={working ? true : undefined}
        >
          {idle}
        </div>
        <div
          ref={containerRef}
          className={"mc-claude-empty-working"}
          aria-hidden={"true"}
        >
          <div ref={tagRef} className={"mc-peer-cursor"}>
            <span
              className={"mc-peer-tag mc-cursor-chat"}
              style={{
                background: tintColor,
              }}
            >
              {CanvasWorkingLabelAnimationLabel()}
            </span>
          </div>
          <div ref={cursorRef} className={"mc-peer-cursor"}>
            <PeerCursorGlyph color={tintColor} />
          </div>
        </div>
      </div>
      {action}
      {working ? (<span className={"sr-only"}>{CanvasWorkingLabelAnimationLabel()}</span>) : (null)}
    </div>
  );
}
export {
  animateWorkingLabel,
  labelBoxWidth as CanvasWorkingLabelAnimationConstant,
  CanvasWorkingLabelAnimationHandler,
  pulseEnvelope,
  CanvasWorkingLabelAnimationLabel,
  CanvasWorkingLabelAnimationPow,
  CanvasWorkingLabelAnimationReduce,
  ClaudeWorkingLabel,
  createSeededRandom,
  jsxCanvasWorkingLabelAnimation,
  reactCanvasWorkingLabelAnimation,
  reactForClaudeWorkingLabel,
  workingLabelPosition,
  workingLabelSweep,
  workingLabelTravel,
  workingLabelWander,
};
export function installCanvasWorkingLabelAnimation(): () => void {
  return () => {
    reactCanvasWorkingLabelAnimation = toModuleNamespace(
      load_react(),
      1,
    );
    reactForClaudeWorkingLabel = toModuleNamespace(
      load_react(),
      1,
    );
    CanvasWorkingLabelAnimationHandler = (t: number): number =>
      t < 0 ? 0 : t > 1 ? 1 : t;
    CanvasWorkingLabelAnimationPow = (t: number): number => {
      let smoothed: number = Math.pow(
        CanvasWorkingLabelAnimationHandler(t),
        0.86,
      );
      return smoothed * smoothed * smoothed * (10 + smoothed * (6 * smoothed - 15));
    };
    pulseEnvelope = (t: number): number => {
      let parabola: number =
        CanvasWorkingLabelAnimationHandler(t) *
        (1 - CanvasWorkingLabelAnimationHandler(t));
      return 16 * parabola * parabola;
    };
    CanvasWorkingLabelAnimationReduce = (strokeList: WorkingLabelStroke[]): number =>
      strokeList.reduce(
        (latestEnd: number, stroke: WorkingLabelStroke): number =>
          Math.max(latestEnd, stroke.t0 + stroke.T),
        0,
      );
    jsxCanvasWorkingLabelAnimation = toModuleNamespace(
      load_react_jsx_runtime(),
      1,
    );
    // MineDesign: user-facing copy calls the agent "the agent", not Claude.
    labelBoxWidth = 176;
    labelBoxHeight = 56;
    edgePadding = 8;
    springStiffness = 1600;
    springDamping = 76;
    wanderDelayMin = 12;
    wanderDelayJitter = 14;
  };
}
