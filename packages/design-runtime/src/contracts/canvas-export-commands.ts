import type { ReactNode } from "react";
import type { DeviceChromeSettings } from "@minedesign/contracts/device-chrome";
import type { Artboard } from "./canvas";
import type { ExportArtboard } from "./export";
import type { CanvasView } from "./geometry";
import type { BoardSelection, CanvasSelection } from "../editor/selection/canvas-selection";
import type { FlowExportOptions } from "../editor/capture/paper-and-scale";
import type { RuntimeAssets } from "../preview/runtime-loading";
import type { CanvasAnnotation, CanvasArtboard, CanvasLaunch, DesignPage } from "../canvas/manifest-history";
import type { FullscreenView } from "../canvas/design-canvas/playback";

/** 画布导出的公共形状：命令 hook 的入参与回调。 */
export type Ref<T> = { current: T };

/** 与编辑器 toast 选项结构一致；调用方传入更完整的选项也兼容。 */
export interface ShowToastOptions {
  description?: unknown;
  action?: ReactNode;
  pinned?: boolean;
  onClose?(): void;
}
export type ShowToast = (title?: unknown, variant?: unknown, options?: ShowToastOptions) => string;

/** 可直接导出的画板：清单字段加页面尺寸。 */
export type PrintableArtboard = Artboard & ExportArtboard & { title?: string; [key: string]: unknown };

/** 可打印画板校验结果：失败带原因，成功带画板清单。 */
export type PrintableValidation =
  | { ok: false; reason: string; stopped: boolean }
  | { ok: true; printable: PrintableArtboard[] };

export type Setter<T> = (value: T | ((previous: T) => T)) => void;
export type PageContents = { artboards: PrintableArtboard[] };

export interface ExportManifest {
  artboards: PrintableArtboard[];
  deviceChrome?: DeviceChromeSettings;
  annotations?: CanvasAnnotation[];
  pages?: DesignPage[];
  launch?: CanvasLaunch;
  cover?: unknown;
  migrated?: boolean;
  [key: string]: unknown;
}

export interface ExportArtboardEntry {
  flushPending(): Promise<unknown>;
  isReady(): boolean;
  isBlocked(): boolean;
  previewFrameRef: Ref<HTMLIFrameElement | null>;
}

export interface CanvasExportOptions {
  assets: RuntimeAssets;
  doc: { content(): { files: Record<string, string> } };
  filePath: string;
  canvasDocumentState: ExportManifest;
  artboardEntriesRef: Ref<Map<string, ExportArtboardEntry>>;
  documentStateRef: Ref<ExportManifest>;
  activePageIdRef: Ref<string>;
  activePageId: string;
  pagesRef: Ref<NonNullable<ExportManifest["pages"]>>;
  activePageContents: PageContents;
  activePageContentsRef: Ref<PageContents>;
  fullExportEnabled: boolean;
  captureRules: FlowExportOptions;
  phoneCanvas: boolean;
  embedded: boolean;
  editable: boolean;
  editableRef: Ref<boolean>;
  commenting: boolean;
  fullscreenActiveRef: Ref<boolean>;
  fullscreenFileRef: Ref<string | null>;
  fullscreenView: FullscreenView | null;
  fullscreenViewRef: Ref<FullscreenView | null>;
  setFullscreenView: Setter<FullscreenView | null>;
  playingFile: string | null;
  playingFileRef: Ref<string | null>;
  setPlayingFile: Setter<string | null>;
  setPhoneViewRef: Ref<((mode: string) => unknown) | null>;
  navigateAfterEdits: (action: () => void) => void;
  resetCanvasViewRef: Ref<() => void>;
  exportPickingRef: Ref<boolean>;
  exportChromeHeightRef: Ref<number>;
  restoreCameraRef: Ref<() => void>;
  setCanvasTool: Setter<string>;
  canvasToolRef: Ref<string>;
  bumpToolReset: Setter<number>;
  updateArtboardSettings: (file: string, settings: Record<string, number | undefined>, recordHistory?: boolean) => void;
  findHomeFocusElement: (file: string | null) => HTMLElement | null;
  focusedFileRef: Ref<string | null>;
  canvasContainerRef: Ref<HTMLElement | null>;
  selectionRef: Ref<CanvasSelection>;
  landingFileRef: Ref<string | null>;
  cameraController: { get(): CanvasView; set(camera: CanvasView, immediate?: boolean): void };
  handleFramePick: () => void;
  setSelectedFile: Setter<string | null>;
  setBoardSelection: (selection: BoardSelection, mode: "replace") => void;
  getArtboardTitle: (file: string) => string;
  showToast: ShowToast;
  hideToast: (id: string) => void;
  artboardFrameReadyTimeoutMs: number;
  canvasExportSettleTimeoutMs: number;
  emptyCanvasNoteSet: Set<string>;
}
