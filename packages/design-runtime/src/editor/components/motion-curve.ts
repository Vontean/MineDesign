import { uiMessage } from '@minedesign/contracts/ui-messages';
import { easingProgress, type Bezier, type MotionEasing } from '@minedesign/contracts/motion';
import { useUiLocale } from '../../ui-locale.ts';
import type { Dynamic } from "../../runtime-types";
import { load_react } from "../../dependencies";
import { toModuleNamespace } from "../../module-helpers";
import { PropertyNumberRow } from "../properties/rows";

// 仓库不带 React 类型声明；与其余模块一样按 Dynamic 使用，元素用 createElement 创建
// 模块求值时依赖可能尚未初始化，首次渲染时再取 React
let reactNamespace: Dynamic;
const react = (): Dynamic => (reactNamespace ??= toModuleNamespace(load_react(), 1));
const h: Dynamic = (...args: Dynamic[]) => react().createElement(...args);

/** 曲线区域（viewBox 单位），上下留给轴名和箭头。 */
const W = 240;
const H = 204;
const PAD_X = 16;
const PLOT_TOP = 27;
const PLOT_BOTTOM = H - 24;
const PLOT_WIDTH = W - 2 * PAD_X;
const PLOT_HEIGHT = PLOT_BOTTOM - PLOT_TOP;
const MIN_Y = -1;
const MAX_Y = 2;
const RANGE_STEP = 0.25;
const RANGE_PADDING = RANGE_STEP / 2;
const toX = (x: number) => PAD_X + x * PLOT_WIDTH;
const round2 = (n: number) => Math.round(n * 100) / 100;
const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));

interface VerticalRange {
  min: number;
  max: number;
}

function fitVerticalRange(min: number, max: number): VerticalRange {
  return {
    min: Math.floor((Math.min(0, min) - RANGE_PADDING) / RANGE_STEP) * RANGE_STEP,
    max: Math.ceil((Math.max(1, max) + RANGE_PADDING) / RANGE_STEP) * RANGE_STEP,
  };
}

export interface MotionCurveCardProps {
  easing: MotionEasing;
  /** 贝塞尔缓动的控制点；弹簧时 null。 */
  bezier: Bezier | null;
  readOnly: boolean;
  /** 播放中时返回当前时间进度的函数。 */
  progress: ((now: number) => number | null) | null;
  bounceMax: number;
  onBezier(next: Bezier, commit: boolean): void;
  onBounce(bounce: number, commit: boolean): void;
  onCommit(): void;
}

/** 曲线编辑卡片：曲线与下方数值在同一张卡片里，拖动控制点、悬停数值行、修改数值三者联动。 */
export function MotionCurveCard({ easing, bezier, readOnly, progress, bounceMax, onBezier, onBounce, onCommit }: MotionCurveCardProps): Dynamic {
  useUiLocale();
  const svgRef = react().useRef(null);
  const [active, setActive] = react().useState(null) as [0 | 1 | null, (v: 0 | 1 | null) => void];
  const [dragRange, setDragRange] = react().useState(null) as [VerticalRange | null, (v: VerticalRange | null) => void];
  const [hovered, setHovered] = react().useState(null) as [0 | 1 | null, (v: 0 | 1 | null) => void];
  const [now, setNow] = react().useState(0) as [number, (v: number) => void];
  const highlighted = active ?? hovered;

  // 播放时让进度点沿曲线移动
  react().useEffect(() => {
    if (!progress) return;
    let frame = requestAnimationFrame(function tick(time) {
      setNow(time);
      frame = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(frame);
  }, [progress]);

  const samples = Array.from({ length: 65 }, (_, i) => easingProgress(easing, i / 64));
  const extents = bezier ? [bezier[1], bezier[3]] : samples;
  const range = dragRange ?? fitVerticalRange(Math.min(...extents), Math.max(...extents));
  const toY = (y: number) => PLOT_BOTTOM - (y - range.min) * PLOT_HEIGHT / (range.max - range.min);
  const points = samples.map((y, i) => `${toX(i / 64).toFixed(1)},${toY(y).toFixed(1)}`);
  const p = progress ? progress(now || performance.now()) : null;

  const drag = (index: 0 | 1) => (event: PointerEvent) => {
    if (readOnly || !bezier || active !== null) return;
    event.preventDefault();
    const svg = svgRef.current as SVGSVGElement | null;
    if (!svg) return;
    const box = svg.getBoundingClientRect();
    // 纵轴重绘只改变显示范围，本次拖动的数值灵敏度保持固定。
    const xPerPixel = W / (box.width * PLOT_WIDTH);
    const yPerPixel = (range.max - range.min) * H / (box.height * PLOT_HEIGHT);
    const xSlot = index === 0 ? 0 : 2;
    const ySlot = index === 0 ? 1 : 3;
    const otherY = bezier[index === 0 ? 3 : 1];
    let pointerX = event.clientX;
    let pointerY = event.clientY;
    let x = bezier[xSlot];
    let y = bezier[ySlot];
    let fitted = range;
    svg.setPointerCapture(event.pointerId);
    setActive(index);
    setDragRange(fitted);
    let latest = bezier;
    const move = (e: PointerEvent) => {
      if (e.pointerId !== event.pointerId) return;
      x = clamp(x + (e.clientX - pointerX) * xPerPixel, 0, 1);
      y = clamp(y + (pointerY - e.clientY) * yPerPixel, MIN_Y, MAX_Y);
      pointerX = e.clientX;
      pointerY = e.clientY;
      const nextX = round2(x);
      const nextY = round2(y);
      const wanted = fitVerticalRange(Math.min(nextY, otherY), Math.max(nextY, otherY));
      if (wanted.min < fitted.min || wanted.max > fitted.max) {
        fitted = { min: Math.min(wanted.min, fitted.min), max: Math.max(wanted.max, fitted.max) };
        setDragRange(fitted);
      }
      if (latest[xSlot] === nextX && latest[ySlot] === nextY) return;
      latest = index === 0 ? [nextX, nextY, bezier[2], bezier[3]] : [bezier[0], bezier[1], nextX, nextY];
      onBezier(latest, false);
    };
    const up = (e: PointerEvent) => {
      if (e.pointerId !== event.pointerId) return;
      svg.removeEventListener("pointermove", move);
      svg.removeEventListener("pointerup", up);
      svg.removeEventListener("pointercancel", up);
      svg.removeEventListener("lostpointercapture", up);
      setActive(null);
      setDragRange(null);
      onBezier(latest, true);
    };
    svg.addEventListener("pointermove", move);
    svg.addEventListener("pointerup", up);
    svg.addEventListener("pointercancel", up);
    svg.addEventListener("lostpointercapture", up);
  };

  const setCoordinate = (slot: 0 | 1 | 2 | 3, value: number, commit: boolean) => {
    if (!bezier) return;
    const next = [...bezier] as Bezier;
    next[slot] = slot % 2 === 0 ? clamp(value, 0, 1) : clamp(value, MIN_Y, MAX_Y);
    onBezier(next, commit);
  };
  const coordinateRow = (slot: 0 | 1 | 2 | 3, label: string) =>
    h(PropertyNumberRow, {
      key: label,
      label,
      value: round2(bezier![slot]),
      min: slot % 2 === 0 ? 0 : MIN_Y,
      max: slot % 2 === 0 ? 1 : MAX_Y,
      step: 0.01,
      disabled: readOnly,
      onValue: (n: number | undefined) => n !== undefined && setCoordinate(slot, n, true),
      onScrub: (n: number) => setCoordinate(slot, n, false),
      onScrubEnd: onCommit,
    });

  const handles = bezier
    ? [
        h("line", { key: "arm1", x1: toX(0), y1: toY(0), x2: toX(bezier[0]), y2: toY(bezier[1]), className: "mdn-motion-curve-arm" }),
        h("line", { key: "arm2", x1: toX(1), y1: toY(1), x2: toX(bezier[2]), y2: toY(bezier[3]), className: "mdn-motion-curve-arm" }),
        ...([0, 1] as const).map((index) =>
          h("circle", {
            key: `point${index}`,
            "data-point": index + 1,
            cx: toX(bezier[index * 2]!),
            cy: toY(bezier[index * 2 + 1]!),
            r: highlighted === index ? 7 : 5,
            className: "mdn-motion-curve-handle",
            "aria-label": uiMessage("inspector.motion.point", { index: String(index + 1) }),
            onPointerDown: drag(index),
          }),
        ),
      ]
    : [];

  const originX = toX(0);
  const originY = toY(0);
  const endX = toX(1) + 8;
  const endY = PLOT_TOP - 6;
  const arrow = 4;
  const axes = [
    `M ${originX} ${endY} V ${PLOT_BOTTOM + 4} M ${originX} ${originY} H ${endX}`,
    `M ${originX - arrow} ${endY + arrow} L ${originX} ${endY} L ${originX + arrow} ${endY + arrow}`,
    `M ${endX - arrow} ${originY - arrow} L ${endX} ${originY} L ${endX - arrow} ${originY + arrow}`,
  ].join(" ");
  const activeX = bezier && active !== null ? toX(bezier[active === 0 ? 0 : 2]) : null;
  const activeY = bezier && active !== null ? bezier[active === 0 ? 1 : 3] : null;
  const svg = h(
    "svg",
    { ref: svgRef, viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": uiMessage("inspector.motion.curve"), className: "mdn-motion-curve-svg" },
    h("path", { d: axes, className: "mdn-motion-curve-axis-line" }),
    h("line", { x1: toX(0), y1: toY(1), x2: toX(1), y2: toY(1), className: "mdn-motion-curve-axis", strokeDasharray: "3 3" }),
    h("polyline", { points: points.join(" "), className: "mdn-motion-curve-line" }),
    ...handles,
    p !== null ? h("circle", { cx: toX(p), cy: toY(easingProgress(easing, p)), r: 3.5, className: "mdn-motion-curve-progress" }) : null,
    ...([0, 1].map((value) => h("text", { key: value, x: originX - 6, y: toY(value) + 3, textAnchor: "end", className: "mdn-motion-curve-label" }, String(value)))),
    activeX !== null && activeY !== null ? h("text", {
      x: activeX + (activeX > W - 54 ? -10 : 10),
      y: toY(activeY) + 3,
      textAnchor: activeX > W - 54 ? "end" : "start",
      className: "mdn-motion-curve-readout",
    }, `Y ${activeY.toFixed(2)}`) : null,
    h("text", { x: endX, y: H - 5, textAnchor: "end", className: "mdn-motion-curve-label" }, uiMessage("inspector.motion.curveTime")),
    h("text", { x: originX, y: endY - 8, className: "mdn-motion-curve-label" }, uiMessage("inspector.motion.curveProgress")),
  );

  const rows = bezier
    ? ([0, 1] as const).map((index) =>
        h(
          "div",
          {
            key: index,
            className: "mdn-motion-curve-pair",
            "data-point": index + 1,
            "data-highlight": highlighted === index ? "" : undefined,
            onPointerEnter: () => setHovered(index),
            onPointerLeave: () => setHovered(null),
          },
          h("span", { className: "mdn-motion-curve-swatch", "aria-hidden": "true" }),
          coordinateRow((index * 2) as 0 | 2, "X"),
          coordinateRow((index * 2 + 1) as 1 | 3, "Y"),
        ),
      )
    : [
        h(
          "div",
          { key: "spring", className: "mdn-motion-curve-pair", "data-point": "spring" },
          h(PropertyNumberRow, {
            label: uiMessage("inspector.motion.bounce"),
            value: typeof easing === "object" && "spring" in easing ? easing.spring : 0,
            min: 0,
            max: bounceMax,
            step: 0.05,
            disabled: readOnly,
            onValue: (n: number | undefined) => n !== undefined && onBounce(round2(clamp(n, 0, bounceMax)), true),
            onScrub: (n: number) => onBounce(round2(clamp(n, 0, bounceMax)), false),
            onScrubEnd: onCommit,
          }),
        ),
      ];

  return h("div", { className: "mdn-motion-curve", "data-testid": "dc-motion-curve" }, svg, ...rows);
}
