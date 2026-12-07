import { travelCommitTimeoutMs as holdWorkingValue } from "../working-state";
import { minEmbeddedArtboardDimension as minArtboardEdge } from "../../platform/file-content";
import { PlatformFileContentFilesValue } from "../../platform/file-content";
import { projectFileKey } from "../../platform/file-content";
import { maxCanvasItemDimension as maxArtboardEdge } from "../../platform/file-content";
import { PlatformFileContentSlice } from "../../platform/file-content";
import { artboardTextSnapshotLimit } from "../content-snapshots";
import { blankDcDocument } from "../../platform/file-content";
import { designPageContents } from "../../platform/file-content";
import { distanceBetweenRects } from "../preview-mounting";
import { encodeArtboardSelectionPath } from "../../collaboration/selection-paths";
import { encodedElementPathPattern } from "../../collaboration/selection-paths";
import { getEmbeddedPresence } from "../../platform/file-content";
import { getKvClient } from "../../platform/file-content";
import { isCanvasPageMatch } from "../../comments/anchor-resolution";
import { nextArtboardTitle } from "../../platform/file-content";
import { normalizeSelectedArtboardPaths } from "../../collaboration/selection-paths";
import { randomSessionToken } from "../working-state";
import { serializeArtboardErrorContext } from "../artboard-errors";
import { uiMessage } from "@minedesign/contracts/ui-messages";
import { uniqueArtboardFile } from "../../platform/file-content";
import { nextArtboardPlacementPoint } from "../paste-placement";
import type { Artboard } from "../../contracts/canvas";
import type { CanvasManifest, CanvasArtboard } from "../manifest-history";
import type { CanvasSelection } from "../../editor/selection/canvas-selection";
import type { CanvasView, Point, Rectangle } from "../../contracts/geometry";

type Ref<T> = { current: T };
type HostedArtboard = CanvasArtboard & Artboard & { title?: string };
type HostedManifest = CanvasManifest & { artboards: HostedArtboard[] };

/** 画板预览里的元素条目。 */
interface ContextViewEntry {
  path: string;
  kind: string;
  words(limit: number): string;
}
interface ContextArtboardEntry {
  viewEntries(tids: number[]): ContextViewEntry[];
}
interface ContextProblem {
  file: string;
  messages: string[];
}
/** 上报给外壳的画布上下文。 */
interface DesignContextSnapshot {
  mode: "focused" | "canvas";
  page: string | null;
  pageName: { text: string };
  visibleArtboards: string[];
  selectedArtboards: string[];
  dirty: boolean;
  selected: string[];
  selection: Array<{ id: string; kind: string; label: string }>;
  [key: string]: unknown;
}
interface DesignContextPublisher {
  report(context: Record<string, unknown>): void;
}
interface ContextSnapshotDeps {
  readonly selection: CanvasSelection;
  readonly camera: CanvasView;
  readonly measureViewport: () => { w: number; h: number; top: number };
  readonly selectedFiles: ReadonlySet<string>;
  readonly inUseFiles: ReadonlySet<string>;
  readonly artboardEntries: Ref<ReadonlyMap<string, ContextArtboardEntry>>;
  readonly problems: ContextProblem[];
  readonly fullscreenView: { file: string } | null;
  readonly publisher: Ref<DesignContextPublisher | null>;
  readonly dirty: boolean;
  readonly pageId: string;
  readonly pageTitle: string;
  readonly page: { artboards: Artboard[] };
}

/** 视口、页面、选择或错误变化时运行：汇总可见画板、选中元素的文字摘要与画板错误，通过上下文发布器上报给外壳。 */
export function reportDesignContextSnapshot(deps: ContextSnapshotDeps): void {
    let { w: viewportWidth, h: viewportHeight, top: topInset } = deps.measureViewport(),
      state: Rectangle = {
        x: deps.camera.x,
        y: deps.camera.y + topInset / deps.camera.scale,
        w: viewportWidth / deps.camera.scale,
        h: (viewportHeight - topInset) / deps.camera.scale,
      },
      visibleFiles: string[] = deps.fullscreenView
        ? [deps.fullscreenView.file]
        : deps.page.artboards
            .filter(
              (artboard: Artboard) =>
                distanceBetweenRects(artboard, state) === 0,
            )
            .map((artboard: Artboard) => artboard.file),
      selectedPaths: string[] = [],
      selectedElements: Array<{ id: string; kind: string; words(limit: number): string }> = [],
      showSelection = !deps.fullscreenView;
    if (deps.selection.primary != null && showSelection) {
      let orderedKeys: string[] = [...deps.selection.elements.keys()].filter(
        (key: string) => key !== deps.selection.primary,
      );
      orderedKeys.push(deps.selection.primary);
      for (let selectedFile of orderedKeys) {
        let tids: number[] = deps.selection.elements.get(selectedFile)?.tids ?? [],
          encodedFile: string | null = encodeArtboardSelectionPath(
            selectedFile,
          );
        if (encodedFile !== null)
          for (let viewEntry of (deps.artboardEntries.current
            .get(selectedFile)
            ?.viewEntries(tids) ?? [])) {
            let elementPath: string = encodedFile + "#" + viewEntry.path;
            encodedElementPathPattern.test(elementPath) &&
              (selectedPaths.push(elementPath),
              selectedElements.push({
                id: elementPath,
                kind: viewEntry.kind,
                words: viewEntry.words,
              }));
          }
      }
    }
    let selectedBoardFiles: string[] = showSelection ? [...deps.selectedFiles, ...deps.inUseFiles] : [],
      publisher = deps.publisher.current;
    if (publisher === null) return;
    let snapshot: DesignContextSnapshot = {
        mode: deps.fullscreenView ? "focused" : "canvas",
        page: deps.pageId === "" ? null : deps.pageId,
        pageName: {
          text: deps.pageId === "" ? "" : deps.pageTitle,
        },
        visibleArtboards: normalizeSelectedArtboardPaths(
          visibleFiles,
        ),
        selectedArtboards: normalizeSelectedArtboardPaths(
          selectedBoardFiles,
        ),
        ...getEmbeddedPresence(),
        dirty: deps.dirty,
        selected: selectedPaths.slice(-20),
        selection: selectedElements.slice(-5).map(
          (source: { id: string; kind: string; words(limit: number): string }) => ({
            id: source.id,
            kind: source.kind,
            label: source.words(artboardTextSnapshotLimit),
          }),
        ),
      },
      errorEntries: Array<{ name: string; first: string }> = deps.problems.flatMap((problem: ContextProblem) => {
        let encodedName = encodeArtboardSelectionPath(
          problem.file,
        );
        return encodedName === null
          ? []
          : [
              {
                name: encodedName,
                first: problem.messages[0] ?? "",
              },
            ];
      }),
      firstError: string = errorEntries[0]?.first ?? "",
      erroredArtboards = serializeArtboardErrorContext(
        errorEntries.map((entry) => entry.name),
        firstError,
        snapshot,
      );
    publisher.report(
      erroredArtboards.length === 0
        ? snapshot
        : {
            ...snapshot,
            erroredArtboards: erroredArtboards,
            firstError: {
              text: firstError,
            },
          },
    );
  }

/** 文档或页面变化时计算（useMemo）：为 HostedEditor 提供画布接口，包括画板列表、分组、撤销重做、显示/聚焦、放置、重命名、新增、复制与删除。 */
interface HostedInlineHistory {
  group(files?: string[], bound?: { bound: unknown }): unknown;
  busy(): boolean;
}
interface HostedCanvasUndo {
  undo(): unknown;
  redo(): unknown;
}
interface HostedCanvasContext {
  readonly document: {
    readonly doc: { content(): { files: Record<string, string> } };
    readonly supportsLoadState: boolean;
    readonly manifest: Ref<HostedManifest>;
    readonly activePage: Ref<string>;
    readonly persistManifest: (patch: { artboards: Array<CanvasArtboard | Artboard> }) => void;
    readonly savePageSelection: Ref<() => { page?: string }>;
  };
  readonly session: {
    readonly pendingCommands: Ref<number>;
    readonly holdCommand: (timeoutMs: number) => () => void;
    readonly dropInProgress: Ref<boolean>;
  };
  readonly artboards: {
    readonly focus: Ref<(file: string) => void>;
    readonly revealBounds: Ref<(rect: Rectangle) => void>;
    readonly deleteBoards: Ref<(files: ReadonlySet<string>, notes: ReadonlySet<string> | undefined, context?: unknown) => boolean>;
    readonly duplicateFiles: Ref<(copies: HostBoardCopy[], notes: unknown[], context?: unknown) => unknown>;
  };
  readonly history: {
    readonly recordManifest: Ref<(step: unknown, files: Set<string>, excluded?: unknown, context?: unknown) => unknown>;
    readonly inlineHistory: Ref<HostedInlineHistory | null>;
    readonly canvasUndo: Ref<HostedCanvasUndo | null>;
    readonly mark: unknown;
    readonly depth: unknown;
  };
}

/** 宿主传入的画板副本位置。 */
interface HostBoardCopy {
  file: string;
  x: number;
  y: number;
  title?: string;
}
/** 宿主传入的画板放置字段。 */
interface HostBoardPlacement {
  file: string;
  x?: number;
  y?: number;
  w?: number;
  h?: number;
}
/** 宿主传入的新画板内容。 */
interface HostNewBoard {
  x?: number;
  y?: number;
  w: number;
  h: number;
  title?: unknown;
  body: string;
  pageRule?: string;
}
/** 宿主传入的复制来源。 */
interface HostDuplicateSource {
  file: string;
  title?: string;
}
interface HostDuplicatePosition {
  x: number;
  y: number;
}

export function buildHostedEditorCanvasApi(deps: HostedCanvasContext) {
      let waitUntil: (condition: () => boolean, timeoutMs?: number) => Promise<boolean> = async (
          condition: () => boolean,
          timeoutMs: number = 5e3,
        ): Promise<boolean> => {
          let startedAt = Date.now();
          for (; !condition(); ) {
            if (Date.now() - startedAt > timeoutMs) return false;
            await new Promise(
              (resolve: (value?: unknown) => void): ReturnType<typeof setTimeout> => setTimeout(resolve, 40),
            );
          }
          return true;
        },
        currentPageBoards: () => Artboard[] = (): Artboard[] =>
          designPageContents(deps.document.manifest.current, deps.document.activePage.current)
            .artboards,
        clampBoardSize: (size: number) => number = (size: number): number =>
          Math.min(
            maxArtboardEdge,
            Math.max(
              minArtboardEdge,
              Math.round(size),
            ),
          );
      return {
        boards: (): Array<{ file: string; x: number; y: number; w: number; h: number; title: string }> =>
          currentPageBoards().map(
            (board: Artboard) => ({
              file: board.file,
              x: board.x,
              y: board.y,
              w: board.w,
              h: board.h,
              title: board.title ?? board.file.replace(/\.dc\.html$/, ""),
            }),
          ),
        pageIs: (pageId: (id: string) => boolean): boolean =>
          isCanvasPageMatch(
            pageId,
            deps.document.activePage.current,
            deps.document.manifest.current.pages?.[0]?.id ?? "",
          ),
        token: (): string => randomSessionToken(),
        group: (files?: string[], bound?: unknown): unknown =>
          deps.history.inlineHistory.current?.group(
            files,
            bound !== undefined
              ? {
                  bound: bound,
                }
              : undefined,
          ) ?? null,
        hold: async (): Promise<unknown> => (
          await waitUntil(
            () =>
              deps.session.pendingCommands.current <= 0 &&
              !deps.session.dropInProgress.current &&
              !(deps.history.inlineHistory.current?.busy() ?? false),
          ),
          deps.session.holdCommand(holdWorkingValue)
        ),
        undo: (): unknown => deps.history.canvasUndo.current?.undo(),
        redo: (): unknown => deps.history.canvasUndo.current?.redo(),
        mark: deps.history.mark,
        depth: deps.history.depth,
        revealRect: (rect: Rectangle): void => {
          deps.artboards.revealBounds.current?.({
            x: rect.x,
            y: rect.y,
            w: rect.w,
            h: rect.h,
          });
        },
        reveal: (file: string): void => {
          let artboard: HostedArtboard | undefined = deps.document.manifest.current.artboards.find(
            (item: HostedArtboard) => item.file === file,
          );
          artboard !== undefined &&
            deps.artboards.revealBounds.current?.({
              x: artboard.x,
              y: artboard.y,
              w: artboard.w,
              h: artboard.h,
            });
        },
        focus: (file: string): void => {
          deps.artboards.focus.current(file);
        },
        place: (placements: HostBoardPlacement[], historyContext?: unknown): string[] => {
          let changes: Array<{ file: string; from: Record<string, unknown>; to: { x?: number; y?: number; w?: number; h?: number } }> = [],
            updatedBoards: HostedArtboard[] = deps.document.manifest.current.artboards.map(
              (board: HostedArtboard) => {
                let placement: HostBoardPlacement | undefined = placements.find(
                  (candidate: HostBoardPlacement) => candidate.file === board.file,
                );
                if (placement === undefined) return board;
                let state: { x?: number; y?: number; w?: number; h?: number } = {};
                placement.x !== undefined &&
                  Math.round(placement.x) !== Math.round(board.x) &&
                  (state.x = Math.round(placement.x));
                placement.y !== undefined &&
                  Math.round(placement.y) !== Math.round(board.y) &&
                  (state.y = Math.round(placement.y));
                placement.w !== undefined &&
                  board.frameless !== true &&
                  clampBoardSize(placement.w) !== Math.round(board.w) &&
                  (state.w = clampBoardSize(placement.w));
                placement.h !== undefined &&
                  board.frameless !== true &&
                  clampBoardSize(placement.h) !== Math.round(board.h) &&
                  (state.h = clampBoardSize(placement.h));
                let changedKeys: string[] = Object.keys(state);
                return changedKeys.length === 0
                  ? board
                  : (changes.push({
                      file: board.file,
                      from: Object.fromEntries(
                        changedKeys.map(
                          (key: string): [string, unknown] => [
                            key,
                            board[key],
                          ],
                        ),
                      ),
                      to: state,
                    }),
                    {
                      ...board,
                      ...state,
                    });
              },
            );
          return changes.length === 0
            ? []
            : (deps.history.recordManifest.current(
                {
                  kind: "transform",
                  get label() { return uiMessage("canvas.designCanvas.resize"); },
                  boards: changes,
                  anns: [],
                },
                new Set(),
                undefined,
                historyContext,
              ),
              deps.document.persistManifest({
                artboards: updatedBoards,
              }),
              changes.map((change) => change.file));
        },
        rename: (
          file: string,
          newTitle: unknown,
          historyContext?: unknown,
        ): boolean => {
          let cleanTitle: string | undefined = PlatformFileContentSlice(
              newTitle,
            ),
            board: HostedArtboard | undefined = deps.document.manifest.current.artboards.find(
              (item: HostedArtboard) => item.file === file,
            );
          if (cleanTitle === undefined || board === undefined) return false;
          let storedTitle: string | undefined =
            cleanTitle !== file.replace(/\.dc\.html$/, "")
              ? cleanTitle
              : undefined;
          return (board.title ?? undefined) === storedTitle
            ? false
            : (deps.history.recordManifest.current(
                {
                  kind: "rename",
                  file: file,
                  from: board.title,
                  to: storedTitle,
                },
                new Set(),
                undefined,
                historyContext,
              ),
              deps.document.persistManifest({
                artboards: deps.document.manifest.current.artboards.map(
                  (item: HostedArtboard) => {
                    if (item.file !== file) return item;
                    let { title: oldTitle, ...boardWithoutTitle }: HostedArtboard = item;
                    return storedTitle !== undefined
                      ? {
                          ...boardWithoutTitle,
                          title: storedTitle,
                        }
                      : boardWithoutTitle;
                  },
                ),
              }),
              true);
        },
        add: async (newBoards: HostNewBoard[], historyContext?: unknown): Promise<string[]> => {
          let pageRulePattern: RegExp =
              /^\/\*ask:page\*\/body\{(?:(?:background|color):(?:#[0-9a-fA-F]{3,8}|[a-z]{3,24}|(?:rgb|rgba|hsl|hsla)\([0-9.,%\s-]{1,60}(?:deg)?[0-9.,%\s-]{0,60}\))|font-family:(?:"[A-Za-z0-9 \-]{1,40}"|[a-z-]{1,12})(?:,(?:"[A-Za-z0-9 \-]{1,40}"|[a-z-]{1,12})){0,2})(?:;(?:(?:background|color):(?:#[0-9a-fA-F]{3,8}|[a-z]{3,24}|(?:rgb|rgba|hsl|hsla)\([0-9.,%\s-]{1,60}(?:deg)?[0-9.,%\s-]{0,60}\))|font-family:(?:"[A-Za-z0-9 \-]{1,40}"|[a-z-]{1,12})(?:,(?:"[A-Za-z0-9 \-]{1,40}"|[a-z-]{1,12})){0,2})){0,2}\}\/\*ask:page-end\*\/$/i,
            state: Record<string, string> = {
              ...deps.document.doc.content().files,
            },
            allBoards: Artboard[] = [...currentPageBoards()],
            createdEntries: Array<{ file: string; src: string; spec: Artboard }> = [];
          for (let newBoard of newBoards) {
            let newFile: string = uniqueArtboardFile(
                state,
                "Artboard",
                deps.document.supportsLoadState,
              ),
              baseDocument: string = pageRulePattern.test(newBoard.pageRule ?? "")
                ? blankDcDocument().replace(
                    /[ \t]*<\/style>/,
                    (closingStyle: string): string =>
                      newBoard.pageRule +
                      `
` +
                      closingStyle,
                  )
                : blankDcDocument(),
              source: string =
                newBoard.body.trim() === ""
                  ? baseDocument
                  : baseDocument.replace(
                      /[ \t]*<section class="stage"[^>]*><\/section>/,
                      () => newBoard.body,
                    );
            state[newFile] = source;
            let position: Point =
                typeof newBoard.x == "number" &&
                typeof newBoard.y == "number" &&
                Number.isFinite(newBoard.x) &&
                Number.isFinite(newBoard.y)
                  ? {
                      x: newBoard.x,
                      y: newBoard.y,
                    }
                  : nextArtboardPlacementPoint(allBoards),
              boardSpec: Artboard = {
                file: newFile,
                x: Math.round(position.x),
                y: Math.round(position.y),
                w: clampBoardSize(newBoard.w),
                h: clampBoardSize(newBoard.h),
                title:
                  PlatformFileContentSlice(newBoard.title) ??
                  nextArtboardTitle(allBoards),
                ...deps.document.savePageSelection.current(),
              };
            allBoards.push(boardSpec);
            createdEntries.push({
              file: newFile,
              src: source,
              spec: boardSpec,
            });
          }
          if (
            createdEntries.length === 0 ||
            Object.keys(deps.document.doc.content().files).length + createdEntries.length >
              PlatformFileContentFilesValue
          )
            return [];
          let savedFiles: Set<string> = new Set();
          try {
            for (let entry of createdEntries) {
              await getKvClient().set(
                projectFileKey(entry.file),
                entry.src,
              );
              savedFiles.add(entry.file);
            }
          } catch {
            for (let savedFile of savedFiles)
              await getKvClient()
                .delete(projectFileKey(savedFile))
                .catch((): boolean => false);
            return [];
          }
          deps.document.persistManifest({
            artboards: [
              ...deps.document.manifest.current.artboards.filter(
                (item: HostedArtboard) => !savedFiles.has(item.file),
              ),
              ...createdEntries.map((item) => item.spec),
            ],
          });
          deps.history.recordManifest.current(
            {
              kind: "add",
              entries: createdEntries,
            },
            savedFiles,
            undefined,
            historyContext,
          );
          return createdEntries.map((item) => item.file);
        },
        duplicate: async (
          sources: HostDuplicateSource[],
          historyContext?: unknown,
          positions?: HostDuplicatePosition[],
        ): Promise<string[]> => {
          let existingFiles: Set<string> = new Set(
              deps.document.manifest.current.artboards.map(
                (item: HostedArtboard) => item.file,
              ),
            ),
            boards: Artboard[] = [...currentPageBoards()],
            copies: HostBoardCopy[] = sources.flatMap(
              (
                { file: file, title: title }: HostDuplicateSource,
                index: number,
              ): HostBoardCopy[] => {
                let sourceBoard: Artboard | undefined = boards.find(
                  (board: Artboard) => board.file === file,
                );
                if (sourceBoard === undefined) return [];
                let requestedPosition: HostDuplicatePosition | undefined = positions?.[index],
                  position: Point =
                    requestedPosition !== undefined &&
                    Number.isFinite(requestedPosition.x) &&
                    Number.isFinite(requestedPosition.y)
                      ? {
                          x: Math.round(requestedPosition.x),
                          y: Math.round(requestedPosition.y),
                        }
                      : nextArtboardPlacementPoint(boards);
                boards.push({
                  ...sourceBoard,
                  file: file + "#copy",
                  x: position.x,
                  y: position.y,
                });
                return [
                  {
                    file: file,
                    x: position.x,
                    y: position.y,
                    title: title,
                  },
                ];
              },
            );
          return copies.length === 0
            ? []
            : (deps.artboards.duplicateFiles.current(copies, [], historyContext),
              await waitUntil(
                () =>
                  deps.document.manifest.current.artboards.length >=
                  existingFiles.size + copies.length,
              ),
              deps.document.manifest.current.artboards
                .map((item: HostedArtboard) => item.file)
                .filter((file: string) => !existingFiles.has(file)));
        },
        remove: async (
          files: string[],
          historyContext?: unknown,
        ): Promise<number> => {
          let targets: Set<string> = new Set(
            files.filter(
              (file: string): boolean =>
                deps.document.manifest.current.artboards.some(
                  (board: HostedArtboard) => board.file === file,
                ),
            ),
          );
          return targets.size === 0 ||
            !deps.artboards.deleteBoards.current(targets, undefined, historyContext)
            ? 0
            : (await waitUntil(
                () =>
                  !deps.document.manifest.current.artboards.some(
                    (board: HostedArtboard) => targets.has(board.file),
                  ),
              ),
              [...targets].filter(
                (file: string): boolean =>
                  !deps.document.manifest.current.artboards.some(
                    (board: HostedArtboard) => board.file === file,
                  ),
              ).length);
        },
      };
    }
