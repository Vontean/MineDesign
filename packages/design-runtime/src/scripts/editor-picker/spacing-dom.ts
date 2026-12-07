import {
  axisOfSide, resolveBetween, resolveInside,
  type Axis, type Box, type Side, type SpacingContainer, type SpacingNode, type SpacingSource,
} from "../../geometry/spacing-source";

const sides: Side[] = ["top", "right", "bottom", "left"];
const px = (value: string) => parseFloat(value) || 0;

function readSides(style: CSSStyleDeclaration, prefix: string, suffix = "") {
  const values = {} as Record<Side, number>;
  for (const side of sides) values[side] = px(style.getPropertyValue(`${prefix}-${side}${suffix}`));
  return values;
}

/** 计算样式把 auto 外边距解析成像素，这里按层叠顺序读作者样式：样式表规则在前，行内样式最后。 */
function authoredAutoMargins(element: Element) {
  const auto = { top: false, right: false, bottom: false, left: false };
  const apply = (style: CSSStyleDeclaration) => {
    for (const side of sides) {
      const value = style.getPropertyValue("margin-" + side).trim();
      if (value) auto[side] = value === "auto";
    }
  };
  const visit = (rules: CSSRuleList) => {
    for (const rule of rules) {
      if (rule instanceof CSSStyleRule) {
        try { if (element.matches(rule.selectorText)) apply(rule.style); } catch {}
      } else if (rule instanceof CSSMediaRule) {
        if (matchMedia(rule.media.mediaText).matches) visit(rule.cssRules);
      } else if ("cssRules" in rule && rule.cssRules) {
        visit(rule.cssRules as CSSRuleList);
      }
    }
  };
  for (const sheet of document.styleSheets) {
    try { visit(sheet.cssRules); } catch {}
  }
  const inline = (element as HTMLElement).style;
  if (inline) apply(inline);
  return auto;
}

function readBox(element: Element, scale: number): Box {
  const rect = element.getBoundingClientRect();
  return { top: rect.top / scale, right: rect.right / scale, bottom: rect.bottom / scale, left: rect.left / scale };
}

function readNode(element: Element, scale: number, writableTid: (element: Element) => number | null): SpacingNode {
  const style = getComputedStyle(element);
  return {
    tid: writableTid(element),
    box: readBox(element, scale),
    display: style.display,
    position: style.position,
    flexDirection: style.flexDirection,
    flexWrap: style.flexWrap !== "nowrap",
    justifyContent: style.justifyContent,
    alignContent: style.alignContent,
    rowGap: px(style.rowGap),
    columnGap: px(style.columnGap),
    margin: readSides(style, "margin"),
    marginAuto: authoredAutoMargins(element),
    padding: readSides(style, "padding"),
    border: readSides(style, "border", "-width"),
  };
}

function readContainer(element: Element, scale: number, writableTid: (element: Element) => number | null, self: Element[]): SpacingContainer {
  const children: SpacingContainer["children"] = [];
  for (const child of element.children) {
    const style = getComputedStyle(child);
    if (style.display === "none") continue;
    children.push({
      box: readBox(child, scale),
      inFlow: style.position !== "absolute" && style.position !== "fixed" && style.display !== "contents",
      ...(self.includes(child) ? { self: true } : null),
    });
  }
  return { ...readNode(element, scale, writableTid), children };
}

export interface MeasureLabelGeometry { x: number; y: number; axis: Axis }

/**
 * 为测距标注逐个解析来源。selected 是选中元素，reference 是悬停元素或外层容器。
 * 标注坐标与盒子同在画板视口坐标里；scale 是元素所在的缩放。
 */
export function resolveMeasureSources(input: {
  selected: Element;
  reference: Element | null;
  labels: MeasureLabelGeometry[];
  scale: number;
  writableTid(element: Element): number | null;
}): SpacingSource[] {
  const { selected, reference, labels, writableTid } = input;
  const scale = input.scale > 0 && Number.isFinite(input.scale) ? input.scale : 1;
  if (!reference) return labels.map(() => ({ reason: "unknown" }));
  try {
    if (reference.contains(selected) || selected.contains(reference)) {
      const outer = reference.contains(selected) ? reference : selected;
      const innerElement = outer === reference ? selected : reference;
      const chain: SpacingContainer[] = [];
      let previous: Element = innerElement;
      for (let parent = innerElement.parentElement; parent; parent = parent.parentElement) {
        chain.push(readContainer(parent, scale, writableTid, [previous]));
        previous = parent;
        if (parent === outer) break;
      }
      const inner = readNode(innerElement, scale, writableTid);
      return labels.map(({ x, y, axis }) => {
        const center = axis === "x" ? (inner.box.left + inner.box.right) / 2 : (inner.box.top + inner.box.bottom) / 2;
        const position = (axis === "x" ? x : y) / scale;
        const side: Side = axis === "x" ? (position < center ? "left" : "right") : position < center ? "top" : "bottom";
        const outerBox = chain[chain.length - 1].box;
        const distance = Math.abs(outerBox[side] - inner.box[side]);
        return axisOfSide(side) === axis ? resolveInside({ inner, chain, side, distance }) : { reason: "unknown" };
      });
    }
    if (selected.parentElement !== reference.parentElement || !selected.parentElement) {
      return labels.map(() => ({ reason: "unrelated" }));
    }
    const parent = readContainer(selected.parentElement, scale, writableTid, [selected, reference]);
    const a = readNode(selected, scale, writableTid);
    const b = readNode(reference, scale, writableTid);
    return labels.map(({ axis }) => {
      const key = axis === "x" ? "left" : "top";
      const [first, second] = a.box[key] <= b.box[key] ? [a, b] : [b, a];
      const distance = second.box[key] - first.box[axis === "x" ? "right" : "bottom"];
      return resolveBetween({ parent, first, second, axis, distance });
    });
  } catch {
    return labels.map(() => ({ reason: "unknown" }));
  }
}
