/** 内部元素剪贴板只落入唯一明确选中的画板，不读取当前指针位置。 */
export function selectedArtboardPasteTarget(
  selection: { artboards: Set<string>; elements: Map<unknown, unknown>; notes: Set<unknown> },
  artboards: Array<{ file: string; x: number; y: number; w: number; h: number }>,
) {
  if (selection.notes.size > 0) return null;
  let file: string;
  if (selection.artboards.size === 1 && selection.elements.size === 0) {
    [file] = selection.artboards;
  } else if (selection.artboards.size === 0 && selection.elements.size > 0) {
    const [selectedFile] = selection.elements.keys();
    if (selection.elements.size !== 1 || typeof selectedFile !== "string") return null;
    file = selectedFile;
  } else return null;
  const board = artboards.find(item => item.file === file);
  return board ? { file, x: board.x + board.w / 2, y: board.y + board.h / 2 } : null;
}
