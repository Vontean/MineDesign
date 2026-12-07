import { uiMessage } from '@minedesign/contracts/ui-messages';
/** Restored application module; prepare first, initialize in original order. */
import { listWritableFiles, retryAccessFailure } from "./access-retry";
import { getCachedHostCapability } from "./host-capabilities";
import { getHotReloadController } from "./hot-reload";
import { isApplicationCodeFile } from "./project-paths";
import type { HotVersion, HotFileChange, HotUpdate, HotAnswer, FilesHotCapability, HotVersionView, HotTimers, HotFileError,
  HotListedFile, HotFileBytes, HotFetchedFile, IncomingChange, HotFilePort, HotRemoteUpdate, HotQueuedUpdate, HotOwedUpdate,
  HotEvent, HotEarlyController, HotStats, HotHoldOptions, FilesHotReloadOptions, FilesHotReloadController } from "../contracts/hot-reload";

const DEFAULT_FILE_READ_RETRY_DELAYS_MS = [
  150, 300, 600, 1e3, 2e3, 2e3, 2e3, 2e3, 2e3, 2e3, 2e3, 2e3,
];
const MAX_FILE_READ_ATTEMPTS = 4;
const readWindowName = (): string => {
  try {
    return typeof window === "undefined"
      ? ""
      : String((window).name ?? "");
  } catch {
    return "";
  }
};
const RESTART_RATE_WINDOW_MS = 6e4;
const MAX_RESTARTS_PER_WINDOW = 1;
const MAX_RETAINED_HOT_EVENTS = 50;
const changedFileSha = (source: HotFileChange): string | null =>
  source.kind === "removed"
    ? null
    : typeof source.to == "string"
      ? source.to
      : null;
const summarizeError = (error?: unknown): string =>
  (error instanceof Error
    ? error.message
    // 入参来自 catch 与宿主错误对象，运行时按可选 message 读取
    : String((error as { message?: unknown } | null | undefined)?.message ?? error)
  ).slice(0, 120);
const readUpdateVersion = (updateVersion: HotVersion): HotVersionView => ({
  version: updateVersion.ver,
  ...(updateVersion.seq !== undefined
    ? {
        seq: updateVersion.seq,
      }
    : {}),
});
const describeChangedFiles = (
  changes: HotFileChange[] | null,
  isCodePath: (path: string) => boolean,
): { path: string; kind: string; klass: string }[] | null =>
  changes === null
    ? null
    : changes.map(
        (source: HotFileChange): { path: string; kind: string; klass: string } => ({
          path: source.path,
          kind: String(source.kind),
          klass: isCodePath(source.path) ? "code" : "content",
        }),
      );
const describeUpdateMethods = (update: HotUpdate): "calls" | "string" =>
  typeof update.adopt == "function" ? "calls" : "string";
const HOT_RESTART_READY_TIMEOUT_MS = 4500;
function getHotCapability(): FilesHotCapability | null {
  let hotCapability = getCachedHostCapability("hot");
  return (typeof hotCapability == "object" || typeof hotCapability == "function") &&
    hotCapability !== null
    ? hotCapability
    : null;
}
function hasHotRestartToken(
  windowName: string = readWindowName(),
): boolean {
  try {
    let restartToken: unknown = JSON.parse(windowName)?.hot?.k;
    return typeof restartToken == "string" && restartToken !== "";
  } catch {
    return false;
  }
}
function canHotRestart(
  hotCapability: FilesHotCapability | null = getHotCapability(),
  windowName?: string,
): boolean {
  return typeof hotCapability?.restart == "function" && hasHotRestartToken(windowName);
}
function awaitHotRestartReady(
  ready?: PromiseLike<unknown>,
  holdOptions: HotHoldOptions = {},
): Promise<void> {
  let timers: HotTimers = holdOptions.timers ?? {
      setTimeout: (run: () => void, delayMs?: number | undefined): ReturnType<typeof setTimeout> =>
        setTimeout(run, delayMs),
      clearTimeout: (timer?: ReturnType<typeof setTimeout>): void => clearTimeout(timer),
    },
    now: () => number = (): number => timers.now?.() ?? Date.now(),
    holdStartedAt = now();
  return new Promise<void>((resolve: () => void) => {
    let finished = false,
      finish = (timedOut?: boolean): void => {
        if (!finished) {
          finished = true;
          timedOut || timers.clearTimeout?.(holdTimer);
          try {
            holdOptions.onEvent?.({
              type: "reveal",
              heldMs: now() - holdStartedAt,
              timedOut: timedOut,
              carried: holdOptions.carried === true,
            });
          } catch {}
          resolve();
        }
      },
      holdTimer: ReturnType<typeof setTimeout> = timers.setTimeout(
        (): void => finish(true),
        holdOptions.holdMs ?? HOT_RESTART_READY_TIMEOUT_MS,
      );
    Promise.resolve(ready).then(
      (): void => finish(false),
      (): void => finish(false),
    );
  });
}
function createFilesHotReloadController(
  controllerOptions: FilesHotReloadOptions,
): FilesHotReloadController {
  let hotCapability: FilesHotCapability | null =
      controllerOptions.hot !== undefined ? controllerOptions.hot : getHotCapability(),
    stats: HotStats = {
      updates: 0,
      applied: 0,
      deferred: 0,
      restarts: 0,
      fetchRetries: 0,
    },
    recentEvents: HotEvent[] = [];
  if (
    controllerOptions.embedded === true ||
    hotCapability === null ||
    typeof hotCapability.accept != "function"
  )
    return {
      dispose: () => {},
      active: false,
      stats: (): HotStats => ({
        ...stats,
      }),
      events: recentEvents,
    };
  let { port: filePort }: FilesHotReloadOptions = controllerOptions,
    listingPort: HotFilePort = filePort,
    isCodePath: (path: string) => boolean = controllerOptions.isCode ?? isApplicationCodeFile,
    retryDelaysMs: number[] = controllerOptions.retryMs ?? DEFAULT_FILE_READ_RETRY_DELAYS_MS,
    timers: HotTimers = controllerOptions.timers ?? {
      setTimeout: (run: () => void, delayMs?: number | undefined): ReturnType<typeof setTimeout> =>
        setTimeout(run, delayMs),
      clearTimeout: (timer?: ReturnType<typeof setTimeout>): void => clearTimeout(timer),
      now: (): number => Date.now(),
    },
    now: () => number = (): number => timers.now?.() ?? Date.now(),
    disposed = false,
    restartTimer: ReturnType<typeof setTimeout> | undefined,
    queuedRestartReason: string | undefined,
    restartTimes: number[] = [],
    cachedListing: Map<string, string | null> | undefined;
  listingPort.knownListing === undefined &&
    filePort.list().then(
      (listedFiles: HotListedFile[]) => {
        cachedListing ??= new Map(
          listedFiles.map(
            (file: HotListedFile): [string, string | null] => [file.path, file.sha256],
          ),
        );
      },
      () => {},
    );
  function recordEvent(event: HotEvent): void {
    recentEvents.push(event);
    recentEvents.length > MAX_RETAINED_HOT_EVENTS && recentEvents.shift();
    try {
      controllerOptions.onEvent
        ? controllerOptions.onEvent(event)
        : (globalThis).console?.debug?.(
            "[hot]",
            JSON.stringify(event),
          );
    } catch {}
  }
  let notifyBeforeRestart: (reason: string) => void = (reason: string): void => {
    try {
      controllerOptions.onBeforeRestart?.(reason);
    } catch {}
  };
  function scheduleRestart(restartReason?: string, delayMs = 0): void {
    queuedRestartReason ??= restartReason;
    if (restartTimer !== undefined || disposed) return;
    let restartWhenIdle = () => {
      restartTimer = undefined;
      if (disposed || queuedRestartReason === undefined) return;
      if (controllerOptions.isBusy?.() === true) {
        restartTimer = timers.setTimeout(restartWhenIdle, controllerOptions.busyPollMs ?? 250);
        return;
      }
      let currentTime = now();
      for (
        ;
        restartTimes.length > 0 &&
        currentTime - restartTimes[0] > RESTART_RATE_WINDOW_MS;

      )
        restartTimes.shift();
      if (restartTimes.length >= MAX_RESTARTS_PER_WINDOW) {
        restartTimer = timers.setTimeout(
          restartWhenIdle,
          RESTART_RATE_WINDOW_MS - (currentTime - restartTimes[0]) + 1,
        );
        return;
      }
      restartTimes.push(currentTime);
      let reason: string = queuedRestartReason;
      queuedRestartReason = undefined;
      stats.restarts += 1;
      notifyBeforeRestart(reason);
      try {
        // 前面已排除 hotCapability 为 null，闭包内保留断言
        hotCapability!.restart?.({
          note: reason,
        });
      } catch {}
    };
    restartTimer = timers.setTimeout(restartWhenIdle, delayMs);
  }
  async function diffFileListing(): Promise<IncomingChange[]> {
    let previousListing = new Map<string, string | null>(listingPort.knownListing?.() ?? cachedListing ?? []),
      latestListing = new Map<string, string | null>(
        (await listWritableFiles(filePort)).map(
          (file: HotListedFile): [string, string | null] => [file.path, file.sha256],
        ),
      );
    cachedListing = latestListing;
    let changes: IncomingChange[] = [];
    for (let [filePath, sha] of latestListing)
      previousListing.get(filePath) !== sha &&
        changes.push({
          path: filePath,
          sha256: sha,
        });
    for (let filePath of previousListing.keys())
      latestListing.has(filePath) ||
        changes.push({
          path: filePath,
          sha256: null,
        });
    return changes.sort(
      (left: IncomingChange, right: IncomingChange) =>
        left.path < right.path ? -1 : 1,
    );
  }
  function handleHotUpdate(update: HotUpdate): HotAnswer {
    if (disposed) return void update.restart?.();
    stats.updates += 1;
    let previousVersion = readUpdateVersion(update.from),
      nextVersion = readUpdateVersion(update.to),
      isBusy = controllerOptions.isBusy?.() === true,
      restartCause: string | undefined =
        update.required !== "none"
          ? "required"
          : update.changed !== null &&
              update.changed.some(
                (change: HotFileChange): boolean => isCodePath(change.path),
              )
            ? "code"
            : undefined,
      updateEvent: HotEvent = {
        type: "update",
        from: previousVersion.version,
        to: nextVersion.version,
        ...(previousVersion.seq !== undefined
          ? {
              fromSeq: previousVersion.seq,
            }
          : {}),
        ...(nextVersion.seq !== undefined
          ? {
              toSeq: nextVersion.seq,
            }
          : {}),
        required: String(update.required),
        shape: describeUpdateMethods(update),
        changed: describeChangedFiles(update.changed, isCodePath),
        busy: isBusy,
      };
    if (restartCause !== undefined) {
      let restartExplanation =
          restartCause === "code"
            ? "a changed path is the page\u2019s own code: " +
              (update.changed ?? [])
                .filter((change: HotFileChange): boolean => isCodePath(change.path))
                .map((change: HotFileChange): string => change.path)
                .join(", ")
            : "required is " + String(update.required),
        contentChanges: HotFileChange[] =
          restartCause === "code" && update.changed !== null
            ? update.changed.filter(
                (change: HotFileChange) => !isCodePath(change.path),
              )
            : [];
      if (
        isBusy &&
        controllerOptions.contentWhileBusy !== false &&
        contentChanges.length > 0 &&
        typeof update.adopt == "function"
      ) {
        try {
          update.adopt();
        } catch (adoptError) {
          recordEvent({
            ...updateEvent,
            decision: "restart",
            get why() { return ("u.adopt() threw: ") + (summarizeError(adoptError)); },
          });
          notifyBeforeRestart("adopt failed");
          return void update.restart?.();
        }
        recordEvent({
          ...updateEvent,
          decision: "adopt",
          get why() { return (((restartExplanation) + ("; the person is busy, so the ")) + (String(contentChanges.length))) + (" content row(s) are applied in place now and the restart waits"); },
        });
        recordEvent({
          type: "deferred",
          from: previousVersion.version,
          to: nextVersion.version,
          reason: "code",
        });
        stats.deferred += 1;
        let contentAdoptedAt = now();
        try {
          listingPort.noteAdopted?.(nextVersion, previousVersion);
        } catch {}
        scheduleRestart("deferred-update", controllerOptions.busyPollMs ?? 250);
        return applyHotUpdate(contentChanges, previousVersion, nextVersion, contentAdoptedAt, false).catch(
          (applyError: unknown) => (
            recordEvent({
              type: "restart",
              from: previousVersion.version,
              to: nextVersion.version,
              reason: "apply-failed",
              asked: true,
              error: summarizeError(applyError),
            }),
            scheduleRestart("apply-failed"),
            "applied"
          ),
        );
      }
      return isBusy && typeof update.defer == "function"
        ? (update.defer(),
          (stats.deferred += 1),
          recordEvent({
            ...updateEvent,
            decision: "defer",
            get why() { return (restartExplanation) + ("; the person is mid-gesture or typing, so the restart waits"); },
          }),
          recordEvent({
            type: "deferred",
            from: previousVersion.version,
            to: nextVersion.version,
            reason: restartCause,
          }),
          scheduleRestart("deferred-update", controllerOptions.busyPollMs ?? 250),
          "deferred")
        : ((stats.restarts += 1),
          recordEvent({
            ...updateEvent,
            decision: "restart",
            why: restartExplanation,
          }),
          recordEvent({
            type: "restart",
            from: previousVersion.version,
            to: nextVersion.version,
            reason: restartCause,
            asked: true,
          }),
          notifyBeforeRestart(
            restartCause === "code"
              ? "code changed"
              : "required: " + String(update.required),
          ),
          void update.restart?.());
    }
    try {
      update.adopt?.();
    } catch (adoptError) {
      recordEvent({
        ...updateEvent,
        decision: "restart",
        get why() { return ("u.adopt() threw: ") + (summarizeError(adoptError)); },
      });
      notifyBeforeRestart("adopt failed");
      return void update.restart?.();
    }
    recordEvent({
      ...updateEvent,
      decision: "adopt",
      why:
        update.changed === null
          ? "the shell sent no diff (changed: null); the listing is diffed after adopt"
          : "content only",
    });
    let adoptedAt = now();
    try {
      listingPort.noteAdopted?.(nextVersion, previousVersion);
    } catch {}
    return applyHotUpdate(update.changed, previousVersion, nextVersion, adoptedAt, false).catch(
      (applyError: unknown) => (
        recordEvent({
          type: "restart",
          from: previousVersion.version,
          to: nextVersion.version,
          reason: "apply-failed",
          asked: true,
          error: summarizeError(applyError),
        }),
        scheduleRestart("apply-failed"),
        "applied"
      ),
    );
  }
  async function applyHotUpdate(
    changedFiles: HotFileChange[] | null,
    previousVersion: HotVersionView,
    nextVersion: HotVersionView,
    adoptedAt: number,
    isEarlyUpdate: boolean,
  ): Promise<"applied"> {
    let fetchRetryCount = 0,
      reportedPendingFetch = false,
      restartAfterApplyFailure: (
        reason: string,
        error?: unknown,
      ) => "applied" = (
        reason: string,
        error?: unknown,
      ) => (
        recordEvent({
          type: "restart",
          from: previousVersion.version,
          to: nextVersion.version,
          reason: reason,
          asked: true,
          ...(error !== undefined
            ? {
                error: summarizeError(error),
              }
            : {}),
        }),
        scheduleRestart(reason),
        "applied"
      ),
      readErrorStatus: (error: HotFileError) => number | undefined = (error: HotFileError) => {
        let status: unknown = error?.status;
        return typeof status == "number" ? status : undefined;
      },
      fetchWithRetry: <T>(filePath: string, fetchFile: () => Promise<T>) => Promise<T> = <T>(
        filePath: string,
        fetchFile: () => Promise<T>,
      ): Promise<T> => {
        let attempts = 0;
        return retryAccessFailure(
          (): Promise<T> => ((attempts += 1), fetchFile()),
          timers,
          (attempt: number, error: HotFileError) => {
            fetchRetryCount += 1;
            stats.fetchRetries += 1;
            let status: number | undefined = readErrorStatus(error),
              redirectedTo: unknown = error?.redirectedTo;
            recordEvent({
              type: "fetch",
              to: nextVersion.version,
              path: filePath,
              attempt: attempt,
              ok: false,
              ...(status !== undefined
                ? {
                    status: status,
                  }
                : {}),
              msAfterAdopt: now() - adoptedAt,
              ...(typeof redirectedTo == "string"
                ? {
                    redirectedTo: redirectedTo,
                  }
                : {}),
            });
            attempt >= MAX_FILE_READ_ATTEMPTS &&
              !reportedPendingFetch &&
              ((reportedPendingFetch = true),
              recordEvent({
                type: "pending",
                from: previousVersion.version,
                to: nextVersion.version,
                paths: [filePath],
                msAfterAdopt: now() - adoptedAt,
              }));
          },
          retryDelaysMs,
        ).then(
          (response: T): T => (
            recordEvent({
              type: "fetch",
              to: nextVersion.version,
              path: filePath,
              attempt: attempts,
              ok: true,
              msAfterAdopt: now() - adoptedAt,
            }),
            response
          ),
        );
      },
      incomingChanges: IncomingChange[];
    try {
      incomingChanges =
        changedFiles === null
          ? await fetchWithRetry("_files.json", diffFileListing)
          : changedFiles.map(
              (change: HotFileChange): IncomingChange => ({
                path: change.path,
                sha256: changedFileSha(change),
              }),
            );
    } catch (listingError) {
      return restartAfterApplyFailure("fetch-exhausted", listingError);
    }
    if (
      changedFiles === null &&
      incomingChanges.some((change: IncomingChange): boolean => isCodePath(change.path))
    )
      if (
        controllerOptions.contentWhileBusy !== false &&
        controllerOptions.isBusy?.() === true &&
        incomingChanges.some((change: IncomingChange) => !isCodePath(change.path))
      ) {
        recordEvent({
          type: "restart",
          from: previousVersion.version,
          to: nextVersion.version,
          reason: "code-after-adopt",
          asked: true,
        });
        scheduleRestart("code-after-adopt");
        incomingChanges = incomingChanges.filter(
          (change: IncomingChange) => !isCodePath(change.path),
        );
      } else return restartAfterApplyFailure("code-after-adopt");
    if (cachedListing !== undefined && changedFiles !== null)
      for (let change of incomingChanges)
        change.sha256 === null
          ? cachedListing.delete(change.path)
          : cachedListing.set(change.path, change.sha256);
    incomingChanges = incomingChanges.filter(
      (change: IncomingChange) =>
        listingPort.olderThanMyWrite?.(nextVersion.version, change.path) !== true,
    );
    let applicableChanges: IncomingChange[] = isEarlyUpdate
      ? incomingChanges.slice()
      : incomingChanges.filter((change: IncomingChange) => {
          let heldSha = listingPort.heldSha?.(change.path);
          if (heldSha === undefined || heldSha !== change.sha256) return true;
          let liveSha = listingPort.liveSha?.(change.path);
          return liveSha !== undefined && liveSha !== change.sha256;
        });
    try {
      listingPort.noteIncoming?.(incomingChanges);
    } catch {}
    let canReadByReference: (filePath: string) => boolean = (filePath: string) => {
        try {
          return listingPort.answersByReference?.(filePath) === true;
        } catch {
          return false;
        }
      },
      changedExistingFiles: IncomingChange[] = applicableChanges.filter(
        (change: IncomingChange) => change.sha256 !== null,
      ),
      filesToFetch: IncomingChange[] = changedExistingFiles.filter(
        (change: IncomingChange) => !canReadByReference(change.path),
      ),
      fetchedFiles: Map<string, HotFetchedFile> = new Map(),
      grantLagMs: number | undefined,
      lastFetchError: unknown;
    if (filesToFetch.length === 0 && changedExistingFiles.length > 0 && changedFiles !== null)
      try {
        await fetchWithRetry(
          "_files.json",
          (): Promise<unknown> => listWritableFiles(filePort),
        );
        grantLagMs = now() - adoptedAt;
      } catch (listingError) {
        return restartAfterApplyFailure("fetch-exhausted", listingError);
      }
    let fetchResults: boolean[] = await Promise.all(
      filesToFetch.map(
        (change: IncomingChange): Promise<boolean> =>
          fetchWithRetry(
            change.path,
            (): Promise<HotFileBytes> => filePort.readBytes(change.path),
          ).then(
            (fileBytes: HotFileBytes) => {
              grantLagMs ??= now() - adoptedAt;
              let fetchedFile: HotFetchedFile = {
                ...fileBytes,
                sha256: change.sha256 ?? fileBytes.sha256,
              };
              fetchedFiles.set(change.path, fetchedFile);
              try {
                listingPort.primeRead?.(change.path, fetchedFile);
              } catch {}
              return true;
            },
            (error: unknown) => ((lastFetchError = error), false),
          ),
      ),
    );
    grantLagMs !== undefined &&
      ((stats.lastGrantLagMs = grantLagMs),
      (stats.maxGrantLagMs = Math.max(stats.maxGrantLagMs ?? 0, grantLagMs)));
    if (fetchResults.includes(false)) return restartAfterApplyFailure("fetch-exhausted", lastFetchError);
    let remoteUpdate: HotRemoteUpdate = {
      from: previousVersion,
      to: nextVersion,
      changed: applicableChanges,
    };
    try {
      applicableChanges.length > 0 && (await controllerOptions.applyRemote(remoteUpdate, fetchedFiles));
    } catch (applyError) {
      return restartAfterApplyFailure("apply-failed", applyError);
    }
    try {
      listingPort.noteRemote?.(remoteUpdate);
    } catch {}
    stats.applied += 1;
    recordEvent({
      type: "applied",
      from: previousVersion.version,
      to: nextVersion.version,
      rows: incomingChanges.length,
      applied: applicableChanges.length,
      fetched: fetchedFiles.size,
      ...(changedExistingFiles.length > filesToFetch.length
        ? {
            skipped: changedExistingFiles.length - filesToFetch.length,
          }
        : {}),
      retries: fetchRetryCount,
      ...(grantLagMs !== undefined
        ? {
            grantLagMs: grantLagMs,
          }
        : {}),
      ms: now() - adoptedAt,
      paths: applicableChanges.map((change: IncomingChange): string => change.path),
      ...(isEarlyUpdate
        ? {
            early: true,
          }
        : {}),
    });
    return "applied";
  }
  let earlyController: HotEarlyController | undefined =
    controllerOptions.early ?? getHotReloadController(hotCapability);
  controllerOptions.snapshot !== undefined &&
    typeof hotCapability.snapshot == "function" &&
    hotCapability.snapshot(
      (snapshotContext: unknown): unknown =>
        disposed ? undefined : controllerOptions.snapshot!(snapshotContext),
    );
  earlyController?.attach === undefined &&
    (controllerOptions.restore !== undefined || controllerOptions.reveal !== undefined) &&
    typeof hotCapability.ready == "function" &&
    hotCapability.ready((carriedState: unknown) => {
      if (!disposed) {
        try {
          controllerOptions.restore?.(carriedState);
        } catch {}
        return controllerOptions.reveal === undefined
          ? undefined
          : awaitHotRestartReady(controllerOptions.reveal, {
              holdMs: controllerOptions.revealHoldMs,
              timers: timers,
              carried: carriedState != null,
              onEvent: recordEvent,
            });
      }
    });
  hotCapability.accept(handleHotUpdate);
  if (earlyController !== undefined) {
    earlyController.attach?.({
      ...(controllerOptions.snapshot !== undefined
        ? {
            snapshot: (snapshotContext: unknown): unknown =>
              disposed ? undefined : controllerOptions.snapshot!(snapshotContext),
          }
        : {}),
      ...(controllerOptions.restore !== undefined
        ? {
            restore: (carriedState: unknown) => {
              disposed || controllerOptions.restore!(carriedState);
            },
          }
        : {}),
      ...(controllerOptions.reveal !== undefined
        ? {
            reveal: controllerOptions.reveal,
          }
        : {}),
      onEvent: recordEvent,
      onBeforeRestart: notifyBeforeRestart,
    });
    earlyController.release();
    let owedRestart: HotOwedUpdate | undefined = earlyController.takeOwed?.();
    owedRestart !== undefined &&
      (recordEvent({
        type: "restart",
        from: owedRestart.from.version,
        to: owedRestart.to.version,
        reason: "deferred-update",
        asked: true,
      }),
      scheduleRestart("deferred-update", controllerOptions.busyPollMs ?? 250));
    let queuedUpdates: HotQueuedUpdate[] = earlyController.queued.splice(0);
    if (queuedUpdates.length > 0) {
      let needsListingDiff: boolean = queuedUpdates.some(
          (update: HotQueuedUpdate) => update.changed === null,
        ),
        changesByPath: Map<string, HotFileChange> = new Map();
      if (!needsListingDiff)
        for (let update of queuedUpdates)
          // needsListingDiff 为 false 时上面 some 已确认每条 queuedChanged 都不是 null
          for (let change of update.changed as HotFileChange[])
            changesByPath.set(change.path, change);
      let firstUpdate: HotQueuedUpdate = queuedUpdates[0],
        lastUpdate: HotQueuedUpdate = queuedUpdates[queuedUpdates.length - 1];
      stats.updates += queuedUpdates.length;
      try {
        listingPort.noteAdopted?.(lastUpdate.to, firstUpdate.from);
      } catch {}
      applyHotUpdate(
        needsListingDiff ? null : [...changesByPath.values()],
        firstUpdate.from,
        lastUpdate.to,
        firstUpdate.at,
        true,
      ).catch((applyError: unknown) => {
        recordEvent({
          type: "restart",
          from: firstUpdate.from.version,
          to: lastUpdate.to.version,
          reason: "apply-failed",
          asked: true,
          error: summarizeError(applyError),
        });
        scheduleRestart("apply-failed");
      });
    }
  }
  return {
    get active(): boolean {
      return !disposed;
    },
    stats: (): HotStats => ({
      ...stats,
    }),
    events: recentEvents,
    dispose() {
      disposed = true;
      restartTimer !== undefined &&
        (timers.clearTimeout(restartTimer), (restartTimer = undefined));
    },
  };
}
export {
  awaitHotRestartReady,
  canHotRestart,
  createFilesHotReloadController,
  getHotCapability,
  hasHotRestartToken,
  describeUpdateMethods as PlatformFilesHotReloadAdopt,
  HOT_RESTART_READY_TIMEOUT_MS as PlatformFilesHotReloadConstant,
  DEFAULT_FILE_READ_RETRY_DELAYS_MS as PlatformFilesHotReloadItems,
  changedFileSha as PlatformFilesHotReloadKind,
  MAX_FILE_READ_ATTEMPTS as PlatformFilesHotReloadLimit,
  readWindowName as PlatformFilesHotReloadName,
  describeChangedFiles as PlatformFilesHotReloadPath,
  summarizeError as PlatformFilesHotReloadSlice,
  readUpdateVersion as PlatformFilesHotReloadVer,
};
