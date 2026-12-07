import { useUiLocale } from '../ui-locale.ts';
/** Restored application module; prepare first, initialize in original order. */
import type { ReactElement } from "react";
import { designCreationTipIndex, timeUntilNextDesignCreationTip } from "./creation-prompt";
import { viewportScaleLimits } from "./viewport-memory";
import { CanvasWorkingStateConstant, CanvasWorkingStateRegistry, subscribeRemoteDocumentUpdates } from "./working-state";
import { PeerBadge } from "../collaboration/peer-badge";
import { load_react, load_react_jsx_runtime } from "../dependencies";
import { announce } from "../editor/accessibility/announcer";
import { ClipboardWorkingFilesHandler } from "../editor/clipboard/working-files";
import { toModuleNamespace } from "../module-helpers";
import { claudeActivityStore } from "../platform/claude-activity";
import { getFeatureFlag } from "../platform/feature-flags";
import { designPageId, isArtboardFile, isDesignSystemFile, defaultArtboardWidth as defaultArtboardWidth, defaultArtboardHeight as defaultArtboardHeight } from "../platform/file-content";
import type { Artboard } from "../contracts/canvas";

/** 创建动画的游标位置。 */
type CreationCursor =
  | { at: "none" }
  | { at: "box"; file: string }
  | { at: "tips"; rotate?: boolean }
  | { at: "rest"; file: string };

/** 即将出现的画板：规格与是否正在生成。 */
interface PendingCreationBoard {
  spec: Artboard;
  active: boolean;
}

/** 创建进度的界面状态。 */
interface CreationProgressUi {
  creating: boolean;
  pendingBoards: PendingCreationBoard[];
  boxesHere: readonly Artboard[];
  coverFiles: Set<string>;
  cursor: CreationCursor;
  workingLabel: boolean;
  tip: number;
  onArtboardReady(file: string): void;
}

/** 清单里等待中的画板与已有画板名。 */
interface ListedArtboards {
  listed: Set<string>;
  awaited: Artboard[];
}

/** 一次生成中的画板框：规格、页面与是否已到达。 */
interface CreationPendingBox {
  spec: Artboard;
  page: string;
  arriving: boolean;
}

/** 计算创建进度的输入。 */
interface CreationProgressInput {
  on: boolean;
  now: number;
  working: boolean;
  heard: boolean;
  lastProgressAt: number | undefined;
  boxedThisTurn: boolean;
  arrivedThisTurn: boolean;
  boxed: CreationPendingBox[];
  page: string;
  pageEmpty: boolean;
  lastHere: string | undefined;
  editing: boolean;
}

/** 创建进度：待到位画板、游标、剩余数量与下次唤醒时间。 */
interface CreationProgress {
  boxes: readonly Artboard[];
  cursor: CreationCursor;
  toCome: number;
  wakeAt: number | undefined;
}

/** 一次创建序列里跨渲染保留的状态。 */
interface CreationProgressState {
  creating: boolean;
  names: Set<string>;
  listed: Set<string>;
  needsProgress: Set<string>;
  awaitedKey: string;
  boxed: Map<string, Artboard>;
  awaitedNow: Set<string>;
  sawProgress: boolean;
  boxedThisTurn: boolean;
  arrivedThisTurn: boolean;
  lastProgressAt: number | undefined;
  cover: Set<string>;
}

/** 创建序列读取的作品文档。 */
interface CreationDocument {
  content(): { files: Record<string, string> };
  listedBoards?(): ListedArtboards;
}

/** 创建序列选项。 */
interface CreationProgressOptions {
  doc: CreationDocument;
  creationSequenceEnabled: boolean;
  artboards: Artboard[];
  pages?: readonly { id: string }[];
  artboardsHere: Artboard[];
  pageId: string;
  editing: boolean;
  pageEmpty: boolean;
}

/** 智能体活动状态：是否在工作、是否已经听到。 */
interface CreationWorkingState {
  working: boolean;
  heard: boolean;
}

/** 只读画板外框：视口适配与阅读顺序只用到这些字段。 */
interface CreationBoardShape {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** 适配视口用的包围盒。 */
interface CreationBounds {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

/** 画布可视区域。 */
interface CreationViewport {
  w: number;
  h: number;
  top: number;
}

/** 画布镜头。 */
interface CreationCamera {
  x: number;
  y: number;
  scale: number;
}

/** useState 的设置函数。 */
type StateSetter<Value> = (next: Value | ((previous: Value) => Value)) => void;

var jsx_U1e: typeof import("react/jsx-runtime");
var creationCursorContentInset: number;
var creationCursorHeaderOffset: number;
var react_Gu: typeof import("react") & { default: typeof import("react") };
var emptyCreationProgress: CreationProgress;
var supportsListedArtboards: (doc: CreationDocument) => boolean;
var getListedArtboards: (doc: CreationDocument) => ListedArtboards;
var emptyListedArtboards: ListedArtboards;
var creationProgressStateKey: (progressState: CreationProgressState) => string;
var listedArtboardNames: (doc: CreationDocument) => Set<string>;
var emptyPendingArtboards: PendingCreationBoard[];
var emptyCreationBoxes: Artboard[];
var emptyCreationCoverFiles: Set<string>;
var emptyCreationProgressUi: CreationProgressUi;
var creationProgressRetryMs: number;
var creationProgressOptions: { retryMs?: number };
var fitArtboardPadding: number;
var fitArtboardHeaderHeight: number;
var firstArtboardInReadingOrder: (artboards: readonly CreationBoardShape[]) => CreationBoardShape | undefined;
var creationSequenceFeatureFlagName: string;
var creationSequenceFeatureFlag: boolean | undefined;
var creationSequenceEnabled: () => boolean;
function DesignCreationCursor({
  cursor: cursor,
  boards: boards,
  artboards: artboards,
  scale: scale,
}: {
  cursor: CreationCursor;
  boards: readonly Artboard[];
  artboards: Artboard[];
  scale: number;
}): ReactElement | null {
  useUiLocale();
  if (cursor.at !== "box" && cursor.at !== "rest") return null;
  let targetBoard = (cursor.at === "box" ? boards : artboards).find(
    (board: Artboard): boolean => board.file === cursor.file,
  );
  if (targetBoard === undefined) return null;
  let cursorPosition =
    cursor.at === "box"
      ? {
          left: targetBoard.x + creationCursorContentInset / scale,
          top: targetBoard.y + creationCursorContentInset / scale,
        }
      : {
          left: targetBoard.x,
          top: targetBoard.y - creationCursorHeaderOffset / scale,
        };
  return (
    <div
      aria-hidden={"true"}
      data-testid={"dc-creation-cursor"}
      className={"pointer-events-none absolute left-0 top-0"}
    >
      <PeerBadge
        tint={"violet"}
        label={{
          kind: "name",
          // MineDesign: user-facing copy calls the agent "the agent", not Claude.
          text: "Agent",
        }}
        at={cursorPosition}
        glyphScale={1 / scale}
      />
    </div>
  );
}
function computeDesignCreationProgress(progressInput: CreationProgressInput): CreationProgress {
  if (!progressInput.on) return emptyCreationProgress;
  let progressWindowEnd: number | undefined =
      progressInput.lastProgressAt === undefined
        ? undefined
        : progressInput.lastProgressAt + 6e5,
    isAgentActive: boolean = progressInput.heard || progressInput.working,
    isInTurn: boolean = isAgentActive
      ? progressInput.working
      : progressWindowEnd !== undefined && progressInput.now < progressWindowEnd,
    pageBoxes: CreationPendingBox[] = isInTurn
      ? progressInput.boxed.filter(
          (box: CreationPendingBox): boolean => box.page === progressInput.page,
        )
      : [],
    boxSpecs: Artboard[] = pageBoxes.map((box: CreationPendingBox): Artboard => box.spec),
    settledBox: CreationPendingBox | undefined = pageBoxes.find(
      (box: CreationPendingBox): boolean => box.arriving !== true,
    ),
    hasBoxed: boolean = progressInput.boxedThisTurn || progressInput.boxed.length > 0,
    graceUntil: number | undefined =
      progressInput.lastProgressAt === undefined
        ? undefined
        : progressInput.lastProgressAt + 9e4,
    isInGrace: boolean =
      !isAgentActive && isInTurn && graceUntil !== undefined && progressInput.now < graceUntil,
    cursor: CreationCursor = {
      at: "none",
    };
  (progressInput.working || isInGrace) &&
    progressInput.editing &&
    (settledBox !== undefined
      ? (cursor = {
          at: "box",
          file: settledBox.spec.file,
        })
      : pageBoxes.length > 0
        ? (cursor = {
            at: "box",
            file: pageBoxes[pageBoxes.length - 1].spec.file,
          })
        : progressInput.working
          ? progressInput.pageEmpty
            ? (cursor = {
                at: "tips",
                rotate: !hasBoxed,
              })
            : (hasBoxed || progressInput.arrivedThisTurn) &&
              progressInput.lastHere !== undefined &&
              (cursor = {
                at: "rest",
                file: progressInput.lastHere,
              })
          : (cursor = {
              at: "none",
            }));
  return {
    boxes: boxSpecs,
    cursor: cursor,
    toCome: isInTurn ? progressInput.boxed.length : 0,
    wakeAt:
      !isInTurn || isAgentActive
        ? undefined
        : isInGrace && graceUntil !== undefined
          ? Math.min(graceUntil, progressWindowEnd ?? graceUntil)
          : progressWindowEnd,
  };
}
function useMemoByKey<Value>(key: unknown, compute: () => Value): Value {
  let cacheRef: { current: { key: unknown; value: Value } | undefined } = (0, react_Gu.useRef)(undefined);
  cacheRef.current?.key !== key &&
    (cacheRef.current = {
      key: key,
      value: compute(),
    });
  // 首次调用先写入缓存，这里必然已赋值。
  return cacheRef.current!.value;
}
function useDesignCreationWorkingState(enabled: boolean): CreationWorkingState {
  let [activity, setActivity]: [CreationWorkingState, StateSetter<CreationWorkingState>] = (0, react_Gu.useState)((): CreationWorkingState => {
    let isWorking: boolean =
      enabled && claudeActivityStore.get() === "working";
    return {
      working: isWorking,
      heard: isWorking,
    };
  });
  (0, react_Gu.useEffect)((): (() => void) | undefined => {
    if (!enabled) return;
    let graceTimer: ReturnType<typeof setTimeout> | undefined,
      syncActivity: () => void = (): void => {
        clearTimeout(graceTimer);
        claudeActivityStore.get() === "working"
          ? setActivity(
              (previous: CreationWorkingState): CreationWorkingState =>
                previous.working && previous.heard
                  ? previous
                  : {
                      working: true,
                      heard: true,
                    },
            )
          : (graceTimer = setTimeout(
              (): void =>
                setActivity(
                  (previous: CreationWorkingState): CreationWorkingState =>
                    previous.working
                      ? {
                          ...previous,
                          working: false,
                        }
                      : previous,
                ),
              CanvasWorkingStateRegistry.graceMs ??
                CanvasWorkingStateConstant,
            ));
      },
      unsubscribe: () => void = claudeActivityStore.subscribe(syncActivity);
    syncActivity();
    return (): void => {
      unsubscribe();
      clearTimeout(graceTimer);
    };
  }, [enabled]);
  return activity;
}
function useDesignCreationProgress(progressOptions: CreationProgressOptions): CreationProgressUi {
  let { doc: doc } = progressOptions,
    [, forceUpdate]: [number, () => void] = (0, react_Gu.useReducer)(
      (previousCount: number): number => previousCount + 1,
      0,
    ),
    [progressState]: [CreationProgressState, StateSetter<CreationProgressState>] = (0, react_Gu.useState)((): CreationProgressState => {
      let listedInfo: ListedArtboards = progressOptions.creationSequenceEnabled
        ? getListedArtboards(doc)
        : emptyListedArtboards;
      return {
        creating:
          progressOptions.creationSequenceEnabled &&
          supportsListedArtboards(doc) &&
          (progressOptions.artboards.length === 0 || listedInfo.awaited.length > 0),
        names: progressOptions.creationSequenceEnabled ? listedArtboardNames(doc) : new Set(),
        listed: listedInfo.listed,
        needsProgress: new Set(
          listedInfo.awaited.map((board: Artboard): string => board.file),
        ),
        awaitedKey: listedInfo.awaited.map(
          (board: Artboard): string => board.file,
        ).join(`
`),
        boxed: new Map(),
        awaitedNow: new Set(),
        sawProgress: false,
        boxedThisTurn: false,
        arrivedThisTurn: false,
        lastProgressAt: undefined,
        cover: new Set(),
      };
    }),
    creating: boolean = progressState.creating,
    workingState: CreationWorkingState = useDesignCreationWorkingState(creating),
    isWorkingRef: { current: boolean } = (0, react_Gu.useRef)(workingState.working);
  isWorkingRef.current = workingState.working;
  let isShowingTipsRef: { current: boolean } = (0, react_Gu.useRef)(false);
  (0, react_Gu.useEffect)((): (() => void) | undefined => {
    if (creating)
      return subscribeRemoteDocumentUpdates(
        doc,
        (isRemoteUpdate: boolean): void => {
          let currentNames: Set<string> = listedArtboardNames(doc),
            newNames: string[] = [...currentNames].filter(
              (name: string): boolean => !progressState.names.has(name),
            );
          progressState.names = currentNames;
          let stateKeyBefore: string = creationProgressStateKey(progressState),
            hadBoxed: boolean = progressState.boxed.size > 0,
            { listed: listed, awaited: awaited } = getListedArtboards(doc),
            awaitedKey: string = awaited.map(
              (board: Artboard): string => board.file,
            ).join(`
`);
          isRemoteUpdate &&
            awaitedKey !== progressState.awaitedKey &&
            ((progressState.sawProgress = true),
            (progressState.lastProgressAt = Date.now()));
          progressState.awaitedKey = awaitedKey;
          progressState.listed = listed;
          let entries: Map<string, Artboard> = new Map();
          for (let board of awaited)
            (progressState.boxed.has(board.file) ||
              (isRemoteUpdate &&
                (progressState.sawProgress ||
                  !progressState.needsProgress.has(board.file)))) &&
              entries.set(board.file, board);
          progressState.awaitedNow = new Set(entries.keys());
          for (let [file, board] of progressState.boxed)
            !entries.has(file) &&
              progressState.listed.has(file) &&
              !currentNames.has(file) &&
              entries.set(file, board);
          progressState.boxed = entries;
          isWorkingRef.current && entries.size > 0 && (progressState.boxedThisTurn = true);
          (isWorkingRef.current ||
            claudeActivityStore.get() === "working") &&
            isRemoteUpdate &&
            newNames.length > 0 &&
            (progressState.arrivedThisTurn = true);
          if (isRemoteUpdate && (hadBoxed || entries.size > 0 || isShowingTipsRef.current))
            for (let name of newNames) progressState.cover.add(name);
          for (let name of progressState.cover)
            currentNames.has(name) || progressState.cover.delete(name);
          stateKeyBefore !== creationProgressStateKey(progressState) && forceUpdate();
        },
      );
  }, [doc, creating, progressState]);
  workingState.working || (progressState.arrivedThisTurn = false);
  if (workingState.working) progressState.boxed.size > 0 && (progressState.boxedThisTurn = true);
  else if (progressState.boxedThisTurn || (workingState.heard && progressState.boxed.size > 0)) {
    for (let file of progressState.boxed.keys())
      progressState.needsProgress.add(file);
    progressState.boxed = new Map();
    progressState.awaitedNow = new Set();
    progressState.sawProgress = false;
    progressState.boxedThisTurn = false;
  }
  let lastArtboardFile: string | undefined = progressOptions.artboardsHere
      .filter((board: Artboard): boolean => board.frameless !== true)
      .at(-1)?.file,
    progress: CreationProgress = computeDesignCreationProgress({
      on: creating,
      now: Date.now(),
      working: workingState.working,
      heard: workingState.heard,
      lastProgressAt: progressState.lastProgressAt,
      boxedThisTurn: progressState.boxedThisTurn,
      arrivedThisTurn: progressState.arrivedThisTurn,
      boxed: [...progressState.boxed.values()].map(
        (board: Artboard): CreationPendingBox => ({
          spec: board,
          page: designPageId(board, progressOptions.pages),
          arriving: !progressState.awaitedNow.has(board.file),
        }),
      ),
      page: progressOptions.pageId,
      pageEmpty: progressOptions.pageEmpty,
      lastHere: lastArtboardFile,
      editing: progressOptions.editing,
    }),
    wakeAt: number | undefined = progress.wakeAt;
  (0, react_Gu.useEffect)((): (() => void) | undefined => {
    if (wakeAt === undefined) return;
    let wakeTimer: ReturnType<typeof setTimeout> | undefined,
      scheduleWake: () => void = (): void => {
        let remainingMs: number = wakeAt - Date.now();
        remainingMs <= 0 ? forceUpdate() : (wakeTimer = setTimeout(scheduleWake, remainingMs));
      };
    scheduleWake();
    return (): void => clearTimeout(wakeTimer);
  }, [wakeAt]);
  let isShowingTips: boolean = progress.cursor.at === "tips";
  isShowingTipsRef.current = isShowingTips;
  let shouldRotateTips: boolean | undefined = progress.cursor.at === "tips" && progress.cursor.rotate,
    [tipIndex, setTipIndex]: [number, StateSetter<number>] = (0, react_Gu.useState)(-1);
  (0, react_Gu.useEffect)((): (() => void) | undefined => {
    setTipIndex(-1);
    if (!isShowingTips || !shouldRotateTips) return;
    let startedAt: number = Date.now(),
      tipTimer: ReturnType<typeof setTimeout> | undefined,
      showNextTip: () => void = (): void => {
        let elapsedMs: number = Date.now() - startedAt;
        setTipIndex(designCreationTipIndex(elapsedMs));
        tipTimer = setTimeout(
          showNextTip,
          timeUntilNextDesignCreationTip(elapsedMs),
        );
      };
    tipTimer = setTimeout(
      showNextTip,
      timeUntilNextDesignCreationTip(0),
    );
    return (): void => clearTimeout(tipTimer);
  }, [isShowingTips, shouldRotateTips]);
  let toComeRef: { current: number } = (0, react_Gu.useRef)(progress.toCome);
  toComeRef.current = progress.toCome;
  let hasAnnouncedRef: { current: boolean } = (0, react_Gu.useRef)(false),
    wasHeardRef: { current: boolean } = (0, react_Gu.useRef)(workingState.heard),
    hasPendingBoards: boolean = progress.toCome > 0;
  (0, react_Gu.useEffect)((): (() => void) | undefined => {
    let justHeard: boolean = workingState.heard && !wasHeardRef.current;
    wasHeardRef.current = workingState.heard;
    if (!hasPendingBoards) {
      workingState.heard &&
        (!workingState.working || justHeard) &&
        (hasAnnouncedRef.current = false);
      return;
    }
    if (hasAnnouncedRef.current) return;
    let isActive: boolean = true,
      retryTimer: ReturnType<typeof setTimeout> | undefined,
      tryAnnounce: () => void = (): void => {
        hasAnnouncedRef.current ||
          (announce(
            (): string | null =>
              !isActive || hasAnnouncedRef.current || toComeRef.current === 0
                ? null
                : ((hasAnnouncedRef.current = true),
                  ClipboardWorkingFilesHandler(toComeRef.current)),
            {
              ifIdle: true,
            },
          ),
          (retryTimer = setTimeout(
            tryAnnounce,
            creationProgressOptions.retryMs ?? creationProgressRetryMs,
          )));
      };
    tryAnnounce();
    return (): void => {
      isActive = false;
      clearTimeout(retryTimer);
    };
  }, [hasPendingBoards, workingState.working, workingState.heard]);
  let activeFile: string | null =
      progress.cursor.at === "box" ? progress.cursor.file : null,
    boxesHere: readonly Artboard[] = useMemoByKey(
      progress.boxes.map(
        (box: Artboard): string =>
          [
            box.file,
            box.x,
            box.y,
            box.w,
            box.h,
            box.title,
            JSON.stringify(box.radius),
            box.page,
          ].join("	"),
      ).join(`
`),
      (): readonly Artboard[] =>
        progress.boxes.length === 0 ? emptyCreationBoxes : progress.boxes,
    ),
    pendingBoards: PendingCreationBoard[] = (0, react_Gu.useMemo)(
      (): PendingCreationBoard[] =>
        boxesHere.length === 0
          ? emptyPendingArtboards
          : boxesHere.map(
              (box: Artboard): PendingCreationBoard => ({
                spec: box,
                active: box.file === activeFile,
              }),
            ),
      [boxesHere, activeFile],
    ),
    coverFiles: Set<string> = useMemoByKey(
      [...progressState.cover].join(`
`),
      (): Set<string> =>
        progressState.cover.size === 0
          ? emptyCreationCoverFiles
          : new Set(progressState.cover),
    ),
    onArtboardReady: (file: string) => void = (0, react_Gu.useRef)((file: string): void => {
      progressState.cover.delete(file) && forceUpdate();
    }).current;
  return creating
    ? {
        creating: true,
        pendingBoards: pendingBoards,
        boxesHere: boxesHere,
        coverFiles: coverFiles,
        cursor: progress.cursor,
        workingLabel: workingState.working && boxesHere.length > 0,
        tip: tipIndex,
        onArtboardReady: onArtboardReady,
      }
    : emptyCreationProgressUi;
}
function fitBoundsCamera(bounds: CreationBounds, viewport: CreationViewport): CreationCamera {
  let boundsWidth: number = bounds.maxX - bounds.minX,
    boundsHeight: number = bounds.maxY - bounds.minY,
    scale: number = Math.min(
      2,
      Math.max(
        viewportScaleLimits.minScale,
        Math.min(
          (viewport.w - fitArtboardPadding * 2) / boundsWidth,
          (viewport.h - viewport.top - fitArtboardPadding * 2) / boundsHeight,
        ),
      ),
    );
  return {
    x: bounds.minX - (viewport.w / scale - boundsWidth) / 2,
    y:
      bounds.minY -
      viewport.top / scale -
      ((viewport.h - viewport.top) / scale - boundsHeight) / 2,
    scale: scale,
  };
}
function creationFocusedCamera(
  artboards: readonly CreationBoardShape[],
  camera: CreationCamera,
  viewport: CreationViewport,
): CreationCamera | undefined {
  let firstBoard: CreationBoardShape | undefined = firstArtboardInReadingOrder(artboards);
  if (firstBoard === undefined) return;
  let fitCamera: CreationCamera = fitBoundsCamera(
      {
        minX: 0,
        minY: -fitArtboardHeaderHeight,
        maxX: defaultArtboardWidth,
        maxY: defaultArtboardHeight,
      },
      viewport,
    ),
    targetScale: number = Math.min(
      2,
      Math.max(
        viewportScaleLimits.minScale,
        fitCamera.scale *
          Math.min(
            defaultArtboardWidth / firstBoard.w,
            defaultArtboardHeight / firstBoard.h,
          ),
      ),
    );
  if (!(camera.scale < targetScale)) return;
  let offsetX: number =
      (defaultArtboardWidth / 2 - fitCamera.x) * fitCamera.scale,
    offsetY: number =
      (defaultArtboardHeight / 2 - fitCamera.y) * fitCamera.scale;
  return {
    x: firstBoard.x + firstBoard.w / 2 - offsetX / targetScale,
    y: firstBoard.y + firstBoard.h / 2 - offsetY / targetScale,
    scale: targetScale,
  };
}
export {
  computeDesignCreationProgress,
  creationCursorContentInset,
  creationCursorHeaderOffset,
  creationFocusedCamera,
  creationProgressOptions,
  creationProgressRetryMs,
  creationProgressStateKey,
  creationSequenceEnabled,
  creationSequenceFeatureFlag,
  creationSequenceFeatureFlagName,
  DesignCreationCursor,
  emptyCreationBoxes,
  emptyCreationCoverFiles,
  emptyCreationProgress,
  emptyCreationProgressUi,
  emptyListedArtboards,
  emptyPendingArtboards,
  firstArtboardInReadingOrder,
  fitArtboardHeaderHeight,
  fitArtboardPadding,
  fitBoundsCamera,
  getListedArtboards,
  jsx_U1e,
  listedArtboardNames,
  react_Gu,
  supportsListedArtboards,
  useDesignCreationProgress,
  useDesignCreationWorkingState,
  useMemoByKey,
};
export function installCanvasCreationProgress(): () => void {
  return () => {
    jsx_U1e = toModuleNamespace(
      load_react_jsx_runtime(),
      1,
    );
    creationCursorContentInset = 18;
    creationCursorHeaderOffset = 72;
    react_Gu = toModuleNamespace(load_react(), 1);
    emptyCreationProgress = Object.freeze({
      boxes: Object.freeze([]),
      cursor: Object.freeze({
        at: "none",
      }),
      toCome: 0,
      wakeAt: undefined,
    });
    supportsListedArtboards = (doc: CreationDocument): boolean =>
      typeof doc.listedBoards == "function";
    getListedArtboards = (doc: CreationDocument): ListedArtboards =>
      doc.listedBoards?.() ?? emptyListedArtboards;
    emptyListedArtboards = {
      listed: new Set(),
      awaited: [],
    };
    creationProgressStateKey = (progressState: CreationProgressState): string =>
      [
        [...progressState.boxed.values()]
          .map(
            (box: Artboard): string =>
              [
                box.file,
                box.x,
                box.y,
                box.w,
                box.h,
                box.title,
                box.page,
              ].join(),
          )
          .join(";"),
        [...progressState.awaitedNow].join(),
        [...progressState.cover].join(),
        String(progressState.lastProgressAt),
        String(progressState.arrivedThisTurn),
      ].join("|");
    listedArtboardNames = (doc: CreationDocument): Set<string> =>
      new Set(
        Object.keys(doc.content().files).filter(
          (file: string): boolean =>
            isArtboardFile(file) &&
            !isDesignSystemFile(file),
        ),
      );
    emptyPendingArtboards = [];
    emptyCreationBoxes = [];
    emptyCreationCoverFiles = new Set();
    emptyCreationProgressUi = {
      creating: false,
      pendingBoards: emptyPendingArtboards,
      boxesHere: emptyCreationBoxes,
      coverFiles: emptyCreationCoverFiles,
      cursor: {
        at: "none",
      },
      workingLabel: false,
      tip: -1,
      onArtboardReady(): void {},
    };
    creationProgressRetryMs = 1500;
    creationProgressOptions = {};
    fitArtboardPadding = 48;
    fitArtboardHeaderHeight = 40;
    firstArtboardInReadingOrder = (artboards: readonly CreationBoardShape[]): CreationBoardShape | undefined =>
      artboards.reduce(
        (best: CreationBoardShape | undefined, candidate: CreationBoardShape): CreationBoardShape =>
          best === undefined ||
          candidate.x + candidate.y < best.x + best.y ||
          (candidate.x + candidate.y === best.x + best.y &&
            candidate.y < best.y)
            ? candidate
            : best,
        undefined,
      );
    creationSequenceFeatureFlagName = "appifact_creation_sequence";
    creationSequenceEnabled = (): boolean =>
      (creationSequenceFeatureFlag ??= getFeatureFlag(
        creationSequenceFeatureFlagName,
        false,
      ));
  };
}
