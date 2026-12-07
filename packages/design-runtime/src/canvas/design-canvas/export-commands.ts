import { uiMessage } from "@minedesign/contracts/ui-messages";
import { useCanvasHtmlExport } from "./export-html";
import { Button } from "@minedesign/cds/button/button";
import { reactChromeTheme as React } from "../../editor/chrome/theme";
import { emptyBoardSelection } from "../../editor/selection/canvas-selection";
import { describeExportScope, reportExportDeliveryEvent } from "../../editor/capture/analytics";
import { exportSelectionHint, noExportableArtboardsMessage, selectedExportableArtboards } from "../../export/artboard-menu";
import { downloadsWithheldMessage, useDownloadsWithheld } from "../../platform/host-downloads";
import { exportBaseFileName, sanitizeExportFileName } from "../../editor/capture/file-names";
import { useExportFormats } from "../../export/host-registry";
import { classifyExportAbort, classifyImageDelivery, classifyPdfDelivery } from "../../editor/capture/outcomes";
import { needsPagedExport } from "../../editor/capture/paper-and-scale";
import { exportPdfWithFeedback } from "../../export/pdf/orchestration";
import { exportPickerChromeHeight, useExportPicker } from "../../export/picker";
import { ExportArtboardPickTarget } from "./export-pick-target";
import { designPageId } from "../../platform/file-content";
import { designAnalyticsEvents, healthReporter, reportExportOutcome } from "../../platform/health-and-analytics";
import { fitArtboardHeightToContent } from "./artboards";
import { copyArtboardAsPng, copyArtboardAsSvg } from "./clipboard";
import { captureArtboardPngsForExport, exportArtboardAsPng, exportArtboardSourceZip, producePdfExport, producePngExport, runWithPlayPreviewClosed } from "./export";
import type { ExportPicker } from "../../export/picker";
import type { ExportResultEvent } from "../../export/host-registry";
import type { WithPlayPreviewClosed } from "./export";
import type { FullscreenView } from "./playback";
import type {
  CanvasExportOptions,
  ExportManifest,
  PrintableArtboard,
  PrintableValidation,
  Ref,
  Setter,
  ShowToast,
} from "../../contracts/canvas-export-commands";

export function useCanvasExportCommands({
  assets,
  doc,
  filePath,
  canvasDocumentState,
  artboardEntriesRef,
  documentStateRef,
  activePageIdRef,
  activePageId,
  pagesRef,
  activePageContents,
  activePageContentsRef,
  fullExportEnabled,
  captureRules,
  phoneCanvas,
  embedded,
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
  setPhoneViewRef,
  navigateAfterEdits,
  resetCanvasViewRef,
  exportPickingRef,
  exportChromeHeightRef,
  restoreCameraRef,
  setCanvasTool,
  canvasToolRef,
  bumpToolReset,
  updateArtboardSettings,
  findHomeFocusElement,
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
}: CanvasExportOptions) {
  const [exporting, setExporting] = React.useState(
    false,
  );
  const exportingRef = React.useRef(false);
  const setExportBusy: (input: boolean) => void = React.useCallback(
    (input: boolean): void => {
      exportingRef.current = input;
      setExporting(input);
    },
    [],
  );
  // 保持原实现：宿主未回应时 hook 返回 undefined，下游只按真值判断，这里按布尔值暴露。
  const downloadsWithheld: boolean = useDownloadsWithheld() as boolean;
  const [mountedExportFiles, setMountedExportFiles] = React.useState(
    emptyCanvasNoteSet,
  );
  React.useEffect(() => {
    exporting || setMountedExportFiles(emptyCanvasNoteSet);
  }, [exporting]);
  const waitForExportFrame: (file: string) => Promise<HTMLIFrameElement | null> = React.useCallback(
    async (file: string): Promise<HTMLIFrameElement | null> => {
      const readyFrame = () => {
        const entry = artboardEntriesRef.current.get(file);
        return entry?.isReady() ? entry.previewFrameRef.current : null;
      };
      const existingFrame = readyFrame();
      if (existingFrame) return existingFrame;
      if (
        !activePageContentsRef.current.artboards.some((artboard) => artboard.file === file) ||
        artboardEntriesRef.current.get(file)?.isBlocked()
      ) return null;
      if (phoneCanvas && !embedded && !fullscreenActiveRef.current &&
          (focusedFileRef.current != null || playingFileRef.current != null)) {
        await setPhoneViewRef.current?.("preview");
        handleFramePick();
        setSelectedFile(null);
        setPlayingFile(null);
      }
      setMountedExportFiles(new Set([file]));
      const startedAt = Date.now();
      while (Date.now() - startedAt < artboardFrameReadyTimeoutMs) {
        await new Promise((resolve) => setTimeout(resolve, 100));
        const frame = readyFrame();
        if (frame) return frame;
        if (artboardEntriesRef.current.get(file)?.isBlocked()) return null;
      }
      return null;
    },
    [phoneCanvas, embedded, handleFramePick],
  );
  const printableArtboards: PrintableArtboard[] = React.useMemo(
    () => activePageContents.artboards.filter((artboard) => !artboard.frameless),
    [activePageContents],
  );
  const describeScope: (count: number, scope: "whole" | "one") => ReturnType<typeof describeExportScope> = React.useCallback((count: number, scope: "whole" | "one") => {
    const manifest = documentStateRef.current;
    const activePage = activePageIdRef.current;
    const otherPages = pagesRef.current.filter((page) =>
      page.id !== activePage && manifest.artboards.some((artboard) =>
        !artboard.frameless && designPageId(artboard, manifest.pages) === page.id,
      ),
    ).length;
    return describeExportScope(count, scope, {
      printable: activePageContentsRef.current.artboards.filter((artboard) => !artboard.frameless).length,
      otherPages,
    });
  }, []);
  const picker: ExportPicker = useExportPicker({
    artboards: printableArtboards,
    enter: () => {
      fullscreenFileRef.current !== null ? restoreCameraRef.current() : setPlayingFile(null);
      canvasToolRef.current !== "select" &&
        (setCanvasTool("select"),
        bumpToolReset((previousView: number): number => previousView + 1));
      const previousCamera = cameraController.get(),
        startingPage = activePageIdRef.current;
      setBoardSelection(emptyBoardSelection, "replace");
      exportChromeHeightRef.current = exportPickerChromeHeight;
      resetCanvasViewRef.current();
      return () => {
        exportChromeHeightRef.current = 0;
        !(activePageIdRef.current !== startingPage || playingFileRef.current !== null) &&
          (fullscreenFileRef.current !== null
            ? setFullscreenView(
                (previousView: FullscreenView | null): FullscreenView | null =>
                  previousView && {
                    ...previousView,
                    prev: previousCamera,
                  },
              )
            : cameraController.set(previousCamera, true));
      };
    },
    onLapse: () =>
      showToast(
        uiMessage("canvas.designCanvas.noArtboardWasChosenIn"),
      ),
    onStage: reportExportDeliveryEvent,
    homeFocus: () =>
      findHomeFocusElement(focusedFileRef.current) ??
      canvasContainerRef.current?.querySelector(
        "[data-mega-title-text]:not([inert])",
      ) ??
      null,
  });
  const {
      choose: chooseArtboards,
      isUp: isPickerOpen,
      end: endPicking,
      pick: pickArtboards,
      leave: leavePicking,
    } = picker;
  const picking = picker.session !== null;
  exportPickingRef.current = picking;
  const exportBusy = exporting || picking;
  const isExportBusy = React.useCallback(
    () => exportingRef.current || isPickerOpen(),
    [isPickerOpen],
  );
  const withPlayPreviewClosed: WithPlayPreviewClosed = React.useCallback(
    (...args: Parameters<typeof runWithPlayPreviewClosed> extends [unknown, ...infer Rest] ? Rest : never) => runWithPlayPreviewClosed({
      view: { container: canvasContainerRef, setPlayingFile: setPlayingFile, playingFile: playingFileRef, navigateAfterEdits: navigateAfterEdits, restoreCamera: restoreCameraRef, fullscreenFile: fullscreenFileRef, setFullscreenView: setFullscreenView, fullscreenView: fullscreenViewRef, landingFile: landingFileRef },
      artboards: { entries: artboardEntriesRef, pageContents: activePageContentsRef },
      picker: { isOpen: isPickerOpen, fullExportEnabled: fullExportEnabled },
    }, ...args),
    [navigateAfterEdits, fullExportEnabled, isPickerOpen],
  // 运行时保证：runWithPlayPreviewClosed 原样返回 closeOptions 的结果，与 WithPlayPreviewClosed 的泛型签名一致。
  ) as WithPlayPreviewClosed;
  const selectExportTargets: (input: { files: Iterable<string> }, options?: string) => void = React.useCallback(
    (input: { files: Iterable<string> }, options?: string): void =>
      pickArtboards(input.files, options === "toggle"),
    [pickArtboards],
  );
  function renderExportTarget(file: string) {
    const artboard = printableArtboards.find((candidate: PrintableArtboard) => candidate.file === file);
    return artboard ? React.createElement(ExportArtboardPickTarget, { artboard, picker }) : null;
  }
  const canPickArtboards = !embedded && !phoneCanvas && !commenting && printableArtboards.length > 1;
  const textEncoding = fullExportEnabled ? "unicode" : "winansi";
  const taggedPdf = fullExportEnabled;
  const leaveExportPicker = React.useCallback(() => {
    leavePicking() &&
      showToast(
        uiMessage("canvas.designCanvas.leavingThatViewCancelledThe"),
      );
  }, [leavePicking, showToast]);
  React.useEffect(() => {
    leaveExportPicker();
  }, [activePageId, leaveExportPicker]);
  React.useEffect(() => {
    if (fullscreenView != null || playingFile != null || commenting) leaveExportPicker();
  }, [fullscreenView, playingFile, commenting, leaveExportPicker]);
  const fitArtboardsToContent = React.useCallback(
    (...args: Parameters<typeof fitArtboardHeightToContent> extends [unknown, ...infer Rest] ? Rest : never) => fitArtboardHeightToContent({
      artboards: { getTitle: getArtboardTitle, editable: editableRef, entries: artboardEntriesRef, updateSettings: updateArtboardSettings, manifest: documentStateRef, pageContents: activePageContentsRef },
      capture: { waitForFrame: waitForExportFrame },
      execution: { setBusy: setExportBusy, isBusy: isExportBusy, withPreviewClosed: withPlayPreviewClosed },
      feedback: { hideToast: hideToast, showToast: showToast },
    }, ...args),
    [
      waitForExportFrame,
      isExportBusy,
      hideToast,
      updateArtboardSettings,
      setExportBusy,
      showToast,
      withPlayPreviewClosed,
    ],
  );
  const canFitArtboard: (input: string) => boolean = React.useCallback(
    (input: string): boolean => {
      if (!fullExportEnabled || embedded || !editable) return false;
      const artboard = documentStateRef.current.artboards.find((candidate) => candidate.file === input);
      return artboard !== undefined && needsPagedExport(artboard);
    },
    [editable, fullExportEnabled, embedded],
  );
  const renderFitAction = React.useCallback(
    (
      items: string[],
      options: boolean | undefined,
      context: () => void,
      keepToastUntilFit: boolean = false,
    ) => {
      const titleCharacters = [...getArtboardTitle(items[0] ?? "")],
        label =
          items.length > 1
            ? uiMessage("canvas.designCanvas.fit2") + String(items.length) + " frames to content"
            : options
              ? uiMessage("canvas.designCanvas.fit3") +
                (titleCharacters.length > 24
                  ? titleCharacters.slice(0, 23).join("") + "\u2026"
                  : titleCharacters.join("")) +
                '" to content'
              : uiMessage("canvas.designCanvas.fitHeightToContent");
      keepToastUntilFit ||
        (window).setTimeout(
          context,
          canvasExportSettleTimeoutMs,
        );
      return React.createElement(Button, {
        size: "sm",
        "data-testid": "dc-fit-height",
        onClick: () => fitArtboardsToContent(items, context),
      }, label);
    },
    [fitArtboardsToContent],
  );
  const exportArtboardPng = React.useCallback(
    (...args: Parameters<typeof exportArtboardAsPng> extends [unknown, ...infer Rest] ? Rest : never) => exportArtboardAsPng({
      capture: { artboardEntries: artboardEntriesRef, waitForFrame: waitForExportFrame, describeScope: describeScope, canFitArtboard: canFitArtboard, renderFitAction: renderFitAction, manifest: canvasDocumentState, rules: captureRules },
      execution: { setExportBusy: setExportBusy, downloadsWithheld: downloadsWithheld, exportBusy: exportBusy },
      feedback: { hideToast: hideToast, showToast: showToast },
    }, ...args),
    [
      downloadsWithheld,
      waitForExportFrame,
      exportBusy,
      canvasDocumentState.artboards,
      captureRules,
      canFitArtboard,
      renderFitAction,
      hideToast,
      describeScope,
      showToast,
    ],
  );
  const copyArtboardPng = React.useCallback(
    (...args: Parameters<typeof copyArtboardAsPng> extends [unknown, ...infer Rest] ? Rest : never) => copyArtboardAsPng({
      capture: { artboardEntries: artboardEntriesRef, waitForFrame: waitForExportFrame, canFitArtboard: canFitArtboard, renderFitAction: renderFitAction, pageContents: activePageContentsRef, rules: captureRules },
      execution: { setExportBusy: setExportBusy, downloadsWithheld: downloadsWithheld, isExportBusy: isExportBusy },
      feedback: { hideToast: hideToast, showToast: showToast },
    }, ...args),
    [
      downloadsWithheld,
      waitForExportFrame,
      isExportBusy,
      captureRules,
      canFitArtboard,
      renderFitAction,
      hideToast,
      setExportBusy,
      showToast,
    ],
  );
  const copyArtboardSvg = React.useCallback(
    (...args: Parameters<typeof copyArtboardAsSvg> extends [unknown, ...infer Rest] ? Rest : never) => copyArtboardAsSvg({
      capture: { artboardEntries: artboardEntriesRef, waitForFrame: waitForExportFrame, canFitArtboard: canFitArtboard, renderFitAction: renderFitAction, pageContents: activePageContentsRef, rules: captureRules },
      execution: { setExportBusy: setExportBusy, downloadsWithheld: downloadsWithheld, isExportBusy: isExportBusy },
      feedback: { hideToast: hideToast, showToast: showToast },
    }, ...args),
    [
      downloadsWithheld,
      waitForExportFrame,
      isExportBusy,
      captureRules,
      canFitArtboard,
      renderFitAction,
      hideToast,
      setExportBusy,
      showToast,
    ],
  );
  const exportArtboardHtmlZip = React.useCallback(
    (...args: Parameters<typeof exportArtboardSourceZip> extends [unknown, ...infer Rest] ? Rest : never) => exportArtboardSourceZip({
      document: { assets: assets, doc: doc, manifest: documentStateRef },
      capture: { artboardEntries: artboardEntriesRef },
      execution: { setExportBusy: setExportBusy, downloadsWithheld: downloadsWithheld, exportBusy: exportBusy },
      feedback: { showToast: showToast },
    }, ...args),
    [assets, doc, downloadsWithheld, exportBusy, showToast],
  );
  const htmlExport = useCanvasHtmlExport({
    assets,
    doc,
    filePath,
    artboards: artboardEntriesRef,
    manifest: documentStateRef,
    activePage: activePageIdRef,
    playPreview: fullscreenFileRef,
    importerReady: fullExportEnabled,
    showToast,
  });
  const exportArtboardPdf: (input: string) => Promise<void> = React.useCallback(
    async (input: string): Promise<void> => {
      if (exportBusy) return;
      if (downloadsWithheld) {
        showToast(downloadsWithheldMessage);
        return;
      }
      const artboard: PrintableArtboard | undefined = canvasDocumentState.artboards.find(
        (candidate: PrintableArtboard) => candidate.file === input,
      );
      if (artboard) {
        setExportBusy(true);
        try {
          const iframe = await waitForExportFrame(input);
          if (!iframe || iframe.getBoundingClientRect().width === 0) {
            showToast(
              artboardEntriesRef.current.get(input)?.isBlocked()
                ? uiMessage("canvas.designCanvas.thisArtboardSPreviewIs")
                : uiMessage("canvas.designCanvas.thisArtboardIsnTVisible"),
            );
            healthReporter.report(
              ...classifyExportAbort("pdf"),
            );
            return;
          }
          let toastId: string | undefined;
          await exportPdfWithFeedback(
            [artboard],
            // 解析器现在接受同步返回的已就绪 iframe（orchestration 侧 await 两者等价）。
            (): HTMLIFrameElement => iframe,
            artboard.title ?? exportBaseFileName(input),
            (...toastArgs: unknown[]) =>
              (toastId = showToast(...toastArgs)),
            {
              rules: captureRules,
              textEncoding,
              tagged: taggedPdf,
              scope: describeScope(1, "one"),
            },
            {
              eligible: canFitArtboard,
              action: (
                files: string[],
                options: boolean,
                context: boolean,
              ) =>
                renderFitAction(
                  files,
                  options,
                  () =>
                    toastId !== undefined && hideToast(toastId),
                  context,
                ),
            },
          );
        } finally {
          setExportBusy(false);
        }
      }
    },
    [
      downloadsWithheld,
      waitForExportFrame,
      exportBusy,
      canvasDocumentState.artboards,
      captureRules,
      canFitArtboard,
      renderFitAction,
      hideToast,
      taggedPdf,
      textEncoding,
      describeScope,
      showToast,
    ],
  );
  const validatePrintableArtboards: (input?: ReadonlySet<string>, options?: number) => PrintableValidation = React.useCallback(
    (input?: ReadonlySet<string>, options: number = 2): PrintableValidation => {
      const candidates: PrintableArtboard[] = input
        ? selectedExportableArtboards(
            activePageContentsRef.current.artboards,
            input,
          )
        : printableArtboards;
      if (input && candidates.length < options)
        return {
          ok: false,
          reason:
            options > 1
              ? exportSelectionHint
              : uiMessage("canvas.designCanvas.noneOfTheArtboardsYou"),
          stopped: false,
        };
      if (candidates.length === 0)
        return {
          ok: false,
          reason: noExportableArtboardsMessage,
          stopped: false,
        };
      const blockedArtboard: PrintableArtboard | undefined = candidates.find(
        (artboard: PrintableArtboard) =>
          artboardEntriesRef.current.get(artboard.file)?.isBlocked(),
      );
      return blockedArtboard
        ? {
            ok: false,
            reason:
              '"' +
              (blockedArtboard.title ??
                exportBaseFileName(blockedArtboard.file)) +
              '"\u2019s preview is stopped \u2014 reload it before exporting.',
            stopped: true,
          }
        : {
            ok: true,
            printable: candidates,
          };
    },
    [printableArtboards],
  );
  const exportPagePdf: (input?: ReadonlySet<string>) => Promise<void> = React.useCallback(
    async (input?: ReadonlySet<string>): Promise<void> => {
      if (exportBusy) return;
      if (downloadsWithheld) {
        showToast(downloadsWithheldMessage);
        return;
      }
      const validation = validatePrintableArtboards(input);
      if (!validation.ok) {
        showToast(validation.reason);
        validation.stopped &&
          healthReporter.report(
            ...classifyExportAbort("pdf"),
          );
        return;
      }
      setExportBusy(true);
      try {
        let toastId: string | undefined;
        await withPlayPreviewClosed(
          validation.printable,
          () =>
            exportPdfWithFeedback(
              validation.printable,
              waitForExportFrame,
              input
                ? (sanitizeExportFileName(
                    document.title,
                    100,
                  ) || "design") + "-selection"
                : document.title || "design",
              (...toastArgs: unknown[]) =>
                (toastId = showToast(...toastArgs)),
              {
                rules: captureRules,
                textEncoding,
                tagged: taggedPdf,
                scope: describeScope(validation.printable.length, "whole"),
              },
              {
                eligible: canFitArtboard,
                action: (
                  files: string[],
                  options: boolean,
                  context: boolean,
                ) =>
                  renderFitAction(
                    files,
                    options,
                    () =>
                      toastId !== undefined && hideToast(toastId),
                    context,
                  ),
              },
            ),
        );
      } finally {
        setExportBusy(false);
      }
    },
    [
      validatePrintableArtboards,
      downloadsWithheld,
      waitForExportFrame,
      exportBusy,
      captureRules,
      canFitArtboard,
      renderFitAction,
      hideToast,
      taggedPdf,
      textEncoding,
      describeScope,
      showToast,
      withPlayPreviewClosed,
    ],
  );
  const pdfDelivery = React.useRef({
    notes: [],
    refused: false,
  });
  const producePdf = React.useCallback(
    (...args: Parameters<typeof producePdfExport> extends [unknown, ...infer Rest] ? Rest : never) => producePdfExport({
      selection: { focusedFile: focusedFileRef, current: selectionRef, fullscreenFile: fullscreenFileRef, printableArtboards: printableArtboards },
      picker: { chooseArtboards: chooseArtboards, endPicking: endPicking, canPickArtboards: canPickArtboards, fullExportEnabled: fullExportEnabled, validatePrintableArtboards: validatePrintableArtboards },
      execution: { exporting: exportingRef, setExportBusy: setExportBusy, isExportBusy: isExportBusy, withPlayPreviewClosed: withPlayPreviewClosed },
      capture: { waitForFrame: waitForExportFrame, describeScope: describeScope, canFitArtboard: canFitArtboard, rules: captureRules, textEncoding: textEncoding, taggedPdf: taggedPdf },
      delivery: { state: pdfDelivery },
      feedback: { showToast: showToast },
    }, ...args),
    [
      validatePrintableArtboards,
      canPickArtboards,
      chooseArtboards,
      endPicking,
      waitForExportFrame,
      isExportBusy,
      captureRules,
      fullExportEnabled,
      canFitArtboard,
      taggedPdf,
      textEncoding,
      printableArtboards,
      describeScope,
      setExportBusy,
      showToast,
      withPlayPreviewClosed,
    ],
  );
  const reportPdfResult = React.useCallback(
    (input: ExportResultEvent): void => {
      const { notes, refused } =
        pdfDelivery.current;
      reportExportOutcome(
        classifyPdfDelivery(input, refused),
        designAnalyticsEvents.exported.pdf,
      );
      input.outcome === "delivered" &&
        notes.length > 0 &&
        showToast(
          notes[0],
          undefined,
          notes.length > 1
            ? {
                description: notes.slice(1).join(" "),
              }
            : undefined,
        );
    },
    [showToast],
  );
  const pngDelivery = React.useRef({
    notes: [],
    refused: false,
  });
  const pngBatchRef = React.useRef(null);
  const capturePngs = React.useCallback(
    (...args: Parameters<typeof captureArtboardPngsForExport> extends [unknown, ...infer Rest] ? Rest : never) => captureArtboardPngsForExport({
      capture: { artboardEntries: artboardEntriesRef, waitForFrame: waitForExportFrame, describeScope: describeScope, rules: captureRules },
      execution: { setExportBusy: setExportBusy },
      picker: { endPicking: endPicking },
      delivery: { state: pngDelivery },
      feedback: { showToast: showToast },
    }, ...args),
    [endPicking, waitForExportFrame, captureRules, describeScope, setExportBusy, showToast],
  );
  const producePng = React.useCallback(
    (...args: Parameters<typeof producePngExport> extends [unknown, ...infer Rest] ? Rest : never) => producePngExport({
      selection: { focusedFile: focusedFileRef, current: selectionRef, fullscreenFile: fullscreenFileRef, printableArtboards: printableArtboards, pageContents: activePageContentsRef },
      picker: { chooseArtboards: chooseArtboards, endPicking: endPicking, canPickArtboards: canPickArtboards },
      execution: { exporting: exportingRef, setExportBusy: setExportBusy, isExportBusy: isExportBusy },
      capture: { getArtboardTitle: getArtboardTitle, artboardEntries: artboardEntriesRef, waitForFrame: waitForExportFrame, describeScope: describeScope, canFitArtboard: canFitArtboard, capturePngs: capturePngs, rules: captureRules },
      delivery: { state: pngDelivery, batch: pngBatchRef },
      feedback: { showToast: showToast },
    }, ...args),
    [
      canPickArtboards,
      chooseArtboards,
      endPicking,
      waitForExportFrame,
      isExportBusy,
      captureRules,
      canFitArtboard,
      printableArtboards,
      capturePngs,
      describeScope,
      setExportBusy,
      showToast,
    ],
  );
  const reportPngResult = React.useCallback(
    (input: ExportResultEvent): void => {
      const { notes, refused } =
        pngDelivery.current;
      reportExportOutcome(
        classifyImageDelivery(input, refused),
        designAnalyticsEvents.exported.png,
      );
      input.outcome === "delivered" &&
        notes.length > 0 &&
        showToast(
          notes[0],
          undefined,
          notes.length > 1
            ? {
                description: notes.slice(1).join(" "),
              }
            : undefined,
        );
    },
    [showToast],
  );
  const reportDelivery = React.useCallback(
    (input: ExportResultEvent): void =>
      input.format === "pdf"
        ? reportPdfResult(input)
        : input.format === "png"
          ? reportPngResult(input)
          : htmlExport.reportResult(input),
    [htmlExport.reportResult, reportPdfResult, reportPngResult],
  );
  useExportFormats(
    downloadsWithheld
      ? null
      : [
          {
            format: "html",
            produce: htmlExport.produce,
          },
          {
            format: "pdf",
            produce: producePdf,
            interactive: fullExportEnabled && canPickArtboards,
            disabled: printableArtboards.length === 0,
          },
          ...(fullExportEnabled
            ? [
                {
                  format: "png",
                  produce: producePng,
                  interactive: canPickArtboards,
                  bundle: canPickArtboards,
                  disabled:
                    printableArtboards.length === 0 ||
                    (fullscreenView !== null &&
                      !printableArtboards.some(
                        (input: PrintableArtboard) =>
                          input.file === fullscreenView.file,
                      )),
                },
              ]
            : []),
        ],
    {
      onResult: reportDelivery,
    },
  );
  return {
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
  };
}
