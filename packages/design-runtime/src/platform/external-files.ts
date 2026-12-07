/** Restored application module; prepare first, initialize in original order. */
import { sameOriginFileFetcher, setDeclarationReferences } from "../design-system/type-declarations";
import { encodeStorePathSegment, FilesValue, isFullProjectPath, isProjectTextFilePath, isTypeDeclarationPath, maxDeclarationFileBytes as maxDeclarationFileBytes, ProjectValue } from "./file-content";
import { PlatformFileReferencesLimit as maxProjectTextFiles, maxDeclarationFiles, PlatformFileReferencesResolvedValue as maxReferencedFileBytes, type FileReference, type FileReferenceList } from "./file-references";

interface PublishedFontReferences extends FileReferenceList {
  types?: FileReference[];
}
interface ExternalReference {
  ref: string;
  bytes: number;
}
interface SavedFileReferenceRecord {
  path: string;
  kind: "text";
  dataRef?: string;
  dataBytes?: number;
  contentType?: string;
}
interface FileReferenceStore {
  set(path: string, record: SavedFileReferenceRecord): Promise<unknown>;
}

var publishedSupportFileReferences: FileReference[];
var publishedReferencePaths: string[];
var parseFileReferencesValue: FileReferenceList;
const PlatformExternalFilesProjectWoffPattern = /^project\/ds\/[^/]+\/.+\.(woff2|woff|ttf|otf)$/i;
var reservedProjectPaths: Set<string>;
var externalFileReferences: FileReference[];
var publishedDeclarationReferences: FileReference[];
let usedStorePathSegments: Set<string> = new Set();
var referenceStore: FileReferenceStore | undefined;
function getAllFileReferencePaths(): string[] {
  return [
    ...publishedReferencePaths,
    ...parseFileReferencesValue.map((reference: FileReference): string => reference.path),
    ...externalFileReferences.map(
      (reference: FileReference): string => reference.path,
    ),
  ];
}
function parseFontFileReferences(
  publishedFiles?: unknown,
): PublishedFontReferences {
  let textReferences: PublishedFontReferences = [];
  if (publishedFiles === null || typeof publishedFiles != "object" || Array.isArray(publishedFiles))
    return textReferences;
  let droppedCount = 0,
    declarationReferences: FileReference[] = [];
  // 发布文件表由 _files.json 写出，条目带 size。
  for (let [fullPath, fileMetadata] of Object.entries(
    publishedFiles as Record<string, { size?: unknown }>,
  )) {
    let relativePath: string = fullPath.slice(ProjectValue.length),
      fileBytes = fileMetadata?.size;
    if (
      !(
        !isFullProjectPath(fullPath) ||
        reservedProjectPaths.has(fullPath.toLowerCase()) ||
        PlatformExternalFilesProjectWoffPattern.test(fullPath)
      )
    ) {
      if (isTypeDeclarationPath(relativePath)) {
        declarationReferences.length < maxDeclarationFiles &&
        !(
          typeof fileBytes == "number" &&
          fileBytes > maxDeclarationFileBytes
        )
          ? declarationReferences.push({
              path: relativePath,
              file: fullPath,
              ...(typeof fileBytes == "number"
                ? {
                    bytes: fileBytes,
                  }
                : {}),
            })
          : droppedCount++;
        continue;
      }
      if (
        !isProjectTextFilePath(relativePath) ||
        textReferences.length >= maxProjectTextFiles ||
        (typeof fileBytes == "number" &&
          fileBytes > maxReferencedFileBytes)
      ) {
        droppedCount++;
        continue;
      }
      textReferences.push({
        path: relativePath,
        file: fullPath,
        ...(typeof fileBytes == "number"
          ? {
              bytes: fileBytes,
            }
          : {}),
      });
    }
  }
  return Object.assign(
    textReferences,
    droppedCount > 0
      ? {
          dropped: droppedCount,
        }
      : {},
    declarationReferences.length > 0
      ? {
          types: declarationReferences,
        }
      : {},
  );
}
function setExternalFileReferences(
  referencesByPath: Iterable<[string, ExternalReference]>,
  fetchFile?: Parameters<typeof setDeclarationReferences>[1],
  existingStorePathSegments?: Iterable<unknown> | null | undefined,
): void {
  fetchFile ??= sameOriginFileFetcher();
  // 传入的是已占用存储片段（字符串）。
  usedStorePathSegments = new Set(
    existingStorePathSegments as Iterable<string> | null | undefined,
  );
  externalFileReferences = [...referencesByPath]
    .sort(
      ([earlierPath]: [string, ExternalReference], [laterPath]: [string, ExternalReference]) =>
        earlierPath < laterPath ? -1 : earlierPath > laterPath ? 1 : 0,
    )
    .map(
      ([filePath, reference]: [string, ExternalReference]): FileReference => ({
        path: filePath,
        file: reference.ref.startsWith("blob:")
          ? reference.ref
          : "/" + reference.ref.replace(/^\//, ""),
        ...(reference.bytes > 0
          ? {
              bytes: reference.bytes,
            }
          : {}),
      }),
    );
  setDeclarationReferences(
    getTypeDeclarationReferences(),
    fetchFile,
  );
}
function getExternalFileReferences(): { path: string; ref: string }[] {
  return externalFileReferences.map(
    (reference: FileReference): { path: string; ref: string } => ({
      path: reference.path,
      ref: reference.file.replace(/^\//, ""),
    }),
  );
}
function setFileReferenceStore(store?: FileReferenceStore): void {
  referenceStore = store;
}
async function saveExternalFileReference(
  filePath: string,
  dataRef: string | undefined,
  dataBytes: number | undefined,
  contentType: string | undefined,
  isPathTaken: (path: string) => boolean,
): Promise<"no-store" | "taken" | "written"> {
  if (referenceStore === undefined) return "no-store";
  let normalizedStorePathSegment: string = encodeStorePathSegment(
    filePath,
  ).toLowerCase();
  return isPathTaken(filePath) ||
    externalFileReferences.some(
      (reference: FileReference) =>
        reference.path.toLowerCase() === filePath.toLowerCase(),
    ) ||
    [...usedStorePathSegments].some(
      (storedSegment: string) => storedSegment.toLowerCase() === normalizedStorePathSegment,
    )
    ? "taken"
    : (usedStorePathSegments.add(
        encodeStorePathSegment(filePath),
      ),
      // 函数开头已排除 undefined；此处显式带上引用以保留收窄。
      await (referenceStore as FileReferenceStore).set(
        FilesValue + "/" + encodeStorePathSegment(filePath),
        {
          path: filePath,
          kind: "text",
          dataRef: dataRef,
          dataBytes: dataBytes,
          contentType: contentType,
        },
      ),
      "written");
}
function getTypeDeclarationReferences(): FileReference[] {
  let externalDeclarations: FileReference[] = externalFileReferences.filter(
    (reference: FileReference): boolean =>
      isTypeDeclarationPath(reference.path) &&
      !((reference.bytes ?? 0) > maxDeclarationFileBytes),
  );
  return [
    ...externalDeclarations,
    ...publishedDeclarationReferences.filter(
      (publishedReference: FileReference): boolean =>
        !externalDeclarations.some(
          (externalReference: FileReference) => externalReference.path === publishedReference.path,
        ),
    ),
  ].slice(0, maxDeclarationFiles);
}
export {
  getAllFileReferencePaths,
  getExternalFileReferences,
  getTypeDeclarationReferences,
  parseFileReferencesValue,
  parseFontFileReferences,
  referenceStore as PlatformExternalFilesAlias,
  publishedSupportFileReferences as PlatformExternalFilesItems,
  externalFileReferences as PlatformExternalFilesMapValue,
  PlatformExternalFilesProjectWoffPattern,
  publishedReferencePaths as PlatformExternalFilesResolvedValue,
  reservedProjectPaths as PlatformExternalFilesSubscribers,
  saveExternalFileReference,
  setExternalFileReferences,
  setFileReferenceStore,
};
export function set_parseFileReferencesValue(references: any): any {
  parseFileReferencesValue = references;
  return references;
}
export function set_PlatformExternalFilesItems(publishedReferences: any): any {
  publishedSupportFileReferences = publishedReferences;
  return publishedReferences;
}
export function set_PlatformExternalFilesResolvedValue(publishedPaths: any): any {
  publishedReferencePaths = publishedPaths;
  return publishedPaths;
}
export function set_PlatformExternalFilesResolvedValue_2(publishedTypes: any): any {
  publishedDeclarationReferences = publishedTypes;
  return publishedTypes;
}
export function installPlatformExternalFiles(): () => void {
  return () => {
    publishedSupportFileReferences = [];
    publishedReferencePaths = [];
    parseFileReferencesValue = [];
    reservedProjectPaths = new Set([
      ProjectValue + "manifest.json",
      ProjectValue + "design-system.json",
    ]);
    externalFileReferences = [];
    publishedDeclarationReferences = [];
  };
}
