import { maxVideosPerDrop } from "../working-state";
import { CanvasWorkingStateHandler } from "../working-state";
import { minImageDimension as minDroppedImageWidth } from "../../platform/file-content";
import { maxAnnotations as annotationLimit } from "../../platform/file-content";
import { maxCanvasItemDimension as maxDroppedImageHeight } from "../../platform/file-content";
import { PlatformFileContentSlice } from "../../platform/file-content";
import { parseAnnotationImageUrl as validatedImageSrc } from "../../platform/file-content";
import { parseAnnotationVideoUrl as validatedVideoSrc } from "../../platform/file-content";
import { afterNextPaint } from "../working-state";
import { announce } from "../../editor/accessibility/announcer";
import { canDecodeRasterImage } from "../../editor/clipboard/image-validation";
import { captureVideoPoster } from "../../editor/media/video-upload";
import { createDropGhost } from "../working-state";
import { createElementEditId } from "../../editor/geometry/snapping";
import { defaultPlacedImageSize } from "../paste-placement";
import { droppedImageLabel } from "../paste-placement";
import { droppedImageMarkup } from "../paste-placement";
import { droppedImagePlacement } from "../paste-placement";
import { emptyBoardSelection, selectionFromBoards, type CanvasSelection } from "../../editor/selection/canvas-selection";
import { fileDropPosition } from "../../editor/insert/drop-targets";
import { imageHeaderDimensions } from "../working-state";
import { imagePlacementRejectionReason } from "../image-placement";
import { isEmbedFrozen } from "../../platform/file-content";
import { isSvgFile } from "../working-state";
import { markDropPerformance } from "../working-state";
import { pngPhysicalDimensions } from "../working-state";
import { positionedVideoHtml } from "../working-state";
import { previewImageFile } from "../working-state";
import { probeVideoFile } from "../../editor/media/video-upload";
import { rasterImageDimensions } from "../working-state";
import { registerHiddenPickerTag } from "../../editor/picker/hidden-tags";
import { safeDroppedImageAltText } from "../paste-placement";
import { trackEmbeddedWrite } from "../../platform/file-content";
import { uiMessage } from "@minedesign/contracts/ui-messages";
import { uiOperation } from "@minedesign/contracts/ui-value";
import { uploadDesignFile, uploadDesignVideo } from "../working-state";
import { type DesignVideoUpload } from "../file-uploads";
import { validateCanvasPlacedImage } from "../image-placement";
import { videoFileTitle } from "../working-state";
import { videoUploadFailureMessage } from "../../editor/media/video-upload";
import { videoUploadRefusal } from "../../editor/media/video-upload";
import type { Artboard, CanvasAnnotation } from "../../contracts/canvas";
import type { Rectangle } from "../../contracts/geometry";
import type { CanvasManifest } from "../manifest-history";
import type { Ref } from "./drag-types";
import type { DragArtboardEntry, DragBox } from "./drag-types";

/** 拖入画布后的目标画板或新内容用的画布位置。 */
type ImageSize = { width: number; height: number };

/** 拖入来源，用于选择用户可见的文案。 */
export type DropSource = "pasted" | "dropped";
type PlacedSize = { w: number; h: number };

/** 新图片上传期间在画布上占位的临时说明。 */
interface PendingPicture {
  key: string;
  x: number;
  y: number;
  w: number;
  h: number;
  url: string;
  page: string;
}

/** 插入画板后等待上传替换的落点。 */
interface DropGhostHandle {
  place(rect: PlacedSize & { x: number; y: number }): void;
  move(x: number, y: number): void;
  cancel(): void;
  landed(): void;
  replaced(): void;
}

/** 新增画布图片说明时的字段；视频还带 poster 对应的 video 地址。 */
interface PlacedCanvasNote {
  kind: "image";
  x: number;
  y: number;
  w: number;
  h: number;
  src: string;
  alt: string;
  page?: string;
  video?: string;
}

/** 图片与视频共用：落点画板、选区快照与画布状态。 */
interface DropCommonDeps {
  readonly focusedFile: Ref<string | null>;
  readonly selection: Ref<CanvasSelection>;
  readonly setSelection: (selection: CanvasSelection) => void;
  readonly artboardEntries: Ref<ReadonlyMap<string, DragArtboardEntry>>;
  readonly showDragToast: (message: string) => void;
  readonly playingFile: Ref<string | null>;
  readonly addAnnotation: Ref<(spec: PlacedCanvasNote, options: { quiet: true }) => string | null>;
  readonly pendingPictures: Ref<PendingPicture[]>;
  readonly findDropArtboard: (x: number, y: number, hint?: string | null) => Artboard | null | undefined;
  readonly canvasTool: Ref<string>;
  readonly clearFramePick: () => void;
  readonly manifest: Ref<CanvasManifest>;
  readonly activePage: Ref<string>;
}

interface ImageDropDeps extends DropCommonDeps {
  readonly setPendingPictures: (update: (pictures: PendingPicture[]) => PendingPicture[]) => void;
  readonly pictureSequence: Ref<number>;
}

type VideoDropDeps = DropCommonDeps;

// video-upload 的恢复签名把 File 写成了 string；这里只收窄调用边界。
const probeDroppedVideo = probeVideoFile as unknown as (file: File) => Promise<VideoProbe>;

/** 用户在拖动期间没有改变选区、工具、聚焦画板与页面时，选中新落下的说明。 */
interface DropSelectionState {
  sel: CanvasSelection;
  tool: string;
  focus: string | null;
  dropped: CanvasSelection | null;
}

type DropTargetResolution =
  | { readonly kind: "ready"; readonly artboard: Artboard | null }
  | { readonly kind: "stop" };

const dropMissingTargetMessages = {
  /** 图片拖到已消失的画板。 */
  image: "canvas.designCanvas.couldNotPlaceImage",
  /** 视频拖到已消失的画板。 */
  video: "canvas.designCanvas.videoArtboardGone",
} as const;

/**
 * 解析拖入文件的落点画板；正在播放的画板不接收，来源画板已消失时提示并停止。
 * 提示文案由调用方按文件类型给出（图片与视频措辞不同）。
 */
function resolveDropTarget(
  deps: DropCommonDeps,
  dropX: number,
  dropY: number,
  targetHint: string | null | undefined,
  missingMessage: string,
): DropTargetResolution {
  const artboard: Artboard | null | undefined = deps.findDropArtboard(dropX, dropY, targetHint);
  if (artboard != null && artboard.file === deps.playingFile.current) {
    deps.showDragToast(
      uiMessage("canvas.designCanvas.nothingAddedThatArtboardIs"),
    );
    return { kind: "stop" };
  }
  if (targetHint != null && !artboard) {
    deps.showDragToast(missingMessage);
    return { kind: "stop" };
  }
  // 运行时保证：落点解析结果允许缺省画板，调用方按可空处理。
  return { kind: "ready", artboard: artboard as Artboard | null };
}

/** 占位幽灵的登记表：一次只结算一次，取消时结算所有未落下的占位。 */
function createGhostBookkeeper(ghosts: DropGhostHandle[]): {
  cancel(): void;
  settle(index: number, action: "cancel" | "landed" | "replaced"): void;
} {
  const pending = new Set(ghosts.keys());
  const settle = (index: number, action: "cancel" | "landed" | "replaced"): void => {
    pending.delete(index) && ghosts[index][action]();
  };
  return {
    settle,
    cancel: (): void => {
      for (const index of [...pending]) settle(index, "cancel");
    },
  };
}

/** 画布上的说明数已到上限时提示并返回 false。 */
function hasCanvasRoom(deps: DropCommonDeps, incomingCount: number): boolean {
  if (
    (deps.manifest.current.annotations ?? []).length +
      deps.pendingPictures.current.length +
      incomingCount >
    annotationLimit
  ) {
    deps.showDragToast(
      uiMessage("canvas.designCanvas.thisCanvasIsAtIts2") +
        String(annotationLimit) +
        ").",
    );
    return false;
  }
  return true;
}

/** 选区仍指向拖动开始时的对象时，把刚落下的说明设为新选区。 */
function adoptCanvasSelection(
  deps: DropCommonDeps,
  state: DropSelectionState,
  pageId: string,
  items: string[],
): CanvasSelection | null {
  if (
    (deps.selection.current === state.sel ||
      deps.selection.current === state.dropped) &&
    deps.canvasTool.current === state.tool &&
    deps.focusedFile.current === state.focus &&
    deps.activePage.current === pageId
  ) {
    // 原实现把说明对象放进 notes 集合（类型标为 id）；保持既有选区数据不变。
    const droppedSelection = selectionFromBoards({
      files: emptyBoardSelection.files,
      notes: new Set(items) as unknown as ReadonlySet<string>,
    });
    deps.selection.current = droppedSelection;
    deps.clearFramePick();
    deps.setSelection(droppedSelection);
    return droppedSelection;
  }
  return state.dropped;
}

/** 图片文件拖入或粘贴到画布或画板时运行：校验尺寸与格式、上传文件、显示占位，再作为画布图片或画板内图片元素插入。 */
export function placeDroppedImages(
  deps: ImageDropDeps,
  files: File[],
  dropX: number,
  dropY: number,
  sourceLabel: DropSource,
  targetHint?: string | null,
): void {
  let cancelGhosts: () => void = (): void => {};
  trackEmbeddedWrite(
    (async (): Promise<void> => {
      const resolved = resolveDropTarget(deps, dropX, dropY, targetHint, uiMessage(dropMissingTargetMessages.image, { source: uiOperation(sourceLabel) }));
      if (resolved.kind === "stop") return;
      const targetArtboard = resolved.artboard;
      const placeInArtboard = (
          naturalSize: ImageSize,
          slotIndex: number,
          artboard: Artboard,
        ): Rectangle =>
          droppedImagePlacement(
            {
              x: dropX,
              y: dropY,
            },
            artboard,
            naturalSize,
            slotIndex,
          );
      const fitCanvasImageSize = (
          naturalSize: ImageSize | null,
          density: number | null,
        ): PlacedSize => {
          const { w: defaultWidth, h: defaultHeight } = defaultPlacedImageSize(naturalSize, density);
          return defaultHeight > maxDroppedImageHeight
            ? {
                w: Math.max(
                  minDroppedImageWidth,
                  Math.round(
                    (defaultWidth * maxDroppedImageHeight) /
                      defaultHeight,
                  ),
                ),
                h: maxDroppedImageHeight,
              }
            : {
                w: defaultWidth,
                h: defaultHeight,
              };
        };
      markDropPerformance("received");
      let headerInfos: { d: ImageSize | null; density: number | null }[] = files.map(
          () => ({
            d: null,
            density: null,
          }),
        );
      const pageId: string = deps.activePage.current;
      const computePlacements = (shouldSkip: (fileIndex: number) => boolean): (Rectangle | null)[] => {
          let slotCounter = 0,
            nextX = 0,
            nextY = 0;
          return files.map(
            (file, fileIndex): Rectangle | null => {
              if (shouldSkip(fileIndex)) return null;
              const naturalDimensions: ImageSize = headerInfos[fileIndex].d ?? {
                width: 320,
                height: 240,
              };
              if (targetArtboard)
                return placeInArtboard(naturalDimensions, slotCounter++, targetArtboard);
              const { w: placedWidth, h: placedHeight } = fitCanvasImageSize(
                naturalDimensions,
                headerInfos[fileIndex].density,
              );
              slotCounter++ === 0 &&
                ([nextX, nextY] = [
                  Math.round(dropX - placedWidth / 2),
                  Math.round(dropY - placedHeight / 2),
                ]);
              const state: Rectangle = {
                x: nextX,
                y: nextY,
                w: placedWidth,
                h: placedHeight,
              };
              nextX += placedWidth + 80;
              return state;
            },
          );
        };
      const ghosts: DropGhostHandle[] = computePlacements(() => false).map(
          (placement): DropGhostHandle =>
            createDropGhost({
              file: targetArtboard?.file ?? null,
              page: pageId,
              ...placement,
            }),
        );
      const { settle: settleGhost, cancel } = createGhostBookkeeper(ghosts);
      cancelGhosts = cancel;
      headerInfos = await Promise.all(
        files.map(async (file): Promise<{ d: ImageSize | null; density: number | null }> => {
          const headerView = await file
            .slice(0, 262144)
            .arrayBuffer()
            .then((buffer): DataView => new DataView(buffer))
            .catch((): null => null);
          return {
            d: isSvgFile(file)
              ? await imageHeaderDimensions(file).catch(
                  (): null => null,
                )
              : headerView &&
                rasterImageDimensions(headerView),
            density:
              headerView && pngPhysicalDimensions(headerView),
          };
        }),
      );
      computePlacements(() => false).forEach(
        (placement, fileIndex) => {
          placement && ghosts[fileIndex].place(placement);
        },
      );
      markDropPerformance("header");
      await afterNextPaint();
      const canDecodeFlags: boolean[] = await Promise.all(
          files.map(
            (file): Promise<boolean> =>
              imagePlacementRejectionReason(file) ==
                null && !isSvgFile(file)
                ? canDecodeRasterImage(file)
                : Promise.resolve(false),
          ),
        );
      const previews: ({ url: string; width: number; height: number } | null)[] = await Promise.all(
          files.map(
            (file, fileIndex) =>
              canDecodeFlags[fileIndex]
                ? previewImageFile(file, {
                    sized: true,
                    head: headerInfos[fileIndex].d,
                  }).catch((): null => null)
                : Promise.resolve(null),
          ),
        );
      const rejections: (string | null)[] = await Promise.all(
          files.map(
            (file, fileIndex) =>
              previews[fileIndex]
                ? Promise.resolve(null)
                : validateCanvasPlacedImage(
                    file,
                    isSvgFile(file)
                      ? undefined
                      : canDecodeFlags[fileIndex],
                  ),
          ),
        );
      await Promise.all(
        files.map(
          async (
            file,
            fileIndex,
          ): Promise<void> => {
            rejections[fileIndex] == null &&
              !previews[fileIndex] &&
              isSvgFile(file) &&
              (previews[fileIndex] = await previewImageFile(
                file,
              ).catch((): null => null));
          },
        ),
      );
      markDropPerformance("gate");
      const dimensionList = headerInfos.map(
          (headerInfo): ImageSize | null => headerInfo.d,
        );
      const densityList = headerInfos.map(
          (headerInfo) => headerInfo.density,
        );
      files.forEach((file, fileIndex) => {
        rejections[fileIndex] == null &&
          !previews[fileIndex] &&
          dimensionList[fileIndex] == null &&
          (rejections[fileIndex] = uiMessage("canvas.designCanvas.tooLargeToPlaceHere"));
      });
      files.forEach((file, fileIndex) => {
        rejections[fileIndex] != null && settleGhost(fileIndex, "cancel");
      });
      computePlacements(
        (fileIndex) => rejections[fileIndex] != null,
      ).forEach((placement, fileIndex) => {
        placement && ghosts[fileIndex].move(placement.x, placement.y);
      });
      const length: number = rejections.filter(
        (rejection) => rejection != null,
      ).length;
      length > 0 &&
        deps.showDragToast(
          length === files.length
            ? uiMessage("canvas.designCanvas.couldNotUseImageFile", { source: uiOperation(sourceLabel) }) +
                (files.length > 1 ? uiMessage("canvas.designCanvas.s") : " \u2014 ") +
                [
                  ...new Set(
                    rejections.filter(
                      (rejection) => rejection != null,
                    ),
                  ),
                ].join("; ") +
                "."
            : String(length) +
                ` of the ${sourceLabel} files couldn't be used as images \u2014 placing the rest.`,
        );
      if (length === files.length) return;
      const placeholderImage = (
          size: ImageSize,
          seed: number,
        ): { url: string; width: number; height: number } => {
          const svgMarkup = `<svg xmlns="http://www.w3.org/2000/svg" width="${size.width}" height="${size.height}" data-seed="${seed}-${Date.now()}"><rect width="100%" height="100%" fill="#e9e7e2"/></svg>`;
          return {
            url: "data:image/svg+xml," + encodeURIComponent(svgMarkup),
            width: size.width,
            height: size.height,
          };
        };
      files.forEach((file, fileIndex) => {
        previews[fileIndex] =
          rejections[fileIndex] != null
            ? null
            : (previews[fileIndex] ??
              placeholderImage(dimensionList[fileIndex]!, fileIndex));
      });
      const uploadAndSwap = (
          artboardHandle: DragArtboardEntry,
          fileIndex: number,
          previewUrl: string,
          editMark: string,
        ): void => {
          const releasePickerTag = registerHiddenPickerTag(
              editMark,
            );
          const clearDropMark = async (): Promise<boolean> => {
              if (!isEmbedFrozen()) {
                await artboardHandle
                  .swapImageAttrs(previewUrl, {
                    "data-dc-drop": null,
                  })
                  .catch((): false => false);
              }
              return false;
            };
          trackEmbeddedWrite(
            uploadDesignFile(
              "appifact",
              null,
              files[fileIndex],
            )
              .then(async ({ src }): Promise<void> => {
                if (isEmbedFrozen()) return;
                (await artboardHandle.swapImageAttrs(previewUrl, {
                  src: src,
                  "data-dc-drop": null,
                })) ||
                  (await clearDropMark(),
                  deps.showDragToast(
                    uiMessage("canvas.designCanvas.imageKeptAsAnEmbedded"),
                  ));
              })
              .catch(
                async (): Promise<boolean> => (
                  await clearDropMark(),
                  deps.showDragToast(
                    uiMessage("canvas.designCanvas.imageUploadFailedPreviewKept", { source: uiOperation(sourceLabel) }),
                  ),
                  false
                ),
              )
              .finally((): void => {
                markDropPerformance("upload");
                releasePickerTag();
              }),
          );
        };
      if (!targetArtboard) {
        const availableSlots = annotationLimit -
          (deps.manifest.current.annotations ?? []).length -
          deps.pendingPictures.current.length;
        if (availableSlots <= 0) {
          cancelGhosts();
          deps.showDragToast(
            uiMessage("canvas.designCanvas.thisCanvasIsAtIts2") +
              String(annotationLimit) +
              ").",
          );
          return;
        }
        const currentPageId = deps.activePage.current;
        const state: DropSelectionState = {
            sel: deps.selection.current,
            tool: deps.canvasTool.current,
            focus: deps.focusedFile.current,
            dropped: null,
          };
        let placedNotes: string[] = [];
        let nextX = 0,
          nextY = 0,
          placedCount = 0,
          pendingUploads = 0;
        const finishUpload = (): void => {
            if (--pendingUploads > 0 || placedNotes.length === 0) return;
            const unplacedCount = placedCount - placedNotes.length;
            const placedSummary =
                placedNotes.length === 1
                  ? uiMessage("canvas.designCanvas.pictureFromImage", { source: uiOperation(sourceLabel) })
                  : `${placedNotes.length} pictures from the ${sourceLabel} images`;
            const unplacedMessage = `${unplacedCount} of the ${sourceLabel} images ${unplacedCount === 1 ? "was" : "were"} not placed.`;
            unplacedCount > 0 && deps.showDragToast(unplacedMessage);
            announce(
              placedSummary +
                (unplacedCount > 0 ? "; " + unplacedMessage.slice(0, -1) : "") +
                (length > 0
                  ? `; ${length} of the ${sourceLabel} files couldn't be used`
                  : ""),
            );
          };
        for (
          let fileIndex = 0;
          fileIndex < files.length && placedCount < availableSlots;
          fileIndex++
        ) {
          const preview = previews[fileIndex];
          if (!preview) continue;
          const naturalSize: ImageSize = dimensionList[fileIndex] ?? {
              width: preview.width,
              height: preview.height,
            };
          const { w: placedWidth, h: placedHeight } = fitCanvasImageSize(
              naturalSize,
              densityList[fileIndex],
            );
          placedCount === 0 &&
            ((nextX = Math.round(dropX - placedWidth / 2)),
            (nextY = Math.round(dropY - placedHeight / 2)));
          const pendingPicture: PendingPicture = {
            key: "pp-" + String(++deps.pictureSequence.current),
            x: nextX,
            y: nextY,
            w: placedWidth,
            h: placedHeight,
            url: preview.url,
            page: currentPageId,
          };
          deps.setPendingPictures((pictures) => [...pictures, pendingPicture]);
          settleGhost(fileIndex, "replaced");
          markDropPerformance("insert");
          const removePendingPicture = (): void => {
              markDropPerformance("upload");
              deps.setPendingPictures(
                (pictures) =>
                  pictures.filter(
                    (picture) => picture !== pendingPicture,
                  ),
              );
            };
          pendingUploads++;
          trackEmbeddedWrite(
            uploadDesignFile(
              "appifact",
              null,
              files[fileIndex],
            ).then(({ src }): void => {
              if (isEmbedFrozen()) return;
              removePendingPicture();
              const uploadedSrc: string | null = validatedImageSrc(src);
              if (uploadedSrc === null) {
                deps.showDragToast(
                  uiMessage("canvas.designCanvas.couldNotPlaceImageHere", { source: uiOperation(sourceLabel) }),
                );
                return finishUpload();
              }
              const createdNote: string | null = deps.addAnnotation.current(
                {
                  kind: "image",
                  x: pendingPicture.x,
                  y: pendingPicture.y,
                  w: placedWidth,
                  h: placedHeight,
                  src: uploadedSrc,
                  alt: PlatformFileContentSlice(
                    droppedImageLabel(
                      files[fileIndex],
                      sourceLabel,
                    ),
                  ),
                  ...(currentPageId === "" ||
                  currentPageId === (deps.manifest.current.pages?.[0]?.id ?? "")
                    ? {}
                    : {
                        page: currentPageId,
                      }),
                },
                {
                  quiet: true,
                },
              );
              if (createdNote === null) {
                finishUpload();
                return;
              }
              placedNotes.push(createdNote);
              state.dropped = adoptCanvasSelection(deps, state, currentPageId, placedNotes);
              finishUpload();
            }).catch((): void => {
              removePendingPicture();
              deps.showDragToast(
                uiMessage("canvas.designCanvas.imageNotPlaced", { source: uiOperation(sourceLabel) }),
              );
              finishUpload();
            }),
          );
          nextX += placedWidth + 80;
          placedCount++;
        }
        cancelGhosts();
        const previewCount = previews.filter(Boolean).length;
        placedCount < previewCount &&
          deps.showDragToast(
            uiMessage("canvas.designCanvas.placingTheFirst") +
              String(placedCount) +
              " \u2014 this canvas is at its limit for notes and shapes (" +
              String(annotationLimit) +
              ").",
          );
        return;
      }
      const entry = deps.artboardEntries.current.get(targetArtboard.file);
      if (!entry) {
        cancelGhosts();
        deps.showDragToast(uiMessage("canvas.designCanvas.couldNotPlaceImage", { source: uiOperation(sourceLabel) }));
        return;
      }
      let index = 0;
      for (let fileIndex = 0; fileIndex < files.length; fileIndex++) {
        const preview = previews[fileIndex];
        if (!preview) continue;
        const naturalSize: ImageSize = dimensionList[fileIndex] ?? {
            width: preview.width,
            height: preview.height,
          };
        const {
            x: left,
            y: top,
            w: width,
          } = placeInArtboard(naturalSize, index, targetArtboard);
        const editMark = createElementEditId(fileIndex);
        const markup = droppedImageMarkup({
            src: preview.url,
            mark: editMark,
            alt: safeDroppedImageAltText(
              droppedImageLabel(files[fileIndex], sourceLabel),
              droppedImageLabel(
                {
                  name: "",
                },
                sourceLabel,
              ),
            ),
            natural: naturalSize,
            left: left,
            top: top,
            w: width,
          });
        if ((await entry.insertHtml(markup, "page")).length === 0) {
          settleGhost(fileIndex, "cancel");
          continue;
        }
        settleGhost(fileIndex, "landed");
        markDropPerformance("insert");
        index++;
        uploadAndSwap(entry, fileIndex, preview.url, editMark);
      }
      cancelGhosts();
      index > 0
        ? announce(
            index +
              (index > 1 ? " images " : " image ") +
              sourceLabel +
              (length > 0
                ? `; ${length} of the ${sourceLabel} files couldn't be used`
                : ""),
          )
        : deps.showDragToast(uiMessage("canvas.designCanvas.couldNotPlaceImage", { source: uiOperation(sourceLabel) }));
    })().finally((): void => cancelGhosts()),
  );
}

/** 视频探测与封面的必要字段。 */
interface VideoProbe {
  width: number;
  height: number;
  duration: number;
  blob?: Blob;
}

/** 视频落进画板时的可用区域（相对目标画板）。 */
interface DropArea {
  x: number;
  y: number;
  w: number;
  h: number;
  sx: number;
  sy: number;
}

/** 视频文件拖入画布或画板时运行：探测视频、生成封面、上传后作为画布视频或画板内视频元素插入，处理数量上限与失败提示。 */
export function placeDroppedVideos(
  deps: VideoDropDeps,
  files: File[],
  dropX: number,
  dropY: number,
  sourceLabel: DropSource,
  targetHint?: string | null,
  slotOffset: number = 0,
  dropArea?: DropArea | null,
): void {
  let cancelGhosts: () => void = (): void => {};
  trackEmbeddedWrite(
    (async (): Promise<void> => {
      const resolved = resolveDropTarget(deps, dropX, dropY, targetHint, uiMessage(dropMissingTargetMessages.video, { source: uiOperation(sourceLabel) }));
      if (resolved.kind === "stop") return;
      const targetArtboard = resolved.artboard;
      if (
        targetArtboard &&
        deps.artboardEntries.current.get(targetArtboard.file)?.isReady() !== true
      ) {
        deps.showDragToast(
          uiMessage("canvas.designCanvas.nothingAddedThatArtboardIsn"),
        );
        return;
      }
      if (targetArtboard && deps.artboardEntries.current.get(targetArtboard.file)?.holdsDeck()) {
        deps.showDragToast(CanvasWorkingStateHandler("artboard"));
        return;
      }
      const values = new Set<string>();
      const reportProblem = (message: string): void => {
          values.add(message);
          deps.showDragToast([...values].join(" "));
        };
      const acceptedFiles = files.filter((file): boolean => {
          const refusal: string | null = videoUploadRefusal(file);
          refusal != null &&
            reportProblem(videoUploadFailureMessage(refusal));
          return refusal == null;
        });
      const uploadFiles = acceptedFiles.slice(
          0,
          maxVideosPerDrop,
        );
      acceptedFiles.length > uploadFiles.length &&
        reportProblem(
          uiMessage("canvas.designCanvas.addingFirstVideos", { count: String(maxVideosPerDrop) }),
        );
      if (uploadFiles.length === 0) return;
      if (!targetArtboard && !hasCanvasRoom(deps, uploadFiles.length)) return;
      markDropPerformance("received");
      const pageId = deps.activePage.current;
      const state: DropSelectionState = {
          sel: deps.selection.current,
          tool: deps.canvasTool.current,
          focus: deps.focusedFile.current,
          dropped: null,
        };
      let nextX: number | null = null;
      const computePlacement = (
          naturalSize: ImageSize,
          slotIndex: number,
        ): Rectangle => {
          if (targetArtboard && dropArea) {
            const placedWidth = Math.round(
                Math.min(naturalSize.width, Math.max(48, dropArea.w * 0.6)),
              );
            const placedHeight = Math.max(
                1,
                Math.round((placedWidth * naturalSize.height) / naturalSize.width),
              );
            const { left, top } = fileDropPosition(
                dropArea,
                slotOffset + slotIndex,
                placedWidth,
                placedHeight,
              );
            return {
              x: left,
              y: top,
              w: placedWidth,
              h: placedHeight,
            };
          }
          if (targetArtboard)
            return droppedImagePlacement(
              {
                x: dropX,
                y: dropY,
              },
              targetArtboard,
              naturalSize,
              slotOffset + slotIndex,
            );
          const defaultSize = defaultPlacedImageSize(
              naturalSize,
              null,
            );
          const { w: canvasWidth, h: canvasHeight } =
              defaultSize.h > maxDroppedImageHeight
                ? {
                    w: Math.max(
                      minDroppedImageWidth,
                      Math.round(
                        (defaultSize.w *
                          maxDroppedImageHeight) /
                          defaultSize.h,
                      ),
                    ),
                    h: maxDroppedImageHeight,
                  }
                : defaultSize;
          const placedX =
              nextX ??
              (slotOffset > 0
                ? Math.round(dropX) + slotOffset * 1280
                : Math.round(dropX - canvasWidth / 2));
          nextX = placedX + canvasWidth + 80;
          return {
            x: placedX,
            y: Math.round(dropY - canvasHeight / 2),
            w: canvasWidth,
            h: canvasHeight,
          };
        };
      const toLocalRect = (rect: Rectangle): Rectangle =>
          targetArtboard && dropArea
            ? {
                ...rect,
                x: rect.x - dropArea.sx,
                y: rect.y - dropArea.sy,
              }
            : rect;
      const ghosts: DropGhostHandle[] = uploadFiles.map(
          (file, fileIndex): DropGhostHandle =>
            createDropGhost({
              file: targetArtboard?.file ?? null,
              page: pageId,
              washless: true,
              ...toLocalRect(
                computePlacement(
                  {
                    width: 320,
                    height: 180,
                  },
                  fileIndex,
                ),
              ),
            }),
        );
      nextX = null;
      const { settle: settleGhost, cancel } = createGhostBookkeeper(ghosts);
      cancelGhosts = cancel;
      const probeResults: (VideoProbe | string)[] = await Promise.all(
          uploadFiles.map(
            (file): Promise<VideoProbe | string> =>
              (targetArtboard
                ? probeDroppedVideo(file)
                : captureVideoPoster(file)
              ).catch((): "probe_timeout" => "probe_timeout"),
          ),
        );
      let index = 0;
      const placements: (Rectangle | null)[] = probeResults.map(
          (probeResult, fileIndex): Rectangle | null => {
            if (typeof probeResult == "string") {
              settleGhost(fileIndex, "cancel");
              reportProblem(videoUploadFailureMessage(probeResult));
              return null;
            }
            const placement = computePlacement(probeResult, index++);
            ghosts[fileIndex].place(toLocalRect(placement));
            return placement;
          },
        );
      placements.some(Boolean) &&
        announce(
          placements.filter(Boolean).length > 1
            ? uiMessage("canvas.designCanvas.uploadingVideos")
            : uiMessage("canvas.designCanvas.uploadingVideo"),
        );
      let landedCount = 0;
      const items: string[] = [];
      for (let fileIndex = 0; fileIndex < uploadFiles.length; fileIndex++) {
        const probeResult = probeResults[fileIndex];
        const placement = placements[fileIndex];
        if (
          probeResult == null ||
          typeof probeResult == "string" ||
          placement == null
        )
          continue;
        let posterSrc: string | null = null;
        if (!targetArtboard) {
          const blob = probeResult.blob;
          posterSrc =
            blob === undefined
              ? null
              : await uploadDesignFile(
                  "appifact",
                  null,
                  new File(
                    [blob],
                    videoFileTitle(uploadFiles[fileIndex]) +
                      ".jpg",
                    {
                      type: "image/jpeg",
                    },
                  ),
                ).then(
                  (uploaded): string | null =>
                    validatedImageSrc(uploaded.src),
                  (): null => null,
                );
          if (isEmbedFrozen()) return;
          if (posterSrc === null) {
            settleGhost(fileIndex, "cancel");
            reportProblem(
              uiMessage("canvas.designCanvas.couldNotStoreVideoStill", { source: uiOperation(sourceLabel) }),
            );
            continue;
          }
        }
        const videoUpload: DesignVideoUpload = await uploadDesignVideo(
          uploadFiles[fileIndex],
          probeResult,
        );
        markDropPerformance("upload");
        if (isEmbedFrozen()) return;
        if ("refused" in videoUpload) {
          settleGhost(fileIndex, "cancel");
          reportProblem(videoUpload.refused);
          if (videoUpload.repeats) break;
          continue;
        }
        if (!targetArtboard) {
          const videoSrc: string | null = validatedVideoSrc(
              videoUpload.src,
            );
          const createdNote: string | null =
              posterSrc === null || videoSrc === null
                ? null
                : deps.addAnnotation.current(
                    {
                      kind: "image",
                      x: placement.x,
                      y: placement.y,
                      w: placement.w,
                      h: placement.h,
                      src: posterSrc,
                      video: videoSrc,
                      alt: PlatformFileContentSlice(
                        videoFileTitle(uploadFiles[fileIndex]),
                      ),
                      ...(pageId === "" ||
                      pageId === (deps.manifest.current.pages?.[0]?.id ?? "")
                        ? {}
                        : {
                            page: pageId,
                          }),
                    },
                    {
                      quiet: true,
                    },
                  );
          if (createdNote === null) {
            settleGhost(fileIndex, "cancel");
            (deps.manifest.current.annotations ?? []).length <
              annotationLimit &&
              reportProblem(
                uiMessage("canvas.designCanvas.couldNotAddVideo", { source: uiOperation(sourceLabel) }),
              );
            continue;
          }
          items.push(createdNote);
          state.dropped = adoptCanvasSelection(deps, state, pageId, items);
          settleGhost(fileIndex, "landed");
          landedCount++;
          continue;
        }
        let artboardHandle: DragArtboardEntry | undefined;
        for (
          let attempt = 0;
          attempt < 120 &&
          !isEmbedFrozen() &&
          ((artboardHandle =
            targetArtboard.file === deps.playingFile.current
              ? undefined
              : deps.artboardEntries.current.get(targetArtboard.file)),
          !artboardHandle);
          attempt++
        )
          await new Promise<void>(
            (resolve): void => {
              setTimeout((): void => resolve(), 500);
            },
          );
        if (
          (artboardHandle
            ? await artboardHandle.insertHtml(
                positionedVideoHtml(
                  videoUpload.src,
                  probeResult,
                  {
                    left: placement.x,
                    top: placement.y,
                    w: placement.w,
                  },
                  safeDroppedImageAltText(
                    videoFileTitle(uploadFiles[fileIndex]),
                    videoFileTitle({
                      name: "",
                    }),
                  ),
                ),
                "page",
              )
            : []
          ).length === 0
        ) {
          settleGhost(fileIndex, "cancel");
          reportProblem(
            artboardHandle
              ? uiMessage("canvas.designCanvas.couldNotPlaceVideo", { source: uiOperation(sourceLabel) })
              : uiMessage("canvas.designCanvas.theVideoUploadedButIts"),
          );
          continue;
        }
        settleGhost(fileIndex, "landed");
        markDropPerformance("insert");
        landedCount++;
      }
      landedCount > 0 &&
        announce(
          landedCount + (landedCount > 1 ? " videos " : " video ") + sourceLabel,
        );
    })().finally((): void => cancelGhosts()),
  );
}
