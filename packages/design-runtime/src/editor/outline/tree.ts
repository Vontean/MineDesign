/** Restored application module; prepare first, initialize in original order. */
import type { OutlineEntry } from "../../contracts/editor-model";
import type { OutlineArtboards, OutlineRow } from "../../contracts/outline";

const OutlineTreeHandler = (fileKey: string): string => `ab:${fileKey}`;
const outlineObjectRowKey = (objectId?: string): string => `ob:${objectId}`;
const outlineElementRowKey = (fileKey?: string | null, tid?: number): string =>
  `el:${fileKey ?? ""}:${tid}`;
const OutlineTreeMatches = (): boolean =>
  typeof matchMedia == "function" &&
  matchMedia("(prefers-reduced-motion: reduce)").matches;
function flattenOutlineRows(
  focusedTree: OutlineEntry[],
  outlineState: OutlineArtboards | null | undefined,
  getOpenTids: (fileKey: string | null) => Set<number>,
): OutlineRow[] {
  let items: OutlineRow[] = [],
    callback = (
      nodes: OutlineEntry[],
      level: number,
      parentKey: string | null,
      fileKey: string | null,
    ): void => {
      let openTids = getOpenTids(fileKey);
      for (let node of nodes) {
        let rowKey = outlineElementRowKey(fileKey, node.tid),
          isExpandable = node.children.length > 0,
          isOpen = isExpandable && openTids.has(node.tid);
        items.push({
          key: rowKey,
          level: level,
          parentKey: parentKey,
          file: fileKey,
          tid: node.tid,
          expandable: isExpandable,
          open: isOpen,
        });
        isOpen && callback(node.children, level + 1, rowKey, fileKey);
      }
    };
  if (!outlineState) {
    callback(focusedTree, 1, null, null);
    return items;
  }
  for (let value of outlineState.objects)
    items.push({
      key: outlineObjectRowKey(value.id),
      level: 1,
      parentKey: null,
      file: null,
      tid: null,
      object: value.id,
      expandable: false,
      open: false,
    });
  for (let value of outlineState.rows) {
    let fileTree: OutlineEntry[] =
        value.file === outlineState.focused ? focusedTree : outlineState.trees[value.file],
      hasChildren = fileTree != null && fileTree.length > 0,
      isFileOpen = hasChildren && outlineState.open.has(value.file),
      fileRowKey = OutlineTreeHandler(value.file);
    items.push({
      key: fileRowKey,
      level: 1,
      parentKey: null,
      file: value.file,
      tid: null,
      expandable: hasChildren,
      open: isFileOpen,
    });
    isFileOpen && callback(fileTree, 2, fileRowKey, value.file);
  }
  return items;
}
function scrollOutlineRowIntoView(
  scroller: HTMLElement | null,
  row: Element | null | undefined,
  shouldSmoothScroll: boolean = false,
): boolean {
  if (!scroller) return false;
  // 运行时保证：调用方只在拿到目标行时滚动；缺失时与原来一样抛错。
  let rowBounds = row!.getBoundingClientRect(),
    scrollerBounds = scroller.getBoundingClientRect(),
    value =
      rowBounds.top < scrollerBounds.top
        ? rowBounds.top - scrollerBounds.top
        : rowBounds.bottom > scrollerBounds.bottom
          ? rowBounds.bottom - scrollerBounds.bottom
          : 0;
  return value === 0
    ? false
    : (shouldSmoothScroll && !OutlineTreeMatches() && typeof scroller.scrollTo == "function"
        ? scroller.scrollTo({
            top: scroller.scrollTop + value,
            behavior: "smooth",
          })
        : (scroller.scrollTop += value),
      true);
}
function outlineAncestorMap(nodes: OutlineEntry[]): Map<number, number[]> {
  let entries = new Map<number, number[]>(),
    callback = (node: OutlineEntry, ancestors: number[]): void => {
      entries.set(node.tid, ancestors);
      for (let value of node.children)
        callback(value, [...ancestors, node.tid]);
    };
  for (let value of nodes) callback(value, []);
  return entries;
}
function isOutlineRowTarget(element: Element): boolean {
  return (
    element.closest('[data-testid="dc-outline"] [role="treeitem"]') != null &&
    element.closest("button, input") == null
  );
}
export {
  flattenOutlineRows,
  isOutlineRowTarget,
  outlineAncestorMap,
  OutlineTreeHandler,
  outlineObjectRowKey,
  outlineElementRowKey,
  OutlineTreeMatches,
  scrollOutlineRowIntoView,
};
