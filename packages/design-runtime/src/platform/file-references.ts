/** Restored application module; prepare first, initialize in original order. */
import { isFullProjectPath, isProjectTextFilePath } from "./file-content";

/** 发布索引里的一条文本文件引用。 */
export interface FileReference {
  path: string;
  file: string;
  bytes?: number;
}
export interface FileReferenceList extends Array<FileReference> {
  dropped?: number;
}
interface FetchedFileResponse {
  ok: boolean;
  status: number;
  json(): Promise<unknown>;
  arrayBuffer(): Promise<ArrayBuffer>;
  headers?: { get?(name: string): string | null } | null;
}
interface PublishedFileIndex {
  files: Record<string, unknown> | null | undefined;
  narrowed: boolean;
}
interface LoadedReferencedFiles {
  files: Record<string, string>;
  skipped: number;
  failed: FileReference[];
  bytes: number;
}

const instanceScope = "instance";
const maxProjectTextFiles = 1024;
const maxReferencedFileBytes = 20 * 1024 * 1024;
const maxTotalReferencedBytes = 256 * 1024 * 1024;
const maxDeclarationFiles = 8;
const publishedFileIndexPath = "_files.json";
function parseFileReferences(indexDocument?: { files?: unknown }): FileReferenceList {
  let indexFiles = indexDocument?.files;
  if (!Array.isArray(indexFiles)) return [];
  let fileReferences: FileReferenceList = [],
    droppedCount = 0;
  for (let indexEntry of indexFiles as unknown[]) {
    // 索引条目由 _files.json 写出，下面再用各校验函数确认字段。
    let fileReference = indexEntry as {
      path: string;
      file: string;
      bytes?: unknown;
    };
    if (
      fileReferences.length >= maxProjectTextFiles ||
      fileReference === null ||
      typeof fileReference != "object" ||
      !isProjectTextFilePath(fileReference.path) ||
      !isFullProjectPath(fileReference.file) ||
      (typeof fileReference.bytes == "number" &&
        fileReference.bytes > maxReferencedFileBytes) ||
      fileReferences.some((existingReference: FileReference) => existingReference.path === fileReference.path)
    ) {
      droppedCount++;
      continue;
    }
    fileReferences.push({
      path: fileReference.path,
      file: fileReference.file,
      ...(typeof fileReference.bytes == "number"
        ? {
            bytes: fileReference.bytes,
          }
        : {}),
    });
  }
  return Object.assign(
    fileReferences,
    droppedCount > 0
      ? {
          dropped: droppedCount,
        }
      : {},
  );
}
async function fetchPublishedFileIndex(
  fetchFile: (path: string) => Promise<FetchedFileResponse>,
): Promise<PublishedFileIndex> {
  try {
    let response = await fetchFile(publishedFileIndexPath);
    if (!response.ok)
      return {
        files: response.status === 404 ? null : undefined,
        narrowed: false,
      };
    // 索引文档由发布端写出，下面按实际字段收窄。
    let indexDocument = (await response.json()) as {
        files?: unknown;
        narrowed?: unknown;
      },
      files = indexDocument.files;
    return {
      // 上一行的对象判断确认 files 是非数组对象，可按索引字段读取。
      files:
        files !== null && typeof files == "object" && !Array.isArray(files)
          ? (files as Record<string, unknown>)
          : undefined,
      narrowed: indexDocument.narrowed === true,
    };
  } catch {
    return {
      files: undefined,
      narrowed: false,
    };
  }
}
async function loadReferencedFiles(
  references: FileReference[],
  fetchFile: (path: string) => Promise<FetchedFileResponse>,
  alreadyLoadedBytes = 0,
): Promise<LoadedReferencedFiles> {
  let loadedFiles: Record<string, string> = {},
    downloadsByUrl: Map<string, Promise<void | ArrayBuffer>> = new Map(),
    failedReferences: FileReference[] = [],
    loadedBytes = alreadyLoadedBytes,
    budgetSkippedCount = 0,
    nextReferenceIndex = 0,
    loadReference: (reference: FileReference) => Promise<void> = async (
      reference: FileReference,
    ): Promise<void> => {
      let remainingBudget = () =>
        maxTotalReferencedBytes - loadedBytes;
      if ((reference.bytes ?? 0) > remainingBudget()) return void budgetSkippedCount++;
      let download = downloadsByUrl.get(reference.file);
      download === undefined &&
        ((download = (async (): Promise<ArrayBuffer> => {
          let response = await fetchFile(
            reference.file.startsWith("blob:")
              ? reference.file
              : reference.file.split("/").map(encodeURIComponent).join("/"),
          );
          if (!response.ok) throw new Error("HTTP " + String(response.status));
          let headerBytes = Number(
            response.headers?.get?.("content-length") ?? NaN,
          );
          if (
            headerBytes > maxReferencedFileBytes ||
            headerBytes > remainingBudget()
          )
            throw new Error("over the size budget");
          let receivedBytes = await response.arrayBuffer();
          if (receivedBytes.byteLength > maxReferencedFileBytes)
            throw new Error("over 20 MiB");
          return receivedBytes;
        })().catch((downloadError: unknown): void => {
          console.warn(
            "design (instance files): skipping a listed file \u2014 " +
              (downloadError instanceof Error ? downloadError.message : String(downloadError)),
          );
        })),
        downloadsByUrl.set(reference.file, download));
      // 上一行的分支保证 download 已有值（新发起或命中缓存）。
      let fileBytes = await (download as Promise<void | ArrayBuffer>);
      if (fileBytes === undefined) return void failedReferences.push(reference);
      if (fileBytes.byteLength > remainingBudget()) return void budgetSkippedCount++;
      loadedFiles[reference.path] = new TextDecoder().decode(fileBytes);
      loadedBytes += fileBytes.byteLength;
    },
    loadNextReferences: () => Promise<void> = async (): Promise<void> => {
      for (; nextReferenceIndex < references.length; ) await loadReference(references[nextReferenceIndex++]);
    };
  await Promise.all(
    Array.from(
      {
        length: Math.min(4, references.length),
      },
      loadNextReferences,
    ),
  );
  return {
    files: loadedFiles,
    skipped: budgetSkippedCount + failedReferences.length,
    failed: failedReferences,
    bytes: loadedBytes,
  };
}
export {
  fetchPublishedFileIndex,
  publishedFileIndexPath as FilesJsonValue,
  instanceScope as InstanceValue,
  loadReferencedFiles,
  parseFileReferences,
  maxProjectTextFiles as PlatformFileReferencesLimit,
  maxDeclarationFiles,
  maxReferencedFileBytes as PlatformFileReferencesResolvedValue,
};
