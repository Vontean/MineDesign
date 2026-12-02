/**
 * 画布底部的浮动卡片：平时是工具栏；在 Tweaks 里选中一段动效时变形为时间轴（宽高与圆角过渡，内容淡入淡出），
 * 完成编辑（✓ / Esc / 点击画布空白处）后变回工具栏。两者共用一张卡片，所以不会同时出现。
 */
import type { Dynamic } from "../runtime-types";
import { Surface } from "../cds/components/surface";
import { load_react } from "../dependencies";
import { MotionTimeline } from "../editor/components/motion-timeline";
import { useMotionTimeline } from "../editor/components/motion-timeline-store";
import { toModuleNamespace } from "../module-helpers";
import { PanelValue } from "../platform/frame-host-bridge";

let reactNamespace: Dynamic;
const react = (): Dynamic => (reactNamespace ??= toModuleNamespace(load_react(), 1));
const h: Dynamic = (...args: Dynamic[]) => react().createElement(...args);

/** 时间轴的最大宽度；画布较窄时两侧各留 16px。 */
const TIMELINE_MAX_WIDTH = 720;
const DOCK_GUTTER = 16;
/** 与 app.css 里卡片宽高过渡的时长一致；过渡事件丢失时按它收尾。 */
const MORPH_MS = 320;

/** 时间轴高度随轨道数变化：内边距、标题行、刻度与每行 24px，超出时轨道区滚动。 */
export function timelineHeight(tracks: number): number {
  return Math.min(280, Math.max(140, 72 + tracks * 24));
}

const reducedMotion = (view: Window | null) => {
  try {
    return !!view?.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  } catch {
    return false;
  }
};

/** 画布空白处：在画布里，但不在画板、画布上的控件或底部卡片里。 */
function isCanvasBlank(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false;
  return (
    target.closest('[data-testid="mega-canvas"]') !== null &&
    target.closest('[data-testid^="mega-artboard-frame-"], [data-mega-chrome], .mdn-tool-dock') === null
  );
}

export function MotionTimelineDock({ children, hidden }: { children: Dynamic; hidden?: boolean }): Dynamic {
  const model = useMotionTimeline();
  const open = model !== null && !hidden;
  const cardRef = react().useRef(null) as { current: HTMLElement | null };
  const toolsRef = react().useRef(null) as { current: HTMLElement | null };
  // 只在变形与展开期间写入宽度；工具栏状态下宽度由内容决定
  const [width, setWidth] = react().useState(null) as [number | null, (v: number | null) => void];
  // 是否已换成时间轴的高度与圆角；展开时晚一帧，让宽高与圆角从工具栏的样子开始过渡
  const [expanded, setExpanded] = react().useState(false) as [boolean, (v: boolean) => void];

  react().useLayoutEffect(() => {
    const card = cardRef.current;
    if (!card) return;
    const view = card.ownerDocument.defaultView;
    const instant = reducedMotion(view);
    if (open) {
      const available = (card.parentElement?.clientWidth ?? TIMELINE_MAX_WIDTH) - DOCK_GUTTER * 2;
      const target = Math.max(320, Math.min(TIMELINE_MAX_WIDTH, available));
      if (instant || width !== null) {
        setWidth(target);
        setExpanded(true);
        return;
      }
      setWidth(card.getBoundingClientRect().width);
      const frame = view?.requestAnimationFrame(() => {
        setWidth(target);
        setExpanded(true);
      });
      return () => frame !== undefined && view?.cancelAnimationFrame(frame);
    }
    setExpanded(false);
    if (width === null) return;
    if (instant) {
      setWidth(null);
      return;
    }
    // 变回工具栏：先过渡到工具栏的自然宽度，结束后交还给内容
    const style = view?.getComputedStyle(card);
    const padding = style ? parseFloat(style.paddingLeft) + parseFloat(style.paddingRight) : 0;
    setWidth((toolsRef.current?.scrollWidth ?? 0) + padding);
    const timer = setTimeout(() => setWidth(null), MORPH_MS + 40);
    return () => clearTimeout(timer);
  }, [open]);

  // Esc 与点击画布空白处完成编辑
  react().useEffect(() => {
    const card = cardRef.current;
    if (!open || !card || !model) return;
    const doc = card.ownerDocument;
    // 在 window 的捕获阶段监听：编辑器自己的 Esc 处理会先把事件标为已处理并阻止后续监听
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      const target = event.target as HTMLElement | null;
      if (target?.closest?.("input, textarea, [contenteditable=''], [contenteditable='true'], [role='menu'], [role='listbox']")) return;
      model.done();
    };
    const onPointer = (event: PointerEvent) => {
      if (isCanvasBlank(event.target)) model.done();
    };
    const win = doc.defaultView;
    win?.addEventListener("keydown", onKey, true);
    doc.addEventListener("pointerdown", onPointer, true);
    return () => {
      win?.removeEventListener("keydown", onKey, true);
      doc.removeEventListener("pointerdown", onPointer, true);
    };
  }, [open, model]);

  return h(Surface, {
    ref: cardRef,
    elevation: PanelValue,
    className: "mdn-tool-dock-card",
    "data-timeline": open ? "" : undefined,
    "data-expanded": expanded ? "" : undefined,
    "data-morphing": width !== null && !open ? "" : undefined,
    // 变形期间才写入宽度与圆角；平时由工具栏自己的胶囊样式决定，外观不变
    style: width !== null
      ? {
          width,
          borderRadius: expanded ? "var(--mdn-radius-lg)" : "calc(var(--mdn-floatbar-h) / 2)",
          ...(open && model ? { "--mdn-timeline-h": `${timelineHeight(model.tracks.length)}px` } : {}),
        }
      : undefined,
  },
    h("div", { ref: toolsRef, className: "mdn-tool-dock-face", "data-face": "tools", inert: open ? true : undefined }, children),
    open ? h("div", { className: "mdn-tool-dock-face", "data-face": "timeline" }, h(MotionTimeline, { model })) : null,
  );
}
