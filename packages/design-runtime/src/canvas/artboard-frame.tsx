import type { AnnotationInspectorSettings } from "../editor/inspector/annotation";
import { setDeviceSafeArea, type DeviceChromeLayout } from "./device-chrome-layout";
import type { Rectangle } from "../contracts/geometry";
import { useUiLocale } from '../ui-locale.ts';
import { uiMessage } from '@minedesign/contracts/ui-messages';
import { artboardLoadErrorMessage, artboardLoadErrorMessages, emptyArtboardErrors } from "./artboard-errors";
import { useArtboardRuntimeInstallation } from "./artboard-focus";
import { ArtboardTweaksRow } from "./artboard-tweaks";
import { Fragment, type FunctionComponent, type MemoExoticComponent } from "react";
import { artboardContentSizeDescriptor, selectionChromeMinimumScale, type ArtboardBox, type ChromeMeasure, type SelectionChrome } from "./frame-payloads";
import { useArtboardPointerGestures } from "./artboard-pointer-gestures";
import { useArtboardMediaCommands } from "./artboard-media-commands";
import { useArtboardTweakSession } from "./artboard-tweak-session";
import { useArtboardContentReaders } from "./artboard-content-readers";
import { useArtboardEditSession } from "./artboard-edit-session";
import { useArtboardPreviewLifecycle } from "./artboard-preview-lifecycle";
import { useArtboardInsertion } from "./artboard-insertion";
import { useArtboardSelectionClipboard } from "./artboard-selection-clipboard";
import { useArtboardSelectionCommands } from "./artboard-selection-commands";
import { useArtboardStyleCommands } from "./artboard-style-commands";
import { useArtboardHistory } from "./artboard-history";
import { useArtboardModelSerialization } from "./artboard-model-serialization";
import { useArtboardPickerSelection } from "./artboard-picker-selection";
import { useArtboardPickerMoves } from "./artboard-picker-move";
import { useArtboardElementMoves } from "./artboard-element-moves";
import { useArtboardCrop } from "./artboard-crop";
import { useArtboardFrameMessages } from "./frame-messages";
import { usePreviewHotUpdates } from "./preview-hot-updates";
import { SelectionChromeOverlay, type SelectionCropSession, type SelectionGripGesture } from "./selection-chrome";
import { SpacingMeasureLayer, type SpacingCommit, type SpacingRemeasure } from "./spacing-edit";
import { reactCanvasShape, reactDomCanvasShape } from "./shape";
import { useViewportMinScale, useViewportScale, ViewportScaleThreshold } from "./viewport-store";
import { updateDropGhostDemand } from "./working-state";
import { observePageScrollAndPointer } from "../comments/page-surfaces";
import { useToast } from "../editor/chrome/toast";
import { artboardComponentName } from "../editor/html/dc-document";
import { pickerContextMenuAt, pickerPenPreview, pickerVectorPreview, remeasurePickerSpacing, repostPickerChrome, setPickerDeepSelection, setPickerHiddenTags, setPickerHostScale, setPickerInteractive, setPickerMeasure, setPickerRingsOnly } from "../editor/picker/bridge";
import { getHiddenPickerTags, subscribeHiddenPickerTags } from "../editor/picker/hidden-tags";
import { observePickerCssVariables, sameStringSet } from "../editor/picker/inspection";
import { PickerRuntimeScriptTAppAccentConfig } from "../editor/picker/runtime-script";
import { getPrimaryModifierHeld, subscribePrimaryModifierHeld } from "../editor/primary-modifier";
import { DesignEditorSession } from "../editor/session";
import { getTextListKind } from "../editor/text/list-state";
import { ElementPenEditor } from "../editor/vector/element-pen-editor";
import { createPreviewHandle } from "../preview/evaluation";

type ForwardedCallback = (...args: unknown[]) => unknown;
type FrameMessageOptions = Parameters<typeof useArtboardFrameMessages>[0];
type PreviewOptions = Parameters<typeof useArtboardPreviewLifecycle>[0];
type TweakSessionOptions = Parameters<typeof useArtboardTweakSession>[0];
type EditSessionOptions = Parameters<typeof useArtboardEditSession>[0];
type ArtboardHistoryOptions = Parameters<typeof useArtboardHistory>[0];

/** 画板选择框绘制的可见状态；由画板预览消息驱动，在画布根节点上绘制。 */
type ArtboardSelectionCrop = SelectionCropSession;

interface ArtboardSelectionChromeProps {
  slot: HTMLElement | null;
  live: boolean;
  interactive: boolean;
  onGripDown?: (gesture: SelectionGripGesture, event: React.PointerEvent<Element>) => void;
  onContextMenu?: (event: { preventDefault(): void; stopPropagation(): void; clientX: number; clientY: number }) => void;
  sinkRef: { current: ((chrome: SelectionChrome | null) => void) | null };
  crop?: ArtboardSelectionCrop | null;
  onPenPreview: (tid: number, path: string | null) => void;
  onPenCommit: (tid: number, bounds: Rectangle, d: string) => void;
  onPenGesture?: ForwardedCallback;
  vectorEdit: boolean;
  board?: (ArtboardBox & { component?: unknown }) | null;
  onSpacingCommit?: SpacingCommit;
  onSpacingFocusTarget?: (tid: number) => void;
  onSpacingRemeasure?: SpacingRemeasure;
}

/** 一块画板的预览、编辑会话与选择框；由交互层按画板槽位渲染。 */
type EditorSessionProps = Parameters<typeof DesignEditorSession>[0];

interface ArtboardFrameProps {
  file: string;
  focused?: boolean;
  vectorEdit?: boolean;
  displayTitle?: string;
  title?: string;
  live: boolean;
  expanded: boolean;
  deviceSafeArea?: Pick<DeviceChromeLayout, "safeTop" | "safeBottom"> | null;
  onPagePointer?(file: string, x: number, y: number): void;
  onPageScroll?(file: string, x: number, y: number): void;
  playing: boolean;
  migrated?: boolean;
  frameless: boolean;
  onContentHull?(file: string, bounds: ArtboardBox | null): void;
  box?: ArtboardBox | null;
  boxRowH?: number;
  component: boolean;
  chromeSlot?: HTMLElement | null;
  onHostGesture?(type: string, value: unknown): void;
  onTweaksRow?(file: string, hasProps: boolean): void;
  onTweaksDirty?(file: string, saveDefaults: (() => Promise<void>) | null): void;
  onOpenTweaks?(file: string): void;
  canvasScaleRef?: { current: number };
  assets: PreviewOptions["assets"];
  doc: PreviewOptions["doc"];
  editing: boolean;
  routeForwardedKey?: unknown;
  onDragEvent?(file: string, event: Parameters<NonNullable<FrameMessageOptions["onDragEvent"]>>[1]): void;
  onModifierKey?(file: string, key: "deep", on: boolean, blur: boolean): void;
  onBoxEvent?(file: string, event: { type: "press" | "live" | "end" | "cancel"; key: string }): void;
  onPanZoom?(file: string, event: import("./frame-gesture-events").FramePanZoom): void;
  onRepeatRefused?(file: string, count: number, reason: "self" | "siblings"): void;
  pointerInert: boolean;
  keyboardInert: boolean;
  inertFrame: boolean;
  onPreviewClick?(file: string, additive: boolean): void;
  panelMounted: boolean;
  gripless: boolean;
  readOnly: boolean;
  frameArmed: boolean;
  editable: boolean;
  onHandle(file: string, handle: unknown, handleMeta?: unknown): void;
  onPreviewDropNotice(file: string, video: boolean): void;
  onReadyGen?(file: string, generation: number): void;
  dsVarNames?: unknown;
  onDefinedVars?(file: string, variables: Set<string> | undefined): void;
  onBlockedChange?(file: string, blocked: boolean): void;
  onProblemsChange?(file: string, problems: string[]): void;
  exitGuardRef: { current: unknown };
  textEditOpenRef: { current: unknown };
  settleSessionRef: { current: unknown };
  commitOpenTextEditRef: { current: unknown };
  onSessionDirtyChange?(...args: unknown[]): unknown;
  onEditInput?(...args: unknown[]): unknown;
  onLocalEdit?(file: string): void;
  onUndoStack?(...args: unknown[]): unknown;
  onToolChange?(...args: unknown[]): unknown;
  toolResetTick?: number;
  onOpenFile?(file: string): void;
  onPasteImages?(...args: unknown[]): unknown;
  onDropVideos?(...args: unknown[]): unknown;
  onPointerPresence?(file: string, present: boolean): void;
  onPointerAt?(file: string, point: { x: number; y: number }, screenPoint?: unknown): void;
  onHistoryPush?(file: string): void;
  onModelReparsed?(file: string, model: unknown, diagnostics: unknown): void;
  onHistoryApply?(file: string, direction: Parameters<NonNullable<ArtboardHistoryOptions["onHistoryApply"]>>[1]): void;
  onHistoryRevoke?(file: string): void;
  onHistoryDrop?(file: string, direction: Parameters<NonNullable<ArtboardHistoryOptions["onHistoryDrop"]>>[1]): void;
  onTweakEdit?(file: string, previous: Record<string, unknown>, next: Record<string, unknown>, addHistory?: boolean): void;
  sessionEpoch?: number;
  actionsRef: { current: unknown };
  onSelection?(file: string, selection: Parameters<NonNullable<FrameMessageOptions["onSelection"]>>[1]): void;
  onSelectionSeq?(file: string, sequence: number): void;
  onGestureStream?(file: string, live: boolean): void;
  onTextEditState?(file: string, state: Parameters<NonNullable<FrameMessageOptions["onTextEditState"]>>[1]): void;
  onTextEditEnded?(...args: unknown[]): unknown;
  keyboardSkipsContent: boolean;
  artboardSettings?: unknown;
  canvasObject?: AnnotationInspectorSettings | null;
  outlineArtboards?: unknown;
  presentPropsTick?: number;
  onPresentPropsHandled?(...args: unknown[]): unknown;
  placeRequest?: { file: string } | null;
  onPlaceHandled?(...args: unknown[]): unknown;
}

var ArtboardFrame: MemoExoticComponent<FunctionComponent<ArtboardFrameProps>>;
function ArtboardSelectionChrome({
  slot: slot,
  live: live,
  interactive: interactive,
  onGripDown: onGripDown,
  onContextMenu: onContextMenu,
  sinkRef: sinkRef,
  crop: crop,
  onPenPreview: onPenPreview,
  onPenCommit: onPenCommit,
  onPenGesture: onPenGesture,
  vectorEdit: vectorEdit,
  board: board,
  onSpacingCommit: onSpacingCommit,
  onSpacingFocusTarget: onSpacingFocusTarget,
  onSpacingRemeasure: onSpacingRemeasure,
}: ArtboardSelectionChromeProps) {
  useUiLocale();
  let [selectionChrome, setSelectionChrome] = (0, reactCanvasShape.useState)(null) as [
    SelectionChrome | null,
    (next: SelectionChrome | null) => void,
  ];
  sinkRef.current = setSelectionChrome;
  let scale = useViewportScale(live && selectionChrome !== null),
    canShowInteractiveChrome = useViewportMinScale(
      selectionChromeMinimumScale,
    ),
    shouldCancelCrop = crop !== null && !(interactive && canShowInteractiveChrome),
    // 可编辑时测距由间距编辑层绘制，鼠标停在标注上时保留标注
    spacingEditable: boolean = Boolean(interactive && canShowInteractiveChrome && onSpacingCommit);
  (0, reactCanvasShape.useEffect)(() => {
    shouldCancelCrop && crop?.onDone(true);
  }, [shouldCancelCrop, crop]);
  (0, reactCanvasShape.useEffect)(() => {
    live || setSelectionChrome(null);
  }, [live]);
  return !slot ||
    !live ||
    !selectionChrome ||
    (selectionChrome.rings.length === 0 &&
      !selectionChrome.stroke &&
      !selectionChrome.measure &&
      !selectionChrome.guides &&
      !selectionChrome.artboard &&
      !selectionChrome.pen)
    ? null
    : (0, reactDomCanvasShape.createPortal)(
        <Fragment>
          <SelectionChromeOverlay
            chrome={spacingEditable ? { ...selectionChrome, measure: null } : selectionChrome}
            scale={scale}
            interactive={interactive && canShowInteractiveChrome}
            onGripDown={onGripDown}
            onContextMenu={onContextMenu}
            crop={interactive && canShowInteractiveChrome ? crop : null}
            board={board}
          />
          {spacingEditable && reactCanvasShape.createElement(SpacingMeasureLayer, {
            measure: selectionChrome.measure,
            scale,
            // 保持原实现：没有 onCommit 时提交会与原来一样抛错。
          onCommit: onSpacingCommit!,
            onFocusTarget: onSpacingFocusTarget,
            onRemeasure: onSpacingRemeasure,
          })}
          {selectionChrome.pen && vectorEdit && interactive && canShowInteractiveChrome && (<div
              className={"pointer-events-none absolute left-0 top-0"}
              style={{
                ...PickerRuntimeScriptTAppAccentConfig,
                transform: `scale(${String(1 / scale)})`,
                transformOrigin: "0 0",
              }}
            >
              {(() => {
                const _Component = ElementPenEditor;
                const _props = {
                  pen: selectionChrome.pen,
                  scale: scale,
                  onPreview: onPenPreview,
                  onCommitStroke: onPenCommit,
                  onGesture: onPenGesture,
                } as const;
                const _key = selectionChrome.pen.tid;
                return <_Component key={_key} {..._props} />;
              })()}
            </div>)}
        </Fragment>,
        slot,
      );
}
export {
  ArtboardFrame,
  ArtboardSelectionChrome,
};
// 保留 install（spec 例外 ④ 宿主 API：访问宿主 API document、window、performance 等；并调用 useToast、useArtboardPreviewLifecycle 等、读取 reactCanvasShape、emptyArtboardErrors 等）
export function installCanvasArtboardFrame(): () => void {
  return () => {
    ArtboardFrame = (0, reactCanvasShape.memo)(function (
      props: ArtboardFrameProps,
    ) {
      let { showToast: showToast } = useToast(),
        {
          vectorEdit: vectorEdit = false,
          file: previewFile,
          displayTitle: displayTitle,
          title: title,
          live: live = true,
          expanded: expanded = false,
          deviceSafeArea,
          onPagePointer: onPagePointer,
          onPageScroll: onPageScroll,
          playing: playing = false,
          migrated: migrated = false,
          frameless: frameless = false,
          onContentHull: onContentHull,
          box: box,
          boxRowH: boxRowH = 0,
          component: component = false,
          chromeSlot: chromeSlot = null,
          onHostGesture: onHostGesture,
          onTweaksRow: onTweaksRow,
          onTweaksDirty: onTweaksDirty,
          onOpenTweaks: onOpenTweaks,
          canvasScaleRef: canvasScaleRef,
          assets: assets,
          doc: doc,
          editing: editing = false,
          routeForwardedKey: routeForwardedKey,
          onDragEvent: onDragEvent,
          onModifierKey: onModifierKey,
          onBoxEvent: onBoxEvent,
          onPanZoom: onPanZoom,
          onRepeatRefused: onRepeatRefused,
          pointerInert: pointerInert = false,
          keyboardInert: keyboardInert = false,
          inertFrame: inertFrame = false,
          onPreviewClick: onPreviewClick,
          panelMounted: panelMounted,
          gripless: gripless = false,
          readOnly: readOnly = false,
          frameArmed: frameArmed,
          editable: editable,
          onHandle: onHandle,
          onPreviewDropNotice: onPreviewDropNotice,
          onReadyGen: onReadyGen,
          dsVarNames: dsVarNames,
          onDefinedVars: onDefinedVars,
          onBlockedChange: onBlockedChange,
          onProblemsChange: onProblemsChange,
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
          onOpenFile: onOpenFile,
          onPasteImages: onPasteImages,
          onDropVideos: onDropVideos,
          onPointerPresence: onPointerPresence,
          onPointerAt: onPointerAt,
          onHistoryPush: onHistoryPush,
          onModelReparsed: onModelReparsed,
          onHistoryApply: onHistoryApply,
          onHistoryRevoke: onHistoryRevoke,
          onHistoryDrop: onHistoryDrop,
          onTweakEdit: onTweakEdit,
          sessionEpoch: sessionEpoch,
          actionsRef: actionsRef,
          onSelection: onSelection,
          onSelectionSeq: onSelectionSeq,
          onGestureStream: onGestureStream,
          onTextEditState: onTextEditState,
          onTextEditEnded: onTextEditEnded,
          keyboardSkipsContent: keyboardSkipsContent,
          artboardSettings: artboardSettings,
          canvasObject: canvasObject,
          outlineArtboards: outlineArtboards,
          presentPropsTick: presentPropsTick,
          onPresentPropsHandled: onPresentPropsHandled,
          placeRequest: placeRequest,
          onPlaceHandled: onPlaceHandled,
        } = props,
        showInlineTweakControls = false;
      const mediaSinkRef: { current: ((chrome: SelectionChrome | null) => void) | null } = (0, reactCanvasShape.useRef)(null);
      const activeMediaRef = (0, reactCanvasShape.useRef)(null);
      const {
        iframeRef, srcdoc, readyGeneration, displayedGeneration, frameReady, scheduledToBoot,
        canEditPreview, previewLoadError, previewBlockedReason, artboardErrors, setArtboardErrors,
        attachIframe, onFrameLoad, rebuildPreview, releaseFrame, previewBoot, handlePreviewFailure,
        isCanvasReady, isCanvasBlocked, hotUpdateState,
      } = useArtboardPreviewLifecycle({
        previewFile, doc, assets, live, editable, frameArmed, frameless, onModelReparsed,
        shouldHoldRebuild: () => frameHoldRef.current.holdFrame?.("rebuild") === true,
        clearPendingAdoptions: () => clearPendingAdoptions(),
        syncBeforeCompile: (file) => componentSessionRef.current.adoptExternal?.(file),
        readEditingSession: () => componentSessionRef.current,
        updateBootProperties: (metadata) => tweakProperties.lifecycleCallbacks.onDcBooted(metadata),
        pushDirtyModel() {
          if (resolveComponentState(artboardComponentId)?.dirty) {
            componentSessionRef.current.pushLive(artboardComponentId);
          }
        },
      });
      const hasLoadState = "loadState" in doc;
      const { tweakProperties, tweakPropertiesRef, tweaksBridge, setTweaks } = useArtboardTweakSession({
        file: previewFile, iframeRef, readyGeneration, canEditPreview, hasLoadState,
        readEditingSession: () => componentSessionRef.current, onRow: onTweaksRow,
        onDirty: onTweaksDirty, onEdit: onTweakEdit,
      });
      let textEditStateCallbackRef = (0, reactCanvasShape.useRef)(onTextEditState);
      textEditStateCallbackRef.current = onTextEditState;
      (0, reactCanvasShape.useEffect)(() => {
        panelMounted || textEditStateCallbackRef.current?.(previewFile, null);
      }, [panelMounted, previewFile]);
      (0, reactCanvasShape.useEffect)(() => {
        textEditStateCallbackRef.current?.(previewFile, null);
      }, [displayedGeneration, previewFile]);
      useArtboardFrameMessages({
        file: previewFile,
        iframeRef,
        panelMounted,
        readOnly,
        canEditPreview,
        editing,
        frameless,
        box,
        onRecoveryMessage: handlePreviewFailure,
        onBooted: previewBoot.acceptBoot,
        setArtboardErrors,
        onPreviewDropNotice,
        onPreviewClick,
        onModifierKey,
        onBoxEvent,
        onDragEvent,
        onPanZoom,
        onRepeatRefused,
        onTextEditState,
        onLocalEdit,
        onChrome(event, bounds) {
          const chrome = acceptSelectionChrome(event, bounds, griplessRef.current);
          mediaSinkRef.current?.(chrome);
        },
        onCropRequest: (tid) => requestCropFromPreview(tid),
        onContentHull,
        onGestureStream,
        onSelection,
        onSelectionSeq,
      });
      const [sessionEpochState, setSessionEpoch] = (0, reactCanvasShape.useState)(0);
      usePreviewHotUpdates({
        file: previewFile,
        iframe: iframeRef,
        files: () => doc.content().files,
        ...hotUpdateState,
        onStylesheetsSettled: () => setSessionEpoch((count: number) => count + 1),
      });
      const {
        frameHoldRef, frameUpdateCountRef, modelRuntime, componentSessionRef, clearPendingAdoptions,
      } = useArtboardEditSession({
        file: previewFile, hasLoadState, panelMounted, canEditPreview, editing, sessionEpoch,
        onLocalEdit, onHistoryPush, onModelReparsed, showToast,
      });
      let { installGen: installGeneration } = useArtboardRuntimeInstallation(
        iframeRef,
        readyGeneration,
        panelMounted,
        true,
        false,
        false,
        readOnly,
      );
      (0, reactCanvasShape.useEffect)(() => {
        if (installGeneration === 0) return;
        let previewHandle = createPreviewHandle(
          iframeRef.current,
        );
        if (previewHandle) {
          setPickerInteractive(
            previewHandle,
            expanded ? "scroll" : playing ? "play" : true,
          );
          let canvasScale = canvasScaleRef?.current;
          canvasScale !== undefined &&
            canvasScale !== 1 &&
            setPickerHostScale(previewHandle, canvasScale);
        }
      }, [installGeneration, canvasScaleRef, expanded, playing]);
      (0, reactCanvasShape.useEffect)(() => {
        if (!expanded || readyGeneration === 0 || (!onPagePointer && !onPageScroll)) return;
        let contentWindow = iframeRef.current?.contentWindow;
        if (contentWindow)
          return (
            observePageScrollAndPointer(
              contentWindow,
              (event: number, pointerOptions: number) =>
                onPagePointer?.(previewFile, event, pointerOptions),
              (event: number, scrollOptions: number) =>
                onPageScroll?.(previewFile, event, scrollOptions),
            ) ?? undefined
          );
      }, [expanded, readyGeneration, previewFile, onPagePointer, onPageScroll]);
      let historyDropRef = (0, reactCanvasShape.useRef)(onHistoryDrop);
      historyDropRef.current = onHistoryDrop;
      let handleHistoryDrop = (0, reactCanvasShape.useCallback)(
          (historyState: Parameters<NonNullable<ArtboardFrameProps["onHistoryDrop"]>>[1]) => historyDropRef.current?.(previewFile, historyState),
          [previewFile],
        ),
        panelMountedRef = (0, reactCanvasShape.useRef)(panelMounted),
        griplessRef = (0, reactCanvasShape.useRef)(gripless);
      griplessRef.current = gripless;
      panelMountedRef.current = panelMounted;
      let artboardComponentId = (0, reactCanvasShape.useMemo)(
          () => artboardComponentName(previewFile),
          [previewFile],
        ),
        resolveComponentState = (0, reactCanvasShape.useCallback)(
          (componentName: string) => {
            if (componentName !== artboardComponentId) return null;
            let componentState = componentSessionRef.current.state(componentName);
            return componentState && componentState.path === previewFile ? componentState : null;
          },
          [artboardComponentId, previewFile],
        ),
        readAttributes = (0, reactCanvasShape.useCallback)(
          (componentName: string, attributeOptions: number) => {
            let componentState = resolveComponentState(componentName);
            return !componentState || !componentState.model.element(attributeOptions)
              ? null
              : componentState.model.attributes(attributeOptions);
          },
          [resolveComponentState],
        ),
        listKindOf = (0, reactCanvasShape.useCallback)(
          (componentName: number) =>
            getTextListKind(
              // 保持原实现：元素缺失时与原来一样在读取标签名时抛错。
              resolveComponentState(artboardComponentId)?.model.element(componentName)!,
            ),
          [resolveComponentState, artboardComponentId],
        ),
        ensureModel = (0, reactCanvasShape.useCallback)(
          (componentName: string) => {
            componentName === artboardComponentId && componentSessionRef.current.ensureModel(componentName);
          },
          [artboardComponentId],
        ),
        outlineRef: { current: Promise<unknown> | null } = (0, reactCanvasShape.useRef)(null),
        ensureOutline = (0,
        reactCanvasShape.useCallback)(() => {
          let activeOutline = outlineRef.current;
          if (activeOutline) return activeOutline;
          let componentState = componentSessionRef.current
            .ensureModel(artboardComponentId)
            .then(
              (componentModelState: { model: { outline(): unknown } } | null) =>
                componentModelState ? componentModelState.model.outline() : null,
            )
            .finally(() => {
              outlineRef.current === componentState && (outlineRef.current = null);
            });
          outlineRef.current = componentState;
          return componentState;
        }, [artboardComponentId]),
        readInlineStyle = (0, reactCanvasShape.useCallback)(
          (componentName: string, styleName: number, styleContext: string) => {
            let componentState = resolveComponentState(componentName);
            return !componentState || !componentState.model.element(styleName)
              ? null
              : (componentState.model.inlineStyleValue(styleName, styleContext) ?? null);
          },
          [resolveComponentState],
        );
      const { removeSelection, duplicateSelection, walkSelectionTids, nudgeSelection, flipRead, flipSelection } =
        useArtboardSelectionCommands({ artboardComponentId, previewFile, iframeRef, componentSessionRef });
      const {
        pageFill, setPageFill, setStylePropsPerTid, setSpacingStyles, beginStyleGesture, endStyleGesture,
        applyStyleEdit, setStyleProperty, replayStyleEdit,
      } = useArtboardStyleCommands({
        artboardComponentId, previewFile, componentSessionRef, resolveComponentState,
      });
      const {
        selectedMediaRef,
        setSelectedMedia,
        readCropState,
        finishCropRef,
        toggleCrop,
        readCropEnabled,
        cropModel,
        acceptSelectionChrome,
        requestCropFromPreview,
      } = useArtboardCrop({
        previewFile,
        iframeRef,
        artboardComponentId,
        activeMediaRef,
        resolveComponentState,
        hasObjectViewBox: (tid) => Boolean(componentSessionRef.current
          .state(artboardComponentId)?.model.inlineStyleValue(tid, "object-view-box")),
        applyStyleEdit,
        setStyleProperty,
        showToast,
        canEdit: canEditPreview === true && !readOnly,
        displayedGeneration,
        panelMounted,
        onHostGesture,
        startSideGesture: (direction, event, context) => cropGestureRef.current(direction, event, context),
      });
      const { describeSelectionTids, describeTids, holdsDeck, pageFonts, pageCensus } =
        useArtboardContentReaders({ artboardComponentId, iframeRef, frameUpdateCountRef, resolveComponentState });
      const { insertHtml, insertLayerAt, insertAtPoint } = useArtboardInsertion({
        artboardComponentId, previewFile, componentSessionRef, resolveComponentState, iframeRef,
      });
      const { swapImageAttrs, replaceImageFor, videoElement, videoKey, replaceVideoFor } = useArtboardMediaCommands({
        artboardComponentId, previewFile, componentSessionRef, resolveComponentState, finishCropRef, iframeRef,
      });
      const {
        readTextTids, pickAt, pickIn, setShownSelection, clearLabelPart, hostDrag, cancelBox, armedByClick,
        textPlacing, formatCommand, startTextEdit,
      } = useArtboardPickerSelection({ iframeRef, componentSessionRef, artboardComponentId });
      const {
        moveStart, moveMove, moveCancel, moveSettle, moveEnd, stageIsEmpty,
        isFreeCanvas, moveHost, moveExit, moveReturn, moveTouch, dropPlanAt, dropPlanClear,
      } = useArtboardPickerMoves({ iframeRef, componentSessionRef, artboardComponentId, resolveComponentState });
      const { moveElements, landTravellers, removeElements } = useArtboardElementMoves({
        iframeRef, componentSessionRef, artboardComponentId, previewFile, resolveComponentState,
      });
      const {
        getUndoDepth, getUndoFloor, getRedoDepth, trimUndoHistoryForComponent,
        dropRedoHistory, flushPendingWrites, applyHistoryEntry,
      } = useArtboardHistory({
        artboardComponentId, previewFile, componentSessionRef, resolveComponentState,
        tweakPropertiesRef, panelMountedRef, frameHoldRef, onHistoryApply, onHistoryDrop,
      });
      const { copySelectionHtml, readPickerProperties, copyAllEditableElements, canCopyElement } =
        useArtboardSelectionClipboard({
          artboardComponentId, previewFile, iframeRef, componentSessionRef, resolveComponentState,
          tweakPropertiesRef, isCanvasReady,
        });
      const { serializeCurrentModel, commitModelSerialization } = useArtboardModelSerialization({
        artboardComponentId, previewFile, componentSessionRef,
      });
      (0, reactCanvasShape.useEffect)(
        () => (
          onHandle(previewFile, {
            file: previewFile,
            askTemplate: serializeCurrentModel,
            askCommit: commitModelSerialization,
            previewFrameRef: iframeRef,
            isReady: isCanvasReady,
            isBlocked: isCanvasBlocked,
            rebuild: rebuildPreview,
            readAttrs: readAttributes,
            listKindOf: listKindOf,
            readInlineStyle: readInlineStyle,
            ensureModel: ensureModel,
            ensureOutline: ensureOutline,
            applyHistory: applyHistoryEntry,
            undoDepth: getUndoDepth,
            undoFloor: getUndoFloor,
            redoDepth: getRedoDepth,
            cutUndo: trimUndoHistoryForComponent,
            dropRedo: dropRedoHistory,
            flushPending: flushPendingWrites,
            hasPendingEdits: () =>
              componentSessionRef.current.anyDirty() ||
              componentSessionRef.current.anyWriteInFlight(),
            setTweaks: setTweaks,
            pickAt: pickAt,
            textTids: readTextTids,
            pickIn: pickIn,
            setShownSelection: setShownSelection,
            clearLabelPart: clearLabelPart,
            hostDrag: hostDrag,
            cancelBox: cancelBox,
            armedByClick: armedByClick,
            textPlacing: textPlacing,
            moveStart: moveStart,
            moveMove: moveMove,
            moveEnd: moveEnd,
            moveCancel: moveCancel,
            moveSettle: moveSettle,
            moveElements: moveElements,
            stageIsEmpty: stageIsEmpty,
            isFreeCanvas: isFreeCanvas,
            moveHost: moveHost,
            moveExit: moveExit,
            moveReturn: moveReturn,
            moveTouch: moveTouch,
            dropPlanAt: dropPlanAt,
            dropPlanClear: dropPlanClear,
            landTravellers: landTravellers,
            removeTravelled: removeElements,
            travellerHtml: canCopyElement,
            pieceContent: copyAllEditableElements,
            serializeSelection: copySelectionHtml,
            renderDefaults: readPickerProperties,
            removeSelection: removeSelection,
            duplicateSelection: duplicateSelection,
            walkTids: walkSelectionTids,
            nudgeSelection: nudgeSelection,
            flipRead: flipRead,
            flipSelection: flipSelection,
            insertHtml: insertHtml,
            insertLayerAt: insertLayerAt,
            swapImageAttrs: swapImageAttrs,
            replaceImageFor: replaceImageFor,
            toggleCrop: toggleCrop,
            replaceVideoFor: replaceVideoFor,
            videoKey: videoKey,
            videoEl: videoElement,
            pageFill: pageFill,
            setPageFill: setPageFill,
            setStylePropsPerTid: setStylePropsPerTid,
            beginStyleGesture: beginStyleGesture,
            endStyleGesture: endStyleGesture,
            describeTids: describeTids,
            viewEntries: describeSelectionTids,
            formatCommand: formatCommand,
            startTextEdit: startTextEdit,
            pageFonts: pageFonts,
            holdsDeck: holdsDeck,
            pageCensus: pageCensus,
          }),
          () => onHandle(previewFile, null)
        ),
        [
          previewFile,
          rebuildPreview,
          readAttributes,
          listKindOf,
          readInlineStyle,
          ensureModel,
          ensureOutline,
          applyHistoryEntry,
          getUndoDepth,
          getUndoFloor,
          getRedoDepth,
          trimUndoHistoryForComponent,
          dropRedoHistory,
          setTweaks,
          pickAt,
          readTextTids,
          pickIn,
          setShownSelection,
          clearLabelPart,
          hostDrag,
          cancelBox,
          armedByClick,
          textPlacing,
          moveStart,
          moveMove,
          moveEnd,
          moveCancel,
          moveSettle,
          moveElements,
          stageIsEmpty,
          isFreeCanvas,
          moveHost,
          moveExit,
          moveReturn,
          moveTouch,
          dropPlanAt,
          dropPlanClear,
          landTravellers,
          removeElements,
          canCopyElement,
          copyAllEditableElements,
          copySelectionHtml,
          readPickerProperties,
          removeSelection,
          duplicateSelection,
          walkSelectionTids,
          nudgeSelection,
          flipRead,
          flipSelection,
          insertHtml,
          insertLayerAt,
          swapImageAttrs,
          replaceImageFor,
          toggleCrop,
          replaceVideoFor,
          videoKey,
          videoElement,
          pageFill,
          setPageFill,
          setStylePropsPerTid,
          beginStyleGesture,
          endStyleGesture,
          describeTids,
          describeSelectionTids,
          formatCommand,
          pageFonts,
          holdsDeck,
          pageCensus,
          serializeCurrentModel,
          commitModelSerialization,
        ],
      );
      let onHandleRef = (0, reactCanvasShape.useRef)(onHandle);
      onHandleRef.current = onHandle;
      (0, reactCanvasShape.useEffect)(
        () => () => onHandleRef.current(previewFile, null, true),
        [previewFile],
      );
      (0, reactCanvasShape.useEffect)(() => {
        readyGeneration > 0 && onReadyGen?.(previewFile, readyGeneration);
      }, [readyGeneration]);
      let [definedVariables, setDefinedVariables] = (0,
      reactCanvasShape.useState)(undefined) as [Set<string> | undefined, (next: Set<string> | undefined | ((previous: Set<string> | undefined) => Set<string> | undefined)) => void];
      (0, reactCanvasShape.useEffect)(() => {
        panelMounted && setSessionEpoch((observedVariables: number) => observedVariables + 1);
      }, [panelMounted]);
      (0, reactCanvasShape.useEffect)(() => {
        const variableNames = dsVarNames as string[] | undefined;
        if (!variableNames || variableNames.length === 0) {
          setDefinedVariables(undefined);
          return;
        }
        if (readyGeneration === 0) return;
        let previewHandle = createPreviewHandle(
          iframeRef.current,
        );
        if (previewHandle)
          return observePickerCssVariables(
            previewHandle,
            variableNames,
            (nextVariables: Set<string>) =>
              setDefinedVariables(
                (previousVariables?: Set<string>) =>
                  sameStringSet(previousVariables, nextVariables) ? previousVariables : nextVariables,
              ),
          );
      }, [readyGeneration, dsVarNames, sessionEpochState]);
      (0, reactCanvasShape.useEffect)(
        () => (
          onDefinedVars?.(previewFile, definedVariables),
          () => onDefinedVars?.(previewFile, undefined)
        ),
        [previewFile, definedVariables, onDefinedVars],
      );
      let previewBlocked = previewLoadError != null || previewBlockedReason != null;
      (0, reactCanvasShape.useEffect)(() => {
        onBlockedChange?.(previewFile, previewBlocked);
      }, [previewBlocked]);
      let problemsChangeRef = (0, reactCanvasShape.useRef)(onProblemsChange);
      problemsChangeRef.current = onProblemsChange;
      (0, reactCanvasShape.useEffect)(() => {
        problemsChangeRef.current?.(
          previewFile,
          artboardLoadErrorMessages(previewBlockedReason, previewLoadError, artboardErrors),
        );
      }, [previewFile, previewBlockedReason, previewLoadError, artboardErrors]);
      (0, reactCanvasShape.useEffect)(
        () => () =>
          problemsChangeRef.current?.(previewFile, emptyArtboardErrors),
        [previewFile],
      );
      let previewEditEnabled = canEditPreview && !panelMounted && editing,
        interactiveFrame = (panelMounted === true || previewEditEnabled === true) && frameReady;
      (0, reactCanvasShape.useEffect)(() => {
        mediaSinkRef.current?.(null);
      }, [displayedGeneration]);
      (0, reactCanvasShape.useEffect)(() => {
        if (!interactiveFrame) return;
        let previewHandle = createPreviewHandle(
          iframeRef.current,
        );
        previewHandle && repostPickerChrome(previewHandle);
      }, [interactiveFrame, gripless]);
      let handleChromeContextMenu = (event: { preventDefault(): void; stopPropagation(): void; clientX: number; clientY: number }) => {
          if (!chromeSlot || !box) return;
          let previewHandle = createPreviewHandle(
            iframeRef.current,
          );
          if (!previewHandle) return;
          event.preventDefault();
          event.stopPropagation();
          let bounds = chromeSlot.getBoundingClientRect(),
            scale = bounds.width > 0 ? bounds.width / box.w : 1;
          pickerContextMenuAt(
            previewHandle,
            (event.clientX - bounds.left) / scale,
            (event.clientY - bounds.top) / scale,
          );
        };
      const { handleCropPointerDown, handleGripDown } = useArtboardPointerGestures({
        iframeRef,
        chromeSlot,
        box,
        artboardComponentId,
        crop: { activeMediaRef, selectedMediaRef, readCropEnabled, readCropState, setSelectedMedia },
        applyStyleEdit,
        replayStyleEdit,
        onHostGesture,
      });
      const cropGestureRef = (0, reactCanvasShape.useRef)(handleCropPointerDown);
      cropGestureRef.current = handleCropPointerDown;
      let handlePenPreview = (0, reactCanvasShape.useCallback)(
          (point: number, penOptions: string | null) => {
            let previewHandle = createPreviewHandle(
              iframeRef.current,
            );
            previewHandle &&
              pickerPenPreview(previewHandle, point, penOptions);
          },
          [],
        ),
        handlePenCommit = (0, reactCanvasShape.useCallback)(
          (point: number, penOptions: Rectangle, gestureContext: string) => {
            let previewHandle = createPreviewHandle(
              iframeRef.current,
            );
            previewHandle &&
              pickerVectorPreview(
                previewHandle,
                point,
                penOptions,
                gestureContext,
              );
          },
          [],
        ),
        handleGripGesture = (0, reactCanvasShape.useCallback)(
          (gestureEvent: unknown) => onHostGesture?.("element-grip", gestureEvent),
          [onHostGesture],
        );
      (0, reactCanvasShape.useEffect)(() => {
        if (installGeneration === 0) return;
        let ringsPreviewHandle = createPreviewHandle(
          iframeRef.current,
        );
        if (ringsPreviewHandle) {
          setPickerRingsOnly(ringsPreviewHandle, previewEditEnabled);
          return () => {
            let previewHandle = createPreviewHandle(
              iframeRef.current,
            );
            previewHandle && setPickerRingsOnly(previewHandle, false);
          };
        }
      }, [previewEditEnabled, installGeneration, readyGeneration]);
      (0, reactCanvasShape.useEffect)(
        () => () =>
          updateDropGhostDemand(previewFile, 0),
        [previewFile],
      );
      (0, reactCanvasShape.useEffect)(() => {
        if (installGeneration === 0 || !canEditPreview) return;
        let refreshHiddenPickerTags = () => {
          let previewHandle = createPreviewHandle(
            iframeRef.current,
          );
          previewHandle &&
            setPickerHiddenTags(
              previewHandle,
              getHiddenPickerTags(),
            );
        };
        refreshHiddenPickerTags();
        return subscribeHiddenPickerTags(refreshHiddenPickerTags);
      }, [canEditPreview, installGeneration, readyGeneration]);
      (0, reactCanvasShape.useEffect)(() => {
        if (!panelMounted || installGeneration === 0) return;
        let setMeasureMode = (measureEvent: boolean) => {
            let previewHandle = createPreviewHandle(
              iframeRef.current,
            );
            previewHandle && setPickerMeasure(previewHandle, measureEvent);
          },
          setDeepSelection = (enabled: boolean) => {
            let previewHandle = createPreviewHandle(
              iframeRef.current,
            );
            previewHandle && setPickerDeepSelection(previewHandle, enabled);
          },
          handleModifierKey = (keyboardEvent: KeyboardEvent) => {
            keyboardEvent.key === "Alt" &&
              !keyboardEvent.repeat &&
              setMeasureMode(keyboardEvent.type === "keydown");
          },
          handleWindowBlur = () => {
            document.hasFocus() || setMeasureMode(false);
          };
        window.addEventListener("keydown", handleModifierKey, true);
        window.addEventListener("keyup", handleModifierKey, true);
        window.addEventListener("blur", handleWindowBlur);
        let unsubscribeModifierHeld = subscribePrimaryModifierHeld(
          setDeepSelection,
        );
        getPrimaryModifierHeld() && setDeepSelection(true);
        return () => {
          window.removeEventListener("keydown", handleModifierKey, true);
          window.removeEventListener("keyup", handleModifierKey, true);
          window.removeEventListener("blur", handleWindowBlur);
          unsubscribeModifierHeld();
          setMeasureMode(false);
          setDeepSelection(false);
        };
      }, [panelMounted, installGeneration, readyGeneration]);
      const focusSpacingTarget = (0, reactCanvasShape.useCallback)((tid: number) => {
        const actions = actionsRef.current as {
          openProps(): void;
          selectTid(tid: number): void;
        } | null;
        actions?.openProps();
        actions?.selectTid(tid);
      }, []);
      const measureKey = (value: ChromeMeasure | null) => value && Array.isArray(value.lines) && Array.isArray(value.labels)
        ? JSON.stringify([
          value.lines.map((line) => [Math.round(line.x1), Math.round(line.y1), Math.round(line.x2), Math.round(line.y2)]),
          value.labels.map((label) => label.text),
        ])
        : "";
      const remeasureSpacing = (0, reactCanvasShape.useCallback)(async (pair: [number, number | null], beforeMeasure?: ChromeMeasure) => {
        const frame = iframeRef.current;
        if (!frame) return null;
        const preview = createPreviewHandle(frame);
        const beforeKey = beforeMeasure ? measureKey(beforeMeasure) : "";
        const deadline = performance.now() + 600;
        let latest = null;
        while (performance.now() < deadline) {
          await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
          latest = await remeasurePickerSpacing(preview, pair);
          if (!beforeKey || measureKey(latest) !== beforeKey) return latest;
        }
        return latest;
      }, []);
      const hasSetSafeArea = (0, reactCanvasShape.useRef)(false);
      function updateSafeArea(frame: HTMLIFrameElement | null) {
        if (!expanded && !hasSetSafeArea.current) return;
        const root = frame?.contentDocument?.documentElement;
        if (!root) return;
        setDeviceSafeArea(root, deviceSafeArea);
        hasSetSafeArea.current = expanded;
      }
      (0, reactCanvasShape.useLayoutEffect)(() => {
        updateSafeArea(iframeRef.current);
      }, [expanded, deviceSafeArea, readyGeneration]);

      let editorSessionElement = panelMounted ? (
        <DesignEditorSession
          previewFrameRef={iframeRef}
          projectPath={"appifact"}
          filePath={previewFile}
          exportTitle={title as string}
          active={true}
          readOnly={readOnly}
          canvasTools={!showInlineTweakControls}
          installGen={installGeneration}
          iframeDefinedVars={definedVariables as unknown as ReadonlySet<string>}
          modeOverride={"pro"}
          actionsRef={actionsRef as unknown as EditorSessionProps["actionsRef"]}
          dcProps={tweakProperties}
          tweaksProps={tweaksBridge}
          dcModel={modelRuntime}
          modelEventHandlersRef={frameHoldRef}
          exitGuardRef={exitGuardRef as unknown as EditorSessionProps["exitGuardRef"]}
          textEditOpenRef={textEditOpenRef as unknown as EditorSessionProps["textEditOpenRef"]}
          onFrameFree={releaseFrame}
          settleSessionRef={settleSessionRef as unknown as EditorSessionProps["settleSessionRef"]}
          commitOpenTextEditRef={commitOpenTextEditRef as unknown as EditorSessionProps["commitOpenTextEditRef"]}
          onSessionDirtyChange={onSessionDirtyChange}
          onEditInput={onEditInput ? () => onEditInput(previewFile) : undefined}
          onUndoStack={onUndoStack}
          onToolChange={onToolChange}
          toolResetTick={toolResetTick}
          onHistoryPush={onHistoryPush ? () => onHistoryPush(previewFile) : undefined}
          onHistoryApply={
            onHistoryApply
              ? (historyDirection: Parameters<NonNullable<ArtboardFrameProps["onHistoryApply"]>>[1]) => onHistoryApply(previewFile, historyDirection)
              : undefined
          }
          onHistoryRevoke={onHistoryRevoke ? () => onHistoryRevoke(previewFile) : undefined}
          onHistoryDrop={handleHistoryDrop}
          onOpenFile={onOpenFile}
          onPasteImages={
            onPasteImages &&
            ((imageItems: unknown, pasteOptions: unknown) =>
              onPasteImages(previewFile, imageItems, pasteOptions))
          }
          onDropVideos={
            onDropVideos &&
            ((videoItems: unknown, dropOptions: unknown) =>
              onDropVideos(previewFile, videoItems, dropOptions))
          }
          onPointerPresence={
            onPointerPresence && ((pointerEvent: boolean) => onPointerPresence(previewFile, pointerEvent))
          }
          onPointerAt={
            onPointerAt && ((point: { x: number; y: number }, screenPoint?: unknown) => onPointerAt(previewFile, point, screenPoint))
          }
          onTextEditEnded={onTextEditEnded && (() => onTextEditEnded(previewFile))}
          routeForwardedKey={routeForwardedKey as EditorSessionProps["routeForwardedKey"]}
          artboardSettings={artboardSettings as EditorSessionProps["artboardSettings"]}
          canvasObject={canvasObject}
          outlineArtboards={outlineArtboards as EditorSessionProps["outlineArtboards"]}
          presentPropsTick={presentPropsTick}
          onPresentPropsHandled={onPresentPropsHandled}
          placeRequest={placeRequest as unknown as EditorSessionProps["placeRequest"]}
          onPlaceHandled={onPlaceHandled}
          insertAtPoint={insertAtPoint}
        />
      ) : null;
      return previewBlockedReason != null || previewLoadError != null ? (
        <div
          className={
            "absolute inset-0 z-[15] flex items-center justify-center bg-danger p-4 text-center text-sm text-danger"
          }
          title={
            artboardLoadErrorMessage(previewBlockedReason, previewLoadError) ?? (undefined)
          }
        >
          {uiMessage("canvas.artboardFrame.anErrorOccurred")}
        </div>
      ) : (
        <Fragment>
          {box && tweakProperties.hasProps && expanded && showInlineTweakControls && (<ViewportScaleThreshold
              min={selectionChromeMinimumScale}
            >
              {(isInteractive: boolean) => (
                <ArtboardTweaksRow
                  file={previewFile}
                  dcProps={tweaksBridge}
                  width={box.w}
                  interactive={isInteractive && live && frameReady}
                  keyboardInert={keyboardInert}
                  readonly={!canEditPreview}
                  onOpenTweaks={onOpenTweaks}
                />
              )}
            </ViewportScaleThreshold>)}
          {false}
          {live && frameArmed && srcdoc != null && scheduledToBoot && (<iframe
              key={displayedGeneration}
              ref={attachIframe}
              title={previewFile}
              aria-label={displayTitle}
              tabIndex={
                (keyboardSkipsContent && !expanded && !playing) || keyboardInert ? -1 : undefined
              }
              inert={inertFrame ? true : undefined}
              sandbox={"allow-scripts allow-same-origin"}
              srcDoc={srcdoc}
              onLoad={(event: { currentTarget: HTMLIFrameElement }) => {
                updateSafeArea(event.currentTarget);
                onFrameLoad();
              }}
              className={"min-h-0 w-full flex-1 border-0"}
              style={{
                display: "block",
                pointerEvents: pointerInert ? "none" : undefined,
              }}
            />)}
          {live && (!frameArmed || srcdoc == null || !frameReady) && (<div
              data-testid={"mega-artboard-loading"}
              className={
                "absolute inset-0 z-10 bg-om-bg-canvas"
              }
            >
              {/* MineDesign：载入中的画板显示为骨块（assets/skeleton/skeleton.css），文字只留给读屏 */}
              <span className={"mdn-skel-bone absolute inset-0"} />
              {!frameless && (<span className={"sr-only"}>
                  {uiMessage("canvas.artboardFrame.loading")}
                </span>)}
            </div>)}
          {editorSessionElement}
          <ArtboardSelectionChrome
            slot={chromeSlot}
            live={interactiveFrame}
            interactive={panelMounted === true && canEditPreview === true}
            onGripDown={handleGripDown}
            onContextMenu={handleChromeContextMenu}
            sinkRef={mediaSinkRef}
            crop={cropModel}
            onPenPreview={handlePenPreview}
            onPenCommit={handlePenCommit}
            onPenGesture={handleGripGesture}
            vectorEdit={vectorEdit}
            onSpacingCommit={readOnly ? undefined : setSpacingStyles}
            onSpacingFocusTarget={readOnly ? undefined : focusSpacingTarget}
            onSpacingRemeasure={readOnly ? undefined : remeasureSpacing}
            board={artboardContentSizeDescriptor(
              box,
              boxRowH,
              component,
            )}
          />
        </Fragment>
      );
    });
  };
}
