import { CouldnTFlipRightNowTryAgainMessage } from "../../editor/geometry/flip-elements";
import { FlippingThisWayWouldnTChangeItMessage } from "../../editor/geometry/flip-elements";
import { artboardFlipRefusalMessage as flipNeedsObjectsMessage } from "../../editor/geometry/flip-annotations";
import { flipStillInProgressMessage as flipInProgressMessage } from "../../editor/geometry/flip-annotations";
import { GeometryFlipAnnotationsWytKytYtConfig } from "../../editor/geometry/flip-annotations";
import { ModelModelStateLimit } from "../../editor/model/model-state";
import { PartOfTheSelectionCouldnTBeMessage } from "../../editor/geometry/flip-annotations";
import { SelectionActionsHelmetScHelmetPattern } from "../../editor/selection/actions";
import { announce } from "../../editor/accessibility/announcer";
import { boardSelectionCount } from "../../editor/selection/canvas-selection";
import { boardSelectionItems } from "../../editor/selection/canvas-selection";
import { canNavigateSelection } from "../working-state";
import { canvasBoardSelection } from "../../editor/selection/canvas-selection";
import { emptyBoardSelection } from "../../editor/selection/canvas-selection";
import { emptyCanvasSelection } from "../../editor/selection/canvas-selection";
import { flipDirectionAnnouncement } from "../../editor/accessibility/announcements";
import { moveDirectionAnnouncement } from "../../editor/accessibility/announcements";
import { partialFlipMessage } from "../../editor/geometry/flip-elements";
import { randomSessionToken } from "../working-state";
import { reorderAnnouncement } from "../../editor/accessibility/announcements";
import { sameSelectionStructure } from "../working-state";
import { selectionActionFailureMessage } from "../../editor/selection/actions";
import { selectionAfterElementEdits } from "../working-state";
import { selectionFromArtboards } from "../../editor/selection/canvas-selection";
import { selectionFromBoards } from "../../editor/selection/canvas-selection";
import { selectionNavigationScope } from "../working-state";
import { sessionAllowsMutation } from "../working-state";
import { uiMessage } from "@minedesign/contracts/ui-messages";
import { artboardRevealSettleTimeoutMs, emptyCanvasSelectionFiles } from "./shared";
import { reactChromeTheme as React } from "../../editor/chrome/theme";
import { filterSelectedAnnotations, filterSelectedArtboards } from "../../editor/selection/canvas-selection";
import type { CanvasManifest } from "../manifest-history";
import { canvasSelectionKey, pageAnnouncement, selectionAnnouncement } from "../../editor/accessibility/announcements";
import { isShapeAnnotation } from "../../platform/file-content";
import type { SessionSelection } from "../../contracts/canvas";
import type { CanvasSelection, BoardSelection, ElementSelectionEntry } from "../../editor/selection/canvas-selection";
import type { CanvasArtboardEntry, CanvasFlipResult } from "../../contracts/canvas-artboard-entry";
import type { CanvasManifestState } from "./manifest";
import type { OutlineEntry } from "../../contracts/editor-model";
import type { OutlineMenuSourceItem, OutlineObjectRow } from "../../contracts/outline";
import type { Artboard } from "../../contracts/canvas";
import type { CanvasAnnotation } from "../../contracts/canvas";

type Ref<T> = { current: T };

/** 内联历史分组：各画板落定后统一结束。 */
interface InlineHistoryGroup {
  settled(file: string): void;
  end(): void;
}
interface InlineHistory {
  group(files: Iterable<string>, options?: { bound?: string }): InlineHistoryGroup | null;
}
/** 微移锚点：记录上次微移的时间、各画板深度与已失效画板。 */
interface NudgeAnchor {
  at: number;
  seq: Map<string, number>;
  dead: Set<string>;
}
/** 取消手势时记录的按下锚点。 */
interface SelectionAnchor {
  file: string;
  key: string;
  live: boolean;
  prior: unknown;
  at: number;
  cancelling?: boolean;
}
interface SelectionGesture {
  saidSelection(selection: CanvasSelection): boolean;
  noteSelection(file: string, tids: number[] | null, token?: string): boolean | void;
  abandon(): void;
  frameRebooted(file: string): string | false | undefined;
  editBeganFromStop(): string | null;
  insideRef: Ref<string | null>;
}
/** 选区条目带上预览回报的文字部位与元素外框。 */
type SelectionEntryView = ElementSelectionEntry & {
  part?: "text";
  rect: { x: number; y: number; w: number; h: number };
};
/** entries() 在运行时总有值；在已有元素选区里取第一个条目不需要再判空。 */
interface SelectionEntryIterator extends MapIterator<[string, SelectionEntryView]> {
  next(): IteratorResult<[string, SelectionEntryView], undefined> & { value: [string, SelectionEntryView] };
}
interface SelectionElements extends ReadonlyMap<string, SelectionEntryView> {
  entries(): SelectionEntryIterator;
}
interface SelectionView {
  readonly artboards: ReadonlySet<string>;
  readonly notes: ReadonlySet<string>;
  readonly elements: SelectionElements;
  readonly primary: string | null;
}
type SelectionUpdate = unknown;
type SelectionSetter = (update: SelectionUpdate) => void;
/** 对外读取带文字部位与外框的条目，写入时接受通用选区。 */
interface SelectionStateRef {
  get current(): SelectionView;
  set current(next: unknown);
}

/** 朗读切页和选区变化，并复用手势本身已发出的播报。 */
export function useCanvasSelectionAnnouncements(options: {
  selectionKey: string;
  selection: Ref<CanvasSelection>;
  layerTrees: Ref<Record<string, OutlineEntry[] | null | undefined>>;
  manifest: Ref<CanvasManifest>;
  activePage: string;
  firstPage: string;
  pageTitle: string;
  pageMenuOpenedByKeyboard: boolean;
  pageMenuTrigger: Ref<HTMLElement | null>;
  gestureAnnounced: Ref<boolean>;
  selectionGesture: Ref<SelectionGesture | null>;
}) {
  const describeSelection = React.useCallback(() => selectionAnnouncement(
    options.selection.current,
    // 运行时保证：朗读只读取有层树的画板，null 与缺失等价。
    options.layerTrees.current as Parameters<typeof selectionAnnouncement>[1],
    (file: string) => options.manifest.current.artboards.find((artboard) => artboard.file === file)?.title ??
      file.replace(/\.dc\.html$/, ""),
    (id: string) => {
      const annotation = options.manifest.current.annotations?.find((note) => note.id === id);
      if (!annotation || !isShapeAnnotation(annotation)) return "note";
      if (annotation.kind !== "image") return "shape";
      return annotation.video !== undefined ? "video" : "picture";
    },
  ), []);
  const previous: Ref<{ selectionKey: string; page: string; firstPage: string } | null> = React.useRef(null);
  const { selectionKey, activePage, firstPage, gestureAnnounced } = options;
  React.useEffect(() => {
    const before = previous.current;
    previous.current = { selectionKey, page: activePage, firstPage };
    const announced = gestureAnnounced.current;
    gestureAnnounced.current = false;
    if (!before) return;

    const samePage = before.page === activePage ||
      (before.page === "" && activePage === firstPage) ||
      (activePage === "" && before.page === before.firstPage);
    if (!samePage) {
      announce(() => {
        const menuFocused = options.pageMenuOpenedByKeyboard && document.activeElement === options.pageMenuTrigger.current;
        const latestKey = canvasSelectionKey(options.selection.current);
        const messages = [
          menuFocused ? null : pageAnnouncement(options.pageTitle),
          latestKey !== before.selectionKey && latestKey !== "none" ? describeSelection() : null,
        ].filter((message) => message != null);
        return messages.length > 0 ? messages.join(", ") : null;
      }, { ifIdle: true });
      return;
    }
    if (before.selectionKey === selectionKey) return;
    if (announced) {
      announce(() => null, { ifIdle: true });
    } else if (!options.selectionGesture.current?.saidSelection(options.selection.current)) {
      announce(describeSelection, { ifIdle: true });
    }
  }, [selectionKey, activePage, firstPage]);
  React.useEffect(() => {
    gestureAnnounced.current = false;
  });
  return describeSelection;
}

/** 作品清单变化时，清除已经不存在的画板与批注选区。 */
export function useReconcileCanvasSelection({
  manifest, selectedFile, fallbackFile, setSelectedFile, setSelection,
}: {
  manifest: CanvasManifest;
  selectedFile: string | null;
  fallbackFile(): string | null;
  setSelectedFile(file: string | null): void;
  setSelection(update: (previous: CanvasSelection) => CanvasSelection): void;
}) {
  React.useEffect(() => {
    const liveFiles = new Set(manifest.artboards.map(({ file }) => file));
    if (selectedFile !== null && !liveFiles.has(selectedFile)) setSelectedFile(fallbackFile());
    const liveNotes = new Set((manifest.annotations ?? []).map(({ id }) => id));
    setSelection((previous) => filterSelectedAnnotations(
      filterSelectedArtboards(previous, (file: string) => liveFiles.has(file)),
      (id: string) => liveNotes.has(id),
    ));
  }, [manifest, selectedFile]);
}

/** 键盘选择导航入口：按 kind 处理全选、方向键微移（含长按节流）、重排层级、进入子级/返回父级/切换兄弟元素，并播报结果。 */
interface NavigateSelectionContext {
  readonly selection: {
    readonly abandonGesture: () => number;
    readonly apply: (selection: CanvasSelection, settings?: { repush?: Iterable<string> }) => void;
    readonly snapshotFromState: (state: { elements: ReadonlyMap<string, { name: string; tids: number[] }> }) => (string | number[])[][];
    readonly focusedFile: Ref<string | null>;
    readonly epoch: Ref<number>;
    readonly current: Ref<CanvasSelection>;
    readonly epochAtLastNavigation: Ref<number>;
    readonly anchorState: Ref<NudgeAnchor>;
    readonly clearShown: (file: string) => void;
  };
  readonly session: {
    readonly pendingCommands: Ref<number>;
    readonly hostGesturing: Ref<boolean>;
    readonly pendingOperations: Ref<number>;
    readonly enqueueCompletion: (run: () => void | Promise<unknown>, completion?: () => void) => void;
  };
  readonly artboards: {
    readonly entries: Ref<Map<string, CanvasArtboardEntry>>;
    readonly componentName: (file: string) => string;
    readonly focusAndReplay: (file: string) => Promise<boolean>;
    readonly markFrameCommandPending: (file: string) => void;
    readonly nudgeWithHistory: Ref<(selection: BoardSelection, dx: number, dy: number, seq: Map<string, number>) => boolean>;
  };
  readonly history: {
    readonly inlineHistory: Ref<InlineHistory | null>;
    readonly localDepth: (file: string) => number;
    readonly limit: number;
  };
  readonly document: {
    readonly manifest: Ref<CanvasManifestState>;
    readonly pageContents: Ref<{ artboards: Artboard[]; annotations?: CanvasAnnotation[] }>;
  };
}

type NavigationSource = { kind: string; dx?: number; dy?: number; repeat?: boolean };

export function navigateSelectionByKind(deps: NavigateSelectionContext, source: NavigationSource): void {
        let canNavigate = (): boolean =>
          canNavigateSelection({
            gesturing: deps.session.hostGesturing.current,
            setMoveCommits: deps.session.pendingCommands.current,
          });
        if (!canNavigate()) return;
        let currentSelection: CanvasSelection = deps.selection.current.current,
          isSameStructure = (selection: CanvasSelection): boolean =>
            sameSelectionStructure(currentSelection, selection);
        if (source.kind === "all") {
          let navScope: string = selectionNavigationScope(
            currentSelection,
            false,
          );
          if (navScope === "panel") return;
          if (navScope === "canvas") {
            deps.selection.abandonGesture();
            let manifest = deps.document.pageContents.current;
            deps.selection.apply(
              selectionFromBoards({
                files: new Set(
                  manifest.artboards.map(
                    (artboard: Artboard) => artboard.file,
                  ),
                ),
                notes: new Set(
                  (manifest.annotations ?? []).map(
                    (annotation: CanvasAnnotation) => annotation.id,
                  ),
                ),
              }),
            );
            return;
          }
        }
        if (source.kind === "nudge") {
          // 运行时保证：nudge 来源一定带 dx/dy。
          let { dx: dx, dy: dy }: { dx: number; dy: number } = source as { dx: number; dy: number },
            startedAt: number = Date.now(),
            runNudge = async (): Promise<void> => {
              if (
                !canNavigate() ||
                (source.repeat &&
                  Date.now() - startedAt > deps.history.limit &&
                  deps.session.pendingOperations.current > 1)
              )
                return;
              let latestSelection: CanvasSelection = deps.selection.current.current;
              if (!isSameStructure(latestSelection)) return;
              deps.selection.epochAtLastNavigation.current++;
              let selectionEpoch: number = deps.selection.abandonGesture();
              Date.now() - deps.selection.anchorState.current.at >
                ModelModelStateLimit &&
                (deps.selection.anchorState.current = {
                  at: 0,
                  seq: new Map(),
                  dead: new Set(),
                });
              let nudgeState: NudgeAnchor = deps.selection.anchorState.current;
              nudgeState.at = Date.now();
              // 运行时保证：快照每项是 [画板文件, tid 列表]。
              let nudgeTargets = (deps.selection.snapshotFromState(
                // 运行时保证：快照只按画板名过滤，名字为 null 的元素不会被选中。
                latestSelection as { elements: ReadonlyMap<string, { name: string; tids: number[] }> },
              ) as [string, number[]][]).filter(
                  ([file]) => !nudgeState.dead.has(file),
                ),
                targetFiles: Set<string> = new Set(
                  nudgeTargets.map(([file]) => file),
                ),
                boardSelection: BoardSelection = canvasBoardSelection(
                  latestSelection,
                ),
                didNudgeBoards: boolean =
                  boardSelectionCount(boardSelection) > 0 &&
                  true &&
                  deps.artboards.nudgeWithHistory.current(boardSelection, dx, dy, nudgeState.seq);
              if (nudgeTargets.length === 0) {
                didNudgeBoards &&
                  announce(
                    moveDirectionAnnouncement(
                      dx,
                      dy,
                    ),
                  );
                return;
              }
              let historyGroup = deps.history.inlineHistory.current?.group(targetFiles),
                focusedFile: string | null = deps.selection.focusedFile.current,
                settledFiles: Set<string> = new Set(),
                nudgeResults = await Promise.all(
                  nudgeTargets.map(
                    ([file, tids]) =>
                      (
                        deps.artboards.entries.current.get(file)?.nudgeSelection(
                          tids,
                          dx,
                          dy,
                          file === focusedFile
                            ? (): void => {
                                settledFiles.add(file);
                                deps.selection.clearShown(file);
                              }
                            : undefined,
                        ) ?? Promise.resolve(null)
                      )
                        .then(
                          (result) => (
                            result?.did === "timeout" &&
                              nudgeState.dead.add(file),
                            result
                          ),
                        )
                        .catch((): null => null)
                        .finally((): void => historyGroup?.settled(file)),
                  ),
                ).finally((): void => historyGroup?.end());
              for (let targetFile of targetFiles)
                nudgeState.seq.set(
                  targetFile,
                  deps.history.localDepth(targetFile),
                );
              nudgeState.at = Date.now();
              let reorderedTids: Map<string, number[]> = new Map(),
                changedFiles: Set<string> = new Set(settledFiles),
                nudgedCount: number = 0,
                reorderedCount: number = 0;
              nudgeResults.forEach(
                (result, index): void => {
                  let changedFile: string = nudgeTargets[index][0];
                  result?.did === "reordered"
                    ? (reorderedTids.set(changedFile, result.tids),
                      changedFiles.add(changedFile),
                      reorderedCount++)
                    : result?.did === "nudged" &&
                      (changedFiles.add(changedFile), nudgedCount++);
                },
              );
              nudgedCount > 0 || didNudgeBoards
                ? announce(
                    moveDirectionAnnouncement(
                      dx,
                      dy,
                    ),
                  )
                : reorderedCount > 0 &&
                  announce(
                    reorderAnnouncement(
                      dx < 0 || dy < 0 ? -1 : 1,
                      false,
                    ),
                  );
              if (
                changedFiles.size === 0 ||
                deps.selection.epoch.current !== selectionEpoch
              )
                return;
              let updatedSelection: CanvasSelection = deps.selection.current.current;
              deps.selection.apply(
                reorderedTids.size > 0
                  ? selectionAfterElementEdits(
                      updatedSelection,
                      "next",
                      new Map(),
                      reorderedTids,
                      deps.artboards.componentName,
                    )
                  : updatedSelection,
                {
                  repush: changedFiles,
                },
              );
              if (focusedFile != null && focusedFile === deps.selection.focusedFile.current && settledFiles.has(focusedFile)) {
                deps.artboards.markFrameCommandPending(focusedFile);
              }
            };
          deps.session.pendingOperations.current++;
          deps.session.enqueueCompletion(runNudge, (): void => {
            deps.session.pendingOperations.current--;
          });
          return;
        }
        let walkKind: string =
          source.kind === "enter"
            ? "children"
            : source.kind === "parent"
              ? "parents"
              : source.kind === "all"
                ? "siblings"
                : source.kind;
        deps.session.enqueueCompletion(async (): Promise<void> => {
          if (!canNavigate()) return;
          let latestSelection: CanvasSelection = deps.selection.current.current;
          if (!isSameStructure(latestSelection)) return;
          deps.selection.epochAtLastNavigation.current++;
          let selectionEpoch: number = deps.selection.abandonGesture(),
            // 运行时保证：快照每项是 [画板文件, tid 列表]。
            elementEntries = deps.selection.snapshotFromState(
              // 运行时保证：快照只按画板名过滤，名字为 null 的元素不会被选中。
              latestSelection as { elements: ReadonlyMap<string, { name: string; tids: number[] }> },
            ) as [string, number[]][],
            childOutlines = (
              walkKind === "children" ? [...latestSelection.artboards] : []
            ).map(async (file: string): Promise<[string, number[]] | null> => {
              if (
                deps.document.manifest.current.artboards.find(
                  (artboard: Artboard) => artboard.file === file,
                )?.frameless
              )
                return null;
              let outline: OutlineEntry[] | null | undefined = await deps.artboards.entries.current
                .get(file)
                ?.ensureOutline();
              return outline
                ? [
                    file,
                    outline
                      .filter(
                        (node: OutlineEntry) =>
                          !SelectionActionsHelmetScHelmetPattern.test(
                            node.tag,
                          ),
                      )
                      .map((node: OutlineEntry) => node.tid),
                  ]
                : null;
            }),
            walked = elementEntries.map(
              async ([file, tids]): Promise<[string, number[] | "artboard"] | null> => {
                let walkedTids = await deps.artboards.entries.current
                  .get(file)
                  ?.walkTids(tids, walkKind);
                return walkedTids == null
                  ? null
                  : [
                      file,
                      walkKind === "parents" && walkedTids.length === 0
                        ? "artboard"
                        : walkedTids,
                    ];
              },
            ),
            [outlineEntries, walkEntries] = await Promise.all([
              Promise.all(childOutlines),
              Promise.all(walked),
            ]);
          if (deps.selection.epoch.current !== selectionEpoch) return;
          let nextSelection: CanvasSelection = selectionAfterElementEdits(
            latestSelection,
            walkKind,
            new Map(
              outlineEntries.filter((entry) => entry != null),
            ),
            new Map(
              walkEntries.filter((entry) => entry != null),
            ),
            deps.artboards.componentName,
          );
          if (nextSelection === latestSelection) return;
          deps.selection.apply(nextSelection);
          let focusedFile: string | null = deps.selection.focusedFile.current;
          if (
            walkKind === "children" &&
            !(focusedFile != null && nextSelection.elements.has(focusedFile))
          ) {
            let expandedArtboard: Artboard | undefined = deps.document.manifest.current.artboards.find(
              (artboard: Artboard) =>
                nextSelection.elements.has(artboard.file) &&
                latestSelection.artboards.has(artboard.file),
            );
            expandedArtboard && (deps.selection.epochAtLastNavigation.current++, deps.artboards.focusAndReplay(expandedArtboard.file));
          }
        });
      }

/** 删除命令触发时运行：在各画板中移除选中的元素并记录历史；只读、失败或重复行无法删除时提示原因。 */
interface DeleteSelectionContext {
  readonly selection: {
    readonly abandonGesture: () => number;
    readonly apply: (selection: CanvasSelection, settings?: { repush?: Iterable<string> }) => void;
    readonly current: Ref<CanvasSelection>;
    readonly counts: Ref<Map<string, number>>;
  };
  readonly session: {
    readonly waitForBoundOperation: (token: string) => Promise<unknown>;
    readonly pendingCommands: Ref<number>;
    readonly hostGesturing: Ref<boolean>;
  };
  readonly artboards: {
    readonly entries: Ref<Map<string, CanvasArtboardEntry>>;
    readonly deleteObjects: Ref<(selection: BoardSelection, historyToken?: string) => unknown>;
  };
  readonly history: {
    readonly inlineHistory: Ref<InlineHistory | null>;
  };
  readonly feedback: {
    readonly showToast: Ref<(message: string, variant?: string) => unknown>;
  };
}

interface DeleteSelectionOptions {
  readonly elementsOnly?: boolean;
}

export function deleteSelectedElements(deps: DeleteSelectionContext, successMessage: string, deleteOptions: DeleteSelectionOptions = {}): boolean {
        if (
          !sessionAllowsMutation({
            gesturing: deps.session.hostGesturing.current,
            setMoveCommits: deps.session.pendingCommands.current,
          })
        )
          return false;
        let selection: CanvasSelection = deps.selection.current.current,
          elementEdits: [string, { tids: number[] }][] = [...selection.elements].map(
            ([file, entry]) => [
              file,
              {
                tids: [...entry.tids],
              },
            ],
          );
        deps.selection.abandonGesture();
        let boardSelection: BoardSelection = deleteOptions.elementsOnly
            ? emptyBoardSelection
            : canvasBoardSelection(selection),
          historyToken: string | undefined =
            boardSelectionCount(boardSelection) > 0 &&
            elementEdits.length > 0
              ? randomSessionToken()
              : undefined,
          boardsPending: Promise<unknown> | null =
            historyToken !== undefined ? deps.session.waitForBoundOperation(historyToken) : null,
          didDeleteBoards: unknown =
            boardSelectionCount(boardSelection) > 0
              ? deps.artboards.deleteObjects.current(boardSelection, historyToken)
              : false,
          historyGroup = deps.history.inlineHistory.current?.group(
            elementEdits.map(([file]) => file),
            {
              bound: historyToken,
            },
          ),
          entries: Map<string, number> = new Map(deps.selection.counts.current);
        (didDeleteBoards && boardsPending ? boardsPending : Promise.resolve())
          .then(
            (): Promise<(boolean | string | undefined)[]> =>
              Promise.all(
                elementEdits.map(
                  ([file, entry]): Promise<boolean | string> | undefined =>
                    (deps.selection.counts.current.get(file) === entries.get(file)
                      ? deps.artboards.entries.current
                          .get(file)
                          ?.removeSelection(entry.tids)
                      : Promise.resolve("skipped" as const)
                    )
                      ?.catch((): "failed" => "failed")
                      .finally((): void => historyGroup?.settled(file)),
                ),
              ),
          )
          .finally((): void => historyGroup?.end())
          .then((results): void => {
            if (results.length === 0) return;
            let hasSuccess: boolean = results.some(
              (result) =>
                result !== "failed" && result !== "skipped" && !!result,
            );
            if (
              results.some((result) => result === "failed")
            ) {
              deps.feedback.showToast.current(
                hasSuccess
                  ? successMessage + " \u2014 one artboard's delete failed"
                  : uiMessage("canvas.designCanvas.nothingDeletedAnArtboardCould"),
              );
              return;
            }
            let skippedCount: number = results.filter(
              (result) => result === "skipped",
            ).length;
            if (skippedCount > 0) {
              deps.feedback.showToast.current(
                selectionActionFailureMessage(
                  "delete",
                  skippedCount,
                  hasSuccess,
                ),
              );
              return;
            }
            results.every((result) => !result)
              ? deps.feedback.showToast.current(
                  uiMessage("canvas.designCanvas.nothingDeletedRepeatedRowsAre"),
                )
              : announce(
                  results.every(Boolean)
                    ? successMessage
                    : successMessage + " \u2014 repeated rows stayed",
                );
          });
        deps.selection.apply(
          deleteOptions.elementsOnly
            ? selectionFromBoards(
                canvasBoardSelection(selection),
              )
            : emptyCanvasSelection,
        );
        return true;
      }

/** 复制（Duplicate）命令触发时运行：在各画板内就地复制选中的元素并更新选择，失败或不可复制时提示原因。 */
interface DuplicateSelectionContext {
  readonly selection: {
    readonly abandonGesture: () => number;
    readonly current: Ref<CanvasSelection>;
    readonly snapshotElements: () => [string, { tids: number[] }][];
    readonly counts: Ref<Map<string, number>>;
    readonly clearFrameCommand: () => void;
  };
  readonly session: {
    readonly waitForBoundOperation: (token: string) => Promise<unknown>;
    readonly pendingCommands: Ref<number>;
    readonly hostGesturing: Ref<boolean>;
    readonly pendingOperations: Ref<number>;
  };
  readonly artboards: {
    readonly entries: Ref<Map<string, CanvasArtboardEntry>>;
    readonly duplicateBoards: Ref<(selection: BoardSelection, historyToken?: string) => unknown>;
  };
  readonly history: {
    readonly inlineHistory: Ref<InlineHistory | null>;
  };
  readonly feedback: {
    readonly showToast: Ref<(message: string, variant?: string) => unknown>;
  };
}

interface DuplicateSelectionOptions {
  readonly elementsOnly?: boolean;
}

export function duplicateSelectedElements(deps: DuplicateSelectionContext, duplicateOptions: DuplicateSelectionOptions = {}): boolean {
        if (
          !sessionAllowsMutation({
            gesturing: deps.session.hostGesturing.current,
            setMoveCommits: deps.session.pendingCommands.current,
          }) ||
          deps.session.pendingOperations.current > 0
        )
          return false;
        deps.selection.clearFrameCommand();
        deps.selection.abandonGesture();
        let elementEdits: [string, { tids: number[] }][] = deps.selection.snapshotElements(),
          boardSelection: BoardSelection = duplicateOptions.elementsOnly
            ? emptyBoardSelection
            : canvasBoardSelection(deps.selection.current.current),
          historyToken: string | undefined =
            boardSelectionCount(boardSelection) > 0 &&
            elementEdits.length > 0
              ? randomSessionToken()
              : undefined,
          boardsPending: Promise<unknown> | null =
            historyToken !== undefined ? deps.session.waitForBoundOperation(historyToken) : null,
          didDuplicateBoards: unknown =
            boardSelectionCount(boardSelection) > 0
              ? deps.artboards.duplicateBoards.current(boardSelection, historyToken)
              : false,
          historyGroup = deps.history.inlineHistory.current?.group(
            elementEdits.map(([file]) => file),
            {
              bound: historyToken,
            },
          ),
          entries: Map<string, number> = new Map(deps.selection.counts.current);
        (didDuplicateBoards && boardsPending ? boardsPending : Promise.resolve())
          .then(
            (): Promise<(boolean | string | undefined)[]> =>
              Promise.all(
                elementEdits.map(
                  ([file, entry]): Promise<boolean | string> | undefined =>
                    (deps.selection.counts.current.get(file) === entries.get(file)
                      ? deps.artboards.entries.current
                          .get(file)
                          ?.duplicateSelection(entry.tids)
                      : Promise.resolve("skipped" as const)
                    )
                      ?.catch((): "failed" => "failed")
                      .finally((): void => historyGroup?.settled(file)),
                ),
              ),
          )
          .finally((): void => historyGroup?.end())
          .then((results): void => {
            let hasSuccess: boolean = results.some(
              (result) =>
                result !== "failed" && result !== "skipped" && !!result,
            );
            if (
              results.some((result) => result === "failed")
            ) {
              deps.feedback.showToast.current(
                hasSuccess
                  ? uiMessage("canvas.designCanvas.duplicatedOneArtboardSDuplicate")
                  : uiMessage("canvas.designCanvas.nothingDuplicatedAnArtboardCould"),
              );
              return;
            }
            let skippedCount: number = results.filter(
              (result) => result === "skipped",
            ).length;
            if (skippedCount > 0) {
              deps.feedback.showToast.current(
                selectionActionFailureMessage(
                  "duplicate",
                  skippedCount,
                  hasSuccess,
                ),
              );
              return;
            }
            results.length > 0 &&
              results.every((result) => !result) &&
              deps.feedback.showToast.current(
                uiMessage("canvas.designCanvas.nothingDuplicatedRepeatedRowsAre"),
              );
          });
        return true;
      }

/** 水平或垂直翻转命令触发时运行：翻转画板内选中的元素，并把选中的画布图形交给标注翻转逻辑；部分失败时提示与播报。 */
interface FlipSelectionContext {
  readonly selection: {
    readonly apply: (selection: CanvasSelection, settings?: { repush?: Iterable<string> }) => void;
    readonly current: Ref<CanvasSelection>;
  };
  readonly session: {
    readonly waitForBoundOperation: (token: string) => Promise<unknown>;
    readonly flipInProgress: Ref<boolean>;
    readonly runFlip: () => unknown;
    readonly pendingCommands: Ref<number>;
    readonly hostGesturing: Ref<boolean>;
    readonly editing: Ref<boolean>;
  };
  readonly artboards: {
    readonly entries: Ref<Map<string, CanvasArtboardEntry>>;
    readonly componentName: (file: string) => string;
  };
  readonly history: {
    readonly flipAnnotationsWithHistory: Ref<(noteIds: ReadonlySet<string>, axis?: string, token?: string) => { flipped: boolean; refused?: string } | null | undefined>;
    readonly flipSelectedAnnotations: Ref<(noteIds: ReadonlySet<string>, axis?: string) => boolean>;
    readonly inlineHistory: Ref<InlineHistory | null>;
  };
  readonly feedback: {
    readonly showToast: Ref<(message: string, variant?: string) => unknown>;
  };
}

interface FlipSelectionOptions {
  readonly elementsOnly?: boolean;
  then?(message?: string, didFlip?: boolean): boolean;
}

export function flipSelectedObjects(deps: FlipSelectionContext, axis?: string, flipOptions: FlipSelectionOptions = {}): boolean {
        if (deps.session.flipInProgress.current) {
          deps.feedback.showToast.current(flipInProgressMessage() + ".");
          return true;
        }
        if (
          !deps.session.editing.current ||
          !sessionAllowsMutation({
            gesturing: deps.session.hostGesturing.current,
            setMoveCommits: deps.session.pendingCommands.current,
          }) ||
          deps.session.runFlip() !== undefined
        )
          return false;
        let selection: CanvasSelection = deps.selection.current.current,
          elementEdits: [string, { tids: number[] }][] = [...selection.elements]
            .filter(
              ([file, entry]) =>
                entry.name === deps.artboards.componentName(file),
            )
            .map(
              ([file, entry]) => [
                file,
                {
                  tids: [...entry.tids],
                },
              ],
            ),
          noteIds: ReadonlySet<string> = flipOptions.elementsOnly
            ? emptyCanvasSelectionFiles
            : selection.notes;
        if (elementEdits.length === 0 && noteIds.size === 0) {
          selection.artboards.size > 0 &&
            deps.feedback.showToast.current(flipNeedsObjectsMessage());
          return false;
        }
        if (elementEdits.length === 0) return deps.history.flipSelectedAnnotations.current(noteIds, axis);
        deps.session.pendingCommands.current++;
        deps.session.flipInProgress.current = true;
        let isPending: boolean = true,
          finishPending = (): void => {
            isPending &&
              ((isPending = false),
              (deps.session.flipInProgress.current = false),
              deps.session.pendingCommands.current--);
          },
                timeoutId: number = window.setTimeout(
            finishPending,
            artboardRevealSettleTimeoutMs,
          );
        (async (): Promise<void> => {
          let flipReads = await Promise.all(
              elementEdits.map(
                ([file, entry]) =>
                  (
                    deps.artboards.entries.current.get(file)?.flipRead(entry.tids) ??
                    Promise.resolve(null)
                  ).catch((): null => null),
              ),
            ),
            latestSelection: CanvasSelection = deps.selection.current.current;
          if (
            !deps.session.editing.current ||
            deps.session.runFlip() !== undefined ||
            elementEdits.some(
              ([file, entry]) =>
                latestSelection.elements.get(file)?.tids.join() !==
                entry.tids.join(),
            ) ||
            [...noteIds].some(
              (note) => !latestSelection.notes.has(note),
            )
          )
            return;
          if (
            !isPending ||
            flipReads.some((read) => read === null)
          )
            return void deps.feedback.showToast.current(
              CouldnTFlipRightNowTryAgainMessage(),
            );
          let historyToken: string | undefined =
              noteIds.size > 0
                ? randomSessionToken()
                : undefined,
            notesPending: Promise<unknown> | null =
              historyToken !== undefined ? deps.session.waitForBoundOperation(historyToken) : null,
            noteFlip =
              noteIds.size > 0
                ? deps.history.flipAnnotationsWithHistory.current(noteIds, axis, historyToken)
                : null,
            historyGroup = deps.history.inlineHistory.current?.group(
              elementEdits.map(([file]) => file),
              {
                bound: historyToken,
              },
            );
          noteFlip?.flipped && notesPending && (await notesPending);
          let flipResults: (CanvasFlipResult | null)[] = await Promise.all(
              elementEdits.map(
                ([file], index): Promise<CanvasFlipResult | null> =>
                  (
                    // 运行时保证：flipRead 已按同一元素列表生成，索引对应同一画板。
                    deps.artboards.entries.current
                      .get(file)
                      ?.flipSelection(flipReads[index]!, axis) ??
                    Promise.resolve(null)
                  )
                    .catch((): null => null)
                    .finally((): void => historyGroup?.settled(file)),
              ),
            ).finally((): void => historyGroup?.end()),
            didFlipElements: boolean = flipResults.some(
              (result) => (result?.flipped ?? 0) > 0,
            ),
            didFlip: boolean = didFlipElements || noteFlip?.flipped === true,
            hasFailure: boolean = flipResults.some(
              (result) =>
                result === null ||
                (result.flipped === 0 &&
                  (result.refused === undefined ||
                    result.refused ===
                      CouldnTFlipRightNowTryAgainMessage())),
            ),
            refusals: string[] = [
              ...flipResults.map((result) => result?.refused),
              noteFlip?.refused,
            ].filter((refusal): refusal is string => refusal !== undefined),
            mainRefusal: string | undefined =
              refusals.find(
                (refusal) =>
                  refusal !== FlippingThisWayWouldnTChangeItMessage(),
              ) ?? (didFlip ? undefined : refusals[0]),
            message: string | undefined = hasFailure
              ? didFlip
                ? PartOfTheSelectionCouldnTBeMessage()
                : CouldnTFlipRightNowTryAgainMessage()
              : mainRefusal !== undefined
                ? partialFlipMessage(
                    mainRefusal,
                    didFlip,
                    GeometryFlipAnnotationsWytKytYtConfig(),
                  )
                : undefined;
          didFlipElements &&
            deps.selection.apply(deps.selection.current.current, {
              repush: new Set(
                elementEdits.map(([file]) => file),
              ),
            });
          !(!hasFailure && flipOptions.then?.(message, didFlip) === true) &&
            (message !== undefined && deps.feedback.showToast.current(message),
            didFlip &&
              announce(
                flipDirectionAnnouncement(axis),
              ));
        })().finally((): void => {
                window.clearTimeout(timeoutId);
          finishPending();
        });
        return true;
      }

/** 从大纲或外部请求选中某画板内的元素时运行：先聚焦画板，再推送元素选择，并报告已落定、被替代或放弃。 */
interface SelectElementContext {
  readonly selection: {
    readonly abandonGesture: () => number;
    readonly epoch: Ref<number>;
    readonly current: Ref<CanvasSelection>;
    readonly setSelection: (selection: CanvasSelection) => void;
    readonly gestureActive: Ref<boolean>;
    readonly ignoreFrameClear: Ref<string | null>;
    readonly clearFramePick: () => void;
  };
  readonly artboards: {
    readonly focusedFile: Ref<string | null>;
    readonly setActiveFile: (file: string | null | undefined) => void;
    readonly entries: Ref<Map<string, CanvasArtboardEntry>>;
    readonly componentName: (file: string) => string;
    readonly focus: (file: string | null | undefined) => Promise<unknown>;
  };
  readonly document: {
    readonly manifest: Ref<{ artboards: Artboard[] }>;
  };
}

export function selectElementInArtboard(deps: SelectElementContext, file: string,
        tid: number,
        onPushed?: () => void,
        gestureToken?: string,
        onSettled?: (outcome: "superseded" | "landed" | "gave-up") => void): () => void {
        let documentId: string = deps.artboards.componentName(file),
          selectionEpoch: number =
            gestureToken != null
              ? ++deps.selection.epoch.current
              : deps.selection.abandonGesture(),
          release = (): void => {
            deps.selection.epoch.current === selectionEpoch &&
              deps.selection.epoch.current++;
          };
        deps.artboards.setActiveFile(
          deps.document.manifest.current.artboards.some(
            (artboard: Artboard) =>
              artboard.file === file && artboard.frameless,
          )
            ? file
            : null,
        );
        deps.selection.clearFramePick();
        deps.selection.gestureActive.current = true;
        deps.selection.setSelection(emptyCanvasSelection);
        deps.artboards.focus(file).then((): void => {
          let pushCount: number = 0,
            pollCount: number = 0,
            lastPushAt: number = 0,
            poll = (): void => {
              if (deps.selection.epoch.current !== selectionEpoch)
                return onSettled?.("superseded");
              if (
                deps.selection.current.current.elements
                  .get(file)
                  ?.tids.includes(tid)
              )
                return onSettled?.("landed");
              if (pushCount >= 25 || pollCount++ >= 400) return onSettled?.("gave-up");
              let entry: CanvasArtboardEntry | undefined = deps.artboards.entries.current.get(file);
              if (onPushed && Date.now() - lastPushAt < 300) {
                            window.setTimeout(poll, 60);
                return;
              }
              deps.artboards.focusedFile.current === file &&
                entry?.isReady() &&
                (gestureToken == null && (deps.selection.ignoreFrameClear.current = file),
                !entry.setShownSelection(null, null, gestureToken) &&
                  gestureToken == null &&
                  (deps.selection.ignoreFrameClear.current = null),
                entry.setShownSelection([tid], documentId, gestureToken) &&
                  (pushCount++, (lastPushAt = Date.now()), onPushed?.()));
                    window.setTimeout(poll, 60);
            };
                window.setTimeout(poll, 60);
        });
        return release;
      }

/** 画板列表或选择变化时计算（useMemo）：生成大纲面板的画板行、选中状态、封面、右键操作与重命名回调。 */
type LayerTrees = Record<string, OutlineEntry[] | null | undefined>;

interface OutlineRowsContext {
  readonly selection: {
    readonly abandonGesture: () => number;
    readonly setSelection: (selection: CanvasSelection) => void;
    readonly files: ReadonlySet<string>;
    readonly notes: ReadonlySet<string>;
    readonly tidsByFile: Record<string, number[]>;
    readonly setBoards: (selection: BoardSelection, mode: "replace" | "toggle") => void;
    readonly selectFrameBoard: (file: string, additive: boolean) => void;
    readonly selectElement: (file: string, tid?: number) => unknown;
    readonly clearFramePick: () => void;
  };
  readonly artboards: {
    readonly editing: Ref<boolean>;
    readonly focus: (file: string) => unknown;
    readonly rename: (file: string, newName: string) => unknown;
    readonly showUnreadable: (file: string) => void;
    readonly reveal: (file: string) => unknown;
    readonly cover: string | null | undefined;
    readonly pageContents: { artboards: Artboard[] };
  };
  readonly layers: {
    readonly openFiles: ReadonlySet<string>;
    readonly setOpenFiles: (update: Set<string> | ((previous: Set<string>) => Set<string>)) => void;
    readonly expanded: Record<string, Set<number> | undefined>;
    readonly setExpanded: (update: Record<string, Set<number> | undefined> | ((previous: Record<string, Set<number> | undefined>) => Record<string, Set<number> | undefined>)) => void;
    readonly trees: LayerTrees;
    readonly treesRef: Ref<LayerTrees>;
    readonly sidebarScroll: Ref<number>;
    readonly keyboardCursor: { key: string | null; refocusAt: number };
    readonly rowFocus: { path: string; row: string };
  };
  readonly rename: {
    readonly request: string | null;
    readonly setRequest: (request: string | null) => void;
  };
  readonly menus: {
    readonly artboard: (file: string) => OutlineMenuSourceItem[];
    readonly annotation: (id: string) => OutlineMenuSourceItem[];
    readonly annotationRows: readonly OutlineObjectRow[];
  };
}

export function buildOutlineArtboardRows(deps: OutlineRowsContext) {
  return {
        rows: deps.artboards.pageContents.artboards.map(
          (artboard: Artboard) => ({
            file: artboard.file,
            label: artboard.title ?? artboard.file.replace(/\.dc\.html$/, ""),
          }),
        ),
        selected: deps.selection.files,
        cover: deps.artboards.cover,
        contextActions: deps.menus.artboard,
        renaming: deps.rename.request,
        onRename: (file?: string, newName?: string | null) => {
          deps.rename.setRequest(null);
          // 运行时保证：重命名请求总带文件名。
          newName != null && deps.artboards.editing.current && deps.artboards.rename(file!, newName);
        },
        selectedIn: deps.selection.tidsByFile,
        open: deps.layers.openFiles,
        trees: deps.layers.trees,
        expanded: deps.layers.expanded,
        scroll: deps.layers.sidebarScroll,
        cursor: deps.layers.keyboardCursor,
        revealed: deps.layers.rowFocus,
        objects: deps.menus.annotationRows,
        selectedObjects: deps.selection.notes,
        onSelectObject: (noteId?: string, isToggle?: boolean) => {
          deps.artboards.editing.current &&
            deps.selection.setBoards(
              boardSelectionItems({
                // 运行时保证：对象行回调总带说明 id。
                note: noteId!,
              }),
              isToggle ? "toggle" : "replace",
            );
        },
        objectContextActions: deps.menus.annotation,
        onToggleOpen: (file?: string, isOpen?: boolean) =>
          deps.layers.setOpenFiles((openSet: Set<string>): Set<string> => {
            // 运行时保证：树行回调总带文件名。
            if (openSet.has(file!) === isOpen) return openSet;
            let nextOpen: Set<string> = new Set(openSet);
            isOpen ? nextOpen.add(file!) : nextOpen.delete(file!);
            return nextOpen;
          }),
        onExpandedChange: (file?: string, isExpanded?: Set<number>) =>
          deps.layers.setExpanded(
            (expandedMap: Record<string, Set<number> | undefined>): Record<string, Set<number> | undefined> => ({
              ...expandedMap,
              // 运行时保证：画板行回调总带文件名。
              [file!]: isExpanded,
            }),
          ),
        onSelectIn: (file?: string, extend?: number) => {
          // 运行时保证：画板行回调总带文件名。
          deps.artboards.reveal(file!);
          deps.selection.selectElement(file!, extend);
        },
        onFocus: (file: string) => {
          deps.selection.abandonGesture();
          deps.layers.setOpenFiles(
            (openSet: Set<string>): Set<string> =>
              openSet.has(file) ? openSet : new Set([...openSet, file]),
          );
          deps.selection.clearFramePick();
          deps.selection.setSelection(selectionFromArtboards(new Set([file])));
          deps.artboards.focus(file);
          deps.artboards.reveal(file);
          deps.layers.treesRef.current[file] === null && deps.artboards.showUnreadable(file);
        },
        onToggleSelected: (file: string) => deps.selection.selectFrameBoard(file, true),
      };
}

/**
 * 选区状态的唯一持有者：当前选区、手势、锚点、焦点与代际计数。
 * selectionRef 在布局阶段同步，供事件回调读取最新选区。
 */
export function useCanvasSelectionState() {
  const [selection, setSelection]: [SelectionView, SelectionSetter] = React.useState(emptyCanvasSelection);
  const selectionRef: SelectionStateRef = React.useRef(emptyCanvasSelection);
  const selectionCountsRef: Ref<Map<string, number>> = React.useRef(new Map());
  const selectionGestureActiveRef: Ref<boolean> = React.useRef(false);
  const selectionGestureRef: Ref<SelectionGesture | null> = React.useRef(null);
  const frameSelectionRef: Ref<string | null> = React.useRef(null);
  const selectionEpochRef: Ref<number> = React.useRef(0);
  const selectionAnchorRef: Ref<SelectionAnchor | null | undefined> = React.useRef(null);
  const selectionFocusRef: Ref<string | null> = React.useRef(null);
  const selectionGestureEpochRef: Ref<number> = React.useRef(0);
  // 放弃进行中的选区手势：清锚点与焦点，并让旧手势的异步回调失效。
  const abandonSelectionGesture = React.useCallback(() => {
    selectionGestureRef.current?.abandon();
    selectionAnchorRef.current = null;
    selectionFocusRef.current = null;
    selectionGestureEpochRef.current++;
    return ++selectionEpochRef.current;
  }, []);
  const isSelectionEpochCurrent = React.useCallback(
    (epoch?: number) => selectionEpochRef.current === epoch,
    [],
  );
  React.useLayoutEffect(() => {
    selectionRef.current = selection;
  }, [selection]);
  return {
    selection,
    setSelection,
    selectionRef,
    selectionCountsRef,
    selectionGestureActiveRef,
    selectionGestureRef,
    frameSelectionRef,
    selectionEpochRef,
    selectionAnchorRef,
    selectionFocusRef,
    selectionGestureEpochRef,
    abandonSelectionGesture,
    isSelectionEpochCurrent,
  };
}
