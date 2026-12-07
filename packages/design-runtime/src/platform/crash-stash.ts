/** Restored application module; prepare first, initialize in original order. */
import type { PortFileEntry } from "./design-files-port";
import { getCurrentUserId } from "./user-capabilities";

interface CrashStashEdit {
  path: string;
  text: string | null;
  base: string | null;
}
interface CrashStashEntry {
  key: string;
  artifactId: string;
  viewerId: string;
  tabId: string;
  createdAt: number;
  at: number;
  version: string;
  edits: CrashStashEdit[];
  chars: number;
}
interface CrashStashHead {
  key: string;
  at: number;
}
type CrashStashOffer = Pick<CrashStashEntry, "createdAt" | "at" | "version" | "edits">;
interface CrashStashStorage {
  all(): Promise<unknown[]>;
  put(entry: CrashStashEntry): Promise<void>;
  delete(key: string): Promise<void>;
}
interface CrashStash {
  put(edits: CrashStashEdit[], version: string): Promise<boolean>;
  read(): Promise<CrashStashOffer | undefined>;
  clear(): Promise<void>;
  clearOffered(): Promise<void>;
  clearArtifact(): Promise<void>;
  purgeOtherViewers(): Promise<void>;
}
interface CrashStashWireValue {
  key?: unknown;
  artifactId?: unknown;
  viewerId?: unknown;
  createdAt?: unknown;
  at?: unknown;
  chars?: unknown;
  edits?: unknown;
}
interface IndexedCrashStashOptions {
  indexedDB?: IDBFactory;
  viewerId?: unknown;
  artifactId?: string;
  tabId?: string;
  now?: () => number;
  liveTabs?: () => Promise<Set<string>>;
}
const CRASH_STASH_TTL_MS = 4320 * 60 * 1e3;
const CRASH_STASH_RETENTION_LABEL: string = "3 days";
const MAX_CRASH_STASH_EDITS_PER_ENTRY = 64;
const MAX_CRASH_STASH_ENTRY_CHARS = 1e6;
const MAX_CRASH_STASH_CHARS = 2e6;
const crashStashKey: (artifactId: string, viewerId?: string, tabId?: string) => string = (
  artifactId?: string,
  viewerId?: string | undefined,
  tabId?: string,
) => [artifactId, viewerId, tabId].join("\0");
const crashStashEditSize: (edit: CrashStashEdit) => number = (edit: CrashStashEdit): number =>
  edit.path.length + (edit.text?.length ?? 0);
const baseArtifactIdentity: (artifactId: string) => string = (artifactId: string): string => artifactId.split("#")[0];
const isCrashStashEntry: (entry: unknown) => entry is CrashStashEntry = (entry: unknown): entry is CrashStashEntry =>
  // 断言只用于读取未校验对象的字段，字段随后逐项做 typeof / 数组校验。
  typeof (entry as CrashStashWireValue | null | undefined)?.key == "string" &&
  typeof (entry as CrashStashWireValue).artifactId == "string" &&
  typeof (entry as CrashStashWireValue).viewerId == "string" &&
  Number.isFinite((entry as CrashStashWireValue).createdAt) &&
  Number.isFinite((entry as CrashStashWireValue).at) &&
  Number.isFinite((entry as CrashStashWireValue).chars) &&
  ((entry as CrashStashWireValue).chars as number) >= 0 &&
  Array.isArray((entry as CrashStashWireValue).edits) &&
  ((entry as CrashStashWireValue).edits as unknown[]).every(
    (edit: unknown) =>
      typeof (edit as Partial<CrashStashEdit> | null | undefined)?.path == "string" &&
      (typeof (edit as Partial<CrashStashEdit>).text == "string" ||
        (edit as Partial<CrashStashEdit>).text === null) &&
      (typeof (edit as Partial<CrashStashEdit>).base == "string" ||
        (edit as Partial<CrashStashEdit>).base === null),
  );
const CRASH_STASH_DATABASE = "appifact-crash-stash";
const CRASH_STASH_STORE = "entries";
const ARTIFACT_VERSION_PATH_PATTERN = /(^|\/)_f\/[^/]+\//;
const CRASH_STASH_LOCK_PREFIX = "appifact-stash-tab:";
const getNavigatorLocks = (): LockManager | undefined => {
  try {
    return (globalThis).navigator?.locks;
  } catch {
    return;
  }
};
function extractPortFileText(portFile?: PortFileEntry | Blob | string | null): string {
  if (portFile === null) return "";
  let content: string | Blob =
    typeof portFile == "object" &&
    !(typeof Blob !== "undefined" && portFile instanceof Blob)
      // 断言用于读取非 Blob 对象上的 content，上一行的 instanceof 已排除 Blob。
      ? (portFile as PortFileEntry).content
      : (portFile as string | Blob);
  return typeof content == "string" ? content : "";
}
function createCrashStash(
  store: CrashStashStorage,
  artifactId: string,
  viewerId: string,
  tabId: string,
  now: () => number,
  getActiveTabs: () => Promise<Set<string>>,
): CrashStash {
  let key: string = crashStashKey(artifactId, viewerId, tabId),
    pending: CrashStashHead[] = [],
    attempt = async <Fallback, Result>(
      fallback: Fallback,
      operation: () => Promise<Result>,
    ): Promise<Fallback | Result> => {
      try {
        return await operation();
      } catch {
        return fallback;
      }
    },
    isSameArtifact: (storedEntry: { artifactId: string }) => boolean = (storedEntry: { artifactId: string }) =>
      baseArtifactIdentity(storedEntry.artifactId) ===
      baseArtifactIdentity(artifactId),
    pruneExpiredEntries = async (): Promise<CrashStashEntry[]> => {
      let unexpiredEntries: CrashStashEntry[] = [];
      for (let storedEntry of (await store.all())) {
        if (
          !isCrashStashEntry(storedEntry) ||
          now() - storedEntry.createdAt > CRASH_STASH_TTL_MS
        ) {
          // 断言用于读取未通过校验对象的 key，上一行已确认 key 是字符串。
          typeof (storedEntry as CrashStashWireValue | null | undefined)?.key == "string" && (await store.delete((storedEntry as { key: string }).key));
          continue;
        }
        unexpiredEntries.push(storedEntry);
      }
      return unexpiredEntries;
    },
    getOtherActiveTabs = async (): Promise<Set<string>> => {
      let activeTabIds: Set<string> = new Set(
        await getActiveTabs().catch(() => new Set<string>()),
      );
      activeTabIds.delete(tabId);
      return activeTabIds;
    };
  return {
    put: (edits: CrashStashEdit[], version: string): Promise<boolean> =>
      attempt(false, async (): Promise<boolean> => {
        if (viewerId === "") return false;
        if (edits.length === 0) {
          await store.delete(key);
          return true;
        }
        let retainedEdits: CrashStashEdit[] = [],
          retainedChars = 0;
        for (let edit of edits)
          retainedEdits.length >= MAX_CRASH_STASH_EDITS_PER_ENTRY ||
            retainedChars + crashStashEditSize(edit) >
              MAX_CRASH_STASH_ENTRY_CHARS ||
            (retainedEdits.push({
              path: edit.path,
              text: edit.text,
              base: edit.base,
            }),
            (retainedChars += crashStashEditSize(edit)));
        let unexpiredEntries: CrashStashEntry[] = await pruneExpiredEntries(),
          otherActiveTabs: Set<string> = await getOtherActiveTabs(),
          otherEntries: CrashStashEntry[] = unexpiredEntries.filter(
            (entry: CrashStashEntry) => entry.key !== key,
          ),
          totalChars: number =
            retainedChars +
            otherEntries.reduce(
              (chars: number, entry: CrashStashEntry): number =>
                chars + entry.chars,
              0,
            );
        for (let evictableEntry of otherEntries
          .filter((entry: CrashStashEntry) => !otherActiveTabs.has(entry.tabId))
          .sort(
            (earlierEntry: CrashStashEntry, laterEntry: CrashStashEntry) =>
              earlierEntry.at - laterEntry.at,
          )) {
          if (totalChars <= MAX_CRASH_STASH_CHARS) break;
          await store.delete(evictableEntry.key);
          totalChars -= evictableEntry.chars;
        }
        if (totalChars > MAX_CRASH_STASH_CHARS) return false;
        let createdAt: number =
          unexpiredEntries.find((entry: CrashStashEntry) => entry.key === key)
            ?.createdAt ?? now();
        await store.put({
          key: key,
          artifactId: artifactId,
          viewerId: viewerId,
          tabId: tabId,
          createdAt: createdAt,
          at: now(),
          version: version,
          edits: retainedEdits,
          chars: retainedChars,
        });
        return retainedEdits.length === edits.length;
      }),
    read: (): Promise<CrashStashOffer | undefined> =>
      attempt(undefined, async (): Promise<CrashStashOffer | undefined> => {
        if (viewerId === "") return;
        let otherActiveTabs: Set<string> = await getOtherActiveTabs(),
          recoverableEntries: CrashStashEntry[] = (await pruneExpiredEntries())
            .filter(
              (entry: CrashStashEntry) =>
                entry.artifactId === artifactId &&
                entry.viewerId === viewerId &&
                !otherActiveTabs.has(entry.tabId),
            )
            .sort(
              (earlierEntry: CrashStashEntry, laterEntry: CrashStashEntry) =>
                earlierEntry.at - laterEntry.at,
            );
        pending = recoverableEntries.map(
          (entry: CrashStashEntry): CrashStashHead => ({
            key: entry.key,
            at: entry.at,
          }),
        );
        let entries: Map<string, CrashStashEdit> = new Map();
        for (let entry of recoverableEntries)
          for (let edit of entry.edits)
            entries.set(edit.path, edit);
        if (entries.size === 0) return;
        let latestEntry: CrashStashEntry = recoverableEntries[recoverableEntries.length - 1];
        return {
          createdAt: Math.min(
            ...recoverableEntries.map((entry: CrashStashEntry): number => entry.createdAt),
          ),
          at: latestEntry.at,
          version: latestEntry.version,
          edits: [...entries.values()],
        };
      }),
    clear: (): Promise<void> =>
      attempt(undefined, (): Promise<void> => store.delete(key)),
    clearOffered: (): Promise<void> =>
      attempt(undefined, async (): Promise<void> => {
        let offeredEntries: CrashStashHead[] = pending;
        pending = [];
        let entries: Map<unknown, unknown> = new Map(
          (await store.all()).map(
            (entry: unknown): [unknown, unknown] => [
              (entry as CrashStashWireValue).key,
              (entry as CrashStashWireValue).at,
            ],
          ),
        );
        for (let offeredEntry of offeredEntries)
          entries.get(offeredEntry.key) === offeredEntry.at &&
            (await store.delete(offeredEntry.key));
      }),
    clearArtifact: (): Promise<void> =>
      attempt(undefined, async (): Promise<void> => {
        for (let entry of (await store.all()))
          // 断言用于读取未校验对象的字段，上一行已确认 artifactId 是字符串。
          typeof (entry as CrashStashWireValue | null | undefined)?.artifactId == "string" &&
            isSameArtifact(entry as { artifactId: string }) &&
            (await store.delete((entry as { key: string }).key));
      }),
    purgeOtherViewers: (): Promise<void> =>
      attempt(undefined, async (): Promise<void> => {
        for (let entry of (await pruneExpiredEntries()))
          viewerId !== "" &&
            isSameArtifact(entry) &&
            entry.viewerId !== viewerId &&
            (await store.delete(entry.key));
      }),
  };
}
function awaitIndexedDbRequest<Value>(request: IDBRequest<Value>): Promise<Value> {
  return new Promise<Value>((resolve: (value: Value) => void, reject: (reason: unknown) => void) => {
    request.onsuccess = (): void => resolve(request.result);
    request.onerror = (): void =>
      reject(request.error ?? new Error("indexedDB request failed"));
  });
}
function createIndexedDbStashStore(indexedDb: IDBFactory): CrashStashStorage {
  let databasePromise: Promise<IDBDatabase> | undefined,
    openDatabase: () => Promise<IDBDatabase> = () => (
      (databasePromise ??= new Promise<IDBDatabase>(
        (resolve: (value: IDBDatabase) => void, reject: (reason: unknown) => void): void => {
          let openRequest: IDBOpenDBRequest = indexedDb.open(CRASH_STASH_DATABASE, 1);
          openRequest.onupgradeneeded = () => {
            openRequest.result.createObjectStore(CRASH_STASH_STORE, {
              keyPath: "key",
            });
          };
          openRequest.onsuccess = (): void => resolve(openRequest.result);
          openRequest.onerror = (): void =>
            reject(openRequest.error ?? new Error("indexedDB open failed"));
          openRequest.onblocked = (): void =>
            reject(new Error("indexedDB open blocked"));
        },
      )),
      databasePromise.catch(() => {
        databasePromise = undefined;
      }),
      databasePromise
    ),
    writeToStore = async <Result>(
      createRequest: (store: IDBObjectStore) => IDBRequest<Result>,
    ): Promise<void> => {
      let transaction: IDBTransaction = (await openDatabase()).transaction(
          CRASH_STASH_STORE,
          "readwrite",
        ),
        transactionComplete = new Promise<void>(
          (resolve: () => void, reject: (reason: unknown) => void): void => {
            transaction.oncomplete = (): void => resolve();
            transaction.onerror = (): void =>
              reject(
                transaction.error ?? new Error("indexedDB transaction failed"),
              );
            transaction.onabort = (): void =>
              reject(
                transaction.error ?? new Error("indexedDB transaction aborted"),
              );
          },
        );
      await Promise.all([
        awaitIndexedDbRequest(createRequest(transaction.objectStore(CRASH_STASH_STORE))),
        transactionComplete,
      ]);
    };
  return {
    all: async (): Promise<unknown[]> =>
      awaitIndexedDbRequest(
        (await openDatabase())
          .transaction(CRASH_STASH_STORE, "readonly")
          .objectStore(CRASH_STASH_STORE)
          .getAll(),
      ),
    put: (entry: CrashStashEntry): Promise<void> =>
      writeToStore((objectStore: IDBObjectStore) => objectStore.put(entry)),
    delete: (entryKey: string): Promise<void> =>
      writeToStore((objectStore: IDBObjectStore) => objectStore.delete(entryKey)),
  };
}
function artifactPathIdentity(
  pageLocation: Pick<Location, "pathname"> | undefined = (globalThis).location,
) {
  return (pageLocation?.pathname ?? "").replace(
    ARTIFACT_VERSION_PATH_PATTERN,
    "$1",
  );
}
function trackActiveStashTabs(tabId: string): () => Promise<Set<string>> {
  let locks = getNavigatorLocks();
  return locks === undefined
    ? () => Promise.resolve(new Set<string>())
    : (locks
        .request(
          CRASH_STASH_LOCK_PREFIX + tabId,
          () => new Promise((): void => {}),
        )
        .catch(() => {}),
      async (): Promise<Set<string>> =>
        new Set(
          ((await locks.query()).held ?? [])
            .map((lock: LockInfo): string => lock.name ?? "")
            .filter(
              (lockName: string): boolean =>
                lockName.startsWith(CRASH_STASH_LOCK_PREFIX),
            )
            .map(
              (lockName: string): string =>
                lockName.slice(CRASH_STASH_LOCK_PREFIX.length),
            ),
        ));
}
function createBrowserCrashStash(stashOptions: IndexedCrashStashOptions): CrashStash | null {
  let indexedDb: IDBFactory | undefined;
  try {
    indexedDb = stashOptions.indexedDB ?? (globalThis).indexedDB;
  } catch {
    indexedDb = undefined;
  }
  if (indexedDb === undefined || typeof stashOptions.viewerId != "string")
    return null;
  let tabId: string = stashOptions.tabId ?? crypto.randomUUID();
  return createCrashStash(
    createIndexedDbStashStore(indexedDb),
    stashOptions.artifactId ?? artifactPathIdentity(),
    stashOptions.viewerId,
    tabId,
    stashOptions.now ?? Date.now,
    stashOptions.liveTabs ?? trackActiveStashTabs(tabId),
  );
}
async function restoreBrowserCrashStash(
  suffix = "",
): Promise<CrashStash | null> {
  let viewerId: string = (await getCurrentUserId()) ?? "",
    stash: CrashStash | null = createBrowserCrashStash({
      viewerId: viewerId,
      artifactId:
        artifactPathIdentity() + (suffix === "" ? "" : "#" + suffix),
    });
  await stash?.purgeOtherViewers();
  return stash;
}
export {
  ARTIFACT_VERSION_PATH_PATTERN,
  artifactPathIdentity,
  awaitIndexedDbRequest,
  baseArtifactIdentity,
  CRASH_STASH_DATABASE,
  CRASH_STASH_LOCK_PREFIX,
  CRASH_STASH_RETENTION_LABEL,
  CRASH_STASH_STORE,
  CRASH_STASH_TTL_MS,
  crashStashEditSize,
  crashStashKey,
  createBrowserCrashStash,
  createCrashStash,
  createIndexedDbStashStore,
  extractPortFileText,
  getNavigatorLocks,
  isCrashStashEntry,
  MAX_CRASH_STASH_CHARS,
  MAX_CRASH_STASH_EDITS_PER_ENTRY,
  MAX_CRASH_STASH_ENTRY_CHARS,
  restoreBrowserCrashStash,
  trackActiveStashTabs,
};
