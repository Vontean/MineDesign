/** Restored application module; prepare first, initialize in original order. */
import type { DataRecord } from "../contracts/storage";
import type { ParsedDocumentStash } from "./document-store";
import type { DocumentStashPort, ReadOnlyFlagPort } from "./document-store";
import { normalizeArtifactPath } from "./edit-count";

const readOnlyDocumentMessage =
  "You can view this artifact but not edit it. Saving needs write access from an owner.";
const documentStashStoragePrefix = "appifact-stash/";
const readOnlyStashStoragePrefix = "appifact-ro/";
function getDocumentStashKey(artifactPath: string): string {
  return (
    documentStashStoragePrefix + normalizeArtifactPath(artifactPath)
  );
}
function createSessionStorageAdapter(storageKey: string): DocumentStashPort {
  return {
    read() {
      try {
        return sessionStorage.getItem(storageKey);
      } catch {
        return null;
      }
    },
    write(serializedStash: string) {
      try {
        sessionStorage.setItem(storageKey, serializedStash);
        return true;
      } catch {
        return false;
      }
    },
    clear() {
      try {
        sessionStorage.removeItem(storageKey);
      } catch {}
    },
  };
}
function createDocumentStash(): DocumentStashPort {
  return createSessionStorageAdapter(getDocumentStashKey(location.pathname));
}
function readReadOnlyStash(): string | null {
  let serializedStash = createReadOnlyStash().read();
  return serializedStash !== null && serializedStash.length > 0 ? serializedStash : null;
}
function createReadOnlyStash(): DocumentStashPort {
  return typeof location === "undefined"
    ? {
        read: () => null,
        write: () => false,
        clear: () => {},
      }
    : createSessionStorageAdapter(
        readOnlyStashStoragePrefix +
          getDocumentStashKey(location.pathname).slice(
            documentStashStoragePrefix.length,
          ),
      );
}
function hashDocumentState(serializedState: string): string {
  let lowHash = 3735928559,
    highHash = 1103547991;
  for (let index = 0; index < serializedState.length; index++) {
    let characterCode = serializedState.charCodeAt(index);
    lowHash = Math.imul(lowHash ^ characterCode, 2654435761);
    highHash = Math.imul(highHash ^ characterCode, 1597334677);
  }
  lowHash =
    Math.imul(lowHash ^ (lowHash >>> 16), 2246822507) ^
    Math.imul(highHash ^ (highHash >>> 13), 3266489909);
  highHash =
    Math.imul(highHash ^ (highHash >>> 16), 2246822507) ^
    Math.imul(lowHash ^ (lowHash >>> 13), 3266489909);
  return (
    (highHash >>> 0).toString(16).padStart(8, "0") +
    (lowHash >>> 0).toString(16).padStart(8, "0")
  );
}
function parseDocumentStash(
  serializedStash: string | null,
): ParsedDocumentStash | undefined {
  if (serializedStash !== null)
    try {
      // 下面会先校验 v、at 与 state 再返回，声明成返回时的形状。
      let parsedEntry: {
        v?: unknown;
        at: number;
        state: DataRecord;
        ops?: unknown;
        expectEmbed?: unknown;
      } = JSON.parse(serializedStash);
      if (
        typeof parsedEntry == "object" &&
        parsedEntry !== null &&
        (parsedEntry.v === 2 || parsedEntry.v === 1) &&
        typeof parsedEntry.at == "number" &&
        "state" in parsedEntry
      ) {
        let stashEntry = parsedEntry;
        return {
          at: stashEntry.at,
          state: stashEntry.state,
          ops: stashEntry.ops,
          expectEmbed:
            typeof stashEntry.expectEmbed == "string"
              ? stashEntry.expectEmbed
              : undefined,
        };
      }
    } catch {}
}
export {
  createDocumentStash,
  createReadOnlyStash,
  createSessionStorageAdapter,
  documentStashStoragePrefix,
  getDocumentStashKey,
  hashDocumentState,
  parseDocumentStash,
  readOnlyDocumentMessage,
  readOnlyStashStoragePrefix,
  readReadOnlyStash,
};
