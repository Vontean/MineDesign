/** 作品文档在应用启动阶段需要的能力；LiveDocument 与文件文档都满足。
 * LiveDocument 的 content() 在生产代码里标成 unknown，内容实际由 parseDesignContent 归一为 { files }。 */
export interface ApplicationBootDocument {
  content(): { files: Record<string, string> };
  title(): string;
  setTitle(title: string): void;
  restoreCount(): number;
  dirty(): boolean;
  flushNow(): void;
  dispose(): void;
  updateContent(
    update: (content: { files: Record<string, string> }) => { files: Record<string, string> },
    updateOptions?: { auto?: boolean },
  ): void;
  subscribe(listener: (change?: { remote?: boolean }) => void): () => void;
  subscribeSave(listener: (state: { status: string; message?: string }) => void): () => void;
  save(): Promise<void>;
  saveMode(): string;
  saveState(): { status: string; message?: string };
  readOnly(): boolean;
  stashOffer(): unknown;
  restoreStash(): void;
  discardStash(): void;
  loadState(): string;
  subscribeLoad(listener: () => void): () => void;
  syncDetail(): { pending: number; inflight: unknown; lastError?: { code?: string } };
}

/** 打开作品时的统计标记，用于指标。 */
export interface ApplicationBootCensus {
  canWrite: boolean;
  capture: boolean;
  embedded: boolean;
}

/** 启动完成后的作品文档与统计。 */
export interface ApplicationBootState {
  doc: ApplicationBootDocument;
  census: ApplicationBootCensus | null;
  entryFile?: string;
  kvCap?: { maxFileBytes: number; why: string };
}

/** 启动时传给文件/文档构建器的读取入口。 */
export interface DesignBootBuildArgs {
  get(path: string): Promise<Response>;
  listing: Promise<DesignBootListing | null | undefined>;
  narrowed(): boolean;
  embedded?: boolean;
}

/** 发布索引里的文件条目，字段在使用前逐个校验。 */
export interface DesignBootListingEntry {
  sha256?: string;
  size?: number;
  contentType?: string;
}

/** 启动时读到的文件清单（_files.json 的 files）。 */
export type DesignBootListing = Record<string, DesignBootListingEntry>;

/** 可写性判定结果。 */
export interface DesignBootWriteAccess {
  canWrite: boolean;
  reason?: string;
}

/** 启动时使用的文档数据库端口：数据库适配器与记录存储端口的公共读法。
 * 变更载荷由文档 codec 归一，两种适配器的记录字段类型不同，这里按 unknown 承接。 */
export interface DesignBootDocumentDatabase {
  subscribe(path: string, onRecords: unknown, onError?: unknown): unknown;
  set(path: string, record: unknown): unknown;
  update(path: string, record: unknown): unknown;
  del(path: string): unknown;
}

/** 文件模式下按可写性产出启动状态；读不了索引时返回的函数会抛错。 */
export type DesignBootFactory = (writeAccess: DesignBootWriteAccess) => ApplicationBootState;

/** 应用启动入口的选项：文件构建器、文档构建器与文档上线后的回调。 */
export interface ApplicationBootOptions {
  tree?: (args: DesignBootBuildArgs) => Promise<DesignBootFactory | null>;
  document?: (
    args: DesignBootBuildArgs,
  ) => Promise<() => ApplicationBootState | Promise<ApplicationBootState>>;
  afterStoreLive?: (args: DesignBootBuildArgs & { doc: ApplicationBootDocument }) => Promise<unknown>;
}
