import { copyArtboardReference, copyElementReference } from "../editor/clipboard/copy-reference";
import { uiOperation } from '@minedesign/contracts/ui-value';
import { useUiLocale } from '../ui-locale.ts';
import { uiMessage } from '@minedesign/contracts/ui-messages';
/** Restored application module; prepare first, initialize in original order. */
import { initializeDesignKeyboardBindings } from "../application/document-root";
import { CanvasImagePlacementError, imagePlacementRejectionReason, jsx_Gn, validateCanvasPlacedImage } from "./image-placement";
import { annotationColor, CanvasAnnotationShapeStyleLineArrowPenConfig } from "./annotation-shape-style";
import { artboardTextSnapshotLimit } from "./content-snapshots";
import { createDesignContextPublisher } from "./context-publisher";
import { creationSequenceEnabled, DesignCreationCursor, useDesignCreationProgress } from "./creation-progress";
import { CanvasEmptyState } from "./empty-notice";
import { refreshDesktopRendering } from "./desktop-refresh";
import { useCanvasExportCommands } from "./design-canvas/export-commands";
import {
  InspectorPanelMount, InspectorPanelToggle, inspectorFocusRegion, useCanvasInspectorPanel,
  useHostedInspectorPanel, useInspectorEntryPoints, useInspectorPanelShortcut,
} from "./design-canvas/inspector-panel";
import { useArtboardManifestEdits, useCanvasArtboardSettings } from "./design-canvas/artboard-settings";
import { useCanvasArtboardFocus } from "./design-canvas/artboard-focus";
import { useCanvasCommandHolds, useCanvasCommandRouting } from "./design-canvas/commands";
import { useDesignContextReporting } from "./design-canvas/context-reporting";
import { useCanvasOutlineKeyboard } from "./design-canvas/outline-keyboard";
import { useCanvasManifest } from "./design-canvas/manifest";
import { useCanvasDocumentActivity } from "./design-canvas/document-activity";
import { useCanvasHistoryTransactions, useCanvasSessionHistory } from "./design-canvas/session-history";
import { CanvasInlineViewToolbar, useCanvasScaleSubscription, useCanvasViewToolbar } from "./design-canvas/view-toolbar";
import { useFrameSelection } from "./design-canvas/frame-selection";
import { useFramelessArtboardSizing } from "./design-canvas/frameless-sizing";
import { useCanvasPageNavigation } from "./design-canvas/page-navigation";
import { useCanvasPageMenu } from "./design-canvas/page-menu";
import { useCanvasAnnotationCommands } from "./design-canvas/annotation-commands";
import { saveCanvasLaunchView, useCanvasSave, useCanvasSaveOnExit } from "./design-canvas/save";
import { promptCanvasValue } from "./dialogs";
import { useCanvasArtboardProblems } from "./error-notices";
import { CanvasInteractionLayer } from "./interaction-layer";
import { useCanvasKeyboardFocus } from "./keyboard-focus";
import { keyboardNavigationMode } from "./keyboard-navigation";
import { applyCanvasManifestHistory, canvasHistoryAnnouncementMode, compatibleRestoredCanvasLaunch, filterSettingHistoryStep, repairCanvasLaunchAfterDeletion } from "./manifest-history";
import { groupNavigableArtboards, initialFocusedArtboard, prototypeFileFromPlaceFragment } from "./navigation";
import { assignImplicitFirstCanvasPage, neighboringCanvasPageId, remainingCanvasPageObjects, restoreCanvasPageSpec, retargetCanvasPageHistory } from "./page-operations";
import { avoidPastedObjectCollisions, defaultPlacedImageSize, droppedImageLabel, droppedImageMarkup, droppedImagePlacement, insertBlankArtboardMarkup, pasteCascadeStep, pastedObjectsBounds, pastedObjectsOrigin, pointerCoordinates, safeDroppedImageAltText, visibleArtboardCenter } from "./paste-placement";
import { getPhoneCanvasStorage, phoneCanvasStorageKey, usePhoneCanvasVisibility, wasPhoneCanvasKilled } from "./phone-visibility";
import { classifyPlaceLink } from "./place-link";
import { distanceBetweenRects, isSmallTouchDevice, shouldDelayPreviewMount } from "./preview-mounting";
import { isInteractivePreviewTarget, withClosedPreview } from "./preview-navigation";
import { isArtboardInViewport, sameViewport, ViewportContext, ViewportScale } from "./viewport-store";
import { afterNextPaint, boardSelectionKey, canApplyTextEditHistory, canNavigateSelection, travelCommitTimeoutMs, CanvasWorkingStateContext, CanvasWorkingStateHandler, isTextEditHistoryKind, CanvasWorkingStateJoin, releaseGuardMs, CanvasWorkingStatePrint, CanvasWorkingStateReplace, CanvasWorkingStateWidth, createDropGhost, handleInlineUndoKey, imageHeaderDimensions, isSessionCancelMessage, isSvgFile, keyboardNudgeDelta, markDropPerformance, nudgeCanvasObjects, pngPhysicalDimensions, positionedVideoHtml, previewImageFile, rasterImageDimensions, reduceSessionCancellation, sameSelectedObjectFiles, sameSelectionStructure, selectionAfterElementEdits, selectionNavigationScope, sessionAllowsMutation, stepInlineHistory, updateTextEditHistoryCounts, uploadDesignFile, uploadDesignVideo, useCanvasWorkingState as R_useCanvasWorkingState, videoFileTitle } from "./working-state";
import { CanvasZoomControl } from "./zoom";
import type { CancelEvent } from "./working-state";
import { Button } from "@minedesign/cds/button/button";
import { Icon } from "@minedesign/cds/components/icon";
import { MenuMenuAssignValue } from "@minedesign/cds/menu/menu";
import { createPresenceReporter, PeerCursors } from "../collaboration/peer-cursors";
import { usePresenceComposer as R_usePresenceComposer } from "../collaboration/presence-composer";
import { ArtboardPeerSelectionRings, CanvasPeerSelectionRings, createPeerSelectionStore, encodeArtboardSelectionPath, encodedElementPathPattern, normalizeSelectedArtboardPaths, useCanvasPeerSelections as R_useCanvasPeerSelections } from "../collaboration/selection-paths";
import { useUiText } from "../comments/feedback-panel";
import { createPageScrollStore, PageCommentSurface, pageCommentSurfaceKey } from "../comments/page-surfaces";
import { npm_useLocalStorage_QP } from "../dependencies";
import { mergeDesignSystemFileOverlay } from "../design-system/file-overlay";
import { getDesignSystemFiles } from "../design-system/published-files";
import { hasPendingFileOverlay } from "../design-system/type-declarations";
import { copiedAsPngMessage, copiedAsSvgMessage, conversionFailedMessage, exportStillRunningMessage, noWidthOrHeightMessage, previewStoppedReloadMessage, notVisibleMessage, AccessibilityAnnouncementsReadyUpdatedChangedConfig, AccessibilityAnnouncementsUndoRedoConfig, undoRedoPastTense, artboardNotSelectedAnnouncement, artboardResizeAnnouncement, artboardsDeletedAnnouncement, canvasSelectionKey, clipboardActionFailureMessage, clippedSvgCopyMessage, CutValue, DeletedValue, fitContentResultMessage, flipDirectionAnnouncement, ItsPageHasNothingToDrawMessage, ItsPictureCouldnTBeMadeTryMessage, missingCopiedImagesMessage, missingSvgImagesMessage, moveDirectionAnnouncement, NothingChangedThatStepNoLongerMessage, NothingSelectedMessage, objectsDeletedAnnouncement, pageDeletedAnnouncement, pageUndoFailureMessage, pendingUndoAnnouncement, pngCopyFailureMessage, reorderAnnouncement, selectionActionRefusalAnnouncement, summarizeChangedArtboards, svgCopyFailureMessage, undoTargetAnnouncement, zoomAnnouncement } from "../editor/accessibility/announcements";
import { announce } from "../editor/accessibility/announcer";
import { EditorMenu } from "../editor/chrome/context-menu";
import { useInspectorPosture } from "../editor/chrome/inspector-sheet";
import { blockingOverlaySelector } from "../editor/chrome/overlay-state";
import { DocumentSaveStatus } from "../editor/chrome/save-status";
import { reactChromeTheme as React } from "../editor/chrome/theme";
import { useToast } from "../editor/chrome/toast";
import { annotationClipboardEntries, annotationImageReferences, blankArtboardBody, ClipboardAnnotationsLimit } from "../editor/clipboard/annotations";
import { buildArtboardClipboard, ClipboardArtboardsLimit, ClipboardArtboardsResolvedValue, ClipboardArtboardsTest, isFontDataUrl, clipboardBlobAssets, parseArtboardClipboard } from "../editor/clipboard/artboards";
import { ClipboardAssetsHandler, clipboardPayloadUsage, parseClipboardAssets, resolveClipboardPictures } from "../editor/clipboard/assets";
import { ClipboardFileTransferPasted, ClipboardFileTransferRegistry, dataUrlToBlob, dataUrlToFontFile, fileDataUrl, preparePastedArtboardFiles, remapPastedAssetFiles } from "../editor/clipboard/file-transfer";
import { buildDcDocument, positionPastedHtml } from "../editor/clipboard/html-placement";
import { sanitizePastedHtml } from "../editor/clipboard/html-sanitization";
import { canDecodeRasterImage, isPlayableImage } from "../editor/clipboard/image-validation";
import { clipboardContainsFileNames, copyClipboardObject, writeClipboardObject } from "../editor/clipboard/native";
import { buildAnnotationPaste, ClipboardPastePlanningAnnotations, ClipboardPastePlanningHandler, ClipboardPastePlanningIsArray, normalizeAnnotationPasteOrigin, parseAnnotationPaste } from "../editor/clipboard/paste-planning";
import { parseAnnotationClipboard } from "../editor/clipboard/pictures";
import { allowsClipboardImages, pngDataUrlToBlob, supportsClipboardImages, writeClipboardPng } from "../editor/clipboard/png-copy";
import { afterClipboardSettled, clearClipboardBuffers, clipboardGeneration, clipboardObjectStamp, ClipboardStateIsArray, DesignArtboardsKey, getActiveClipboardSource, getAnnotationClipboard, getArtboardClipboard, getElementClipboard, isClipboardSettling, markConsumedClipboardStamp, mirrorArtboardClipboardStamp, readArtboardClipboard, readBoundedClipboardObject, rememberClipboardStamp, setArtboardClipboard, setElementClipboard, startClipboardMark } from "../editor/clipboard/state";
import { captureClipboardSvg, svgCopyErrorMessage, writeClipboardSvg } from "../editor/clipboard/svg-copy";
import { askTrustForCodePaste, ClipboardTrustDialogTitleMessageKeepCodeConfig } from "../editor/clipboard/trust-dialog";
import { createCurrentWorkingGeneration, createWorkingFileMap, useClipboardFeatureFlag } from "../editor/clipboard/working-files";
import { flipAnnotations, artboardFlipRefusalMessage, flipStillInProgressMessage, GeometryFlipAnnotationsWytKytYtConfig, imageFlipCss, PartOfTheSelectionCouldnTBeMessage } from "../editor/geometry/flip-annotations";
import { CouldnTFlipRightNowTryAgainMessage, FinishEditingThisDrawingSPointsToMessage, FlippingThisWayWouldnTChangeItMessage, finishCroppingToFlipMessage as finishCroppingBeforeFlipMessage, partialFlipMessage } from "../editor/geometry/flip-elements";
import { createElementEditId } from "../editor/geometry/snapping";
import { useLiveDismissalGuard } from "../editor/hooks/element-and-dismissal";
import { useLatestCallback } from "../editor/hooks/latest-callback";
import { normalizeAuthoredHtml } from "../editor/html/authoring";
import { fileDropPosition, pastedRootElementCount, wrapInlinePastedHtml } from "../editor/insert/drop-targets";
import { textToParagraphHtml } from "../editor/insert/targets";
import { DcEditorGuidesVisibleKey, editorToolbarId, InspectorCommentsContext, InspectorOpenContext } from "../editor/inspector/context";
import { InspectorPropertySchemaItems } from "../editor/inspector/property-schema";
import { isContextMenuShortcut, KeyboardEditActionsCutCopyPasteConfig } from "../editor/keyboard/edit-actions";
import { focusedOutlineRow, isEditingInputTarget, isPropertyEditorTarget, McFindAttribute } from "../editor/keyboard/find";
import { imagePasteRefusal, isCanvasEnterAction } from "../editor/keyboard/paste";
import { isDuplicateShortcut, keyboardShortcutLabel } from "../editor/keyboard/shortcuts";
import { imageCropCss } from "../editor/media/crop-geometry";
import { isEditableComponentName } from "../editor/media/object-crop";
import { captureVideoPoster, isVideoFile, probeVideoFile, VideoMp4VideoWebmVideoQuicktimeMovValue, videoUploadFailureMessage, videoUploadRefusal } from "../editor/media/video-upload";
import { NotesBlocksHandler, parseNoteBlocks } from "../editor/notes/blocks";
import { ViewOnlyYouCanInspectThisMessage } from "../editor/outline/annotations";
import { CanTReadThisArtboardSFileAskMessage, OutlineGlyphsLabel, OutlineGlyphsTest } from "../editor/outline/glyphs";
import { suppressNativeContextMenu } from "../editor/outline/native-menu";
import { setPickerHostScale } from "../editor/picker/bridge";
import { registerHiddenPickerTag } from "../editor/picker/hidden-tags";
import { AnchoredDesignProperties } from "../editor/properties-panel";
import { selectionActionFailureMessage, SelectionActionsHelmetScHelmetPattern, SelectionActionsReplace } from "../editor/selection/actions";
import { boardSelectionCount, boardSelectionItems, canvasBoardSelection, canvasElementSelectionCount, emptyBoardSelection, emptyCanvasSelection, filterSelectedElements, isEmptyCanvasSelection, mergeCanvasSelection, reconcileSelectedElementIds, replaceSelectedElements, selectionFromArtboards, selectionFromBoards, selectionFromElements, setCanvasElementSelection, toggleCanvasElementIds, toggleCanvasSelection } from "../editor/selection/canvas-selection";
import { HostedEditor, selectedElementLocations } from "../editor/selection/host";
import { activeCropElement } from "../editor/session/element-state";
import { beginDeferredTextInput, finishDeferredTextInput } from "../editor/text/deferred-input";
import { hasBlockingEditorOverlay, hasHeldUndoOverlay, isCanvasTypingTarget } from "../editor/text/typing-target";
import { toolbarDensity, ToolbarDivider } from "../editor/toolbar/layout";
import { ToolbarPrimitivesComponent } from "../editor/toolbar/primitives";
import { ToolbarPublishControls } from "../editor/toolbar/publish-controls";
import { EditorToolbar } from "../editor/toolbar/toolbar";
import { DesignToolToolbar } from "../editor/tools";
import { useVectorToolReset } from "../editor/vector/tool-state";
import { reportExportBuilt } from "../editor/capture/analytics";
import { captureSettleLimit, measureEmptyExportTail, measureExpandedContentHeight, measureFlowExportHeight, withCaptureViewport } from "../editor/capture/capture-viewport";
import { dataUrlToBytes } from "../editor/capture/capture-warnings";
import { captureExportArtboards, describeExportCaptureWarnings, drainArtboardExportCaptures, selectExportCaptureArtboard } from "../export/capture";
import { exportDeliveryEventName } from "../editor/capture/delivery";
import { downloadsWithheldMessage, saveThroughHost } from "../platform/host-downloads";
import { exportFileName } from "../editor/capture/file-names";
import { ExportCancelled } from "../export/host-registry";
import { captureArtboardImage, exportArtboardImage } from "../editor/capture/image";
import { classifyExportFailure, classifyExportSaveOutcome } from "../editor/capture/outcomes";
import { exportHeightTolerance, minEmptyExportTail, imageCaptureScaleOptions, isFillPagedExport, resolveMeasuredExportHeight } from "../editor/capture/paper-and-scale";
import { collectPdfExportPages, pdfExportMessage, pdfExportWarnings } from "../export/pdf/orchestration";
import { ExportPickerToolbar } from "../export/picker";
import { artboardNeedsScaledDownExport, initialExportPickedFiles, initialExportScale, interactiveExportDeadline } from "../export/picker-selection";
import { designExportReadme, missingExportAssetSuffix } from "../export/readme";
import { createStoredZip } from "../export/stored-zip";
import { collectExportUploadedAssets, fetchExportAsset } from "../export/uploaded-assets";
import { clippedArtboardsMessage, emptyExportTailMessage, fontSubstitutionWarnings, formatArtboardNames, getArtboardCaptureMode, getArtboardCaptureOptions } from "../editor/capture/warnings";
import { FindBar } from "../find/bar";
import { annotationTransformSnapshot, artboardTransformSnapshot } from "../editor/geometry/selection-transform";
import { fetchBlobAsset, getCachedBlobObjectUrl } from "../platform/blob-cache";
import { CdsIsland } from "../platform/cds-island";
import { isLoadingArtboardHtml, shouldStoreArtboardByReference } from "../platform/design-document-adapter";
import { useDesignSource } from "../platform/design-source";
import { isEmulator } from "../platform/emulator";
import { getAllFileReferencePaths, getExternalFileReferences, saveExternalFileReference } from "../platform/external-files";
import { awaitFeatureFlag } from "../platform/feature-flags";
import { annotationArrowHeads, annotationGeometry, annotationKindCategory, annotationRotation, annotationTextStyle, annotationVisibleBounds, artboardAppearanceProperties, blankDcDocument, canvasMetadataFile, createAnnotationId, designPageContents, designPageId, duplicateArtboardTitle, embedMemoryPrefix, fileCapFailureMessage, findArtboardByName, getDocumentFileCap, getEmbeddedPresence, isEmbedFrozen, isPreviewMessage, isShapeAnnotation, moveAnnotation, nextArtboardTitle, PlatformFileContentBackgroundBackgroundColorOpacityValues, maxTextAnnotationWidth, minAnnotationDimensionLimit, maxAnnotationDimensionLimit, minEmbeddedArtboardDimension, minFramelessArtboardDimension, maxCanvasCoordinate, minImageDimension, defaultArtboardWidth, defaultArtboardHeight, defaultTextAnnotationWidth, minTextAnnotationWidth, PlatformFileContentFilesValue, PlatformFileContentHas, PlatformFileContentKind, PlatformFileContentMaxW, defaultDocumentFileBytes, PlatformFileContentSlice, parseAnnotationImageUrl, parseAnnotationVideoUrl, PlatformFileContentTrim, PlatformFileContentWebpAvifPattern, ProjectValue, replaceDesignArtboards, replaceDesignPageContents, setEmbedSilencer, trackEmbeddedWrite, uniqueArtboardFile, uniqueElementArtboardTitle, updateAnnotationAlt, updateAnnotationArrowHeads, updateAnnotationCrop, updateAnnotationCss, updateAnnotationTextStyle, updateAnnotationVideo, validCoverArtboard } from "../platform/file-content";
import { useFrameSaveState } from "../platform/frame-host-bridge";
import { ChatColumnOverlayActionsSlotValue, frameAnalyticsReporter } from "../platform/health-and-analytics";
import { getCachedHostCapability } from "../platform/host-capabilities";
import { isImageFile } from "../platform/image-processing";
import { getAssetsCapability, isBlobAssetUrl } from "../platform/image-upload";
import { getCurrentUserProfile } from "../platform/user-capabilities";
import { normalizeProjectBlobPaths } from "../preview/blob-paths";
import { buildPreviewDocument, prepareExportDcDocument, evaluationOnlyDocumentHtml } from "../preview/build-document";
import { getLinkedProjectFiles, isProjectSourcePath } from "../preview/component-imports";
import { collectProjectDependencyFiles } from "../preview/dependency-graph";
import { createPreviewHandle } from "../preview/evaluation";
import { createLinkedFileScript, runtimeModuleBlobs, runtimeModuleUrls } from "../preview/module-cache";
import { stripPreviewProjectRoot } from "../preview/project-root";
import { deriveAnnotationSettings, flipAnnotationsWithHistory, replaceAnnotationMedia, replaceAnnotationPicture, setAnnotationBox, setAnnotationCss, setAnnotationSpec, setAnnotationText, setAnnotationTextStyle } from "./design-canvas/annotations";
import { addBlankArtboard, commitInteractionLayerChange, deleteBoardsAndNotes, duplicateArtboardFiles, duplicateBoardsAndNotes, duplicateSelectedBoards, nudgeBoardsWithHistory } from "./design-canvas/artboards";
import { createExternalPasteController } from "./design-canvas/external-paste";
import type { PastePoint } from "./design-canvas/external-paste-shared";
import { buildSystemClipboardPayload, copyBoardsToClipboard, pasteHtmlIntoArtboard, subscribeClipboardEvents } from "./design-canvas/clipboard";
import { resolveElementPasteTarget } from "./design-canvas/element-paste-target";
import { revealCommentTarget } from "./design-canvas/comments";
import { useCanvasDragSession } from "./design-canvas/drag-session";
import { usePendingPictures } from "./design-canvas/pending-pictures";
import { commitElementMoveAcrossArtboards, commitPieceDragOntoCanvas } from "./design-canvas/drag";
import { pasteBoardsFromClipboard } from "./design-canvas/paste-boards";
import { placeDroppedImages, placeDroppedVideos } from "./design-canvas/drop";
import { useCanvasFind } from "./design-canvas/find";
import { useCanvasManifestHistory } from "./design-canvas/manifest-history-session";
import type { CommentsController } from "../comments/host-controller";
import type { CanvasSelection } from "../editor/selection/canvas-selection";
import type { Point } from "../contracts/geometry";
import type { FindLifecycle } from "./design-canvas/find";
import type { HistoryDirection } from "./manifest-history";
import type { CommitResult } from "./design-canvas/drag-types";
import { buildHostedEditorCanvasApi } from "./design-canvas/host";
import { useCanvasKeyboardShortcuts, subscribeZoomShortcuts } from "./design-canvas/keyboard";
import { useCanvasPageActions, useCanvasPageControl } from "./design-canvas/pages";
import { subscribePlayModeKeys, subscribePreviewOpenMessages } from "./design-canvas/preview";
import {
  artboardFullscreenCamera,
  artboardIsNotExpandedFill,
  defaultCanvasCamera,
  useFullscreenPlaybackState,
  useFullscreenViewport,
  type Camera,
  useInlinePlaybackControls,
  useInlinePlaybackEscape,
  useInlinePlaybackState,
} from "./design-canvas/playback";
import { usePresentationDeviceChrome } from "./design-canvas/device-chrome-controls";
import { exportWithDeviceChrome, withoutDeviceSafeArea, type DeviceExportFormat } from "./design-canvas/device-chrome-export";
import { CanvasPlayMenu, FullscreenActiveDeviceLabel, FullscreenPlaybackControls, FullscreenPlaybackHeading } from "./design-canvas/playback-toolbar";
import { selectionStillInManifest } from "./design-canvas/fullscreen-selection";
import { DesignNoteLinks } from "./design-note-links";
import { FullscreenPresentationPanel, type PresentationPanelTab } from "./design-canvas/presentation-panel";
import { MotionTimelineDock } from "./motion-timeline-dock";
import { designNotesForArtboard } from "../platform/design-notes";
import { createCanvasQuickProperties, useCanvasInspectorEdits } from "./design-canvas/inspector-actions";
import { useCanvasSelectionInspector } from "./design-canvas/selection-inspector";
import { useCanvasContextMenus } from "./design-canvas/context-menus";
import { buildOutlineArtboardRows, deleteSelectedElements, duplicateSelectedElements, flipSelectedObjects, navigateSelectionByKind, selectElementInArtboard, useReconcileCanvasSelection, useCanvasSelectionAnnouncements, useCanvasSelectionState } from "./design-canvas/selection";
import type { NudgeAnchor } from "./design-canvas/selection";
import { useCanvasViewport, useCanvasViewportControls, useFrameViewportGestures } from "./design-canvas/viewport";
import { useCanvasLayerIndex } from "./design-canvas/layer-index";
import { useCanvasPlaceNavigation } from "./design-canvas/place-navigation";
import { canvasNeedsPageMessage, fitArtboardsLabel, pageHasNoArtboardsMessage } from "./design-canvas/messages";
import { canvasSelectionsEqual, emptyCanvasFileSet, emptyCanvasSelectionFiles, installCanvasShared, noopCanvasSubscription, runWhenConditionReady, zeroCanvasRevision } from "./design-canvas/shared";
import type { Artboard } from "../contracts/canvas";
import type { CanvasAnnotation } from "../contracts/canvas";

import type { ComponentType, MemoExoticComponent } from "react";
import type { RuntimeAssets } from "../preview/runtime-loading";

/** 画布入口读取的作品文档。 */
interface DesignCanvasDocument {
  content(): { files: Record<string, string> };
  dirty(): boolean;
  flushNow?(): unknown;
  save(): Promise<unknown>;
  saveMode(): string;
  saveState(): { status: string; message?: string };
  subscribe(listener: (event?: { remote?: boolean }) => void): () => void;
  subscribeSave(listener: (state: { status: string; message?: string }) => void): () => void;
  readOnly(): boolean;
  stashOffer(): unknown;
  restoreStash(): void;
  discardStash(): void;
}

/** 保存状态指示与快捷键组件共用的输入。 */
interface CanvasSaveProps {
  doc: DesignCanvasDocument;
  synced: boolean;
  localDirty: boolean;
  onSave: () => void;
}

type LooseCallable = { bivarianceHack(...args: unknown[]): unknown }["bivarianceHack"];
var MemoizedCanvasZoomControl: import("react").MemoExoticComponent<typeof CanvasZoomControl>;
var MemoizedCanvasSaveIndicator: import("react").MemoExoticComponent<typeof ToolbarPublishControls>;
var CanvasSaveStatus: ComponentType<CanvasSaveProps>;
var CanvasSaveKeyboardShortcut: ComponentType<CanvasSaveProps>;
const artboardFrameReadyTimeoutMs = 12e3;
const previewDropNoticeDurationMs = 8e3;
const canvasExportSettleTimeoutMs = 2e4;
const canvasExitExportWaitTimeoutMs = 1e4;
const emptyCanvasOptions = {};
const emptyCanvasNoteSet = new Set<string>();
const canvasPastePositionStep = 24;
function useCanvasSaveState(
  document: DesignCanvasDocument,
  synced: boolean,
  localDirty: boolean,
): { status: string; message?: string } {
  let [value, subscribeSave] = (0, React.useState)(
    document.saveState(),
  );
  (0, React.useEffect)(
    () => document.subscribeSave(subscribeSave),
    [document],
  );
  return (0, React.useMemo)(
    () =>
      localDirty && value.status === "ready"
        ? {
            status: "dirty",
            ...(synced
              ? {
                  get message() { return uiMessage("canvas.designCanvas.changesWaitingToSync"); },
                }
              : {}),
          }
        : value,
    [localDirty, synced, value],
  );
}
/**
 * 画布编辑器入口。输入当前作品文件路径、素材能力与文档；
 * 输出整块画布界面，并在保存、导出、协作与预览失败时通过宿主现有通道反馈。
 */
function DesignCanvas({
  filePath: filePath,
  assets: assets,
  doc: doc,
}: {
  filePath: string;
  assets: RuntimeAssets;
  doc: DesignCanvasDocument;
}) {
  useUiLocale();
  let { showToast: showToast, hideToast: hideToast } = useToast(),
    phoneViewRef = (0, React.useRef)<((mode?: string) => Promise<unknown>) | null>(null),
    textEditOpenRef = (0, React.useRef)<(() => boolean) | null>(null),
    settleSessionRef = (0, React.useRef)(null),
    commitOpenTextEditRef = (0, React.useRef)(null),
    sessionFlushPendingRef = (0, React.useRef)(false);
  const {
    editable,
    supportsLoadState,
    saveState,
    localDirty,
    markLocalWrite,
    sessionsDirty,
    registerDirtySession,
    flushDirtySessions,
    installBeforeSave,
    saveCanvas,
  } = useCanvasSave({ doc, showToast, settleSessionRef });
  let editableRef = (0, React.useRef)(editable);
  editableRef.current = editable;
  let [mode, setMode] = (0, React.useState)(
    () => (editable ? "edit" : "preview"),
  );
  (0, React.useEffect)(() => {
    editable && setMode("edit");
  }, [editable]);
  const {
    open: inspectorOpen,
    setOpen: setInspectorOpen,
    toggle: toggleInspector,
  } = useCanvasInspectorPanel();
  const [commentsTabSelected, setCommentsTabSelected] = React.useState(false);
  const [commentEditRequest, setCommentEditRequest] = React.useState(null) as [
    { id: string } | null,
    (value: { id: string } | null | ((previous: { id: string } | null) => { id: string } | null)) => void,
  ];
  const commentArtboards = React.useRef([]) as { current: string[] };
  const [guidesVisible, setGuidesVisible] = npm_useLocalStorage_QP(DcEditorGuidesVisibleKey, true);
  let lastToolResetAtRef = (0, React.useRef)(0),
    editing = editable && mode === "edit",
    readOnly = !editable,
    [toolResetTick, setToolResetTick] = (0,
    React.useState)(0),
    previousEditingRef = (0, React.useRef)(false);
  (0, React.useEffect)(() => {
    editing &&
      !previousEditingRef.current &&
      setToolResetTick((input: number) => input + 1);
    previousEditingRef.current = editing;
  }, [editing]);
  let [canvasReady, setCanvasReady] = (0, React.useState)(
      false,
    ),
    canvasActionsRef = (0, React.useRef)(null),
    componentNameForFile = SelectionActionsReplace;

  const {
    selection,
    setSelection,
    selectionRef,
    selectionCountsRef,
    selectionGestureActiveRef,
    selectionGestureRef,
    frameSelectionRef,
    selectionEpochRef,
    selectionAnchorRef,
    selectionFocusRef,
    selectionGestureEpochRef,
    abandonSelectionGesture,
    isSelectionEpochCurrent,
  } = useCanvasSelectionState();
  const focusedFileRef = (0, React.useRef)(null);
  const selectionOverlayRef = (0, React.useRef)<(() => void) | null>(null);
  const nothingSelectedMessageRef = (0, React.useRef)(
    () => NothingSelectedMessage(),
  );
  const selectFrameBoardRef: { current: (file: string, additive: boolean) => void } =
    React.useRef(() => {});
  const frameSelection = useFrameSelection({
    get frames() { return artboardEntriesRef; },
    focusedFile: focusedFileRef,
    selection: selectionRef,
    selectionEpoch: selectionEpochRef,
    selectionGesture: selectionGestureRef,
    sessionCancelTarget: selectionFocusRef,
    ignoreClearFromFile: frameSelectionRef,
    componentName: componentNameForFile,
    abandonSelectionGesture,
    setSelection,
    focus(file) { return focusCanvasArtboardRef.current(file); },
    selectBoard(file, additive) { selectFrameBoardRef.current(file, additive); },
  });
  const {
    receive: handleFrameSelection,
    apply: applyCanvasSelection,
    focusAndReplay: focusArtboardAndReplay,
    recordSequence: recordFrameSelectionSequence,
    setShown: setShownFrameSelection,
    clearShown: clearShownSelection,
  } = frameSelection;
  const applySelectionRef = (0, React.useRef)(applyCanvasSelection);
  applySelectionRef.current = applyCanvasSelection;
  const pendingFrameSelectionStateRef = (0, React.useRef)<{
    file: string;
    over: Promise<unknown>;
    gen: number;
    kind: string;
    travelled: boolean;
    after: import("../editor/selection/canvas-selection").CanvasSelection | null;
    answered: boolean;
    expired: boolean;
  } | null>(null);
  let framePointerRef = (0, React.useRef)<{ file: string; x: number; y: number; at: number } | null>(null),
    startFrameTransition = (0, React.useCallback)(
      (fileKey: string, transitionPromise: Promise<unknown>, source: { gen: number; kind: string; ended: Promise<{ travelled: boolean }> }) => {
        let transitionComplete = Promise.all([
            transitionPromise.catch(() => {}),
            source.ended,
          ]).then(([, travelState]: [unknown, { travelled: boolean }]) => {
            state.travelled = travelState.travelled;
          }),
          state = {
            file: fileKey,
            over: transitionComplete,
            gen: source.gen,
            kind: source.kind,
            travelled: false,
            after: null,
            answered: false,
            expired: false,
          };
        pendingFrameSelectionStateRef.current = state;
        let clearTransition = () => {
            (window).clearTimeout(expirationTimer);
            pendingFrameSelectionStateRef.current === state && (pendingFrameSelectionStateRef.current = null);
          },
          expirationTimer = (window).setTimeout(() => {
            state.expired = true;
            clearTransition();
          }, 6000);
        transitionComplete.then(clearTransition);
      },
      [],
    ),
    recordCoverPress = (0, React.useCallback)(
      (fileKey: string, point: { x: number; y: number }) => {
        framePointerRef.current = {
          file: fileKey,
          x: point.x,
          y: point.y,
          at: Date.now(),
        };
      },
      [],
    ),
    handleElementPress = (0, React.useCallback)(
      (
        input: string,
        options: number,
        context: { x: number; y: number; w: number; h: number },
        selectionMode: string,
        extra: boolean,
      ) => {
        let componentName = componentNameForFile(input);
        abandonSelectionGesture();
        let pendingSelection =
          pendingFrameSelectionStateRef.current?.file === input ? pendingFrameSelectionStateRef.current : null;
        pendingSelection && (pendingSelection.answered = true);
        if (extra && (selectionMode === "replace" || selectionMode === "narrow")) {
          let recentCoverPress = framePointerRef.current;
          recentCoverPress &&
            recentCoverPress.file === input &&
            Date.now() - recentCoverPress.at < 2e3 &&
            artboardEntriesRef.current.get(input)?.armedByClick(recentCoverPress.x, recentCoverPress.y);
        }
        if (selectionMode === "toggle" || selectionMode === "remove")
          applyCanvasSelection(
            toggleCanvasElementIds(
              selectionRef.current,
              input,
              [options],
              {
                name: componentName,
                rect: context,
              },
            ),
          );
        else {
          let previousSelection = selectionRef.current,
            alreadySelected =
              previousSelection.elements.size === 1 &&
              previousSelection.artboards.size === 0 &&
              previousSelection.notes.size === 0 &&
              previousSelection.elements.get(input)?.tids.length === 1 &&
              previousSelection.elements.get(input)?.tids[0] === options;
          leaveArtboardRef.current();
          alreadySelected ||
            applyCanvasSelection(
              selectionFromElements(input, {
                name: componentName,
                tids: [options],
                rect: context,
                count: 1,
              }),
            );
        }
        pendingSelection && (pendingSelection.after = selectionRef.current);
        let replayResult = extra ? focusArtboardAndReplay(input) : undefined;
        pendingSelection && (pendingSelection.gen = selectionEpochRef.current);
        return replayResult;
      },
      [focusArtboardAndReplay, applyCanvasSelection, abandonSelectionGesture],
    ),
    unreadableToastRef = (0, React.useRef)<string | null>(null),
    showUnreadableArtboard = (0, React.useCallback)(
      (input: string) => {
        OutlineGlyphsTest(doc.content().files[input] ?? "") &&
          (unreadableToastRef.current != null && hideToast(unreadableToastRef.current),
          (unreadableToastRef.current = showToast(
            CanTReadThisArtboardSFileAskMessage(),
          )));
      },
      [doc, hideToast, showToast],
    ),
    selectAllArtboardElements = (0, React.useCallback)(
      (input: string) => {
        let entry = artboardEntriesRef.current.get(input);
        if (!entry) return;
        let selectionEpoch = abandonSelectionGesture();
        entry.ensureOutline().then((items: readonly { tag: string; tid: number }[] | null) => {
          if (selectionEpochRef.current !== selectionEpoch) return;
          if (items === null) return showUnreadableArtboard(input);
          if (items.length === 0) return;
          let selectableTids = items
            .filter(
              (element: { tag: string; tid: number }) =>
                !SelectionActionsHelmetScHelmetPattern.test(
                  element.tag,
                ),
            )
            .map((element: { tid: number }) => element.tid);
          selectableTids.length !== 0 &&
            (applyCanvasSelection(
              selectionFromElements(input, {
                name: componentNameForFile(input),
                tids: selectableTids,
                rect: null,
                count: selectableTids.length,
              }),
            ),
            focusArtboardAndReplay(input));
        });
      },
      [focusArtboardAndReplay, applyCanvasSelection, showUnreadableArtboard, abandonSelectionGesture],
    ),
    selectAllArtboardElementsRef = (0, React.useRef)(selectAllArtboardElements);
  selectAllArtboardElementsRef.current = selectAllArtboardElements;
  let handleArtboardDoubleClick = (0, React.useCallback)(
      (input: string, options: { x: number; y: number }) => {
        let currentSelection = selectionRef.current;
        if (currentSelection.artboards.has(input) && !currentSelection.elements.has(input)) {
          selectAllArtboardElements(input);
          return;
        }
        let entry = currentSelection.elements.get(input),
          frameEntry = artboardEntriesRef.current.get(input);
        if (!entry || entry.tids.length !== 1 || !frameEntry || !frameEntry.isReady())
          return;
        let [tids] = entry.tids;
        if (tids == null) return;
        if (frameEntry.describeTids([tids])[0]?.editable) {
          frameEntry.startTextEdit(componentNameForFile(input), tids);
          return;
        }
        let gestureEpoch = selectionGestureEpochRef.current;
        frameEntry
          .pickAt(options.x, options.y, "deeper", [tids])
          .then((pickedElement: { tid: number; rect: { x: number; y: number; w: number; h: number }; [key: string]: unknown } | null) => {
            let currentElementSelection = selectionRef.current.elements.get(input);
            selectionGestureEpochRef.current !== gestureEpoch ||
              (currentElementSelection != null &&
                !(currentElementSelection.tids.length === 1 && currentElementSelection.tids[0] === tids)) ||
              pickedElement == null ||
              "empty" in pickedElement ||
              pickedElement.tid === tids ||
              handleElementPress(input, pickedElement.tid, pickedElement.rect, "replace", true);
          });
      },
      [handleElementPress, selectAllArtboardElements],
    ),
    nudgeBoardsWithHistoryRef = (0, React.useRef)<(selection: import("../editor/selection/canvas-selection").BoardSelection, dx: number, dy: number, seq: Map<string, number>) => boolean>(
      () => false,
    ),
    flipAnnotationsWithHistoryRef = (0, React.useRef)<(input: ReadonlySet<string>, options?: string, context?: unknown) => ReturnType<typeof flipAnnotationsWithHistory> | null | undefined>(
      () => ({
        flipped: false,
      }),
    ),
    flipSelectedAnnotationsRef = (0, React.useRef)<(input: ReadonlySet<string>, options?: string, context?: unknown) => boolean>(
      () => false,
    ),
    selectionCompletionQueueRef = (0, React.useRef)(
      Promise.resolve(),
    ),
    pendingSelectionOperationsRef = (0, React.useRef)(0),
    enqueueSelectionCompletion = (0, React.useCallback)(
      (input: () => void, completionOptions?: () => void) => {
        let completionPromise = selectionCompletionQueueRef.current
          .then(input, input)
          .finally(() => completionOptions?.());
        selectionCompletionQueueRef.current = completionPromise.catch(() => {});
      },
      [],
    ),
    selectionEpochAtLastNavigationRef = (0, React.useRef)(0),
    afterSelectionEdits = (0, React.useCallback)(
      (cleanup: () => void, cleanupOptions?: () => void) => {
        if (pendingSelectionOperationsRef.current === 0) {
          cleanup();
          return;
        }
        let currentSelection = selectionRef.current,
          selectionSnapshot = () =>
            selectionEpochRef.current - selectionEpochAtLastNavigationRef.current,
          selectionEpoch = selectionSnapshot();
        enqueueSelectionCompletion(() => {
          sameSelectedObjectFiles(
            currentSelection,
            selectionRef.current,
          ) && selectionSnapshot() === selectionEpoch
            ? cleanup()
            : cleanupOptions?.();
        });
      },
      [enqueueSelectionCompletion],
    ),
    abandonSelectionGestureRef = (0, React.useRef)(afterSelectionEdits);
  abandonSelectionGestureRef.current = afterSelectionEdits;
  let selectionAnchorStateRef = (0, React.useRef)<NudgeAnchor>({
      at: 0,
      seq: new Map(),
      dead: new Set(),
    }),
    selectionHistoryLimit = 400,
    selectionSnapshotFromState = (selectionState: { elements: ReadonlyMap<string, { name: string; tids: number[] }> }): [string, number[]][] =>
      [...selectionState.elements]
        .filter(
          ([elementId, element]) =>
            element.name === componentNameForFile(elementId),
        )
        .map(
          ([elementId, element]) => [elementId, [...element.tids]],
        ),
    navigateSelection = (0, React.useCallback)(
      (...args: Parameters<typeof navigateSelectionByKind> extends [unknown, ...infer Rest] ? Rest : never) => navigateSelectionByKind({
        selection: { get abandonGesture() { return abandonSelectionGesture; }, get apply() { return applyCanvasSelection; }, get snapshotFromState() { return selectionSnapshotFromState; }, get focusedFile() { return focusedFileRef; }, get epoch() { return selectionEpochRef; }, get current() { return selectionRef; }, get epochAtLastNavigation() { return selectionEpochAtLastNavigationRef; }, get anchorState() { return selectionAnchorStateRef; }, get clearShown() { return clearShownSelection; } },
        session: { get pendingCommands() { return selectionCommandEpochRef; }, get hostGesturing() { return hostGesturingRef; }, get pendingOperations() { return pendingSelectionOperationsRef; }, get enqueueCompletion() { return enqueueSelectionCompletion; } },
        artboards: { get entries() { return artboardEntriesRef; }, get componentName() { return componentNameForFile; }, get focusAndReplay() { return focusArtboardAndReplay; }, get markFrameCommandPending() { return frameSelection.markCommandPending; }, get nudgeWithHistory() { return nudgeBoardsWithHistoryRef; } },
        history: { get inlineHistory() { return inlineHistoryRef; }, get localDepth() { return manifestHistory.localDepth; }, get limit() { return selectionHistoryLimit; } },
        document: { get manifest() { return documentStateRef; }, get pageContents() { return activePageContentsRef; } },
      }, ...args),
      [
        focusArtboardAndReplay,
        clearShownSelection,
        applyCanvasSelection,
        enqueueSelectionCompletion,
        abandonSelectionGesture,
      ],
    ),
    navigateSelectionRef = (0, React.useRef)(navigateSelection);
  navigateSelectionRef.current = navigateSelection;
  let mergeSelection = (0, React.useCallback)(
      (selectionToMerge: Parameters<typeof mergeCanvasSelection>[2]) => {
        let currentSelection = selectionRef.current,
          selectionEpoch: number | null = null;
        return {
          sweep: (sweepSelection: Parameters<typeof mergeCanvasSelection>[1]) => {
            if (selectionEpoch == null) {
              selectionEpoch = abandonSelectionGesture();
              leaveArtboardRef.current();
            } else if (selectionEpochRef.current !== selectionEpoch) return;
            applyCanvasSelection(
              mergeCanvasSelection(currentSelection, sweepSelection, selectionToMerge),
            );
          },
          cancel: () => {
            (selectionEpoch == null || selectionEpochRef.current === selectionEpoch) &&
              (applyCanvasSelection(currentSelection), abandonSelectionGesture());
          },
        };
      },
      [applyCanvasSelection, abandonSelectionGesture],
    ),
    cancelSelectionSession = (0, React.useCallback)(
      (selectionToCancel: unknown) => {
        let selectionAnchor = selectionAnchorRef.current,
          activeElement = (document).activeElement,
          cancellationResult = reduceSessionCancellation(
            selectionAnchor,
            // 断言依据：取消回调收到的是带 type、file、key 的取消事件。
            selectionToCancel as CancelEvent,
            {
              now: Date.now(),
              focusedFile: focusedFileRef.current,
              busy: hostGesturingRef.current || frameDragRef.current != null,
              frameFocused:
                activeElement instanceof HTMLIFrameElement &&
                activeElement
                  .closest("[data-mega-artboard]")
                  ?.getAttribute("data-mega-artboard") ===
                  focusedFileRef.current,
              selection: selectionRef.current,
            },
          );
        selectionAnchorRef.current = cancellationResult.rec;
        return cancellationResult.cancelKey != null && selectionAnchor
          ? (artboardEntriesRef.current
              .get(selectionAnchor.file)
              ?.cancelBox(cancellationResult.cancelKey),
            true)
          : cancellationResult.restore != null && selectionAnchor
            ? (abandonSelectionGesture(),
              (selectionFocusRef.current = selectionAnchor.key),
              /* 上一行已判 restore != null；该值来自按下时记录的 status.selection（CanvasSelection），非空时就是画布选区。 */
              (selectionRef.current = cancellationResult.restore as CanvasSelection),
              // 运行时保证：取消恢复用的就是此前记录的画布选区。
              setSelection(cancellationResult.restore as CanvasSelection),
              true)
            : false;
      },
      [applyCanvasSelection, abandonSelectionGesture],
    ),
    handleBoxEvent = (0, React.useCallback)(
      (fileKey: string, boxOptions: { type: string; key: string }) => {
        cancelSelectionSession({
          type: boxOptions.type,
          file: fileKey,
          key: boxOptions.key,
        });
      },
      [cancelSelectionSession],
    ),
    routeFrameEvent = (0, React.useCallback)(
      () =>
        cancelSelectionSession({
          type: "escape",
        }),
      [cancelSelectionSession],
    ),
    routeFrameEventRef = (0, React.useRef)(routeFrameEvent);
  routeFrameEventRef.current = routeFrameEvent;
  let handleFramePick = (0,
    React.useCallback)(() => {
      let focusedFile = focusedFileRef.current;
      if (focusedFile == null || !selectionRef.current.elements.has(focusedFile))
        return;
      let entry = artboardEntriesRef.current.get(focusedFile);
      entry &&
        ((frameSelectionRef.current = focusedFile),
        entry.setShownSelection(null, null) || (frameSelectionRef.current = null));
    }, []),
    framePickState = (0, React.useMemo)(
      () =>
        selection.primary != null
          ? (() => {
              let entry = selection.elements.get(selection.primary);
              return entry
                ? {
                    file: selection.primary,
                    // 运行时保证：选中元素的外框由画板脚本给出。
                    rect: entry.rect as { x: number; y: number; w: number; h: number },
                    count: entry.count,
                    name: entry.name,
                    tids: entry.tids,
                    part: entry.part,
                    identity:
                      selection.primary +
                      ":" +
                      (entry.name ?? "") +
                      ":" +
                      entry.tids.join(".") +
                      (entry.part ? ":" + entry.part : ""),
                  }
                : null;
            })()
          : null,
      [selection],
    ),
    framePickStateRef = (0, React.useRef)(framePickState);
  framePickStateRef.current = framePickState;
  (0, React.useEffect)(() => {
    let handleTextKeyDown = (event: KeyboardEvent) => {
      let frameSelection = framePickStateRef.current,
        target = event.target as HTMLElement | null,
        shouldClearLabel =
          !!target &&
          (target.tagName === "INPUT" ||
            target.tagName === "TEXTAREA" ||
            target.tagName === "SELECT" ||
            target.isContentEditable);
      event.key !== "Escape" ||
        event.repeat ||
        event.defaultPrevented ||
        frameSelection?.part !== "text" ||
        !frameSelection.tids ||
        shouldClearLabel ||
        hasBlockingEditorOverlay() ||
        target?.closest("[data-mega-selection-strip]") ||
        (event.preventDefault(),
        event.stopPropagation(),
        artboardEntriesRef.current.get(frameSelection.file)?.clearLabelPart());
    };
    (window).addEventListener("keydown", handleTextKeyDown, true);
    return () =>
      (window).removeEventListener("keydown", handleTextKeyDown, true);
  }, []);
  let supportsCanvasLoadState = supportsLoadState
      ? sessionsDirty
      : canvasReady || localDirty || sessionsDirty,
    initialSaveState = (0, React.useMemo)(
      () =>
        supportsCanvasLoadState && saveState.status === "ready"
          ? {
              status: "dirty",
              ...(supportsLoadState
                ? {
                    get message() { return uiMessage("canvas.designCanvas.changesWaitingToSync"); },
                  }
                : {}),
            }
          : saveState,
      [supportsCanvasLoadState, supportsLoadState, saveState],
    );
  const {
    canvasDocumentState, setCanvasDocumentState, documentStateRef, previousDocumentStateRef,
    serializeDocumentState, persistCanvasState, getArtboardTitle,
  } = useCanvasManifest({ doc, markLocalWrite, showToast });
  let [focusedFilePath] = (0, React.useState)(
      () => {
        let placeLink =
          embedMemoryPrefix() !== ""
            ? null
            : classifyPlaceLink();
        return placeLink === null || placeLink.why === "known"
          ? null
          : prototypeFileFromPlaceFragment(
              placeLink.place,
              canvasDocumentState,
            );
      },
    ),
    [focusedArtboardId, setFocusedArtboardId] = (0, React.useState)<string | undefined>(
      () => {
        let linkedArtboard = canvasDocumentState.artboards.find(
          (input: { file: string }) => input.file === focusedFilePath,
        );
        if (linkedArtboard)
          return designPageId(linkedArtboard, canvasDocumentState.pages);
        let hasSavedMetadata =
          doc.content().files[canvasMetadataFile] != null;
        if (
          hasSavedMetadata &&
          canvasDocumentState.launch?.view === "canvas" &&
          canvasDocumentState.launch.page !== undefined
        )
          return canvasDocumentState.launch.page;
        let initialFile =
            hasSavedMetadata && canvasDocumentState.launch?.view === "focused"
              ? canvasDocumentState.launch.file
              : filePath,
          initialArtboard =
            canvasDocumentState.artboards.find(
              (input: { file: string }) => input.file === initialFile,
            ) ??
            canvasDocumentState.artboards.find(
              (input: { file: string }) => input.file === filePath,
            );
        return initialArtboard
          ? designPageId(initialArtboard, canvasDocumentState.pages)
          : (canvasDocumentState.pages?.[0]?.id ?? "");
      },
    ),
    pages = canvasDocumentState.pages ?? [],
    firstPageId = pages[0]?.id ?? "",
    // 运行时保证：只有列表里存在的 id 才会被记下，匹配到时 focusedArtboardId 必为字符串。
    activePageId: string = pages.some(
      (input: { id: string }) => input.id === focusedArtboardId,
    )
      ? (focusedArtboardId as string)
      : firstPageId,
    activePageIdRef = (0, React.useRef)(activePageId);
  activePageIdRef.current = activePageId;
  let activePageTitle =
      pages.find((input: { id: string }) => input.id === activePageId)
        ?.name ?? uiMessage("canvas.designCanvas.page1"),
    canvasRevision = (0, React.useSyncExternalStore)(
      noopCanvasSubscription,
      zeroCanvasRevision,
    ),
    canvasPages = (0, React.useMemo)(
      () => pages,
      [pages, canvasDocumentState, canvasRevision],
    ),
    canvasPagesRef = (0, React.useRef)(canvasPages);
  canvasPagesRef.current = canvasPages;
  let compactPageControl = useInspectorPosture() === "sheet",
    activePageContents = (0, React.useMemo)(
      () => designPageContents(canvasDocumentState, activePageId),
      [canvasDocumentState, activePageId],
    ),
    activePageContentsRef = (0, React.useRef)(activePageContents);
  activePageContentsRef.current = activePageContents;
  let [creationSequenceEnabledAtMount] = (0, React.useState)(
      creationSequenceEnabled,
    ),
    creationProgress = useDesignCreationProgress({
      doc: doc,
      creationSequenceEnabled: creationSequenceEnabledAtMount,
      artboards: canvasDocumentState.artboards,
      pages: canvasDocumentState.pages,
      artboardsHere: activePageContents.artboards,
      pageId: activePageId,
      editing: editing,
      pageEmpty:
        activePageContents.artboards.length === 0 &&
        (activePageContents.annotations ?? []).length === 0,
    }),
    placementObstaclesRef = (0, React.useRef)<Artboard[]>([]);
  placementObstaclesRef.current =
    creationProgress.boxesHere.length === 0
      ? activePageContents.artboards
      : [...activePageContents.artboards, ...creationProgress.boxesHere];
  let creationBoxesRef = (0, React.useRef)<readonly import("../contracts/geometry").Rectangle[]>(
    creationProgress.boxesHere,
  );
  creationBoxesRef.current = creationProgress.boxesHere;
  let clipboardFeatureEnabled = useClipboardFeatureFlag(),
    exportRules = (0, React.useMemo)(
      () => ({
        migrated: false,
        fillFlows: clipboardFeatureEnabled,
        settle: clipboardFeatureEnabled,
      }),
      [clipboardFeatureEnabled],
    );
  let savePageSelection = (pageId = activePageIdRef.current) =>
      pageId === "" || pageId === (documentStateRef.current.pages?.[0]?.id ?? "")
        ? {}
        : {
            page: pageId,
          },
    [phoneCanvas] = (0, React.useState)(
      isSmallTouchDevice,
    ),
    [phoneCanvasKilledEarlier] = (0, React.useState)(
      () =>
        phoneCanvas &&
        wasPhoneCanvasKilled(
          getPhoneCanvasStorage(),
          phoneCanvasStorageKey(),
        ),
    ),
    [focusedArtboardState] = (0, React.useState)(
      () =>
        focusedFilePath ??
        initialFocusedArtboard({
          manifest: canvasDocumentState,
          pageId: activePageId,
          entryFile: filePath,
          embedded: embedMemoryPrefix() !== "",
          laidOut: doc.content().files[canvasMetadataFile] != null,
          phoneCanvas,
          killedBefore: phoneCanvasKilledEarlier,
          migrated: false,
          budget: 15e5,
        }),
    );
  const {
    camera: canvasScale,
    controller: cameraController,
    container: canvasContainerRef,
    setContainer: setCanvasContainer,
    measure: canvasViewport,
    viewRestoredRef,
    toolbarInset,
    toolbarInsetReadyRef,
  } = useCanvasViewport(canvasDocumentState, activePageId, focusedArtboardState);
  let toolbarRootRef = (0, React.useRef)<HTMLDivElement | null>(null),
    pastePointRef = (0, React.useRef)<(() => { file: string | null; x: number; y: number; overAnnotation?: boolean; placement?: string } | null) | null>(null),
    elementPasteSnapshotRef = (0, React.useRef)<(() => { pointer?: Point | null; viewport?: ReturnType<typeof canvasViewport> } | null) | null>(null),
    clipboardAdapterRef = (0,
    React.useCallback)(() => {
      let pasteTarget = pastePointRef.current?.() ?? null;
      pasteTarget != null && pasteTarget.file == null;
      return pasteTarget;
    }, []),
    elementPasteTarget = (): ReturnType<typeof resolveElementPasteTarget> => {
      const snapshot = elementPasteSnapshotRef.current?.();
      return resolveElementPasteTarget(selectionRef.current, activePageContentsRef.current.artboards,
        snapshot?.pointer ?? null, cameraController.get(), snapshot?.viewport ?? canvasViewport());
    },
    artboardLandingRef = (0, React.useRef)<(() => unknown) | null>(null),
    copySelection = (0, React.useCallback)(
      () => artboardLandingRef.current?.() ?? null,
      [],
    ),
    pasteSelection = (0, React.useCallback)(
      (
        items: unknown,
        clipboardItems: unknown,
        pasteContext: Parameters<typeof pointerCoordinates>[0],
        fallbackContext: Parameters<typeof pointerCoordinates>[0],
      ) =>
        /* items 声明为 unknown，调用方传入的是待复制文件数组；先按数组判长度。 */
        (items as unknown[]).length > 0
          ? copySelection()
          : pointerCoordinates(
              /* clipboardItems 同样声明为 unknown，调用方传入剪贴板条目数组。 */
              (clipboardItems as unknown[]).length > 0 ? pasteContext : fallbackContext,
            ),
      [copySelection],
    ),
    clipboardSubscription = (0,
    React.useCallback)(() => {
      let currentSelection = selectionRef.current;
      if (
        currentSelection.notes.size > 0 ||
        currentSelection.elements.size > 0 ||
        currentSelection.artboards.size !== 1
      )
        return null;
      let [artboards] = currentSelection.artboards;
      return (
        activePageContentsRef.current.artboards.find(
          (artboard: Artboard) =>
            artboard.file === artboards && !artboard.frameless,
        ) ?? null
      );
    }, []);
  let [selectedFile, setSelectedFile] = (0, React.useState)(
      () => {
        if (focusedArtboardState != null) return focusedArtboardState;
        if (phoneCanvas && editable) return null;
        let isCurrentPageArtboard = (artboard: Artboard) =>
            designPageId(artboard, canvasDocumentState.pages) === activePageId,
          focusedArtboard = canvasDocumentState.artboards.find(
            (file: { file: string }) => file.file === filePath,
          );
        return focusedArtboard && isCurrentPageArtboard(focusedArtboard)
          ? filePath
          : (canvasDocumentState.artboards.find(
              (artboard: Artboard) =>
                isCurrentPageArtboard(artboard) && !artboard.frameless,
            )?.file ?? null);
      },
    ),
    [activeArtboard, setActiveArtboard] = (0, React.useState)<string | null>(
      null,
    ),
    activeArtboardRef = (0, React.useRef)<string | null>(null);
  activeArtboardRef.current = activeArtboard;
  const { recordArtboardActivity: recordArtboardActivity, refreshArtboardActivity: refreshArtboardActivity } = useCanvasDocumentActivity({
    doc, supportsLoadState, editing, selectedFile, documentStateRef, focusedFileRef,
    markArtboardDropped: (file: string) => markArtboardDropped(file), showToast,
  });
  let hasCombinedSelection =
      selection.elements.size > 1 ||
      (selection.elements.size > 0 &&
        selection.artboards.size + selection.notes.size > 0),
    snapshotSelectedElements = (0, React.useCallback)(
      (): [string, { tids: number[] }][] =>
        [...selectionRef.current.elements].map(
          ([input, elementSelection]) => [
            input,
            {
              tids: [...elementSelection.tids],
            },
          ],
        ),
      [],
    ),
    copySelectedElements = (0, React.useCallback)(
      (input: { drop(): void; write(text: string | null): void } | null | undefined) => {
        let items = [];
        try {
          for (let [file, selectedElements] of snapshotSelectedElements()) {
            let markup = artboardEntriesRef.current
              .get(file)
              ?.serializeSelection(selectedElements.tids);
            markup && items.push(markup);
          }
        } catch (error) {
          throw (input?.drop(), error);
        }
        return items.length === 0
          ? (input?.drop(), false)
          : (input
              ? input.write(
                  items.join(`
`),
                )
              : setElementClipboard(
                  items.join(`
`),
                  {
                    inTabOnly: true,
                  },
                ),
            true);
      },
      [snapshotSelectedElements],
    ),
    finishBoundOperationRef = (0, React.useRef)(new Map()),
    boundRecordMergersRef = (0, React.useRef)(new Map()),
    boundSelectionsRef = (0, React.useRef)(new Map()),
    boundMoveRecordsRef = (0, React.useRef)(new Map()),
    waitForBoundOperation = (0, React.useCallback)(
      (input: string) =>
        new Promise<void>((resolve) => {
          let finish = () => {
              clearTimeout(timeout);
              finishBoundOperationRef.current.delete(input);
              resolve();
            },
            timeout = setTimeout(finish, 3e3);
          finishBoundOperationRef.current.set(input, finish);
        }),
      [],
    ),
    deleteSelectedElementsAction = (0, React.useCallback)(
      (...args: Parameters<typeof deleteSelectedElements> extends [unknown, ...infer Rest] ? Rest : never) => deleteSelectedElements({
        selection: { get abandonGesture() { return abandonSelectionGesture; }, get apply() { return applyCanvasSelection; }, get current() { return selectionRef; }, get counts() { return selectionCountsRef; } },
        session: { get waitForBoundOperation() { return waitForBoundOperation; }, get pendingCommands() { return selectionCommandEpochRef; }, get hostGesturing() { return hostGesturingRef; } },
        artboards: { get entries() { return artboardEntriesRef; }, get deleteObjects() { return deleteCanvasObjectsRef; } },
        history: { get inlineHistory() { return inlineHistoryRef; } },
        feedback: { get showToast() { return showDragToastRef; } },
      }, ...args),
      [abandonSelectionGesture, applyCanvasSelection, waitForBoundOperation],
    ),
    deleteSelectedElementsWithAnnouncement = (0, React.useCallback)(
      () => deleteSelectedElementsAction(DeletedValue),
      [deleteSelectedElementsAction],
    ),
    deleteSelectedElementsRef = (0, React.useRef)(deleteSelectedElementsAction);
  deleteSelectedElementsRef.current = deleteSelectedElementsAction;
  let duplicateSelectedElementsAction = (0, React.useCallback)(
      (...args: Parameters<typeof duplicateSelectedElements> extends [unknown, ...infer Rest] ? Rest : never) => duplicateSelectedElements({
        selection: { get abandonGesture() { return abandonSelectionGesture; }, get current() { return selectionRef; }, get snapshotElements() { return snapshotSelectedElements; }, get counts() { return selectionCountsRef; }, get clearFrameCommand() { return frameSelection.clearCommand; } },
        session: { get waitForBoundOperation() { return waitForBoundOperation; }, get pendingCommands() { return selectionCommandEpochRef; }, get hostGesturing() { return hostGesturingRef; }, get pendingOperations() { return pendingSelectionOperationsRef; } },
        artboards: { get entries() { return artboardEntriesRef; }, get duplicateBoards() { return duplicateSelectedBoardsRef; } },
        history: { get inlineHistory() { return inlineHistoryRef; } },
        feedback: { get showToast() { return showDragToastRef; } },
      }, ...args),
      [snapshotSelectedElements, abandonSelectionGesture, waitForBoundOperation],
    ),
    flipInProgressRef = (0, React.useRef)(false),
    runFlipSelectedObjects = (0, React.useCallback)(
      () =>
        canvasToolRef.current === "vector"
          ? FinishEditingThisDrawingSPointsToMessage()
          : activeCropElement() !== null ||
              (document).querySelector("[data-media-crop]") !==
                null
            ? finishCroppingBeforeFlipMessage()
            : undefined,
      [],
    ),
    commitSelectionTransform = (0, React.useCallback)(
      (...args: Parameters<typeof flipSelectedObjects> extends [unknown, ...infer Rest] ? Rest : never) => flipSelectedObjects({
        selection: { get apply() { return applyCanvasSelection; }, get current() { return selectionRef; } },
        session: { get waitForBoundOperation() { return waitForBoundOperation; }, get flipInProgress() { return flipInProgressRef; }, get runFlip() { return runFlipSelectedObjects; }, get pendingCommands() { return selectionCommandEpochRef; }, get hostGesturing() { return hostGesturingRef; }, get editing() { return editingRef; } },
        artboards: { get entries() { return artboardEntriesRef; }, get componentName() { return componentNameForFile; } },
        history: { get flipAnnotationsWithHistory() { return flipAnnotationsWithHistoryRef; }, get flipSelectedAnnotations() { return flipSelectedAnnotationsRef; }, get inlineHistory() { return inlineHistoryRef; } },
        feedback: { get showToast() { return showDragToastRef; } },
      }, ...args),
      [waitForBoundOperation, applyCanvasSelection, runFlipSelectedObjects],
    ),
    commitSelectionTransformRef = (0, React.useRef)(commitSelectionTransform);
  commitSelectionTransformRef.current = commitSelectionTransform;
  let dragSessionMapRef = (0, React.useRef)(new Map()),
    commitPieceDrag = (...args: Parameters<typeof commitPieceDragOntoCanvas> extends [unknown, ...infer Rest] ? Rest : never) => (commitPieceDragOntoCanvas)({
        target: { get getArtboardTitle() { return getArtboardTitle; }, get artboardEntries() { return artboardEntriesRef; }, get componentName() { return componentNameForFile; } },
        session: { get dragSessions() { return dragSessionMapRef; }, get editing() { return editingRef; }, get waitForBoundOperation() { return waitForBoundOperation; } },
        history: { get boundRecordMergers() { return boundRecordMergersRef; }, get boundSelections() { return boundSelectionsRef; }, get boundMoveRecords() { return boundMoveRecordsRef; }, get recordManifestHistory() { return recordManifestHistoryRef; }, get inlineHistory() { return inlineHistoryRef; } },
        document: { get savePageSelection() { return savePageSelection; }, get doc() { return doc; }, get supportsLoadState() { return supportsLoadState; }, get manifest() { return documentStateRef; }, get persistManifest() { return persistCanvasState; }, get markArtboardDropped() { return markArtboardDropped; } },
        selection: { get abandonGesture() { return abandonSelectionGesture; }, get focusedFile() { return focusedFileRef; }, get current() { return selectionRef; }, get setSelection() { return setSelection; }, get setShownFrameSelection() { return setShownFrameSelection; }, get clearFramePick() { return handleFramePick; } },
        feedback: { get clearToast() { return clearDragToast; }, get showToast() { return showDragToastRef; } },
      }, ...args),
    moveAcrossArtboards = (...args: Parameters<typeof commitElementMoveAcrossArtboards> extends [unknown, ...infer Rest] ? Rest : never) => (commitElementMoveAcrossArtboards)({
        target: { get getArtboardTitle() { return getArtboardTitle; }, get artboardEntries() { return artboardEntriesRef; }, get componentName() { return componentNameForFile; } },
        session: { get commitPieceDrag() { return commitPieceDrag; }, get dragSessions() { return dragSessionMapRef; }, get waitForBoundOperation() { return waitForBoundOperation; } },
        history: { get boundSelections() { return boundSelectionsRef; }, get inlineHistory() { return inlineHistoryRef; } },
        selection: { get apply() { return applyCanvasSelection; }, get focusedFile() { return focusedFileRef; }, get current() { return selectionRef; }, get setShownFrameSelection() { return setShownFrameSelection; }, get ignoreClearFromFile() { return frameSelectionRef; } },
        feedback: { get showToast() { return showDragToastRef; } },
      }, ...args),
    moveAcrossArtboardsRef = (0, React.useRef)<{ bivarianceHack(...args: unknown[]): Promise<import("./design-canvas/drag-types").CommitResult> }["bivarianceHack"]>(moveAcrossArtboards);
  moveAcrossArtboardsRef.current = moveAcrossArtboards;
  const { pending: selectionCommandEpochRef, hold: runSelectionCommand } = useCanvasCommandHolds();
  let dropCanvasObject = (0, React.useCallback)(
      async (travelState: import("./design-canvas/drag-types").CanvasObjectDropDrag | import("../contracts/element-move-session").MoveCommitRequest): Promise<CommitResult> => {
        let commandResult = runSelectionCommand(
          travelState.travel
            ? travelCommitTimeoutMs
            : Math.max(
                0,
                releaseGuardMs -
                  (Date.now() - (travelState.releasedAt ?? Date.now())),
              ),
        );
        try {
          // 运行时保证：画布对象提交与元素拖动共用同一套落点字段。
      return await moveAcrossArtboardsRef.current(travelState);
        } finally {
          commandResult();
        }
      },
      [runSelectionCommand],
    ),
    selectionApplyRef = (0, React.useRef)(duplicateSelectedElementsAction);
  selectionApplyRef.current = duplicateSelectedElementsAction;
  let copySelectionRef = (0, React.useRef)(hasCombinedSelection);
  copySelectionRef.current = hasCombinedSelection;
  let pasteSelectionRef = (0, React.useRef)(copySelectedElements);
  pasteSelectionRef.current = copySelectedElements;
  const routeCanvasFrameKey = useCanvasCommandRouting({
    focusedFile: focusedFileRef,
    selection: selectionRef,
    manifest: documentStateRef,
    get editing() { return editingRef; },
    get gesturing() { return hostGesturingRef; },
    moveCommits: selectionCommandEpochRef,
    pendingSelectionEdits: pendingSelectionOperationsRef,
    container: canvasContainerRef,
    combinedSelection: hasCombinedSelection,
    selectBoard: (file) => selectFrameBoardRef.current(file, false),
    copyReference: () => copySelectedReference(),
    escape: () => routeFrameEventRef.current(),
    navigate: (command) => navigateSelectionRef.current(command),
    abandonSelectionGesture,
    applySelection: applyCanvasSelection,
    afterSelectionEdits: afterSelectionEdits,
    hasRecentFrameCommand: frameSelection.hasRecentCommand,
    history: {
      get manifest() { return manifestHistoryRef; },
      inline: () => inlineHistoryRef.current,
      prepare: (direction) => prepareHistoryRef.current(direction),
    },
    clipboard: {
      copyElements: copySelectedElements,
      pointer: clipboardAdapterRef,
      elementTarget: elementPasteTarget,
      pasteBoards: (boards, annotations, point) => pasteCanvasBoardsRef.current(boards, annotations, point),
      pasteAtPointer: (pointer) => pasteHtmlAtPointRef.current(pointer, ""),
    },
    deleteElements: deleteSelectedElementsAction,
    deleteSelection: deleteSelectedElementsWithAnnouncement,
    duplicate: duplicateSelectedElementsAction,
    flip: commitSelectionTransform,
    report: (message) => showDragToast(message),
    say: (message) => showDragToastRef.current?.(message),
  });
  let artboardLifecycleRef = (0, React.useRef)<FindLifecycle | null>(null),
    handleArtboardReady = (0, React.useCallback)(
      (fileKey: string) => {
        artboardLifecycleRef.current?.booted(fileKey);
        frameSelectionRef.current === fileKey && (frameSelectionRef.current = null);
        frameSelection.resetSequence(fileKey);
        selectionAnchorRef.current?.file === fileKey && (selectionAnchorRef.current = null);
        selectionGestureRef.current?.frameRebooted(fileKey) === "redriven" &&
          selectionRef.current.elements.has(fileKey) &&
          (selectionGestureActiveRef.current = true);
        setSelection(
          (nextArtboard: Parameters<typeof filterSelectedElements>[0]) =>
            filterSelectedElements(
              nextArtboard,
              (candidateFile) => candidateFile !== fileKey,
            ),
        );
        creationProgress.onArtboardReady(fileKey);
      },
      [creationProgress.onArtboardReady],
    ),
    shownFilesRef = (0, React.useRef)(new Set());
  (0, React.useEffect)(() => {
    let values = new Set();
    for (let [fileKey, selectionInfo] of selection.elements)
      fileKey !== selectedFile &&
        (artboardEntriesRef.current
          .get(fileKey)
          ?.setShownSelection(selectionInfo.tids, componentNameForFile(fileKey)),
        values.add(fileKey));
    for (let fileKey of shownFilesRef.current)
      !values.has(fileKey) &&
        fileKey !== selectedFile &&
        artboardEntriesRef.current.get(fileKey)?.setShownSelection(null, null);
    shownFilesRef.current = values;
  }, [selection, selectedFile]);
  let selectedFileIds = (0, React.useMemo)(
      () =>
        selection.artboards.size > 0
          ? selection.artboards
          : emptyCanvasFileSet,
      [selection],
    ),
    selectedNoteIds = (0, React.useMemo)(
      () =>
        selection.notes.size > 0
          ? selection.notes
          : emptyCanvasSelectionFiles,
      [selection],
    ),
    selectedTidsByFile = (0, React.useMemo)(() => {
      if (selection.elements.size === 0) return emptyCanvasOptions;
      let state: Record<string, number[]> = {};
      for (let [file, elements] of selection.elements)
        state[file] = elements.tids;
      return state;
    }, [selection]),
    selectedRectsByFile = (0, React.useMemo)(() => {
      if (selection.elements.size === 0) return;
      let state: Record<string, { x: number; y: number; w: number; h: number }> = {};
      for (let [file, elements] of selection.elements)
        // 运行时保证：选中的元素外框由画板脚本给出，与这里登记的类型一致。
        state[file] = elements.rect as { x: number; y: number; w: number; h: number };
      return state;
    }, [selection]),
    inUseFiles = (0, React.useMemo)(
      () =>
        selection.elements.size > 0
          ? new Set(selection.elements.keys())
          : emptyCanvasNoteSet,
      [selection],
    ),
    [presentPropsTick, setPresentPropsTick] = (0, React.useState)(0),
    markPresentPropsHandled = (0, React.useCallback)(
      () => setPresentPropsTick(0),
      [],
    ),
    artboardEntriesRef = (0, React.useRef)(new Map()),
    designContextStore = (0, React.useMemo)(
      createPeerSelectionStore,
      [],
    ),
    pageScrollStore = (0, React.useMemo)(
      createPageScrollStore,
      [],
    ),
    canvasScaleRef = (0, React.useRef)(canvasScale.scale);
  (0, React.useEffect)(() => {
    let previousScale = 1,
      lastReportedScale = 1,
      scaleTimer: ReturnType<typeof setTimeout> | undefined,
      updateCanvasScale = (scale: number, sourceScale?: string | null) => {
        previousScale = scale;
        sourceScale === undefined && (lastReportedScale = scale);
        for (let [fileKey, entry] of artboardEntriesRef.current) {
          if (sourceScale !== undefined && fileKey !== sourceScale) continue;
          let previewHandle = createPreviewHandle(
            entry.previewFrameRef.current,
          );
          previewHandle && setPickerHostScale(previewHandle, scale);
        }
      },
      shouldRefreshSelection = () => {
        let focusedFile = focusedFileRef.current;
        return (
          focusedFile != null && selectionRef.current.elements.has(focusedFile)
        );
      },
      recordScale = (nextScale: number) => {
        canvasScaleRef.current = nextScale;
        Math.abs(nextScale - previousScale) / previousScale > 0.02 &&
          (artboardEntriesRef.current.size <= 1 || shouldRefreshSelection()) &&
          updateCanvasScale(
            nextScale,
            artboardEntriesRef.current.size > 1 ? focusedFileRef.current : undefined,
          );
        clearTimeout(scaleTimer);
        scaleTimer = setTimeout(() => {
          let scale = cameraController.get().scale;
          (scale !== lastReportedScale || scale !== previousScale) && updateCanvasScale(scale);
        }, 150);
      };
    recordScale(cameraController.get().scale);
    let unsubscribeScale = cameraController.subscribe(
      (cameraState: { scale: number }, previousCameraState?: { scale: number }) => {
        // 运行时保证：订阅回调总会带上上一帧视口，比较的是两次缩放值。
        cameraState.scale !== previousCameraState!.scale && recordScale(cameraState.scale);
      },
    );
    return () => {
      unsubscribeScale();
      clearTimeout(scaleTimer);
    };
  }, [cameraController]);
  let [historyDirty, setHistoryDirty] = (0, React.useState)(
      0,
    ),
    handleArtboardLifecycle = (0, React.useCallback)(
      (fileKey: string, entry?: unknown, context?: unknown) => {
        let historySession = sessionHistoryRef.current;
        entry == null
          ? (artboardEntriesRef.current.delete(fileKey),
            artboardLifecycleRef.current?.gone(fileKey),
            context &&
              !historySession?.keeper.holds(fileKey) &&
              inlineHistoryRef.current?.forget(fileKey))
          : (artboardEntriesRef.current.set(fileKey, entry),
            artboardLifecycleRef.current?.seen(fileKey),
            setHistoryDirty((revision: number) => revision + 1),
            historySession?.keeper.holds(fileKey) && historySession.host.startLoad(fileKey));
      },
      [],
    ),
    [dragToast, setDragToast] = (0, React.useState)<string | null>(
      null,
    ),
    dragToastTimerRef = (0, React.useRef)<ReturnType<typeof setTimeout> | null>(null),
    showDragToast = (0, React.useCallback)(
      (input: string) => {
        setDragToast(input);
        announce(input);
        dragToastTimerRef.current && clearTimeout(dragToastTimerRef.current);
        dragToastTimerRef.current = setTimeout(() => setDragToast(null), 6e3);
      },
      [],
    ),
    clearDragToast = (0, React.useCallback)(
      (input?: string) => {
        setDragToast(null);
        dragToastTimerRef.current && clearTimeout(dragToastTimerRef.current);
        announce(input);
      },
      [],
    ),
    reachableManifestStepRef = (0, React.useRef)<(direction: HistoryDirection) => import("./design-canvas/history").ManifestHistoryEntry | null>(
      () => null,
    ),
    discardBoundHistoryRef = (0, React.useRef)<(key: string) => void>(
      () => {},
    ),
    prepareHistoryRef = (0, React.useRef)<(direction: HistoryDirection) => void>(
      () => {},
    ),
    readLiveUndoDepth = () => {
      let focusedFile = focusedFileRef.current;
      return focusedFile === null
        ? null
        : (artboardEntriesRef.current.get(focusedFile)?.undoDepth() ?? null);
    };
  (0, React.useEffect)(() => {
    let handleInlineHistoryKey = (event: KeyboardEvent) => {
      if (
        !(event.metaKey || event.ctrlKey) ||
        typeof event.key != "string" ||
        event.key.toLowerCase() !== "z"
      )
        return;
      let openTextEdit = commitOpenTextEditRef.current,
        historyAction = handleInlineUndoKey(event, {
          editing: editingRef.current,
          filesOpen: filesOpenRef.current,
          textEditOpen: openTextEdit !== null,
          pending: sessionFlushPendingRef.current,
          targetOwnsKey: () =>
            isCanvasTypingTarget(event.target),
          stepMadeDuringEdit: (input: HistoryDirection) =>
            openTextEdit !== null &&
            canApplyTextEditHistory(
              openTextEdit,
              input,
              readLiveUndoDepth(),
              manifestHistoryRef.current.reachable(input),
            ),
          canvasStepOnTop: (input: HistoryDirection) =>
            manifestHistoryRef.current.reachable(input) !== null,
        });
      historyAction !== "ignore" &&
        (event.preventDefault(),
        event.stopImmediatePropagation(),
        historyAction === "undo"
          ? canvasUndoRef.current?.undo()
          : historyAction === "redo" && canvasUndoRef.current?.redo());
    };
    (document).addEventListener("keydown", handleInlineHistoryKey, true);
    return () =>
      (document).removeEventListener("keydown", handleInlineHistoryKey, true);
  }, []);
  // 拖动会话：全部取值惰性（getter），hostGesturingRef 属于宿主手势状态，留在入口
  const {
    frameDragRef,
    dragPreview,
    streamDragFile,
    setStreamDragFile,
    dropInProgressRef,
    draggedArtboardRef,
    clearFrameDrag,
    handleCanvasDrag,
    handleHostDrag,
    handleCanvasObjectHover,
    dropCanvasObjectInto,
  } = useCanvasDragSession({
    project: { get assets() { return assets; }, get doc() { return doc; } },
    target: {
      get artboardEntries() { return artboardEntriesRef; },
      get pageContents() { return activePageContentsRef; },
      get activeArtboard() { return activeArtboardRef; },
      get playingFile() { return playingFileRef; },
      get fullscreenActive() { return fullscreenActiveRef; },
      get focusedFile() { return focusedFileRef; },
      get getArtboardTitle() { return getArtboardTitle; },
      get componentName() { return componentNameForFile; },
      get recordDropTarget() { return recordDropTarget; },
    },
    session: {
      get pendingSelectionCommands() { return selectionCommandEpochRef; },
      get waitForBoundOperation() { return waitForBoundOperation; },
      get runSelectionCommand() { return runSelectionCommand; },
      get hostGesturing() { return hostGesturingRef; },
    },
    history: {
      get inlineHistory() { return inlineHistoryRef; },
      get recordManifestHistory() { return recordManifestHistoryRef; },
    },
    document: {
      get manifest() { return documentStateRef; },
      get manifestState() { return canvasDocumentState; },
      get dropCanvasObject() { return dropCanvasObject; },
      get deleteCanvasObjects() { return deleteCanvasObjectsRef; },
      get savePageSelection() { return savePageSelection; },
      get supportsLoadState() { return supportsLoadState; },
      get persistManifest() { return persistCanvasState; },
      get markArtboardDropped() { return markArtboardDropped; },
    },
    selection: {
      get current() { return selectionRef; },
      get setSelection() { return setSelection; },
      get setShownFrameSelection() { return setShownFrameSelection; },
      get abandonGesture() { return abandonSelectionGesture; },
      get clearFramePick() { return handleFramePick; },
    },
    feedback: {
      get showToast() { return showToast; },
      get showDragToast() { return showDragToast; },
      get clearDragToast() { return clearDragToast; },
      get showDragToastRef() { return showDragToastRef; },
    },
  });
  selectionOverlayRef.current = clearFrameDrag;
  let hostGesturingRef = (0, React.useRef)(false),
    setHostGesturing = (0, React.useCallback)(
      (gesturing: boolean) => {
        hostGesturingRef.current = gesturing;
      },
      [],
    ),
    [commenting, setCommenting] = (0, React.useState)(
      false,
    ),
    editingRef = (0, React.useRef)(editing);
  editingRef.current = editing;
  let readOnlyRef = (0, React.useRef)(readOnly);
  readOnlyRef.current = readOnly;
  const handlePanZoom = useFrameViewportGestures({
    manifest: canvasDocumentState,
    controller: cameraController,
    container: canvasContainerRef,
    editing: editingRef,
    focusedFile: focusedFileRef,
    get playingFile() { return playingFileRef; },
    get fullscreen() { return fullscreenActiveRef; },
  });
  let formatText = (0, React.useCallback)(
      (formatCommand: unknown) => {
        let focusedFile = focusedFileRef.current;
        focusedFile && artboardEntriesRef.current.get(focusedFile)?.formatCommand(formatCommand);
      },
      [],
    ),
    [selectionChangeTick, setSelectionChangeTick] = (0, React.useState)(0),
    pendingSelectionFilesRef = (0, React.useRef)(new Set<string>()),
    [modelChangeTick, setModelChangeTick] = (0, React.useState)(0),
    [armedEmpty, setArmedEmpty] = (0, React.useState)(
      false,
    );
  (0, React.useEffect)(() => {
    let activeSelectedFile = selectedFile,
      selectedEntry =
        activeSelectedFile == null ? undefined : artboardEntriesRef.current.get(activeSelectedFile);
    if (!selectedEntry) {
      setArmedEmpty(false);
      return;
    }
    let resolvedEmpty = false;
    selectedEntry.stageIsEmpty().then((isEmpty: boolean) => {
      resolvedEmpty || setArmedEmpty(isEmpty);
    });
    return () => {
      resolvedEmpty = true;
    };
  }, [selectedFile, selectionChangeTick, modelChangeTick, historyDirty]);
  let markSelectionFile = (0, React.useCallback)(
      (fileKey: string) => {
        pendingSelectionFilesRef.current.add(fileKey);
        setModelChangeTick((tick: number) => tick + 1);
      },
      [],
    ),
    handleModelReparsed = (0, React.useCallback)(
      (
        selectionInput: string,
        selectionOptions: ((tids: number[]) => readonly (number | null | undefined)[]) | null | undefined,
        selectionContext: ((announcement: unknown, announce: (ready: () => unknown) => void) => void) | undefined,
      ) => {
        markSelectionFile(selectionInput);
        selectionCountsRef.current.set(selectionInput, (selectionCountsRef.current.get(selectionInput) ?? 0) + 1);
        let currentSelection = selectionRef.current,
          { next: nextSelection, tell: announcement } = reconcileSelectedElementIds(
            currentSelection,
            selectionInput,
            selectionOptions,
            focusedFileRef.current,
          );
        selectionRef.current = nextSelection;
        nextSelection !== currentSelection &&
          (setSelection(nextSelection),
          selectionInput === focusedFileRef.current &&
            !nextSelection.elements.has(selectionInput) &&
            selectionGestureRef.current?.noteSelection(selectionInput, null));
        announcement != null &&
          selectionContext?.(
            announcement,
            (announceMessage: () => unknown) =>
              (window).setTimeout(() => {
                selectionRef.current.elements.get(selectionInput)?.tids === announcement &&
                  announceMessage() &&
                  applyCanvasSelection(selectionRef.current, {
                    repush: [selectionInput],
                  });
              }, 60),
          );
      },
      [markSelectionFile, applyCanvasSelection],
    );
  const {
    selectionProbe,
    seed: inspectorSeed,
    elementSessionState,
    contrastRef,
    variableNames: designSystemVariableNames,
    updateDefinedVariables,
  } = useCanvasSelectionInspector({
    selection,
    artboardEntriesRef,
    selectionSource: componentNameForFile,
    selectionEpoch: selectionChangeTick,
  });
  const { applyPropertyEdit, handleStyleGesture } = useCanvasInspectorEdits(
    snapshotSelectedElements,
    artboardEntriesRef,
    contrastRef,
  );
  const artboardProblems = useCanvasArtboardProblems({
    artboards: activePageContents.artboards,
    editable,
    phoneCanvas,
  });
  const { playingFile, playingFileRef, setPlayingFile } = useInlinePlaybackState();
  const {
    focus: focusCanvasArtboard,
    focusRef: focusCanvasArtboardRef,
    afterPreview: afterLeavingEdit,
    invalidatePendingFocus,
    recordDropTarget,
    leaveRef: leaveArtboardRef,
    clearSelection: clearCanvasSelection,
  } = useCanvasArtboardFocus({
    selectedFile,
    activeFile: activeArtboard,
    focusedFile: focusedFileRef,
    activeFileRef: activeArtboardRef,
    manifest: documentStateRef,
    visiblePage: activePageContents,
    visiblePageRef: activePageContentsRef,
    playingFile: playingFileRef,
    stopPlaying: () => setPlayingFile(null),
    stopPlaybackOnFocus: () => phoneCanvas && !fullscreenActiveRef.current,
    enterPreview: () => phoneViewRef.current?.("preview"),
    setSelectedFile,
    setActiveFile: setActiveArtboard,
    dragTimes: dragSessionMapRef,
    afterFocusChange(file) {
      frameSelectionRef.current = null;
      selectionAnchorRef.current = null;
      selectionFocusRef.current = null;
      const frameDrag = draggedArtboardRef.current;
      if (frameDrag && frameDrag.file !== file) {
        artboardEntriesRef.current.get(frameDrag.file)?.hostDrag("cancel", frameDrag.key);
        draggedArtboardRef.current = null;
        if (!frameDragRef.current) setStreamDragFile(null);
      }
      if (frameDragRef.current && frameDragRef.current.file !== file) selectionOverlayRef.current?.();
    },
    abandonSelectionGesture,
    clearFramePick: handleFramePick,
    setSelection,
  });
  const pageMenu = useCanvasPageMenu();
  const {
    filesOpen: filesOpen,
    setFilesOpen: setFilesOpen,
    filesOpenRef: filesOpenRef,
    triggerRef: pageMenuTriggerRef,
  } = pageMenu;
  let resetCanvasViewRef = (0, React.useRef)(
      () => false,
    ),
    renameInCanvasRef = (0, React.useRef)(null),
    exportPickingRef = (0, React.useRef)(false),
    canvasMenuRef = (0, React.useRef)<(source: { kind: "artboard"; file: string } | { kind: "object"; id: string } | { kind: "canvas" }, position: { x: number; y: number; keyboard?: boolean }) => void>(
      () => {},
    ),
    exportChromeHeightRef = (0, React.useRef)(0),
    restoreCameraRef = (0, React.useRef)(
      () => {},
    ),
    pageTabPlaceholder = (0,
    React.useCallback)(() => {
      abandonSelectionGesture();
      handleFramePick();
      setSelection(emptyCanvasSelection);
      setActiveArtboard(null);
      afterLeavingEdit(() => setFilesOpen(true));
    }, [afterLeavingEdit, handleFramePick, abandonSelectionGesture]);
  const {
    switchPage: resolvePageArtboard,
    focusArtboard: navigateToFile,
    needsFit: needsPageFitRef,
    scheduleFirstArtboard,
    registerFirstArtboardCreator,
  } = useCanvasPageNavigation({
    activePageId,
    activePageRef: activePageIdRef,
    manifestRef: documentStateRef,
    phoneCanvas,
    editableRef,
    get fullscreenActiveRef() { return fullscreenActiveRef; },
    get layerSidebarScroll() { return layerSidebarScroll; },
    invalidatePendingFocus,
    fitPage: resetCanvasViewRef,
    restoreCamera: restoreCameraRef,
    camera: cameraController,
    abandonSelectionGesture,
    clearFramePick: handleFramePick,
    setActiveArtboard,
    setSelectedFile,
    setSelection,
    setPage: setFocusedArtboardId,
    setPlayingFile,
    setFullscreenView(view) { setFullscreenView(view); },
  });
  const pageActions = useCanvasPageActions({
    manifest: documentStateRef,
    editing: editingRef,
    trigger: pageMenuTriggerRef,
    supportsLoadState,
    record: (step, excludedFiles) => recordManifestHistoryRef.current(step, excludedFiles),
    persist: persistCanvasState,
    switchPage: resolvePageArtboard,
    scheduleFirstArtboard,
    showToast,
    deleteBoards: (files, notes, page) => deleteCanvasBoardsRef.current(files, notes, undefined, page),
  });
  useReconcileCanvasSelection({
    manifest: canvasDocumentState,
    selectedFile,
    setSelectedFile,
    setSelection,
    fallbackFile: () => phoneCanvas && editableRef.current && !fullscreenActiveRef.current
      ? null
      : activePageContentsRef.current.artboards.find((artboard: { frameless?: boolean }) => !artboard.frameless)?.file ?? null,
  });
  const {
    emptyFiles: emptyPieces,
    setEmptyFiles: setEmptyPieces,
    markDropped: markArtboardDropped,
    reportHull: reportFramelessContentHull,
  } = useFramelessArtboardSizing({
    manifest: canvasDocumentState,
    manifestRef: documentStateRef,
    editing,
    selectedFile,
    activeFile: activeArtboard,
    focusedFileRef,
    activeFileRef: activeArtboardRef,
    canResize: () => editingRef.current,
    isGesturing: () => hostGesturingRef.current || dropInProgressRef.current || manifestHistory.isApplying(),
    applyLayout(manifest) {
      const updated = serializeDocumentState(manifest);
      previousDocumentStateRef.current = updated;
      documentStateRef.current = updated;
      setCanvasDocumentState(updated);
      return updated;
    },
  });
  let [placeRequest, setPlaceRequest] = (0, React.useState)<{ file: string; [key: string]: unknown } | null>(
      null,
    ),
    handlePlaceHandled = (0, React.useCallback)(
      () => setPlaceRequest(null),
      [],
    ),
    placeActiveRef = (0, React.useRef)(false),
    [viewSettled, setViewSettled] = (0, React.useState)(
      false,
    ),
    settleView = () => {
      phoneCanvas && setViewSettled(true);
    },
    pasteHtmlContent = (0, React.useCallback)(
      (...args: Parameters<typeof addBlankArtboard> extends [unknown, ...infer Rest] ? Rest : never) => addBlankArtboard({ get savePageSelection() { return savePageSelection; }, get doc() { return doc; }, get showToast() { return showToast; }, get supportsLoadState() { return supportsLoadState; }, get clearDragToast() { return clearDragToast; }, get focusArtboard() { return focusCanvasArtboard; }, get placeActive() { return placeActiveRef; }, get setTool() { return setCanvasTool; }, get resetTool() { return setCanvasToolResetTick; }, get recordHistory() { return recordManifestHistoryRef; }, get manifest() { return documentStateRef; }, get placementObstacles() { return placementObstaclesRef; }, get persistManifest() { return persistCanvasState; } }, ...args),
      [doc, persistCanvasState, focusCanvasArtboard, showToast, clearDragToast],
    );
  registerFirstArtboardCreator(pasteHtmlContent);
  let setBoardSelection = (0, React.useCallback)(
      (boardIds: { files: ReadonlySet<string>; notes: ReadonlySet<string> }, selectionMode: string) => {
        abandonSelectionGesture();
        leaveArtboardRef.current();
        let nextSelection =
            selectionMode === "toggle"
              ? toggleCanvasSelection(
                  selectionRef.current,
                  boardIds,
                )
              : selectionFromBoards(boardIds),
          focusedFile = focusedFileRef.current;
        focusedFile != null &&
          selectionRef.current.elements.has(focusedFile) &&
          !nextSelection.elements.has(focusedFile) &&
          handleFramePick();
        selectionRef.current = nextSelection;
        setSelection(nextSelection);
      },
      [handleFramePick, abandonSelectionGesture],
    );
  const {
    addAnnotationAtPoint,
    addAnnotationRef,
    addPenAnnotation,
    addShape,
    deleteAnnotation,
    duplicateAnnotation,
  } = useCanvasAnnotationCommands({
    documentStateRef,
    persistCanvasState,
    supportsLoadState,
    savePageSelection,
    recordHistory: (entry: unknown, boundId: unknown) =>
      recordManifestHistoryRef.current(entry, new Set(), undefined, boundId),
    finishBoundOperationRef: finishBoundOperationRef,
    boundSelectionsRef: boundSelectionsRef,
    selectDefaultTool: () => {
      setCanvasTool("select");
      setCanvasToolResetTick((tick: number) => tick + 1);
    },
    reportRejection: showDragToast,
    abandonSelectionGesture,
    clearFrameSelection: handleFramePick,
    setSelection,
    announce,
  });
  const copyBoardReference = React.useCallback((file: string) => {
    void copyArtboardReference(file, getArtboardTitle(file) ?? file, showToast);
  }, [getArtboardTitle, showToast]);
  function copySelectedReference(): boolean {
    if (textEditOpenRef.current?.() || exportPickingRef.current || hostGesturingRef.current ||
        fullscreenActiveRef.current || commenting) return false;
    const { artboards, elements, notes } = selectionRef.current;
    if (notes.size !== 0 || artboards.size + elements.size !== 1) return false;
    if (artboards.size === 1) {
      // 运行时保证：上一行已确认只有一个画板，取到的首个元素一定存在。
      copyBoardReference(artboards.values().next().value!);
      return true;
    }
    // 运行时保证：上一行已确认只有一个元素选区，取到的首条记录一定存在。
    const [file, selection] = elements.entries().next().value!;
    if (selection.tids.length !== 1) return false;
    const frame = createPreviewHandle(artboardEntriesRef.current.get(file)?.previewFrameRef.current);
    void copyElementReference({ file, frame, rootName: selection.name ?? null, templateId: selection.tids[0], showToast });
    return true;
  }
  const copySelectedReferenceRef = React.useRef(copySelectedReference);
  copySelectedReferenceRef.current = copySelectedReference;
  useCanvasKeyboardShortcuts({
    copyReference: () => copySelectedReferenceRef.current(),
    abandonSelectionGesture,
    focusedFileRef,
    isReplayingFile: frameSelection.isReplayingFile,
    selectionEpochRef,
    selectionRef,
    canvasRoot: canvasContainerRef,
    activeArtboard: activeArtboardRef,
    deleteElements: deleteSelectedElementsRef,
    flipSelection: commitSelectionTransformRef,
    pendingMoveCommits: selectionCommandEpochRef,
    combinedSelection: copySelectionRef,
    nothingSelectedMessage: nothingSelectedMessageRef,
    gesturing: hostGesturingRef,
    editing: editingRef,
    leaveArtboard: leaveArtboardRef,
    openContextMenu: canvasMenuRef,
    pendingFramePick: pendingFrameSelectionStateRef,
    applySelection: applySelectionRef,
    get activeTool() { return canvasToolRef; },
    get fullscreen() { return fullscreenActiveRef; },
    get stackArtboards() { return reorderArtboardsRef; },
    selectArtboardElements: selectAllArtboardElementsRef,
    get deleteBoardsAndNotes() { return deleteCanvasObjectsRef; },
    pendingSelectionEdits: pendingSelectionOperationsRef,
    afterSelectionEdits: abandonSelectionGestureRef,
    get layerCursor() { return layerKeyboardCursor; },
    navigateSelection: navigateSelectionRef,
    cancelFrameGesture: routeFrameEventRef,
    manifest: documentStateRef,
  });
  (0, React.useEffect)(() => {
    let handleDuplicateShortcut = (event: KeyboardEvent) => {
      if (
        event.defaultPrevented ||
        !(event.metaKey || event.ctrlKey) ||
        event.shiftKey ||
        event.altKey ||
        event.key.toLowerCase() !== "d" ||
        !editingRef.current ||
        fullscreenActiveRef.current
      )
        return;
      let selectionAtShortcut = selectionRef.current,
        editingTargetBlocked =
          isEditingInputTarget(event.target) ||
          hasBlockingEditorOverlay();
      if (
        !(
          focusedFileRef.current != null &&
          selectionAtShortcut.elements.has(focusedFileRef.current) &&
          !editingTargetBlocked
        )
      ) {
        if (editingTargetBlocked) {
          isDuplicateShortcut(event) && event.preventDefault();
          return;
        }
        event.preventDefault();
        !(
          isEmptyCanvasSelection(selectionAtShortcut) ||
          event.repeat ||
          hostGesturingRef.current
        ) &&
          (event.stopPropagation(),
          selectionAtShortcut.elements.size > 0
            ? selectionApplyRef.current()
            : abandonSelectionGestureRef.current(() => {
                let currentSelection = selectionRef.current;
                !editingRef.current ||
                  hostGesturingRef.current ||
                  hasBlockingEditorOverlay() ||
                  isEmptyCanvasSelection(currentSelection) ||
                  (currentSelection.elements.size > 0
                    ? selectionApplyRef.current()
                    : duplicateSelectedBoardsRef.current(
                        canvasBoardSelection(currentSelection),
                      ));
              }));
      }
    };
    (document).addEventListener("keydown", handleDuplicateShortcut, true);
    return () =>
      (document).removeEventListener("keydown", handleDuplicateShortcut, true);
  }, []);
  let duplicateSelectedBoardsAction = (0, React.useCallback)(
      (...args: Parameters<typeof duplicateSelectedBoards> extends [unknown, ...infer Rest] ? Rest : never) => (duplicateSelectedBoards)({ get duplicateObjects() { return duplicateCanvasObjectsRef; }, get revealBounds() { return duplicateArtboards; }, get pageContents() { return activePageContentsRef; }, get placementObstacles() { return placementObstaclesRef; } }, ...args),
      [],
    ),
    duplicateSelectedBoardsRef = (0, React.useRef)(duplicateSelectedBoardsAction);
  duplicateSelectedBoardsRef.current = duplicateSelectedBoardsAction;
  let placeDroppedImagesRef = (0, React.useRef)<(...args: Parameters<typeof placeDroppedImages> extends [unknown, ...infer Rest] ? Rest : never) => ReturnType<typeof placeDroppedImages>>(
      () => {},
    ),
    placeDroppedVideosRef = (0, React.useRef)<(...args: Parameters<typeof placeDroppedVideos> extends [unknown, ...infer Rest] ? Rest : never) => ReturnType<typeof placeDroppedVideos>>(
      () => {},
    ),
    handleImageDrop = (0, React.useCallback)(
      (
        items: File[],
        options: number,
        context: number,
        operation: import("./design-canvas/drop").DropSource = "dropped",
        extra: string,
        detail: { x: number; y: number; w: number; h: number; sx: number; sy: number } | null | undefined,
        argument = 0,
      ) => {
        let images = items.filter(
            (input: File) =>
              input instanceof File && input.type.startsWith("image/"),
          ),
          acceptedImages = images.slice(0, 6),
          videos = items.filter(
            (input: File) =>
              input instanceof File && isVideoFile(input),
          ),
          mediaKind = acceptedImages.length > 0 ? "images" : "videos";
        if (acceptedImages.length === 0 && videos.length === 0) {
          items.length > 0 &&
            showDragToast(
              uiMessage("canvas.designCanvas.onlyImagesAndMp4Mov", { operation: uiOperation(operation) }),
            );
          return;
        }
        if (!editable) {
          showDragToast(
            uiMessage("canvas.designCanvas.thisDesignIsViewOnly", { mediaKind: uiOperation(mediaKind) }),
          );
          return;
        }
        if (!editingRef.current) return;
        let placementOptions = extra;
        images.length > acceptedImages.length &&
          showDragToast(
            uiMessage("canvas.designCanvas.placingFirstImages", { count: String(6) }),
          );
        acceptedImages.length > 0 &&
          placeDroppedImagesRef.current(acceptedImages, options, context, operation, placementOptions);
        videos.length > 0 &&
          placeDroppedVideosRef.current(
            videos,
            options,
            context,
            operation,
            placementOptions,
            acceptedImages.length + argument,
            placementOptions === extra ? detail : undefined,
          );
      },
      [showDragToast, editable],
    ),
    { pendingPictures, setPendingPictures, pendingPicturesRef, pendingPictureSequenceRef, pagePendingPictures } =
      usePendingPictures(activePageId),
    findDropArtboardAtPoint = (0, React.useCallback)(
      (input: number, options: number, context?: string | null) => {
        let artboards = activePageContentsRef.current.artboards;
        return context != null
          ? artboards.find(
              (artboard: Artboard) => artboard.file === context,
            )
          : [...artboards]
              .reverse()
              .find(
                (artboard: Artboard) =>
                  !(artboard.frameless && artboard.file !== activeArtboardRef.current) &&
                  input >= artboard.x &&
                  input <= artboard.x + artboard.w &&
                  options >= artboard.y &&
                  options <= artboard.y + artboard.h,
              );
      },
      [],
    ),
    placeDroppedImagesAction = (0, React.useCallback)(
      (...args: Parameters<typeof placeDroppedImages> extends [unknown, ...infer Rest] ? Rest : never) => placeDroppedImages({ get focusedFile() { return focusedFileRef; }, get selection() { return selectionRef; }, get setSelection() { return setSelection; }, get artboardEntries() { return artboardEntriesRef; }, get showDragToast() { return showDragToast; }, get playingFile() { return playingFileRef; }, get addAnnotation() { return addAnnotationRef; }, get setPendingPictures() { return setPendingPictures; }, get pendingPictures() { return pendingPicturesRef; }, get pictureSequence() { return pendingPictureSequenceRef; }, get findDropArtboard() { return findDropArtboardAtPoint; }, get canvasTool() { return canvasToolRef; }, get clearFramePick() { return handleFramePick; }, get manifest() { return documentStateRef; }, get activePage() { return activePageIdRef; } }, ...args),
      [showDragToast, handleFramePick, findDropArtboardAtPoint],
    );
  placeDroppedImagesRef.current = placeDroppedImagesAction;
  let placeDroppedVideosAction = (0, React.useCallback)(
    (...args: Parameters<typeof placeDroppedVideos> extends [unknown, ...infer Rest] ? Rest : never) => placeDroppedVideos({ get focusedFile() { return focusedFileRef; }, get selection() { return selectionRef; }, get setSelection() { return setSelection; }, get artboardEntries() { return artboardEntriesRef; }, get showDragToast() { return showDragToast; }, get playingFile() { return playingFileRef; }, get addAnnotation() { return addAnnotationRef; }, get pendingPictures() { return pendingPicturesRef; }, get findDropArtboard() { return findDropArtboardAtPoint; }, get canvasTool() { return canvasToolRef; }, get clearFramePick() { return handleFramePick; }, get manifest() { return documentStateRef; }, get activePage() { return activePageIdRef; } }, ...args),
    [showDragToast, findDropArtboardAtPoint],
  );
  placeDroppedVideosRef.current = placeDroppedVideosAction;
  let placeTool = (0, React.useCallback)(
      (
        input: string,
        options: string,
        context: import("../contracts/geometry").Rectangle,
        direction: import("../contracts/geometry").Point,
      ) => {
        let holdToken: unknown;
        if (input === "text") {
          let newHoldToken = beginDeferredTextInput();
          if (newHoldToken === null) return;
          holdToken = newHoldToken;
          artboardEntriesRef.current.get(options)?.textPlacing();
        }
        focusCanvasArtboard(options).then((focused: unknown) => {
          focused && editingRef.current
            ? setPlaceRequest({
                file: options,
                tool: input,
                ...context,
                dir: direction,
                holdToken: holdToken,
              })
            : holdToken !== undefined &&
              finishDeferredTextInput("edit", holdToken);
        });
      },
      [focusCanvasArtboard],
    ),
    handlePlaceBlocked = (0, React.useCallback)(
      (input: string, options: unknown) => {
        let toolDescription = (
          {
            text: "text",
            rect: "a rectangle",
            oval: "an oval",
            arrow: "an arrow",
            line: "a line",
          }
        )[input];
        showDragToast(
          options === "blocked"
            ? uiMessage("canvas.designCanvas.thatArtboardDidnTLoad") +
                toolDescription +
                "."
            : uiMessage("canvas.designCanvas.clickInsideAnArtboardTo") + toolDescription + ".",
        );
      },
      [showDragToast],
    ),
    [canvasTool, setCanvasTool] = (0, React.useState)(
      "select",
    ),
    canvasToolRef = (0, React.useRef)(canvasTool);
  canvasToolRef.current = canvasTool;
  let [canvasToolResetTick, setCanvasToolResetTick] = (0, React.useState)(
    0,
  );
  (0, React.useEffect)(() => {
    editing || (setCanvasTool("select"), setPlaceRequest(null));
  }, [editing]);
  (0, React.useEffect)(() => {
    setCanvasTool("select");
    setPlaceRequest(
      (input: { file: string } | null) =>
        input && input.file !== selectedFile ? null : input,
    );
  }, [selectedFile]);
  let createPastedNotes = (input: Array<{ src: CanvasAnnotation; x: number; y: number }>) => {
      let existingAnnotations = documentStateRef.current.annotations ?? [],
        items = [];
      for (let note of input) {
        let annotationId = createAnnotationId(
          [...existingAnnotations, ...items],
          supportsLoadState,
          annotationKindCategory(note.src),
        );
        items.push(
          moveAnnotation(
            {
              ...note.src,
              id: annotationId,
            },
            Math.round(note.x),
            Math.round(note.y),
          ),
        );
      }
      return items;
    },
    duplicateArtboardFilesAction = (0, React.useCallback)(
      (...args: Parameters<typeof duplicateArtboardFiles> extends [unknown, ...infer Rest] ? Rest : never) => duplicateArtboardFiles({ get createNotes() { return createPastedNotes; }, get doc() { return doc; }, get setSelection() { return setSelection; }, get showToast() { return showToast; }, get supportsLoadState() { return supportsLoadState; }, get finishBoundOperation() { return finishBoundOperationRef; }, get boundSelections() { return boundSelectionsRef; }, get artboardEntries() { return artboardEntriesRef; }, get recordHistory() { return recordManifestHistory; }, get manifest() { return documentStateRef; }, get pageContents() { return activePageContentsRef; }, get persistManifest() { return persistCanvasState; } }, ...args),
      [doc, canvasDocumentState, persistCanvasState, showToast],
    ),
    duplicateCanvasObjects = (0, React.useCallback)(
      (...args: Parameters<typeof duplicateBoardsAndNotes> extends [unknown, ...infer Rest] ? Rest : never) => duplicateBoardsAndNotes({ get createNotes() { return createPastedNotes; }, get setSelection() { return setSelection; }, get finishBoundOperation() { return finishBoundOperationRef; }, get boundSelections() { return boundSelectionsRef; }, get showDragToast() { return showDragToast; }, get duplicateAnnotation() { return duplicateAnnotation; }, get duplicateArtboardFiles() { return duplicateArtboardFilesAction; }, get recordHistory() { return recordManifestHistoryRef; }, get clearFramePick() { return handleFramePick; }, get manifest() { return documentStateRef; }, get persistManifest() { return persistCanvasState; } }, ...args),
      [duplicateArtboardFilesAction, duplicateAnnotation, persistCanvasState, handleFramePick, showDragToast],
    ),
    duplicateCanvasObjectsRef = (0, React.useRef)(duplicateCanvasObjects);
  duplicateCanvasObjectsRef.current = duplicateCanvasObjects;
  const {
    fullscreenActiveRef,
    fullscreenFileRef,
    fullscreenView,
    fullscreenViewRef,
    isDockedCanvas,
    landingFileRef,
    navigateAdjacentArtboard,
    openArtboardRef,
    pendingFrameFocus,
    restoreCamera,
    exitFullscreen,
    setFullscreenView,
  } = useFullscreenPlaybackState({
    initialFile: focusedArtboardState,
    canvasDocument: canvasDocumentState,
    activePageId,
    canvasScale,
    cameraController,
    toolbarInset,
    toolbarInsetReadyRef,
    resetCanvasViewRef: resetCanvasViewRef,
    closeInlinePlayback: setPlayingFile,
    visiblePageRef: activePageContentsRef,
    artboardEntriesRef,
    selectionRef,
    restoreSelection(saved) {
      const restored = selectionStillInManifest(saved, documentStateRef.current);
      applyCanvasSelection(restored);
      const elementFile = restored.primary;
      if (elementFile != null && restored.elements.has(elementFile)) void focusArtboardAndReplay(elementFile);
    },
  });
  restoreCameraRef.current = restoreCamera;
  let phoneCanvasWithoutFullscreen = phoneCanvas && fullscreenView == null;
  usePhoneCanvasVisibility(phoneCanvasWithoutFullscreen && !phoneCanvasKilledEarlier);
  let phoneSelectedArtboard =
      phoneCanvasWithoutFullscreen && editing && selectedFile != null
        ? (previousDocumentStateRef.current ?? canvasDocumentState).artboards.find(
            (input: { file: string }) => input.file === selectedFile,
          )
        : undefined,
    canvasFocusedFile =
      phoneSelectedArtboard &&
      shouldDelayPreviewMount(phoneSelectedArtboard, {
        editing: editing,
        runsNothing: phoneCanvasKilledEarlier,
      })
        ? null
        : selectedFile,
    showCanvasTools =
      editing &&
      fullscreenView == null &&
      canvasFocusedFile == null &&
      playingFile == null &&
      true;
  (0, React.useEffect)(() => {
    showCanvasTools || setCanvasTool("select");
  }, [showCanvasTools]);
  let editingSelectionVisibleRef = (0, React.useRef)(editing);
  editingSelectionVisibleRef.current = editing;
  let inspectSelectionVisible = readOnly,
    [tweakValues, setTweakValues] = (0, React.useState)(
      {},
    ),
    updateTweakValue = (0, React.useCallback)(
      (key: string, enabled: boolean) => {
        setTweakValues(
          (currentValues: Record<string, unknown>) =>
            !!currentValues[key] === enabled
              ? currentValues
              : {
                  ...currentValues,
                  [key]: enabled,
                },
        );
      },
      [],
    ),
    designContextPublisherRef = (0, React.useRef)<ReturnType<typeof createDesignContextPublisher> | null>(null),
    presenceReporterRef = (0, React.useRef)<ReturnType<typeof createPresenceReporter> | null>(null),
    [presenceColor, setPresenceColor] = (0, React.useState)(
      "",
    );
  const [externalPaste] =
    (0, React.useState)(createExternalPasteController);
  (0, React.useEffect)(() => {
    let publisher = createDesignContextPublisher();
    designContextPublisherRef.current = publisher;
    let presenceReporter = createPresenceReporter({
      minDelta: 2,
    });
    presenceReporterRef.current = presenceReporter;
    getCurrentUserProfile().then((profile) => {
      presenceReporter.setWho(profile?.name ?? "", profile?.color ?? "");
      setPresenceColor(profile?.color ?? "");
    });
    let disposed = false,
      disposePresence = () => {
        externalPaste.cancel();
        !disposed &&
          ((disposed = true),
          publisher.dispose(),
          presenceReporter.dispose(),
          (designContextPublisherRef.current = null),
          (presenceReporterRef.current = null));
      };
    setEmbedSilencer(disposePresence);
    return () => {
      setEmbedSilencer(null);
      disposePresence();
    };
  }, []);
  let worldPointerHandlers =
      embedMemoryPrefix() + "canvas:" + activePageId,
    worldPointerActiveRef = (0, React.useRef)(false),
    handleWorldPointer = (x: number, y: number) => {
      worldPointerActiveRef.current = true;
      presenceReporterRef.current?.move(
        worldPointerHandlers,
        Math.round(x),
        Math.round(y),
      );
    },
    handlePagePointer = (0, React.useCallback)(
      (x: string, y: number, pageKey: number) => {
        filesOpenRef.current ||
          ((worldPointerActiveRef.current = false),
          presenceReporterRef.current?.move(
            pageCommentSurfaceKey(x),
            Math.round(y),
            Math.round(pageKey),
          ));
      },
      [],
    ),
    fullscreenViewFile = fullscreenView?.file ?? null;
  (0, React.useEffect)(
    () => () => {
      worldPointerActiveRef.current = false;
      presenceReporterRef.current?.say("");
      presenceReporterRef.current?.clear();
    },
    [fullscreenViewFile, fullscreenView?.fit, filesOpen, activePageId],
  );
  let canOpenCanvas = (0, React.useCallback)(
      (event: KeyboardEvent | PointerEvent) =>
        !isEditingInputTarget(event.target) &&
        !hasBlockingEditorOverlay() &&
        !fullscreenActiveRef.current &&
        worldPointerActiveRef.current,
      [],
    ),
    designContextSnapshot =
      canvasReady ||
      (!supportsLoadState && localDirty) ||
      sessionsDirty ||
      doc.dirty();
  useLiveDismissalGuard(() => false);
  useDesignContextReporting({
    canvasScale, canvasViewport, page: activePageContents, activePageId, activePageTitle,
    selectionChangeTick, modelChangeTick, fullscreenView, editing,
    selectedFileIds, inUseFiles, selection, dirty: designContextSnapshot,
    problems: artboardProblems.problems, getProblems: () => artboardProblems.problems, artboardEntriesRef, designContextPublisherRef,
    canvasContainerRef,
  });
  let expandArtboard = (0, React.useCallback)(
      (fileKey: string, cameraState?: { x: number; y: number; scale: number }) => {
        let artboard = canvasDocumentState.artboards.find(
          (candidate: { file: string }) => candidate.file === fileKey,
        );
        artboard &&
          afterLeavingEdit(
            () =>
              setFullscreenView({
                file: artboard.file,
                prev: cameraState ?? cameraController.get(),
                fit: artboardIsNotExpandedFill(artboard),
              }),
          );
      },
      [canvasDocumentState, afterLeavingEdit, cameraController],
    ),
    expandArtboardRef = (0, React.useRef)(expandArtboard);
  expandArtboardRef.current = expandArtboard;
  let openCanvasFile = useLatestCallback(
      (fileKey: string) => afterLeavingEdit(() => navigateToFile(fileKey)),
    ),
    duplicateArtboards = (0, React.useRef)<LooseCallable>(
      () => {},
    );
  const handlePreviewOpen = useInlinePlaybackControls({
    playingFile,
    setPlayingFile,
    selectedFile,
    setSelectedFile,
    documentStateRef,
    activePageIdRef,
    visiblePageRef: activePageContentsRef,
    resolvePageArtboard,
    navigateAfterEdits: afterLeavingEdit,
    phoneCanvas,
    fullscreenActiveRef,
    setFullscreenView,
    restoredPageRef: needsPageFitRef,
    editingRef,
    editableRef,
    controlsDisabled: phoneCanvasKilledEarlier,
    cameraController,
    selectionEpochRef,
    focusedFileRef,
    clearFramePick: handleFramePick,
    setSelection,
  });
  const [presentationPanelOpen, setPresentationPanelOpen] = React.useState(
    () => typeof window === "undefined" || window.innerWidth >= 600,
  );
  const [presentationPanelTab, setPresentationPanelTab]: [
    PresentationPanelTab,
    (tab: PresentationPanelTab) => void,
  ] = React.useState("device" as PresentationPanelTab);
  const togglePresentationPanel = React.useCallback(() => {
    setPresentationPanelOpen((open: boolean) => !open);
  }, []);
  const wasFullscreenRef = React.useRef(Boolean(fullscreenView));
  React.useEffect(() => {
    const isFullscreen = Boolean(fullscreenView);
    if (isFullscreen && !wasFullscreenRef.current) {
      setPresentationPanelOpen(typeof window === "undefined" || window.innerWidth >= 600);
    }
    wasFullscreenRef.current = isFullscreen;
  }, [Boolean(fullscreenView)]);
  useInspectorPanelShortcut({
    toggle: toggleInspector,
    toggleFullscreen: togglePresentationPanel,
    phoneCanvas,
    editing: editingRef,
    readOnly: readOnlyRef,
    fullscreen: fullscreenActiveRef,
    filesOpen: filesOpenRef,
  });
  let findHomeFocusElement = (input: string | null): HTMLElement | null =>
      input == null
        ? null
        : ((canvasContainerRef.current?.querySelector(
            `[data-mega-artboard="${CSS.escape(input)}"] [data-mega-title-text]`,
          ) as HTMLElement | null) ?? null),
    canvasKeyboardFocus = useCanvasKeyboardFocus(
      [
        {
          el: () =>
            toolbarRootRef.current?.querySelector("header.tb-root") ?? null,
        },
        {
          el: () => canvasContainerRef.current,
          home: true,
          clipTo: () => canvasContainerRef.current,
          anchor: () =>
            findHomeFocusElement(selectionGestureRef.current?.insideRef.current ?? null),
          fallback: () => findHomeFocusElement(focusedFileRef.current),
        },
        {
          el: () =>
            canvasContainerRef.current?.querySelector("[data-mega-selection-strip]") ??
            null,
          clipTo: () => canvasContainerRef.current,
          escapeHome: true,
        },
        inspectorFocusRegion,
      ],
      () => filesOpenRef.current,
    );
  installBeforeSave(() => saveCanvasLaunchView({
    manifest: documentStateRef,
    activePage: activePageIdRef,
    fullscreenFile: fullscreenFileRef,
    entryFile: filePath,
    doc,
    editable,
    supportsLoadState,
    commitManifest(manifest) {
      previousDocumentStateRef.current = manifest;
      documentStateRef.current = manifest;
      setCanvasDocumentState(manifest);
    },
  }));
  useCanvasSaveOnExit({
    doc,
    editable,
    supportsLoadState,
    settleSessionRef,
    flushDirtySessions,
    cancelPaste: () => externalPaste.cancel(),
    pasteTimeoutMs: canvasExitExportWaitTimeoutMs,
  });
  (0, React.useEffect)(() => subscribePlayModeKeys({
    artboardEntriesRef,
    commenting,
    fullscreenView,
    restoreCamera: exitFullscreen,
    navigateAdjacentArtboard,
    pendingFrameFocus,
    visiblePageRef: activePageContentsRef,
  }), [fullscreenView, commenting, exitFullscreen, navigateAdjacentArtboard]);
  useInlinePlaybackEscape({
    playingFile,
    pageArtboards: activePageContents.artboards,
    fullscreenView,
    commenting,
    setPlayingFile,
    artboardEntriesRef,
    editingRef,
    selectionRef,
    toolRef: canvasToolRef,
  });
  (0, React.useEffect)(() => subscribePreviewOpenMessages({
    cameraController,
    artboardEntriesRef,
    editingRef,
    readOnlyRef,
    playingFileRef,
    pageNavigationGuardRef: filesOpenRef,
    restoredPageRef: needsPageFitRef,
    resolvePageArtboard,
    fullscreenActiveRef,
    fullscreenFileRef,
    setFullscreenView,
    openArtboardRef,
    openInlinePlayback: handlePreviewOpen,
    pendingFrameFocus,
    documentStateRef,
    activePageIdRef,
  }), [resolvePageArtboard, handlePreviewOpen, handleFramePick, cameraController]);
  const presentationDevice = usePresentationDeviceChrome({
    file: fullscreenView?.file ?? null,
    manifest: canvasDocumentState,
    currentManifest: documentStateRef,
    editable,
    persist: persistCanvasState,
  });
  const deviceChrome = presentationDevice.layout;
  // 冲突时「保留我的版本为副本」：在原说明右下方放一条同样关联的新说明，写入本地的文字
  const saveDesignNoteCopy = (annotationId: string, text: string) => {
    const source = (documentStateRef.current.annotations ?? []).find((item: { id: string }) => item.id === annotationId);
    if (!source) return;
    const { id: _sourceId, ...rest } = source;
    addAnnotationRef.current({ ...rest, text, x: source.x + 24, y: source.y + 24 }, { quiet: true });
  };
  const fullscreenDesignNotes = React.useMemo(
    () => (fullscreenView ? designNotesForArtboard(canvasDocumentState.annotations, fullscreenView.file) : []),
    [fullscreenView?.file, canvasDocumentState.annotations],
  );
  const fullscreenBox = useFullscreenViewport({
    fullscreenView,
    bottomInset: 0,
    canvasDocument: canvasDocumentState,
    restoreCamera,
    phoneCanvas,
    setSelection,
    toolbarInset,
    cameraController,
    canvasViewport,
    canvasContainerRef,
    dockedPadding: canvasPastePositionStep,
    deviceChrome,
  });
  const recordManifestHistoryRef = React.useRef<(step: unknown, excluded: unknown, extras?: unknown, bound?: unknown) => void>(() => {});
  const {
    rename: renameArtboard,
    setPrint: setArtboardPrintMode,
    setPaper: setArtboardPaper,
    resize: resizeArtboard,
    setGuides: setArtboardGuides,
    setRadius: setArtboardRadius,
    reorder: reorderArtboards,
    reorderRef: reorderArtboardsRef,
  } = useArtboardManifestEdits({
    manifest: canvasDocumentState,
    current: documentStateRef,
    saved: previousDocumentStateRef,
    record: recordManifestHistoryRef,
    setPreview: setCanvasDocumentState,
    persist: persistCanvasState,
  });
  const manifestHistory = useCanvasManifestHistory({
    doc,
    manifest: canvasDocumentState,
    latestManifest: documentStateRef,
    savedManifest: previousDocumentStateRef,
    page: activePageIdRef,
    frames: artboardEntriesRef,
    hostGesturing: hostGesturingRef,
    textEdit: commitOpenTextEditRef,
    pendingRecords: finishBoundOperationRef,
    boundRecordMergers: boundRecordMergersRef,
    switchPage: resolvePageArtboard,
    persist: persistCanvasState,
    showToast,
    say: showDragToast,
    clearInlineRedo: () => inlineHistoryRef.current?.clearRedo(),
    clearKeptRedo: () => sessionHistoryRef.current?.keeper.clearRedo(),
    inlineHistory: () => inlineHistoryRef.current,
    whenReady: runWhenConditionReady,
  });
  const {
    record: recordManifestHistory,
    recordTweak: recordTweakHistory,
    reachable: reachableManifestStep,
    apply: applyManifestStep,
    revision: manifestHistoryRevision,
  } = manifestHistory;
  recordManifestHistoryRef.current = recordManifestHistory;
  let nudgeBoardsAction = (0, React.useCallback)(
      /* 微移记录器只读取 undoTip/localDepth/reachable/invalidateRedo/record；manifestHistory 是同一画布历史会话，已提供这五个方法。 */
      (...args: Parameters<typeof nudgeBoardsWithHistory> extends [unknown, ...infer Rest] ? Rest : never) => (nudgeBoardsWithHistory)({ history: manifestHistory as Parameters<typeof nudgeBoardsWithHistory>[0]["history"], get manifest() { return documentStateRef; }, get persistManifest() { return persistCanvasState; } }, ...args),
      [reachableManifestStep, recordManifestHistory, manifestHistory.invalidateRedo, persistCanvasState],
    );
  nudgeBoardsWithHistoryRef.current = nudgeBoardsAction;
  let flipAnnotationsAction = (0, React.useCallback)(
      (...args: [input: ReadonlySet<string>, options?: string, context?: unknown]) => flipAnnotationsWithHistory({ get finishBoundOperation() { return finishBoundOperationRef; }, get editing() { return editingRef; }, get recordHistory() { return recordManifestHistory; }, get manifest() { return documentStateRef; }, get persistManifest() { return persistCanvasState; } },
        // 类型收窄依据：轴参数在调用路径上只取水平或垂直两种值。
        ...(args as [ReadonlySet<string>, "horizontal" | "vertical", context?: unknown])),
      [recordManifestHistory, persistCanvasState],
    ),
    flipSelectedAnnotations = (0, React.useCallback)(
      (input: ReadonlySet<string>, options?: string): boolean => {
        let refusalMessage = flipInProgressRef.current
          ? flipStillInProgressMessage()
          : runFlipSelectedObjects();
        if (refusalMessage !== undefined) {
          showDragToastRef.current?.(refusalMessage + ".");
          return false;
        }
        if (
          !sessionAllowsMutation({
            gesturing: hostGesturingRef.current,
            setMoveCommits: selectionCommandEpochRef.current,
          })
        )
          return false;
        let { flipped: flipped, refused: refused } = flipAnnotationsAction(
          input,
          /* 翻转入口只接受 "horizontal"/"vertical" 两个轴，flipSelectedAnnotations 的 options 正来自该入口。 */
          options as "horizontal" | "vertical",
        );
        refused !== undefined &&
          showDragToastRef.current?.(
            partialFlipMessage(
              refused,
              flipped,
              GeometryFlipAnnotationsWytKytYtConfig(),
            ),
          );
        flipped &&
          announce(
            flipDirectionAnnouncement(options),
          );
        return flipped;
      },
      [flipAnnotationsAction, runFlipSelectedObjects],
    );
  flipSelectedAnnotationsRef.current = flipSelectedAnnotations;
  flipAnnotationsWithHistoryRef.current = flipAnnotationsAction;
  let updateAnnotationBoxAction = (0, React.useCallback)(
      (...args: Parameters<typeof setAnnotationBox> extends [unknown, ...infer Rest] ? Rest : never) => setAnnotationBox({ get recordHistory() { return recordManifestHistoryRef; }, get setManifestState() { return setCanvasDocumentState; }, get previousManifest() { return previousDocumentStateRef; }, get manifest() { return documentStateRef; }, get persistManifest() { return persistCanvasState; } }, ...args),
      [persistCanvasState],
    ),
    updateAnnotationCssAction = (0, React.useCallback)(
      /* 批注 CSS 历史只调用 undoTip/reachable/invalidateRedo/removeUndoTip；manifestHistory 提供同名方法，步骤字段也一致。 */
      (...args: Parameters<typeof setAnnotationCss> extends [unknown, ...infer Rest] ? Rest : never) => (setAnnotationCss)({ get showDragToast() { return showDragToast; }, get recordHistory() { return recordManifestHistoryRef; }, history: manifestHistory as Parameters<typeof setAnnotationCss>[0]["history"], get setManifestState() { return setCanvasDocumentState; }, get previousManifest() { return previousDocumentStateRef; }, get manifest() { return documentStateRef; }, get persistManifest() { return persistCanvasState; } }, ...args),
      [persistCanvasState, showDragToast, reachableManifestStep, manifestHistory.invalidateRedo],
    ),
    setAnnotationArrowHeadsAction = (0, React.useCallback)(
      (input: string, options?: string, context?: string) => {
        let annotations = documentStateRef.current.annotations ?? [],
          annotation = annotations.find(
            (candidate: { id: string }) => candidate.id === input,
          );
        if (
          !annotation ||
          (annotation.kind !== "line" && annotation.kind !== "arrow")
        )
          return;
        let previousArrowHeads = annotationArrowHeads(annotation);
        /* 箭头头部入口的 options 只会是 "start" 或 "end"，previousArrowHeads 正是以这两个键记录头部。 */
        if (previousArrowHeads[options! as keyof typeof previousArrowHeads] === context) return;
        let state = {
          ...previousArrowHeads,
          /* 同一个键来自调用方传入的头部位置，写入时仍用 start/end 两个键。 */
          [options! as keyof typeof previousArrowHeads]: context,
        };
        recordManifestHistoryRef.current(
          {
            kind: "ann-heads",
            id: input,
            from: previousArrowHeads,
            to: state,
          },
          new Set(),
        );
        persistCanvasState({
          ...documentStateRef.current,
          annotations: annotations.map(
            (candidate: CanvasAnnotation) =>
              candidate.id === input
                ? updateAnnotationArrowHeads(annotation, state)
                : candidate,
          ),
        });
      },
      [persistCanvasState],
    ),
    updateAnnotationTextStyleAction = (0, React.useCallback)(
      (...args: Parameters<typeof setAnnotationTextStyle> extends [unknown, ...infer Rest] ? Rest : never) => setAnnotationTextStyle({ get recordHistory() { return recordManifestHistoryRef; }, get setManifestState() { return setCanvasDocumentState; }, get previousManifest() { return previousDocumentStateRef; }, get manifest() { return documentStateRef; }, get persistManifest() { return persistCanvasState; } }, ...args),
      [persistCanvasState],
    ),
    setAnnotationTextAction = (0, React.useCallback)(
      (annotationId: string, text: string) => setAnnotationText({ get recordHistory() { return recordManifestHistoryRef; }, get manifest() { return documentStateRef; }, get persistManifest() { return persistCanvasState; } }, annotationId, text),
      [persistCanvasState],
    ),
    setAnnotationSpecAction = (0, React.useCallback)(
      (annotationId: string, spec: unknown) => setAnnotationSpec({ get recordHistory() { return recordManifestHistoryRef; }, get manifest() { return documentStateRef; }, get persistManifest() { return persistCanvasState; } }, annotationId, spec),
      [persistCanvasState],
    ),
    replaceAnnotationPictureAction = (0, React.useCallback)(
      (...args: Parameters<typeof replaceAnnotationPicture> extends [unknown, ...infer Rest] ? Rest : never) => replaceAnnotationPicture({ get showDragToast() { return showDragToast; }, get recordHistory() { return recordManifestHistoryRef; }, get manifest() { return documentStateRef; }, get persistManifest() { return persistCanvasState; } }, ...args),
      [persistCanvasState, showDragToast],
    ),
    annotationMediaOperationsRef = (0, React.useRef)(new Map()),
    replaceAnnotationMediaAction = (0, React.useCallback)(
      (...args: Parameters<typeof replaceAnnotationMedia> extends [unknown, ...infer Rest] ? Rest : never) => replaceAnnotationMedia({ get showDragToast() { return showDragToast; }, get recordHistory() { return recordManifestHistoryRef; }, get mediaOperations() { return annotationMediaOperationsRef; }, get manifest() { return documentStateRef; }, get persistManifest() { return persistCanvasState; } }, ...args),
      [persistCanvasState, showDragToast],
    );
  discardBoundHistoryRef.current = manifestHistory.discardBound;
  prepareHistoryRef.current = (input: string) => {
    let history = inlineHistoryRef.current;
    if (!history) return;
    history.settle();
    let staleBound = history.staleBound(input);
    staleBound != null && discardBoundHistoryRef.current(staleBound);
  };
  const manifestHistoryRef = React.useRef({
    reachable: reachableManifestStep,
    apply: applyManifestStep,
  });
  manifestHistoryRef.current = {
    reachable: reachableManifestStep,
    apply: applyManifestStep,
  };
  reachableManifestStepRef.current = reachableManifestStep;
  (0, React.useEffect)(() => {
    let handleManifestHistoryKey = (event: KeyboardEvent) => {
      if (
        event.defaultPrevented ||
        !(
          event.key.toLowerCase() === "z" &&
          (event.metaKey || event.ctrlKey)
        ) ||
        event.repeat ||
        !editingRef.current ||
        filesOpenRef.current ||
        isCanvasTypingTarget(event.target) ||
        selectionCommandEpochRef.current > 0
      )
        return;
      if (inlineHistoryRef.current?.busy()) {
        event.preventDefault();
        event.stopPropagation();
        return;
      }
      let direction: HistoryDirection = event.shiftKey ? "redo" : "undo";
      reachableManifestStep(direction) &&
        (event.preventDefault(), event.stopPropagation(), applyManifestStep(direction));
    };
    (document).addEventListener("keydown", handleManifestHistoryKey, true);
    return () =>
      (document).removeEventListener("keydown", handleManifestHistoryKey, true);
  }, [reachableManifestStep, applyManifestStep]);
  const {
    sessionHistory: sessionHistoryRef,
    keeper: keptEditHistory,
    bridge: inlineHistoryRef,
    setPanelUndoTarget,
  } = useCanvasSessionHistory({
    doc,
    editing,
    resetTick: toolResetTick,
    frames: artboardEntriesRef,
    savedManifest: previousDocumentStateRef,
    activePage: activePageIdRef,
    mayShowPage: () => !hostGesturingRef.current && !manifestHistory.isApplying() && !filesOpenRef.current,
    afterExitGuard: afterLeavingEdit,
    switchPage: resolvePageArtboard,
    artboardTitle: getArtboardTitle,
    componentName: componentNameForFile,
    showToast,
    say: (message) => showDragToastRef.current?.(message),
    refreshHistory: (file) => discardBoundHistoryRef.current(file),
    applyBoundStep(historyKey, direction) {
      runWhenConditionReady(
        () => !manifestHistory.isApplying(),
        () => {
          if (reachableManifestStepRef.current?.(direction)?.bound === historyKey) manifestHistoryRef.current.apply(direction, true);
        },
      );
    },
  });
  const { handleHistoryPush, handleHistoryRevoke, handleHistoryApply, handleHistoryDrop } = useCanvasHistoryTransactions({
    manifestHistory,
    inlineHistory: inlineHistoryRef,
    textEdit: commitOpenTextEditRef,
    focusedFile: focusedFileRef,
    flushPending: sessionFlushPendingRef,
    recordArtboardActivity,
    markSelectionFile,
    setSelectionChangeTick,
  });
  (0, React.useEffect)(() => {
    let handleCanvasHistoryKey = (event: KeyboardEvent) => {
      if (
        event.defaultPrevented ||
        !(
          event.key.toLowerCase() === "z" &&
          (event.metaKey || event.ctrlKey)
        ) ||
        !editingRef.current ||
        filesOpenRef.current ||
        isCanvasTypingTarget(event.target)
      )
        return;
      let history = inlineHistoryRef.current;
      if (!history) return;
      if (history.busy() || selectionCommandEpochRef.current > 0) {
        event.preventDefault();
        event.stopPropagation();
        return;
      }
      let direction: HistoryDirection = event.shiftKey ? "redo" : "undo";
      prepareHistoryRef.current(direction);
      if (manifestHistoryRef.current.reachable(direction)) return;
      if (direction === "undo" ? !history.canUndo() : !history.canRedo()) {
        announce(
          AccessibilityAnnouncementsUndoRedoConfig[direction],
        );
        return;
      }
      event.preventDefault();
      event.stopPropagation();
      (direction === "undo" ? history.undo() : history.redo()) ===
        "skipped-all" &&
        showDragToast(
          uiMessage("canvas.designCanvas.nothingLeftTo") +
            direction +
            " \u2014 that artboard's history changed.",
        );
    };
    (document).addEventListener("keydown", handleCanvasHistoryKey, true);
    return () =>
      (document).removeEventListener("keydown", handleCanvasHistoryKey, true);
  }, [showDragToast]);
  let canvasUndoRef = (0, React.useRef)<{
    exec(): never;
    seed(): never;
    undo(): void;
    redo(): void;
    canUndo(): boolean;
    canRedo(): boolean;
    redoDepth(): number;
    clear(): void;
    subscribe(input: () => void): () => void;
  } | null>(null),
    runCanvasHistoryAction = (input: string, options: () => void) => {
      stepInlineHistory({
        blocked: () =>
          (inlineHistoryRef.current?.busy() ?? false) || selectionCommandEpochRef.current > 0,
        stillOk: () => editingRef.current && !filesOpenRef.current,
        liveUndoDepth: readLiveUndoDepth,
        canvasStep: (direction: string) =>
          /* stepInlineHistory 只在撤销/重做时调用 canvasStep，direction 只会是 "undo" 或 "redo"。 */
          manifestHistoryRef.current.reachable(direction as HistoryDirection),
        textEdit: commitOpenTextEditRef.current,
        pending: sessionFlushPendingRef,
        dir: input,
        step: options,
      });
    };
  canvasUndoRef.current ??= {
    exec() {
      throw new Error(
        "mega-editor history is snapshot-based \u2014 record via the edit paths, not UndoStack.exec",
      );
    },
    seed() {
      throw new Error(
        "mega-editor history is snapshot-based \u2014 record via the edit paths, not UndoStack.seed",
      );
    },
    undo: () =>
      runCanvasHistoryAction("undo", () => {
        prepareHistoryRef.current("undo");
        if (manifestHistoryRef.current.reachable("undo")) {
          manifestHistoryRef.current.apply("undo");
          return;
        }
        let result = inlineHistoryRef.current?.undo();
        result === "skipped-all"
          ? showDragToastRef.current?.(
              uiMessage("canvas.designCanvas.nothingLeftToUndoThat"),
            )
          : result === "empty" &&
            announce(
              AccessibilityAnnouncementsUndoRedoConfig.undo,
            );
      }),
    redo: () =>
      runCanvasHistoryAction("redo", () => {
        prepareHistoryRef.current("redo");
        if (manifestHistoryRef.current.reachable("redo")) {
          manifestHistoryRef.current.apply("redo");
          return;
        }
        let result = inlineHistoryRef.current?.redo();
        result === "skipped-all"
          ? showDragToastRef.current?.(
              uiMessage("canvas.designCanvas.nothingLeftToRedoThat"),
            )
          : result === "empty" &&
            announce(
              AccessibilityAnnouncementsUndoRedoConfig.redo,
            );
      }),
    canUndo: () =>
      manifestHistoryRef.current.reachable("undo") != null ||
      (inlineHistoryRef.current?.canUndo() ?? false),
    canRedo: () =>
      manifestHistoryRef.current.reachable("redo") != null ||
      (inlineHistoryRef.current?.canRedo() ?? false),
    redoDepth: () =>
      manifestHistoryRef.current.reachable("redo") != null ||
      (inlineHistoryRef.current?.canRedo() ?? false)
        ? 1
        : 0,
    clear() {},
    subscribe: (input: () => void) =>
      inlineHistoryRef.current?.subscribe(input) ?? (() => {}),
  };
  let showDragToastRef = (0, React.useRef)(showDragToast);
  showDragToastRef.current = showDragToast;
  let deleteCanvasBoards = (0, React.useCallback)(
      (...args: Parameters<typeof deleteBoardsAndNotes> extends [unknown, ...infer Rest] ? Rest : never) => deleteBoardsAndNotes({ get doc() { return doc; }, get setSelection() { return setSelection; }, get showToast() { return showToast; }, get finishBoundOperation() { return finishBoundOperationRef; }, get artboardEntries() { return artboardEntriesRef; }, get resolvePageArtboard() { return resolvePageArtboard; }, get recordHistory() { return recordManifestHistory; }, get manifest() { return documentStateRef; }, get activePage() { return activePageIdRef; }, get persistManifest() { return persistCanvasState; } }, ...args),
      [canvasDocumentState, persistCanvasState, recordManifestHistory, doc, showToast, showDragToast, resolvePageArtboard],
    ),
    deleteCanvasBoardsRef = (0, React.useRef)(deleteCanvasBoards);
  deleteCanvasBoardsRef.current = deleteCanvasBoards;
  let duplicateArtboardFilesRef = (0, React.useRef)(duplicateArtboardFilesAction);
  duplicateArtboardFilesRef.current = duplicateArtboardFilesAction;
  let savePageSelectionRef = (0, React.useRef)(savePageSelection);
  savePageSelectionRef.current = savePageSelection;
  let hostedCanvasApi = (0, React.useMemo)(() => buildHostedEditorCanvasApi({
        document: { get doc() { return doc; }, get supportsLoadState() { return supportsLoadState; }, get manifest() { return documentStateRef; }, get activePage() { return activePageIdRef; }, get persistManifest() { return persistCanvasState; }, get savePageSelection() { return savePageSelectionRef; } },
        session: { get pendingCommands() { return selectionCommandEpochRef; }, get holdCommand() { return runSelectionCommand; }, get dropInProgress() { return dropInProgressRef; } },
        /* 托管入口只传副本、便签和上下文三个参数；duplicateArtboardFiles 的前三个参数正好是这三者。 */
        artboards: { get focus() { return focusCanvasArtboardRef; }, get revealBounds() { return duplicateArtboards; }, get deleteBoards() { return deleteCanvasBoardsRef; }, get duplicateFiles() { return duplicateArtboardFilesRef as Parameters<typeof buildHostedEditorCanvasApi>[0]["artboards"]["duplicateFiles"]; } },
        /* 托管入口只调用 group/busy；运行时 bridge 由 createInlineHistoryBridge 创建，除声明的方法外也实现了 group。 */
        history: { get recordManifest() { return recordManifestHistoryRef; }, get inlineHistory() { return inlineHistoryRef as Parameters<typeof buildHostedEditorCanvasApi>[0]["history"]["inlineHistory"]; }, get canvasUndo() { return canvasUndoRef; }, get mark() { return manifestHistory.mark; }, get depth() { return manifestHistory.depth; } },
      }), [doc, persistCanvasState, supportsLoadState, runSelectionCommand]);
  let lastRepeatRefusedAtRef = (0, React.useRef)(0),
    handleRepeatRefused = (0, React.useCallback)(
      (input: string, options?: number, context?: string) => {
        if (input !== focusedFileRef.current) return;
        let now = Date.now();
        now - lastRepeatRefusedAtRef.current < 1500 ||
          ((lastRepeatRefusedAtRef.current = now),
          showDragToast(
            context === "self"
              /* self 上下文传入的是元素重复次数（number）；省略只出现在不读取它的布局分支。 */
              ? options! < 2
                ? uiMessage("canvas.designCanvas.thatElementIsARepeating")
                : uiMessage("canvas.designCanvas.thatElementRepeats") +
                  String(options) +
                  " \u2014 its copies are one shared design, so it can\u2019t be dragged out on its own."
              : uiMessage("canvas.designCanvas.thatLayoutHasRepeatingRows"),
          ));
      },
      [showDragToast],
    ),
    deleteCanvasObjects = (0, React.useCallback)(
      (input: { files: ReadonlySet<string>; notes: ReadonlySet<string> }, options?: unknown) => {
        abandonSelectionGesture();
        if (
          input.files.size > 0 &&
          deleteCanvasBoards(input.files, input.notes, options)
        )
          return true;
        if (input.notes.size === 0) return false;
        if (input.notes.size === 1)
          return deleteAnnotation([...input.notes][0], options);
        let annotations = documentStateRef.current.annotations ?? [],
          removedAnnotations = annotations.flatMap(
            (annotation: CanvasAnnotation, index: number) =>
              input.notes.has(annotation.id)
                ? [
                    {
                      spec: annotation,
                      index: index,
                    },
                  ]
                : [],
          );
        return removedAnnotations.length === 0
          ? false
          : (recordManifestHistory(
              {
                kind: "delete",
                entries: [],
                anns: removedAnnotations,
              },
              new Set(),
              undefined,
              options,
            ),
            persistCanvasState({
              ...documentStateRef.current,
              annotations: annotations.filter(
                (annotation: CanvasAnnotation) => !input.notes.has(annotation.id),
              ),
            }),
            announce(
              objectsDeletedAnnouncement(removedAnnotations.length),
            ),
            true);
      },
      [deleteCanvasBoards, deleteAnnotation, persistCanvasState, recordManifestHistory, abandonSelectionGesture],
    ),
    deleteCanvasObjectsRef = (0, React.useRef)(deleteCanvasObjects);
  deleteCanvasObjectsRef.current = deleteCanvasObjects;
  let copyCanvasBoards = (0, React.useCallback)(
      (...args: Parameters<typeof copyBoardsToClipboard> extends [unknown, ...infer Rest] ? Rest : never) => copyBoardsToClipboard({ get doc() { return doc; }, get artboardEntries() { return artboardEntriesRef; }, get manifest() { return canvasDocumentState; } }, ...args),
      [canvasDocumentState, doc],
    ),
    pendingPastedFilesRef = (0, React.useRef)(new Set<string>()),
    pasteCanvasBoards = (0, React.useCallback)(
      (...args: Parameters<typeof pasteBoardsFromClipboard> extends [unknown, ...infer Rest] ? Rest : never) => (pasteBoardsFromClipboard)({
        document: {
          get doc() { return doc; }, get supportsLoadState() { return supportsLoadState; },
          get manifest() { return documentStateRef; }, get activePage() { return activePageIdRef; },
          get pendingFiles() { return pendingPastedFilesRef; }, get persistManifest() { return persistCanvasState; },
          get pageSelection() { return savePageSelection; }, get createNotes() { return createPastedNotes; },
          get recordHistory() { return recordManifestHistory; },
        },
        placement: {
          get camera() { return cameraController; }, get hostGesturing() { return hostGesturingRef; },
          get placeActive() { return placeActiveRef; }, get fullscreenActive() { return fullscreenActiveRef; },
          get fitPastedBounds() { return duplicateArtboards; }, get creationBoxes() { return creationBoxesRef; },
        },
        selection: { get setSelection() { return setSelection; }, get clearFramePick() { return handleFramePick; } },
        get showToast() { return showToast; },
      }, ...args),
      [doc, persistCanvasState, recordManifestHistory, showToast, handleFramePick, cameraController],
    ),
    copyCanvasBoardsRef = (0, React.useRef)(copyCanvasBoards);
  copyCanvasBoardsRef.current = copyCanvasBoards;
  let pasteCanvasBoardsRef = (0, React.useRef)(pasteCanvasBoards);
  pasteCanvasBoardsRef.current = pasteCanvasBoards;
  let buildClipboardPayload = (0, React.useCallback)(
      (...args: Parameters<typeof buildSystemClipboardPayload> extends [unknown, ...infer Rest] ? Rest : never) => buildSystemClipboardPayload({ get doc() { return doc; }, get artboardEntries() { return artboardEntriesRef; }, get showDragToast() { return showDragToast; }, get manifest() { return documentStateRef; } }, ...args),
      [doc, showDragToast],
    ),
    buildClipboardPayloadRef = (0, React.useRef)(buildClipboardPayload);
  buildClipboardPayloadRef.current = buildClipboardPayload;
  (0, React.useEffect)(() => {
    if (!canvasElementSelectionCount(selection)) return;
    let artboards = selection.artboards,
      notes = selection.notes,
      preloadClipboardAssets = () => {
        let manifestArtboards = documentStateRef.current.artboards,
          annotationImages = annotationImageReferences(
            (documentStateRef.current.annotations ?? []).filter(
              (input: { id: string }) => notes.has(input.id),
            ),
          );
        for (let assetUrl of [
          ...(artboards.size > 0
            ? clipboardBlobAssets(
                manifestArtboards.filter(
                  (input: { file: string }) => artboards.has(input.file),
                ),
                manifestArtboards,
                doc.content().files,
                getExternalFileReferences(),
              )
            : []),
          ...annotationImages,
        ])
          getCachedBlobObjectUrl(assetUrl) === undefined &&
            fetchBlobAsset(assetUrl).catch(() => {});
      };
    if (artboards.size === 0 && notes.size === 1) return preloadClipboardAssets();
    let timer = setTimeout(preloadClipboardAssets, 150);
    return () => clearTimeout(timer);
  }, [selection, doc]);
  const pasteExternalClipboard = (0, React.useCallback)(
    (payload: unknown, anchor?: PastePoint | null) => externalPaste.paste({
      document: {
        store: doc,
        supportsLoadState,
        readManifest: () => documentStateRef.current,
        pageMetadata: savePageSelection,
        createNotes: createPastedNotes,
        /* 外部粘贴与内部复制使用同一批剪贴板条目；pasteCanvasBoards 的前两个参数就是这些画板与便签记录。 */
        pasteNotes: (boards, notes, point) => pasteCanvasBoardsRef.current(boards as Parameters<typeof pasteCanvasBoardsRef.current>[0], notes as Parameters<typeof pasteCanvasBoardsRef.current>[1], point),
        persist: persistCanvasState,
        recordHistory: recordManifestHistory,
      },
      view: {
        pageId: () => activePageIdRef.current,
        isEditing: () => editingRef.current,
        getClipboardAnchor: clipboardAdapterRef,
        camera: cameraController,
        isFullscreen: () => fullscreenActiveRef.current,
        isHostGesturing: () => hostGesturingRef.current,
        setSelection,
        clearFramePick: handleFramePick,
        reveal: (bounds) => duplicateArtboards.current(bounds),
        notePlacement() { placeActiveRef.current = true; },
      },
      feedback: { toast: showToast, announce: showDragToast, announceSuccess: clearDragToast },
    }, payload, anchor),
    [
      externalPaste,
      doc,
      supportsLoadState,
      persistCanvasState,
      recordManifestHistory,
      showToast,
      showDragToast,
      clearDragToast,
      handleFramePick,
      cameraController,
    ],
  );
  const pasteExternalClipboardRef = (0, React.useRef)(pasteExternalClipboard);
  pasteExternalClipboardRef.current = pasteExternalClipboard;
  let pasteHtmlAtPoint = (0, React.useCallback)(
      (...args: Parameters<typeof pasteHtmlIntoArtboard> extends [unknown, ...infer Rest] ? Rest : never) => pasteHtmlIntoArtboard({ get abandonSelectionGesture() { return abandonSelectionGesture; }, get applySelection() { return applyCanvasSelection; }, get artboardEntries() { return artboardEntriesRef; }, get showDragToast() { return showDragToast; }, get clearDragToast() { return clearDragToast; }, get componentName() { return componentNameForFile; }, get editing() { return editingRef; }, get pasteHtmlContent() { return pasteHtmlContent; }, get pageContents() { return activePageContentsRef; } }, ...args),
      [pasteHtmlContent, showDragToast, clearDragToast, applyCanvasSelection, abandonSelectionGesture],
    ),
    pasteHtmlAtPointRef = (0, React.useRef)(pasteHtmlAtPoint);
  pasteHtmlAtPointRef.current = pasteHtmlAtPoint;
  let handleImageDropRef = (0, React.useRef)(handleImageDrop);
  handleImageDropRef.current = handleImageDrop;
  let pendingClipboardCopyRef = (0, React.useRef)(null),
    buildClipboardText = (0, React.useCallback)(
      (input: ReadonlySet<string>, options: ReadonlySet<string>) => {
        let artboardLabels = activePageContentsRef.current.artboards
            .filter((artboard: Artboard) => input.has(artboard.file))
            .map(
              (artboard: Artboard) =>
                artboard.title || artboard.file.replace(/\.dc\.html$/, ""),
            ),
          annotationLabels = (activePageContentsRef.current.annotations ?? [])
            .filter((annotation: CanvasAnnotation) => options.has(annotation.id))
            .map(
              (annotation: CanvasAnnotation) =>
                isShapeAnnotation(annotation)
                  ? ""
                  : (annotation as CanvasAnnotation & { text: string }).text.trim(),
            );
        return {
          stamp:
            Math.random().toString(36).slice(2, 10) + Date.now().toString(36),
          rendition:
            [...artboardLabels, ...annotationLabels].filter(
              (label) => label !== "",
            ).join(`
`) || (input.size > 0 ? "artboard" : ""),
        };
      },
      [],
    ),
    clipboardPasteTimerRef = (0, React.useRef)(undefined),
    lastPasteKeyTimeRef = (0, React.useRef)(-1 / 0);
  (0, React.useEffect)(() => subscribeClipboardEvents({ get doc() { return doc; }, get focusedFile() { return focusedFileRef; }, get selection() { return selectionRef; }, get camera() { return cameraController; }, get clipboardAdapter() { return clipboardAdapterRef; }, elementPasteTarget, get copySelection() { return copySelection; }, get pasteSelection() { return pasteSelection; }, get clipboardSubscription() { return clipboardSubscription; }, get measureViewport() { return canvasViewport; }, get copySelectionRef() { return copySelectionRef; }, get pasteSelectionRef() { return pasteSelectionRef; }, get editing() { return editingRef; }, get showDragToast() { return showDragToastRef; }, get copyBoards() { return copyCanvasBoardsRef; }, get pasteBoards() { return pasteCanvasBoardsRef; }, get buildClipboardPayload() { return buildClipboardPayloadRef; }, get pasteExternal() { return pasteExternalClipboardRef; }, get pasteHtml() { return pasteHtmlAtPointRef; }, get handleImageDrop() { return handleImageDropRef; }, get pendingCopy() { return pendingClipboardCopyRef; }, get buildClipboardText() { return buildClipboardText; }, get pasteTimer() { return clipboardPasteTimerRef; }, get lastPasteKeyTime() { return lastPasteKeyTimeRef; }, get pendingSelectionOperations() { return pendingSelectionOperationsRef; }, get abandonSelectionGesture() { return abandonSelectionGestureRef; } }), [
    clipboardAdapterRef,
    copySelection,
    pasteSelection,
    doc,
    buildClipboardText,
    clipboardSubscription,
    canvasViewport,
    cameraController,
  ]);
  const {
    downloadsWithheld,
    mountedExportFiles,
    printableArtboards,
    picker,
    picking,
    selectExportTargets,
    fitArtboardsToContent,
    canFitArtboard,
    exportArtboardPng,
    copyArtboardPng,
    copyArtboardSvg,
    exportArtboardHtmlZip,
    exportArtboardPdf,
    exportPagePdf,
    renderExportTarget,
  } = useCanvasExportCommands({
    assets,
    doc,
    filePath,
    canvasDocumentState,
    artboardEntriesRef,
    documentStateRef,
    activePageIdRef,
    activePageId,
    pagesRef: canvasPagesRef,
    activePageContents: activePageContents,
    activePageContentsRef: activePageContentsRef,
    fullExportEnabled: clipboardFeatureEnabled,
    captureRules: exportRules,
    phoneCanvas,
    embedded: false,
    editable,
    editableRef,
    commenting,
    fullscreenActiveRef,
    fullscreenFileRef,
    fullscreenView,
    fullscreenViewRef,
    setFullscreenView,
    playingFile,
    playingFileRef,
    setPlayingFile,
    setPhoneViewRef: phoneViewRef,
    navigateAfterEdits: afterLeavingEdit,
    resetCanvasViewRef: resetCanvasViewRef,
    exportPickingRef: exportPickingRef,
    exportChromeHeightRef: exportChromeHeightRef,
    restoreCameraRef: restoreCameraRef,
    setCanvasTool: setCanvasTool,
    canvasToolRef: canvasToolRef,
    bumpToolReset: setCanvasToolResetTick,
    updateArtboardSettings: resizeArtboard,
    findHomeFocusElement: findHomeFocusElement,
    focusedFileRef,
    canvasContainerRef,
    selectionRef,
    landingFileRef,
    cameraController,
    handleFramePick,
    setSelectedFile,
    setBoardSelection,
    getArtboardTitle,
    showToast,
    hideToast,
    artboardFrameReadyTimeoutMs,
    canvasExportSettleTimeoutMs,
    emptyCanvasNoteSet,
  });
  const deviceExportBusy: { current: boolean } = React.useRef(false);
  async function exportFullscreenCapture(file: string, format: DeviceExportFormat, includeDevice: boolean) {
    if (deviceExportBusy.current) return;
    deviceExportBusy.current = true;
    try {
      const frame: HTMLIFrameElement | null = artboardEntriesRef.current.get(file)?.previewFrameRef.current ?? null;
      if (includeDevice && deviceChrome) {
        const overlay = frame?.closest("[data-mega-artboard]")?.querySelector("svg[data-preset]");
        if (!frame || !(overlay instanceof SVGSVGElement)) throw new Error("Device preview unavailable");
        await exportWithDeviceChrome({ frame, overlay, file, title: getArtboardTitle(file), layout: deviceChrome, format });
      } else {
        const run = () => format.kind === "png" ? exportArtboardPng(file, format.scale) : exportArtboardPdf(file);
        if (deviceChrome?.preset.kind === "mobile") await withoutDeviceSafeArea(frame, run);
        else await run();
      }
    } catch {
      showToast(uiMessage("canvas.deviceChrome.exportError"), "error");
    } finally {
      deviceExportBusy.current = false;
    }
  }
  const { showTweaks, toggleTweaks, tweaksOpenFile, showArtboardSettings } = useInspectorEntryPoints({
    editing,
    open: inspectorOpen,
    selectedFile,
    setOpen: setInspectorOpen,
    abandonSelectionGesture,
    leaveFullscreen: () => { if (fullscreenActiveRef.current) restoreCameraRef.current(); },
    beginEditing: () => setMode("edit"),
    clearFramePick: handleFramePick,
    setSelection,
    focusArtboard: focusCanvasArtboard,
    commentsTabSelected,
    setCommentsTabSelected,
    requestProperties: () => setPresentPropsTick((tick: number) => tick + 1),
  });
  const artboardSettings = useCanvasArtboardSettings({
    selection: { artboards: selectedFileIds, annotations: selectedNoteIds },
    manifest: canvasDocumentState,
    currentManifest: documentStateRef,
    frames: artboardEntriesRef,
    activeEditorFile: focusedFileRef,
    exportRules: exportRules,
    selectionRevision: selectionChangeTick,
    modelRevision: modelChangeTick,
    historyRevision: historyDirty,
    setPrint: setArtboardPrintMode,
    setPaper: setArtboardPaper,
    setSize: resizeArtboard,
    setGuides: setArtboardGuides,
    setRadius: setArtboardRadius,
    canFit: canFitArtboard,
    fitHeight: fitArtboardsToContent,
  });
  let annotationSettings = (0, React.useMemo)((...args: Parameters<typeof deriveAnnotationSettings> extends [unknown, ...infer Rest] ? Rest : never) => (deriveAnnotationSettings)({ get selectedFiles() { return selectedFileIds; }, get selectedNotes() { return selectedNoteIds; }, get setBox() { return updateAnnotationBoxAction; }, get setCss() { return updateAnnotationCssAction; }, get setArrowHeads() { return setAnnotationArrowHeadsAction; }, get setTextStyle() { return updateAnnotationTextStyleAction; }, get replacePicture() { return replaceAnnotationPictureAction; }, get setSpec() { return setAnnotationSpecAction; }, get manifestState() { return canvasDocumentState; } }, ...args), [
      setAnnotationSpecAction,
      selectedNoteIds,
      selectedFileIds,
      canvasDocumentState,
      updateAnnotationBoxAction,
      updateAnnotationCssAction,
      setAnnotationArrowHeadsAction,
      updateAnnotationTextStyleAction,
      replaceAnnotationPictureAction,
    ]);
  const {
    openFiles: openLayerFiles,
    setOpenFiles: setOpenLayerFiles,
    expandedLayers,
    setExpandedLayers,
    trees: layerTrees,
    treesRef: layerTreesRef,
    sidebarScroll: layerSidebarScroll,
    cursor: layerKeyboardCursor,
  } = useCanvasLayerIndex({
    files: canvasDocumentState.artboards,
    pageFiles: activePageContents.artboards,
    selectedFile,
    doc,
    frames: artboardEntriesRef,
    manifest: documentStateRef,
    pendingSelectionFiles: pendingSelectionFilesRef,
    sessionHistory: sessionHistoryRef,
    setEmptyPieces,
    historyDirty,
    modelRevision: modelChangeTick,
  });
  let fitArtboardsInViewport = (0, React.useCallback)(
    (input: { x: number; y: number; w: number; h: number }) =>
      cameraController.glide(
        (camera: Camera) =>
          isArtboardInViewport(camera, input, canvasViewport()),
      ),
    [cameraController, canvasViewport],
  );
  duplicateArtboards.current = fitArtboardsInViewport;
  let showArtboardInViewport = (0, React.useCallback)(
    (input: string) => {
      let artboard = activePageContentsRef.current.artboards.find(
        (candidate: { file: string }) => candidate.file === input,
      );
      if (artboard) {
        if (fullscreenActiveRef.current) {
          artboard.file !== fullscreenFileRef.current &&
            setFullscreenView(
              (previousView) =>
                previousView && {
                  file: artboard.file,
                  prev: previousView.prev,
                  fit: artboardIsNotExpandedFill(artboard),
                },
            );
          return;
        }
        fitArtboardsInViewport(artboard);
      }
    },
    [fitArtboardsInViewport],
  );
  openArtboardRef.current = showArtboardInViewport;
  useCanvasPlaceNavigation({
    selection,
    fullscreenViewFile: fullscreenView?.file ?? null,
    activePage: activePageId,
    allowPlaybackFragment: true,
    manifest: documentStateRef,
    activePageRef: activePageIdRef,
    fullscreenFile: fullscreenFileRef,
    editing: editingRef,
    readOnly: readOnlyRef,
    isTextEditing: textEditOpenRef,
    restoringPage: needsPageFitRef,
    placeActive: placeActiveRef,
    camera: cameraController,
    settle: afterLeavingEdit,
    resetSelectionGesture: abandonSelectionGesture,
    prepareFramePick: handleFramePick,
    setPendingFocus: setFilesOpen,
    setSelection,
    openPage: resolvePageArtboard,
    showArtboard: showArtboardInViewport,
    focusArtboard: focusCanvasArtboard,
    playArtboard: navigateToFile,
  });
  const { findBar, livePins } = useCanvasFind({
    doc,
    camera: cameraController,
    canvasRoot: canvasContainerRef,
    viewport: canvasViewport,
    frames: artboardEntriesRef,
    manifest: documentStateRef,
    activePage: activePageId,
    page: activePageIdRef,
    restoringPage: needsPageFitRef,
    openPage: resolvePageArtboard,
    playingFile: playingFileRef,
    inlinePlayback: playingFile,
    fullscreenActive: fullscreenActiveRef,
    fullscreenFile: fullscreenFileRef,
    fullscreenViewFile: fullscreenView?.file ?? null,
    expandArtboard: expandArtboardRef,
    showArtboard: openArtboardRef,
    phoneCanvas,
    isTextEditing: textEditOpenRef,
    settle: afterLeavingEdit,
    enabled: !filesOpen && !picking,
    focusedFile: focusedFileRef,
    isSteppingEnabled: editingSelectionVisibleRef,
    selection: selectionRef,
    phoneView: phoneViewRef,
    hostGesture: hostGesturingRef,
    activeDrag: frameDragRef,
    selectionGesture: selectionGestureRef,
    stopOf: findHomeFocusElement,
    lifecycle: artboardLifecycleRef,
    mountedExportFiles,
    canvasRevision: canvasRevision,
    selectionRevision: selectionChangeTick,
    modelRevision: modelChangeTick,
    handleFramePick,
  });
  let openArtboardByName = (0, React.useCallback)(
      (input: string) => {
        let manifest = documentStateRef.current,
          matchingArtboard = findArtboardByName(
            manifest.artboards,
            input,
            (artboard: Artboard) =>
              designPageId(artboard, manifest.pages) ===
              activePageIdRef.current,
          );
        if (matchingArtboard === null || matchingArtboard === "ambiguous") {
          let componentLabel = isEditableComponentName(
              componentNameForFile(input),
            )
              ? componentNameForFile(input)
              : uiMessage("canvas.designCanvas.thatComponent"),
            matchingPageNames = [
              ...new Set(
                manifest.artboards
                  .filter(
                    (artboard: Artboard) =>
                      componentNameForFile(artboard.file) === componentNameForFile(input),
                  )
                  .map(
                    (artboard: Artboard) =>
                      designPageId(artboard, manifest.pages),
                  ),
              ),
            ].map(
              (pageId) =>
                manifest.pages?.find(
                  (page: { id: string }) => page.id === pageId,
                )?.name ?? uiMessage("canvas.designCanvas.thisPage2"),
            );
          showToast(
            matchingArtboard
              ? uiMessage("canvas.designCanvas.thereSMoreThanOne", { component: String(componentLabel), pages: String(matchingPageNames.join(", ")) })
              : uiMessage("canvas.designCanvas.noArtboardForComponent", { component: String(componentLabel) }),
          );
          return;
        }
        fullscreenActiveRef.current && restoreCameraRef.current();
        abandonSelectionGesture();
        handleFramePick();
        let targetPageId = designPageId(
          matchingArtboard,
          manifest.pages,
        );
        targetPageId !== activePageIdRef.current
          ? resolvePageArtboard(targetPageId, matchingArtboard.file)
          : (focusCanvasArtboard(matchingArtboard.file), showArtboardInViewport(matchingArtboard.file));
        setSelection(
          selectionFromArtboards(new Set([matchingArtboard.file])),
        );
      },
      [
        resolvePageArtboard,
        focusCanvasArtboard,
        showArtboardInViewport,
        handleFramePick,
        showToast,
        abandonSelectionGesture,
      ],
    ),
    selectFrameBoard = (0, React.useCallback)(
      (input: string | null | undefined, options?: unknown) =>
        setBoardSelection(
          boardSelectionItems({
            /* 所有调用点都传入命中画板的 file；可空只是为了匹配外部 select 回调的声明。 */
            file: input!,
          }),
          options ? "toggle" : "replace",
        ),
      [setBoardSelection],
    );
  selectFrameBoardRef.current = selectFrameBoard;
  const selectionKey = canvasSelectionKey(selection);
  useVectorToolReset(canvasTool, selectionKey, setCanvasToolResetTick);
  nothingSelectedMessageRef.current = useCanvasSelectionAnnouncements({
    selectionKey,
    selection: selectionRef,
    layerTrees: layerTreesRef,
    manifest: documentStateRef,
    activePage: activePageId,
    firstPage: firstPageId,
    pageTitle: activePageTitle,
    pageMenuOpenedByKeyboard: pageMenu.openedByKeyboard,
    pageMenuTrigger: pageMenuTriggerRef,
    gestureAnnounced: selectionGestureActiveRef,
    selectionGesture: selectionGestureRef,
  });
  let selectArtboardElement = (0, React.useCallback)(
      (...args: Parameters<typeof selectElementInArtboard> extends [unknown, ...infer Rest] ? Rest : never) => selectElementInArtboard({
        selection: { get abandonGesture() { return abandonSelectionGesture; }, get epoch() { return selectionEpochRef; }, get current() { return selectionRef; }, get setSelection() { return setSelection; }, get gestureActive() { return selectionGestureActiveRef; }, get ignoreFrameClear() { return frameSelectionRef; }, get clearFramePick() { return handleFramePick; } },
        /* setActiveArtboard 的 setter 接受 string|null；这个入口用 null/undefined 表示无活动画板。 */
        artboards: { get focusedFile() { return focusedFileRef; }, get setActiveFile() { return setActiveArtboard as (file: string | null | undefined) => void; }, get entries() { return artboardEntriesRef; }, get componentName() { return componentNameForFile; }, get focus() { return focusCanvasArtboard as (file: string | null | undefined) => Promise<unknown>; } },
        document: { get manifest() { return documentStateRef; } },
      }, ...args),
      [handleFramePick, focusCanvasArtboard, abandonSelectionGesture],
    ),
    enterCanvasPiece = (0, React.useCallback)(
      (input: string, options: unknown, context: unknown) => {
        let entry = artboardEntriesRef.current.get(input);
        if (!entry) return;
        let selectionEpoch = abandonSelectionGesture();
        handleFramePick();
        setSelection(emptyCanvasSelection);
        let selectWholeArtboard = () => {
          selectionEpochRef.current === selectionEpoch &&
            focusCanvasArtboard(input).then(() => {
              selectionEpochRef.current === selectionEpoch && setActiveArtboard(input);
            });
        };
        if (!entry.isReady()) {
          selectWholeArtboard();
          return;
        }
        entry.pickAt(options, context).then((pickedElement: { tid: number; rect: { x: number; y: number; w: number; h: number }; [key: string]: unknown } | null) => {
          selectionEpochRef.current === selectionEpoch &&
            (pickedElement && "tid" in pickedElement
              ? selectArtboardElement(input, pickedElement.tid)
              : selectWholeArtboard());
        }, selectWholeArtboard);
      },
      [handleFramePick, focusCanvasArtboard, selectArtboardElement, abandonSelectionGesture],
    );
  let [outlineRenameRequest, setOutlineRenameRequest] = (0, React.useState)<string | null>(
      null,
    ),
    copyBoardsAndNotes = (0, React.useCallback)(
      (input: ReadonlySet<string>, options: ReadonlySet<string>) => {
        let files = doc.content().files;
        if (
          !(input.size === 0
            ? options.size > 0
            : [...input].some((file: string) => {
                let content = files[file];
                return (
                  typeof content == "string" &&
                  !isLoadingArtboardHtml(content)
                );
              }))
        )
          return;
        let clipboardText = buildClipboardText(input, options),
          copiedToSystem = copyClipboardObject(
            DesignArtboardsKey,
            {
              data: {
                stamp: clipboardText.stamp,
                ...buildClipboardPayloadRef.current(input, options),
              },
              text: clipboardText.rendition,
            },
          );
        copyCanvasBoardsRef.current(
          input,
          options,
          () => (copiedToSystem ? clipboardText : undefined),
        );
      },
      [doc, buildClipboardText],
    ),
    setCoverArtboard = (0, React.useCallback)(
      (input: string) => {
        let manifest = documentStateRef.current,
          artboard = manifest.artboards.find(
            (candidate: { file: string }) => candidate.file === input,
          );
        !artboard ||
          manifest.cover === input ||
          (recordManifestHistoryRef.current(
            {
              kind: "cover",
              from: validCoverArtboard(
                manifest.cover,
                manifest.artboards,
              ),
              to: input,
            },
            new Set(),
          ),
          persistCanvasState({
            ...manifest,
            cover: input,
          }),
          announce(
            "\u201C" +
              (artboard.title ?? input.replace(/\.dc\.html$/, "")) +
              "\u201D is now the thumbnail.",
          ));
      },
      [persistCanvasState],
    ),
    createPasteMenuItem = (0,
    React.useCallback)(() => {
      let copiedArtboards = getArtboardClipboard(),
        copiedNotes = getAnnotationClipboard(),
        clipboardAnchor = clipboardAdapterRef(),
        pasteAnchor = copiedArtboards
          ? pasteSelection(
              copiedArtboards,
              copiedNotes,
              clipboardAnchor,
              clipboardAnchor?.overAnnotation ? null : clipboardAnchor,
            )
          : null;
      return {
        label: KeyboardEditActionsCutCopyPasteConfig.paste.label,
        hotkey: KeyboardEditActionsCutCopyPasteConfig.paste.shortcut,
        get disabledReason() {
          if (!editingRef.current) return ViewOnlyYouCanInspectThisMessage();
          if (copiedArtboards) return undefined;
          return uiMessage("canvas.designCanvas.noArtboardOrObjectCopied", {
            shortcut: keyboardShortcutLabel("V"),
          });
        },
        onClick: () => {
          editingRef.current &&
            copiedArtboards &&
            /* pasteAnchor 要么是 clipboardAnchor，要么是 pointerCoordinates 返回的 {x,y}；两者运行时都是 PastePoint。 */
            pasteCanvasBoardsRef.current(copiedArtboards, copiedNotes, pasteAnchor as Parameters<typeof pasteCanvasBoardsRef.current>[2]);
        },
      };
    }, [clipboardAdapterRef, pasteSelection]);
  const {
    artboardMenu, annotationMenu, annotationRows, menu: canvasMenu,
    open: openCanvasMenu, close: closeCanvasMenu,
  } = useCanvasContextMenus({
    doc,
    selection: selectionRef,
    camera: cameraController,
    editing: editingRef,
    readOnly: readOnlyRef,
    playingFile: playingFileRef,
    focusArtboard: focusCanvasArtboardRef,
    renameInCanvas: renameInCanvasRef,
    duplicateObjects: duplicateSelectedBoardsRef,
    expandArtboard: expandArtboardRef,
    revealArtboard: duplicateArtboards,
    openInlinePlayback: handlePreviewOpen,
    reorderArtboards: reorderArtboards,
    deleteArtboards: deleteCanvasBoards,
    downloadsWithheld,
    copyPng: copyArtboardPng,
    copySvg: copyArtboardSvg,
    copyReference: copyBoardReference,
    selectArtboard: selectFrameBoard,
    promptRename: setOutlineRenameRequest,
    copyBoardsAndNotes: copyBoardsAndNotes,
    setCover: setCoverArtboard,
    pasteMenuItem: createPasteMenuItem,
    manifest: documentStateRef,
    imageClipboardEnabled: clipboardFeatureEnabled,
    flipRefusal: runFlipSelectedObjects,
    flipSelection: commitSelectionTransformRef,
    selectBoardsAndNotes: setBoardSelection,
    deleteBoardsAndNotes: deleteCanvasObjectsRef,
    flipNotes: flipSelectedAnnotationsRef,
    annotations: activePageContents.annotations,
    exportPicking: exportPickingRef,
    isTextEditing: textEditOpenRef,
    focusCanvas: clearCanvasSelection,
    fitArtboards: () => resetCanvasViewRef.current(),
  });
  canvasMenuRef.current = openCanvasMenu;
  let [outlineRowFocus] = (0, React.useState)(
    () => ({
      path: "",
      row: "",
    }),
  );
  (0, React.useEffect)(() => {
    selection.elements.size === 0 && (outlineRowFocus.path = outlineRowFocus.row = "");
  }, [selection, outlineRowFocus]);
  let coverArtboard = validCoverArtboard(
      canvasDocumentState.cover,
      canvasDocumentState.artboards,
    );
  const outlineKeyboard = useCanvasOutlineKeyboard({
    focusedFileRef, selectionRef, artboardEntriesRef, editingRef, documentStateRef,
    selectionEpochRef, selectionGestureActiveRef, selectionGestureRef, focusCanvasArtboardRef,
    rootNameOf: componentNameForFile, selectElementIn: selectArtboardElement, handleFramePick, setSelection, setBoardSelection,
    bringArtboardIntoView: showArtboardInViewport, stopOf: findHomeFocusElement, sayUnreadable: showUnreadableArtboard, layerTrees,
    selectedFile, selection, canEditSelection: editing, canInspectSelection: inspectSelectionVisible, fullscreenView,
  });
  let outlineArtboardRows = (0, React.useMemo)(
      () => buildOutlineArtboardRows({
        /* 元素大纲只按 file 和可选 tid 调用 selectElement；selectArtboardElement 的实际签名与之兼容。 */
        selection: { get abandonGesture() { return abandonSelectionGesture; }, get setSelection() { return setSelection; }, get files() { return selectedFileIds; }, get notes() { return selectedNoteIds; }, get tidsByFile() { return selectedTidsByFile; }, get setBoards() { return setBoardSelection; }, get selectFrameBoard() { return selectFrameBoard; }, get selectElement() { return selectArtboardElement as (file: string, tid?: number) => unknown; }, get clearFramePick() { return handleFramePick; } },
        /* 外框行按 file 与可选 tid 调 focus，重命名弹层传入完整新名称；两个调用的参数形状与断言一致。 */
        artboards: { get editing() { return editingRef; }, get focus() { return focusCanvasArtboard as (file: string, tid?: number) => unknown; }, get rename() { return renameArtboard as (file: string, newName: string) => unknown; }, get showUnreadable() { return showUnreadableArtboard; }, get reveal() { return showArtboardInViewport; }, get cover() { return coverArtboard; }, get pageContents() { return activePageContents; } },
        layers: { get openFiles() { return openLayerFiles; }, get setOpenFiles() { return setOpenLayerFiles; }, get expanded() { return expandedLayers; }, get setExpanded() { return setExpandedLayers; }, get trees() { return layerTrees; }, get treesRef() { return layerTreesRef; }, get sidebarScroll() { return layerSidebarScroll; }, get keyboardCursor() { return layerKeyboardCursor; }, get rowFocus() { return outlineRowFocus; } },
        /* 重命名入口只用字符串或 null 设置请求，不会传 React 的更新函数。 */
        rename: { get request() { return outlineRenameRequest; }, get setRequest() { return setOutlineRenameRequest as (request: string | null) => void; } },
        /* 批注行与画板行都是大纲行（id/label/glyph/kind），菜单只读取这些字段。 */
        menus: { get artboard() { return artboardMenu; }, get annotation() { return annotationMenu; }, get annotationRows() { return annotationRows as readonly import("../contracts/outline").OutlineObjectRow[]; } },
      }),
      [
        selectFrameBoard,
        artboardMenu,
        annotationMenu,
        annotationRows,
        outlineRowFocus,
        selectedNoteIds,
        setBoardSelection,
        outlineRenameRequest,
        renameArtboard,
        activePageContents.artboards,
        coverArtboard,
        selectedFileIds,
        selectedTidsByFile,
        openLayerFiles,
        layerTrees,
        expandedLayers,
        layerKeyboardCursor,
        handleFramePick,
        focusCanvasArtboard,
        showArtboardInViewport,
        selectArtboardElement,
        showUnreadableArtboard,
      ],
    ),
    [frameArmed, setFrameArmed] = (0, React.useState)(
      false,
    );
  (0, React.useEffect)(() => {
    let armTimer = (window).setTimeout(
      () => setFrameArmed(true),
      900,
    );
    return () => (window).clearTimeout(armTimer);
  }, []);
  (0, React.useEffect)(() => {
    let refreshTimers = [60, 450].map(
      (input: number) =>
        (window).setTimeout(
          () =>
            refreshDesktopRendering(
              (document).querySelector("header"),
            ),
          input,
        ),
    );
    return () =>
      refreshTimers.forEach(
        (input) => (window).clearTimeout(input),
      );
  }, [editing]);
  let showPreviewDropNotice = (0, React.useCallback)(
      (input: string, options: unknown) => {
        let now = Date.now();
        if (now - lastToolResetAtRef.current <= 5e3) return;
        let mediaKind = options ? "Video" : "Image";
        lastToolResetAtRef.current = now;
        let openProperties = false,
          droppedOnPlayingFile = input === playingFileRef.current,
          toastId = showToast(
            <span data-testid={"dc-preview-drop-toast"}>
              {openProperties ? (uiMessage("canvas.designCanvas.droppedOpenThePropertiesPanel", { mediaKind: String(mediaKind) })) : (droppedOnPlayingFile ? (uiMessage("canvas.designCanvas.droppedPressEditOnThat", { mediaKind: String(mediaKind) })) : (uiMessage("canvas.designCanvas.droppedSwitchToEditTo", { mediaKind: String(mediaKind) })))}
            </span>,
            "info",
            {
              pinned: true,
              action: (
                <Button
                  size={"sm"}
                  data-testid={"dc-preview-drop-edit"}
                  onClick={() => {
                    hideToast(toastId);
                    focusCanvasArtboard(openProperties ? (fullscreenFileRef.current ?? input) : input);
                    setMode("edit");
                    openProperties && setInspectorOpen(true);
                  }}
                >
                  {openProperties ? (uiMessage("canvas.designCanvas.openProperties")) : (uiMessage("canvas.designCanvas.edit"))}
                </Button>
              ),
            },
          );
        (window).setTimeout(
          () => hideToast(toastId),
          previewDropNoticeDurationMs,
        );
      },
      [focusCanvasArtboard, hideToast, showToast, setInspectorOpen],
    ),
    [panelUndoTarget, setPanelUndoTargetState] = (0, React.useState)<{ undo(): void; redo(): void } | null>(
      null,
    );
  setPanelUndoTarget(selectedFile, panelUndoTarget);
  const subscribeScale = useCanvasScaleSubscription(cameraController);
  let [commentsController, setCommentsController] = (0, React.useState)<CommentsController | null>(null);
  const emptyCanvas = canvasDocumentState.artboards.length === 0 && (canvasDocumentState.annotations ?? []).length === 0;
  const showEmptyCanvasPrompt = (emptyCanvas && pendingPictures.length === 0) || phoneCanvasWithoutFullscreen;
  const showCreationTips = showEmptyCanvasPrompt && !phoneCanvasWithoutFullscreen && canvasTool === "select" && creationProgress.cursor.at === "tips";
  const { zoomTo: zoomCanvasTo, fit: fitCanvasPage } = useCanvasViewportControls({
    manifest: canvasDocumentState,
    page: activePageContents,
    creationBoxes: creationProgress.boxesHere,
    creating: creationProgress.creating,
    animateWhenContentArrives: showCreationTips,
    measure: canvasViewport,
    controller: cameraController,
    viewRestored: viewRestoredRef,
    placeActive: placeActiveRef,
    fullscreenActive: fullscreenActiveRef,
    exportInset: exportChromeHeightRef,
    fitPage: resetCanvasViewRef,
    settleView,
  });
  (0, React.useEffect)(() => subscribeZoomShortcuts({
    camera: cameraController,
    setGuidesVisible,
    filesOpen: filesOpenRef,
    fullscreen: fullscreenActiveRef,
    zoomTo: zoomCanvasTo,
    fitPage: fitCanvasPage,
  }), [fitCanvasPage, zoomCanvasTo, setGuidesVisible, cameraController]);
  const pageControl = useCanvasPageControl({
    menu: pageMenu,
    manifest: canvasDocumentState,
    pages: canvasPages,
    activePage: activePageId,
    pageTitle: activePageTitle,
    compact: compactPageControl,
    editing,
    afterLeavingEdit,
    showPage: resolvePageArtboard,
    createPage: pageActions.create,
    renamePage: pageActions.rename,
    removePage: pageActions.remove,
  });
  useDesignSource();
  const pageHasNoAnnotations = (activePageContents.annotations ?? []).length === 0;
  let [turnBusy, setTurnBusy] = (0, React.useState)(
      false,
    );
  const inspectorToggle = editing || (readOnly && !phoneCanvasWithoutFullscreen)
    ? <InspectorPanelToggle open={inspectorOpen} toggle={toggleInspector} />
    : null;
  let playableGroups = (0, React.useMemo)(
      () => groupNavigableArtboards(activePageContents.artboards),
      [activePageContents.artboards],
    ),
    saveCanvasNow = useLatestCallback(() => {
      saveCanvas();
    }),
    canvasSaveStatus = (
      <CanvasSaveStatus
        doc={doc}
        synced={supportsLoadState}
        localDirty={supportsCanvasLoadState}
        onSave={saveCanvasNow}
      />
    );
  const mdnFeedback = getCachedHostCapability("feedback") ?? null;
  const activePanelOpen = fullscreenView ? presentationPanelOpen : inspectorOpen;
  const setActivePanelOpen = React.useCallback(
    (next: boolean | ((previous: boolean) => boolean)) => {
      if (fullscreenActiveRef.current) setPresentationPanelOpen(next);
      else setInspectorOpen(next);
    },
    [setInspectorOpen],
  );
  useHostedInspectorPanel(mdnFeedback, activePanelOpen, setActivePanelOpen);
  const inspectorComments = {
    selected: commentsTabSelected,
    setSelected: setCommentsTabSelected,
    adding: Boolean(commenting),
    exitAdding: () => commentsController?.exitMode?.(),
    artboards: commenting ? commentArtboards.current : [...selectedFileIds] as string[],
    editRequest: commentEditRequest,
    consumeEditRequest: (request: { id: string }) => setCommentEditRequest((current: { id: string } | null) => current === request ? null : current),
  };
  const viewToolbar = useCanvasViewToolbar({
    camera: cameraController, subscribeScale, zoomTo: zoomCanvasTo, fit: fitCanvasPage,
    history: canvasUndoRef.current, editing, commentsController: commentsController,
    manifestHistoryRevision, selectionChangeTick, guidesVisible, setGuidesVisible,
    feedback: mdnFeedback, playable: fullscreenView ? null : playableGroups,
    openFile: openCanvasFile, getArtboardTitle,
  });
  const mdnZoom = <CanvasInlineViewToolbar control={MemoizedCanvasZoomControl} toolbar={viewToolbar} fitLabel={fitArtboardsLabel()} />;
  // toolbarDensity 内部调用 hook，必须在顶层无条件调用，不能放进按展开状态渲染的分支
  let mdnDockDensity = toolbarDensity(),
    mdnText = useUiText();
  return (
    <ViewportContext.Provider value={cameraController}>
      <CanvasWorkingStateContext.Provider value={keptEditHistory}>
        <InspectorCommentsContext.Provider value={inspectorComments}>
        <InspectorOpenContext.Provider value={null}>
          <div
            ref={toolbarRootRef}
            className={
              "relative flex h-screen w-screen bg-page text-primary max-[599px]:flex-col"
            }
          >
            <CanvasSaveKeyboardShortcut
              doc={doc}
              synced={supportsLoadState}
              localDirty={supportsCanvasLoadState}
              onSave={saveCanvasNow}
            />
            <div className={"relative flex min-h-0 min-w-0 flex-1 flex-col"}>
              <EditorToolbar
                title={(document).title || (filePath)}
                saveState={initialSaveState}
                saveMode={doc.saveMode()}
                syncDot={supportsLoadState}
                onSave={() => {
                  saveCanvas();
                }}
                undo={canvasUndoRef.current ?? undefined}
                publishControls={false}
                undoButtons={false}
                touchTargets={"square"}
                variant={isDockedCanvas ? "docked" : "floating"}
                trailing={
                  picking ? null : fullscreenView ? (
                    canvasSaveStatus
                  ) : (
                    <span
                      data-testid={"dc-save"}
                      className={"flex shrink-0 items-center gap-1"}
                    >
                      {mdnFeedback ? (null) : (inspectorToggle)}
                      {!mdnFeedback && inspectorToggle ? (<ToolbarDivider />) : (null)}
                      {mdnFeedback ? (null) : (mdnZoom)}
                      {canvasSaveStatus}
                    </span>
                  )
                }
                leading={fullscreenView || picking ? null : pageControl}
                center={fullscreenView && !filesOpen && !picking ? (
                  <FullscreenActiveDeviceLabel device={presentationDevice} />
                ) : null}
                extrasEnd={
                  picking ? null : (
                    <jsx_Gn.Fragment>
                      {artboardProblems.popover}
                      {fullscreenView && !filesOpen ? (
                        <FullscreenPlaybackControls
                          key={fullscreenView.file}
                          file={fullscreenView.file}
                          fit={fullscreenView.fit}
                          artboards={activePageContents.artboards}
                          exportRules={exportRules}
                          downloadsWithheld={downloadsWithheld}
                          device={presentationDevice}
                          exportWithDevice={(format: DeviceExportFormat) => exportFullscreenCapture(fullscreenView.file, format, true)}
                          exportActions={{
                            onExportArtboard: (file: string, scale: number) => exportFullscreenCapture(file, { kind: "png", scale }, false),
                            onExportArtboardPdf: (file: string) => exportFullscreenCapture(file, { kind: "pdf" }, false),
                            onExportArtboardHtmlZip: (file: string) => { exportArtboardHtmlZip(file); },
                            onExportAllArtboardsPdf: () => { exportPagePdf(); },
                          }}
                          onFitChange={(fit: boolean) => setFullscreenView(
                            (previous) => previous && { ...previous, fit },
                          )}
                          onRestart={() => { artboardEntriesRef.current.get(fullscreenView.file)?.rebuild(); }}
                          panelOpen={presentationPanelOpen}
                          onTogglePanel={mdnFeedback ? undefined : togglePresentationPanel}
                        />
                      ) : null}
                      {editing && (<div
                          id={ChatColumnOverlayActionsSlotValue}
                          data-tb-seat={""}
                          className={
                            "flex shrink-0 items-center gap-2 empty:hidden"
                          }
                        />)}
                      {!mdnFeedback && !fullscreenView && (
                        <CanvasPlayMenu
                          groups={playableGroups}
                          getTitle={getArtboardTitle}
                          onOpen={openCanvasFile}
                          disabledTip={pageHasNoArtboardsMessage()}
                        />
                      )}
                    </jsx_Gn.Fragment>
                  )
                }
              >
                {fullscreenView && (
                  <FullscreenPlaybackHeading
                    file={fullscreenView.file}
                    artboards={activePageContents.artboards}
                    toolbarCollapsed={filesOpen}
                    commenting={commenting}
                    onExit={exitFullscreen}
                  />
                )}
              </EditorToolbar>
              <DocumentSaveStatus
                doc={doc}
                onSave={saveCanvas}
                docked={isDockedCanvas}
                belowPickerBar={picking}
              />
              <div className={"relative flex min-h-0 flex-1"}>
                {/* MineDesign：工具栏移到画布底部居中，缩短鼠标往返；评论放在最右侧并默认显示文字 */}
                {fullscreenView ? (null) : (<CdsIsland
                    density={mdnDockDensity}
                    className={"mdn-tool-dock"}
                    hidden={picking}
                  >
                    {/* 选中动效时这张卡片变形为时间轴（motion-timeline-dock） */}
                    <MotionTimelineDock hidden={picking || commenting}>
                      <div
                        id={editorToolbarId}
                        data-testid={"dc-tool-row"}
                        className={
                          "flex shrink-0 items-center gap-1 empty:hidden pointer-coarse:gap-1.5"
                        }
                      >
                        {showCanvasTools && (<DesignToolToolbar
                            tool={commenting ? null : canvasTool}
                            onTool={(nextTool: string) => {
                              inspectorComments.exitAdding();
                              setCanvasTool(nextTool);
                            }}
                          />)}
                      </div>
                      <ToolbarDivider />
                      <span data-mega-chrome={"comments"} className={"contents"}>
                        <ToolbarPrimitivesComponent
                          icon={"Chat"}
                          label={mdnText.comment}
                          tipSide={"top"}
                          shortcut={"c"}
                          pressed={commenting}
                          data-testid={"dc-tool-comment"}
                          onClick={() =>
                            window.dispatchEvent(new Event("canvas-comment-key"))
                          }
                        />
                      </span>
                    </MotionTimelineDock>
                  </CdsIsland>)}
                <FindBar {...findBar} />
                {null}
                <main
                  aria-label={uiMessage("canvas.designCanvas.canvas")}
                  inert={filesOpen}
                  className={
                    "relative min-h-0 min-w-0 flex-1 bg-om-bg-canvas"
                  }
                  ref={setCanvasContainer}
                >
                  {hostedCanvasApi !== null && (<HostedEditor
                      host={() => ({
                        selected:
                          selectedNoteIds.size === 0
                            ? activePageContents.artboards
                                .map((input: { file: string }) => input.file)
                                .filter(
                                  (input: string) =>
                                    selectedFileIds.has(input),
                                )
                            : [],
                        selectedElements:
                          selectedNoteIds.size === 0
                            ? selectedElementLocations(
                                activePageContents.artboards.map(
                                  (input: { file: string }) => input.file,
                                ),
                                selection.elements,
                                componentNameForFile,
                              )
                            : [],
                        handlesRef: artboardEntriesRef,
                        canvasTitle:
                          typeof document === "undefined"
                            ? ""
                            : (document).title,
                        fileText: (input: string) =>
                          doc.content().files[input],
                        readOnly: !editable,
                        hidden:
                          filesOpen ||
                          fullscreenViewFile !== null ||
                          picking ||
                          playingFile != null ||
                          phoneCanvasWithoutFullscreen,
                        tell: showDragToast,
                        say: (input: unknown, options: unknown) =>
                          announce(input, options),
                        focusCanvas: () => canvasKeyboardFocus.goHome(),
                        saveNow: () => doc.flushNow?.(),
                        canvas: hostedCanvasApi,
                      })}
                    />)}
                  <CanvasInteractionLayer
                    manifest={activePageContents}
                    commentDocumentRef={documentStateRef}
                    viewSettled={phoneCanvas ? viewSettled : undefined}
                    phoneCanvasRunsNothing={phoneCanvasKilledEarlier}
                    guidesVisible={guidesVisible}
                    turnBusy={turnBusy}
                    onWorldPointer={handleWorldPointer}
                    onPagePointer={handlePagePointer}
                    onPageScroll={pageScrollStore.set}
                    artboardPicking={picking}
                    artboardOverlay={(
                      input: string,
                      options: { w: number; h: number } | null,
                    ) =>
                      options ? (
                        <jsx_Gn.Fragment>
                          <ArtboardPeerSelectionRings
                            store={designContextStore}
                            file={input}
                            box={options}
                            scroll={pageScrollStore}
                          />
                          <PageCommentSurface
                            file={input}
                            box={options}
                            store={pageScrollStore}
                          />
                        </jsx_Gn.Fragment>
                      ) : (
                        <jsx_Gn.Fragment>
                          <CanvasPeerSelectionRings
                            store={designContextStore}
                            file={input}
                          />
                          {picking && (renderExportTarget(input))}
                        </jsx_Gn.Fragment>
                      )
                    }
                    worldOverlay={
                      phoneCanvasWithoutFullscreen ? null : (
                        <jsx_Gn.Fragment>
                          <R_useCanvasPeerSelections
                            pageId={activePageId}
                            artboards={activePageContents.artboards}
                            handlesRef={artboardEntriesRef}
                            store={designContextStore}
                            fullFile={fullscreenViewFile}
                          />
                          <DesignNoteLinks
                            manifest={activePageContents}
                            selectedNoteIds={selectedNoteIds}
                            hidden={fullscreenView != null || picking || commenting}
                          />
                          {!fullscreenView && (<ViewportScale>
                              {(input) => (
                                <jsx_Gn.Fragment>
                                  <PeerCursors
                                    surface={worldPointerHandlers}
                                    toLocal={(
                                      left: number,
                                      options: number,
                                    ) => ({
                                      left: left,
                                      top: options,
                                    })}
                                    glyphScale={1 / input}
                                  />
                                  <DesignCreationCursor
                                    cursor={creationProgress.cursor}
                                    boards={creationProgress.boxesHere}
                                    artboards={activePageContents.artboards}
                                    scale={input}
                                  />
                                </jsx_Gn.Fragment>
                              )}
                            </ViewportScale>)}
                        </jsx_Gn.Fragment>
                      )
                    }
                    canvasScaleRef={canvasScaleRef}
                    pastePointRef={pastePointRef}
                    elementPasteSnapshotRef={elementPasteSnapshotRef}
                    artboardLandingRef={artboardLandingRef}
                    pendingBoards={creationProgress.pendingBoards}
                    coverFiles={creationProgress.coverFiles}
                    onManifestChange={(...args: Parameters<typeof commitInteractionLayerChange> extends [unknown, ...infer Rest] ? Rest : never) => commitInteractionLayerChange({ get boundMoveRecords() { return boundMoveRecordsRef; }, get selectedNoteIds() { return selectedNoteIds; }, // 运行时保证：清单历史记录器接收的画布历史步骤在运行期就是这一步的类型。
 get recordHistory() { return recordManifestHistory as (step: unknown, excluded: Set<string>, siblings?: unknown, context?: unknown) => void; }, get manifestState() { return canvasDocumentState; }, get setManifestState() { return setCanvasDocumentState; }, get previousManifest() { return previousDocumentStateRef; }, get serializeManifest() { return serializeDocumentState; }, get manifest() { return documentStateRef; }, get activePage() { return activePageIdRef; }, get persistManifest() { return persistCanvasState; } }, ...args)}
                    camera={cameraController}
                    assets={assets}
                    doc={doc}
                    editing={editing}
                    inspect={inspectSelectionVisible}
                    editable={editable}
                    frameArmed={frameArmed}
                    focusedFile={canvasFocusedFile}
                    onFocus={focusCanvasArtboard}
                    enteredFile={activeArtboard}
                    emptyPieces={emptyPieces}
                    onEnterPiece={enterCanvasPiece}
                    onFaceDoubleClick={handleArtboardDoubleClick}
                    onContentHull={reportFramelessContentHull}
                    onOpenFile={openArtboardByName}
                    onAddAnnotation={addAnnotationAtPoint}
                    onDeleteAnnotation={deleteAnnotation}
                    onAnnotationCss={updateAnnotationCssAction}
                    onReplaceAnnotationMedia={replaceAnnotationMediaAction}
                    onOpenPropsPanel={() => setPresentPropsTick((tick: number) => tick + 1)}
                    selectedArtboards={selectedFileIds}
                    selectedNotes={selectedNoteIds}
                    onSelectObjects={picking ? selectExportTargets : setBoardSelection}
                    onClearSelection={clearCanvasSelection}
                    // 运行时保证：键盘路由函数接收转发键的任意载荷。
                    routeForwardedKey={routeCanvasFrameKey as (...args: unknown[]) => unknown}
                    onDragEvent={handleCanvasDrag}
                    onBoxEvent={handleBoxEvent}
                    dragGhost={dragPreview}
                    onHostDrag={handleHostDrag}
                    onDropObjectInto={dropCanvasObjectInto}
                    onObjectHover={handleCanvasObjectHover}
                    setMovePieces={true}
                    onHostGesturing={setHostGesturing}
                    onCommenting={(on: boolean) => {
                      if (on) {
                        commentArtboards.current = [...selectionRef.current.artboards];
                        setCanvasTool("select");
                      }
                      setCommenting(on);
                    }}
                    showComments={Boolean(mdnFeedback && commentsTabSelected && inspectorOpen && !filesOpen && !fullscreenView && !picking)}
                    onEditComment={mdnFeedback ? (id: string) => {
                      if (fullscreenView) exitFullscreen();
                      setCommentsTabSelected(true);
                      setInspectorOpen(true);
                      setCommentEditRequest({ id });
                    } : undefined}
                    quickProps={createCanvasQuickProperties({
                      selectionProbe,
                      seed: inspectorSeed,
                      elementSessionState,
                      contrastRef,
                      acrossFiles: hasCombinedSelection,
                      artboardEntriesRef,
                      selectionSource: componentNameForFile,
                      canvasActionsRef,
                      onApply: applyPropertyEdit,
                      onGesture: handleStyleGesture,
                      showRejection: showDragToast,
                      framePickState,
                      framePickStateRef,
                      dropTargetRef: playingFileRef,
                    })}
                    crossFile={
                      hasCombinedSelection
                        ? {
                            elements: [...selection.elements.values()].reduce(
                              (input: number, options: { count: number }) =>
                                input + options.count,
                              0,
                            ),
                            artboards: selection.elements.size,
                            objects:
                              selection.artboards.size + selection.notes.size,
                            onDuplicate: duplicateSelectedElementsAction,
                            onDelete: () => afterSelectionEdits(deleteSelectedElementsWithAnnouncement),
                          }
                        : null
                    }
                    onSelectionSeq={recordFrameSelectionSequence}
                    // 运行时保证：框选开始回调与恢复入口使用同一套选区合并形状。
                    onMarqueeBegin={(picking ? undefined : mergeSelection) as (...args: unknown[]) => unknown}
                    onElementPress={handleElementPress}
                    onCoverPress={recordCoverPress}
                    onCoverPick={startFrameTransition}
                    onArmArtboard={(input: string) => {
                      focusArtboardAndReplay(input);
                    }}
                    onSetMoveCommit={dropCanvasObject}
                    armedEmpty={armedEmpty}
                    onSetMoveSay={(input) =>
                      showDragToastRef.current?.(input)
                    }
                    onPressIntent={abandonSelectionGesture}
                    pressIntentIs={isSelectionEpochCurrent}
                    dragToast={dragToast}
                    onArtboardReady={handleArtboardReady}
                    onHandle={handleArtboardLifecycle}
                    onPreviewDropNotice={showPreviewDropNotice}
                    dsVarNames={designSystemVariableNames}
                    onDefinedVars={updateDefinedVariables}
                    onArtboardProblems={artboardProblems.update}
                    artboardProblems={artboardProblems.chips}
                    onShowProblems={artboardProblems.restore}
                    artboardNotice={artboardProblems.notice}
                    onDuplicateObjects={duplicateCanvasObjects}
                    onPlayArtboard={handlePreviewOpen}
                    playingFile={playingFile}
                    onExpandArtboard={expandArtboard}
                    onRenameArtboard={renameArtboard}
                    onCanvasMenu={openCanvasMenu}
                    renameRef={renameInCanvasRef}
                    onExportArtboard={(
                      input: string,
                      options?: unknown,
                    ) => {
                      /* 导出按钮是 onExportArtboard 的唯一调用方，第二参数就是导出倍率（number）。 */
                      exportArtboardPng(input, options as number | undefined);
                    }}
                    exportDisabledReason={
                      downloadsWithheld
                        ? downloadsWithheldMessage
                        : undefined
                    }
                    onExportArtboardPdf={(input) => {
                      exportArtboardPdf(input);
                    }}
                    exportRules={exportRules}
                    onExportAllArtboardsPdf={() => {
                      exportPagePdf();
                    }}
                    onExportSelectedArtboardsPdf={() => {
                      exportPagePdf(selectionRef.current.artboards);
                    }}
                    onExportArtboardHtmlZip={(input) => {
                      exportArtboardHtmlZip(input);
                    }}
                    onArtboardSettings={showArtboardSettings}
                    onOpenTweaks={showTweaks}
                    onToggleTweaks={toggleTweaks}
                    tweaksOpenFile={tweaksOpenFile}
                    tweakRows={tweakValues}
                    onTweaksRow={updateTweakValue}
                    onTweaksDirty={registerDirtySession}
                    artboardSettings={artboardSettings}
                    canvasObject={annotationSettings}
                    outlineArtboards={outlineArtboardRows}
                    presentPropsTick={presentPropsTick}
                    onPresentPropsHandled={markPresentPropsHandled}
                    onPanZoom={handlePanZoom}
                    streamDragFile={streamDragFile}
                    onRepeatRefused={handleRepeatRefused}
                    fullscreenFile={fullscreenView?.file ?? null}
                    phone={phoneCanvas}
                    fullscreenBox={deviceChrome
                      ? { w: deviceChrome.w, h: deviceChrome.h }
                      : fullscreenView?.fit === false ? fullscreenBox : null}
                    deviceChrome={deviceChrome}
                    livePins={livePins}
                    inUseFiles={inUseFiles}
                    onToolChange={setCanvasTool}
                    toolResetTick={canvasToolResetTick}
                    armedTool={canvasTool}
                    keyboard={outlineKeyboard}
                    onDrawArtboard={pasteHtmlContent}
                    onImageDrop={handleImageDrop}
                    pendingPictures={pagePendingPictures}
                    ghostPage={activePageId}
                    onPlaceTool={placeTool}
                    onAddShape={addShape}
                    onAddPen={addPenAnnotation}
                    onPlaceBlocked={handlePlaceBlocked}
                    placeRequest={placeRequest}
                    onPlaceHandled={handlePlaceHandled}
                    onTextFormat={formatText}
                    onHistoryPush={handleHistoryPush}
                    onModelReparsed={handleModelReparsed}
                    onHistoryApply={handleHistoryApply}
                    onHistoryRevoke={handleHistoryRevoke}
                    onHistoryDrop={handleHistoryDrop}
                    onTweakEdit={recordTweakHistory}
                    sessionEpoch={toolResetTick}
                    actionsRef={canvasActionsRef}
                    elementMenuHidden={inspectorOpen}
                    elementSelection={
                      framePickState && (hasCombinedSelection || framePickState.file === selectedFile)
                        ? framePickState
                        : null
                    }
                    selectedTidsByFile={selectedTidsByFile}
                    selectedRectsByFile={selectedRectsByFile}
                    onSelectionEvent={handleFrameSelection}
                    pageKey={activePageId === firstPageId ? "" : activePageId}
                    onCommentsController={setCommentsController}
                    onRevealComment={(...args: Parameters<typeof revealCommentTarget> extends [unknown, ...infer Rest] ? Rest : never) => revealCommentTarget({
        view: { get editing() { return editing; }, get readOnly() { return readOnly; }, get camera() { return cameraController; }, get needsPageFit() { return needsPageFitRef; }, get restoreCamera() { return restoreCameraRef; }, get fullscreenActive() { return fullscreenActiveRef; }, get fullscreenFile() { return fullscreenFileRef; }, get setFullscreenView() { return setFullscreenView; }, get phoneCanvas() { return phoneCanvas; } },
        navigation: { get focusArtboard() { return focusCanvasArtboard; }, get resolvePageArtboard() { return resolvePageArtboard; } },
        document: { get manifest() { return documentStateRef; }, get activePage() { return activePageIdRef; } },
      }, ...args)}
                    exitGuardRef={phoneViewRef}
                    textEditOpenRef={textEditOpenRef}
                    settleSessionRef={settleSessionRef}
                    commitOpenTextEditRef={commitOpenTextEditRef}
                    onSessionDirtyChange={setCanvasReady}
                    onEditInput={refreshArtboardActivity}
                    onLocalEdit={recordArtboardActivity}
                    onUndoStack={setPanelUndoTargetState}
                  />
                  <CdsIsland
                    density={"compact"}
                    className={"contents"}
                  >
                    <EditorMenu
                      at={canvasMenu}
                      onClose={closeCanvasMenu}
                      items={canvasMenu?.items ?? []}
                      minWidth={180}
                      label={canvasMenu?.label}
                      focusFirstItem={canvasMenu?.keyboard}
                    />
                  </CdsIsland>
                  <R_usePresenceComposer
                    reporter={() =>
                      worldPointerActiveRef.current ? presenceReporterRef.current : null
                    }
                    color={presenceColor}
                    // 运行时保证：画布打开判断同时兼容指针与键盘事件。
                  canOpen={canOpenCanvas}
                  />
                  <ExportPickerToolbar
                    picker={picker}
                    artboards={printableArtboards}
                    rules={exportRules}
                  />
                  <CanvasEmptyState
                    editing={editing}
                    editable={editable}
                    hasArtboards={activePageContents.artboards.length > 0}
                    hasIncomingArtboards={creationProgress.boxesHere.length > 0}
                    hasAnnotations={!pageHasNoAnnotations}
                    wholeCanvasEmpty={emptyCanvas}
                    wholeCanvasWithoutArtboards={canvasDocumentState.artboards.length === 0}
                    showEditingPrompt={showEmptyCanvasPrompt}
                    reserveToolbarSpace={showCreationTips}
                    workingLabel={Boolean(creationProgress.workingLabel)}
                    readOnlyReason={saveState.message}
                    addArtboard={() => pasteHtmlContent()}
                  />
                </main>
                {fullscreenView && !filesOpen && (
                  <FullscreenPresentationPanel
                    open={presentationPanelOpen}
                    tab={presentationPanelTab}
                    onTabChange={setPresentationPanelTab}
                    device={presentationDevice}
                    notes={fullscreenDesignNotes}
                    editable={editable}
                    onEditNoteText={setAnnotationTextAction}
                    onSaveNoteCopy={saveDesignNoteCopy}
                  />
                )}
                {editable ? (<R_useCanvasWorkingState
                    doc={doc}
                    empty={
                      editing && activePageContents.artboards.length === 0 && pageHasNoAnnotations
                    }
                    items={() =>
                      createWorkingFileMap(doc.content().files)
                    }
                    words={
                      AccessibilityAnnouncementsReadyUpdatedChangedConfig
                    }
                    onBusy={setTurnBusy}
                  />) : (null)}
                {canvasFocusedFile == null && editing && annotationSettings != null && (<AnchoredDesignProperties
                    settings={annotationSettings}
                    readOnly={!editable}
                  />)}
              </div>
            </div>
            <InspectorPanelMount hosted={Boolean(mdnFeedback)} open={!fullscreenView && inspectorOpen} filesOpen={filesOpen} />
          </div>
        </InspectorOpenContext.Provider>
        </InspectorCommentsContext.Provider>
      </CanvasWorkingStateContext.Provider>
    </ViewportContext.Provider>
  );
}

export { selectionColorLimit as canvasSelectionChromeInsetPixels } from "./design-canvas/selection-inspector";

export {
  artboardFrameReadyTimeoutMs,
  artboardFullscreenCamera,
  artboardIsNotExpandedFill,
  canvasExitExportWaitTimeoutMs,
  canvasExportSettleTimeoutMs,
  canvasPastePositionStep,
  CanvasSaveKeyboardShortcut,
  CanvasSaveStatus,
  defaultCanvasCamera,
  DesignCanvas,
  emptyCanvasNoteSet,
  emptyCanvasOptions,
  MemoizedCanvasSaveIndicator,
  MemoizedCanvasZoomControl,
  previewDropNoticeDurationMs,
  runWhenConditionReady,
  useCanvasSaveState,
};
// 保留 install（spec 例外 ③ 跨模块调用：调用其他模块的 installCanvasShared、useFrameSaveState；并读取 React、CanvasZoomControl 等）
export function installCanvasDesignCanvas(): () => void {
  return () => {
    installCanvasShared();
    MemoizedCanvasZoomControl = (0, React.memo)(
      CanvasZoomControl,
    );
    MemoizedCanvasSaveIndicator = (0, React.memo)(
      ToolbarPublishControls,
    );
    CanvasSaveStatus = (0, React.memo)(function ({
      doc: doc,
      synced: synced,
      localDirty: localDirty,
      onSave: onSave,
    }: CanvasSaveProps) {
      let value = useCanvasSaveState(doc, synced, localDirty);
      return (
        <MemoizedCanvasSaveIndicator
          saveState={value}
          saveMode={doc.saveMode()}
          syncDot={synced}
          onSave={onSave}
        />
      );
    });
    CanvasSaveKeyboardShortcut = (0, React.memo)(function ({
      doc: doc,
      synced: synced,
      localDirty: localDirty,
      onSave: onSave,
    }: CanvasSaveProps) {
      let value = useCanvasSaveState(doc, synced, localDirty);
      useFrameSaveState(
        synced || value.status === "readonly" ? value.status : null,
        onSave,
      );
      return null;
    });
  };
}
