/** Restored application module; prepare first, initialize in original order. */
import type { MergePolicy } from "../contracts/storage";
import type { Artboard, CanvasAnnotation, CanvasMetadata, CanvasPage } from "../contracts/canvas";
import { isDesignSystemFile, parseCanvasMetadata, PlatformFileContentBackgroundBackgroundColorOpacityValues, PlatformFileContentRectOvalLineConfig, PlatformFileContentTest, PlatformFileContentXYWValues, serializeCanvasMetadata } from "./file-content";
import { DESIGN_INDEX_MERGE_POLICY } from "./index-state";

type DataRecord = Record<string, unknown>;
interface DesignIndexPage {
  id: string;
  name?: string;
}
interface DesignIndexInput {
  v: number;
  title: string;
  boards: Record<string, unknown>;
  order: string[];
  notes: Record<string, unknown>;
  pages?: DesignIndexPage[];
  launch?: Record<string, unknown>;
  designSystems?: unknown[];
  attachments?: Record<string, unknown>;
  cover?: unknown;
  migrated?: unknown;
  deviceChrome?: unknown;
  [key: string]: unknown;
}
interface DesignIndex extends DesignIndexInput {
  boards: Record<string, DataRecord>;
  order: string[];
  notes: Record<string, DataRecord>;
  pages: DesignIndexPage[];
  launch: Record<string, unknown>;
  designSystems: unknown[];
  attachments: Record<string, unknown>;
}
interface DesignManifestInput {
  artboards: Artboard[];
  annotations?: (object & { id: string })[];
  pages?: CanvasPage[];
  launch?: object;
  cover?: unknown;
  migrated?: unknown;
  deviceChrome?: unknown;
}
interface IndexDeletionSets {
  boards: Set<string>;
  notes: Set<string>;
  pages: Set<string>;
}
const CURRENT_DESIGN_INDEX_VERSION = 3;
const INDEX_SOURCE_KEY = "source";
const INDEX_DESIGN_SYSTEM_TOKENS_KEY = "designSystemTokens";
const INDEX_LEFT_OUT_KEY = "leftOut";
const MAX_NOTE_INLINE_PATH_CHARS = 16e3;
var FILES_INDEX_MERGE_POLICY: MergePolicy;
const isPlainDesignIndexObject = (candidate?: unknown): candidate is DataRecord =>
  typeof candidate == "object" && candidate !== null && !Array.isArray(candidate);
const isPrototypeProperty = (property: string) =>
  property in Object.prototype;
const equalDesignIndexJson = (left?: unknown, right?: unknown) =>
  left === right || JSON.stringify(left) === JSON.stringify(right);
const createEmptyDesignIndex = (title: string = ""): DesignIndex =>
  normalizeDesignIndex({
    title: title,
  });
const isNonemptyIndexAnnotation = (source: DataRecord): boolean =>
  source.kind === undefined ||
  source.kind === null ||
  (typeof source.text == "string" && source.text !== "") ||
  (typeof source.kind == "string" &&
    (Object.hasOwn(
      PlatformFileContentRectOvalLineConfig,
      source.kind,
    ) ||
      PlatformFileContentTest(source.kind) ||
      source.kind === "note" ||
      source.kind === "text"));
const INDEX_ANNOTATION_PROPERTIES = [
  "x",
  "y",
  "w",
  "h",
  "x2",
  "y2",
  "headStart",
  "headEnd",
  "rotate",
  "flipX",
  "flipY",
  "color",
  "page",
  "size",
  "kind",
  "bold",
  "italic",
  "fill",
  "text",
  "src",
  "video",
  "alt",
  "maxW",
  "maxH",
  // 设计说明的关联画板（platform/design-notes.ts）
  "spec",
];
function orderedDesignMapKeys(order: readonly string[], records: Record<string, unknown>): string[] {
  let keys: Set<string> = new Set();
  for (let value of order) value in records && keys.add(value);
  for (let value of Object.keys(records).sort()) keys.add(value);
  return [...keys];
}
function normalizeDesignIndex(rawIndex?: unknown): DesignIndex {
  let indexRecord: DataRecord = isPlainDesignIndexObject(rawIndex) ? rawIndex : {},
    boards: Record<string, DataRecord> = {};
  if (isPlainDesignIndexObject(indexRecord.boards))
    for (let [artboardPath, boardEntry] of Object.entries(indexRecord.boards))
      isPlainDesignIndexObject(boardEntry) &&
        !isPrototypeProperty(artboardPath) &&
        (boards[artboardPath] = boardEntry);
  let notes: Record<string, DataRecord> = {};
  if (isPlainDesignIndexObject(indexRecord.notes))
    for (let [annotationId, noteEntry] of Object.entries(indexRecord.notes))
      isPlainDesignIndexObject(noteEntry) &&
        !isPrototypeProperty(annotationId) &&
        (notes[annotationId] = noteEntry);
  let index: DesignIndex = {
    ...indexRecord,
    v:
      typeof indexRecord.v == "number" && indexRecord.v >= CURRENT_DESIGN_INDEX_VERSION
        ? indexRecord.v
        : CURRENT_DESIGN_INDEX_VERSION,
    title: typeof indexRecord.title == "string" ? indexRecord.title : "",
    launch: isPlainDesignIndexObject(indexRecord.launch) ? indexRecord.launch : {},
    pages: Array.isArray(indexRecord.pages)
      ? indexRecord.pages.filter(
          (page: unknown): page is DesignIndexPage =>
            isPlainDesignIndexObject(page) && typeof page.id == "string",
        )
      : [],
    boards: boards,
    order: Array.isArray(indexRecord.order)
      ? indexRecord.order.filter(
          (artboardPath: unknown): artboardPath is string => typeof artboardPath == "string",
        )
      : [],
    notes: notes,
    designSystems: Array.isArray(indexRecord.designSystems)
      ? indexRecord.designSystems
      : [],
    attachments: isPlainDesignIndexObject(indexRecord.attachments)
      ? indexRecord.attachments
      : {},
  };
  typeof indexRecord.cover != "string" && delete index.cover;
  indexRecord.migrated !== true && delete index.migrated;
  return index;
}
function serializeIndexArtboard(file: string, board: DataRecord): Record<string, unknown> {
  let result: Record<string, unknown> = {
    file: file,
  };
  for (let value of PlatformFileContentXYWValues)
    if (!(board[value] === undefined || board[value] === null))
      if (value === "guides")
        try {
          result.guides =
            typeof board.guides == "string"
              ? JSON.parse(board.guides)
              : board.guides;
        } catch {}
      else result[value] = board[value];
  return result;
}
function deserializeIndexAnnotation(id: string, note: DataRecord): Record<string, unknown> {
  let { d1: pathRemainder, ...properties }: DataRecord = note;
  return {
    ...properties,
    ...(typeof note.d == "string" && typeof pathRemainder == "string"
      ? {
          d: note.d + pathRemainder,
        }
      : {}),
    id: id,
  };
}
// 运行时保证：调用方传入已归一化的设计索引，下面的 as 只用于收窄参数。
function buildDesignDocumentFromIndex(
  index: DesignIndexInput,
  files: Readonly<Record<string, string | undefined>>,
): string {
  let manifestText = JSON.stringify({
    deviceChrome: (index as DesignIndex).deviceChrome,
    artboards: orderedDesignMapKeys((index as DesignIndex).order, (index as DesignIndex).boards)
      .filter(
        (filePath: string) => !isDesignSystemFile(filePath),
      )
      .map(
        (filePath: string): Record<string, unknown> =>
          serializeIndexArtboard(filePath, (index as DesignIndex).boards[filePath]),
      ),
    annotations: Object.keys((index as DesignIndex).notes)
      .filter(
        (annotationId: string): boolean =>
          isNonemptyIndexAnnotation((index as DesignIndex).notes[annotationId]),
      )
      .map(
        (annotationId: string): Record<string, unknown> =>
          deserializeIndexAnnotation(annotationId, (index as DesignIndex).notes[annotationId]),
      ),
    ...(typeof (index as DesignIndex).launch.view == "string"
      ? {
          launch: (index as DesignIndex).launch,
        }
      : {}),
    ...((index as DesignIndex).pages.length > 0
      ? {
          pages: (index as DesignIndex).pages,
        }
      : {}),
    ...((index as DesignIndex).cover !== undefined
      ? {
          cover: (index as DesignIndex).cover,
        }
      : {}),
    ...((index as DesignIndex).migrated === true
      ? {
          migrated: true,
        }
      : {}),
  });
  return serializeCanvasMetadata(
    parseCanvasMetadata(manifestText, files),
  );
}
// 运行时保证：调用方传入已归一化的设计索引，下面的 as 只用于收窄参数。
function buildSelectedBoardsDocument(
  index: DesignIndexInput,
  files: string[],
): Artboard[] {
  if (files.length === 0) return [];
  let manifestText = JSON.stringify({
    artboards: files.map(
      (artboardPath: string): Record<string, unknown> =>
        serializeIndexArtboard(artboardPath, (index as DesignIndex).boards[artboardPath]),
    ),
    ...((index as DesignIndex).pages.length > 0
      ? {
          pages: (index as DesignIndex).pages,
        }
      : {}),
  });
  return parseCanvasMetadata(
    manifestText,
    Object.fromEntries(files.map((filePath: string): [string, string] => [filePath, ""])),
  ).artboards.filter((artboard: Artboard) => artboard.frameless !== true);
}
function updateIndexProperty(
  object: DataRecord,
  key: string,
  newValue?: unknown,
) {
  newValue === undefined
    ? key in object && delete object[key]
    : equalDesignIndexJson(object[key], newValue) || (object[key] = newValue);
}
function updateIndexArtboard(target: DataRecord, source: Artboard) {
  for (let value of PlatformFileContentXYWValues)
    updateIndexProperty(
      target,
      value,
      typeof source[value] == "object"
        ? JSON.parse(JSON.stringify(source[value]))
        : source[value],
    );
}
function updateIndexAnnotation(target: DataRecord, source: object) {
  // 断言用于按记录读取标注字段，调用方传入的都是标注对象。
  let note: DataRecord = source as DataRecord;
  for (let property of INDEX_ANNOTATION_PROPERTIES)
    updateIndexProperty(target, property, note[property]);
  let path: string | undefined = typeof note.d == "string" ? note.d : undefined;
  updateIndexProperty(
    target,
    "d",
    path === undefined
      ? undefined
      : path.slice(0, MAX_NOTE_INLINE_PATH_CHARS),
  );
  updateIndexProperty(
    target,
    "d1",
    path !== undefined && path.length > MAX_NOTE_INLINE_PATH_CHARS
      ? path.slice(MAX_NOTE_INLINE_PATH_CHARS)
      : undefined,
  );
  let noteCss: DataRecord | undefined = isPlainDesignIndexObject(note.css)
    ? note.css
    : undefined;
  if (noteCss === undefined) updateIndexProperty(target, "css", undefined);
  else {
    let targetCss: DataRecord = isPlainDesignIndexObject(target.css)
      ? target.css
      : (target.css = {});
    for (let cssProperty of PlatformFileContentBackgroundBackgroundColorOpacityValues)
      updateIndexProperty(targetCss, cssProperty, noteCss[cssProperty]);
  }
  let noteCrop: DataRecord | undefined = isPlainDesignIndexObject(note.crop)
    ? note.crop
    : undefined;
  if (noteCrop === undefined) updateIndexProperty(target, "crop", undefined);
  else {
    let targetCrop: DataRecord = isPlainDesignIndexObject(target.crop)
      ? target.crop
      : (target.crop = {});
    for (let cropProperty of ["zoom", "x", "y"])
      updateIndexProperty(targetCrop, cropProperty, noteCrop[cropProperty]);
  }
}
function parseIndexDeletionSets(manifestText?: string | undefined): IndexDeletionSets {
  let deleted: IndexDeletionSets = {
    boards: new Set(),
    notes: new Set(),
    pages: new Set(),
  };
  if (manifestText === undefined || manifestText === "") return deleted;
  try {
    let deletionManifest: DataRecord | null = JSON.parse(manifestText);
    if (Array.isArray(deletionManifest?.artboards))
      for (let artboard of deletionManifest.artboards as unknown[])
        isPlainDesignIndexObject(artboard) &&
          typeof artboard.file == "string" &&
          deleted.boards.add(artboard.file);
    if (Array.isArray(deletionManifest?.annotations))
      for (let annotation of deletionManifest.annotations as unknown[])
        isPlainDesignIndexObject(annotation) &&
          typeof annotation.id == "string" &&
          deleted.notes.add(annotation.id);
    if (Array.isArray(deletionManifest?.pages))
      for (let page of deletionManifest.pages as unknown[])
        isPlainDesignIndexObject(page) &&
          typeof page.id == "string" &&
          deleted.pages.add(page.id);
  } catch {}
  return deleted;
}
// 运行时保证：调用方传入可写的索引对象（indexState 或 cloneIndexValue 的结果），下面的 as 只用于收窄参数。
function updateDesignIndexFromDocument(
  index: unknown,
  manifest: DesignManifestInput,
  title: string | undefined,
  keepBoards = new Set<string>(),
  keepNotes = new Set<string>(),
  keepPages = new Set<string>(),
) {
  // 运行时保证：调用方传入可写的索引对象（indexState 或 cloneIndexValue 的结果）。
  (index as DesignIndex).v < CURRENT_DESIGN_INDEX_VERSION &&
    ((index as DesignIndex).v = CURRENT_DESIGN_INDEX_VERSION);
  updateIndexProperty((index as DesignIndex), "title", title);
  let launch: DataRecord =
    manifest.launch !== undefined
      ? {
          ...manifest.launch,
        }
      : {};
  for (let property of ["view", "page", "file"])
    updateIndexProperty((index as DesignIndex).launch, property, launch[property]);
  updateIndexProperty((index as DesignIndex), "cover", manifest.cover);
  updateIndexProperty((index as DesignIndex), "deviceChrome", manifest.deviceChrome);
  updateIndexProperty(
    (index as DesignIndex),
    "migrated",
    manifest.migrated === true ? true : undefined,
  );
  Array.isArray((index as DesignIndex).pages) || ((index as DesignIndex).pages = []);
  let nextPages: DesignIndexPage[] = (manifest.pages ?? []).map(
    (page: CanvasPage): DesignIndexPage => ({
      id: page.id,
      name: page.name,
    }),
  );
  for (let originalPageIndex = 0; originalPageIndex < (index as DesignIndex).pages.length; originalPageIndex++) {
    let originalPage: DesignIndexPage = (index as DesignIndex).pages[originalPageIndex];
    if (
      !keepPages.has(originalPage.id) ||
      nextPages.some((page: DesignIndexPage) => page.id === originalPage.id)
    )
      continue;
    let predecessorIndex = -1;
    for (
      let scanIndex = originalPageIndex - 1;
      scanIndex >= 0 && predecessorIndex < 0;
      scanIndex--
    )
      predecessorIndex = nextPages.findIndex(
        (page: DesignIndexPage) => page.id === (index as DesignIndex).pages[scanIndex].id,
      );
    nextPages.splice(predecessorIndex + 1, 0, {
      id: originalPage.id,
      name: originalPage.name,
    });
  }
  equalDesignIndexJson((index as DesignIndex).pages, nextPages) ||
    (index as DesignIndex).pages.splice(0, (index as DesignIndex).pages.length, ...nextPages);
  let values: Set<string> = new Set(
    manifest.artboards.map((artboard: Artboard): string => artboard.file),
  );
  for (let artboard of manifest.artboards)
    isPrototypeProperty(artboard.file) ||
      updateIndexArtboard(((index as DesignIndex).boards[artboard.file] ??= {}), artboard);
  for (let artboardPath of Object.keys((index as DesignIndex).boards))
    !values.has(artboardPath) &&
      !keepBoards.has(artboardPath) &&
      delete (index as DesignIndex).boards[artboardPath];
  let nextBoardOrder: string[] = manifest.artboards.map(
      (artboard: Artboard): string => artboard.file,
    ),
    order: string[] = (index as DesignIndex).order;
  for (let originalBoardIndex = 0; originalBoardIndex < order.length; originalBoardIndex++) {
    let originalBoard: string = order[originalBoardIndex];
    if (
      !keepBoards.has(originalBoard) ||
      nextBoardOrder.includes(originalBoard) ||
      !(originalBoard in (index as DesignIndex).boards)
    )
      continue;
    let predecessorIndex = -1;
    for (
      let scanIndex = originalBoardIndex - 1;
      scanIndex >= 0 && predecessorIndex < 0;
      scanIndex--
    )
      predecessorIndex = nextBoardOrder.indexOf(order[scanIndex]);
    nextBoardOrder.splice(predecessorIndex + 1, 0, originalBoard);
  }
  equalDesignIndexJson(order, nextBoardOrder) ||
    order.splice(0, order.length, ...nextBoardOrder);
  let annotations: (object & { id: string })[] = manifest.annotations ?? [],
    annotationIds: Set<string> = new Set(
      annotations.map((annotation: object & { id: string }): string => annotation.id),
    );
  for (let annotation of annotations)
    isPrototypeProperty(annotation.id) ||
      updateIndexAnnotation(((index as DesignIndex).notes[annotation.id] ??= {}), annotation);
  for (let annotationId of Object.keys((index as DesignIndex).notes))
    !annotationIds.has(annotationId) &&
      !keepNotes.has(annotationId) &&
      delete (index as DesignIndex).notes[annotationId];
}
function mergeDesignPages(
  base: DesignIndexPage[],
  local: DesignIndexPage[],
  remote: DesignIndexPage[],
): { pages: DesignIndexPage[]; overlap: boolean } {
  let clonePages: (pages: DesignIndexPage[]) => DesignIndexPage[] = (pages: DesignIndexPage[]): DesignIndexPage[] =>
    pages.map(
      (page: DesignIndexPage): DesignIndexPage => ({
        ...page,
      }),
    );
  if (equalDesignIndexJson(local, base))
    return {
      pages: clonePages(remote),
      overlap: false,
    };
  if (
    equalDesignIndexJson(remote, base) ||
    equalDesignIndexJson(local, remote)
  )
    return {
      pages: clonePages(local),
      overlap: false,
    };
  let basePagesById: Map<string, DesignIndexPage> = new Map(
      base.map((page: DesignIndexPage): [string, DesignIndexPage] => [page.id, page]),
    ),
    localPagesById: Map<string, DesignIndexPage> = new Map(
      local.map((page: DesignIndexPage): [string, DesignIndexPage] => [page.id, page]),
    ),
    remotePagesById: Map<string, DesignIndexPage> = new Map(
      remote.map((page: DesignIndexPage): [string, DesignIndexPage] => [page.id, page]),
    ),
    commonPageOrder: (pages: DesignIndexPage[]) => string[] = (pages: DesignIndexPage[]): string[] =>
      pages
        .filter(
          (page: DesignIndexPage) =>
            basePagesById.has(page.id) &&
            localPagesById.has(page.id) &&
            remotePagesById.has(page.id),
        )
        .map((page: DesignIndexPage): string => page.id),
    didLocalReorder = !equalDesignIndexJson(commonPageOrder(local), commonPageOrder(base)),
    didRemoteReorder = !equalDesignIndexJson(commonPageOrder(remote), commonPageOrder(base)),
    hasOverlap: boolean =
      didLocalReorder &&
      didRemoteReorder &&
      !equalDesignIndexJson(commonPageOrder(local), commonPageOrder(remote)),
    [preferredPages, secondaryPages, secondaryPagesById]: [DesignIndexPage[], DesignIndexPage[], Map<string, DesignIndexPage>] =
      didLocalReorder && !didRemoteReorder
        ? [local, remote, remotePagesById]
        : [remote, local, localPagesById],
    mergePageName: (pageId: string) => string | undefined = (pageId: string): string | undefined => {
      let basePage: DesignIndexPage | undefined = basePagesById.get(pageId),
        localPage: DesignIndexPage | undefined = localPagesById.get(pageId),
        remotePage: DesignIndexPage | undefined = remotePagesById.get(pageId);
      return localPage === undefined || remotePage === undefined
        // 上一条件已保证两者至少一个存在。
        ? ((localPage ?? remotePage) as DesignIndexPage).name
        : basePage === undefined ||
            localPage.name === remotePage.name ||
            localPage.name === basePage.name
          ? remotePage.name
          : remotePage.name === basePage.name
            ? localPage.name
            : ((hasOverlap = true), remotePage.name);
    },
    mergedPages: DesignIndexPage[] = preferredPages
      .filter(
        (page: DesignIndexPage) =>
          !(basePagesById.has(page.id) && !secondaryPagesById.has(page.id)),
      )
      .map(
        (page: DesignIndexPage): DesignIndexPage => ({
          ...page,
          name: mergePageName(page.id),
        }),
      );
  secondaryPages.forEach((page: DesignIndexPage, secondaryIndex: number) => {
    if (
      basePagesById.has(page.id) ||
      mergedPages.some((mergedPage: DesignIndexPage) => mergedPage.id === page.id)
    )
      return;
    let insertAt: number =
      (preferredPages === local ? didLocalReorder : didRemoteReorder) &&
      !secondaryPages
        .slice(secondaryIndex + 1)
        .some((laterPage: DesignIndexPage) => basePagesById.has(laterPage.id))
        ? mergedPages.length
        : 0;
    for (
      let previousIndex = secondaryIndex - 1;
      previousIndex >= 0 && insertAt < mergedPages.length;
      previousIndex--
    ) {
      let predecessorIndex: number = mergedPages.findIndex(
        (mergedPage: DesignIndexPage) => mergedPage.id === secondaryPages[previousIndex].id,
      );
      if (predecessorIndex >= 0) {
        insertAt = predecessorIndex + 1;
        break;
      }
    }
    mergedPages.splice(insertAt, 0, {
      ...page,
    });
  });
  return {
    pages: mergedPages,
    overlap: hasOverlap,
  };
}
function createDesignIndexFromFiles(
  title: string,
  manifestText: string | null | undefined,
  files: Readonly<Record<string, string | undefined>>,
): DesignIndex {
  let index: DesignIndex = createEmptyDesignIndex(title);
  updateDesignIndexFromDocument(
    index,
    parseCanvasMetadata(manifestText, files),
    title,
  );
  return index;
}
export {
  buildDesignDocumentFromIndex,
  buildSelectedBoardsDocument,
  createDesignIndexFromFiles,
  createEmptyDesignIndex,
  CURRENT_DESIGN_INDEX_VERSION,
  deserializeIndexAnnotation,
  equalDesignIndexJson,
  FILES_INDEX_MERGE_POLICY,
  INDEX_ANNOTATION_PROPERTIES,
  INDEX_DESIGN_SYSTEM_TOKENS_KEY,
  INDEX_LEFT_OUT_KEY,
  INDEX_SOURCE_KEY,
  isNonemptyIndexAnnotation,
  isPlainDesignIndexObject,
  isPrototypeProperty,
  MAX_NOTE_INLINE_PATH_CHARS,
  mergeDesignPages,
  normalizeDesignIndex,
  orderedDesignMapKeys,
  parseIndexDeletionSets,
  serializeIndexArtboard,
  updateDesignIndexFromDocument,
  updateIndexAnnotation,
  updateIndexArtboard,
  updateIndexProperty,
};
export function installPlatformDesignIndex(): () => void {
  return () => {
    FILES_INDEX_MERGE_POLICY = DESIGN_INDEX_MERGE_POLICY;
  };
}
