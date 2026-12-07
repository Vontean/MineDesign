import { ModelModelStateLimit } from "../../editor/model/model-state";
import { minEmbeddedArtboardDimension as minArtboardSize } from "../../platform/file-content";
import { defaultArtboardWidth } from "../../platform/file-content";
import { defaultArtboardHeight } from "../../platform/file-content";
import { PlatformFileContentFilesValue } from "../../platform/file-content";
import { projectFileKey } from "../../platform/file-content";
import { PlatformFileContentHas } from "../../platform/file-content";
import { maxAnnotations } from "../../platform/file-content";
import { maxCanvasItemDimension as maxArtboardSize } from "../../platform/file-content";
import { PlatformFileContentSlice } from "../../platform/file-content";
import { annotationGeometry } from "../../platform/file-content";
import { annotationTextStyle } from "../../platform/file-content";
import { annotationTransformSnapshot } from "../../editor/geometry/selection-transform";
import { annotationVisibleBounds } from "../../platform/file-content";
import { announce } from "../../editor/accessibility/announcer";
import { artboardAppearanceProperties } from "../../platform/file-content";
import { artboardResizeAnnouncement } from "../../editor/accessibility/announcements";
import { artboardTransformSnapshot } from "../../editor/geometry/selection-transform";
import { artboardsDeletedAnnouncement } from "../../editor/accessibility/announcements";
import { blankDcDocument } from "../../platform/file-content";
import { boardSelectionKey } from "../working-state";
import { createPreviewHandle } from "../../preview/evaluation";
import { designAnalyticsEvents } from "../../platform/health-and-analytics";
import { duplicateArtboardTitle } from "../../platform/file-content";
import { emptyCanvasSelection } from "../../editor/selection/canvas-selection";
import { exportHeightTolerance } from "../../editor/capture/paper-and-scale";
import { fitContentResultMessage } from "../../editor/accessibility/announcements";
import { frameAnalyticsReporter } from "../../platform/health-and-analytics";
import { getKvClient } from "../../platform/file-content";
import { insertBlankArtboardMarkup } from "../paste-placement";
import { isFillPagedExport } from "../../editor/capture/paper-and-scale";
import { isLoadingArtboardHtml } from "../../platform/design-document-adapter";
import { isShapeAnnotation } from "../../platform/file-content";
import { measureExpandedContentHeight } from "../../editor/capture/capture-viewport";
import { measureFlowExportHeight } from "../../editor/capture/capture-viewport";
import { needsPagedExport } from "../../editor/capture/paper-and-scale";
import { neighboringCanvasPageId } from "../page-operations";
import { nextArtboardTitle } from "../../platform/file-content";
import { nudgeCanvasObjects } from "../working-state";
import { objectsDeletedAnnouncement } from "../../editor/accessibility/announcements";
import { pageDeletedAnnouncement } from "../../editor/accessibility/announcements";
import { remainingCanvasPageObjects } from "../page-operations";
import { repairCanvasLaunchAfterDeletion } from "../manifest-history";
import { replaceDesignArtboards } from "../../platform/file-content";
import { replaceDesignPageContents } from "../../platform/file-content";
import { resolveMeasuredExportHeight } from "../../editor/capture/paper-and-scale";
import { selectionFromBoards } from "../../editor/selection/canvas-selection";
import { uiMessage } from "@minedesign/contracts/ui-messages";
import { uniqueArtboardFile } from "../../platform/file-content";
import { exportAlreadyRunningMessage, staleDeleteFailureMessage } from "./messages";
import { emptyCanvasSelectionFiles } from "./shared";
import { nextArtboardPlacementPoint } from "../paste-placement";
import type { Artboard } from "../../contracts/canvas";
import type { AnnotationRecord } from "../../platform/file-content";
import type { CanvasAnnotation, NoteAnnotation } from "../../contracts/canvas";
import type { SessionSelection } from "../../contracts/canvas";
import type { CanvasArtboard, CanvasHistoryStep, CanvasLaunch, CanvasManifest, DesignPage } from "../manifest-history";
import type { DeviceChromeSettings } from "@minedesign/contracts/device-chrome";
import type { BoardSelection, CanvasSelection } from "../../editor/selection/canvas-selection";
import type { Point, Rectangle } from "../../contracts/geometry";
import type { Dynamic } from "../../runtime-types";

type Ref<T> = { current: T };
/** 变更检测里的文字标注：带宽高与文本。 */
type ChangedNote = AnnotationRecord & { w: number; text: string };
/** 画布清单：画板带完整几何，供本模块的放置、缩放与复制使用。 */
export interface ArtboardManifest {
  artboards: Artboard[];
  deviceChrome?: DeviceChromeSettings;
  annotations?: CanvasAnnotation[];
  pages?: DesignPage[];
  launch?: CanvasLaunch;
  cover?: unknown;
  migrated?: boolean;
  [key: string]: unknown;
}
type Setter<T> = (value: T | ((previous: T) => T)) => void;
/** 编辑器 toast：返回 id；错误态与固定提示由可选参数控制。 */
type ArtboardShowToast = (message: string, kind?: string, options?: { pinned?: boolean }) => string;
type ArtboardShowDragToast = (message: string) => void;
type ArtboardHideToast = (id: string) => void;
type HistoryRecorder = (step: unknown, excluded: Set<string>, siblings?: unknown, context?: unknown) => void;
type ArtboardDoc = { content(): { files: Record<string, string> } };
type CreateNotes = (inputs: Array<{ src: CanvasAnnotation; x: number; y: number }>) => CanvasAnnotation[];
type PageContentsRef = Ref<{ artboards: Artboard[]; annotations?: CanvasAnnotation[] }>;
interface ArtboardEntryHandle {
  flushPending(): Promise<unknown>;
  isBlocked(): boolean;
}
interface ArtboardMove {
  file: string;
  x: number;
  y: number;
  title?: unknown;
}
interface NoteMove {
  id: string;
  x: number;
  y: number;
}
interface NoteCopy {
  src: CanvasAnnotation;
  x: number;
  y: number;
}

interface AddBlankArtboardDeps {
  readonly savePageSelection: () => { page?: string };
  readonly doc: ArtboardDoc;
  readonly showToast: ArtboardShowToast;
  readonly supportsLoadState: boolean;
  readonly clearDragToast: ArtboardShowDragToast;
  readonly focusArtboard: (file: string) => void;
  readonly placeActive: Ref<boolean>;
  readonly setTool: (tool: string) => void;
  readonly resetTool: Setter<number>;
  readonly recordHistory: Ref<HistoryRecorder>;
  readonly manifest: Ref<ArtboardManifest>;
  readonly placementObstacles: Ref<Artboard[]>;
  readonly persistManifest: (patch: { artboards: Artboard[] }) => void;
}
interface AddBlankArtboardInsertOptions {
  title?: string;
  siblings?: unknown;
  auto?: boolean;
  onCreated?(file: string): void;
  doneSay?: string;
}

interface DuplicateSelectedBoardsDeps {
  readonly duplicateObjects: Ref<(artboards: Array<{ file: string; x: number; y: number }>, notes: NoteMove[], options?: unknown) => boolean>;
  readonly revealBounds: Ref<(rect: Rectangle) => void>;
  readonly pageContents: PageContentsRef;
  readonly placementObstacles: Ref<Artboard[]>;
}

interface DuplicateArtboardFilesDeps {
  readonly createNotes: CreateNotes;
  readonly doc: ArtboardDoc;
  readonly setSelection: (selection: CanvasSelection) => void;
  readonly showToast: ArtboardShowToast;
  readonly supportsLoadState: boolean;
  readonly finishBoundOperation: Ref<Map<unknown, () => void>>;
  readonly boundSelections: Ref<Map<unknown, BoardSelection>>;
  readonly artboardEntries: Ref<ReadonlyMap<string, ArtboardEntryHandle>>;
  readonly recordHistory: HistoryRecorder;
  readonly manifest: Ref<ArtboardManifest>;
  readonly pageContents: PageContentsRef;
  readonly persistManifest: (patch: ArtboardManifest) => void;
}

interface DuplicateBoardsAndNotesDeps {
  readonly createNotes: CreateNotes;
  readonly setSelection: (selection: CanvasSelection) => void;
  readonly finishBoundOperation: Ref<Map<unknown, () => void>>;
  readonly boundSelections: Ref<Map<unknown, BoardSelection>>;
  readonly showDragToast: ArtboardShowDragToast;
  readonly duplicateAnnotation: (id: string, x: number, y: number, boundId?: unknown, quiet?: boolean) => boolean;
  readonly duplicateArtboardFiles: (artboards: ArtboardMove[], notes: NoteCopy[], sessionKey?: unknown, keepSelection?: boolean) => unknown;
  readonly recordHistory: Ref<HistoryRecorder>;
  readonly clearFramePick: () => void;
  readonly manifest: Ref<ArtboardManifest>;
  readonly persistManifest: (patch: ArtboardManifest) => void;
}

interface ResizeArtboardDeps {
  readonly record: Ref<(step: CanvasHistoryStep, excluded: Set<string>) => void>;
  readonly setPreview: (manifest: ArtboardManifest) => void;
  readonly saved: Ref<ArtboardManifest | null>;
  readonly current: Ref<ArtboardManifest>;
  readonly persist: (manifest: ArtboardManifest) => void;
}

interface NudgeHistoryRecorder {
  undoTip(): {
    op: { kind: string; moves: Array<{ file: string; to: Point }>; anns?: Array<{ id: string; to: Point }> };
    nudgeKey?: string;
    sealed?: boolean;
    at: number;
    depths: Array<[string, number | undefined]>;
  } | null;
  localDepth(file: string): number;
  reachable(direction: "undo"): unknown;
  invalidateRedo(): void;
  record(step: unknown, excluded: Set<string>): void;
}

interface NudgeBoardsDeps {
  history: NudgeHistoryRecorder;
  readonly manifest: Ref<ArtboardManifest>;
  readonly persistManifest: (manifest: ArtboardManifest) => void;
}

interface DeleteBoardsDeps {
  readonly doc: ArtboardDoc;
  readonly setSelection: (selection: CanvasSelection) => void;
  readonly showToast: ArtboardShowToast;
  readonly finishBoundOperation: Ref<Map<unknown, () => void>>;
  readonly artboardEntries: Ref<ReadonlyMap<string, ArtboardEntryHandle>>;
  readonly resolvePageArtboard: (page: string) => void;
  readonly recordHistory: HistoryRecorder;
  readonly manifest: Ref<ArtboardManifest>;
  readonly activePage: Ref<string>;
  readonly persistManifest: (patch: ArtboardManifest) => void;
}
interface CanvasPageDeleteRecord {
  spec: DesignPage;
  index: number;
  relisted?: boolean;
}

interface CommitChangeInfo {
  moved?: Map<string, Point>;
  resizedFrom?: { file: string; x: number; y: number; w: number; h: number };
  movedNotes?: Map<string, Point>;
  transformed?: {
    label?: string;
    keys: ReadonlySet<string>;
    boards: Map<string, Artboard>;
    notes: Map<string, CanvasAnnotation>;
  };
  bound?: unknown;
}
interface CommitInteractionDeps {
  readonly boundMoveRecords: Ref<Map<unknown, (payload: { moves: unknown[]; annMoves: unknown[] }) => void>>;
  readonly selectedNoteIds: ReadonlySet<string>;
  readonly recordHistory: HistoryRecorder;
  readonly manifestState: Ref<ArtboardManifest>;
  readonly setManifestState: (manifest: ArtboardManifest) => void;
  readonly previousManifest: Ref<ArtboardManifest | null>;
  readonly serializeManifest: (manifest: ArtboardManifest) => ArtboardManifest;
  readonly manifest: Ref<ArtboardManifest>;
  readonly activePage: Ref<string>;
  readonly persistManifest: (manifest: ArtboardManifest) => void;
}

/** 绘制画板或点击新增画板时运行（onDrawArtboard/onAdd）：生成空白 dc 文件与唯一标题，放到指定或下一个位置并选中，失败时提示。 */
export function addBlankArtboard(deps: AddBlankArtboardDeps, placement?: Rectangle, markupToInsert?: string, insertOptions?: AddBlankArtboardInsertOptions): string {
        let files = deps.doc.content().files,
          newFile = uniqueArtboardFile(
            files,
            "Artboard",
            deps.supportsLoadState,
          );
        placement && (deps.placeActive.current = true);
        (async (): Promise<void> => {
          try {
            let newMarkup = markupToInsert
              ? insertBlankArtboardMarkup(
                  blankDcDocument(),
                  markupToInsert,
                )
              : blankDcDocument();
            await getKvClient().set(
              projectFileKey(newFile),
              newMarkup,
            );
            let otherArtboards = deps.placementObstacles.current.filter(
                (artboard: Artboard) => artboard.file !== newFile,
              ),
              position =
                placement ?? nextArtboardPlacementPoint(otherArtboards),
              state = {
                file: newFile,
                x: Math.round(position.x),
                y: Math.round(position.y),
                w:
                  placement && placement.w > 0
                    ? placement.w
                    : defaultArtboardWidth,
                h:
                  placement && placement.h > 0
                    ? placement.h
                    : defaultArtboardHeight,
                title:
                  insertOptions?.title ?? nextArtboardTitle(otherArtboards),
                ...deps.savePageSelection(),
              };
            deps.recordHistory.current(
              {
                kind: "add",
                entries: [
                  {
                    file: newFile,
                    src: newMarkup,
                    spec: state,
                  },
                ],
              },
              new Set([newFile]),
              insertOptions?.siblings,
            );
            deps.persistManifest({
              artboards: [
                ...deps.manifest.current.artboards.filter(
                  (artboard: Artboard) => artboard.file !== newFile,
                ),
                state,
              ],
            });
            insertOptions?.auto !== true &&
              frameAnalyticsReporter(
                designAnalyticsEvents.artboardInserted,
              );
            deps.focusArtboard(newFile);
            insertOptions?.onCreated?.(newFile);
            deps.setTool("select");
            deps.resetTool((previousCount) => previousCount + 1);
            insertOptions?.doneSay && deps.clearDragToast(insertOptions.doneSay);
          } catch (error) {
            deps.showToast(
              uiMessage("canvas.designCanvas.couldnTAddAnArtboard") + String(error),
              "error",
            );
          }
        })();
        return newFile;
      }

/** 复制快捷键选中画板或画布说明时运行：计算偏移后的位置，交给 onDuplicateObjects 生成副本。 */
export function duplicateSelectedBoards(deps: DuplicateSelectedBoardsDeps, selection: { files: ReadonlySet<string>; notes: ReadonlySet<string> }, duplicateOptions?: unknown): boolean {
        let selectedArtboards = deps.pageContents.current.artboards.filter(
            (artboard: Artboard) => selection.files.has(artboard.file),
          ),
          selectedNotes = (deps.pageContents.current.annotations ?? []).filter(
            (note) => selection.notes.has(note.id),
          ),
          selectedObjects = [
            ...selectedArtboards,
            ...selectedNotes.map(annotationVisibleBounds),
          ];
        if (selectedObjects.length === 0) return false;
        let [minX, minY] = [
            Math.min(...selectedObjects.map((box) => box.x)),
            Math.min(...selectedObjects.map((box) => box.y)),
          ],
          targetOrigin =
            selectedArtboards.length > 0
              ? nextArtboardPlacementPoint(deps.placementObstacles.current)
              : {
                  x: minX + 24,
                  y: minY + 24,
                },
          [offsetX, offsetY] = [
            targetOrigin.x - minX,
            targetOrigin.y - minY,
          ];
        deps.revealBounds.current({
          x: targetOrigin.x,
          y: targetOrigin.y,
          w:
            Math.max(
              ...selectedObjects.map(
                (box) => box.x + box.w,
              ),
            ) - minX,
          h:
            Math.max(
              ...selectedObjects.map(
                (box) => box.y + box.h,
              ),
            ) - minY,
        });
        return deps.duplicateObjects.current(
          selectedArtboards.map(
            (artboard: Artboard) => ({
              file: artboard.file,
              x: artboard.x + offsetX,
              y: artboard.y + offsetY,
            }),
          ),
          selectedNotes.map(
            (note) => ({
              id: note.id,
              x: note.x + offsetX,
              y: note.y + offsetY,
            }),
          ),
          duplicateOptions,
        );
      }

/** 复制画板时运行：为每个画板写入新的 dc 文件与唯一标题，放到指定位置并选中，记录分析事件，失败时提示。 */
export function duplicateArtboardFiles(deps: DuplicateArtboardFilesDeps, artboardCopies: ArtboardMove[],
        notesToCopy: NoteCopy[] = [],
        sessionKey?: unknown,
        keepSelectionForSession: boolean = false): void {
        let selectionSessionKey =
          keepSelectionForSession && sessionKey !== undefined ? sessionKey : undefined;
        (async (): Promise<unknown> => {
          try {
            let sourceEntries = artboardCopies.flatMap(
              (copyRequest) => {
                let sourceArtboard = deps.manifest.current.artboards.find(
                  (artboard: Artboard) => artboard.file === copyRequest.file,
                );
                return sourceArtboard
                  ? [
                      {
                        a: sourceArtboard,
                        x: copyRequest.x,
                        y: copyRequest.y,
                        title: copyRequest.title,
                      },
                    ]
                  : [];
              },
            );
            if (sourceEntries.length === 0) return;
            if (
              Object.keys(deps.doc.content().files).length + sourceEntries.length >
              PlatformFileContentFilesValue
            ) {
              deps.showToast(
                uiMessage("canvas.designCanvas.couldnTDuplicateTheCanvas") +
                  String(PlatformFileContentFilesValue) +
                  "-file limit; delete something first",
                "error",
              );
              return;
            }
            await Promise.all(
              sourceEntries.map(
                (sourceEntry) =>
                  deps.artboardEntries.current.get(sourceEntry.a.file)?.flushPending(),
              ),
            );
            let state = {
                ...deps.doc.content().files,
              },
              newEntries = [];
            for (let {
              a: originalArtboard,
              x: copyX,
              y: copyY,
              title: requestedTitle,
            } of sourceEntries) {
              let artboardSource =
                (await getKvClient().get(
                  projectFileKey(originalArtboard.file),
                )) ?? state[originalArtboard.file];
              if (
                typeof artboardSource != "string" ||
                isLoadingArtboardHtml(artboardSource)
              ) {
                let artboardLabel =
                  sourceEntries.length === 1 ? uiMessage("canvas.designCanvas.theArtboard") : uiMessage("canvas.designCanvas.anArtboard");
                deps.showToast(
                  typeof artboardSource == "string"
                    ? uiMessage("canvas.designCanvas.couldnTDuplicate") +
                        artboardLabel +
                        " is still loading"
                    : uiMessage("canvas.designCanvas.couldnTDuplicate") +
                        artboardLabel +
                        " has no source",
                  "error",
                );
                return;
              }
              let baseName = originalArtboard.file.replace(
                  /\.dc\.html$/,
                  "",
                ),
                newFile = uniqueArtboardFile(
                  state,
                  baseName,
                  deps.supportsLoadState,
                );
              state[newFile] = artboardSource;
              let newSpec: Artboard = {
                file: newFile,
                x: Math.round(copyX),
                y: Math.round(copyY),
                w: originalArtboard.w,
                h: originalArtboard.h,
                title:
                  PlatformFileContentSlice(requestedTitle) ??
                  duplicateArtboardTitle(
                    originalArtboard.title ?? baseName,
                    [
                      ...deps.pageContents.current.artboards,
                      ...newEntries.map(
                        (newEntry) => newEntry.spec,
                      ),
                    ],
                  ),
                ...artboardAppearanceProperties(originalArtboard),
                ...(originalArtboard.page
                  ? {
                      page: originalArtboard.page,
                    }
                  : {}),
              };
              newEntries.push({
                file: newFile,
                src: artboardSource,
                spec: newSpec,
              });
            }
            let values: Set<string> = new Set();
            try {
              for (let entry of newEntries) {
                await getKvClient().set(
                  projectFileKey(entry.file),
                  entry.src,
                );
                values.add(entry.file);
              }
            } catch (error) {
              for (let writtenFile of values)
                await getKvClient()
                  .delete(projectFileKey(writtenFile))
                  .catch(() => false);
              throw error;
            }
            let canCopyNotes =
                (deps.manifest.current.annotations ?? []).length + notesToCopy.length <=
                maxAnnotations,
              newNotes = canCopyNotes ? deps.createNotes(notesToCopy) : [];
            !canCopyNotes &&
              notesToCopy.length > 0 &&
              deps.showToast(
                uiMessage("canvas.designCanvas.theArtboardsWereCopiedThe") +
                  String(maxAnnotations) +
                  ").",
                "error",
              );
            deps.persistManifest({
              artboards: [
                ...deps.manifest.current.artboards.filter(
                  (artboard: Artboard) => !values.has(artboard.file),
                ),
                ...newEntries.map((newEntry) => newEntry.spec),
              ],
              ...(newNotes.length > 0
                ? {
                    annotations: [
                      ...(deps.manifest.current.annotations ?? []),
                      ...newNotes,
                    ],
                  }
                : {}),
            });
            deps.recordHistory(
              {
                kind: "add",
                entries: newEntries,
                ...(newNotes.length > 0
                  ? {
                      anns: [...newNotes],
                    }
                  : {}),
              },
              values,
              undefined,
              sessionKey,
            );
            selectionSessionKey !== undefined
              ? deps.boundSelections.current.set(selectionSessionKey, {
                  files: values,
                  notes: new Set(
                    newNotes.map((note) => note.id),
                  ),
                })
              : deps.setSelection(
                  selectionFromBoards({
                    files: values,
                    notes: new Set(
                      newNotes.map((note) => note.id),
                    ),
                  }),
                );
            values.size > 0 &&
              frameAnalyticsReporter(
                designAnalyticsEvents.artboardInserted,
              );
          } catch (error) {
            deps.showToast(uiMessage("canvas.designCanvas.couldnTDuplicate2") + String(error), "error");
          } finally {
            selectionSessionKey !== undefined &&
              !deps.boundSelections.current.has(selectionSessionKey) &&
              deps.boundSelections.current.set(selectionSessionKey, {
                files: new Set(),
                notes: new Set(),
              });
            sessionKey !== undefined && deps.finishBoundOperation.current.get(sessionKey)?.();
          }
        })();
      }

/** onDuplicateObjects 的实现（Alt 拖动或复制快捷键）：在给定位置复制画板与画布说明，并更新选择。 */
export function duplicateBoardsAndNotes(deps: DuplicateBoardsAndNotesDeps, artboardMoves: ArtboardMove[],
        noteMoves: NoteMove[],
        sessionKey?: unknown,
        keepSelectionForSession: boolean = false): boolean {
        if (artboardMoves.length === 0 && noteMoves.length === 1) {
          let singleNote = noteMoves[0];
          return deps.duplicateAnnotation(
            singleNote.id,
            singleNote.x,
            singleNote.y,
            sessionKey,
            keepSelectionForSession,
          );
        }
        let selectionSessionKey =
            keepSelectionForSession && sessionKey !== undefined ? sessionKey : undefined,
          annotations = deps.manifest.current.annotations ?? [],
          noteCopies = noteMoves.flatMap((noteMove) => {
            let sourceNote = annotations.find(
              (annotation: CanvasAnnotation) => annotation.id === noteMove.id,
            );
            return sourceNote
              ? [
                  {
                    src: sourceNote,
                    x: noteMove.x,
                    y: noteMove.y,
                  },
                ]
              : [];
          }),
          finishWithoutCopy = () => (
            selectionSessionKey !== undefined &&
              deps.boundSelections.current.set(selectionSessionKey, {
                files: new Set(),
                notes: new Set(),
              }),
            sessionKey !== undefined && deps.finishBoundOperation.current.get(sessionKey)?.(),
            false
          );
        if (
          noteCopies.length > 0 &&
          annotations.length + noteCopies.length >
            maxAnnotations
        ) {
          deps.showDragToast(
            uiMessage("canvas.designCanvas.couldnTCopyThisCanvas") +
              String(maxAnnotations) +
              ").",
          );
          return finishWithoutCopy();
        }
        let artboardsToCopy = artboardMoves.filter(
          (artboardMove) =>
            deps.manifest.current.artboards.some(
              (artboard: Artboard) => artboard.file === artboardMove.file,
            ),
        );
        if (artboardsToCopy.length > 0) {
          deps.duplicateArtboardFiles(artboardsToCopy, noteCopies, sessionKey, keepSelectionForSession);
          return true;
        }
        let newNotes = deps.createNotes(noteCopies);
        return newNotes.length === 0
          ? finishWithoutCopy()
          : (deps.recordHistory.current(
              {
                kind: "add",
                entries: [],
                anns: newNotes,
              },
              new Set(),
              undefined,
              sessionKey,
            ),
            deps.persistManifest({
              ...deps.manifest.current,
              annotations: [...annotations, ...newNotes],
            }),
            selectionSessionKey !== undefined
              ? deps.boundSelections.current.set(selectionSessionKey, {
                  files: new Set(),
                  notes: new Set(
                    newNotes.map((note) => note.id),
                  ),
                })
              : (deps.clearFramePick(),
                deps.setSelection(
                  selectionFromBoards({
                    files: emptyCanvasSelectionFiles,
                    notes: new Set(
                      newNotes.map((note) => note.id),
                    ),
                  }),
                )),
            true);
      }

/** 在画板属性中输入宽高时运行：按上下限钳制尺寸，写回清单并播报调整结果。 */
export function resizeArtboardFromInput(deps: ResizeArtboardDeps, file: string, newSize: { w?: number; h?: number }, shouldRecordHistory?: boolean): void {
        let artboard = deps.current.current.artboards.find(
          (item) => item.file === file,
        );
        if (
          !artboard ||
          !Number.isFinite(newSize.w ?? 0) ||
          !Number.isFinite(newSize.h ?? 0)
        )
          return;
        let clampSize = (
            requested: number | undefined,
            fallback: number,
          ): number =>
            requested === undefined
              ? fallback
              : Math.min(
                  maxArtboardSize,
                  Math.max(
                    minArtboardSize,
                    Math.round(requested),
                  ),
                ),
          newWidth = clampSize(newSize.w, artboard.w),
          newHeight = clampSize(newSize.h, artboard.h),
          resizedArtboards = deps.current.current.artboards.map(
            (item) =>
              item.file === file
                ? {
                    ...item,
                    w: newWidth,
                    h: newHeight,
                  }
                : item,
          );
        if (!shouldRecordHistory) {
          deps.setPreview(
            replaceDesignArtboards(deps.current.current, resizedArtboards),
          );
          return;
        }
        let startArtboard =
          (deps.saved.current ?? deps.current.current).artboards.find(
            (item) => item.file === file,
          ) ?? artboard;
        if (
          Math.round(startArtboard.w) === newWidth &&
          Math.round(startArtboard.h) === newHeight
        ) {
          (artboard.w !== newWidth || artboard.h !== newHeight) &&
            deps.setPreview(
              replaceDesignArtboards(deps.current.current, resizedArtboards),
            );
          return;
        }
        deps.record.current(
          {
            kind: "resize",
            file: file,
            from: {
              x: artboard.x,
              y: artboard.y,
              w: startArtboard.w,
              h: startArtboard.h,
            },
            to: {
              x: artboard.x,
              y: artboard.y,
              w: newWidth,
              h: newHeight,
            },
          },
          new Set(),
        );
        // 没补：清单实现带完整画板几何，持久化入口按宽松清单接收；两边画板元素类型因索引签名无法互赋。
        deps.persist({
          artboards: resizedArtboards,
        } as Dynamic);
        let announcement = artboardResizeAnnouncement(
          startArtboard,
          {
            w: newWidth,
            h: newHeight,
          },
        );
        announcement != null && announce(announcement);
      }

/** 方向键微移选中的画板或画布说明时运行：更新位置，并把连续微移合并为同一条移动历史。 */
export function nudgeBoardsWithHistory(deps: NudgeBoardsDeps, selection: SessionSelection,
        nudgeDelta: number,
        nudgeContext: number,
        depthOverrides: ReadonlyMap<string, number>): boolean {
        let nudgeResult = nudgeCanvasObjects(
          deps.manifest.current,
          selection,
          nudgeDelta,
          nudgeContext,
        );
        if (!nudgeResult) return false;
        let nudgeKey = boardSelectionKey(selection),
          lastHistoryEntry = deps.history.undoTip(),
          isDepthUnchanged = () =>
            lastHistoryEntry != null &&
            lastHistoryEntry.depths.every(([objectKey, initialDepth]) => {
              let currentDepth = deps.history.localDepth(objectKey);
              return depthOverrides.has(objectKey)
                ? currentDepth === depthOverrides.get(objectKey)
                : currentDepth === (initialDepth ?? 0);
            });
        if (
          lastHistoryEntry?.op.kind === "move" &&
          lastHistoryEntry.nudgeKey === nudgeKey &&
          !lastHistoryEntry.sealed &&
          Date.now() - lastHistoryEntry.at < ModelModelStateLimit &&
          (deps.history.reachable("undo") === lastHistoryEntry || isDepthUnchanged()) &&
          nudgeResult.moves.every(
            (move: { file: string; to: Point }) =>
              lastHistoryEntry.op.kind === "move" &&
              lastHistoryEntry.op.moves.some(
                (historyMove) => historyMove.file === move.file,
              ),
          ) &&
          nudgeResult.anns.every(
            (note: { id: string; to: Point }) =>
              lastHistoryEntry.op.kind === "move" &&
              (lastHistoryEntry.op.anns ?? []).some(
                (historyNote) => historyNote.id === note.id,
              ),
          )
        ) {
          let moveTargets = new Map<string, Point>(
              nudgeResult.moves.map(
                (move: { file: string; to: Point }): [string, Point] => [move.file, move.to],
              ),
            ),
            noteTargets = new Map<string, Point>(
              nudgeResult.anns.map(
                (note: { id: string; to: Point }): [string, Point] => [note.id, note.to],
              ),
            );
          lastHistoryEntry.op = {
            ...lastHistoryEntry.op,
            moves: lastHistoryEntry.op.moves.map(
              (historyMove) => ({
                ...historyMove,
                to: moveTargets.get(historyMove.file) ?? historyMove.to,
              }),
            ),
            ...(lastHistoryEntry.op.anns
              ? {
                  anns: lastHistoryEntry.op.anns.map(
                    (historyNote) => ({
                      ...historyNote,
                      to: noteTargets.get(historyNote.id) ?? historyNote.to,
                    }),
                  ),
                }
              : {}),
          };
          lastHistoryEntry.at = Date.now();
          deps.history.invalidateRedo();
        } else {
          deps.history.record(
            {
              kind: "move",
              moves: nudgeResult.moves,
              ...(nudgeResult.anns.length > 0
                ? {
                    anns: nudgeResult.anns,
                  }
                : {}),
            },
            new Set(),
          );
          let newHistoryEntry =
            deps.history.undoTip();
          newHistoryEntry && (newHistoryEntry.nudgeKey = nudgeKey);
        }
        deps.persistManifest(nudgeResult.manifest);
        return true;
      }

/** 删除选中的画板、画布说明或整个页面时运行：移除文件与清单条目，修复启动画板、切换到相邻页面，并播报与记录分析。 */
export function deleteBoardsAndNotes(deps: DeleteBoardsDeps, fileSet: ReadonlySet<string>,
        noteIds: ReadonlySet<string> = emptyCanvasSelectionFiles,
        sessionKey?: unknown,
        pageToDelete?: CanvasPageDeleteRecord): boolean {
        let artboards = deps.manifest.current.artboards,
          artboardsToDelete = artboards.filter(
            (artboard: Artboard) => fileSet.has(artboard.file),
          );
        return artboardsToDelete.length === 0 && pageToDelete === undefined
          ? false
          : ((async (): Promise<unknown> => {
              try {
                let deletedEntries: Array<{ file: string; src: string; spec: Artboard | CanvasArtboard; index: number }> = [],
                  captureArtboard = async (
                    artboard: Artboard | CanvasArtboard,
                    allArtboards: Array<Artboard | CanvasArtboard>,
                  ): Promise<void> => {
                    await deps.artboardEntries.current.get(artboard.file)?.flushPending();
                    let artboardSource =
                      (await getKvClient().get(
                        projectFileKey(
                          artboard.file,
                        ),
                      )) ??
                      deps.doc.content().files[artboard.file] ??
                      "";
                    deletedEntries.push({
                      file: artboard.file,
                      src: artboardSource,
                      spec: artboard,
                      index: allArtboards.findIndex(
                        (item: Artboard | CanvasArtboard) =>
                          item.file === artboard.file,
                      ),
                    });
                  };
                for (let artboard of artboardsToDelete)
                  await captureArtboard(artboard, artboards);
                let pageRemainder =
                  pageToDelete !== undefined
                    ? remainingCanvasPageObjects(
                        // 没补：同上，宽松清单与带几何清单的画板元素类型无法互赋。
                        deps.manifest.current as Dynamic,
                        pageToDelete.spec.id,
                        new Set(
                          deletedEntries.map(
                            (capturedEntry) => capturedEntry.file,
                          ),
                        ),
                        // 运行时保证：这里只读取 noteIds 的成员，不会修改集合。
                        noteIds as Set<string>,
                      )
                    : undefined;
                for (let artboard of (pageRemainder?.artboards ?? []))
                  await captureArtboard(artboard, deps.manifest.current.artboards);
                let values = new Set(
                    deletedEntries.map((capturedEntry) => capturedEntry.file),
                  ),
                  deletedNoteIds =
                    pageRemainder !== undefined && pageRemainder.notes.length > 0
                      ? new Set([...noteIds, ...pageRemainder.notes])
                      : noteIds,
                  manifest = deps.manifest.current;
                if (
                  pageToDelete !== undefined &&
                  !(manifest.pages ?? []).some(
                    (page) =>
                      page.id !== pageToDelete.spec.id,
                  )
                ) {
                  deps.showToast(staleDeleteFailureMessage(pageToDelete.spec.name));
                  return;
                }
                let deletedNotes = (manifest.annotations ?? []).flatMap(
                    (annotation: CanvasAnnotation, index: number) =>
                      deletedNoteIds.has(annotation.id)
                        ? [
                            {
                              spec: annotation,
                              index: index,
                            },
                          ]
                        : [],
                  ),
                  // 运行时保证：封面记录的是画板文件名。
                  deletedCover =
                    manifest.cover !== undefined && values.has(manifest.cover as string)
                      ? manifest.cover
                      : undefined,
                  // 保持原实现：本模块的清单只多带了画板几何，传给历史修复时按清单形状读取。
                  launchRepair = repairCanvasLaunchAfterDeletion(
                    manifest as Dynamic,
                    values,
                    pageToDelete?.spec.id,
                  );
                deps.recordHistory(
                  {
                    kind: "delete",
                    entries: deletedEntries,
                    ...(deletedNotes.length > 0
                      ? {
                          anns: deletedNotes,
                        }
                      : {}),
                    ...(deletedCover !== undefined
                      ? {
                          cover: deletedCover,
                        }
                      : {}),
                    ...(launchRepair !== undefined
                      ? {
                          launch: launchRepair,
                        }
                      : {}),
                    ...(pageToDelete !== undefined
                      ? {
                          page: pageToDelete,
                        }
                      : {}),
                  },
                  new Set(
                    deletedEntries.map((capturedEntry) => capturedEntry.file),
                  ),
                  undefined,
                  sessionKey,
                );
                for (let entry of deletedEntries)
                  await getKvClient().delete(
                    projectFileKey(entry.file),
                  );
                let pages = deps.manifest.current.pages ?? [],
                  remainingPages =
                    pageToDelete !== undefined
                      ? pages.filter(
                          (page) =>
                            page.id !== pageToDelete.spec.id,
                        )
                      : [];
                deps.persistManifest({
                  artboards: deps.manifest.current.artboards.filter(
                    (artboard: Artboard) => !values.has(artboard.file),
                  ),
                  ...(deletedNotes.length > 0
                    ? {
                        annotations: (
                          deps.manifest.current.annotations ?? []
                        ).filter(
                          (note) =>
                            !deletedNoteIds.has(note.id),
                        ),
                      }
                    : {}),
                  ...(remainingPages.length > 0
                    ? {
                        pages: remainingPages,
                      }
                    : {}),
                });
                pageToDelete !== undefined &&
                  remainingPages.length === 0 &&
                  (pageToDelete.relisted = true);
                let isActivePage =
                  pageToDelete !== undefined &&
                  deps.activePage.current === pageToDelete.spec.id;
                pageToDelete !== undefined &&
                  isActivePage &&
                  remainingPages.length > 0 &&
                  deps.resolvePageArtboard(
                    neighboringCanvasPageId(
                      pages,
                      pageToDelete.spec.id,
                    ) ?? remainingPages[0].id,
                  );
                (pageToDelete === undefined || isActivePage) &&
                  deps.setSelection(emptyCanvasSelection);
                announce(
                  pageToDelete !== undefined
                    ? pageDeletedAnnouncement(
                        pageToDelete.spec.name,
                        deletedEntries.length,
                        deletedNotes.length,
                      )
                    : deletedNotes.length > 0
                      ? objectsDeletedAnnouncement(
                          artboardsToDelete.length + deletedNotes.length,
                        )
                      : artboardsDeletedAnnouncement(
                          artboardsToDelete.map(
                            (artboard: Artboard) =>
                              artboard.title ??
                              artboard.file.replace(/\.dc\.html$/, ""),
                          ),
                        ),
                );
                deletedEntries.length > 0 &&
                  frameAnalyticsReporter(
                    designAnalyticsEvents.artboardDeleted,
                  );
              } catch (error) {
                deps.showToast(
                  uiMessage("canvas.designCanvas.couldnTDeleteThe") +
                    (pageToDelete !== undefined ? "page" : "artboard") +
                    ": " +
                    String(error),
                  "error",
                );
              } finally {
                sessionKey !== undefined && deps.finishBoundOperation.current.get(sessionKey)?.();
              }
            })(),
            true);
      }

/** 执行适应内容高度时运行：测量画板展开后的内容高度并调整画板尺寸，播报变高、变矮或已匹配等结果。 */
interface FitArtboardContentContext {
  readonly artboards: {
    readonly getTitle: (file: string) => string;
    readonly editable: Ref<boolean>;
    readonly entries: Ref<ReadonlyMap<string, ArtboardEntryHandle>>;
    readonly updateSettings: (file: string, settings: { h: number }, recordHistory?: boolean) => void;
    readonly manifest: Ref<{ artboards: Artboard[] }>;
    readonly pageContents: Ref<{ artboards: Artboard[] }>;
  };
  readonly capture: {
    readonly waitForFrame: (file: string) => Promise<HTMLIFrameElement | null>;
  };
  readonly execution: {
    readonly setBusy: (busy: boolean) => void;
    readonly isBusy: () => boolean;
    readonly withPreviewClosed: (artboards: Array<{ file: string }>, task: () => unknown) => Promise<unknown>;
  };
  readonly feedback: {
    readonly hideToast: (id: string) => void;
    readonly showToast: ArtboardShowToast;
  };
}

export async function fitArtboardHeightToContent(deps: FitArtboardContentContext, files: string[], beforeFit?: () => void): Promise<void> {
        if (deps.execution.isBusy()) {
          deps.feedback.showToast(exportAlreadyRunningMessage());
          return;
        }
        beforeFit?.();
        if (!deps.artboards.editable.current) {
          deps.feedback.showToast(
            uiMessage("canvas.designCanvas.thisCanvasIsReadOnly"),
          );
          return;
        }
        deps.execution.setBusy(true);
        let singleArtboard =
            files.length === 1
              ? deps.artboards.manifest.current.artboards.find(
                  (artboard: Artboard) => artboard.file === files[0],
                )
              : undefined,
          measuringToastId =
            files.length > 1
              ? deps.feedback.showToast(
                  uiMessage("canvas.designCanvas.measuring") + String(files.length) + " artboards\u2026",
                  "info",
                  {
                    pinned: true,
                  },
                )
              : singleArtboard && isFillPagedExport(singleArtboard)
                ? deps.feedback.showToast(
                    uiMessage("canvas.designCanvas.measuring2") + deps.artboards.getTitle(singleArtboard.file) + '"\u2026',
                    "info",
                    {
                      pinned: true,
                    },
                  )
                : undefined,
          outcomes: string[] = [],
          artboardLabels: string[] = [],
          becameReadOnly = false;
        try {
          await deps.execution.withPreviewClosed(
            files.map(
              (file: string) => ({
                file: file,
              }),
            ),
            async (): Promise<void> => {
              for (let file of files) {
                let startArtboard = deps.artboards.manifest.current.artboards.find(
                  (artboard: Artboard) => artboard.file === file,
                );
                artboardLabels.push(deps.artboards.getTitle(file));
                if (!startArtboard || !needsPagedExport(startArtboard)) {
                  outcomes.push(startArtboard ? "keeps" : "gone");
                  continue;
                }
                let frameElement = await deps.capture.waitForFrame(file),
                  previewHandle = frameElement
                    ? createPreviewHandle(frameElement)
                    : null;
                if (!frameElement || !previewHandle) {
                  outcomes.push(
                    deps.artboards.pageContents.current.artboards.some(
                      (artboard: Artboard) => artboard.file === file,
                    )
                      ? deps.artboards.entries.current.get(file)?.isBlocked()
                        ? "stopped"
                        : "unmeasured"
                      : "gone",
                  );
                  continue;
                }
                if (frameElement.getBoundingClientRect().width === 0) {
                  outcomes.push("hidden");
                  continue;
                }
                let expandedHeight = await measureExpandedContentHeight(previewHandle, {
                    w: startArtboard.w,
                    h: startArtboard.h,
                  }),
                  flowHeight =
                    typeof expandedHeight == "number" &&
                    expandedHeight <= startArtboard.h + exportHeightTolerance &&
                    isFillPagedExport(startArtboard)
                      ? await measureFlowExportHeight(previewHandle, {
                          w: startArtboard.w,
                          h: startArtboard.h,
                        })
                      : undefined;
                if (!deps.artboards.editable.current) {
                  becameReadOnly = true;
                  break;
                }
                let latestArtboard = deps.artboards.manifest.current.artboards.find(
                  (artboard: Artboard) => artboard.file === file,
                );
                if (
                  !latestArtboard ||
                  !needsPagedExport(latestArtboard) ||
                  latestArtboard.w !== startArtboard.w
                ) {
                  outcomes.push(
                    latestArtboard
                      ? latestArtboard.w !== startArtboard.w
                        ? "unmeasured"
                        : "keeps"
                      : "gone",
                  );
                  continue;
                }
                if (expandedHeight === null || expandedHeight === "unsettled") {
                  outcomes.push(expandedHeight === null ? "unmeasured" : "unsettled");
                  continue;
                }
                if (
                  flowHeight === "unsettled" ||
                  flowHeight === "empty" ||
                  flowHeight === null
                ) {
                  outcomes.push(
                    flowHeight === "unsettled"
                      ? "unsized"
                      : flowHeight === "empty"
                        ? "empty"
                        : "unmeasured",
                  );
                  continue;
                }
                if (
                  flowHeight !== undefined &&
                  (latestArtboard.h !== startArtboard.h ||
                    !isFillPagedExport(latestArtboard))
                ) {
                  outcomes.push("changed");
                  continue;
                }
                let measuredHeight = resolveMeasuredExportHeight(
                  Math.max(latestArtboard.h, startArtboard.h),
                  expandedHeight,
                  flowHeight,
                );
                typeof measuredHeight == "number" &&
                  deps.artboards.updateSettings(
                    file,
                    {
                      h: measuredHeight,
                    },
                    true,
                  );
                outcomes.push(
                  typeof measuredHeight == "number"
                    ? measuredHeight < latestArtboard.h
                      ? "shrunk"
                      : "grown"
                    : measuredHeight === "fits" && flowHeight !== undefined
                      ? "matches"
                      : measuredHeight,
                );
              }
            },
          );
        } catch (error) {
          console.error("[fit-height]", error);
          outcomes.push("unmeasured");
        } finally {
          deps.execution.setBusy(false);
          measuringToastId !== undefined && deps.feedback.hideToast(measuringToastId);
        }
        if (becameReadOnly) {
          deps.feedback.showToast(
            uiMessage("canvas.designCanvas.thisCanvasIsReadOnly"),
          );
          return;
        }
        let resultMessage = fitContentResultMessage(
          outcomes,
          artboardLabels,
        );
        resultMessage !== null &&
          (outcomes.every(
            (outcome) =>
              outcome === "grown" || outcome === "shrunk",
          )
            ? announce(resultMessage)
            : deps.feedback.showToast(resultMessage));
      }

/** 交互层（onManifestChange）拖动、缩放或旋转画板与画布图形时运行：预览期间只更新状态，提交时写回页面清单并记录移动、缩放、变换历史与播报。 */
export function commitInteractionLayerChange(deps: CommitInteractionDeps, pageContents: { artboards: Artboard[]; annotations?: Array<{ id: string; [key: string]: unknown }> },
                      isCommit: boolean,
                      changeInfo?: CommitChangeInfo): void {
                      // 运行时保证：pageContents 只覆盖当前页的画板与标注。
                      let updatedManifest = replaceDesignPageContents<ArtboardManifest>(
                          deps.manifest.current,
                          deps.activePage.current,
                          pageContents as ArtboardManifest,
                        ),
                        nextManifest = isCommit
                          ? deps.serializeManifest(updatedManifest)
                          : updatedManifest;
                      if (!isCommit) {
                        deps.manifest.current = nextManifest;
                        deps.setManifestState(nextManifest);
                        return;
                      }
                      let {
                          moved: movedFrom,
                          resizedFrom: resizedFromBoard,
                          movedNotes: movedNotesFrom,
                          transformed: transformedFrom,
                        } = changeInfo ?? {},
                        hasMoved = (
                          before: Point,
                          after: Point,
                        ): boolean =>
                          Math.round(before.x) !== Math.round(after.x) ||
                          Math.round(before.y) !== Math.round(after.y),
                        boardMoves = nextManifest.artboards.flatMap(
                          (artboard: Artboard) => {
                            let previous = movedFrom?.get(
                              artboard.file,
                            );
                            return previous && hasMoved(previous, artboard)
                              ? [
                                  {
                                    file: artboard.file,
                                    from: {
                                      x: previous.x,
                                      y: previous.y,
                                    },
                                    to: {
                                      x: artboard.x,
                                      y: artboard.y,
                                    },
                                  },
                                ]
                              : [];
                          },
                        ),
                        noteMoves = (
                          nextManifest.annotations ?? []
                        ).flatMap((note) => {
                          let previous = movedNotesFrom?.get(note.id);
                          return previous && hasMoved(previous, note)
                            ? [
                                {
                                  id: note.id,
                                  from: {
                                    x: previous.x,
                                    y: previous.y,
                                  },
                                  to: {
                                    x: note.x,
                                    y: note.y,
                                  },
                                },
                              ]
                            : [];
                        }),
                        noteMovesToRecord =
                          noteMoves.length > 1 ||
                          (noteMoves.length > 0 && boardMoves.length > 0) ||
                          (noteMoves.length > 0 &&
                            changeInfo?.bound !== undefined)
                            ? noteMoves
                            : [],
                        boundHandler =
                          changeInfo?.bound !== undefined
                            ? deps.boundMoveRecords.current.get(changeInfo.bound)
                            : undefined;
                      boundHandler
                        ? boundHandler({
                            moves: boardMoves,
                            annMoves: noteMovesToRecord,
                          })
                        : (boardMoves.length > 0 || noteMovesToRecord.length > 0) &&
                          deps.recordHistory(
                            {
                              kind: "move",
                              moves: boardMoves,
                              ...(noteMovesToRecord.length > 0
                                ? {
                                    anns: noteMovesToRecord,
                                  }
                                : {}),
                            },
                            new Set(),
                            undefined,
                            changeInfo?.bound,
                          );
                      let values = new Set(
                        noteMovesToRecord.map(
                          (noteMove) => noteMove.id,
                        ),
                      );
                      if (transformedFrom) {
                        let diffTransform = (
                            before: Record<string, number>,
                            after: Record<string, number>,
                          ): { from: Record<string, number>; to: Record<string, number> } | null => {
                            let changedKeys = Object.keys(
                              before,
                            ).filter(
                              (key) =>
                                transformedFrom.keys.has(key) &&
                                before[key] !== after[key],
                            );
                            return changedKeys.length === 0
                              ? null
                              : {
                                  from: Object.fromEntries(
                                    changedKeys.map(
                                      (key) => [
                                        key,
                                        before[key],
                                      ],
                                    ),
                                  ),
                                  to: Object.fromEntries(
                                    changedKeys.map(
                                      (key) => [
                                        key,
                                        after[key],
                                      ],
                                    ),
                                  ),
                                };
                          },
                          boardTransforms = nextManifest.artboards.flatMap(
                            (artboard: Artboard) => {
                              let entry = transformedFrom.boards.get(
                                  artboard.file,
                                ),
                                diff =
                                  entry &&
                                  diffTransform(
                                    artboardTransformSnapshot(
                                      entry,
                                    ),
                                    artboardTransformSnapshot(
                                      artboard,
                                    ),
                                  );
                              return diff
                                ? [
                                    {
                                      file: artboard.file,
                                      ...diff,
                                    },
                                  ]
                                : [];
                            },
                          ),
                          noteTransforms = (
                            nextManifest.annotations ?? []
                          ).flatMap((note) => {
                            let entry = transformedFrom.notes.get(
                                note.id,
                              ),
                              diff =
                                entry &&
                                diffTransform(
                                  annotationTransformSnapshot(
                                    entry,
                                  ),
                                  annotationTransformSnapshot(
                                    note,
                                  ),
                                );
                            return diff
                              ? [
                                  {
                                    id: note.id,
                                    ...diff,
                                  },
                                ]
                              : [];
                          });
                        if (boardTransforms.length === 0 && noteTransforms.length === 0) {
                          deps.setManifestState(nextManifest);
                          return;
                        }
                        deps.recordHistory(
                          {
                            kind: "transform",
                            label: transformedFrom.label,
                            boards: boardTransforms,
                            anns: noteTransforms,
                          },
                          new Set(),
                        );
                        for (let noteId of transformedFrom.notes.keys())
                          values.add(noteId);
                      }
                      let resizeStart = resizedFromBoard,
                        resizedBoard = resizeStart
                          ? nextManifest.artboards.find(
                              (artboard: Artboard) =>
                                artboard.file === resizeStart.file &&
                                (Math.round(resizeStart.w) !==
                                  Math.round(artboard.w) ||
                                  Math.round(resizeStart.h) !==
                                    Math.round(artboard.h)),
                            )
                          : undefined;
                      resizeStart &&
                        resizedBoard &&
                        deps.recordHistory(
                          {
                            kind: "resize",
                            file: resizedBoard.file,
                            from: {
                              x: resizeStart.x,
                              y: resizeStart.y,
                              w: resizeStart.w,
                              h: resizeStart.h,
                            },
                            to: {
                              x: resizedBoard.x,
                              y: resizedBoard.y,
                              w: resizedBoard.w,
                              h: resizedBoard.h,
                            },
                          },
                          new Set(),
                        );
                      // 保持原实现：这里把 manifestState 也当作清单读取 annotations（恒为 undefined），缺陷已登记。
                      let previousNotes: CanvasAnnotation[] =
                          (deps.previousManifest.current ?? (deps.manifestState as Dynamic)).annotations ?? [],
                        currentNotes: CanvasAnnotation[] = nextManifest.annotations ?? [],
                        findChangedNote = (isChanged: (before: ChangedNote, after: ChangedNote) => boolean): [ChangedNote, ChangedNote] | null => {
                          for (let currentNote of currentNotes) {
                            let previousNote = values.has(currentNote.id)
                              ? undefined
                              : previousNotes.find(
                                  (note) =>
                                    note.id === currentNote.id,
                                );
                            if (
                              previousNote &&
                              !isShapeAnnotation(previousNote) &&
                              !isShapeAnnotation(currentNote) &&
                              // 运行时保证：这里已经排除形状，剩下的都是带宽高的文字/标题标注。
                              isChanged(previousNote as ChangedNote, currentNote as ChangedNote)
                            )
                              return [previousNote as ChangedNote, currentNote as ChangedNote];
                          }
                          return null;
                        },
                        findChangedShape = (isChanged: (before: Parameters<typeof annotationGeometry>[0], after: Parameters<typeof annotationGeometry>[0]) => boolean): [Parameters<typeof annotationGeometry>[0], Parameters<typeof annotationGeometry>[0]] | null => {
                          for (let currentNote of currentNotes) {
                            let previousNote = values.has(currentNote.id)
                              ? undefined
                              : previousNotes.find(
                                  (note) =>
                                    note.id === currentNote.id,
                                );
                            if (
                              previousNote &&
                              isShapeAnnotation(previousNote) &&
                              isShapeAnnotation(currentNote) &&
                              isChanged(previousNote, currentNote)
                            )
                              return [previousNote, currentNote];
                          }
                          return null;
                        },
                        penGeometry = (
                          shape: Parameters<typeof annotationGeometry>[0],
                        ) => ({
                          x: shape.x,
                          y: shape.y,
                          w: shape.w,
                          h: shape.h,
                          // 运行时保证：调用方已按 kind 收窄为 pen 标注，带路径字段。
                          d: (shape as { d?: string }).d,
                        }),
                        changedPen = findChangedShape(
                          (beforeShape, afterShape) =>
                            beforeShape.kind === "pen" &&
                            afterShape.kind === "pen" &&
                            beforeShape.d !== afterShape.d,
                        );
                      changedPen &&
                        changedPen[0].kind === "pen" &&
                        changedPen[1].kind === "pen" &&
                        deps.recordHistory(
                          {
                            kind: "ann-path",
                            id: changedPen[1].id,
                            from: penGeometry(changedPen[0]),
                            to: penGeometry(changedPen[1]),
                          },
                          new Set(),
                        );
                      let geometryKey = (shape: Parameters<typeof annotationGeometry>[0]) =>
                          JSON.stringify(
                            Object.values(
                              annotationGeometry(shape),
                            ).map(Math.round),
                          ),
                        changedBox = findChangedShape(
                          (before, after) =>
                            geometryKey(before) !== geometryKey(after) &&
                            after.id !== changedPen?.[1].id,
                        ),
                        changedCrop = findChangedShape(
                          (beforeShape, afterShape) =>
                            beforeShape.kind === "image" &&
                            afterShape.kind === "image" &&
                            JSON.stringify(beforeShape.crop ?? null) !==
                              JSON.stringify(afterShape.crop ?? null),
                        ),
                        isCropWithBoxChange =
                          changedCrop !== null &&
                          changedBox !== null &&
                          changedBox[1].id === changedCrop[1].id;
                      changedBox &&
                        !isCropWithBoxChange &&
                        deps.recordHistory(
                          {
                            kind: "ann-box",
                            id: changedBox[1].id,
                            from: annotationGeometry(
                              changedBox[0],
                            ),
                            to: annotationGeometry(changedBox[1]),
                          },
                          new Set(),
                        );
                      let cssKey = (shape: Parameters<typeof annotationGeometry>[0]) =>
                          JSON.stringify(shape.css ?? null),
                        changedColor = findChangedShape(
                          (before, after) =>
                            (before.color ?? "default") !==
                            (after.color ?? "default"),
                        ),
                        changedCss = findChangedShape(
                          (before, after) =>
                            cssKey(before) !== cssKey(after),
                        );
                      if (changedCrop) {
                        let [cropBefore, cropAfter] = changedCrop;
                        deps.recordHistory(
                          {
                            kind: "ann-crop",
                            id: cropAfter.id,
                            from: cropBefore.crop,
                            to: cropAfter.crop,
                            ...(cssKey(cropBefore) !== cssKey(cropAfter)
                              ? {
                                  cssFrom: cropBefore.css,
                                  cssTo: cropAfter.css,
                                }
                              : {}),
                            ...(isCropWithBoxChange
                              ? {
                                  geomFrom: annotationGeometry(
                                    cropBefore,
                                  ),
                                  geomTo: annotationGeometry(
                                    cropAfter,
                                  ),
                                }
                              : {}),
                          },
                          new Set(),
                        );
                      } else
                        changedColor
                          ? deps.recordHistory(
                              {
                                kind: "ann-color",
                                id: changedColor[1].id,
                                from: changedColor[0].color ?? "default",
                                to: changedColor[1].color ?? "default",
                                ...(changedCss
                                  ? {
                                      cssFrom: changedColor[0].css,
                                      cssTo: changedColor[1].css,
                                    }
                                  : {}),
                              },
                              new Set(),
                            )
                          : changedCss &&
                            deps.recordHistory(
                              {
                                kind: "ann-css",
                                id: changedCss[1].id,
                                from: changedCss[0].css,
                                to: changedCss[1].css,
                              },
                              new Set(),
                            );
                      let changedPosition = findChangedNote(
                          (before, after) =>
                            Math.round(before.x) !== Math.round(after.x) ||
                            Math.round(before.y) !== Math.round(after.y),
                        ),
                        resizedNote =
                          PlatformFileContentHas(
                            previousNotes,
                            currentNotes,
                            new Set(
                              [...deps.selectedNoteIds].filter(
                                (id: string) =>
                                  !values.has(id),
                              ),
                            ),
                          ) ??
                          (changedPosition &&
                          Math.round(changedPosition[0].w) !==
                            Math.round(changedPosition[1].w)
                            ? changedPosition
                            : null);
                      if (resizedNote) {
                        let [resizeBefore, resizeAfter] = resizedNote,
                          pickResizeFields = (note: ChangedNote) =>
                            Object.fromEntries(
                              ["x", "y", "w", "maxW", "maxH"]
                                .filter(
                                  (field) =>
                                    resizeBefore[field as keyof ChangedNote] !== resizeAfter[field as keyof ChangedNote],
                                )
                                .map(
                                  (field) => [
                                    field,
                                    note[field as keyof ChangedNote],
                                  ],
                                ),
                            );
                        deps.recordHistory(
                          {
                            kind: "transform",
                            get label() { return uiMessage("canvas.designCanvas.resize"); },
                            boards: [],
                            anns: [
                              {
                                id: resizeAfter.id,
                                // 运行时保证：这条分支只处理文字标注，宽高与文本字段齐全。
                                from: pickResizeFields(resizeBefore as ChangedNote),
                                to: pickResizeFields(resizeAfter as ChangedNote),
                              },
                            ],
                          },
                          new Set(),
                        );
                      } else
                        changedPosition &&
                          deps.recordHistory(
                            {
                              kind: "ann-move",
                              id: changedPosition[1].id,
                              from: {
                                x: changedPosition[0].x,
                                y: changedPosition[0].y,
                              },
                              to: {
                                x: changedPosition[1].x,
                                y: changedPosition[1].y,
                              },
                            },
                            new Set(),
                          );
                      let changedWidth = findChangedNote(
                        (before, after) =>
                          Math.round(before.w) !== Math.round(after.w),
                      );
                      changedWidth &&
                        !resizedNote &&
                        deps.recordHistory(
                          {
                            kind: "ann-resize",
                            id: changedWidth[1].id,
                            from: changedWidth[0].w,
                            to: changedWidth[1].w,
                          },
                          new Set(),
                        );
                      let changedText = findChangedNote(
                        (before, after) =>
                          before.text !== after.text,
                      );
                      changedText &&
                        deps.recordHistory(
                          {
                            kind: "ann-text",
                            id: changedText[1].id,
                            from: changedText[0].text,
                            to: changedText[1].text,
                          },
                          new Set(),
                        );
                      let changedStyle = findChangedNote(
                        (before, after) => {
                          let [beforeStyle, afterStyle] = [
                            annotationTextStyle(before),
                            annotationTextStyle(after),
                          ];
                          return Object.keys(beforeStyle).some(
                            (key) =>
                              beforeStyle[key as keyof typeof beforeStyle] !== afterStyle[key as keyof typeof afterStyle],
                          );
                        },
                      );
                      changedStyle &&
                        deps.recordHistory(
                          {
                            kind: "ann-style",
                            id: changedStyle[1].id,
                            from: annotationTextStyle(
                              changedStyle[0],
                            ),
                            to: annotationTextStyle(changedStyle[1]),
                            ...(changedStyle[0].kind !== changedStyle[1].kind &&
                            (changedStyle[0].maxW !== changedStyle[1].maxW ||
                              changedStyle[0].maxH !== changedStyle[1].maxH)
                              ? {
                                  caps: {
                                    from: {
                                      maxW: changedStyle[0].maxW,
                                      maxH: changedStyle[0].maxH,
                                    },
                                    to: {
                                      maxW: changedStyle[1].maxW,
                                      maxH: changedStyle[1].maxH,
                                    },
                                  },
                                }
                              : {}),
                          },
                          new Set(),
                        );
                      let changedRotation = findChangedNote(
                        (before, after) =>
                          (before.rotate ?? 0) !== (after.rotate ?? 0),
                      );
                      changedRotation &&
                        deps.recordHistory(
                          {
                            kind: "transform",
                            get label() { return uiMessage("canvas.designCanvas.rotate"); },
                            boards: [],
                            anns: [
                              {
                                id: changedRotation[1].id,
                                from: {
                                  rotate: changedRotation[0].rotate ?? 0,
                                },
                                to: {
                                  rotate: changedRotation[1].rotate ?? 0,
                                },
                              },
                            ],
                          },
                          new Set(),
                        );
                      deps.persistManifest(nextManifest);
                    }
