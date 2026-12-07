import { DeviceChromeView } from "../device-chrome-view";
import type { DeviceChromeLayout } from "../device-chrome-layout";
import { ArtboardFocusOverlay } from "../focus-overlay";
import { ArtboardFrame } from "../artboard-frame";
import { ArtboardLayoutGuides } from "../layout-guides";
import { PickerRuntimeScriptTAppAccentConfig } from "../../editor/picker/runtime-script";
import { SelectionRing } from "@minedesign/cds/components/selection-ring";
import { ViewportScaleThreshold, ViewportScale } from "../viewport-store";
import { artboardExportMenuItems } from "../../export/artboard-menu";
import type { FlowExportOptions } from "../../editor/capture/paper-and-scale";
import { artboardOverlayIdPrefixes, shouldPassFileDropThroughOverlay } from "../hit-testing";
import { artboardPositionAnnouncement, AccessibilityAnnouncementsResolvedValue } from "../../editor/accessibility/announcements";
import { artboardRadiusCss } from "../../platform/file-content";
import { artboardTitleHeight, PendingArtboardTitle, PendingArtboardFace } from "../pending-artboards";
import { buttonKeyboardActivation } from "../keyboard-activation";
import { enterArtboardSlot, leaveArtboardSlot, startArtboardRename, pressRenameKey, commitArtboardRename, beginArtboardResize, pressOffloadedPreview, doubleClickFramelessFace, doubleClickArtboardFace, pressArtboardFace, releaseArtboardFace } from "./artboard-slot-events";
import { joinClassNames } from "../../editor/chrome/overlay-state";
import { maxCanvasOverlayZIndex, ArtboardHeaderActions, ArtboardNoticePlane, ArtboardOverlayPlane, CanvasRectVisibility, RunWhenSeen, canvasHandleLabelSize } from "../chrome";
import { pressArtboardTitle } from "./title-press";
import { preventTouchScroll } from "../image-decode-scheduler";
import { renderMenuItems } from "@minedesign/cds/menu/menu";
import { supportsClickPlacement } from "../../editor/tools";
import { type Dynamic } from "../../runtime-types";
import { uiMessage } from "@minedesign/contracts/ui-messages";
import type { Artboard } from "../../contracts/canvas";
import type { Point, Size } from "../../contracts/geometry";
import type { ArtboardSlot } from "./artboard-slot";

type FileAction = (file: string) => void;
type FileCallback = FileAction | undefined;
// 由现有预览和菜单接口接收，视图仅转发。
type ForwardedCallback = ((...args: never[]) => unknown) | undefined;
type ElementRef<T extends HTMLElement = HTMLDivElement> = (element: T | null) => void;
type HoverEvents = Parameters<typeof enterArtboardSlot>[1] & Parameters<typeof leaveArtboardSlot>[1];
type FaceEvents = Parameters<typeof pressArtboardFace>[1];
type FaceReleaseEvents = Parameters<typeof releaseArtboardFace>[1];
type ResizeEvents = Parameters<typeof beginArtboardResize>[2];
type RenameEvents = Parameters<typeof startArtboardRename>[1];

export interface ArtboardSlotViewProps {
  spec: Artboard & { radius?: number | readonly [number, number, number, number] };
  z: number;
  slot: ArtboardSlot;
  view: {
    usesCameraPortal: boolean;
    registerPortalPlacement: (file: string, x: number, y: number) => ElementRef;
    camera: ResizeEvents["camera"] & { stamp: ElementRef<HTMLElement> };
    canEditCanvas: boolean;
    editable: boolean;
    isCanvasInteractive: boolean;
    isCanvasInert: boolean;
    isPhoneCanvas: boolean;
    fullscreenFile: string | null | undefined;
    fullscreenBox: Size | null | undefined;
    deviceChrome?: DeviceChromeLayout | null;
    activeCropElement: string | null | undefined;
    blockedFiles: ReadonlySet<string>;
    artboardPicking: boolean;
    isNotArtboardPicking: boolean;
    armedTool: string | null | undefined;
    isTouchPointer: boolean;
    hasPressedSinceSelection: boolean;
    canvasRootRef: { current: HTMLElement | null };
    getChromeSlotRef: (file: string) => ElementRef;
    options: {
      artboardOverlay?(...args: never[]): unknown;
      guidesVisible?: boolean;
      onPagePointer?(...args: never[]): unknown;
      onPageScroll?(...args: never[]): unknown;
    };
  };
  selection: Pick<FaceEvents, "onSetMoveCommit" | "onFocus" | "selectionRef" | "selectArtboard"> & {
    selectedArtboards: ReadonlySet<string>;
    isMultiSelection: boolean;
    hasMultiGroupSelection: boolean;
    onSelectObjects: (selection: { files: ReadonlySet<string>; notes: ReadonlySet<string> }, mode: "replace" | "toggle") => void;
    onEnterPiece: Parameters<typeof doubleClickFramelessFace>[1]["onEnterPiece"];
  };
  gestures: Pick<HoverEvents, "titleHoverRef" | "setHoveredFile" | "isPointerAboveOtherTitle" | "trackTitleHover">
    & Pick<FaceEvents, "cancelHoverCurtain" | "hasSelectedElements" | "beginElementMove"
      | "beginBoardDragBound" | "onDuplicateObjects" | "pressArtboardCoverBound">
    & Pick<FaceReleaseEvents, "dragSessionRef" | "dragReleaseRef" | "updateBoardDragBound">
    & Pick<ResizeEvents, "manifestRef" | "onManifestChange" | "buildSnapReferenceLines" | "trackHandleDragGestureBound" | "setSnapGuides">
    & Pick<Parameters<typeof doubleClickArtboardFace>[1], "onFaceDoubleClick" | "coverPressRef">
    & Pick<Parameters<typeof pressOffloadedPreview>[1], "armedToolRef" | "activateArtboardPreview">
    & {
      endBoardDragForEvent: (event: { pointerId: number }) => void;
      scheduleHoverCurtain: (file: string, event: Parameters<typeof pressArtboardFace>[0]) => void;
    };
  header: Pick<RenameEvents, "isEventInsideTarget" | "onRenameArtboard" | "renameCancelledRef" | "setRenamingFile"> & {
    renamingFile: string | null;
    entries: ReadonlyMap<string, number>;
    hintId: string;
    keyboardController: (NonNullable<RenameEvents["keyboardController"]> & {
      keys: {
        onEnter(file: string): void;
        onStep: (file: string, direction: "prev" | "next" | "first" | "last") => void;
        onDescend(file: string): void;
        onAscend(file: string): void;
        onLeave(file: string): void;
        holdKey: (file: string) => boolean;
      };
      onTextEditEnded?(...args: never[]): unknown;
    }) | undefined;
    handleArtboardActivate: (file: string, additive: boolean) => void;
    shouldYieldEscape: () => boolean;
    tweakRows: Readonly<Record<string, boolean>> | undefined;
    tweaksOpenFile: string | null;
    onToggleTweaks?(file: string): void;
    onPlayArtboard: ((file: string | null) => void) | undefined;
    onExpandArtboard?(file: string): void;
    artboardProblems: ReadonlyMap<string, readonly unknown[]> | undefined;
    showProblems(file: string): void;
    toggleTweaks(file: string): void;
    togglePlayArtboard(file: string): void;
    expandArtboardBlurred(file: string): void;
  };
  exports: {
    artboardPanel: { file: string; open: boolean } | null;
    manifest: { artboards: readonly Artboard[] };
    exportDisabledReason: string | null | undefined;
    exportRules: FlowExportOptions;
    onExportArtboard?(file: string): void;
    onExportArtboardPdf?(file: string): void;
    onExportArtboardHtmlZip?(file: string): void;
    onExportAllArtboardsPdf?(...args: never[]): unknown;
    onExportSelectedArtboardsPdf?(...args: never[]): unknown;
    handleExportOpenChange(file: string, open: boolean): void;
  };
  preview: {
    stableFrameSize: (spec: Artboard) => Size;
    chromeSlots: ReadonlyMap<string, HTMLElement>;
    expandingFile: string | null;
    streamDragFile: string | null | undefined;
    loadHeaderTheme(file: string): void;
    canvasScaleRef: { current: number };
    assets: import("../../preview/runtime-loading").RuntimeAssets;
    doc: { content(): { files: import("../../preview/asset-rewriting").ProjectFiles } };
    actionsRef: { current: unknown };
    exitGuardRef: { current: unknown };
    textEditOpenRef: { current: unknown };
    settleSessionRef: { current: unknown };
    commitOpenTextEditRef: { current: unknown };
    frameArmed: boolean;
    sessionEpoch: number;
    dsVarNames: unknown;
    toolResetTick: number;
    artboardSettings: unknown;
    canvasObject: unknown;
    outlineWithComponents: unknown;
    presentPropsTick: number;
    placeRequest: { file: string } | null | undefined;
    trackGesture?(...args: never[]): unknown;
    onContentHull?(...args: never[]): unknown;
    onTweaksRow?(...args: never[]): unknown;
    onTweaksDirty?(...args: never[]): unknown;
    onOpenTweaks?(file: string): void;
    openTweaks(file: string): void;
    registerArtboardHandle: (...args: unknown[]) => unknown;
    notifyPreviewDropNotice: (...args: unknown[]) => unknown;
    onHistoryPush?(...args: never[]): unknown;
    onModelReparsed?(...args: never[]): unknown;
    onHistoryApply?(...args: never[]): unknown;
    onHistoryRevoke?(...args: never[]): unknown;
    onHistoryDrop?(...args: never[]): unknown;
    onTweakEdit?(...args: never[]): unknown;
    onSelectionEvent?(...args: never[]): unknown;
    onSelectionSeq?(...args: never[]): unknown;
    handleGestureStream?(...args: never[]): unknown;
    handleTextEditState?(...args: never[]): unknown;
    onArtboardReady?(...args: never[]): unknown;
    onDefinedVars?(...args: never[]): unknown;
    handleBlockedChange?(...args: never[]): unknown;
    onArtboardProblems?(...args: never[]): unknown;
    routeForwardedKey?(...args: never[]): unknown;
    handleDragEvent?(...args: never[]): unknown;
    onBoxEvent?(...args: never[]): unknown;
    handleModifierKey?(...args: never[]): unknown;
    handlePanZoom?(...args: never[]): unknown;
    onRepeatRefused?(...args: never[]): unknown;
    onSessionDirtyChange?(...args: never[]): unknown;
    onEditInput?(...args: never[]): unknown;
    onLocalEdit?(...args: never[]): unknown;
    onUndoStack?(...args: never[]): unknown;
    onToolChange?(...args: never[]): unknown;
    onOpenFile?(file: string): void;
    openFile(file: string): void;
    pasteImages?(...args: never[]): unknown;
    dropVideos?(...args: never[]): unknown;
    handlePointerPresence: (file: string, present: boolean) => void;
    handlePointerAt: (file: string, point: Point) => void;
    onPresentPropsHandled?(...args: never[]): unknown;
    onPlaceHandled?(...args: never[]): unknown;
  };
}

export function ArtboardSlotView({
  spec, z, slot, view, selection, gestures, header, exports, preview,
}: ArtboardSlotViewProps) {
  const {
    isFocused, isSelected, isFrameless, isEntered, isEmptyPieces, isKeyboardInside,
    isComponent, displayTitle, isPlaying, usesFaceOverlay,
    usesSetOverlay, chromeKind, isMountDelayed, canFocusArtboard,
    shouldShowFocusOverlay, aboveDistance, shouldHideTitle, isLive, phoneHeaderTheme,
    hasCoverOverlay, noticeContent,
  } = slot;
  const {
    usesCameraPortal, registerPortalPlacement, camera, canEditCanvas, editable, isCanvasInteractive,
    isCanvasInert, isPhoneCanvas, fullscreenFile, fullscreenBox, deviceChrome, activeCropElement, blockedFiles,
    artboardPicking, isNotArtboardPicking, armedTool, isTouchPointer, hasPressedSinceSelection,
    canvasRootRef, getChromeSlotRef, options,
  } = view;
  const {
    onSetMoveCommit, onFocus, selectionRef, selectArtboard, selectedArtboards, isMultiSelection,
    hasMultiGroupSelection, onSelectObjects, onEnterPiece,
  } = selection;
  const {
    titleHoverRef, setHoveredFile, isPointerAboveOtherTitle, trackTitleHover, cancelHoverCurtain,
    hasSelectedElements, beginElementMove, beginBoardDragBound, onDuplicateObjects,
    pressArtboardCoverBound, dragSessionRef, dragReleaseRef, updateBoardDragBound, manifestRef,
    onManifestChange, buildSnapReferenceLines, trackHandleDragGestureBound, setSnapGuides,
    onFaceDoubleClick, coverPressRef, armedToolRef, activateArtboardPreview, endBoardDragForEvent,
    scheduleHoverCurtain,
  } = gestures;
  const {
    isEventInsideTarget, onRenameArtboard, renameCancelledRef, setRenamingFile, renamingFile, entries,
    hintId, keyboardController, handleArtboardActivate, shouldYieldEscape, tweakRows, tweaksOpenFile,
    onToggleTweaks, onPlayArtboard, onExpandArtboard, artboardProblems, showProblems, toggleTweaks,
    togglePlayArtboard, expandArtboardBlurred,
  } = header;
  const {
    artboardPanel, manifest, exportDisabledReason, exportRules, onExportArtboard, onExportArtboardPdf,
    onExportArtboardHtmlZip, onExportAllArtboardsPdf, onExportSelectedArtboardsPdf,
    handleExportOpenChange,
  } = exports;
  const {
    stableFrameSize, chromeSlots, expandingFile, streamDragFile, loadHeaderTheme, canvasScaleRef,
    assets, doc, actionsRef, exitGuardRef, textEditOpenRef, settleSessionRef, commitOpenTextEditRef,
    frameArmed, sessionEpoch, dsVarNames, toolResetTick, artboardSettings, canvasObject,
    outlineWithComponents, presentPropsTick, placeRequest, trackGesture, onContentHull, onTweaksRow,
    onTweaksDirty, onOpenTweaks, openTweaks, registerArtboardHandle, notifyPreviewDropNotice,
    onHistoryPush, onModelReparsed, onHistoryApply, onHistoryRevoke, onHistoryDrop, onTweakEdit,
    onSelectionEvent, onSelectionSeq, handleGestureStream, handleTextEditState, onArtboardReady,
    onDefinedVars, handleBlockedChange, onArtboardProblems, routeForwardedKey, handleDragEvent,
    onBoxEvent, handleModifierKey, handlePanZoom, onRepeatRefused, onSessionDirtyChange, onEditInput,
    onLocalEdit, onUndoStack, onToolChange, onOpenFile, openFile, pasteImages, dropVideos,
    handlePointerPresence, handlePointerAt, onPresentPropsHandled, onPlaceHandled,
  } = preview;
  const shell = spec.file === fullscreenFile ? deviceChrome : null;
  const ArtboardRoot = "div";
  const TitleRoomMarker = "span";
  const rootProps = {
    ref: usesCameraPortal
      ? registerPortalPlacement(spec.file, spec.x, spec.y)
      : undefined,
    "data-mega-artboard": spec.file,
    "data-mega-selected": isSelected ? "" : undefined,
    className: joinClassNames(
      "absolute",
      canEditCanvas &&
        !isFocused &&
        !isPlaying &&
        fullscreenFile == null &&
        supportsClickPlacement(armedTool) &&
        (blockedFiles.has(spec.file)
          ? "cursor-not-allowed [&_*]:!cursor-not-allowed"
          : armedTool === "text"
            ? "cursor-text [&_*]:!cursor-text"
            : "cursor-crosshair [&_*]:!cursor-crosshair"),
    ),
    style: {
      ...(usesCameraPortal
        ? {
            left: 0,
            top: 0,
            transformOrigin: "0 0",
          }
        : {
            left: spec.x,
            top: spec.y,
          }),
      width: spec.w,
      height: spec.h,
      zIndex:
        activeCropElement === spec.file
          ? 1e6
          : usesCameraPortal && isLive
            ? z + maxCanvasOverlayZIndex
            : z,
      ...(fullscreenFile && fullscreenFile !== spec.file
        ? {
            display: "none",
          }
        : {}),
      ...(fullscreenFile === spec.file && fullscreenBox
        ? {
            width: fullscreenBox.w,
            height: fullscreenBox.h,
          }
        : {}),
    },
    onPointerEnter: (event?: Dynamic): Dynamic => {
      enterArtboardSlot(event, { spec, titleHoverRef, setHoveredFile, isPointerAboveOtherTitle });
    },
    onPointerLeave: (event?: Dynamic): Dynamic => {
      leaveArtboardSlot(event, { spec, aboveDistance, isPointerAboveOtherTitle, trackTitleHover, setHoveredFile });
    },
    children: [
      aboveDistance !== undefined && shouldHideTitle && (
        <ViewportScaleThreshold
          min={artboardTitleHeight(aboveDistance)}
        >
          {(isAboveThreshold?: Dynamic): Dynamic =>
            isAboveThreshold ? null : (
              <TitleRoomMarker hidden={true} data-mega-title-room={""} />
            )
          }
        </ViewportScaleThreshold>
      ),
      fullscreenFile == null && !isFrameless && (
        <div
          data-mega-chrome={"title"}
          data-proto={
            onPlayArtboard != null &&
            !isMountDelayed &&
            (spec.is_interactive === true || isPlaying)
              ? ""
              : undefined
          }
          data-sel={isSelected ? "" : undefined}
          data-covered={hasCoverOverlay ? "" : undefined}
          data-testid={"mega-artboard-title-" + spec.file}
          className={joinClassNames(
            "group/hdr @container/hdr absolute bottom-full left-0 z-30 flex h-6 items-center gap-1.5 [clip-path:inset(-100vmax_0_-100vmax_-8px)] text-xs select-none",
            canEditCanvas ? "cursor-grab" : "cursor-pointer",
            isComponent
              ? "text-pro"
              : isSelected
                ? "text-accent"
                : "text-secondary",
          )}
          ref={camera.stamp}
          style={{
            width: `calc(${spec.w}px * var(--mega-scale))`,
            transform: "scale(var(--mega-inv-scale))",
            transformOrigin: "left bottom",
            marginBottom: "calc(4px * var(--mega-inv-scale))",
          }}
          onPointerDown={(event?: Dynamic): Dynamic => {
            pressArtboardTitle(event, {
              spec, renamingFile, isSelected, canFocusArtboard, isPlaying, artboardPicking,
              selectionRef, onSetMoveCommit, onFocus, onSelectObjects, isEventInsideTarget,
              selectArtboard, hasSelectedElements, beginElementMove, beginBoardDragBound,
            });
          }}
          onPointerMove={(event?: Dynamic): Dynamic =>
            updateBoardDragBound(event, false)
          }
          onPointerUp={(event?: Dynamic): Dynamic =>
            updateBoardDragBound(event, true)
          }
          onPointerCancel={(event?: Dynamic): Dynamic =>
            endBoardDragForEvent(event)
          }
          onDoubleClick={(event?: Dynamic): Dynamic => {
            startArtboardRename(event, {
              spec, isEventInsideTarget, onRenameArtboard, canEditCanvas, renameCancelledRef,
              isKeyboardInside, keyboardController, setRenamingFile,
            });
          }}
        >
          {renamingFile === spec.file ? (<input
              data-mega-chrome={"rename"}
              data-testid={
                "mega-artboard-rename-" + spec.file
              }
              aria-label={uiMessage("canvas.interactionLayer.artboardName")}
              defaultValue={displayTitle}
              autoFocus={true}
              onFocus={(event?: Dynamic): Dynamic =>
                event.currentTarget.select()
              }
              className={
                "min-w-0 flex-1 rounded-sm bg-page px-1 text-primary ring-1 ring-fill-accent outline-none focus-visible:outline-hidden"
              }
              style={{
                font: "inherit",
              }}
              onPointerDown={(event?: Dynamic): Dynamic =>
                event.stopPropagation()
              }
              onKeyDown={(event?: Dynamic): Dynamic => {
                pressRenameKey(event, { renameCancelledRef, setRenamingFile });
              }}
              onBlur={(event?: Dynamic): Dynamic => {
                commitArtboardRename(event, { spec, renameCancelledRef, setRenamingFile, onRenameArtboard });
              }}
            />) : (<ArtboardFocusOverlay
              file={spec.file}
              title={displayTitle}
              name={artboardPositionAnnouncement(
                entries.get(spec.file) ?? -1,
                entries.size,
                displayTitle,
              )}
              hintId={
                canFocusArtboard && keyboardController && !artboardPicking
                  ? hintId
                  : undefined
              }
              selected={isSelected}
              inside={isKeyboardInside}
              testId={"mega-artboard-handle-" + spec.file}
              inert={isCanvasInert}
              onActivate={handleArtboardActivate}
              keys={
                canFocusArtboard && !artboardPicking
                  ? keyboardController?.keys
                  : undefined
              }
              yieldsEscape={shouldYieldEscape}
            />)}
          {isKeyboardInside && renamingFile !== spec.file && (<span
              aria-hidden={"true"}
              data-mega-chrome={"inside-caption"}
              data-testid={
                "mega-artboard-inside-caption-" + spec.file
              }
              className={
                "hidden shrink-0 whitespace-nowrap rounded-sm bg-page px-1 text-[12px] text-secondary ring-1 ring-(--cds-border) peer-focus:block"
              }
            >
              {
                AccessibilityAnnouncementsResolvedValue
              }
            </span>)}
          {!hasCoverOverlay && (<ArtboardHeaderActions
              file={spec.file}
              title={displayTitle}
              inert={isCanvasInert}
              editable={editable}
              tweaks={
                isNotArtboardPicking &&
                onToggleTweaks != null &&
                !isMountDelayed &&
                tweakRows?.[spec.file] === true &&
                renamingFile !== spec.file
              }
              tweaksOpen={tweaksOpenFile === spec.file}
              play={
                isNotArtboardPicking &&
                onPlayArtboard != null &&
                (isPlaying ||
                  (!isMountDelayed &&
                    spec.is_interactive === true)) &&
                renamingFile !== spec.file
                  ? isPlaying
                    ? canEditCanvas
                      ? "edit"
                      : "stop"
                    : "play"
                  : null
              }
              expand={
                isNotArtboardPicking &&
                onExpandArtboard != null &&
                renamingFile !== spec.file
              }
              download={
                isNotArtboardPicking &&
                onExportArtboard != null &&
                !isPhoneCanvas &&
                renamingFile !== spec.file
              }
              exportDisabledReason={exportDisabledReason}
              problem={
                isNotArtboardPicking && !isMountDelayed && renamingFile !== spec.file
                  ? artboardProblems?.get(spec.file)?.[0]
                  : undefined
              }
              onShowProblems={showProblems}
              exportOpen={
                artboardPanel?.open === true &&
                artboardPanel.file === spec.file
              }
              exportItems={
                artboardPanel?.file === spec.file
                  ? renderMenuItems(
                      artboardExportMenuItems(
                        spec.file,
                        manifest.artboards,
                        {
                          onExportArtboard: onExportArtboard,
                          onExportArtboardPdf:
                            onExportArtboardPdf,
                          onExportArtboardHtmlZip:
                            onExportArtboardHtmlZip,
                          onExportAllArtboardsPdf:
                            onExportAllArtboardsPdf,
                          onExportSelectedArtboardsPdf:
                            onExportSelectedArtboardsPdf,
                        },
                        selectedArtboards,
                        exportRules,
                      ),
                    )
                  : null
              }
              onToggleTweaks={toggleTweaks}
              onPlay={togglePlayArtboard}
              onExpand={expandArtboardBlurred}
              onExportOpenChange={handleExportOpenChange}
            />)}
        </div>
      ),
      noticeContent != null && (
        <ArtboardNoticePlane
          w={fullscreenBox?.w ?? spec.w}
          full={true}
          inert={isCanvasInert}
          stamp={camera.stamp}
        >
          {noticeContent}
        </ArtboardNoticePlane>
      ),
      isSelected && fullscreenFile == null && (
        <div
          data-mega-chrome={"resize"}
          data-testid={"mega-artboard-resize-" + spec.file}
          className={
            "pointer-events-none absolute inset-0 z-[29]"
          }
        >
          <ViewportScale>
            {(viewportScale?: Dynamic): Dynamic => (
              <SelectionRing
                frame={{
                  x: 0,
                  y: 0,
                  w: spec.w,
                  h: spec.h,
                }}
                scale={viewportScale}
                state={isMultiSelection ? "member" : "selected"}
                variant={isComponent ? "component" : "object"}
                grips={
                  canEditCanvas &&
                  !isFrameless &&
                  !isMultiSelection &&
                  !(hasMultiGroupSelection && fullscreenFile == null)
                    ? "corners"
                    : "none"
                }
                onResizeStart={(
                  resizeHandle?: Dynamic,
                  pointerEvent?: Dynamic,
                ): Dynamic => {
                  beginArtboardResize(resizeHandle, pointerEvent, {
                    spec, camera, manifestRef, onManifestChange, buildSnapReferenceLines,
                    trackHandleDragGestureBound, setSnapGuides,
                  });
                }}
              />
            )}
          </ViewportScale>
        </div>
      ),
      options.artboardOverlay && (
        <ArtboardOverlayPlane
          a={spec}
          fullscreenFile={fullscreenFile ?? null}
          fullscreenBox={fullscreenBox ?? null}
          rowH={0}
          overlay={options.artboardOverlay}
        />
      ),
      (fullscreenFile == null ||
        (isCanvasInteractive && fullscreenFile === spec.file)) && (
        <div
          ref={getChromeSlotRef(spec.file)}
          data-mega-chrome={"element"}
          className={joinClassNames(
            "pointer-events-none absolute left-0",
            activeCropElement === spec.file ? "z-[31]" : "z-[29]",
          )}
          style={
            fullscreenFile === spec.file && fullscreenBox
              ? {
                  top: 0,
                  width: fullscreenBox.w,
                  height: fullscreenBox.h,
                  ...PickerRuntimeScriptTAppAccentConfig,
                }
              : {
                  top: 0,
                  width: spec.w,
                  height: spec.h,
                  ...PickerRuntimeScriptTAppAccentConfig,
                }
          }
        />
      ),
      hasCoverOverlay && (
        <PendingArtboardTitle
          spec={spec}
          tone={isComponent ? "component" : "arrived"}
          className={"z-30"}
        />
      ),
      shell && (
        <DeviceChromeView
          layout={shell}
          title={displayTitle}
          safeGuides={{
            top: uiMessage("canvas.deviceChrome.safeTop", { size: shell.safeTop }),
            bottom: uiMessage("canvas.deviceChrome.safeBottom", { size: shell.safeBottom }),
          }}
        />
      ),
      <div
        data-testid={"mega-artboard-frame-" + spec.file}
        data-empty-piece={isEmptyPieces || undefined}
        className={joinClassNames(
          "relative flex h-full w-full flex-col overflow-clip",
          isFrameless
            ? isEmptyPieces
              ? "rounded border-[1.5px] border-dashed border-(--cds-text-secondary)"
              : isEntered
                ? "ring-1 ring-app-accent/50"
                : isLive
                  ? canFocusArtboard &&
                    !isSelected &&
                    "hover:ring-1 hover:ring-(--cds-border)/60"
                  : "ring-1 ring-(--cds-border)"
            : "bg-white",
          !isFrameless &&
            !fullscreenBox &&
            !hasCoverOverlay &&
            "shadow-md",
          !isFrameless &&
            !fullscreenBox &&
            !hasCoverOverlay &&
            (fullscreenFile != null || !isSelected) &&
            (isFocused && canFocusArtboard
              ? "ring-1 ring-app-accent/50"
              : isComponent
                ? "ring-1 ring-(--cds-fill-pro)"
                : "ring-1 ring-(--cds-border)"),
        )}
        style={{
          ...PickerRuntimeScriptTAppAccentConfig,
          borderRadius:
            shell ? shell.radius : isFrameless || fullscreenBox
              ? undefined
              : artboardRadiusCss(spec.radius),
        }}
      >
        <ArtboardFrame
          file={spec.file}
          displayTitle={displayTitle}
          title={spec.title}
          live={isLive}
          expanded={spec.file === fullscreenFile}
          deviceSafeArea={shell}
          onPagePointer={options.onPagePointer}
          onPageScroll={options.onPageScroll}
          migrated={false}
          frameless={isFrameless}
          onContentHull={onContentHull}
          box={
            fullscreenFile === spec.file && fullscreenBox
              ? fullscreenBox
              : stableFrameSize(spec)
          }
          component={isComponent}
          chromeSlot={chromeSlots.get(spec.file) ?? null}
          onHostGesture={trackGesture}
          onTweaksRow={onTweaksRow}
          onTweaksDirty={onTweaksDirty}
          onOpenTweaks={onOpenTweaks && openTweaks}
          canvasScaleRef={canvasScaleRef}
          assets={assets}
          doc={doc}
          focused={isFocused}
          editing={canEditCanvas && !isPlaying}
          gripless={
            hasMultiGroupSelection &&
            isFocused &&
            onSetMoveCommit != null &&
            fullscreenFile == null
          }
          panelMounted={canFocusArtboard && isFocused && !isPlaying}
          vectorEdit={armedTool === "vector"}
          playing={isPlaying}
          readOnly={!canEditCanvas || isPlaying}
          frameArmed={frameArmed}
          editable={editable}
          onHandle={registerArtboardHandle}
          onPreviewDropNotice={notifyPreviewDropNotice}
          onHistoryPush={onHistoryPush}
          onModelReparsed={onModelReparsed}
          onHistoryApply={onHistoryApply}
          onHistoryRevoke={onHistoryRevoke}
          onHistoryDrop={onHistoryDrop}
          onTweakEdit={onTweakEdit}
          sessionEpoch={sessionEpoch}
          actionsRef={actionsRef}
          onSelection={onSelectionEvent}
          onSelectionSeq={onSelectionSeq}
          onGestureStream={handleGestureStream}
          onTextEditState={handleTextEditState}
          onTextEditEnded={keyboardController?.onTextEditEnded}
          keyboardSkipsContent={canFocusArtboard && !isEntered}
          onReadyGen={onArtboardReady}
          dsVarNames={dsVarNames}
          onDefinedVars={onDefinedVars}
          onBlockedChange={handleBlockedChange}
          onProblemsChange={onArtboardProblems}
          routeForwardedKey={routeForwardedKey}
          onDragEvent={handleDragEvent}
          onBoxEvent={onBoxEvent}
          onModifierKey={handleModifierKey}
          onPanZoom={handlePanZoom}
          onRepeatRefused={onRepeatRefused}
          onPreviewClick={
            canFocusArtboard || isPlaying ? undefined : selectArtboard
          }
          keyboardInert={isCanvasInert}
          inertFrame={isMountDelayed}
          pointerInert={
            isCanvasInert ||
            expandingFile === spec.file ||
            (streamDragFile != null &&
              streamDragFile !== spec.file) ||
            (canEditCanvas &&
              !isPlaying &&
              armedTool === "note" &&
              fullscreenFile == null) ||
            (canEditCanvas &&
              !(isFocused && (!isFrameless || isEntered)) &&
              !isPlaying &&
              supportsClickPlacement(
                armedTool,
              ) &&
              fullscreenFile == null)
          }
          exitGuardRef={exitGuardRef}
          textEditOpenRef={textEditOpenRef}
          settleSessionRef={settleSessionRef}
          commitOpenTextEditRef={commitOpenTextEditRef}
          onSessionDirtyChange={onSessionDirtyChange}
          onEditInput={onEditInput}
          onLocalEdit={onLocalEdit}
          onUndoStack={onUndoStack}
          onToolChange={onToolChange}
          toolResetTick={toolResetTick}
          onOpenFile={onOpenFile && openFile}
          onPasteImages={pasteImages}
          onDropVideos={dropVideos}
          onPointerPresence={handlePointerPresence}
          onPointerAt={handlePointerAt}
          artboardSettings={
            isFocused ? artboardSettings : undefined
          }
          canvasObject={isFocused ? canvasObject : null}
          outlineArtboards={isFocused ? outlineWithComponents : null}
          presentPropsTick={presentPropsTick}
          onPresentPropsHandled={onPresentPropsHandled}
          placeRequest={
            placeRequest?.file === spec.file
              ? placeRequest
              : null
          }
          onPlaceHandled={onPlaceHandled}
        />
        {options.guidesVisible &&
          spec.guides !== undefined &&
          fullscreenFile == null &&
          !isPlaying && (isLive ? (<ArtboardLayoutGuides
              guides={spec.guides}
              w={spec.w}
              h={spec.h}
            />) : (<CanvasRectVisibility
              rect={spec}
              surfaceRef={canvasRootRef}
            >
              {(isVisible?: Dynamic): Dynamic =>
                isVisible && spec.guides ? (
                  <ArtboardLayoutGuides
                    guides={spec.guides}
                    w={spec.w}
                    h={spec.h}
                  />
                ) : null
              }
            </CanvasRectVisibility>))}
        {(!isLive || isMountDelayed) &&
          !blockedFiles.has(spec.file) && (<CanvasRectVisibility
              rect={spec}
              surfaceRef={canvasRootRef}
            >
              {(isVisible?: Dynamic): Dynamic => (
                <div
                  data-testid={
                    (isLive
                      ? "mega-artboard-open-"
                      : "mega-artboard-offloaded-") +
                    spec.file
                  }
                  ref={
                    isMountDelayed
                      ? preventTouchScroll
                      : undefined
                  }
                  role={"button"}
                  tabIndex={canFocusArtboard ? -1 : 0}
                  inert={
                    (!isVisible && !isMountDelayed) || isCanvasInert
                      ? true
                      : undefined
                  }
                  aria-label={
                    (isMountDelayed ? uiMessage("canvas.interactionLayer.openArtboard") : uiMessage("canvas.interactionLayer.loadArtboard2")) + displayTitle
                  }
                  className={
                    "absolute inset-0 z-10 flex cursor-pointer items-center justify-center overflow-hidden select-none"
                  }
                  style={
                    isLive
                      ? undefined
                      : isPhoneCanvas
                        ? phoneHeaderTheme
                          ? {
                              backgroundColor: phoneHeaderTheme.bg,
                            }
                          : undefined
                        : {
                            backgroundImage:
                              "repeating-linear-gradient(135deg, transparent 0 10px, var(--om-bg-canvas) 10px 20px)",
                          }
                  }
                  onPointerDown={(event?: Dynamic): Dynamic => {
                    pressOffloadedPreview(event, {
                      spec, armedToolRef, supportsClickPlacement, activateArtboardPreview,
                    });
                  }}
                  {...buttonKeyboardActivation(
                    (event?: Dynamic): Dynamic =>
                      activateArtboardPreview(
                        spec.file,
                        event.shiftKey || event.metaKey,
                      ),
                  )}
                  onClick={(event?: Dynamic): Dynamic => {
                    event.detail === 0 &&
                      activateArtboardPreview(
                        spec.file,
                        event.shiftKey || event.metaKey,
                      );
                  }}
                >
                  {isPhoneCanvas && !isLive && !isFrameless && (<RunWhenSeen
                      seen={isVisible}
                      then={(): Dynamic => loadHeaderTheme(spec.file)}
                    />)}
                  {!isLive && (<ViewportScaleThreshold
                      min={
                        isPhoneCanvas
                          ? Math.max(
                              canvasHandleLabelSize
                                .w / spec.w,
                              canvasHandleLabelSize
                                .h / spec.h,
                            )
                          : 0
                      }
                    >
                      {(isScaledUp?: Dynamic): Dynamic =>
                        isScaledUp && (
                          <span
                            ref={camera.stamp}
                            className={joinClassNames(
                              "shrink-0 whitespace-nowrap px-2.5 py-1 text-xs",
                              !phoneHeaderTheme && "text-secondary",
                              isPhoneCanvas
                                ? "opacity-50"
                                : "opacity-[0.15]",
                            )}
                            style={{
                              transform:
                                "scale(var(--mega-inv-scale))",
                              ...(phoneHeaderTheme
                                ? {
                                    color: phoneHeaderTheme.lightInk
                                      ? "#fff"
                                      : "#141413",
                                  }
                                : {}),
                            }}
                          >
                            <span
                              className={
                                "pointer-coarse:hidden"
                              }
                            >
                              {uiMessage("canvas.interactionLayer.clickToLoad")}
                            </span>
                            <span
                              className={
                                "hidden pointer-coarse:inline"
                              }
                            >
                              {isMountDelayed ? (uiMessage("canvas.interactionLayer.tapToOpen")) : (uiMessage("canvas.interactionLayer.tapToLoad"))}
                            </span>
                          </span>
                        )
                      }
                    </ViewportScaleThreshold>)}
                </div>
              )}
            </CanvasRectVisibility>)}
        {shouldShowFocusOverlay && (<div
            data-mega-chrome={chromeKind}
            data-testid={
              artboardOverlayIdPrefixes[chromeKind] +
              spec.file
            }
            className={joinClassNames(
              "absolute inset-0 z-20",
              (isFrameless || isSelected || usesSetOverlay) && canEditCanvas
                ? "cursor-grab"
                : "cursor-pointer",
              (armedTool === "note" ||
                supportsClickPlacement(
                  armedTool,
                )) &&
                fullscreenFile == null &&
                "pointer-events-none",
              shouldPassFileDropThroughOverlay({
                chrome: chromeKind,
                filesDrag: hasPressedSinceSelection,
              }) && "pointer-events-none",
            )}
            {...(isFrameless
              ? {
                  "data-mega-piece": "",
                  role: "button",
                  tabIndex: 0,
                  inert: isCanvasInert ? true : undefined,
                  "aria-label": displayTitle,
                  "aria-pressed": isSelected,
                  ...buttonKeyboardActivation(
                    (event?: Dynamic): Dynamic => {
                      event.key === "Enter" &&
                      isCanvasInteractive &&
                      canEditCanvas &&
                      !event.shiftKey &&
                      !event.metaKey
                        ? onEnterPiece?.(
                            spec.file,
                            spec.w / 2,
                            spec.h / 2,
                          )
                        : selectArtboard(
                            spec.file,
                            event.shiftKey || event.metaKey,
                          );
                    },
                  ),
                  onClick: (event?: Dynamic): Dynamic => {
                    event.detail === 0 &&
                      (isCanvasInteractive &&
                      canEditCanvas &&
                      !event.shiftKey &&
                      !event.metaKey
                        ? onEnterPiece?.(
                            spec.file,
                            spec.w / 2,
                            spec.h / 2,
                          )
                        : selectArtboard(
                            spec.file,
                            event.shiftKey || event.metaKey,
                          ));
                  },
                  onDoubleClick: (event?: Dynamic): Dynamic => {
                    doubleClickFramelessFace(event, { spec, canEditCanvas, onEnterPiece });
                  },
                }
              : {
                  onDoubleClick: (event?: Dynamic): Dynamic => {
                    doubleClickArtboardFace(event, {
                      spec, onFaceDoubleClick, canEditCanvas, isTouchPointer, armedTool,
                      fullscreenFile, coverPressRef,
                    });
                  },
                })}
            onPointerDown={(event?: Dynamic): Dynamic => {
              pressArtboardFace(event, {
                spec, isFrameless, isSelected, usesFaceOverlay, usesSetOverlay, canEditCanvas,
                armedTool, fullscreenFile, onSetMoveCommit, onDuplicateObjects, onFocus,
                selectionRef, dragReleaseRef, cancelHoverCurtain, hasSelectedElements,
                beginElementMove, beginBoardDragBound, selectArtboard, pressArtboardCoverBound,
              });
            }}
            onPointerMove={(event?: Dynamic): Dynamic => {
              updateBoardDragBound(event, false);
              isFrameless || scheduleHoverCurtain(spec.file, event);
            }}
            onPointerUp={(event?: Dynamic): Dynamic => {
              releaseArtboardFace(event, { dragSessionRef, dragReleaseRef, updateBoardDragBound });
            }}
            onPointerCancel={(event?: Dynamic): Dynamic => {
              dragReleaseRef.current = null;
              endBoardDragForEvent(event);
            }}
            onPointerLeave={cancelHoverCurtain}
          />)}
        {hasCoverOverlay && (<PendingArtboardFace
            spec={spec}
            sheen={false}
            className={"z-[16]"}
          />)}
      </div>,
    ],
  } as const;
  return <ArtboardRoot key={spec.file} {...rootProps} />;
}
