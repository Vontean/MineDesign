import { reactChromeTheme as React } from '../../editor/chrome/theme';
import { boardSelectionItems, canvasElementSelectionCount, emptyCanvasSelection, filterSelectedElements } from '../../editor/selection/canvas-selection';
import type { BoardSelection, CanvasSelection } from '../../editor/selection/canvas-selection';
import { useCanvasKeyboardNavigation } from '../keyboard-navigation';
import type { OutlineTrees } from '../../contracts/keyboard-navigation';
import type { CanvasSelectionNode } from '../../contracts/canvas-artboard-entry';
import type { CanvasManifest } from "../manifest-history";
import type { FullscreenView } from "./playback";

type Ref<T> = { current: T };

/** 图层键盘导航在单个画板上的键位入口。 */
interface OutlineKeyboardKeys {
  onEnter(file: string): void;
  onStep(file: string, direction: "prev" | "next" | "first" | "last"): void;
  onDescend(file: string): void;
  onAscend(file: string): void;
  onLeave(file: string): void;
  holdKey(file: string): boolean;
}

/** 交给画板帧的键盘控制器。 */
interface OutlineKeyboard {
  inside: string | null;
  keys: OutlineKeyboardKeys;
  onAbandon(): void;
  onTextEditEnded?: (...args: never[]) => unknown;
}

/** 键盘导航返回的控制器：层级移动、放弃与当前所在画板。 */
interface OutlineNavigation {
  enter(file: string): void;
  step(file: string, direction: "prev" | "next" | "first" | "last"): void;
  descend(file: string): void;
  ascend(file: string): void;
  leave(file: string): void;
  holdKey(file: string): boolean;
  abandon(): void;
  onTextEditEnded?: (...args: never[]) => unknown;
  frameRebooted(file: string): string | false | undefined;
  readonly inside: string | null;
  readonly insideRef: Ref<string | null>;
}

/** 画板句柄里键盘导航使用的部分。 */
interface OutlineArtboardEntry {
  isReady(): boolean;
  isBlocked(): boolean;
  describeTids(tids: number[]): CanvasSelectionNode[];
  startTextEdit(name: string, tid: number, caret?: string): void;
  setShownSelection(ids: Iterable<number | undefined> | null, root: string | null, token?: unknown): void;
}

interface OutlineKeyboardOptions {
  focusedFileRef: Ref<string | null>;
  selectionRef: Ref<CanvasSelection>;
  artboardEntriesRef: Ref<ReadonlyMap<string | undefined, OutlineArtboardEntry>>;
  editingRef: Ref<boolean>;
  documentStateRef: Ref<CanvasManifest>;
  selectionEpochRef: Ref<number>;
  selectionGestureActiveRef: Ref<boolean>;
  selectionGestureRef: Ref<unknown>;
  focusCanvasArtboardRef: Ref<(file: string) => void>;
  rootNameOf: (file: string) => string;
  selectElementIn: (
    file: string,
    tid: number,
    onPushed?: () => void,
    gestureToken?: string,
    onSettled?: (outcome: "superseded" | "landed" | "gave-up") => void,
  ) => () => void;
  handleFramePick: () => void;
  setSelection: (selection: CanvasSelection | ((previous: CanvasSelection) => CanvasSelection)) => void;
  setBoardSelection: (selection: BoardSelection, mode: "replace") => void;
  bringArtboardIntoView: (file: string) => void;
  stopOf: (file: string) => HTMLElement | null;
  sayUnreadable: (file: string) => void;
  layerTrees: OutlineTrees;
  selectedFile: string | null;
  selection: CanvasSelection;
  canEditSelection: boolean;
  canInspectSelection: boolean;
  fullscreenView: FullscreenView | null;
}

/** 连接图层键盘导航、画板 iframe 和画布选区。 */
export function useCanvasOutlineKeyboard({
  focusedFileRef, selectionRef, artboardEntriesRef, editingRef, documentStateRef,
  selectionEpochRef, selectionGestureActiveRef, selectionGestureRef, focusCanvasArtboardRef,
  rootNameOf, selectElementIn, handleFramePick, setSelection, setBoardSelection,
  bringArtboardIntoView, stopOf, sayUnreadable, layerTrees, selectedFile, selection,
  canEditSelection, canInspectSelection, fullscreenView,
}: OutlineKeyboardOptions): OutlineKeyboard {
  const navigation: OutlineNavigation = useCanvasKeyboardNavigation(
      {
        focusedFileRef: focusedFileRef,
        megaSelRef: selectionRef,
        handlesRef: artboardEntriesRef,
        canEditRef: editingRef,
        titleOf: (file: string): string =>
          // 运行时保证：画板标题由 PlatformFileContentSlice 规范化，存在时必为字符串。
          (documentStateRef.current.artboards.find(
            (artboard) => artboard.file === file,
          )?.title as string | undefined) ?? file.replace(/\.dc\.html$/, ""),
        rootNameOf: rootNameOf,
        selectElementIn: selectElementIn,
        clearSelectionQuietly: (): void => {
          selectionEpochRef.current++;
          handleFramePick();
          selectionGestureActiveRef.current = true;
          setSelection(emptyCanvasSelection);
        },
        selectLayerNow: (
          file?: string,
          elementId?: number,
          token?: unknown,
          advancesEpoch?: boolean,
        ): boolean | void => {
          let entry: OutlineArtboardEntry | undefined = artboardEntriesRef.current.get(file);
          return focusedFileRef.current !== file ||
            !entry ||
            !entry.isReady()
            ? false
            : (advancesEpoch && selectionEpochRef.current++,
              entry.setShownSelection(null, null, token),
              entry.setShownSelection([elementId], rootNameOf(file), token));
        },
        forgetHostSelection: (file: string): void => {
          selectionRef.current = filterSelectedElements(
            selectionRef.current,
            (selectedFile: string): boolean => selectedFile !== file,
          );
          setSelection(
            (previousSelection: CanvasSelection): CanvasSelection =>
              filterSelectedElements(
                previousSelection,
                (selectedFile: string): boolean => selectedFile !== file,
              ),
          );
        },
        selectArtboard: (file: string): void =>
          setBoardSelection(
            boardSelectionItems({
              file,
            }),
            "replace",
          ),
        clearFrameSelection: (
          file?: string,
          token?: unknown,
        ): void => {
          artboardEntriesRef.current.get(file)?.setShownSelection(null, null, token);
        },
        focusArtboard: (file: string): void => focusCanvasArtboardRef.current(file),
        bringArtboardIntoView: bringArtboardIntoView,
        stopOf: stopOf,
        sayUnreadable: sayUnreadable,
      },
      layerTrees,
    );
  selectionGestureRef.current = navigation;
  let navigationKeys: OutlineKeyboardKeys = (0, React.useMemo)(
      (): OutlineKeyboardKeys => ({
        onEnter: navigation.enter,
        onStep: navigation.step,
        onDescend: navigation.descend,
        onAscend: navigation.ascend,
        onLeave: navigation.leave,
        holdKey: navigation.holdKey,
      }),
      [
        navigation.enter,
        navigation.step,
        navigation.descend,
        navigation.ascend,
        navigation.leave,
        navigation.holdKey,
      ],
    ),
    outlineKeyboard: OutlineKeyboard = (0, React.useMemo)(
      (): OutlineKeyboard => ({
        inside: navigation.inside,
        keys: navigationKeys,
        onAbandon: navigation.abandon,
        onTextEditEnded: navigation.onTextEditEnded,
      }),
      [navigation.inside, navigationKeys, navigation.abandon, navigation.onTextEditEnded],
    ),
    previousSelectedFileRef: Ref<string | null> = (0, React.useRef)(selectedFile);
  (0, React.useEffect)((): void => {
    let selectionChanged: boolean = previousSelectedFileRef.current !== selectedFile;
    previousSelectedFileRef.current = selectedFile;
    let insideFile: string | null = navigation.insideRef.current;
    insideFile != null &&
      ((selectionChanged && selectedFile !== insideFile) ||
        canvasElementSelectionCount(selection) ||
        !(canEditSelection || canInspectSelection) ||
        fullscreenView != null) &&
      navigation.abandon();
  }, [navigation, selectedFile, selection, canEditSelection, canInspectSelection, fullscreenView]);
  return outlineKeyboard;
}
