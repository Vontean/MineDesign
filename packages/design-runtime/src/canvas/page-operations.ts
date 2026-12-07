import { uiMessage } from "@minedesign/contracts/ui-messages";
import { createPageId, designPageId, defaultDesignPageLimit as newPageLimit } from "../platform/file-content";
import {
  defaultCanvasPage,
  type ArtboardDeleteStep,
  type CanvasArtboard,
  type CanvasHistoryStep,
  type CanvasManifest,
  type DesignPage,
} from "./manifest-history";

/** 页面操作只读取画板文件名、页面与批注 id；带几何的画板清单同样满足。 */
export interface CanvasPageManifest {
  artboards: readonly { file: string }[];
  pages?: readonly DesignPage[];
  annotations?: readonly { id: string }[];
}

/** 删除一页前对它所含对象的快照。 */
export interface PageDeleteSnapshot {
  spec: DesignPage;
  index: number;
  /** 页内画板的文件名 */
  files: Set<string>;
  /** 页内批注的 id */
  notes: Set<string>;
}

/** 删除页面前的确认框内容。 */
export interface PageDeleteConfirmation {
  readonly title: string;
  readonly message: string;
  readonly confirmLabel: string;
  readonly danger: true;
}

/**
 * 删除一页前，记下这一页的规格、位置与页内画板、批注。
 * 页面不存在或只剩这一页时返回 null（最后一页不能删）。
 */
export function canvasPageDeleteSnapshot(manifest: CanvasPageManifest, pageId: string): PageDeleteSnapshot | null {
  const pages = manifest.pages ?? [];
  const pageIndex = pages.findIndex((page) => page.id === pageId);
  if (pageIndex < 0 || pages.length < 2) return null;
  const belongsToPage = (canvasObject: unknown): boolean => designPageId(canvasObject, pages) === pageId;
  return {
    spec: pages[pageIndex],
    index: pageIndex,
    files: new Set(manifest.artboards.filter(belongsToPage).map((artboard) => artboard.file)),
    notes: new Set((manifest.annotations ?? []).filter(belongsToPage).map((note) => note.id)),
  };
}

/**
 * 页面里还没被这次删除带走的对象（等待确认期间新出现的）。
 * 页面不存在或只剩这一页时两项都为空。
 */
export function remainingCanvasPageObjects<Board extends { file: string }>(
  manifest: Omit<CanvasPageManifest, "artboards"> & { artboards: readonly Board[] },
  pageId: string,
  deletedFiles: Set<string>,
  deletedNotes: Set<string>,
): { artboards: Board[]; notes: string[] } {
  const snapshot = canvasPageDeleteSnapshot(manifest, pageId);
  return snapshot
    ? {
        artboards: manifest.artboards.filter((artboard) => snapshot.files.has(artboard.file) && !deletedFiles.has(artboard.file)),
        notes: [...snapshot.notes].filter((noteId) => !deletedNotes.has(noteId)),
      }
    : { artboards: [], notes: [] };
}

/** 删除页面后应切到的页：优先前一页，其次后一页；页面不在列表里时返回 undefined。 */
export function neighboringCanvasPageId(pages: DesignPage[], pageId: string): string | undefined {
  const pageIndex = pages.findIndex((page) => page.id === pageId);
  return pageIndex < 0 ? undefined : (pages[pageIndex - 1] ?? pages[pageIndex + 1])?.id;
}

/** 把被删除的页面规格按原位置放回列表；已经在列表里则保持不变。 */
export function restoreCanvasPageSpec(pages: DesignPage[] | undefined, snapshot: { spec: DesignPage; index: number }): DesignPage[] {
  const items = [...(pages ?? [])];
  if (!items.some((page) => page.id === snapshot.spec.id)) items.splice(Math.min(snapshot.index, items.length), 0, snapshot.spec);
  return items;
}

/**
 * 页面 id 被占用而需要换新 id 恢复时，就地把删除步骤里的页面、画板、批注与启动视图改指新页面；
 * 步骤不带页面时什么都不做。
 */
export function retargetCanvasPageHistory(step: ArtboardDeleteStep, pageId: string): void {
  if (step.page === undefined) return;
  if (step.launch?.view === "canvas" && step.launch.page === step.page.spec.id) step.launch = { view: "canvas", page: pageId };
  step.page = { ...step.page, spec: { ...step.page.spec, id: pageId } };
  for (const entry of step.entries) entry.spec = { ...entry.spec, page: pageId };
  for (const annotation of step.anns ?? []) annotation.spec = { ...annotation.spec, page: pageId };
}

/** 给第一页里没有显式标页面的对象补上第一页的 id，其余原样返回。 */
export function assignImplicitFirstCanvasPage<T extends object>(objects: T[], pages: DesignPage[] | undefined): T[] {
  const firstPageId = pages?.[0]?.id;
  return objects.map((canvasObject) =>
    firstPageId !== undefined && (canvasObject as { page?: unknown }).page !== firstPageId && designPageId(canvasObject, pages) === firstPageId
      ? ({ ...canvasObject, page: firstPageId } as T)
      : canvasObject,
  );
}

function nextCanvasPageName(pages: DesignPage[]): string {
  const prefix = uiMessage("canvas.pageOperations.page");
  let pageNumber = pages.length + 1;
  while (pages.some((page) => page.name === prefix + String(pageNumber))) pageNumber += 1;
  return prefix + String(pageNumber);
}

/**
 * 生成要保存的页面列表及对应的撤销步骤。
 * 新页面沿用默认第一页；已到页数上限时返回 { ok: false, limit }。
 */
export function planCanvasPageAddition(manifest: CanvasManifest, randomizeId: boolean):
  | { ok: false; limit: number }
  | { ok: true; manifest: CanvasManifest; history: Extract<CanvasHistoryStep, { kind: "page-add" }> } {
  const existingPages = manifest.pages;
  const hadPages = existingPages !== undefined && existingPages.length > 0;
  const pages = hadPages ? [...existingPages] : [defaultCanvasPage];
  if (pages.length >= newPageLimit) return { ok: false, limit: newPageLimit };
  const page = {
    id: createPageId(pages, randomizeId),
    name: nextCanvasPageName(pages),
  };
  return {
    ok: true,
    manifest: { ...manifest, pages: [...pages, page] },
    history: { kind: "page-add", page, ...(hadPages ? {} : { first: pages[0] }) },
  };
}

const pluralCount = (count: number, singular: string, plural: string): string =>
  count === 1 ? singular : String(count) + " " + plural;
const otherWord = (hasPrecedingObjects: boolean): string => (hasPrecedingObjects ? uiMessage("canvas.pageOperations.other") : "");

/**
 * 删除页面的确认框内容，说明页内的画板与批注会一并删除，以及撤销快捷键。
 * 标题与按钮文字在读取时才取当前语言。
 */
export function canvasPageDeleteConfirmation(
  pageName: string,
  artboardCount: number,
  noteCount: number,
  undoShortcut: string,
): PageDeleteConfirmation {
  const objectPhrases = [
    artboardCount > 0 ? pluralCount(artboardCount, "artboard", "artboards") : "",
    noteCount > 0
      ? pluralCount(
          noteCount,
          uiMessage("canvas.pageOperations.one") + otherWord(artboardCount > 0) + "object",
          otherWord(artboardCount > 0) + "objects",
        )
      : "",
  ].filter((phrase) => phrase !== "");
  return {
    get title() { return uiMessage("canvas.pageOperations.confirmDeletePage", { pageName }); },
    message:
      uiMessage("canvas.pageOperations.its") +
      objectPhrases.join(" and ") +
      " will be deleted too. Undo (" +
      undoShortcut +
      ") brings " +
      (artboardCount + noteCount === 1 ? "it" : "them") +
      " back until the editor reloads.",
    get confirmLabel() { return uiMessage("canvas.pageOperations.deletePage"); },
    danger: true,
  };
}
