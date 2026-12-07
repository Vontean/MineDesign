import { downloadsWithheldMessage } from "../../platform/host-downloads";
import { ExportCancelled } from "../../export/host-registry";
import { captureSettleLimit } from "../../editor/capture/capture-viewport";
import { maxExportFileBytes } from "../../platform/host-downloads";
import { projectFileKey } from "../../platform/file-content";
import { artboardNeedsScaledDownExport } from "../../export/picker-selection";
import { canvasMetadataFile } from "../../platform/file-content";
import { captureArtboardImage } from "../../editor/capture/image";
import { captureExportArtboards } from "../../export/capture";
import { classifyExportAbort } from "../../editor/capture/outcomes";
import { classifyExportFailure } from "../../editor/capture/outcomes";
import { classifyExportSaveOutcome } from "../../editor/capture/outcomes";
import { clippedArtboardsMessage } from "../../editor/capture/warnings";
import { collectExportUploadedAssets } from "../../export/uploaded-assets";
import { collectPdfExportPages } from "../../export/pdf/orchestration";
import { createPreviewHandle } from "../../preview/evaluation";
import { createStoredZip } from "../../export/stored-zip";
import { dataUrlToBytes } from "../../editor/capture/capture-warnings";
import { describeExportCaptureWarnings } from "../../export/capture";
import { designAnalyticsEvents } from "../../platform/health-and-analytics";
import { designExportReadme } from "../../export/readme";
import { downloadsWithheld } from "../../platform/host-downloads";
import { drainArtboardExportCaptures } from "../../export/capture";
import { emptyExportTailMessage } from "../../editor/capture/warnings";
import { errorMessage } from "../../platform/rate-limiter";
import { exportArtboardImage } from "../../editor/capture/image";
import { exportBaseFileName } from "../../editor/capture/file-names";
import { exportDeliveryEventName } from "../../editor/capture/delivery";
import { exportFileName } from "../../editor/capture/file-names";
import { fetchExportAsset } from "../../export/uploaded-assets";
import { fontSubstitutionWarnings } from "../../editor/capture/warnings";
import { getArtboardCaptureMode } from "../../editor/capture/warnings";
import { getArtboardCaptureOptions } from "../../editor/capture/warnings";
import { getKvClient } from "../../platform/file-content";
import { healthReporter } from "../../platform/health-and-analytics";
import { imageCaptureScaleOptions } from "../../editor/capture/paper-and-scale";
import { initialExportPickedFiles } from "../../export/picker-selection";
import { initialExportScale } from "../../export/picker-selection";
import { interactiveExportDeadline } from "../../export/picker-selection";
import { isEmulator } from "../../platform/emulator";
import { isFillPagedExport } from "../../editor/capture/paper-and-scale";
import { isLoadingArtboardHtml } from "../../platform/design-document-adapter";
import { isProjectSourcePath } from "../../preview/component-imports";
import { measureEmptyExportTail } from "../../editor/capture/capture-viewport";
import { minEmptyExportTail } from "../../editor/capture/paper-and-scale";
import { missingExportAssetSuffix } from "../../export/readme";
import { noExportableArtboardsMessage } from "../../export/artboard-menu";
import { pdfExportMessage } from "../../export/pdf/orchestration";
import { pdfExportWarnings } from "../../export/pdf/orchestration";
import { prepareExportDcDocument } from "../../preview/build-document";
import { reportExportBuilt } from "../../editor/capture/analytics";
import { reportExportEvent } from "../../editor/capture/analytics";
import { reportExportOutcome } from "../../platform/health-and-analytics";
import { sanitizeExportFileName } from "../../editor/capture/file-names";
import { saveThroughHost } from "../../platform/host-downloads";
import { selectExportCaptureArtboard } from "../../export/capture";
import type { ExportArtboard } from "../../contracts/export";
import { uiMessage } from "@minedesign/contracts/ui-messages";
import { withClosedPreview } from "../preview-navigation";
import type { Artboard } from "../../contracts/canvas";
import type { FullscreenView } from "./playback";
import type { ExportPickChoice, ExportPickKind, ExportScaleOption, PickableArtboard } from "../../export/picker-selection";
import type { ExportFile, ExportProduceRequest } from "../../export/host-registry";
import type { ExportLibraries } from "../../export/asset-resolver";
import type { ImageCaptureScale, OwnedBytes, StoredZipEntry } from "../../contracts/export";
import type { CanvasSelection } from "../../editor/selection/canvas-selection";
import type { ExportCapturedImage } from "../../export/capture";
import type { FlowExportOptions } from "../../editor/capture/paper-and-scale";

type Ref<T> = { current: T };
/** 可直接导出的画板：清单字段加页面尺寸。 */
type PrintableArtboard = Artboard & ExportArtboard & { title?: string };
type ExportManifest = { artboards: PrintableArtboard[] };
interface ExportToastOptions {
  description?: unknown;
  action?: import("react").ReactNode;
  pinned?: boolean;
}
type ShowToast = (title?: string, kind?: string, options?: ExportToastOptions) => string;
type HideToast = (id: string) => void;
interface ExportFrameEntry {
  isReady(): boolean;
  isBlocked(): boolean;
  previewFrameRef: Ref<HTMLIFrameElement | null>;
  flushPending(): Promise<unknown>;
}
interface ExportDeliveryValue {
  notes: string[];
  refused: boolean;
}
type DescribeScope = (count: number, scope: "whole" | "one") => { partial?: boolean; singleOfMany?: boolean; otherPages?: boolean };
type RenderFitAction = (items: string[], options: boolean, context: () => void, keepToastUntilFit: boolean) => import("react").ReactNode;
export type WithPlayPreviewClosed = <Result>(artboards: { file: string }[], task: () => Result | Promise<Result>) => Promise<Result>;
/** 可打印画板校验结果：失败带原因，成功带画板清单。 */
type PrintableValidation =
  | { ok: false; reason: string; stopped: boolean }
  | { ok: true; printable: PrintableArtboard[] };
interface ClosedPreviewState extends FullscreenView {
  playing: boolean;
}

/** 导出或捕获画板前使用：临时关闭全屏播放，等预览布局稳定后执行任务，结束后在条件允许时恢复播放并还原焦点。 */
interface ClosedPreviewExportContext {
  readonly view: {
    readonly container: Ref<HTMLElement | null>;
    readonly setPlayingFile: (file: string | null) => void;
    readonly playingFile: Ref<string | null>;
    readonly navigateAfterEdits: (action: () => void) => void;
    readonly restoreCamera: Ref<() => void>;
    readonly fullscreenFile: Ref<string | null>;
    readonly setFullscreenView: (view: FullscreenView) => void;
    readonly fullscreenView: Ref<FullscreenView | null>;
    readonly landingFile: Ref<string | null>;
  };
  readonly artboards: {
    readonly entries: Ref<ReadonlyMap<string, ExportFrameEntry>>;
    readonly pageContents: Ref<{ artboards: Artboard[] }>;
  };
  readonly picker: {
    readonly isOpen: () => boolean;
    readonly fullExportEnabled: boolean;
  };
}

export function runWithPlayPreviewClosed(deps: ClosedPreviewExportContext, exportArtboards: { file: string }[], closeOptions: () => unknown): Promise<unknown> {
        let focusedElement: Element | null = null,
          hasUserInteracted = false,
          markUserInteracted = () => {
            hasUserInteracted = true;
          },
          setInteractionListening = (shouldListen: boolean): void => {
            for (let eventType of [
              "pointerdown",
              "wheel",
              "keydown",
            ])
              shouldListen
                ? deps.view.container.current?.addEventListener(eventType, markUserInteracted, {
                    capture: true,
                    passive: true,
                  })
                : deps.view.container.current?.removeEventListener(
                    eventType,
                    markUserInteracted,
                    true,
                  );
          },
          canReopen = (previewState: { file: string }): boolean =>
            !hasUserInteracted &&
            deps.view.fullscreenFile.current === null &&
            deps.view.playingFile.current === null &&
            !deps.picker.isOpen() &&
            deps.artboards.pageContents.current.artboards.some(
              (artboard: { file: string }) => artboard.file === previewState.file,
            ),
          restoreFocus = (attemptsLeft: number): void => {
            if (
              focusedElement === null ||
              focusedElement.isConnected ||
              ((document).activeElement !==
                (document).body &&
                (document).activeElement !== null)
            )
              return;
            let queryElement = (selector: string): HTMLElement | null =>
                (document).querySelector<HTMLElement>(selector),
              exportButton =
                queryElement('button[data-testid="mega-export"]') ??
                queryElement('[data-testid="mega-export"] button') ??
                queryElement('[data-testid="mega-collapse"]');
            exportButton
              ? exportButton.focus({
                  preventScroll: true,
                })
              : attemptsLeft > 0 &&
                requestAnimationFrame(() => restoreFocus(attemptsLeft - 1));
          };
        return withClosedPreview(
          {
            current: () => {
              let currentPreview = deps.view.fullscreenView.current;
              return !deps.picker.fullExportEnabled || currentPreview === null
                ? null
                : exportArtboards.some(
                      (artboard: { file: string }) =>
                        artboard.file !== currentPreview.file,
                    )
                  ? {
                      ...currentPreview,
                      playing: deps.view.playingFile.current === currentPreview.file,
                    }
                  : null;
            },
            leave: () => {
              focusedElement =
                (document).hasFocus() &&
                (document).activeElement !==
                  (document).body
                  ? (document).activeElement
                  : null;
              deps.view.restoreCamera.current();
              setInteractionListening(true);
            },
            laidOut: async (): Promise<void> => {
              await new Promise(
                (resolveSettled: (value?: unknown) => void) =>
                  setTimeout(() => {
                    let fallbackTimer = setTimeout(resolveSettled, 250);
                    requestAnimationFrame(
                      () =>
                        requestAnimationFrame(
                          () => (clearTimeout(fallbackTimer), resolveSettled()),
                        ),
                    );
                  }, 0),
              );
              await Promise.all(
                exportArtboards.map((artboard: { file: string }) => {
                  let webview = deps.artboards.entries.current.get(artboard.file)
                    ?.previewFrameRef.current;
                  return webview
                    ? createPreviewHandle(webview)
                        ?.awaitSettled(1500)
                        .catch(() => {})
                    : undefined;
                }),
              );
            },
            mayReopen: canReopen,
            reopen: ({ playing: playing, ...props }: ClosedPreviewState) =>
              new Promise(
                (resolveReopened: (value?: unknown) => void) =>
                  deps.view.navigateAfterEdits(() => {
                    resolveReopened();
                    setInteractionListening(false);
                    if (!canReopen(props)) return;
                    deps.view.landingFile.current = props.file;
                    deps.view.setFullscreenView(props);
                    playing && deps.view.setPlayingFile(props.file);
                    requestAnimationFrame(() => restoreFocus(2));
                    let openDialog =
                      focusedElement !== null
                        ? (document).activeElement?.closest(
                            '[role="dialog"], [role="alertdialog"]',
                          )
                        : null;
                    if (openDialog) {
                      let observer = new MutationObserver(
                          () => {
                            openDialog.isConnected ||
                              (stopWatching(),
                              setTimeout(() => restoreFocus(2), 0));
                          },
                        ),
                        stopWatching = () => (
                          observer.disconnect(),
                          clearTimeout(watchTimeout)
                        ),
                        watchTimeout = setTimeout(stopWatching, 12e4);
                      observer.observe((document).body, {
                        childList: true,
                        subtree: true,
                      });
                    }
                  }),
              ),
          },
          closeOptions,
        ).finally(() => setInteractionListening(false));
      }

/** 从画板菜单导出单个画板为图片时运行：截取画板、检查字体替换与裁切及空白尾部，再保存文件并上报结果。 */
interface ArtboardPngExportContext {
  readonly capture: {
    readonly artboardEntries: Ref<ReadonlyMap<string, ExportFrameEntry>>;
    readonly waitForFrame: (file: string) => Promise<HTMLIFrameElement | null>;
    readonly describeScope: DescribeScope;
    readonly canFitArtboard: (file: string) => boolean;
    readonly renderFitAction: RenderFitAction;
    readonly manifest: ExportManifest;
    readonly rules: FlowExportOptions;
  };
  readonly execution: {
    readonly setExportBusy: (busy: boolean) => void;
    readonly downloadsWithheld: boolean | undefined;
    readonly exportBusy: boolean;
  };
  readonly feedback: {
    readonly hideToast: HideToast;
    readonly showToast: ShowToast;
  };
}

export async function exportArtboardAsPng(deps: ArtboardPngExportContext, file: string, scale?: number): Promise<void> {
        if (!deps.execution.exportBusy) {
          if (deps.execution.downloadsWithheld) {
            deps.feedback.showToast(downloadsWithheldMessage);
            return;
          }
          deps.execution.setExportBusy(true);
          try {
            let frameElement = await deps.capture.waitForFrame(file),
              previewHandle = frameElement
                ? createPreviewHandle(frameElement)
                : null;
            if (
              !frameElement ||
              !previewHandle ||
              frameElement.getBoundingClientRect().width === 0
            ) {
              deps.feedback.showToast(
                deps.capture.artboardEntries.current.get(file)?.isBlocked()
                  ? uiMessage("canvas.designCanvas.thisArtboardSPreviewIs")
                  : uiMessage("canvas.designCanvas.thisArtboardIsnTVisible"),
              );
              healthReporter.report(
                ...classifyExportAbort("image"),
              );
              return;
            }
            let artboard = deps.capture.manifest.artboards.find(
                (item: PrintableArtboard) => item.file === file,
              ),
              baseName = exportFileName(
                file,
                artboard?.title,
              ),
              capture = await exportArtboardImage(
                previewHandle,
                file,
                "png",
                scale ?? 2,
                {
                  ...(artboard
                    ? getArtboardCaptureOptions(
                        artboard,
                        deps.capture.rules,
                      )
                    : {
                        selectionRoot: "body",
                      }),
                  filename:
                    scale == null
                      ? baseName + ".png"
                      : baseName + "@" + scale + "x.png",
                  scope: deps.capture.describeScope(1, "one"),
                },
              ),
              // 运行时保证：失败结果没有该字段，读取得到 undefined；成功结果按可选项给出计数。
              [fontWarning] = fontSubstitutionWarnings(
                (capture as { fontWarningCount?: number }).fontWarningCount,
              ),
              toastDetails =
                fontWarning !== undefined
                  ? {
                      description: fontWarning,
                    }
                  : undefined;
            if (!capture.ok)
              deps.feedback.showToast(
                uiMessage("canvas.designCanvas.couldnTCaptureThisArtboard"),
                "error",
              );
            else if (capture.saveOutcome === "withheld")
              deps.feedback.showToast(downloadsWithheldMessage);
            else if (
              capture.clipped &&
              capture.saveOutcome !== "declined"
            ) {
              let canFixClipping = deps.capture.canFitArtboard(file),
                clippedToastId = deps.feedback.showToast(
                  clippedArtboardsMessage([baseName], canFixClipping),
                  "info",
                  canFixClipping
                    ? {
                        ...toastDetails,
                        action: deps.capture.renderFitAction(
                          [file],
                          false,
                          () => deps.feedback.hideToast(clippedToastId),
                          capture.saveOutcome === "unsupported",
                        ),
                        pinned: true,
                      }
                    : toastDetails,
                );
            } else if (capture.saveOutcome !== "declined") {
              let shownTailWarning = false;
              if (
                artboard &&
                getArtboardCaptureMode(artboard, deps.capture.rules) ===
                  "full" &&
                isFillPagedExport(artboard)
              ) {
                let emptyTail = await measureEmptyExportTail(previewHandle, {
                  w: artboard.w,
                  h: artboard.h,
                }).catch(() => null);
                if (
                  emptyTail !== null &&
                  emptyTail >= minEmptyExportTail
                ) {
                  let canFixTail = deps.capture.canFitArtboard(file),
                    tailToastId = deps.feedback.showToast(
                      emptyExportTailMessage(
                        [baseName],
                        emptyTail,
                      ),
                      "info",
                      canFixTail
                        ? {
                            ...toastDetails,
                            action: deps.capture.renderFitAction(
                              [file],
                              false,
                              () => deps.feedback.hideToast(tailToastId),
                              capture.saveOutcome === "unsupported",
                            ),
                            pinned: true,
                          }
                        : toastDetails,
                    );
                  shownTailWarning = true;
                }
              }
              !shownTailWarning && fontWarning !== undefined && deps.feedback.showToast(fontWarning, "info");
            }
          } catch (error) {
            console.error("[download-artboard]", error);
            deps.feedback.showToast(
              uiMessage("canvas.designCanvas.couldnTExportThisArtboard") +
                errorMessage(error) +
                ".",
              "error",
            );
          } finally {
            deps.execution.setExportBusy(false);
          }
        }
      }

/** 从画板菜单导出 HTML 压缩包时运行：收集画板文件、依赖与上传素材，生成 README 并打包 zip，通过宿主或浏览器下载。 */
interface ArtboardSourceExportContext {
  readonly document: {
    readonly assets: ExportLibraries;
    readonly doc: { content(): { files: Record<string, string> } };
    readonly manifest: Ref<ExportManifest>;
  };
  readonly capture: {
    readonly artboardEntries: Ref<ReadonlyMap<string, ExportFrameEntry>>;
  };
  readonly execution: {
    readonly setExportBusy: (busy: boolean) => void;
    readonly downloadsWithheld: boolean | undefined;
    readonly exportBusy: boolean;
  };
  readonly feedback: {
    readonly showToast: ShowToast;
  };
}

export async function exportArtboardSourceZip(deps: ArtboardSourceExportContext, file: string): Promise<unknown> {
        if (!deps.execution.exportBusy) {
          if (deps.execution.downloadsWithheld) {
            deps.feedback.showToast(downloadsWithheldMessage);
            return;
          }
          deps.execution.setExportBusy(true);
          try {
            if (await downloadsWithheld()) {
              deps.feedback.showToast(downloadsWithheldMessage);
              healthReporter.report(
                ...classifyExportAbort("zip"),
              );
              return;
            }
            await deps.capture.artboardEntries.current.get(file)?.flushPending();
            let files = deps.document.doc.content().files,
              readFileContent = async (
                path: string,
              ): Promise<string | undefined> => {
                let content =
                  (await getKvClient().get(
                    projectFileKey(path),
                  )) ?? files[path];
                if (
                  typeof content == "string" &&
                  path.endsWith(".dc.html") &&
                  isLoadingArtboardHtml(content)
                )
                  throw new Error(
                    "an artboard on this canvas has not loaded (its uploaded content is still arriving, or could not be read) \u2014 export again once it shows",
                  );
                return typeof content == "string" ? content : undefined;
              },
              imagePathPattern = /\.(png|jpe?g|gif|webp|avif|bmp|svg)$/i,
              entries = new Map(),
              items = [file];
            for (; items.length > 0; ) {
              // 运行时保证：循环条件保证 items 非空，shift 一定返回字符串。
              let queuedPath: string = items.shift() as string;
              if (entries.has(queuedPath)) continue;
              let queuedContent = await readFileContent(queuedPath);
              if (
                queuedContent !== undefined &&
                (entries.set(queuedPath, queuedContent), !imagePathPattern.test(queuedPath))
              )
                for (let candidatePath of Object.keys(files)) {
                  if (
                    candidatePath === queuedPath ||
                    entries.has(candidatePath) ||
                    candidatePath === canvasMetadataFile
                  )
                    continue;
                  let candidateName = (
                    candidatePath.split("/").pop() ?? candidatePath
                  ).replace(/\.dc\.html$/, "");
                  (candidatePath.endsWith(".dc.html")
                    ? queuedContent.includes('name="' + candidateName + '"')
                    : queuedContent.includes(candidatePath) ||
                      queuedContent.includes(
                        candidatePath.split("/").pop() ?? candidatePath,
                      )) && items.push(candidatePath);
                }
            }
            let base64ToBytes = (base64: string): OwnedBytes => {
                let binary = atob(base64),
                  bytes = new Uint8Array(binary.length);
                for (let index = 0; index < binary.length; index++)
                  bytes[index] = binary.charCodeAt(index);
                return bytes;
              },
              uploadedAssets = await collectExportUploadedAssets(
                new Map(
                  [...entries].filter(
                    ([sourcePath]) =>
                      isProjectSourcePath(sourcePath),
                  ),
                ),
                file,
                fetchExportAsset,
                {
                  taken: Object.keys(files),
                  emulatorBlobUrls: isEmulator(),
                },
              );
            for (let [sourcePath, sourceContent] of uploadedAssets.sources)
              entries.set(sourcePath, sourceContent);
            // 运行时保证：上传素材的 Uint8Array 以 ArrayBuffer 背衬，符合 StoredZipEntry。
            let zipEntries: StoredZipEntry[] = [...uploadedAssets.entries] as StoredZipEntry[];
            for (let [entryPath, entryContent] of entries)
              if (imagePathPattern.test(entryPath)) {
                let imageBytes;
                try {
                  imageBytes = base64ToBytes(entryContent.replace(/^data:[^,]*,/, ""));
                } catch {
                  continue;
                }
                zipEntries.push({
                  name: entryPath,
                  data: imageBytes,
                });
              } else
                entryPath.endsWith(".dc.html")
                  ? zipEntries.push({
                      name: entryPath,
                      data: prepareExportDcDocument(entryContent),
                    })
                  : zipEntries.push({
                      name: entryPath,
                      data: entryContent,
                    });
            zipEntries.push({
              name: "support.js",
              data: deps.document.assets.supportJs,
            });
            zipEntries.push({
              name: "vendor/react.js",
              data: deps.document.assets.reactUmd,
            });
            zipEntries.push({
              name: "vendor/react-dom.js",
              data: deps.document.assets.reactDomUmd,
            });
            let baseName = exportFileName(
              file,
              deps.document.manifest.current.artboards.find(
                (artboard: Artboard) => artboard.file === file,
              )?.title,
            );
            zipEntries.push({
              name: "README.md",
              data: designExportReadme(
                baseName,
                file,
                [...entries.keys()].filter(
                  (otherFile?) => otherFile !== file,
                ),
                uploadedAssets,
              ),
            });
            let zipBlob = createStoredZip(zipEntries),
              zipName = baseName + "-html.zip",
              saveResult = await saveThroughHost(
                zipBlob,
                zipName,
              ),
              missingSuffix = missingExportAssetSuffix(
                uploadedAssets.missing,
              );
            saveResult.outcome === "saved" &&
              missingSuffix === undefined &&
              deps.feedback.showToast(uiMessage("canvas.designCanvas.saved") + zipName + ".", "success");
            saveResult.outcome !== "withheld" &&
              saveResult.outcome !== "declined" &&
              missingSuffix !== undefined &&
              deps.feedback.showToast(
                (saveResult.outcome === "saved" ? uiMessage("canvas.designCanvas.saved") : uiMessage("canvas.designCanvas.built")) +
                  zipName +
                  ", " +
                  missingSuffix,
                "error",
              );
            saveResult.outcome === "withheld" &&
              deps.feedback.showToast(downloadsWithheldMessage);
            if (saveResult.outcome === "unsupported") {
              try {
                let downloadLink = (document).createElement(
                  "a",
                );
                downloadLink.href = URL.createObjectURL(zipBlob);
                downloadLink.download = zipName;
                downloadLink.rel = "noopener";
                downloadLink.style.display = "none";
                (document).body.appendChild(downloadLink);
                downloadLink.click();
                downloadLink.remove();
                setTimeout(
                  () => URL.revokeObjectURL(downloadLink.href),
                  6e4,
                );
              } catch {}
              (window).dispatchEvent(
                new CustomEvent(exportDeliveryEventName, {
                  detail: {
                    url: "",
                    filename: zipName,
                    embedWarningCount: 0,
                    file: {
                      blob: zipBlob,
                      mime: "application/zip",
                    },
                    refusal: saveResult.code,
                  },
                }),
              );
            }
            reportExportOutcome(
              classifyExportSaveOutcome("zip", saveResult.outcome),
              designAnalyticsEvents.exported.zip,
            );
          } catch (error) {
            healthReporter.report(
              ...classifyExportFailure("zip"),
            );
            deps.feedback.showToast(
              uiMessage("canvas.designCanvas.couldnTBuildTheHTML") + String(error),
              "error",
            );
          } finally {
            deps.execution.setExportBusy(false);
          }
        }
      }

/** PDF 格式导出的生成函数：拒绝并发导出，收集各画板页面生成 PDF，汇总警告并上报导出事件。 */
type ExportDeliveryState = { current: ExportDeliveryValue };

interface PdfExportContext {
  readonly selection: {
    readonly focusedFile: { current: string | null };
    readonly current: Ref<CanvasSelection>;
    readonly fullscreenFile: { current: string | null };
    readonly printableArtboards: PrintableArtboard[];
  };
  readonly picker: {
    readonly chooseArtboards: (kind: ExportPickKind, selection: { picked: Set<string>; scale: number }, abortSignal: AbortSignal, maxDurationMs?: number) => Promise<ExportPickChoice>;
    readonly endPicking: () => void;
    readonly canPickArtboards: boolean;
    readonly fullExportEnabled: boolean;
    readonly validatePrintableArtboards: (input?: ReadonlySet<string>, options?: number) => PrintableValidation;
  };
  readonly execution: {
    readonly exporting: { current: boolean };
    readonly setExportBusy: (busy: boolean) => void;
    readonly isExportBusy: () => boolean;
    readonly withPlayPreviewClosed: WithPlayPreviewClosed;
  };
  readonly capture: {
    readonly waitForFrame: (file: string) => Promise<HTMLIFrameElement | null>;
    readonly describeScope: DescribeScope;
    readonly canFitArtboard: (file: string) => boolean;
    readonly rules: FlowExportOptions & { settle?: boolean };
    readonly textEncoding: "unicode" | "winansi";
    readonly taggedPdf: boolean;
  };
  readonly delivery: {
    readonly state: ExportDeliveryState;
  };
  readonly feedback: {
    readonly showToast: ShowToast;
  };
}

export async function producePdfExport(deps: PdfExportContext, request: ExportProduceRequest): Promise<ExportFile> {
        deps.delivery.state.current = {
          notes: [],
          refused: false,
        };
        let refuseExport = (
            message: string,
            toastKind?: string,
            reason: Parameters<typeof reportExportEvent>[0] = "refused",
          ): never => {
            throw (
              (deps.delivery.state.current.refused = true),
              // 运行时保证：null 时查表得到 undefined，上报器忽略；保持原实现。
              reportExportEvent(reason as Parameters<typeof reportExportEvent>[0]),
              deps.feedback.showToast(message, toastKind),
              new Error(message)
            );
          },
          text =
            uiMessage("canvas.designCanvas.anotherExportIsStillRunning");
        if (deps.execution.isExportBusy()) return refuseExport(text);
        let pickedExport = null;
        if (
          request.interactive &&
          deps.picker.fullExportEnabled &&
          deps.picker.canPickArtboards &&
          ((pickedExport = await deps.picker.chooseArtboards(
            "pdf",
            {
              picked: initialExportPickedFiles(
                "pdf",
                deps.selection.printableArtboards,
                deps.selection.fullscreenFile.current,
                deps.selection.current.current.artboards,
                deps.selection.focusedFile.current,
              ),
              scale: 1,
            },
            request.signal,
          )),
          deps.execution.exporting.current)
        ) {
          deps.picker.endPicking();
          return refuseExport(text);
        }
        let printableSelection = pickedExport
          ? deps.picker.validatePrintableArtboards(new Set(pickedExport.files), 1)
          : deps.picker.validatePrintableArtboards();
        if (!printableSelection.ok) {
          deps.picker.endPicking();
          return refuseExport(printableSelection.reason);
        }
        let controller = new AbortController(),
          deadlineTimer = setTimeout(
            () => controller.abort(),
            55e3,
          );
        pickedExport?.signal.addEventListener(
          "abort",
          () => controller.abort(),
        );
        let { signal: abortSignal } = controller,
          scopeInfo = deps.capture.describeScope(printableSelection.printable.length, "whole"),
          documentName = !scopeInfo.partial
            ? (document).title || "design"
            : (sanitizeExportFileName(
                (document).title,
                100,
              ) || "design") + "-selection";
        deps.execution.setExportBusy(true);
        try {
          let { blob: pdfBlob, ...pdfReport } = await deps.execution.withPlayPreviewClosed(
            printableSelection.printable,
            () =>
              collectPdfExportPages(
                printableSelection.printable,
                deps.capture.waitForFrame,
                documentName,
                {
                  signal: abortSignal,
                  rules: deps.capture.rules,
                  textEncoding: deps.capture.textEncoding,
                  tagged: deps.capture.taggedPdf,
                },
              ),
          );
          if (pickedExport?.signal.aborted) throw new ExportCancelled();
          reportExportBuilt({
            ...pdfExportWarnings(pdfReport),
            ...scopeInfo,
            picked: pickedExport !== null,
          });
          deps.delivery.state.current.notes = pdfExportMessage(
            pdfReport,
            printableSelection.printable.length,
            {
              embeds: true,
              fitAdvice: pdfReport.emptyTailFiles.some(deps.capture.canFitArtboard),
            },
          );
          return {
            filename: pdfReport.filename,
            data: pdfBlob,
          };
        } catch (error) {
          if (pickedExport?.signal.aborted) throw new ExportCancelled();
          console.error("[design/export]", error);
          if (abortSignal.aborted && error === abortSignal.reason)
            return refuseExport(
              uiMessage("canvas.designCanvas.preparingThisDesignSPDF"),
              "error",
              "timedOut",
            );
          throw (
            reportExportEvent("failed"),
            deps.feedback.showToast(
              "PDF export failed: " +
                errorMessage(error) +
                ".",
              "error",
            ),
            error
          );
        } finally {
          clearTimeout(deadlineTimer);
          deps.picker.endPicking();
          deps.execution.setExportBusy(false);
        }
      }

/** 整份设计导出 PNG 时运行：在截止时间内逐个截取画板图像，必要时降低缩放，汇总裁切与字体警告，可取消。 */
interface PngBatchCaptureContext {
  readonly capture: {
    readonly artboardEntries: Ref<ReadonlyMap<string, ExportFrameEntry>>;
    readonly waitForFrame: (file: string) => Promise<HTMLIFrameElement | null>;
    readonly describeScope: DescribeScope;
    readonly rules: FlowExportOptions & { settle?: boolean };
  };
  readonly execution: {
    readonly setExportBusy: (busy: boolean) => void;
  };
  readonly picker: {
    readonly endPicking: () => void;
  };
  readonly delivery: {
    readonly state: ExportDeliveryState;
  };
  readonly feedback: {
    readonly showToast: ShowToast;
  };
}

export async function captureArtboardPngsForExport(deps: PngBatchCaptureContext, artboards: PrintableArtboard[],
        request: ExportPickChoice,
        startedAt: number): Promise<ExportFile> {
        let scopeInfo = deps.capture.describeScope(artboards.length, "whole"),
          refuseExport = (
            message: string,
            toastKind?: string,
            reason: Parameters<typeof reportExportEvent>[0] = "refused",
          ): never => {
            throw (
              (deps.delivery.state.current.refused = true),
              // 运行时保证：null 时查表得到 undefined，上报器忽略；保持原实现。
              reportExportEvent(reason as Parameters<typeof reportExportEvent>[0]),
              deps.feedback.showToast(message, toastKind),
              new Error(message)
            );
          };
        if (request.signal.aborted)
          throw (deps.picker.endPicking(), new ExportCancelled());
        let controller = new AbortController(),
          deadlineTimer = setTimeout(
            () => controller.abort(),
            interactiveExportDeadline(startedAt) - Date.now(),
          );
        request.signal.addEventListener(
          "abort",
          () => controller.abort(),
        );
        let { signal: abortSignal } = controller,
          failedArtboardLabel: string | null = null,
          reducedSizeLabels: string[] = [],
          index = 0;
        deps.execution.setExportBusy(true);
        try {
          let captureSummary = await captureExportArtboards(
            artboards,
            async (artboard: Artboard): Promise<ExportCapturedImage> => {
              let artboardLabel =
                  '"' +
                  (artboard.title ??
                    exportBaseFileName(artboard.file)) +
                  '"',
                frameElement = await deps.capture.waitForFrame(artboard.file);
              abortSignal.throwIfAborted();
              let previewHandle = frameElement
                ? createPreviewHandle(frameElement)
                : null;
              if (deps.capture.artboardEntries.current.get(artboard.file)?.isBlocked())
                return refuseExport(
                  artboardLabel +
                    "\u2019s preview is stopped \u2014 reload it before exporting.",
                );
              if (!frameElement || !previewHandle)
                return refuseExport(
                  artboardLabel +
                    " is still loading \u2014 try again in a moment.",
                );
              if (frameElement.getBoundingClientRect().width === 0)
                return refuseExport(
                  artboardLabel +
                    " isn\u2019t on screen to capture \u2014 scroll to it, then try again.",
                );
              let captured;
              try {
                captured = await captureArtboardImage(
                  previewHandle,
                  "png",
                  request.scale,
                  getArtboardCaptureOptions(artboard, {
                    ...deps.capture.rules,
                    settle:
                      deps.capture.rules.settle &&
                      index < captureSettleLimit,
                  }),
                );
              } catch (captureError) {
                throw ((failedArtboardLabel = artboardLabel), captureError);
              }
              if (request.signal.aborted) throw new ExportCancelled();
              return captured.ok
                ? ((index += captured.settleMs ?? 0),
                  artboardNeedsScaledDownExport(artboard) &&
                    reducedSizeLabels.push(artboardLabel),
                  {
                    bytes: dataUrlToBytes(captured.uri),
                    blank: captured.embedWarningCount,
                    clipped: captured.clipped,
                    fontFallback: captured.fontWarningCount,
                    hiddenContent: captured.hiddenContent,
                  })
                : refuseExport(
                    uiMessage("canvas.designCanvas.couldnTCapture") +
                      artboardLabel +
                      " \u2014 it has nothing visible to export.",
                    "error",
                  );
            },
            {
              signal: abortSignal,
            },
          );
          if (request.signal.aborted) throw new ExportCancelled();
          reportExportBuilt({
            ...describeExportCaptureWarnings(
              captureSummary,
              reducedSizeLabels.length,
            ),
            ...scopeInfo,
            picked: true,
          });
          deps.delivery.state.current.notes = [
            ...(reducedSizeLabels.length > 0
              ? [
                  uiMessage("canvas.designCanvas.saved") +
                    (reducedSizeLabels.length > 3
                      ? String(reducedSizeLabels.length) + " artboards"
                      : reducedSizeLabels.join(", ")) +
                    " at a reduced size: over the capture limit.",
                ]
              : []),
            ...(captureSummary.clipped.length > 0
              ? [clippedArtboardsMessage(captureSummary.clipped)]
              : []),
            ...fontSubstitutionWarnings(captureSummary.fontFallback),
            ...(captureSummary.blank === 1
              ? [
                  "1 image could not be embedded and renders blank in the PNGs.",
                ]
              : captureSummary.blank > 1
                ? [
                    String(captureSummary.blank) +
                      " images could not be embedded and render blank in the PNGs.",
                  ]
                : []),
          ];
          return {
            filename:
              (sanitizeExportFileName(
                (document).title,
                100,
              ) || "design") + "-png.zip",
            data: captureSummary.blob,
          };
        } catch (error) {
          if (request.signal.aborted) throw new ExportCancelled();
          if (
            deps.delivery.state.current.refused ||
            error instanceof ExportCancelled
          )
            throw error;
          console.error(
            "[design/export] PNG archive failed" +
              (failedArtboardLabel !== null ? " capturing " + failedArtboardLabel : "") +
              ": " +
              (error instanceof Error ? error.name : typeof error),
          );
          if (abortSignal.aborted && error === abortSignal.reason)
            return refuseExport(
              uiMessage("canvas.designCanvas.preparingTheseArtboardsPNGsTook") +
                (request.scale === 2 ? "1\xD7, or " : "") +
                uiMessage("canvas.designCanvas.fewerArtboards"),
              "error",
              "timedOut",
            );
          throw (
            reportExportEvent("failed"),
            deps.feedback.showToast(
              failedArtboardLabel !== null
                ? uiMessage("canvas.designCanvas.couldnTCapture") +
                    failedArtboardLabel +
                    " as a PNG. " +
                    (request.scale === 2
                      ? uiMessage("canvas.designCanvas.try1OrExportWithout")
                      : uiMessage("canvas.designCanvas.tryAgainWithoutIt"))
                : uiMessage("canvas.designCanvas.couldnTExportTheseArtboards"),
              "error",
            ),
            error
          );
        } finally {
          clearTimeout(deadlineTimer);
          deps.picker.endPicking();
          deps.execution.setExportBusy(false);
        }
      }

/** PNG 格式导出的生成函数：根据导出选择挑选画板与缩放，单张直接截取、多张交给 captureArtboardPngsForExport，并处理超大与超时。 */
interface PngExportContext {
  readonly selection: {
    readonly focusedFile: { current: string | null };
    readonly current: Ref<CanvasSelection>;
    readonly fullscreenFile: { current: string | null };
    readonly printableArtboards: PrintableArtboard[];
    readonly pageContents: { current: { artboards: PrintableArtboard[] } };
  };
  readonly picker: {
    readonly chooseArtboards: (kind: ExportPickKind, selection: { picked: Set<string>; scale: number }, abortSignal: AbortSignal, maxDurationMs?: number) => Promise<ExportPickChoice>;
    readonly endPicking: () => void;
    readonly canPickArtboards: boolean;
  };
  readonly execution: {
    readonly exporting: { current: boolean };
    readonly setExportBusy: (busy: boolean) => void;
    readonly isExportBusy: () => boolean;
  };
  readonly capture: {
    readonly getArtboardTitle: (file: string) => string;
    readonly artboardEntries: Ref<ReadonlyMap<string, ExportFrameEntry>>;
    readonly waitForFrame: (file: string) => Promise<HTMLIFrameElement | null>;
    readonly describeScope: DescribeScope;
    readonly canFitArtboard: (file: string) => boolean;
    readonly capturePngs: (artboards: PrintableArtboard[], request: ExportPickChoice, startedAt: number) => Promise<ExportFile>;
    readonly rules: FlowExportOptions & { settle?: boolean };
  };
  readonly delivery: {
    readonly state: ExportDeliveryState;
    readonly batch: { current: string | null };
  };
  readonly feedback: {
    readonly showToast: ShowToast;
  };
}

export async function producePngExport(deps: PngExportContext, request: ExportProduceRequest & { scale?: number }): Promise<ExportFile> {
        let startedAt = Date.now();
        deps.delivery.state.current = {
          notes: [],
          refused: false,
        };
        let refuseExport = (
            message: string,
            toastKind?: string,
            reason: Parameters<typeof reportExportEvent>[0] | null = "refused",
          ): never => {
            throw (
              (deps.delivery.state.current.refused = true),
              reason !== null && reportExportEvent(reason),
              deps.feedback.showToast(message, toastKind),
              new Error(message)
            );
          },
          text =
            uiMessage("canvas.designCanvas.anotherExportIsStillRunning");
        if (deps.execution.isExportBusy()) return refuseExport(text);
        let artboard,
          isChosen,
          pickedExport = null;
        if (request.interactive && deps.picker.canPickArtboards) {
          let pickedKind: ExportPickKind = request.bundle ? "pngs" : "png",
            pickedFiles = initialExportPickedFiles(
              pickedKind,
              deps.selection.printableArtboards,
              deps.selection.fullscreenFile.current,
              deps.selection.current.current.artboards,
              deps.selection.focusedFile.current,
            ),
            pickedArtboards = deps.selection.printableArtboards.filter(
              (item: PrintableArtboard) => pickedFiles.has(item.file),
            );
          pickedExport = await deps.picker.chooseArtboards(
            pickedKind,
            {
              picked: pickedFiles,
              scale: initialExportScale(
                pickedArtboards,
                deps.delivery.batch.current,
              ),
            },
            request.signal,
          );
          let pageArtboards = deps.selection.pageContents.current.artboards.filter(
              (item: PrintableArtboard) => !item.frameless,
            ),
            chosenArtboards = pickedExport.files.flatMap(
              (file: string) =>
                pageArtboards.find(
                  (pageArtboard: PrintableArtboard) => pageArtboard.file === file,
                ) ?? [],
            );
          if (chosenArtboards.length < pickedExport.files.length || deps.execution.exporting.current) {
            deps.picker.endPicking();
            return refuseExport(
              deps.execution.exporting.current
                ? text
                : (pickedExport.files.length > 1 ? "An" : "The") +
                    " artboard you chose is no longer on this page.",
            );
          }
          if (chosenArtboards.length > 1)
            return deps.capture.capturePngs(chosenArtboards, pickedExport, startedAt);
          artboard = chosenArtboards[0];
          isChosen = true;
        } else {
          let selection = selectExportCaptureArtboard(
            deps.selection.printableArtboards,
            deps.selection.fullscreenFile.current,
            deps.selection.current.current.artboards,
            deps.selection.focusedFile.current,
          );
          if (selection.artboard === null)
            return refuseExport(
              selection.covered
                ? '"' +
                    // 运行时保证：covered 分支说明全屏画板存在。
                    deps.capture.getArtboardTitle(deps.selection.fullscreenFile.current as string) +
                    '" isn\u2019t an artboard. Close its full-window view, then export a PNG.'
                : noExportableArtboardsMessage,
            );
          artboard = selection.artboard;
          isChosen = selection.chosen;
        }
        let scopeInfo = deps.capture.describeScope(
            1,
            pickedExport !== null && request.bundle === true ? "whole" : "one",
          ),
          artboardLabel =
            '"' +
            (artboard.title ??
              exportBaseFileName(artboard.file)) +
            '"',
          deadline = Date.now() + 55e3;
        deps.execution.setExportBusy(true);
        try {
          let frameElement = await deps.capture.waitForFrame(artboard.file);
          if (pickedExport?.signal.aborted) throw new ExportCancelled();
          let previewHandle = frameElement
            ? createPreviewHandle(frameElement)
            : null;
          if (deps.capture.artboardEntries.current.get(artboard.file)?.isBlocked())
            return refuseExport(
              artboardLabel +
                "\u2019s preview is stopped \u2014 reload it before exporting.",
            );
          if (!frameElement || !previewHandle)
            return refuseExport(
              artboardLabel + " is still loading \u2014 try again in a moment.",
            );
          if (frameElement.getBoundingClientRect().width === 0)
            return refuseExport(
              artboardLabel +
                " isn\u2019t on screen to capture \u2014 scroll to it, then try again.",
            );
          let fittingScales = imageCaptureScaleOptions(
              artboard.w,
              artboard.h,
            )
              .filter(
                (scaleOption: ImageCaptureScale) =>
                  scaleOption.fits && scaleOption.scale <= 2,
              )
              .map((scaleOption: ImageCaptureScale) => scaleOption.scale),
            scaleAttempts = pickedExport
              ? pickedExport.scale === 2 && fittingScales.includes(2)
                ? [2, 1]
                : [1]
              : fittingScales.includes(2) && deps.delivery.batch.current !== artboard.file
                ? [2, 1]
                : [1],
            captureOutcome = await drainArtboardExportCaptures(
              async (scale: number): Promise<ExportCapturedImage | null> => {
                if (pickedExport?.signal.aborted)
                  throw new ExportCancelled();
                let captured = await captureArtboardImage(
                  previewHandle,
                  "png",
                  scale,
                  getArtboardCaptureOptions(artboard, deps.capture.rules),
                );
                return captured.ok
                  ? {
                      bytes: dataUrlToBytes(captured.uri),
                      blank: captured.embedWarningCount,
                      clipped: captured.clipped,
                      fontFallback: captured.fontWarningCount,
                      hiddenContent: captured.hiddenContent,
                    }
                  : null;
              },
              scaleAttempts,
              pickedExport ? 1 / 0 : maxExportFileBytes,
              deadline,
            );
          if (pickedExport?.signal.aborted) throw new ExportCancelled();
          if (!captureOutcome.ok) {
            captureOutcome.reason === "no_time" &&
              (deps.delivery.batch.current = artboard.file);
            (captureOutcome.reason === "too_large" ||
              (captureOutcome.reason === "no_time" &&
                captureOutcome.after === "too_large")) &&
              reportExportEvent("tooLarge");
            return refuseExport(
              captureOutcome.reason === "nothing"
                ? uiMessage("canvas.designCanvas.couldnTCapture") +
                    artboardLabel +
                    " \u2014 it has nothing visible to export."
                : captureOutcome.reason === "no_time"
                  ? artboardLabel +
                    (captureOutcome.after === "too_large"
                      ? ` is over the ${String(maxExportFileBytes >> 20)} MB export limit at 2\xD7`
                      : " could not be captured at 2\xD7") +
                    ", and there wasn\u2019t time to try a smaller size. Try again to export it at 1\xD7."
                  : artboardLabel +
                    ` is over the ${String(maxExportFileBytes >> 20)} MB export limit` +
                    (scaleAttempts.length > 1 ? " even at 1\xD7" : "") +
                    ". Export the PDF, or use the artboard\u2019s own Export menu.",
              "error",
              captureOutcome.reason === "nothing"
                ? "refused"
                : captureOutcome.reason === "no_time" &&
                    captureOutcome.after !== "too_large"
                  ? "timedOut"
                  : null,
            );
          }
          let sizeNote =
              captureOutcome.steppedDown !== null
                ? captureOutcome.steppedDown === "too_large"
                  ? ` at 1\xD7 to fit the ${String(maxExportFileBytes >> 20)} MB export limit`
                  : " at 1\xD7: the browser could not capture it at 2\xD7"
                : fittingScales.length === 0
                  ? " at a reduced size: it is larger than the capture limit"
                  : pickedExport
                    ? ""
                    : fittingScales.includes(2)
                      ? scaleAttempts[0] === 1
                        ? " at 1\xD7: at 2\xD7 it ran out of time before"
                        : ""
                      : " at 1\xD7: it is too large to capture at 2\xD7",
            emptyTail =
              !captureOutcome.clipped &&
              getArtboardCaptureMode(artboard, deps.capture.rules) ===
                "full" &&
              isFillPagedExport(artboard) &&
              Date.now() < deadline - 6e3
                ? await measureEmptyExportTail(previewHandle, {
                    w: artboard.w,
                    h: artboard.h,
                  }).catch(() => null)
                : null;
          if (pickedExport?.signal.aborted) throw new ExportCancelled();
          reportExportBuilt({
            blankImages: captureOutcome.blank,
            clipped: captureOutcome.clipped,
            fontFallback: captureOutcome.fontFallback,
            scaledDown:
              captureOutcome.steppedDown !== null || fittingScales.length === 0,
            ...scopeInfo,
            ...captureOutcome.hiddenContent,
            picked: pickedExport !== null,
          });
          deps.delivery.state.current.notes = [
            ...(sizeNote !== "" || !isChosen
              ? [
                  uiMessage("canvas.designCanvas.saved") +
                    artboardLabel +
                    sizeNote +
                    "." +
                    (isChosen
                      ? ""
                      : " To pick a different artboard, select it or open it full-window first."),
                ]
              : []),
            ...(captureOutcome.clipped
              ? [
                  clippedArtboardsMessage([
                    artboard.title ??
                      exportBaseFileName(artboard.file),
                  ]),
                ]
              : []),
            ...(emptyTail !== null &&
            emptyTail >= minEmptyExportTail
              ? [
                  emptyExportTailMessage(
                    [
                      artboard.title ??
                        exportBaseFileName(artboard.file),
                    ],
                    emptyTail,
                    deps.capture.canFitArtboard(artboard.file),
                  ),
                ]
              : []),
            ...fontSubstitutionWarnings(captureOutcome.fontFallback),
            ...(captureOutcome.blank === 1
              ? [
                  "1 image could not be embedded and renders blank in the PNG.",
                ]
              : captureOutcome.blank > 1
                ? [
                    String(captureOutcome.blank) +
                      " images could not be embedded and render blank in the PNG.",
                  ]
                : []),
          ];
          return {
            filename:
              exportFileName(artboard.file, artboard.title) +
              ".png",
            data: captureOutcome.bytes,
          };
        } catch (error) {
          throw pickedExport?.signal.aborted
            ? new ExportCancelled()
            : (deps.delivery.state.current.refused ||
                error instanceof ExportCancelled ||
                (console.error("[design/export]", error),
                reportExportEvent("failed"),
                deps.feedback.showToast(
                  uiMessage("canvas.designCanvas.couldnTExport") +
                    artboardLabel +
                    " as a PNG: " +
                    errorMessage(error) +
                    ". Reload this tab and try again.",
                  "error",
                )),
              error);
        } finally {
          deps.picker.endPicking();
          deps.execution.setExportBusy(false);
        }
      }
