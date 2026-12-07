import type { DataRecord } from "../contracts/storage";
/** Restored application module; prepare first, initialize in original order. */
import { DesignSystemsKey } from "../design-system/type-declarations";
import { createDesignIndexFromFiles, INDEX_DESIGN_SYSTEM_TOKENS_KEY, INDEX_LEFT_OUT_KEY, INDEX_SOURCE_KEY, isPrototypeProperty, MAX_NOTE_INLINE_PATH_CHARS, normalizeDesignIndex, orderedDesignMapKeys } from "./design-index";
import { BoardsValue, canvasMetadataFile, DesignValue, encodeStorePathSegment, FilesValue, isArtboardFile, isProjectTextFilePath, isSafeProjectPath, isSupportedProjectAsset, isTypeDeclarationPath, NotesValue, parseCanvasMetadata, parseDesignSource, designMetadataPath as designMetadataPath, designSourceDocumentPath as designSourceDocumentPath, PlatformFileContentXYWValues, serializeCanvasMetadata } from "./file-content";
import { canSaveDesignFile, encodeDesignPortFile } from "./files-design-document";
import { isBlobAssetUrl } from "./image-upload";
import { cloneIndexValue, equalIndexValue } from "./index-merge";
import { stringifyCanonicalIndex } from "./index-state";
import { isReservedProjectPath, projectMetadataPaths, projectPathPrefix, toProjectContentPath } from "./project-paths";
import { PlatformSha256Encode, sha256Fallback } from "./sha256";
import { hashCanonicalIndex, parsePublishedIndexMetadata, readPortVersion, type PublishedIndexMetadata } from "./snapshot-database";
import type { PortFileEntry } from "./design-files-port";

/** 数据库里的一条记录：路径与整篇数据。 */
export interface DatabaseEntry {
  path: string;
  data: DataRecord;
}
/** 转换后的设计索引；字段与运行时索引同形，读取时可能缺省。 */
export interface DatabaseDesignIndex {
  v: number;
  title: string;
  boards: Record<string, DataRecord | undefined>;
  order: string[];
  notes: Record<string, DataRecord | undefined>;
  pages?: unknown;
  launch?: unknown;
  cover?: unknown;
  migrated?: unknown;
  designSystems?: unknown[];
  attachments?: Record<string, unknown>;
  [key: string]: unknown;
}
/** 编解码器的入口参数：按 URL 读取上传内容，并可指定默认标题。 */
export interface DesignDatabaseCodecOptions {
  readBlob(url: string): Promise<string>;
  defaultTitle?: string;
}
/** 一次文件状态读取；折叠远端改动时用来判断可否覆盖。 */
export type DatabaseFileReadState =
  | { state: "absent" }
  | { state: "unreadable" }
  | { state: "text"; text: string };
/** 折叠数据库改动时需要的上下文。 */
export interface DatabaseFoldOptions {
  index: DatabaseDesignIndex;
  snapshot: Map<string, DatabaseEntry>;
  changed: DatabaseEntry[];
  removed: string[];
  recorded: Map<string, Record<string, string | undefined>>;
  readFileState(path: string): Promise<DatabaseFileReadState>;
}
/** 数据库转换成文件树的结果。 */
export interface DatabaseTree {
  files: Map<string, PortFileEntry>;
  index: DatabaseDesignIndex;
  sources: Map<string, string[]>;
  indexSources: string[];
}
/** 折叠结果：改动过的文件、索引、来源，以及未能折叠的路径。 */
export interface DatabaseFoldTree {
  files: Map<string, PortFileEntry | null>;
  index: DatabaseDesignIndex;
  sources: Map<string, string[]>;
  indexSources?: string[];
  unfolded?: string[];
}
/** 数据库编解码器。 */
export interface DesignDatabaseCodec {
  toTree(databaseEntries: Map<string, DatabaseEntry>): Promise<DatabaseTree>;
  serializeIndex(index: unknown): string;
  fold(foldOptions: DatabaseFoldOptions): Promise<DatabaseFoldTree>;
}

var DESIGN_SYSTEM_DOCUMENT_PATH: string;
var DESIGN_CONVERSION_LOCK_PATH: string;
const optionalString = (candidate?: unknown): string | undefined =>
  typeof candidate == "string" ? candidate : undefined;
const documentPathBasename = (documentPath: string): string =>
  documentPath.slice(documentPath.indexOf("/") + 1);
const isDirectCollectionDocument = (documentPath: string, collectionPath: string): boolean =>
  documentPath.startsWith(collectionPath + "/") && documentPath.indexOf("/", collectionPath.length + 1) < 0;
const isReservedConversionFile = (filePath?: unknown): boolean =>
  typeof filePath == "string" &&
  filePath !== canvasMetadataFile &&
  isReservedProjectPath(
    "design",
    projectPathPrefix + filePath,
  );
const serializeConvertedArtboard = (
  filePath: string,
  boardData?: DataRecord,
): DataRecord => {
  let state: DataRecord = {
    file: filePath,
  };
  for (let value of PlatformFileContentXYWValues)
    // 运行时保证：画板顺序只保留 boards 里存在的路径，取到的数据一定存在。
    boardData![value] !== undefined &&
      boardData![value] !== null &&
      (state[value] = boardData![value]);
  return state;
};
const readDatabaseBoardOrder = (metadata: DataRecord | undefined, hasBoard: (artboardPath: string) => boolean): string[] => {
  let items: string[] = [];
  if (Array.isArray(metadata?.boardOrder))
    // 运行时保证：Array.isArray 已确认 boardOrder 是数组。
    for (let value of metadata.boardOrder as unknown[])
      typeof value == "string" &&
        hasBoard(value) &&
        !items.includes(value) &&
        items.push(value);
  return items;
};
async function readDatabaseArtboardHtml(
  record: DataRecord | undefined,
  store: DesignDatabaseCodecOptions,
): Promise<string | undefined> {
  // 运行时保证：调用方只在确认画板记录存在后读取。
  let htmlRef = optionalString(record!.htmlRef);
  if (htmlRef === undefined) return optionalString(record!.html);
  if (!isBlobAssetUrl(htmlRef)) return;
  let value: { html?: unknown } = JSON.parse(await store.readBlob(htmlRef));
  if (typeof value?.html != "string")
    throw new Error("the upload an artboard points at is not an artboard");
  return value.html;
}
function databaseArtboardFilePath(record: DatabaseEntry): string | undefined {
  let filePath: unknown = record.data.path;
  return isSafeProjectPath(filePath) &&
    isArtboardFile(filePath) &&
    documentPathBasename(record.path) ===
      encodeStorePathSegment(filePath)
    ? filePath
    : undefined;
}
async function readDatabaseFileEntry(
  record: DatabaseEntry,
  store: DesignDatabaseCodecOptions,
): Promise<{ path: string; data: string } | undefined> {
  let data: DataRecord = record.data,
    // 运行时保证：文件记录的 data.path 是字符串，后续仍用 isSafeProjectPath 校验。
    path: string = data.path as string,
    inlineData = optionalString(data.data),
    dataRef = optionalString(data.dataRef);
  if (
    inlineData === undefined &&
    data.kind === "text" &&
    dataRef !== undefined &&
    isBlobAssetUrl(dataRef) &&
    ((isProjectTextFilePath(path) &&
      /\.(css|m?js)$/i.test(path)) ||
      isTypeDeclarationPath(path)) &&
    documentPathBasename(record.path) ===
      encodeStorePathSegment(path)
  )
    return {
      path: path,
      data: await store.readBlob(dataRef),
    };
  if (
    !(
      !isSafeProjectPath(path) ||
      isArtboardFile(path) ||
      path === canvasMetadataFile ||
      isReservedConversionFile(path) ||
      !isSupportedProjectAsset(path) ||
      documentPathBasename(record.path) !==
        encodeStorePathSegment(path) ||
      inlineData === undefined
    )
  )
    return {
      path: path,
      data: inlineData,
    };
}
function readDatabaseAnnotation(record?: DatabaseEntry): DataRecord | undefined {
  // 运行时保证：调用方只在确认记录存在后传入。
  let data: DataRecord = record!.data;
  if (
    typeof data.x != "number" ||
    typeof data.y != "number" ||
    isPrototypeProperty(documentPathBasename(record!.path))
  )
    return;
  let hasNumericFields = (firstField: string, secondField: string): boolean =>
    typeof data[firstField] == "number" && typeof data[secondField] == "number";
  return (
    data.kind === "rect" || data.kind === "oval"
      ? hasNumericFields("w", "h")
      : data.kind === "line" || data.kind === "arrow"
        ? hasNumericFields("x2", "y2")
        : data.kind === "pen"
          ? hasNumericFields("w", "h") && typeof data.d == "string"
          : data.kind === "image"
            ? hasNumericFields("w", "h") && typeof data.src == "string"
            : typeof data.text == "string"
  )
    ? {
        ...data,
        id: documentPathBasename(record!.path),
      }
    : undefined;
}
function buildConvertedDesignIndex(
  metadata: DataRecord | undefined,
  boards: Map<string, DataRecord>,
  order: string[],
  annotations: DataRecord[],
  title: Record<string, string | undefined>,
): string {
  let manifestText = JSON.stringify({
    artboards: order.map(
      (artboardPath: string): DataRecord =>
        serializeConvertedArtboard(artboardPath, boards.get(artboardPath)),
    ),
    annotations: annotations,
    ...(metadata?.launch !== undefined
      ? {
          launch: metadata.launch,
        }
      : {}),
    ...(metadata?.pages !== undefined
      ? {
          pages: metadata.pages,
        }
      : {}),
    ...(metadata?.cover !== undefined
      ? {
          cover: metadata.cover,
        }
      : {}),
    ...(metadata?.migrated === true
      ? {
          migrated: true,
        }
      : {}),
  });
  return serializeCanvasMetadata(
    parseCanvasMetadata(manifestText, title),
  );
}
function copyDesignSourceMetadata(
  index: DatabaseDesignIndex,
  records: Map<string, DatabaseEntry>,
): void {
  let sourceMetadata = parseDesignSource(
    records.get(designSourceDocumentPath)?.data,
  );
  sourceMetadata !== undefined &&
    (index[INDEX_SOURCE_KEY] = cloneIndexValue(
      sourceMetadata,
    ));
  let designSystemTokens: unknown = records.get(DESIGN_SYSTEM_DOCUMENT_PATH)?.data;
  designSystemTokens !== undefined &&
    (index[INDEX_DESIGN_SYSTEM_TOKENS_KEY] = cloneIndexValue(designSystemTokens));
}
function annotationMatchesDatabase(
  annotation: DataRecord | undefined,
  record?: DatabaseEntry,
): boolean {
  let decoded = readDatabaseAnnotation(record);
  return annotation === undefined || decoded === undefined
    ? false
    : Object.entries(encodeDatabaseAnnotation(decoded)).every(
        ([property, propertyValue]) =>
          Object.hasOwn(annotation, property) &&
          equalIndexValue(annotation[property], propertyValue),
      );
}
function sourceMetadataMatchesDatabase(
  index: DatabaseDesignIndex,
  record: DatabaseEntry,
): boolean {
  let metadata: unknown =
    index[
      record.path === designSourceDocumentPath
        ? INDEX_SOURCE_KEY
        : INDEX_DESIGN_SYSTEM_TOKENS_KEY
    ];
  return (
    metadata !== undefined &&
    equalIndexValue(metadata, record.data)
  );
}
function createDesignDatabaseCodec(codecOptions: DesignDatabaseCodecOptions): DesignDatabaseCodec {
  async function composeDatabaseSnapshot(databaseEntries: Map<string, DatabaseEntry>): Promise<DatabaseTree> {
    let designMetadata: DataRecord | undefined = databaseEntries.get(
        designMetadataPath,
      )?.data,
      boardDataByPath: Map<string, DataRecord> = new Map(),
      contentByPath: Record<string, string> = {},
      sourcesByPath: Map<string, string[]> = new Map(),
      annotations: DataRecord[] = [],
      annotationEntryPaths: string[] = [];
    for (let entry of databaseEntries.values())
      if (isDirectCollectionDocument(entry.path, BoardsValue)) {
        let artboardPath = databaseArtboardFilePath(entry);
        artboardPath !== undefined && boardDataByPath.set(artboardPath, entry.data);
      } else if (
        isDirectCollectionDocument(entry.path, NotesValue)
      ) {
        let annotation = readDatabaseAnnotation(entry);
        annotation !== undefined &&
          (annotations.push(annotation), annotationEntryPaths.push(entry.path));
      }
    let databaseBoardOrder: string[] = readDatabaseBoardOrder(
      designMetadata,
      (artboardPath: string): boolean => boardDataByPath.has(artboardPath),
    );
    for (let artboardPath of databaseBoardOrder) {
      let artboardHtml = await readDatabaseArtboardHtml(
        boardDataByPath.get(artboardPath),
        codecOptions,
      );
      artboardHtml !== undefined &&
        ((contentByPath[artboardPath] = artboardHtml),
        sourcesByPath.set(toProjectContentPath(artboardPath), [
          BoardsValue +
            "/" +
            encodeStorePathSegment(artboardPath),
        ]));
    }
    let availableBoardOrder: string[] = databaseBoardOrder.filter(
      (artboardPath: string) => contentByPath[artboardPath] !== undefined,
    );
    for (let entry of databaseEntries.values()) {
      if (!isDirectCollectionDocument(entry.path, FilesValue))
        continue;
      let file = await readDatabaseFileEntry(entry, codecOptions);
      file === undefined ||
        contentByPath[file.path] !== undefined ||
        ((contentByPath[file.path] = file.data),
        sourcesByPath.set(toProjectContentPath(file.path), [
          entry.path,
        ]));
    }
    let title: string = optionalString(designMetadata?.title) ?? "",
      // 运行时保证：createDesignIndexFromFiles 返回的就结构化的设计索引。
      convertedIndex: DatabaseDesignIndex = createDesignIndexFromFiles(
        title,
        buildConvertedDesignIndex(designMetadata, boardDataByPath, availableBoardOrder, annotations, contentByPath),
        contentByPath,
      );
    copyDesignSourceMetadata(convertedIndex, databaseEntries);
    sourcesByPath.set(projectMetadataPaths.design, [
      designMetadataPath,
      ...availableBoardOrder.map(
        (artboardPath: string) =>
          BoardsValue +
          "/" +
          encodeStorePathSegment(artboardPath),
      ),
      ...annotationEntryPaths,
      ...(databaseEntries.has(designSourceDocumentPath)
        ? [designSourceDocumentPath]
        : []),
      ...(databaseEntries.has(DESIGN_SYSTEM_DOCUMENT_PATH)
        ? [DESIGN_SYSTEM_DOCUMENT_PATH]
        : []),
    ]);
    let filesByPath: Map<string, PortFileEntry> = new Map(),
      omittedFiles: unknown[] = [
        ...Object.keys(contentByPath).filter(
          (filePath) =>
            !canSaveDesignFile(filePath),
        ),
        ...[...databaseEntries.values()]
          .filter(
            (entry: DatabaseEntry): boolean =>
              isDirectCollectionDocument(entry.path, FilesValue) &&
              isReservedConversionFile(entry.data.path),
          )
          .map((entry: DatabaseEntry): unknown => entry.data.path),
      ].sort();
    omittedFiles.length > 0 && (convertedIndex[INDEX_LEFT_OUT_KEY] = omittedFiles);
    for (let [relativePath, fileContent] of Object.entries(contentByPath))
      canSaveDesignFile(relativePath) &&
        filesByPath.set(
          toProjectContentPath(relativePath),
          encodeDesignPortFile(relativePath, fileContent),
        );
    let indexSources: string[] = [
      ...annotationEntryPaths.filter(
        (annotationEntryPath: string): boolean =>
          Object.hasOwn(convertedIndex.notes, documentPathBasename(annotationEntryPath)) &&
          annotationMatchesDatabase(
            convertedIndex.notes[documentPathBasename(annotationEntryPath)],
            databaseEntries.get(annotationEntryPath),
          ),
      ),
      ...[
        designSourceDocumentPath,
        DESIGN_SYSTEM_DOCUMENT_PATH,
      ].filter(
        // 运行时保证：has(metadataPath) 已确认记录存在。
        (metadataPath: string): boolean =>
          databaseEntries.has(metadataPath) &&
          sourceMetadataMatchesDatabase(convertedIndex, databaseEntries.get(metadataPath)!),
      ),
    ];
    return {
      files: filesByPath,
      index: convertedIndex,
      sources: sourcesByPath,
      indexSources: indexSources,
    };
  }
  async function foldDatabaseChanges(foldOptions: DatabaseFoldOptions): Promise<DatabaseFoldTree> {
    // 运行时保证：normalizeDesignIndex 返回的就是结构化设计索引。
    let index: DatabaseDesignIndex = normalizeDesignIndex(
        cloneIndexValue(foldOptions.index),
      ),
      changedFiles: Map<string, PortFileEntry | null> = new Map(),
      sourcesByPath: Map<string, string[]> = new Map(),
      indexSources: string[] = [],
      designMetadata: DataRecord | undefined = foldOptions.snapshot.get(
        designMetadataPath,
      )?.data;
    if (designMetadata === undefined)
      return {
        files: changedFiles,
        index: index,
        sources: sourcesByPath,
      };
    let boardEntriesByPath: Map<string, DatabaseEntry> = new Map();
    for (let entry of foldOptions.snapshot.values())
      if (isDirectCollectionDocument(entry.path, BoardsValue)) {
        let artboardPath = databaseArtboardFilePath(entry);
        artboardPath !== undefined && boardEntriesByPath.set(artboardPath, entry);
      }
    let unfoldedPaths: string[] = [],
      readPublishedText = async (filePath: string): Promise<string | null> => {
        let fileState: DatabaseFileReadState = await foldOptions.readFileState(filePath);
        return fileState.state === "text"
          ? fileState.text
          : fileState.state === "absent"
            ? null
            : "unreadable";
      },
      publishedVersion: string | null = await readPublishedText(readPortVersion);
    if (publishedVersion === "unreadable")
      return {
        files: changedFiles,
        index: index,
        sources: sourcesByPath,
        unfolded: [
          ...foldOptions.changed.map((entry: DatabaseEntry): string => entry.path),
          ...foldOptions.removed,
        ],
      };
    let publishedIndexMetadata: PublishedIndexMetadata | null =
        publishedVersion === null
          ? null
          : parsePublishedIndexMetadata(publishedVersion),
      matchesPublishedHash = (filePath: string, fileText: string | null): boolean =>
        fileText === null ||
        publishedIndexMetadata?.files[filePath]?.sha256 ===
          sha256Fallback(
            PlatformSha256Encode(fileText),
          ),
      wasPublished = (relativePath: string): boolean =>
        publishedIndexMetadata?.files[toProjectContentPath(relativePath)] !==
        undefined,
      isEmptyIndexField = (field: string, fieldValue: unknown): boolean =>
        fieldValue == null ||
        fieldValue === "" ||
        (Array.isArray(fieldValue) && fieldValue.length === 0) ||
        (typeof fieldValue == "object" && Object.keys(fieldValue).length === 0) ||
        (field === "title" && fieldValue === codecOptions.defaultTitle),
      mayReplaceIndexField = async (
        databaseEntry: DatabaseEntry,
        field: string,
        currentIndexValue: unknown,
      ): Promise<boolean> => {
        let recordedFields: Record<string, string | undefined> | undefined = foldOptions.recorded.get(databaseEntry.path);
        if (recordedFields === undefined) return true;
        let recordedHash: string | undefined = recordedFields[field];
        return (await hashCanonicalIndex(
          databaseEntry.data[field],
        )) === recordedHash
          ? false
          : recordedHash === undefined
            ? isEmptyIndexField(field, currentIndexValue)
            : (await hashCanonicalIndex(currentIndexValue)) === recordedHash;
      },
      foldArtboard = async (artboardPath: string): Promise<void> => {
        let boardEntry: DatabaseEntry | undefined = boardEntriesByPath.get(artboardPath);
        if (boardEntry === undefined) return;
        let isNewBoard = !(artboardPath in index.boards);
        if (
          (isNewBoard && wasPublished(artboardPath)) ||
          (!isNewBoard &&
            !wasPublished(artboardPath) &&
            foldOptions.recorded.get(boardEntry.path) === undefined)
        )
          return;
        let publishedHtml: string | null = isNewBoard
          ? null
          : await readPublishedText(toProjectContentPath(artboardPath));
        if (publishedHtml === "unreadable") return void unfoldedPaths.push(boardEntry.path);
        let recordedFields: Record<string, string | undefined> | undefined = foldOptions.recorded.get(boardEntry.path),
          didHtmlChange =
            recordedFields === undefined ||
            (await hashCanonicalIndex(boardEntry.data.html)) !==
              recordedFields.html ||
            (await hashCanonicalIndex(boardEntry.data.htmlRef)) !==
              recordedFields.htmlRef;
        if (
          isNewBoard ||
          (didHtmlChange &&
            matchesPublishedHash(toProjectContentPath(artboardPath), publishedHtml))
        ) {
          let databaseHtml = await readDatabaseArtboardHtml(
            boardEntry.data,
            codecOptions,
          );
          databaseHtml !== undefined &&
            databaseHtml !== publishedHtml &&
            (changedFiles.set(
              toProjectContentPath(artboardPath),
              encodeDesignPortFile(artboardPath, databaseHtml),
            ),
            sourcesByPath.set(toProjectContentPath(artboardPath), [
              boardEntry.path,
            ]));
        }
        let indexBoard: DataRecord = (index.boards[artboardPath] ??= {});
        for (let field of PlatformFileContentXYWValues) {
          if (!isNewBoard && !(await mayReplaceIndexField(boardEntry, field, indexBoard[field])))
            continue;
          let fieldValue: unknown = boardEntry.data[field];
          fieldValue == null
            ? delete indexBoard[field]
            : (indexBoard[field] = cloneIndexValue(fieldValue));
        }
        index.order.includes(artboardPath) || index.order.push(artboardPath);
      },
      databaseBoardPaths: Set<string> = new Set(
        readDatabaseBoardOrder(
          designMetadata,
          (artboardPath: string): boolean => boardEntriesByPath.has(artboardPath),
        ),
      );
    for (let changedEntry of foldOptions.changed)
      if (changedEntry.path === designMetadataPath) {
        typeof changedEntry.data.title == "string" &&
          (await mayReplaceIndexField(changedEntry, "title", index.title)) &&
          (index.title = changedEntry.data.title);
        Array.isArray(changedEntry.data.pages) &&
          (await mayReplaceIndexField(changedEntry, "pages", index.pages)) &&
          (index.pages = cloneIndexValue(changedEntry.data.pages));
        typeof changedEntry.data.launch == "object" &&
          changedEntry.data.launch !== null &&
          (await mayReplaceIndexField(changedEntry, "launch", index.launch)) &&
          (index.launch = cloneIndexValue(changedEntry.data.launch));
        (await mayReplaceIndexField(changedEntry, "cover", index.cover)) &&
          (typeof changedEntry.data.cover == "string"
            ? (index.cover = changedEntry.data.cover)
            : delete index.cover);
        for (let artboardPath of databaseBoardPaths)
          artboardPath in index.boards || (await foldArtboard(artboardPath));
        let availableBoardOrder: string[] = [...databaseBoardPaths].filter(
            (artboardPath: string) => artboardPath in index.boards,
          ),
          newBoardPaths: string[] = availableBoardOrder.filter(
            (artboardPath: string) =>
              !foldOptions.index.order.includes(artboardPath) && !wasPublished(artboardPath),
          ),
          nextBoardOrder: string[] = index.order.filter(
            (artboardPath: string) => !newBoardPaths.includes(artboardPath),
          );
        for (let newBoardPath of newBoardPaths) {
          let predecessorPath: string | undefined = availableBoardOrder
            .slice(0, availableBoardOrder.indexOf(newBoardPath))
            .reverse()
            .find((artboardPath: string): boolean => nextBoardOrder.includes(artboardPath));
          nextBoardOrder.splice(
            predecessorPath === undefined ? 0 : nextBoardOrder.indexOf(predecessorPath) + 1,
            0,
            newBoardPath,
          );
        }
        index.order = orderedDesignMapKeys(
          nextBoardOrder,
          index.boards,
        );
      } else if (
        isDirectCollectionDocument(changedEntry.path, BoardsValue)
      ) {
        let artboardPath = databaseArtboardFilePath(changedEntry);
        artboardPath !== undefined &&
          (databaseBoardPaths.has(artboardPath) || artboardPath in index.boards) &&
          (await foldArtboard(artboardPath));
      } else if (
        isDirectCollectionDocument(changedEntry.path, FilesValue)
      ) {
        let file = await readDatabaseFileEntry(changedEntry, codecOptions);
        if (file === undefined) continue;
        let publishedText: string | null = await readPublishedText(
          toProjectContentPath(file.path),
        );
        if (publishedText === "unreadable") {
          unfoldedPaths.push(changedEntry.path);
          continue;
        }
        canSaveDesignFile(file.path) &&
          matchesPublishedHash(toProjectContentPath(file.path), publishedText) &&
          file.data !== publishedText &&
          (changedFiles.set(
            toProjectContentPath(file.path),
            encodeDesignPortFile(file.path, file.data),
          ),
          sourcesByPath.set(toProjectContentPath(file.path), [
            changedEntry.path,
          ]));
      } else if (
        isDirectCollectionDocument(changedEntry.path, NotesValue)
      ) {
        let annotation = readDatabaseAnnotation(changedEntry);
        if (annotation === undefined) continue;
        let annotationId: string = documentPathBasename(changedEntry.path),
          nextNote: DataRecord = encodeDatabaseAnnotation(annotation),
          existingNote: DataRecord | undefined = index.notes[annotationId];
        if (
          existingNote === undefined ||
          foldOptions.recorded.get(changedEntry.path) === undefined
        ) {
          index.notes[annotationId] = nextNote;
          Object.hasOwn(index.notes, annotationId) && indexSources.push(changedEntry.path);
          continue;
        }
        for (let field of new Set([
          ...Object.keys(nextNote),
          ...Object.keys(existingNote),
        ]))
          field !== "d1" &&
            (await mayReplaceIndexField(
              changedEntry,
              field,
              field === "d" && typeof existingNote.d == "string"
                ? String(existingNote.d) + String(existingNote.d1 ?? "")
                : existingNote[field],
            )) &&
            (nextNote[field] === undefined
              ? (delete existingNote[field],
                field === "d" && delete existingNote.d1)
              : ((existingNote[field] = nextNote[field]),
                field === "d" &&
                  (nextNote.d1 === undefined
                    ? delete existingNote.d1
                    : (existingNote.d1 = nextNote.d1))));
        Object.hasOwn(index.notes, annotationId) &&
          annotationMatchesDatabase(index.notes[annotationId], changedEntry) &&
          indexSources.push(changedEntry.path);
      } else
        (changedEntry.path === designSourceDocumentPath ||
          changedEntry.path === DESIGN_SYSTEM_DOCUMENT_PATH) &&
          (copyDesignSourceMetadata(index, foldOptions.snapshot),
          sourceMetadataMatchesDatabase(index, changedEntry) &&
            indexSources.push(changedEntry.path));
    for (let removedEntryPath of foldOptions.removed)
      if (isDirectCollectionDocument(removedEntryPath, NotesValue))
        delete index.notes[documentPathBasename(removedEntryPath)];
      else if (isDirectCollectionDocument(removedEntryPath, BoardsValue)) {
        let artboardPath = Object.keys(index.boards).find(
          (candidatePath) =>
            encodeStorePathSegment(candidatePath) ===
            documentPathBasename(removedEntryPath),
        );
        if (artboardPath === undefined) continue;
        let publishedHtml: string | null = await readPublishedText(
          toProjectContentPath(artboardPath),
        );
        if (publishedHtml === "unreadable") {
          unfoldedPaths.push(removedEntryPath);
          continue;
        }
        if (!matchesPublishedHash(toProjectContentPath(artboardPath), publishedHtml))
          continue;
        delete index.boards[artboardPath];
        index.order = index.order.filter(
          (boardPath: string) => boardPath !== artboardPath,
        );
        changedFiles.set(toProjectContentPath(artboardPath), null);
      }
    return {
      files: changedFiles,
      index: index,
      sources: sourcesByPath,
      ...(indexSources.length > 0
        ? {
            indexSources: indexSources,
          }
        : {}),
      ...(unfoldedPaths.length > 0
        ? {
            unfolded: unfoldedPaths,
          }
        : {}),
    };
  }
  return {
    toTree: composeDatabaseSnapshot,
    serializeIndex: (index: unknown): string =>
      stringifyCanonicalIndex(index),
    fold: foldDatabaseChanges,
  };
}
function encodeDatabaseAnnotation(annotation: DataRecord): DataRecord {
  let { id: id, d: path, ...properties }: DataRecord = annotation;
  // 运行时保证：properties 是标注记录本身解构出的普通对象，cloneIndexValue 返回同形副本。
  return typeof path != "string"
    ? (cloneIndexValue(properties) as DataRecord)
    : {
        ...(cloneIndexValue(properties) as DataRecord),
        d: path.slice(0, MAX_NOTE_INLINE_PATH_CHARS),
        ...(path.length > MAX_NOTE_INLINE_PATH_CHARS
          ? {
              d1: path.slice(MAX_NOTE_INLINE_PATH_CHARS),
            }
          : {}),
      };
}
export {
  annotationMatchesDatabase,
  buildConvertedDesignIndex,
  copyDesignSourceMetadata,
  createDesignDatabaseCodec,
  databaseArtboardFilePath,
  DESIGN_CONVERSION_LOCK_PATH,
  DESIGN_SYSTEM_DOCUMENT_PATH,
  documentPathBasename,
  encodeDatabaseAnnotation,
  isDirectCollectionDocument,
  isReservedConversionFile,
  optionalString,
  readDatabaseAnnotation,
  readDatabaseArtboardHtml,
  readDatabaseBoardOrder,
  readDatabaseFileEntry,
  serializeConvertedArtboard,
  sourceMetadataMatchesDatabase,
};
// 保留 install（spec 例外 ② 跨模块读取：路径由其他模块的 DesignValue、DesignSystemsKey 拼成）
export function installPlatformDatabaseCodec(): () => void {
  return () => {
    DESIGN_SYSTEM_DOCUMENT_PATH =
      DesignValue + "/" + DesignSystemsKey;
    DESIGN_CONVERSION_LOCK_PATH = DesignValue + "/convert-lock";
  };
}
