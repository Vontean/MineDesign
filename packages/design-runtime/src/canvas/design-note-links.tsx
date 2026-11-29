import { reactChromeTheme as React } from "../editor/chrome/theme";
import { isDesignNote } from "../platform/design-notes";
import type { Dynamic } from "../runtime-types";

type Box = { x: number; y: number; w: number; h: number };

/** 把点收进矩形，得到矩形上离该点最近的位置。 */
function clampToBox(px: number, py: number, box: Box) {
  return {
    x: Math.min(box.x + box.w, Math.max(box.x, px)),
    y: Math.min(box.y + box.h, Math.max(box.y, py)),
  };
}

/** 连线两端：说明上离画板中心最近的点 → 画板上离说明中心最近的点。 */
export function designNoteLinkLine(note: Box, board: Box) {
  const from = clampToBox(board.x + board.w / 2, board.y + board.h / 2, note);
  const to = clampToBox(note.x + note.w / 2, note.y + note.h / 2, board);
  return { x1: from.x, y1: from.y, x2: to.x, y2: to.y };
}

/**
 * 画布上选中一条设计说明时，高亮它关联的画板，并从说明画虚线连到每块画板。
 * 画在相机的世界坐标层里；线宽与虚线不随缩放变化。
 */
export function DesignNoteLinks({ manifest, selectedNoteIds, hidden }: Dynamic) {
  const noteId: string | null = selectedNoteIds.size === 1 ? [...selectedNoteIds][0] : null;
  const note = noteId == null ? undefined : (manifest.annotations ?? []).find((item: Dynamic) => item.id === noteId);
  const designNote = isDesignNote(note) ? note : null;
  const [size, setSize] = React.useState(null as { w: number; h: number } | null);

  // 便签高度随文字自动变化，按画布上的真实尺寸取（offset 尺寸不受相机缩放影响）
  React.useLayoutEffect(() => {
    if (designNote == null) return;
    const element = document.querySelector<HTMLElement>(`[data-mega-annotation="${CSS.escape(designNote.id)}"]`);
    if (!element) return;
    const measure = () => setSize({ w: element.offsetWidth, h: element.offsetHeight });
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [designNote?.id]);

  if (hidden || designNote == null) return null;
  const boards: Box[] = manifest.artboards.filter((artboard: Dynamic) => designNote.spec.boards.includes(artboard.file));
  if (boards.length === 0) return null;
  const noteBox: Box = {
    x: designNote.x ?? 0,
    y: designNote.y ?? 0,
    w: size?.w ?? (designNote.w as number) ?? 0,
    h: size?.h ?? 0,
  };
  return (
    <svg className="mdn-note-links" data-testid="mdn-note-links" aria-hidden="true">
      {boards.map((board: Dynamic) => {
        const line = designNoteLinkLine(noteBox, board);
        return (
          <React.Fragment key={board.file}>
            <rect className="mdn-note-link-board" x={board.x} y={board.y} width={board.w} height={board.h} />
            <line className="mdn-note-link-line" {...line} />
          </React.Fragment>
        );
      })}
    </svg>
  );
}
