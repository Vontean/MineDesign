/**
 * 画板页面发给画布的数据：实测尺寸与选择框（selection chrome）。
 * 选择框由画板内的选择脚本计算，坐标是画板自身的像素；这里校验、裁剪后交给画布叠层渲染。
 * 叠层功能（选择框、测距、参考线、钢笔路径）都只依赖本文件导出的类型。
 */
import { parseObjectClipPath, parseObjectPosition } from "../editor/media/object-crop";
import { getHiddenPickerTags } from "../editor/picker/hidden-tags";
import { maxSpacingParts, type SpacingPart, type SpacingSource } from "../geometry/spacing-source";
import { minFramelessArtboardDimension as minArtboardMeasuredSize, maxCanvasItemDimension as maxArtboardMeasuredSize } from "../platform/file-content";

/** 画板内容区的尺寸（画板像素）。 */
export interface ArtboardBox {
  w: number;
  h: number;
}

export type ObjectFit = "fill" | "contain" | "cover" | "none" | "scale-down";

/** 图片裁剪不可用的原因。 */
export type ImageCropOff = "unloaded" | "turned" | "auto" | "custom";

/** 可裁剪图片的描述：模板 id、原始尺寸、四边内缩比例与当前显示方式。 */
export interface ImageCrop {
  tid: number;
  w: number;
  h: number;
  inset: [number, number, number, number];
  view: { fit: ObjectFit; pos: unknown; box: unknown };
  video?: true;
  abs?: true;
  autoW?: true;
  autoH?: true;
}

export type ImageCropDescriptor = ImageCrop | { off: ImageCropOff };

/** sel 选中、hov 悬停、grip 带控制点的选中框（每个画板至多一个）、busy 生成中的遮罩。 */
export type ChromeRingKind = "sel" | "hov" | "grip" | "busy";

export interface ChromeRing {
  x: number;
  y: number;
  w: number;
  h: number;
  k: ChromeRingKind;
  /** 旋转弧度；框被裁剪到画板范围时不保留。 */
  rot?: number;
  component?: true;
  rotatable?: true;
  group?: true;
  noResize?: true;
  noRotate?: "none" | "layout";
  aspectLock?: true;
  /** 旋转角度（度，取整）。 */
  deg?: number;
  cropOff?: ImageCropOff | "offboard";
  media?: ImageCrop;
}

export interface ChromeLine {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

export interface ChromeBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** 测距：线段与数值标注。ext 为 1 的线段是延长线；pair 记录被测两个元素的模板 id 以便修改后重算；boxes 记录被测对象的外框意符。 */
export interface ChromeMeasure {
  lines: Array<ChromeLine & { ext?: 1 }>;
  labels: ChromeMeasureLabel[];
  pair?: [number, number | null];
  boxes?: ChromeBox[];
}

export interface ChromeMeasureLabel {
  x: number;
  y: number;
  text: string;
  axis: "x" | "y";
  /** 测距线在轴向上的起止坐标。 */
  span?: [number, number];
  /** 距离来源；画布据此就地编辑间距。 */
  src?: SpacingSource;
}

export interface ChromeGuide {
  axis: "x" | "y";
  pos: number;
}

/** 钢笔路径：所在盒子、viewBox 尺寸、缩放系数与路径数据。 */
export interface ChromePen {
  tid: number;
  x: number;
  y: number;
  w: number;
  h: number;
  vbW: number;
  vbH: number;
  kx: number;
  ky: number;
  d: string;
}

export interface SelectionChrome {
  rings: ChromeRing[];
  stroke: ChromeLine | null;
  measure: ChromeMeasure | null;
  guides: ChromeGuide[] | null;
  /** 指针悬停在画板本身上。 */
  artboard: boolean;
  pen: ChromePen | null;
}

export interface SelectionChromeOptions {
  /** 不产生带控制点的框与钢笔路径（只读或演示时）。 */
  gripless?: boolean;
  /** 正在裁剪的图片的模板 id；它的框允许超出画板更远。 */
  cropTid?: number;
}

/** 裁剪图片时，框可以超出画板的最大距离。 */
export const maxSelectionChromeItems = 8192;
/** 选择框坐标允许超出画板边缘的距离。 */
export const selectionChromeCoordinateOverscan = 256;
export const selectionChromePathPattern =
  /^M ?-?\d+(\.\d+)?[ ,]-?\d+(\.\d+)?( ?([ML] ?-?\d+(\.\d+)?[ ,]-?\d+(\.\d+)?|C ?-?\d+(\.\d+)?([ ,]-?\d+(\.\d+)?){5}))+$/;
export const maxSelectionChromePathLength = 24e3;
/** 低于这个缩放比例时不显示选择框。 */
export const selectionChromeMinimumScale = 0.25;

type Loose = Record<string, unknown> | null | undefined;

const finite = (candidate: unknown): number | null => (typeof candidate == "number" && Number.isFinite(candidate) ? candidate : null);

/** 画板上报的内容尺寸，取整并限制在允许的范围内。 */
export function normalizeArtboardMeasuredSize(box?: { w?: unknown; h?: unknown } | null): ArtboardBox | null {
  const { w, h } = box ?? {};
  if (typeof w != "number" || typeof h != "number" || !Number.isFinite(w) || !Number.isFinite(h)) return null;
  const clamp = (rawSize: number): number =>
    Math.min(maxArtboardMeasuredSize, Math.max(minArtboardMeasuredSize, Math.ceil(rawSize)));
  return { w: clamp(w), h: clamp(h) };
}

export function parseImageCropDescriptor(rawDescriptor?: unknown): ImageCropDescriptor | null {
  const media = rawDescriptor as Loose;
  if (!media || typeof media != "object") return null;
  if (media.off === "unloaded" || media.off === "turned" || media.off === "auto") return { off: media.off };
  const isSize = (candidate: unknown): candidate is number => typeof candidate == "number" && candidate >= 1 && candidate <= 1e5;
  if (
    !Number.isSafeInteger(media.tid) ||
    !isSize(media.w) ||
    !isSize(media.h) ||
    media.w / media.h > 20 ||
    media.h / media.w > 20 ||
    !Array.isArray(media.inset) ||
    media.inset.length !== 4
  )
    return null;
  const inset = media.inset.map((insetValue: unknown) => (typeof insetValue == "number" && insetValue >= 0 && insetValue < 0.5 ? insetValue : null));
  if (inset.some(insetValue => insetValue === null)) return null;
  // 非字符串当作空串；过长的值无法解析
  const text = (rawText: unknown): string | null => (typeof rawText != "string" ? "" : rawText.length <= 120 ? rawText : null);
  const [boxText, posText] = [text(media.box), text(media.pos)];
  if (boxText === null || posText === null) return { off: "custom" };
  const [box, pos] = [parseObjectClipPath(boxText), parseObjectPosition(posText)];
  if (box === undefined || (pos === null && posText !== "")) return { off: "custom" };
  const fit = text(media.fit) ?? "";
  return {
    tid: media.tid as number,
    w: media.w,
    h: media.h,
    inset: inset as [number, number, number, number],
    view: { fit: /^(fill|contain|cover|none|scale-down)$/.test(fit) ? (fit as ObjectFit) : "fill", pos, box },
    ...(media.video === true ? { video: true as const } : {}),
    ...(media.abs === true ? { abs: true as const } : {}),
    ...(media.autoW === true ? { autoW: true as const } : {}),
    ...(media.autoH === true ? { autoH: true as const } : {}),
  };
}

/** 画板去掉标题行之后的内容尺寸。 */
export function artboardContentSizeDescriptor<Component>(
  box: ArtboardBox | null | undefined,
  rowHeight: number,
  component: Component,
): (ArtboardBox & { component: Component }) | undefined {
  return box ? { w: box.w, h: box.h - rowHeight, component } : undefined;
}

const spacingReasons = new Set<string>(["absolute", "between", "unrelated", "flow", "collapse", "align", "complex", "multiple", "locked", "unknown"]);
const spacingSides = new Set<string>(["top", "right", "bottom", "left"]);
const spacingKinds = new Set<string>(["gap", "margin", "padding", "border", "auto"]);
const spacingProps = /^(gap|row-gap|column-gap|(margin|padding)-(top|right|bottom|left))$/;
const spacingResets: Record<string, string> = { "justify-content": "flex-start|start", "align-content": "start" };

/** 校验测距来源：只接受间距相关属性与有限数值，其余整体丢弃。 */
export function parseSpacingSource(raw: unknown): SpacingSource | null {
  const source = raw as Loose;
  if (!source || typeof source != "object") return null;
  if (typeof source.reason == "string") return spacingReasons.has(source.reason) ? { reason: source.reason as Extract<SpacingSource, { reason: unknown }>["reason"] } : null;
  if (!Array.isArray(source.parts) || source.parts.length === 0 || source.parts.length > maxSpacingParts) return null;
  const parts: SpacingPart[] = [];
  for (const part of source.parts as Array<Record<string, any>>) {
    const value = finite(part?.value);
    if (!part || !spacingKinds.has(part.kind) || value == null || Math.abs(value) > 1e5) return null;
    const writable = Number.isSafeInteger(part.tid) && typeof part.prop == "string" && spacingProps.test(part.prop);
    const reset = Array.isArray(part.reset) && typeof part.reset[0] == "string" && typeof part.reset[1] == "string" &&
      (spacingResets[part.reset[0]] ?? "").split("|").includes(part.reset[1]) ? [part.reset[0], part.reset[1]] as [string, string] : null;
    parts.push({
      kind: part.kind, value,
      ...(spacingSides.has(part.side) ? { side: part.side } : null),
      ...(part.auto === true ? { auto: true as const } : null),
      tid: writable ? part.tid : null,
      prop: writable ? part.prop : null,
      ...(writable && reset ? { reset } : null),
    });
  }
  return source.overlap === true ? { parts, overlap: true } : { parts };
}

/**
 * 校验画板发来的选择框数据。
 * 无效的条目被丢弃；超出画板范围的框被裁剪到画板加 overscan 的范围内，被裁剪的框不再带控制点与旋转。
 */
export function parseSelectionChromePayload(
  payload: Record<string, any>,
  viewport: ArtboardBox,
  chromeOptions: SelectionChromeOptions = {},
): SelectionChrome {
  let overscan = selectionChromeCoordinateOverscan;
  const clampX = (x: number): number => Math.max(-overscan, Math.min(viewport.w + overscan, x));
  const clampY = (y: number): number => Math.max(-overscan, Math.min(viewport.h + overscan, y));

  const rings: ChromeRing[] = [];
  let hasGrip = false;
  if (Array.isArray(payload.rings)) {
    let busyCount = 0;
    for (const source of payload.rings.slice(0, 256)) {
      const x = finite(source?.x),
        y = finite(source?.y),
        w = finite(source?.w),
        h = finite(source?.h);
      if (x == null || y == null || w == null || h == null || w <= 0 || h <= 0) continue;
      const kind: "hov" | "grip" | "sel" =
        source.k === "hov" ? "hov" : source.k === "grip" && !hasGrip && chromeOptions.gripless !== true ? "grip" : "sel";
      if (kind === "grip") hasGrip = true;
      const cropping = kind === "grip" && chromeOptions.cropTid !== undefined ? parseImageCropDescriptor(source.media) : null;
      overscan =
        cropping !== null && "tid" in cropping && cropping.tid === chromeOptions.cropTid
          ? maxSelectionChromeItems
          : selectionChromeCoordinateOverscan;
      const rawRot = finite(source.rot);
      const rot = rawRot != null && rawRot !== 0 && Math.abs(rawRot) < 7 ? rawRot : 0;
      // 旋转后的外接矩形
      const cos = Math.abs(Math.cos(rot)),
        sin = Math.abs(Math.sin(rot)),
        boundsW = w * cos + h * sin,
        boundsH = w * sin + h * cos;
      if (!Number.isFinite(boundsW + boundsH)) continue;
      const boundsX = x + (w - boundsW) / 2,
        boundsY = y + (h - boundsH) / 2,
        left = clampX(boundsX),
        top = clampY(boundsY),
        right = clampX(boundsX + boundsW),
        bottom = clampY(boundsY + boundsH);
      if (right <= left || bottom <= top) continue;
      const clipped = left !== boundsX || top !== boundsY || right !== boundsX + boundsW || bottom !== boundsY + boundsH;
      const ring: ChromeRing = clipped
        ? { x: left, y: top, w: right - left, h: bottom - top, k: kind === "grip" ? "sel" : kind }
        : { x, y, w, h, k: kind };
      if (source.k === "busy") {
        // 遮罩只画在画板内，数量有上限
        const busyX = Math.max(0, ring.x),
          busyY = Math.max(0, ring.y),
          busyW = Math.min(viewport.w, ring.x + ring.w) - busyX,
          busyH = Math.min(viewport.h, ring.y + ring.h) - busyY;
        if (getHiddenPickerTags().length === 0 || busyW <= 0 || busyH <= 0 || ++busyCount > 16) continue;
        const whole = busyX === x && busyY === y && busyW === w && busyH === h;
        rings.push(whole && rot !== 0 ? { x, y, w, h, k: "busy", rot } : { x: busyX, y: busyY, w: busyW, h: busyH, k: "busy" });
        continue;
      }
      if (rot !== 0 && !clipped) ring.rot = rot;
      if (source.component === true) ring.component = true;
      if (ring.k === "grip") {
        if (source.rotatable === true) ring.rotatable = true;
        if (source.group === true) {
          ring.group = true;
          if (source.noResize === true) ring.noResize = true;
          if (source.noRotate === "none" || source.noRotate === "layout") ring.noRotate = source.noRotate;
          if (source.aspectLock === true) ring.aspectLock = true;
        }
        const deg = finite(source.deg);
        if (deg != null && Math.abs(deg) <= 360) ring.deg = Math.round(deg);
      }
      if (source.k === "grip" && kind === "grip") {
        const media = parseImageCropDescriptor(source.media);
        if (media && "off" in media) ring.cropOff = media.off;
        else if (media && ring.k === "grip") ring.media = media;
        else if (media) ring.cropOff = "offboard";
      }
      rings.push(ring);
    }
  }
  overscan = selectionChromeCoordinateOverscan;

  const strokeSource = payload.stroke;
  const x1 = finite(strokeSource?.x1),
    y1 = finite(strokeSource?.y1),
    x2 = finite(strokeSource?.x2),
    y2 = finite(strokeSource?.y2);
  const stroke: ChromeLine | null =
    x1 != null && y1 != null && x2 != null && y2 != null && clampX(x1) === x1 && clampY(y1) === y1 && clampX(x2) === x2 && clampY(y2) === y2
      ? { x1, y1, x2, y2 }
      : null;

  let measure: ChromeMeasure | null = null;
  const measureSource = payload.measure;
  if (measureSource && Array.isArray(measureSource.lines) && Array.isArray(measureSource.labels)) {
    const lines: ChromeMeasure["lines"] = [];
    for (const line of measureSource.lines.slice(0, 12)) {
      const lx1 = finite(line?.x1),
        ly1 = finite(line?.y1),
        lx2 = finite(line?.x2),
        ly2 = finite(line?.y2);
      if (lx1 == null || ly1 == null || lx2 == null || ly2 == null) continue;
      lines.push({ x1: clampX(lx1), y1: clampY(ly1), x2: clampX(lx2), y2: clampY(ly2), ...(line.ext === 1 ? { ext: 1 as const } : null) });
    }
    const labels: ChromeMeasure["labels"] = [];
    for (const label of measureSource.labels.slice(0, 4)) {
      const lx = finite(label?.x),
        ly = finite(label?.y);
      if (lx == null || ly == null || typeof label.text != "string" || !/^\d{1,6}$/.test(label.text)) continue;
      const axis = label.axis === "y" ? "y" : "x";
      const clampAxis = axis === "x" ? clampX : clampY;
      const span = Array.isArray(label.span) ? label.span.map(finite) : null;
      const src = parseSpacingSource(label.src);
      labels.push({
        x: clampX(lx), y: clampY(ly), text: label.text, axis,
        ...(span && span.length === 2 && span[0] != null && span[1] != null && span[0] <= span[1]
          ? { span: [clampAxis(span[0]), clampAxis(span[1])] as [number, number] } : null),
        ...(src ? { src } : null),
      });
    }
    const rawPair = Array.isArray(measureSource.pair) && measureSource.pair.length === 2 ? measureSource.pair : null;
    const pair: [number, number | null] | undefined = rawPair && Number.isSafeInteger(rawPair[0]) &&
      (rawPair[1] === null || Number.isSafeInteger(rawPair[1]))
      ? [rawPair[0], rawPair[1]]
      : undefined;
    const boxes: ChromeBox[] = [];
    if (Array.isArray(measureSource.boxes)) {
      for (const box of measureSource.boxes.slice(0, 2)) {
        const bx = finite(box?.x), by = finite(box?.y), bw = finite(box?.w), bh = finite(box?.h);
        if (bx == null || by == null || bw == null || bh == null || bw <= 0 || bh <= 0) continue;
        boxes.push({ x: clampX(bx), y: clampY(by), w: bw, h: bh });
      }
    }
    if (lines.length > 0) measure = { lines, labels, ...(pair ? { pair } : null), ...(boxes.length ? { boxes } : null) };
  }

  let guides: ChromeGuide[] | null = null;
  if (Array.isArray(payload.guides)) {
    const seen: Partial<Record<"x" | "y", true>> = {};
    for (const guide of payload.guides.slice(0, 4)) {
      const axis = guide?.axis === "x" ? "x" : guide?.axis === "y" ? "y" : null;
      const pos = finite(guide?.pos);
      if (axis == null || pos == null || seen[axis] || pos < 0 || pos > (axis === "x" ? viewport.w : viewport.h)) continue;
      seen[axis] = true;
      (guides ??= []).push({ axis, pos });
    }
  }

  let pen: ChromePen | null = null;
  const penSource = payload.pen;
  if (
    penSource &&
    chromeOptions.gripless !== true &&
    typeof penSource.d == "string" &&
    penSource.d.length <= maxSelectionChromePathLength &&
    selectionChromePathPattern.test(penSource.d)
  ) {
    const [tid, x, y, w, h, vbW, vbH, kx, ky] = [
      finite(penSource.tid),
      finite(penSource.x),
      finite(penSource.y),
      finite(penSource.w),
      finite(penSource.h),
      finite(penSource.vbW),
      finite(penSource.vbH),
      finite(penSource.kx),
      finite(penSource.ky),
    ];
    if (
      tid != null &&
      tid >= 0 &&
      x != null &&
      y != null &&
      w != null &&
      h != null &&
      w > 0 &&
      h > 0 &&
      vbW != null &&
      vbH != null &&
      vbW > 0 &&
      vbH > 0 &&
      kx != null &&
      ky != null &&
      kx > 0 &&
      ky > 0 &&
      kx < 1e3 &&
      ky < 1e3 &&
      clampX(x) === x &&
      clampY(y) === y &&
      clampX(x + w) === x + w &&
      clampY(y + h) === y + h
    ) {
      // 路径上的每个点换算到画板坐标后也必须在允许范围内
      const [scaleX, scaleY] = [w / vbW, h / vbH];
      const inside = (penSource.d.match(/-?\d+(?:\.\d+)?/g) ?? [])
        .map(Number)
        .every((coordinate: number, index: number) =>
          index % 2 === 0 ? clampX(x + coordinate * scaleX) === x + coordinate * scaleX : clampY(y + coordinate * scaleY) === y + coordinate * scaleY,
        );
      if (inside) pen = { tid: Math.trunc(tid), x, y, w, h, vbW, vbH, kx, ky, d: penSource.d };
    }
  }

  return { rings, stroke, measure, guides, artboard: payload.artboard === true, pen };
}
