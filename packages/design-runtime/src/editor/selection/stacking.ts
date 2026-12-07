import type { SelectionModel } from "./selection-model";

/** tid 在大纲里的同级元素（含自身），按堆叠顺序从后到前。 */
function stackSiblings(model: SelectionModel, tid: number): number[] {
  return model.childTids(model.parentTid(tid)).filter((childTid) => model.isOutlineRow(childTid));
}

function stackIndex(model: SelectionModel, tid: number): number {
  return stackSiblings(model, tid).indexOf(tid);
}

/** offset 为 1 或 -1：选中元素里是否至少有一个还能沿堆叠顺序前移或后移。 */
export function canReorderSelection(model: SelectionModel, tids: readonly number[], offset: number): boolean {
  return tids.some((tid) => {
    const index = stackIndex(model, tid);
    return index >= 0 && index + offset >= 0 && index + offset < stackSiblings(model, tid).length;
  });
}

/**
 * tid 所在的同级元素里，选中元素是否已经全部挤在 direction 一侧的边缘
 * （direction 小于 0 为最底层，否则为最顶层）。
 */
export function selectionAtStackBoundary(
  model: SelectionModel,
  tids: readonly number[],
  tid: number,
  direction: number,
): boolean {
  const siblings = stackSiblings(model, tid);
  const selectedCount = siblings.filter((sibling) => tids.includes(sibling)).length;
  return (direction < 0 ? siblings.slice(0, selectedCount) : siblings.slice(siblings.length - selectedCount)).every(
    (sibling) => tids.includes(sibling),
  );
}

/** 每个选中元素所在的同级里，选中元素都已到达 direction 一侧的边缘。 */
export function SelectionStackingEvery(model: SelectionModel, tids: readonly number[], direction: number): boolean {
  return tids.every((tid) => selectionAtStackBoundary(model, tids, tid, direction));
}

/**
 * 调整所选元素的堆叠顺序：direction 为 1 前移、-1 后移；toEdge 为 true 时直达最前或最后。
 * 返回实际发生移动的元素列表（用于刷新选区）；没有任何元素移动时返回 null。
 */
export function reorderModelSelection(
  model: SelectionModel,
  tids: readonly number[],
  direction: number,
  toEdge = false,
): Element[] | null {
  const elements = tids.map((tid) => model.element(tid)).filter((element): element is Element => element != null);
  const sortedTids = [...tids].sort((first, second) => stackIndex(model, first) - stackIndex(model, second));
  const orderedTids = direction > 0 !== toEdge ? sortedTids.reverse() : sortedTids;
  // 已经贴边的同级不再移动
  const parentsAtBoundary = new Set<number | null>();
  if (toEdge)
    for (const tid of orderedTids)
      selectionAtStackBoundary(model, tids, tid, direction) && parentsAtBoundary.add(model.parentTid(tid));
  let moved = false;
  for (const tid of orderedTids) {
    if (toEdge && parentsAtBoundary.has(model.parentTid(tid))) continue;
    const siblings = stackSiblings(model, tid);
    const currentIndex = siblings.indexOf(tid);
    if (currentIndex < 0) continue;
    const targetIndex = toEdge ? (direction < 0 ? 0 : siblings.length - 1) : currentIndex + direction;
    targetIndex < 0 ||
      targetIndex >= siblings.length ||
      targetIndex === currentIndex ||
      (moved = model.moveRelative(tid, siblings[targetIndex]!, direction < 0 ? "before" : "after") || moved);
  }
  return moved ? elements : null;
}

/** 从元素的模板序号属性读出 tid，丢弃没有序号的元素。 */
export function modelIdsFromElements(elements: readonly Element[]): number[] {
  return elements
    .map((element) => parseInt(element.getAttribute("data-dc-tpl") ?? "-1", 10))
    .filter((templateId) => templateId >= 0);
}
