/** Restored application module; prepare first, initialize in original order. */

type StorageMetadata = Record<string, unknown>;
interface StorageMigrationMarker {
  kind: "converted" | "created";
  marker: StorageMetadata;
}
interface MigrationTimestampMarker {
  v: number;
  at: string;
}
interface MovedToMarker {
  path: string;
  at: string;
  [key: string]: unknown;
}
const ConvertedFromValue = "convertedFrom";
const CreatedOnFilesValue = "createdOnFiles";
const MovedToValue = "movedTo";
const PlatformStorageMigrationIsArray = (
  metadata?: unknown,
): metadata is StorageMetadata =>
  typeof metadata == "object" && metadata !== null && !Array.isArray(metadata);
function getStorageMigrationMarker(
  metadata?: unknown,
): StorageMigrationMarker | null {
  if (!PlatformStorageMigrationIsArray(metadata)) return null;
  let value = metadata[ConvertedFromValue];
  if (PlatformStorageMigrationIsArray(value))
    return {
      kind: "converted",
      marker: value,
    };
  let createdMarker = metadata[CreatedOnFilesValue];
  return PlatformStorageMigrationIsArray(createdMarker)
    ? {
        kind: "created",
        marker: createdMarker,
      }
    : null;
}
function getStorageModeFromMetadata(
  metadata?: unknown,
): "store" | "files" {
  return getStorageMigrationMarker(metadata) === null ? "store" : "files";
}
function getStorageModeFromJson(metadataJson?: string): "store" | "files" {
  if (typeof metadataJson != "string") return "store";
  try {
    return getStorageModeFromMetadata(JSON.parse(metadataJson));
  } catch {
    return "store";
  }
}
function migrationTimestampMarker(timestamp: {
  at: string;
}): MigrationTimestampMarker {
  return {
    v: 1,
    at: timestamp.at,
  };
}
function getMovedToMarker(metadata?: unknown): MovedToMarker | null {
  if (!PlatformStorageMigrationIsArray(metadata)) return null;
  let value = metadata[MovedToValue];
  if (
    !PlatformStorageMigrationIsArray(value) ||
    typeof value.path != "string" ||
    typeof value.at != "string"
  )
    return null;
  let state: StorageMetadata = {
    ...value,
  };
  for (let timestampKey of ["dropping", "dropped", "took"])
    typeof state[timestampKey] != "string" && delete state[timestampKey];
  // 上面的判断已确认 path 与 at 都是字符串，其余字段原样保留。
  return state as MovedToMarker;
}
export {
  ConvertedFromValue,
  CreatedOnFilesValue,
  getMovedToMarker,
  getStorageMigrationMarker,
  getStorageModeFromJson,
  getStorageModeFromMetadata,
  migrationTimestampMarker,
  MovedToValue,
  PlatformStorageMigrationIsArray,
};
