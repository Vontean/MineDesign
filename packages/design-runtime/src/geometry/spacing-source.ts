/**
 * 测距来源解析：把一段测得的距离拆成产生它的样式（间隔、外边距、内边距、边框、Auto）。
 * 纯函数，只读几何与计算样式样例；DOM 采集在 spacing-dom.ts。
 * 几何单位为 CSS 像素（已除去画板缩放）。
 */

export type Side = "top" | "right" | "bottom" | "left";
export type Axis = "x" | "y";
export interface Box { top: number; right: number; bottom: number; left: number }
type Sides = Record<Side, number>;

export interface SpacingNode {
  /** 当前画板里可写回的模板 id；组件内部或无模板的元素为 null。 */
  tid: number | null;
  box: Box;
  display: string;
  position: string;
  flexDirection: string;
  flexWrap: boolean;
  justifyContent: string;
  alignContent: string;
  rowGap: number;
  columnGap: number;
  margin: Sides;
  /** 作者写的是 auto 的外边距方向。计算样式只给出像素，需要另行读取作者样式。 */
  marginAuto: Record<Side, boolean>;
  padding: Sides;
  border: Sides;
}

/** 容器节点额外带上它在文档流中的子元素盒子，用于判断中间是否隔着其他元素。 */
export interface SpacingContainer extends SpacingNode {
  children: Array<{ box: Box; inFlow: boolean; self?: boolean }>;
}

export type SpacingPartKind = "gap" | "margin" | "padding" | "border" | "auto";
export interface SpacingPart {
  kind: SpacingPartKind;
  value: number;
  side?: Side;
  /** 作者写的是 auto（space-between 的间隔或 margin:auto）。 */
  auto?: true;
  tid: number | null;
  /** 写回的 CSS 属性；没有时只读。 */
  prop: string | null;
  /** 改为固定值时需要一并写入的排列方式（space-between 改为固定间隔）。 */
  reset?: [property: string, value: string];
}

export type SpacingReason =
  | "absolute" | "between" | "unrelated" | "flow" | "collapse" | "align" | "complex" | "multiple" | "locked" | "unknown";

/** parts 按测距线从坐标小的一端到大的一端排列；overlap 表示各项重叠（外边距合并）。 */
export type SpacingSource = { parts: SpacingPart[]; overlap?: true } | { reason: SpacingReason };

const EPS = 0.5;
/** 超过这个段数的叠加不再拆分编辑，到属性面板分别调整更清楚。 */
export const maxSpacingParts = 3;

const inFlowPosition = (position: string) => position !== "absolute" && position !== "fixed";
const isFlex = (node: SpacingNode) => /flex/.test(node.display);
const isGrid = (node: SpacingNode) => /grid/.test(node.display);
const spaced = (value: string) => /space-(between|around|evenly)/.test(value);
const start = (box: Box, axis: Axis) => (axis === "x" ? box.left : box.top);
const end = (box: Box, axis: Axis) => (axis === "x" ? box.right : box.bottom);
const overlapLength = (a0: number, a1: number, b0: number, b1: number) => Math.min(a1, b1) - Math.max(a0, b0);
const total = (parts: SpacingPart[]) => parts.reduce((sum, part) => sum + part.value, 0);
export const axisOfSide = (side: Side): Axis => (side === "left" || side === "right" ? "x" : "y");

function marginPart(node: SpacingNode, side: Side): SpacingPart | null {
  const auto = node.marginAuto[side];
  if (!auto && Math.abs(node.margin[side]) < 0.01) return null;
  return {
    kind: "margin", side, value: node.margin[side], tid: node.tid, prop: "margin-" + side,
    ...(auto ? { auto: true as const } : null),
  };
}

function finish(parts: SpacingPart[], overlap = false): SpacingSource {
  if (parts.length > maxSpacingParts) return { reason: "complex" };
  if (!parts.some((part) => part.prop && part.tid != null)) return { reason: "locked" };
  return overlap ? { parts, overlap: true } : { parts };
}

/** 同一容器里的两个兄弟元素：first 在 axis 方向上位于 second 之前。 */
export function resolveBetween(input: {
  parent: SpacingContainer;
  first: SpacingNode;
  second: SpacingNode;
  axis: Axis;
  distance: number;
}): SpacingSource {
  const { parent, first, second, axis, distance } = input;
  if (!inFlowPosition(first.position) || !inFlowPosition(second.position)) return { reason: "absolute" };
  const low = end(first.box, axis), high = start(second.box, axis);
  for (const child of parent.children) {
    if (child.self || !child.inFlow) continue;
    if (overlapLength(start(child.box, axis), end(child.box, axis), low, high) > EPS) return { reason: "between" };
  }

  let gap: SpacingPart | null = null;
  if (isFlex(parent)) {
    const main: Axis = /column/.test(parent.flexDirection) ? "y" : "x";
    if (axis !== main && !parent.flexWrap) return { reason: "align" };
    const auto = axis === main && spaced(parent.justifyContent);
    gap = {
      kind: "gap", value: axis === "x" ? parent.columnGap : parent.rowGap, tid: parent.tid,
      // 单行 flex 只有主轴间隔生效，沿用属性面板的 gap；换行时只改这一方向。
      prop: axis === main && !parent.flexWrap ? "gap" : axis === "x" ? "column-gap" : "row-gap",
      ...(auto ? { auto: true as const, reset: ["justify-content", "flex-start"] as [string, string] } : null),
    };
  } else if (isGrid(parent)) {
    const distribution = axis === "x" ? "justify-content" : "align-content";
    const auto = spaced(axis === "x" ? parent.justifyContent : parent.alignContent);
    gap = {
      kind: "gap", value: axis === "x" ? parent.columnGap : parent.rowGap, tid: parent.tid,
      prop: axis === "x" ? "column-gap" : "row-gap",
      ...(auto ? { auto: true as const, reset: [distribution, "start"] as [string, string] } : null),
    };
  }

  const firstMargin = marginPart(first, axis === "x" ? "right" : "bottom");
  const secondMargin = marginPart(second, axis === "x" ? "left" : "top");
  if (!gap && axis === "y" && firstMargin && secondMargin && firstMargin.value > 0 && secondMargin.value > 0) {
    // 块级上下外边距合并：距离等于较大的一个，两项在线上重叠。
    const collapsed = Math.max(firstMargin.value, secondMargin.value);
    return Math.abs(distance - collapsed) <= EPS ? finish([firstMargin, secondMargin], true) : { reason: "flow" };
  }

  const parts = [firstMargin, gap, secondMargin].filter((part): part is SpacingPart => part != null);
  let residual = distance - total(parts);
  if (gap?.auto && residual > -EPS) {
    gap.value += residual;
    residual = 0;
  }
  if (Math.abs(residual) <= EPS) return finish(parts);
  if (gap && residual > 0) {
    // Grid 轨道留白、对齐方式分配的空间：显示为 Auto，只读，放在第一个元素之后。
    parts.splice(firstMargin ? 1 : 0, 0, { kind: "auto", value: residual, auto: true, tid: null, prop: null });
    return finish(parts);
  }
  return { reason: gap ? "unknown" : "flow" };
}

/**
 * inner 的 side 边到外层容器同侧边。chain 从 inner 的父元素起，到外层容器为止。
 * 依次计入每层的外边距、边框和内边距；剩余空间来自对齐或元素尺寸时显示为只读 Auto。
 */
export function resolveInside(input: {
  inner: SpacingNode;
  chain: SpacingContainer[];
  side: Side;
  distance: number;
}): SpacingSource {
  const { inner, chain, side, distance } = input;
  if (!chain.length) return { reason: "unknown" };
  const axis = axisOfSide(side);
  const leading = side === "left" || side === "top";
  const path: SpacingNode[] = [inner, ...chain];
  for (const node of path.slice(0, -1)) if (!inFlowPosition(node.position)) return { reason: "absolute" };

  // 从内向外收集，最后翻转成从外到内。
  const inward: Array<SpacingPart & { collapsible?: boolean }> = [];
  let aligned = false;
  for (let index = 1; index < path.length; index++) {
    const container = chain[index - 1];
    const child = path[index - 1];
    const edge = leading ? start(container.box, axis) : end(container.box, axis);
    const childEdge = leading ? start(child.box, axis) : end(child.box, axis);
    const low = Math.min(edge, childEdge), high = Math.max(edge, childEdge);
    const cross: Axis = axis === "x" ? "y" : "x";
    for (const sibling of container.children) {
      if (sibling.self || !sibling.inFlow) continue;
      if (
        overlapLength(start(sibling.box, axis), end(sibling.box, axis), low, high) > EPS &&
        overlapLength(start(sibling.box, cross), end(sibling.box, cross), start(child.box, cross), end(child.box, cross)) > EPS
      ) return { reason: "between" };
    }
    const flowLayout = !isFlex(container) && !isGrid(container);
    const margin = marginPart(child, side);
    if (margin) {
      inward.push({
        ...margin,
        // 块级容器在这一侧没有内边距和边框时，子元素上下外边距会穿出容器。
        collapsible: flowLayout && axis === "y" && container.padding[side] + container.border[side] === 0,
      });
    }
    const outermost = index === path.length - 1;
    if (container.padding[side] || outermost) {
      inward.push({ kind: "padding", side, value: container.padding[side], tid: container.tid, prop: "padding-" + side });
    }
    if (container.border[side]) inward.push({ kind: "border", side, value: container.border[side], tid: null, prop: null });
    if (!flowLayout || axis === "x") aligned = true;
  }

  let parts = inward;
  let residual = distance - total(parts);
  if (residual < -EPS && parts.some((part) => part.collapsible)) {
    parts = parts.filter((part) => !part.collapsible);
    residual = distance - total(parts);
  }
  const innerMargin = parts[0] === inward[0] && inward[0]?.kind === "margin" && marginPart(inner, side) != null;
  const clean = parts.map(({ collapsible: _collapsible, ...part }) => part as SpacingPart);
  if (Math.abs(residual) > EPS) {
    if (!aligned || residual < 0) return { reason: "flow" };
    // 剩余空间紧挨着 inner（在它的外边距之外）。
    const at = innerMargin ? 1 : 0;
    clean.splice(at, 0, { kind: "auto", value: residual, auto: true, tid: null, prop: null });
  }
  const outerToInner = clean.reverse();
  return finish(leading ? outerToInner : outerToInner.reverse());
}

/** 用户输入的数值换成写回的样式。gap / padding 不能为负。 */
export function spacingEdits(part: SpacingPart, value: number): Array<[string, string]> | null {
  if (!part.prop || part.tid == null || !Number.isFinite(value)) return null;
  if (part.kind !== "margin" && value < 0) return null;
  const rounded = Math.round(value * 100) / 100;
  const edits: Array<[string, string]> = [[part.prop, rounded + "px"]];
  if (part.reset) edits.push(part.reset);
  return edits;
}
