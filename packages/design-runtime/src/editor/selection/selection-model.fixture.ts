import type { SelectionModel } from "./selection-model";

interface FixtureNode {
  parent: number | null;
  tag?: string;
  /** 行内样式。 */
  style?: Record<string, string>;
  /** 祖先链上的计算样式覆盖（transform 等）。 */
  computed?: Record<string, string>;
}

/**
 * 测试用的内存编辑模型：节点按声明顺序成为同级顺序，moveRelative 在同一父级内重排。
 * 只实现 SelectionModel 的行为，不涉及 DOM。
 */
export function createFixtureModel(nodes: Record<number, FixtureNode>): SelectionModel & {
  style(tid: number, property: string): string;
  order(parentTid: number | null): number[];
} {
  const order = new Map<number | null, number[]>();
  for (const [key, node] of Object.entries(nodes)) {
    const list = order.get(node.parent) ?? [];
    list.push(Number(key));
    order.set(node.parent, list);
  }
  const element = (tid: number): Element | null =>
    nodes[tid] ? ({ tagName: (nodes[tid].tag ?? "div").toUpperCase(), tid } as unknown as Element) : null;
  return {
    element,
    isLoopDriven: () => false,
    isUneditable: () => false,
    isWithin(ancestorTid, descendantTid) {
      for (let current: number | null = descendantTid; current != null; current = nodes[current]?.parent ?? null)
        if (current === ancestorTid) return true;
      return false;
    },
    subtreeHtml: (tid) => (nodes[tid] ? `<${nodes[tid].tag ?? "div"} id="${tid}"></${nodes[tid].tag ?? "div"}>` : null),
    parentTid: (tid) => nodes[tid]?.parent ?? null,
    childTids: (parentTid) => [...(order.get(parentTid) ?? [])],
    tagName: (tid) => (nodes[tid] ? (nodes[tid].tag ?? "div") : null),
    isOutlineRow: (tid) => !/^(helmet|script|style)$/.test(nodes[tid]?.tag ?? "div"),
    inlineStyleValue: (tid, property) => nodes[tid]?.style?.[property] ?? "",
    effectiveStyleValue: (tid, property) => nodes[tid]?.computed?.[property] ?? nodes[tid]?.style?.[property] ?? "",
    classOnlyStyleAttr: () => "",
    attributes: () => ({}),
    setStyleProperty(tid, property, value) {
      const node = nodes[tid];
      if (!node) return false;
      node.style = { ...node.style, [property]: value ?? "" };
      return true;
    },
    setAttribute: () => true,
    moveRelative(tid, referenceTid, position) {
      const parent = nodes[tid]?.parent;
      const siblings = order.get(parent ?? null);
      if (!siblings || referenceTid == null || nodes[referenceTid]?.parent !== parent) return false;
      siblings.splice(siblings.indexOf(tid), 1);
      siblings.splice(siblings.indexOf(referenceTid) + (position === "after" ? 1 : 0), 0, tid);
      return true;
    },
    style: (tid, property) => nodes[tid]?.style?.[property] ?? "",
    order: (parentTid) => [...(order.get(parentTid) ?? [])],
  };
}
