import type { ElementPasteTarget } from "./element-paste-target";
import { copiedAsPngMessage } from "../../editor/accessibility/announcements";
import { copiedAsSvgMessage } from "../../editor/accessibility/announcements";
import { conversionFailedMessage } from "../../editor/accessibility/announcements";
import { exportStillRunningMessage as anotherExportRunningMessage } from "../../editor/accessibility/announcements";
import { noWidthOrHeightMessage as noSizeMessage } from "../../editor/accessibility/announcements";
import { previewStoppedReloadMessage as previewStoppedMessage } from "../../editor/accessibility/announcements";
import { notVisibleMessage } from "../../editor/accessibility/announcements";
import { ClipboardArtboardsResolvedValue } from "../../editor/clipboard/artboards";
import { ClipboardFileTransferRegistry } from "../../editor/clipboard/file-transfer";
import { DesignArtboardsKey } from "../../editor/clipboard/state";
import { downloadsWithheldMessage } from "../../platform/host-downloads";
import { ItsPageHasNothingToDrawMessage } from "../../editor/accessibility/announcements";
import { ItsPictureCouldnTBeMadeTryMessage } from "../../editor/accessibility/announcements";
import { defaultArtboardWidth } from "../../platform/file-content";
import { defaultArtboardHeight } from "../../platform/file-content";
import { projectFileKey } from "../../platform/file-content";
import { afterClipboardSettled } from "../../editor/clipboard/state";
import { allowsClipboardImages } from "../../editor/clipboard/png-copy";
import { annotationClipboardEntries } from "../../editor/clipboard/annotations";
import { annotationVisibleBounds } from "../../platform/file-content";
import { announce } from "../../editor/accessibility/announcer";
import { artboardAppearanceProperties } from "../../platform/file-content";
import { buildArtboardClipboard } from "../../editor/clipboard/artboards";
import { canvasElementSelectionCount } from "../../editor/selection/canvas-selection";
import { captureArtboardImage } from "../../editor/capture/image";
import { captureClipboardSvg } from "../../editor/clipboard/svg-copy";
import { clearClipboardBuffers } from "../../editor/clipboard/state";
import { clipboardContainsFileNames } from "../../editor/clipboard/native";
import { clipboardGeneration } from "../../editor/clipboard/state";
import { clipboardObjectStamp } from "../../editor/clipboard/state";
import { clippedArtboardsMessage } from "../../editor/capture/warnings";
import { clippedSvgCopyMessage } from "../../editor/accessibility/announcements";
import { createCurrentWorkingGeneration } from "../../editor/clipboard/working-files";
import { createPreviewHandle } from "../../preview/evaluation";
import { emptyCanvasSelection } from "../../editor/selection/canvas-selection";
import { errorMessage } from "../../platform/rate-limiter";
import { exportFileName } from "../../editor/capture/file-names";
import { fetchBlobAsset } from "../../platform/blob-cache";
import { formatArtboardNames } from "../../editor/capture/warnings";
import { getActiveClipboardSource } from "../../editor/clipboard/state";
import { getAnnotationClipboard } from "../../editor/clipboard/state";
import { getArtboardCaptureOptions } from "../../editor/capture/warnings";
import { getArtboardClipboard } from "../../editor/clipboard/state";
import { getCachedBlobObjectUrl } from "../../platform/blob-cache";
import { getElementClipboard } from "../../editor/clipboard/state";
import { getExternalFileReferences } from "../../platform/external-files";
import { getKvClient } from "../../platform/file-content";
import { hasBlockingEditorOverlay } from "../../editor/text/typing-target";
import { imagePasteRefusal } from "../../editor/keyboard/paste";
import { isClipboardSettling } from "../../editor/clipboard/state";
import { isEditingInputTarget } from "../../editor/keyboard/find";
import { isImageFile } from "../../platform/image-processing";
import { isLoadingArtboardHtml } from "../../platform/design-document-adapter";
import { isVideoFile } from "../../editor/media/video-upload";
import { markConsumedClipboardStamp } from "../../editor/clipboard/state";
import { mirrorArtboardClipboardStamp } from "../../editor/clipboard/state";
import { missingCopiedImagesMessage } from "../../editor/accessibility/announcements";
import { missingSvgImagesMessage } from "../../editor/accessibility/announcements";
import { normalizeAuthoredHtml } from "../../editor/html/authoring";
import { pngCopyFailureMessage } from "../../editor/accessibility/announcements";
import { pngDataUrlToBlob } from "../../editor/clipboard/png-copy";
import { readArtboardClipboard } from "../../editor/clipboard/state";
import { readBoundedClipboardObject } from "../../editor/clipboard/state";
import { rememberClipboardStamp } from "../../editor/clipboard/state";
import { sanitizePastedHtml } from "../../editor/clipboard/html-sanitization";
import { setArtboardClipboard } from "../../editor/clipboard/state";
import { selectionFromArtboards, setCanvasElementSelection } from "../../editor/selection/canvas-selection";
import { startClipboardMark } from "../../editor/clipboard/state";
import { svgCopyErrorMessage } from "../../editor/clipboard/svg-copy";
import { svgCopyFailureMessage } from "../../editor/accessibility/announcements";
import { textToParagraphHtml } from "../../editor/insert/targets";
import { uiMessage } from "@minedesign/contracts/ui-messages";
import { visibleArtboardCenter } from "../paste-placement";
import { withCaptureViewport } from "../../editor/capture/capture-viewport";
import { wrapInlinePastedHtml } from "../../editor/insert/drop-targets";
import { writeClipboardObject } from "../../editor/clipboard/native";
import { writeClipboardPng } from "../../editor/clipboard/png-copy";
import { writeClipboardSvg } from "../../editor/clipboard/svg-copy";
import { readCanvasClipboardText } from "./shared";
import type { Artboard } from "../../contracts/canvas";
import type { CanvasAnnotation } from "../../contracts/canvas";
import type { CanvasSelection } from "../../editor/selection/canvas-selection";
import type { CanvasArtboardEntry } from "../../contracts/canvas-artboard-entry";
import type { ClipboardArtboardClip } from "../../contracts/clipboard";
import type { ShowToast, ShowToastOptions } from "../../contracts/canvas-export-commands";

/** 画布剪贴板只读取文档内容、画板槽位与清单。 */
interface ClipboardDocument {
  content(): { files: Record<string, string> };
}
/** 剪贴板标记；由当前复制流程创建，缺失时只是不记录戳记。 */
interface ClipboardMarker {
  stamp?: string | null;
  rendition?: string | null;
}
/** 指针落点；粘贴时用它决定目标画板或画布。 */
interface ClipboardPasteTarget {
  file: string | null;
  x: number;
  y: number;
  overAnnotation?: boolean;
}
/** 等待剪贴板写入完成后要补做的事项。 */
interface PendingClipboardCopy {
  files: Set<string>;
  notes: Set<string>;
  mark?: ClipboardMarker;
}

/** 在画布上复制画板或说明时运行：读取画板文件与外观属性，写入应用内画板剪贴板并记录剪贴板标记。 */
export function copyBoardsToClipboard(deps: {
  readonly doc: ClipboardDocument;
  readonly artboardEntries: { current: Map<string, CanvasArtboardEntry> };
  readonly manifest: { artboards: (Artboard & { [key: string]: unknown })[]; annotations?: CanvasAnnotation[] };
}, artboardFiles: ReadonlySet<string>, noteIds: ReadonlySet<string>, getClipboardMarker?: () => ClipboardMarker | undefined): void {
        (async (): Promise<void> => {
          try {
            let artboards = deps.manifest.artboards.filter(
                (artboard: Artboard) => artboardFiles.has(artboard.file),
              ),
              notes = (deps.manifest.annotations ?? []).filter(
                (note: CanvasAnnotation) => noteIds.has(note.id),
              );
            if (artboards.length === 0 && notes.length === 0) {
              setTimeout(
                (): void =>
                  rememberClipboardStamp(getClipboardMarker?.()?.stamp),
                0,
              );
              return;
            }
            await Promise.all(
              artboards.map(
                (artboard: Artboard) =>
                  deps.artboardEntries.current.get(artboard.file)?.flushPending(),
              ),
            );
            let files: Record<string, string> = deps.doc.content().files,
              noteBounds = notes.map(
                (note: CanvasAnnotation) =>
                  annotationVisibleBounds(note),
              ),
              originX: number = Math.min(
                ...artboards.map((box: Artboard) => box.x),
                ...noteBounds.map((box) => box.x),
              ),
              originY: number = Math.min(
                ...artboards.map((box: Artboard) => box.y),
                ...noteBounds.map((box) => box.y),
              ),
              noteEntries = notes.map(
                (note: CanvasAnnotation, index: number) => {
                  let bounds = noteBounds[index];
                  return {
                    spec: note,
                    dx: bounds.x - originX,
                    dy: bounds.y - originY,
                    w: bounds.w,
                    h: bounds.h,
                  };
                },
              ),
              artboardEntries: ClipboardArtboardClip[] = [];
            for (let artboard of artboards) {
              let artboardSource: string =
                (await getKvClient().get(
                  projectFileKey(artboard.file),
                )) ?? files[artboard.file];
              typeof artboardSource != "string" ||
                isLoadingArtboardHtml(artboardSource) ||
                artboardEntries.push({
                  src: artboardSource,
                  stem: artboard.file.replace(/\.dc\.html$/, ""),
                  dx: artboard.x - originX,
                  dy: artboard.y - originY,
                  w: artboard.w,
                  h: artboard.h,
                  ...(artboard.title
                    ? {
                        title: artboard.title,
                      }
                    : {}),
                  ...artboardAppearanceProperties(artboard),
                });
            }
            artboardEntries.length > 0 || (noteEntries.length > 0 && artboards.length === 0)
              ? setArtboardClipboard(
                  artboardEntries,
                  getClipboardMarker?.(),
                  noteEntries,
                )
              : rememberClipboardStamp(getClipboardMarker?.()?.stamp);
          } catch {
            rememberClipboardStamp(getClipboardMarker?.()?.stamp);
          }
        })();
      }

/** 复制到系统剪贴板前运行：把选中的画板与说明序列化为剪贴板数据，并检查体积、未上传文件与未保存修改。 */
export function buildSystemClipboardPayload(deps: {
  readonly doc: ClipboardDocument;
  readonly artboardEntries: { current: Map<string, CanvasArtboardEntry> };
  readonly showDragToast: (message: string) => unknown;
  readonly manifest: { readonly current: { artboards: (Artboard & { [key: string]: unknown })[]; annotations?: CanvasAnnotation[] } };
}, artboardFiles: ReadonlySet<string>, noteIds: ReadonlySet<string>): Record<string, unknown> {
        let artboards = deps.manifest.current.artboards,
          artboardClipboard = buildArtboardClipboard(
            artboards.filter(
              (artboard: Artboard) => artboardFiles.has(artboard.file),
            ),
            artboards,
            deps.doc.content().files,
            getCachedBlobObjectUrl,
            getExternalFileReferences(),
          );
        if (!artboardClipboard && artboardFiles.size > 0) return {};
        if (artboardClipboard?.tooLarge) {
          deps.showDragToast(
            uiMessage("canvas.designCanvas.copiedThisSelectionIsToo", { limitMb: String(String(ClipboardArtboardsResolvedValue >> 20)) }),
          );
          return {};
        }
        let notes = (deps.manifest.current.annotations ?? []).filter(
            (note: CanvasAnnotation) => noteIds.has(note.id),
          ),
          readAssetUrl = (asset: string): string | undefined =>
            getCachedBlobObjectUrl(asset) ??
            (fetchBlobAsset(asset).catch((): undefined => {}),
            undefined),
          noteClipboard = annotationClipboardEntries(
            notes,
            artboardClipboard?.origin ?? null,
            ClipboardArtboardsResolvedValue -
              (artboardClipboard?.json.length ?? 0),
            !artboardClipboard,
            {
              read: readAssetUrl,
              assets: artboardClipboard?.clip.assets ?? {},
            },
          ),
          unreadFilesMessage = (fileCount: number): string =>
            fileCount === 1
              ? "Copied. One uploaded file wasn't read yet, so another canvas would go without it. Copy again in a moment."
              : uiMessage("canvas.designCanvas.copiedUploadsNotReady", { count: String(String(fileCount)) }),
          unsupportedFilesMessage = (fileCount: number): string =>
            fileCount === 1
              ? "Copied. One uploaded file can't travel to another canvas (only images, stylesheets, scripts, fonts and JSON under 4 MB do); add it again there."
              : uiMessage("canvas.designCanvas.copiedUploadsCannotTransfer", { count: String(String(fileCount)) }),
          { left: skipped } = noteClipboard;
        if (!artboardClipboard) {
          noteClipboard.tooLarge
            ? deps.showDragToast(
                noteClipboard.tooLarge === "bounds"
                  ? ClipboardFileTransferRegistry.tooManyNotesToCopy
                  : ClipboardFileTransferRegistry.tooLargeToCopy,
              )
            : skipped.notRead > 0
              ? deps.showDragToast(
                  ClipboardFileTransferRegistry.picturesNotReady(
                    skipped.notRead,
                  ),
                )
              : skipped.cannot > 0
                ? deps.showDragToast(
                    ClipboardFileTransferRegistry.picturesCantGo(
                      skipped.cannot,
                    ),
                  )
                : skipped.noRoom > 0
                  ? deps.showDragToast(
                      ClipboardFileTransferRegistry.picturesWontFit(
                        skipped.noRoom,
                      ),
                    )
                  : skipped.overCap > 0 &&
                    deps.showDragToast(
                      ClipboardFileTransferRegistry.picturesOverCap(
                        skipped.overCap,
                      ),
                    );
          return {
            ...noteClipboard.fields,
            ...(Object.keys(noteClipboard.assets).length > 0
              ? {
                  assets: noteClipboard.assets,
                }
              : {}),
          };
        }
        let notify = (message: string): unknown =>
            deps.showDragToast(
              message +
                (noteClipboard.tooLarge
                  ? ClipboardFileTransferRegistry.notesStayedToo
                  : ""),
            ),
          length: number = artboardClipboard.clip.artboards.filter(
            (artboard: ClipboardArtboardClip) =>
              deps.artboardEntries.current
                .get(artboard.stem + ".dc.html")
                ?.hasPendingEdits(),
          ).length;
        length > 0
          ? notify(
              length === 1
                ? "Copied. One artboard has unsaved edits, so another canvas would get its last saved version. Click outside it, then copy again."
                : uiMessage("canvas.designCanvas.copiedArtboardsUnsaved", { count: String(String(length)) }),
            )
          : artboardClipboard.missingAssets > 0
            ? notify(
                unreadFilesMessage(artboardClipboard.missingAssets + skipped.notRead),
              )
            : skipped.notRead > 0
              ? notify(
                  ClipboardFileTransferRegistry.picturesNotReady(
                    skipped.notRead,
                  ),
                )
              : artboardClipboard.unsupportedAssets > 0
                ? notify(
                    unsupportedFilesMessage(artboardClipboard.unsupportedAssets + skipped.cannot),
                  )
                : skipped.cannot > 0
                  ? notify(
                      ClipboardFileTransferRegistry.picturesCantGo(
                        skipped.cannot,
                      ),
                    )
                  : skipped.noRoom > 0
                    ? notify(
                        ClipboardFileTransferRegistry.picturesWontFit(
                          skipped.noRoom,
                        ),
                      )
                    : noteClipboard.tooLarge &&
                      deps.showDragToast(
                        ClipboardFileTransferRegistry
                          .tooLargeBesideArtboards,
                      );
        return {
          ...artboardClipboard.clip,
          assets: {
            ...artboardClipboard.clip.assets,
            ...noteClipboard.assets,
          },
          ...noteClipboard.fields,
        };
      }

/** 粘贴文本或 HTML 时运行：清理内容后插入目标画板的指定位置；没有目标画板时新建画板承载。 */
export function pasteHtmlIntoArtboard(deps: {
  readonly abandonSelectionGesture: () => void;
  readonly applySelection: (selection: CanvasSelection) => void;
  readonly artboardEntries: { current: Map<string, CanvasArtboardEntry> };
  readonly showDragToast: (message: string) => unknown;
  readonly clearDragToast: (message: string) => void;
  readonly componentName: (file: string) => string;
  readonly editing: { current: boolean };
  readonly pasteHtmlContent: (rect: { x: number; y: number; w: number; h: number }, html: string, options: { doneSay: string; onCreated?: (file: string) => void }) => unknown;
  readonly pageContents: { current: { artboards: Artboard[] } };
}, pastePoint: { file?: string | null; x: number; y: number; placement?: string }, pastedText: string): void {
        if (!deps.editing.current) return;
        let trimmedText: string = pastedText.trim(),
          content: string =
            trimmedText || (getElementClipboard() ?? "").trim();
        if (!content) {
          deps.showDragToast(
            uiMessage("canvas.designCanvas.nothingToPasteHereCopy"),
          );
          return;
        }
        let sanitizeIfHtml = (html: string): string =>
          trimmedText.startsWith("<")
            ? sanitizePastedHtml(html)
            : html;
        if (pastePoint.file == null) {
          let wrappedHtml: string = wrapInlinePastedHtml(
            sanitizeIfHtml(
              content.startsWith("<")
                ? normalizeAuthoredHtml(content)
                : textToParagraphHtml(
                    content,
                    "margin: 0; position: absolute; left: 32px; top: 32px",
                  ),
            ),
          );
          if (!/<[a-z]/i.test(wrappedHtml)) {
            deps.showDragToast(
              uiMessage("canvas.designCanvas.nothingToPasteHereThe"),
            );
            return;
          }
          deps.pasteHtmlContent(
            {
              x: Math.round(
                pastePoint.x - defaultArtboardWidth / 2,
              ),
              y: Math.round(
                pastePoint.y - defaultArtboardHeight / 2,
              ),
              w: defaultArtboardWidth,
              h: defaultArtboardHeight,
            },
            wrappedHtml,
            {
              doneSay: "New artboard from the paste",
              onCreated: pastePoint.placement === "new"
                ? (file: string) => deps.applySelection(selectionFromArtboards(new Set([file])))
                : undefined,
            },
          );
          return;
        }
        let file: string = pastePoint.file,
          artboardName: string = file.replace(/\.dc\.html$/, ""),
          editor: CanvasArtboardEntry | undefined = deps.artboardEntries.current.get(file),
          artboard: Artboard | undefined = deps.pageContents.current.artboards.find(
            (item: Artboard) => item.file === file,
          );
        if (!editor || !artboard) {
          deps.showDragToast(
            uiMessage("canvas.designCanvas.couldNotPasteIntoArtboard", { artboard: String(artboardName) }),
          );
          return;
        }
        let [offsetX, offsetY]: [number, number] = [
          pastePoint.x - artboard.x,
          pastePoint.y - artboard.y,
        ];
        (content.startsWith("<")
          ? editor.insertHtml(sanitizeIfHtml(content), pastePoint.placement === "pointer" ? "artboard-point" : "stage", {
              ox: offsetX,
              oy: offsetY,
            })
          : editor.insertLayerAt(
              {
                x: offsetX,
                y: offsetY,
              },
              (left: number, topOffset: number): string =>
                textToParagraphHtml(
                  content,
                  `margin: 0; position: absolute; left: ${left}px; top: ${topOffset}px`,
                ),
              (): boolean => deps.editing.current,
              (html: string): Promise<number[] | null> | null => {
                let currentEditor: CanvasArtboardEntry | undefined = deps.artboardEntries.current.get(file);
                return currentEditor === editor
                  ? null
                  : currentEditor
                    ? currentEditor.insertHtml(html, "stage")
                    : Promise.resolve(null);
              },
            )
        ).then((insertedIds: number[] | null): void => {
          if (insertedIds != null) {
            if (insertedIds.length === 0) {
              deps.showDragToast(uiMessage("canvas.designCanvas.couldNotPasteNothingChanged"));
              return;
            }
            deps.abandonSelectionGesture();
            deps.applySelection(
              setCanvasElementSelection(
                emptyCanvasSelection,
                file,
                {
                  name: deps.componentName(file),
                  tids: insertedIds,
                  rect: null,
                  count: insertedIds.length,
                },
                false,
              ),
            );
            deps.clearDragToast(uiMessage("canvas.designCanvas.pastedInto") + artboardName);
          }
        });
      }

/** 注册 keydown、copy、paste 监听：决定复制或粘贴走画板、画布说明还是元素剪贴板，并处理粘贴文件与图片拒绝。 */
/** 剪贴板事件只读取这些文档、选区、落点与写入回调。 */
interface ClipboardEventDeps {
  readonly doc: ClipboardDocument;
  readonly focusedFile: { current: string | null };
  readonly selection: { current: CanvasSelection };
  readonly camera: { get(): { x: number; y: number; scale: number } };
  readonly clipboardAdapter: () => ClipboardPasteTarget | null;
  readonly elementPasteTarget: () => ElementPasteTarget | undefined;
  readonly copySelection: () => unknown;
  readonly pasteSelection: (artboardClip: unknown, noteClip: unknown, pasteTarget: ClipboardPasteTarget | null | undefined, canvasPasteTarget: ClipboardPasteTarget | null | undefined) => unknown;
  readonly clipboardSubscription: () => Artboard | null;
  readonly measureViewport: () => { w: number; h: number; top: number };
  readonly copySelectionRef: { current: (() => unknown) | null | undefined };
  readonly pasteSelectionRef: { current: (mark?: unknown) => unknown };
  readonly editing: { current: boolean };
  readonly showDragToast: { current: (message: string) => unknown };
  readonly copyBoards: { current: (files: ReadonlySet<string>, notes: ReadonlySet<string>, marker: () => ClipboardMarker | undefined) => unknown };
  readonly pasteBoards: { current: (artboardClip: unknown, noteClip: unknown, anchor: unknown) => unknown };
  readonly buildClipboardPayload: { current: (files: ReadonlySet<string>, notes: ReadonlySet<string>) => Record<string, unknown> };
  readonly pasteExternal: { current: (foreignArtboards: Record<string, unknown> | undefined, copySelection: unknown) => unknown };
  readonly pasteHtml: { current: (target: ClipboardPasteTarget | null | undefined, text: string) => unknown };
  readonly handleImageDrop: { current: (files: File[], x: number, y: number, source: "pasted", file?: string) => unknown };
  readonly pendingCopy: { current: PendingClipboardCopy | null };
  readonly buildClipboardText: (files: ReadonlySet<string>, notes: ReadonlySet<string>) => { stamp: string; rendition: string };
  readonly pasteTimer: { current: ReturnType<typeof setTimeout> | undefined };
  readonly lastPasteKeyTime: { current: number };
  readonly pendingSelectionOperations: { current: number };
  readonly abandonSelectionGesture: { current: (run: () => void, drop?: unknown) => void };
}

export function subscribeClipboardEvents(deps: ClipboardEventDeps): () => void {
    let keyboardPasteTarget: ElementPasteTarget | undefined;
    let handleKeyDown = (event: KeyboardEvent): void => {
        if (!(event.metaKey || event.ctrlKey) || event.altKey) return;
        let key: string = event.key.toLowerCase();
        if (
          (key !== "c" && key !== "v") ||
          (!deps.editing.current && key !== "c") ||
          isEditingInputTarget(event.target)
        )
          return;
        if (event.shiftKey) {
          key === "v" && (deps.lastPasteKeyTime.current = event.timeStamp);
          return;
        }
        key === "v" && (deps.lastPasteKeyTime.current = -1 / 0);
        if (key === "c") {
          let selection: CanvasSelection = deps.selection.current;
          if (!canvasElementSelectionCount(selection)) {
            let isFocusedFileSelected: boolean =
              deps.focusedFile.current != null &&
              selection.elements.has(deps.focusedFile.current);
            if (!deps.copySelectionRef.current && isFocusedFileSelected) return;
            if (deps.pendingSelectionOperations.current > 0) {
              let clipboardMark = startClipboardMark({
                markable: false,
              });
              deps.abandonSelectionGesture.current((): void => {
                deps.pasteSelectionRef.current(clipboardMark);
              }, clipboardMark.drop);
              event.stopPropagation();
            } else deps.pasteSelectionRef.current() && event.stopPropagation();
            return;
          }
          event.stopPropagation();
          if (event.repeat) return;
          let files: Record<string, string> = deps.doc.content().files;
          if (
            !(selection.artboards.size === 0
              ? selection.notes.size > 0
              : [...selection.artboards].some((file: string): boolean => {
                  let source: string = files[file];
                  return (
                    typeof source == "string" &&
                    !isLoadingArtboardHtml(source)
                  );
                }))
          )
            return;
          let state: PendingClipboardCopy = {
            files: new Set(selection.artboards),
            notes: new Set(selection.notes),
            mark: undefined,
          };
          deps.pendingCopy.current = state;
          deps.copyBoards.current(
            state.files,
            state.notes,
            (): ClipboardMarker | undefined => state.mark,
          );
          createFocusTrap();
          setTimeout((): void => {
            deps.pendingCopy.current === state && (deps.pendingCopy.current = null);
          }, 100);
          return;
        }
        if (hasBlockingEditorOverlay()) return;
        const elementTarget = deps.elementPasteTarget();
        keyboardPasteTarget = elementTarget;
        const artboardClip = getArtboardClipboard(),
          noteClip = getAnnotationClipboard(),
          pasteTarget = deps.clipboardAdapter(),
          canvasPasteTarget: ClipboardPasteTarget | null = pasteTarget?.overAnnotation ? null : pasteTarget,
          hasCopiedElements = getElementClipboard() != null,
          wasSettling = isClipboardSettling();
        if (!artboardClip && !canvasPasteTarget && !hasCopiedElements && !wasSettling) {
          queueMicrotask(() => {
            if (keyboardPasteTarget === elementTarget) keyboardPasteTarget = undefined;
          });
          return;
        }
        const pasteAnchor: unknown = artboardClip
          ? deps.pasteSelection(artboardClip, noteClip, pasteTarget, canvasPasteTarget)
          : null;
        event.stopPropagation();
        clearTimeout(deps.pasteTimer.current);
        deps.pasteTimer.current = setTimeout((): void => {
          if (keyboardPasteTarget === elementTarget) keyboardPasteTarget = undefined;
          let isSettling: boolean =
            wasSettling || isClipboardSettling();
          afterClipboardSettled((): void => {
            if (!deps.editing.current) return;
            const latestArtboardClip = isSettling ? getArtboardClipboard() : artboardClip;
            const legacyTarget = () => isSettling ? deps.clipboardAdapter() : pasteTarget;
            if (latestArtboardClip) {
              const latestNoteClip = isSettling ? getAnnotationClipboard() : noteClip;
              const target = legacyTarget();
              deps.pasteBoards.current(
                latestArtboardClip,
                latestNoteClip,
                isSettling
                  ? deps.pasteSelection(latestArtboardClip, latestNoteClip, target, target?.overAnnotation ? null : target)
                  : pasteAnchor,
              );
              return;
            }
            readCanvasClipboardText().then((text: string) => {
              const source = getActiveClipboardSource({ text, stamp: null, hasImage: false });
              if (source === "buffer" && getElementClipboard() != null) {
                deps.pasteHtml.current(elementTarget, "");
              } else if (source === "text") {
                const target = legacyTarget();
                if (target && !target.overAnnotation) deps.pasteHtml.current(target, text);
              }
            });
          });
        }, 100);
      },
      focusTrap: (HTMLTextAreaElement & { __prev?: Element | null }) | null = null,
      removeFocusTrap = (): void => {
        if (!focusTrap) return;
        let previousFocus: Element | null = focusTrap.__prev ?? null;
        focusTrap.remove();
        focusTrap = null;
        previousFocus instanceof HTMLElement &&
          previousFocus !== document.body &&
          previousFocus.isConnected &&
          previousFocus.focus({
            preventScroll: true,
          });
      },
      createFocusTrap = (): void => {
        removeFocusTrap();
        let textarea: HTMLTextAreaElement & { __prev?: Element | null } = document.createElement(
          "textarea",
        );
        textarea.__prev = document.activeElement;
        textarea.setAttribute("aria-hidden", "true");
        textarea.value = " ";
        textarea.style.cssText =
          "position:fixed;left:0;top:0;width:1px;height:1px;opacity:0;pointer-events:none;border:0;padding:0";
        document.body.appendChild(textarea);
        textarea.focus({
          preventScroll: true,
        });
        textarea.select();
        focusTrap = textarea;
        setTimeout(removeFocusTrap, 0);
      },
      handleCopy = (event: ClipboardEvent): void => {
        let pendingCopy: PendingClipboardCopy | null = deps.pendingCopy.current;
        if (!event.isTrusted || pendingCopy == null) return;
        deps.pendingCopy.current = null;
        let { stamp: stamp, rendition: rendition }: { stamp: string; rendition: string } = deps.buildClipboardText(
          pendingCopy.files,
          pendingCopy.notes,
        );
        event.preventDefault();
        event.stopImmediatePropagation();
        writeClipboardObject(event, DesignArtboardsKey, {
          data: {
            stamp: stamp,
            ...deps.buildClipboardPayload.current(pendingCopy.files, pendingCopy.notes),
          },
          text: rendition,
        }) &&
          ((pendingCopy.mark = {
            stamp: stamp,
            rendition: rendition,
          }),
          mirrorArtboardClipboardStamp(stamp, rendition));
      },
      handlePaste = (event: ClipboardEvent): void => {
        clearTimeout(deps.pasteTimer.current);
        const capturedTarget = keyboardPasteTarget;
        keyboardPasteTarget = undefined;
        if (!deps.editing.current || event.timeStamp - deps.lastPasteKeyTime.current < 1e3)
          return;
        let items: File[] = [...(event.clipboardData?.files ?? [])],
          mediaFiles: File[] = items.filter(
            (file: File): boolean =>
              isImageFile(file) ||
              isVideoFile(file),
          ),
          pastedText: string =
            event.clipboardData?.getData("text/plain") ?? "",
          clipboardObject = readBoundedClipboardObject(event),
          foreignArtboards = readArtboardClipboard(clipboardObject),
          state = {
            text: pastedText,
            stamp: clipboardObjectStamp(clipboardObject),
            hasImage:
              mediaFiles.length > 0 &&
              clipboardContainsFileNames(items, pastedText),
            artboards: foreignArtboards,
          },
          sourceAtDispatch = getActiveClipboardSource(state),
          isInternalElementPaste = sourceAtDispatch === "buffer" && getElementClipboard() != null,
          refusal = imagePasteRefusal(
            event.target,
            sourceAtDispatch === "image",
            pastedText,
            mediaFiles.length > 0 && mediaFiles.every(isVideoFile)
              ? "video"
              : "image",
          );
        refusal.to === "nobody" &&
          (event.preventDefault(),
          event.stopImmediatePropagation(),
          deps.showDragToast.current(refusal.say));
        if (refusal.to !== "canvas") return;
        const elementTarget = capturedTarget ?? deps.elementPasteTarget();
        if (isInternalElementPaste) {
          event.preventDefault();
          event.stopImmediatePropagation();
        }
        let isSettling: boolean = isClipboardSettling(),
          consumeEvent = (shouldStop?: boolean): void => {
            isSettling
              ? markConsumedClipboardStamp(event)
              : (event.preventDefault(),
                shouldStop && event.stopImmediatePropagation());
          };
        afterClipboardSettled(
          (): void => {
            if (!deps.editing.current) return;
            const clipboardSource = getActiveClipboardSource(state);
            if (clipboardSource === "buffer" && getElementClipboard() != null) {
              consumeEvent(true);
              deps.pasteHtml.current(elementTarget, "");
              return;
            }
            const artboardClip = getArtboardClipboard(),
              noteClip = getAnnotationClipboard(),
              pasteTarget = deps.clipboardAdapter(),
              canvasPasteTarget: ClipboardPasteTarget | null = pasteTarget?.overAnnotation ? null : pasteTarget;
            if (clipboardSource === "foreign-artboards") {
              consumeEvent(false);
              deps.pasteExternal.current(foreignArtboards, deps.copySelection());
              return;
            }
            let centeredArtboard: Artboard | null =
                clipboardSource === "image" &&
                (pasteTarget == null
                  ? deps.focusedFile.current == null
                  : pasteTarget.file == null)
                  ? deps.clipboardSubscription()
                  : null,
              imageTarget: ClipboardPasteTarget | null =
                clipboardSource === "image" && centeredArtboard == null ? pasteTarget : null,
              isCanvasImagePaste: boolean =
                clipboardSource === "image" &&
                centeredArtboard == null &&
                imageTarget == null &&
                deps.focusedFile.current == null;
            if (artboardClip && clipboardSource === "artboards") {
              consumeEvent(true);
              deps.pasteBoards.current(
                artboardClip,
                noteClip,
                deps.pasteSelection(artboardClip, noteClip, pasteTarget, canvasPasteTarget),
              );
              return;
            }
            if (
              centeredArtboard == null &&
              imageTarget == null &&
              !isCanvasImagePaste &&
              (clipboardSource === "image" || canvasPasteTarget == null)
            )
              return;
            consumeEvent(true);
            let {
                w: viewportWidth,
                h: viewportHeight,
                top: viewportTop,
              }: { w: number; h: number; top: number } = deps.measureViewport(),
              camera = deps.camera.get();
            if (centeredArtboard != null) {
              let center = visibleArtboardCenter(
                centeredArtboard,
                {
                  ...camera,
                  y: camera.y + viewportTop / camera.scale,
                  width: viewportWidth,
                  height: viewportHeight - viewportTop,
                },
              );
              deps.handleImageDrop.current(
                mediaFiles,
                center.x,
                center.y,
                "pasted",
                centeredArtboard.file,
              );
            } else
              imageTarget != null
                ? deps.handleImageDrop.current(
                    mediaFiles,
                    imageTarget.x,
                    imageTarget.y,
                    "pasted",
                    imageTarget.file ?? undefined,
                  )
                : isCanvasImagePaste
                  ? deps.handleImageDrop.current(
                      mediaFiles,
                      camera.x + viewportWidth / 2 / camera.scale,
                      camera.y + (viewportTop + viewportHeight) / 2 / camera.scale,
                      "pasted",
                    )
                  : deps.pasteHtml.current(
                      canvasPasteTarget,
                      clipboardSource === "text" ? pastedText : "",
                    );
          },
          (): void => markConsumedClipboardStamp(event),
        );
      };
    window.addEventListener("keydown", handleKeyDown, true);
    window.addEventListener("copy", handleCopy, true);
    window.addEventListener("paste", handlePaste, true);
    return (): void => {
      clearTimeout(deps.pasteTimer.current);
      removeFocusTrap();
      window.removeEventListener("keydown", handleKeyDown, true);
      window.removeEventListener("copy", handleCopy, true);
      window.removeEventListener("paste", handlePaste, true);
    };
  }

/** 画板菜单选择复制为 PNG 时运行：截取画板图像并写入系统剪贴板，处理不可见、无法绘制与缺图提示。 */
interface ArtboardClipboardCaptureContext {
  readonly capture: {
    readonly artboardEntries: { current: Map<string, { isBlocked(): boolean }> };
    readonly waitForFrame: (file: string) => Promise<HTMLIFrameElement | null>;
    readonly canFitArtboard: (file: string) => boolean;
    readonly renderFitAction: (files: string[], includeDevice: boolean, onDone: () => void, keepToastUntilFit?: boolean) => ShowToastOptions["action"];
    readonly pageContents: { current: { artboards: { file: string }[] } };
    readonly rules: Parameters<typeof getArtboardCaptureOptions>[1];
  };
  readonly execution: {
    readonly setExportBusy: (busy: boolean) => void;
    readonly downloadsWithheld: boolean;
    readonly isExportBusy: () => boolean;
  };
  readonly feedback: {
    readonly hideToast: (id: string) => void;
    readonly showToast: ShowToast;
  };
}

export function copyArtboardAsPng(deps: ArtboardClipboardCaptureContext, file: string): void {
        if (deps.execution.downloadsWithheld) return;
        if (deps.execution.isExportBusy())
          return void deps.feedback.showToast(anotherExportRunningMessage());
        // 运行时保证：页面内容里的画板是完整画板规格。
        let artboard: Artboard | undefined = deps.capture.pageContents.current.artboards.find(
            (item: { file: string }) => item.file === file,
          ) as Artboard | undefined,
          generationAtStart = clipboardGeneration(),
          isStillCurrent = createCurrentWorkingGeneration(),
          failureMessage: string | null = null,
          isClipboardBlocked: boolean = false,
          state: { blank: number; clipped?: boolean } = {
            blank: 0,
          },
          blobPromise: Promise<Blob | null> = (async (): Promise<Blob | null> => {
            deps.execution.setExportBusy(true);
            try {
              if (!(await allowsClipboardImages())) {
                isClipboardBlocked = true;
                return null;
              }
              let frameElement: HTMLIFrameElement | null = await deps.capture.waitForFrame(file),
                previewHandle = frameElement
                  ? createPreviewHandle(frameElement)
                  : null;
              if (
                !frameElement ||
                !previewHandle ||
                frameElement.getBoundingClientRect().width === 0
              ) {
                failureMessage = deps.capture.artboardEntries.current.get(file)?.isBlocked()
                  ? previewStoppedMessage()
                  : notVisibleMessage();
                return null;
              }
              let captureResult = await captureArtboardImage(
                previewHandle,
                "png",
                2,
                artboard
                  ? getArtboardCaptureOptions(artboard, deps.capture.rules)
                  : {
                      selectionRoot: "body",
                    },
              ).catch(
                (error: unknown) => (
                  (failureMessage = errorMessage(error)),
                  null
                ),
              );
              return captureResult
                ? captureResult.ok
                  ? ((state = {
                      blank: captureResult.embedWarningCount,
                      ...(captureResult.clipped
                        ? {
                            clipped: true,
                          }
                        : {}),
                    }),
                    clipboardGeneration() === generationAtStart &&
                    isStillCurrent()
                      ? pngDataUrlToBlob(captureResult.uri)
                      : null)
                  : ((failureMessage =
                      captureResult.softError === "zero-size"
                        ? noSizeMessage()
                        : ItsPageHasNothingToDrawMessage()),
                    null)
                : null;
            } catch (error: unknown) {
              console.error("[copy-png] artboard", error);
              failureMessage = ItsPictureCouldnTBeMadeTryMessage();
              return null;
            } finally {
              deps.execution.setExportBusy(false);
            }
          })();
        writeClipboardPng(blobPromise).then(
          (writeResult) => {
            if (
              !(
                clipboardGeneration() !== generationAtStart || !isStillCurrent()
              )
            )
              if (writeResult === "copied") {
                clearClipboardBuffers();
                announce(
                  copiedAsPngMessage(),
                );
                if (state.clipped) {
                  let fileName: string = exportFileName(
                      file,
                      artboard?.title,
                    ),
                    canExportFull: boolean = deps.capture.canFitArtboard(file),
                    toastId = deps.feedback.showToast(
                      clippedArtboardsMessage(
                        [fileName],
                        canExportFull,
                      ),
                      "info",
                      canExportFull
                        ? {
                            action: deps.capture.renderFitAction(
                              [file],
                              false,
                              (): void => deps.feedback.hideToast(toastId),
                              false,
                            ),
                            pinned: true,
                          }
                        : undefined,
                    );
                }
                state.blank > 0 &&
                  deps.feedback.showToast(
                    missingCopiedImagesMessage(state.blank),
                    "info",
                  );
              } else
                isClipboardBlocked
                  ? deps.feedback.showToast(downloadsWithheldMessage)
                  : deps.feedback.showToast(
                      pngCopyFailureMessage(
                        "artboard",
                        writeResult === "refused" ? null : failureMessage,
                      ),
                      "error",
                    );
          },
        );
      }

/** 画板菜单选择复制为 SVG 时运行：在捕获视口中生成 SVG 并写入剪贴板，处理裁切、缺图与失败提示。 */
export function copyArtboardAsSvg(deps: ArtboardClipboardCaptureContext, file: string): void {
        if (deps.execution.downloadsWithheld) return;
        if (deps.execution.isExportBusy())
          return void deps.feedback.showToast(anotherExportRunningMessage());
        // 运行时保证：页面内容里的画板是完整画板规格。
        let artboard: Artboard | undefined = deps.capture.pageContents.current.artboards.find(
            (item: { file: string }) => item.file === file,
          ) as Artboard | undefined,
          generationAtStart = clipboardGeneration(),
          isStillCurrent = createCurrentWorkingGeneration(),
          failureMessage: string | null = null,
          isClipboardBlocked: boolean = false,
          blankImageCount: number = 0,
          wasClipped: boolean = false,
          svgPromise: Promise<string | null> = (async (): Promise<string | null> => {
            deps.execution.setExportBusy(true);
            try {
              if (!(await allowsClipboardImages())) {
                isClipboardBlocked = true;
                return null;
              }
              let frameElement: HTMLIFrameElement | null = await deps.capture.waitForFrame(file),
                previewHandle = frameElement
                  ? createPreviewHandle(frameElement)
                  : null;
              if (
                !frameElement ||
                !previewHandle ||
                frameElement.getBoundingClientRect().width === 0
              ) {
                failureMessage = deps.capture.artboardEntries.current.get(file)?.isBlocked()
                  ? previewStoppedMessage()
                  : notVisibleMessage();
                return null;
              }
              let captureOptions = artboard
                  ? getArtboardCaptureOptions(artboard, deps.capture.rules)
                  : null,
                frame = captureOptions?.frame,
                validFrame =
                  frame &&
                  Number.isFinite(frame.w) &&
                  Number.isFinite(frame.h) &&
                  frame.w > 0 &&
                  frame.h > 0
                    ? frame
                    : null,
                captureResult = await withCaptureViewport(
                  previewHandle,
                  validFrame,
                  () =>
                    captureClipboardSvg(
                      previewHandle,
                      "page",
                      validFrame && {
                        w: validFrame.w,
                        h: captureOptions?.clipToFrame ? validFrame.h : null,
                      },
                    ),
                  captureOptions?.settle === true,
                ).catch(
                  (error: unknown) => (
                    console.error("[copy-svg] artboard", error),
                    (failureMessage = svgCopyErrorMessage(error)),
                    null
                  ),
                );
              return captureResult
                ? captureResult.ok
                  // 运行时保证：ok 的 SVG 捕获结果带有 blank 与 clipped。
                  ? ((blankImageCount = captureResult.blank!),
                    (wasClipped = captureResult.clipped!),
                    clipboardGeneration() === generationAtStart &&
                    isStillCurrent()
                      // 运行时保证：ok 的 SVG 捕获结果带有 svg。
                      ? captureResult.svg!
                      : null)
                  : ((failureMessage =
                      captureResult.softError === "zero-size"
                        ? noSizeMessage()
                        : conversionFailedMessage()),
                    null)
                : null;
            } catch (error: unknown) {
              console.error("[copy-svg] artboard", error);
              failureMessage = conversionFailedMessage();
              return null;
            } finally {
              deps.execution.setExportBusy(false);
            }
          })();
        writeClipboardSvg(svgPromise).then(
          (writeResult) => {
            if (
              !(
                clipboardGeneration() !== generationAtStart || !isStillCurrent()
              )
            )
              if (writeResult === "copied") {
                clearClipboardBuffers();
                announce(
                  copiedAsSvgMessage(),
                );
                if (wasClipped) {
                  let canExportFull: boolean = deps.capture.canFitArtboard(file),
                    toastId = deps.feedback.showToast(
                      clippedSvgCopyMessage(
                        formatArtboardNames([
                          exportFileName(file, artboard?.title),
                        ]),
                        canExportFull,
                      ),
                      "info",
                      canExportFull
                        ? {
                            action: deps.capture.renderFitAction(
                              [file],
                              false,
                              (): void => deps.feedback.hideToast(toastId),
                              false,
                            ),
                            pinned: true,
                          }
                        : undefined,
                    );
                }
                blankImageCount > 0 &&
                  deps.feedback.showToast(
                    missingSvgImagesMessage(blankImageCount),
                    "info",
                  );
              } else
                isClipboardBlocked
                  ? deps.feedback.showToast(downloadsWithheldMessage)
                  : deps.feedback.showToast(
                      svgCopyFailureMessage(
                        "artboard",
                        writeResult === "refused" ? null : failureMessage,
                      ),
                      "error",
                    );
          },
        );
      }
