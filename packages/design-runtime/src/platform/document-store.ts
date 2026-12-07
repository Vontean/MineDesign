import { uiMessage } from '@minedesign/contracts/ui-messages';
import type { DataRecord } from "../contracts/storage";
/** Restored application module; prepare first, initialize in original order. */
import { applyCommentOperations, filterEffectiveCommentOperations, maxDocumentComments, parseCommentOperations, parseDocumentComments } from "./comments";
import { createDatabaseDocumentStore, normalizeDocumentTitle, normalizeNewDocumentTitle, type DatabaseDocumentRuntime, type DatabaseDocumentSnapshot, type DocumentComment, type DocumentCommentDraft, type DocumentCommentSyncState, type DocumentRestoreAction, type DocumentSaveState, type DocumentStashState, type DocumentState, type DocumentStore } from "./database-document-store";
import { getDatabaseRuntimeSnapshot } from "./database-runtime";
import { compileArtifactDocument, maxCompiledDocumentBytes, readCompiledPageParts, readEmbeddedDocument, safeInlineJson } from "./document-compilation";
import { createDocumentStash, createReadOnlyStash, hashDocumentState, parseDocumentStash, readOnlyDocumentMessage } from "./document-stash";
import { recordEdit } from "./edit-count";
import { getAssetsCapability } from "./image-upload";
import { canRequestPublishCapability, getPublishCapability, hasCachedPublishCapability, normalizePublishError, publishAuthorizationErrorCodes, requirePublishCapability } from "./publish";
import { awaitCurrentUserCanEdit } from "./user-capabilities";

/** 本地暂存端口：读、写、清空序列化后的草稿。 */
export interface DocumentStashPort {
  read(): string | null;
  write(serialized: string): boolean;
  clear(): void;
}

/** 只读标记端口：读出与写入只读原因。 */
export interface ReadOnlyFlagPort {
  read(): string | null;
  write(message: string): void;
}

/** 发布函数的保存前状态：新文档与基准文档的序列化结果。 */
export interface DocumentPublishOptions {
  published?: unknown;
  base?: unknown;
}

/** 发布结果：文档被改写后页面是否需要重新载入。 */
export interface DocumentPublishResult {
  reloads?: boolean;
}

/** 归一化后的发布错误：编号、说明与可选的用户提示。 */
export interface PublishFailure {
  code: string;
  message: string;
  say?: string;
}

/** 一条待发布的批注操作。 */
export type PendingCommentOperation =
  | { op: "add"; comment: DocumentComment }
  | { op: "remove"; id: string };

/** 本地暂存里解析出的内容：暂存时间、文档状态、批注操作与嵌入内容校验值。 */
export interface ParsedDocumentStash {
  at: number;
  state: DataRecord;
  ops?: unknown;
  expectEmbed?: string;
}

/** 待恢复的暂存内容：暂存时间与解析后的状态。 */
interface StashedDocument {
  at: number;
  state: DocumentState;
}

/** 只带标题与内容的文档状态，用于暂存恢复的中间值。 */
type DocumentHead = Pick<DocumentState, "title" | "content">;

/** 远端内容合并的结果：新的基准与当前内容，可标记仍有未保存改动。 */
interface DocumentReconciliation {
  base: unknown;
  current: unknown;
  dirty?: boolean;
}

/** 数据库运行时快照：运行时与初始文档。 */
interface DatabaseSnapshot {
  runtime: DatabaseDocumentRuntime;
  snapshot: DatabaseDocumentSnapshot;
}

/** 文档存储的入口参数；只有实时文档与产物文档共用的部分在类型里列出。 */
export interface DocumentStoreOptions {
  parseContent(raw: unknown): unknown;
  serializeContent?(content: unknown, title: string): unknown;
  contentHold?(content: unknown): string | undefined;
  initialContent: unknown;
  defaultTitle?: string;
  publish?: (html: string, publishOptions?: DocumentPublishOptions) => Promise<DocumentPublishResult>;
  publishWrapsFrame?: boolean;
  publishesPage?: boolean;
  canPublish?: () => boolean;
  embeddedState?: DataRecord;
  pageParts?: Record<string, unknown>;
  stash?: DocumentStashPort;
  roFlag?: ReadOnlyFlagPort;
}

/** 文档存储的对外接口；文件型作品额外支持远端内容合并。 */
export interface DocumentStoreHandle extends DocumentStore {
  /** 文件型作品才有的远端内容合并；数据库文档由观察回调直接更新。 */
  adoptRemote?(reconcileContent: (base: unknown, current: unknown) => DocumentReconciliation): void;
}

function normalizeDocumentSnapshot(
  rawSnapshot: DataRecord | undefined,
  snapshotOptions: DocumentStoreOptions,
): DocumentState {
  let snapshot: DataRecord =
      typeof rawSnapshot == "object" && rawSnapshot !== null ? rawSnapshot : {},
    content: unknown;
  try {
    content = snapshotOptions.parseContent(snapshot.content);
  } catch {
    content = snapshotOptions.initialContent;
  }
  return {
    title:
      normalizeDocumentTitle(snapshot.title) ??
      snapshotOptions.defaultTitle ??
      "Appifact",
    content: content,
    comments: parseDocumentComments(snapshot.comments),
  };
}
function createDocumentStore(storeOptions: DocumentStoreOptions): DocumentStoreHandle {
  let databaseSnapshot: DatabaseSnapshot | undefined = getDatabaseRuntimeSnapshot();
  if (
    databaseSnapshot !== undefined &&
    storeOptions.publish === undefined &&
    storeOptions.canPublish === undefined &&
    storeOptions.embeddedState === undefined &&
    storeOptions.pageParts === undefined
  )
    return createDatabaseDocumentStore({
      runtime: databaseSnapshot.runtime,
      snapshot: databaseSnapshot.snapshot,
      parseContent: storeOptions.parseContent,
      ...(storeOptions.serializeContent !== undefined
        ? {
            serializeContent: storeOptions.serializeContent,
          }
        : {}),
      ...(storeOptions.contentHold !== undefined
        ? {
            contentHold: storeOptions.contentHold,
          }
        : {}),
      initialContent: storeOptions.initialContent,
      ...(storeOptions.defaultTitle !== undefined
        ? {
            defaultTitle: storeOptions.defaultTitle,
          }
        : {}),
    });
  let pageParts: Record<string, unknown> =
      storeOptions.pageParts ??
      readCompiledPageParts((globalThis).document),
    embeddedState: DataRecord | undefined =
      storeOptions.embeddedState !== undefined
        ? storeOptions.embeddedState
        : readEmbeddedDocument((globalThis).document),
    documentStash: DocumentStashPort = storeOptions.stash ?? createDocumentStash(),
    readOnlyStash: ReadOnlyFlagPort = storeOptions.roFlag ?? createReadOnlyStash(),
    canPublish: boolean =
      storeOptions.canPublish ?? canRequestPublishCapability(),
    baseState: DocumentState = normalizeDocumentSnapshot(embeddedState, storeOptions),
    embeddedStateHash: string = hashDocumentState(
      safeInlineJson(serializeState(baseState)),
    ),
    currentState: DocumentState = baseState,
    pendingCommentOperations: PendingCommentOperation[] = [],
    isDirty = false,
    restoreCount = 0,
    isSaving = false,
    saveErrorMessage: string | undefined,
    saveErrorCode: string | undefined,
    didSaveForReload = false,
    isReloading = false,
    contentHold: string | undefined = storeOptions.contentHold?.(embeddedState?.content),
    isReadOnly = contentHold !== undefined || !canPublish,
    didBootReadOnly = false,
    readOnlyMessage: string | undefined =
      contentHold ??
      (canPublish
        ? undefined
        : // MineDesign: the host global is designHost.
          "This view\u2019s runtime does not offer self-publish (window.designHost.self is absent) \u2014 content can be viewed but not saved from here.");
  if (!isReadOnly) {
    let stashedReadOnlyMessage: string | null = readOnlyStash.read();
    stashedReadOnlyMessage !== null &&
      stashedReadOnlyMessage.length > 0 &&
      ((isReadOnly = true), (readOnlyMessage = stashedReadOnlyMessage));
  }
  let isPublishingComments = false,
    commentErrorMessage: string | undefined,
    unusedFlag = false,
    documentListeners = new Set<(change?: { remote: boolean }) => void>(),
    saveListeners = new Set<(state: DocumentSaveState) => void>();
  function readSaveState(): DocumentSaveState {
    if (isReadOnly)
      return didBootReadOnly
        ? {
            status: "readonly",
            message: readOnlyMessage,
            atBoot: true,
          }
        : {
            status: "readonly",
            message: readOnlyMessage,
          };
    let saveState: DocumentSaveState = isSaving
      ? {
          status: "saving",
        }
      : saveErrorMessage !== undefined
        ? {
            status: "error",
            message: saveErrorMessage,
            ...(saveErrorCode !== undefined
              ? {
                  code: saveErrorCode,
                }
              : {}),
          }
        : {
            status: isDirty ? "dirty" : didSaveForReload ? "saved" : "ready",
          };
    return isReloading
      ? {
          ...saveState,
          reloading: true,
        }
      : saveState;
  }
  function readCommentSync(): DocumentCommentSyncState {
    let length: number = filterEffectiveCommentOperations(
      baseState.comments,
      pendingCommentOperations,
    ).length;
    return isReadOnly && length > 0
      ? {
          status: "blocked",
          pending: length,
          message: readOnlyMessage,
        }
      : commentErrorMessage !== undefined
        ? {
            status: "error",
            pending: length,
            message: commentErrorMessage,
          }
        : isPublishingComments || length > 0
          ? {
              status: "publishing",
              pending: length,
            }
          : {
              status: "idle",
              pending: 0,
            };
  }
  let shouldNotifyNewListener = false;
  function notifyNewListeners() {
    shouldNotifyNewListener && ((shouldNotifyNewListener = false), queueMicrotask((): void => notifyDocumentChanged()));
  }
  function notifyDocumentChanged(change?: { remote: boolean; } | undefined) {
    documentListeners.size === 0 && (shouldNotifyNewListener = true);
    for (let listener of documentListeners) listener(change);
    notifySaveStateChanged();
  }
  function notifySaveStateChanged() {
    saveListeners.size === 0 && (shouldNotifyNewListener = true);
    let saveState: DocumentSaveState = readSaveState();
    for (let listener of saveListeners) listener(saveState);
  }
  let didWriteStash = true,
    stashOffer: StashedDocument | undefined,
    expectedEmbeddedHash: string | undefined;
  function writeStash(): boolean {
    let commentOperations: PendingCommentOperation[] = pendingCommentOperations,
      stateToStash: DocumentState = stashOffer ? stashOffer.state : currentState;
    didWriteStash = documentStash.write(
      JSON.stringify({
        v: 2,
        at: stashOffer ? stashOffer.at : Date.now(),
        state: stateToStash,
        ...(commentOperations.length > 0
          ? {
              ops: commentOperations,
            }
          : {}),
        ...(expectedEmbeddedHash !== undefined && !stashOffer
          ? {
              expectEmbed: expectedEmbeddedHash,
            }
          : {}),
      }),
    );
    return didWriteStash;
  }
  {
    let stashedDocument: ParsedDocumentStash | undefined = parseDocumentStash(documentStash.read());
    if (stashedDocument) {
      let stashedState: DocumentState = normalizeDocumentSnapshot(
          stashedDocument.state,
          storeOptions,
        ),
        serializeStashedContent: (documentState: DocumentState) => unknown = (documentState: DocumentState): unknown =>
          storeOptions.serializeContent !== undefined
            ? storeOptions.serializeContent(documentState.content, documentState.title)
            : documentState.content,
        effectiveCommentOperations: PendingCommentOperation[] = filterEffectiveCommentOperations(
          baseState.comments,
          parseCommentOperations(stashedDocument.ops),
        );
      if (effectiveCommentOperations.length === 0 && stashedDocument.ops === undefined) {
        let existingCommentIds = new Set<string>(
          baseState.comments.map((comment): string => comment.id),
        );
        effectiveCommentOperations = stashedState.comments
          .filter((comment) => !existingCommentIds.has(comment.id))
          .map(
            (comment): PendingCommentOperation => ({
              op: "add",
              comment: comment,
            }),
          );
      }
      let matchesEmbeddedState =
        JSON.stringify({
          t: stashedState.title,
          c: serializeStashedContent(stashedState),
        }) ===
        JSON.stringify({
          t: baseState.title,
          c: serializeStashedContent(baseState),
        });
      pendingCommentOperations = effectiveCommentOperations;
      pendingCommentOperations.length > 0 &&
        (currentState = {
          ...currentState,
          comments: applyCommentOperations(
            baseState.comments,
            pendingCommentOperations,
          ),
        });
      matchesEmbeddedState
        ? pendingCommentOperations.length === 0
          ? documentStash.clear()
          : writeStash()
        : stashedDocument.expectEmbed === embeddedStateHash
          ? ((currentState = {
              title: stashedState.title,
              content: stashedState.content,
              comments: applyCommentOperations(
                baseState.comments,
                pendingCommentOperations,
              ),
            }),
            (isDirty = true),
            writeStash())
          : (stashOffer = {
              at: stashedDocument.at,
              state: stashedState,
            });
    }
  }
  function setPublishReadOnly(publishError: PublishFailure) {
    isReadOnly = true;
    readOnlyMessage =
      publishError.code === "not_writer"
        ? readOnlyDocumentMessage
        : publishError.code === "consent_required"
          ? "Saving needs the self-publish permission this view declined (or has not answered). Reload and accept the prompt to edit."
          : "This view cannot save: " +
            publishError.message +
            " (" +
            publishError.code +
            ")";
    (publishError.code === "not_writer" ||
      publishError.code === "not_declared" ||
      publishError.code === "capability_disabled" ||
      publishError.code === "capability_removed") &&
      readOnlyStash.write(readOnlyMessage);
  }
  function applyLocalEdit(nextState: DocumentState, isAutomatic = false) {
    currentState = nextState;
    isDirty = true;
    didSaveForReload = false;
    saveErrorMessage = undefined;
    saveErrorCode = undefined;
    isAutomatic || ((stashOffer = undefined), recordEdit());
    writeStash();
    notifyDocumentChanged();
  }
  function refreshLocalComments() {
    currentState = {
      ...currentState,
      comments: applyCommentOperations(baseState.comments, pendingCommentOperations),
    };
    writeStash();
    notifyDocumentChanged();
  }
  function serializeState(documentState: DocumentState): DocumentState {
    return storeOptions.serializeContent !== undefined
      ? {
          ...documentState,
          content: storeOptions.serializeContent(documentState.content, documentState.title),
        }
      : documentState;
  }
  function compilePage(documentState: DocumentState): string {
    return compileArtifactDocument(
      {
        ...pageParts,
        title: documentState.title,
      },
      safeInlineJson(serializeState(documentState)),
    );
  }
  async function publishPage(
    html: string,
    publishOptions?: DocumentPublishOptions,
  ): Promise<DocumentPublishResult> {
    return (storeOptions.publish ?? requirePublishCapability())(
      html,
      publishOptions,
    );
  }
  let publishQueue: Promise<unknown> = Promise.resolve();
  function enqueuePublish(operation: () => Promise<unknown>): Promise<unknown> {
    let queuedPublish: Promise<unknown> = publishQueue.then(operation, operation);
    publishQueue = queuedPublish.then(
      () => {},
      () => {},
    );
    return queuedPublish;
  }
  function publishComments(): void {
    if (
      isReadOnly ||
      isPublishingComments ||
      filterEffectiveCommentOperations(baseState.comments, pendingCommentOperations)
        .length === 0
    )
      return;
    isPublishingComments = true;
    commentErrorMessage = undefined;
    notifyDocumentChanged();
    let didPublishConflict = false;
    enqueuePublish(async (): Promise<void> => {
      try {
        let commentOperations: PendingCommentOperation[] = filterEffectiveCommentOperations(
          baseState.comments,
          pendingCommentOperations,
        );
        if (commentOperations.length === 0) return;
        let state: DocumentState = {
          title: baseState.title,
          content: baseState.content,
          comments: applyCommentOperations(
            baseState.comments,
            commentOperations,
          ),
        };
        if (
          JSON.stringify(state.comments) === JSON.stringify(baseState.comments)
        ) {
          let appliedOperations = new Set<PendingCommentOperation>(commentOperations);
          pendingCommentOperations = pendingCommentOperations.filter(
            (operation) => !appliedOperations.has(operation),
          );
          currentState = {
            ...currentState,
            comments: applyCommentOperations(
              baseState.comments,
              pendingCommentOperations,
            ),
          };
          writeStash();
          return;
        }
        let compiledPage: string = compilePage(state);
        if (
          new TextEncoder().encode(compiledPage).length >
          maxCompiledDocumentBytes
        ) {
          commentErrorMessage =
            "The document is over the 16 MiB limit \u2014 the comment is kept locally but cannot publish until content shrinks.";
          return;
        }
        expectedEmbeddedHash = hashDocumentState(
          safeInlineJson(
            serializeState(
              normalizeDocumentSnapshot(
                JSON.parse(JSON.stringify(state)),
                storeOptions,
              ),
            ),
          ),
        );
        writeStash();
        if (isDirty && !didWriteStash) {
          expectedEmbeddedHash = undefined;
          commentErrorMessage =
            "Comment held: you have unsaved edits that could NOT be kept locally (this document is too large to stash), and posting the comment reloads the page. Save your edits first, then retry.";
          return;
        }
        try {
          await publishPage(compiledPage);
        } catch (firstPublishError) {
          if (
            normalizePublishError(firstPublishError).code !==
            "upstream_error"
          )
            throw firstPublishError;
          await new Promise(
            (resolve) =>
              setTimeout(resolve, 400 + Math.random() * 1200),
          );
          await publishPage(compiledPage);
        }
        baseState = state;
        pendingCommentOperations = filterEffectiveCommentOperations(
          baseState.comments,
          pendingCommentOperations,
        );
        currentState = {
          ...currentState,
          comments: applyCommentOperations(
            baseState.comments,
            pendingCommentOperations,
          ),
        };
        writeStash();
      } catch (publishError) {
        expectedEmbeddedHash = undefined;
        let publishFailure: PublishFailure = normalizePublishError(publishError);
        publishFailure.code === "conflict"
          ? (didPublishConflict = true)
          : publishAuthorizationErrorCodes.includes(publishFailure.code)
            ? setPublishReadOnly(publishFailure)
            : publishFailure.code === "rate_limited"
              ? ((commentErrorMessage =
                  "Commenting too frequently \u2014 will retry in a moment."),
                setTimeout(
                  () => {
                    commentErrorMessage = undefined;
                    publishComments();
                  },
                  4e3 + Math.random() * 3e3,
                ))
              : (commentErrorMessage =
                  "Comment not published (" +
                  publishFailure.message +
                  ") \u2014 it is kept here; use retry to try again.");
        writeStash();
      } finally {
        isPublishingComments = false;
        notifyDocumentChanged();
        !didPublishConflict && commentErrorMessage === undefined && !isReadOnly && publishComments();
      }
    });
  }
  async function saveDocument(): Promise<void> {
    if (isReadOnly || isSaving || !isDirty) return;
    isSaving = true;
    saveErrorMessage = undefined;
    saveErrorCode = undefined;
    notifySaveStateChanged();
    let title: string = currentState.title,
      content: unknown = currentState.content;
    await enqueuePublish(async (): Promise<void> => {
      try {
        writeStash();
        let commentOperations: PendingCommentOperation[] = filterEffectiveCommentOperations(
            baseState.comments,
            pendingCommentOperations,
          ),
          state: DocumentState = {
            title: title,
            content: content,
            comments: applyCommentOperations(
              baseState.comments,
              commentOperations,
            ),
          },
          compiledPage: string =
            storeOptions.publishesPage === false && storeOptions.publish !== undefined
              ? ""
              : compilePage(state),
          length = new TextEncoder().encode(compiledPage).length;
        if (length > maxCompiledDocumentBytes) {
          saveErrorMessage =
            "The document is " +
            String(Math.round(length / 1024 / 1024)) +
            " MiB \u2014 over the 16 MiB limit. Remove or shrink images (the usual culprit) and save again.";
          return;
        }
        let publishOptions: DocumentPublishOptions | undefined =
            storeOptions.publish !== undefined
              ? {
                  published: serializeState(state),
                  base: serializeState(baseState),
                }
              : undefined,
          publishResult: DocumentPublishResult;
        try {
          publishResult = await publishPage(compiledPage, publishOptions);
        } catch (firstPublishError) {
          if (
            normalizePublishError(firstPublishError).code !==
            "upstream_error"
          )
            throw firstPublishError;
          await new Promise(
            (resolve) =>
              setTimeout(resolve, 400 + Math.random() * 1200),
          );
          publishResult = await publishPage(compiledPage, publishOptions);
        }
        baseState = state;
        pendingCommentOperations = filterEffectiveCommentOperations(
          baseState.comments,
          pendingCommentOperations,
        );
        currentState = {
          ...currentState,
          comments: applyCommentOperations(
            baseState.comments,
            pendingCommentOperations,
          ),
        };
        publishResult?.reloads !== false && (isReloading = true);
        currentState.title === title && currentState.content === content
          ? ((isDirty = false),
            (didSaveForReload = publishResult?.reloads !== false),
            pendingCommentOperations.length === 0 && (commentErrorMessage = undefined),
            didSaveForReload || stashOffer || pendingCommentOperations.length > 0 ? writeStash() : documentStash.clear(),
            didSaveForReload || publishComments())
          : !didWriteStash &&
            publishResult?.reloads !== false &&
            (saveErrorMessage =
              "Saved \u2014 but you kept typing during the save, and those newer changes could NOT be kept locally (this document is too large to stash). Copy anything important now: the page is about to reload to the version without them.");
      } catch (publishError) {
        let publishFailure: PublishFailure = normalizePublishError(publishError);
        saveErrorCode = publishFailure.code;
        publishFailure.code === "conflict"
          ? (saveErrorMessage = didWriteStash
              ? "Someone saved a newer version first \u2014 loading it now. Your changes are kept and will be offered for restore."
              : "Someone saved a newer version first \u2014 loading it now. Your changes could NOT be kept locally (this document is too large to stash), so copy anything important before the reload.")
          : publishAuthorizationErrorCodes.includes(publishFailure.code)
            ? setPublishReadOnly(publishFailure)
            : publishFailure.say !== undefined
              ? (saveErrorMessage = publishFailure.say)
              : publishFailure.code === "rate_limited"
                ? (saveErrorMessage =
                    "Not saved (" +
                    publishFailure.message +
                    "). Your changes are kept; give it a moment, then save again.")
                : publishFailure.code === "invalid_content" ||
                    publishFailure.code === "transform_error"
                  ? (saveErrorMessage =
                      "The store refused the document (" +
                      publishFailure.code +
                      ": " +
                      publishFailure.message +
                      "). This is usually a content problem \u2014 most often a pasted replacement character (U+FFFD, the question-mark-in-a-box glyph), which the platform rejects; find and remove the odd character, then save again. If the content looks clean, this is an appifact bug.")
                  : publishFailure.code === "too_large"
                    ? (saveErrorMessage =
                        "The store refused the document as too large (16 MiB limit). Remove or shrink images and save again.")
                    : (saveErrorMessage =
                        "Saving failed (" +
                        publishFailure.message +
                        "). Your changes are kept \u2014 try again.");
      } finally {
        isSaving = false;
        notifyDocumentChanged();
      }
    });
  }
  let shouldProbePublishCapability =
      storeOptions.canPublish === undefined &&
      (storeOptions.publish === undefined || storeOptions.publishWrapsFrame === true),
    publishCapabilityProbe: Promise<unknown> =
      !isReadOnly && shouldProbePublishCapability && !hasCachedPublishCapability()
        ? getPublishCapability().then(
            (publishCapability: unknown) => {
              publishCapability !== null ||
                isReadOnly ||
                ((isReadOnly = true),
                (didBootReadOnly = !isDirty),
                (readOnlyMessage =
                  "This view can't save: no publish path is available here."),
                notifyDocumentChanged());
            },
          )
        : Promise.resolve();
  !isReadOnly &&
    shouldProbePublishCapability &&
    publishCapabilityProbe
      .then(
        (): Promise<unknown[]> | null =>
          isReadOnly
            ? null
            : Promise.all([
                awaitCurrentUserCanEdit(),
                getAssetsCapability(),
              ]),
      )
      .then((capabilityChecks) => {
        capabilityChecks === null ||
          capabilityChecks[0] !== false ||
          capabilityChecks[1] !== null ||
          isReadOnly ||
          ((isReadOnly = true),
          (didBootReadOnly = !isDirty),
          (readOnlyMessage = readOnlyDocumentMessage),
          notifyDocumentChanged());
      });
  isReadOnly || queueMicrotask((): void => publishComments());
  return {
    saveMode: () => "manual",
    state: (): DocumentState => currentState,
    content: (): unknown => currentState.content,
    title: (): string => currentState.title,
    comments: (): DocumentComment[] => currentState.comments,
    dirty: (): boolean => isDirty,
    readOnly: (): boolean => isReadOnly,
    saveState: readSaveState,
    commentSync: readCommentSync,
    setContent(nextContent: unknown) {
      nextContent !== currentState.content &&
        applyLocalEdit({
          ...currentState,
          content: nextContent,
        });
    },
    updateContent(updateContent: (content: unknown) => unknown, updateOptions?: { auto?: boolean }) {
      let nextContent: unknown = updateContent(currentState.content);
      nextContent !== currentState.content &&
        applyLocalEdit(
          {
            ...currentState,
            content: nextContent,
          },
          updateOptions?.auto === true,
        );
    },
    adoptRemote(reconcileContent: (base: unknown, current: unknown) => DocumentReconciliation) {
      let reconciled: DocumentReconciliation = reconcileContent(baseState.content, currentState.content);
      (reconciled.base === baseState.content &&
        reconciled.current === currentState.content) ||
        ((baseState = {
          ...baseState,
          content: reconciled.base,
        }),
        (currentState = {
          ...currentState,
          content: reconciled.current,
        }),
        isDirty &&
          !reconciled.dirty &&
          currentState.title === baseState.title &&
          ((isDirty = false), !stashOffer && pendingCommentOperations.length === 0 && documentStash.clear()),
        isDirty && writeStash(),
        notifyDocumentChanged({
          remote: true,
        }));
    },
    setTitle(requestedTitle: string) {
      let nextTitle: string = normalizeNewDocumentTitle(requestedTitle);
      nextTitle.length === 0 ||
        nextTitle === currentState.title ||
        applyLocalEdit({
          ...currentState,
          title: nextTitle,
        });
    },
    addComment(commentDraft: DocumentCommentDraft): DocumentComment | undefined {
      if (currentState.comments.length >= maxDocumentComments) return;
      let comment: DocumentComment | undefined = parseDocumentComments([
        {
          ...commentDraft,
          id: crypto.randomUUID().slice(0, 8),
          at: Date.now(),
        },
      ])[0];
      if (comment) {
        pendingCommentOperations = [
          ...pendingCommentOperations,
          {
            op: "add",
            comment: comment,
          },
        ];
        refreshLocalComments();
        publishComments();
        return comment;
      }
    },
    removeComment(commentId: string) {
      (!pendingCommentOperations.some(
        (operation) =>
          operation.op === "add" && operation.comment.id === commentId,
      ) &&
        !baseState.comments.some(
          (comment) => comment.id === commentId,
        )) ||
        ((pendingCommentOperations = [
          ...pendingCommentOperations.filter(
            (operation) =>
              !(operation.op === "add" && operation.comment.id === commentId),
          ),
          {
            op: "remove",
            id: commentId,
          },
        ]),
        refreshLocalComments(),
        publishComments());
    },
    pendingCommentIds(): Set<string> {
      let pendingIds = new Set<string>();
      // 断言：过滤结果就是待发布的批注操作。
      for (let operation of filterEffectiveCommentOperations(
        baseState.comments,
        pendingCommentOperations,
      ) as PendingCommentOperation[])
        operation.op === "add" && pendingIds.add(operation.comment.id);
      return pendingIds;
    },
    retryCommentPublish() {
      commentErrorMessage !== undefined && ((commentErrorMessage = undefined), publishComments());
    },
    documentBytes() {
      return new TextEncoder().encode(compilePage(currentState)).length;
    },
    save: saveDocument,
    stashOffer: (): DocumentStashState | undefined =>
      stashOffer
        ? {
            at: stashOffer.at,
          }
        : undefined,
    restoreStash(): DocumentRestoreAction | undefined {
      if (!stashOffer) return;
      let recoveredStash: StashedDocument = stashOffer,
        state: DocumentHead = {
          title: currentState.title,
          content: currentState.content,
        };
      stashOffer = undefined;
      restoreCount += 1;
      applyLocalEdit({
        title: recoveredStash.state.title,
        content: recoveredStash.state.content,
        comments: applyCommentOperations(baseState.comments, pendingCommentOperations),
      });
      return {
        get label() { return uiMessage("canvas.documentStore.restoreUnsavedChanges"); },
        do() {
          stashOffer = undefined;
          applyLocalEdit({
            title: recoveredStash.state.title,
            content: recoveredStash.state.content,
            comments: applyCommentOperations(
              baseState.comments,
              pendingCommentOperations,
            ),
          });
        },
        undo() {
          stashOffer = recoveredStash;
          applyLocalEdit(
            {
              title: state.title,
              content: state.content,
              comments: applyCommentOperations(
                baseState.comments,
                pendingCommentOperations,
              ),
            },
            true,
          );
          recordEdit();
        },
      };
    },
    restoreCount: (): number => restoreCount,
    discardStash() {
      stashOffer &&
        ((stashOffer = undefined),
        pendingCommentOperations.length === 0 ? documentStash.clear() : writeStash(),
        notifyDocumentChanged());
    },
    subscribe(listener: (change?: { remote: boolean }) => void): () => boolean {
      documentListeners.add(listener);
      notifyNewListeners();
      return (): boolean => documentListeners.delete(listener);
    },
    subscribeSave(listener: (state: DocumentSaveState) => void): () => boolean {
      saveListeners.add(listener);
      notifyNewListeners();
      return (): boolean => saveListeners.delete(listener);
    },
  };
}
export {
  createDocumentStore,
  normalizeDocumentSnapshot,
};
