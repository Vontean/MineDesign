import type { PastePoint } from "./external-paste-shared";

type Artboard = PastePoint & { file: string; w: number; h: number };
type Selection = { artboards: ReadonlySet<string>; elements: ReadonlyMap<string, unknown> };
export type ElementPastePointer = PastePoint & { file: string | null; overAnnotation?: boolean };
export type ElementPasteTarget = PastePoint & (
  | { file: string; placement: "selection" | "pointer" }
  | { file: null; placement: "new" }
);

/** 选区优先。指针是粘贴触发时采样的画布坐标，由调用方提供。 */
export function resolveElementPasteTarget(
  selection: Selection,
  artboards: readonly Artboard[],
  pointer: { x: number; y: number; file?: string | null; overAnnotation?: boolean } | null,
  camera: PastePoint & { scale: number },
  viewport: { w: number; h: number; top: number },
): ElementPasteTarget {
  const files = new Set([...selection.artboards, ...selection.elements.keys()]);
  if (files.size === 1) {
    const [file] = files;
    const board = artboards.find(item => item.file === file);
    if (board) return { file, x: board.x + board.w / 2, y: board.y + board.h / 2, placement: "selection" };
  }
  if (pointer) {
    const { x, y, file } = pointer;
    if (!pointer.overAnnotation && file !== null && artboards.some(board => board.file === file)) {
      // 运行时保证：命中画板时文件字段已由上面的比较确定为字符串。
      return { x, y, file: file as string, placement: "pointer" };
    }
    return { x, y, file: null, placement: "new" };
  }
  return {
    file: null,
    x: camera.x + viewport.w / 2 / camera.scale,
    y: camera.y + (viewport.top + viewport.h) / 2 / camera.scale,
    placement: "new",
  };
}
