/** Restored application module; prepare first, initialize in original order. */
import type { PortFileEntry, PublishOptions, PublishResult } from "./design-files-port";
import { createDesignDatabaseCodec, DESIGN_SYSTEM_DOCUMENT_PATH, type DatabaseDesignIndex, type DatabaseEntry, type DatabaseTree } from "./database-codec";
import { INDEX_LEFT_OUT_KEY } from "./design-index";
import { BoardsValue, encodeStorePathSegment, FilesValue, isArtboardFile, NotesValue, designMetadataPath as designMetadataPath, designSourceDocumentPath as designSourceDocumentPath, splitPublishBatches } from "./file-content";
import { projectMetadataPaths, projectPathPrefix } from "./project-paths";
import { MAX_SNAPSHOT_COLLECTION_DOCS, type SnapshotDatabaseAdapter, type SnapshotDatabaseEntry } from "./snapshot-database";
import { CreatedOnFilesValue } from "./storage-migration";

/** 转换用到的文件端口：发布时既接受规范化条目，也接受原始文本（运行时同样接受）。 */
export interface DesignConversionFilePort {
  publish(
    files: Record<string, string | PortFileEntry>,
    options?: PublishOptions,
  ): Promise<PublishResult>;
}
/** 数据库转文件时可由调用方注入的依赖。 */
export interface DesignConversionOptions {
  listing?: Record<string, unknown> | null;
  firstReadLimitMs?: number;
  canWrite(): Promise<boolean>;
  store(): Promise<SnapshotDatabaseAdapter | null>;
  holdOff?: string;
  readBlob(url: string): Promise<string>;
  defaultTitle?: string;
  now?(): Date;
  port(): DesignConversionFilePort;
}
/** 未转换：原因说明，以及是否已经越过元数据读取。 */
export interface DesignConversionSkip {
  did: "nothing";
  why: string;
  reason?: string;
  pastMeta?: true;
}
/** 已把旧数据库恢复成文件。 */
export interface DesignConversionRestored {
  did: "restored";
  files: number;
}
export type DesignConversionResult = DesignConversionSkip | DesignConversionRestored;

const DESIGN_CONVERSION_TIMEOUT_MS = 5e3;
const NONCOPYABLE_PUBLISH_ERRORS = new Set(["too_large", "read_only_path"]);
const noDesignConversion = (
  reason?: string,
  isPastMetadata = false,
): DesignConversionSkip => ({
  did: "nothing",
  why: "not-copied",
  reason: reason,
  ...(isPastMetadata
    ? {
        pastMeta: true,
      }
    : {}),
});
async function convertDatabaseDesignToFiles(
  conversionOptions: DesignConversionOptions,
): Promise<DesignConversionResult> {
  let initialReadTimer: ReturnType<typeof setTimeout> | undefined,
    didReadMetadata: boolean = false;
  try {
    if (conversionOptions.listing === undefined || conversionOptions.listing === null)
      return {
        did: "nothing",
        why: "list-unread",
      };
    let publishedPaths = Object.keys(conversionOptions.listing ?? {}).filter(
      (path: string): boolean =>
        path.startsWith(projectPathPrefix),
    );
    if (publishedPaths.includes(projectMetadataPaths.design))
      return {
        did: "nothing",
        why: "has-index",
      };
    let initialReadLimitMs: number =
        conversionOptions.firstReadLimitMs ?? DESIGN_CONVERSION_TIMEOUT_MS,
      readDeadline = new Promise<never>(
        (_resolve, reject) => {
          initialReadTimer = setTimeout(
            (): void =>
              reject(
                new Error(
                  "no answer within " +
                    String(initialReadLimitMs) +
                    " ms (may I write, the store, or its first read)",
                ),
              ),
            initialReadLimitMs,
          );
        },
      ),
      beforeReadDeadline = <T,>(operation: Promise<T>): Promise<T> =>
        Promise.race([operation, readDeadline]);
    if (!(await beforeReadDeadline(conversionOptions.canWrite())))
      return {
        did: "nothing",
        why: "cannot-write",
      };
    let databaseStore: SnapshotDatabaseAdapter | null = await beforeReadDeadline(conversionOptions.store());
    if (databaseStore === null)
      return {
        did: "nothing",
        why: "no-store",
      };
    let metadataEntry: SnapshotDatabaseEntry | null = await beforeReadDeadline(
      databaseStore.get(designMetadataPath),
    );
    clearTimeout(initialReadTimer);
    if (metadataEntry === null)
      return {
        did: "nothing",
        why: "store-empty",
      };
    didReadMetadata = true;
    if (metadataEntry.data.v !== 2)
      return noDesignConversion(
        "design/meta is not the layout this copy knows",
      );
    if (conversionOptions.holdOff !== undefined)
      return noDesignConversion(conversionOptions.holdOff, true);
    let entriesByPath: Map<string, DatabaseEntry> = new Map([
      [designMetadataPath, metadataEntry],
    ]);
    for (let metadataPath of [
      DESIGN_SYSTEM_DOCUMENT_PATH,
      designSourceDocumentPath,
    ]) {
      let entry: SnapshotDatabaseEntry | null = await databaseStore.get(metadataPath);
      entry !== null && entriesByPath.set(entry.path, entry);
    }
    for (let collectionPath of [
      BoardsValue,
      FilesValue,
      NotesValue,
    ]) {
      let collectionEntries: SnapshotDatabaseEntry[] = await databaseStore.list(collectionPath);
      if (collectionEntries.length >= MAX_SNAPSHOT_COLLECTION_DOCS)
        return noDesignConversion(
          "the store holds " +
            String(MAX_SNAPSHOT_COLLECTION_DOCS) +
            " " +
            collectionPath +
            " or more",
        );
      for (let entry of collectionEntries)
        entry.path.startsWith(collectionPath + "/") &&
          !entry.path.slice(collectionPath.length + 1).includes("/") &&
          entriesByPath.set(entry.path, entry);
    }
    // 运行时保证：Array.isArray 已确认 boardOrder 是数组。
    for (let orderedBoardName of (Array.isArray(metadataEntry.data.boardOrder)
      ? metadataEntry.data.boardOrder
      : []) as unknown[]) {
      let boardEntryPath =
        typeof orderedBoardName == "string"
          ? BoardsValue +
            "/" +
            encodeStorePathSegment(orderedBoardName)
          : undefined;
      if (boardEntryPath !== undefined && !entriesByPath.has(boardEntryPath)) {
        let boardEntry: SnapshotDatabaseEntry | null = await databaseStore.get(boardEntryPath);
        boardEntry !== null && entriesByPath.set(boardEntry.path, boardEntry);
      }
    }
    let codec = createDesignDatabaseCodec({
        readBlob: conversionOptions.readBlob,
        ...(conversionOptions.defaultTitle !== undefined
          ? {
              defaultTitle: conversionOptions.defaultTitle,
            }
          : {}),
      }),
      convertedTree: DatabaseTree = await codec.toTree(entriesByPath);
    if (Object.keys(convertedTree.index.boards).length === 0)
      return {
        did: "nothing",
        why: "store-empty",
      };
    let unmatchedArtboard = publishedPaths.find(
      (path: string): boolean =>
        isArtboardFile(path) && !convertedTree.files.has(path),
    );
    if (unmatchedArtboard !== undefined)
      return {
        did: "nothing",
        why: "other-files",
        reason:
          unmatchedArtboard +
          " is an artboard the old store does not hold; nothing was changed",
      };
    let convertedIndex: DatabaseDesignIndex = {
      ...convertedTree.index,
      [CreatedOnFilesValue]: {
        v: 1,
        at: (conversionOptions.now?.() ?? new Date()).toISOString(),
      },
    };
    delete convertedIndex[INDEX_LEFT_OUT_KEY];
    let filePort: DesignConversionFilePort = conversionOptions.port(),
      unpublishedFiles: Record<string, PortFileEntry> = Object.fromEntries(
        [...convertedTree.files].filter(
          ([path]: [string, PortFileEntry]) => !publishedPaths.includes(path),
        ),
      ),
      publishedFileCount = 0;
    // 运行时保证：splitPublishBatches 从上面 PortFileEntry 映射里切出的批次仍是该映射。
    for (let batch of splitPublishBatches(
      unpublishedFiles,
      () => false,
    ) as Record<string, PortFileEntry>[]) {
      let batchEntries = Object.entries(batch);
      for (
        let attemptIndex = 0;
        attemptIndex < 2 && batchEntries.length > 0;
        attemptIndex += 1
      ) {
        let publishResult: PublishResult = await filePort.publish(
          Object.fromEntries(batchEntries),
          {
            ifMatch: Object.fromEntries(
              batchEntries.map(([path]) => [path, null]),
            ),
          },
        );
        if (publishResult.ok) {
          if (publishResult.preconditionsChecked !== true)
            return noDesignConversion(
              "the host did not check the conditions of a save",
              true,
            );
          publishedFileCount += batchEntries.length;
          break;
        }
        let conflictPaths = new Set(
          (publishResult.paths ?? []).map((conflict: { path: string }): string => conflict.path),
        );
        if (publishResult.code !== "conflict" || conflictPaths.size === 0 || attemptIndex === 1)
          return noDesignConversion(
            "content: " + publishResult.code,
            !NONCOPYABLE_PUBLISH_ERRORS.has(publishResult.code),
          );
        batchEntries = batchEntries.filter(
          ([path]) => !conflictPaths.has(path),
        );
      }
    }
    let indexPublishResult: PublishResult = await filePort.publish(
      {
        [projectMetadataPaths.design]: codec.serializeIndex(convertedIndex),
      },
      {
        ifMatch: {
          [projectMetadataPaths.design]: null,
        },
      },
    );
    return indexPublishResult.ok
      ? {
          did: "restored",
          files: publishedFileCount + 1,
        }
      : indexPublishResult.code === "conflict"
        ? {
            did: "nothing",
            why: "someone-else-finished",
          }
        : noDesignConversion("index: " + indexPublishResult.code, true);
  } catch (conversionError) {
    // 运行时保证：非 Error 的值按可选的 message 读取，原始逻辑同样允许它为空。
    return noDesignConversion(
      conversionError instanceof Error
        ? conversionError.message
        : typeof (conversionError as { message?: unknown } | undefined)?.message == "string"
          ? String((conversionError as { message?: unknown }).message)
          : String(conversionError),
      didReadMetadata,
    );
  } finally {
    clearTimeout(initialReadTimer);
  }
}
export {
  convertDatabaseDesignToFiles,
  DESIGN_CONVERSION_TIMEOUT_MS,
  noDesignConversion,
  NONCOPYABLE_PUBLISH_ERRORS,
};
