/** Restored application module; prepare first, initialize in original order. */
import type { CanvasSelection } from "../editor/selection/canvas-selection";
import type { ModuleNamespace } from "../module-helpers";
import type { OutlineEntry } from "../contracts/editor-model";
import type {
  ActiveOutlineStep,
  CanvasKeyboardHost,
  CanvasKeyboardNavigation,
  OutlineDirection,
  OutlineStep,
  OutlineTrees,
  PendingOutlineStep,
} from "../contracts/keyboard-navigation";
import type { OutlineLocation, OutlineNode } from "../editor/accessibility/announcements";
import { load_react } from "../dependencies";
import { editingTextHintMessage as textEditStartedAnnouncement, adjacentOutlineNode, artboardLoadFailureAnnouncement, artboardLoadingAnnouncement, deepestSingleOutlineNode, emptyArtboardSelectionAnnouncement, exitOutlineAnnouncement, findOutlineLocation, firstNestedOutlineNode, NoLayersInsideThisOneMessage, NothingSelectedMessage, outlineLayerAnnouncement, outlineLayerNavigationAnnouncement, outlineNodeDescription, selectingAnnouncement, selectionAnnouncement } from "../editor/accessibility/announcements";
import { announce } from "../editor/accessibility/announcer";
import { canvasElementSelectionCount, selectionFromArtboards } from "../editor/selection/canvas-selection";
import { toModuleNamespace } from "../module-helpers";

/** 图层键盘光标：所在画板与图层。 */
interface OutlineCursorPoint {
  file: string;
  tid: number;
}

var react_ta: ModuleNamespace<typeof import("react")>;
var canvasFocusAnnouncementDelayMs: number;
var canvasFocusAnnouncementRepeatCount: number;
var keyboardNavigationMode: string;
var canvasKeyboardRepeatIntervalMs: number;
function useCanvasKeyboardNavigation(
  host: CanvasKeyboardHost,
  outlineTrees: OutlineTrees,
): CanvasKeyboardNavigation {
  let hostRef = (0, react_ta.useRef)(host);
  hostRef.current = host;
  let outlineTreesRef = (0, react_ta.useRef)(outlineTrees);
  outlineTreesRef.current = outlineTrees;
  let [insideFile, setInsideFile] = (0, react_ta.useState)<string | null>(null),
    insideFileRef = (0, react_ta.useRef)<string | null>(null),
    setInsideFileNow = (file: string | null): void => {
      insideFileRef.current = file;
      setInsideFile(file);
    },
    cursorRef = (0, react_ta.useRef)<OutlineCursorPoint | null>(null),
    cursorTreeRef = (0, react_ta.useRef)<OutlineTrees[string]>(undefined),
    tokenCounterRef = (0, react_ta.useRef)(0),
    activeStepRef = (0, react_ta.useRef)<ActiveOutlineStep | null>(null),
    queuedStepRef = (0, react_ta.useRef)<OutlineStep | null>(null),
    pendingSelectRef = (0, react_ta.useRef)<PendingOutlineStep | null>(null),
    selectSerialRef = (0, react_ta.useRef)(0),
    holdTimeRef = (0, react_ta.useRef)<number | null>(null),
    holdTimerRef = (0, react_ta.useRef)<ReturnType<typeof setTimeout> | null>(null),
    expectedSelectionRef = (0, react_ta.useRef)<OutlineCursorPoint | null>(null),
    pendingEnterFileRef = (0, react_ta.useRef)<string | null>(null),
    textEditFileRef = (0, react_ta.useRef)<string | null>(null),
    findCursorTid = (file: string, tree: OutlineEntry[]): number | null => {
      let current: OutlineCursorPoint | null = cursorRef.current;
      if (
        current != null &&
        current.file === file &&
        findOutlineLocation(tree, current.tid)
      )
        return current.tid;
      let selectedTids: number[] | undefined =
        hostRef.current.megaSelRef.current.elements.get(file)?.tids;
      if (!selectedTids || selectedTids.length === 0) return null;
      let selectedTidSet = new Set(selectedTids),
        findSelectedTid = (nodes: OutlineEntry[]): number | null => {
          for (let node of nodes) {
            if (selectedTidSet.has(node.tid)) return node.tid;
            let foundTid = findSelectedTid(node.children);
            if (foundTid != null) return foundTid;
          }
          return null;
        };
      return findSelectedTid(tree);
    },
    recordActiveStep = (step: OutlineStep, shouldRepeat?: boolean): void => {
      let current: ActiveOutlineStep | null = activeStepRef.current;
      current?.token !== step.token &&
        ((!shouldRepeat && pendingSelectRef.current?.token !== step.token) ||
          (current?.timer && clearTimeout(current.timer),
          (activeStepRef.current = {
            ...step,
            timer: shouldRepeat
              ? scheduleSelectStep(step, canvasFocusAnnouncementRepeatCount)
              : null,
          })));
    },
    scheduleSelectStep = (step: OutlineStep, retriesLeft: number): ReturnType<typeof setTimeout> => {
      let timer: ReturnType<typeof setTimeout> = setTimeout((): void => {
        let current: ActiveOutlineStep | null = activeStepRef.current;
        if (current?.timer !== timer) return;
        current.timer = null;
        let hostSnapshot = hostRef.current;
        if (
          !(
            insideFileRef.current !== step.file ||
            cursorRef.current?.file !== step.file ||
            hostSnapshot.focusedFileRef.current !== step.file
          )
        ) {
          if (queuedStepRef.current) {
            replayQueuedStep();
            return;
          }
          retriesLeft <= 0 ||
            (hostSnapshot.selectLayerNow(
              step.file,
              step.tid,
              step.token,
              false,
            )
              ? (current.timer = scheduleSelectStep(step, retriesLeft - 1))
              : hostSnapshot.handlesRef.current.get(step.file)?.isReady() ===
                  false && selectWhenReady(step));
        }
      }, hostRef.current.echoWaitMs ?? canvasFocusAnnouncementDelayMs);
      return timer;
    },
    selectWhenReady = (step: OutlineStep): void => {
      pendingSelectRef.current?.cancel();
      let serial = ++selectSerialRef.current,
        handleSettled = (outcome?: "superseded" | "landed" | "gave-up"): void => {
          if (
            pendingSelectRef.current?.serial !== serial ||
            ((pendingSelectRef.current = null),
            outcome !== "gave-up" || insideFileRef.current !== step.file)
          )
            return;
          if (activeStepRef.current?.token === step.token) {
            let queuedStep: OutlineStep | null = queuedStepRef.current;
            queuedStep && (cancelAllSteps(), runStep(queuedStep, false));
            return;
          }
          let current: OutlineCursorPoint | null = cursorRef.current;
          !current ||
            current.file !== step.file ||
            current.tid !== step.tid ||
            (announce(
              artboardLoadFailureAnnouncement(
                hostRef.current.titleOf(step.file),
              ),
            ),
            (cursorRef.current = null));
        },
        cancelSelect: () => void = hostRef.current.selectElementIn(
          step.file,
          step.tid,
          (): void => recordActiveStep(step, false),
          step.token,
          handleSettled,
        );
      pendingSelectRef.current = {
        ...step,
        cancel: cancelSelect,
        serial: serial,
      };
    },
    isStepPending = (): boolean => {
      let current: ActiveOutlineStep | null = activeStepRef.current;
      return (
        current != null &&
        (current.timer != null || pendingSelectRef.current?.token === current.token)
      );
    },
    runStep = (step: OutlineStep, selectOption: boolean): void => {
      hostRef.current.selectLayerNow(
        step.file,
        step.tid,
        step.token,
        selectOption,
      )
        ? recordActiveStep(step, true)
        : selectWhenReady(step);
    },
    cancelAllSteps = (): void => {
      let current: ActiveOutlineStep | null = activeStepRef.current;
      current?.timer && clearTimeout(current.timer);
      activeStepRef.current = null;
      queuedStepRef.current = null;
      pendingSelectRef.current?.cancel();
      pendingSelectRef.current = null;
    },
    replayQueuedStep = (): void => {
      let current: OutlineStep | null = queuedStepRef.current;
      cancelAllSteps();
      current && runStep(current, false);
    },
    cancelPendingSteps = (): void => cancelAllSteps(),
    settleArtboardSelection = (file: string): void => {
      let current = hostRef.current,
        pendingStep: OutlineStep | null = activeStepRef.current ?? pendingSelectRef.current;
      pendingStep &&
        pendingStep.file === file &&
        (current.megaSelRef.current.elements.has(file) ||
          current.clearFrameSelection(file, pendingStep.token));
      cancelPendingSteps();
      current.selectArtboard(file);
    },
    selectWholeArtboard = (file: string): void => {
      let current = hostRef.current;
      pendingEnterFileRef.current = null;
      cursorRef.current?.file === file && (cursorRef.current = null);
      setInsideFileNow(null);
      settleArtboardSelection(file);
      current.focusArtboard(file);
      announce(
        selectionAnnouncement(
          selectionFromArtboards(new Set([file])),
          outlineTreesRef.current,
          current.titleOf,
        ),
      );
      current.sayUnreadable?.(file);
    };
  (0, react_ta.useEffect)(
    (): (() => void) => (): void => {
      cancelPendingSteps();
      holdTimerRef.current && clearTimeout(holdTimerRef.current);
    },
    [],
  );
  let moveToNode = (
    file: string,
    tid: number,
    announcement: string,
  ): void => {
      cursorRef.current = {
        file: file,
        tid: tid,
      };
      cursorTreeRef.current = outlineTreesRef.current[file];
      announce(announcement);
      let step: OutlineStep = {
          file: file,
          tid: tid,
          token: keyboardNavigationMode + String(++tokenCounterRef.current),
          at: Date.now(),
          tree: outlineTreesRef.current[file],
        },
        current: ActiveOutlineStep | null = activeStepRef.current;
      current && current.file === file && isStepPending()
        ? (queuedStepRef.current = step)
        : (cancelPendingSteps(), runStep(step, true));
    },
    enterOutline = (0, react_ta.useCallback)(
      (file: string): void => {
        let current = hostRef.current,
          tree: OutlineTrees[string] = outlineTreesRef.current[file],
          handle = current.handlesRef.current.get(file),
          title = current.titleOf(file);
        current.bringArtboardIntoView(file);
        textEditFileRef.current = null;
        (activeStepRef.current ?? pendingSelectRef.current) != null &&
          // 运行时保证：上一行的 != null 保证 coalesce 结果存在，此处再取同一表达式。
          (activeStepRef.current ?? pendingSelectRef.current)!.file !== file &&
          cancelPendingSteps();
        cursorRef.current?.file !== file && (cursorRef.current = null);
        if (handle?.isBlocked()) {
          pendingEnterFileRef.current = null;
          setInsideFileNow(null);
          settleArtboardSelection(file);
          current.focusArtboard(file);
          announce(
            artboardLoadFailureAnnouncement(title),
          );
          return;
        }
        if (tree === undefined || handle == null) {
          setInsideFileNow(file);
          pendingEnterFileRef.current = file;
          current.clearSelectionQuietly();
          current.focusArtboard(file);
          announce(
            artboardLoadingAnnouncement(title),
          );
          return;
        }
        pendingEnterFileRef.current = null;
        if (tree === null) return selectWholeArtboard(file);
        if (tree.length === 0) {
          setInsideFileNow(null);
          settleArtboardSelection(file);
          current.focusArtboard(file);
          announce(
            emptyArtboardSelectionAnnouncement(title),
          );
          return;
        }
        setInsideFileNow(file);
        canvasElementSelectionCount(
          current.megaSelRef.current,
        ) && current.clearSelectionQuietly();
        let cursorTid: number | null =
            current.focusedFileRef.current === file
              ? findCursorTid(file, tree)
              : null,
          targetNode: OutlineNode | null =
            cursorTid != null
              ? findOutlineLocation(tree, cursorTid).node
              : deepestSingleOutlineNode(tree);
        moveToNode(
          file,
          // 运行时保证：上面已对 length === 0 返回，非空树必有最深层节点。
          targetNode!.tid,
          outlineLayerNavigationAnnouncement(
            findOutlineLocation(tree, targetNode!.tid),
          ),
        );
      },
      [],
    );
  (0, react_ta.useEffect)((): void => {
    let current: string | null = pendingEnterFileRef.current;
    if (current == null || insideFileRef.current !== current) return;
    let tree: OutlineTrees[string] = outlineTrees[current],
      hostNow = hostRef.current,
      handle = hostNow.handlesRef.current.get(current);
    if (handle?.isBlocked()) {
      pendingEnterFileRef.current = null;
      setInsideFileNow(null);
      settleArtboardSelection(current);
      announce(
        artboardLoadFailureAnnouncement(
          hostNow.titleOf(current),
        ),
      );
      return;
    }
    if (tree === undefined || handle == null) return;
    pendingEnterFileRef.current = null;
    if (tree === null) return selectWholeArtboard(current);
    if (tree.length === 0) {
      setInsideFileNow(null);
      settleArtboardSelection(current);
      announce(
        emptyArtboardSelectionAnnouncement(
          hostNow.titleOf(current),
        ),
      );
      return;
    }
    let targetNode: OutlineNode | null = deepestSingleOutlineNode(tree);
    moveToNode(
      current,
      // 运行时保证：上面已对 length === 0 返回，非空树必有最深层节点。
      targetNode!.tid,
      outlineLayerNavigationAnnouncement(
        findOutlineLocation(tree, targetNode!.tid),
      ),
    );
  }, [outlineTrees, insideFile]);
  let stepOutline = (0, react_ta.useCallback)(
      (file: string, direction: OutlineDirection): void => {
        if (insideFileRef.current !== file) return;
        let tree: OutlineTrees[string] = outlineTreesRef.current[file];
        if (tree === undefined) {
          announce(
            artboardLoadingAnnouncement(
              hostRef.current.titleOf(file),
            ),
          );
          return;
        }
        if (tree === null) return selectWholeArtboard(file);
        let nextNode: OutlineNode | null = adjacentOutlineNode(
          tree,
          findCursorTid(file, tree),
          direction,
        );
        if (!nextNode) {
          let current = hostRef.current;
          pendingEnterFileRef.current = null;
          cursorRef.current = null;
          setInsideFileNow(null);
          settleArtboardSelection(file);
          announce(
            emptyArtboardSelectionAnnouncement(
              current.titleOf(file),
            ),
          );
          return;
        }
        moveToNode(
          file,
          nextNode.tid,
          outlineLayerAnnouncement(
            findOutlineLocation(tree, nextNode.tid),
          ),
        );
      },
      [],
    ),
    descendOutline = (0, react_ta.useCallback)(
      (file: string): void => {
        if (insideFileRef.current !== file) return;
        let current = hostRef.current,
          tree: OutlineTrees[string] = outlineTreesRef.current[file];
        if (tree === undefined) {
          announce(
            artboardLoadingAnnouncement(current.titleOf(file)),
          );
          return;
        }
        if (tree === null) return selectWholeArtboard(file);
        let cursorTid: number | null = findCursorTid(file, tree);
        if (cursorTid == null) {
          stepOutline(file, "first");
          return;
        }
        let location: OutlineLocation = findOutlineLocation(
            tree,
            cursorTid,
          ),
          entry = current.handlesRef.current.get(file);
        if (
          current.canEditRef.current &&
          entry &&
          current.focusedFileRef.current === file &&
          entry.describeTids([cursorTid])[0]?.editable === true
        ) {
          if (!entry.isReady()) {
            announce(
              artboardLoadingAnnouncement(
                current.titleOf(file),
              ),
            );
            return;
          }
          textEditFileRef.current = file;
          entry.startTextEdit(current.rootNameOf(file), cursorTid, "end");
          announce(textEditStartedAnnouncement());
          return;
        }
        let childNode: OutlineNode | null = firstNestedOutlineNode(
          location.node,
        );
        if (!childNode) {
          announce(NoLayersInsideThisOneMessage());
          return;
        }
        moveToNode(
          file,
          childNode.tid,
          outlineLayerAnnouncement(
            findOutlineLocation(tree, childNode.tid),
          ),
        );
      },
      [stepOutline],
    ),
    leaveOutline = (0, react_ta.useCallback)(
      (file: string): void => {
        let current = hostRef.current;
        pendingEnterFileRef.current = null;
        textEditFileRef.current = null;
        cursorRef.current = null;
        expectedSelectionRef.current = null;
        setInsideFileNow(null);
        settleArtboardSelection(file);
        announce(
          exitOutlineAnnouncement(current.titleOf(file)),
        );
      },
      [],
    ),
    ascendOutline = (0, react_ta.useCallback)(
      (file: string): void => {
        if (insideFileRef.current !== file) return;
        let tree: OutlineTrees[string] = outlineTreesRef.current[file];
        if (tree === undefined) {
          announce(
            artboardLoadingAnnouncement(
              hostRef.current.titleOf(file),
            ),
          );
          return;
        }
        if (tree === null) return selectWholeArtboard(file);
        let cursorTid: number | null = findCursorTid(file, tree);
        if (cursorTid == null) {
          stepOutline(file, "first");
          return;
        }
        let location: OutlineLocation = findOutlineLocation(
          tree,
          cursorTid,
        );
        if (!location.parent) {
          leaveOutline(file);
          return;
        }
        moveToNode(
          file,
          location.parent.tid,
          outlineLayerAnnouncement(
            findOutlineLocation(tree, location.parent.tid),
          ),
        );
      },
      [stepOutline, leaveOutline],
    ),
    abandonOutline = (0, react_ta.useCallback)((): void => {
      if (insideFileRef.current == null && pendingEnterFileRef.current == null) return;
      pendingEnterFileRef.current = null;
      textEditFileRef.current = null;
      cursorRef.current = null;
      let current = hostRef.current,
        pendingStep: OutlineStep | null = activeStepRef.current ?? pendingSelectRef.current;
      pendingStep &&
        current.focusedFileRef.current === pendingStep.file &&
        (current.megaSelRef.current.elements.has(pendingStep.file) &&
          current.forgetHostSelection(pendingStep.file),
        current.clearFrameSelection(pendingStep.file, pendingStep.token));
      expectedSelectionRef.current = null;
      cancelPendingSteps();
      setInsideFileNow(null);
    }, []),
    handleTextEditEnded = (0, react_ta.useCallback)(
      (file: string): void => {
        let wasTextEdit: boolean = textEditFileRef.current === file;
        textEditFileRef.current = null;
        if (
          !wasTextEdit ||
          insideFileRef.current !== file ||
          !document.hasFocus()
        )
          return;
        let activeElement: Element | null = document.activeElement;
        (activeElement != null &&
          activeElement !== document.body &&
          activeElement.tagName !== "IFRAME") ||
          hostRef.current.stopOf(file)?.focus({
            preventScroll: true,
          });
      },
      [],
    ),
    getTextEditFile = (0, react_ta.useCallback)(
      (): string | null => textEditFileRef.current,
      [],
    ),
    handleFrameRebooted = (0, react_ta.useCallback)(
      (file: string): string | false => {
        expectedSelectionRef.current?.file === file && (expectedSelectionRef.current = null);
        let trackedStep: OutlineStep | null = activeStepRef.current ?? pendingSelectRef.current,
          restartableStep: OutlineStep | null =
            queuedStepRef.current?.file === file
              ? queuedStepRef.current
              : trackedStep?.file === file
                ? trackedStep
                : null,
          cursor: OutlineCursorPoint | null =
            cursorRef.current?.file === file && insideFileRef.current === file
              ? cursorRef.current
              : null,
          current: CanvasSelection = hostRef.current.megaSelRef.current,
          entry = current.elements.get(file),
          derivedStep: OutlineStep | null =
            !restartableStep &&
            cursor &&
            entry &&
            entry.tids.length === 1 &&
            entry.tids[0] === cursor.tid &&
            entry.part === undefined
              ? {
                  file: file,
                  tid: cursor.tid,
                  token: keyboardNavigationMode + String(++tokenCounterRef.current),
                  at: Date.now(),
                  tree: cursorTreeRef.current,
                }
              : null,
          stepToReplay: OutlineStep | null = restartableStep ?? derivedStep,
          currentTree: OutlineTrees[string] = outlineTreesRef.current[file];
        return stepToReplay && currentTree != null && stepToReplay.tree === currentTree
          ? (cancelAllSteps(), runStep(stepToReplay, false), "redriven")
          : (trackedStep?.file === file && cancelPendingSteps(),
            cursorRef.current?.file === file && (cursorRef.current = null),
            !stepToReplay || insideFileRef.current !== file
              ? false
              : ([...current.elements.keys()].some(
                  (otherFile: string): boolean => otherFile !== file,
                ) || announce(NothingSelectedMessage()),
                "lost"));
      },
      [],
    ),
    noteSelection = (0, react_ta.useCallback)(
      (file: string, tids: number[] | null, selectionToken?: string): boolean => {
        let isEmpty: boolean = tids == null || tids.length === 0,
          current: ActiveOutlineStep | null = activeStepRef.current;
        if (selectionToken != null && selectionToken.startsWith(keyboardNavigationMode)) {
          if (isEmpty) return false;
          // 运行时保证：上面 isEmpty 为假时 tids 一定不是空值。
          if (current && current.token === selectionToken && current.file === file && tids!.length === 1 && tids![0] === current.tid) {
            expectedSelectionRef.current = {
              file: file,
              tid: current.tid,
            };
            queuedStepRef.current == null &&
              ((cursorRef.current = {
                file: file,
                tid: current.tid,
              }),
              (cursorTreeRef.current = current.tree));
            replayQueuedStep();
            return true;
          }
          if (
            !(
              insideFileRef.current === file &&
              current == null &&
              pendingSelectRef.current == null
            )
          )
            return false;
        }
        let isSameFile: boolean =
          current?.file === file || pendingSelectRef.current?.file === file;
        if (isEmpty && isSameFile) return false;
        expectedSelectionRef.current = null;
        !isEmpty && isSameFile && cancelPendingSteps();
        if (insideFileRef.current !== file) return true;
        if (isEmpty) {
          cursorRef.current = null;
          return true;
        }
        let cursor: OutlineCursorPoint | null = cursorRef.current;
        // 运行时保证：上面 isEmpty 为假时 tids 一定不是空值。
        return cursor != null &&
          cursor.file === file &&
          tids!.length === 1 &&
          tids![0] === cursor.tid
          ? ((expectedSelectionRef.current = {
              file: file,
              tid: cursor.tid,
            }),
            true)
          // 运行时保证：同上，isEmpty 为假的路径里 tids 非空。
          : ((cursor == null ||
              cursor.file !== file ||
              !tids!.includes(cursor.tid)) &&
              ((cursorRef.current = {
                file: file,
                tid: tids![0],
              }),
              (cursorTreeRef.current = outlineTreesRef.current[file])),
            true);
      },
      [],
    ),
    consumeSaidSelection = (0, react_ta.useCallback)(
      (selection: CanvasSelection): boolean => {
        let current: OutlineCursorPoint | null = expectedSelectionRef.current;
        expectedSelectionRef.current = null;
        if (
          !current ||
          selection.elements.size !== 1 ||
          selection.artboards.size + selection.notes.size > 0
        )
          return false;
        let entry = selection.elements.get(current.file);
        return (
          entry != null &&
          entry.tids.length === 1 &&
          entry.tids[0] === current.tid &&
          entry.part === undefined
        );
      },
      [],
    ),
    isSettling = (0, react_ta.useCallback)(
      (file: string): boolean =>
        activeStepRef.current?.file === file ||
        queuedStepRef.current?.file === file ||
        pendingSelectRef.current?.file === file,
      [],
    ),
    holdKey = (0, react_ta.useCallback)(
      (file: string): boolean => {
        if (!isSettling(file)) return false;
        let startedAt: number =
          (queuedStepRef.current ?? activeStepRef.current ?? pendingSelectRef.current)?.at ??
          Date.now();
        if (holdTimeRef.current === startedAt) return true;
        holdTimeRef.current = startedAt;
        let announceHeldNode: () => void = (): void => {
            holdTimerRef.current = null;
            let current: OutlineCursorPoint | null = cursorRef.current;
            if (
              holdTimeRef.current !== startedAt ||
              !isSettling(file) ||
              !current ||
              current.file !== file
            )
              return;
            let tree: OutlineTrees[string] = outlineTreesRef.current[file],
              location: OutlineLocation | null = tree
                ? findOutlineLocation(tree, current.tid)
                : null;
            location &&
              announce(
                selectingAnnouncement(
                  outlineNodeDescription(location.node),
                ),
              );
          },
          elapsedMs: number = Date.now() - startedAt;
        elapsedMs >= canvasKeyboardRepeatIntervalMs
          ? announceHeldNode()
          : (holdTimerRef.current && clearTimeout(holdTimerRef.current),
            (holdTimerRef.current = setTimeout(
              announceHeldNode,
              canvasKeyboardRepeatIntervalMs - elapsedMs,
            )));
        return true;
      },
      [isSettling],
    );
  return (0, react_ta.useMemo)(
    (): CanvasKeyboardNavigation => ({
      inside: insideFile,
      insideRef: insideFileRef,
      enter: enterOutline,
      step: stepOutline,
      descend: descendOutline,
      ascend: ascendOutline,
      leave: leaveOutline,
      abandon: abandonOutline,
      settling: isSettling,
      holdKey: holdKey,
      onTextEditEnded: handleTextEditEnded,
      editBeganFromStop: getTextEditFile,
      frameRebooted: handleFrameRebooted,
      noteSelection: noteSelection,
      saidSelection: consumeSaidSelection,
    }),
    [
      insideFile,
      enterOutline,
      stepOutline,
      descendOutline,
      ascendOutline,
      leaveOutline,
      abandonOutline,
      isSettling,
      holdKey,
      handleTextEditEnded,
      getTextEditFile,
      handleFrameRebooted,
      noteSelection,
      consumeSaidSelection,
    ],
  );
}
export {
  canvasFocusAnnouncementDelayMs,
  canvasFocusAnnouncementRepeatCount,
  canvasKeyboardRepeatIntervalMs,
  keyboardNavigationMode,
  react_ta,
  useCanvasKeyboardNavigation,
};
export function installCanvasKeyboardNavigation(): () => void {
  return () => {
    react_ta = toModuleNamespace(load_react(), 1);
    canvasFocusAnnouncementDelayMs = 1500;
    canvasFocusAnnouncementRepeatCount = 3;
    keyboardNavigationMode = "kb";
    canvasKeyboardRepeatIntervalMs = 300;
  };
}
