import { buildDistanceGuides } from "./alignment-guides";
import { resolveMeasureSources } from "./spacing-dom";
import { firstRenderedInstance, isRenderedElement, textContentBounds, type ElementBounds } from "./element-bounds";
import { expandedSvgBounds, outerSvgElement } from "./element-query";
import { ancestorTransformInfo } from "./element-transform-geometry";
import { hasOnlyMatchingSvgContent, resolveSelectedSvgElement, resolveSingleContentSvg } from "./svg-line-geometry";
import type {
  EditableLine,
  MediaCropChrome,
  PenChrome,
  SelectionChromeBox,
  SelectionChromeTransform,
  TransformMember,
} from "../../contracts/selection-chrome";

const selectionStamp = "data-dc-editor-selected";
const hoverStamp = "data-dc-editor-hover";
const chromeOverlays = "[data-dc-editor-overlay-root],[data-dc-editor-overlay]";

interface ChromeRing {
  x: number;
  y: number;
  w: number;
  h: number;
  k: string;
  rot?: number;
  rotatable?: boolean;
  deg?: number;
  media?: MediaCropChrome;
  group?: boolean;
  noResize?: boolean;
  noRotate?: "none" | "layout" | null;
  aspectLock?: boolean;
  component?: boolean;
}

interface ChromeStroke {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

interface MeasureLine {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  ext?: unknown;
}

interface MeasureLabel {
  x: number;
  y: number;
  text: string;
  axis: "x" | "y";
  span?: [number, number];
  src?: Record<string, unknown>;
}

interface Measurement {
  lines: MeasureLine[];
  labels: MeasureLabel[];
  pair?: Array<number | null>;
  boxes: Array<{ x: number; y: number; w: number; h: number }>;
}

interface SelectionChromeOptions {
  isVisible(): boolean;
  isArtboardHovered(): boolean;
  isGroupDragging(): boolean;
  readTransform(): SelectionChromeTransform | null;
  transformActive(): boolean;
  endpointActive(): boolean;
  isTextPartSelected(): boolean;
  canMeasure(): boolean;
  /** 当前画板里可写回样式的模板 id；不可写时为 null。 */
  writableTid(element: Element): number | null;
  /** 屏幕像素换算为画板像素（画布缩放）。 */
  cssPixels(pixels: number): number;
  busyDrops(): Record<string, number> | null;
  readGuides(): Array<{ axis: "x" | "y"; pos: number }> | null;
  findOuterComponentHost(): Element | null;
  isNestedComponentImport(element: Element | null): boolean;
  editableLine(element: Element): EditableLine | null;
  svgBounds(element: Element): ElementBounds;
  rotatedPose(element: Element, rect: Pick<DOMRect, "left" | "top" | "width" | "height">): SelectionChromeBox | null;
  onResize: ResizeObserverCallback;
  emit(event: object): void;
}

interface ClipAxes { x: boolean; y: boolean }

function validRect(rect: Pick<DOMRect, "width" | "height">) {
  return rect.width > 0 && rect.height > 0;
}

function lineFits(line: { x1: number; y1: number; x2: number; y2: number }, clip: ClipAxes) {
  return !(clip.x && (Math.min(line.x1, line.x2) < 0 || Math.max(line.x1, line.x2) > innerWidth)) &&
    !(clip.y && (Math.min(line.y1, line.y2) < 0 || Math.max(line.y1, line.y2) > innerHeight));
}

function clipRings(rect: Pick<DOMRect, "left" | "top" | "width" | "height">, axes: ClipAxes) {
  const { left, top, width, height } = rect;
  const right = left + width, bottom = top + height;
  const x = axes.x ? Math.max(0, left) : left;
  const y = axes.y ? Math.max(0, top) : top;
  const endX = axes.x ? Math.min(innerWidth, right) : right;
  const endY = axes.y ? Math.min(innerHeight, bottom) : bottom;
  return {
    x, y, w: endX - x, h: endY - y,
    clipped: left !== x || top !== y || right !== endX || bottom !== endY,
  };
}

export function createSelectionChrome(options: SelectionChromeOptions) {
  let lastPayload: string | null = null;
  let resizeObserver: ResizeObserver | null = null;
  let observed: Element[] = [];

  function connect() {
    resizeObserver = typeof ResizeObserver === "function" ? new ResizeObserver(options.onResize) : null;
  }

  function disconnect(resetObserved: boolean) {
    if (!resizeObserver) return;
    resizeObserver.disconnect();
    resizeObserver = null;
    if (resetObserved) observed = [];
  }

  function observe(elements: Element[]) {
    if (!resizeObserver || (elements.length === observed.length && elements.every((element, index) => element === observed[index]))) return;
    resizeObserver.disconnect();
    for (const element of elements) resizeObserver.observe(element);
    observed = elements;
  }

  function emit(rings: ChromeRing[], stroke: ChromeStroke | null, measure?: Measurement | null, artboard?: boolean, pen?: PenChrome | null) {
    const payload = {
      type: "chrome",
      rings,
      stroke,
      measure: measure || null,
      guides: options.readGuides() || null,
      artboard: !!artboard,
      pen: pen || null,
    };
    const serial = JSON.stringify(payload);
    if (serial === lastPayload) return;
    lastPayload = serial;
    options.emit(payload);
  }

  function markedElements(stamp: string) {
    if (stamp === selectionStamp && options.isGroupDragging() &&
        !document.body.hasAttribute("data-dc-editor-brk")) return [];
    return Array.from(document.querySelectorAll("[" + stamp + "]")).filter((element) =>
      !element.hasAttribute("data-dc-editor-stroke") &&
      !element.hasAttribute("data-dc-editor-dragging") &&
      !element.closest(chromeOverlays),
    );
  }

  function selectedSvg(element: Element, members?: readonly TransformMember[] | null) {
    return resolveSelectedSvgElement(element, members, outerSvgElement, options.editableLine);
  }

  let measureLabels: MeasureLabel[] = [];
  let measureLines: Array<{ x1: number; y1: number; x2: number; y2: number }> = [];
  let measureHoverBox: { l: number; t: number; r: number; b: number } | null = null;
  let lastPointer: { x: number; y: number } | null = null;
  let aimOrigin: { x: number; y: number } | null = null;
  let aimEnteredAt = 0;

  function pointInTriangle(
    px: number, py: number,
    ax: number, ay: number,
    bx: number, by: number,
    cx: number, cy: number,
  ) {
    const d1 = (px - bx) * (ay - by) - (ax - bx) * (py - by);
    const d2 = (px - cx) * (by - cy) - (bx - cx) * (py - cy);
    const d3 = (px - ax) * (cy - ay) - (cx - ax) * (py - ay);
    return !((d1 < 0 || d2 < 0 || d3 < 0) && (d1 > 0 || d2 > 0 || d3 > 0));
  }

  /** 判断点 (qx, qy) 是否落在从起点 p 指向矩形 [x1, y1, x2, y2] 的安全三角区内。 */
  function pointInAimCone(
    qx: number, qy: number,
    p: { x: number; y: number },
    x1: number, y1: number, x2: number, y2: number,
  ) {
    if (qx >= x1 && qx <= x2 && qy >= y1 && qy <= y2) return true;
    const dx = (x1 + x2) / 2 - p.x;
    const dy = (y1 + y2) / 2 - p.y;
    if (dx === 0 && dy === 0) return false;
    const corners: Array<[number, number]> = [[x1, y1], [x2, y1], [x2, y2], [x1, y2]];
    let minCorner = corners[0], maxCorner = corners[0];
    let minAngle = Infinity, maxAngle = -Infinity;
    for (const corner of corners) {
      const vx = corner[0] - p.x;
      const vy = corner[1] - p.y;
      const angle = Math.atan2(dx * vy - dy * vx, dx * vx + dy * vy);
      if (angle < minAngle) { minAngle = angle; minCorner = corner; }
      if (angle > maxAngle) { maxAngle = angle; maxCorner = corner; }
    }
    return pointInTriangle(qx, qy, p.x, p.y, minCorner[0], minCorner[1], maxCorner[0], maxCorner[1]);
  }

  /**
   * 指针是否在当前测距线附近、标注上，或正沿着安全三角区移向标注。
   * 标注画在画布叠层里，横向距离较长时斜向移向下方标注容易经过父容器；
   * 在通道或安全三角区内保持当前悬停，测距不会跳走。
   */
  function isOverMeasureLabel(x: number, y: number) {
    lastPointer = { x, y };
    if (measureHoverBox && x >= measureHoverBox.l && x <= measureHoverBox.r && y >= measureHoverBox.t && y <= measureHoverBox.b) {
      aimOrigin = { x, y };
      aimEnteredAt = 0;
      return false;
    }
    const corridor = options.cssPixels(16);
    for (const line of measureLines) {
      const horizontal = line.y1 === line.y2;
      const along = horizontal ? x >= line.x1 - corridor && x <= line.x2 + corridor : y >= line.y1 - corridor && y <= line.y2 + corridor;
      const across = horizontal ? Math.abs(y - line.y1) <= corridor : Math.abs(x - line.x1) <= corridor;
      if (along && across) {
        aimEnteredAt = 0;
        return true;
      }
    }
    const pad = options.cssPixels(12);
    const labelRects = measureLabels.map((label) => {
      const width = options.cssPixels(label.text.length * 7 + 22);
      const height = options.cssPixels(26);
      const offset = options.cssPixels(5);
      return label.axis === "x"
        ? [label.x - width / 2, label.y, label.x + width / 2, label.y + offset + height] as const
        : [label.x, label.y - height / 2, label.x + offset + width, label.y + height / 2] as const;
    });
    for (const [x1, y1, x2, y2] of labelRects) {
      if (x >= x1 && x <= x2 && y >= y1 && y <= y2) {
        aimEnteredAt = 0;
        return true;
      }
    }
    if (aimOrigin && measureHoverBox && labelRects.length > 0) {
      const now = performance.now();
      if (aimEnteredAt === 0) aimEnteredAt = now;
      if (now - aimEnteredAt <= 800) {
        for (const [x1, y1, x2, y2] of labelRects) {
          if (pointInAimCone(x, y, aimOrigin, x1 - pad, y1 - pad, x2 + pad, y2 + pad)) return true;
        }
      }
      aimOrigin = null;
      aimEnteredAt = 0;
    }
    return false;
  }

  function elementByTid(tid: number | null): Element | null {
    if (tid == null || !Number.isSafeInteger(tid)) return null;
    const candidates = Array.from(document.querySelectorAll(`[data-dc-tpl="${tid}"]`)).filter(
      (element) => !element.closest(chromeOverlays),
    );
    return firstRenderedInstance(candidates);
  }

  function measureBetween(
    firstSelected: Element,
    selection: { l: number; t: number; r: number; b: number },
    referenceElement: Element | null,
    selectedCount: number,
    clip: ClipAxes,
    isHoverReference: boolean,
  ) {
    let reference: ElementBounds | null = referenceElement
      ? options.svgBounds(referenceElement)
      : null;
    if (reference && !validRect(reference)) {
      reference = null;
      referenceElement = null;
    }
    const root = options.findOuterComponentHost();
    for (let parent = firstSelected.parentElement; parent && !reference; parent = parent.parentElement) {
      if (!parent.hasAttribute("data-dc-tpl") && parent !== root) continue;
      const rect = parent.getBoundingClientRect();
      if (validRect(rect)) {
        reference = rect;
        referenceElement = parent;
      }
    }
    const bounds = reference
      ? { l: reference.left, t: reference.top, r: reference.right, b: reference.bottom }
      : { l: 0, t: 0, r: innerWidth, b: innerHeight };
    const guides = buildDistanceGuides(selection, bounds, ancestorTransformInfo(firstSelected).scale);
    const lines = [];
    for (const line of guides.lines) {
      if (clip.x) {
        line.x1 = Math.max(0, Math.min(innerWidth, line.x1));
        line.x2 = Math.max(0, Math.min(innerWidth, line.x2));
      }
      if (clip.y) {
        line.y1 = Math.max(0, Math.min(innerHeight, line.y1));
        line.y2 = Math.max(0, Math.min(innerHeight, line.y2));
      }
      if (line.x1 !== line.x2 || line.y1 !== line.y2) lines.push(line);
    }
    const labels = guides.labels.filter(({ x, y }: MeasureLabel) =>
      !(clip.x && (x < 0 || x > innerWidth)) && !(clip.y && (y < 0 || y > innerHeight)),
    );
    if (!lines.length) return null;
    // 每个标注附带距离来源与测距线在轴向上的起止，画布据此拆分编辑。
    const sources = selectedCount === 1
      ? resolveMeasureSources({
        selected: firstSelected, reference: referenceElement, labels,
        scale: ancestorTransformInfo(firstSelected).scale, writableTid: options.writableTid,
      })
      : labels.map(() => ({ reason: "multiple" as const }));
    const separate = referenceElement != null && isHoverReference &&
      !referenceElement.contains(firstSelected) && !firstSelected.contains(referenceElement);
    labels.forEach((label: MeasureLabel, index: number) => {
      const main = guides.lines.find((line: MeasureLine) => !line.ext && (label.axis === "x"
        ? line.y1 === label.y && line.y2 === label.y && line.x1 <= label.x && line.x2 >= label.x
        : line.x1 === label.x && line.x2 === label.x && line.y1 <= label.y && line.y2 >= label.y));
      if (main) label.span = label.axis === "x" ? [main.x1, main.x2] : [main.y1, main.y2];
      label.src = sources[index];
      // 两个分开的元素之间、可编辑的测距线才留通道：中间是空白，不会挡住别的悬停目标。
      // src 在此前一行刚被赋值为 sources[index]，必有对象。
      if (main && separate && "parts" in label.src!) measureLines.push(main);
    });
    if (separate && reference) {
      measureHoverBox = { l: reference.left, t: reference.top, r: reference.right, b: reference.bottom };
      if (!aimOrigin && lastPointer &&
        lastPointer.x >= measureHoverBox.l && lastPointer.x <= measureHoverBox.r &&
        lastPointer.y >= measureHoverBox.t && lastPointer.y <= measureHoverBox.b) {
        aimOrigin = { ...lastPointer };
      }
    } else if (isHoverReference) {
      measureHoverBox = null;
      aimOrigin = null;
      aimEnteredAt = 0;
    }
    const selectedTid = selectedCount === 1 ? options.writableTid(firstSelected) : null;
    const referenceTid = referenceElement ? options.writableTid(referenceElement) : null;
    const pair = selectedTid != null ? [selectedTid, referenceTid] : undefined;
    const boxes: Array<{ x: number; y: number; w: number; h: number }> = [
      { x: selection.l, y: selection.t, w: selection.r - selection.l, h: selection.b - selection.t },
    ];
    if (reference) {
      boxes.push({ x: reference.left, y: reference.top, w: reference.width, h: reference.height });
    }
    return { lines, labels, ...(pair ? { pair } : null), boxes };
  }

  function buildMeasurement(clip: ClipAxes, members?: readonly TransformMember[] | null) {
    measureLabels = [];
    measureLines = [];
    if (!options.canMeasure()) {
      measureHoverBox = null;
      aimOrigin = null;
      aimEnteredAt = 0;
      return null;
    }
    let firstSelected: Element | null = null;
    let selectedCount = 0;
    let selection: { l: number; t: number; r: number; b: number } | null = null;
    for (const element of markedElements(selectionStamp)) {
      const rect = selectedSvg(element, members).getBoundingClientRect();
      if (!validRect(rect) || !isRenderedElement(element)) continue;
      firstSelected ??= element;
      selectedCount++;
      selection = selection ? {
        l: Math.min(selection.l, rect.left), t: Math.min(selection.t, rect.top),
        r: Math.max(selection.r, rect.right), b: Math.max(selection.b, rect.bottom),
      } : { l: rect.left, t: rect.top, r: rect.right, b: rect.bottom };
    }
    if (!firstSelected || !selection) return null;

    const hover = firstRenderedInstance(markedElements(hoverStamp));
    const referenceElement = hover && !hover.hasAttribute(selectionStamp) ? hover : null;
    const result = measureBetween(firstSelected, selection, referenceElement, selectedCount, clip, referenceElement != null);
    if (result) measureLabels = result.labels;
    return result;
  }

  /** 就地修改间距后按原测量对象重算测距线与标签，避免画布叠层停留在旧位置。 */
  function remeasure(pair: [number, number | null]) {
    if (!Array.isArray(pair) || pair.length !== 2) return null;
    const firstSelected = elementByTid(pair[0]);
    if (!firstSelected || !isRenderedElement(firstSelected)) return null;
    const rect = firstSelected.getBoundingClientRect();
    if (!validRect(rect)) return null;
    const referenceElement = pair[1] != null ? elementByTid(pair[1]) : null;
    const scrolling = document.scrollingElement || document.documentElement;
    const clip = { x: scrolling.scrollLeft > 0, y: scrolling.scrollTop > 0 };
    return measureBetween(
      firstSelected,
      { l: rect.left, t: rect.top, r: rect.right, b: rect.bottom },
      referenceElement,
      1,
      clip,
      false,
    );
  }

  function paint() {
    const transform = options.readTransform();
    const visible = options.isVisible();
    const marked: { element: Element; selected: boolean }[] = [];
    if (visible) {
      for (const element of markedElements(selectionStamp)) marked.push({ element, selected: true });
      for (const element of markedElements(hoverStamp)) {
        if (!element.hasAttribute(selectionStamp) && !element.hasAttribute("data-dc-editor-hover-stroke")) {
          marked.push({ element, selected: false });
        }
      }
    }
    const scrolling = document.scrollingElement || document.documentElement;
    const clip = { x: scrolling.scrollLeft > 0, y: scrolling.scrollTop > 0 };
    const rings: ChromeRing[] = [];
    const nextObserved: Element[] = [];
    const members = transform?.group ? transform.members : null;
    let transformRingAdded = false;

    function appendRing(rect: Pick<DOMRect, "left" | "top" | "width" | "height">, kind: string, pose: SelectionChromeBox | null, component: boolean) {
      const { x, y, w, h, clipped } = clipRings(rect, clip);
      if (w <= 0 || h <= 0) return;
      const transforming = options.transformActive();
      const k = kind === "grip" && clipped && !transforming && !options.endpointActive() ? "sel" : kind;
      const ring: ChromeRing = { x, y, w, h, k };
      if (pose?.rot && (!clipped || transforming)) {
        Object.assign(ring, { x: pose.x, y: pose.y, w: pose.w, h: pose.h, rot: pose.rot });
      }
      // grip 只在存在变换描述时设置，其余 kind 不会进入下面的读取。
      if (k === "grip") {
        if (transform!.rotatable) {
          ring.rotatable = true;
          if (transform!.deg != null) ring.deg = transform!.deg;
        }
        if (transform!.media) ring.media = transform!.media;
        if (transform!.group) {
          ring.group = true;
          if (transform!.noResize) ring.noResize = true;
          if (transform!.noRotate) ring.noRotate = transform!.noRotate;
          if (transform!.aspectLock) ring.aspectLock = true;
        }
      }
      if (component) ring.component = true;
      rings.push(ring);
    }

    for (const { element, selected } of marked) {
      if (rings.length >= 255) break;
      const target = selected ? selectedSvg(element, members) : element;
      let rect: Pick<DOMRect, "left" | "top" | "width" | "height"> = expandedSvgBounds(target);
      const textPart = selected && options.isTextPartSelected();
      if (textPart) {
        const text = textContentBounds(target);
        if (text) rect = { left: text.l - 2, top: text.t - 1, width: text.r - text.l + 4, height: text.b - text.t + 2 };
      }
      if (!validRect(rect) || !isRenderedElement(element)) continue;
      nextObserved.push(target);
      let kind = selected ? "sel" : "hov";
      if (transform && !transform.stroke) {
        if (target === transform.el) {
          kind = transform.pen ? "sel" : "grip";
          transformRingAdded = true;
        // 变换描述的 el 在描述生成时一定写入。
        } else if (selected && resolveSingleContentSvg(target, transform.el!, hasOnlyMatchingSvgContent) !== target) {
          continue;
        }
      }
      // kind 为 grip 时上面的 transform 分支已确认存在变换描述。
      const pose = kind === "grip" ? transform!.box : textPart ? null : options.rotatedPose(target, rect);
      appendRing(rect, kind, pose, options.isNestedComponentImport(target));
    }

    const busy = visible ? options.busyDrops() : null;
    if (busy) {
      for (const pending of document.querySelectorAll("[data-dc-drop]")) {
        if (rings.length >= 255) break;
        if (busy[pending.getAttribute("data-dc-drop")!] !== 1 || pending.closest(chromeOverlays)) continue;
        const rect = pending.getBoundingClientRect();
        if (!validRect(rect) || !isRenderedElement(pending)) continue;
        nextObserved.push(pending);
        appendRing(rect, "busy", options.rotatedPose(pending, rect), false);
      }
    }
    if (transform && !transform.stroke && !transformRingAdded) {
      // 外层条件已确认 transform 存在，其 el 在描述生成时一定写入。
      appendRing({ left: transform.x, top: transform.y, width: transform.w, height: transform.h },
        transform!.pen ? "sel" : "grip", transform!.box, options.isNestedComponentImport(transform!.el!));
    }
    observe(nextObserved);
    // 可选链已排除空值，后两项只在 stroke 存在时读取。
    const stroke = transform?.stroke && (options.endpointActive() || lineFits(transform!.stroke, clip))
      ? transform!.stroke : null;
    emit(rings, stroke, marked.length ? buildMeasurement(clip, members) : null,
      options.isArtboardHovered() && visible, transform?.pen || null);
  }

  return {
    paint, connect, disconnect, isOverMeasureLabel, remeasure,
    clear: () => { measureLabels = []; measureLines = []; measureHoverBox = null; aimOrigin = null; aimEnteredAt = 0; emit([], null); },
    forgetPayload: () => { lastPayload = null; },
  };
}
