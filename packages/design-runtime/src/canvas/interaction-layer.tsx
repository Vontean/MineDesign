import { useUiLocale } from '../ui-locale.ts';
import { uiMessage } from '@minedesign/contracts/ui-messages';
/** Restored application module; prepare first, initialize in original order. */
import { resolveImagePreviewUrl } from "../assets/image-previews";
import { artboardTweaksRowHeight } from "./artboard-tweaks";
import { artboardBootScheduler } from "./boot-scheduler";
import { ArtboardNoticeAnchor, CanvasAnchoredPopover, CanvasGapGuides, CanvasSnapGuides, commentPointWithinVisibleContent, ConditionalPortal, focusedArtboardContentRect, PositionedSelectionQuickActions, shouldShowArtboardFaceOverlay } from "./chrome";
import { createDeferredPointerClick } from "./deferred-click";
import { focusCanvasDocument } from "./focus";
import { selectionChromeCoordinateOverscan } from "./frame-payloads";
import { artboardHeaderTheme, quickActionImagePreviewMaxBytes } from "./header-theme";
import type { ArtboardHeaderTheme } from "./header-theme";
import type { HistoryDirection } from "../canvas/manifest-history";
import { applyElementRectStyle, canvasContextMenuTargetFromElement, inclusiveRectIntersects, isCanvasContextMenuPointer, objectsWithinCanvasMarquee, shouldBeginCanvasMarquee } from "./hit-testing";
import { isTouchSelectionStart, prefersDragGesture, preventTouchScroll } from "./image-decode-scheduler";
import { bothTransformAxes, canvasDragThresholdPixels, freehandDrawingAnnotation, freehandSimplifyTolerance, jsx_Nn, placementGhostAnnotation } from "./interaction-geometry";
import { CanvasNote } from "./note";
import { installCanvasPanZoom_binding } from "./pan-zoom";
import { clampPointToRect, insertionPointerMatchesContent, pointerCoordinates, resolveInsertionPointer, visibleArtboardCenter } from "./paste-placement";
import { artboardAboveDistances, PendingArtboards, shouldHideArtboardTitle, type PendingBoard } from "./pending-artboards";
import { PictureDropGhosts, UploadingOverlay } from "./picture-drop-ghost";
import { PlacementGhostFrame } from "./placement-ghost";
import { isPreviewHighlighted, limitMountedPreviewPixels, maxInteractivePreviews, maxMountedPreviews, shouldDelayPreviewMount } from "./preview-mounting";
import { handleQuickActionsArrowKeys } from "./quick-action-keys";
import { CanvasShape, CanvasShape as CanvasShape_r } from "./shape";
import { useSpacePanKeyboard } from "./space-pan";
import { viewportScaleLimits } from "./viewport-memory";
import { ViewportContext, ViewportScale, viewportTransformCss, type Viewport, type ViewportStore } from "./viewport-store";
import { createElementMoveSessions, hasMultipleEditingGroups } from "./working-state";
import { SelectionRing } from "@minedesign/cds/components/selection-ring";
import { Icon } from "@minedesign/cds/components/icon";
import { useNoteVariant } from "../editor/note-variant";
import { serializeDesignCommentAnchor } from "../comments/anchor-codec";
import { CanvasComments, type CanvasCommentsProps } from "../comments/canvas-controller";
import { commentAnchorShortLabel, commentArtboardElementDetail, describeCommentElement } from "../comments/labels";
import type { CommentManifest, CommentNote } from "../comments/types";
import type { CommentsController } from "../comments/host-controller";
import { PressReturnToGoIntoThisMessage } from "../editor/accessibility/announcements";
import { useInspectorPosture } from "../editor/chrome/inspector-sheet";
import { joinClassNames } from "../editor/chrome/overlay-state";
import { unionRects } from "../editor/geometry/resize";
import { angleBetweenPoints, resizeRotatedRect, snapRotation } from "../editor/geometry/rotation";
import { rectangleSnapGuides } from "../editor/geometry/snapping";
import type { SnapGuide } from "../editor/geometry/snapping";
import type { GapGuide } from "../editor/geometry/canvas-snapping";
import { useLatestCallback } from "../editor/hooks/latest-callback";
import { isDesktopMac } from "../editor/inspector/color-pick";
import { Fef3a2Value, NotesLinkEditingKind, NotesLinkEditingLh } from "../editor/notes/link-editing";
import { OutlineDcOutlineHandler } from "../editor/outline/dc-outline";
import { pickerCommentFor } from "../editor/picker/bridge";
import { pickerCursorCss, PickerRuntimeScriptTAppAccentConfig } from "../editor/picker/runtime-script";
import { SelectionActionsReplace } from "../editor/selection/actions";
import { boardSelectionItems, emptyBoardSelection, type BoardSelection } from "../editor/selection/canvas-selection";
import { getSessionStripScrollRow } from "../editor/session-strip/reveal";
import { SessionStrip } from "../editor/session-strip/session-strip";
import { useActiveCropElement } from "../editor/session/element-state";
import { shortenLineEnd, SvgArrowsConstant, arrowHeadCenterY as arrowHeadHalfHeight, arrowHeadTipInset, SvgArrowsCss } from "../editor/svg/arrows";
import { constrainLineAngle, SvgDrawingConstant } from "../editor/svg/drawing";
import { useTouchToolbar } from "../editor/toolbar/layout";
import { supportsClickPlacement } from "../editor/tools";
import { vectorToolStateReact as React } from "../editor/vector/tool-state";
import { canvasSnapReferenceLines, canvasSnapReferenceObjects } from "../editor/geometry/canvas-snapping";
import { annotationTransformSnapshot, artboardTransformSnapshot, rotateAnnotationAboutPoint, selectionScaleLimits, selectionTransformMembers, selectionUniformScaleTransform, transformAnnotationBounds, transformArtboardBounds, transformTouchedProperties, translatedSelectionTransform } from "../editor/geometry/selection-transform";
import { annotationBounds, annotationRotation, annotationVisibleBounds, artboardStackOrder, isShapeAnnotation, moveAnnotation, minImageDimension as unusedNoteConstant, defaultTextAnnotationWidth as defaultNoteWidth, replaceDesignArtboards, rotatedAnnotationBounds, updateAnnotationTextStyle, updateShapeColor } from "../platform/file-content";
import { CanvasObjectQuickActions, EditingNoteQuickActions, NoteQuickActions } from "../properties/annotation-quick-actions";
import { hasSelectionQuickActions } from "../properties/selection-quick-actions";
import type { SelectionQuickActionSeed } from "../properties/selection-quick-actions";
import { openCanvasContextMenu, pressCanvasBackground } from "./interaction-layer/canvas-events";
import type { FramePanZoom } from "./frame-gesture-events";
import type { AnnotationInspectorSettings } from "../editor/inspector/annotation";
import type { dropCanvasObjectIntoArtboard, handleFrameElementDragEvent } from "./design-canvas/drag";
import { deriveArtboardSlot } from "./interaction-layer/artboard-slot";
import { ArtboardSlotView, type ArtboardSlotViewProps } from "./interaction-layer/artboard-slot-view";
import { composeSelectedElementComment } from "./interaction-layer/comments";
import { beginBoardDrag, beginHandedOffBoardDrag, canvasDragSequence, resetCanvasDragSequence, subscribeHostDragPointer, updateBoardDrag } from "./interaction-layer/drag";
import type { DragSession } from "./interaction-layer/drag";
import { useImageCropLifecycle, useImageCropState } from "./interaction-layer/image-crop";
import { useCanvasGestures } from "./interaction-layer/gestures";
import { beginCanvasMarquee } from "./interaction-layer/marquee";
import { placePastedImagesOnCanvas, resolvePointerInsertionPoint } from "./interaction-layer/paste";
import type { PendingInsert, PointerPosition } from "./interaction-layer/paste";
import { buildObjectPressHandlers, pressArtboardCover, waitPointerReleaseTravel } from "./interaction-layer/press";
import { toggleArtboardDragCurtain, useArtboardHoverCurtain } from "./interaction-layer/hover-curtain";
import { useArtboardTitleHover } from "./interaction-layer/title-hover";
import { useLinkedArtboards } from "./interaction-layer/linked-artboards";
import { usePreviewMountLifecycle } from "./interaction-layer/preview-lifecycle";
import { renderAnnotationQuickActions, renderCanvasObjects, renderImageCropEditor, renderSelectionQuickActions } from "./interaction-layer/render";
import { beginSelectionGroupResize, runSelectionTransformGesture, trackHandleDragGesture } from "./interaction-layer/resize";
import type { GroupTransformSnapshot } from "./interaction-layer/resize";
import type { CanvasAnnotation } from "../contracts/canvas";
import type { Point, Rectangle } from "../contracts/geometry";
import type { TextFormatState } from "./frame-messages";
import type { FreehandAnnotationDraft, PlacementDraft as CanvasPlacementDraft } from "./interaction-geometry";
import type { ElementMoveGesture, ElementMoveSessions, MoveCommitRequest } from "../contracts/element-move-session";
import type { CanvasObjectDropDrag } from "./design-canvas/drag-types";
import type { CommitResult } from "./design-canvas/drag-types";

/** 画面里实际出现的批注：恢复产物可能带有契约之外的字段（如旧版 title1）。 */
type CanvasLayerAnnotation = Omit<CanvasAnnotation, "kind"> & {
  kind?: string;
  w?: number;
  h?: number;
  css?: Record<string, unknown>;
  video?: unknown;
};
import type { RuntimeAssets } from "../preview/runtime-loading";
import type { ProjectFiles } from "../preview/asset-rewriting";
import type { DeviceChromeLayout } from "./device-chrome-layout";
import type { ReactNode } from "react";
import type { Size } from "../contracts/geometry";
import type { Artboard } from "../contracts/canvas";


type SlotProps = ArtboardSlotViewProps;
type SlotSelection = SlotProps["selection"];
type SlotGestures = SlotProps["gestures"];
type SlotHeader = SlotProps["header"];
type SlotExports = SlotProps["exports"];
type CommentProps = CanvasCommentsProps;

/** 交互层读取的作品清单：画板与批注；其余字段原样透传。 */
interface CanvasLayerManifest {
  artboards: Artboard[];
  annotations?: CanvasLayerAnnotation[];
  [key: string]: unknown;
}

/** 当前元素选中的摘要（快捷操作面板使用）。 */
interface CanvasElementSelection {
  file: string;
  count: number;
  rect: { x: number; y: number; w: number; h: number };
  tids: number[];
  identity: string;
  part?: string;
}

/** 画布上下文菜单的触发点。 */
type MenuPoint = { keyboard?: boolean; x: number; y: number };

/** 画布入口暴露给交互层的操作。 */
interface CanvasActionsRef {
  current: {
    openProps(): void;
    selectTid(tid: number): void;
    setTool(tool: string): void;
  } | null;
}

/** 拖动中的幽灵预览。 */
interface CanvasDragGhost {
  x: number;
  y: number;
  key: string;
  label: string;
  alt?: boolean;
  ghost?: unknown;
  box?: { w: number; h: number; gx: number; gy: number } | null;
}

/** 元素快捷属性面板的回调集合。 */
interface CanvasQuickProps {
  seed?: SelectionQuickActionSeed | null;
  text?: number;
  shape?: number;
  box?: number;
  image?: number;
  other?: number;
  line?: number;
  onApply(changes: unknown, options: unknown): Promise<boolean>;
  onGesture(gesture: unknown): void;
  onEditText?: ((...args: unknown[]) => unknown) | null;
  onReplaceImage?: ((...args: unknown[]) => unknown) | null;
  onCrop?: (() => unknown) | null;
  onReplaceVideo?: (() => unknown) | null;
  findVideo?: (() => Element | null) | null;
  onElementLink?: ((...args: unknown[]) => unknown) | null;
}

interface CanvasInteractionLayerProps {
  manifest: CanvasLayerManifest;
  onManifestChange(manifest: CanvasLayerManifest, pushHistory: boolean): void;
  camera: ViewportStore;
  canvasScaleRef: { current: number };
  assets: RuntimeAssets;
  doc: { content(): { files: ProjectFiles } };
  editing: boolean;
  editable: boolean;
  frameArmed: boolean;
  focusedFile: string | null;
  onFocus(file: string): void;
  onEnterPiece: SlotSelection["onEnterPiece"];
  onFaceDoubleClick: SlotGestures["onFaceDoubleClick"];
  emptyPieces: unknown;
  onContentHull(...args: unknown[]): unknown;
  selectedArtboards: ReadonlySet<string>;
  selectedNotes: ReadonlySet<string>;
  onSelectObjects(selection: BoardSelection, mode: "replace" | "toggle"): void;
  onClearSelection(): void;
  onAddAnnotation(...args: unknown[]): unknown;
  onDeleteAnnotation(...args: unknown[]): unknown;
  onAnnotationCss(...args: unknown[]): unknown;
  onReplaceAnnotationMedia(...args: unknown[]): unknown;
  onOpenPropsPanel(...args: unknown[]): unknown;
  onMarqueeBegin(...args: unknown[]): unknown;
  onElementPress(...args: unknown[]): unknown;
  onCoverPress(...args: unknown[]): unknown;
  onCoverPick(...args: unknown[]): unknown;
  onArmArtboard(...args: unknown[]): unknown;
  onSetMoveCommit: ((request: MoveCommitRequest | CanvasObjectDropDrag) => Promise<CommitResult | null | undefined>) | undefined;
  armedEmpty: unknown;
  onSetMoveSay(message: string): void;
  onPressIntent(...args: unknown[]): unknown;
  pressIntentIs: unknown;
  routeForwardedKey: ((...args: unknown[]) => unknown) | undefined;
  onDragEvent(file: string, dragEvent: Parameters<typeof handleFrameElementDragEvent>[2]): void;
  onBoxEvent(...args: unknown[]): unknown;
  dragGhost: CanvasDragGhost | null;
  onHostDrag(eventType: string, x: number, y: number, isAlt?: boolean, isCtrl?: boolean): void;
  onHostGesturing(...args: unknown[]): unknown;
  dragToast: string | null;
  quickProps: CanvasQuickProps | null;
  onTextFormat(...args: unknown[]): unknown;
  crossFile: import("../properties/selection-quick-actions").CrossFileSelection | null | undefined;
  onArtboardReady(...args: unknown[]): unknown;
  dsVarNames: string[] | undefined;
  onDefinedVars(...args: unknown[]): unknown;
  onArtboardProblems(file: string, messages: string[]): unknown;
  artboardProblems: SlotHeader["artboardProblems"];
  onShowProblems(file: string): unknown;
  artboardNotice: ((file: string) => ReactNode) | null;
  onHandle(...args: unknown[]): unknown;
  onPreviewDropNotice(file: string, video: boolean): void;
  onDuplicateObjects: SlotGestures["onDuplicateObjects"];
  onDropObjectInto(objectDrop: Parameters<typeof dropCanvasObjectIntoArtboard>[1]): boolean;
  onObjectHover(event: { key: string; target: string | null; at: { x: number; y: number; w: number; h: number }; point: { x: number; y: number }; object: { file?: string; note?: string }; ctrl: boolean }): void;
  setMovePieces: unknown;
  onPlayArtboard: SlotHeader["onPlayArtboard"];
  onExpandArtboard: SlotHeader["onExpandArtboard"];
  onExportArtboard: SlotExports["onExportArtboard"];
  onExportArtboardPdf: SlotExports["onExportArtboardPdf"];
  onExportAllArtboardsPdf: SlotExports["onExportAllArtboardsPdf"];
  onExportSelectedArtboardsPdf: SlotExports["onExportSelectedArtboardsPdf"];
  onExportArtboardHtmlZip: SlotExports["onExportArtboardHtmlZip"];
  exportDisabledReason: SlotExports["exportDisabledReason"];
  exportRules: SlotExports["exportRules"];
  onArtboardSettings(...args: unknown[]): unknown;
  onOpenTweaks(...args: unknown[]): unknown;
  onToggleTweaks: SlotHeader["onToggleTweaks"];
  tweaksOpenFile: SlotHeader["tweaksOpenFile"];
  tweakRows: SlotHeader["tweakRows"];
  onTweaksRow(...args: unknown[]): unknown;
  onTweaksDirty(...args: unknown[]): unknown;
  artboardSettings: unknown;
  canvasObject: AnnotationInspectorSettings | null;
  outlineArtboards: unknown;
  presentPropsTick: number;
  onPresentPropsHandled(...args: unknown[]): unknown;
  fullscreenFile: string | null;
  fullscreenBox: { w: number; h: number } | null;
  livePins: ReadonlySet<string> | null;
  inUseFiles: ReadonlySet<string> | null | undefined;
  onRenameArtboard: SlotHeader["onRenameArtboard"];
  onCanvasMenu(...args: unknown[]): unknown;
  renameRef: { current: unknown } | null;
  onPanZoom(...args: unknown[]): unknown;
  streamDragFile: string | null | undefined;
  onRepeatRefused(...args: unknown[]): unknown;
  onHistoryPush(...args: unknown[]): unknown;
  onModelReparsed(...args: unknown[]): unknown;
  onHistoryApply(...args: unknown[]): unknown;
  onHistoryRevoke(...args: unknown[]): unknown;
  onHistoryDrop(...args: unknown[]): unknown;
  onTweakEdit(...args: unknown[]): unknown;
  sessionEpoch: number;
  actionsRef: CanvasActionsRef;
  elementSelection: CanvasElementSelection | null;
  selectedTidsByFile: Readonly<Record<string, readonly number[]>> | null | undefined;
  selectedRectsByFile: Readonly<Record<string, { x: number; y: number; w: number; h: number }>> | null | undefined;
  onSelectionEvent(...args: unknown[]): unknown;
  onSelectionSeq(...args: unknown[]): unknown;
  exitGuardRef: { current: unknown };
  textEditOpenRef: { current: unknown };
  settleSessionRef: { current: unknown };
  commitOpenTextEditRef: { current: unknown };
  onSessionDirtyChange(...args: unknown[]): unknown;
  onEditInput(...args: unknown[]): unknown;
  onLocalEdit(...args: unknown[]): unknown;
  onUndoStack(...args: unknown[]): unknown;
  onToolChange(...args: unknown[]): unknown;
  toolResetTick: number;
  armedTool: string | null | undefined;
  keyboard: SlotHeader["keyboardController"] & { inside: string | null };
  onDrawArtboard(...args: unknown[]): unknown;
  onImageDrop(items: File[], x: number, y: number, operation?: string, file?: string, detail?: unknown, argument?: unknown): void;
  onPlaceTool(...args: unknown[]): unknown;
  onAddShape(...args: unknown[]): unknown;
  onAddPen(...args: unknown[]): unknown;
  onPlaceBlocked(...args: unknown[]): unknown;
  placeRequest: { file: string } | null;
  onPlaceHandled(...args: unknown[]): unknown;
  onOpenFile(...args: unknown[]): unknown;
  onRevealComment: CommentProps["onReveal"];
  onCommentsController: ((controller: CommentsController | null) => void) | undefined;
  onCommenting: ((commenting: boolean) => void) | undefined;
  artboardLandingRef?: { current: unknown } | null;
  artboards?: unknown;
  artboardOverlay?: (file: string, box: Size | null) => ReactNode;
  boards?: unknown;
  box?: unknown;
  commentDocumentRef: { readonly current: CommentManifest };
  coverFiles?: unknown;
  cursor?: unknown;
  elementPasteSnapshotRef?: { current: unknown } | null;
  file?: unknown;
  fullFile?: unknown;
  ghostPage?: string;
  glyphScale?: unknown;
  handlesRef?: unknown;
  hidden?: unknown;
  onWorldPointer?: ((x: number, y: number) => void) | undefined;
  onPagePointer?: ((file: string, x: number, y: number) => void) | undefined;
  onPageScroll?: ((file: string, x: number, y: number) => void) | undefined;
  pageId?: unknown;
  pastePointRef?: { current: unknown } | null;
  pendingBoards?: PendingBoard[] | null;
  pendingPictures?: { x: number; y: number; w: number; h: number; url: string; key: string }[] | null;
  phoneCanvasRunsNothing?: boolean;
  scale?: unknown;
  scroll?: unknown;
  selectedNoteIds?: unknown;
  store?: unknown;
  surface?: unknown;
  toLocal?: unknown;
  turnBusy?: boolean;
  viewSettled?: unknown;
  worldOverlay?: ReactNode;
  guidesVisible?: boolean;
  inspect: boolean;
  enteredFile: string | null;
  playingFile: string | null;
  phone: boolean;
  deviceChrome: DeviceChromeLayout | null;
  elementMenuHidden: boolean;
  showComments: boolean;
  onEditComment: ((threadId: string) => void) | undefined;
  pageKey: string;
  artboardPicking: boolean;
}

/**
 * 画布交互层：渲染画板槽位、选择框、拖放与评论覆盖层。
 * 输入见 CanvasInteractionLayerProps；不抛错，失败通过画Toast/宿主通道反馈。
 */
function CanvasInteractionLayer(props: CanvasInteractionLayerProps) {
  useUiLocale();
  let {
      manifest: manifest,
      onManifestChange: onManifestChange,
      camera: camera,
      canvasScaleRef: canvasScaleRef,
      assets: assets,
      doc: doc,
      editing: editing,
      editable: editable,
      inspect = false,
      frameArmed: frameArmed,
      focusedFile: focusedFile,
      onFocus: onFocus,
      enteredFile = null,
      onEnterPiece: onEnterPiece,
      onFaceDoubleClick: onFaceDoubleClick,
      emptyPieces: emptyPieces,
      onContentHull: onContentHull,
      selectedArtboards: selectedArtboards,
      selectedNotes: selectedNotes,
      onSelectObjects: onSelectObjects,
      onClearSelection: onClearSelection,
      onAddAnnotation: onAddAnnotation,
      onDeleteAnnotation: onDeleteAnnotation,
      onAnnotationCss: onAnnotationCss,
      onReplaceAnnotationMedia: onReplaceAnnotationMedia,
      onOpenPropsPanel: onOpenPropsPanel,
      onMarqueeBegin: onMarqueeBegin,
      onElementPress: onElementPress,
      onCoverPress: onCoverPress,
      onCoverPick: onCoverPick,
      onArmArtboard: onArmArtboard,
      onSetMoveCommit: onSetMoveCommit,
      armedEmpty: armedEmpty,
      onSetMoveSay: onSetMoveSay,
      onPressIntent: onPressIntent,
      pressIntentIs: pressIntentIs,
      routeForwardedKey: routeForwardedKey,
      onDragEvent: onDragEvent,
      onBoxEvent: onBoxEvent,
      dragGhost: dragGhost,
      onHostDrag: onHostDrag,
      onHostGesturing: onHostGesturing,
      dragToast: dragToast,
      quickProps: quickProps,
      onTextFormat: onTextFormat,
      crossFile: crossFile,
      onArtboardReady: onArtboardReady,
      dsVarNames: dsVarNames,
      onDefinedVars: onDefinedVars,
      onArtboardProblems: onArtboardProblems,
      artboardProblems: artboardProblems,
      onShowProblems: onShowProblems,
      artboardNotice: artboardNotice,
      onHandle: onHandle,
      onPreviewDropNotice: onPreviewDropNotice,
      onDuplicateObjects: onDuplicateObjects,
      onDropObjectInto: onDropObjectInto,
      onObjectHover: onObjectHover,
      setMovePieces: setMovePieces,
      onPlayArtboard: onPlayArtboard,
      playingFile = null,
      onExpandArtboard: onExpandArtboard,
      onExportArtboard: onExportArtboard,
      onExportArtboardPdf: onExportArtboardPdf,
      onExportAllArtboardsPdf: onExportAllArtboardsPdf,
      onExportSelectedArtboardsPdf: onExportSelectedArtboardsPdf,
      onExportArtboardHtmlZip: onExportArtboardHtmlZip,
      exportDisabledReason: exportDisabledReason,
      exportRules: exportRules,
      onArtboardSettings: onArtboardSettings,
      onOpenTweaks: onOpenTweaks,
      onToggleTweaks: onToggleTweaks,
      tweaksOpenFile: tweaksOpenFile,
      tweakRows: tweakRows,
      onTweaksRow: onTweaksRow,
      onTweaksDirty: onTweaksDirty,
      artboardSettings: artboardSettings,
      canvasObject: canvasObject,
      outlineArtboards: outlineArtboards,
      presentPropsTick: presentPropsTick,
      onPresentPropsHandled: onPresentPropsHandled,
      fullscreenFile: fullscreenFile,
      phone = false,
      fullscreenBox: fullscreenBox,
      deviceChrome,
      livePins: livePins,
      inUseFiles: inUseFiles,
      onRenameArtboard: onRenameArtboard,
      onCanvasMenu: onCanvasMenu,
      renameRef: renameRef,
      onPanZoom: onPanZoom,
      streamDragFile: streamDragFile,
      onRepeatRefused: onRepeatRefused,
      onHistoryPush: onHistoryPush,
      onModelReparsed: onModelReparsed,
      onHistoryApply: onHistoryApply,
      onHistoryRevoke: onHistoryRevoke,
      onHistoryDrop: onHistoryDrop,
      onTweakEdit: onTweakEdit,
      sessionEpoch: sessionEpoch,
      actionsRef: actionsRef,
      elementMenuHidden = false,
      elementSelection: elementSelection,
      selectedTidsByFile: selectedTidsByFile,
      selectedRectsByFile: selectedRectsByFile,
      onSelectionEvent: onSelectionEvent,
      onSelectionSeq: onSelectionSeq,
      exitGuardRef: exitGuardRef,
      textEditOpenRef: textEditOpenRef,
      settleSessionRef: settleSessionRef,
      commitOpenTextEditRef: commitOpenTextEditRef,
      onSessionDirtyChange: onSessionDirtyChange,
      onEditInput: onEditInput,
      onLocalEdit: onLocalEdit,
      onUndoStack: onUndoStack,
      onToolChange: onToolChange,
      toolResetTick: toolResetTick,
      armedTool: armedTool,
      keyboard: keyboardController,
      onDrawArtboard: onDrawArtboard,
      onImageDrop: onImageDrop,
      onPlaceTool: onPlaceTool,
      onAddShape: onAddShape,
      onAddPen: onAddPen,
      onPlaceBlocked: onPlaceBlocked,
      placeRequest: placeRequest,
      onPlaceHandled: onPlaceHandled,
      onOpenFile: onOpenFile,
      onRevealComment: onRevealComment,
      onCommentsController: onCommentsController,
      onCommenting: onCommenting,
      showComments,
      onEditComment,
      pageKey = "",
      artboardPicking = false,
    } = props,
    isNotArtboardPicking = !artboardPicking,
    entry = camera.get(),
    artboardHandlesRef = (0, React.useRef)(new Map()),
    registerArtboardHandle = useLatestCallback(
      (file: string, handle: unknown, handleMeta: unknown) => {
        handle
          ? artboardHandlesRef.current.set(file, handle)
          : artboardHandlesRef.current.delete(file);
        onHandle(file, handle, handleMeta);
      },
    ),
    [commentsController, setCommentsController] = (0, React.useState)<CommentsController | null>(
      null,
    ),
    commentsControllerRef = (0, React.useRef)(commentsController);
  commentsControllerRef.current = commentsController;
  let composeElementComment =
      commentsController && !crossFile && elementSelection?.tids?.length
        ? (...args: unknown[]) => ((composeSelectedElementComment) as (...args: unknown[]) => unknown)({ get clientToCanvasPoint() { return clientToCanvasPoint; }, get camera() { return camera; }, get elementSelection() { return elementSelection; }, get manifest() { return manifest as CommentManifest; }, get artboardHandlesRef() { return artboardHandlesRef; }, get focusedContentRect() { return focusedContentRect; }, get commentsController() { return commentsController; }, get canvasRootRef() { return canvasRootRef; } }, ...args)
        : null,
    composeNoteComment = commentsController
      ? (noteId: string, noteElement: HTMLElement) => {
          noteElement.focus({
            preventScroll: true,
          });
          let noteAnchor = serializeDesignCommentAnchor({
              kind: "note",
              id: noteId,
            }),
            note = (manifest.annotations ?? []).find(
              (annotation: CanvasLayerAnnotation) => annotation.id === noteId,
            ),
            bounds = noteElement.getBoundingClientRect();
          noteAnchor &&
            commentsController
              .compose(
                noteAnchor,
                {
                  x: bounds.left + (window).scrollX,
                  y: bounds.bottom + 48 + (window).scrollY,
                },
                {
                  label: commentAnchorShortLabel({
                    kind: "note",
                    note: note ?? {
                      text: "",
                    },
                  }),
                },
              )
              .catch(() => {});
        }
      : null,
    canvasRootRef = (0, React.useRef)<HTMLDivElement | null>(null),
    [measuredNoteSizes, setMeasuredNoteSizes] = (0,
    React.useState)<Record<string, { w: number; h: number }>>({}),
    getAnnotationWidth = (0, React.useCallback)(
      (source: CanvasLayerAnnotation | CommentNote): number =>
        isShapeAnnotation(source)
          ? annotationBounds(source).w
          : source.kind === "title1"
            ? (measuredNoteSizes[source.id]?.w ??
              NotesLinkEditingKind(source))
            // 运行时保证：便签宽度在解析层写入数字，恢复产物里的可选字段此时已有值。
            : source.w!,
      [measuredNoteSizes],
    ),
    artboardOrderRef = (0, React.useRef)<string[]>([]),
    stackedArtboards = artboardStackOrder(
      artboardOrderRef.current,
      manifest.artboards,
    );
  (0, React.useLayoutEffect)(() => {
    artboardOrderRef.current = stackedArtboards.map(
      (item: { spec: { file: string } }) => item.spec.file,
    );
  });
  let entries = new Map<string, number>(
      stackedArtboards
        .filter((item: { spec: { file: string; frameless?: boolean } }) => item.spec.frameless !== true)
        .map(
          (item: { spec: { file: string } }, index: number) => [
            item.spec.file,
            index,
          ] as const,
        ),
    ),
    inspectorPosture = useInspectorPosture(),
    hasTouchToolbar = useTouchToolbar(),
    isInspectorSheet = inspectorPosture === "sheet" && !hasTouchToolbar,
    canEditCanvas = editing && fullscreenFile == null,
    canEditCanvasRef = (0, React.useRef)(canEditCanvas);
  canEditCanvasRef.current = canEditCanvas;
  let focusedContentRect = focusedArtboardContentRect(
      manifest.artboards,
      fullscreenFile,
      fullscreenBox,
    ),
    isPhoneCanvas = phone && fullscreenFile == null,
    isCanvasInteractive =
      canEditCanvas || (!isPhoneCanvas && inspect && fullscreenFile == null),
    isCanvasInteractiveRef = (0, React.useRef)(isCanvasInteractive);
  isCanvasInteractiveRef.current = isCanvasInteractive;
  let shouldDelayArtboardMount = (artboard: Artboard) =>
      isPhoneCanvas &&
      shouldDelayPreviewMount(artboard, {
        editing: canEditCanvas,
        runsNothing: props.phoneCanvasRunsNothing === true,
      }),
    shouldDelayMountForFile = (file: string) => {
      let artboard =
        file == null
          ? undefined
          : manifest.artboards.find(
              (item: { file: string }) => item.file === file,
            );
      return artboard != null && shouldDelayArtboardMount(artboard);
    },
    overBudgetPreviewFile =
      isPhoneCanvas
        ? (limitMountedPreviewPixels(
            [...(livePins ?? [])],
            [canEditCanvas ? focusedFile : null, playingFile],
            manifest.artboards,
            props.phoneCanvasRunsNothing === true ? 0 : 15e5,
          ).find(
            (file: string) => livePins?.has(file) !== true,
          ) ?? null)
        : null,
    selectedTidsByFileRef = (0, React.useRef)(
      selectedTidsByFile,
    );
  selectedTidsByFileRef.current = selectedTidsByFile;
  let [isTouchPointer, setIsTouchPointer] = (0,
    React.useState)(false),
    coverPressRef = (0, React.useRef)<Promise<void> | null>(null),
    [hasPressedSinceSelection, setHasPressedSinceSelection] = (0,
    React.useState)(false);
  (0, React.useEffect)(() => {
    setHasPressedSinceSelection(false);
  }, [selectedArtboards, selectedNotes, selectedTidsByFile]);
  const { cancelHoverCurtain, scheduleHoverCurtain } = useArtboardHoverCurtain({
    artboardHandlesRef, selectedTidsByFileRef, canEditCanvas, armedTool,
    focusedFile, fullscreenFile, playingFile, isTouchPointer, selectedArtboards,
  });
  let cameraRef = (0, React.useRef)(camera);
  cameraRef.current = camera;
  (0, React.useLayoutEffect)(
    () => camera.paint(),
  );
  let usesCameraPortal = phone,
    [artboardsPortalHost, setArtboardsPortalHost] = (0,
    React.useState)<HTMLElement | null>(null),
    portalPlacementsRef = (0, React.useRef)<Map<string, { el: HTMLElement; x: number; y: number }>>(new Map()),
    applyPortalTransform = (placement: { el: HTMLElement; x: number; y: number }) => {
      let cameraState = camera.get();
      placement.el.style.transform =
        "translate(" +
        String((placement.x - cameraState.x) * cameraState.scale) +
        "px, " +
        String((placement.y - cameraState.y) * cameraState.scale) +
        "px) scale(" +
        String(cameraState.scale) +
        ")";
    },
    [artboardHeaderThemes, setArtboardHeaderThemes] = (0,
    React.useState)<Map<string, ArtboardHeaderTheme | null>>(() => new Map()),
    headerThemeRequestedRef = (0, React.useRef)<Set<string>>(new Set()),
    loadHeaderTheme = useLatestCallback(
      (file: string) => {
        let handle = artboardHandlesRef.current.get(file),
          fileContent = doc.content().files[file];
        !handle ||
          headerThemeRequestedRef.current.has(file) ||
          (typeof fileContent == "string" &&
            fileContent.length > quickActionImagePreviewMaxBytes) ||
          (headerThemeRequestedRef.current.add(file),
          handle.pageFill().then(
            (pageFillColor: unknown) => {
              let headerTheme = artboardHeaderTheme(
                pageFillColor,
              );
              setArtboardHeaderThemes(
                (themes: Map<string, ArtboardHeaderTheme | null>) =>
                  themes.has(file) && themes.get(file)?.bg === headerTheme?.bg
                    ? themes
                    : new Map(themes).set(file, headerTheme),
              );
            },
            () => {},
          ));
      },
    ),
    [expandingFile, setExpandingFile] = (0,
    React.useState)<string | null>(null),
    expandingSeenFullscreenRef = (0, React.useRef)(false);
  (0, React.useEffect)(() => {
    if (expandingFile == null) return void (expandingSeenFullscreenRef.current = false);
    let clearExpandingFile = () =>
        setExpandingFile(
          (file: string | null): string | null => (file === expandingFile ? null : file),
        ),
      isFullscreenTarget = fullscreenFile === expandingFile;
    if (!isFullscreenTarget && expandingSeenFullscreenRef.current) return clearExpandingFile();
    isFullscreenTarget && (expandingSeenFullscreenRef.current = true);
    let clearTimer = (window).setTimeout(
        clearExpandingFile,
        isFullscreenTarget ? 400 : 2e3,
      ),
      clearFrame = isFullscreenTarget
        ? requestAnimationFrame(() => {
            (window).clearTimeout(clearTimer);
            clearTimer = (window).setTimeout(clearExpandingFile, 400);
          })
        : 0;
    return () => {
      (window).clearTimeout(clearTimer);
      clearFrame && cancelAnimationFrame(clearFrame);
    };
  }, [expandingFile, fullscreenFile]);
  (0, React.useEffect)(
    () =>
      expandingFile == null
        ? undefined
        : preventTouchScroll(canvasRootRef.current),
    [expandingFile],
  );
  let [chromePortalHost, setChromePortalHost] = (0,
    React.useState)<HTMLElement | null>(null),
    transformTargetsRef = (0, React.useRef)<Set<HTMLElement>>(new Set()),
    registerTransformTarget = (element: HTMLElement | null) => {
      if (element) {
        transformTargetsRef.current.add(element);
        element.style.transform = viewportTransformCss(
          camera.get(),
        );
        return () => {
          transformTargetsRef.current.delete(element);
        };
      }
    },
    syncTransforms = useLatestCallback(() => {
      portalPlacementsRef.current.forEach(applyPortalTransform);
      let transformCss = viewportTransformCss(camera.get());
      transformTargetsRef.current.forEach((element: HTMLElement) => {
        element.style.transform = transformCss;
      });
    }),
    [objectsPortalHost, setObjectsPortalHost] = (0,
    React.useState)<HTMLElement | null>(null),
    annotationUnderCacheRef = (0, React.useRef)<Map<string, boolean>>(new Map()),
    isAnnotationUnder = (source: CanvasLayerAnnotation) => {
      if (!usesCameraPortal || !isShapeAnnotation(source)) return false;
      let cachedUnder =
          activeGesturesRef.current.size > 0
            ? annotationUnderCacheRef.current.get(source.id)
            : undefined,
        hasFilter =
          (source.kind === "image" && source.video !== undefined) ||
          ("css" in source &&
            (source.css?.filter !== undefined ||
              source.css?.["backdrop-filter"] !== undefined)),
        annotationRect = annotationBounds(source),
        isUnder =
          cachedUnder ??
          (!hasFilter &&
            !selectedNotes.has(source.id) &&
            annotationRect.w * annotationRect.h > 5e5);
      annotationUnderCacheRef.current.set(source.id, isUnder);
      return isUnder;
    },
    [notesPortalHost, setNotesPortalHost] = (0,
    React.useState)<HTMLElement | null>(null),
    wrapInCameraPortal = (portalKey: string, children: ReactNode) =>
      usesCameraPortal ? (
        <ConditionalPortal key={portalKey} on={true} to={notesPortalHost}>
          <div
            ref={registerTransformTarget}
            className={"absolute left-0 top-0 h-0 w-0"}
            style={{
              transformOrigin: "0 0",
            }}
          >
            {children}
          </div>
        </ConditionalPortal>
      ) : (
        children
      ),
    registerPortalPlacement =
      (file: string, x: number, y: number) =>
      (element: HTMLDivElement | null) => {
        if (!element) return;
        let state = {
          el: element,
          x: x,
          y: y,
        };
        portalPlacementsRef.current.set(file, state);
        applyPortalTransform(state);
        return () => {
          portalPlacementsRef.current.delete(file);
        };
      };
  (0, React.useLayoutEffect)(() => {
    usesCameraPortal && syncTransforms();
  });
  (0, React.useEffect)(
    () => (usesCameraPortal ? camera.subscribe(syncTransforms) : undefined),
    [camera, usesCameraPortal, syncTransforms],
  );
  let fullscreenFileRef = (0, React.useRef)(
    fullscreenFile,
  );
  fullscreenFileRef.current = fullscreenFile;
  let playingFileRef = (0, React.useRef)(
    playingFile,
  );
  playingFileRef.current = playingFile;
  let selectionRef = (0, React.useRef)({
    files: selectedArtboards,
    notes: selectedNotes,
  });
  selectionRef.current = {
    files: selectedArtboards,
    notes: selectedNotes,
  };
  let mountedPreviewsRef = (0, React.useRef)(
      new Set<string>(),
    ),
    singleSelectedNoteId =
      selectedNotes.size === 1 && selectedArtboards.size === 0
        ? [...selectedNotes][0]
        : null,
    selectArtboard = useLatestCallback(
      (file: string, isToggle?: boolean) =>
        onSelectObjects(
          boardSelectionItems({
            file: file,
          }),
          isToggle ? "toggle" : "replace",
        ),
    ),
    onSelectObjectsRef = (0, React.useRef)(
      onSelectObjects,
    );
  onSelectObjectsRef.current = onSelectObjects;
  let isTouchSelectionTarget = (event: PointerEvent) => {
      if (event.pointerType !== "touch" || !(event.target instanceof Element))
        return false;
      let ancestor = event.target.closest("[data-mega-chrome]");
      switch (ancestor?.getAttribute("data-mega-chrome")) {
        case "set-box-pad":
          return true;
        case "focus-overlay":
        case "face-overlay":
        case "set-overlay":
        case "title": {
          if (
            ancestor.getAttribute("data-mega-chrome") !== "title" &&
            !ancestor.hasAttribute("data-mega-piece")
          )
            return true;
          let artboardFile = ancestor
            .closest("[data-mega-artboard]")
            ?.getAttribute("data-mega-artboard");
          return isTouchSelectionStart(
            event.pointerType,
            artboardFile != null && selectionRef.current.files.has(artboardFile),
          );
        }
        case "annotation":
          return isTouchSelectionStart(
            event.pointerType,
            selectionRef.current.notes.has(
              ancestor.getAttribute("data-mega-annotation") ?? "",
            ),
          );
        default:
          return false;
      }
    },
    shouldPanFromTarget = (event: PointerEvent) => {
      if (!(event.target instanceof Element)) return true;
      let ancestor = event.target.closest("[data-mega-chrome]");
      return ancestor == null
        ? true
        : ancestor.getAttribute("data-mega-chrome") === "comments"
          ? prefersDragGesture(event, !!commentsControllerRef.current?.areas)
          : !canEditCanvasRef.current &&
              ancestor.getAttribute("data-mega-chrome") === "annotation"
            ? true
            : isTouchSelectionTarget(event);
    },
    isHandToolActive = () =>
      armedToolRef.current === "hand" && !isCanvasInertRef.current,
    isContextMenuPointerEvent = (event: PointerEvent) =>
      isCanvasContextMenuPointer({
        pointerType: event.pointerType,
        button: event.button,
        chrome:
          event.target instanceof Element
            ? event.target
                .closest("[data-mega-chrome]")
                ?.getAttribute("data-mega-chrome")
            : null,
      }),
    isPanPointerEvent = (event: PointerEvent) =>
      event.button === 1 ||
      isContextMenuPointerEvent(event) ||
      (event.button === 0 &&
        isHandToolActive() &&
        event.target instanceof Element &&
        event.target.hasAttribute("data-mega-pan-blanket")),
    shouldStartMarquee = (event: PointerEvent) =>
      shouldBeginCanvasMarquee({
        pointerType: event.pointerType,
        button: event.button,
        tool: armedToolRef.current,
        bare:
          event.target === canvasRootRef.current ||
          (event.target instanceof Element &&
            event.target.getAttribute("data-mega-chrome") === "set-box-pad"),
      }),
    isPlacementPointerEvent = (event: PointerEvent) =>
      ((armedToolRef.current === "frame" ||
        armedToolRef.current === "note" ||
        supportsClickPlacement(armedToolRef.current)) &&
        (!(event.target instanceof Element) ||
          event.target.closest("[data-mega-chrome]") == null)) ||
      (armedToolRef.current === "draw" &&
        onAddPenRef.current != null &&
        event.target instanceof Element &&
        event.target.closest("[data-mega-chrome], [data-mega-artboard]") ==
          null);
  (0, React.useEffect)(() => {
    let current = canvasRootRef.current;
    if (!current) return;
    let panZoomBinding = installCanvasPanZoom_binding({
      element: current,
      getView: () => cameraRef.current.get(),
      setView: (view: Viewport) => {
        fullscreenFileRef.current || cameraRef.current.set(view);
      },
      limits: viewportScaleLimits,
      panSecondaryButton: true,
      shouldPan: (event: PointerEvent) =>
        fullscreenFileRef.current == null &&
        !activeGesturesRef.current.has("marquee") &&
        (event.button !== 2 || isContextMenuPointerEvent(event)) &&
        (claimSpacePan() ||
          isPanPointerEvent(event) ||
          (!isPlacementPointerEvent(event) && !shouldStartMarquee(event) && shouldPanFromTarget(event))),
      allowNativeScroll: (event: WheelEvent) => {
        let scrollElement =
          event.target instanceof Element
            ? event.target.closest("[data-note-scroll]")
            : null;
        return !scrollElement ||
          Math.abs(event.deltaY) < Math.abs(event.deltaX) ||
          getComputedStyle(scrollElement).overflowY !== "auto"
          ? false
          : event.deltaY < 0
            ? scrollElement.scrollTop > 0
            : scrollElement.scrollTop + scrollElement.clientHeight <
              scrollElement.scrollHeight - 1;
      },
    });
    return () => panZoomBinding.destroy();
  }, []);
  let isWheelingRef = (0, React.useRef)(false),
    wheelStartRef = (0, React.useRef)<number | null>(null),
    markWheelingRef = (0, React.useRef)(
      () => {},
    );
  (0, React.useEffect)(() => {
    let current = canvasRootRef.current;
    if (!current) return;
    let wheelTimer: ReturnType<typeof setTimeout> | null = null,
      markWheeling = () => {
        isWheelingRef.current || (wheelStartRef.current = performance.now());
        isWheelingRef.current = true;
        wheelTimer != null && clearTimeout(wheelTimer);
        wheelTimer = setTimeout(() => {
          wheelTimer = null;
          isWheelingRef.current = false;
          wheelStartRef.current = null;
        }, 280);
      };
    markWheelingRef.current = markWheeling;
    current.addEventListener("wheel", markWheeling, {
      capture: true,
      passive: true,
    });
    return () => {
      wheelTimer != null && clearTimeout(wheelTimer);
      current.removeEventListener("wheel", markWheeling, true);
    };
  }, []);
  let onPanZoomRef = (0, React.useRef)(
    onPanZoom,
  );
  onPanZoomRef.current = onPanZoom;
  let handlePanZoom = (0, React.useCallback)(
      (view: string, change: FramePanZoom) => {
        let isHandled = onPanZoomRef.current?.(view, change) === true;
        isHandled &&
          (change.dx !== 0 ||
            change.dy !== 0 ||
            (change.pinch && change.dz !== 0)) &&
          markWheelingRef.current();
        return isHandled;
      },
      [],
    ),
    dragSessionRef = (0, React.useRef)<DragSession | null>(null),
    dragReleaseRef = (0, React.useRef)<(() => void) | null>(null),
    [snapGuides, setSnapGuides] = (0,
    React.useState)<SnapGuide[] | null>(null),
    [gapGuides, setGapGuides] = (0,
    React.useState)<GapGuide[] | null>(null),
    [dragPreviewItems, setDragPreviewItems] = (0,
    React.useState)<{ x: number; y: number; w: number; h: number }[] | null>(null),
    [notePlacement, setNotePlacement] = (0,
    React.useState)<{ x: number; y: number } | null>(null),
    noteVariant = useNoteVariant();
  (0, React.useEffect)(() => {
    armedTool !== "note" && setNotePlacement(null);
  }, [armedTool]);
  let [pointerGhost, setPointerGhost] = (0,
    React.useState)<Rectangle | null>(null),
    backgroundPressRef = (0, React.useRef)(false),
    [shapeDraft, setShapeDraft] = (0,
    React.useState)<(Omit<CanvasPlacementDraft, "tool"> & { tool: string | null | undefined; onCanvas: boolean }) | null>(null),
    [frameDraft, setFrameDraft] = (0,
    React.useState)<FreehandAnnotationDraft | null>(null),
    onAddPenRef = (0, React.useRef)(onAddPen);
  onAddPenRef.current = onAddPen;
  let armedToolRef = (0, React.useRef)(
    armedTool,
  );
  armedToolRef.current = armedTool;
  let [isMarqueeActive, setIsMarqueeActive] = (0,
    React.useState)(false),
    marqueeRectRef = (0, React.useRef)<Rectangle | null>(null),
    marqueeElementRef = (0, React.useRef)<HTMLElement | null>(null),
    setMarqueeElement = (0, React.useCallback)(
      (element: HTMLElement | null) => {
        marqueeElementRef.current = element;
        applyElementRectStyle(element, marqueeRectRef.current);
      },
      [],
    ),
    marqueeStateRef = (0, React.useRef)<(() => void) | null>(null),
    clientToCanvasPoint = (
      clientX: number,
      clientY: number,
      rect: DOMRect,
    ) => {
      let cameraState = camera.get();
      return {
        x: cameraState.x + (clientX - rect.left) / cameraState.scale,
        y: cameraState.y + (clientY - rect.top) / cameraState.scale,
      };
    },
    waitPointerRelease = (...args: Parameters<typeof waitPointerReleaseTravel> extends [unknown, ...infer Rest] ? Rest : never) => (waitPointerReleaseTravel)({ get canvasRootRef() { return canvasRootRef; } }, ...args),
    pressArtboardCoverBound = (...args: Parameters<typeof pressArtboardCover> extends [unknown, ...infer Rest] ? Rest : never) => (pressArtboardCover)({ get waitPointerRelease() { return waitPointerRelease; }, get beginMarquee() { return beginMarquee; }, get beginBoardDragBound() { return beginBoardDragBound; }, get beginElementMove() { return beginElementMove; }, get onArmArtboard() { return onArmArtboard; }, get onCoverPick() { return onCoverPick; }, get onCoverPress() { return onCoverPress; }, get onElementPress() { return onElementPress; }, get onFocus() { return onFocus; }, get onPressIntent() { return onPressIntent; }, get onSelectObjects() { return onSelectObjects; }, get onSetMoveCommit() { return onSetMoveCommit; }, get pressIntentIs() { return pressIntentIs; }, get artboardHandlesRef() { return artboardHandlesRef; }, get setHeldCover() { return setHeldCover; }, get selectedTidsByFileRef() { return selectedTidsByFileRef; }, get coverPressRef() { return coverPressRef; }, get selectionRef() { return selectionRef; }, get selectArtboard() { return selectArtboard; }, get onMarqueeBeginRef() { return onMarqueeBeginRef; } }, ...args),
    onMarqueeBeginRef = (0, React.useRef)(
      /* 画布在 picking 时把该回调传成 undefined，所以 ref 可空；回调参数只有可选 toggle。 */
      onMarqueeBegin as ((toggle?: boolean) => unknown) | null,
    );
  onMarqueeBeginRef.current = onMarqueeBegin;
  let beginMarquee = (...args: Parameters<typeof beginCanvasMarquee> extends [unknown, ...infer Rest] ? Rest : never) => (beginCanvasMarquee)({ get clientToCanvasPoint() { return clientToCanvasPoint; }, get trackGesture() { return trackGesture; }, get manifestRef() { return manifestRef; }, get canEditCanvasRef() { return canEditCanvasRef; }, get artboardHandlesRef() { return artboardHandlesRef; }, get annotationBoxRef() { return annotationBoxRef; }, get cameraRef() { return cameraRef; }, get selectionRef() { return selectionRef; }, get onSelectObjectsRef() { return onSelectObjectsRef; }, get setIsMarqueeActive() { return setIsMarqueeActive; }, get marqueeRectRef() { return marqueeRectRef; }, get marqueeElementRef() { return marqueeElementRef; }, get canvasRootRef() { return canvasRootRef; }, get marqueeStateRef() { return marqueeStateRef; }, get onMarqueeBeginRef() { return onMarqueeBeginRef; } }, ...args),
    handleDragEvent = (0, React.useCallback)(
      (file: string, dragEvent: Omit<Parameters<CanvasInteractionLayerProps["onDragEvent"]>[1], "type"> & { type: "arm" | "disarm" | "exit" | "move" | "finish" | "cancel" | "drop" }) => {
        if (dragEvent.type === "drop") {
          let artboard = manifestRef.current.artboards.find(
              (item: { file: string }) => item.file === file,
            ),
            surfaceRect = canvasRootRef.current?.getBoundingClientRect();
          if (artboard && surfaceRect) {
            let cameraState = camera.get(),
              screenX =
                (artboard.x + dragEvent.x - cameraState.x) * cameraState.scale +
                surfaceRect.left,
              screenY =
                (artboard.y + dragEvent.y - cameraState.y) * cameraState.scale +
                surfaceRect.top;
            if (
              screenX < surfaceRect.left ||
              screenX > surfaceRect.right ||
              screenY < surfaceRect.top ||
              screenY > surfaceRect.bottom
            ) {
              onDragEvent?.(
                file,
                { type: "cancel", key: dragEvent.key } as Parameters<
                  CanvasInteractionLayerProps["onDragEvent"]
                >[1],
              );
              return;
            }
          }
        }
        onDragEvent?.(
          file,
          dragEvent as Parameters<CanvasInteractionLayerProps["onDragEvent"]>[1],
        );
      },
      [onDragEvent, camera],
    ),
    onHostDragRef = (0, React.useRef)(onHostDrag);
  onHostDragRef.current = onHostDrag;
  (0, React.useEffect)((...args: Parameters<typeof subscribeHostDragPointer> extends [unknown, ...infer Rest] ? Rest : never) => (subscribeHostDragPointer)({ get clientToCanvasPoint() { return clientToCanvasPoint; }, get streamDragFile() { return streamDragFile; }, get canvasRootRef() { return canvasRootRef; }, get onHostDragRef() { return onHostDragRef; } }, ...args), [streamDragFile]);
  let isEventInsideTarget = (event: { target: EventTarget | null; currentTarget: Element }) =>
      event.target instanceof Node &&
      event.currentTarget.contains(event.target),
    {
      held: spaceHeld,
      heldRef: spaceHeldRef,
      claimPan: claimSpacePan,
    } = useSpacePanKeyboard(),
    titleHover = useArtboardTitleHover(),
    { hoveredFile, setHoveredFile, titleHoverRef, trackTitleHover, isPointerAboveOtherTitle } = titleHover,
    [chromeSlots, setChromeSlots] = (0,
    React.useState)<Map<string, HTMLElement>>(new Map()),
    chromeSlotRefs = (0, React.useRef)<Map<string, (slot: HTMLElement | null) => void>>(new Map()),
    getChromeSlotRef = (file: string) => {
      let slotRef = chromeSlotRefs.current.get(file);
      slotRef ||
        ((slotRef = (slot: HTMLElement | null) =>
          setChromeSlots((slots: Map<string, HTMLElement>) => {
            if ((slots.get(file) ?? null) === slot) return slots;
            let nextSlots = new Map(slots);
            slot ? nextSlots.set(file, slot) : nextSlots.delete(file);
            return nextSlots;
          })),
        chromeSlotRefs.current.set(file, slotRef));
      return slotRef;
    },
    [renamingFile, setRenamingFile] = (0,
    React.useState)<string | null>(null),
    renameCancelledRef = (0, React.useRef)(false),
    startRename = (file: string) => {
      renameCancelledRef.current = false;
      setRenamingFile(file);
    };
  renameRef && (renameRef.current = startRename);
  let handleCanvasMenu = useLatestCallback(
      (menuTarget: { kind: string; file?: string; id?: string }, menuPoint: MenuPoint) => {
        menuPoint.keyboard !== true &&
          (lastPointerRef.current = {
            x: menuPoint.x,
            y: menuPoint.y,
            inFrame: false,
          });
        // 运行时保证：外层只在可识别的目标上触发菜单，参数就是菜单来源形状。
        onCanvasMenu?.(menuTarget as { kind: string; file?: string; id?: string }, menuPoint);
      },
    ),
    [deferredContextClick] = (0, React.useState)(
      () =>
        createDeferredPointerClick(
          (menuPoint: MenuPoint, menuTarget: unknown) =>
            // 运行时保证：延迟点击只在可识别的菜单来源上触发。
            handleCanvasMenu(menuTarget as { kind: string; file?: string; id?: string }, menuPoint),
        ),
    ),
    scrimRightClickRef = (0, React.useRef)<{ x: number; y: number } | null>(null);
  (0, React.useEffect)(() => {
    let recordScrimPointerDown = (event: PointerEvent) => {
      scrimRightClickRef.current =
        event.button === 2 &&
        event.target instanceof Element &&
        event.target.hasAttribute("data-mc-scrim")
          ? {
              x: event.clientX,
              y: event.clientY,
            }
          : null;
    };
    (window).addEventListener("pointerdown", recordScrimPointerDown, true);
    return () =>
      (window).removeEventListener(
        "pointerdown",
        recordScrimPointerDown,
        true,
      );
  }, []);
  let [artboardPanel, setArtboardPanel] = (0,
  React.useState)<{ file: string; open: boolean } | null>(null);
  artboardPanel &&
    !manifest.artboards.some(
      (artboard: Artboard) => artboard.file === artboardPanel.file,
    ) &&
    setArtboardPanel(null);
  let [quickActionsState, setQuickActionsState] = (0,
    React.useState)<string | null>(null);
  let cropState = useImageCropState(),
    { cropSession, setCropSession } = cropState;
  let activeCropElement = useActiveCropElement(),
    [, setRenderTick] = (0, React.useState)(0),
    forceRender = (0, React.useCallback)(
      () => setRenderTick((count: number) => count + 1),
      [],
    );
  let { findPictureElements, cropAnnotationFrame, beginImageCrop, finishImageCrop, cropAnnotation } =
    useImageCropLifecycle({
      cropState, canvasRootRef, manifest,
      getCurrentManifest: () => manifestRef.current,
      updateAnnotation: (...args: Parameters<typeof updateAnnotation>) => updateAnnotation(...args),
      onSetMoveSay, canEditCanvas, singleSelectedNoteId, armedTool, fullscreenFile,
    });
  let {
    isGestureActive, isCanvasInert, setIsCanvasInert, isCanvasInertRef,
    activeGesturesRef, gestureStartRef, trackGesture, handleModifierKey,
    trackPointerGesture,
  } = useCanvasGestures({
    canvasRootRef, onHostGesturing, deferredContextClick,
    endBoardDrag: (pointerId) => endBoardDragRef.current(pointerId),
  });
  let isPanBlanketActive = spaceHeld || (armedTool === "hand" && !isCanvasInert);
  let [isGestureStreaming, setIsGestureStreaming] = (0,
    React.useState)(false),
    streamTimerRef = (0, React.useRef)<ReturnType<typeof setTimeout> | null>(null),
    handleGestureStream = useLatestCallback(
      (file: string, isStreaming: boolean) => {
        file === focusedFile &&
          (streamTimerRef.current != null && clearTimeout(streamTimerRef.current),
          (streamTimerRef.current = isStreaming
            ? setTimeout(() => setIsGestureStreaming(false), 1e4)
            : null),
          setIsGestureStreaming(isStreaming));
      },
    );
  (0, React.useEffect)(() => {
    setIsGestureStreaming(false);
    streamTimerRef.current != null &&
      (clearTimeout(streamTimerRef.current), (streamTimerRef.current = null));
  }, [focusedFile]);
  let [textEditState, setTextEditState] = (0,
    React.useState)<TextFormatState | null>(null),
    handleTextEditState = useLatestCallback(
      (file: string, editState: TextFormatState | null) => {
        file === focusedFile && setTextEditState(editState);
      },
    );
  (0, React.useEffect)(() => {
    setTextEditState(null);
  }, [focusedFile]);
  (0, React.useLayoutEffect)(() => {
    for (let stripElement of (canvasRootRef.current?.querySelectorAll(
      "[data-mega-selection-strip]",
    ) ?? []))
      getSessionStripScrollRow(stripElement).scrollLeft = 0;
  }, [elementSelection?.identity, singleSelectedNoteId, textEditState != null, quickActionsState]);
  let hintId = (0, React.useId)(),
    keyboardInsideFile = keyboardController?.inside ?? null,
    shouldYieldEscape = useLatestCallback(
      () =>
        (armedTool != null && armedTool !== "select") || isGestureStreaming,
    );
  (0, React.useEffect)(() => {
    let suppressEscapeRepeat = (event: KeyboardEvent) => {
      event.key !== "Escape" ||
        !event.repeat ||
        (event.target instanceof Element &&
          event.target.hasAttribute("data-mega-title-text") &&
          event.preventDefault());
    };
    (window).addEventListener("keydown", suppressEscapeRepeat, true);
    return () =>
      (window).removeEventListener("keydown", suppressEscapeRepeat, true);
  }, []);
  let manifestRef = (0, React.useRef)(
    manifest,
  );
  manifestRef.current = manifest;
  let frameSizesRef = (0, React.useRef)(
      new Map(),
    ),
    stableFrameSize = (spec: Artboard) => {
      let cachedSize = frameSizesRef.current.get(spec.file);
      if (cachedSize && cachedSize.w === spec.w && cachedSize.h === spec.h)
        return cachedSize;
      let state = {
        w: spec.w,
        h: spec.h,
      };
      frameSizesRef.current.set(spec.file, state);
      return state;
    },
    lastPointerRef = (0, React.useRef)<PointerPosition | null>(null),
    pendingInsertRef = (0, React.useRef)<PendingInsert | null>(null),
    pointerScreenOffsetRef: { current: { x: number; y: number } | null } = (0, React.useRef)(null),
    trackPointerOver = (event: { target: EventTarget | null; currentTarget: Element; clientX: number; clientY: number; pointerType: string; screenX: number; screenY: number }) => {
      let isFrameTarget =
          event.target instanceof Element &&
          event.target.tagName === "IFRAME",
        frameFile = isFrameTarget
          ? ((event.target as HTMLElement).closest("[data-mega-artboard]") as HTMLElement | null)?.dataset
              .megaArtboard ?? null
          : null;
      pendingInsertRef.current = null;
      const hasPointer = event.pointerType !== "touch" && isEventInsideTarget(event);
      pointerScreenOffsetRef.current = hasPointer
        ? { x: event.screenX - event.clientX, y: event.screenY - event.clientY }
        : null;
      lastPointerRef.current =
        hasPointer
          ? {
              x: event.clientX,
              y: event.clientY,
              inFrame: isFrameTarget,
              frameFile: frameFile,
            }
          : null;
    },
    markPointerInFrame = () => {
      let current = lastPointerRef.current;
      current &&
        !current.inFrame &&
        (lastPointerRef.current = {
          ...current,
          inFrame: true,
          stale: true,
        });
      cancelHoverCurtain();
    },
    openTweaks = useLatestCallback(
      (file: string) => onOpenTweaks?.(file),
    ),
    toggleTweaks = useLatestCallback(
      (file: string) => onToggleTweaks?.(file),
    ),
    openFile = useLatestCallback(
      (file: string) => onOpenFile?.(file),
    ),
    notifyPreviewDropNotice = useLatestCallback(
      (file: string, notice: boolean) =>
        onPreviewDropNotice(file, notice),
    ),
    expandArtboard = useLatestCallback(
      (file: string) => onExpandArtboard?.(file),
    ),
    showProblems = useLatestCallback(
      (file: string) => onShowProblems?.(file),
    ),
    expandArtboardBlurred = useLatestCallback(
      (file: string) => {
        isPhoneCanvas &&
          ((document).activeElement instanceof HTMLElement &&
            (document).activeElement.blur(),
          setExpandingFile(file));
        expandArtboard(file);
      },
    ),
    togglePlayArtboard = useLatestCallback(
      (file: string) => {
        playingFileRef.current !== file
          ? onPlayArtboard?.(file)
          : isCanvasInteractive
            ? onFocus(file)
            : onPlayArtboard?.(null);
      },
    ),
    handleArtboardActivate = useLatestCallback(
      (file: string, isToggle?: boolean) => {
        selectArtboard(file, isToggle);
        isCanvasInteractive &&
          !shouldDelayMountForFile(file) &&
          !isToggle &&
          !artboardPicking &&
          playingFileRef.current !== file &&
          onFocus(file);
      },
    ),
    quickPropsSeed = quickProps?.seed ?? null,
    quickPropsSeedKey = JSON.stringify(
      quickPropsSeed,
      (key, replacerValue) =>
        typeof replacerValue == "function"
          ? undefined
          : replacerValue instanceof Set
            ? [...replacerValue].sort()
            : replacerValue instanceof Map
              ? [...replacerValue.entries()]
              : replacerValue,
    ),
    stableSeedRef = (0, React.useRef)({
      key: quickPropsSeedKey,
      seed: quickPropsSeed,
    });
  stableSeedRef.current.key !== quickPropsSeedKey &&
    (stableSeedRef.current = {
      key: quickPropsSeedKey,
      seed: quickPropsSeed,
    });
  let seed = stableSeedRef.current.seed,
    openPropsPanel = useLatestCallback(
      () => actionsRef.current?.openProps(),
    ),
    applyQuickProps = useLatestCallback(
      (changes: unknown, applyOptions: unknown) =>
        quickProps?.onApply(changes, applyOptions) ?? Promise.resolve(false),
    ),
    handleQuickGesture = useLatestCallback(
      (gesture: unknown) => quickProps?.onGesture(gesture),
    ),
    handleTextFormat = useLatestCallback(
      (format: unknown) => onTextFormat?.(format),
    ),
    editQuickText = useLatestCallback(
      (...args: unknown[]) => quickProps?.onEditText?.(...args),
    ),
    replaceQuickImage = useLatestCallback(
      (...args: unknown[]) =>
        quickProps?.onReplaceImage?.(...args),
    ),
    cropQuickImage = useLatestCallback(
      () => quickProps?.onCrop?.(),
    ),
    replaceQuickVideo = useLatestCallback(
      () => quickProps?.onReplaceVideo?.(),
    ),
    findQuickVideo = useLatestCallback(
      () => quickProps?.findVideo?.() ?? null,
    ),
    linkQuickElement = useLatestCallback(
      (...args: unknown[]) => quickProps?.onElementLink?.(...args),
    ),
    composeElementCommentLatest = useLatestCallback(
      (...args: unknown[]) => composeElementComment?.(...args),
    ),
    handleExportOpenChange = useLatestCallback(
      (file: string, isOpen: boolean) =>
        setArtboardPanel(
          isOpen
            ? {
                file: file,
                open: true,
              }
            : (panel: { file: string; open: boolean } | null) =>
                panel && {
                  ...panel,
                  open: false,
                },
        ),
    ),
    handlePointerPresence = useLatestCallback(
      (file: string, isPresent: boolean) => {
        isPresent && focusedFileRef.current === file && markPointerInFrame();
      },
    ),
    handlePointerAt = useLatestCallback(
      (file: string, point: { x: number; y: number }, screenPoint?: { x: number; y: number }) => {
        if (focusedFileRef.current !== file) return;
        const offset = pointerScreenOffsetRef.current;
        pendingInsertRef.current = {
          file,
          ...point,
          // 预览帧的局部坐标会随画布变换，屏幕坐标保留实际鼠标位置。
          clientPoint: offset && screenPoint
            ? { x: screenPoint.x - offset.x, y: screenPoint.y - offset.y }
            : undefined,
        };
      },
    ),
    resolveInsertionPoint = (0, React.useCallback)(
      (...args: Parameters<typeof resolvePointerInsertionPoint> extends [unknown, ...infer Rest] ? Rest : never) => (resolvePointerInsertionPoint)({ get isHandToolActive() { return isHandToolActive; }, get clientToCanvasPoint() { return clientToCanvasPoint; }, get manifestRef() { return manifestRef; }, get lastPointerRef() { return lastPointerRef; }, get pendingInsertRef() { return pendingInsertRef; }, get focusedFileRef() { return focusedFileRef; }, get enteredFileRef() { return enteredFileRef; }, get fullscreenFileRef() { return fullscreenFileRef; }, get playingFileRef() { return playingFileRef; }, get canvasRootRef() { return canvasRootRef; }, get spaceHeldRef() { return spaceHeldRef; } }, ...args),
      [],
    ),
    getPastePoint = (0, React.useCallback)(
      (kind: "content" | "element" = "content") => resolveInsertionPoint(kind),
      [resolveInsertionPoint],
    ),
    getArtboardLandingPoint = (0,
    React.useCallback)(() => {
      let current = lastPointerRef.current,
        canvasRoot = canvasRootRef.current,
        focusedArtboardFile = focusedFileRef.current;
      if (
        !current ||
        !canvasRoot ||
        !isCanvasInteractiveRef.current ||
        fullscreenFileRef.current != null ||
        spaceHeldRef.current ||
        isHandToolActive()
      )
        return pointerCoordinates(resolveInsertionPoint("artboards"));
      let hitElement = current.inFrame
          ? null
          : (document).elementFromPoint(current.x, current.y),
        insertionPointer = resolveInsertionPointer(
          current,
          pendingInsertRef.current,
          focusedArtboardFile,
          hitElement?.tagName === "IFRAME" &&
            (hitElement.closest("[data-mega-artboard]") as HTMLElement | null)?.dataset.megaArtboard ===
              focusedArtboardFile,
        ),
        targetArtboard =
          insertionPointer &&
          manifestRef.current.artboards.find(
            (item: { file: string }) => item.file === focusedArtboardFile,
          );
      if (!insertionPointer || !targetArtboard)
        return pointerCoordinates(resolveInsertionPoint("artboards"));
      let bounds = canvasRoot.getBoundingClientRect(),
        cameraState = camera.get(),
        clampToViewport = (pointer: { x: number; y: number }) => {
          let clampedPoint = clampPointToRect(
              clientToCanvasPoint(pointer.x, pointer.y, bounds),
              targetArtboard,
            ),
            [items, screenY] = [
              bounds.left + (clampedPoint.x - cameraState.x) * cameraState.scale,
              bounds.top + (clampedPoint.y - cameraState.y) * cameraState.scale,
            ];
          return items < bounds.left ||
            items > bounds.right ||
            screenY < bounds.top ||
            screenY > bounds.bottom
            ? null
            : clampedPoint;
        };
      return (
        clampToViewport(insertionPointer) ??
        (insertionPointer === current ? null : clampToViewport(current))
      );
    }, [resolveInsertionPoint]);
  props.pastePointRef && (props.pastePointRef.current = getPastePoint);
  if (props.elementPasteSnapshotRef) {
    props.elementPasteSnapshotRef.current = () => {
      const bounds = canvasRootRef.current?.getBoundingClientRect();
      return {
        pointer: getPastePoint("element"),
        viewport: bounds ? { w: bounds.width, h: bounds.height, top: 0 } : undefined,
      };
    };
  }
  props.artboardLandingRef &&
    (props.artboardLandingRef.current = getArtboardLandingPoint);
  let pasteImages = (0, React.useCallback)(
      (...args: Parameters<typeof placePastedImagesOnCanvas> extends [unknown, ...infer Rest] ? Rest : never) => (placePastedImagesOnCanvas)({ get camera() { return camera; }, get onImageDrop() { return onImageDrop; }, get manifestRef() { return manifestRef; }, get getPastePoint() { return getPastePoint; }, get fullscreenFileRef() { return fullscreenFileRef; }, get selectionRef() { return selectionRef; }, get canvasRootRef() { return canvasRootRef; } }, ...args),
      [onImageDrop, getPastePoint, camera],
    ),
    dropVideos = (0, React.useCallback)(
      (file: string, videos: File[], dropContext: { verb: string; at?: { x: number; y: number }; after: unknown }) => {
        let artboard = manifestRef.current.artboards.find(
          (item: { file: string }) => item.file === file,
        );
        if (!onImageDrop || !artboard) return;
        let surfaceRect = canvasRootRef.current?.getBoundingClientRect(),
          dropPoint = dropContext.at
            ? {
                x: artboard.x + dropContext.at.x,
                y: artboard.y + dropContext.at.y,
              }
            : visibleArtboardCenter(
                artboard,
                fullscreenFileRef.current == null && surfaceRect
                  ? {
                      ...camera.get(),
                      width: surfaceRect.width,
                      height: surfaceRect.height,
                    }
                  : null,
              );
        onImageDrop(
          videos,
          dropPoint.x,
          dropPoint.y,
          dropContext.verb,
          artboard.file,
          dropContext.at ?? undefined,
          dropContext.after,
        );
      },
      [onImageDrop, camera],
    ),
    resolvePreviewUrl = (0, React.useCallback)(
      (source: unknown) =>
        resolveImagePreviewUrl(source, doc.content().files),
      [doc],
    ),
    updateAnnotation = (
      annotationId: string,
      updater: (annotation: CanvasLayerAnnotation) => CanvasLayerAnnotation,
      updateMeta: boolean,
    ) => {
      let current = manifestRef.current;
      onManifestChange(
        {
          ...current,
          annotations: (current.annotations ?? []).map(
            (annotation: CanvasLayerAnnotation) =>
              annotation.id === annotationId ? updater(annotation) : annotation,
          ),
        },
        updateMeta,
      );
    },
    focusedFileRef = (0, React.useRef)(
      focusedFile,
    );
  focusedFileRef.current = focusedFile;
  let enteredFileRef = (0, React.useRef)(
    enteredFile,
  );
  enteredFileRef.current = enteredFile;
  let livePinsRef = (0, React.useRef)(
    livePins,
  );
  livePinsRef.current = livePins;
  let inUseFilesRef = (0, React.useRef)(
    inUseFiles,
  );
  inUseFilesRef.current = inUseFiles;
  let recentPreviewsRef = (0, React.useRef)<string[]>([]),
    [maxInteractivePreviewCount] = (0, React.useState)(
      maxInteractivePreviews,
    ),
    [maxMountedPreviewCount] = (0, React.useState)(
      maxMountedPreviews,
    );
  let linkedArtboards = useLinkedArtboards(doc, headerThemeRequestedRef);
  let outlineWithComponents = (0, React.useMemo)(
      () =>
        outlineArtboards
          ? {
              ...outlineArtboards,
              components: linkedArtboards,
            }
          : null,
      [outlineArtboards, linkedArtboards],
    );
  let { mountedFiles, refreshMountedPreviews, touchRecentPreview } = usePreviewMountLifecycle({
    view: { camera, canvasRootRef, cameraRef, usesCameraPortal, isPhoneCanvas, phone, options: props },
    selection: { selectedArtboards, selectionRef, mountedPreviewsRef, isMarqueeActive, marqueeStateRef },
    files: { manifest, manifestRef, focusedFile, focusedFileRef, fullscreenFile, fullscreenFileRef, playingFile, playingFileRef, livePins, livePinsRef, inUseFiles, inUseFilesRef, recentPreviewsRef },
    interaction: { canEditCanvas, canEditCanvasRef, activeGesturesRef, isWheelingRef, wheelStartRef, gestureStartRef },
    limits: { maxInteractivePreviewCount, maxMountedPreviewCount },
  });
  let [blockedFiles, setBlockedFiles] = (0,
    React.useState)<Set<string>>(() => new Set()),
    handleBlockedChange = useLatestCallback(
      (file: string, isBlocked: boolean) => {
        setBlockedFiles((files: Set<string>) => {
          if (files.has(file) === isBlocked) return files;
          let values = new Set(files);
          isBlocked ? values.add(file) : values.delete(file);
          return values;
        });
      },
    ),
    activateArtboardPreview = (file: string, isToggle?: boolean) => {
      if (shouldDelayMountForFile(file)) return expandArtboardBlurred(file);
      touchRecentPreview(file);
      refreshMountedPreviews();
      artboardBootScheduler.expedite(file);
      canEditCanvas || selectArtboard(file, isToggle);
    },
    manifestWithDragPositions = (artboardPositions: Map<string, Artboard>, notePositions: Map<string, CanvasLayerAnnotation>) => ({
      ...replaceDesignArtboards(
        manifest,
        manifest.artboards.map((artboard: Artboard) => {
          let position = artboardPositions.get(artboard.file);
          return position
            ? {
                ...artboard,
                x: position.x,
                y: position.y,
              }
            : artboard;
        }),
      ),
      ...(notePositions.size > 0
        ? {
            annotations: (manifest.annotations ?? []).map(
              (annotation: CanvasLayerAnnotation) => {
                let position = notePositions.get(annotation.id);
                return position
                  ? moveAnnotation(annotation, position.x, position.y)
                  : annotation;
              },
            ),
          }
        : {}),
    }),
    getAnnotationBox = (annotation: CanvasLayerAnnotation | CommentNote): Rectangle =>
      isShapeAnnotation(annotation)
        ? annotationBounds(annotation)
        : {
            x: annotation.x,
            y: annotation.y,
            w: getAnnotationWidth(annotation),
            h:
              measuredNoteSizes[annotation.id]?.h ??
              annotationVisibleBounds(annotation).h,
          },
    annotationBoxRef = (0, React.useRef)(
      getAnnotationBox,
    );
  annotationBoxRef.current = getAnnotationBox;
  let buildSnapReferenceLines = (selection: { files: ReadonlySet<string>; notes: ReadonlySet<string> }) =>
      canvasSnapReferenceLines(
        manifest.artboards,
        (manifest.annotations ?? []).map(
          (annotation: CanvasLayerAnnotation) => ({
            id: annotation.id,
            ...rotatedAnnotationBounds(
              annotation,
              annotationBoxRef.current(annotation),
            ),
          }),
        ),
        {
          files: new Set(selection.files ?? []),
          notes: new Set(selection.notes ?? []),
        },
        false,
      ),
    beginBoardDragBound = (...args: Parameters<typeof beginBoardDrag> extends [unknown, ...infer Rest] ? Rest : never) => (beginBoardDrag)({ get trackPointerGesture() { return trackPointerGesture; }, get endBoardDrag() { return endBoardDrag; }, get manifest() { return manifest; }, get onDuplicateObjects() { return onDuplicateObjects; }, get trackGesture() { return trackGesture; }, get annotationBoxRef() { return annotationBoxRef; }, get endBoardDragRef() { return endBoardDragRef; }, get updateBoardDragRef() { return updateBoardDragRef; }, get dragSessionRef() { return dragSessionRef; } }, ...args),
    endBoardDrag = (pointerId: number) => {
      let current = dragSessionRef.current;
      !current ||
        pointerId !== current.pointerId ||
        ((dragSessionRef.current = null),
        current.unlisten(),
        (dragReleaseRef.current = null),
        trackGesture("frame-drag", false),
        setSnapGuides(null),
        setGapGuides(null),
        current.alt
          ? setDragPreviewItems(null)
          : current.live && applyDragPositions(current.set, current.notes),
        current.hoverKey &&
          onObjectHoverRef.current?.({
            key: current.hoverKey,
            target: null,
            point: {
              x: 0,
              y: 0,
            },
            object: current.set[0]
              ? {
                  file: current.set[0].file,
                }
              : {
                  note: current.notes[0].id,
                },
            at: {
              x: 0,
              y: 0,
              w: 0,
              h: 0,
            },
            ctrl: false,
          }));
    },
    onObjectHoverRef = (0, React.useRef)(
      onObjectHover,
    );
  onObjectHoverRef.current = onObjectHover;
  let applyDragPositions = (
      filePositions: Artboard[],
      notePositionList: CanvasLayerAnnotation[],
    ) => {
      let artboardPositions = new Map(
          filePositions.map((item: Artboard) => [item.file, item]),
        ),
        notePositions = new Map(
          notePositionList.map((item: CanvasLayerAnnotation) => [item.id, item]),
        );
      onManifestChange(manifestWithDragPositions(artboardPositions, notePositions), false);
    },
    endBoardDragRef = (0, React.useRef)(
      endBoardDrag,
    );
  endBoardDragRef.current = endBoardDrag;
  let endBoardDragForEvent = (event: { pointerId: number }) =>
    endBoardDrag(event.pointerId);
  (0, React.useEffect)(() => {
    !canEditCanvas &&
      dragSessionRef.current &&
      endBoardDragRef.current(dragSessionRef.current.pointerId);
  }, [canEditCanvas]);
  let updateBoardDragBound = (...args: Parameters<typeof updateBoardDrag> extends [unknown, ...infer Rest] ? Rest : never) => (updateBoardDrag)({ get clientToCanvasPoint() { return clientToCanvasPoint; }, get manifestWithDragPositions() { return manifestWithDragPositions; }, get getAnnotationBox() { return getAnnotationBox; }, get applyDragPositions() { return applyDragPositions; }, get camera() { return camera; }, get manifest() { return manifest; }, get onDropObjectInto() { return onDropObjectInto; }, get onDuplicateObjects() { return onDuplicateObjects; }, get onFocus() { return onFocus; }, get onManifestChange() { return onManifestChange; }, get onObjectHover() { return onObjectHover; }, get onSelectObjects() { return onSelectObjects; }, get trackGesture() { return trackGesture; }, get canEditCanvas() { return canEditCanvas; }, get dragSessionRef() { return dragSessionRef; }, get setSnapGuides() { return setSnapGuides; }, get setGapGuides() { return setGapGuides; }, get setDragPreviewItems() { return setDragPreviewItems; }, get canvasRootRef() { return canvasRootRef; } }, ...args),
    updateBoardDragRef = (0, React.useRef)(
      updateBoardDragBound,
    );
  updateBoardDragRef.current = updateBoardDragBound;
  let beginHandedOffBoardDragBound = (...args: Parameters<typeof beginHandedOffBoardDrag> extends [unknown, ...infer Rest] ? Rest : never) => (beginHandedOffBoardDrag)({ get manifestRef() { return manifestRef; }, get endBoardDragRef() { return endBoardDragRef; }, get dragSessionRef() { return dragSessionRef; } }, ...args),
    updateSetMoveDrag = (
      setMove: unknown,
      pointerId: number,
      clientX: number,
      clientY: number,
      metaKey: boolean,
      moveDetail: boolean,
      bound: unknown,
      altKey = false,
    ) => {
      let current = dragSessionRef.current;
      return !current ||
        current.pointerId !== pointerId ||
        current.setMove !== setMove
        ? false
        : (bound !== undefined && (current.bound = bound),
          updateBoardDragRef.current(
            {
              pointerId: pointerId,
              clientX: clientX,
              clientY: clientY,
              altKey: altKey,
              metaKey: metaKey,
              ctrlKey: false,
              pointerType: "mouse",
              fromSetMove: true,
            },
            moveDetail,
          ),
          true);
    },
    onSetMoveCommitRef = (0, React.useRef)(
      onSetMoveCommit,
    );
  onSetMoveCommitRef.current = onSetMoveCommit;
  let [heldCover, setHeldCover] = (0,
    React.useState)<string | null | undefined>(null),
    onSetMoveSayRef = (0, React.useRef)(
      onSetMoveSay,
    );
  onSetMoveSayRef.current = onSetMoveSay;
  let [setMoveGhost, setSetMoveGhost] = (0,
    React.useState)<Rectangle[] | null>(null),
    elementMoveSessionsRef = (0, React.useRef)<ElementMoveSessions | null>(null),
    setMovePiecesRef = (0, React.useRef)(
      setMovePieces,
    );
  setMovePiecesRef.current = setMovePieces;
  elementMoveSessionsRef.current ??= createElementMoveSessions({
    handle: (file: string) => artboardHandlesRef.current.get(file),
    targetAt: (clientX: number, clientY: number) => {
      let rootRect = canvasRootRef.current?.getBoundingClientRect();
      if (!rootRect || fullscreenFileRef.current != null) return null;
      let canvasPoint = clientToCanvasPoint(clientX, clientY, rootRect),
        files = selectionRef.current.files,
        artboards = manifestRef.current.artboards;
      for (
        let index = artboards.length - 1;
        index >= 0;
        index--
      ) {
        let artboard = artboards[index];
        if (
          canvasPoint.x < artboard.x ||
          canvasPoint.y < artboard.y ||
          canvasPoint.x > artboard.x + artboard.w ||
          canvasPoint.y > artboard.y + artboard.h
        )
          continue;
        if (files.has(artboard.file)) return null;
        if (artboard.frameless && enteredFileRef.current !== artboard.file)
          continue;
        let state = {
          x: canvasPoint.x - artboard.x,
          y: canvasPoint.y - artboard.y,
        };
        return artboard.file === playingFileRef.current
          ? {
              file: artboard.file,
              local: state,
              blocked: "playing",
            }
          : {
              file: artboard.file,
              local: state,
            };
      }
      return null;
    },
    showGhost: (ghost: Rectangle[] | null) =>
      setSetMoveGhost(
        (previousGhost: Rectangle[] | null) =>
          previousGhost === null && ghost === null ? previousGhost : ghost,
      ),
    say: (message: string) => onSetMoveSayRef.current?.(message),
    origin: (file: string) => {
      let artboard = manifestRef.current.artboards.find(
        (item: { file: string }) => item.file === file,
      );
      return artboard
        ? {
            x: artboard.x,
            y: artboard.y,
          }
        : undefined;
    },
    canvasPoint: (clientX: number, clientY: number) => {
      let rootRect = canvasRootRef.current?.getBoundingClientRect();
      return rootRect
        ? clientToCanvasPoint(clientX, clientY, rootRect)
        : {
            x: clientX,
            y: clientY,
          };
    },
    slopPx: canvasDragThresholdPixels,
    canvas: {
      start: beginHandedOffBoardDragBound,
      update: updateSetMoveDrag,
      cancel: (setMoveKey: unknown, pointerId: number) => {
        dragSessionRef.current?.setMove === setMoveKey && endBoardDragRef.current(pointerId);
      },
    },
    setGestureSource: (gestureKind: string, isActive: boolean) =>
      trackGesture(gestureKind, isActive),
    claimKeyboard: focusCanvasDocument,
    setHeldCover: setHeldCover,
    // 运行时保证：画布传入的提交函数返回 CommitResult 承诺，契约里只保留宽松的 presence 形状。
    commit: (moveRequest: MoveCommitRequest) =>
      onSetMoveCommitRef.current?.(moveRequest) ??
      // 运行时保证：没有提交函数时返回已完成的空承诺，与 CommitResult 的可缺省语义一致。
      (Promise.resolve() as Promise<CommitResult | null | undefined>),
    readOnly: () => !canEditCanvasRef.current,
    piecesAllowed: () => setMovePiecesRef.current === true,
    bounds: (file: string) => {
      let artboard = manifestRef.current.artboards.find(
        (item: { file: string }) => item.file === file,
      );
      return artboard
        ? {
            x: artboard.x,
            y: artboard.y,
            w: artboard.w,
            h: artboard.h,
          }
        : undefined;
    },
  });
  let hasMultiGroupSelection =
      onSetMoveCommit != null &&
      hasMultipleEditingGroups(
        selectedTidsByFile,
        selectedArtboards.size + selectedNotes.size,
      ),
    hasMultiGroupSelectionRef = (0, React.useRef)(hasMultiGroupSelection);
  hasMultiGroupSelectionRef.current = hasMultiGroupSelection;
  let beginElementMove = (moveRequest: {
      pointerId?: number;
      captureEl?: HTMLElement;
      clientX?: number;
      clientY?: number;
      leader?: unknown;
      stillAction?: () => void;
      armWait?: null;
      heldCover?: null;
      files?: Map<string, number[]>;
      canvas?: { files: ReadonlySet<string>; notes: ReadonlySet<string> };
    }) => {
      let tidsByFile =
          moveRequest.files ??
          new Map(
            Object.entries(
              (selectedTidsByFileRef.current ?? {}) as Readonly<Record<string, readonly number[]>>,
            ).filter(
              ([, items]: [string, readonly number[]]) => items.length > 0,
            ),
          ),
        canvasSelection = moveRequest.canvas ?? {
          files: selectionRef.current.files,
          notes: selectionRef.current.notes,
        };
      return (
        elementMoveSessionsRef.current?.begin({
          ...moveRequest,
          files: tidsByFile,
          canvas: canvasSelection,
          // 运行时保证：移动会话只按 leader 的字段存在性分支读取，恢复产物的宽松 leader 形状安全。
        } as ElementMoveGesture) ?? false
      );
    },
    hasSelectedElements = () =>
      Object.values(selectedTidsByFileRef.current ?? {}).some(
        (items: unknown) => (items as readonly number[]).length > 0,
      ),
    buildObjectPressHandlersBound = (...args: Parameters<typeof buildObjectPressHandlers> extends [unknown, ...infer Rest] ? Rest : never) => (buildObjectPressHandlers)({ get beginBoardDragBound() { return beginBoardDragBound; }, get endBoardDragForEvent() { return endBoardDragForEvent; }, get updateBoardDragBound() { return updateBoardDragBound; }, get beginElementMove() { return beginElementMove; }, get hasSelectedElements() { return hasSelectedElements; }, get onSelectObjects() { return onSelectObjects; }, get onSetMoveCommit() { return onSetMoveCommit; }, get selectionRef() { return selectionRef; } }, ...args),
    enterVectorEdit = (noteId: string) => {
      let current = selectionRef.current;
      (current.notes.size === 1 &&
        current.notes.has(noteId) &&
        current.files.size === 0) ||
        onSelectObjects(
          boardSelectionItems({
            note: noteId,
          }),
          "replace",
        );
      actionsRef.current?.setTool("vector");
    },
    trackHandleDragGestureBound = (...args: Parameters<typeof trackHandleDragGesture> extends [unknown, ...infer Rest] ? Rest : never) => (trackHandleDragGesture)({ get trackPointerGesture() { return trackPointerGesture; }, get activeGesturesRef() { return activeGesturesRef; }, get trackGesture() { return trackGesture; }, get canEditCanvas() { return canEditCanvas; }, get canEditCanvasRef() { return canEditCanvasRef; } }, ...args),
    selectedArtboardSpecs = manifest.artboards.filter(
      (artboard: Artboard) => selectedArtboards.has(artboard.file),
    ),
    selectedNoteEntries = (manifest.annotations ?? [])
      .filter((annotation: CanvasLayerAnnotation) => selectedNotes.has(annotation.id))
      .map((annotation: CanvasLayerAnnotation) => {
        let noteBox = getAnnotationBox(annotation);
        return {
          spec: annotation,
          box: noteBox,
          bounds: rotatedAnnotationBounds(annotation, noteBox),
        };
      }),
    isMultiSelection = selectedArtboardSpecs.length + selectedNoteEntries.length > 1,
    [groupTransformPreview, setGroupTransformPreview] = (0,
    React.useState)<{ box: Rectangle; deg: number; turning: boolean } | null>(null),
    [groupSnapTransforms, setGroupSnapTransforms] = (0,
    React.useState)<GroupTransformSnapshot[]>([]),
    translatedTransform = (() => {
      if (!isMultiSelection || groupSnapTransforms.length === 0) return null;
      let transformMembers = selectionTransformMembers(
        selectedArtboardSpecs,
        selectedNoteEntries.map((noteEntry) => noteEntry.spec as CanvasAnnotation),
      );
      for (let snapTransform of groupSnapTransforms) {
        let translated = translatedSelectionTransform(
          snapTransform,
          transformMembers,
        );
        if (translated) return translated;
      }
      return null;
    })(),
    selectionKey =
      [...selectedArtboards].join(`
`) +
      "	" +
      [...selectedNotes].join(`
`),
    selectionKeyRef = (0, React.useRef)(selectionKey);
  (0, React.useEffect)(() => {
    selectionKeyRef.current !== selectionKey &&
      ((selectionKeyRef.current = selectionKey),
      setGroupSnapTransforms(
        (items: GroupTransformSnapshot[]) => (items.length > 0 ? [] : items),
      ));
  }, [selectionKey]);
  let elementGroupBox = hasMultiGroupSelection
      ? unionRects([
          ...selectedArtboardSpecs,
          ...selectedNoteEntries.map((noteEntry) => noteEntry.bounds),
          ...manifest.artboards.flatMap((artboard: Artboard) => {
            let elementRect = selectedRectsByFile?.[artboard.file];
            if (
              !elementRect ||
              (selectedTidsByFile?.[artboard.file]?.length ?? 0) === 0
            )
              return [];
            let clampX = (coordinate: number) =>
                Math.max(
                  -selectionChromeCoordinateOverscan,
                  Math.min(
                    artboard.w + selectionChromeCoordinateOverscan,
                    coordinate,
                  ),
                ),
              clampY = (coordinate: number) =>
                Math.max(
                  -selectionChromeCoordinateOverscan,
                  Math.min(
                    artboard.h + selectionChromeCoordinateOverscan,
                    coordinate,
                  ),
                ),
              [items, clippedTop, clippedRight, clippedBottom] = [
                clampX(elementRect.x),
                clampY(elementRect.y),
                clampX(elementRect.x + elementRect.w),
                clampY(elementRect.y + elementRect.h),
              ];
            return clippedRight > items && clippedBottom > clippedTop
              ? [
                  {
                    x: artboard.x + items,
                    y: artboard.y + clippedTop,
                    w: clippedRight - items,
                    h: clippedBottom - clippedTop,
                  },
                ]
              : [];
          }),
        ])
      : null,
    selectionBox =
      elementGroupBox ??
      (isMultiSelection
        ? (groupTransformPreview?.box ??
          translatedTransform?.box ??
          unionRects([
            ...selectedArtboardSpecs,
            ...selectedNoteEntries.map((noteEntry) => noteEntry.bounds),
          ]))
        : null),
    selectionRotation = groupTransformPreview ? groupTransformPreview.deg : (translatedTransform?.deg ?? 0),
    isRotatedSelection =
      isMultiSelection &&
      (!!groupTransformPreview?.deg ||
        translatedTransform !== null ||
        selectedNoteEntries.some(
          (noteEntry) =>
            noteEntry.spec.kind === "image" ||
            (isShapeAnnotation(noteEntry.spec) &&
              annotationRotation(noteEntry.spec) !== 0),
        )),
    isNotesOnlySelection = isMultiSelection && selectedArtboardSpecs.length === 0,
    resizeDisabledReason =
      isMultiSelection && selectedNoteEntries.length > 0 && selectedArtboardSpecs.length > 0
        ? uiMessage("canvas.interactionLayer.thisSelectionCanTBe")
        : undefined,
    isResizeDisabled =
      !canEditCanvas ||
      supportsClickPlacement(armedTool) ||
      armedTool === "draw" ||
      elementGroupBox != null,
    runSelectionTransform = (...args: Parameters<typeof runSelectionTransformGesture> extends [unknown, ...infer Rest] ? Rest : never) => (runSelectionTransformGesture)({ get trackHandleDragGestureBound() { return trackHandleDragGestureBound; }, get onManifestChange() { return onManifestChange; }, get manifestRef() { return manifestRef; }, get selectedArtboardSpecs() { return selectedArtboardSpecs; }, get selectedNoteEntries() { return selectedNoteEntries; }, get setGroupTransformPreview() { return setGroupTransformPreview; }, get setGroupSnapTransforms() { return setGroupSnapTransforms; }, get selectionBox() { return selectionBox; }, get selectionRotation() { return selectionRotation; }, get setSnapGuides() { return setSnapGuides; } }, ...args),
    beginGroupResize = (...args: Parameters<typeof beginSelectionGroupResize> extends [unknown, ...infer Rest] ? Rest : never) => (beginSelectionGroupResize)({ get buildSnapReferenceLines() { return buildSnapReferenceLines; }, get runSelectionTransform() { return runSelectionTransform; }, get camera() { return camera; }, get selectedArtboards() { return selectedArtboards; }, get selectedNotes() { return selectedNotes; }, get selectedArtboardSpecs() { return selectedArtboardSpecs; }, get selectedNoteEntries() { return selectedNoteEntries; }, get selectionBox() { return selectionBox; }, get selectionRotation() { return selectionRotation; }, get isRotatedSelection() { return isRotatedSelection; }, get setSnapGuides() { return setSnapGuides; } }, ...args),
    beginGroupRotate = (handleEvent: unknown, pointerEvent: { currentTarget: Element; clientX: number; clientY: number }) => {
      if (!selectionBox) return;
      let box = selectionBox,
        center = {
          x: box.x + box.w / 2,
          y: box.y + box.h / 2,
        },
        bounds = (
          pointerEvent.currentTarget.closest(
            '[data-mega-chrome="group-resize"]',
          ) ?? pointerEvent.currentTarget
        ).getBoundingClientRect(),
        [items, centerY] = [
          bounds.left + bounds.width / 2,
          bounds.top + bounds.height / 2,
        ],
        startAngle = angleBetweenPoints(
          items,
          centerY,
          pointerEvent.clientX,
          pointerEvent.clientY,
        ),
        startDegrees = selectionRotation,
        touchedProperties = transformTouchedProperties("rotate");
      runSelectionTransform(
        pointerEvent,
        "Rotate",
        touchedProperties,
        (moveEvent: { clientX: number; clientY: number; shiftKey: boolean }) => {
          let nextDegrees = snapRotation(
            startDegrees +
              angleBetweenPoints(
                items,
                centerY,
                moveEvent.clientX,
                moveEvent.clientY,
              ) -
              startAngle,
            moveEvent.shiftKey,
          );
          return nextDegrees === startDegrees
            ? null
            : {
                box: box,
                deg: nextDegrees,
                keys: touchedProperties,
                board: () => ({}),
                ann: (item: { spec: CanvasLayerAnnotation; box: { x: number; y: number; w: number; h: number } }) =>
                  rotateAnnotationAboutPoint(
                    item.spec as CanvasAnnotation,
                    item.box,
                    center,
                    nextDegrees - startDegrees,
                  ),
              };
        },
      );
    },
    isLineDraft = shapeDraft?.tool === "arrow" || shapeDraft?.tool === "line",
    lineDraftEndpoints = (() => {
      if (!shapeDraft || !isLineDraft) return null;
      let startX = shapeDraft.dirX === 1 ? 0 : shapeDraft.w,
        startY = shapeDraft.dirY === 1 ? 0 : shapeDraft.h,
        endX = shapeDraft.dirX === 1 ? shapeDraft.w : 0,
        endY = shapeDraft.dirY === 1 ? shapeDraft.h : 0,
        shortenedEnd =
          shapeDraft.tool === "arrow"
            ? shortenLineEnd(
                startX,
                startY,
                endX,
                endY,
                (arrowHeadTipInset * SvgDrawingConstant) /
                  entry.scale,
              )
            : {
                x: endX,
                y: endY,
              };
      return {
        x1: startX,
        y1: startY,
        x2: shortenedEnd.x,
        y2: shortenedEnd.y,
      };
    })(),
    dragGhostLayout = (() => {
      let ghostBox = dragGhost?.box;
      if (!dragGhost || !ghostBox) return null;
      let viewWidth =
          (canvasRootRef.current?.clientWidth || 1200) / entry.scale,
        viewHeight =
          (canvasRootRef.current?.clientHeight || 800) / entry.scale,
        fitScale = Math.min(
          1,
          (0.4 * viewWidth) / ghostBox.w,
          (0.4 * viewHeight) / ghostBox.h,
        ),
        ghostScale = entry.scale * fitScale;
      return {
        box: ghostBox,
        s: ghostScale,
        left: (dragGhost.x - entry.x) * entry.scale - ghostBox.gx * ghostScale,
        top: (dragGhost.y - entry.y) * entry.scale - ghostBox.gy * ghostScale,
        width: ghostBox.w * ghostScale,
        height: ghostBox.h * ghostScale,
      };
    })();
  return (
    <ViewportContext.Provider value={camera}>
      <div
        ref={canvasRootRef}
        data-testid={"mega-canvas"}
        data-hover-file={hoveredFile ?? undefined}
        onPointerDownCapture={(event) => {
          setIsTouchPointer(event.pointerType === "touch");
          !(
            onCanvasMenu == null ||
            !isDesktopMac ||
            event.button !== 0 ||
            !event.ctrlKey ||
            !isEventInsideTarget(event) ||
            fullscreenFileRef.current != null ||
            isCanvasInertRef.current ||
            OutlineDcOutlineHandler(event.target) ||
            canvasContextMenuTargetFromElement(event.target) ===
              null
          ) &&
            (event.stopPropagation(),
            (scrimRightClickRef.current = {
              x: event.clientX,
              y: event.clientY,
            }));
        }}
        onPointerMoveCapture={() => {
          hasPressedSinceSelection && setHasPressedSinceSelection(false);
        }}
        className={joinClassNames(
          "relative h-full w-full select-none overflow-clip bg-om-bg-canvas",
          !deviceChrome && "mdn-dot-grid",
          armedTool === "frame" && "cursor-crosshair [&_*]:!cursor-crosshair",
          armedTool === "note" &&
            !isPanBlanketActive &&
            "cursor-default [&_*]:!cursor-default",
          canEditCanvas &&
            fullscreenFile == null &&
            supportsClickPlacement(armedTool) &&
            (Boolean(onAddShape)
              ? armedTool === "text"
                ? "cursor-text"
                : "cursor-crosshair"
              : "cursor-not-allowed"),
        )}
        style={
          canEditCanvas &&
          fullscreenFile == null &&
          armedTool === "draw" &&
          onAddPen != null
            ? {
                cursor: pickerCursorCss,
              }
            : undefined
        }
        onPointerOver={trackPointerOver}
        onPointerMove={(event) => {
          trackPointerOver(event);
          if (props.onWorldPointer && fullscreenFileRef.current == null) {
            let surfaceBounds =
                event.currentTarget.getBoundingClientRect(),
              cameraState = camera.get();
            props.onWorldPointer(
              cameraState.x + (event.clientX - surfaceBounds.left) / cameraState.scale,
              cameraState.y + (event.clientY - surfaceBounds.top) / cameraState.scale,
            );
          }
          if (
            !isEventInsideTarget(event) ||
            armedToolRef.current !== "note" ||
            fullscreenFileRef.current != null
          ) {
            notePlacement && setNotePlacement(null);
            return;
          }
          if (
            event.target instanceof Element &&
            event.target.closest("[data-mega-chrome]") != null &&
            event.target.closest('[data-mega-chrome="focus-overlay"]') == null
          ) {
            notePlacement && setNotePlacement(null);
            return;
          }
          let bounds = event.currentTarget.getBoundingClientRect();
          setNotePlacement({
            x:
              camera.get().x +
              (event.clientX - bounds.left) / camera.get().scale,
            y:
              camera.get().y +
              (event.clientY - bounds.top) / camera.get().scale,
          });
        }}
        onPointerLeave={() => {
          lastPointerRef.current = null;
          pendingInsertRef.current = null;
          pointerScreenOffsetRef.current = null;
          notePlacement && setNotePlacement(null);
        }}
        onDragEnter={(event) => {
          Boolean(onImageDrop) &&
            event.dataTransfer?.types.includes("Files") &&
            (hasPressedSinceSelection || setHasPressedSinceSelection(true));
        }}
        onDragOver={(event) => {
          Boolean(onImageDrop) &&
            event.dataTransfer?.types.includes("Files") &&
            (hasPressedSinceSelection || setHasPressedSinceSelection(true),
            event.preventDefault(),
            (event.dataTransfer.dropEffect = isEventInsideTarget(event)
              ? "copy"
              : "none"));
        }}
        onDrop={(event) => {
          setHasPressedSinceSelection(false);
          if (!onImageDrop) return;
          let items = [...(event.dataTransfer?.files ?? [])];
          if (
            items.length === 0 ||
            (event.preventDefault(),
            event.stopPropagation(),
            !isEventInsideTarget(event))
          )
            return;
          let bounds = event.currentTarget.getBoundingClientRect();
          onImageDrop(
            items,
            camera.get().x +
              (event.clientX - bounds.left) / camera.get().scale,
            camera.get().y +
              (event.clientY - bounds.top) / camera.get().scale,
          );
        }}
        onContextMenu={(...args: Parameters<typeof openCanvasContextMenu> extends [unknown, ...infer Rest] ? Rest : never) => (openCanvasContextMenu)({ get isContextMenuPointerEvent() { return isContextMenuPointerEvent; }, get isEventInsideTarget() { return isEventInsideTarget; }, get onCanvasMenu() { return onCanvasMenu; }, get handleCanvasMenu() { return handleCanvasMenu; }, get deferredContextClick() { return deferredContextClick; }, get scrimRightClickRef() { return scrimRightClickRef; }, get isCanvasInertRef() { return isCanvasInertRef; }, get activeGesturesRef() { return activeGesturesRef; }, get fullscreenFileRef() { return fullscreenFileRef; } }, ...args)}
        onPointerDown={(...args: Parameters<typeof pressCanvasBackground> extends [unknown, ...infer Rest] ? Rest : never) => (pressCanvasBackground)({ get shouldPanFromTarget() { return shouldPanFromTarget; }, get isPanPointerEvent() { return isPanPointerEvent; }, get shouldStartMarquee() { return shouldStartMarquee; }, get clientToCanvasPoint() { return clientToCanvasPoint; }, get beginMarquee() { return beginMarquee; }, get isEventInsideTarget() { return isEventInsideTarget; }, get trackPointerGesture() { return trackPointerGesture; }, get camera() { return camera; }, get manifest() { return manifest; }, get onAddAnnotation() { return onAddAnnotation; }, get onAddPen() { return onAddPen; }, get onAddShape() { return onAddShape; }, get onClearSelection() { return onClearSelection; }, get onDrawArtboard() { return onDrawArtboard; }, get onPlaceBlocked() { return onPlaceBlocked; }, get onPlaceTool() { return onPlaceTool; }, get deferredContextClick() { return deferredContextClick; }, get isCanvasInertRef() { return isCanvasInertRef; }, get activeGesturesRef() { return activeGesturesRef; }, get trackGesture() { return trackGesture; }, get enteredFileRef() { return enteredFileRef; }, get canEditCanvasRef() { return canEditCanvasRef; }, get blockedFiles() { return blockedFiles; }, get fullscreenFileRef() { return fullscreenFileRef; }, get setPointerGhost() { return setPointerGhost; }, get backgroundPressRef() { return backgroundPressRef; }, get setShapeDraft() { return setShapeDraft; }, get setFrameDraft() { return setFrameDraft; }, get armedToolRef() { return armedToolRef; }, get spaceHeldRef() { return spaceHeldRef; } }, ...args)}
      >
        <span id={hintId} hidden={true}>
          {PressReturnToGoIntoThisMessage()}
        </span>
        <div
          ref={camera.attach}
          data-mega-world={""}
          aria-busy={props.turnBusy ? true : undefined}
          className={"absolute left-0 top-0"}
          style={{
            transformOrigin: "0 0",
          }}
        >
          {elementGroupBox &&
            canEditCanvas &&
            fullscreenFile == null &&
            (armedTool == null || armedTool === "select") && (<div
                data-mega-chrome={"set-box-pad"}
                data-testid={"mega-set-box-pad"}
                className={"absolute cursor-grab"}
                style={{
                  left: elementGroupBox.x,
                  top: elementGroupBox.y,
                  width: elementGroupBox.w,
                  height: elementGroupBox.h,
                }}
                onPointerDown={(event) => {
                  event.button !== 0 ||
                    event.pointerType === "touch" ||
                    event.shiftKey ||
                    event.metaKey ||
                    event.ctrlKey ||
                    event.altKey ||
                    (event.stopPropagation(),
                    beginElementMove({
                      pointerId: event.pointerId,
                      captureEl: event.currentTarget,
                      clientX: event.clientX,
                      clientY: event.clientY,
                      leader: {
                        box: true,
                      },
                      stillAction: () =>
                        onSelectObjects(
                          emptyBoardSelection,
                          "replace",
                        ),
                      armWait: null,
                      heldCover: null,
                    }));
                }}
              />)}
          {setMoveGhost &&
            fullscreenFile == null && (wrapInCameraPortal(
              "set-ghost",
              <div
                data-testid={"mega-set-ghost"}
                aria-hidden={"true"}
                className={"pointer-events-none absolute left-0 top-0"}
                style={{
                  ...PickerRuntimeScriptTAppAccentConfig,
                  zIndex: 40,
                }}
              >
                {setMoveGhost.map(
                  (ghostRect: { x: number; y: number; w: number; h: number }, index: number) => (
                    <div
                      key={index}
                      className={"absolute rounded-[2px]"}
                      style={{
                        left: ghostRect.x,
                        top: ghostRect.y,
                        width: ghostRect.w,
                        height: ghostRect.h,
                        border: "1px dashed var(--t-app-accent)",
                        background:
                          "color-mix(in srgb, var(--t-app-accent) 12%, transparent)",
                      }}
                    />
                  ),
                )}
              </div>,
            ))}
          {props.pendingBoards != null &&
            props.pendingBoards.length > 0 &&
            fullscreenFile == null && (<ConditionalPortal on={usesCameraPortal} to={objectsPortalHost}>
                <div
                  ref={usesCameraPortal ? registerTransformTarget : undefined}
                  className={
                    "pointer-events-none absolute left-0 top-0 h-0 w-0"
                  }
                  style={{
                    transformOrigin: "0 0",
                    isolation: "isolate",
                  }}
                >
                  <PendingArtboards
                    boards={props.pendingBoards}
                    sheen={!usesCameraPortal}
                  />
                </div>
              </ConditionalPortal>)}
          <ConditionalPortal on={usesCameraPortal} to={artboardsPortalHost}>
            <div
              style={{
                isolation: "isolate",
              }}
            >
              {stackedArtboards.map(({ spec, z }: { spec: Artboard & { radius?: number | readonly [number, number, number, number] }; z: number }) => {
                const slot = deriveArtboardSlot({
                  spec, focusedFile, selectedArtboards, enteredFile, emptyPieces, keyboardInsideFile,
                  linkedArtboards, fullscreenFile,
                  playingFile, canEditCanvas, isTouchPointer, armedTool, armedEmpty,
                  hasSetMoveCommit: onSetMoveCommit != null, hasMultiGroupSelection, heldCover,
                  isCanvasInteractive, shouldDelayArtboardMount,
                  manifestArtboardCount: manifest.artboards.length,
                  getAboveDistance: (file: string) =>
                    artboardAboveDistances(manifest.artboards).get(file),
                  isPhoneCanvas, phone, renamingFile,
                  tweaksOpenFile, hoveredFile, livePins, usesCameraPortal,
                  maxInteractivePreviewCount, mountedFiles, overBudgetPreviewFile,
                  artboardHeaderThemes, coverFiles: props.coverFiles, blockedFiles, artboardNotice,
                });
                // 保留列表中的带 key 根节点及 iframe 的协调层级。
                return ArtboardSlotView({
                  spec, z, slot,
                  view: {
                    usesCameraPortal, registerPortalPlacement, camera, canEditCanvas, editable,
                    isCanvasInteractive, isCanvasInert, isPhoneCanvas, fullscreenFile, fullscreenBox, deviceChrome,
                    activeCropElement, blockedFiles, artboardPicking, isNotArtboardPicking, armedTool,
                    isTouchPointer, hasPressedSinceSelection, canvasRootRef, getChromeSlotRef, options: props,
                  },
                  selection: {
                    onSetMoveCommit, onFocus, selectionRef, selectArtboard, selectedArtboards,
                    isMultiSelection, hasMultiGroupSelection, onSelectObjects, onEnterPiece,
                  },
                  gestures: {
                    titleHoverRef, setHoveredFile, isPointerAboveOtherTitle, trackTitleHover,
                    cancelHoverCurtain, hasSelectedElements, beginElementMove: beginElementMove as unknown as SlotGestures["beginElementMove"], beginBoardDragBound: beginBoardDragBound as unknown as SlotGestures["beginBoardDragBound"],
                    onDuplicateObjects, pressArtboardCoverBound: pressArtboardCoverBound as unknown as SlotGestures["pressArtboardCoverBound"], dragSessionRef, dragReleaseRef,
                    updateBoardDragBound, manifestRef, onManifestChange, buildSnapReferenceLines: buildSnapReferenceLines as unknown as SlotGestures["buildSnapReferenceLines"],
                    trackHandleDragGestureBound, setSnapGuides, onFaceDoubleClick, coverPressRef,
                    armedToolRef, activateArtboardPreview, endBoardDragForEvent, scheduleHoverCurtain,
                  },
                  header: {
                    isEventInsideTarget: isEventInsideTarget as unknown as SlotHeader["isEventInsideTarget"], onRenameArtboard, renameCancelledRef, setRenamingFile,
                    renamingFile, entries, hintId, keyboardController, handleArtboardActivate,
                    shouldYieldEscape, tweakRows, tweaksOpenFile, onToggleTweaks, onPlayArtboard,
                    onExpandArtboard, artboardProblems, showProblems, toggleTweaks, togglePlayArtboard,
                    expandArtboardBlurred,
                  },
                  exports: {
                    artboardPanel, manifest, exportDisabledReason, exportRules, onExportArtboard,
                    onExportArtboardPdf, onExportArtboardHtmlZip, onExportAllArtboardsPdf,
                    onExportSelectedArtboardsPdf, handleExportOpenChange,
                  },
                  preview: {
                    stableFrameSize, chromeSlots, expandingFile, streamDragFile, loadHeaderTheme,
                    canvasScaleRef, assets, doc, actionsRef, exitGuardRef, textEditOpenRef,
                    settleSessionRef, commitOpenTextEditRef, frameArmed, sessionEpoch, dsVarNames,
                    toolResetTick, artboardSettings, canvasObject, outlineWithComponents,
                    presentPropsTick, placeRequest, trackGesture, onContentHull, onTweaksRow,
                    onTweaksDirty, onOpenTweaks, openTweaks, registerArtboardHandle,
                    notifyPreviewDropNotice, onHistoryPush, onModelReparsed, onHistoryApply,
                    onHistoryRevoke, onHistoryDrop, onTweakEdit, onSelectionEvent, onSelectionSeq,
                    handleGestureStream, handleTextEditState, onArtboardReady, onDefinedVars,
                    handleBlockedChange, onArtboardProblems, routeForwardedKey, handleDragEvent,
                    onBoxEvent, handleModifierKey, handlePanZoom, onRepeatRefused,
                    onSessionDirtyChange, onEditInput, onLocalEdit, onUndoStack, onToolChange,
                    onOpenFile, openFile, pasteImages, dropVideos, handlePointerPresence,
                    handlePointerAt, onPresentPropsHandled, onPlaceHandled,
                  },
                });
              })}
            </div>
          </ConditionalPortal>
          {fullscreenFile == null && (((...args: Parameters<typeof renderCanvasObjects> extends [unknown, ...infer Rest] ? Rest : never) => (renderCanvasObjects)({ get armedTool() { return armedTool; }, get cropAnnotationFrame() { return cropAnnotationFrame; }, get beginImageCrop() { return beginImageCrop; }, get trackPointerGesture() { return trackPointerGesture; }, get updateAnnotation() { return updateAnnotation; }, get buildSnapReferenceLines() { return buildSnapReferenceLines; }, get registerTransformTarget() { return registerTransformTarget; }, get buildObjectPressHandlersBound() { return buildObjectPressHandlersBound; }, get enterVectorEdit() { return enterVectorEdit; }, get isAnnotationUnder() { return isAnnotationUnder; }, get camera() { return camera; }, get entry() { return entry; }, get manifest() { return manifest; }, get selectedNotes() { return selectedNotes; }, get setMeasuredNoteSizes() { return setMeasuredNoteSizes; }, get setQuickActionsState() { return setQuickActionsState; }, get cropSession() { return cropSession; }, get forceRender() { return forceRender; }, get isCanvasInert() { return isCanvasInert; }, get trackGesture() { return trackGesture; }, get canEditCanvas() { return canEditCanvas; }, get resolvePreviewUrl() { return resolvePreviewUrl; }, get isMultiSelection() { return isMultiSelection; }, get usesCameraPortal() { return usesCameraPortal; }, get chromePortalHost() { return chromePortalHost; }, get objectsPortalHost() { return objectsPortalHost; }, get singleSelectedNoteId() { return singleSelectedNoteId; }, get setSnapGuides() { return setSnapGuides; } }, ...args))())}
          {artboardNotice &&
            fullscreenFile == null && (manifest.artboards.map((artboard: Artboard) => {
              let notice = artboardNotice(artboard.file);
              return (
                notice != null &&
                wrapInCameraPortal(
                  uiMessage("canvas.interactionLayer.notice") + artboard.file,
                  (() => {
                    const NoticeAnchorComponent = ArtboardNoticeAnchor;
                    const noticeAnchorProps = {
                      x: artboard.x,
                      y: artboard.y + artboard.h,
                      w: artboard.w,
                      inert: isCanvasInert,
                      stamp: camera.stamp,
                      children: notice,
                    } as const;
                    const noticeKey = artboard.file;
                    return <NoticeAnchorComponent key={noticeKey} {...noticeAnchorProps} />;
                  })(),
                )
              );
            }))}
          {selectionBox &&
            fullscreenFile == null && (wrapInCameraPortal(
              "group-box",
              <div
                data-mega-chrome={"group-resize"}
                data-testid={elementGroupBox ? "mega-set-box" : "mega-group-box"}
                className={"pointer-events-none absolute"}
                style={{
                  left: selectionBox.x,
                  top: selectionBox.y,
                  width: selectionBox.w,
                  height: selectionBox.h,
                }}
              >
                <ViewportScale>
                  {(viewportScale) => (
                    <SelectionRing
                      frame={{
                        x: 0,
                        y: 0,
                        w: selectionBox.w,
                        h: selectionBox.h,
                      }}
                      scale={viewportScale}
                      rotation={
                        selectionRotation ? (selectionRotation * Math.PI) / 180 : undefined
                      }
                      angleLabel={
                        groupTransformPreview?.turning
                          ? String(groupTransformPreview.deg) + "\xB0"
                          : undefined
                      }
                      grips={isResizeDisabled ? "none" : "corners"}
                      edgeStrips={!isRotatedSelection}
                      onResizeStart={beginGroupResize}
                      onRotateStart={
                        !isResizeDisabled && isNotesOnlySelection ? beginGroupRotate : undefined
                      }
                      rotateDisabledReason={isResizeDisabled ? undefined : resizeDisabledReason}
                    />
                  )}
                </ViewportScale>
              </div>,
            ))}
          {cropSession &&
            cropAnnotation?.kind === "image" && (((...args: Parameters<typeof renderImageCropEditor> extends [unknown, ...infer Rest] ? Rest : never) => (renderImageCropEditor)({ get cropAnnotationFrame() { return cropAnnotationFrame; }, get trackPointerGesture() { return trackPointerGesture; }, get wrapInCameraPortal() { return wrapInCameraPortal; }, get cropSession() { return cropSession; }, get setCropSession() { return setCropSession; }, get finishImageCrop() { return finishImageCrop; }, get cropAnnotation() { return cropAnnotation; }, get trackGesture() { return trackGesture; }, get resolvePreviewUrl() { return resolvePreviewUrl; } }, ...args))())}
          {notePlacement && armedTool === "note" && (
            noteVariant === "spec" ? (
              <div
                data-testid={"mega-design-note-ghost"}
                aria-hidden={"true"}
                className={"mdn-design-note-ghost pointer-events-none absolute z-30"}
                style={{
                  left: notePlacement.x,
                  top: notePlacement.y,
                  width: defaultNoteWidth,
                }}
              >
                <div className={"mdn-note-design-header"}>
                  <span className={"mdn-note-design-label"}>
                    <Icon name={"DesignNote"} size={"xs"} />
                    {uiMessage("canvas.note.designNoteLabel")}
                  </span>
                </div>
                <div className={"mdn-design-note-ghost-body"} />
                <div className={"mdn-note-design-footer"}>
                  <span className={"mdn-note-design-unlinked"}>
                    {uiMessage("inspector.designNote.noLinkedArtboards")}
                  </span>
                </div>
              </div>
            ) : (
              <div
                data-testid={"mega-note-ghost"}
                aria-hidden={"true"}
                className={
                  "pointer-events-none absolute z-30 rounded-[12px] border border-dashed border-black/25 opacity-70"
                }
                style={{
                  left: notePlacement.x,
                  top: notePlacement.y,
                  width: defaultNoteWidth,
                  height: NotesLinkEditingLh({
                    id: "",
                    x: 0,
                    y: 0,
                    w: 0,
                    text: "",
                  }),
                  background: Fef3a2Value,
                }}
              />
            )
          )}
          {frameDraft && (<div
              data-testid={"mega-pen-ghost"}
              className={"pointer-events-none contents"}
            >
              <CanvasShape_r
                spec={{
                  id: "pen-ghost",
                  kind: "pen",
                  ...frameDraft,
                }}
                scale={entry.scale}
                editing={false}
                selected={false}
                objectPress={{}}
                onChange={() => {}}
                onGesture={() => {}}
                armWindowGestureEnd={() => {}}
              />
            </div>)}
          {shapeDraft && shapeDraft.onCanvas && shapeDraft.tool !== "text" && (<div
              data-testid={"mega-place-ghost"}
              className={"pointer-events-none contents"}
            >
              <CanvasShape_r
                spec={placementGhostAnnotation(shapeDraft)}
                scale={entry.scale}
                editing={false}
                selected={false}
                objectPress={{}}
                onChange={() => {}}
                onGesture={() => {}}
                armWindowGestureEnd={() => {}}
              />
            </div>)}
          {shapeDraft && !(shapeDraft.onCanvas && shapeDraft.tool !== "text") && (<div
              data-testid={"mega-place-ghost"}
              className={joinClassNames(
                "pointer-events-none absolute z-30",
                !isLineDraft &&
                  "border-solid border-app-accent/80 bg-app-accent/10",
                shapeDraft.tool === "oval" && "rounded-full",
              )}
              style={{
                ...PickerRuntimeScriptTAppAccentConfig,
                borderWidth: isLineDraft ? 0 : 1.5 / entry.scale,
                left: shapeDraft.x,
                top: shapeDraft.y,
                width: Math.max(shapeDraft.w, isLineDraft ? 8 : 0),
                height: Math.max(shapeDraft.h, isLineDraft ? 8 : 0),
              }}
            >
              {isLineDraft && (<svg
                  width={"100%"}
                  height={"100%"}
                  viewBox={
                    "0 0 " +
                    Math.max(shapeDraft.w, 8) +
                    " " +
                    Math.max(shapeDraft.h, 8)
                  }
                  style={{
                    display: "block",
                    overflow: "visible",
                  }}
                >
                  <defs>
                    <marker
                      id={"mega-place-arrow-head"}
                      orient={"auto"}
                      markerWidth={"5"}
                      markerHeight={"5"}
                      refX={
                        SvgArrowsConstant -
                        arrowHeadTipInset
                      }
                      refY={arrowHeadHalfHeight}
                      overflow={"visible"}
                    >
                      <path
                        d={SvgArrowsCss}
                        stroke={"none"}
                        style={{
                          fill: "var(--t-app-accent)",
                        }}
                      />
                    </marker>
                  </defs>
                  <line
                    x1={lineDraftEndpoints?.x1}
                    y1={lineDraftEndpoints?.y1}
                    x2={lineDraftEndpoints?.x2}
                    y2={lineDraftEndpoints?.y2}
                    stroke={"var(--t-app-accent)"}
                    strokeWidth={4 / entry.scale}
                    strokeLinecap={"round"}
                    markerEnd={
                      shapeDraft.tool === "arrow"
                        ? "url(#mega-place-arrow-head)"
                        : undefined
                    }
                  />
                </svg>)}
            </div>)}
          {pointerGhost && (<div
              data-testid={"mega-draw-ghost"}
              className={
                "pointer-events-none absolute z-30 rounded-sm border-2 border-dashed border-app-accent/70 bg-app-accent/5"
              }
              style={{
                ...PickerRuntimeScriptTAppAccentConfig,
                left: pointerGhost.x,
                top: pointerGhost.y,
                width: pointerGhost.w,
                height: pointerGhost.h,
              }}
            />)}
          <PictureDropGhosts
            page={props.ghostPage ?? ""}
            artboards={
              focusedContentRect
                ? manifest.artboards.map(
                    (artboard: Artboard) =>
                      artboard.file === focusedContentRect.file ? focusedContentRect : artboard,
                  )
                : manifest.artboards
            }
          />
          {props.pendingPictures != null &&
            props.pendingPictures.length > 0 && (wrapInCameraPortal(
              "pending",
              props.pendingPictures.map(
                (picture) =>
                  (() => {
                    const PendingPictureComponent = "div";
                    const pendingPictureProps = {
                      "data-testid": "mega-picture-pending",
                      "data-mega-chrome": "picture-pending",
                      className: "pointer-events-none absolute z-30",
                      style: {
                        left: picture.x,
                        top: picture.y,
                        width: picture.w,
                        height: picture.h,
                      },
                      children: [
                        <img
                          aria-hidden={"true"}
                          src={picture.url}
                          alt={""}
                          draggable={false}
                          className={"absolute inset-0 h-full w-full"}
                          style={{
                            objectFit: "fill",
                          }}
                        />,
                        <UploadingOverlay />,
                      ],
                    } as const;
                    const pendingPictureKey = picture.key;
                    return <PendingPictureComponent key={pendingPictureKey} {...pendingPictureProps} />;
                  })(),
              ),
            ))}
          {dragPreviewItems != null &&
            dragPreviewItems.length > 0 && (wrapInCameraPortal(
              "dup-ghosts",
              dragPreviewItems.map(
                (previewItem: { x: number; y: number; w: number; h: number }, index: number) => (
                  <div
                    key={index}
                    data-testid={"mega-dup-ghost"}
                    className={
                      "pointer-events-none absolute z-30 rounded-sm border-2 border-dashed border-app-accent/70 bg-app-accent/5"
                    }
                    style={{
                      ...PickerRuntimeScriptTAppAccentConfig,
                      left: previewItem.x,
                      top: previewItem.y,
                      width: previewItem.w,
                      height: previewItem.h,
                    }}
                  />
                ),
              ),
            ))}
          {props.worldOverlay}
        </div>
        {usesCameraPortal && (<div
            ref={setObjectsPortalHost}
            data-mega-lifted={"under"}
            aria-busy={props.turnBusy ? true : undefined}
            className={"absolute left-0 top-0 h-0 w-0"}
          />)}
        {usesCameraPortal && (<div
            ref={setArtboardsPortalHost}
            data-mega-lifted={"tiles"}
            aria-busy={props.turnBusy ? true : undefined}
            className={"absolute left-0 top-0 h-0 w-0"}
          />)}
        {usesCameraPortal && (<div
            ref={setChromePortalHost}
            data-mega-lifted={"notes"}
            aria-busy={props.turnBusy ? true : undefined}
            className={"absolute left-0 top-0 h-0 w-0"}
          />)}
        {usesCameraPortal && (<div
            ref={setNotesPortalHost}
            data-mega-lifted={"chrome"}
            className={"absolute left-0 top-0 h-0 w-0"}
          />)}
        {isMarqueeActive && (<div
            ref={setMarqueeElement}
            data-testid={"mega-marquee"}
            aria-hidden={"true"}
            className={
              "pointer-events-none absolute z-30 bg-accent-muted outline-1 -outline-offset-1 outline-fill-accent"
            }
          />)}
        {snapGuides && fullscreenFile == null && (<CanvasSnapGuides guides={snapGuides} />)}
        {gapGuides && fullscreenFile == null && (<CanvasGapGuides gaps={gapGuides} />)}
        {dragToast && (<div
            data-mega-chrome={"drag-toast"}
            data-testid={"mega-drag-toast"}
            className={
              "pointer-events-none absolute bottom-4 left-1/2 z-40 -translate-x-1/2 rounded-md border bg-page px-3 py-1.5 text-xs shadow-lg"
            }
          >
            {dragToast}
          </div>)}
        {dragGhost && dragGhostLayout && (<div
            data-mega-chrome={"drag-ghost"}
            data-testid={"mega-drag-ghost"}
            data-ghost={dragGhost.alt ? "copy" : "move"}
            aria-label={(dragGhost.alt ? uiMessage("canvas.interactionLayer.copy") : uiMessage("canvas.interactionLayer.move")) + dragGhost.label}
            className={"pointer-events-none absolute z-40"}
            style={{
              ...PickerRuntimeScriptTAppAccentConfig,
              left: dragGhostLayout.left,
              top: dragGhostLayout.top,
              width: dragGhostLayout.width,
              height: dragGhostLayout.height,
            }}
          >
            <div
              className={
                "absolute inset-0 overflow-hidden rounded-sm border border-dashed border-app-accent/70"
              }
            >
              {dragGhost.ghost != null && ((() => {
                  const GhostFrameComponent = PlacementGhostFrame;
                  const ghostFrameProps = {
                    ghost: dragGhost.ghost,
                    style: {
                      width: dragGhostLayout.box.w,
                      height: dragGhostLayout.box.h,
                      transform: `scale(${dragGhostLayout.s})`,
                      transformOrigin: "0 0",
                    },
                  } as const;
                  const ghostFrameKey = dragGhost.key;
                  return <GhostFrameComponent key={ghostFrameKey} {...ghostFrameProps} />;
                })())}
            </div>
            {dragGhost.alt && (<span
                data-testid={"mega-drag-ghost-copy"}
                className={
                  "absolute -right-2 -top-2 flex h-4 w-4 items-center justify-center rounded-full bg-app-accent text-[12px] font-semibold leading-none text-white shadow-md"
                }
              >
                {"+"}
              </span>)}
          </div>)}
        {dragGhost && !dragGhostLayout && (<div
            data-mega-chrome={"drag-ghost"}
            data-testid={"mega-drag-ghost"}
            className={
              "pointer-events-none absolute z-40 rounded-md border border-app-accent bg-page/90 px-2 py-1 text-xs shadow-md"
            }
            style={{
              ...PickerRuntimeScriptTAppAccentConfig,
              left: (dragGhost.x - entry.x) * entry.scale + 8,
              top: (dragGhost.y - entry.y) * entry.scale + 8,
            }}
          >
            {dragGhost.alt ? (uiMessage("canvas.interactionLayer.copy")) : (uiMessage("canvas.interactionLayer.move"))}
            {dragGhost.label}
          </div>)}
        {isPanBlanketActive && fullscreenFile == null ? (<div
            data-mega-pan-blanket={""}
            data-testid={"mega-pan-overlay"}
            className={
              "absolute inset-0 z-[35] cursor-grab active:cursor-grabbing"
            }
          />) : (null)}
        {canEditCanvas &&
          !isGestureActive &&
          fullscreenFile == null &&
          singleSelectedNoteId != null &&
          !supportsClickPlacement(armedTool) &&
          armedTool !== "draw" && (((...args: Parameters<typeof renderAnnotationQuickActions> extends [unknown, ...infer Rest] ? Rest : never) => (renderAnnotationQuickActions)({ get findPictureElements() { return findPictureElements; }, get beginImageCrop() { return beginImageCrop; }, get updateAnnotation() { return updateAnnotation; }, get getAnnotationBox() { return getAnnotationBox; }, get manifest() { return manifest; }, get onAnnotationCss() { return onAnnotationCss; }, get onDeleteAnnotation() { return onDeleteAnnotation; }, get onOpenPropsPanel() { return onOpenPropsPanel; }, get onReplaceAnnotationMedia() { return onReplaceAnnotationMedia; }, get quickActionsState() { return quickActionsState; }, get cropSession() { return cropSession; }, get finishImageCrop() { return finishImageCrop; }, get inspectorPosture() { return inspectorPosture; }, get openPropsPanel() { return openPropsPanel; }, get isInspectorSheet() { return isInspectorSheet; }, get canEditCanvas() { return canEditCanvas; }, get resolvePreviewUrl() { return resolvePreviewUrl; }, get isPhoneCanvas() { return isPhoneCanvas; }, get singleSelectedNoteId() { return singleSelectedNoteId; }, get composeNoteComment() { return composeNoteComment; } }, ...args))())}
        <CanvasComments
          manifest={manifest as CommentManifest}
          documentRef={props.commentDocumentRef}
          annBox={getAnnotationBox}
          annUnder={isAnnotationUnder as unknown as (note: CommentNote) => boolean}
          pageKey={pageKey}
          camera={camera}
          surfaceRef={canvasRootRef}
          handlesRef={artboardHandlesRef}
          fullscreenFile={fullscreenFile ?? null}
          fullscreenFrame={focusedContentRect}
          playing={playingFile != null}
          showComments={showComments}
          onEditComment={onEditComment}
          onReveal={onRevealComment}
          onController={(controller) => {
            setCommentsController(controller);
            onCommentsController?.(controller);
          }}
          onModeChange={(isCommenting) => {
            setIsCanvasInert(isCommenting);
            onCommenting?.(isCommenting);
            isCommenting && onClearSelection();
          }}
          armedTool={armedTool}
          spaceHeld={spaceHeld}
          keyHeld={
            isGestureActive || isGestureStreaming || streamDragFile != null || textEditState != null
          }
        />
        {canEditCanvas &&
          (!elementMenuHidden || crossFile != null) &&
          !isGestureActive &&
          !isGestureStreaming &&
          streamDragFile == null &&
          elementSelection &&
          elementSelection.count > 0 &&
          elementSelection.rect &&
          hasSelectionQuickActions({
            text: quickProps?.text ?? 0,
            shape: quickProps?.shape ?? 0,
            box: quickProps?.box ?? 0,
            image: quickProps?.image ?? 0,
            other: quickProps?.other ?? 0,
            line: quickProps?.line ?? 0,
            crossFile: crossFile != null,
            sidebarVisible: false,
            textEdit: textEditState,
            editDoor: quickProps?.onEditText != null,
            commentDoor: composeElementComment != null,
          }) && (((...args: Parameters<typeof renderSelectionQuickActions> extends [unknown, ...infer Rest] ? Rest : never) => (renderSelectionQuickActions)({ get crossFile() { return crossFile; }, get elementSelection() { return elementSelection; }, get manifest() { return manifest; }, get quickProps() { return quickProps; }, get seed() { return seed; }, get textEditState() { return textEditState; }, get inspectorPosture() { return inspectorPosture; }, get hasTouchToolbar() { return hasTouchToolbar; }, get openPropsPanel() { return openPropsPanel; }, get applyQuickProps() { return applyQuickProps; }, get handleQuickGesture() { return handleQuickGesture; }, get handleTextFormat() { return handleTextFormat; }, get editQuickText() { return editQuickText; }, get replaceQuickImage() { return replaceQuickImage; }, get cropQuickImage() { return cropQuickImage; }, get replaceQuickVideo() { return replaceQuickVideo; }, get isInspectorSheet() { return isInspectorSheet; }, get findQuickVideo() { return findQuickVideo; }, get linkQuickElement() { return linkQuickElement; }, get composeElementCommentLatest() { return composeElementCommentLatest; }, get composeElementComment() { return composeElementComment; } }, ...args))())}
      </div>
    </ViewportContext.Provider>
  );
}

export {
  canvasDragSequence,
  CanvasInteractionLayer,
  toggleArtboardDragCurtain,
};
// 保留 install（spec 例外 ③ 跨模块调用：调用其他模块的 resetCanvasDragSequence）
export function installCanvasInteractionLayer(): () => void {
  return () => {
    resetCanvasDragSequence();
  };
}
