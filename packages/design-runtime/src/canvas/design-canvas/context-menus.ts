import { COPY_MINEDESIGN_REF_HOTKEY } from "@minedesign/contracts/minedesign-ref";
import { reactChromeTheme as React } from "../../editor/chrome/theme";
import { OutlineGlyphsLabel } from "../../editor/outline/glyphs";
import { reconcileAnnotationOutline } from "../../editor/outline/annotations";
import { downloadsWithheldMessage } from "../../platform/host-downloads";
import { KeyboardEditActionsCutCopyPasteConfig } from "../../editor/keyboard/edit-actions";
import { ViewOnlyYouCanInspectThisMessage } from "../../editor/outline/annotations";
import { emptyBoardSelection } from "../../editor/selection/canvas-selection";
import { flipAnnotations } from "../../editor/geometry/flip-annotations";
import { reorderArtboardsOnPages } from "../../platform/file-content";
import { shouldStoreArtboardByReference } from "../../platform/design-document-adapter";
import { stackingAnnouncement } from "../../editor/accessibility/announcements";
import { supportsClipboardImages } from "../../editor/clipboard/png-copy";
import { uiMessage } from "@minedesign/contracts/ui-messages";
import { existingThumbnailMessage, fitArtboardsLabel, loosePiecePlaybackMessage, loosePieceRenameHint, oversizedThumbnailMessage, singleArtboardPngCopyMessage, singleArtboardSvgCopyMessage, staticArtboardPlaybackMessage } from "./messages";
import { emptyCanvasSelectionFiles } from "./shared";
import type { CanvasAnnotation } from "../../contracts/canvas";
import type { Artboard } from "../../contracts/canvas";
import type { BoardSelection, CanvasSelection } from "../../editor/selection/canvas-selection";
import type { OutlineContextMenuState, OutlineMenuSourceItem } from "../../contracts/outline";
import type { FlipAxis } from "../../editor/geometry/flip-elements";

interface ArtboardMenuOptions {
  readonly doc: { content(): { files: Record<string, string | undefined> } };
  readonly selection: { current: CanvasSelection };
  readonly camera: { get(): { scale: number } };
  readonly editing: { current: boolean };
  readonly readOnly: { current: boolean };
  readonly playingFile: { current: string | null };
  readonly focusArtboard: { current(file: string): unknown };
  readonly renameInCanvas: { current: ((file: string) => void) | null | undefined };
  readonly duplicateObjects: { current(selection: BoardSelection): unknown };
  readonly expandArtboard: { current(file: string): void };
  readonly revealArtboard: { current(box: { x: number; y: number; w: number; h: number }): void };
  readonly openInlinePlayback: (file: string | null) => void;
  readonly reorderArtboards: (files: ReadonlySet<string>, order: "front" | "back") => unknown;
  readonly deleteArtboards: (files: ReadonlySet<string>) => unknown;
  readonly downloadsWithheld: boolean;
  readonly copyPng: (file: string) => unknown;
  readonly copySvg: (file: string) => unknown;
  copyReference(file: string): void;
  readonly selectArtboard: (file: string, additive: boolean) => void;
  readonly promptRename: (file: string) => void;
  readonly copyBoardsAndNotes: (files: ReadonlySet<string>, notes: ReadonlySet<string>) => void;
  readonly setCover: (file: string) => void;
  readonly pasteMenuItem: () => OutlineMenuSourceItem;
  readonly manifest: { readonly current: { artboards: Artboard[]; pages?: readonly { id: string }[]; cover?: unknown; annotations?: CanvasAnnotation[] } };
  readonly imageClipboardEnabled: boolean;
}

interface AnnotationMenuOptions {
  readonly selection: { current: CanvasSelection };
  readonly flipRefusal: () => string | undefined;
  readonly flipSelection: { current(axis: string): unknown };
  readonly editing: { current: boolean };
  readonly selectBoardsAndNotes: (selection: BoardSelection, mode: "replace" | "toggle") => void;
  readonly duplicateObjects: { current(selection: BoardSelection): unknown };
  readonly deleteBoardsAndNotes: { current(selection: BoardSelection): unknown };
  readonly flipNotes: { current(notes: ReadonlySet<string>, axis: string): unknown };
  readonly copyBoardsAndNotes: (files: ReadonlySet<string>, notes: ReadonlySet<string>) => void;
  readonly pasteMenuItem: () => OutlineMenuSourceItem;
  readonly manifest: { readonly current: { annotations?: CanvasAnnotation[] } };
}

/** 打开画板右键菜单时运行：生成复制（含 PNG/SVG）、重命名、设为缩略图、编辑、画布或全屏播放、新窗口打开、层级与删除等菜单项。 */
function buildArtboardContextMenu(deps: ArtboardMenuOptions, artboardFile: string, renameOnCanvas: boolean = false): OutlineMenuSourceItem[] {
        let selection: CanvasSelection = deps.selection.current,
          isInSelection: boolean = selection.artboards.has(artboardFile),
          targetFiles: ReadonlySet<string> = isInSelection
            ? selection.artboards
            : new Set([artboardFile]);
        isInSelection || deps.selectArtboard(artboardFile, false);
        let targetCount: number = targetFiles.size,
          countSuffix: string =
            targetCount > 1 ? " " + String(targetCount) + " artboards" : "",
          readOnlyReason: string | undefined = deps.editing.current
            ? undefined
            : ViewOnlyYouCanInspectThisMessage(),
          canEdit = (): boolean => deps.editing.current && true,
          manifest = deps.manifest.current,
          artboard: Artboard | undefined = manifest.artboards.find(
            (item: Artboard) => item.file === artboardFile,
          ),
          isPlaying: boolean = deps.playingFile.current === artboardFile,
          playDisabledReason: string | undefined = isPlaying
            ? undefined
            : artboard?.frameless
              ? loosePiecePlaybackMessage()
              : artboard?.is_interactive !== true
                ? staticArtboardPlaybackMessage()
                : undefined;
        return [
          {
            get label() { return uiMessage("canvas.designCanvas.copy", { countSuffix: String(countSuffix) }); },
            hotkey: "cmd+c",
            disabledReason: undefined,
            onClick: () => {
              deps.copyBoardsAndNotes(
                targetFiles,
                isInSelection ? selection.notes : emptyCanvasSelectionFiles,
              );
            },
          },
          {
            get label() { return uiMessage("canvas.references.copyLink"); },
            hotkey: COPY_MINEDESIGN_REF_HOTKEY,
            onClick: () => deps.copyReference(artboardFile),
          },
          ...(deps.imageClipboardEnabled && supportsClipboardImages()
            ? [
                {
                  get label() { return uiMessage("canvas.designCanvas.copyAsPNG"); },
                  disabledReason: deps.downloadsWithheld
                    ? downloadsWithheldMessage
                    : targetCount > 1
                      ? singleArtboardPngCopyMessage()
                      : undefined,
                  onClick: () => deps.copyPng(artboardFile),
                },
                {
                  get label() { return uiMessage("canvas.designCanvas.copyAsSVG"); },
                  disabledReason: deps.downloadsWithheld
                    ? downloadsWithheldMessage
                    : targetCount > 1
                      ? singleArtboardSvgCopyMessage()
                      : undefined,
                  onClick: () => deps.copySvg(artboardFile),
                },
              ]
            : []),
          deps.pasteMenuItem(),
          {
            label:
              KeyboardEditActionsCutCopyPasteConfig.duplicate.label +
              countSuffix,
            hotkey:
              KeyboardEditActionsCutCopyPasteConfig.duplicate
                .shortcut,
            disabledReason: readOnlyReason,
            onClick: () => {
              canEdit() &&
                deps.duplicateObjects.current({
                  files: targetFiles,
                  notes: isInSelection
                    ? selection.notes
                    : emptyCanvasSelectionFiles,
                });
            },
          },
          ...["front", "back"].map(
            (order: string, index: number): OutlineMenuSourceItem => ({
              label:
                KeyboardEditActionsCutCopyPasteConfig[order].label,
              hotkey:
                KeyboardEditActionsCutCopyPasteConfig[order]
                  .shortcut,
              separatorBefore: index === 0,
              disabledReason:
                readOnlyReason ??
                (reorderArtboardsOnPages(
                  manifest.artboards,
                  targetFiles,
                  // 运行时保证：这个菜单只在 front / back 两个方向上生成。
                  order as "front" | "back",
                  manifest.pages,
                ) === null
                  ? stackingAnnouncement(order, false)
                  : undefined),
              onClick: () => {
                // 运行时保证：这个菜单只在 front / back 两个方向上生成。
                canEdit() && deps.reorderArtboards(targetFiles, order as "front" | "back");
              },
            }),
          ),
          {
            get label() { return uiMessage("canvas.designCanvas.rename"); },
            separatorBefore: true,
            disabledReason:
              readOnlyReason ??
              (renameOnCanvas && artboard?.frameless
                ? loosePieceRenameHint()
                : undefined),
            onClick: () => {
              if (!canEdit()) return;
              if (!renameOnCanvas) return void deps.promptRename(artboardFile);
              let scale: number = deps.camera.get().scale;
              artboard &&
                deps.revealArtboard.current({
                  x: artboard.x,
                  y: artboard.y - 32 / scale,
                  w: Math.min(artboard.w, 240 / scale),
                  h: 40 / scale,
                });
              deps.renameInCanvas.current?.(artboardFile);
            },
          },
          {
            get label() { return uiMessage("canvas.designCanvas.setAsThumbnail"); },
            disabledReason: deps.editing.current
              ? manifest.cover === artboardFile
                ? existingThumbnailMessage()
                : artboard !== undefined &&
                    shouldStoreArtboardByReference(
                      artboard,
                      deps.doc.content().files[artboardFile] ?? "",
                    )
                  ? oversizedThumbnailMessage()
                  : undefined
              : ViewOnlyYouCanInspectThisMessage(),
            onClick: () => {
              canEdit() && deps.setCover(artboardFile);
            },
          },
          {
            get label() { return isPlaying ? (deps.editing.current ? (uiMessage("canvas.designCanvas.edit")) : ("Stop")) : (uiMessage("canvas.designCanvas.playOnCanvas")); },
            disabledReason: playDisabledReason,
            onClick: () => {
              isPlaying
                ? deps.editing.current || deps.readOnly.current
                  ? deps.focusArtboard.current(artboardFile)
                  : deps.openInlinePlayback(null)
                : deps.openInlinePlayback(artboardFile);
            },
          },
          {
            get label() { return artboard?.is_interactive === true && !artboard.frameless ? (uiMessage("canvas.designCanvas.playFullScreen")) : (uiMessage("canvas.designCanvas.openFullWindow")); },
            disabledReason: undefined,
            onClick: () => {
              deps.expandArtboard.current(artboardFile);
            },
          },
          {
            get label() { return uiMessage("canvas.designCanvas.deleteSelection", { countSuffix: String(countSuffix) }); },
            separatorBefore: true,
            danger: true,
            ...(isInSelection &&
            (selection.notes.size > 0 || selection.elements.size > 0)
              ? null
              : {
                  hotkey: "backspace",
                }),
            disabledReason: readOnlyReason,
            onClick: () => {
              canEdit() && deps.deleteArtboards(targetFiles);
            },
          },
        ];
      }

/** 打开画布说明或图形右键菜单时运行：生成复制、水平/垂直翻转与删除等菜单项，只读时禁用。 */
export function buildAnnotationContextMenu(deps: AnnotationMenuOptions, annotationId: string): OutlineMenuSourceItem[] {
        let selection: CanvasSelection = deps.selection.current,
          isInSelection: boolean = selection.notes.has(annotationId),
          targetSelection: BoardSelection = {
            files: emptyBoardSelection.files,
            notes: isInSelection ? selection.notes : new Set([annotationId]),
          };
        !isInSelection && deps.editing.current && deps.selectBoardsAndNotes(targetSelection, "replace");
        let noteCount: number = targetSelection.notes.size,
          targetFiles: ReadonlySet<string> = isInSelection
            ? selection.artboards
            : emptyCanvasSelectionFiles,
          objectCount: number = noteCount + targetFiles.size,
          targetAnnotations: CanvasAnnotation[] = (deps.manifest.current.annotations ?? []).filter(
            (annotation: CanvasAnnotation) => targetSelection.notes.has(annotation.id),
          ),
          flipRefusal = (axis: FlipAxis): string | undefined => {
            if (isInSelection && selection.elements.size > 0) return;
            let flipResult = flipAnnotations(
              targetAnnotations,
              axis,
            );
            return flipResult.flips.length > 0 ? undefined : flipResult.refused;
          };
        return [
          {
            get label() { return uiMessage("canvas.designCanvas.copy", { countSuffix: String(objectCount > 1 ? " " + String(objectCount) + " objects" : "") }); },
            hotkey: "cmd+c",
            disabledReason: deps.editing.current
              ? undefined
              : ViewOnlyYouCanInspectThisMessage(),
            onClick: () => {
              deps.editing.current && deps.copyBoardsAndNotes(targetFiles, targetSelection.notes);
            },
          },
          deps.pasteMenuItem(),
          {
            get label() {
              return objectCount > 1
                ? uiMessage("canvas.designCanvas.duplicateObjects", { count: objectCount })
                : KeyboardEditActionsCutCopyPasteConfig.duplicate.label;
            },
            hotkey:
              KeyboardEditActionsCutCopyPasteConfig.duplicate
                .shortcut,
            disabledReason: deps.editing.current
              ? undefined
              : ViewOnlyYouCanInspectThisMessage(),
            onClick: () => {
              deps.editing.current &&
                deps.duplicateObjects.current({
                  files: targetFiles,
                  notes: targetSelection.notes,
                });
            },
          },
          ...(!(isInSelection && selection.elements.size > 0) &&
          targetAnnotations.every(
            (annotation: CanvasAnnotation) => annotation.kind === undefined,
          )
            ? []
            : ["horizontal", "vertical"]
          ).map(
            (axis: string, index: number): OutlineMenuSourceItem => ({
              get label() { return uiMessage(axis === "horizontal" ? "canvas.designCanvas.flipHorizontal" : "canvas.designCanvas.flipVertical"); },
              separatorBefore: index === 0,
              hotkey: axis === "horizontal" ? "shift+h" : "shift+v",
              disabledReason: deps.editing.current
                // 运行时保证：这个菜单只在 horizontal / vertical 两个方向上生成。
                ? ((isInSelection ? deps.flipRefusal() : undefined) ?? flipRefusal(axis as FlipAxis))
                : ViewOnlyYouCanInspectThisMessage(),
              onClick: () => {
                isInSelection
                  ? deps.flipSelection.current(axis)
                  : deps.flipNotes.current(targetSelection.notes, axis);
              },
            }),
          ),
          {
            get label() { return uiMessage("canvas.designCanvas.deleteSelection", { countSuffix: String(noteCount > 1 ? " " + String(noteCount) + " objects" : "") }); },
            separatorBefore: true,
            danger: true,
            ...(isInSelection &&
            (selection.artboards.size > 0 || selection.elements.size > 0)
              ? null
              : {
                  hotkey: "backspace",
                }),
            disabledReason: deps.editing.current
              ? undefined
              : ViewOnlyYouCanInspectThisMessage(),
            onClick: () => {
              deps.editing.current && deps.deleteBoardsAndNotes.current(targetSelection);
            },
          },
        ];
      }

type MenuSource = { kind: "artboard"; file: string } | { kind: "object"; id: string } | { kind: "canvas" };
type MenuPosition = { x: number; y: number; keyboard?: boolean };
interface CanvasMenuOptions extends ArtboardMenuOptions, Omit<AnnotationMenuOptions, "manifest"> {
  annotations?: unknown[];
  exportPicking: { current: boolean };
  isTextEditing: { current: (() => boolean) | null };
  focusCanvas(): void;
  fitArtboards(): void;
}

export function useCanvasContextMenus(options: CanvasMenuOptions) {
  const { useCallback, useMemo, useRef, useState } = React;
  const artboardMenu = useCallback((file: string, renameOnCanvas?: boolean) =>
    buildArtboardContextMenu(options, file, renameOnCanvas), [
    options.selectArtboard, options.copyReference, options.copyBoardsAndNotes, options.copyPng, options.copySvg, options.downloadsWithheld,
    options.imageClipboardEnabled, options.pasteMenuItem, options.setCover, options.reorderArtboards,
    options.deleteArtboards, options.doc, options.openInlinePlayback, options.camera,
  ]);
  const annotationMenu = useCallback((id: string) => buildAnnotationContextMenu(options, id), [
    options.selectBoardsAndNotes, options.copyBoardsAndNotes, options.pasteMenuItem, options.flipRefusal,
  ]);
  const emptyMenu = useCallback(() => [
    options.pasteMenuItem(),
    { get label() { return fitArtboardsLabel(); }, hotkey: "cmd+0", separatorBefore: true, onClick: options.fitArtboards },
  ], [options.pasteMenuItem]);
  const annotationCache = useRef(new Map());
  const annotationRows = useMemo(() =>
    // 运行时保证：标注行只读取标注都有的 id 与可缺省的展示字段。
    reconcileAnnotationOutline((options.annotations ?? []) as { id: string; kind?: string; text: string; alt?: string; video?: string; spec?: unknown }[], annotationCache.current), [options.annotations]);
  const [menu, setMenu] = useState<OutlineContextMenuState | null>(null);
  const open = useCallback((source: MenuSource, position: MenuPosition) => {
    if (options.exportPicking.current || options.isTextEditing.current?.() === true ||
        (source.kind !== "object" && options.selection.current.elements.size > 1)) return;

    let items: OutlineMenuSourceItem[];
    let subject: string;
    if (source.kind === "artboard") {
      items = artboardMenu(source.file, true);
      subject = options.manifest.current.artboards.find((artboard: Artboard) => artboard.file === source.file)?.title
        ?? source.file.replace(/\.dc\.html$/, "");
    } else if (source.kind === "object") {
      items = annotationMenu(source.id);
      subject = annotationRows.find((annotation: { id: string; label: string }) => annotation.id === source.id)?.label ?? "Object";
    } else {
      options.focusCanvas();
      items = emptyMenu();
      subject = "Canvas";
    }
    setMenu({
      x: position.x,
      y: position.y,
      keyboard: position.keyboard === true,
      items: items.map(OutlineGlyphsLabel),
      get label() { return uiMessage("canvas.designCanvas.actions", { subject: String(subject) }); },
    });
  }, [options.focusCanvas, artboardMenu, annotationMenu, emptyMenu, annotationRows]);

  return { artboardMenu, annotationMenu, annotationRows, menu, open, close: () => setMenu(null) };
}
