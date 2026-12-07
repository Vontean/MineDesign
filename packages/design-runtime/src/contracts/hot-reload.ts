/** 文件型热更新（files-hot-reload）的宿主能力、文件端口、事件与控制器类型。 */
export interface HotVersion {
  ver: string;
  seq?: number;
}
export interface HotFileChange {
  path: string;
  kind: string;
  to?: string;
}
export interface HotUpdate {
  from: HotVersion;
  to: HotVersion;
  changed: HotFileChange[] | null;
  required: string;
  adopt?(): void;
  defer?(): void;
  restart?(): void;
}
export type HotAnswer = void | "restart" | "deferred" | "applied" | Promise<"applied">;
export interface FilesHotCapability {
  accept(callback: (update: HotUpdate) => HotAnswer): void;
  ready?(callback: (carried: unknown) => Promise<void> | undefined): void;
  snapshot?(callback: (context: unknown) => unknown): void;
  restart?(options: { note?: string }): void;
}
export interface HotVersionView {
  version: string;
  seq?: number;
}
export interface HotTimers {
  setTimeout(callback: () => void, delayMs?: number): ReturnType<typeof setTimeout>;
  clearTimeout(timer: ReturnType<typeof setTimeout> | undefined): void;
  now?(): number;
}
export interface HotFileError {
  status?: unknown;
  redirectedTo?: unknown;
  message?: unknown;
}
export interface HotListedFile {
  path: string;
  sha256: string | null;
}
export interface HotFileBytes {
  sha256?: string;
  [key: string]: unknown;
}
export interface HotFetchedFile extends HotFileBytes {
  sha256?: string;
}
export interface IncomingChange {
  path: string;
  sha256: string | null;
}
export interface HotFilePort {
  list(): Promise<HotListedFile[]>;
  readBytes(path: string): Promise<HotFileBytes>;
  knownListing?: () => Iterable<readonly [string, string | null]> | undefined;
  noteAdopted?(nextVersion: HotVersionView, previousVersion: HotVersionView): void;
  noteIncoming?(changes: IncomingChange[]): void;
  olderThanMyWrite?(version: string, path: string): boolean;
  heldSha?(path: string): string | null | undefined;
  liveSha?(path: string): string | null | undefined;
  answersByReference?(path: string): boolean;
  primeRead?(path: string, file: HotFetchedFile): void;
  noteRemote?(update: HotRemoteUpdate): void;
}
export interface HotRemoteUpdate {
  from: HotVersionView;
  to: HotVersionView;
  changed: IncomingChange[];
}
export interface HotQueuedUpdate {
  from: HotVersionView;
  to: HotVersionView;
  changed: HotFileChange[] | null;
  at: number;
}
export interface HotOwedUpdate {
  reason: string;
  from: HotVersionView;
  to: HotVersionView;
  at: number;
}
export interface HotEvent {
  type: string;
  from?: string;
  to?: string;
  reason?: string;
  decision?: string;
  why?: string;
  heldMs?: number;
  timedOut?: boolean;
  carried?: boolean;
  fromSeq?: number;
  toSeq?: number;
  required?: string;
  shape?: string;
  changed?: { path: string; kind: string; klass: string }[] | null;
  busy?: boolean;
  early?: boolean;
  asked?: boolean;
  error?: string;
  attempt?: number;
  ok?: boolean;
  status?: number;
  redirectedTo?: string;
  path?: string;
  paths?: string[];
  rows?: number;
  applied?: number;
  fetched?: number;
  skipped?: number;
  retries?: number;
  grantLagMs?: number;
  ms?: number;
  msAfterAdopt?: number;
}
export interface HotAttachment {
  onEvent?(event: HotEvent): void;
  reveal?: PromiseLike<unknown>;
  restore?(carried: unknown): void;
  snapshot?(context: unknown): unknown;
  onBeforeRestart?(reason: string): void;
}
export interface HotEarlyController {
  queued: HotQueuedUpdate[];
  attach?(attachment: HotAttachment): void;
  release(): void;
  takeOwed?(): HotOwedUpdate | undefined;
}
export interface HotStats {
  updates: number;
  applied: number;
  deferred: number;
  restarts: number;
  fetchRetries: number;
  lastGrantLagMs?: number;
  maxGrantLagMs?: number;
}
export interface HotHoldOptions {
  timers?: HotTimers;
  holdMs?: number;
  carried?: boolean;
  onEvent?(event: HotEvent): void;
}
export interface FilesHotReloadOptions {
  hot?: FilesHotCapability | null;
  embedded?: boolean;
  port: HotFilePort;
  isCode?(path: string): boolean;
  retryMs?: number[];
  timers?: HotTimers;
  onEvent?(event: HotEvent): void;
  onBeforeRestart?(reason: string): void;
  isBusy?(): boolean;
  busyPollMs?: number;
  contentWhileBusy?: boolean;
  applyRemote(update: HotRemoteUpdate, files: Map<string, HotFetchedFile>): void | Promise<void>;
  early?: HotEarlyController;
  snapshot?(context: unknown): unknown;
  restore?(carried: unknown): void;
  reveal?: PromiseLike<unknown>;
  revealHoldMs?: number;
}
export interface FilesHotReloadController {
  readonly active: boolean;
  stats(): HotStats;
  events: HotEvent[];
  dispose(): void;
}
