import type { AreaAnchor, DesignCommentAnchor } from "../contracts/comment-anchor";
import { pickerCommentAt, pickerCommentIn } from "../editor/picker/bridge";
import { rotatedAnnotationBounds } from "../platform/file-content";
import { createPreviewHandle } from "../preview/evaluation";
import { commentScopeKey, type CommentBoardLookup } from "./anchor-resolution";
import { serializeDesignCommentAnchor } from "./anchor-codec";
import {
  artboardsCoveredByCommentArea,
  commentAreaWithinArtboardContent,
  describeCommentAreaLocation,
  normalizeCommentArea,
  unionCommentRects,
  type CommentRect,
} from "./area-geometry";
import {
  commentAnchorShortLabel,
  commentArtboardAreaDetail,
  commentArtboardAreaShortLabel,
  commentArtboardElementDetail,
  commentCanvasPointDetail,
  commentObjectAreaDetail,
  commentObjectAreaShortLabel,
  commentObjectPointDetail,
  describeCommentElement,
  type CommentCoveredBoard,
  type CommentElementInfo,
} from "./labels";
import { normalizeObjectCommentArea, normalizeObjectCommentPoint, objectsCoveredByCommentArea, pointWithinCommentObject } from "./object-geometry";
import type { CommentArtboardHandle, CommentHandlesRef, CommentManifest, CommentNote, PickedCoverage, PickedElement } from "./types";
import type { CommentViewport } from "./thread-placement";

/** 评论一个位置时的锚点与展示文案。 */
export interface CommentTarget {
  anchor: DesignCommentAnchor;
  label: string;
  detail?: string;
}

/** 指针下的评论对象：便签、画板内（face 预览可用，offFace 不可用）、画板外沿，或空白画布。 */
export type CommentHit =
  | { kind: "note"; id: string; el: Element; x: number; y: number }
  | { kind: "face" | "offFace"; file: string; lx: number; ly: number }
  | { kind: "artboard"; file: string; fx: number; fy: number }
  | { kind: "canvas"; x: number; y: number };

/** 解析评论目标时读取的当前一帧画布事实。 */
export interface CommentTargetContext {
  manifest: CommentManifest;
  pageKey: string;
  fullscreenFile: string | null;
  lookup: CommentBoardLookup;
  surfaceRef: { readonly current: HTMLElement | null };
  handlesRef: CommentHandlesRef;
  viewport: CommentViewport;
  /** 便签在画布上的未旋转外框。 */
  annBox(note: CommentNote): CommentRect;
  /** 便签是否在画板之下。 */
  annUnder(note: CommentNote): boolean;
  /** 点选时顺带测得的页面矩形，交回给元素测量模块保存。 */
  setPageRect(file: string, rect: CommentRect | null | undefined): void;
}

/** 区域评论覆盖的元素标签最多记录这么多个。 */
const maxCommentAreaElementLabels = 8;

/** 画板内元素的评论描述：优先取视图条目，没有时为 null。 */
export function describeElementEntry(
  entry: CommentArtboardHandle | undefined,
  templateId: number | null | undefined,
  label: { kind?: string | null; text?: string | null } | null | undefined,
): CommentElementInfo | null {
  const viewEntry = templateId != null ? entry?.viewEntries([templateId])[0] : undefined;
  return viewEntry
    ? { path: viewEntry.path, kind: label?.kind ?? viewEntry.kind, text: label?.text ?? viewEntry.words() }
    : null;
}

/** 屏幕位置下的评论对象；评论界面自己的元素会被跳过，位置在图层外为 null。 */
export function hitTestCommentPoint(context: CommentTargetContext, clientX: number, clientY: number): CommentHit | null {
  const current = context.surfaceRef.current;
  if (!current) return null;
  const { viewport, lookup, handlesRef, fullscreenFile } = context;
  const bounds = current.getBoundingClientRect();
  const canvasX = viewport.x + (clientX - bounds.left) / viewport.scale;
  const canvasY = viewport.y + (clientY - bounds.top) / viewport.scale;
  for (const element of document.elementsFromPoint(clientX, clientY)) {
    if (element.closest('[data-mega-chrome="comments"]')) continue;
    if (!current.contains(element)) return null;
    const ancestor = element.closest("[data-mega-annotation]");
    if (ancestor)
      return { kind: "note", id: ancestor.getAttribute("data-mega-annotation") ?? "", el: ancestor, x: canvasX, y: canvasY };
    const artboardElement = element.closest("[data-mega-artboard]");
    if (artboardElement) {
      const file = artboardElement.getAttribute("data-mega-artboard") ?? "";
      const artboard = lookup.findArtboardByFile(file);
      if (!artboard) return null;
      const frame = lookup.getArtboardFrame(artboard);
      const localX = canvasX - frame.x;
      const localY = canvasY - frame.y;
      const isInsideFrame = localX >= 0 && localY >= 0 && localX <= frame.w && localY <= frame.h;
      const entry = handlesRef.current.get(file);
      return isInsideFrame
        ? { kind: entry?.isReady() && !entry.isBlocked() ? "face" : "offFace", file, lx: localX, ly: localY }
        : { kind: "artboard", file, fx: Math.min(1, Math.max(0, localX / (frame.w || 1))), fy: 0 };
    }
    if (element === current || element.parentElement === current)
      return fullscreenFile == null ? { kind: "canvas", x: canvasX, y: canvasY } : null;
  }
  return null;
}

/** 在画板预览里按画板内坐标取元素；预览不存在或取不到时为 null。 */
export async function pickElementAt(
  context: CommentTargetContext,
  file: string,
  localX: number,
  localY: number,
  timeoutMs?: number,
): Promise<PickedElement | null> {
  const entry = context.handlesRef.current.get(file);
  const handle = entry ? createPreviewHandle(entry.previewFrameRef.current) : null;
  return handle ? pickerCommentAt(handle, localX, localY, timeoutMs) : null;
}

/**
 * 点击位置对应的评论目标：便签、画板、画板内元素或空白画布。
 * 输入：屏幕位置与取元素的超时（默认 3 秒）。输出：锚点与标签；位置在图层外、画板已不存在或锚点无法序列化时退回画板点，
 * 完全无目标时为 null。点选到页面矩形时会顺带交给 setPageRect。
 */
export async function resolveCommentClickTarget(
  context: CommentTargetContext,
  clientX: number,
  clientY: number,
  timeoutMs: number = 3e3,
): Promise<CommentTarget | null> {
  const { manifest, pageKey, lookup, handlesRef } = context;
  const hit = hitTestCommentPoint(context, clientX, clientY);
  if (!hit) return null;
  if (hit.kind === "canvas")
    return {
      anchor: { kind: "canvas", page: pageKey, x: hit.x, y: hit.y },
      label: commentAnchorShortLabel({ kind: "canvas", pages: manifest.pages, pageKey }),
      detail: commentCanvasPointDetail(hit.x, hit.y),
    };
  if (hit.kind === "note") {
    const note = lookup.findNoteById(hit.id);
    const noteInfo = note ?? { text: "" };
    const notePoint = note ? normalizeObjectCommentPoint(note, context.annBox(note), hit) : undefined;
    return {
      anchor: { kind: "note", id: hit.id, ...notePoint },
      label: commentAnchorShortLabel({ kind: "note", note: noteInfo }),
      detail: commentObjectPointDetail(noteInfo, notePoint),
    };
  }
  const artboard = lookup.findArtboardByFile(hit.file);
  if (!artboard) return null;
  const artboardLabel = commentAnchorShortLabel({ kind: "artboard", board: artboard });
  if (hit.kind === "artboard")
    return { anchor: hit, label: artboardLabel, detail: commentArtboardElementDetail(artboard) };
  const frame = lookup.getArtboardFrame(artboard);
  const artboardPointTarget = (pageRect: { x: number; y: number } | null): CommentTarget => ({
    anchor: pageRect
      ? { kind: "artboard", file: hit.file, px: hit.lx - pageRect.x, py: hit.ly - pageRect.y }
      : {
          kind: "artboard",
          file: hit.file,
          fx: Math.min(1, Math.max(0, hit.lx / (frame.w || 1))),
          fy: Math.min(1, Math.max(0, hit.ly / (frame.h || 1))),
        },
    label: artboardLabel,
    detail: commentArtboardElementDetail(artboard),
  });
  if (hit.kind === "offFace")
    return artboardPointTarget(handlesRef.current.get(hit.file)?.previewFrameRef.current ? null : { x: 0, y: 0 });
  const picked = await pickElementAt(context, hit.file, hit.lx, hit.ly, timeoutMs);
  picked?.page && context.setPageRect(hit.file, picked.page);
  if (!picked || picked.path == null) return artboardPointTarget(picked?.page ?? null);
  const anchor: DesignCommentAnchor = {
    kind: "el",
    file: hit.file,
    path: picked.path,
    tid: picked.tid,
    fp: picked.fp,
    fx: picked.fx,
    fy: picked.fy,
  };
  if (!serializeDesignCommentAnchor(anchor)) return artboardPointTarget(picked.page ?? null);
  const entry = handlesRef.current.get(hit.file);
  const elementLabel = describeCommentElement(entry, picked);
  return {
    anchor,
    label: commentAnchorShortLabel({ kind: "el", board: artboard, el: elementLabel }),
    detail: commentArtboardElementDetail(artboard, describeElementEntry(entry, picked.tid, elementLabel)),
  };
}

/** 区域覆盖的元素：逐个取视图条目并限制个数，total 是预览报告的元素总数。 */
function describeCoveredElements(
  context: CommentTargetContext,
  covered: { board: { file: string } },
  picked: PickedCoverage | null,
): Pick<CommentCoveredBoard, "els" | "total"> {
  if (!picked) return {};
  const entry = context.handlesRef.current.get(covered.board.file);
  const items: CommentElementInfo[] = [];
  for (const coveredElement of picked.covered) {
    const viewEntry = entry?.viewEntries([coveredElement.tid])[0];
    viewEntry &&
      viewEntry.path.startsWith(String(coveredElement.tid) + ":") &&
      items.push({ path: viewEntry.path, kind: viewEntry.kind, text: viewEntry.words() });
  }
  return {
    els: items.slice(0, maxCommentAreaElementLabels),
    total: Math.max(items.length, picked.total - (picked.covered.length - items.length)),
  };
}

/**
 * 画布上一块区域对应的评论目标，优先级：便签或标注 > 画板（含画板内最小包住的元素）> 空白画布。
 * 输入：画布坐标的区域、拖动的角（0–3）、没有覆盖任何画板时的回调、取元素超时（默认 3 秒）。
 * 输出：锚点与标签；全屏下没有覆盖画板时为 null。覆盖 2 块以上画板时给出多画板锚点（最多 7 块）。
 */
export async function resolveCommentAreaTarget(
  context: CommentTargetContext,
  area: CommentRect,
  corner?: number | null,
  onNoBoards?: () => void,
  pickTimeoutMs: number = 3e3,
): Promise<CommentTarget | null> {
  const { manifest, pageKey, fullscreenFile, lookup, handlesRef } = context;
  const artboardFrames = manifest.artboards
    .filter((board) => lookup.isFileVisible(board.file))
    .map((board) => ({ board, frame: lookup.getArtboardFrame(board) }));
  const coveredBoards = artboardsCoveredByCommentArea(area, artboardFrames, 7);
  const hasCoveredBoards = coveredBoards.length > 0;
  const isAnnotationUnder = (annotation: CommentNote): boolean => context.annUnder(annotation);
  const annotations = fullscreenFile != null ? [] : (manifest.annotations ?? []);
  const candidateObjects = [...annotations.filter(isAnnotationUnder), ...annotations.filter((annotation) => !isAnnotationUnder(annotation))]
    .filter((source) => source.kind !== "line" && source.kind !== "arrow" && !(hasCoveredBoards && isAnnotationUnder(source)))
    .map((source) => ({
      object: source,
      bounds: rotatedAnnotationBounds(source, context.annBox(source)) as CommentRect,
      solid: source.kind !== "pen",
      hides: source.kind === "image" || source.kind === undefined,
      on: (point: { x: number; y: number }) => pointWithinCommentObject(source, context.annBox(source), point),
    }));
  for (const commentObject of objectsCoveredByCommentArea(area, candidateObjects, hasCoveredBoards)) {
    const objectBox = normalizeObjectCommentArea(commentObject, context.annBox(commentObject), area, corner);
    const objectArea = normalizeCommentArea(
      area,
      rotatedAnnotationBounds(commentObject, context.annBox(commentObject)),
    );
    if (objectBox)
      return {
        anchor: { kind: "notearea", id: commentObject.id, box: objectBox },
        label: commentObjectAreaShortLabel(commentObject, objectArea),
        detail: commentObjectAreaDetail(commentObject, objectBox),
      };
  }
  if (coveredBoards.length === 0) {
    onNoBoards?.();
    if (fullscreenFile != null) return null;
    const centerX = area.x + area.w / 2;
    const centerY = area.y + area.h / 2;
    return {
      anchor: { kind: "canvas", page: pageKey, x: centerX, y: centerY },
      label: commentAnchorShortLabel({ kind: "canvas", pages: manifest.pages, pageKey }),
      detail: commentCanvasPointDetail(centerX, centerY),
    };
  }
  const pickEnclosing = async (covered: (typeof coveredBoards)[number]): Promise<PickedCoverage | null> => {
    const entry = handlesRef.current.get(covered.board.file);
    const handle = entry?.isReady() && !entry.isBlocked() ? createPreviewHandle(entry.previewFrameRef.current) : null;
    if (!handle) return null;
    const left = covered.inter.x - covered.frame.x;
    const top = covered.inter.y - covered.frame.y;
    return pickerCommentIn(handle, left, top, left + covered.inter.w, top + covered.inter.h, pickTimeoutMs);
  };
  const withCorner = <T extends object>(box: T): T & { corner?: number } => ({
    ...box,
    ...(corner != null ? { corner } : {}),
  });
  if (coveredBoards.length === 1) {
    const covered = coveredBoards[0];
    const picked = covered.cov >= 0.85 ? null : await pickEnclosing(covered);
    const enclosing = picked?.enclosing;
    let anchor: AreaAnchor = {
      kind: "area",
      file: covered.board.file,
      path: null,
      tid: null,
      box: withCorner(covered.b),
    };
    if (enclosing && enclosing.path != null) {
      const contentBox = commentAreaWithinArtboardContent(covered, enclosing.rect);
      const enclosingAnchor: AreaAnchor | null = contentBox && {
        kind: "area",
        file: covered.board.file,
        path: enclosing.path,
        tid: enclosing.tid,
        fp: enclosing.fp,
        box: withCorner(contentBox),
      };
      enclosingAnchor && serializeDesignCommentAnchor(enclosingAnchor) && (anchor = enclosingAnchor);
    }
    const boardSummary: CommentCoveredBoard = {
      board: covered.board,
      cov: covered.cov,
      part: describeCommentAreaLocation(covered.b, covered.cov),
      ...describeCoveredElements(context, covered, picked),
    };
    return {
      anchor,
      label: commentArtboardAreaShortLabel([boardSummary]),
      detail: commentArtboardAreaDetail([boardSummary]),
    };
  }
  const pickedList = await Promise.all(coveredBoards.map((board) => (board.cov < 0.85 ? pickEnclosing(board) : Promise.resolve(null))));
  const boardSummaries: CommentCoveredBoard[] = coveredBoards.map((covered, index) => ({
    board: covered.board,
    cov: covered.cov,
    part: describeCommentAreaLocation(covered.b, covered.cov),
    ...describeCoveredElements(context, covered, pickedList[index] ?? null),
  }));
  const framesUnion = unionCommentRects(coveredBoards.map((covered) => covered.frame))!;
  return {
    anchor: {
      kind: "boards",
      page: pageKey,
      boards: coveredBoards.map((covered) => ({ file: covered.board.file, cov: covered.cov })),
      box: withCorner(normalizeCommentArea(area, framesUnion)),
    },
    label: commentArtboardAreaShortLabel(boardSummaries),
    detail: commentArtboardAreaDetail(boardSummaries),
  };
}
