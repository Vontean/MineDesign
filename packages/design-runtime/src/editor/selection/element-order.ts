import { svgShapeTags } from "../inspector/style-metadata";
import type { SelectionModel } from "./selection-model";

/** SVG 形状元素（path、rect 等）的选择会提升到所属的 svg 根；不是形状或没有 svg 祖先时原样返回 tid。 */
export function promoteSvgShapeToRoot(model: SelectionModel, tid: number): number {
  const element = model.element(tid);
  if (!element || !svgShapeTags.has(element.tagName.toLowerCase())) return tid;
  const svgAncestor = element.closest("svg");
  if (!svgAncestor) return tid;
  const templateId = parseInt(svgAncestor.getAttribute("data-dc-tpl") ?? "-1", 10);
  return templateId >= 0 ? templateId : tid;
}

/** 选区里是否有已不存在或由循环生成的元素；这样的选区不能复制或剪切。 */
export function containsUneditableSelection(model: SelectionModel, tids: readonly number[]): boolean {
  return tids.some((tid) => model.element(tid) == null || model.isLoopDriven(tid));
}

/** 去掉位于其他已选元素之内的元素，只保留最外层的选中根。顺序保持不变。 */
export function selectedRootElementIds(model: SelectionModel, tids: readonly number[]): number[] {
  return tids.filter((tid) => !tids.some((otherTid) => otherTid !== tid && model.isWithin(otherTid, tid)));
}

/** 按文档顺序排列已选元素；已不存在的元素被丢弃。 */
export function selectedElementsInDocumentOrder(model: SelectionModel, tids: readonly number[]): number[] {
  return tids
    .map((tid) => ({ t: tid, e: model.element(tid) }))
    .filter((entry): entry is { t: number; e: Element } => entry.e != null)
    .sort((first, second) => (first.e.compareDocumentPosition(second.e) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1))
    .map((entry) => entry.t);
}

/**
 * 把所选元素合并成一段可粘贴的 HTML（按选中根、换行连接）。
 * 选区为空、含不可编辑元素，或没有可序列化的内容时返回 null。
 */
export function copySelectedElementsHtml(model: SelectionModel, items: readonly number[]): string | null {
  if (items.length === 0 || containsUneditableSelection(model, items)) return null;
  const htmlParts = selectedRootElementIds(model, [...new Set(items.map((tid) => promoteSvgShapeToRoot(model, tid)))])
    .map((rootTid) => model.subtreeHtml(rootTid))
    .filter((html): html is string => html != null);
  return htmlParts.length === 0 ? null : htmlParts.join("\n");
}
