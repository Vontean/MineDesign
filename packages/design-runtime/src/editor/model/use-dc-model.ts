/** Restored application module; prepare first, initialize in original order. */
import { npm_useEventListener_bc } from "../../dependencies";
import type {
  DcEditorModelInstance,
  DcModelRuntime,
  EditorModelEntry,
  EntryCheckResult,
  ModelFileClient,
  ModelHistoryKeeper,
  ModelPublishResult,
  ModelWriteCallOptions,
  ParsedDcDocument,
  UseDcModelMutateOptions,
  UseDcModelOptions,
  UseDcModelSyncOptions,
  VersionedFileContent,
} from "../../contracts/editor-model";

/** `appifact:files-changed`（emitOmEvent 派发的窗口事件）的内容。 */
interface FilesChangedDetail {
  projectPath: string;
  paths: string[];
}

declare global {
  interface WindowEventMap {
    "files-changed": CustomEvent<FilesChangedDetail>;
  }
}
import { emitEditorEvent } from "../events/runtime";
import { artboardComponentName, parseDcHtmlDocument, replaceDcTemplate, sameDcTemplate } from "../html/dc-document";
import { getDcPropsJson, setDcScript } from "../html/dc-props";
import { DcEditorModel } from "./dc-editor-model";
import { loadDcModelEntry } from "./load-entry";
import { consumeLocalFileEcho, expectLocalFileEcho, markLocalFileChange, normalizeProjectFilePath } from "./file-echoes";
import { isRecentlyEditedFile, consumeRecentFileEdit, isHistoryRebaseEnabled, captureHistoryRebaseNow, reportHistoryRebase, rebaseModelHistory } from "./history-rebase";
import { adoptModelVersion, DcModelKey, getPreDragBaseline, ModelModelStateConstant, ModelModelStateDataDcDraggingDataDcDragParentDataDcDragFollowerValues, rebuildModelTemplate, recordModelUndo, serializeAsyncFileTask, serializeStableModel, warnUnreadableDcDocument } from "./model-state";
import { clearSavedPendingProps, getPendingPropKeys } from "./pending-props";
import { publishModelChanges } from "./publishing";
import { reactOutlineAnnotations } from "../outline/annotations";
import { resetUndoHistory, trimUndoHistory } from "../undo/history";
import { projectFilesystem, trackEmbeddedWrite } from "../../platform/file-content";

/** 排队中的一次写回。 */
interface QueuedWrite {
  token: object;
  models: Map<string | undefined, EditorModelEntry>;
  payload: string;
  pendingScript?: string;
  pendingProps?: Record<string, string>;
  run: Promise<string>;
}

function useDcModel(
  projectPath: string,
  filePath: string,
  hookOptions: UseDcModelOptions,
): DcModelRuntime {
  let {
      enabled: isEnabled,
      sessionHeld: sessionHeld,
      nonDcFile: nonDcFile = false,
    } = hookOptions,
    optionsRef: { current: UseDcModelOptions } = (0, reactOutlineAnnotations.useRef)(hookOptions);
  optionsRef.current = hookOptions;
  let nonDcFileRef: { current: boolean } = (0, reactOutlineAnnotations.useRef)(nonDcFile);
  nonDcFileRef.current = nonDcFile;
  let sessionHeldRef: { current: boolean } = (0, reactOutlineAnnotations.useRef)(sessionHeld);
  sessionHeldRef.current = sessionHeld;
  let rootName: string = artboardComponentName(filePath),
    directory: string = filePath.includes("/")
      ? filePath.slice(0, filePath.lastIndexOf("/"))
      : "",
    resolveFilePath: (componentName?: string) => string = (0, reactOutlineAnnotations.useCallback)(
      (componentName?: string): string =>
        componentName === rootName
          ? filePath
          : directory
            ? `${directory}/${componentName}.dc.html`
            : `${componentName}.dc.html`,
      [directory, filePath, rootName],
    ),
    entriesRef: { current: Map<string | undefined, EditorModelEntry> } = (0, reactOutlineAnnotations.useRef)(new Map()),
    isMountedRef: { current: boolean } = (0, reactOutlineAnnotations.useRef)(false),
    undoFloorsRef: { current: Map<string | undefined, number> } = (0, reactOutlineAnnotations.useRef)(new Map()),
    releaseEntry: (name: string) => void = (0, reactOutlineAnnotations.useCallback)(
      (name: string) => {
        let entry = entriesRef.current.get(name);
        entry &&
          undoFloorsRef.current.set(
            name,
            (entry.undoFloor ?? 0) + entry.undo.length + entry.redo.length,
          );
        entriesRef.current.delete(name);
      },
      [],
    ),
    ownWriteCountsRef: { current: Map<string, number> } = (0, reactOutlineAnnotations.useRef)(new Map()),
    deferredEchoPathsRef: { current: Set<string> } = (0, reactOutlineAnnotations.useRef)(new Set()),
    retryPathsRef: { current: Set<string> } = (0, reactOutlineAnnotations.useRef)(new Set()),
    reloadFromDiskRef: { current: (path?: string, syncOptions?: UseDcModelSyncOptions) => Promise<void> } = (0, reactOutlineAnnotations.useRef)(
      () => Promise.resolve(),
    ),
    enabledRef: { current: boolean } = (0, reactOutlineAnnotations.useRef)(isEnabled);
  enabledRef.current = isEnabled;
  // 读取结果带的是宿主的 occurrence token 版本。
  let readFile: (path: string) => Promise<VersionedFileContent> = (0, reactOutlineAnnotations.useCallback)(
      (path: string): Promise<VersionedFileContent> =>
// 保持原实现：上面的检查/调用约定保证非空，缺失时与原来一样抛错。
        (projectFilesystem as { readFileWithVersion?: unknown }).readFileWithVersion
// 按调用约定，这里已是宿主返回的版本/内容类型。
          ? projectFilesystem.readFileWithVersion(path) as Promise<VersionedFileContent>
          : projectFilesystem.readFile(path).then(
              (content: string): VersionedFileContent => ({
                content: content,
                version: undefined,
              }),
            ),
      [],
    ),
    getEntry: (name: string) => EditorModelEntry | null = (0, reactOutlineAnnotations.useCallback)(
      (name: string): EditorModelEntry | null => entriesRef.current.get(name) ?? null,
      [],
    ),
    ensureModel: (name?: string) => Promise<EditorModelEntry | null> = (0, reactOutlineAnnotations.useCallback)(
      (name?: string): Promise<EditorModelEntry | null> => loadDcModelEntry({
          get entriesRef() { return entriesRef; },
          get nonDcFileRef() { return nonDcFileRef; },
          get rootName() { return rootName; },
          get optionsRef() { return optionsRef; },
          get filePath() { return filePath; },
          get undoFloorsRef() { return undoFloorsRef; },
          get resolveFilePath() { return resolveFilePath; },
          get isMountedRef() { return isMountedRef; },
          get projectPath() { return projectPath; },
        }, name),
      [filePath, resolveFilePath, projectPath, rootName],
    ),
    pushLive: (name: string) => void = (0, reactOutlineAnnotations.useCallback)(
      (name: string) => {
        let entry = entriesRef.current.get(name);
        if (!(!entry || optionsRef.current.holdPush?.(name))) {
          if (nonDcFileRef.current) {
            emitEditorEvent("nondc-push-body", {
              name: name,
              content: entry.model.serialize(),
            });
            optionsRef.current.onPushLive?.(name);
            return;
          }
          emitEditorEvent("dc-update", {
            name: name,
            path: entry.path,
            kind: "html",
            content: entry.model.serialize(),
            streaming: false,
            viewportKey: DcModelKey,
          });
          optionsRef.current.onPushLive?.(name);
        }
      },
      [],
    ),
    saveToDisk: (name: string) => void = (0, reactOutlineAnnotations.useCallback)(
      (name: string) => {
        if (nonDcFileRef.current) return;
        let entry = entriesRef.current.get(name);
        if (!entry?.dirty) {
          editCountsRef.current.delete(name);
          return;
        }
        try {
          let sourceDocument: ParsedDcDocument | null = parseDcHtmlDocument(entry.src);
          if (!sourceDocument) return;
          let composedHtml: string = replaceDcTemplate(
            entry.src,
            sourceDocument,
            serializeStableModel(entry),
          );
          if (entry.pendingScript !== undefined) {
            let scriptDocument: ParsedDcDocument | null = parseDcHtmlDocument(composedHtml);
            scriptDocument &&
              (composedHtml = setDcScript(
                composedHtml,
                scriptDocument,
                entry.pendingScript,
              ));
          }
          let editCountAtStart: number | undefined = editCountsRef.current.get(name),
            canClearEdits = true;
          if (entry.pendingProps !== undefined) {
            let mergedHtml: string | null = getPendingPropKeys(
              composedHtml,
              entry.pendingProps,
            );
            mergedHtml === null ? (canClearEdits = false) : (composedHtml = mergedHtml);
          }
          let ownWriteCounts = ownWriteCountsRef.current;
          ownWriteCounts.set(entry.path, (ownWriteCounts.get(entry.path) ?? 0) + 1);
          expectLocalFileEcho(entry.path);
          mirroredSourceRef.current.set(name, composedHtml);
          projectFilesystem
            .writeFile(projectPath + "/" + entry.path, composedHtml)
            .then(() => {
              landedWritesRef.current.set(
                name,
                (landedWritesRef.current.get(name) ?? 0) + 1,
              );
              canClearEdits &&
                editCountsRef.current.get(name) === editCountAtStart &&
                editCountsRef.current.delete(name);
            })
            .catch(() => {})
            .finally(() => {
              setTimeout(() => {
                let remainingWrites: number = ownWriteCounts.get(entry.path) ?? 0;
                remainingWrites <= 1
                  ? ownWriteCounts.delete(entry.path)
                  : ownWriteCounts.set(entry.path, remainingWrites - 1);
                consumeLocalFileEcho(entry.path);
              }, 500);
            });
        } catch {}
      },
      [projectPath],
    ),
    editTimersRef: { current: Map<string | undefined, ReturnType<typeof setTimeout>> } = (0, reactOutlineAnnotations.useRef)(new Map()),
    editCountsRef: { current: Map<string | undefined, number> } = (0, reactOutlineAnnotations.useRef)(new Map()),
    mirroredSourceRef: { current: Map<string | undefined, string> } = (0, reactOutlineAnnotations.useRef)(new Map()),
    landedWritesRef: { current: Map<string | undefined, number> } = (0, reactOutlineAnnotations.useRef)(new Map()),
    recentContentsRef: { current: Map<string | undefined, Set<string>> } = (0, reactOutlineAnnotations.useRef)(new Map()),
    writeResolversRef: { current: Map<string | undefined, () => void> } = (0, reactOutlineAnnotations.useRef)(new Map());
  (0, reactOutlineAnnotations.useEffect)(() => {
    let timers = editTimersRef.current,
      resolvers = writeResolversRef.current;
    return () => {
      for (let timerId of timers.values()) clearTimeout(timerId);
      timers.clear();
      for (let resolveWrite of resolvers.values()) resolveWrite();
      resolvers.clear();
    };
  }, []);
  let lastImmediateSaveRef: { current: Map<string | undefined, number> } = (0, reactOutlineAnnotations.useRef)(
      new Map(),
    ),
    markDirty: (name?: string, markOptions?: { now?: boolean }) => void = (0, reactOutlineAnnotations.useCallback)(
      (name?: string, markOptions?: { now?: boolean }) => {
        let entry = entriesRef.current.get(name);
        if (!entry) return;
        entry.dirty = true;
        entry.previewBaseline = undefined;
        captureHistoryRebaseNow();
        editCountsRef.current.set(name, (editCountsRef.current.get(name) ?? 0) + 1);
        optionsRef.current.onLocalEdit?.(name);
        let timers = editTimersRef.current,
          resolvers = writeResolversRef.current,
          existingTimer = timers.get(name);
        existingTimer && clearTimeout(existingTimer);
        resolvers.get(name)?.();
        // Promise 执行器同步调用，赋值一定先于下面的使用。
        let resolveWrite!: () => void;
        trackEmbeddedWrite(
          new Promise<void>((resolve: () => void) => (resolveWrite = resolve)),
        );
        resolvers.set(name, resolveWrite);
        let now = Date.now(),
          saveNow =
            markOptions?.now === true &&
            now - (lastImmediateSaveRef.current.get(name) ?? 0) > 800;
        saveNow && lastImmediateSaveRef.current.set(name, now);
        timers.set(
          name,
          setTimeout(
            () => {
              timers.delete(name);
              resolvers.delete(name);
              // 已经查到 entry 才会安排这次写盘。
              saveToDisk(name!);
              resolveWrite();
            },
            saveNow ? 0 : 800,
          ),
        );
      },
      [saveToDisk],
    ),
    writeQueueRef: { current: Map<string | undefined, Promise<unknown>> } = (0, reactOutlineAnnotations.useRef)(new Map()),
    queuedWritesRef: { current: Map<string | undefined, QueuedWrite> } = (0, reactOutlineAnnotations.useRef)(new Map()),
    refreshFromDisk: (name: string) => Promise<void> = (0, reactOutlineAnnotations.useCallback)(
      async (name: string): Promise<void> => {
        let entries = entriesRef.current,
          entry = entries.get(name);
        if (entry) {
          entry.custodyGen = (entry.custodyGen ?? 0) + 1;
          if (nonDcFileRef.current) {
            entries.delete(name);
            return;
          }
          try {
            // 读取结果带的是宿主的 occurrence token 版本。
            let readVersioned: (path: string) => Promise<VersionedFileContent> = projectFilesystem
                .readFileWithVersion
                ? (path: string) =>
// 按调用约定，这里已是宿主返回的版本/内容类型。
                    projectFilesystem.readFileWithVersion(path) as Promise<VersionedFileContent>
                : async (path: string): Promise<VersionedFileContent> => ({
                    content: await projectFilesystem.readFile(path),
                    version: undefined,
                  }),
              { content: diskSource, version: diskVersion }: VersionedFileContent = await readVersioned(
                `${projectPath}/${entry.path}`,
              );
            if (
              diskVersion !== undefined &&
              entry.adoptedVersion !== undefined &&
              diskVersion < entry.adoptedVersion
            )
              return;
            let diskDocument: ParsedDcDocument | null = parseDcHtmlDocument(diskSource);
            if (!diskDocument) {
              warnUnreadableDcDocument(
                projectPath + "/" + entry.path,
                diskSource,
                "the editor keeps showing the version it last read",
              );
              return;
            }
            entry.dirty = false;
            entry.carriedEditCount = 0;
            entry.src = diskSource;
            mirroredSourceRef.current.delete(name);
            let rebaseHandled = consumeRecentFileEdit(
              entry.path,
            );
            isHistoryRebaseEnabled() && !rebaseHandled
              ? reportHistoryRebase(
                  name,
                  rebaseModelHistory(
                    entry,
                    entry.model.serialize(),
                    diskDocument.template,
                  ),
                )
              : resetUndoHistory(entry);
            entry.pendingScript !== undefined &&
              ((entry.pendingScript = undefined),
              (entry.pendingScriptBase = undefined),
              emitEditorEvent("dc-update", {
                name: name,
                path: entry.path,
                kind: "js",
                content: diskDocument.js,
                streaming: false,
                viewportKey: DcModelKey,
              }));
            if (entry.pendingProps !== undefined) {
              let droppedPropKeys = Object.keys(entry.pendingProps);
              entry.pendingProps = undefined;
              entry.pendingPropsBase = undefined;
              optionsRef.current.onPendingPropsDropped?.(name, droppedPropKeys);
            }
            let hadPreviewBaseline = entry.previewBaseline !== undefined;
            entry.previewBaseline = undefined;
            if (diskDocument.template !== entry.model.serialize()) {
              let previousModel: DcEditorModelInstance | null = hadPreviewBaseline ? null : entry.model;
              entry.model = entry.model.rebuild(diskDocument.template);
              entry.liveStampsStale = false;
              entry.stampGen = (entry.stampGen ?? -1) + 1;
              optionsRef.current.onExternalReparse?.(name, previousModel);
            }
            entry.originalTemplate = entry.model.serialize();
            diskVersion !== undefined &&
              (adoptModelVersion(entry, diskVersion),
              (entry.baseVersion === undefined ||
                diskVersion > entry.baseVersion) &&
                (entry.baseVersion = diskVersion),
              optionsRef.current.onAdopted?.(entry.path, diskVersion, diskSource));
            pushLive(name);
          } catch {
          } finally {
            entry.custodyGen = (entry.custodyGen ?? 0) + 1;
          }
        }
      },
      [projectPath, pushLive],
    ),
    writeNow: (name: string) => Promise<string> = (0, reactOutlineAnnotations.useCallback)(
      (name: string): Promise<string> => {
        if (nonDcFileRef.current) {
          let cleanEntry = entriesRef.current.get(name);
          cleanEntry && (cleanEntry.dirty = false);
          return Promise.resolve("noop");
        }
        let entries = entriesRef.current,
          entry = entries.get(name);
        if (entry && getPreDragBaseline(entry) === undefined)
          for (let markerAttr of ModelModelStateDataDcDraggingDataDcDragParentDataDcDragFollowerValues)
            entry.model.takeMarkerAttr(markerAttr);
        let payload: string | undefined = entry
            ? serializeStableModel(entry)
            : undefined,
          pendingScript: string | undefined = entry?.pendingScript,
          pendingScriptBase: string | undefined = entry?.pendingScriptBase,
          pendingProps: Record<string, string> | undefined = entry?.pendingProps,
          pendingPropsBase: string | undefined = entry?.pendingPropsBase,
          baseline: { occToken: bigint; content?: string } | undefined = entry
            ? optionsRef.current.getBaseline?.(entry.path)
            : undefined,
          custodyGen: number = entry?.custodyGen ?? 0,
          queuedWrite: QueuedWrite | undefined = queuedWritesRef.current.get(name);
        if (
          queuedWrite &&
          queuedWrite.models === entries &&
          queuedWrite.payload === payload &&
          queuedWrite.pendingScript === pendingScript &&
          queuedWrite.pendingProps === pendingProps
        )
          return queuedWrite.run;
        let token = {},
          runWrite: () => Promise<string> = async (): Promise<string> => {
            let currentQueued = queuedWritesRef.current.get(name);
            currentQueued &&
              currentQueued.token === token &&
              queuedWritesRef.current.delete(name);
            let hasQueuedSuccessor = (): boolean =>
              queuedWritesRef.current.has(name);
            if (
              !entry ||
              payload === undefined ||
              (entry.custodyGen ?? 0) !== custodyGen
            )
              return "noop";
            try {
              await optionsRef.current.writes?.awaitWriteClearance();
            } catch {}
            let mirrorInfo: { mirrored?: string; diskIsMirror?: boolean } = {},
              mirroredSource = mirroredSourceRef.current.get(name);
            if (
              mirroredSource !== undefined &&
              projectFilesystem.readFileWithVersion
            )
              try {
                let content = (
                  await projectFilesystem.readFileWithVersion(
                    `${projectPath}/${entry.path}`,
                  )
                ).content;
                mirrorInfo = {
                  mirrored: mirroredSource,
                  diskIsMirror: content === mirroredSource,
                };
              } catch {
                mirrorInfo = {
                  mirrored: mirroredSource,
                };
              }
            if ((entry.custodyGen ?? 0) !== custodyGen) return "noop";
            let pathWriteCounts = ownWriteCountsRef.current;
            pathWriteCounts.set(entry.path, (pathWriteCounts.get(entry.path) ?? 0) + 1);
            expectLocalFileEcho(entry.path);
            let echoPending = true,
              releaseEcho = () => {
                echoPending &&
                  ((echoPending = false),
                  consumeLocalFileEcho(entry.path));
              },
              conflictHandled = false,
              outcome = "failed",
              // 版本冲突错误由写回端附带 code。
              isVersionConflict = (error?: unknown): boolean =>
// 保持原实现：上面的检查/调用约定保证非空，缺失时与原来一样抛错。
                (error as { code?: number })?.code === 10;
            writesInFlightRef.current += 1;
            try {
              // 写回端口把宿主的 occurrence token 版本原样返回。
              let fileIo: ModelFileClient = {
                  write: projectFilesystem.writeFileVersioned
                    ? (
                        path?: string,
                        content?: string,
                        writeOptions?: { baseline?: { occToken: bigint; content?: string } },
                      ) =>
                        projectFilesystem.writeFileVersioned(
                          path,
                          content,
                          {
                            baseline: writeOptions?.baseline,
                            conflictPolicy: optionsRef.current.writes
                              ?.onWriteConflict
                              ? "fail"
                              : "merge",
                          },
// 按调用约定，这里已是宿主返回的版本/内容类型。
                        ) as Promise<{ version?: bigint }>
                    : (path?: string, content?: string) =>
// 按调用约定，这里已是宿主返回的版本/内容类型。
                        projectFilesystem.writeFile(path, content) as Promise<undefined>,
                  read: (path: string) =>
                    projectFilesystem.readFile(path),
                  readWithVersion: projectFilesystem
                    .readFileWithVersion
                    ? (path: string) =>
// 按调用约定，这里已是宿主返回的版本/内容类型。
                        projectFilesystem.readFileWithVersion(path) as Promise<VersionedFileContent>
                    : undefined,
                },
                makeWriteContext: () => ModelWriteCallOptions = () => ({
                  hasQueuedSuccessor: hasQueuedSuccessor(),
                  baselineAtCall: baseline,
                  pendingScriptAtCall: pendingScript,
                  pendingScriptBaseAtCall: pendingScriptBase,
                  pendingPropsAtCall: pendingProps,
                  pendingPropsBaseAtCall: pendingPropsBase,
                  ...mirrorInfo,
                }),
                publishResult: ModelPublishResult = await publishModelChanges(
                  entry,
                  projectPath,
                  fileIo,
                  payload,
                  makeWriteContext(),
                );
              switch (
                (publishResult.kind === "failed" &&
                  !isVersionConflict(publishResult.error) &&
                  (publishResult = await publishModelChanges(
                    entry,
                    projectPath,
                    fileIo,
                    payload,
                    makeWriteContext(),
                  )),
                publishResult.version !== undefined &&
                  adoptModelVersion(entry, publishResult.version),
                publishResult.kind)
              ) {
                case "noop":
                  outcome = "noop";
                  releaseEcho();
                  break;
                case "failed": {
                  outcome = "failed";
                  releaseEcho();
                  let isConflict: boolean = isVersionConflict(publishResult.error);
                  if (
                    isConflict &&
                    optionsRef.current.writes?.onWriteConflict &&
                    !hasQueuedSuccessor()
                  ) {
                    conflictHandled = true;
                    if (
                      (pendingScript !== undefined || pendingProps !== undefined) &&
                      rebuildModelTemplate(
                        entry.model,
                        payload,
                      ) ===
                        rebuildModelTemplate(
                          entry.model,
                          entry.originalTemplate,
                        )
                    ) {
                      console.warn(
                        "[dc-model] version conflict on a script/prop-only edit \u2014 reverting:",
                        entry.path,
                      );
                      try {
                        optionsRef.current.writes?.onWriteReverted(
                          name,
                          publishResult.error,
                        );
                      } catch (callbackError) {
                        console.error(
                          "[dc-model] revert callback threw:",
                          callbackError,
                        );
                      }
                    } else {
                      console.warn(
                        "[dc-model] version conflict \u2014 routing the edit to Claude:",
                        entry.path,
                      );
                      // 上面的条件已确认冲突回调存在。
                      try {
                        optionsRef.current.writes.onWriteConflict!(
                          name,
                          entry.path,
                          entry.originalTemplate,
                          payload,
                        );
                      } catch (callbackError) {
                        console.error(
                          "[dc-model] onWriteConflict threw:",
                          callbackError,
                        );
                      }
                    }
                    await refreshFromDisk(name);
                    break;
                  }
                  if (!isConflict && !hasQueuedSuccessor()) {
                    console.error(
                      "[dc-model] write failed twice \u2014 reverting to disk:",
                      publishResult.error,
                    );
                    conflictHandled = true;
                    try {
                      optionsRef.current.writes?.onWriteReverted(
                        name,
                        publishResult.error,
                      );
                    } catch (callbackError) {
                      console.error(
                        "[dc-model] revert callback threw:",
                        callbackError,
                      );
                    }
                    await refreshFromDisk(name);
                    break;
                  }
                  console.error("[dc-model] write failed:", publishResult.error);
                  conflictHandled = true;
                  optionsRef.current.writes?.onWriteError(publishResult.error);
                  break;
                }
                case "saved-adopted":
                  if (
                    ((entry.adoptedMerge = true),
                    (outcome = "saved"),
                    entriesRef.current === entries &&
                      !hasQueuedSuccessor() &&
                      entry.model.serialize() === payload)
                  )
                    // 当前分支是 saved-adopted。
                    try {
                      optionsRef.current.writes?.onSavedAdopted(
                        name,
// 保持原实现：上面的检查/调用约定保证非空，缺失时与原来一样抛错。
                        publishResult.saved!,
                      );
                    } catch (callbackError) {
                      console.error(
                        "[dc-model] onSavedAdopted threw after landed write:",
                        callbackError,
                      );
                    }
                  break;
                case "saved":
                  outcome = "saved";
                  break;
              }
              (publishResult.kind === "saved" ||
                publishResult.kind === "saved-adopted") &&
                mirroredSource !== undefined &&
                mirroredSourceRef.current.get(name) === mirroredSource &&
                mirroredSourceRef.current.delete(name);
              if (
                (publishResult.kind === "noop" ||
                  publishResult.kind === "saved" ||
                  publishResult.kind === "saved-adopted") &&
                publishResult.settledProps !== undefined &&
                optionsRef.current.onPendingPropsSettled !== undefined &&
                entriesRef.current === entries
              ) {
                let currentPendingProps: Record<string, string> | undefined = entries.get(name)?.pendingProps,
                  settledProps: Record<string, string> = {};
                for (let [propKey, propValue] of Object.entries(
                  publishResult.settledProps,
                )) {
                  let currentValue: string | undefined =
                    currentPendingProps !== undefined && Object.hasOwn(currentPendingProps, propKey)
                      ? currentPendingProps[propKey]
                      : undefined;
                  (currentValue === undefined || currentValue === propValue) &&
                    (settledProps[propKey] = propValue);
                }
                if (Object.keys(settledProps).length > 0)
                  try {
                    optionsRef.current.onPendingPropsSettled(name, settledProps);
                  } catch (callbackError) {
                    console.error(
                      "[dc-model] onPendingPropsSettled threw after settle:",
                      callbackError,
                    );
                  }
              }
              outcome === "saved" &&
                markLocalFileChange(projectPath, entry.path);
            } catch (saveError) {
              outcome === "failed"
                ? ((entry.dirty = true),
                  editCountsRef.current.set(
                    name,
                    (editCountsRef.current.get(name) ?? 0) + 1,
                  ),
                  releaseEcho(),
                  conflictHandled || optionsRef.current.writes?.onWriteError(saveError))
                : console.error(
                    "[dc-model] post-save callback threw after landed write:",
                    saveError,
                  );
            } finally {
              writesInFlightRef.current -= 1;
              setTimeout(() => {
                let remainingWrites: number = pathWriteCounts.get(entry.path) ?? 0;
                remainingWrites <= 1
                  ? (pathWriteCounts.delete(entry.path),
                    deferredEchoPathsRef.current.delete(entry.path) &&
                      reloadFromDiskRef.current(entry.path))
                  : pathWriteCounts.set(entry.path, remainingWrites - 1);
              }, 500);
            }
            return outcome;
          },
          writeTask: Promise<string> = serializeAsyncFileTask(
            writeQueueRef.current,
            name,
            runWrite,
          );
        entry &&
          payload !== undefined &&
          queuedWritesRef.current.set(name, {
            token: token,
            models: entries,
            payload: payload,
            pendingScript: pendingScript,
            pendingProps: pendingProps,
            run: writeTask,
          });
        return writeTask;
      },
      [projectPath, refreshFromDisk],
    ),
    flushAll: () => Promise<void> = (0,
    reactOutlineAnnotations
      .useCallback)(async (): Promise<void> => {
      let pendingFlushes: Promise<string>[] = [];
      // entries 的键来自调用方传入的名称。
      for (let [name, entry] of entriesRef.current)
// 保持原实现：上面的检查/调用约定保证非空，缺失时与原来一样抛错。
        entry.dirty && pendingFlushes.push(writeNow(name!));
      await Promise.allSettled(pendingFlushes);
    }, [writeNow]),
    flushAllRef: { current: () => Promise<void> } = (0, reactOutlineAnnotations.useRef)(flushAll);
  flushAllRef.current = flushAll;
  let anyDirty: () => boolean = (0,
    reactOutlineAnnotations.useCallback)(() => {
      for (let entry of entriesRef.current.values())
        if (entry.dirty) return true;
      return false;
    }, []),
    writesInFlightRef: { current: number } = (0, reactOutlineAnnotations.useRef)(0),
    anyWriteInFlight: () => boolean = (0, reactOutlineAnnotations.useCallback)(
      () => writesInFlightRef.current > 0,
      [],
    ),
    commitInFlight: (name: string) => boolean = (0, reactOutlineAnnotations.useCallback)(
      (name: string): boolean => writeQueueRef.current.has(name),
      [],
    ),
    pushUndoSnapshot: (name?: string, snapshot?: string) => boolean = (0, reactOutlineAnnotations.useCallback)(
      (name?: string, snapshot?: string) => {
        let entry = entriesRef.current.get(name) ?? null;
        // 调用方总是传入快照。
        return !entry || !recordModelUndo(entry, snapshot!)
          ? false
          : (optionsRef.current.onBeforeMutate?.(
              name,
              entry,
              snapshot,
              false,
            ),
            true);
      },
      [],
    ),
    mutate: (name?: string, mutator?: (model: DcEditorModelInstance, entry: EditorModelEntry) => unknown, options?: UseDcModelMutateOptions) => Promise<false | "applied" | "applied-dirty" | "applied-failed" | "refused"> = (0, reactOutlineAnnotations.useCallback)(
      async (
        name?: string,
        mutator?: (model: DcEditorModelInstance, entry: EditorModelEntry) => unknown,
        mutateOptions?: UseDcModelMutateOptions,
      ): Promise<false | "applied" | "applied-dirty" | "applied-failed" | "refused"> => {
        let isStructural: boolean = mutateOptions?.structural ?? true,
          shouldPushUndo: boolean = isStructural || (mutateOptions?.pushUndo ?? false),
          shouldRestamp: boolean = mutateOptions?.restamp ?? true,
          shouldPushLive: boolean = mutateOptions?.pushLive ?? true,
          isSessionHeld: boolean = sessionHeldRef.current,
          entry: EditorModelEntry | null = await ensureModel(name);
        if (!entry) return false;
        let undoSnapshot: string = shouldPushUndo ? entry.model.serialize() : "";
        // ensureModel 已返回条目，名称存在。
        return mutator!(entry.model, entry)
          ? ((entry.previewBaseline = undefined),
            (entry.stampGen = (entry.stampGen ?? -1) + 1),
            shouldPushUndo &&
              (entry.undo.push(undoSnapshot),
              trimUndoHistory(
                entry,
                entry.undo.length - ModelModelStateConstant,
              ),
              (entry.redo = []),
              optionsRef.current.onBeforeMutate?.(
                name,
                entry,
                undoSnapshot,
                isStructural,
              )),
            shouldRestamp && entry.model.restamp(),
// 保持原实现：上面的检查/调用约定保证非空，缺失时与原来一样抛错。
            shouldPushLive && pushLive(name!),
            shouldRestamp && shouldPushLive
              ? (entry.liveStampsStale = false)
              : isStructural && (entry.liveStampsStale = true),
            (entry.dirty = true),
            isSessionHeld
              ? (markDirty(name), "applied-dirty")
// 保持原实现：上面的检查/调用约定保证非空，缺失时与原来一样抛错。
              : (await writeNow(name!)) === "failed"
                ? "applied-failed"
                : "applied")
          : "refused";
      },
      [ensureModel, pushLive, writeNow, markDirty],
    ),
    syncEntry: (name: string, entry: EditorModelEntry, syncOptions?: UseDcModelSyncOptions) => Promise<void> = (0, reactOutlineAnnotations.useCallback)(
      async (
        name: string,
        entry: EditorModelEntry,
        syncOptions?: UseDcModelSyncOptions,
      ): Promise<void> => {
        if (isRecentlyEditedFile(entry.path)) {
          await refreshFromDisk(name);
          consumeRecentFileEdit(entry.path);
          if (
            !(
              entry.dirty ||
              entry.pendingScript !== undefined ||
              entry.pendingProps !== undefined
            )
          )
            return;
          let pendingTimer = editTimersRef.current.get(name);
          pendingTimer && clearTimeout(pendingTimer);
          editTimersRef.current.delete(name);
          writeResolversRef.current.get(name)?.();
          writeResolversRef.current.delete(name);
          editCountsRef.current.delete(name);
          entry.dirty = false;
          entry.pendingScript = undefined;
          entry.pendingScriptBase = undefined;
          entry.pendingProps = undefined;
          entry.pendingPropsBase = undefined;
          resetUndoHistory(entry);
          try {
            entry.src = (
              await readFile(`${projectPath}/${entry.path}`)
            ).content;
          } catch {
            releaseEntry(name);
          }
          return;
        }
        if (
          ownWriteCountsRef.current.has(entry.path) &&
          !recentContentsRef.current.get(name)?.size
        ) {
          deferredEchoPathsRef.current.add(entry.path);
          return;
        }
        let scheduleRetry = () => {
          !syncOptions?.noRetry &&
            !retryPathsRef.current.has(entry.path) &&
            (retryPathsRef.current.add(entry.path),
            setTimeout(() => {
              retryPathsRef.current.delete(entry.path);
              reloadFromDiskRef.current(entry.path, {
                noRetry: true,
              });
            }, 2e3));
        };
        try {
          let writesBefore: number = landedWritesRef.current.get(name) ?? 0,
            { content: diskSource, version: diskVersion }: VersionedFileContent = await readFile(
              `${projectPath}/${entry.path}`,
            );
          if (
            (ownWriteCountsRef.current.has(entry.path) &&
              !recentContentsRef.current.get(name)?.has(diskSource)) ||
            writeQueueRef.current.has(name)
          ) {
            deferredEchoPathsRef.current.add(entry.path);
            return;
          }
          if (
            diskVersion !== undefined &&
            entry.adoptedVersion !== undefined &&
            diskVersion <= entry.adoptedVersion
          ) {
            recentContentsRef.current.get(name)?.delete(diskSource);
            return;
          }
          if (
            entry.dirty ||
            entry.pendingScript !== undefined ||
            entry.pendingProps !== undefined
          ) {
            let isOwnWrite =
              recentContentsRef.current.get(name)?.has(diskSource) === true;
            isOwnWrite &&
              (landedWritesRef.current.get(name) ?? 0) === writesBefore &&
              (recentContentsRef.current.get(name)?.delete(diskSource),
              mirroredSourceRef.current.set(name, diskSource));
            if (
              optionsRef.current.liveStore &&
              !editCountsRef.current.has(name) &&
              !isOwnWrite &&
              diskSource !== mirroredSourceRef.current.get(name)
            ) {
              await refreshFromDisk(name);
              entry.src === diskSource ||
                (diskVersion !== undefined &&
                  entry.adoptedVersion !== undefined &&
                  entry.adoptedVersion >= diskVersion) ||
                !(
                  entry.dirty ||
                  entry.pendingScript !== undefined ||
                  entry.pendingProps !== undefined
                ) ||
                (diskSource !== entry.src && (entry.src = diskSource),
                scheduleRetry());
              return;
            }
            diskSource !== entry.src && (entry.src = diskSource);
            isOwnWrite && clearSavedPendingProps(entry);
            diskVersion !== undefined &&
              adoptModelVersion(entry, diskVersion);
            return;
          }
          if (diskSource === entry.src) {
            recentContentsRef.current.get(name)?.delete(diskSource);
            diskVersion !== undefined &&
              (adoptModelVersion(entry, diskVersion),
              (entry.baseVersion === undefined ||
                diskVersion > entry.baseVersion) &&
                (entry.baseVersion = diskVersion));
            return;
          }
          let diskDocument: ParsedDcDocument | null = parseDcHtmlDocument(diskSource);
          if (!diskDocument) {
            warnUnreadableDcDocument(
              projectPath + "/" + entry.path,
              diskSource,
              "the editor keeps showing the version it last read",
            );
            return;
          }
          recentContentsRef.current.get(name)?.delete(diskSource);
          let templateChanged = !sameDcTemplate(
            diskSource,
            entry.src,
          );
          entry.src = diskSource;
          if (templateChanged) {
            let rebaseHandled = consumeRecentFileEdit(
              entry.path,
            );
            isHistoryRebaseEnabled() && !rebaseHandled
              ? reportHistoryRebase(
                  name,
                  rebaseModelHistory(
                    entry,
                    entry.model.serialize(),
                    diskDocument.template,
                  ),
                )
              : resetUndoHistory(entry);
          }
          let hadPreviewBaseline = entry.previewBaseline !== undefined;
          entry.previewBaseline = undefined;
          if (diskDocument.template !== entry.model.serialize()) {
            let previousModel: DcEditorModelInstance | null = hadPreviewBaseline ? null : entry.model;
            entry.model = entry.model.rebuild(diskDocument.template);
            entry.stampGen = (entry.stampGen ?? -1) + 1;
            entry.liveStampsStale = true;
            entry.originalTemplate = entry.model.serialize();
            optionsRef.current.onExternalReparse?.(name, previousModel);
          }
          diskVersion !== undefined &&
            (adoptModelVersion(entry, diskVersion),
            (entry.baseVersion === undefined ||
              diskVersion > entry.baseVersion) &&
              (entry.baseVersion = diskVersion),
            optionsRef.current.onAdopted?.(entry.path, diskVersion, diskSource));
        } catch {
          scheduleRetry();
        }
      },
      [projectPath, readFile, refreshFromDisk],
    ),
    syncByPath: (path?: string, syncOptions?: UseDcModelSyncOptions) => Promise<void> = (0, reactOutlineAnnotations.useCallback)(
      async (path?: string, syncOptions?: UseDcModelSyncOptions): Promise<void> => {
        // 调用方总会传入路径。
        let normalizedPath = normalizeProjectFilePath(path!);
        // entries 的键来自调用方传入的名称。
        for (let [name, entry] of entriesRef.current)
          entry.path === normalizedPath &&
// 保持原实现：上面的检查/调用约定保证非空，缺失时与原来一样抛错。
            (await syncEntry(name!, entry, syncOptions));
      },
      [syncEntry],
    );
  reloadFromDiskRef.current = (path?: string, syncOptions?: UseDcModelSyncOptions): Promise<void> =>
    !enabledRef.current || nonDcFileRef.current
      ? Promise.resolve()
      : syncByPath(path, syncOptions);
  let noteOwnWrite: (name?: string, content?: string) => () => void = (0, reactOutlineAnnotations.useCallback)(
      (name?: string, content?: string) => {
        let contents: Set<string> = recentContentsRef.current.get(name) ?? new Set();
        // 调用方总会传入内容。
        contents.add(content!);
// 保持原实现：上面的检查/调用约定保证非空，缺失时与原来一样抛错。
        contents.size > 4 && contents.delete(contents.values().next().value!);
        recentContentsRef.current.set(name, contents);
        // 调用方总会传入内容。
        return () => {
// 保持原实现：上面的检查/调用约定保证非空，缺失时与原来一样抛错。
          contents.delete(content!);
        };
      },
      [],
    ),
    adoptExternal: (name: string) => Promise<void> = (0, reactOutlineAnnotations.useCallback)(
      async (name: string): Promise<void> => {
        !isEnabled || nonDcFileRef.current || (await syncByPath(name));
      },
      [syncByPath, isEnabled],
    ),
    entryCheck: (name: string) => Promise<EntryCheckResult> = (0, reactOutlineAnnotations.useCallback)(
      async (name: string): Promise<EntryCheckResult> => {
        if (nonDcFileRef.current)
          return {
            outcome: "non-dc",
          };
        let entry = entriesRef.current.get(name),
          loadedEntry = await ensureModel(name);
        if (!loadedEntry)
          return {
            outcome: "read-failed",
          };
        if (!entry)
          return {
            outcome: "cold",
          };
        let entryHadEdits: boolean =
          entry.dirty ||
          entry.pendingScript !== undefined ||
          entry.pendingProps !== undefined;
        if (ownWriteCountsRef.current.has(loadedEntry.path) || writeQueueRef.current.has(name))
          return {
            outcome: "self-write",
          };
        try {
          let { content: diskSource, version: diskVersion }: VersionedFileContent = await readFile(
            `${projectPath}/${loadedEntry.path}`,
          );
          if (
            ownWriteCountsRef.current.has(loadedEntry.path) ||
            writeQueueRef.current.has(name)
          )
            return {
              outcome: "self-write",
            };
          if (entriesRef.current.get(name) !== loadedEntry)
            return {
              outcome: "read-failed",
            };
          let loadedHasEdits: boolean =
            loadedEntry.dirty ||
            loadedEntry.pendingScript !== undefined ||
            loadedEntry.pendingProps !== undefined;
          if (diskSource === loadedEntry.src) {
            diskVersion !== undefined &&
              (adoptModelVersion(loadedEntry, diskVersion),
              !loadedHasEdits &&
                (loadedEntry.baseVersion === undefined ||
                  diskVersion > loadedEntry.baseVersion) &&
                (loadedEntry.baseVersion = diskVersion));
            if (!loadedHasEdits)
              return {
                outcome: "fresh",
              };
            if (diskSource === mirroredSourceRef.current.get(name))
              return {
                outcome: "fresh",
              };
            let matchedDocument: ParsedDcDocument | null = parseDcHtmlDocument(diskSource);
            return matchedDocument
              ? rebuildModelTemplate(
                  loadedEntry.model,
                  matchedDocument.template,
                ) !==
                  rebuildModelTemplate(
                    loadedEntry.model,
                    loadedEntry.originalTemplate,
                  ) ||
                (loadedEntry.pendingScript !== undefined &&
                  matchedDocument.js !== loadedEntry.pendingScriptBase) ||
                (loadedEntry.pendingProps !== undefined &&
                  getDcPropsJson(diskSource) !==
                    loadedEntry.pendingPropsBase)
                ? {
                    outcome: entryHadEdits ? "conflict" : "race-conflict",
                  }
                : {
                    outcome: "fresh",
                  }
              : {
                  outcome: "unparseable",
                };
          }
          if (
            diskVersion !== undefined &&
            loadedEntry.adoptedVersion !== undefined &&
            diskVersion <= loadedEntry.adoptedVersion
          )
            return {
              outcome: "fresh",
            };
          let diskDocument: ParsedDcDocument | null = parseDcHtmlDocument(diskSource);
          if (!diskDocument)
            return {
              outcome: "unparseable",
            };
          if (!loadedHasEdits) {
            await refreshFromDisk(name);
            let isCaughtUp =
              loadedEntry.src === diskSource ||
              (diskVersion !== undefined &&
                loadedEntry.adoptedVersion !== undefined &&
                loadedEntry.adoptedVersion >= diskVersion);
            isCaughtUp && resetUndoHistory(loadedEntry);
            return {
              outcome: isCaughtUp ? "rebuilt" : "read-failed",
            };
          }
          return diskSource === mirroredSourceRef.current.get(name)
            ? (diskVersion !== undefined &&
                adoptModelVersion(loadedEntry, diskVersion),
              {
                outcome: "fresh",
              })
            : rebuildModelTemplate(
                  loadedEntry.model,
                  diskDocument.template,
                ) ===
                  rebuildModelTemplate(
                    loadedEntry.model,
                    loadedEntry.originalTemplate,
                  ) &&
                (loadedEntry.pendingScript === undefined ||
                  diskDocument.js === loadedEntry.pendingScriptBase) &&
                (loadedEntry.pendingProps === undefined ||
                  getDcPropsJson(diskSource) ===
                    loadedEntry.pendingPropsBase)
              ? ((loadedEntry.src = diskSource),
                diskVersion !== undefined &&
                  adoptModelVersion(loadedEntry, diskVersion),
                {
                  outcome: "src-advanced",
                })
              : (diskSource !== loadedEntry.src && (loadedEntry.src = diskSource),
                diskVersion !== undefined &&
                  adoptModelVersion(loadedEntry, diskVersion),
                {
                  outcome: entryHadEdits ? "conflict" : "race-conflict",
                });
        } catch {
          return {
            outcome: "read-failed",
          };
        }
      },
      [ensureModel, projectPath, readFile, refreshFromDisk],
    );
  (0, reactOutlineAnnotations.useEffect)(
    () => (
      (isMountedRef.current = true),
      () => {
        isMountedRef.current = false;
        let rootKey: string = artboardComponentName(filePath),
          rootEntry: EditorModelEntry | undefined = nonDcFileRef.current
            ? undefined
            : entriesRef.current.get(rootKey);
        flushAllRef.current();
        let historyKeeper: ModelHistoryKeeper | undefined = optionsRef.current.historyKeeper;
        historyKeeper &&
          !(
            rootEntry &&
            historyKeeper.keep(
              filePath,
              rootEntry,
              writeQueueRef.current.get(rootKey) ?? Promise.resolve(),
              optionsRef.current.historyEpoch,
            )
          ) &&
          historyKeeper.decline(filePath);
        for (let [key, keptEntry] of entriesRef.current)
          undoFloorsRef.current.set(
            key,
            (keptEntry.undoFloor ?? 0) +
              keptEntry.undo.length +
              keptEntry.redo.length,
          );
        entriesRef.current = new Map();
        editCountsRef.current.clear();
        mirroredSourceRef.current.clear();
        landedWritesRef.current.clear();
        recentContentsRef.current.clear();
      }
    ),
    [projectPath, filePath],
  );
  let adoptingCountRef: { current: number } = (0, reactOutlineAnnotations.useRef)(0),
    isAdopting: () => boolean = (0, reactOutlineAnnotations.useCallback)(
      () => adoptingCountRef.current > 0,
      [],
    );
  npm_useEventListener_bc(
    "files-changed",
    (event: CustomEvent<FilesChangedDetail>) => {
      if (!isEnabled || nonDcFile || event.detail.projectPath !== projectPath) return;
      let paths: string[] = event.detail.paths,
        normalizedPaths: string[] = paths.map(normalizeProjectFilePath);
      adoptingCountRef.current++;
      (async (): Promise<void> => {
        try {
          // entries 的键来自调用方传入的名称。
          for (let [name, entry] of entriesRef.current)
            (!normalizedPaths.includes(entry.path) && !paths.includes("*")) ||
// 保持原实现：上面的检查/调用约定保证非空，缺失时与原来一样抛错。
              (await syncEntry(name!, entry));
        } finally {
          adoptingCountRef.current--;
        }
      })();
    },
  );
  let eachEntry: (visit?: (name: string, entry: EditorModelEntry) => void) => void = (0, reactOutlineAnnotations.useCallback)(
      (visit?: (name: string, entry: EditorModelEntry) => void) => {
        for (let [name, entry] of entriesRef.current)
          // entries 的键与访问函数都由调用方提供。
          visit!(name!, entry);
      },
      [],
    ),
    dropModel: (name: string) => void = releaseEntry;
  return (0, reactOutlineAnnotations.useMemo)(
    (): DcModelRuntime => ({
      rootName: isEnabled ? rootName : "",
      sessionHeld: sessionHeld,
      nonDcFile: nonDcFile,
      ensureModel: ensureModel,
      state: getEntry,
      each: eachEntry,
      dropModel: dropModel,
      pushLive: pushLive,
      markDirty: markDirty,
      writeNow: writeNow,
      refreshFromDisk: refreshFromDisk,
      adoptExternal: adoptExternal,
      adopting: isAdopting,
      noteOwnWrite: noteOwnWrite,
      entryCheck: entryCheck,
      flushAll: flushAll,
      anyDirty: anyDirty,
      anyWriteInFlight: anyWriteInFlight,
      commitInFlight: commitInFlight,
      mutate: mutate,
      pushUndoSnapshot: pushUndoSnapshot,
    }),
    [
      isEnabled,
      rootName,
      sessionHeld,
      nonDcFile,
      ensureModel,
      getEntry,
      eachEntry,
      dropModel,
      pushLive,
      markDirty,
      writeNow,
      refreshFromDisk,
      adoptExternal,
      isAdopting,
      noteOwnWrite,
      entryCheck,
      flushAll,
      anyDirty,
      anyWriteInFlight,
      commitInFlight,
      mutate,
      pushUndoSnapshot,
    ],
  );
}
export {
  useDcModel,
};
