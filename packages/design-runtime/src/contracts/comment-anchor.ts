/** 评论批注锚点：评论指向的位置（元素、画板、备注、画布或区域），以及解析后的哈希形态。 */

/** 以所在盒子为基准的归一化区域，坐标范围 0–1。 */
export interface CommentArea {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

/** 区域锚点里的归一化盒子；corner 记录拖动的角（0–3）。 */
export interface AnchorBox extends CommentArea {
  corner?: number | null;
}

/** 元素内的位置：path 是 " > " 连接的元素路径，tid 是模板序号，fp 是文件指纹。 */
export interface ElementAnchor {
  kind: "el";
  path: string;
  tid?: number | null;
  fp?: unknown;
  file: string;
  fx: number;
  fy: number;
}
export interface ArtboardFractionAnchor {
  kind: "artboard";
  file: string;
  fx: number;
  fy: number;
}
export interface ArtboardPixelAnchor {
  kind: "artboard";
  file: string;
  px: number;
  py: number;
}
export interface NoteAnchor {
  kind: "note";
  id: string;
  fx?: number | null;
  fy?: number | null;
}
export interface NoteAreaAnchor {
  kind: "notearea";
  id: string;
  box: AnchorBox;
}
export interface CanvasAnchor {
  kind: "canvas";
  page: string;
  x: number;
  y: number;
}
export interface AreaAnchor {
  kind: "area";
  path?: string | null;
  tid?: number | null;
  fp?: unknown;
  file: string;
  box: AnchorBox;
}
export interface BoardsAnchor {
  kind: "boards";
  page: string;
  boards: { file: string; cov: number }[];
  box: AnchorBox;
}
/** 可以序列化的评论锚点。 */
export type DesignCommentAnchor =
  | ElementAnchor
  | ArtboardFractionAnchor
  | ArtboardPixelAnchor
  | NoteAnchor
  | NoteAreaAnchor
  | CanvasAnchor
  | AreaAnchor
  | BoardsAnchor;

/** 解析结果：文件、页面、备注只剩哈希，位置换回数值。 */
export type ParsedDesignCommentAnchor =
  | { kind: "area"; fileHash: string; path: string | null; tid: number | null; fp?: string; box: AnchorBox }
  | { kind: "boards"; pageHash: string; boards: { fileHash: string; cov: number }[]; box: AnchorBox }
  | { kind: "artboard"; fileHash: string; fx: number; fy: number }
  | { kind: "el"; fileHash: string; path: string; tid: number | null; fp?: string; fx: number; fy: number }
  | { kind: "artboard"; fileHash: string; px: number; py: number }
  | { kind: "notearea"; idHash: string; box: AnchorBox }
  | { kind: "note"; idHash: string; fx?: number; fy?: number }
  | { kind: "canvas"; pageHash: string; x: number; y: number };
