/** 评论模块读取的画布事实：作品清单、画板预览句柄、相机，以及画板里取到的元素。 */
import type { Artboard, CanvasPage } from "../contracts/canvas";
import type { CommentRect } from "./area-geometry";
import type { CommentViewport } from "./thread-placement";

/** 评论能指向的便签或设计稿标注；line / arrow 用 x2、y2 作第二个端点。 */
export interface CommentNote {
  id: string;
  kind?: string;
  x: number;
  y: number;
  x2: number;
  y2: number;
  w?: number;
  h?: number;
  text?: string | null;
  spec?: unknown;
  rotate?: unknown;
  flipX?: unknown;
  flipY?: unknown;
}

/** 评论只读取作品清单里的画板、便签和页面。 */
export interface CommentManifest {
  artboards: Artboard[];
  annotations?: CommentNote[];
  pages?: CanvasPage[];
}

/** 画板预览里一个元素的视图条目。 */
export interface CommentViewEntry {
  path: string;
  kind: string;
  words(): string;
}

/** 画板句柄：预览是否可用，以及按模板序号取元素。 */
export interface CommentArtboardHandle {
  isReady(): boolean;
  isBlocked(): boolean;
  previewFrameRef: { readonly current: HTMLIFrameElement | null };
  viewEntries(tids: number[]): (CommentViewEntry | undefined)[];
}

export type CommentHandlesRef = { readonly current: ReadonlyMap<string, CommentArtboardHandle> };

/** 画布相机：读取当前视口，设置或平滑移动到新视口。 */
export interface CommentCamera {
  get(): CommentViewport;
  set(update: CommentViewport | ((viewport: CommentViewport) => CommentViewport), instant?: boolean): void;
  glide(update: (viewport: CommentViewport) => CommentViewport): void;
  subscribe(listener: (viewport: CommentViewport) => void): () => void;
}

/** 画板预览里按位置取到的元素（已由 picker 规整）：path 为 null 表示只命中画板页面。 */
export interface PickedElement {
  path: string | null;
  tid: number | null;
  fp: string | null;
  rect: CommentRect;
  fx: number;
  fy: number;
  tag: string | null;
  text: string | null;
  page: CommentRect | null;
}

/** 区域内的元素：最小包住区域的元素，以及区域覆盖到的元素。 */
export interface PickedCoverage {
  enclosing: PickedElement | null;
  covered: { tid: number; tag: string; rect: CommentRect }[];
  total: number;
}
