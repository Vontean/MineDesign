/**
 * 编辑器会话层跨模块共享的类型：由 session 子目录内的模块填写，导出后集中维护，
 * 避免单个会话模块因类型声明过长。
 */
import type { LayoutModel } from "./layout-group";
import type { SelectionModel } from "../editor/selection/selection-model";
import type { DetachContentModel } from "../editor/components/detach";
import type { ElementPasteTarget } from "../canvas/design-canvas/element-paste-target";
import type { PreviewFrame, PreviewTarget, Ref } from "../editor/session/selection-state";
import type { SessionSelection } from "./canvas";

/** picker 消息载荷；字段由消息类型决定，使用前逐项校验。 */
export interface PickerPayload {
  readonly type: string;
  readonly name?: string;
  readonly tids?: number[] | null;
  readonly rect: Record<string, number>;
  readonly foreign?: unknown;
  readonly files?: unknown;
  readonly absStyles?: unknown;
  readonly followers?: unknown;
  readonly markFollowers?: unknown;
  readonly group?: unknown;
  readonly members?: unknown;
  readonly styles?: unknown;
  readonly states?: unknown;
  readonly html?: unknown;
  readonly text?: unknown;
  readonly href?: unknown;
  readonly hostTid?: unknown;
  readonly hostName?: unknown;
  readonly collapsed?: unknown;
  readonly isElementLink?: unknown;
  readonly inside?: unknown;
  readonly live?: unknown;
  readonly restarted?: unknown;
  readonly lost?: unknown;
  readonly imported?: unknown;
  readonly portaled?: unknown;
  readonly rootText?: unknown;
  readonly bound?: unknown;
  readonly items?: unknown;
  readonly embed?: unknown;
  readonly tag?: unknown;
  readonly instances?: unknown;
  readonly re?: unknown;
  readonly x?: unknown;
  readonly y?: unknown;
  readonly deltaY?: unknown;
  readonly screenX?: unknown;
  readonly screenY?: unknown;
  readonly key?: unknown;
  readonly kind?: unknown;
  readonly gestureKey?: unknown;
  readonly tid?: unknown;
  readonly fixed?: unknown;
  readonly stamp?: unknown;
  readonly foreignArtboards?: unknown;
  readonly width?: number | null;
  readonly height?: number | null;
  readonly left?: number | null;
  readonly top?: number | null;
  readonly right?: number | null;
  readonly bottom?: number | null;
  readonly angle?: number;
  readonly path?: { readonly d: string } | null;
  readonly dir?: { readonly x?: number; readonly y?: number } | null;
  readonly targetTid?: number | null;
  readonly position?: string | null;
}

/** picker 模板状态：入口模型提供的方法子集。 */
export interface TemplateState {
  readonly model: {
    tagName(node: number): string | null;
    attributes(node: number): Record<string, string | undefined>;
    isTextEditable(node: number): boolean;
    rootText?(): string;
    wrapTextRuns?(node: number, wholeOnly: boolean): Element[];
  };
  readonly redo: unknown[];
}

/** 插入用的元素模型。 */
export interface InsertModel extends SelectionModel {
  resolveSlideAnchor(anchor: unknown): Element | null;
  elementsByAttr(name: string, value: unknown): Array<Element | null | undefined>;
  findDeckStage(): Element | null;
  [key: string]: unknown;
}

export interface InsertTemplateState {
  model: InsertModel;
  undo: unknown[];
  redo: unknown[];
  readonly path?: string;
}

/** 插入位置：目标 tid 与相对位置。 */
export interface InsertPlacement {
  readonly targetTid?: number | null;
  readonly position?: string;
}

/** 工具放置消息。 */
export interface ToolPlacement {
  readonly name?: string;
  readonly path?: { readonly d: string } | null;
  readonly rect?: {
    readonly x: number;
    readonly y: number;
    readonly w: number;
    readonly h: number;
  } | null;
  readonly targetTid?: number | null;
  readonly position?: string;
  readonly dir?: { readonly x?: number; readonly y?: number };
  readonly endTool?: boolean;
}

/** 图片预览结果。 */
export interface PreviewImage {
  readonly url: string;
  readonly width: number;
  readonly height: number;
}

export interface DropContainerView {
  readonly w: number;
  readonly h: number;
  readonly takesFiles?: boolean;
  readonly top?: number;
}

export interface EmptyArtboardTargetView {
  /** 空画板没有候选页，运行时为 null。 */
  readonly page: number | null;
  readonly placement: InsertPlacement;
}

/** 图片或媒体拖放消息。 */
export interface MediaDataset {
  readonly source?: string;
  readonly name?: string;
  readonly targetTid?: number | null;
  readonly position?: string;
  readonly slide?: {
    readonly deck: number;
    readonly index: number;
    readonly count: number;
    readonly label?: unknown;
  } | null;
  readonly point?: {
    readonly x: number;
    readonly y: number;
    readonly needsPositioning?: unknown;
  } | null;
  readonly at?: {
    readonly x: number;
    readonly y: number;
    readonly sx: number;
    readonly sy: number;
    readonly w: number;
    readonly h: number;
  } | null;
  readonly files?: unknown;
  readonly refuse?: unknown;
}

/** receiveFileDrops 返回的拖放会话。 */
export interface MediaDropContext {
  readonly sized: unknown[];
  readonly marks: string[];
  place(index: number, rect: { x: number; y: number; w: number; h: number }): void;
  landed(): void;
  end(): void;
}

/** 编组、解除、复制等结构操作读写的元素模型；其余能力与共享编辑模型一致。 */
export interface ArrangeModel extends LayoutModel {
  ensureHelmetAtomics(): void;
  carryHelmet(assets: unknown): boolean;
  survivesReparse(): boolean;
  inlineStyleAttr(tid: number): string;
  setStyleProperty(tid: number, property: string, value: string | null): boolean;
  helmetAssets(): {
    readonly other?: unknown;
    readonly assets?: unknown;
    readonly atomics?: unknown;
  };
  rootText(): string;
}

export interface ArrangeTemplateState {
  model: ArrangeModel;
  redo: unknown[];
  readonly path: string;
  readonly src: string;
}

export interface ArrangeModelStore {
  state(templateName: string): ArrangeTemplateState | null | undefined;
  entryCheck(templateName: string): Promise<{ readonly outcome: string }>;
}

export interface InspectionView {
  readonly computed: Record<string, string>;
}

export interface GroupLayoutView {
  readonly liftable?: boolean;
  readonly position?: string;
  readonly transformed?: unknown;
}

export interface DetachCheck {
  readonly blocked?: string;
  readonly model?: DetachContentModel;
  readonly vals?: Record<string, unknown>;
  readonly held?: string[];
  readonly html?: string;
  readonly assets?: unknown;
  readonly atomics?: unknown;
}

export interface DetachScriptInfo {
  readonly hasLogic?: unknown;
  readonly vals?: unknown;
  readonly held?: unknown;
}

export interface ContextActionView {
  readonly label?: string;
  readonly hotkey?: string;
  readonly disabled?: boolean;
  readonly disabledReason?: string;
  readonly onClick?: () => void;
  readonly separatorBefore?: boolean;
  readonly danger?: boolean;
}

/** 转发给预览帧的快捷键路由：返回真值表示预览帧已处理。 */
export interface ForwardedKeyRouter {
  (action: "capture-element-paste-target"): ElementPasteTarget | undefined;
  (
    action: string,
    payload?: { stamp: unknown; seen: unknown; elementTarget?: ElementPasteTarget },
    didSelectionChange?: boolean,
    nudge?: { dx: number; dy: number; repeat: boolean },
  ): unknown;
}

/** 画板转发键消息里的负载字段。 */
export interface FrameKeyPayload {
  readonly type?: string;
  readonly key?: string;
  readonly shift?: boolean;
  readonly typing?: boolean;
  readonly mark?: boolean;
  readonly pasteStart?: boolean;
  readonly stamp?: unknown;
  readonly text?: unknown;
  readonly foreignArtboards?: unknown;
}

export type FrameKeyMessage = MessageEvent<
  Record<string, FrameKeyPayload | undefined> | undefined
>;

/** keydown 目标按 Element 读取；Document 等目标在原实现里同样直接调用 closest。 */
export interface KeyboardTarget extends EventTarget {
  readonly tagName?: string;
  readonly isContentEditable?: boolean;
  closest(selectors: string): Element | null;
}

export interface RouteFrameKeyMessageDependencies {
  readonly active: boolean;
  readonly readOnly: boolean;
  readonly routeForwardedKey: ForwardedKeyRouter | undefined;
  readonly pendingElementPasteTarget: Ref<ElementPasteTarget | undefined>;
  readonly deleteSelectionAndAnnounce: (verb: string) => unknown;
  readonly deleteSelection: () => unknown;
  readonly queueSelectionDeletion: () => unknown;
  readonly copySelectionHtml: (options?: { inTabOnly?: boolean }) => unknown;
  readonly pasteClipboardElementsRef: Ref<
    (options?: { inTabOnly?: boolean; seen?: unknown }) => unknown
  >;
  readonly duplicateSelection: () => unknown;
  readonly flipSelection: (axis: "horizontal" | "vertical", fromFrame?: boolean) => unknown;
  readonly groupSelection: () => unknown;
  readonly ungroupSelection: () => unknown;
  readonly selectSiblings: () => unknown;
  readonly applyAutoLayoutToSelection: () => unknown;
  readonly isInspectorOpen: boolean;
  readonly setInspectorOpen: (next: boolean | ((wasOpen?: boolean) => boolean)) => void;
  readonly hasInspectorProvider: boolean;
  readonly isEditorActiveRef: Ref<boolean>;
  readonly isEditorMountedRef: Ref<boolean>;
  readonly hasPendingPickerHighlight: () => boolean;
  readonly previewFrameRef: Ref<PreviewFrame | null>;
}

export interface EditorKeyboardDependencies {
  readonly active: boolean;
  readonly readOnly: boolean;
  readonly selectionRef: Ref<SessionSelection | null>;
  readonly rootName: string;
  readonly lastContextMenuShortcutTimeRef: Ref<number>;
  readonly getPreviewFrame: () => PreviewTarget | null | undefined;
  readonly canvasTools: boolean;
  readonly chooseEditorTool: (tool: string, shouldToggleTool?: boolean) => void;
  readonly hasPendingPickerHighlight: () => boolean;
  readonly routeForwardedKey: ForwardedKeyRouter | undefined;
  readonly selectParents: () => unknown;
  readonly modelRef: Ref<{
    state(templateName: string):
      | { model: { isTextEditable(tid: number): boolean } }
      | null
      | undefined;
  }>;
  readonly selectChildren: () => unknown;
  readonly selectAdjacentSiblings: (direction: "prev" | "next") => unknown;
  readonly applyAutoLayoutToSelection: () => unknown;
  readonly toolRef: Ref<string>;
  readonly flipSelection: (axis: "horizontal" | "vertical", fromFrame?: boolean) => unknown;
  readonly nudgeSelection: (deltaX: number, deltaY: number) => unknown;
  readonly reorderSelection: (step: number, toEnd?: boolean) => unknown;
  readonly isPickerDraggingRef: Ref<boolean>;
  readonly isPickerBoxSelectingRef: Ref<boolean>;
  readonly setTool: (tool: string) => void;
  readonly foreignSelection: { html: string } | null;
  readonly pendingSelectionRef: Ref<{ seq: number } | null>;
  readonly selectionSequenceRef: Ref<number>;
  readonly clearedSelectionSequenceRef: Ref<number>;
  readonly advanceSelectionSequence: () => number;
  readonly clearSelectionRef: () => void;
  readonly foreignClipboardExpiryRef: Ref<number>;
  readonly setSelection: (selection: SessionSelection | null) => void;
  readonly setForeignSelection: (selection: { html: string } | null) => void;
  /** 传给无障碍播报的大纲结构，内部形态由 accessibility/announcements 解释。 */
  readonly rootOutline: unknown;
  readonly deleteSelection: () => unknown;
  readonly queuePickerAction: (action: (didSelectionChange?: boolean) => unknown) => unknown;
  readonly queueSelectionDeletion: () => unknown;
  readonly stepUndoRedo: (direction: "undo" | "redo") => unknown;
  readonly copySelectionStyles: () => unknown;
  readonly pasteSelectionStyles: () => unknown;
  readonly pickColorForSelection: (selection: SessionSelection) => unknown;
  readonly copySelectionHtml: (options?: { inTabOnly?: boolean }) => unknown;
  readonly deleteSelectionAndAnnounce: (verb: string) => unknown;
  readonly pendingPasteTimeoutRef: Ref<ReturnType<typeof setTimeout> | undefined>;
  readonly isEditorMountedRef: Ref<boolean>;
  readonly isEditorActiveRef: Ref<boolean>;
  readonly pasteClipboardElementsRef: Ref<
    (options?: { inTabOnly?: boolean; seen?: unknown }) => unknown
  >;
  readonly duplicateSelection: () => unknown;
  readonly runAfterSelectionLoaded: (action: () => unknown) => unknown;
  readonly selectSiblings: () => unknown;
  readonly toggleSelectionBold: () => unknown;
  readonly ungroupSelection: () => unknown;
  readonly groupSelection: () => unknown;
}
