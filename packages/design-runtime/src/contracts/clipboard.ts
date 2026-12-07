import type { CanvasAnnotation } from "./canvas";

/** 剪贴板中的画板：源码、基础名与组内相对坐标。 */
export interface ClipboardArtboardClip {
  src: string;
  stem: string;
  dx: number;
  dy: number;
  w: number;
  h: number;
  title?: string;
  [key: string]: unknown;
}

/** 剪贴板中的说明/图形条目：标注规格与组内相对坐标。 */
export interface ClipboardNotePlacement {
  spec: CanvasAnnotation;
  dx: number;
  dy: number;
  w: number;
  h: number;
  order?: number;
}

/** 图片条目在补回地址前用 asset 携带来源，粘贴上传后由 replaceClipboardPictureSource 写回 src。 */
export interface ClipboardPicturePlacement extends ClipboardNotePlacement {
  asset: string;
}

/** 系统剪贴板或页面内缓冲区的当前内容概况。 */
export interface ClipboardSnapshot {
  text: string;
  stamp?: unknown;
  hasImage?: boolean;
  artboards?: unknown;
}

/** 图片与内嵌素材校验在单次任务内的耗时、体积与去重预算。 */
export interface ClipboardImageValidationBudget {
  matches: number;
  count: number;
  total: number;
  fonts: number;
  deadline: number;
  charged: Set<string>;
  doc: number;
  docs: number;
}
