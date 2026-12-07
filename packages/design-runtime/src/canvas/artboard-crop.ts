import { uiMessage } from "@minedesign/contracts/ui-messages";
import { inlineImagePreview } from "../assets/image-previews";
import { announce } from "../editor/accessibility/announcer";
import { normalizeStyleEdits } from "../editor/css/edit-validation";
import { DcTplAttribute } from "../editor/html/authoring";
import { cropFromObjectStyles, imageCropStyleEdits, MediaObjectCropEvery, MediaObjectCropSupports, MediaObjectCropZoom, ThisBrowserCanTZoomAPictureMessage, YouCanTCropAnyFurtherAtMessage, type ObjectCropStyles } from "../editor/media/object-crop";
import { holdPickerStyle, patchPickerStyle, repostPickerChrome, setPickerScrubbing, unpatchPickerStyle } from "../editor/picker/bridge";
import { CropIsNotAvailableHereForMessage, SessionElementStateGet, SessionElementStateUnloadedTurnedAutoConfig, updateElementSessionState } from "../editor/session/element-state";
import { createPreviewHandle } from "../preview/evaluation";
import { inlineImageUrl } from "../properties/quick-panel-bindings";
import type { ArtboardCropPointerHandler } from "./artboard-pointer-gestures";
import { focusCanvasDocument } from "./focus";
import { parseSelectionChromePayload, type ArtboardBox, type SelectionChrome } from "./frame-payloads";
import { updateDropGhostDemand } from "./working-state";
import { reactCanvasShape } from "./shape";
import type { AnnotationCrop } from "../contracts/canvas";
import type { Size } from "../contracts/geometry";
import type { EditorModelEntry } from "../contracts/editor-model";
import type { SetStateAction } from "react";
import type { ChromeRing, ImageCrop } from "./frame-payloads";

type CropStyleEdits = ReadonlyArray<readonly [string, string | null]>;
interface SelectedMedia {
  tid: number;
  tids: Set<number>;
  token: string;
  el: Element;
  live: AnnotationCrop;
  wrote: string;
  at: { frame: Size; natural: Size };
  closed?: "dropped" | "wrote" | "held";
}
interface SelectedMediaView {
  tid: number;
  live: AnnotationCrop;
  src: string | null;
  noZoom: string | undefined;
}
interface CropModelView {
  tid: number;
  live: AnnotationCrop;
  src: string | null;
  zoomDisabledReason: string | undefined;
  onLive(liveCrop: AnnotationCrop, frame: Size, naturalSize: Size): void;
  onDone(cropState?: boolean): void;
  onGesture(gesture: unknown): void;
  onSideStart: ArtboardCropPointerHandler;
}

interface ArtboardCropOptions {
  previewFile: string;
  iframeRef: { current: HTMLIFrameElement | null };
  artboardComponentId: string;
  activeMediaRef: { current: ChromeRing | null | undefined };
  resolveComponentState(component: string): EditorModelEntry | null;
  hasObjectViewBox(tid: number): boolean;
  applyStyleEdit(element: Element): number;
  setStyleProperty(element: Element, edits: CropStyleEdits): Promise<false | "applied" | "applied-dirty" | "applied-failed" | "refused">;
  showToast(message: string): void;
  canEdit: boolean;
  displayedGeneration: number;
  panelMounted: boolean;
  onHostGesture?: (type: "element-crop", gesture: unknown) => void;
  startSideGesture: ArtboardCropPointerHandler;
}

export function useArtboardCrop({
  previewFile,
  iframeRef,
  artboardComponentId,
  activeMediaRef,
  resolveComponentState,
  hasObjectViewBox,
  applyStyleEdit,
  setStyleProperty,
  showToast,
  canEdit,
  displayedGeneration,
  panelMounted,
  onHostGesture,
  startSideGesture,
}: ArtboardCropOptions) {
  let [selectedMediaSnapshot, setSelectedMedia] = (0, reactCanvasShape.useState)<SelectedMediaView | null>(
      null,
    ),
    selectedMediaRef: { current: SelectedMedia | null } = (0, reactCanvasShape.useRef)(null),
    cropActiveRef: { current: boolean } = (0, reactCanvasShape.useRef)(false),
    lastCropChangeRef: { current: number } = (0, reactCanvasShape.useRef)(0),
    readCropState: () => number | null = (0,
    reactCanvasShape.useCallback)((): number | null => {
      let [selectedMedia, currentState]: [SelectedMedia | null, EditorModelEntry | null] = [selectedMediaRef.current, resolveComponentState(artboardComponentId)],
        cropTid: number = parseInt(
          selectedMedia?.el.getAttribute(DcTplAttribute) ?? "",
          10,
        );
      return selectedMedia &&
        currentState &&
        Number.isSafeInteger(cropTid) &&
        currentState.model.element(cropTid) === selectedMedia.el
        ? cropTid
        : null;
    }, [artboardComponentId, resolveComponentState]);
  let finishCrop: (cropState?: boolean) => void = (0, reactCanvasShape.useCallback)(
      (cropState?: boolean): void => {
        let selectedMedia: SelectedMedia | null = selectedMediaRef.current;
        if (!selectedMedia) return;
        let isCropActive: boolean = readCropState() !== null;
        selectedMediaRef.current = null;
        setSelectedMedia(null);
        updateElementSessionState(previewFile, {
          cropping: null,
        });
        let previewHandle = createPreviewHandle(
          iframeRef.current,
        );
        previewHandle && setPickerScrubbing(previewHandle, false);
        let finishWrite: () => void = (): void => {
            if (previewHandle)
              for (let tid of selectedMedia.tids)
                unpatchPickerStyle(
                  previewHandle,
                  artboardComponentId,
                  [tid],
                  selectedMedia.token,
                );
          },
          normalizedEdits = normalizeStyleEdits(
            imageCropStyleEdits(
              selectedMedia.at.frame,
              selectedMedia.at.natural,
              selectedMedia.live,
            ),
          ),
          didWrite: boolean = JSON.stringify(normalizedEdits) !== selectedMedia.wrote;
        cropState &&
          didWrite &&
          !isCropActive &&
          (announce(
            uiMessage("canvas.artboardFrame.thePictureChangedWhileYou"),
          ),
          showToast(
            uiMessage("canvas.artboardFrame.thePictureChangedWhileYou"),
          ));
        selectedMedia.closed =
          !cropState || !isCropActive ? "dropped" : didWrite ? "wrote" : "held";
        if (selectedMedia.closed !== "wrote") return finishWrite();
        cropActiveRef.current = true;
        activeMediaRef.current = null;
        updateElementSessionState(previewFile, {
          target: null,
        });
        setStyleProperty(selectedMedia.el, normalizedEdits)
          .then((mutationStatus): void => {
            mutationStatus === "applied" || mutationStatus === "applied-dirty"
              ? announce("Cropped.", {
                  ifIdle: true,
                })
              : finishWrite();
          }, finishWrite)
          .finally((): void => {
            cropActiveRef.current = false;
            previewHandle && repostPickerChrome(previewHandle);
          });
      },
      [previewFile, artboardComponentId, readCropState, setStyleProperty, showToast],
    ),
    canEditRef: { current: boolean } = (0, reactCanvasShape.useRef)(canEdit);
  canEditRef.current = canEdit;
  let toggleCrop: (tid: number, isLive?: boolean) => void = (0, reactCanvasShape.useCallback)(
      (tid: number, isLive: boolean = false): void => {
        if (selectedMediaRef.current) return finishCrop(true);
        // 断言依据：activeMediaRef 只在拿到带 media 的选中框时赋值；view 是画板回报里解析好的裁剪样式。
        let activeMedia: (ChromeRing & { media: ImageCrop & { view: ObjectCropStyles } }) | null | undefined = activeMediaRef.current as (ChromeRing & { media: ImageCrop & { view: ObjectCropStyles } }) | null | undefined,
          tagName: string | undefined = resolveComponentState(artboardComponentId)
            ?.model.tagName(tid)
            ?.toLowerCase(),
          previewHandle = createPreviewHandle(
            iframeRef.current,
          );
        if (
          !canEdit ||
          cropActiveRef.current ||
          !previewHandle ||
          !activeMedia?.media ||
          activeMedia.media.tid !== tid ||
          SessionElementStateGet(previewFile).target === null ||
          "off" in SessionElementStateGet(previewFile).target ||
          (tagName !== "img" && tagName !== "video")
        )
          return;
        let element: Element | null | undefined = resolveComponentState(artboardComponentId)?.model.element(tid);
        if (!element) return;
        let { media: media }: { media: ImageCrop & { view: ObjectCropStyles } } = activeMedia,
          cropState: Size = {
            w: activeMedia.w * (1 - media.inset[0] - media.inset[2]),
            h: activeMedia.h * (1 - media.inset[1] - media.inset[3]),
          },
          cropGeometry: AnnotationCrop = MediaObjectCropEvery(
            cropState,
            media,
            cropFromObjectStyles(
              cropState,
              media,
              media.view,
            ),
          );
        isLive
          ? (document.activeElement instanceof HTMLElement &&
              document.activeElement.tagName === "IFRAME" &&
              document.activeElement.blur(),
            window.focus())
          : focusCanvasDocument();
        let cropToken: string = "crop-" + String(Date.now());
        setPickerScrubbing(previewHandle, true);
        patchPickerStyle(
          previewHandle,
          artboardComponentId,
          [tid],
          Object.fromEntries(
            imageCropStyleEdits(
              cropState,
              media,
              cropGeometry,
            ).map(
              ([property, propertyValue]: [string, string | null]): [string, string] => [
                property,
                propertyValue ?? "none",
              ],
            ),
          ),
          cropToken,
        );
        applyStyleEdit(element);
        selectedMediaRef.current = {
          tid: tid,
          tids: new Set([tid]),
          token: cropToken,
          el: element,
          live: cropGeometry,
          wrote: JSON.stringify(
            normalizeStyleEdits(
              imageCropStyleEdits(cropState, media, cropGeometry),
            ),
          ),
          at: {
            frame: cropState,
            natural: {
              w: media.w,
              h: media.h,
            },
          },
        };
        let imageSource: string | undefined =
            resolveComponentState(artboardComponentId)?.model.attributes(tid)?.src,
          supportsCropZoom: string | undefined = MediaObjectCropSupports()
            ? undefined
            : ThisBrowserCanTZoomAPictureMessage();
        setSelectedMedia({
          tid: tid,
          live: cropGeometry,
          src:
            inlineImageUrl(imageSource) ??
            (imageSource !== undefined
              ? inlineImagePreview(imageSource)
              : null),
          noZoom: supportsCropZoom,
        });
        updateElementSessionState(previewFile, {
          cropping: tid,
        });
      },
      [previewFile, artboardComponentId, resolveComponentState, canEdit, finishCrop],
    ),
    readCropEnabled: () => boolean = (0,
    reactCanvasShape.useCallback)((): boolean => {
      let [selectedMedia, previewHandle, currentCropTid]: [SelectedMedia | null, ReturnType<typeof createPreviewHandle>, number | null] = [
        selectedMediaRef.current,
        createPreviewHandle(iframeRef.current),
        readCropState(),
      ];
      return !selectedMedia || !previewHandle || currentCropTid === null
        ? false
        : (currentCropTid === selectedMedia.tid ||
            (unpatchPickerStyle(
              previewHandle,
              artboardComponentId,
              [selectedMedia.tid],
              selectedMedia.token,
            ),
            (selectedMedia.tid = currentCropTid),
            selectedMedia.tids.add(currentCropTid),
            patchPickerStyle(
              previewHandle,
              artboardComponentId,
              [currentCropTid],
              Object.fromEntries(
                imageCropStyleEdits(
                  selectedMedia.at.frame,
                  selectedMedia.at.natural,
                  selectedMedia.live,
                ).map(
                  ([property, propertyValue]: [string, string | null]): [string, string] => [
                    property,
                    propertyValue ?? "none",
                  ],
                ),
              ),
              selectedMedia.token,
            ),
            setSelectedMedia(
              (media: SelectedMediaView | null): SelectedMediaView | null =>
                media && {
                  ...media,
                  tid: currentCropTid,
                },
            ),
            updateElementSessionState(previewFile, {
              cropping: currentCropTid,
            })),
          true);
    }, [previewFile, artboardComponentId, readCropState]),
    readCropEnabledRef: { current: () => boolean } = (0, reactCanvasShape.useRef)(readCropEnabled);
  readCropEnabledRef.current = readCropEnabled;
  let finishCropRef: { current: (cropState?: boolean) => void } = (0, reactCanvasShape.useRef)(finishCrop);
  finishCropRef.current = finishCrop;
  let toggleCropRef: { current: (tid: number, isLive?: boolean) => void } = (0, reactCanvasShape.useRef)(toggleCrop);
  toggleCropRef.current = toggleCrop;
  (0, reactCanvasShape.useEffect)(
    (): (() => void) => (): void => finishCropRef.current(false),
    [],
  );
  (0, reactCanvasShape.useEffect)((): void => {
    canEdit || finishCropRef.current(false);
  }, [canEdit]);
  (0, reactCanvasShape.useEffect)(
    (): (() => void) => (): void => finishCropRef.current(false),
    [displayedGeneration],
  );
  (0, reactCanvasShape.useEffect)((): void => {
    panelMounted !== true && finishCropRef.current(true);
  }, [panelMounted]);
  let cropModel: CropModelView | null = (0, reactCanvasShape.useMemo)(
      (): CropModelView | null =>
        selectedMediaSnapshot && {
          tid: selectedMediaSnapshot.tid,
          live: selectedMediaSnapshot.live,
          src: selectedMediaSnapshot.src,
          zoomDisabledReason: selectedMediaSnapshot.noZoom,
          onLive: (
            liveCrop: AnnotationCrop,
            frame: Size,
            naturalSize: Size,
          ): void => {
            let selectedMedia: SelectedMedia | null = selectedMediaRef.current,
              previewHandle = createPreviewHandle(
                iframeRef.current,
              );
            if (!(!selectedMedia || !previewHandle || !readCropEnabled())) {
              if (
                liveCrop.zoom > selectedMedia.live.zoom &&
                MediaObjectCropZoom(frame, naturalSize, liveCrop)
              ) {
                Date.now() - lastCropChangeRef.current > 2e3 &&
                  announce(
                    YouCanTCropAnyFurtherAtMessage(),
                  );
                lastCropChangeRef.current = Date.now();
                return;
              }
              selectedMedia.live = liveCrop;
              selectedMedia.at = {
                frame: frame,
                natural: naturalSize,
              };
              setSelectedMedia(
                (cropState: SelectedMediaView | null): SelectedMediaView | null =>
                  cropState && {
                    ...cropState,
                    live: liveCrop,
                  },
              );
              holdPickerStyle(
                previewHandle,
                artboardComponentId,
                [selectedMedia.tid],
                Object.fromEntries(
                  imageCropStyleEdits(
                    frame,
                    naturalSize,
                    liveCrop,
                  ).map(
                    ([property, propertyValue]: [string, string | null]): [string, string] => [
                      property,
                      propertyValue ?? "none",
                    ],
                  ),
                ),
                selectedMedia.token,
              );
            }
          },
          onDone: finishCrop,
          onGesture: (gesture: unknown): void =>
            onHostGesture?.("element-crop", gesture),
          onSideStart: startSideGesture,
        },
      [selectedMediaSnapshot, artboardComponentId, readCropEnabled, finishCrop, onHostGesture],
    );
  const lastCropRequest = (0, reactCanvasShape.useRef)(0);
  const lastCropRefusal = (0, reactCanvasShape.useRef)({ reason: "", at: 0 });

  function acceptSelectionChrome(
    event: Record<string, unknown>,
    box: ArtboardBox,
    gripless: boolean,
  ): SelectionChrome {
    const rawChrome = parseSelectionChromePayload(event, box);
    updateDropGhostDemand(previewFile, rawChrome.rings.filter((ring) => ring.k === "busy").length);

    const chrome = parseSelectionChromePayload(event, box, {
      gripless,
      cropTid: selectedMediaRef.current?.tid,
    });
    const selected = chrome.rings.find((ring) => ring.media !== undefined || ring.cropOff !== undefined);
    const media = selected?.media;
    activeMediaRef.current = media ? selected : null;
    const hasUnsupportedZoom = media !== undefined &&
      !MediaObjectCropSupports() &&
      hasObjectViewBox(media.tid);
    updateElementSessionState(previewFile, {
      target: media
        ? hasUnsupportedZoom ? { off: "foreign-zoom" } : { tid: media.tid }
        : selected?.cropOff ? { off: selected.cropOff } : null,
    });
    if (
      selectedMediaRef.current &&
      (!readCropEnabledRef.current() || media?.tid !== selectedMediaRef.current.tid)
    ) finishCropRef.current(true);
    return chrome;
  }

  function requestCropFromPreview(tid: unknown) {
    const hasActivation = navigator.userActivation === undefined || navigator.userActivation.isActive;
    if (
      selectedMediaRef.current ||
      !hasActivation ||
      !Number.isSafeInteger(tid) ||
      SessionElementStateGet(previewFile).selected !== tid ||
      Date.now() - lastCropRequest.current < 500
    ) return;
    lastCropRequest.current = Date.now();

    const { target } = SessionElementStateGet(previewFile);
    if (target !== null && "tid" in target && target.tid === tid) {
      toggleCropRef.current(tid, true);
      return;
    }
    if (!canEditRef.current) return;
    const reason = target !== null && "off" in target
      ? SessionElementStateUnloadedTurnedAutoConfig[target.off]
      : CropIsNotAvailableHereForMessage();
    if (lastCropRefusal.current.reason !== reason || Date.now() - lastCropRefusal.current.at > 5e3) {
      showToast(reason);
    }
    lastCropRefusal.current = { reason, at: Date.now() };
  }

  return {
    selectedMediaRef,
    setSelectedMedia,
    readCropState,
    finishCropRef,
    toggleCrop,
    readCropEnabled,
    cropModel,
    acceptSelectionChrome,
    requestCropFromPreview,
  };
}
