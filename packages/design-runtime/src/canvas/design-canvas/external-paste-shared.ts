import { ClipboardAssetsHandler } from "../../editor/clipboard/assets";
import type { CanvasSelection } from "../../editor/selection/canvas-selection";
import { projectFileKey } from "../../platform/file-content";
import { getKvClient } from "../../platform/file-content";
import { uiMessage } from "@minedesign/contracts/ui-messages";
import type { CanvasAnnotation } from "../../contracts/canvas";
import type { Rectangle } from "../../contracts/geometry";
import type { CanvasManifest } from "../manifest-history";
import { uploadDesignFile } from "../working-state";
import type { StoredDesignFile } from "../file-uploads";
import { validateCanvasPlacedImage } from "../image-placement";

export interface PastePoint {
  x: number;
  y: number;
}

/** 剪贴板里的一个画板：源码、基础名与组内相对坐标。 */
export interface PasteArtboardClip {
  src: string;
  stem: string;
  dx: number;
  dy: number;
  w: number;
  h: number;
  title?: string;
  [key: string]: unknown;
}

/** 剪贴板里的一个说明/图形/图片条目：锚点规格与组内相对坐标。 */
export interface PasteNoteClip {
  spec: CanvasAnnotation;
  dx: number;
  dy: number;
  w: number;
  h: number;
  order?: number;
  asset?: string;
}

/** 画板剪贴板解析结果。 */
export interface ParsedArtboardClipboard {
  artboards: PasteArtboardClip[];
  files: Record<string, string>;
  assets: Record<string, string>;
  held?: Record<string, string>;
  fontsLeftOut?: number;
}

/** 说明剪贴板解析结果。 */
export interface ParsedNoteClipboard {
  entries: PasteNoteClip[];
  pictures: PasteNoteClip[];
  leftOut: number;
  videos: number;
  unread: number;
  unreadPictures: number;
}

/** 画板粘贴准备结果：boards/files 是改名后的落盘内容。 */
export interface PreparedPasteFiles {
  boards: { path: string; entry: PasteArtboardClip }[];
  files: Record<string, string>;
  reused: string[];
  dropped: { path: string; why: string }[];
  images: Record<string, string>;
  ambiguous: Set<string>;
}

/** buildAnnotationPaste 的产物：说明条目、图片占位与统计。 */
export interface NotePastePlan {
  land: PasteNoteClip[];
  plain: number;
  notesOut: number;
  pictures: PasteNoteClip[];
  plainPictures: Set<string>;
}

/** 待上传图片的完整说明：来源地址、资源表与完成文案生成器。 */
export interface PastePictureInfo {
  carried: PasteNoteClip[];
  assets: Map<string, string>;
  said(specs: CanvasAnnotation[], landed: PasteNoteClip[], failed: number): string;
}

/** parseAnnotationPaste 的产物。 */
export interface ParsedAnnotationPaste {
  land: PasteNoteClip[] | null;
  say: string;
  error?: boolean;
  pictures?: PastePictureInfo;
}

/** 粘贴可用的相机状态（rest 是包含世界坐标的视口）。 */
export interface PasteCamera {
  rest(): { x: number; y: number; scale: number };
  get(): { scale: number };
}

export interface ExternalPasteDocument {
  store: { content(): { files: Record<string, string> } };
  supportsLoadState: boolean;
  readManifest(): CanvasManifest;
  /** 新内容写入页面时附带的页面标记；首页或空页面为空对象。 */
  pageMetadata(pageId?: string): { page?: string };
  createNotes(inputs: { src: CanvasAnnotation; x: number; y: number }[]): CanvasAnnotation[];
  pasteNotes(boards: unknown[], notes: PasteNoteClip[], anchor: PastePoint | null | undefined): void;
  persist(patch: { artboards: readonly object[]; annotations?: readonly object[] }): void;
  recordHistory(step: object, files: Set<string>): void;
}

export interface ExternalPasteView {
  pageId(): string;
  isEditing(): boolean;
  getClipboardAnchor(): PastePoint | null | undefined;
  camera: PasteCamera;
  isFullscreen(): boolean;
  isHostGesturing(): boolean;
  setSelection(selection: CanvasSelection): void;
  clearFramePick(): void;
  /** 把视口移到刚粘贴内容的包围盒。 */
  reveal(bounds: Rectangle): void;
  notePlacement(): void;
}

export interface ExternalPasteFeedback {
  announce(message: string): void;
  announceSuccess(message: string): void;
  toast(message: string, type: "error"): void;
}

export interface ExternalPasteOptions {
  document: ExternalPasteDocument;
  view: ExternalPasteView;
  feedback: ExternalPasteFeedback;
}

/** 图片上传钩子：先校验，再上传，记录落盘文件；超限时整体放弃。 */
export function makePictureOptions(
  onStored: (path: string) => void,
  sizeLimit: number,
): {
  gate: (file: File) => string | null | Promise<string | null>;
  upload: (file: File) => Promise<StoredDesignFile>;
  stored: (path: string) => void;
  discard: (path: string) => Promise<boolean>;
  maxPixels: number;
} {
  return {
    gate: validateCanvasPlacedImage,
    upload: (file: File) => uploadDesignFile("appifact", null, file),
    stored: onStored,
    discard: deletePasteFile,
    maxPixels: ClipboardAssetsHandler(sizeLimit),
  };
}

export function deletePasteFile(path: string): Promise<boolean> {
  return getKvClient().delete(projectFileKey(path)).catch(() => false);
}

/** 粘贴被取消的原因：中断、离开编辑、或目标页已不存在。 */
export function getPasteCancelMessage(
  options: ExternalPasteOptions,
  signal: AbortSignal,
  pageId?: string,
): string | null {
  if (signal.aborted) return uiMessage("canvas.designCanvas.pasteCancelledThisCanvasWas");
  if (!options.view.isEditing()) return uiMessage("canvas.designCanvas.pasteCancelledThisCanvasStopped");
  if (
    pageId !== undefined &&
    pageId !== "" &&
    !(options.document.readManifest().pages ?? []).some((page) => page.id === pageId)
  ) return uiMessage("canvas.designCanvas.pasteCancelledThePageYou");
  return null;
}
