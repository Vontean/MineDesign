/** Restored application module; prepare first, initialize in original order. */
import type { CapabilityGuard } from "./host-capabilities";
import { encodePathSegments, fileContentToBytes, getMimeTypeForPath, hasInjectedRuntime, isHtmlPath, normalizeFileEntry, stripFrameRuntime, validatePublishFileMap } from "./file-content";
import { hasCapabilityMethod, resolveHostCapability } from "./host-capabilities";
import { sha256 } from "./sha256";

/** 端口传输的单个文件内容：文本，或按二进制读取的 Blob。 */
export interface PortFileEntry {
  content: string | Blob;
  contentType: string;
}
export type PortFileValue = PortFileEntry | null;
export type PortFileMap = Record<string, PortFileValue>;

/** 发布时随文件发送的写前校验值，或被标记删除的条目。 */
export interface PortPublishEntry extends PortFileEntry {
  ifMatch?: string | null;
}
export interface PortDeleteEntry {
  delete: true;
  ifMatch?: string | null;
}
export type PortPublishValue = PortPublishEntry | PortDeleteEntry | null;
export type PortPublishFileMap = Record<string, PortPublishValue>;

export interface PublishOptions {
  ifMatch?: Record<string, string | null>;
}
export interface PublishedFileHash {
  path: string;
  sha256: string | null;
}
export interface PublishConflictHash {
  path: string;
  liveSha: string | null;
  expected?: string | null;
}
export interface RemoteFileChange {
  path: string;
  sha256: string | null;
}
export interface PortVersion {
  version: string;
  seq?: number;
}
export interface RemoteChangeSet {
  from?: PortVersion;
  to: PortVersion;
  changed: RemoteFileChange[];
}
export type RemoteChangeListener = (change: RemoteChangeSet) => void;

export interface PortFileMetadata {
  sha256: string;
  size: number;
  contentType: string;
}
export interface PortFileMetadataInput {
  sha256?: string;
  size?: number;
  contentType?: string;
}
export type BootFileList =
  | Array<PortFileMetadataInput & { path: string }>
  | Record<string, PortFileMetadataInput>;

export interface PortLocalFile {
  sha256: string;
  bytes: Uint8Array<ArrayBuffer>;
  contentType: string;
}
export interface PortReadFile {
  bytes: Uint8Array<ArrayBuffer>;
  sha256: string;
  contentType: string;
  raw: boolean;
}
export interface PortBytes {
  bytes: Uint8Array<ArrayBuffer>;
  sha256: string;
  contentType: string;
}
export interface PortPeekedBytes {
  bytes: Uint8Array<ArrayBuffer>;
  sha256?: string;
  contentType: string;
}
export interface PortReadText {
  text: string;
  sha256: string;
}
export interface PortListedFile extends PortFileMetadata {
  path: string;
  provisional?: boolean;
}
export type DesignFilesListing = PortListedFile[] & {
  readonly narrowed?: boolean;
};
export type PortListingMap = Map<string, PortFileMetadata> & {
  readonly narrowed?: boolean;
};
export interface PortListingData {
  files: Map<string, PortFileMetadata>;
  narrowed: boolean;
}

/** 宿主发布能力的原始返回；成功时带新版本号。 */
export interface PortRawPublishResult {
  ok: boolean;
  version: string;
  seq?: number;
  shas?: Record<string, string | null> | null;
  changed?: RemoteFileChange[];
  unchanged?: boolean;
  preconditionsChecked?: boolean;
  code?: string;
}
export interface PortPublisher {
  publish(
    files: PortPublishFileMap,
    options?: PublishOptions,
  ): Promise<PortRawPublishResult>;
}

export interface PublishSuccess {
  ok: true;
  version: string;
  seq?: number;
  shas: Record<string, string | null>;
  computed?: string[];
  unchanged?: true;
  preconditionsChecked?: true;
  unguarded?: string[];
  changed?: PublishedFileHash[];
}
export interface PublishFailure {
  ok: false;
  code: string;
  live?: string;
  retryAfterMs?: number;
  paths?: PublishConflictHash[];
  changed?: PublishedFileHash[];
}
export type PublishResult = PublishSuccess | PublishFailure;

export interface DesignFilesPortOptions {
  fetch?(url: string): Promise<Response>;
  fetchFresh?(url: string): Promise<Response>;
  resolveNs?(): Promise<PortPublisher | null>;
  location?: { pathname?: string };
  bootVersion?: PortVersion;
  canWrite?: boolean;
  bootFiles?: BootFileList;
  bootNarrowed?: boolean;
  preconditions?: false | { writes?: boolean; deletes?: boolean };
  onRead?(filePath: string, elapsedMs: number, status: number, fresh: boolean): void;
  onPublishError?(error: unknown): void;
}

/** 文件端口：发布端与文档端共用的读取、版本与变更接口。 */
export interface DesignFilesPort {
  readonly canWrite: boolean;
  readonly narrowed: boolean;
  readonly mayWrite: boolean;
  forgetBootListing(): void;
  listUnlessNarrowed(): Promise<DesignFilesListing>;
  version(): PortVersion;
  list(): Promise<DesignFilesListing>;
  readBytes(filePath: string): Promise<PortBytes>;
  peekBytes(filePath: string): Promise<PortPeekedBytes | undefined>;
  peekRows(): DesignFilesListing | undefined;
  readText(filePath: string): Promise<PortReadText>;
  readTextBatch?(filePaths: readonly string[]): Promise<Map<string, PortReadText> | null>;
  readTextUnchecked(filePath: string): Promise<PortReadText>;
  publish(files: PortFileMap, options?: PublishOptions): Promise<PublishResult>;
  onRemoteChange(listener: RemoteChangeListener): () => void;
  liveSha(filePath: string): string | null | undefined;
  heldSha(filePath: string): string | null | undefined;
  olderThanMyWrite(versionId: string, filePath: string): boolean;
  wroteSinceAdopt(filePath: string): boolean;
  knownListing(): Map<string, string | undefined>;
  primeRead(filePath: string, cachedFile: PortReadFile): void;
  noteIncoming(changes: RemoteFileChange[]): void;
  noteAdopted(version: PortVersion): void;
  noteRemote(remoteChange: RemoteChangeSet): void;
}

import { DECK_ROUTES } from "@minedesign/contracts/file-protocol";
const ARTIFACT_FILE_LIST_PATH = DECK_ROUTES.listing;
var publishCapabilityName: CapabilityGuard<"publish">;
const PUBLISH_ACCESS_ERROR_CODES = new Set([
  "not_writer",
  "not_declared",
  "capability_disabled",
]);
const PUBLISH_ERROR_CODE_ALIASES: Record<string, string> = {
  conflict: "conflict",
  rate_limited: "rate_limited",
  too_large: "too_large",
  not_writer: "not_writer",
  not_declared: "not_declared",
  invalid_content: "invalid_content",
  read_only_path: "read_only_path",
  capability_disabled: "capability_disabled",
  upstream_error: "upstream_error",
  not_granted: "capability_disabled",
  consent_required: "capability_disabled",
  capability_removed: "capability_disabled",
  transform_error: "invalid_content",
};
const SHA256_PATTERN = /^[0-9a-f]{64}$/;
const normalizeSha256 = (candidate?: unknown): string | null | undefined =>
  candidate === null
    ? null
    : typeof candidate == "string" && SHA256_PATTERN.test(candidate)
      ? candidate
      : undefined;
const VERSIONED_ARTIFACT_PATH_PATTERN = /\/_f\/([^/]+)\//;
const FILE_PORT_REQUEST_TIMEOUT_MS = 1e4;
var filePortTextDecoder: TextDecoder;
async function resolvePublishCapability(): Promise<PortPublisher | null> {
  return (
    (await resolveHostCapability(
      "artifact",
      publishCapabilityName,
    )) ??
    (await resolveHostCapability("self", publishCapabilityName))
  ) as /* 运行时保证：上面传入的 guard 已校验 publish 是函数，协议由宿主声明 */ PortPublisher | null;
}
interface RawPublishedFileHash {
  path?: unknown;
  sha256?: unknown;
}
interface RawPublishConflictHash {
  path?: unknown;
  liveSha?: unknown;
  actual?: unknown;
  expected?: unknown;
}
function parsePublishedFileHashes(
  rawHashes?: unknown,
): PublishedFileHash[] | undefined {
  if (!Array.isArray(rawHashes)) return;
  let entries: PublishedFileHash[] = [];
  /** 运行时保证：isArray 已排除非数组，条目形状由 normalizeSha256 收窄。 */
  for (let fileHash of rawHashes as RawPublishedFileHash[]) {
    let fileSha = normalizeSha256(fileHash?.sha256);
    if (typeof fileHash?.path != "string" || fileSha === undefined) return;
    entries.push({
      path: fileHash.path,
      sha256: fileSha,
    });
  }
  return entries;
}
function parsePublishConflictHashes(
  rawConflicts?: unknown,
): PublishConflictHash[] | undefined {
  if (!Array.isArray(rawConflicts)) return;
  let entries: PublishConflictHash[] = [];
  /** 运行时保证：isArray 已排除非数组，字段在下方逐个做 typeof 判断。 */
  for (let conflict of rawConflicts as RawPublishConflictHash[]) {
    let liveSha = normalizeSha256(
      "actual" in (conflict ?? {}) ? conflict.actual : conflict?.liveSha,
    );
    if (typeof conflict?.path != "string" || liveSha === undefined) return;
    let expectedSha = normalizeSha256(conflict.expected);
    entries.push({
      path: conflict.path,
      liveSha: liveSha,
      ...(expectedSha !== undefined
        ? {
            expected: expectedSha,
          }
        : {}),
    });
  }
  return entries;
}
function normalizePublishFailure(error?: unknown): PublishFailure {
  /** 运行时保证：typeof 判断后才按记录读取，其他输入用空记录兜底。 */
  let record: Record<string, unknown> =
      typeof error == "object" && error !== null
        ? (error as Record<string, unknown>)
        : {},
    code: string =
      (typeof record.code == "string"
        ? PUBLISH_ERROR_CODE_ALIASES[record.code]
        : undefined) ?? "upstream_error",
    value: number | undefined =
      typeof record.retryAfterMs == "number"
        ? record.retryAfterMs
        : typeof record.retry_after_ms == "number"
          ? record.retry_after_ms
          : undefined,
    conflictPaths: PublishConflictHash[] | undefined = parsePublishConflictHashes(record.paths),
    changedFiles: PublishedFileHash[] | undefined = parsePublishedFileHashes(record.changed);
  return {
    ok: false,
    code: code,
    ...(typeof record.live == "string"
      ? {
          live: record.live,
        }
      : {}),
    ...(value !== undefined
      ? {
          retryAfterMs: value,
        }
      : {}),
    ...(conflictPaths !== undefined
      ? {
          paths: conflictPaths,
        }
      : {}),
    ...(changedFiles !== undefined
      ? {
          changed: changedFiles,
        }
      : {}),
  };
}
function createDesignFilesPort(
  portOptions: DesignFilesPortOptions = {},
): DesignFilesPort {
  let fetchFile: (url: string) => Promise<Response> =
      portOptions.fetch ??
      ((url: string): Promise<Response> => globalThis.fetch(url)),
    fetchFresh: (url: string) => Promise<Response> = portOptions.fetchFresh ?? fetchFile,
    useFreshReads: boolean = false,
    now: () => number = (): number =>
      globalThis.performance?.now() ?? Date.now(),
    readResponse: (filePath: string) => Promise<Response> = async (filePath: string): Promise<Response> => {
      let shouldFetchFresh: boolean = useFreshReads,
        readStartedAt: number = now();
      try {
        let response: Response = await (shouldFetchFresh ? fetchFresh : fetchFile)(filePath);
        try {
          portOptions.onRead?.(filePath, now() - readStartedAt, response.status, shouldFetchFresh);
        } catch {}
        return response;
      } catch (readError: unknown) {
        try {
          portOptions.onRead?.(filePath, now() - readStartedAt, 0, shouldFetchFresh);
        } catch {}
        throw readError;
      }
    },
    resolvePublisher: () => Promise<PortPublisher | null> = portOptions.resolveNs ?? resolvePublishCapability,
    pageLocation: { pathname?: string } = portOptions.location ?? globalThis.location,
    version: PortVersion = portOptions.bootVersion ?? {
      version:
        VERSIONED_ARTIFACT_PATH_PATTERN.exec(
          pageLocation?.pathname ?? "",
        )?.[1] ?? "",
    },
    canWrite: boolean = portOptions.canWrite ?? true,
    bootFiles: BootFileList | undefined = portOptions.bootFiles,
    bootNarrowed: boolean = portOptions.bootNarrowed === true,
    listingNarrowed: boolean = false,
    listing: PortListingMap | undefined,
    readHashes: Map<string, string | null> = new Map(),
    localFiles: Map<string, PortLocalFile | null> = new Map(),
    changeListeners: Set<string> = new Set(),
    listenerSequence: number = 0,
    maxReadCacheEntries: number = 64,
    readCache: Map<string, number> = new Map(),
    pendingReads: Map<string, number> = new Map(),
    publishedBytes: Map<string, PortReadFile> = new Map(),
    dirtyPaths: Set<RemoteChangeListener> = new Set(),
    isChangedLocalFile: (change: RemoteFileChange) => boolean = (change: RemoteFileChange): boolean => {
      let entry: PortLocalFile | null | undefined = localFiles.get(change.path);
      return (
        entry !== undefined &&
        !publishingPaths.has(change.path) &&
        (entry === null ? null : entry.sha256) !== change.sha256
      );
    },
    normalizeFileMetadata: (
      filePath: string,
      metadata?: PortFileMetadataInput,
    ) => PortFileMetadata | undefined = (
      filePath: string,
      metadata?: PortFileMetadataInput,
    ): PortFileMetadata | undefined =>
      typeof metadata?.sha256 == "string"
        ? {
            sha256: metadata.sha256,
            size: typeof metadata.size == "number" ? metadata.size : 0,
            contentType:
              typeof metadata.contentType == "string"
                ? metadata.contentType
                : (getMimeTypeForPath(filePath) ??
                  "application/octet-stream"),
          }
        : undefined;
  async function readListing(): Promise<PortListingData> {
    let entries: Map<string, PortFileMetadata> = new Map();
    if (bootFiles !== undefined) {
      let isNarrowed: boolean = bootNarrowed,
        bootEntries: [string, PortFileMetadataInput][] = Array.isArray(bootFiles)
          ? bootFiles.map((file): [string, PortFileMetadataInput] => [file.path, file])
          : Object.entries(bootFiles);
      for (let [filePath, metadata] of bootEntries) {
        let fileMetadata: PortFileMetadata | undefined = normalizeFileMetadata(filePath, metadata);
        fileMetadata && entries.set(filePath, fileMetadata);
      }
      return {
        files: entries,
        narrowed: isNarrowed,
      };
    }
    let value: Response = await readResponse(DECK_ROUTES.listing);
    if (!value.ok)
      throw {
        code: value.status === 404 ? "not_found" : "http",
        status: value.status,
        message: DECK_ROUTES.listing + ": HTTP " + String(value.status),
      };
    let listingDocument: { files: Record<string, PortFileMetadataInput>; ver?: unknown; narrowed?: boolean } = await value.json();
    if (
      listingDocument === null ||
      typeof listingDocument != "object" ||
      listingDocument.files === null ||
      typeof listingDocument.files != "object" ||
      Array.isArray(listingDocument.files)
    )
      throw {
        code: "http",
        status: value.status,
        malformed: true,
        message: DECK_ROUTES.listing + ": no files object",
      };
    typeof listingDocument.ver == "string" &&
      version.version === "" &&
      (version = {
        version: listingDocument.ver,
      });
    let files: Record<string, PortFileMetadataInput> = listingDocument.files;
    for (let [filePath, metadata] of Object.entries(files)) {
      let fileMetadata: PortFileMetadata | undefined = normalizeFileMetadata(filePath, metadata);
      fileMetadata && entries.set(filePath, fileMetadata);
    }
    return {
      files: entries,
      narrowed: listingDocument.narrowed === true,
    };
  }
  function overlayLocalFileMetadata(fileListing: PortListingMap): void {
    for (let [value, localFile] of localFiles)
      localFile === null
        ? fileListing.delete(value)
        : fileListing.set(value, {
            sha256: localFile.sha256,
            size: localFile.bytes.length,
            contentType: localFile.contentType,
          });
  }
  async function refreshListing(shouldRefresh: boolean = false): Promise<PortListingMap> {
    let value: number = listingGeneration;
    shouldRefresh &&
      canWrite &&
      bootNarrowed &&
      ((bootFiles = undefined), (bootNarrowed = false));
    let fetchedListing: PortListingData = await readListing();
    if (shouldRefresh && canWrite && fetchedListing.narrowed)
      throw {
        code: "http",
        status: 403,
        narrowed: true,
        message: ARTIFACT_FILE_LIST_PATH + ": marked as narrowed",
      };
    let updatedListing: PortListingMap = Object.defineProperty(fetchedListing.files, "narrowed", {
      value: fetchedListing.narrowed,
    });
    overlayLocalFileMetadata(updatedListing);
    value === listingGeneration &&
      !(
        canWrite &&
        fetchedListing.narrowed &&
        listing !== undefined &&
        !listingNarrowed
      ) &&
      ((listing = updatedListing),
      (listingNarrowed = fetchedListing.narrowed),
      (cachedListingGeneration = listingGeneration));
    return updatedListing;
  }
  let listingRequest: { at: number; p: Promise<PortListingMap | undefined> } | undefined,
    deniedListingGeneration: number = -1;
  function getListing(): Promise<PortListingMap | undefined> {
    let value: number = listingGeneration;
    if (!canWrite && deniedListingGeneration === value)
      return Promise.resolve(undefined);
    if (listingRequest?.at === value) return listingRequest.p;
    let state: { at: number; p: Promise<PortListingMap | undefined> } = {
      at: value,
      p: refreshListing()
        .catch((listingError?: { status?: number }): void => {
          let status: number | undefined = listingError?.status;
          !canWrite &&
            (status === 401 || status === 403) &&
            (deniedListingGeneration = value);
        })
        .finally((): void => {
          listingRequest === state && (listingRequest = undefined);
        }) as /* 运行时保证：catch 分支不返回值，Promise 以 undefined 完成 */ Promise<PortListingMap | undefined>,
    };
    listingRequest = state;
    /** 运行时保证：catch 分支只置标记不返回值，Promise 以 undefined 完成。 */
    return state.p as Promise<PortListingMap | undefined>;
  }
  let addressedVersion: () => string | undefined = (): string | undefined =>
    VERSIONED_ARTIFACT_PATH_PATTERN.exec(pageLocation?.pathname ?? "")?.[1];
  function rejectWrongVersionRedirect(
    response: Response,
    filePath: string,
    expectedVersion: string | undefined,
  ): void {
    if (
      response.redirected !== true ||
      !useFreshReads ||
      !canWrite ||
      expectedVersion === undefined
    )
      return;
    let redirectedVersion: string | undefined;
    try {
      redirectedVersion = VERSIONED_ARTIFACT_PATH_PATTERN.exec(
        new URL(response.url ?? "", "https://page.invalid").pathname,
      )?.[1];
    } catch {
      redirectedVersion = undefined;
    }
    if (redirectedVersion !== undefined && redirectedVersion !== expectedVersion)
      throw {
        code: "redirected",
        status: 403,
        redirectedTo: response.url,
        message:
          filePath +
          ": answered by a redirect to /_f/" +
          redirectedVersion +
          "/, not the version this page addresses (/_f/" +
          expectedVersion +
          "/); asked for again",
      };
  }
  async function readFileBytes(
    filePath: string,
    shouldAllowRedirect: boolean = false,
  ): Promise<PortReadFile> {
    let entry: PortLocalFile | null | undefined = localFiles.get(filePath);
    if (entry === null)
      throw {
        code: "not_found",
        status: 404,
        message: filePath + ": deleted by this tab",
      };
    if (entry !== undefined) {
      readHashes.set(filePath, entry.sha256);
      return {
        bytes: entry.bytes,
        sha256: entry.sha256,
        contentType: entry.contentType,
        raw: false,
      };
    }
    let cachedPublishedFile: PortReadFile | undefined = publishedBytes.get(filePath);
    if (
      cachedPublishedFile !== undefined &&
      (listing?.get(filePath)?.sha256 ?? cachedPublishedFile.sha256) === cachedPublishedFile.sha256
    )
      return {
        ...cachedPublishedFile,
        raw: true,
      };
    let value: string | undefined = addressedVersion(),
      [response, currentListing]: [Response, PortListingMap | undefined] = await Promise.all([
        readResponse(encodePathSegments(filePath)),
        listing !== undefined ? Promise.resolve(listing) : getListing(),
      ]);
    shouldAllowRedirect || rejectWrongVersionRedirect(response, filePath, value);
    if (!response.ok)
      throw {
        code: response.status === 404 ? "not_found" : "http",
        status: response.status,
        message: filePath + ": HTTP " + String(response.status),
      };
    let fileBytes: Uint8Array<ArrayBuffer> = new Uint8Array(await response.arrayBuffer()),
      metadata: PortFileMetadata | undefined = currentListing?.get(filePath),
      fileSha: string = metadata?.sha256 ?? "",
      contentType: string =
        metadata?.contentType ??
        response.headers?.get("content-type")?.split(";")[0]?.trim() ??
        getMimeTypeForPath(filePath) ??
        "application/octet-stream";
    return {
      bytes: fileBytes,
      sha256: fileSha,
      contentType: contentType,
      raw: true,
    };
  }
  let closed: boolean = false,
    publishingPaths: Set<string> = new Set(),
    publishQueue: Promise<PublishResult | void> = Promise.resolve(),
    listingGeneration: number = 0,
    cachedListingGeneration: number = 0,
    publishGeneration: number = 0,
    versionGeneration: number = 0;
  function enqueuePublish(files: PortFileMap, publishOptions?: PublishOptions): Promise<PublishResult> {
    let value: number = publishGeneration,
      queuedPublish: Promise<PublishResult> = publishQueue.then(
        (): Promise<PublishResult> => publishFiles(files, publishOptions, value),
      );
    publishQueue = queuedPublish.catch((): void => {});
    return queuedPublish;
  }
  async function publishFiles(
    requestedFiles: PortFileMap,
    publishOptions?: PublishOptions,
    requestedGeneration?: number,
  ): Promise<PublishResult> {
    canWrite &&
      (listing === undefined || listingNarrowed) &&
      (await Promise.race([
        refreshListing().catch((): void => {}),
        new Promise<void>((resolve: () => void): void => {
          setTimeout(resolve, FILE_PORT_REQUEST_TIMEOUT_MS);
        }),
      ]));
    if (!canWrite || listingNarrowed)
      return {
        ok: false,
        code: "not_writer",
      };
    let value: PublishResult | undefined = validatePublishFileMap(requestedFiles);
    if (value) return value;
    if (requestedGeneration !== publishGeneration && publishOptions?.ifMatch !== undefined)
      return {
        ok: false,
        code: "conflict",
        live: version.version,
      };
    let publisher: PortPublisher | null = await resolvePublisher();
    if (publisher === null) {
      canWrite = false;
      return {
        ok: false,
        code: "capability_disabled",
      };
    }
    let conflicts: PublishConflictHash[] = Object.keys(requestedFiles).flatMap(
      (filePath: string): PublishConflictHash[] => {
        let entry: PortLocalFile | null | undefined = localFiles.get(filePath),
          expectedSha: string | null | undefined =
            publishOptions?.ifMatch !== undefined &&
            Object.hasOwn(publishOptions.ifMatch, filePath)
              ? publishOptions.ifMatch[filePath]
              : undefined,
          liveSha: string | null | undefined =
            entry === undefined
              ? undefined
              : entry === null
                ? null
                : entry.sha256;
        return expectedSha === undefined ||
          liveSha === undefined ||
          publishingPaths.has(filePath) ||
          expectedSha === liveSha
          ? []
          : [
              {
                path: filePath,
                liveSha: liveSha,
                expected: expectedSha,
              },
            ];
      },
    );
    if (conflicts.length > 0)
      return {
        ok: false,
        code: "conflict",
        live: version.version,
        paths: conflicts,
      };
    let state: PortFileMap = {};
    for (let [filePath, file] of Object.entries(requestedFiles))
      // 上方 validatePublishFileMap 已拒绝无效条目，这里只会得到规范化结果或 null
      state[filePath] = normalizeFileEntry(filePath, file) as PortFileValue;
    let publishEntries: PortPublishFileMap = {},
      items: string[] = [],
      preconditionSupport: { writes?: boolean; deletes?: boolean } =
        portOptions.preconditions === undefined
          ? {
              writes: true,
              deletes: true,
            }
          : portOptions.preconditions === false
            ? {}
            : portOptions.preconditions,
      supportsWritePreconditions: boolean = preconditionSupport.writes === true,
      supportsDeletePreconditions: boolean = supportsWritePreconditions && preconditionSupport.deletes === true;
    for (let [filePath, file] of Object.entries(state)) {
      let requestedSha: string | null | undefined =
          publishOptions?.ifMatch !== undefined &&
          Object.hasOwn(publishOptions.ifMatch, filePath)
            ? publishOptions.ifMatch[filePath]
            : undefined,
        preconditionSha: string | null | undefined = requestedSha;
      typeof preconditionSha == "string" &&
        publishingPaths.has(filePath) &&
        localFiles.get(filePath)?.sha256 === preconditionSha &&
        (preconditionSha = undefined);
      typeof preconditionSha == "string" &&
        !SHA256_PATTERN.test(preconditionSha) &&
        (preconditionSha = undefined);
      file !== null
        ? (publishEntries[filePath] =
            supportsWritePreconditions && preconditionSha !== undefined
              ? {
                  ...file,
                  ifMatch: preconditionSha,
                }
              : file)
        : (publishEntries[filePath] =
            supportsDeletePreconditions && closed && typeof preconditionSha == "string"
              ? {
                  delete: true,
                  ifMatch: preconditionSha,
                }
              : null);
      let publishEntry: PortPublishValue = publishEntries[filePath];
      requestedSha !== undefined &&
        (publishEntry == null || !("ifMatch" in publishEntry)) &&
        items.push(filePath);
    }
    let entries: Map<string, { bytes: Uint8Array<ArrayBuffer>; hash: string }> = new Map();
    for (let [filePath, file] of Object.entries(state))
      if (file !== null) {
        let fileBytes: Uint8Array<ArrayBuffer> = await fileContentToBytes(
          file.content,
        );
        entries.set(filePath, {
          bytes: fileBytes,
          hash: await sha256(fileBytes),
        });
      }
    if (requestedGeneration !== publishGeneration && publishOptions?.ifMatch !== undefined)
      return {
        ok: false,
        code: "conflict",
        live: version.version,
      };
    let previousVersion: string = version.version,
      publishVersionGeneration: number = versionGeneration,
      publishResult: PortRawPublishResult;
    try {
      publishResult = await publisher.publish(publishEntries);
    } catch (publishError: unknown) {
      try {
        portOptions.onPublishError?.(publishError);
      } catch {}
      let normalizedError: PublishFailure = normalizePublishFailure(publishError);
      PUBLISH_ACCESS_ERROR_CODES.has(normalizedError.code) && (canWrite = false);
      return normalizedError;
    }
    let publishedHashes: Record<string, string | null> = {},
      didVersionEpochChange: boolean = versionGeneration !== publishVersionGeneration,
      locallyHashedPaths: string[] = [];
    for (let [filePath, file] of Object.entries(state)) {
      if (file === null) {
        readHashes.set(filePath, null);
        didVersionEpochChange ||
          (localFiles.set(filePath, null),
          listing?.delete(filePath),
          publishingPaths.delete(filePath));
        continue;
      }
      /** 运行时保证：上面刚为每个非 null 文件写入了 entries 条目。 */
      let { bytes: entry, hash: computedSha }: { bytes: Uint8Array<ArrayBuffer>; hash: string } = entries.get(filePath) as { bytes: Uint8Array<ArrayBuffer>; hash: string },
        reportedSha: string | null | undefined = publishResult.shas?.[filePath],
        publishedSha: string = reportedSha ?? computedSha;
      reportedSha === undefined && locallyHashedPaths.push(filePath);
      publishedHashes[filePath] = publishedSha;
      readHashes.set(filePath, publishedSha);
      !didVersionEpochChange &&
        (reportedSha === undefined && hasInjectedRuntime(file)
          ? publishingPaths.add(filePath)
          : publishingPaths.delete(filePath),
        localFiles.set(filePath, {
          sha256: publishedSha,
          bytes: entry,
          contentType: file.contentType,
        }),
        listing?.set(filePath, {
          sha256: publishedSha,
          size: entry.length,
          contentType: file.contentType,
        }));
    }
    bootFiles = undefined;
    didVersionEpochChange ||
      (version = {
        version: publishResult.version,
        ...(typeof publishResult.seq == "number"
          ? {
              seq: publishResult.seq,
            }
          : {}),
      });
    let didReturnHashes: boolean =
      publishResult.shas !== undefined &&
      publishResult.shas !== null &&
      typeof publishResult.shas == "object" &&
      !Array.isArray(publishResult.shas);
    didReturnHashes && (closed = true);
    let changedFiles: PublishedFileHash[] | undefined = parsePublishedFileHashes(publishResult.changed);
    !(changedFiles !== undefined
      ? changedFiles.length > 0
      : didReturnHashes && items.length === 0) &&
      !didVersionEpochChange &&
      publishResult.unchanged !== true &&
      publishResult.version !== previousVersion &&
      changeListeners.add(publishResult.version);
    listenerSequence += 1;
    publishResult.unchanged !== true &&
      publishResult.version !== previousVersion &&
      (readCache.set(publishResult.version, listenerSequence),
      readCache.size > maxReadCacheEntries &&
        readCache.delete(readCache.keys().next().value as /* 运行时保证：size 超过上限说明至少有一个键 */ string));
    for (let filePath of Object.keys(state))
      pendingReads.set(filePath, listenerSequence);
    return {
      ok: true,
      version: publishResult.version,
      ...(typeof publishResult.seq == "number"
        ? {
            seq: publishResult.seq,
          }
        : {}),
      shas: publishedHashes,
      ...(locallyHashedPaths.length > 0
        ? {
            computed: locallyHashedPaths,
          }
        : {}),
      ...(publishResult.unchanged === true
        ? {
            unchanged: true,
          }
        : {}),
      ...(didReturnHashes && items.length === 0
        ? {
            preconditionsChecked: true,
          }
        : {}),
      ...(didReturnHashes && items.length > 0
        ? {
            unguarded: items,
          }
        : {}),
      ...(changedFiles !== undefined
        ? {
            changed: changedFiles,
          }
        : {}),
    };
  }
  async function readFileText(
    filePath: string,
    shouldAllowRedirect?: boolean,
  ): Promise<PortReadText> {
    let value: PortReadFile = await readFileBytes(filePath, shouldAllowRedirect),
      fileText: string = filePortTextDecoder.decode(value.bytes);
    value.raw &&
      isHtmlPath(filePath) &&
      (fileText = stripFrameRuntime(fileText));
    let fileSha: string =
      value.sha256 !== "" ? value.sha256 : await sha256(fileText);
    readHashes.set(filePath, fileSha);
    return {
      text: fileText,
      sha256: fileSha,
    };
  }
  let callback: (listingEntries: PortListingMap) => DesignFilesListing = (listingEntries: PortListingMap): DesignFilesListing => {
    let value: PortListedFile[] = [...listingEntries]
      .sort(
        ([earlierPath]: [string, PortFileMetadata], [laterPath]: [string, PortFileMetadata]): number =>
          earlierPath < laterPath ? -1 : 1,
      )
      .map(
        ([filePath, metadata]: [string, PortFileMetadata]): PortListedFile => ({
          path: filePath,
          ...metadata,
          ...(publishingPaths.has(filePath) &&
          localFiles.get(filePath)?.sha256 === metadata.sha256
            ? {
                provisional: true,
              }
            : {}),
        }),
      );
    return Object.defineProperty(value, "narrowed", {
      value: listingEntries.narrowed === true,
    });
  };
  return {
    get canWrite(): boolean {
      return canWrite && !listingNarrowed;
    },
    get narrowed(): boolean {
      return listingNarrowed;
    },
    get mayWrite(): boolean {
      return canWrite;
    },
    forgetBootListing(): void {
      bootFiles = undefined;
      bootNarrowed = false;
    },
    async listUnlessNarrowed(): Promise<DesignFilesListing> {
      return callback(await refreshListing(true));
    },
    version: (): PortVersion => version,
    async list(): Promise<DesignFilesListing> {
      return callback(await refreshListing());
    },
    async readBytes(filePath: string): Promise<PortBytes> {
      let value: PortReadFile = await readFileBytes(filePath),
        fileSha: string =
          value.sha256 !== ""
            ? value.sha256
            : await sha256(value.bytes);
      readHashes.set(filePath, fileSha);
      return {
        bytes: value.bytes,
        sha256: fileSha,
        contentType: value.contentType,
      };
    },
    async peekBytes(filePath: string): Promise<PortPeekedBytes | undefined> {
      let peekLocalFile: () => PortPeekedBytes | undefined = (): PortPeekedBytes | undefined => {
          let pendingLocalFile: PortLocalFile | null | undefined = localFiles.get(filePath);
          if (pendingLocalFile === null)
            throw {
              code: "not_found",
              status: 404,
              message: filePath + ": deleted by this tab",
            };
          return pendingLocalFile === undefined
            ? undefined
            : {
                bytes: pendingLocalFile.bytes.slice(),
                ...(publishingPaths.has(filePath)
                  ? {}
                  : {
                      sha256: pendingLocalFile.sha256,
                    }),
                contentType: pendingLocalFile.contentType,
              };
        },
        value: PortPeekedBytes | undefined = peekLocalFile();
      if (value !== undefined) return value;
      let entry: PortReadFile | undefined = publishedBytes.get(filePath);
      if (
        entry !== undefined &&
        (listing?.get(filePath)?.sha256 ?? entry.sha256) === entry.sha256
      )
        return {
          bytes: entry.bytes.slice(),
          sha256: entry.sha256,
          contentType: entry.contentType,
        };
      let peekGeneration: number = listingGeneration,
        expectedSha: string | undefined = listing?.get(filePath)?.sha256,
        expectedVersion: string | undefined = addressedVersion(),
        response: Response = await readResponse(
          encodePathSegments(filePath),
        );
      rejectWrongVersionRedirect(response, filePath, expectedVersion);
      if (!response.ok)
        throw {
          code: response.status === 404 ? "not_found" : "http",
          status: response.status,
          message: filePath + ": HTTP " + String(response.status),
        };
      let fileBytes: Uint8Array<ArrayBuffer> = new Uint8Array(await response.arrayBuffer()),
        localFile: PortPeekedBytes | undefined = peekLocalFile();
      if (localFile !== undefined) return localFile;
      let metadata: PortFileMetadata | undefined = listing?.get(filePath),
        fileSha: string | undefined =
          peekGeneration === listingGeneration &&
          cachedListingGeneration === listingGeneration &&
          metadata?.sha256 === expectedSha &&
          expectedSha !== ""
            ? expectedSha
            : undefined;
      return {
        bytes: fileBytes,
        ...(fileSha !== undefined
          ? {
              sha256: fileSha,
            }
          : {}),
        contentType:
          metadata?.contentType ??
          response.headers?.get("content-type")?.split(";")[0]?.trim() ??
          getMimeTypeForPath(filePath) ??
          "application/octet-stream",
      };
    },
    peekRows: (): DesignFilesListing | undefined =>
      listing === undefined ? undefined : callback(listing),
    readText: (filePath: string): Promise<PortReadText> => readFileText(filePath, false),
    async readTextBatch(filePaths: readonly string[]): Promise<Map<string, PortReadText> | null> {
      if (filePaths.length <= 1) return null;
      try {
        const query = filePaths.map((p) => "p=" + encodeURIComponent(p)).join("&");
        const response: Response =
          query.length <= 4000
            ? await readResponse(`${DECK_ROUTES.filesBatch}?${query}`)
            : await globalThis.fetch(DECK_ROUTES.filesBatch, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ paths: filePaths }),
                credentials: "same-origin",
              });
        if (!response.ok) return null;
        const payload = (await response.json()) as { files?: Record<string, { sha256?: unknown; text?: unknown }> };
        if (!payload || typeof payload.files !== "object" || payload.files === null) return null;
        const result = new Map<string, PortReadText>();
        for (const filePath of filePaths) {
          const entry = payload.files[filePath];
          if (!entry || typeof entry.text !== "string" || typeof entry.sha256 !== "string") continue;
          const fileText = isHtmlPath(filePath) ? stripFrameRuntime(entry.text) : entry.text;
          readHashes.set(filePath, entry.sha256);
          result.set(filePath, { text: fileText, sha256: entry.sha256 });
        }
        return result;
      } catch {
        return null;
      }
    },
    readTextUnchecked: (filePath: string): Promise<PortReadText> =>
      readFileText(filePath, true),
    publish: enqueuePublish,
    onRemoteChange(listener: RemoteChangeListener): () => void {
      dirtyPaths.add(listener);
      return (): void => {
        dirtyPaths.delete(listener);
      };
    },
    liveSha: (filePath: string): string | null | undefined => {
      if (listing === undefined) return localFiles.get(filePath)?.sha256;
      let value: string | undefined = listing.get(filePath)?.sha256;
      return value === ""
        ? undefined
        : (value ?? (listingNarrowed ? undefined : null));
    },
    heldSha: (filePath: string): string | null | undefined => readHashes.get(filePath),
    olderThanMyWrite: (versionId: string, filePath: string): boolean => {
      let entry: number | undefined = readCache.get(versionId),
        writeSequence: number | undefined = pendingReads.get(filePath);
      return entry !== undefined && writeSequence !== undefined && writeSequence > entry;
    },
    wroteSinceAdopt: (filePath: string): boolean =>
      localFiles.get(filePath) !== undefined && localFiles.get(filePath) !== null,
    knownListing: (): Map<string, string | undefined> =>
      new Map(
        [...(listing ?? [])].map(
          ([filePath, metadata]: [string, PortFileMetadata]): [string, string] => [filePath, metadata.sha256],
        ),
      ),
    primeRead(filePath: string, cachedFile: PortReadFile): void {
      localFiles.has(filePath) ||
        (publishedBytes.set(filePath, cachedFile),
        listing !== undefined &&
          cachedFile.sha256 !== "" &&
          listing.set(filePath, {
            sha256: cachedFile.sha256,
            size: cachedFile.bytes.length,
            contentType: cachedFile.contentType,
          }));
    },
    noteIncoming(changes: RemoteFileChange[]): void {
      for (let value of changes)
        if (!isChangedLocalFile(value)) {
          if (value.sha256 === null) {
            readHashes.delete(value.path);
            publishedBytes.delete(value.path);
            listing?.delete(value.path);
            continue;
          }
          if (listing !== undefined) {
            let entry: PortFileMetadata | undefined = listing.get(value.path);
            entry?.sha256 !== value.sha256 &&
              listing.set(value.path, {
                sha256: value.sha256,
                size: 0,
                contentType:
                  entry?.contentType ??
                  getMimeTypeForPath(value.path) ??
                  "application/octet-stream",
              });
          }
        }
      cachedListingGeneration = listingGeneration;
    },
    noteAdopted(adoptedVersion: PortVersion): void {
      useFreshReads = true;
      listingGeneration += 1;
      changeListeners.has(adoptedVersion.version) &&
        cachedListingGeneration === listingGeneration - 1 &&
        (cachedListingGeneration = listingGeneration);
      publishedBytes.clear();
      bootFiles = undefined;
      if (!changeListeners.has(adoptedVersion.version)) {
        let entry: number | undefined = readCache.get(adoptedVersion.version);
        for (let [value, localFile] of [...localFiles])
          (entry !== undefined && (pendingReads.get(value) ?? 0) > entry) ||
            (listing !== undefined &&
              localFile !== null &&
              listing.set(value, {
                sha256: "",
                size: listing.get(value)?.size ?? 0,
                contentType:
                  listing.get(value)?.contentType ??
                  getMimeTypeForPath(value) ??
                  "application/octet-stream",
              }),
            localFiles.delete(value),
            publishingPaths.delete(value));
        if (entry !== undefined && listing !== undefined)
          for (let [value, writeSequence] of pendingReads)
            writeSequence >= entry &&
              !localFiles.has(value) &&
              listing.has(value) &&
              listing.set(value, {
                sha256: "",
                size: listing.get(value)?.size ?? 0,
                contentType:
                  listing.get(value)?.contentType ??
                  getMimeTypeForPath(value) ??
                  "application/octet-stream",
              });
        for (let value of [...changeListeners])
          (entry === undefined || (readCache.get(value) ?? 0) <= entry) &&
            changeListeners.delete(value);
        publishGeneration += 1;
        entry === undefined && (versionGeneration += 1);
      }
      version = adoptedVersion;
    },
    noteRemote(remoteChange: RemoteChangeSet): void {
      let value: RemoteFileChange[] = remoteChange.changed.filter(
        (fileChange: RemoteFileChange): boolean => isChangedLocalFile(fileChange) === false,
      );
      for (let fileChange of value)
        if (listing !== undefined)
          if (fileChange.sha256 === null) listing.delete(fileChange.path);
          else {
            let entry: PortFileMetadata | undefined = listing.get(fileChange.path);
            listing.set(fileChange.path, {
              sha256: fileChange.sha256,
              size: entry?.sha256 === fileChange.sha256 ? entry.size : 0,
              contentType:
                entry?.contentType ??
                getMimeTypeForPath(fileChange.path) ??
                "application/octet-stream",
            });
          }
      let filteredChange: RemoteChangeSet =
        value.length === remoteChange.changed.length
          ? remoteChange
          : {
              ...remoteChange,
              changed: value,
            };
      for (let listener of [...dirtyPaths])
        try {
          listener(filteredChange);
        } catch {}
    },
  };
}
export {
  ARTIFACT_FILE_LIST_PATH,
  createDesignFilesPort,
  FILE_PORT_REQUEST_TIMEOUT_MS,
  filePortTextDecoder,
  normalizePublishFailure,
  normalizeSha256,
  parsePublishConflictHashes,
  parsePublishedFileHashes,
  PUBLISH_ACCESS_ERROR_CODES,
  PUBLISH_ERROR_CODE_ALIASES,
  publishCapabilityName,
  resolvePublishCapability,
  SHA256_PATTERN,
  VERSIONED_ARTIFACT_PATH_PATTERN,
};
// 保留 install（spec 例外 ③ 跨模块调用：调用 hasCapabilityMethod；并创建宿主 API TextDecoder）
export function installPlatformDesignFilesPort(): () => void {
  return () => {
    publishCapabilityName = hasCapabilityMethod("publish");
    // TextEncoder/TextDecoder 是宿主 API，保持在启动时创建，不在模块求值时访问
    filePortTextDecoder = new TextDecoder();
  };
}
