import type { Artboard } from "../contracts/canvas";
import type { ParsedDesignCommentAnchor } from "../contracts/comment-anchor";
import { designPageId, rotatedAnnotationBounds } from "../platform/file-content";
import { parseDesignCommentAnchor, stableAnchorHash } from "./anchor-codec";
import { createPreviewHandle } from "../preview/evaluation";
import { pickerCommentRects } from "../editor/picker/bridge";
import { commentAreaHandlePoint, type CommentPoint, type CommentRect, denormalizeCommentArea, unionCommentRects } from "./area-geometry";
import { objectCommentAreaHandlePoint, objectCommentAreaRect, objectCommentPoint } from "./object-geometry";
import type { CommentArtboardHandle, CommentHandlesRef, CommentManifest, CommentNote } from "./types";
import type { CommentRevealTarget } from "./thread-placement";

/**
 * 评论锚点解析：把线程里保存的锚点（画板 / 元素 / 区域 / 便签 / 画布）换算成画布坐标。
 * 纯计算：画板与便签来自 manifest，元素与页面矩形由调用方按当前一帧传入。
 */

/** 便签区域带旋转角；其余矩形与点沿用区域几何模块的定义。 */
export type CommentAreaRect = CommentRect & { deg?: number };

/**
 * 页面标识是否匹配：首页的锚点哈希按空页面标识保存，所以首页同时按 "" 和自身 id 比对。
 * matches 判断一个页面标识是否是锚点所指的页面。
 */
export function isCanvasPageMatch(matches: (pageId: string) => boolean, pageId: string, firstPageId: string): boolean {
  return matches(pageId === firstPageId ? "" : pageId) || (pageId !== "" && matches(pageId));
}

/** 评论图层在像素锚点上保留的最小边距。 */
export const commentPlacementInsetPixels = 12;

/** 元素评论的测量键：同一画板内按模板、指纹与路径区分。 */
export function commentScopeKey(
  path?: string | null,
  templateId?: number | null,
  fingerprint?: string | null,
): string {
  return String(templateId) + (fingerprint ?? "") + "\n" + path;
}

/** 两个矩形是否相同（同一个对象或四个数值一致）。 */
export function commentRectsEqual(rectA?: CommentRect | null, rectB?: CommentRect | null): boolean {
  return (
    rectA === rectB ||
    (!!rectA &&
      !!rectB &&
      rectA.x === rectB.x &&
      rectA.y === rectB.y &&
      rectA.w === rectB.w &&
      rectA.h === rectB.h)
  );
}

/** 按 manifest 与全屏状态查找画板、便签，并给出画板在画布上的外框。 */
export interface CommentBoardLookup {
  findArtboardByFile(file: string | null | undefined): Artboard | null;
  findFileByHash(hash: string): string | null;
  findNoteByHash(hash: string): CommentNote | null;
  findNoteById(noteId: string): CommentNote | null;
  /** 全屏时只有全屏画板可见。 */
  isFileVisible(file: string): boolean;
  /** 全屏画板用全屏外框，其余用 manifest 里的位置与尺寸。 */
  getArtboardFrame(artboard: Artboard): CommentRect;
}

export interface CommentBoardLookupInput {
  manifest: CommentManifest;
  fullscreenFile: string | null;
  fullscreenFrame: CommentRect | null;
}

export function createCommentBoardLookup(input: CommentBoardLookupInput): CommentBoardLookup {
  const { manifest, fullscreenFile, fullscreenFrame } = input;
  return {
    findArtboardByFile: (file) => manifest.artboards.find((artboard) => artboard.file === file) ?? null,
    findFileByHash: (hash) =>
      manifest.artboards.find((artboard) => stableAnchorHash(artboard.file) === hash)?.file ?? null,
    findNoteByHash: (hash) =>
      (manifest.annotations ?? []).find((note) => stableAnchorHash(note.id) === hash) ?? null,
    findNoteById: (noteId) => (manifest.annotations ?? []).find((note) => note.id === noteId) ?? null,
    isFileVisible: (file) => fullscreenFile == null || fullscreenFile === file,
    getArtboardFrame: (artboard) =>
      artboard.file === fullscreenFile && fullscreenFrame
        ? fullscreenFrame
        : { x: artboard.x, y: artboard.y, w: artboard.w, h: artboard.h },
  };
}

/** 核对锚点时读取的当前画布状态。 */
export interface RestoredAnchorContext {
  documentRef: { readonly current: CommentManifest };
  fullscreenFile: string | null;
  fullscreenFrame: CommentRect | null;
  handlesRef: CommentHandlesRef;
  /** 目标画板可能在另一页：请求画布先显示它；返回 false 表示无法显示。 */
  onReveal?(target: CommentRevealTarget): boolean | void;
}

/**
 * 恢复前核对锚点本身：画板、便签、页面是否还在，元素锚点是否仍能在预览里找到。
 * 输入：序列化的锚点、保存时的版本与当前版本是否相同、读取当前画布状态的函数。
 * 输出：目标仍存在为 true；锚点无法解析、目标已不存在或预览 5 秒内没有就绪为 false。
 * 画布上的定位回退不代表原目标仍存在。
 */
export async function checkRestoredCommentAnchor(
  serialized: string,
  sameVersion: boolean,
  current: () => RestoredAnchorContext,
): Promise<boolean> {
  const anchor = parseDesignCommentAnchor(serialized);
  if (!anchor) return false;
  const options = current();
  const manifest = options.documentRef.current;
  const lookup = createCommentBoardLookup({ ...options, manifest });
  const firstPage = manifest.pages?.[0]?.id ?? "";
  const matchesPage = (hash: string, page: string): boolean =>
    isCanvasPageMatch((id: string) => stableAnchorHash(id) === hash, page, firstPage);
  if (anchor.kind === "canvas") {
    return (manifest.pages ?? []).some((page) => matchesPage(anchor.pageHash, page.id)) ||
      matchesPage(anchor.pageHash, firstPage);
  }
  if (anchor.kind === "note" || anchor.kind === "notearea") return !!lookup.findNoteByHash(anchor.idHash);
  if (anchor.kind === "boards") {
    return anchor.boards.every(({ fileHash }) => {
      const board = lookup.findArtboardByFile(lookup.findFileByHash(fileHash));
      return !!board && matchesPage(anchor.pageHash, designPageId(board, manifest.pages));
    });
  }
  const file = lookup.findFileByHash(anchor.fileHash);
  if (file == null) return false;
  if (anchor.kind === "artboard") {
    // 文件由画板哈希查得，画板必然存在
    const board = lookup.findArtboardByFile(file)!;
    return !("px" in anchor) || (anchor.px <= board.w && anchor.py <= board.h);
  }
  if (anchor.path === null) return true;
  const { path, tid, fp } = anchor;
  // 版本变化后，位置选择器需要指纹确认。单个元素 ID 可以独立确认目标。
  if (!sameVersion && !fp && !/^#[\w-]+$/.test(path)) return false;
  const frameEntry = () => current().handlesRef.current.get(file);
  const ready = () => frameEntry()?.isReady() && !frameEntry()?.isBlocked();
  if (!ready()) {
    // 目标画板可能在另一页，先载入已确认的画板，再核对里面的元素。
    if (current().onReveal?.({ kind: "artboard", match: (candidate: string) => candidate === file }) === false) return false;
    const deadline = performance.now() + 5000;
    while (!ready() && performance.now() < deadline) {
      await new Promise(resolve => setTimeout(resolve, 50));
    }
  }
  const frame = ready() ? frameEntry()?.previewFrameRef.current : null;
  if (!frame) return false;
  const rects = await pickerCommentRects(createPreviewHandle(frame), [{ path, tid, fp, verify: true }]);
  return !!rects?.[0];
}

/** 解析锚点所需的当前一帧事实。 */
export interface CommentAnchorResolverContext {
  manifest: CommentManifest;
  pageKey: string;
  fullscreenFile: string | null;
  lookup: CommentBoardLookup;
  /** 便签在画布上的未旋转外框，来自宿主选项。 */
  annBox(note: CommentNote): CommentRect;
  /** 已测得的元素矩形：画板文件 -> 测量键 -> 画板内矩形（null 表示元素已不存在）。 */
  elementRects: Map<string, Map<string, CommentRect | null>>;
  /** 已测得的画板页面矩形（页面在画板内的偏移与尺寸）。 */
  pageRects: Map<string, CommentRect>;
}

export interface CommentAnchorResolver {
  /**
   * 区域锚点的画布矩形。null 表示锚点已失效；
   * undefined 表示元素矩形尚未测得，调用方应退回画板中心。
   */
  resolveAreaRect(source: ParsedDesignCommentAnchor): CommentAreaRect | null | undefined;
  /** 任意锚点的画布坐标；null 表示当前不可见或已失效。 */
  resolveAnchorPoint(source: ParsedDesignCommentAnchor): CommentPoint | null;
  /** 把画板内矩形裁到画板范围后换成画布坐标；完全在画板外则为 null。 */
  artboardRectToCanvas(file: string, rect: CommentRect): CommentRect | null;
}

export function createCommentAnchorResolver(context: CommentAnchorResolverContext): CommentAnchorResolver {
  const { manifest, pageKey, fullscreenFile, lookup, elementRects, pageRects } = context;
  const { findArtboardByFile, findFileByHash, findNoteByHash, isFileVisible, getArtboardFrame } = lookup;

  const artboardRectToCanvas = (file: string, rect: CommentRect): CommentRect | null => {
    const artboard = findArtboardByFile(file);
    if (!artboard) return null;
    const frame = getArtboardFrame(artboard);
    const left = Math.max(0, rect.x);
    const top = Math.max(0, rect.y);
    const right = Math.min(frame.w, rect.x + rect.w);
    const bottom = Math.min(frame.h, rect.y + rect.h);
    return right <= left || bottom <= top
      ? null
      : { x: frame.x + left, y: frame.y + top, w: right - left, h: bottom - top };
  };

  const resolveAreaRect = (source: ParsedDesignCommentAnchor): CommentAreaRect | null | undefined => {
    if (source.kind === "notearea") {
      const note = fullscreenFile == null ? findNoteByHash(source.idHash) : null;
      return note
        ? rotatedAnnotationBounds(note, objectCommentAreaRect(note, context.annBox(note), source.box))
        : null;
    }
    if (source.kind === "boards") {
      if (fullscreenFile != null) return null;
      const boardRects = source.boards.flatMap((board) => {
        const boardFile = findFileByHash(board.fileHash);
        const boardArtboard = boardFile == null ? null : findArtboardByFile(boardFile);
        return boardArtboard
          ? [{ x: boardArtboard.x, y: boardArtboard.y, w: boardArtboard.w, h: boardArtboard.h }]
          : [];
      });
      const boardsUnion = unionCommentRects(boardRects);
      return boardsUnion ? denormalizeCommentArea(boardsUnion, source.box) : null;
    }
    if (source.kind !== "area") return null;
    const file = findFileByHash(source.fileHash);
    const artboard = file == null ? null : findArtboardByFile(file);
    if (!artboard || file == null || !isFileVisible(file)) return null;
    if (source.path == null) return denormalizeCommentArea(getArtboardFrame(artboard), source.box);
    const elementRect = elementRects.get(file)?.get(commentScopeKey(source.path, source.tid, source.fp));
    if (elementRect !== undefined)
      return elementRect === null
        ? null
        : artboardRectToCanvas(file, denormalizeCommentArea(elementRect, source.box));
    return undefined;
  };

  const resolveAnchorPoint = (source: ParsedDesignCommentAnchor): CommentPoint | null => {
    if (source.kind === "canvas") {
      const firstPageId = manifest.pages?.[0]?.id ?? "";
      const isCurrentPage = isCanvasPageMatch(
        (pageId: string) => source.pageHash === stableAnchorHash(pageId),
        pageKey === "" ? firstPageId : pageKey,
        firstPageId,
      );
      return fullscreenFile == null && isCurrentPage ? { x: source.x, y: source.y } : null;
    }
    if (source.kind === "note") {
      if (fullscreenFile != null) return null;
      const note = findNoteByHash(source.idHash);
      if (!note) return null;
      if (source.fx != null && source.fy != null)
        return objectCommentPoint(note, context.annBox(note), { fx: source.fx, fy: source.fy });
      const noteBounds = rotatedAnnotationBounds(note, context.annBox(note));
      return { x: noteBounds.x + noteBounds.w / 2, y: noteBounds.y + 12 };
    }
    if (source.kind === "notearea") {
      const note = fullscreenFile == null ? findNoteByHash(source.idHash) : null;
      return note ? objectCommentAreaHandlePoint(note, context.annBox(note), source.box) : null;
    }
    if (source.kind === "area" || source.kind === "boards") {
      const areaRect = resolveAreaRect(source);
      if (areaRect) return commentAreaHandlePoint(areaRect, source.box.corner);
      if (areaRect === null && source.kind === "area") return null;
      // 元素矩形尚未测得，或多画板区域失效：退回到第一个可见画板的中心
      const boardHashes =
        source.kind === "area"
          ? [source.fileHash]
          : source.boards.map((board) => board.fileHash);
      for (const boardHash of boardHashes) {
        const boardFile = findFileByHash(boardHash);
        const boardArtboard = boardFile == null ? null : findArtboardByFile(boardFile);
        if (!boardArtboard || !isFileVisible(boardArtboard.file)) continue;
        const boardFrame = getArtboardFrame(boardArtboard);
        return { x: boardFrame.x + boardFrame.w / 2, y: boardFrame.y + boardFrame.h / 2 };
      }
      return null;
    }
    const file = findFileByHash(source.fileHash);
    const artboard = file == null ? null : findArtboardByFile(file);
    if (!artboard || file == null || !isFileVisible(file)) return null;
    const frame = getArtboardFrame(artboard);
    if (source.kind === "artboard" && !("px" in source))
      return { x: frame.x + source.fx * frame.w, y: frame.y + source.fy * frame.h };
    if (source.kind === "artboard") {
      const entry = pageRects.get(file);
      if (!entry && file === fullscreenFile) return { x: frame.x + frame.w / 2, y: frame.y + frame.h / 2 };
      const pixelX =
        (entry?.x ?? 0) +
        (entry ? Math.min(source.px, Math.max(0, entry.w - commentPlacementInsetPixels)) : source.px);
      const pixelY =
        (entry?.y ?? 0) +
        (entry ? Math.min(source.py, Math.max(0, entry.h - commentPlacementInsetPixels)) : source.py);
      return pixelX < 0 || pixelY < 0 || pixelX > frame.w || pixelY > frame.h
        ? null
        : { x: frame.x + pixelX, y: frame.y + pixelY };
    }
    const elementRect = elementRects.get(file)?.get(commentScopeKey(source.path, source.tid, source.fp));
    if (elementRect === undefined) return { x: frame.x + frame.w / 2, y: frame.y + frame.h / 2 };
    if (elementRect === null) return null;
    const localX = elementRect.x + source.fx * elementRect.w;
    const localY = elementRect.y + source.fy * elementRect.h;
    return localX < 0 || localY < 0 || localX > frame.w || localY > frame.h
      ? null
      : { x: frame.x + localX, y: frame.y + localY };
  };

  return { resolveAreaRect, resolveAnchorPoint, artboardRectToCanvas };
}
