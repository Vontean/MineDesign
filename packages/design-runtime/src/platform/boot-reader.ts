/** Restored application module; prepare first, initialize in original order. */
import type { DesignFilesListing, PortListedFile, PortReadText, PortVersion } from "./design-files-port";
import { isRetryableAccessFailure, PlatformAccessRetryItems, retryAccessFailure } from "./access-retry";
import { isNarrowedFileContext } from "./file-content";
import { PlatformFilesHotReloadItems } from "./files-hot-reload";
import { getHotReloadController } from "./hot-reload";
import { IndexFileError } from "./index-state";

type BootReadErrorCode = "unreadable" | "access_revoked" | "no_index";
type BootstrapFailure = "newer_build" | "damaged_index" | "transient" | "no_index" | "access_revoked";
interface BootReadEvent {
  type: string;
  [key: string]: unknown;
}
interface BootReadTimers {
  setTimeout(run: () => void, delayMs?: number): unknown;
}
interface BootQueuedVersion {
  from: PortVersion;
  to: PortVersion;
}
interface BootEarlyUpdates {
  queued: BootQueuedVersion[];
}
interface BootReadPort {
  readonly narrowed?: boolean;
  version(): PortVersion;
  list(): Promise<DesignFilesListing>;
  readText(filePath: string): Promise<PortReadText>;
  readTextBatch?(filePaths: readonly string[]): Promise<Map<string, PortReadText> | null>;
  readTextUnchecked?(filePath: string): Promise<PortReadText>;
  noteAdopted?(version: PortVersion, previous?: PortVersion): void;
  forgetBootListing?(): void;
}
interface BootReadOptions {
  port: BootReadPort;
  indexPath: string;
  waits?: number[];
  wants?(file: PortListedFile): boolean;
  timers?: BootReadTimers;
  early?: BootEarlyUpdates;
  maxPasses?: number;
  onEvent?(event: BootReadEvent): void;
  mayWrite?: boolean;
}
interface BootReadResult {
  version: PortVersion;
  listing: DesignFilesListing;
  index: PortReadText;
  files: Map<string, PortReadText>;
  retries: number;
  passes: number;
  narrowed?: boolean;
}
const BootReadError = class extends Error {
  declare name: string;
  code: BootReadErrorCode;
  path: string | undefined;
  status: number | undefined;
  narrowed: boolean | undefined;
  constructor(
    code: BootReadErrorCode,
    path: string | undefined,
    message: string,
    status?: number,
    narrowed?: boolean,
  ) {
    super(message);
    this.name = "BootReadError";
    this.code = code;
    this.path = path;
    this.status = status;
    this.narrowed = narrowed;
  }
};
const BOOT_READ_MAX_PASSES = 6;
type BootReadErrorInstance = InstanceType<typeof BootReadError>;
const getErrorHttpStatus = (error?: unknown) => {
  // 可选链对任何值都安全，这里只读取可能存在的 status 字段。
  let value: unknown = (error as { status?: unknown } | null | undefined)?.status;
  return typeof value == "number" ? value : undefined;
};
const getErrorMessage = (error?: unknown) =>
  error instanceof Error ? error.message : String((error as { message?: unknown } | null | undefined)?.message ?? error);
const isPermanentBootstrapFailure = (error?: unknown) =>
  classifyBootstrapFailure(error) !== "transient";
const BOOT_RETRY_BACKOFF_MS = [2e3, 4e3, 8e3, 15e3, 3e4, 6e4, 12e4, 3e5];
const DAMAGED_INDEX_RETRY_DELAY_MS = 6e4;
async function readBootFiles(readOptions: BootReadOptions): Promise<BootReadResult> {
  let { port: port, indexPath: indexPath } = readOptions,
    readPort: BootReadPort = port,
    retryWaits: number[] =
      readOptions.waits ?? PlatformFilesHotReloadItems,
    wantsFile: (file: PortListedFile) => boolean = readOptions.wants ?? (() => false),
    timers: BootReadTimers = readOptions.timers ?? {
      setTimeout: (resolve: () => void, delay?: number | undefined) =>
        setTimeout(resolve, delay),
    },
    earlyUpdates: BootEarlyUpdates | undefined =
      readOptions.early ?? getHotReloadController(),
    maxPasses = Math.max(
      1,
      readOptions.maxPasses ?? BOOT_READ_MAX_PASSES,
    ),
    passes = 0,
    reportEvent: (event: BootReadEvent) => void = (event: BootReadEvent) => {
      try {
        readOptions.onEvent?.(event);
      } catch {}
    },
    sleep: (milliseconds?: number) => Promise<void> = (milliseconds?: number) =>
      new Promise<void>((resolveSleep) => {
        timers.setTimeout(resolveSleep, milliseconds);
      });
  function adoptQueuedVersion() {
    let queuedVersions: BootQueuedVersion[] | undefined = earlyUpdates?.queued;
    if (queuedVersions === undefined || queuedVersions.length === 0) return;
    let latestVersion: BootQueuedVersion = queuedVersions[queuedVersions.length - 1];
    if (port.version().version !== latestVersion.to.version)
      try {
        readPort.noteAdopted?.(latestVersion.to, queuedVersions[0].from);
      } catch {}
  }
  function wrapReadError(error?: unknown, contextTag?: string | undefined): BootReadErrorInstance {
    if (error instanceof BootReadError) return error;
    let status: number | undefined = getErrorHttpStatus(error);
    // 可选链对任何值都安全，这里只读取可能存在的 code 字段。
    return (error as { code?: unknown } | null | undefined)?.code === "redirected"
      ? new BootReadError(
          "unreadable",
          contextTag,
          contextTag + ": " + getErrorMessage(error),
        )
      : new BootReadError(
          status === 401 || status === 403 ? "access_revoked" : "unreadable",
          contextTag,
          contextTag + ": " + getErrorMessage(error),
          status,
        );
  }
  async function value(
    pathValue: unknown,
    path: string,
  ): Promise<PortReadText | undefined> {
    // 可选链对任何值都安全，这里只读取可能存在的 code 字段。
    if (
      !(
        (pathValue as { code?: unknown } | null | undefined)?.code !== "redirected" ||
        readPort.readTextUnchecked === undefined
      )
    )
      try {
        let fileText: PortReadText = await readPort.readTextUnchecked(path);
        reportEvent({
          type: "boot-took-redirected",
          path: path,
        });
        return fileText;
      } catch {
        return;
      }
  }
  function readWithRetry<Result>(
    filePath: string,
    readAttempt: () => Promise<Result>,
  ): Promise<Result>;
  function readWithRetry<Result>(
    filePath: string,
    readAttempt: () => Promise<Result>,
    onNotFound?: () => Promise<boolean> | boolean,
    onRetry?: (error: unknown) => Promise<Result | undefined> | Result | undefined,
  ): Promise<Result | null>;
  async function readWithRetry<Result>(
    filePath: string,
    readAttempt: () => Promise<Result>,
    onNotFound?: () => Promise<boolean> | boolean,
    onRetry?: (error: unknown) => Promise<Result | undefined> | Result | undefined,
  ): Promise<Result | null> {
    for (let attemptIndex = 0; ; attemptIndex++)
      try {
        return await readAttempt();
      } catch (error) {
        if (!isRetryableAccessFailure(error))
          throw wrapReadError(error, filePath);
        if (
          onNotFound !== undefined &&
          getErrorHttpStatus(error) === 404 &&
          (await onNotFound())
        )
          return null;
        if (attemptIndex >= retryWaits.length) {
          let fallbackValue: Result | undefined = await onRetry?.(error);
          if (fallbackValue !== undefined) return fallbackValue;
          throw wrapReadError(error, filePath);
        }
        passes += 1;
        let status = getErrorHttpStatus(error);
        reportEvent({
          type: "boot-retry",
          path: filePath,
          attempt: attemptIndex + 1,
          ...(status !== undefined
            ? {
                status: status,
              }
            : {}),
          waitMs: retryWaits[attemptIndex],
        });
        await sleep(retryWaits[attemptIndex]);
      }
  }
  async function readIndexFile(): Promise<PortReadText> {
    let getIndexFile: () => BootReadErrorInstance = (): BootReadErrorInstance =>
        new BootReadError(
          "no_index",
          indexPath,
          indexPath + " is not in this artifact",
          undefined,
          true,
        ),
      activeRetryWaits: number[] =
        readOptions.mayWrite === true
          ? retryWaits
          : PlatformAccessRetryItems;
    try {
      return await retryAccessFailure(
        (): Promise<PortReadText> => port.readText(indexPath),
        timers,
        (attempt: number, error?: unknown) => {
          passes += 1;
          reportEvent({
            type: "boot-retry",
            path: indexPath,
            attempt: attempt,
            ...(getErrorHttpStatus(error) !== undefined
              ? {
                  status: getErrorHttpStatus(error),
                }
              : {}),
            waitMs: activeRetryWaits[attempt - 1] ?? 0,
          });
        },
        activeRetryWaits,
      );
    } catch (error) {
      let fallbackValue: PortReadText | undefined = await value(error, indexPath);
      if (fallbackValue !== undefined) return fallbackValue;
      throw readOptions.mayWrite !== true || getErrorHttpStatus(error) === 404
        ? getIndexFile()
        : new BootReadError(
            "unreadable",
            indexPath,
            indexPath + ": " + getErrorMessage(error),
            getErrorHttpStatus(error),
          );
    }
  }
  let index = 0;
  async function readProjectFiles(): Promise<DesignFilesListing> {
    for (;;) {
      let indexFile: DesignFilesListing = await readWithRetry(
        "_files.json",
        (): Promise<DesignFilesListing> => port.list(),
      );
      if (
        readOptions.mayWrite !== true ||
        !isNarrowedFileContext(indexFile, port) ||
        index >= retryWaits.length
      )
        return indexFile;
      let waitMs: number = retryWaits[index];
      index += 1;
      passes += 1;
      reportEvent({
        type: "boot-retry",
        path: "_files.json",
        attempt: index,
        reason: "narrowed",
        waitMs: waitMs,
      });
      await sleep(waitMs);
      try {
        readPort.forgetBootListing?.();
      } catch {}
    }
  }
  let callback: (path: string) => () => Promise<boolean> =
      (path: string): (() => Promise<boolean>) =>
      async (): Promise<boolean> => {
        adoptQueuedVersion();
        let files = await port.list().catch(() => {});
        return (
          files !== undefined &&
          !isNarrowedFileContext(files, port) &&
          !files.some((file: PortListedFile) => file.path === path)
        );
      },
    fileVersion: PortReadText | undefined,
    entries: Map<string, PortReadText> = new Map(),
    fileHashes: Map<string, string> = new Map();
  for (let count = 1; ; count++) {
    adoptQueuedVersion();
    let version: string = port.version().version,
      listedFiles: DesignFilesListing = await readProjectFiles(),
      isNarrowed: boolean = isNarrowedFileContext(listedFiles, port),
      indexEntries: Map<string, PortListedFile> = new Map(
        listedFiles.map((file: PortListedFile): [string, PortListedFile] => [file.path, file]),
      ),
      entry = indexEntries.get(indexPath);
    if (entry === undefined) {
      if (!isNarrowed)
        throw new BootReadError(
          "no_index",
          indexPath,
          indexPath + " is not in this artifact",
          undefined,
          false,
        );
      fileVersion = await readIndexFile();
    }
    for (let path of [...entries.keys()]) {
      let indexEntry = indexEntries.get(path);
      (indexEntry === undefined || !wantsFile(indexEntry)) &&
        (entries.delete(path), fileHashes.delete(path));
    }
    let filesToRead: PortListedFile[] = [
      ...(entry !== undefined ? [entry] : []),
      ...listedFiles.filter(
        (file: PortListedFile): boolean =>
          file.path !== indexPath && wantsFile(file),
      ),
    ].filter(
      (file: PortListedFile) => fileHashes.get(file.path) !== file.sha256,
    );
    const batchReads: Map<string, PortReadText> | null =
      filesToRead.length > 1 && readPort.readTextBatch !== undefined
        ? await readPort.readTextBatch(filesToRead.map((file: PortListedFile) => file.path)).catch(() => null)
        : null;
    const remainingFiles: PortListedFile[] = [];
    for (const file of filesToRead) {
      const hit = batchReads?.get(file.path);
      if (hit !== undefined && hit.sha256 === file.sha256) {
        file.path === indexPath ? (fileVersion = hit) : entries.set(file.path, hit);
        fileHashes.set(file.path, file.sha256);
      } else {
        remainingFiles.push(file);
      }
    }
    await Promise.all(
      remainingFiles.map(async (file: PortListedFile): Promise<void> => {
        let fileContent: PortReadText | null = await readWithRetry(
          file.path,
          (): Promise<PortReadText> => port.readText(file.path),
          callback(file.path),
          (error?: unknown): Promise<PortReadText | undefined> => value(error, file.path),
        );
        if (fileContent === null) {
          reportEvent({
            type: "boot-removed",
            path: file.path,
          });
          entries.delete(file.path);
          fileHashes.delete(file.path);
          file.path === indexPath && (fileVersion = undefined);
          return;
        }
        file.path === indexPath
          ? (fileVersion = fileContent)
          : entries.set(file.path, fileContent);
        fileHashes.set(file.path, file.sha256);
      }),
    );
    adoptQueuedVersion();
    let nextVersion: string = port.version().version;
    if (nextVersion === version || count >= maxPasses) {
      if (fileVersion === undefined)
        throw new BootReadError(
          "no_index",
          indexPath,
          indexPath + " was removed while the editor booted",
        );
      return {
        version: port.version(),
        listing: listedFiles,
        index: fileVersion,
        files: entries,
        retries: passes,
        passes: count,
        ...(isNarrowed
          ? {
              narrowed: true,
            }
          : {}),
      };
    }
    reportEvent({
      type: "boot-moved",
      from: version,
      to: nextVersion,
    });
  }
}
function classifyBootstrapFailure(error?: unknown): BootstrapFailure {
  return error instanceof IndexFileError
    ? error.code === "newer_version"
      ? "newer_build"
      : error.code === "unreadable"
        ? "damaged_index"
        : "transient"
    : error instanceof BootReadError &&
        (error.code === "no_index" || error.code === "access_revoked")
      ? error.code
      : "transient";
}
function getBootstrapRetryDelay(error?: unknown, attempt?: number) {
  let retryIndex = Number.isFinite(attempt)
    // Number.isFinite 为真时已确认是数字。
    ? Math.floor(attempt as number)
    : 0;
  return isPermanentBootstrapFailure(error)
    ? undefined
    : BOOT_RETRY_BACKOFF_MS[
        Math.min(Math.max(0, retryIndex), BOOT_RETRY_BACKOFF_MS.length - 1)
      ];
}
function getRestartDelay(
  error: unknown,
  update: { changed: { path: string }[] },
  indexPath: string,
  elapsedMs: number,
) {
  let failureCategory: BootstrapFailure = classifyBootstrapFailure(error);
  if (failureCategory === "transient")
    return Math.max(0, BOOT_RETRY_BACKOFF_MS[0] - elapsedMs);
  if (
    !(
      failureCategory !== "access_revoked" &&
      !update.changed.some(
        (file: { path: string }) => file.path === indexPath,
      )
    )
  )
    return Math.max(0, DAMAGED_INDEX_RETRY_DELAY_MS - elapsedMs);
}
export {
  BOOT_READ_MAX_PASSES,
  BOOT_RETRY_BACKOFF_MS,
  BootReadError,
  classifyBootstrapFailure,
  DAMAGED_INDEX_RETRY_DELAY_MS,
  getBootstrapRetryDelay,
  getErrorHttpStatus,
  getErrorMessage,
  getRestartDelay,
  isPermanentBootstrapFailure,
  readBootFiles,
};
