/**
 * 画板动效的播放：按 data-props `$motion` 的声明，用 Web Animations 驱动 data-motion 元素。
 * - 触发：load（元素出现时）、view（进入视口）、click / hover / press（data-motion-trigger 元素）、manual（this.playMotion）。
 * - 自动触发遵循系统“减少动态效果”；编辑器里的预览（preview）不受影响。
 * - 编辑模式（body[data-dc-editor-on]）下不响应元素触发，点击用来选中元素。
 */
import {
  cssEasing,
  effectKeyframe,
  PREVIEW_CYCLES,
  previewLength,
  readMotion,
  type Motion,
  type MotionGroup,
} from "@minedesign/contracts/motion";

interface Running {
  animation: Animation;
  group: string;
  preview: boolean;
}

export interface MotionPreviewRequest {
  /** 带编辑中修改的 `$motion` 原始声明；省略时用文件里的。 */
  declaration?: unknown;
  group?: string;
  motion?: string;
  speed?: number;
  loop?: boolean;
  /** 停在这一时刻（毫秒，整组时间）并暂停，用于时间轴拖动刻度。 */
  at?: number;
}

export interface MotionEngine {
  play(groupId: string): void;
  preview(request: MotionPreviewRequest): number;
  setSpeed(speed: number): void;
  stop(): void;
  refresh(): void;
}

const EDITOR_ON = "data-dc-editor-on";
const LOOP_GAP_MS = 400;

const supportsLinearEasing = (): boolean => {
  try {
    return typeof CSS !== "undefined" && CSS.supports("animation-timing-function", "linear(0, 1)");
  } catch {
    return false;
  }
};

export function createMotionEngine(doc: Document, readDeclaration: () => unknown): MotionEngine {
  const view = doc.defaultView as (Window & typeof globalThis) | null;
  const running: Running[] = [];
  let groups: MotionGroup[] = [];
  let declarationSource: unknown;
  const playedLoad = new Set<string>();
  const viewObserved = new WeakSet<Element>();
  const pressed = new Set<string>();
  let observer: MutationObserver | null = null;
  let intersection: IntersectionObserver | null = null;
  let loopTimer: ReturnType<typeof setTimeout> | undefined;
  let previewToken = 0;
  let speed = 1;
  const linear = supportsLinearEasing();

  const reducedMotion = (): boolean => {
    try {
      return !!view?.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    } catch {
      return false;
    }
  };
  const editing = (): boolean => doc.body?.hasAttribute(EDITOR_ON) === true;

  function sync(): void {
    const next = readDeclaration();
    if (next === declarationSource) return;
    declarationSource = next;
    groups = readMotion(next);
  }

  const targets = (motionId: string): Element[] =>
    Array.from(doc.querySelectorAll(`[data-motion~="${motionId}"]`));

  function animate(element: Element, motion: Motion, group: string, options: { delay: number; preview: boolean }): void {
    const values = motion.values;
    const frame = effectKeyframe(values.effects);
    const transition = motion.kind === "transition";
    const easing = !linear && typeof values.easing === "object" && "spring" in values.easing ? "ease-out" : cssEasing(values.easing);
    const iterations = transition
      ? 1
      : typeof values.repeat === "number"
        ? values.repeat
        : options.preview
          ? PREVIEW_CYCLES
          : Infinity;
    try {
      const animation = element.animate([{ ...frame, offset: transition ? 0 : 1 }], {
        duration: values.duration,
        delay: options.delay,
        easing,
        iterations,
        direction: values.repeat === "alternate" ? "alternate" : "normal",
        // 过渡类在延迟期间停在起始状态
        fill: transition ? "backwards" : "none",
      });
      animation.playbackRate = speed;
      const entry: Running = { animation, group, preview: options.preview };
      running.push(entry);
      const drop = (): void => {
        const at = running.indexOf(entry);
        if (at >= 0) running.splice(at, 1);
      };
      animation.addEventListener("finish", drop);
      animation.addEventListener("cancel", drop);
    } catch {}
  }

  /** 取消并立即移出列表：cancel 事件是异步的，留在列表里会被随后的暂停 / 定位重新激活。 */
  function cancel(filter: (entry: Running) => boolean): void {
    for (const entry of running.slice()) {
      if (!filter(entry)) continue;
      running.splice(running.indexOf(entry), 1);
      entry.animation.cancel();
    }
  }

  function playGroup(group: MotionGroup, options: { preview: boolean; only?: string }): void {
    cancel(entry => entry.group === group.id || entry.preview !== options.preview);
    for (const motion of group.motions) {
      if (options.only && motion.id !== options.only) continue;
      // 单独播放一段时忽略延迟，立即开始
      const delay = options.only ? 0 : motion.values.delay;
      for (const element of targets(motion.id)) animate(element, motion, group.id, { delay, preview: options.preview });
    }
  }

  function autoPlay(group: MotionGroup): void {
    if (reducedMotion()) return;
    playGroup(group, { preview: false });
  }

  /** load 组的元素出现时播放（MutationObserver 在绘制前回调，避免先闪出最终状态）；view 组接上视口观察。 */
  function scan(): void {
    sync();
    if (groups.length === 0) return;
    for (const group of groups) {
      const present = group.motions.some(motion => targets(motion.id).length > 0);
      if (group.trigger === "load" && present && !playedLoad.has(group.id)) {
        playedLoad.add(group.id);
        autoPlay(group);
      }
      if (group.trigger === "view" && intersection) {
        for (const motion of group.motions)
          for (const element of targets(motion.id))
            if (!viewObserved.has(element)) {
              viewObserved.add(element);
              intersection.observe(element);
            }
      }
    }
  }

  function groupsForTrigger(target: EventTarget | null, trigger: string): { element: Element; groups: MotionGroup[] }[] {
    const found: { element: Element; groups: MotionGroup[] }[] = [];
    let node = target instanceof Element ? target.closest("[data-motion-trigger]") : null;
    while (node) {
      const ids = (node.getAttribute("data-motion-trigger") ?? "").split(/\s+/);
      const matched = groups.filter(group => group.trigger === trigger && ids.includes(group.id));
      if (matched.length) found.push({ element: node, groups: matched });
      node = node.parentElement?.closest("[data-motion-trigger]") ?? null;
    }
    return found;
  }

  function onClick(event: Event): void {
    if (editing()) return;
    sync();
    for (const hit of groupsForTrigger(event.target, "click")) hit.groups.forEach(autoPlay);
  }
  function onPointerOver(event: PointerEvent): void {
    if (editing()) return;
    sync();
    for (const hit of groupsForTrigger(event.target, "hover"))
      if (!(event.relatedTarget instanceof Node && hit.element.contains(event.relatedTarget))) hit.groups.forEach(autoPlay);
  }
  function onPointerOut(event: PointerEvent): void {
    for (const hit of groupsForTrigger(event.target, "hover"))
      if (!(event.relatedTarget instanceof Node && hit.element.contains(event.relatedTarget)))
        for (const group of hit.groups) cancel(entry => entry.group === group.id && !entry.preview);
  }
  function onPointerDown(event: PointerEvent): void {
    if (editing()) return;
    sync();
    for (const hit of groupsForTrigger(event.target, "press"))
      for (const group of hit.groups) {
        pressed.add(group.id);
        autoPlay(group);
      }
  }
  function onPointerUp(): void {
    for (const id of pressed) cancel(entry => entry.group === id && !entry.preview);
    pressed.clear();
  }

  function start(): void {
    if (observer || !view) return;
    if (typeof view.IntersectionObserver === "function") {
      intersection = new view.IntersectionObserver(entries => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          intersection?.unobserve(entry.target);
          const ids = (entry.target.getAttribute("data-motion") ?? "").split(/\s+/);
          const group = groups.find(g => g.trigger === "view" && !playedLoad.has(g.id) && g.motions.some(m => ids.includes(m.id)));
          if (group) {
            playedLoad.add(group.id);
            autoPlay(group);
          }
        }
      }, { threshold: 0.2 });
    }
    observer = new view.MutationObserver(scan);
    observer.observe(doc, { childList: true, subtree: true });
    doc.addEventListener("click", onClick);
    doc.addEventListener("pointerover", onPointerOver as EventListener);
    doc.addEventListener("pointerout", onPointerOut as EventListener);
    doc.addEventListener("pointerdown", onPointerDown as EventListener);
    view.addEventListener("pointerup", onPointerUp);
    view.addEventListener("pointercancel", onPointerUp);
    scan();
  }

  return {
    play(groupId) {
      start();
      sync();
      const group = groups.find(g => g.id === groupId);
      if (group) autoPlay(group);
    },
    /** 编辑器预览：只播一组或一段，其余元素保持最终状态；返回这次播放的时长（毫秒，未按倍速换算）。 */
    preview(request) {
      start();
      clearTimeout(loopTimer);
      const token = ++previewToken;
      if (typeof request.speed === "number" && request.speed > 0) speed = request.speed;
      const source = request.declaration !== undefined ? readMotion(request.declaration) : (sync(), groups);
      const group = source.find(g =>
        request.motion ? g.motions.some(m => m.id === request.motion) : g.id === request.group,
      );
      cancel(() => true);
      if (!group) return 0;
      playGroup(group, { preview: true, only: request.motion });
      const length = previewLength(group, request.motion);
      if (typeof request.at === "number" && Number.isFinite(request.at)) {
        // 暂停的动画留在 running 里，下次预览或 stop 时取消，元素回到画板上的样子
        for (const entry of running) {
          if (!entry.preview) continue;
          entry.animation.pause();
          entry.animation.currentTime = Math.max(0, request.at);
        }
        return length;
      }
      if (request.loop) {
        const again = (): void => {
          if (token !== previewToken) return;
          playGroup(group, { preview: true, only: request.motion });
          loopTimer = setTimeout(again, length / speed + LOOP_GAP_MS);
        };
        loopTimer = setTimeout(again, length / speed + LOOP_GAP_MS);
      }
      return length;
    },
    setSpeed(next) {
      if (!(next > 0)) return;
      speed = next;
      for (const entry of running) if (entry.preview) entry.animation.playbackRate = next;
    },
    stop() {
      previewToken++;
      clearTimeout(loopTimer);
      cancel(entry => entry.preview);
    },
    refresh() {
      start();
      scan();
    },
  };
}
