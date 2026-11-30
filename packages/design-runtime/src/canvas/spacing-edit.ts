import { uiMessage, type MessageKey } from "@minedesign/contracts/ui-messages";
import { useUiLocale } from "../ui-locale.ts";
import { spacingEdits, type SpacingPart } from "../geometry/spacing-source";
import type { ChromeMeasure, ChromeMeasureLabel } from "./frame-payloads";
import { MeasurementOverlay } from "./measurements";
import { reactCanvasShape } from "./shape";

export type SpacingCommit = (edits: Array<[number, Array<[string, string]>]>) => Promise<boolean>;

interface Session {
  index: number;
  parts: SpacingPart[];
  overlap: boolean;
  /** 多个来源时测距线拆成几段，每段单独编辑。 */
  split: boolean;
  editing: number | null;
  draft: string;
}

const partNameKeys: Record<string, MessageKey> = {
  gap: "canvas.spacing.gap",
  border: "canvas.spacing.border",
  "margin-top": "canvas.spacing.marginTop",
  "margin-right": "canvas.spacing.marginRight",
  "margin-bottom": "canvas.spacing.marginBottom",
  "margin-left": "canvas.spacing.marginLeft",
  "padding-top": "canvas.spacing.paddingTop",
  "padding-right": "canvas.spacing.paddingRight",
  "padding-bottom": "canvas.spacing.paddingBottom",
  "padding-left": "canvas.spacing.paddingLeft",
};

function partName(part: SpacingPart): string {
  if (part.kind === "auto") return uiMessage("canvas.spacing.auto");
  const key = part.kind === "gap" || part.kind === "border" ? part.kind : `${part.kind}-${part.side}`;
  return uiMessage((partNameKeys[key] ?? "canvas.spacing.gap") as "canvas.spacing.gap");
}

function partText(part: SpacingPart) {
  if (part.kind === "auto") return partName(part);
  const value = part.auto ? uiMessage("canvas.spacing.auto") : String(Math.round(part.value));
  return uiMessage("canvas.spacing.partValue", { name: partName(part), value });
}

const editable = (part: SpacingPart) => part.prop != null && part.tid != null;
/** 输入框初始文字：Auto 项预填“Auto”并全选，输入数字即改为固定值，原样提交则不修改。 */
const draftOf = (part: SpacingPart) => part.auto ? uiMessage("canvas.spacing.auto") : String(Math.round(part.value));

/** 与只读标注同一外观：红底白字，字号与内边距按画布缩放反向补偿。 */
function labelStyle(scale: number, transform: string, muted = false) {
  return {
    position: "absolute",
    transform,
    background: "var(--t-measure)",
    color: "#FFFFFF",
    fontFamily: "system-ui, sans-serif",
    fontSize: 11 / scale,
    lineHeight: 1.4,
    fontVariantNumeric: "tabular-nums",
    padding: `${1 / scale}px ${5 / scale}px`,
    borderRadius: 4 / scale,
    whiteSpace: "nowrap",
    opacity: muted ? 0.6 : 1,
  } as const;
}

/** 标注偏移到测距线的一侧；alternate 时放到另一侧，避免相邻分段的标注重叠。 */
function labelTransform(axis: "x" | "y", scale: number, alternate = false) {
  const offset = 5 / scale;
  if (axis === "x") return alternate ? `translate(-50%, calc(-100% - ${offset}px))` : `translate(-50%, ${offset}px)`;
  return alternate ? `translate(calc(-100% - ${offset}px), -50%)` : `translate(${offset}px, -50%)`;
}

function segmentsOf(label: ChromeMeasureLabel, parts: SpacingPart[], overlap: boolean) {
  const [from, to] = label.span ?? [label.axis === "x" ? label.x : label.y, label.axis === "x" ? label.x : label.y];
  const sum = overlap ? Math.max(...parts.map((part) => part.value)) : parts.reduce((total, part) => total + part.value, 0);
  const ratio = sum > 0 ? (to - from) / sum : 0;
  if (overlap) {
    return parts.map((part, index) => index === 0 ? [from, from + part.value * ratio] : [to - part.value * ratio, to]);
  }
  let cursor = from;
  return parts.map((part) => {
    const segment = [cursor, cursor + part.value * ratio];
    cursor = segment[1];
    return segment;
  });
}

const reasonKeys: Record<string, MessageKey> = {
  absolute: "canvas.spacing.reason.absolute",
  between: "canvas.spacing.reason.between",
  unrelated: "canvas.spacing.reason.unrelated",
  flow: "canvas.spacing.reason.flow",
  collapse: "canvas.spacing.reason.collapse",
  align: "canvas.spacing.reason.align",
  complex: "canvas.spacing.reason.complex",
  multiple: "canvas.spacing.reason.multiple",
  locked: "canvas.spacing.reason.locked",
  unknown: "canvas.spacing.reason.unknown",
};

const stop = (event: { stopPropagation(): void }) => event.stopPropagation();

/**
 * 可编辑的测距叠层。鼠标移到标注上时“钉住”当前标注（离开画板后画板会清掉测距），
 * 双击标注：单一来源原地输入；多个来源把测距线按来源拆段，单击可编辑的段输入；无法编辑时给出原因。
 */
export function SpacingMeasureLayer({ measure, scale, onCommit }: { measure: ChromeMeasure | null; scale: number; onCommit: SpacingCommit }) {
  useUiLocale();
  const { useState, useRef, useEffect } = reactCanvasShape;
  const [pinned, setPinned] = useState(null as ChromeMeasure | null);
  const [session, setSession] = useState(null as Session | null);
  const [hint, setHint] = useState(null as { index: number; text: string } | null);
  const hovering = useRef(false);
  const layerRef = useRef(null as HTMLDivElement | null);
  const sessionRef = useRef(session);
  sessionRef.current = session;
  const shown: ChromeMeasure | null = pinned ?? measure;
  const shownRef = useRef(shown);
  shownRef.current = shown;

  function release() {
    if (!hovering.current && !sessionRef.current) setPinned(null);
  }

  function closeSession() {
    sessionRef.current = null;
    setSession(null);
    release();
  }

  function finishEditing() {
    const current = sessionRef.current;
    if (!current) return;
    if (current.split) {
      const next = { ...current, editing: null, draft: "" };
      sessionRef.current = next;
      setSession(next);
    } else closeSession();
  }

  function commitDraft() {
    const current = sessionRef.current;
    if (!current || current.editing == null) return;
    const part = current.parts[current.editing];
    const raw = current.draft.trim();
    const value = Number(raw);
    const unchanged = !part.auto && value === Math.round(part.value);
    if (!raw || !Number.isFinite(value) || unchanged) return finishEditing();
    const edits = spacingEdits(part, value);
    if (!edits) {
      setHint({ index: current.index, text: uiMessage("canvas.spacing.negative", { name: partName(part) }) });
      return finishEditing();
    }
    void onCommit([[part.tid!, edits]]);
    // 本地先更新数值；画板重新测距后会给出新的标注。
    const parts: SpacingPart[] = current.parts.map((item: SpacingPart, index: number) => {
      if (index !== current.editing) return item;
      const { auto: _auto, reset: _reset, ...fixed } = item;
      return { ...fixed, value };
    });
    const totalValue = current.overlap ? Math.max(...parts.map((item) => item.value)) : parts.reduce((sum: number, item) => sum + item.value, 0);
    setPinned((previous: ChromeMeasure | null) => {
      const base = previous ?? shownRef.current;
      if (!base) return previous;
      return {
        ...base,
        labels: base.labels.map((label: ChromeMeasureLabel, index: number) => index === current.index
          ? { ...label, text: String(Math.round(totalValue)), src: current.overlap ? { parts, overlap: true } : { parts } }
          : label),
      };
    });
    const next = { ...current, parts };
    sessionRef.current = next;
    setSession(next);
    finishEditing();
  }

  // 点击叠层外部或焦点进入画板（点击画板内容）时保存并退出；Esc 退出拆分。
  useEffect(() => {
    if (!session) return;
    const outside = (event: Event) => {
      if (layerRef.current?.contains(event.target as Node)) return;
      commitDraft();
      closeSession();
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || sessionRef.current?.editing != null) return;
      event.stopPropagation();
      event.preventDefault();
      closeSession();
    };
    document.addEventListener("pointerdown", outside, true);
    window.addEventListener("blur", outside);
    document.addEventListener("keydown", escape, true);
    return () => {
      document.removeEventListener("pointerdown", outside, true);
      window.removeEventListener("blur", outside);
      document.removeEventListener("keydown", escape, true);
    };
  }, [session !== null]);

  // 原生捕获阶段拦下指针事件：画布祖先上的原生监听会先于 React 处理，捕获指针或改变选择。
  const hasLayer = shown != null;
  useEffect(() => {
    const layer = layerRef.current;
    if (!layer) return;
    const guard = (event: Event) => {
      const target = event.target as Element | null;
      if (!target?.closest?.("[data-spacing-target]")) return;
      event.stopPropagation();
      // 点到编辑胶囊的文字上不让输入框失焦
      if (event.type === "mousedown" && target.tagName !== "INPUT" && target.closest(".mdn-spacing-editor")) event.preventDefault();
    };
    // 按下与松开都不交给画布：按住 Alt 时画布会把它当作按在画板上而改为选中画板。
    const types = ["pointerdown", "mousedown", "pointerup", "mouseup"];
    for (const type of types) layer.addEventListener(type, guard, true);
    return () => {
      for (const type of types) layer.removeEventListener(type, guard, true);
    };
  }, [hasLayer]);

  useEffect(() => {
    if (!hint) return;
    const timer = setTimeout(() => setHint(null), 3200);
    return () => clearTimeout(timer);
  }, [hint]);

  const hoverHandlers = {
    onPointerEnter() {
      hovering.current = true;
      setPinned((previous: ChromeMeasure | null) => previous ?? shownRef.current);
    },
    onPointerLeave(event: PointerEvent) {
      // 按住按键时的离开来自指针捕获，不是真的移走
      if (event.buttons) return;
      hovering.current = false;
      release();
    },
    "data-spacing-target": "",
    // 标注上的点击不交给画布，否则会被当作点击空白处而取消选择
    onClick: stop,
    onDoubleClick: stop,
    onContextMenu: stop,
  };

  function openLabel(index: number) {
    const label = shownRef.current?.labels[index];
    const source = label?.src;
    if (!source) return;
    if ("reason" in source) {
      setHint({ index, text: uiMessage((reasonKeys[source.reason] ?? "canvas.spacing.reason.unknown") as "canvas.spacing.reason.unknown") });
      return;
    }
    setHint(null);
    const single = source.parts.length === 1;
    const next: Session = {
      index, parts: source.parts, overlap: source.overlap === true, split: !single,
      editing: single ? 0 : null,
      draft: single ? draftOf(source.parts[0]) : "",
    };
    sessionRef.current = next;
    setSession(next);
  }

  function startEditing(partIndex: number) {
    const current = sessionRef.current;
    if (!current) return;
    if (current.editing != null) commitDraft();
    const latest = sessionRef.current ?? current;
    const part = latest.parts[partIndex];
    const next = { ...latest, editing: partIndex, draft: draftOf(part) };
    sessionRef.current = next;
    setSession(next);
  }

  if (!shown) return null;
  const h = reactCanvasShape.createElement;
  const activeLabel = session ? shown.labels[session.index] : null;

  /** 编辑胶囊与提示用屏幕像素排版：外层定位到画板坐标并反向缩放，内层按偏移挂在测距线一侧。 */
  function screenAnchor(key: string, x: number, y: number, offset: string, child: unknown) {
    return h("div", {
      key,
      style: { position: "absolute", left: x, top: y, width: 0, height: 0, transformOrigin: "0 0", transform: `scale(${1 / scale})` },
    }, h("div", { style: { position: "absolute", left: 0, top: 0, transform: offset } }, child));
  }

  function anchorOffset(axis: "x" | "y", alternate: boolean) {
    if (axis === "x") return alternate ? "translate(-50%, calc(-100% - 6px))" : "translate(-50%, 6px)";
    return alternate ? "translate(calc(-100% - 6px), -50%)" : "translate(6px, -50%)";
  }

  /** 编辑态：与选中元素编辑条同一套外观的胶囊，名称 + 输入框 + 单位。 */
  function input(part: SpacingPart, x: number, y: number, axis: "x" | "y", alternate = false) {
    const draft = session!.draft;
    const field = h("input", {
      "data-testid": "spacing-input",
      "data-spacing-target": "",
      "aria-label": uiMessage("canvas.spacing.editValue", { name: partName(part) }),
      autoFocus: true,
      inputMode: "decimal",
      value: draft,
      onFocus: (event: FocusEvent) => (event.currentTarget as HTMLInputElement).select(),
      onChange: (event: Event) => {
        const next = { ...sessionRef.current!, draft: (event.currentTarget as HTMLInputElement).value };
        sessionRef.current = next;
        setSession(next);
      },
      onKeyDown: (event: KeyboardEvent) => {
        event.stopPropagation();
        if (event.key === "Enter") {
          event.preventDefault();
          commitDraft();
        } else if (event.key === "Escape") {
          event.preventDefault();
          finishEditing();
        }
      },
      onBlur: () => commitDraft(),
      style: { width: `${Math.max(draft.length, 1)}ch` },
    });
    const pill = h("div", {
      className: "mdn-spacing-editor",
      "data-testid": "spacing-editor",
      "data-spacing-target": "",
      onClick: stop,
      onDoubleClick: stop,
      onContextMenu: stop,
    },
    h("span", { className: "mdn-spacing-editor-name" }, partName(part)),
    // 单位只跟数字一起出现，预填的 Auto 不带 px
    h("label", { className: "mdn-spacing-editor-field" }, field,
      Number.isFinite(Number(draft.trim())) && draft.trim() !== "" ? h("span", { className: "mdn-spacing-editor-unit" }, "px") : null));
    return screenAnchor("spacing-editor", x, y, anchorOffset(axis, alternate), pill);
  }

  let editingLayer = null;
  if (session && activeLabel) {
    if (!session.split) {
      editingLayer = input(session.parts[0], activeLabel.x, activeLabel.y, activeLabel.axis);
    } else {
      const segments = segmentsOf(activeLabel, session.parts, session.overlap);
      const axis = activeLabel.axis;
      const cross = axis === "x" ? activeLabel.y : activeLabel.x;
      const tick = 4 / scale;
      const strokes = segments.flatMap(([start, end], index) => {
        // 外边距合并时两段重叠，错开一点以便分辨。
        const c = cross + (session.overlap ? (index === 0 ? -2 : 2) / scale : 0);
        const line = axis === "x" ? { x1: start, y1: c, x2: end, y2: c } : { x1: c, y1: start, x2: c, y2: end };
        const ticks = [start, end].map((at) => axis === "x"
          ? { x1: at, y1: c - tick, x2: at, y2: c + tick }
          : { x1: c - tick, y1: at, x2: c + tick, y2: at });
        const style = { stroke: "var(--t-measure)", strokeWidth: 1.5 / scale, opacity: editable(session.parts[index]) ? 1 : 0.6 };
        return [line, ...ticks].map((segment, part) => h("line", { key: `s${index}-${part}`, ...segment, style }));
      });
      const labels = segments.map(([start, end], index) => {
        const part = session.parts[index];
        const middle = (start + end) / 2;
        const x = axis === "x" ? middle : cross;
        const y = axis === "x" ? cross : middle;
        const transform = labelTransform(axis, scale, index % 2 === 1);
        if (session.editing === index) return input(part, x, y, axis, index % 2 === 1);
        const canEdit = editable(part);
        return h("div", {
          key: `p${index}`,
          "data-testid": "spacing-part",
          "data-editable": canEdit ? "" : undefined,
          ...hoverHandlers,
          onClick: (event: Event) => {
            event.stopPropagation();
            if (canEdit) startEditing(index);
          },
          style: { ...labelStyle(scale, transform, !canEdit), left: x, top: y, pointerEvents: "auto", cursor: canEdit ? "text" : "default" },
        }, partText(part));
      });
      editingLayer = h("div", { "data-testid": "spacing-split" },
        h("svg", {
          "aria-hidden": "true", width: 1, height: 1,
          style: { position: "absolute", left: 0, top: 0, overflow: "visible", pointerEvents: "none" },
        }, strokes),
        labels);
    }
  }

  const hintLabel = hint ? shown.labels[hint.index] : null;
  const hintBubble = hint && hintLabel
    ? screenAnchor("spacing-hint", hintLabel.x, hintLabel.y,
      hintLabel.axis === "x" ? "translate(-50%, 30px)" : "translate(8px, 16px)",
      h("div", { role: "status", "data-testid": "spacing-hint", className: "mdn-spacing-hint" }, hint.text))
    : null;

  return h("div", { ref: layerRef, "data-testid": "spacing-measure", "data-mega-chrome": "spacing", className: "absolute inset-0", style: { pointerEvents: "none" } },
    h(MeasurementOverlay, {
      m: shown,
      scale,
      hiddenLabel: session ? session.index : undefined,
      labelProps: (index: number) => shown.labels[index]?.src
        ? {
          ...hoverHandlers,
          onDoubleClick: (event: Event) => {
            event.stopPropagation();
            openLabel(index);
          },
          style: { pointerEvents: "auto" },
        }
        : null,
    }),
    editingLayer,
    hintBubble);
}
