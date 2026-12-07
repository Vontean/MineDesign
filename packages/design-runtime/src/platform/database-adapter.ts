/** Restored application module; prepare first, initialize in original order. */
import type { DataRecord } from "../contracts/storage";
import type { RuntimeHost } from "../contracts/host";
import { requestHostCapability } from "./host-capabilities";

/** 归一化后的数据库错误：稳定错误码与说明。 */
export interface DatabaseError {
  code: string;
  message: string;
}
/** 快照元信息：是否来自本地缓存、是否还有待同步写入。 */
export interface DatabaseSnapshotMetadata {
  fromCache?: boolean;
  hasPendingWrites?: boolean;
}
/** 单个文档快照；集合与单文档读取都返回这一形状。 */
export interface DatabaseDocumentSnapshot {
  id: string;
  exists?: boolean;
  metadata?: DatabaseSnapshotMetadata;
  data(): DataRecord | undefined;
}
/** 集合快照里的一次文档变化。 */
export interface DatabaseDocumentChange {
  type: string;
  doc: DatabaseDocumentSnapshot;
}
/** 集合查询结果。 */
export interface DatabaseCollectionSnapshot {
  docs: DatabaseDocumentSnapshot[];
  docChanges(): DatabaseDocumentChange[];
  metadata?: DatabaseSnapshotMetadata;
}
/** 租约的取得结果。 */
export interface DatabaseLease {
  acquired: boolean;
  expiresAt?: string;
}
/** 单个文档的读写入口。 */
export interface DatabaseDocumentReference {
  get(): Promise<DatabaseDocumentSnapshot>;
  set(data: DataRecord): Promise<unknown>;
  update(data: DataRecord): Promise<unknown>;
  delete(): Promise<unknown>;
  acquire?(leaseOptions?: unknown): Promise<DatabaseLease>;
}
/** 集合查询：限制条数后读取或订阅。 */
export interface DatabaseQuery {
  limit(limit: number): DatabaseQuery;
  get(): Promise<DatabaseCollectionSnapshot>;
  onSnapshot(
    onNext: (snapshot: DatabaseCollectionSnapshot) => void,
    onError?: (error: unknown) => void,
  ): () => void;
}
/** 集合入口。 */
export interface DatabaseCollection {
  limit(limit: number): DatabaseQuery;
}
/** 宿主数据库能力（Firestore 风格）。 */
export interface DatabaseCapability {
  doc(path: string): DatabaseDocumentReference;
  collection(path: string): DatabaseCollection;
}
/** 实时适配器里一次文档变化；与文件端口的远端变化形状对应。 */
export interface RealtimeDatabaseChange {
  type: string;
  path: string;
  data?: DataRecord;
}
/** 订阅首帧的元信息。 */
export interface RealtimeDatabaseSnapshotInfo {
  initial: boolean;
  fromCache: boolean;
  hasPendingWrites: boolean;
}
/** 实时适配器的对外接口。 */
export interface RealtimeDatabaseAdapter {
  subscribe(
    collectionPath: string,
    onChanges: (changes: RealtimeDatabaseChange[], info: RealtimeDatabaseSnapshotInfo) => void,
    onError: (error: DatabaseError) => void,
  ): () => void;
  set(documentPath: string, documentFields: DataRecord): Promise<void>;
  update(documentPath: string, fieldUpdates: DataRecord): Promise<void>;
  del(documentPath: string): Promise<void>;
}

const MAX_DATABASE_COLLECTION_DOCS = 1e3;
const KNOWN_DATABASE_ERROR_CODES = [
  "invalid_argument",
  "resource_exhausted",
  "quota_exceeded",
  "unavailable",
  "revoked",
  "not_granted",
  "capability_disabled",
  "capability_removed",
  "transform_error",
];
const DATABASE_ACCESS_DENIED_CODES = [
  "revoked",
  "not_granted",
  "capability_disabled",
  "capability_removed",
];
function normalizeDatabaseError(error?: unknown): DatabaseError {
  // 运行时保证：typeof 判断后才按记录读取，其他输入用空记录兜底。
  let record: Record<string, unknown> =
      typeof error == "object" && error !== null ? (error as Record<string, unknown>) : {},
    isDatabaseTypeError: boolean =
      record.name === "TypeError" &&
      typeof record.message == "string" &&
      record.message.startsWith("db "),
    code: string =
      typeof record.code == "string" &&
      KNOWN_DATABASE_ERROR_CODES.includes(record.code)
        ? record.code
        : isDatabaseTypeError
          ? "invalid_argument"
          : "unavailable",
    message: string =
      typeof record.message == "string"
        ? record.message
        : error instanceof Error
          ? error.message
          : String(code);
  return {
    code: code,
    message: message,
  };
}
function isDatabaseCapability(capability?: unknown): capability is DatabaseCapability {
  return (
    typeof capability == "object" &&
    capability !== null &&
    // 运行时保证：前两项已确认 capability 是非空对象，可以按名字读取成员。
    typeof (capability as Record<string, unknown>).doc == "function" &&
    typeof (capability as Record<string, unknown>).collection == "function"
  );
}
async function resolveDatabaseCapability(): Promise<DatabaseCapability | null> {
  // MineDesign: the host is globalThis.designHost (packages/design/src/editor/design-host.ts), not globalThis.claude.
  let designHost: RuntimeHost | undefined = (globalThis).designHost;
  try {
    if (typeof designHost?.use == "function") {
      let capability = await requestHostCapability("db");
      return isDatabaseCapability(capability) ? capability : null;
    }
  } catch {
    return null;
  }
  // 运行时保证：isDatabaseCapability 已确认 db 带 doc/collection 方法。
  return isDatabaseCapability(designHost?.db) ? (designHost.db as DatabaseCapability) : null;
}
function createRealtimeDatabaseAdapter(database: DatabaseCapability): RealtimeDatabaseAdapter {
  return {
    subscribe(
      collectionPath: string,
      onChanges: (changes: RealtimeDatabaseChange[], info: RealtimeDatabaseSnapshotInfo) => void,
      onError: (error: DatabaseError) => void,
    ): () => void {
      let isFirstSnapshot = true,
        unsubscribe: (() => void) | undefined;
      try {
        unsubscribe = database
          .collection(collectionPath)
          .limit(MAX_DATABASE_COLLECTION_DOCS)
          .onSnapshot(
            (snapshot: DatabaseCollectionSnapshot) => {
              let changes: RealtimeDatabaseChange[] = [];
              for (let documentChange of snapshot.docChanges()) {
                let documentPath = collectionPath + "/" + documentChange.doc.id;
                documentChange.type === "removed"
                  ? changes.push({
                      type: "removed",
                      path: documentPath,
                    })
                  : changes.push({
                      type: documentChange.type,
                      path: documentPath,
                      data: documentChange.doc.data() ?? {},
                    });
              }
              let isInitialSnapshot = isFirstSnapshot;
              isFirstSnapshot = false;
              onChanges(changes, {
                initial: isInitialSnapshot,
                fromCache: snapshot.metadata?.fromCache === true,
                hasPendingWrites: snapshot.metadata?.hasPendingWrites === true,
              });
            },
            (snapshotError?: unknown): void =>
              onError(normalizeDatabaseError(snapshotError)),
          );
      } catch (subscriptionError) {
        queueMicrotask(
          (): void => onError(normalizeDatabaseError(subscriptionError)),
        );
      }
      return () => {
        try {
          unsubscribe?.();
        } catch {}
      };
    },
    async set(documentPath: string, documentFields: DataRecord): Promise<void> {
      try {
        await database.doc(documentPath).set({
          ...documentFields,
        });
      } catch (writeError) {
        throw normalizeDatabaseError(writeError);
      }
    },
    async update(documentPath: string, fieldUpdates: DataRecord): Promise<void> {
      try {
        await database.doc(documentPath).update({
          ...fieldUpdates,
        });
      } catch (updateError) {
        throw normalizeDatabaseError(updateError);
      }
    },
    async del(documentPath: string): Promise<void> {
      try {
        await database.doc(documentPath).delete();
      } catch (deletionError) {
        throw normalizeDatabaseError(deletionError);
      }
    },
  };
}
async function getRealtimeDatabaseAdapter(): Promise<RealtimeDatabaseAdapter | null> {
  let capability: DatabaseCapability | null = await resolveDatabaseCapability();
  return capability === null ? null : createRealtimeDatabaseAdapter(capability);
}
export {
  createRealtimeDatabaseAdapter,
  DATABASE_ACCESS_DENIED_CODES,
  getRealtimeDatabaseAdapter,
  isDatabaseCapability,
  KNOWN_DATABASE_ERROR_CODES,
  MAX_DATABASE_COLLECTION_DOCS,
  normalizeDatabaseError,
  resolveDatabaseCapability,
};
