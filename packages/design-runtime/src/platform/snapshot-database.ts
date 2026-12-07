/** Restored application module; prepare first, initialize in original order. */
import type { DataRecord } from "../contracts/storage";
import { resolveDatabaseCapability } from "./database-adapter";
import type {
  DatabaseCapability,
  DatabaseCollectionSnapshot,
  DatabaseDocumentReference,
  DatabaseDocumentSnapshot,
  DatabaseLease,
  DatabaseSnapshotMetadata,
} from "./database-adapter";
import { stringifyCanonicalIndex } from "./index-state";
import { migrationMetadataPath } from "./project-paths";
import { sha256 } from "./sha256";

const MAX_PUBLISH_BUNDLE_BYTES = 15 * 1024 * 1024;
const PUBLISH_BUNDLE_EXPIRY_MS = 5 * 6e4;
const MAX_SNAPSHOT_COLLECTION_DOCS = 1e3;
var readPortVersion: string;
const SNAPSHOT_MAX_CACHE_RETRIES = 5;
const SNAPSHOT_CACHE_RETRY_DELAY_MS = 400;
/** 发布索引里记录的元数据：版本与按路径索引的文档、文件哈希。 */
export interface PublishedIndexMetadata {
  v: 1 | 2;
  documents: Record<string, unknown>;
  files: Record<string, { sha256?: string } | undefined>;
}
/** 快照适配器读到的一条记录：路径与整篇数据。 */
export interface SnapshotDatabaseEntry {
  path: string;
  data: DataRecord;
}
/** 快照数据库适配器：按集合列举、按路径读写，并支持租约与订阅。 */
export interface SnapshotDatabaseAdapter {
  list(collectionPath: string): Promise<SnapshotDatabaseEntry[]>;
  get(documentPath: string): Promise<SnapshotDatabaseEntry | null>;
  update(documentPath: string, changes: DataRecord): Promise<void>;
  set(documentPath: string, data: DataRecord): Promise<void>;
  acquire(documentPath: string, leaseOptions?: unknown): Promise<DatabaseLease | "unsupported">;
  watch(collectionPath: string, onChange: (paths?: string[]) => void): () => void;
}
function hashCanonicalIndex(index?: unknown): Promise<string> {
  return sha256(
    stringifyCanonicalIndex(index === undefined ? null : index),
  );
}
function parsePublishedIndexMetadata(text: string | null): PublishedIndexMetadata | null {
  if (text === null) return null;
  try {
    let value: { v?: unknown; documents?: unknown; files?: unknown } | null = JSON.parse(text),
      callback = (candidate?: unknown): boolean =>
        typeof candidate == "object" && candidate !== null && !Array.isArray(candidate);
    // 运行时保证：v 已限定为 1/2，documents 与 files 已由 callback 确认是非数组对象。
    return value !== null &&
      (value.v === 1 || value.v === 2) &&
      callback(value.documents) &&
      callback(value.files)
      ? (value as PublishedIndexMetadata)
      : null;
  } catch {
    return null;
  }
}
async function readServerSnapshot<T extends { metadata?: DatabaseSnapshotMetadata }>(
  readSnapshot: () => Promise<T>,
): Promise<T> {
  for (let index = 0; ; index++) {
    let value: T = await readSnapshot();
    if (
      value.metadata?.fromCache !== true &&
      value.metadata?.hasPendingWrites !== true
    )
      return value;
    if (index + 1 >= SNAPSHOT_MAX_CACHE_RETRIES)
      throw Object.assign(
        new Error("the store answered from its cache only"),
        {
          code: "not_authoritative",
        },
      );
    await new Promise<void>((resolve) => {
      setTimeout(resolve, SNAPSHOT_CACHE_RETRY_DELAY_MS);
    });
  }
}
function createSnapshotDatabaseAdapter(database: DatabaseCapability): SnapshotDatabaseAdapter {
  return {
    async list(collectionPath: string): Promise<SnapshotDatabaseEntry[]> {
      let value: DatabaseCollectionSnapshot = await readServerSnapshot(
          () =>
            database
              .collection(collectionPath)
              .limit(MAX_SNAPSHOT_COLLECTION_DOCS)
              .get(),
        ),
        items: SnapshotDatabaseEntry[] = [];
      for (let doc of value.docs)
        doc.exists &&
          items.push({
            path: collectionPath + "/" + doc.id,
            data: {
              ...(doc.data() ?? {}),
            },
          });
      return items;
    },
    async get(documentPath: string): Promise<SnapshotDatabaseEntry | null> {
      let value: DatabaseDocumentSnapshot = await readServerSnapshot(
        () => database.doc(documentPath).get(),
      );
      return value.exists
        ? {
            path: documentPath,
            data: {
              ...(value.data() ?? {}),
            },
          }
        : null;
    },
    async update(documentPath: string, changes: DataRecord): Promise<void> {
      await database.doc(documentPath).update({
        ...changes,
      });
    },
    async set(documentPath: string, data: DataRecord): Promise<void> {
      await database.doc(documentPath).set({
        ...data,
      });
    },
    async acquire(documentPath: string, leaseOptions?: unknown): Promise<DatabaseLease | "unsupported"> {
      let value: DatabaseDocumentReference = database.doc(documentPath);
      if (typeof value.acquire != "function") return "unsupported";
      let lease: DatabaseLease = await value.acquire(leaseOptions);
      return {
        acquired: lease.acquired === true,
        ...(typeof lease.expiresAt == "string"
          ? {
              expiresAt: lease.expiresAt,
            }
          : {}),
      };
    },
    watch(collectionPath: string, onChange: (paths?: string[]) => void) {
      let flag = true,
        value: (() => void) | undefined,
        callback = (snapshot: DatabaseCollectionSnapshot): string[] | undefined => {
          try {
            return snapshot
              .docChanges?.()
              .map(
                (change) => collectionPath + "/" + change.doc.id,
              );
          } catch {
            return;
          }
        };
      try {
        value = database
          .collection(collectionPath)
          .limit(MAX_SNAPSHOT_COLLECTION_DOCS)
          .onSnapshot(
            (snapshot: DatabaseCollectionSnapshot) => {
              flag ? (flag = false) : onChange(callback(snapshot));
            },
            () => {},
          );
      } catch {
        value = undefined;
      }
      return () => {
        try {
          value?.();
        } catch {}
      };
    },
  };
}
async function getSnapshotDatabaseAdapter(): Promise<SnapshotDatabaseAdapter | null> {
  let value: DatabaseCapability | null = await resolveDatabaseCapability();
  return value === null ? null : createSnapshotDatabaseAdapter(value);
}
export {
  createSnapshotDatabaseAdapter,
  getSnapshotDatabaseAdapter,
  hashCanonicalIndex,
  MAX_PUBLISH_BUNDLE_BYTES,
  MAX_SNAPSHOT_COLLECTION_DOCS,
  parsePublishedIndexMetadata,
  PUBLISH_BUNDLE_EXPIRY_MS,
  readPortVersion,
  readServerSnapshot,
  SNAPSHOT_CACHE_RETRY_DELAY_MS,
  SNAPSHOT_MAX_CACHE_RETRIES,
};
export function installPlatformSnapshotDatabase(): () => void {
  return () => {
    readPortVersion = migrationMetadataPath;
  };
}
