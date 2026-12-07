import { filterSelectedAnnotations, filterSelectedArtboards } from "../../editor/selection/canvas-selection";
import type { CanvasSelection } from "../../editor/selection/canvas-selection";
import type { CanvasManifest } from "../manifest-history";

/** 退出全屏时恢复进入前的选中：只保留仍在作品里的画板、便签及其所在画板的元素。 */
export function selectionStillInManifest(saved: CanvasSelection, manifest: CanvasManifest): CanvasSelection {
  const files = new Set(manifest.artboards.map(({ file }) => file));
  const notes = new Set((manifest.annotations ?? []).map(({ id }) => id));
  return filterSelectedArtboards(
    filterSelectedAnnotations(saved, (id: string) => notes.has(id)),
    (file: string) => files.has(file),
  );
}
