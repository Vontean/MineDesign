import { uiMessage } from "@minedesign/contracts/ui-messages";
import type { Dispatch, SetStateAction } from "react";
import { announce } from "../../editor/accessibility/announcer";
import { CropDoesNotWorkWhileThisMessage, imageFlipCss } from "../../editor/geometry/flip-annotations";
import { useLatestCallback } from "../../editor/hooks/latest-callback";
import { blurBeforeCrop } from "../../editor/media/crop-editor";
import { mediaNaturalDimensions, normalizeCenteredImageCrop, rotatedCropFrame, sameImageCrop } from "../../editor/media/crop-geometry";
import { cropFromObjectStyles, parseObjectPosition } from "../../editor/media/object-crop";
import { supportsClickPlacement } from "../../editor/tools";
import { reactDomVectorToolState, vectorToolStateReact as React } from "../../editor/vector/tool-state";
import { annotationRotation, updateAnnotationCrop, updateAnnotationCss } from "../../platform/file-content";
import type { AnnotationCrop } from "../../contracts/canvas";
import type { Rectangle, Size } from "../../contracts/geometry";

/** 图片标注在裁剪期间用到的字段。 */
export interface CropAnnotation {
  id: string;
  kind?: string;
  src?: string;
  x?: number;
  y?: number;
  w?: number;
  h?: number;
  rotate?: number;
  crop?: AnnotationCrop;
  css?: Record<string, unknown>;
  flipX?: boolean;
  flipY?: boolean;
  [key: string]: unknown;
}

/** 元素裁剪区域的边缘留白。 */
interface CropEdge {
  l: number;
  t: number;
  r: number;
  b: number;
}

/** 一次图片裁剪会话。 */
export interface CropSession {
  id: string;
  src: string;
  natural: Size;
  rot: number;
  pad0: Rectangle;
  edge: CropEdge;
  local: Rectangle;
  live: AnnotationCrop;
  before: AnnotationCrop;
}

/** 画板里找到的图片及其容器。 */
interface PictureElements {
  img: HTMLImageElement | HTMLVideoElement;
  body: Element;
}

/** 裁剪会话对应的作品清单。 */
interface CropManifest {
  annotations?: readonly CropAnnotation[];
}

/** 在原有 hook 顺序中创建裁剪状态，后续生命周期使用同一个 ref。 */
export function useImageCropState() {
  const [cropSession, setCropSession]: [CropSession | null, Dispatch<SetStateAction<CropSession | null>>] = (0, React.useState)<CropSession | null>(null);
  const cropSessionRef: { current: CropSession | null } = (0, React.useRef)(cropSession);
  cropSessionRef.current = cropSession;
  return { cropSession, setCropSession, cropSessionRef };
}

type CropLifecycleOptions = {
  cropState: ReturnType<typeof useImageCropState>;
  canvasRootRef: { current: HTMLElement | null };
  manifest: CropManifest;
  getCurrentManifest(): CropManifest;
  updateAnnotation(id: string, updater: (source: CropAnnotation) => CropAnnotation, updateMeta: boolean): void;
  onSetMoveSay: ((message: string) => void) | null | undefined;
  canEditCanvas: boolean;
  singleSelectedNoteId: string | null;
  armedTool: string | null | undefined;
  fullscreenFile: string | null;
};

/** 处理图片裁剪的开始、提交及选区变化时的取消。 */
export function useImageCropLifecycle({
  cropState: { cropSession, setCropSession, cropSessionRef },
  canvasRootRef, manifest, getCurrentManifest, updateAnnotation, onSetMoveSay,
  canEditCanvas, singleSelectedNoteId, armedTool, fullscreenFile,
}: CropLifecycleOptions) {
  let findPictureElements: (noteId?: string) => PictureElements | null = (noteId?: string): PictureElements | null => {
      let pictureBody: Element | null | undefined = canvasRootRef.current?.querySelector(
          '[data-testid="mega-shape-body-' + noteId + '"]',
        ),
        // 选择器只匹配 img/video，取到的一定是这两种媒体元素。
        pictureImage: HTMLImageElement | HTMLVideoElement | null = (pictureBody?.matches("img, video")
          // 选择器只匹配 img/video，取到的一定是这两种媒体元素。
          ? pictureBody as HTMLImageElement | HTMLVideoElement
          : pictureBody?.querySelector("img, video")) as HTMLImageElement | HTMLVideoElement | null;
      return pictureBody &&
        pictureImage &&
        pictureImage.dataset.megaPicture === "" &&
        mediaNaturalDimensions(pictureImage)
        ? {
            img: pictureImage,
            body: pictureBody,
          }
        : null;
    },
    isCropFrameChanged: (session: CropSession) => boolean = (session: CropSession): boolean =>
      session.local.x !== 0 ||
      session.local.y !== 0 ||
      session.local.w !== session.pad0.w ||
      session.local.h !== session.pad0.h,
    cropAnnotationFrame: (session: CropSession) => Rectangle | null = (session: CropSession): Rectangle | null => {
      if (!isCropFrameChanged(session)) return null;
      let cropFrame: Rectangle = rotatedCropFrame(
        session.pad0,
        (session.rot * Math.PI) / 180,
        session.local,
      );
      return {
        x: cropFrame.x - session.edge.l,
        y: cropFrame.y - session.edge.t,
        w: cropFrame.w + session.edge.l + session.edge.r,
        h: cropFrame.h + session.edge.t + session.edge.b,
      };
    },
    beginImageCrop: (annotationId?: string) => void = (annotationId?: string): void => {
      if (!findPictureElements(annotationId)) return;
      let flipCheckAnnotation: CropAnnotation | undefined = (getCurrentManifest().annotations ?? []).find(
        (item: CropAnnotation): boolean => item.id === annotationId,
      );
      if (flipCheckAnnotation && imageFlipCss(flipCheckAnnotation))
        return void onSetMoveSay?.(CropDoesNotWorkWhileThisMessage());
      (0, reactDomVectorToolState.flushSync)(blurBeforeCrop);
      let imageAnnotation: CropAnnotation | undefined = (getCurrentManifest().annotations ?? []).find(
          (item: CropAnnotation): boolean => item.id === annotationId,
        ),
        picture: PictureElements | null = findPictureElements(annotationId);
      if (imageAnnotation?.kind !== "image" || !picture) return;
      let naturalSize: Size = mediaNaturalDimensions(
          picture.img,
          // findPictureElements 已确认图片已加载，天然尺寸由媒体元素给出。
        ) as Size,
        // kind === "image" 的标注由数据格式保证带几何字段。
        edge: CropEdge = {
          l: picture.body.clientLeft,
          t: picture.body.clientTop,
          r:
            imageAnnotation.w! - picture.body.clientLeft - picture.body.clientWidth,
          b:
            imageAnnotation.h! - picture.body.clientTop - picture.body.clientHeight,
        },
        localFrame: Rectangle = {
          x: 0,
          y: 0,
          w: picture.body.clientWidth,
          h: picture.body.clientHeight,
        },
        imageStyle: CSSStyleDeclaration = getComputedStyle(picture.img),
        initialCrop: AnnotationCrop =
          imageAnnotation.crop ??
          cropFromObjectStyles(localFrame, naturalSize, {
            fit: imageStyle.objectFit,
            pos: parseObjectPosition(imageStyle.objectPosition),
            box: null,
          });
      setCropSession({
        // 进入裁剪时必有点击的标注 id；kind === "image" 的标注由数据格式保证带 src 与几何字段。
        id: annotationId!,
        src: imageAnnotation.src!,
        natural: naturalSize,
        rot: annotationRotation(imageAnnotation),
        pad0: {
          x: imageAnnotation.x! + edge.l,
          y: imageAnnotation.y! + edge.t,
          w: localFrame.w,
          h: localFrame.h,
        },
        edge: edge,
        local: localFrame,
        live: initialCrop,
        before: initialCrop,
      });
    },
    finishImageCrop: (shouldCommit?: boolean) => void = useLatestCallback(
      (shouldCommit?: boolean): void => {
        let current: CropSession | null = cropSessionRef.current;
        if (!current) return;
        cropSessionRef.current = null;
        setCropSession(null);
        let cropTarget: CropAnnotation | undefined = (getCurrentManifest().annotations ?? []).find(
            (item: CropAnnotation): boolean => item.id === current.id,
          ),
          normalizedCrop: AnnotationCrop | undefined = normalizeCenteredImageCrop(
            current.local,
            current.natural,
            current.live,
          ),
          isFrameChanged: boolean = isCropFrameChanged(current);
        if (
          !shouldCommit ||
          cropTarget?.kind !== "image" ||
          cropTarget.src !== current.src ||
          (!isFrameChanged &&
            sameImageCrop(
              normalizedCrop,
              normalizeCenteredImageCrop(
                current.pad0,
                current.natural,
                current.before,
              ),
            ))
        )
          return;
        let { "object-position": objectPositionUnused, ...cssRest }: Record<string, unknown> =
            cropTarget.css ?? {},
          frameUpdate: Rectangle | null = cropAnnotationFrame(current);
        updateAnnotation(
          current.id,
          (source: CropAnnotation): CropAnnotation =>
            source.kind === "image"
              ? updateAnnotationCrop(
                  {
                    ...updateAnnotationCss(source, {
                      ...cssRest,
                      "object-fit": "cover",
                    }),
                    ...frameUpdate,
                  },
                  normalizedCrop,
                )
              : source,
          true,
        );
        announce(
          normalizedCrop || isFrameChanged ? "Cropped." : uiMessage("canvas.interactionLayer.cropRemoved"),
        );
      },
    ),
    cropAnnotation: CropAnnotation | undefined = cropSession
      ? (manifest.annotations ?? []).find(
          (item: CropAnnotation): boolean => item.id === cropSession.id,
        )
      : undefined,
    shouldCancelCrop: boolean =
      cropSession !== null &&
      (!canEditCanvas ||
        cropAnnotation?.kind !== "image" ||
        cropAnnotation.src !== cropSession.src),
    shouldCommitCrop: boolean =
      cropSession !== null &&
      (singleSelectedNoteId !== cropSession.id ||
        supportsClickPlacement(armedTool) ||
        armedTool === "draw" ||
        fullscreenFile != null);
  (0, React.useEffect)((): void => {
    shouldCancelCrop ? finishImageCrop(false) : shouldCommitCrop && finishImageCrop(true);
  }, [shouldCancelCrop, shouldCommitCrop, finishImageCrop]);
  return { findPictureElements, cropAnnotationFrame, beginImageCrop, finishImageCrop, cropAnnotation };
}
