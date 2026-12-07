import { uiMessage } from '@minedesign/contracts/ui-messages';
/** Restored application module; prepare first, initialize in original order. */
import { selectDesignCover } from "./design-cover";
import { isFrameCaptureDocument } from "../platform/frame-environment";
import { waitForActiveDesignFramesReady, waitForDesignFramesReady } from "../canvas/frame-readiness";
import { Button } from "@minedesign/cds/button/button";
import { initializeCdsIndex } from "@minedesign/cds/index";
import { load_react_jsx_runtime } from "../dependencies";
import { recordPublishedVersion, removePublishedFiles, resetPublishedFileIndex, updatePublishedFileIndex } from "../design-system/published-files";
import { clearPendingFileOverlay, setPublishedFileReferences } from "../design-system/type-declarations";
import { closeEditorToast, showEditorActionToast, showEditorToast } from "../editor/chrome/pending-toasts";
import { announce } from "../editor/accessibility/announcer";
import { setEditorOwnsUndoProbe, setUndoGestureObserver } from "../editor/history-ownership";
import { configureHistoryRebase, markRecentFileEdit, getCapturedHistoryRebaseNow } from "../editor/model/history-rebase";
import { describeMergeField, mergeDcDocuments } from "../editor/model/three-way-merge";
import { currentEditingArtboardPath } from "../editor/session/artboard-state";
import { toModuleNamespace, type ModuleNamespace } from "../module-helpers";
import { listWritableFiles, retryAccessFailure } from "../platform/access-retry";
import { restoreBrowserCrashStash } from "../platform/crash-stash";
import { convertDatabaseDesignToFiles, type DesignConversionFilePort } from "../platform/database-conversion";
import { createDesignFilesPort, type DesignFilesPort, type PortListedFile } from "../platform/design-files-port";
import { buildDesignDocumentFromIndex, normalizeDesignIndex, orderedDesignMapKeys } from "../platform/design-index";
import { artboardStorePath, canvasMetadataFile, isArtboardFile, isDesignSystemFile } from "../platform/file-content";
import { createFilesDesignDocument, hasUnstashedUnsendableEdits, validateListedDesignFile } from "../platform/files-design-document";
import { canHotRestart, createFilesHotReloadController, getHotCapability, PlatformFilesHotReloadItems, PlatformFilesHotReloadLimit } from "../platform/files-hot-reload";
import { healthReporter } from "../platform/health-and-analytics";
import { classifyHotEditMetric, createHotDebugger, createNoopHotDebugger } from "../platform/hot-debugger";
import { applicationBootTime, hotReloadController, isEmbeddedApplication } from "../platform/hot-reload";
import { announceMigrationReopen } from "../platform/migration-state";
import { isReservedProjectPath, projectMetadataPaths, projectPathPrefix } from "../platform/project-paths";
import { createSaveEventReporter } from "../platform/save-events";
import { getSnapshotDatabaseAdapter, readPortVersion } from "../platform/snapshot-database";
import { getStorageMigrationMarker, getStorageModeFromJson } from "../platform/storage-migration";
import { monitorDocumentLoadHealth, monitorDocumentSaveHealth } from "../platform/sync-health";
import { completeThumbnailAfterPromise, waitForThumbnailPaint } from "../platform/thumbnail";
import { resolveDesignWriteAccess } from "../platform/write-access";
import type { StashPrompt } from "../platform/design-stash-offer";
import type { BoardClashOffer } from "../contracts/board-clash";
import type { Artboard } from "../contracts/canvas";
import type { HotFilePort } from "../contracts/hot-reload";
import type { DesignBootBuildArgs, DesignBootFactory, DesignBootListing, DesignBootListingEntry, DesignBootWriteAccess } from "../contracts/application-boot";

/** 会话里的视图快照：focused 与按存储键保存的视图值。 */
interface DesignViewSnapshot {
  focused?: unknown;
  view?: Record<string, unknown> | null;
}
/** 恢复提示读取的字段。 */
type CrashRecoveryPrompt = StashPrompt;
/** 保存被覆盖时提示的编辑。 */
interface DroppedEdit {
  file: string;
  putBack(): void;
}
/** 启动模式判定所需的文件读取入口。 */
interface DesignBootstrapOptions {
  embedded: boolean;
  narrowed?: boolean;
  ask?(path: string): Promise<string | null | undefined>;
}
/** 启动器注入的定时器。 */
interface DesignBootstrapTimers {
  setTimeout(timerTask: (value?: unknown) => void, delayMs?: number): unknown;
}
/** 热调试器与保存事件回调的签名。 */
type HotDebuggerShape = ReturnType<typeof createNoopHotDebugger>;
type SaveStartArgs = Parameters<HotDebuggerShape["saveStart"]>;
type SaveEndArgs = Parameters<HotDebuggerShape["saveEnd"]>;
type DebugSources = Parameters<HotDebuggerShape["provide"]>[0];
/** 崩溃暂存句柄。 */
type CrashStashShape = NonNullable<Awaited<ReturnType<typeof restoreBrowserCrashStash>>>;

var restoredDesignViewState: { focused?: string } | undefined;
var lastFocusedDesignFile: string | null;
var DESIGN_VIEW_STORAGE_KEY_PATTERN: RegExp;
var getRestoredDesignViewState: () => { focused?: string } | undefined;
var recoveryJsxRuntime: ModuleNamespace<typeof import("react/jsx-runtime")>;
var afterTwoAnimationFrames: (frameTask: () => void) => void;
var hasDesignFilesListing: (listing: DesignBootListing | null | undefined) => boolean;
var selectWritableBootListing: (
  listing: DesignBootListing | null | undefined,
  bootFlags: { hosted: boolean; capture: boolean; narrowed: boolean },
) => DesignBootListing | undefined;
var pointerInteractionActive: boolean;
var lastDesignInteractionAt: number;
var initialDesignTitle: string;
var DESIGN_FOCUS_WAIT_MS: number;
var RELATIVE_ASSET_REFERENCE_PATTERN: RegExp;
var DESIGN_FILES_READ_FAILURE_MESSAGE: string;
var loadDesignDocumentTree: (bootArgs: DesignBootBuildArgs) => Promise<DesignBootFactory | null>;
function captureDesignViewState(): { view: Record<string, string>; focused?: string } {
  let state: Record<string, string> = {};
  try {
    for (let index = 0; index < sessionStorage.length; index++) {
      let storageKey: string | null = sessionStorage.key(index);
      storageKey !== null &&
        DESIGN_VIEW_STORAGE_KEY_PATTERN.test(storageKey) &&
        (state[storageKey] = sessionStorage.getItem(storageKey) ?? "");
    }
  } catch {}
  let focusedFile: string | null = lastFocusedDesignFile ?? decodeFocusedDesignRoute();
  return {
    view: state,
    ...(focusedFile !== null
      ? {
          focused: focusedFile,
        }
      : {}),
  };
}
function decodeFocusedDesignRoute(): string | null {
  let route: string | null = currentEditingArtboardPath();
  if (route === null) return null;
  let encodedFile: string = route.slice(route.indexOf("/") + 1);
  try {
    let focusedFile: string = decodeURIComponent(
      encodedFile.replace(/~([0-9a-f]{2})/g, "%$1"),
    );
    return artboardStorePath(focusedFile) === route ? focusedFile : null;
  } catch {
    return null;
  }
}
function restoreDesignViewState(snapshot?: unknown): void {
  if (typeof snapshot != "object" || snapshot === null) return;
  // 快照来自会话存储，字段在下面逐个校验。
  let state: DesignViewSnapshot = snapshot as DesignViewSnapshot;
  restoredDesignViewState = {
    ...(typeof state.focused == "string"
      ? {
          focused: state.focused,
        }
      : {}),
  };
  if (!(typeof state.view != "object" || state.view === null))
    try {
      for (let [storageKey, storedValue] of Object.entries(state.view))
        DESIGN_VIEW_STORAGE_KEY_PATTERN.test(storageKey) &&
          typeof storedValue == "string" &&
          sessionStorage.getItem(storageKey) === null &&
          sessionStorage.setItem(storageKey, storedValue);
    } catch {}
}
function showCrashRecoveryNotice(recovery: CrashRecoveryPrompt): void {
  let noticeId: number = 0,
    singleFile: boolean = recovery.files === 1,
    description: string = `${singleFile ? "An edit" : String(recovery.files) + " edits"} you made here earlier`;
  noticeId = showEditorActionToast(
    recovery.changedSince === 0
      ? `${description} ${singleFile ? "was" : "were"} never saved. Put ${singleFile ? "it" : "them"} back?`
      : `${description} may not have been saved. The canvas has changed since then, so putting ${singleFile ? "it" : "them"} back can replace newer changes. Put ${singleFile ? "it" : "them"} back anyway?`,
    <span className={"flex shrink-0 items-center gap-1"}>
      <Button
        type={"button"}
        variant={"ghost"}
        onClick={(): void => {
          closeEditorToast(noticeId);
          recovery.discard();
        }}
      >
        {uiMessage("canvas.designBootstrap.discard")}
      </Button>
      <Button
        type={"button"}
        variant={"primary"}
        onClick={(): void => {
          closeEditorToast(noticeId);
          recovery.restore();
        }}
      >
        {uiMessage("canvas.designBootstrap.putBack")}
      </Button>
    </span>,
  );
  recovery.whenAnswered(
    (): void => closeEditorToast(noticeId),
  );
}
function showOverwrittenEditNotice(edit: DroppedEdit): void {
  let title = edit.file.replace(/\.dc\.html$/, ""),
    noticeId: number = 0;
  noticeId = showEditorActionToast(
    uiMessage("canvas.designBootstrap.savedChangeOverwritten", { title: String(title) }),
    <Button
      type={"button"}
      variant={"primary"}
      onClick={(): void => {
        closeEditorToast(noticeId);
        edit.putBack();
      }}
    >
      {uiMessage("canvas.designBootstrap.putMyChangeBack")}
    </Button>,
  );
}
// 同一块画板一次只留一条三选一提示：长时间未回应时重新提示，先关掉旧的
const boardClashNoticeIds: Map<string, number> = new Map();
/** 同一处被双方改动、或正在编辑的画板被删除时，让用户选择保留哪个版本（#41）。 */
function showBoardClashNotice(offer: BoardClashOffer): void {
  let title = offer.file.replace(/\.dc\.html$/, ""),
    previousId: number | undefined = boardClashNoticeIds.get(offer.file),
    noticeId: number = 0,
    choose = (resolve: () => void): (() => void) => (): void => {
      boardClashNoticeIds.delete(offer.file);
      closeEditorToast(noticeId);
      resolve();
    };
  previousId !== undefined && closeEditorToast(previousId);
  noticeId = showEditorActionToast(
    offer.deleted
      ? uiMessage("canvas.designBootstrap.boardDeletedWhileEditing", { title: String(title) })
      : uiMessage("canvas.designBootstrap.boardChangedWhileEditing", { title: String(title) }),
    <>
      <Button type={"button"} variant={"ghost"} data-testid={"mega-board-clash-theirs"} onClick={choose(offer.takeTheirs)}>
        {offer.deleted ? uiMessage("canvas.designBootstrap.confirmDelete") : uiMessage("canvas.designBootstrap.useTheirs")}
      </Button>
      <Button type={"button"} variant={"ghost"} data-testid={"mega-board-clash-mine"} onClick={choose(offer.keepMine)}>
        {uiMessage("canvas.designBootstrap.keepMine")}
      </Button>
      <Button type={"button"} variant={"primary"} data-testid={"mega-board-clash-copy"} onClick={choose(offer.keepMineAsCopy)}>
        {uiMessage("canvas.designBootstrap.keepMineAsCopy")}
      </Button>
    </>,
    (): void => {
      boardClashNoticeIds.get(offer.file) === noticeId && boardClashNoticeIds.delete(offer.file);
    },
  );
  boardClashNoticeIds.set(offer.file, noticeId);
}
function hasDesignIndexListing(
  listing?: DesignBootListing | null,
  bootOptions: DesignBootstrapOptions = {
    embedded: false,
  },
): boolean {
  return bootOptions.embedded || listing === null || listing === undefined
    ? false
    : Object.hasOwn(listing, projectMetadataPaths.design);
}
function getSkippedDesignFiles(listing?: DesignBootListing | null): Record<string, DesignBootListingEntry> {
  return Object.fromEntries(
    Object.entries(listing ?? {}).filter(
      ([path, listingEntry]: [string, DesignBootListingEntry | undefined]): boolean =>
        path.startsWith(projectPathPrefix) &&
        !isReservedProjectPath("design", path) &&
        validateListedDesignFile({
          path: path,
          size: Number(listingEntry?.size ?? 0),
        }) === null,
    ),
  );
}
async function chooseDesignBootstrapMode(
  listing: DesignBootListing | null | undefined,
  readIndex: () => Promise<string | null | undefined>,
  bootOptions: DesignBootstrapOptions = {
    embedded: false,
  },
): Promise<{ boot: "store" | "unreadable" | "files" }> {
  let mayAskNarrowed: boolean =
      bootOptions.narrowed === true &&
      bootOptions.ask !== undefined &&
      !bootOptions.embedded &&
      listing !== null &&
      listing !== undefined,
    hasIndex: boolean = hasDesignIndexListing(listing, bootOptions);
  if (!hasIndex && !mayAskNarrowed)
    return {
      boot: "store",
    };
  let text: string | null | undefined = hasIndex
    ? await readIndex()
    // mayAskNarrowed 已确认 ask 存在。
    : await bootOptions.ask!(projectMetadataPaths.design);
  if (text === undefined)
    return {
      boot: "unreadable",
    };
  if (text === null || getStorageModeFromJson(text) !== "files")
    return {
      boot: "store",
    };
  if (
    readDesignIndexKind(text) === "converted" &&
    // hasIndex 为真时 listing 一定存在。
    !Object.hasOwn(listing as DesignBootListing, readPortVersion)
  ) {
    let portVersionText: string | null | undefined = mayAskNarrowed
      // mayAskNarrowed 已确认 ask 存在。
      ? await bootOptions.ask!(readPortVersion)
      : null;
    if (portVersionText === undefined)
      return {
        boot: "unreadable",
      };
    if (portVersionText === null)
      return {
        boot: "store",
      };
  }
  return {
    boot: "files",
  };
}
function createBootstrapFileReader(
  fetchFile: (url: string) => Promise<Response>,
  mayWrite: () => Promise<boolean>,
  timers: DesignBootstrapTimers = {
    setTimeout: (timerTask: (value?: unknown) => void, delayMs?: number): unknown =>
      setTimeout(timerTask, delayMs),
  },
): (path: string) => Promise<string | null | undefined> {
  return async (path: string): Promise<string | null | undefined> => {
    if (!(await mayWrite().catch((): boolean => false)))
      return fetchFile(path)
        .then(
          (response: Response): Promise<string> | null => (response.ok ? response.text() : null),
        )
        .catch((): null => null);
    for (let index = 0; ; index++) {
      let response: Response | undefined = await fetchFile(path).catch((): undefined => {}),
        text: string | undefined =
          response?.ok === true
            ? await response.text().catch((): undefined => {})
            : undefined;
      if (text !== undefined) return text;
      if (response?.status === 404) return null;
      if (index >= PlatformFilesHotReloadItems.length) return;
      await new Promise((resolve: (value?: unknown) => void): void => {
        timers.setTimeout(resolve, PlatformFilesHotReloadItems[index]);
      });
    }
  };
}
function readDesignIndexKind(indexText: string): string | undefined {
  try {
    return getStorageMigrationMarker(JSON.parse(indexText))
      ?.kind;
  } catch {
    return;
  }
}
function trackPointerInteractions(): void {
  if (!(typeof window === "undefined")) {
    window.addEventListener(
      "pointerdown",
      (): boolean => (pointerInteractionActive = true),
      true,
    );
    for (let eventName of ["pointerup", "pointercancel", "blur"])
      window.addEventListener(
        eventName,
        (): boolean => (pointerInteractionActive = false),
        true,
      );
  }
}
function hasActiveEditorInteraction(): boolean {
  if (pointerInteractionActive || typeof document === "undefined")
    return pointerInteractionActive;
  let activeElement: Element | null = document.activeElement;
  return (
    activeElement instanceof HTMLElement &&
    (activeElement.isContentEditable ||
      activeElement.tagName === "INPUT" ||
      activeElement.tagName === "TEXTAREA")
  );
}
function shouldDeferDesignRestart(): boolean {
  if (hasActiveEditorInteraction()) return true;
  if (typeof document === "undefined") return false;
  if (
    document.querySelector(
      "[data-mega-frames-inert], [data-mega-grabbing]",
    ) !== null
  )
    return true;
  for (let frame of document.querySelectorAll(
    "iframe",
  ))
    try {
      if (
        frame.contentDocument?.querySelector(
          "[data-dc-editor-editing], [data-dc-editor-dragging], [data-dc-dragging]",
        ) != null
      )
        return true;
    } catch {}
  return (
    performance.now() -
      Math.max(
        lastDesignInteractionAt,
        getCapturedHistoryRebaseNow(),
      ) <
    1500
  );
}
function createDesignBootstrapDebugger(
  bootMode: string,
  isEmbedded: boolean,
): ReturnType<typeof createNoopHotDebugger> {
  if (isEmbedded || bootMode !== "files")
    return createNoopHotDebugger();
  let hotDebugger = createHotDebugger({
    product: "design",
    hot: getHotCapability(),
    bootStartedAt: applicationBootTime,
  });
  hotDebugger.mount(bootMode);
  return hotDebugger;
}
function deferCrashStashAccess(stashPromise: ReturnType<typeof restoreBrowserCrashStash>) {
  let resolvedStash = stashPromise.catch((): null => null);
  return {
    put: async (
      payload: Parameters<CrashStashShape["put"]>[0],
      putOptions: Parameters<CrashStashShape["put"]>[1],
    ): Promise<boolean> =>
      (await resolvedStash)?.put(payload, putOptions) ?? false,
    read: async (): Promise<unknown> => (await resolvedStash)?.read(),
    clear: async (): Promise<void> => (await resolvedStash)?.clear(),
    clearOffered: async (): Promise<void> =>
      (await resolvedStash)?.clearOffered(),
    clearArtifact: async (): Promise<void> =>
      (await resolvedStash)?.clearArtifact(),
    purgeOtherViewers: async (): Promise<void> =>
      (await resolvedStash)?.purgeOtherViewers(),
  };
}
async function readDesignIndexWithRetry(
  fetchFile: (url: string) => Promise<Response>,
): Promise<string | null | undefined> {
  let retryWaits: number[] = [
    0,
    ...(hotReloadController.queued.length > 0
      ? PlatformFilesHotReloadItems
      : PlatformFilesHotReloadItems.slice(
          0,
          PlatformFilesHotReloadLimit,
        )),
  ];
  for (let waitMs of retryWaits) {
    waitMs > 0 &&
      (await new Promise(
        (resolve: (value?: unknown) => void) => setTimeout(resolve, waitMs),
      ));
    try {
      let response: Response = await fetchFile(
        projectMetadataPaths.design,
      );
      if (response.ok) return await response.text();
      if (
        response.status === 404 &&
        hotReloadController.queued.length === 0
      )
        return null;
    } catch {}
  }
}
function createBootDesignFilesPort(
  fetchFile: (url: string) => Promise<Response>,
  listing: DesignBootListing | null | undefined,
  canWrite: boolean | undefined,
  debugContext: { dbg: ReturnType<typeof createNoopHotDebugger> },
  narrowed: boolean = false,
): DesignFilesPort {
  return createDesignFilesPort({
    fetch: fetchFile,
    fetchFresh: (url: string): Promise<Response> =>
      fetch(url, {
        credentials: "same-origin",
        cache: "no-store",
        signal: AbortSignal.timeout(3e4),
      }),
    ...wrapBootFilesListing(listing),
    ...(narrowed && listing !== undefined
      ? {
          bootNarrowed: true,
        }
      : {}),
    canWrite: canWrite,
    onRead: (
      readFile: string,
      readKind: number,
      readDetail: number,
      readResult: boolean,
    ): void => debugContext.dbg.read(readFile, readKind, readDetail, readResult),
    onPublishError: (publishError: Parameters<HotDebuggerShape["event"]>[1]): void =>
      debugContext.dbg.event(
        "publish-raw-error",
        publishError instanceof Error
          ? {
              message: publishError.message,
            }
          : publishError,
      ),
  });
}
function wrapBootFilesListing(listing?: DesignBootListing | null): { bootFiles?: DesignBootListing } {
  return listing === undefined
    ? {}
    : {
        bootFiles: listing ?? {},
      };
}
function focusDesignArtboard(
  file?: string,
  targetDocument: Document | undefined = typeof document === "undefined" ? undefined : document,
): void {
  let canvas: Element | null =
      targetDocument?.querySelector('main[aria-label="Canvas"]') ?? null,
    handle: Element | null =
      // @ts-expect-error -- TS 7 reads `x ?? null` as always nullish (TS2871); the original expression is kept as is.
      (file !== undefined && file !== ""
        ? ([
            ...(canvas?.querySelectorAll(
              '[data-testid^="mega-artboard-handle-"]',
            ) ?? []),
          ].find(
            (element: Element): boolean =>
              element.getAttribute("data-testid") ===
              "mega-artboard-handle-" + file,
          ) ?? null)
        : null) ?? canvas;
  handle !== null &&
    (handle.hasAttribute("tabindex") || handle.setAttribute("tabindex", "-1"),
    // 画板手柄与画布容器都是 HTMLElement。
    (handle as HTMLElement).focus({
      preventScroll: true,
    }));
}
function focusDesignArtboardWhenWindowActive(
  file?: string,
  focusOptions: {
    doc?: Document;
    win?: Window;
    timers?: {
      setTimeout(handler: () => void, delayMs?: number): unknown;
      clearTimeout(timerId: unknown): void;
    };
  } = {},
): void {
  let targetDocument: Document | undefined =
    focusOptions.doc ?? (typeof document === "undefined" ? undefined : document);
  if (targetDocument === undefined || targetDocument.hasFocus())
    return focusDesignArtboard(file, targetDocument);
  let targetWindow: Window | undefined =
    focusOptions.win ?? (typeof window === "undefined" ? undefined : window);
  if (targetWindow === undefined) return;
  let timers = focusOptions.timers ?? {
      setTimeout: (handler: () => void, delayMs?: number): unknown =>
        setTimeout(handler, delayMs),
      // 待清理的句柄来自上面的 setTimeout。
      clearTimeout: (timerId: unknown): void => clearTimeout(timerId as ReturnType<typeof setTimeout>),
    },
    isWaiting: boolean = true,
    pendingTimerId: unknown,
    stopWaiting = (): void => {
      if (isWaiting) {
        isWaiting = false;
        timers.clearTimeout(pendingTimerId);
        targetDocument.removeEventListener?.("visibilitychange", onVisibilityChange);
        targetWindow.removeEventListener("focus", onWindowFocus);
        for (let eventName of ["keydown", "pointerdown"])
          targetWindow.removeEventListener(eventName, stopWaiting, true);
      }
    },
    onWindowFocus = (): void => {
      isWaiting && (stopWaiting(), focusDesignArtboard(file, targetDocument));
    },
    onVisibilityChange = (): void => {
      timers.clearTimeout(pendingTimerId);
      pendingTimerId =
        (targetDocument.visibilityState ?? "visible") === "visible"
          ? timers.setTimeout(stopWaiting, DESIGN_FOCUS_WAIT_MS)
          : undefined;
    };
  targetWindow.addEventListener("focus", onWindowFocus);
  for (let eventName of ["keydown", "pointerdown"])
    targetWindow.addEventListener(eventName, stopWaiting, true);
  targetDocument.addEventListener?.("visibilitychange", onVisibilityChange);
  onVisibilityChange();
}
async function buildFallbackDesignFileListing(
  fetchFile: (url: string) => Promise<Response>,
): Promise<DesignBootListing | null> {
  try {
    let indexResponse: Response = await fetchFile(projectMetadataPaths.design);
    if (!indexResponse.ok) return null;
    let indexText: string = await indexResponse.text(),
      designIndex = normalizeDesignIndex(JSON.parse(indexText)),
      fallbackListing: DesignBootListing = {
        [projectMetadataPaths.design]: {
          sha256: "",
          size: indexText.length,
          contentType: "application/json",
        },
      };
    if (readDesignIndexKind(indexText) === "converted") {
      if (!(await fetchFile(readPortVersion)).ok) return null;
      fallbackListing[readPortVersion] = {
        sha256: "",
      };
    }
    let boardFiles = orderedDesignMapKeys(
        designIndex.order,
        designIndex.boards,
      ).filter(
        (file: string): boolean =>
          validateListedDesignFile({
            path: projectPathPrefix + file,
            size: 0,
          }) === file,
      ),
      selectSnapshotFiles = (excludedFiles: Set<string>): { files: string[]; snapshot: boolean } => {
        let placeholderFiles: Record<string, string> = Object.fromEntries(
            boardFiles
              .filter((file: string): boolean => !excludedFiles.has(file))
              .map((file: string): [string, string] => [file, ""]),
          ),
          cover = selectDesignCover({
            files: {
              ...placeholderFiles,
              [canvasMetadataFile]: buildDesignDocumentFromIndex(designIndex, placeholderFiles),
            },
          });
        return {
          files:
            cover?.boards.map((board: Artboard): string => board.file) ??
            [],
          snapshot: cover?.snapshot === true,
        };
      },
      entries: Map<string, Response | undefined> = new Map(),
      missingFiles: Set<string> = new Set(),
      initialSelection = selectSnapshotFiles(missingFiles),
      files: string[] = initialSelection.files;
    for (let index = 0; initialSelection.snapshot; index += 1) {
      await Promise.all(
        files
          .filter((file: string): boolean => !entries.has(file))
          .map(
            async (file: string): Promise<unknown> =>
              entries.set(
                file,
                await fetchFile(projectPathPrefix + file).catch(
                  (): undefined => {},
                ),
              ),
          ),
      );
      let newlyMissing: string[] = files.filter(
        (file: string): boolean => entries.get(file)?.status === 404,
      );
      if (newlyMissing.length === 0) break;
      for (let file of newlyMissing) missingFiles.add(file);
      let nextSelection: { files: string[]; snapshot: boolean } =
        index < 3
          ? selectSnapshotFiles(missingFiles)
          : {
              files: files.filter(
                (file: string): boolean => !missingFiles.has(file),
              ),
              snapshot: true,
            };
      if (!nextSelection.snapshot || nextSelection.files.length === 0) {
        let remainingFiles: string[] = initialSelection.files.filter(
          (file: string): boolean => !missingFiles.has(file),
        );
        files = remainingFiles.length > 0 ? remainingFiles : initialSelection.files;
        break;
      }
      files = nextSelection.files;
      if (index === 3) break;
    }
    for (let file of files)
      fallbackListing[projectPathPrefix + file] = {
        sha256: "",
        contentType: "text/html",
      };
    let firstFile: string | undefined = files[0];
    if (firstFile === undefined) return fallbackListing;
    await Promise.all(
      boardFiles
        .filter(isDesignSystemFile)
        .map(async (file: string): Promise<void> => {
          (
            await fetchFile(projectPathPrefix + file).catch(
              (): undefined => {},
            )
          )?.ok === true &&
            (fallbackListing[projectPathPrefix + file] = {
              sha256: "",
              contentType: "text/html",
            });
        }),
    );
    let firstFileResponse: Response | undefined = initialSelection.snapshot
      ? entries.get(firstFile)
      : await fetchFile(projectPathPrefix + firstFile);
    if (firstFileResponse?.ok !== true) return fallbackListing;
    let fileDirectory: string = firstFile.includes("/")
      ? firstFile.slice(0, firstFile.lastIndexOf("/") + 1)
      : "";
    for (let match of (await firstFileResponse.text()).matchAll(
      RELATIVE_ASSET_REFERENCE_PATTERN,
    )) {
      let items: string[] = [];
      for (let segment of (fileDirectory + match[1]).split("/"))
        segment === ".."
          ? items.pop()
          : segment !== "." && segment !== "" && items.push(segment);
      let resolvedPath: string = items.join("/");
      (initialSelection.snapshot &&
        isArtboardFile(resolvedPath) &&
        !files.includes(resolvedPath)) ||
        (items[items.length - 1] !== "support.js" &&
          validateListedDesignFile({
            path: projectPathPrefix + resolvedPath,
            size: 0,
          }) !== null &&
          (fallbackListing[projectPathPrefix + resolvedPath] = {
            sha256: "",
          }));
    }
    return fallbackListing;
  } catch {
    return null;
  }
}
async function bootDesignDocument({
  get: fetchFile,
  listing: listingPromise,
  narrowed: isNarrowed,
  embedded: embedded,
}: DesignBootBuildArgs): Promise<DesignBootFactory | null> {
  let isEmbedded: boolean = embedded || isEmbeddedApplication,
    debugContext = {
      dbg: createNoopHotDebugger(),
    },
    listing: DesignBootListing | null | undefined = await listingPromise;
  !isEmbedded &&
    isFrameCaptureDocument() &&
    !hasDesignIndexListing(listing) &&
    (listing = (await buildFallbackDesignFileListing(fetchFile)) ?? listing);
  let narrowed: boolean =
      isNarrowed?.() === true && listing === (await listingPromise),
    bootDecision = await chooseDesignBootstrapMode(
      listing,
      (): Promise<string | null | undefined> => readDesignIndexWithRetry(fetchFile),
      {
        embedded: isEmbedded,
        narrowed: narrowed,
        ask: createBootstrapFileReader(
          fetchFile,
          (): Promise<boolean> =>
            resolveDesignWriteAccess().then(
              (writeAccess): boolean => writeAccess.canWrite,
            ),
        ),
      },
    ),
    mode = isEmbedded
      ? bootDecision
      : bootDecision.boot === "store"
        ? {
            boot: "files" as const,
          }
        : bootDecision;
  if (mode.boot === "unreadable") {
    hotReloadController.detach();
    return (): ReturnType<DesignBootFactory> => {
      throw new Error(DESIGN_FILES_READ_FAILURE_MESSAGE);
    };
  }
  if (mode.boot === "store") {
    let hasQueuedUpdate: boolean = hotReloadController.queued.length > 0,
      hasOwedRestart: boolean = hotReloadController.owed() !== undefined;
    hotReloadController.detach();
    if (hasQueuedUpdate && !hasOwedRestart)
      try {
        getHotCapability()?.restart?.({
          note: "store canvas: content adopted during boot",
        });
      } catch {}
    return null;
  }
  let port: (DesignFilesPort & DesignConversionFilePort) | undefined,
    conversionAttempted: boolean = false,
    converted: boolean = false;
  if (
    !isEmbedded &&
    !hasDesignFilesListing(listing) &&
    !isFrameCaptureDocument()
  ) {
    let holdOffReason: string | undefined =
        hotReloadController.queued.length > 0
          ? "an update was adopted during this open"
          : undefined,
      conversionResult = await convertDatabaseDesignToFiles({
        listing: narrowed ? undefined : listing,
        canWrite: (): Promise<boolean> =>
          resolveDesignWriteAccess().then(
            (writeAccess): boolean => writeAccess.canWrite,
          ),
        // 转换只用到发布方法；端口对象本身同时满足文档与热更新的读写端口。
        port: (): DesignConversionFilePort =>
          (port ??= createBootDesignFilesPort(
            fetchFile,
            listing,
            true,
            debugContext,
            narrowed,
            // 端口对象同时满足文档与转换端口的读写方法。
          ) as DesignFilesPort & DesignConversionFilePort),
        store: (): ReturnType<typeof getSnapshotDatabaseAdapter> => getSnapshotDatabaseAdapter(),
        readBlob: async (url: string): Promise<string> => {
          for (let index = 0; ; index += 1)
            try {
              let response: Response = await fetch(url, {
                credentials: "same-origin",
                signal: AbortSignal.timeout(12e4),
              });
              if (!response.ok)
                throw new Error(
                  "upload not readable: " + String(response.status),
                );
              return await response.text();
            } catch (error: unknown) {
              if (index >= 1) throw error;
            }
        },
        defaultTitle: initialDesignTitle,
        ...(holdOffReason !== undefined
          ? {
              holdOff: holdOffReason,
            }
          : {}),
      });
    conversionResult.did === "nothing" &&
      conversionResult.reason !== undefined &&
      console.warn(
        "design: this canvas\u2019s old store was not copied into its files (" +
          conversionResult.reason +
          ")",
      );
    conversionAttempted =
      conversionResult.did === "nothing" && conversionResult.pastMeta === true;
    converted = conversionResult.did === "restored";
  }
  hotReloadController.armReady();
  let hotDebugger = (debugContext.dbg = createDesignBootstrapDebugger(
    "files",
    isEmbedded,
  ));
  hotDebugger.phase("boot decided: files");
  hotDebugger.field(
    "mode",
    "files \xB7 " + String(Object.keys(listing ?? {}).length) + " listed",
  );
  let inplaceOption: () => boolean = hotDebugger.option(
    "inplace",
    "apply a remote board change in place (__dcUpdate) instead of rebuilding its iframe",
  );
  setEditorOwnsUndoProbe(inplaceOption);
  setUndoGestureObserver(
    (eventName?: string, eventPayload?: unknown): void =>
      // 撤销手势的事件名与附带数据由编辑器提供。
      hotDebugger.event(eventName as string, eventPayload as Parameters<HotDebuggerShape["event"]>[1]),
  );
  configureHistoryRebase(
    true,
    (board: string, rebasePayload): void =>
      hotDebugger.event("undo-rebased", {
        board: board,
        ...rebasePayload,
      }),
  );
  return (writeAccess: DesignBootWriteAccess) => {
    if (
      converted &&
      hotReloadController.queued.length > 0 &&
      ((conversionAttempted = true), canHotRestart())
    )
      try {
        getHotCapability()?.restart?.({
          note: "design: an update arrived while the old store was being copied",
        });
      } catch {}
    let revealReady: (value?: unknown) => void = (): void => {},
      revealPromise: Promise<unknown> = new Promise((resolve: (value?: unknown) => void): void => {
        revealReady = resolve;
      });
    try {
      let filesPort: DesignFilesPort =
        port ??
        createBootDesignFilesPort(
          fetchFile,
          listing,
          writeAccess.canWrite,
          debugContext,
          narrowed,
        );
      hotDebugger.field("on version", filesPort.version().version || "(unknown)");
      hotDebugger.field(
        "can write",
        writeAccess.canWrite
          ? "yes"
          : "no" +
              (writeAccess.reason !== undefined ? " \xB7 " + writeAccess.reason : ""),
      );
      let designDoc = createFilesDesignDocument({
        port: filesPort,
        defaultTitle: document.title || "Design",
        canWrite: writeAccess.canWrite && !conversionAttempted,
        ...(conversionAttempted
          ? {
              readOnlyReason: DESIGN_FILES_READ_FAILURE_MESSAGE,
            }
          : writeAccess.reason !== undefined
            ? {
                readOnlyReason: writeAccess.reason,
              }
            : {}),
        holdRemote: (file: string): boolean =>
          artboardStorePath(file) ===
            currentEditingArtboardPath() &&
          shouldDeferDesignRestart(),
        // 不设 sameBoardRule：同一画板双方都改时先三方合并，合并不了或被删除时弹出三选一（#41）
        onBoardClash: showBoardClashNotice,
        // 合并与历史重定基属于编辑器层；转发调用，保持在调用时读取模块值
        boardMerge: {
          merge: (base: string, mine: string, theirs: string): unknown => mergeDcDocuments(base, mine, theirs),
          rebaseHistory: (relativePath: string): void => markRecentFileEdit(relativePath),
          describeField: (detail: unknown): string => describeMergeField(detail),
        },
        onSaveDropped: showOverwrittenEditNotice,
        saveStash: deferCrashStashAccess(
          restoreBrowserCrashStash("design"),
        ),
        ...(isEmbedded
          ? {}
          : {
              paced: true,
            }),
        onStashOffer: showCrashRecoveryNotice,
        onNotice: (message?: string): void => {
          hotDebugger.event("notice", {
            message: message,
          });
          showEditorToast(message);
        },
        debug: createSaveEventReporter({
          saveStart: (file: SaveStartArgs[0], saveInfo: SaveStartArgs[1]): number => (
            removePublishedFiles(file),
            hotDebugger.saveStart(file, saveInfo)
          ),
          saveEnd: (file: SaveEndArgs[0], version: SaveEndArgs[1]): void => (
            recordPublishedVersion(version),
            hotDebugger.saveEnd(file, version)
          ),
          event: (eventName: string, eventPayload: Parameters<HotDebuggerShape["event"]>[1]): void =>
            hotDebugger.event(eventName, eventPayload),
        }),
      });
      hotDebugger.provide({
        files: (): ReturnType<NonNullable<DebugSources["files"]>> => designDoc.debugState().files,
        queue: (): ReturnType<NonNullable<DebugSources["queue"]>> => designDoc.debugState().queue,
      });
      let healthSource = designDoc.healthSource(),
        stopLoadMonitor: () => void = monitorDocumentLoadHealth(
          // 健康监控只读保存状态；文件文档的 leftOut.cause 是可选的。
          healthSource as Parameters<typeof monitorDocumentLoadHealth>[0],
          (reportArgs: string[]): void =>
            // 健康监控上报的指标固定是 [事件, 结果, 原因?]。
            healthReporter.report(...(reportArgs as [string, string, string?])),
        ),
        stopSaveMonitor: () => void = monitorDocumentSaveHealth(
          // 健康监控只读保存状态；文件文档的 leftOut.cause 是可选的。
          healthSource as Parameters<typeof monitorDocumentSaveHealth>[0],
          (reportArgs: string[]): void =>
            // 健康监控上报的指标固定是 [事件, 结果, 原因?]。
            healthReporter.report(...(reportArgs as [string, string, string?])),
        ),
        originalDispose = designDoc.dispose.bind(designDoc);
      designDoc.dispose = (): void => {
        stopLoadMonitor();
        stopSaveMonitor();
        originalDispose();
      };
      designDoc.subscribe((change?: { remote?: boolean }): void => {
        change?.remote !== true &&
          (lastDesignInteractionAt = performance.now());
      });
      let skippedFiles = getSkippedDesignFiles(listing);
      setPublishedFileReferences(skippedFiles);
      resetPublishedFileIndex(
        selectWritableBootListing(listing, {
          hosted: isEmbedded,
          capture: isFrameCaptureDocument(),
          narrowed: narrowed,
        }),
      );
      if ((narrowed && writeAccess.canWrite) || listing === undefined) {
        clearPendingFileOverlay();
        let listFiles: () => ReturnType<DesignFilesPort["list"]> =
            listing === undefined
              ? (): ReturnType<DesignFilesPort["list"]> => filesPort.list()
              : (): ReturnType<DesignFilesPort["list"]> =>
                  retryAccessFailure(
                    // 文件端口返回带 path 的列表行。
                    (): ReturnType<typeof listWritableFiles<PortListedFile>> => listWritableFiles<PortListedFile>(filesPort),
                  ),
          liveReady: Promise<void> = new Promise<void>((resolve: (value: void | PromiseLike<void>) => void): void => {
            if (designDoc.loadState() === "live") return resolve();
            let unsubscribe: () => void = designDoc.subscribeLoad((): void => {
              designDoc.loadState() === "live" && (unsubscribe(), resolve());
            });
          });
        (listing === undefined ? liveReady : designDoc.ready)
          .then(listFiles)
          .then(
            (files: { path: string; sha256: string; size: number; contentType: string }[]): void =>
              setPublishedFileReferences(
                getSkippedDesignFiles(
                  Object.fromEntries(
                    files.map(
                      (file): [string, DesignBootListingEntry] => [
                        file.path,
                        {
                          sha256: file.sha256,
                          size: file.size,
                          contentType: file.contentType,
                        },
                      ],
                    ),
                  ),
                ),
              ),
          )
          .catch((): void => {});
      }
      trackPointerInteractions();
      createFilesHotReloadController({
        // 同一个文件端口对象同时提供给文档与热更新控制器；热更新只调用 list/readBytes。
        port: filesPort as DesignFilesPort & HotFilePort,
        applyRemote: async (change): Promise<void> => {
          updatePublishedFileIndex(change.changed);
          await designDoc.applyRemote(change);
          afterTwoAnimationFrames(
            (): void => hotDebugger.visible(change.to.version, "adopted"),
          );
        },
        isBusy: (): boolean =>
          hasActiveEditorInteraction() ||
          hasUnstashedUnsendableEdits(designDoc.queue.state()),
        snapshot: (): { view: Record<string, string>; focused?: string } => captureDesignViewState(),
        restore: (snapshot?: unknown): void =>
          restoreDesignViewState(snapshot),
        reveal: revealPromise,
        onEvent: (hotEvent): void => {
          // 热更新事件与调试事件都是同一条带 type 的事件记录。
          let metric = classifyHotEditMetric(hotEvent as Parameters<typeof classifyHotEditMetric>[0]);
          metric !== null &&
            // 编辑指标固定是 [事件, 结果, 原因?]。
            healthReporter.report(...(metric as [string, string, string?]));
          // 热更新事件与调试事件都是同一条带 type 的事件记录。
          hotDebugger.hotEvent(hotEvent as Parameters<HotDebuggerShape["hotEvent"]>[0]);
        },
        onBeforeRestart: (restartInfo: string): void => {
          hotDebugger.beforeRestart(restartInfo);
          designDoc.flushNow();
        },
      });
      completeThumbnailAfterPromise(
        (): Promise<void> =>
          waitForActiveDesignFramesReady().then(
            (): Promise<void> => waitForThumbnailPaint(),
          ),
      );
      designDoc.ready.then((): void => {
        hotDebugger.phase(
          "document ready (" +
            String(Object.keys(designDoc.content().files).length) +
            " files)",
        );
        let isLive: boolean = designDoc.loadState() === "live";
        (!isLive ||
          !Object.keys(designDoc.content().files).some(
            (file: string): boolean =>
              isArtboardFile(file) &&
              !isDesignSystemFile(file),
          )) &&
          revealReady();
        !isLive || isEmbedded || isFrameCaptureDocument();
      });
      waitForDesignFramesReady().then((): void => {
        hotDebugger.phase("first artboard painted");
        afterTwoAnimationFrames((): void => {
          revealReady();
          announceMigrationReopen({
            say: (message?: string): void => announce(message),
            canWrite: writeAccess.canWrite,
            focus: (file: string): void =>
              focusDesignArtboardWhenWindowActive(
                file ?? getRestoredDesignViewState()?.focused,
              ),
          });
          hotReloadController.restarted &&
            hotDebugger.visible(filesPort.version().version, "restarted");
        });
        waitForThumbnailPaint().then(
          (): void => hotDebugger.phase("all painted"),
        );
      });
      let restoredViewState = getRestoredDesignViewState();
      return {
        doc: designDoc,
        census: {
          canWrite: writeAccess.canWrite && !conversionAttempted,
          capture: isFrameCaptureDocument(),
          embedded: isEmbedded,
        },
        ...(restoredViewState?.focused !== undefined
          ? {
              entryFile: restoredViewState.focused,
            }
          : {}),
      };
    } catch (error: unknown) {
      throw (hotReloadController.detach(), error);
    }
  };
}
export {
  afterTwoAnimationFrames,
  bootDesignDocument,
  buildFallbackDesignFileListing,
  captureDesignViewState,
  chooseDesignBootstrapMode,
  createBootDesignFilesPort,
  createBootstrapFileReader,
  createDesignBootstrapDebugger,
  decodeFocusedDesignRoute,
  deferCrashStashAccess,
  DESIGN_FILES_READ_FAILURE_MESSAGE,
  DESIGN_FOCUS_WAIT_MS,
  DESIGN_VIEW_STORAGE_KEY_PATTERN,
  focusDesignArtboard,
  focusDesignArtboardWhenWindowActive,
  getRestoredDesignViewState,
  getSkippedDesignFiles,
  hasActiveEditorInteraction,
  hasDesignFilesListing,
  hasDesignIndexListing,
  initialDesignTitle,
  lastDesignInteractionAt,
  lastFocusedDesignFile,
  loadDesignDocumentTree,
  pointerInteractionActive,
  readDesignIndexKind,
  readDesignIndexWithRetry,
  recoveryJsxRuntime,
  RELATIVE_ASSET_REFERENCE_PATTERN,
  restoredDesignViewState,
  restoreDesignViewState,
  selectWritableBootListing,
  shouldDeferDesignRestart,
  showCrashRecoveryNotice,
  showOverwrittenEditNotice,
  trackPointerInteractions,
  wrapBootFilesListing,
};
export function installApplicationDesignBootstrap(): () => void {
  return () => {
    lastFocusedDesignFile = null;
    DESIGN_VIEW_STORAGE_KEY_PATTERN = /^design-view\//;
    getRestoredDesignViewState = (): { focused?: string } | undefined => restoredDesignViewState;
    initializeCdsIndex();
    recoveryJsxRuntime = toModuleNamespace(
      load_react_jsx_runtime(),
      1,
    );
    afterTwoAnimationFrames = (frameTask: () => void): void => {
      if (typeof requestAnimationFrame != "function")
        return void setTimeout(frameTask, 0);
      requestAnimationFrame((): number => requestAnimationFrame(frameTask));
    };
    hasDesignFilesListing = (listing: DesignBootListing | null | undefined): boolean =>
      hasDesignIndexListing(listing) ||
      (listing != null && Object.hasOwn(listing, "canvas.json"));
    selectWritableBootListing = (
      listing: DesignBootListing | null | undefined,
      bootFlags: { hosted: boolean; capture: boolean; narrowed: boolean },
    ): DesignBootListing | undefined =>
      bootFlags.hosted || bootFlags.capture || bootFlags.narrowed || listing == null
        ? undefined
        : listing;
    pointerInteractionActive = false;
    lastDesignInteractionAt = -1 / 0;
    initialDesignTitle =
      (typeof document === "undefined" ? "" : document.title) ||
      "Design";
    DESIGN_FOCUS_WAIT_MS = 5e3;
    RELATIVE_ASSET_REFERENCE_PATTERN =
      /(?:\b(?:href|src)\s*=\s*["']|url\(\s*["']?)(?!(?:[a-z][a-z0-9+.-]*:|\/|#))([^"'()?#\s]+)/gi;
    DESIGN_FILES_READ_FAILURE_MESSAGE =
      "Couldn\u2019t read this canvas\u2019s files. Reload to try again.";
    loadDesignDocumentTree = async (bootArgs: DesignBootBuildArgs): Promise<DesignBootFactory | null> => {
      try {
        return await bootDesignDocument(bootArgs);
      } catch (error: unknown) {
        console.warn("design: the files boot failed", error);
        hotReloadController.detach();
        return bootArgs.embedded || isEmbeddedApplication
          ? null
          : (): ReturnType<DesignBootFactory> => {
              throw new Error(DESIGN_FILES_READ_FAILURE_MESSAGE);
            };
      }
    };
  };
}
