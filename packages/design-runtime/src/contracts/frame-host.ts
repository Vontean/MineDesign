/** 编辑器与宿主框架之间的保存、导出和底部信息契约。 */
export type HostSaveStatus =
  | "reconnecting"
  | "saved"
  | "saving"
  | "readonly"
  | "unsaved";

export interface HostDestination {
  id: string;
  disabled?: boolean;
}
export interface HostExport {
  format: string;
  disabled?: boolean;
  interactive?: boolean;
  bundle?: boolean;
  handoff?: boolean;
  variants?: HostDestination[];
}
export interface HostFoot {
  footInset?: number;
  ground?: string;
}
export interface HostSnapshot extends HostFoot {
  v: number;
  saved?: string | null;
  actions?: { id: string }[];
  leaveLosesWork?: boolean;
  exports?: HostExport[];
  handoffs?: HostExport[];
  destinations?: HostDestination[];
}
export interface HostSaveReport {
  saved: string | null | undefined;
  saveNow: boolean;
}

/** 宿主动作 / 导出条目进入 bridge 前的原始值。 */
export interface HostCommandInput {
  id?: unknown;
  disabled?: unknown;
}
export interface HostExportInput {
  format?: unknown;
  disabled?: unknown;
  handoff?: unknown;
  interactive?: unknown;
  bundle?: unknown;
  variants?: unknown;
}

/** 宿主通过 postMessage 发来的命令数据。 */
export interface HostIncomingData {
  __frame_chrome_poke?: unknown;
  __frame_chrome_cmd?: unknown;
  rows?: unknown;
  words?: unknown;
  cmd?: unknown;
  id?: unknown;
  format?: unknown;
  request?: unknown;
  interactive?: unknown;
  variant?: unknown;
  bundle?: unknown;
  windowMs?: unknown;
  sender?: unknown;
}

export type HostExportHandler = (
  format: string,
  request: string,
  interactive: boolean,
  variant?: string,
  bundle?: boolean,
  windowMs?: number,
  sender?: "viewer" | "claude",
) => void;

export interface HostFrameBridge {
  report(saved: string | null | undefined, saveNow?: boolean): void;
  setSaveNowHandler(handler: (() => void) | null): void;
  setDestinations(destinations: readonly HostDestination[] | null): void;
  setDestinationHandler(handler: ((id: string) => void) | null): void;
  setFoot(foot: { inset?: number; ground?: string } | null): void;
  setExports(formats: readonly HostExport[] | null | undefined): void;
  setExportHandler(handler: HostExportHandler | null | undefined): void;
  setFind(enabled: boolean | undefined, handler: (() => void) | null): void;
  declineExport(request: string | undefined, cancelled?: boolean): void;
  holdLeaveLosesWork(): () => void;
  witnessed(): boolean;
  hostDrawsSave(): boolean;
  hostDrawsReadOnly(): boolean;
  hostDrawsClaudeTips(): boolean;
  hostTakesRetry(): boolean;
  subscribeHostDrawsSave(listener: () => void): () => void;
  dispose(): void;
}
export interface HostFrameOptions {
  ownWindow: Window;
  parentWindow: Window | null;
  origins: readonly string[];
  trustParent?: boolean;
}

/** 宿主注入 __FRAME_PREAMBLE 的窗口。 */
export interface ProtocolGlobal extends Window {
  __FRAME_PREAMBLE?: {
    origins?: unknown;
    trustParent?: unknown;
  };
}
export interface FrameHostOwnWindow extends Window {
  location: Location & {
    ancestorOrigins?: { [index: number]: string; length: number };
  };
}
