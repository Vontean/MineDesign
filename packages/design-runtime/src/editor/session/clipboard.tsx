import { pasteHereMessage } from "../accessibility/announcements";
import { copiedAsPngMessage } from "../accessibility/announcements";
import { copiedAsSvgMessage } from "../accessibility/announcements";
import { conversionFailedMessage } from "../accessibility/announcements";
import { exportStillRunningMessage } from "../accessibility/announcements";
import { notSelectedAnywhereMessage } from "../accessibility/announcements";
import { noWidthOrHeightMessage } from "../accessibility/announcements";
import { downloadsWithheldMessage } from "../../platform/host-downloads";
import { sameTidList } from "../inspector/editor";
import { ItsPictureCouldnTBeMadeTryMessage } from "../accessibility/announcements";
import { SelectionActionsHelmetScHelmetPattern } from "../selection/actions";
import { allowsClipboardImages } from "../clipboard/png-copy";
import { announce } from "../accessibility/announcer";
import { captureArtboardImage } from "../capture/image";
import { captureClipboardSvg } from "../clipboard/svg-copy";
import type { SvgCaptureReply } from "../clipboard/svg-copy";
import { clearClipboardBuffers } from "../clipboard/state";
import { clipboardGeneration } from "../clipboard/state";
import { createCurrentWorkingGeneration } from "../clipboard/working-files";
import { emptyClipboardMessage } from "../accessibility/announcements";
import { errorMessage } from "../../platform/rate-limiter";
import { keyboardShortcutLabel } from "../keyboard/shortcuts";
import { missingCopiedImagesMessage } from "../accessibility/announcements";
import { missingSvgImagesMessage } from "../accessibility/announcements";
import { pngCopyFailureMessage } from "../accessibility/announcements";
import { pngDataUrlToBlob } from "../clipboard/png-copy";
import { positionPastedHtml } from "../clipboard/html-placement";
import { sanitizePastedHtml } from "../clipboard/html-sanitization";
import { setPickerSelection } from "../picker/bridge";
import { svgCopyErrorMessage } from "../clipboard/svg-copy";
import { svgCopyFailureMessage } from "../accessibility/announcements";
import { textToParagraphHtml } from "../insert/targets";
import type { CaptureImageResult } from "../capture/image";
import type { CaptureClient } from "../capture/capture-viewport";
import type { Point } from "../../contracts/geometry";
import type { SessionSelection } from "../../contracts/canvas";
import type { Ref } from "./selection-state";
import { wrapInlinePastedHtml } from "../insert/drop-targets";
import { writeClipboardPng } from "../clipboard/png-copy";
import { writeClipboardSvg } from "../clipboard/svg-copy";

/** 读取剪贴板后的文本与来源标记。 */
interface PastedContent {
  readonly text?: string;
  readonly foreign?: boolean;
}

/** 粘贴时用到的模型与模板状态。 */
interface PasteTemplateState {
  readonly model: { topLevelTags(html: string): string[] };
}

/** 画布提供的按点插入入口。 */
type InsertAtPoint = (
  point: Point | undefined,
  buildHtml: (offsetX?: number, offsetY?: number) => string,
  canInsert: () => boolean,
) => Promise<number[]>;

interface PasteClipboardAtPointDependencies {
  readonly insertAtPoint: unknown;
  readonly modelRef: Ref<{
    state(templateName: string): PasteTemplateState | null | undefined;
  }>;
  readonly readOnlyRef: Ref<boolean>;
  readonly rootName: string;
  readonly showToast: (message: string, variant?: "info" | "error") => void;
  readonly selectElements: (templateName: string, tids: number[]) => unknown;
  readonly retargetSelection: (state: PasteTemplateState, tids: number[]) => boolean;
  readonly readPastedText: () => Promise<unknown>;
  readonly selectionRef: Ref<SessionSelection | null>;
  readonly isEditorMountedRef: Ref<boolean>;
  readonly notePendingHighlight: () => void;
  readonly getPreviewFrame: () => CaptureClient | null | undefined;
}

/** 右键菜单选择“粘贴到此处”时运行：读取剪贴板文本或 HTML，清洗后包装为可插入的片段，按点击位置定位并插入当前画板，空剪贴板时提示。 */
export async function pasteClipboardAtPoint(deps: PasteClipboardAtPointDependencies, point?: Point): Promise<void> {
        if (deps.readOnlyRef.current || !deps.insertAtPoint) return;
        // readPastedText 的运行时返回值是对象或 null，这里按其实际形状读取。
        let clipboardContent = await deps.readPastedText() as PastedContent | null;
        if (!clipboardContent || deps.readOnlyRef.current || !deps.isEditorMountedRef.current) return;
        let { text: text, foreign: isForeign }: PastedContent = clipboardContent;
        if (!text)
          return void deps.showToast(
            emptyClipboardMessage(
              keyboardShortcutLabel("V"),
            ),
          );
        let wrappedHtml: string | null = text.startsWith("<")
            ? wrapInlinePastedHtml(
                isForeign
                  ? sanitizePastedHtml(text)
                  : text,
              )
            : null,
          model = deps.modelRef.current.state(deps.rootName)?.model,
          topLevelCount: number =
            wrappedHtml != null && model
              ? model
                  .topLevelTags(wrappedHtml)
                  .filter(
                    (tag: string): boolean =>
                      !SelectionActionsHelmetScHelmetPattern.test(
                        tag,
                      ),
                  ).length
              : 1;
        if (topLevelCount === 0)
          return void deps.showToast(
            emptyClipboardMessage(
              keyboardShortcutLabel("V"),
            ),
          );
        if (topLevelCount > 1)
          return void deps.showToast(pasteHereMessage());
        // insertAtPoint 由画布注入，运行时为函数；入口已判断真值。
        let insertedTids: number[] = await (deps.insertAtPoint as InsertAtPoint)(
            point,
            (offsetX?: number, offsetY?: number): string =>
              wrappedHtml != null
                ? positionPastedHtml(wrappedHtml, {
                    // 画布调用按点插入时总会传入落点偏移；缺失时与原实现一样得到 NaN。
                    ox: offsetX!,
                    oy: offsetY!,
                  })
                : textToParagraphHtml(
                    text,
                    `margin: 0; position: absolute; left: ${offsetX}px; top: ${offsetY}px`,
                  ),
            (): boolean => deps.isEditorMountedRef.current && !deps.readOnlyRef.current,
          ),
          modelState = deps.modelRef.current.state(deps.rootName);
        if (!insertedTids?.length || !modelState || !deps.isEditorMountedRef.current) return;
        let pickerTarget = deps.getPreviewFrame(),
          pushResult: boolean = deps.retargetSelection(modelState, insertedTids);
        deps.selectElements(deps.rootName, insertedTids);
        pushResult && deps.notePendingHighlight();
        pickerTarget &&
          setTimeout((): void => {
            let current = deps.selectionRef.current;
            current?.name === deps.rootName &&
              sameTidList(current.tids, insertedTids) &&
              setPickerSelection(pickerTarget, insertedTids, deps.rootName);
          }, 60);
      }

/** SVG 复制成功结果：成功分支一定带 svg 与空白图计数。 */
type SvgCaptureResult = SvgCaptureReply & {
  readonly svg: string;
  readonly blank: number;
};

interface CopySelectionAsPngImageDependencies {
  readonly rootName: string;
  readonly showToast: (message: string, variant?: "info" | "error") => void;
  readonly getPreviewFrame: () => CaptureClient | null | undefined;
  readonly pendingExportFormat: string | null;
  readonly isCopyingImageRef: Ref<boolean>;
  readonly setIsCopyingImage: (value: boolean) => void;
}

/** 选择“复制为 PNG”时运行：截取所选元素的画面并写入系统剪贴板，处理尺寸为零、截图失败、图片缺失与浏览器拒绝等情况并给出提示和播报。 */
export function copySelectionAsPngImage(deps: CopySelectionAsPngImageDependencies, tids: number[]): void {
        let pickerTarget = deps.getPreviewFrame();
        if (!pickerTarget || tids.length !== 1) return;
        if (deps.isCopyingImageRef.current || deps.pendingExportFormat)
          return void deps.showToast(exportStillRunningMessage());
        deps.isCopyingImageRef.current = true;
        deps.setIsCopyingImage(true);
        let copyGeneration: unknown = clipboardGeneration(),
          isSameWorkingGeneration: (() => boolean) = createCurrentWorkingGeneration(),
          failureMessage: string | null = null,
          isClipboardImagesBlocked: boolean = false,
          missingImageCount: number = 0,
          pngBlobPromise: Promise<Blob | null> = (async (): Promise<Blob | null> => {
            try {
              if (!(await allowsClipboardImages())) {
                isClipboardImagesBlocked = true;
                return null;
              }
              let capture: CaptureImageResult | null = await captureArtboardImage(
                pickerTarget,
                "png",
                2,
                {
                  onBeforeCapture: (): void =>
                    setPickerSelection(
                      pickerTarget,
                      [...tids],
                      deps.rootName,
                    ),
                },
              ).catch(
                (error: unknown): null => (
                  (failureMessage = errorMessage(error)),
                  null
                ),
              );
              return capture
                ? capture.ok
                  ? ((missingImageCount = capture.embedWarningCount),
                    clipboardGeneration() === copyGeneration &&
                    isSameWorkingGeneration()
                      ? pngDataUrlToBlob(capture.uri)
                      : null)
                  : ((failureMessage =
                      capture.softError === "zero-size"
                        ? noWidthOrHeightMessage()
                        : notSelectedAnywhereMessage()),
                    null)
                : null;
            } catch (error: unknown) {
              console.error("[copy-png] element", error);
              failureMessage = ItsPictureCouldnTBeMadeTryMessage();
              return null;
            } finally {
              deps.isCopyingImageRef.current = false;
              deps.setIsCopyingImage(false);
            }
          })();
        writeClipboardPng(pngBlobPromise).then(
          (writeResult: string | undefined): void => {
            clipboardGeneration() !== copyGeneration ||
              !isSameWorkingGeneration() ||
              (writeResult === "copied"
                ? (clearClipboardBuffers(),
                  announce(
                    copiedAsPngMessage(),
                  ),
                  missingImageCount > 0 &&
                    deps.showToast(
                      missingCopiedImagesMessage(missingImageCount),
                      "info",
                    ))
                : isClipboardImagesBlocked
                  ? deps.showToast(downloadsWithheldMessage)
                  : deps.showToast(
                      pngCopyFailureMessage(
                        "element",
                        writeResult === "refused" ? null : failureMessage,
                      ),
                      "error",
                    ));
          },
        );
      }

interface CopySelectionAsSvgMarkupDependencies {
  readonly rootName: string;
  readonly showToast: (message: string, variant?: "info" | "error") => void;
  readonly getPreviewFrame: () => CaptureClient | null | undefined;
  readonly pendingExportFormat: string | null;
  readonly isCopyingImageRef: Ref<boolean>;
  readonly setIsCopyingImage: (value: boolean) => void;
}

/** 选择“复制为 SVG”时运行：把所选元素导出为 SVG 并写入系统剪贴板，处理无选中、尺寸为零、图片缺失与浏览器拒绝等情况并给出提示和播报。 */
export function copySelectionAsSvgMarkup(deps: CopySelectionAsSvgMarkupDependencies, tids: number[]): void {
        let pickerTarget = deps.getPreviewFrame();
        if (!pickerTarget || tids.length !== 1) return;
        if (deps.isCopyingImageRef.current || deps.pendingExportFormat)
          return void deps.showToast(exportStillRunningMessage());
        deps.isCopyingImageRef.current = true;
        deps.setIsCopyingImage(true);
        let copyGeneration: unknown = clipboardGeneration(),
          isSameWorkingGeneration: (() => boolean) = createCurrentWorkingGeneration(),
          failureMessage: string | null = null,
          isClipboardImagesBlocked: boolean = false,
          missingImageCount: number = 0,
          svgPromise: Promise<string | null> = (async (): Promise<string | null> => {
            try {
              if (!(await allowsClipboardImages())) {
                isClipboardImagesBlocked = true;
                return null;
              }
              setPickerSelection(
                pickerTarget,
                [...tids],
                deps.rootName,
              );
              // 成功分支返回的对象带 svg 与 blank，失败分支只读 softError。
              let capture: SvgCaptureResult | null = await captureClipboardSvg(
                pickerTarget,
                "selection",
              ).catch(
                (error: unknown): null => (
                  console.error("[copy-svg] element", error),
                  (failureMessage = svgCopyErrorMessage(error)),
                  null
                ),
              // 成功分支返回的对象带 svg 与 blank，失败分支只读 softError。
              ) as SvgCaptureResult | null;
              return capture
                ? capture.ok
                  ? ((missingImageCount = capture.blank),
                    clipboardGeneration() === copyGeneration &&
                    isSameWorkingGeneration()
                      ? capture.svg
                      : null)
                  : ((failureMessage =
                      capture.softError === "zero-size"
                        ? noWidthOrHeightMessage()
                        : capture.softError === "no-selection"
                          ? notSelectedAnywhereMessage()
                          : conversionFailedMessage()),
                    null)
                : null;
            } catch (error: unknown) {
              console.error("[copy-svg] element", error);
              failureMessage = conversionFailedMessage();
              return null;
            } finally {
              deps.isCopyingImageRef.current = false;
              deps.setIsCopyingImage(false);
            }
          })();
        writeClipboardSvg(svgPromise).then(
          (writeResult: string | undefined): void => {
            clipboardGeneration() !== copyGeneration ||
              !isSameWorkingGeneration() ||
              (writeResult === "copied"
                ? (clearClipboardBuffers(),
                  announce(
                    copiedAsSvgMessage(),
                  ),
                  missingImageCount > 0 &&
                    deps.showToast(
                      missingSvgImagesMessage(missingImageCount),
                      "info",
                    ))
                : isClipboardImagesBlocked
                  ? deps.showToast(downloadsWithheldMessage)
                  : deps.showToast(
                      svgCopyFailureMessage(
                        "element",
                        writeResult === "refused" ? null : failureMessage,
                      ),
                      "error",
                    ));
          },
        );
      }
