/** Restored application module; prepare first, initialize in original order. */
import { DesignCover } from "./design-cover";
import { DesignDocumentRoot } from "./document-root";
import { isFrameCaptureDocument } from "../platform/frame-environment";
import { waitForDesignProjectFrames } from "../canvas/frame-readiness";
import { load_react_jsx_runtime } from "../dependencies";
import { getDesignSystems } from "../design-system/store";
import { clearPendingFileOverlay, setHtmlReferenceStore, setPublishedFileReferences } from "../design-system/type-declarations";
import { showEditorActionToast, showEditorToast } from "../editor/chrome/pending-toasts";
import { announce } from "../editor/accessibility/announcer";
import { currentEditingArtboard, currentEditingArtboardPath } from "../editor/session/artboard-state";
import { renderFailureReport } from "../editor/capture/outcomes";
import { toModuleNamespace, type ModuleNamespace } from "../module-helpers";
import { getRealtimeDatabaseAdapter } from "../platform/database-adapter";
import { initializeDatabaseRuntime } from "../platform/database-runtime";
import { designDocumentStorageAdapter, isLoadingArtboardHtml } from "../platform/design-document-adapter";
import { reportDesignOpened, whenDocumentLive } from "../platform/design-metrics";
import { applyDocumentCdsTheme } from "../platform/document-theme";
import { getAllFileReferencePaths, setFileReferenceStore } from "../platform/external-files";
import { createDesignDocumentStore, createDocumentKvAdapter, dispatchDesignReady, getEmbedContext, hasInvalidEmbedContext, installEmbeddedLifecycle, parseDesignContent, prefixDocumentStore, primaryDesignFile, ProjectValue, setKvClient } from "../platform/file-content";
import { fetchPublishedFileIndex } from "../platform/file-references";
import { CANVAS_LOAD_ERROR_TITLE, createErrorDocumentState, logFilesBootstrapError } from "../platform/files-fallback";
import { frameAnalyticsReporter, healthReporter } from "../platform/health-and-analytics";
import { createLiveDocument, type LiveDocumentDatabase } from "../platform/live-document";
import { CouldnTLoadThisCanvasReloadToMessage, CouldnTOpenTheCurrentVersionOfMessage, isMovedToFiles, setCanvasLoadFailure } from "../platform/migration-input";
import { installMigrationRestartHandler, markMigrationLoaded, PlatformMigrationStateNow, wasMigrationEventRecent, subscribeMigrationRestart, subscribeMovedToFiles, ThisCanvasNowSavesInAMessage } from "../platform/migration-state";
import { reactDomClientPlatformReactRuntime, runtimeEmbeddedReact } from "../platform/react-runtime";
import { monitorDocumentLoadHealth, monitorDocumentSaveHealth } from "../platform/sync-health";
import { completeThumbnailAfterPromise, initializeDatabaseThumbnail, waitForThumbnailPaint, watchThumbnailDocumentReady } from "../platform/thumbnail";
import { getTombstoneAction } from "../platform/tombstone-actions";
import { createEmbeddedReadonlyState, resolveDesignWriteAccess, SIGN_IN_REQUIRED_REASON } from "../platform/write-access";
import { preparePreviewRuntime, probeBlobScriptSupport } from "../preview/runtime-loading";
import type { ReactNode } from "react";
import type { ApplicationBootDocument, ApplicationBootOptions, ApplicationBootState, DesignBootDocumentDatabase, DesignBootFactory, DesignBootListing, DesignBootWriteAccess } from "../contracts/application-boot";
import type { RuntimeAssets } from "../preview/runtime-loading";

/** 启动时读到的发布索引：文件清单加“列表被收窄”标记。 */
interface FetchedDesignFileIndex {
  files: Record<string, unknown> | null | undefined;
  narrowed: boolean;
}
/** 健康监控读取的文档端口（实时文档的保存状态多出 cached/dirty 两种显示状态）。 */
type HealthDocument = Parameters<typeof monitorDocumentLoadHealth>[0];

var bootstrapJsxRuntime: ModuleNamespace<typeof import("react/jsx-runtime")>;
const EMPTY_BOOT_CONTENT: { files: Record<string, string> } = {
  files: {},
};
const fetchArtifactFile: (url: string) => Promise<Response> = (url: string): Promise<Response> =>
  fetch(url, {
    credentials: "same-origin",
    signal: AbortSignal.timeout(
      url.startsWith(ProjectValue) ? 12e4 : 1e4,
    ),
  });
function bootstrapArtifactApplication(bootOptions: ApplicationBootOptions = {}): void {
  applyDocumentCdsTheme(document);
  let startedAt: number = performance.now(),
    framePokeAt: number | undefined,
    onFramePoke: (() => void) | undefined;
  window.addEventListener(
    "message",
    function onFramePokeMessage(messageEvent: MessageEvent): void {
      let data: unknown = messageEvent.data;
      data !== null &&
        typeof data == "object" &&
        "__frame_size_poke" in data &&
        (window.removeEventListener("message", onFramePokeMessage),
        (framePokeAt = performance.now()),
        onFramePoke?.());
    },
  );
  let embedContext: ReturnType<typeof getEmbedContext> =
      bootOptions.document !== undefined ? null : getEmbedContext(),
    isNarrowed: boolean = false,
    getIsNarrowed = (): boolean => isNarrowed,
    fetchFileIndex = (): Promise<FetchedDesignFileIndex> =>
      fetchPublishedFileIndex(fetchArtifactFile).catch(
        (): FetchedDesignFileIndex => ({
          files: undefined,
          narrowed: false,
        }),
      ),
    // _files.json 的 files 是文件清单，条目字段在使用前逐个校验。
    fileListing: Promise<DesignBootListing | null | undefined> = fetchFileIndex().then(
      // _files.json 的 files 是文件清单，条目字段在使用前逐个校验。
      (index: FetchedDesignFileIndex): DesignBootListing | null | undefined => ((isNarrowed = index.narrowed), index.files as DesignBootListing | null | undefined),
    ),
    treeBuilderPromise: Promise<DesignBootFactory | null> | null =
      bootOptions.tree === undefined || bootOptions.document !== undefined
        ? null
        : bootOptions
            .tree({
              get: fetchArtifactFile,
              listing: fileListing,
              narrowed: getIsNarrowed,
              embedded: embedContext !== null,
            })
            .catch((): null => null),
    documentBuilderPromise: Promise<() => ApplicationBootState | Promise<ApplicationBootState>> | null =
      bootOptions.document === undefined
        ? null
        : bootOptions.document({
            get: fetchArtifactFile,
            listing: fileListing,
            narrowed: getIsNarrowed,
          });
  documentBuilderPromise?.catch((): void => {});
  function retryFileIndex(canWrite?: boolean, attempt: number = 0): void {
    let retryDelayMs: number | undefined = [3e3, 15e3, 6e4][attempt];
    retryDelayMs !== undefined &&
      setTimeout((): void => {
        fetchFileIndex().then((index: FetchedDesignFileIndex): void => {
          index.files !== undefined &&
            setPublishedFileReferences(index.files);
          (index.files === undefined || (index.narrowed && canWrite)) &&
            (clearPendingFileOverlay(),
            retryFileIndex(canWrite, attempt + 1));
        });
      }, retryDelayMs);
  }
  async function buildBootState(): Promise<ApplicationBootState> {
    let backendPromise: Promise<[
          Awaited<ReturnType<typeof getRealtimeDatabaseAdapter>>,
          DesignBootWriteAccess,
        ]> | null =
      documentBuilderPromise !== null
        ? null
        : Promise.all([
            getRealtimeDatabaseAdapter(),
            resolveDesignWriteAccess(),
          ]);
    backendPromise?.catch((): void => {});
    let buildFromTree: DesignBootFactory | null = treeBuilderPromise === null ? null : await treeBuilderPromise;
    if (buildFromTree !== null)
      try {
        return buildFromTree(
          backendPromise !== null
            ? (await backendPromise)[1]
            : await resolveDesignWriteAccess(),
        );
      } catch (error: unknown) {
        console.error(
          "design: this canvas\u2019s files document could not be built",
          error,
        );
        let errorMessage: string =
          error instanceof Error ? error.message : String(error);
        completeThumbnailAfterPromise();
        healthReporter.report("render", "failure", "internal");
        return {
          // createDesignDocumentStore 由 createDocumentStore 构造，返回文档对象（platform/file-content）。
          doc: createDesignDocumentStore({
            ...logFilesBootstrapError({
              state: {},
              origin: "failed",
              error: errorMessage,
            }),
            embeddedState: createErrorDocumentState(
              CANVAS_LOAD_ERROR_TITLE,
              "Reload to try again.",
            ),
          // createDesignDocumentStore 由 createDocumentStore 构造，返回文档对象（platform/file-content）。
          }) as ApplicationBootDocument,
          census: null,
        };
      }
    if (documentBuilderPromise !== null)
      try {
        return {
          ...(await documentBuilderPromise)(),
          census: null,
        };
      } catch (error: unknown) {
        console.error(
          "design: this canvas\u2019s document could not be built",
          error,
        );
        let errorMessage: string =
          error instanceof Error ? error.message : String(error);
        completeThumbnailAfterPromise();
        healthReporter.report("render", "failure", "internal");
        return {
          // createDesignDocumentStore 由 createDocumentStore 构造，返回文档对象（platform/file-content）。
          doc: createDesignDocumentStore({
            ...logFilesBootstrapError({
              state: {},
              origin: "failed",
              error: errorMessage,
            }),
            embeddedState: createErrorDocumentState(
              CANVAS_LOAD_ERROR_TITLE,
              "Reload to try again.",
            ),
          // createDesignDocumentStore 由 createDocumentStore 构造，返回文档对象（platform/file-content）。
          }) as ApplicationBootDocument,
          census: null,
        };
      }
    let createReadOnlyBootState = (readOnlyReason?: string): ApplicationBootState => (
      setFileReferenceStore(undefined),
      initializeDatabaseThumbnail(),
      setCanvasLoadFailure(
        readOnlyReason ?? SIGN_IN_REQUIRED_REASON,
      ),
      {
        // createDesignDocumentStore 由 createDocumentStore 构造，返回文档对象（platform/file-content）。
        doc: createDesignDocumentStore(
          createEmbeddedReadonlyState(EMPTY_BOOT_CONTENT, readOnlyReason),
          // createDesignDocumentStore 由 createDocumentStore 构造，返回文档对象（platform/file-content）。
        ) as ApplicationBootDocument,
        census: null,
      }
    );
    try {
      // 走到这里说明 documentBuilderPromise 为 null（否则上面已返回），backendPromise 一定存在。
      let [database, writeAccess] = await backendPromise!;
      if (database === null) return createReadOnlyBootState();
      if (hasInvalidEmbedContext())
        return createReadOnlyBootState(
          "This canvas was embedded without valid options; it cannot reach its store here.",
        );
      let documentDatabase: DesignBootDocumentDatabase =
        embedContext !== null
          // 数据库适配器与记录端口方法一致，门面只转发订阅与写入。
          ? prefixDocumentStore(database as DesignBootDocumentDatabase, embedContext.storePrefix)
          : database;
      setFileReferenceStore(
        // 记录端口的 set 原样返回数据库适配器的 Promise；FileReferenceStore 只依赖这一点。
        writeAccess.canWrite ? documentDatabase as Parameters<typeof setFileReferenceStore>[0] : undefined,
      );
      let publishedFiles: DesignBootListing | null | undefined = await fileListing;
      setPublishedFileReferences(publishedFiles ?? null);
      (publishedFiles === undefined || (isNarrowed && writeAccess.canWrite)) &&
        (clearPendingFileOverlay(), retryFileIndex(writeAccess.canWrite));
      let openLiveDocument = (readOnlyReason?: string): ApplicationBootState => {
        let canWriteLive: boolean = writeAccess.canWrite && readOnlyReason === undefined;
        canWriteLive || setFileReferenceStore(undefined);
        // 实时文档内容由 parseDesignContent 归一为 { files }，与启动文档端口一致。
        let liveDoc: ApplicationBootDocument = createLiveDocument({
          codec: designDocumentStorageAdapter,
          parseContent: parseDesignContent,
          initialContent: EMPTY_BOOT_CONTENT,
          defaultTitle: document.title || "Design",
          // 数据库适配器与实时文档端口方法一致，只是记录载荷的类型别名不同。
          db: documentDatabase as LiveDocumentDatabase,
          canWrite: canWriteLive,
          readOnlyReason: readOnlyReason ?? writeAccess.reason,
          holdRemote: (file: string): boolean =>
            file === currentEditingArtboardPath(),
          onStoreUnavailable: (reason: string): void => {
            console.warn(
              "design: live sync unavailable in this view \u2014 " + reason,
            );
            replaceBootState
              ? replaceBootState(createReadOnlyBootState())
              : (pendingBootState = (): ApplicationBootState => createReadOnlyBootState());
          },
          onNotice: (message: string) =>
            showEditorToast(message),
          // 实时文档内容由 parseDesignContent 归一为 { files }，与启动文档端口一致。
        }) as ApplicationBootDocument;
        if (embedContext === null && !isFrameCaptureDocument()) {
          liveDoc.subscribe((): void => {
            liveDoc.dirty() && PlatformMigrationStateNow();
          });
          // 实时文档内容由 parseDesignContent 归一为 { files }。
          whenDocumentLive(liveDoc, (): void => {
            markMigrationLoaded();
            let tombstoneAction = getTombstoneAction({
              tombstone: isMovedToFiles(),
              deadStore: readOnlyReason !== undefined,
              canWrite: writeAccess.canWrite,
            });
            tombstoneAction !== "nothing" &&
              setCanvasLoadFailure(
                CouldnTLoadThisCanvasReloadToMessage,
              );
            tombstoneAction !== "nothing" &&
              showEditorActionToast(
                CouldnTOpenTheCurrentVersionOfMessage,
                null,
              );
            if (tombstoneAction === "reopen-read-only-and-tell") {
              let reopenedState: ApplicationBootState = openLiveDocument(
                CouldnTOpenTheCurrentVersionOfMessage,
              );
              liveDoc.dispose?.();
              replaceBootState ? replaceBootState(reopenedState) : (pendingBootState = (): ApplicationBootState => reopenedState);
            }
            isMovedToFiles() ||
              (canWriteLive &&
                bootOptions.afterStoreLive !== undefined &&
                bootOptions
                  .afterStoreLive({
                    get: fetchArtifactFile,
                    listing: fileListing,
                    narrowed: getIsNarrowed,
                    doc: liveDoc,
                  })
                  .catch((): void => {}));
          });
          let restartWhenIdle = (): void => {
            if (!writeAccess.canWrite || readOnlyReason !== undefined) return;
            if (liveDoc.dirty())
              return void window.setTimeout(restartWhenIdle, 500);
            let restartedState: ApplicationBootState = openLiveDocument(
              ThisCanvasNowSavesInAMessage,
            );
            liveDoc.dispose?.();
            replaceBootState ? replaceBootState(restartedState) : (pendingBootState = (): ApplicationBootState => restartedState);
          };
          readOnlyReason === undefined &&
            subscribeMigrationRestart(restartWhenIdle);
          subscribeMovedToFiles((): void => {
            readOnlyReason === undefined &&
              (liveDoc.flushNow(),
              installMigrationRestartHandler({
                toast: showEditorToast,
                actionToast: showEditorActionToast,
                say: (message?: string): void => announce(message),
                isTyping: (): boolean =>
                  wasMigrationEventRecent(),
                flush: (): void => liveDoc.flushNow(),
                drained: (): boolean => !liveDoc.dirty(),
                ...(currentEditingArtboard() !== null
                  ? {
                      focus: currentEditingArtboard(),
                    }
                  : {}),
              }));
          });
        }
        // 健康监控只读取保存状态与同步详情；实时文档的 saveState 多出 cached/dirty 两个显示状态。
        monitorDocumentLoadHealth(
          // 实时文档的保存状态多出 cached/dirty，健康监控只读 status 与同步详情。
          liveDoc as HealthDocument,
          (reportArgs: string[]): void =>
            // 健康监控上报的指标固定是 [事件, 结果, 原因?]。
            healthReporter.report(...(reportArgs as [string, string, string?])),
        );
        monitorDocumentSaveHealth(
          // 实时文档的保存状态多出 cached/dirty，健康监控只读 status 与同步详情。
          liveDoc as HealthDocument,
          (reportArgs: string[]): void =>
            // 健康监控上报的指标固定是 [事件, 结果, 原因?]。
            healthReporter.report(...(reportArgs as [string, string, string?])),
        );
        watchThumbnailDocumentReady(liveDoc, {
          whenPainted: (): Promise<unknown> =>
            waitForDesignProjectFrames(liveDoc.content()).then(
              (): Promise<void> => waitForThumbnailPaint(),
            ),
        });
        return {
          doc: liveDoc,
          census: {
            canWrite: canWriteLive,
            capture: isFrameCaptureDocument(),
            embedded: embedContext !== null,
          },
        };
      };
      return openLiveDocument();
    } catch (error: unknown) {
      console.error("design: live store boot failed", error);
      healthReporter.report(
        ...renderFailureReport,
      );
      return createReadOnlyBootState("Live sync is unavailable here. Reload to retry.");
    }
  }
  let replaceBootState: ((replacementState: ApplicationBootState) => void) | undefined,
    pendingBootState: (() => ApplicationBootState) | undefined;
  function installHtmlReferenceStore(doc: ApplicationBootDocument): void {
    setHtmlReferenceStore({
      hydrate: (file: string, html: string): void =>
        doc.updateContent(
          (content): { files: Record<string, string> } =>
            content.files[file] !== undefined &&
            isLoadingArtboardHtml(content.files[file])
              ? {
                  files: {
                    ...content.files,
                    [file]: html,
                  },
                }
              : content,
          {
            auto: true,
          },
        ),
      resync: (): void =>
        doc.updateContent(
          (content): { files: Record<string, string> } => ({
            files: {
              ...content.files,
            },
          }),
          {
            auto: true,
          },
        ),
    });
  }
  function reportDesignOpenedOnce(bootState: ApplicationBootState): void {
    bootState.census !== null &&
      reportDesignOpened(
        bootState.doc,
        bootState.census,
        (): { published: string[]; designSystems: number } => ({
          published: getAllFileReferencePaths(),
          designSystems: getDesignSystems().length,
        }),
        frameAnalyticsReporter,
      );
  }
  function renderApplication(initialBootState: ApplicationBootState): void {
    let bootState: ApplicationBootState = pendingBootState ? pendingBootState() : initialBootState;
    pendingBootState = undefined;
    let doc: ApplicationBootDocument = bootState.doc,
      entryFile: string | null =
        bootState.entryFile ?? primaryDesignFile(doc.content());
    entryFile === null && (entryFile = "Main.dc.html");
    setKvClient(
      bootState.kvCap !== undefined
        ? createDocumentKvAdapter(
            doc,
            bootState.kvCap.maxFileBytes,
            bootState.kvCap.why,
          )
        : createDocumentKvAdapter(doc),
    );
    installHtmlReferenceStore(doc);
    reportDesignOpenedOnce(bootState);
    document.querySelector(
      'meta[name="' + ["appifact", "emulator", "build"].join("-") + '"]',
      // 宿主页把作品文档挂到 window 上供调试与嵌入脚本读取。
    ) !== null && ((window as Window & { __appifactDoc?: ApplicationBootDocument }).__appifactDoc = doc);
    let rootElement: HTMLElement | null = document.getElementById("root");
    if (!rootElement) throw new Error("no #root");
    let previewAssets: RuntimeAssets = isFrameCaptureDocument()
        ? runtimeEmbeddedReact
        : preparePreviewRuntime(runtimeEmbeddedReact),
      hasRendered: boolean = false,
      reactRoot: ReturnType<typeof reactDomClientPlatformReactRuntime.createRoot> = (0,
      reactDomClientPlatformReactRuntime.createRoot)(rootElement),
      createView = (
        viewDoc: ApplicationBootDocument,
        viewFilePath: string,
        viewKey?: string,
      ): ReactNode =>
        isFrameCaptureDocument() ? (
          <DesignCover
            key={viewKey}
            assets={previewAssets}
            doc={viewDoc}
            maySnapshot={embedContext === null && true}
          />
        ) : (
          <DesignDocumentRoot
            key={viewKey}
            filePath={viewFilePath}
            assets={previewAssets}
            doc={viewDoc}
          />
        ),
      renderOnce = (): void => {
        hasRendered ||
          ((hasRendered = true),
          reactRoot.render(createView(doc, entryFile)),
          embedContext !== null && dispatchDesignReady());
      };
    replaceBootState = (replacementState: ApplicationBootState): void => {
      setKvClient(
        createDocumentKvAdapter(replacementState.doc),
      );
      installHtmlReferenceStore(replacementState.doc);
      reportDesignOpenedOnce(replacementState);
      hasRendered = true;
      reactRoot.render(
        createView(
          replacementState.doc,
          primaryDesignFile(replacementState.doc.content()) ?? entryFile,
          "no-store",
        ),
      );
      embedContext !== null && dispatchDesignReady();
    };
    let now: number = performance.now();
    embedContext !== null &&
      (installEmbeddedLifecycle(doc), renderOnce());
    onFramePoke = (): number => window.setTimeout(renderOnce, 300);
    framePokeAt !== undefined &&
      window.setTimeout(
        renderOnce,
        Math.max(0, framePokeAt + 300 - now),
      );
    window.setTimeout(
      renderOnce,
      Math.max(0, startedAt + 3e3 - now),
    );
  }
  Promise.all([
    initializeDatabaseRuntime(),
    probeBlobScriptSupport(),
  ])
    .then((): Promise<ApplicationBootState> => buildBootState())
    .then(renderApplication)
    .catch((error?: unknown): void => {
      console.error("design: boot failed", error);
    });
}
export {
  bootstrapArtifactApplication,
  bootstrapJsxRuntime,
  EMPTY_BOOT_CONTENT,
  fetchArtifactFile,
};
// 保留 install（spec 例外 ① 懒加载：经 load_react_jsx_runtime 取得 React 运行时命名空间，须在启动注入 React 后执行）
export function installApplicationBootstrap(): () => void {
  return () => {
    bootstrapJsxRuntime = toModuleNamespace(
      load_react_jsx_runtime(),
      1,
    );
  };
}
