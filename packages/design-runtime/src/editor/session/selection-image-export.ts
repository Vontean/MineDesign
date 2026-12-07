import { canvasShapeReact as React } from "../../canvas/shape";
import { useDownloadsWithheld } from "../../platform/host-downloads";
import { captureArtboardThumbnail, exportArtboardImage } from "../capture/image";
import { useClipboardFeatureFlag } from "../clipboard/working-files";
import { useProgressCursor } from "../hooks/alternate-cursor";
import { setPickerSelection } from "../picker/bridge";
import type { ImageExportFormat } from "../capture/image";
import type { CaptureClient } from "../capture/capture-viewport";
import type { Ref } from "./selection-state";
import type { SessionSelection } from "../../contracts/canvas";

/** 导出失败原因。 */
type ExportImageError = "withheld" | "stale" | "failed";

/** 导出区的预览：缩略图地址、渲染中或空。 */
type ImageExportPreview = { readonly url: string } | "pending" | "empty" | null;

/** 导出结果按可选字段读取，兼容成功/失败两种返回。 */
interface ExportImageOutcome {
  readonly ok: boolean;
  readonly saveOutcome?: "saved" | "withheld" | "unsupported" | "declined";
  readonly softError?: string;
}

/** 持有选区图片导出的状态、并发锁及导出请求。 */
export function useSelectionImageExport(
  selection: SessionSelection | null,
  selectionRef: Ref<SessionSelection | null>,
  filePathRef: Ref<string>,
  getPreviewFrame: () => CaptureClient | null | undefined,
  exportTitle: string,
) {
  let [pendingExportFormat, setPendingExportFormat]: [ImageExportFormat | null, (format: ImageExportFormat | null) => void] = (0, React.useState)<ImageExportFormat | null>(
      null,
    ),
    isCopyingImageRef = (0, React.useRef)(false),
    [isCopyingImage, setIsCopyingImage]: [boolean, (value: boolean) => void] = (0, React.useState)(
      false,
    );
  useProgressCursor(pendingExportFormat != null || isCopyingImage);
  let [exportImageError, setExportImageError]: [ExportImageError | null, (error: ExportImageError | null) => void] = (0, React.useState)<ExportImageError | null>(
      null,
    ),
    areDownloadsWithheld: boolean | undefined = useDownloadsWithheld(),
    isClipboardFeatureEnabled: boolean = useClipboardFeatureFlag(),
    [isExportSectionOpen, setIsExportSectionOpen]: [boolean, (value: boolean) => void] = (0, React.useState)(
      false,
    ),
    [exportImageFormat, setExportImageFormat]: [ImageExportFormat, (value: ImageExportFormat) => void] = (0, React.useState)<ImageExportFormat>(
      "png",
    ),
    [exportImageScale, setExportImageScale]: [number, (value: number) => void] = (0, React.useState)(2),
    [exportImagePreview, setExportImagePreview]: [ImageExportPreview, (preview: ImageExportPreview) => void] = (0, React.useState)<ImageExportPreview>(
      null,
    ),
    exportPreviewRequestRef = (0, React.useRef)(0);
  (0, React.useEffect)((): void => {
    setExportImageError(null);
  }, [selection]);
  let exportSelectedImage = (0, React.useCallback)(
      async (requestedFormat: ImageExportFormat, requestedScale: number): Promise<void> => {
        let selectedElements = selectionRef.current,
          previewFrame = getPreviewFrame();
        if (!(pendingExportFormat || isCopyingImageRef.current || !selectedElements || !previewFrame)) {
          if (areDownloadsWithheld) {
            setExportImageError("withheld");
            return;
          }
          setPendingExportFormat(requestedFormat);
          setExportImageError(null);
          try {
            let exportOutcome: ExportImageOutcome = await exportArtboardImage(
              previewFrame,
              filePathRef.current,
              requestedFormat,
              requestedScale,
              {
                onBeforeCapture: (): void =>
                  setPickerSelection(
                    previewFrame,
                    selectedElements.tids,
                    selectedElements.name,
                  ),
                title: exportTitle,
              },
            );
            exportOutcome.ok && exportOutcome.saveOutcome === "withheld"
              ? setExportImageError("withheld")
              : exportOutcome.ok || setExportImageError("stale");
          } catch (exportError: unknown) {
            console.error("[selection-export] failed:", exportError);
            setExportImageError("failed");
          } finally {
            setPendingExportFormat(null);
          }
        }
      },
      [pendingExportFormat, getPreviewFrame, areDownloadsWithheld, exportTitle],
    );
  return {
    pendingExportFormat, isCopyingImageRef, setIsCopyingImage,
    exportImageError, areDownloadsWithheld, isClipboardFeatureEnabled,
    isExportSectionOpen, setIsExportSectionOpen, exportImageFormat, setExportImageFormat,
    exportImageScale, setExportImageScale, exportImagePreview, setExportImagePreview,
    exportPreviewRequestRef, exportSelectedImage,
  };
}

/** 与原预览 effect 保持同一挂载位置，取消过期请求。 */
export function useSelectionImagePreview(
  isExportSectionOpen: boolean,
  selection: SessionSelection | null,
  editorMode: string,
  getPreviewFrame: () => CaptureClient | null | undefined,
  exportPreviewRequestRef: Ref<number>,
  setExportImagePreview: (preview: ImageExportPreview) => void,
): void {
  (0, React.useEffect)((): void | (() => void) => {
    let exportPreviewRequest: number = ++exportPreviewRequestRef.current;
    if (!isExportSectionOpen || !selection) {
      setExportImagePreview(null);
      return;
    }
    setExportImagePreview("pending");
    let exportPreviewTimeout: ReturnType<typeof setTimeout> = setTimeout((): void => {
      let previewFrame = getPreviewFrame();
      if (!previewFrame) {
        exportPreviewRequest === exportPreviewRequestRef.current && setExportImagePreview("empty");
        return;
      }
      setPickerSelection(previewFrame, selection.tids, selection.name);
      captureArtboardThumbnail(previewFrame).then(
        (captureResult): void => {
          exportPreviewRequest === exportPreviewRequestRef.current &&
            setExportImagePreview(
              captureResult.ok
                ? {
                    url: captureResult.url,
                  }
                : "empty",
            );
        },
      );
    }, 300);
    return (): void => clearTimeout(exportPreviewTimeout);
  }, [isExportSectionOpen, selection, editorMode, getPreviewFrame]);
}
