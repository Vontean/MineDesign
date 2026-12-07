/** 编辑器设计稿模型的共享数据形状；只含类型，避免运行期依赖。 */
import type { ComponentImport } from "../editor/components/imports";
import type { DcEditorModelInstance } from "../editor/model/dc-editor-model";
export type { DcEditorModelInstance };
import type { UndoEntry } from "../editor/undo/history";

/** 构造模型时的选项。 */
export interface EditorModelOptions {
  raw?: boolean;
}

/** 一条 CSS 声明。 */
export interface StyleDeclaration {
  prop: string;
  value: string;
}

/** 带来源选择器的 CSS 声明。 */
export interface StyleDeclarationWithSource extends StyleDeclaration {
  selector?: string;
}

/** 设计稿里的一条工具类规则。 */
export interface UtilityRule {
  className: string;
  decls: StyleDeclaration[];
  also?: string;
  parent?: string;
}

/** sc-helmet 里的样式与拼合后的 CSS 文本。 */
export interface PageSheets {
  styles: Element[];
  css: string;
}

/** 页面底色与用到的 CSS 变量。 */
export interface PageFill {
  background: string;
  backgroundColor: string;
  vars: Record<string, string>;
}

/** 随模板搬运的 CSS 资源。 */
export interface HelmetCssAsset {
  css: string;
}

/** 随模板搬运的外链样式资源。 */
export interface HelmetLinkAsset {
  link: string;
}

export type HelmetAsset = HelmetCssAsset | HelmetLinkAsset;

/** helmet 里的资源以及是否存在无法搬运的内容。 */
export interface HelmetAssets {
  assets: HelmetAsset[];
  atomics: boolean;
  other: boolean;
}

/** deck-stage 的挂载点与幻灯片元素。 */
export interface DeckStage {
  mountTid: number;
  slideEls: Element[];
  slideTids: number[];
}

/** 插入时用来定位幻灯片的锚点。 */
export interface SlideAnchor {
  deck: number;
  label?: string | null;
  count: number;
  index: number;
}

/** 一段可编辑文字的目标。 */
export interface TextEditEntry {
  tid: number;
  seed?: string;
}

/** 组件实例上一段可编辑文字及其定位键。 */
export interface ImportTextTarget {
  words: string;
  key: string;
}

/** 组件实例上的全部可编辑文字。 */
export interface ImportTextEntry {
  tid: number;
  targets: ImportTextTarget[];
}

/** 大纲里的一个节点。 */
export interface OutlineEntry {
  tid: number;
  tag: string;
  kind: string;
  label: string;
  hidden: boolean;
  children: OutlineEntry[];
  glyph?: string;
  userLabel?: string;
  detail?: string;
  grayed?: boolean;
  noHide?: boolean;
  component?: ComponentImport;
}

/** 继承下来的文字样式及其来源。 */
export interface InheritedTextStyle {
  prop: string;
  value: string;
  from: string | null;
  fromTid: number | null;
}

/** 页面文字缓存。 */
export interface PageTextCache {
  css: string;
  byTag: Map<string, StyleDeclaration[]>;
}

/** 编辑器缓存的一份设计稿条目。 */
export interface EditorModelEntry {
  path: string;
  src: string;
  model: DcEditorModelInstance;
  originalTemplate: string;
  undo: UndoEntry[];
  redo: UndoEntry[];
  undoFloor?: number;
  dirty: boolean;
  pendingScript?: string;
  pendingScriptBase?: string;
  pendingProps?: Record<string, string>;
  pendingPropsBase?: string;
  previewBaseline?: string;
  carriedEditCount?: number;
  adoptedVersion?: bigint;
  baseVersion?: bigint;
  adoptedMerge?: boolean;
  custodyGen?: number;
  stampGen?: number;
  liveStampsStale?: boolean;
}

/** 模型写回回调。 */
export interface UseDcModelWrites {
  awaitWriteClearance(): Promise<void> | void;
  onWriteConflict?(name: string, path: string, originalTemplate: string, payload: string): void;
  onWriteReverted(name: string, error: unknown): void;
  onWriteError(error: unknown): void;
  onSavedAdopted(name: string, saved: string): void;
}

/** useDcModel 的选项。 */
export interface UseDcModelOptions {
  enabled: boolean;
  sessionHeld: boolean;
  nonDcFile?: boolean;
  historyKeeper?: ModelHistoryKeeper;
  historyEpoch?: unknown;
  liveStore?: boolean;
  holdPush?(name: string): boolean;
  onPushLive?(name: string): void;
  onLocalEdit?(name?: string): void;
  // 画布回调把第四个参数当作 held 名称使用，保留宽松类型。
  onBeforeMutate?(name: string | undefined, entry: EditorModelEntry, snapshot: string | undefined, isStructural: unknown): void;
  onAdopted?(path: string, version: bigint, source: string): void;
  onExternalReparse?(name: string, previousModel: DcEditorModelInstance | null): void;
  onPendingPropsDropped?(name: string, droppedPropNames: string[]): void;
  onPendingPropsSettled?(name: string, savedDefaults: Record<string, string>): void;
  fetchLiveBody?(name: string): Promise<string | null | undefined>;
  getBaseline?(path: string): { occToken: bigint; content?: string } | undefined;
  writes: UseDcModelWrites;
}

/** 修改模型的选项。 */
export interface UseDcModelMutateOptions {
  structural?: boolean;
  pushUndo?: boolean;
  restamp?: boolean;
  pushLive?: boolean;
}

/** 同步外部改动的选项。 */
export interface UseDcModelSyncOptions {
  noRetry?: boolean;
}

/** entryCheck 的判定结果。 */
export type EntryCheckOutcome =
  | "non-dc"
  | "read-failed"
  | "cold"
  | "self-write"
  | "fresh"
  | "unparseable"
  | "conflict"
  | "race-conflict"
  | "rebuilt"
  | "src-advanced";

export interface EntryCheckResult {
  outcome: EntryCheckOutcome;
}

/** useDcModel 返回给编辑器的运行时。 */
export interface DcModelRuntime {
  rootName: string;
  sessionHeld: boolean;
  nonDcFile: boolean;
  ensureModel(name?: string): Promise<EditorModelEntry | null>;
  state(name?: string): EditorModelEntry | null;
  each(visit: (name: string, entry: EditorModelEntry) => void): void;
  dropModel(name: string): void;
  pushLive(name: string): void;
  markDirty(name?: string, options?: { now?: boolean }): void;
  writeNow(name: string): Promise<string>;
  refreshFromDisk(name: string): Promise<void>;
  adoptExternal(name: string): Promise<void>;
  adopting(): boolean;
  noteOwnWrite(name?: string, content?: string): () => void;
  entryCheck(name: string): Promise<EntryCheckResult>;
  flushAll(): Promise<void>;
  anyDirty(): boolean;
  anyWriteInFlight(): boolean;
  commitInFlight(name: string): boolean;
  mutate(
    name?: string,
    mutator?: (model: DcEditorModelInstance, entry: EditorModelEntry) => unknown,
    options?: UseDcModelMutateOptions,
  ): Promise<false | "applied" | "applied-dirty" | "applied-failed" | "refused">;
  pushUndoSnapshot(name?: string, snapshot?: string): boolean;
}

/** 画布历史保管器里编辑器用到的操作。 */
export interface ModelHistoryKeeper {
  peekEpoch(file: string): unknown;
  holds(file: string): boolean;
  whenSettled(file: string): Promise<boolean>;
  drop(file: string, reason: string): void;
  take(file: string, currentSource: string, currentEpoch: unknown): {
    undo: UndoEntry[];
    redo: UndoEntry[];
    undoFloor?: number;
  } | null;
  keep(
    file: string,
    historyState: EditorModelEntry,
    loadPromise: Promise<unknown>,
    keptEpoch: unknown,
  ): boolean;
  decline(file: string): void;
}

/** 读取文件时附带的版本。 */
export interface VersionedFileContent {
  content: string;
  version?: bigint;
}

/** 读取文件并带上版本与 base64 标记的结果。 */
export interface VersionedFile {
  content: string;
  version?: bigint;
  isBase64?: boolean;
}

/** .dc.html 的解析结果里模型用到的字段。 */
export interface ParsedDcDocument {
  template: string;
  templateStart: number;
  templateEnd: number;
  unclosed: boolean;
  js: string;
  jsMatch: RegExpExecArray | null;
}

/** 模型写回端口的写选项。 */
export interface ModelWriteOptions {
  baseline?: { occToken: bigint; content?: string };
}

/** 模型写回端口。 */
export interface ModelFileClient {
  write(
    path: string,
    content: string,
    writeOptions?: ModelWriteOptions,
  ): Promise<{ version?: bigint } | undefined>;
  read(path: string): Promise<string>;
  readWithVersion?(path: string): Promise<{
    content: string;
    version?: bigint;
    isBase64?: boolean;
  }>;
}

/** 写回时从调用点带上的快照。 */
export interface ModelWriteCallOptions {
  hasQueuedSuccessor?: boolean;
  baselineAtCall?: { occToken: bigint; content?: string };
  pendingScriptAtCall?: string;
  pendingScriptBaseAtCall?: string;
  pendingPropsAtCall?: Record<string, string>;
  pendingPropsBaseAtCall?: string;
  mirrored?: string;
  diskIsMirror?: boolean;
}

/** 模型写回的结果。 */
export type ModelPublishResult =
  | {
      kind: "noop";
      settledProps?: Record<string, string>;
      version?: bigint;
      error?: never;
      saved?: never;
    }
  | {
      kind: "saved";
      rebased?: boolean;
      version?: bigint;
      settledProps?: Record<string, string>;
      error?: never;
      saved?: never;
    }
  | {
      kind: "saved-adopted";
      saved: string;
      rebased?: boolean;
      version?: bigint;
      settledProps?: Record<string, string>;
      error?: never;
    }
  | {
      kind: "failed";
      error: unknown;
      version?: bigint;
      settledProps?: never;
      saved?: never;
    };
