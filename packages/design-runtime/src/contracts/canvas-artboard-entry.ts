import type { FlipInspection } from "../editor/geometry/flip-elements";
import type { OutlineEntry } from "./editor-model";

/** 画板里一个选中元素的描述，由画板脚本按 tid 给出。 */
export interface CanvasSelectionNode {
  tid: number;
  kind: string;
  tag: string;
  editable: boolean;
}

/** 一块画板的排版与颜色普查，属性面板据此列出可选字体与颜色。 */
export interface CanvasPageCensus {
  fonts: string[];
  webfonts: string[];
  sizes: string[];
  colors: Map<string, number>;
  roles: Map<string, Map<string, number>>;
  families: Map<string, string>;
}

/** 就地微移或重排画板元素后的结果。 */
export interface CanvasNudgeResult {
  tids: number[];
  did: "none" | "nudged" | "reordered" | "timeout";
}

/** 翻转一块画板内元素后的结果。 */
export interface CanvasFlipResult {
  flipped: number;
  refused?: string;
}

/** 属性编辑：[CSS 属性, 值]；null 表示重置。 */
export type CanvasStyleEdit = readonly [string, string | null];

/**
 * 画板槽位对画布领域暴露的能力。
 * 画布只读取这里声明的部分；实现在画板帧与各领域模块内。
 */
export interface CanvasArtboardEntry {
  previewFrameRef: { current: HTMLIFrameElement | null };
  isReady(): boolean;
  setShownSelection(tids: Iterable<number> | null, name: string | null, token?: string, sequence?: number): boolean;
  describeTids(tids: number[]): CanvasSelectionNode[];
  readInlineStyle(fileSource: string, tid: number, property: string): string | null | undefined;
  readAttrs(fileSource: string, tid: number): Record<string, string> | null | undefined;
  listKindOf(tid: number): string;
  pageFonts(): string[];
  pageCensus(): CanvasPageCensus;
  setStylePropsPerTid(edits: Iterable<[number, CanvasStyleEdit[]]>, options?: { undo?: boolean }): Promise<boolean>;
  beginStyleGesture(): void;
  endStyleGesture(): Promise<unknown>;
  startTextEdit(name: string, tid: number): void;
  toggleCrop(tid: number): void;
  videoEl(tid: number): HTMLVideoElement | null;
  ensureOutline(): Promise<OutlineEntry[] | null>;
  flushPending(): Promise<unknown>;
  hasPendingEdits(): boolean;
  isBlocked(): boolean;
  insertHtml(html: string, position: string, offset?: { ox: number; oy: number }): Promise<number[]>;
  replaceImageFor(tid: number, edits: Record<string, string | null>): Promise<boolean>;
  videoKey(tid: number): { src: string; nth: number; of: number } | null;
  replaceVideoFor(identity: { src: string; nth: number; of: number }, video: { src: string; width: number; height: number }): Promise<string>;
  insertLayerAt(
    point: { x: number; y: number },
    render: (left: number, top: number) => string,
    isLive: () => boolean,
    replaced: (html: string) => number[] | null | Promise<number[] | null>,
  ): Promise<number[] | null>;
  walkTids(tids: number[], direction: string): Promise<number[] | null | undefined>;
  nudgeSelection(tids: number[], dx: number, dy: number, beforeReorder?: () => void): Promise<CanvasNudgeResult>;
  removeSelection(tids: Iterable<number>): Promise<boolean>;
  duplicateSelection(tids: Iterable<number>): Promise<boolean>;
  flipRead(tids: number[]): Promise<FlipInspection | null>;
  flipSelection(read: FlipInspection, direction?: string): Promise<CanvasFlipResult>;
  cancelBox(gestureKey: string): void;
}
