import { useUiLocale } from '../ui-locale.ts';
/** Restored application module; prepare first, initialize in original order. */
import { ViewportScale } from "../canvas/viewport-store";
import { reactCollaborationPeerCursors } from "./peer-cursors";
import { PeerSelectionRings, usePeerSelectionGroups } from "./peer-selections";
import { load_react_jsx_runtime } from "../dependencies";
import { pickerPeerRects } from "../editor/picker/bridge";
import { toModuleNamespace, type ModuleNamespace } from "../module-helpers";
import { embedMemoryPrefix } from "../platform/file-content";
import { createPreviewHandle } from "../preview/evaluation";
import type { Artboard } from "../contracts/canvas";
import type { Rectangle } from "../contracts/geometry";
import type { PageScrollStore } from "../comments/page-surfaces";
import type { ComponentType, ReactNode } from "react";

/** 一条画板选区的元素选择路径（编码后的画板名 + 元素序号）。 */
export interface ParsedElementPath {
  name: string;
  tid: number;
}
/** 一条要画的协作选区。 */
export interface PeerRing {
  key: string;
  x: number;
  y: number;
  w: number;
  h: number;
  collaborator: number;
}
/** 单个协作者的选区：元素路径与各列表路径。 */
export interface PeerSelectionGroup {
  peer: string;
  collaborator: number;
  selected: string[];
  lists: Record<string, string[]>;
}
/** 画板选区存储：按文件存放选区矩形。 */
export interface PeerSelectionStore {
  get(): Map<string, PeerRing[]>;
  set(entries: Map<string, PeerRing[]>): void;
  subscribe(listener: () => void): (() => boolean);
}
/** 画板预览入口中本模块用到的部分。 */
export interface ArtboardPreviewEntry {
  isReady(): boolean;
  isBlocked(): boolean;
  previewFrameRef: { current: HTMLIFrameElement | null };
}
/** 已量到的元素矩形：文件 → 元素序号 → 矩形。 */
type PeerRectIndex = Map<string, Map<number, Rectangle[]>>;
/** 一次测量结果：整文件视图对应的文件与矩形。 */
interface PeerMeasurement {
  full: string | null;
  rects: PeerRectIndex;
}

var AZaZ0909AF21200Value: string;
var encodedArtboardPathPattern: RegExp;
var encodedElementPathPattern: RegExp;
var CollaborationSelectionPathsLimit: number;
var jsxCollaborationSelectionPaths: ModuleNamespace<typeof import("react/jsx-runtime")>;
var CollaborationSelectionPathsConstant: number;
var selectionRefreshDirtyDelayMs: number;
var CollaborationSelectionPathsItems: PeerSelectionGroup[];
var CollaborationSelectionPathsCache: PeerRectIndex;
var CanvasPeerSelectionRings: ComponentType<{ store: PeerSelectionStore; file: string }>;
function parseSelectedElementPath(path: string): ParsedElementPath | null {
  if (!encodedElementPathPattern.test(path)) return null;
  let hashIndex: number = path.indexOf("#");
  return {
    name: path.slice(0, hashIndex),
    tid: parseInt(path.slice(hashIndex + 1), 10),
  };
}
function normalizeSelectedArtboardPaths(paths?: readonly string[]): string[] {
  let items: string[] = [];
  // 调用方只在有路径时传入；未传时与原来一样抛错。
  for (let path of paths as readonly string[]) {
    let encodedPath: string | null = encodeArtboardSelectionPath(path);
    encodedPath !== null && items.push(encodedPath);
    if (items.length === 20) break;
  }
  return items;
}
function encodeArtboardSelectionPath(path: string): string | null {
  if (!path.endsWith(".dc.html")) return null;
  let encoded: string;
  try {
    encoded = encodeURIComponent(path.slice(0, -8)) + ".dc.html";
  } catch {
    return null;
  }
  return encoded.length <= CollaborationSelectionPathsLimit &&
    encodedArtboardPathPattern.test(encoded)
    ? encoded
    : null;
}
function createPeerSelectionStore(): PeerSelectionStore {
  let entries: Map<string, PeerRing[]> = new Map(),
    values: Set<() => void> = new Set();
  return {
    get: (): Map<string, PeerRing[]> => entries,
    set(nextEntries: Map<string, PeerRing[]>): void {
      entries = nextEntries;
      for (let listener of [...values]) listener();
    },
    subscribe(listener: () => void): () => boolean {
      values.add(listener);
      return (): boolean => values.delete(listener);
    },
  };
}
function resolvePeerElementSelections(
  groups: readonly PeerSelectionGroup[],
  artboardsByName: Map<string, Artboard>,
  rectsByFile: PeerRectIndex,
  targetFile: string | null = null,
): Map<string, PeerRing[]> {
  let entries: Map<string, PeerRing[]> = new Map();
  for (let group of groups) {
    let items: { file: string; ring: PeerRing }[] = [],
      values: Set<string> = new Set();
    for (let selectedPath of group.selected) {
      let parsedPath = parseSelectedElementPath(selectedPath),
        artboard: Artboard | undefined = parsedPath ? artboardsByName.get(parsedPath.name) : undefined;
      if (!parsedPath || !artboard || (targetFile !== null && artboard.file !== targetFile))
        continue;
      let isFullCanvas: boolean = targetFile === null;
      (rectsByFile.get(artboard.file)?.get(parsedPath.tid) ?? []).forEach(
        (rect: Rectangle, rectIndex: number): void => {
          let left: number = isFullCanvas ? Math.max(0, rect.x) : rect.x,
            top: number = isFullCanvas ? Math.max(0, rect.y) : rect.y,
            right: number = isFullCanvas
              ? Math.min(artboard.w, rect.x + rect.w)
              : rect.x + rect.w,
            bottom: number = isFullCanvas
              ? Math.min(artboard.h, rect.y + rect.h)
              : rect.y + rect.h;
          if (right <= left || bottom <= top) return;
          values.add(parsedPath.name);
          let state: PeerRing = {
            key: group.peer + "|" + selectedPath + "|" + String(rectIndex),
            x: left,
            y: top,
            w: right - left,
            h: bottom - top,
            collaborator: group.collaborator,
          };
          items.push({
            file: artboard.file,
            ring: state,
          });
        },
      );
    }
    let artboardItems: { file: string; ring: PeerRing }[] = [];
    for (let artboardName of (targetFile !== null
      ? []
      : (group.lists.selectedArtboards ?? []))) {
      let entry: Artboard | undefined = artboardsByName.get(artboardName);
      !entry ||
        values.has(artboardName) ||
        artboardItems.push({
          file: entry.file,
          ring: {
            key: group.peer + "|" + artboardName,
            x: 0,
            y: 0,
            w: entry.w,
            h: entry.h,
            collaborator: group.collaborator,
          },
        });
    }
    for (let { file: file, ring: ring } of [
      ...artboardItems,
      ...items,
    ]) {
      let entry: PeerRing[] | undefined = entries.get(file);
      entry ? entry.push(ring) : entries.set(file, [ring]);
    }
  }
  return entries;
}
function useCanvasPeerSelections({
  pageId: pageId,
  artboards: artboards,
  handlesRef: handlesRef,
  store: store,
  fullFile = null,
}: {
  pageId: string;
  artboards: readonly Artboard[];
  handlesRef: { current: Map<string, ArtboardPreviewEntry> };
  store: PeerSelectionStore;
  fullFile?: string | null;
}): null {
  let liveGroups: PeerSelectionGroup[] = usePeerSelectionGroups(
      {
        page: pageId === "" ? null : pageId,
      },
      ["selectedArtboards"],
    ),
    visibleGroups: PeerSelectionGroup[] =
      embedMemoryPrefix() === ""
        ? liveGroups
        : CollaborationSelectionPathsItems,
    artboardsByName = (0,
    reactCollaborationPeerCursors.useMemo)((): Map<string, Artboard> => {
      let byName: Map<string, Artboard> = new Map();
      for (let artboardItem of artboards) {
        let encodedFile: string | null = encodeArtboardSelectionPath(artboardItem.file);
        encodedFile !== null && byName.set(encodedFile, artboardItem);
      }
      return byName;
    }, [artboards]),
    entries: Map<string, number[]> = new Map();
  for (let group of visibleGroups)
    for (let selectedPath of group.selected) {
      let parsedPath = parseSelectedElementPath(selectedPath),
        artboardEntry: Artboard | undefined = parsedPath ? artboardsByName.get(parsedPath.name) : undefined;
      if (
        !parsedPath ||
        !artboardEntry ||
        (fullFile !== null && artboardEntry.file !== fullFile)
      )
        continue;
      let tids: number[] = entries.get(artboardEntry.file) ?? [];
      tids.includes(parsedPath.tid) || tids.push(parsedPath.tid);
      entries.set(artboardEntry.file, tids);
    }
  for (let tidList of entries.values())
    tidList.sort(
      (first: number, second: number): number => first - second,
    );
  let selectionKey: string = JSON.stringify([
      fullFile,
      ...[...entries].sort(
        ([fileA]: [string, number[]], [fileB]: [string, number[]]): number =>
          fileA < fileB ? -1 : fileA > fileB ? 1 : 0,
      ),
    ]),
    fullFileRef: { current: string | null } = (0, reactCollaborationPeerCursors.useRef)(
      fullFile,
    );
  fullFileRef.current = fullFile;
  let selectedTidsRef: { current: Map<string, number[]> } = (0, reactCollaborationPeerCursors.useRef)(
    entries,
  );
  selectedTidsRef.current = entries;
  let hasSelection: boolean = entries.size > 0,
    [measured, setMeasured]: [
      PeerMeasurement,
      (value: PeerMeasurement | ((previous: PeerMeasurement) => PeerMeasurement)) => void,
    ] = (0,
    reactCollaborationPeerCursors.useState)({
      // 初始没有测量对象；full 的类型为 string | null。
      full: null as string | null,
      rects: CollaborationSelectionPathsCache,
    }),
    currentRects = measured.full === fullFile
        ? measured.rects
        : CollaborationSelectionPathsCache,
    scheduleRefreshRef: { current: () => void } = (0, reactCollaborationPeerCursors.useRef)(
      (): void => {},
    );
  (0, reactCollaborationPeerCursors.useEffect)((): (() => void) | undefined => {
    if (!hasSelection) {
      setMeasured(
        (prev): PeerMeasurement =>
          prev.rects.size === 0
            ? prev
            : {
                full: prev.full,
                rects: CollaborationSelectionPathsCache,
              },
      );
      return;
    }
    let flag: boolean = false,
      isMeasuring: boolean = false,
      isRefreshQueued: boolean = false,
      lastRunAt: number = 0,
      refreshTimer: ReturnType<typeof setTimeout> | undefined,
      scheduleMeasure = (delayMs: number): void => {
        clearTimeout(refreshTimer);
        refreshTimer = setTimeout((): void => {
          measureRects();
        }, delayMs);
      },
      measureRects = async (): Promise<void> => {
        isMeasuring = true;
        isRefreshQueued = false;
        lastRunAt = Date.now();
        let targets: Map<string, number[]> = selectedTidsRef.current,
          activeFullFile: string | null = fullFileRef.current,
          measuredRects: PeerRectIndex = new Map();
        try {
          await Promise.all(
            [...targets].map(
              async ([file, tids]): Promise<void> => {
                let entry: ArtboardPreviewEntry | undefined = handlesRef.current.get(file),
                  handle =
                    entry?.isReady() && !entry.isBlocked()
                      ? createPreviewHandle(
                          entry.previewFrameRef.current,
                        )
                      : null;
                if (!handle) return;
                let rects: Rectangle[][] | null = await pickerPeerRects(
                  handle,
                  tids,
                  file === activeFullFile,
                );
                rects &&
                  measuredRects.set(
                    file,
                    new Map(
                      rects.map(
                        (rect: Rectangle[], index: number): [number, Rectangle[]] => [
                          tids[index],
                          rect,
                        ],
                      ),
                    ),
                  );
              },
            ),
          );
        } finally {
          isMeasuring = false;
          flag ||
            scheduleMeasure(
              isRefreshQueued
                ? selectionRefreshDirtyDelayMs
                : CollaborationSelectionPathsConstant,
            );
        }
        flag ||
          activeFullFile !== fullFileRef.current ||
          setMeasured((prev): PeerMeasurement => {
            let prevRects: PeerRectIndex =
                prev.full === activeFullFile
                  ? prev.rects
                  : CollaborationSelectionPathsCache,
              nextRects: PeerRectIndex = new Map();
            for (let file of selectedTidsRef.current.keys()) {
              let fileRects: Map<number, Rectangle[]> | undefined =
                measuredRects.get(file) ?? prevRects.get(file);
              fileRects && nextRects.set(file, fileRects);
            }
            return prev.full === activeFullFile &&
              JSON.stringify(
                [...prevRects].map(
                  ([file, rects]): [string, [number, Rectangle[]][]] => [
                    file,
                    [...rects],
                  ],
                ),
              ) ===
                JSON.stringify(
                  [...nextRects].map(
                    ([file, rects]): [string, [number, Rectangle[]][]] => [
                      file,
                      [...rects],
                    ],
                  ),
                )
              ? prev
              : {
                  full: activeFullFile,
                  rects: nextRects,
                };
          });
      };
    scheduleRefreshRef.current = (): void => {
      isMeasuring
        ? (isRefreshQueued = true)
        : scheduleMeasure(
            Math.max(
              0,
              Math.min(
                selectionRefreshDirtyDelayMs,
                lastRunAt + CollaborationSelectionPathsConstant - Date.now(),
              ),
            ),
          );
    };
    scheduleMeasure(0);
    return (): void => {
      flag = true;
      clearTimeout(refreshTimer);
      scheduleRefreshRef.current = (): void => {};
    };
  }, [hasSelection]);
  (0, reactCollaborationPeerCursors.useEffect)(
    (): void => scheduleRefreshRef.current(),
    [selectionKey],
  );
  let peerRings = resolvePeerElementSelections(
      visibleGroups,
      artboardsByName,
      currentRects,
      fullFile,
    ),
    ringsKey: string = JSON.stringify([...peerRings]),
    lastRingsKeyRef: { current: string | null } = (0, reactCollaborationPeerCursors.useRef)(
      null,
    );
  (0, reactCollaborationPeerCursors.useLayoutEffect)((): void => {
    ringsKey !== lastRingsKeyRef.current &&
      ((lastRingsKeyRef.current = ringsKey), store.set(peerRings));
  });
  (0, reactCollaborationPeerCursors.useEffect)(
    (): (() => void) => (): void => store.set(new Map()),
    [store],
  );
  return null;
}
function clipPeerRects(
  rects: readonly PeerRing[],
  scroll: { x: number; y: number },
  box: { w: number; h: number },
): PeerRing[] {
  return rects.flatMap((rect: PeerRing): PeerRing[] => {
    let left: number = Math.max(0, rect.x - scroll.x),
      top: number = Math.max(0, rect.y - scroll.y),
      right: number = Math.min(box.w, rect.x - scroll.x + rect.w),
      bottom: number = Math.min(box.h, rect.y - scroll.y + rect.h);
    return right <= left || bottom <= top
      ? []
      : [
          {
            ...rect,
            x: left,
            y: top,
            w: right - left,
            h: bottom - top,
          },
        ];
  });
}
function ArtboardPeerSelectionRings({
  store: store,
  file: file,
  box: box,
  scroll: scroll,
}: {
  store: PeerSelectionStore;
  file: string;
  box: { w: number; h: number };
  scroll: PageScrollStore;
}): ReactNode {
  useUiLocale();
  let entry: PeerRing[] | undefined = (0,
    reactCollaborationPeerCursors.useSyncExternalStore)(
      store.subscribe,
      store.get,
      store.get,
    ).get(file),
    scrollOffset = (0,
    reactCollaborationPeerCursors.useSyncExternalStore)(
      scroll.subscribe,
      (): { x: number; y: number } => scroll.get(file),
      (): { x: number; y: number } => scroll.get(file),
    ),
    clippedRects: PeerRing[] = entry ? clipPeerRects(entry, scrollOffset, box) : [];
  return clippedRects.length > 0 ? (
    <ViewportScale>
      {(scale: number): ReactNode => (
        <PeerSelectionRings rings={clippedRects} scale={scale} />
      )}
    </ViewportScale>
  ) : null;
}
export {
  ArtboardPeerSelectionRings,
  AZaZ0909AF21200Value,
  CanvasPeerSelectionRings,
  clipPeerRects,
  CollaborationSelectionPathsCache,
  CollaborationSelectionPathsConstant,
  CollaborationSelectionPathsItems,
  CollaborationSelectionPathsLimit,
  createPeerSelectionStore,
  encodeArtboardSelectionPath,
  encodedArtboardPathPattern,
  encodedElementPathPattern,
  jsxCollaborationSelectionPaths,
  normalizeSelectedArtboardPaths,
  parseSelectedElementPath,
  resolvePeerElementSelections,
  useCanvasPeerSelections,
};
export function installCollaborationSelectionPaths(): () => void {
  return () => {
    AZaZ0909AF21200Value = "(?:[A-Za-z0-9_.!~*'()-]|%[0-9A-F]{2}){1,200}";
    encodedArtboardPathPattern = new RegExp(
      "^" + AZaZ0909AF21200Value + "\\.dc\\.html$",
    );
    encodedElementPathPattern = new RegExp(
      "^" +
        AZaZ0909AF21200Value +
        "\\.dc\\.html#\\d{1,4}:\\d{1,2}(\\/\\d{1,2}){0,8}(@\\d{1,3})?$",
    );
    CollaborationSelectionPathsLimit = 220;
    jsxCollaborationSelectionPaths = toModuleNamespace(
      load_react_jsx_runtime(),
      1,
    );
    CollaborationSelectionPathsConstant = 1e3;
    selectionRefreshDirtyDelayMs = 150;
    CollaborationSelectionPathsItems = [];
    CollaborationSelectionPathsCache = new Map();
    CanvasPeerSelectionRings = (0, reactCollaborationPeerCursors.memo)(
      function ({ store: store, file: file }: { store: PeerSelectionStore; file: string }): ReactNode {
        let entry: PeerRing[] | undefined = (0,
        reactCollaborationPeerCursors.useSyncExternalStore)(
          store.subscribe,
          store.get,
          store.get,
        ).get(file);
        return entry && entry.length > 0 ? (
          <ViewportScale>
            {(scale: number): ReactNode => (
              <PeerSelectionRings rings={entry} scale={scale} />
            )}
          </ViewportScale>
        ) : null;
      },
    );
  };
}
