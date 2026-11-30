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

/** 曲线区域（viewBox 单位）：上下留出回弹越界与角落标注的空间。 */
const W = 240;
const H = 168;
const PAD_X = 16;
const PAD_TOP = 36;
const PAD_BOTTOM = 32;
const toX = (x: number) => PAD_X + x * (W - 2 * PAD_X);
const toY = (y: number) => H - PAD_BOTTOM - y * (H - PAD_TOP - PAD_BOTTOM);
const fromX = (px: number) => (px - PAD_X) / (W - 2 * PAD_X);
const fromY = (py: number) => (H - PAD_BOTTOM - py) / (H - PAD_TOP - PAD_BOTTOM);
const round2 = (n: number) => Math.round(n * 100) / 100;
const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));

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

  const points: string[] = [];
  for (let i = 0; i <= 64; i++) {
    const x = i / 64;
    points.push(`${toX(x).toFixed(1)},${toY(easingProgress(easing, x)).toFixed(1)}`);
  }
  const p = progress ? progress(now || performance.now()) : null;

  const drag = (index: 0 | 1) => (event: PointerEvent) => {
    if (readOnly || !bezier) return;
    event.preventDefault();
    const svg = svgRef.current as SVGSVGElement | null;
    if (!svg) return;
    svg.setPointerCapture(event.pointerId);
    setActive(index);
    let latest = bezier;
    const move = (e: PointerEvent) => {
      const box = svg.getBoundingClientRect();
      const x = clamp(round2(fromX(((e.clientX - box.left) / box.width) * W)), 0, 1);
      const y = clamp(round2(fromY(((e.clientY - box.top) / box.height) * H)), -1, 2);
      latest = (index === 0 ? [x, y, latest[2], latest[3]] : [latest[0], latest[1], x, y]) as Bezier;
      onBezier(latest, false);
    };
    const up = () => {
      svg.removeEventListener("pointermove", move);
      svg.removeEventListener("pointerup", up);
      svg.removeEventListener("pointercancel", up);
      setActive(null);
      onBezier(latest, true);
    };
    svg.addEventListener("pointermove", move);
    svg.addEventListener("pointerup", up);
    svg.addEventListener("pointercancel", up);
  };

  const setCoordinate = (slot: 0 | 1 | 2 | 3, value: number, commit: boolean) => {
    if (!bezier) return;
    const next = [...bezier] as Bezier;
    next[slot] = slot % 2 === 0 ? clamp(value, 0, 1) : clamp(value, -1, 2);
    onBezier(next, commit);
  };
  const coordinateRow = (slot: 0 | 1 | 2 | 3, label: string) =>
    h(PropertyNumberRow, {
      key: label,
      label,
      value: round2(bezier![slot]),
      min: slot % 2 === 0 ? 0 : -1,
      max: slot % 2 === 0 ? 1 : 2,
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

  const svg = h(
    "svg",
    { ref: svgRef, viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": uiMessage("inspector.motion.curve"), className: "mdn-motion-curve-svg" },
    h("line", { x1: toX(0), y1: toY(0), x2: toX(1), y2: toY(0), className: "mdn-motion-curve-axis" }),
    h("line", { x1: toX(0), y1: toY(1), x2: toX(1), y2: toY(1), className: "mdn-motion-curve-axis", strokeDasharray: "3 3" }),
    h("polyline", { points: points.join(" "), className: "mdn-motion-curve-line" }),
    ...handles,
    p !== null ? h("circle", { cx: toX(p), cy: toY(easingProgress(easing, p)), r: 3.5, className: "mdn-motion-curve-progress" }) : null,
    h("text", { x: W - PAD_X, y: H - 10, textAnchor: "end", className: "mdn-motion-curve-label" }, uiMessage("inspector.motion.curveTime")),
    h("text", { x: PAD_X, y: PAD_TOP - 18, className: "mdn-motion-curve-label" }, uiMessage("inspector.motion.curveProgress")),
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
