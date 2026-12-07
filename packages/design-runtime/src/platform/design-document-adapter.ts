/** Restored application module; prepare first, initialize in original order. */
import type { Artboard, CanvasMetadata } from "../contracts/canvas";
import type { JsonValue } from "../contracts/storage";
import type { DocumentComment } from "./database-document-store";
import { setDesignSystems } from "../design-system/store";
import { DesignSystemsKey, DesignSystemTypeDeclarationsGetLength, getArtboardHtmlReference, getHtmlReferenceState, getReferencedHtml, htmlReferenceForText, isKnownHtmlReference, knownHtmlReferenceState, scheduleHtmlUpload, setArtboardHtmlReferences, setInstanceFileReferences } from "../design-system/type-declarations";
import { CommentsValue, composeComments, decomposeComments } from "./comment-documents";
import { updateDesignSourceFile } from "./design-source";
import { basename, recordDepth, serializedDocumentBytes, structurallyEqual } from "./document-values";
import { setExternalFileReferences } from "./external-files";
import { annotationDocument, artboardDocument, BoardsValue, canvasMetadataFile, canvasMetaDocument, DesignValue, encodeStorePathSegment, FilesValue, isArtboardFile, isProjectTextFilePath, isSafeProjectPath, isSupportedProjectAsset, isTypeDeclarationPath, NotesValue, parseCanvasMetadata, designMetadataPath as designMetadataPath, designSourceDocumentPath as designSourceDocumentPath, maxSyncedArtboardBytes as maxSyncedArtboardBytes, maxSyncedFileBytes as maxSyncedFileBytes, maxCollectionBytes as maxCollectionBytes, maxInlineArtboardBytes as maxInlineArtboardBytes, PlatformFileContentXYWValues, projectFileDocument, serializeCanvasMetadata } from "./file-content";
import { InstanceValue } from "./file-references";
import { isBlobAssetUrl } from "./image-upload";
import { updateMovedToFilesState } from "./migration-state";

type DataRecord = Record<string, unknown>;
interface HtmlReference {
  ref: string;
  bytes: number;
}
interface DanglingBoard {
  path: string;
  after: string | null;
}
interface DesignDocumentCarry {
  dangling?: DanglingBoard[];
  cover?: string;
}
interface DesignDocumentContent {
  files: Record<string, string>;
}
interface DesignDocumentEnvelope {
  title: string;
  content: DesignDocumentContent;
  comments: DocumentComment[];
}
interface DocumentEntry {
  path: string;
  html?: string;
  htmlRef?: string;
  htmlBytes?: number;
  data?: string;
  dataRef?: string;
  dataBytes?: number;
  kind?: string;
  title?: string;
  x?: number;
  y?: number;
  w?: number;
  h?: number;
  d?: string;
  src?: string;
  text?: string;
  boardOrder?: unknown;
  cover?: unknown;
  launch?: unknown;
  pages?: unknown;
  migrated?: unknown;
  [key: string]: unknown;
}
interface ComposedDesignDocument {
  title: string;
  content: {
    files: Record<string, string>;
  };
  comments: DocumentComment[];
  carry: DesignDocumentCarry;
  dangling: string[];
}
interface BoardRecord {
  spec: DataRecord;
  html: string;
}
interface DesignDocumentStorageAdapter {
  collections: string[];
  metaPath: string;
  decompose: typeof decomposeDesignDocument;
  compose: typeof composeDesignDocument;
  refuse: typeof describeDesignPublishRefusal;
}
const PlatformDesignDocumentAdapterResolvedValue = 240 * 1024;
const PlatformDesignDocumentAdapterLimit = 30;
const isLoadingArtboardHtml = (html: unknown): boolean =>
  // 运行时保证：调用方传入画板 HTML 字符串。
  (html as string).includes("data-dc-board-loading");
const DoctypeHtmlHtmlDataDcBoardLoadingBodyStyleMarginDisplayGridMessage = '<!doctype html><html data-dc-board-loading><body style="margin:0;display:grid;place-items:center;height:100vh;font:14px system-ui;color:#888">Loading this artboard\u2026</body></html>';
var isSafeProjectPathAlias: typeof isSafeProjectPath;
let PlatformDesignDocumentAdapterAlias = 0;
const PlatformDesignDocumentAdapterHandler = (bytes: number): string =>
  String(Math.round(bytes / 1024));
var designDocumentStorageAdapter: DesignDocumentStorageAdapter;
function shouldStoreArtboardByReference(
  artboard: Artboard,
  html: string,
): boolean {
  let existingReference: HtmlReference | undefined = getArtboardHtmlReference(artboard.file);
  return (
    isLoadingArtboardHtml(html) ||
    (existingReference !== undefined &&
      htmlReferenceForText(html) === existingReference.ref) ||
    serializedDocumentBytes(
      artboardDocument(artboard, html),
    ) > maxInlineArtboardBytes
  );
}
function shallowDocumentEqual(left: DataRecord, right: DataRecord) {
  let keys = Object.keys(left);
  if (keys.length !== Object.keys(right).length) return false;
  for (let key of keys)
    if (
      !(key in right) ||
      (left[key] !== right[key] &&
        !structurallyEqual(left[key], right[key]))
    )
      return false;
  return true;
}
function setUnchangedDocumentValue(
  nextEntries: Map<string, DataRecord>,
  previousEntries: ReadonlyMap<string, DataRecord> | undefined,
  documentPath: string,
  nextValue: DataRecord,
) {
  let previousValue: DataRecord | undefined = previousEntries?.get(documentPath);
  nextEntries.set(
    documentPath,
    previousValue !== undefined && shallowDocumentEqual(previousValue, nextValue)
      ? previousValue
      : nextValue,
  );
}
function decomposeDesignDocument(
  document: DesignDocumentEnvelope,
  previousEntries?: ReadonlyMap<string, DataRecord>,
  carriedMetadata?: DesignDocumentCarry,
): Map<string, DataRecord> {
  let files: Record<string, string> = document.content.files,
    manifest: CanvasMetadata = parseCanvasMetadata(
      files[canvasMetadataFile],
      files,
    ),
    documentEntries: Map<string, DataRecord> = new Map(),
    boardOrder: string[] = manifest.artboards.map(
      (artboard: Artboard): string => artboard.file,
    );
  for (let danglingBoard of (carriedMetadata?.dangling ?? [])) {
    if (boardOrder.includes(danglingBoard.path)) continue;
    let predecessorIndex: number =
      danglingBoard.after === null ? -1 : boardOrder.indexOf(danglingBoard.after);
    danglingBoard.after !== null && predecessorIndex < 0
      ? boardOrder.push(danglingBoard.path)
      : boardOrder.splice(predecessorIndex + 1, 0, danglingBoard.path);
  }
  for (let artboard of manifest.artboards) {
    let html: string = files[artboard.file] ?? "",
      existingReference: HtmlReference | undefined = getArtboardHtmlReference(artboard.file),
      boardDocument: Record<string, JsonValue> = artboardDocument(artboard, html);
    if (
      existingReference !== undefined &&
      (isLoadingArtboardHtml(html) ||
        htmlReferenceForText(html) === existingReference.ref)
    )
      boardDocument = {
        ...artboardDocument(artboard, ""),
        htmlRef: existingReference.ref,
        htmlBytes: existingReference.bytes,
      };
    else if (
      existingReference === undefined &&
      html ===
        DoctypeHtmlHtmlDataDcBoardLoadingBodyStyleMarginDisplayGridMessage
    ) {
      let previousBoardDocument: DataRecord | undefined = previousEntries?.get(
        BoardsValue +
          "/" +
          encodeStorePathSegment(artboard.file),
      );
      previousBoardDocument !== undefined &&
        documentEntries.set(
          BoardsValue +
            "/" +
            encodeStorePathSegment(artboard.file),
          previousBoardDocument,
        );
      continue;
    } else if (
      serializedDocumentBytes(boardDocument) >
      maxInlineArtboardBytes
    ) {
      let uploadedReference: string | undefined = htmlReferenceForText(html);
      uploadedReference !== undefined
        ? (boardDocument = {
            ...artboardDocument(artboard, ""),
            htmlRef: uploadedReference,
            htmlBytes:
              existingReference?.ref === uploadedReference
                ? existingReference.bytes
                : DesignSystemTypeDeclarationsGetLength(html),
          })
        : scheduleHtmlUpload(artboard.file, html);
    }
    setUnchangedDocumentValue(
      documentEntries,
      previousEntries,
      BoardsValue +
        "/" +
        encodeStorePathSegment(artboard.file),
      boardDocument,
    );
  }
  for (let annotation of (manifest.annotations ?? []))
    setUnchangedDocumentValue(
      documentEntries,
      previousEntries,
      NotesValue + "/" + annotation.id,
      annotationDocument(annotation),
    );
  for (let filePath of Object.keys(files))
    filePath === canvasMetadataFile ||
      isArtboardFile(filePath) ||
      setUnchangedDocumentValue(
        documentEntries,
        previousEntries,
        FilesValue +
          "/" +
          encodeStorePathSegment(filePath),
        projectFileDocument(filePath, files[filePath]),
      );
  decomposeComments(document.comments, previousEntries, documentEntries);
  let cover: string | undefined =
    manifest.cover ??
    (carriedMetadata?.cover !== undefined && boardOrder.includes(carriedMetadata.cover)
      ? carriedMetadata.cover
      : undefined);
  setUnchangedDocumentValue(
    documentEntries,
    previousEntries,
    designMetadataPath,
    canvasMetaDocument(
      document.title,
      cover === manifest.cover
        ? manifest
        : {
            ...manifest,
            cover: cover,
          },
      boardOrder,
    ),
  );
  return documentEntries;
}
function asString(candidate?: unknown): string | undefined {
  return typeof candidate == "string" ? candidate : undefined;
}
function composeDesignDocument(documentEntries: ReadonlyMap<string, DataRecord>, _composeOptions?: unknown): ComposedDesignDocument {
  // 运行时保证：design 集合的记录由 decomposeDesignDocument 按 DocumentEntry 写入。
  let designMetadata: DocumentEntry | undefined = documentEntries.get(designMetadataPath) as DocumentEntry | undefined;
  updateMovedToFilesState(designMetadata);
  setInstanceFileReferences(
    documentEntries.get(DesignValue + "/" + InstanceValue),
  );
  setDesignSystems(
    documentEntries.get(DesignValue + "/" + DesignSystemsKey),
  );
  updateDesignSourceFile(
    documentEntries.get(designSourceDocumentPath),
  );
  let boardsByPath: Map<string, BoardRecord> = new Map(),
    htmlReferences: Map<string, HtmlReference> = new Map(),
    inlineFiles: Map<string, string> = new Map(),
    externalReferences: Map<string, HtmlReference> = new Map(),
    usedStoreSegments: Set<string> = new Set(),
    invalidDocumentCount = 0;
  // 运行时保证：记录由 decomposeDesignDocument 按固定字段写入，读取时按 DocumentEntry。
  for (let [documentPath, documentValue] of documentEntries as ReadonlyMap<string, DocumentEntry>) {
    let firstSlash: number = documentPath.indexOf("/"),
      collection: string = firstSlash < 0 ? "" : documentPath.slice(0, firstSlash);
    if (!(documentPath.indexOf("/", firstSlash + 1) >= 0)) {
      if (collection === BoardsValue) {
        let filePath: string = documentValue.path,
          html = asString(documentValue.html);
        if (
          !isSafeProjectPathAlias(filePath) ||
          !isArtboardFile(filePath) ||
          basename(documentPath) !==
            encodeStorePathSegment(filePath)
        ) {
          invalidDocumentCount++;
          continue;
        }
        let htmlRef = asString(documentValue.htmlRef);
        if (html === undefined && htmlRef === undefined) continue;
        let artboardSpec: DataRecord = {
          file: filePath,
        };
        for (let property of PlatformFileContentXYWValues)
          documentValue[property] !== undefined &&
            (artboardSpec[property] = documentValue[property]);
        if (htmlRef !== undefined && isBlobAssetUrl(htmlRef)) {
          htmlReferences.set(filePath, {
            ref: htmlRef,
            bytes: typeof documentValue.htmlBytes == "number" ? documentValue.htmlBytes : 0,
          });
          boardsByPath.set(filePath, {
            spec: artboardSpec,
            html:
              getReferencedHtml(htmlRef) ??
              DoctypeHtmlHtmlDataDcBoardLoadingBodyStyleMarginDisplayGridMessage,
          });
        } else if (htmlRef !== undefined) {
          invalidDocumentCount++;
          continue;
        } else
          boardsByPath.set(filePath, {
            spec: artboardSpec,
            // 走到这里 htmlRef 未定义，上面的 continue 已排除 html 为 undefined。
            html: html as string,
          });
      } else if (collection === FilesValue) {
        usedStoreSegments.add(basename(documentPath));
        let filePath: string = documentValue.path,
          fileContent = asString(documentValue.data),
          dataRef = asString(documentValue.dataRef),
          isReferenceableText: boolean =
            (isProjectTextFilePath(filePath) &&
              /\.(css|m?js)$/i.test(filePath)) ||
            isTypeDeclarationPath(filePath);
        if (
          fileContent === undefined &&
          documentValue.kind === "text" &&
          dataRef !== undefined &&
          isBlobAssetUrl(dataRef) &&
          isReferenceableText &&
          basename(documentPath) ===
            encodeStorePathSegment(filePath)
        ) {
          externalReferences.set(filePath, {
            ref: dataRef,
            bytes: typeof documentValue.dataBytes == "number" ? documentValue.dataBytes : 0,
          });
          continue;
        }
        if (
          !isSafeProjectPathAlias(filePath) ||
          isArtboardFile(filePath) ||
          filePath === canvasMetadataFile ||
          !isSupportedProjectAsset(filePath)
        ) {
          invalidDocumentCount++;
          continue;
        }
        if (
          basename(documentPath) !==
            encodeStorePathSegment(filePath) ||
          fileContent === undefined
        )
          continue;
        inlineFiles.set(filePath, fileContent);
      }
    }
  }
  invalidDocumentCount !== PlatformDesignDocumentAdapterAlias &&
    ((PlatformDesignDocumentAdapterAlias = invalidDocumentCount),
    invalidDocumentCount > 0 &&
      console.warn(
        "design (live store): not showing " +
          String(invalidDocumentCount) +
          ' store document(s) whose name or kind is outside the rules (names: letters, digits, "_", then also space, "." and "-"; files/ = images, .css, .js, .mjs, .jsx, .tsx, .json)',
      ));
  let storedBoardOrder: string[] = Array.isArray(designMetadata?.boardOrder)
      ? designMetadata.boardOrder.filter(
          (filePath: unknown): filePath is string => typeof filePath == "string",
        )
      : [],
    danglingBoards: DanglingBoard[] = [],
    danglingDocumentPaths: string[] = [],
    availableBoardPaths: string[] = [],
    previousBoardPath: string | null = null;
  for (let filePath of storedBoardOrder)
    availableBoardPaths.includes(filePath) ||
      danglingBoards.some((danglingBoard: DanglingBoard) => danglingBoard.path === filePath) ||
      (boardsByPath.has(filePath)
        ? availableBoardPaths.push(filePath)
        : (danglingBoards.push({
            path: filePath,
            after: previousBoardPath,
          }),
          isSafeProjectPathAlias(filePath) &&
            isArtboardFile(filePath) &&
            danglingDocumentPaths.push(
              BoardsValue +
                "/" +
                encodeStorePathSegment(filePath),
            )),
      (previousBoardPath = filePath));
  setArtboardHtmlReferences(htmlReferences);
  setExternalFileReferences(externalReferences, undefined, usedStoreSegments);
  let files: Record<string, string> = {};
  for (let filePath of availableBoardPaths)
    // 运行时保证：availableBoardPaths 只收集 boardsByPath 已有的路径。
    files[filePath] = (boardsByPath.get(filePath) as BoardRecord).html;
  for (let [filePath, fileContent] of [...inlineFiles].sort(
    ([earlierPath]: [string, string], [laterPath]: [string, string]) =>
      earlierPath < laterPath ? -1 : earlierPath > laterPath ? 1 : 0,
  ))
    files[filePath] = fileContent;
  let annotations: DataRecord[] = [];
  // 运行时保证：记录由 decomposeDesignDocument 写入，读取时按 DocumentEntry。
  for (let [documentPath, noteRecord] of documentEntries as ReadonlyMap<string, DocumentEntry>) {
    if (
      !documentPath.startsWith(NotesValue + "/") ||
      documentPath.indexOf("/", NotesValue.length + 1) >= 0 ||
      typeof noteRecord.x != "number" ||
      typeof noteRecord.y != "number"
    )
      continue;
    let hasNumericFields: (firstField: string, secondField: string) => boolean = (firstField: string, secondField: string): boolean =>
      typeof noteRecord[firstField] == "number" &&
      typeof noteRecord[secondField] == "number";
    (noteRecord.kind === "rect" || noteRecord.kind === "oval"
      ? hasNumericFields("w", "h")
      : noteRecord.kind === "line" || noteRecord.kind === "arrow"
        ? hasNumericFields("x2", "y2")
        : noteRecord.kind === "pen"
          ? hasNumericFields("w", "h") && typeof noteRecord.d == "string"
          : noteRecord.kind === "image"
            ? hasNumericFields("w", "h") && typeof noteRecord.src == "string"
            : typeof noteRecord.text == "string") &&
      annotations.push({
        ...noteRecord,
        id: basename(documentPath),
      });
  }
  let serializedManifest = JSON.stringify({
    artboards: availableBoardPaths.map(
      // 运行时保证：availableBoardPaths 只收集 boardsByPath 已有的路径。
      (filePath: string): DataRecord => (boardsByPath.get(filePath) as BoardRecord).spec,
    ),
    annotations: annotations,
    ...(designMetadata?.launch !== undefined
      ? {
          launch: designMetadata.launch,
        }
      : {}),
    ...(designMetadata?.pages !== undefined
      ? {
          pages: designMetadata.pages,
        }
      : {}),
    ...(designMetadata?.cover !== undefined
      ? {
          cover: designMetadata.cover,
        }
      : {}),
    ...(designMetadata?.migrated === true
      ? {
          migrated: true,
        }
      : {}),
  });
  designMetadata !== undefined &&
    (files[canvasMetadataFile] = serializeCanvasMetadata(
      parseCanvasMetadata(serializedManifest, files),
    ));
  let storedCover = asString(designMetadata?.cover),
    danglingCover =
      storedCover !== undefined &&
      danglingBoards.some((danglingBoard: DanglingBoard) => danglingBoard.path === storedCover)
        ? storedCover
        : undefined;
  return {
    title: asString(designMetadata?.title) ?? "",
    content: {
      files: files,
    },
    comments: composeComments(documentEntries),
    carry: {
      dangling: danglingBoards,
      ...(danglingCover !== undefined
        ? {
            cover: danglingCover,
          }
        : {}),
    },
    dangling: danglingDocumentPaths,
  };
}
function describeDesignPublishRefusal(
  documentPath: string,
  documentValue: DocumentEntry,
  collectionBytes: number,
): string | undefined {
  let collection: string = documentPath.slice(0, documentPath.indexOf("/")),
    // 运行时保证：文档记录最终以 JSON 序列化存储，值均为 JsonValue。
    documentBytes = serializedDocumentBytes(documentValue as JsonValue);
  if (
    collection === BoardsValue &&
    documentBytes > maxSyncedArtboardBytes
  ) {
    let artboardPath =
        asString(documentValue.path) ?? basename(documentPath),
      artboardTitle =
        asString(documentValue.title) ?? artboardPath.replace(/\.dc\.html$/, ""),
      html = asString(documentValue.html) ?? "";
    return html !== "" && isKnownHtmlReference(html)
      ? "Artboard \u201C" +
          artboardTitle +
          "\u201D is " +
          PlatformDesignDocumentAdapterHandler(documentBytes) +
          " KB \u2014 too large even as an uploaded blob (2 MB). Split it or move images to assets."
      : html !== "" && getHtmlReferenceState()
        ? "Artboard \u201C" +
          artboardTitle +
          "\u201D is " +
          PlatformDesignDocumentAdapterHandler(documentBytes) +
          " KB \u2014 over the 240 KB that syncs, and this view cannot upload it; it stays on this screen. Split it or move images to assets."
        : html !== "" && !knownHtmlReferenceState(html)
          ? "Artboard \u201C" +
            artboardTitle +
            "\u201D is " +
            PlatformDesignDocumentAdapterHandler(documentBytes) +
            " KB \u2014 uploading it as a blob; this edit syncs when that lands."
          : html !== ""
            ? "Artboard \u201C" +
              artboardTitle +
              "\u201D is " +
              PlatformDesignDocumentAdapterHandler(documentBytes) +
              " KB and its upload failed \u2014 it stays on this screen; retrying shortly."
            : "Artboard \u201C" +
              artboardTitle +
              "\u201D is too large to sync (" +
              PlatformDesignDocumentAdapterHandler(documentBytes) +
              " KB > 240 KB). Split it or move images to assets.";
  }
  if (
    collection === FilesValue &&
    documentBytes > maxSyncedFileBytes
  )
    return (
      "\u201C" +
      (asString(documentValue.path) ?? basename(documentPath)) +
      "\u201D is too large to sync (" +
      PlatformDesignDocumentAdapterHandler(documentBytes) +
      " KB > 180 KB). Upload images as assets instead."
    );
  if (documentBytes > PlatformDesignDocumentAdapterResolvedValue)
    return (
      "This change is too large to sync (" +
      PlatformDesignDocumentAdapterHandler(documentBytes) +
      " KB)."
    );
  if (recordDepth(documentValue) > PlatformDesignDocumentAdapterLimit)
    return "This change is nested too deeply to sync.";
  if (collectionBytes > maxCollectionBytes)
    return (
      "This canvas\u2019s " +
      (collection === CommentsValue ? "comments" : collection) +
      " are over the 2 MB live-sync budget. Move images to assets or split the canvas."
    );
}
export {
  asString,
  composeDesignDocument,
  decomposeDesignDocument,
  describeDesignPublishRefusal,
  designDocumentStorageAdapter,
  DoctypeHtmlHtmlDataDcBoardLoadingBodyStyleMarginDisplayGridMessage,
  isLoadingArtboardHtml,
  isSafeProjectPathAlias,
  PlatformDesignDocumentAdapterAlias,
  PlatformDesignDocumentAdapterHandler,
  PlatformDesignDocumentAdapterLimit,
  PlatformDesignDocumentAdapterResolvedValue,
  setUnchangedDocumentValue,
  shallowDocumentEqual,
  shouldStoreArtboardByReference,
};
// 保留 install（spec 例外 ② 跨模块读取：存储适配器引用其他模块的集合名与拆分/合成函数）
export function installPlatformDesignDocumentAdapter(): () => void {
  return () => {
    isSafeProjectPathAlias = isSafeProjectPath;
    designDocumentStorageAdapter = {
      collections: [
        FilesValue,
        BoardsValue,
        NotesValue,
        CommentsValue,
        "design",
      ],
      metaPath: designMetadataPath,
      decompose: decomposeDesignDocument,
      compose: composeDesignDocument,
      refuse: describeDesignPublishRefusal,
    };
  };
}
