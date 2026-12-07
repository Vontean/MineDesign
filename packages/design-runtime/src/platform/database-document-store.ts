import { uiMessage } from '@minedesign/contracts/ui-messages';
/** Restored application module; prepare first, initialize in original order. */
import { maxDocumentComments, parseDocumentComments, truncateUtf16Safely } from "./comments";
import { recordEdit } from "./edit-count";

/** 一条文档批注：解析器保留 id、文本、时间与可选的作者、元素与图片信息。 */
export interface DocumentComment {
  id: string;
  text: string;
  at: number;
  author?: string;
  userId?: string;
  elementKey?: string;
  elementLabel?: string;
  images?: string[];
}

/** 新批注草稿：解析器补齐 id 与时间，其余字段按需保留。 */
export interface DocumentCommentDraft {
  text: string;
  author?: string;
  userId?: string;
  elementKey?: string;
  elementLabel?: string;
  images?: string[];
}

/** 一篇作品文档的内容：标题、正文与批注。 */
export interface DocumentState {
  title: string;
  content: unknown;
  comments: DocumentComment[];
}

/** 文档保存状态；不同实现只填自己用到的字段。 */
export interface DocumentSaveState {
  status: "readonly" | "loading" | "error" | "cached" | "saving" | "dirty" | "saved" | "ready";
  message?: string;
  atBoot?: boolean;
  code?: string;
  reloading?: boolean;
}

/** 批注的发布状态。 */
export interface DocumentCommentSyncState {
  status: "blocked" | "error" | "publishing" | "idle";
  pending: number;
  message?: string;
}

/** 本地暂存的待恢复内容：暂存时间与状态。 */
export interface DocumentStashState {
  at: number;
}

/** 恢复暂存内容的操作：显示文案、应用与撤销。 */
export interface DocumentRestoreAction {
  readonly label: string;
  do(): void;
  undo(): void;
}

/** 文档存储对外接口：读取、编辑、保存与订阅。 */
export interface DocumentStore {
  saveMode(): "auto" | "manual";
  state(): DocumentState;
  title(): string;
  content(): unknown;
  comments(): DocumentComment[];
  dirty(): boolean;
  readOnly(): boolean;
  saveState(): DocumentSaveState;
  commentSync(): DocumentCommentSyncState;
  pendingCommentIds(): Set<string>;
  retryCommentPublish(): void;
  setContent(content: unknown): void;
  updateContent(update: (content: unknown) => unknown, updateOptions?: { auto?: boolean }): void;
  setTitle(title: string): void;
  addComment(commentDraft: DocumentCommentDraft): DocumentComment | undefined;
  removeComment(commentId: string): void;
  documentBytes(): number;
  save(): Promise<void>;
  stashOffer(): DocumentStashState | undefined;
  restoreStash(): DocumentRestoreAction | undefined;
  discardStash(): void;
  restoreCount(): number;
  subscribe(listener: (change?: { remote: boolean }) => void): () => boolean;
  subscribeSave(listener: (state: DocumentSaveState) => void): () => boolean;
}

/** 数据库保存进度的状态、错误与手动保存入口。 */
export interface DatabaseDocumentSaving {
  status: string;
  lastError?: { message?: string } | undefined;
  pending: number;
  onStatus(listener: (status?: string, saveError?: { message?: string }) => void): void;
  save(): Promise<unknown>;
}

/** 数据库观察到的单个文档字段变化。 */
export interface DatabaseDocumentChange {
  origin?: string;
  key: string;
  value?: unknown;
}

/** 数据库文档端口：观察与写入单个文档字段。 */
export interface DatabaseDocumentRecord {
  observe(key: string, onChanges: (changes: DatabaseDocumentChange[]) => void): void;
  set(key: string, value: unknown): Promise<unknown>;
}

/** 数据库运行时：保存进度与文档端口。 */
export interface DatabaseDocumentRuntime {
  saving: DatabaseDocumentSaving;
  doc: DatabaseDocumentRecord;
}

/** 数据库里的文档快照：原样的标题、正文与批注。 */
export interface DatabaseDocumentSnapshot {
  title?: unknown;
  content?: unknown;
  comments?: unknown;
}

/** 数据库文档存储的入口参数。 */
export interface DatabaseDocumentStoreOptions {
  runtime: DatabaseDocumentRuntime;
  snapshot: DatabaseDocumentSnapshot;
  parseContent(raw: unknown): unknown;
  serializeContent?(content: unknown, title: string): unknown;
  contentHold?(content: unknown): string | undefined;
  initialContent: unknown;
  defaultTitle?: string;
}

const PlatformDatabaseDocumentStoreConstant = 200;
function normalizeDocumentTitle(items?: unknown): string | undefined {
  return typeof items == "string" && items.length > 0
    ? truncateUtf16Safely(
        items,
        PlatformDatabaseDocumentStoreConstant,
      )
    : undefined;
}
function normalizeNewDocumentTitle(title: string): string {
  return truncateUtf16Safely(
    title.trim(),
    PlatformDatabaseDocumentStoreConstant,
  );
}
function createDatabaseDocumentStore(storeOptions: DatabaseDocumentStoreOptions): DocumentStore {
  let databaseRuntime: DatabaseDocumentRuntime = storeOptions.runtime;
  function parseContentWithFallback(rawContent?: unknown): unknown {
    try {
      return storeOptions.parseContent(rawContent);
    } catch {
      return storeOptions.initialContent;
    }
  }
  let defaultTitle: string = storeOptions.defaultTitle ?? "Untitled",
    documentState: DocumentState = {
      title: normalizeDocumentTitle(storeOptions.snapshot.title) ?? defaultTitle,
      content: parseContentWithFallback(storeOptions.snapshot.content),
      comments: parseDocumentComments(storeOptions.snapshot.comments),
    },
    isReadOnly = databaseRuntime.saving.status === "readonly",
    contentHoldReason: string | undefined = storeOptions.contentHold?.(storeOptions.snapshot.content),
    saveErrorMessage: string | undefined =
      databaseRuntime.saving.status === "error"
        ? (databaseRuntime.saving.lastError?.message ??
          "Autosave failed \u2014 retrying.")
        : undefined,
    isSaving = databaseRuntime.saving.status === "saving",
    pendingCommentIds = new Set<string>(),
    documentListeners = new Set<(change?: { remote: boolean }) => void>(),
    saveStateListeners = new Set<(state: DocumentSaveState) => void>();
  function getSaveState(): DocumentSaveState {
    return contentHoldReason !== undefined
      ? {
          status: "readonly",
          message: contentHoldReason,
        }
      : isReadOnly
        ? {
            status: "readonly",
            get message() { return uiMessage("canvas.databaseDocumentStore.thisViewCannotEditTheDocument"); },
          }
        : saveErrorMessage !== undefined
          ? {
              status: "error",
              message: saveErrorMessage,
            }
          : isSaving || databaseRuntime.saving.pending > 0
            ? {
                status: "saving",
              }
            : {
                status: "ready",
              };
  }
  function notifyListeners() {
    for (let listener of [...documentListeners]) listener();
    let saveState: DocumentSaveState = getSaveState();
    for (let listener of [...saveStateListeners]) listener(saveState);
  }
  databaseRuntime.saving.onStatus((status?: string, saveError?: { message?: string }) => {
    isSaving = status === "saving";
    status === "readonly" && (isReadOnly = true);
    status === "error"
      ? (saveErrorMessage = saveError?.message ?? "Autosave failed \u2014 retrying.")
      : (status === "idle" || status === "readonly") && (saveErrorMessage = undefined);
    status === "idle" && pendingCommentIds.clear();
    notifyListeners();
  });
  databaseRuntime.doc.observe("", (changes) => {
    let didChange = false;
    for (let change of changes)
      change.origin !== "local" &&
        (change.key === "title"
          ? ((documentState.title = normalizeDocumentTitle(change.value) ?? defaultTitle),
            (didChange = true))
          : change.key === "content"
            ? ((documentState.content = parseContentWithFallback(change.value)),
              (contentHoldReason = storeOptions.contentHold?.(change.value)),
              (didChange = true))
            : change.key === "comments" &&
              ((documentState.comments = parseDocumentComments(
                change.value,
              )),
              (didChange = true)));
    didChange && notifyListeners();
  });
  let serializeContent: (content: unknown) => unknown = (content: unknown): unknown =>
    storeOptions.serializeContent !== undefined
      ? storeOptions.serializeContent(content, documentState.title)
      : content;
  function saveField(key: string, fieldValue: unknown) {
    databaseRuntime.doc.set(key, fieldValue).catch(() => {
      saveErrorMessage = "Autosave failed \u2014 the change may not be stored.";
      notifyListeners();
    });
  }
  return {
    saveMode: () => "auto",
    title: (): string => documentState.title,
    setTitle: (nextTitle: string) => {
      if (contentHoldReason !== undefined) return;
      let normalizedTitle: string = normalizeNewDocumentTitle(nextTitle);
      normalizedTitle.length === 0 ||
        normalizedTitle === documentState.title ||
        ((documentState.title = normalizedTitle),
        saveField("title", normalizedTitle),
        storeOptions.serializeContent !== undefined &&
          saveField("content", serializeContent(documentState.content)),
        recordEdit(),
        notifyListeners());
    },
    content: (): unknown => documentState.content,
    setContent: (nextContent: unknown) => {
      contentHoldReason !== undefined ||
        nextContent === documentState.content ||
        ((documentState.content = nextContent),
        saveField("content", serializeContent(nextContent)),
        recordEdit(),
        notifyListeners());
    },
    updateContent: (updateContent: (content: unknown) => unknown, updateOptions?: { auto?: boolean }) => {
      if (contentHoldReason !== undefined) return;
      let nextContent: unknown = updateContent(documentState.content);
      nextContent !== documentState.content &&
        ((documentState.content = nextContent),
        saveField("content", serializeContent(nextContent)),
        updateOptions?.auto !== true && recordEdit(),
        notifyListeners());
    },
    state: (): DocumentState => documentState,
    comments: (): DocumentComment[] => documentState.comments,
    addComment: (commentDraft: DocumentCommentDraft): DocumentComment | undefined => {
      if (documentState.comments.length >= maxDocumentComments) return;
      let comment: DocumentComment | undefined = parseDocumentComments([
        {
          ...commentDraft,
          id: crypto.randomUUID().slice(0, 8),
          at: Date.now(),
        },
      ])[0];
      if (comment) {
        documentState.comments = [...documentState.comments, comment];
        pendingCommentIds.add(comment.id);
        saveField("comments", documentState.comments);
        notifyListeners();
        return comment;
      }
    },
    removeComment: (commentId: string) => {
      let remainingComments: DocumentComment[] = documentState.comments.filter(
        (comment) => comment.id !== commentId,
      );
      remainingComments.length !== documentState.comments.length &&
        ((documentState.comments = remainingComments),
        pendingCommentIds.delete(commentId),
        saveField("comments", documentState.comments),
        notifyListeners());
    },
    commentSync: (): DocumentCommentSyncState => {
      let size: number = pendingCommentIds.size;
      return isReadOnly && size > 0
        ? {
            status: "blocked",
            pending: size,
            get message() { return uiMessage("canvas.databaseDocumentStore.thisViewCannotEditTheDocument"); },
          }
        : saveErrorMessage !== undefined && size > 0
          ? {
              status: "error",
              pending: size,
              message: saveErrorMessage,
            }
          : size > 0
            ? {
                status: "publishing",
                pending: size,
              }
            : {
                status: "idle",
                pending: 0,
              };
    },
    pendingCommentIds: () => new Set(pendingCommentIds),
    retryCommentPublish: () => {
      databaseRuntime.saving.save().catch(() => {});
    },
    dirty: () => false,
    readOnly: (): boolean => isReadOnly || contentHoldReason !== undefined,
    saveState: getSaveState,
    documentBytes: () =>
      new TextEncoder().encode(JSON.stringify(documentState)).length,
    save: async (): Promise<void> => {
      isReadOnly ||
        (await databaseRuntime.saving.save().catch(() => {}), notifyListeners());
    },
    stashOffer: () => {},
    restoreStash: () => {},
    discardStash: () => {},
    restoreCount: () => 0,
    subscribe: (listener: (change?: { remote: boolean }) => void): () => boolean => (
      documentListeners.add(listener),
      (): boolean => documentListeners.delete(listener)
    ),
    subscribeSave: (listener: (state: DocumentSaveState) => void): () => boolean => (
      saveStateListeners.add(listener),
      (): boolean => saveStateListeners.delete(listener)
    ),
  };
}
export {
  createDatabaseDocumentStore,
  normalizeDocumentTitle,
  normalizeNewDocumentTitle,
  PlatformDatabaseDocumentStoreConstant,
};
