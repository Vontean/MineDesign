/** Restored application module; prepare first, initialize in original order. */
import type { PreviewImage } from "../../contracts/session-editor";

/** 上传完成后的地址与替代文本来源。 */
interface UploadedDropImage {
  src: string;
  base?: string;
}

/** yieldCleanupAttrs 的可调用形态；保留方法声明以获得参数双变检查。 */
interface YieldCleanupAttrsMethod {
  cleanup(arg?: PreviewImage | number): Record<string, string | null>;
}

/** 插图调用方提供的上传、预览与回滚回调。 */
interface InsertFileDropsRequest {
  files: File[] | undefined;
  targets: Array<Element | null | undefined>;
  upload(file: File): Promise<unknown>;
  preview(file: File): unknown;
  patch(element: Element, attrs: Record<string, string | null | undefined>): boolean;
  relocate(src?: string): Element | null;
  relocateByMarker?(index: number): Element | null;
  markerCleanupAttrs?(index: number): Record<string, string | null>;
  placeholderSrc: string;
  swapOverPlaceholder?: boolean;
  readSrc(element: Element): string | null;
  onSettled?(src: string, attrs: Record<string, unknown>): unknown;
  onStage?(stage?: string, didSucceed?: boolean, elapsed?: number, fileIndex?: number): unknown;
  preApplied?: Array<{ src: string } | null>;
  previewAttrs?(preview: PreviewImage, index: number): Record<string, string | null>;
  revertAttrs?: Record<string, string | null> | ((index: number) => Record<string, string | null>);
  yieldCleanupAttrs?: Record<string, string | null> | YieldCleanupAttrsMethod["cleanup"];
  insertPinned?(index: number): boolean;
}

const StyleValue: string = "style.";
let InsertFileDropsConstant: number = 0;
function createDropMarker(src: string): string {
  return `${src}#drop${++InsertFileDropsConstant}`;
}
async function insertUploadedFiles(dropRequest: InsertFileDropsRequest): Promise<number> {
  let {
      files: files,
      targets: targets,
      upload: upload,
      preview: loadPreview,
      patch: applyPatch,
      relocate: relocateTarget,
      relocateByMarker: relocateByMarker,
      markerCleanupAttrs: markerCleanupAttrs,
      placeholderSrc: placeholderSrc,
      swapOverPlaceholder: swapOverPlaceholder,
      readSrc: readSrc,
      onSettled: onSettled,
      onStage: onStage,
      preApplied: preApplied,
      previewAttrs: previewAttrs,
      revertAttrs: revertAttrs,
      yieldCleanupAttrs: yieldCleanupAttrs,
      insertPinned: insertPinned,
    }: InsertFileDropsRequest = dropRequest,
    startTime: number = Date.now(),
    reportStage = (
      stage?: string,
      didSucceed?: boolean,
      fileIndex?: number,
    ): void => {
      try {
        onStage?.(stage, didSucceed, Date.now() - startTime, fileIndex);
      } catch {}
    },
    getYieldAttrs = (fileIndex?: number): Record<string, string | null> =>
      typeof yieldCleanupAttrs == "function"
        ? yieldCleanupAttrs(fileIndex)
        : (yieldCleanupAttrs ?? {
            width: null,
            height: null,
          }),
    failureCount: number = 0;
  await Promise.all(
    // 保持原实现：缺失时与原来一样抛错。
    files!.map(
      async (file: File, fileIndex: number): Promise<void> => {
        let target: Element | null | undefined = targets[fileIndex];
        if (target == null) return;
        let previewSrc: string | null = preApplied?.[fileIndex]?.src ?? null,
          applyToTarget = (patchData: Record<string, string | null | undefined>): boolean => {
            // 运行时保证：上方已排除空目标，这里与原来一样只在目标存在时写属性。
            if (applyPatch(target!, patchData)) return true;
            let relocatedTarget: Element | null = previewSrc == null ? null : relocateTarget(previewSrc);
            relocatedTarget ??= relocateByMarker?.(fileIndex) ?? null;
            return relocatedTarget == null
              ? false
              : ((target = relocatedTarget), applyPatch(relocatedTarget, patchData));
          },
          isUploadSettled: boolean = false;
        previewSrc != null
          ? reportStage("preview", true, fileIndex)
          // 运行时保证：preview 由插图调用方提供，返回值是预览 Promise。
          : (loadPreview(file) as Promise<PreviewImage | null>)
              .then((previewImage: PreviewImage | null): void => {
                if (previewImage != null && !isUploadSettled) {
                  let previewMarker: string = createDropMarker(previewImage.url),
                    previewPatch: Record<string, string | null> = previewAttrs?.(previewImage, fileIndex) ?? {
                      width: String(previewImage.width),
                      height: String(previewImage.height),
                    };
                  applyToTarget({
                    ...previewPatch,
                    src: previewMarker,
                  }) && (previewSrc = previewMarker);
                  reportStage("preview", previewSrc != null, fileIndex);
                } else isUploadSettled || reportStage("preview", false, fileIndex);
              })
              .catch((): void => {
                reportStage("preview", false, fileIndex);
              });
        try {
          let { src: uploadedSrc, base: altText }: UploadedDropImage =
            // 运行时保证：upload 由插图调用方提供，返回含 src 的上传结果。
            (await upload(file)) as UploadedDropImage;
          isUploadSettled = true;
          let markerTarget: Element | null | undefined = relocateByMarker?.(fileIndex);
          markerTarget != null && (target = markerTarget);
          let markerAttrs: Record<string, string | null> = markerCleanupAttrs?.(fileIndex) ?? {},
            successState: Record<string, string | null | undefined> = {
              ...markerAttrs,
              src: uploadedSrc,
              alt: altText,
            };
          previewSrc != null && onSettled?.(previewSrc, successState);
          // 运行时保证：上方已排除空目标，这里与原来一样只在目标存在时读属性。
          let currentSrc: string | null = readSrc(target!);
          currentSrc == null ||
          currentSrc === previewSrc ||
          (((swapOverPlaceholder ?? true) || previewSrc == null) && currentSrc === placeholderSrc)
            ? reportStage("swap", applyToTarget(successState), fileIndex)
            : previewSrc != null || (insertPinned?.(fileIndex) ?? false)
              ? (applyToTarget({
                  ...getYieldAttrs(fileIndex),
                  ...markerAttrs,
                }),
                reportStage("swap", true, fileIndex))
              : (Object.keys(markerAttrs).length > 0 && applyToTarget(markerAttrs),
                reportStage("swap", true, fileIndex));
        } catch (uploadError: unknown) {
          isUploadSettled = true;
          try {
            let markerTarget: Element | null | undefined = relocateByMarker?.(fileIndex);
            markerTarget != null && (target = markerTarget);
            let markerAttrs: Record<string, string | null> = markerCleanupAttrs?.(fileIndex) ?? {},
              revertState: Record<string, string | null | undefined> = {
                width: null,
                height: null,
                ...(typeof revertAttrs == "function"
                  ? revertAttrs(fileIndex)
                  : revertAttrs),
                ...markerAttrs,
                src: placeholderSrc,
              };
            previewSrc != null && onSettled?.(previewSrc, revertState);
            // 运行时保证：上方已排除空目标，这里与原来一样只在目标存在时读属性。
            let currentSrc: string | null = readSrc(target!);
            currentSrc == null ||
            currentSrc === previewSrc ||
            (previewSrc == null && currentSrc === placeholderSrc)
              ? reportStage("revert", applyToTarget(revertState), fileIndex)
              : previewSrc != null || (insertPinned?.(fileIndex) ?? false)
                ? (applyToTarget({
                    ...getYieldAttrs(fileIndex),
                    ...markerAttrs,
                  }),
                  reportStage("revert", true, fileIndex))
                : (Object.keys(markerAttrs).length > 0 && applyToTarget(markerAttrs),
                  reportStage("revert", true, fileIndex));
          } catch (revertError: unknown) {
            console.error("[dc-editor] image drop revert failed:", revertError);
            reportStage("revert", false, fileIndex);
          }
          failureCount += 1;
          console.error("[dc-editor] image drop upload failed:", uploadError);
        }
      },
    ),
  );
  return failureCount;
}
export {
  createDropMarker,
  InsertFileDropsConstant,
  insertUploadedFiles,
  StyleValue,
};
