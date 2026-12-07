import { uiMessage } from '@minedesign/contracts/ui-messages';
/** Restored application module; prepare first, initialize in original order. */
import type { Dynamic } from "../runtime-types";
import { stableAnchorHash } from "../comments/anchor-codec";
import { designPageId } from "../platform/file-content";
import type { Artboard, CanvasLaunch } from "../contracts/canvas";

/** 导航只读取画板的文件与是否有外框。 */
interface NavigationBoardRef {
  file: string;
  frameless?: unknown;
}

/** 需要尺寸的画板（按面积挑选回退画板）。 */
interface NavigationBoardBox extends NavigationBoardRef {
  w: number;
  h: number;
}

/** 导航读取的作品清单。 */
interface NavigationManifest<Board> {
  artboards: readonly Board[];
  pages?: readonly { id: string }[];
  launch?: CanvasLaunch;
}

/** 位置片段解析结果。 */
type ParsedPlaceFragment =
  | { kind: "artboard"; file: string; play: boolean }
  | { kind: "page"; id: string };

/** 画布导航当前状态。 */
interface PlaceActionState {
  filling: string | null;
  plays: boolean;
  pageId: string;
  mayFocus: boolean;
  restoring: boolean;
}

/** 位置片段对应的导航动作。 */
type CanvasPlaceAction =
  | { do: "play"; file: string; page: string; lands: string }
  | { do: "artboard"; file: string; page: string; focus: boolean; camera: boolean; lands: string }
  | { do: "nothing"; lands: string }
  | { do: "window"; file: string; page: string; lands: string }
  | { do: "page"; id: string; camera: boolean; lands: string };

/** 启动时决定聚焦画板的输入。 */
interface LaunchState {
  manifest: NavigationManifest<NavigationBoardBox>;
  pageId: string;
  entryFile: string;
  embedded: boolean;
  laidOut: boolean;
  phoneCanvas: boolean;
  killedBefore: boolean;
  migrated: boolean;
  budget: number;
}

/** 当前位置片段读取的选区。 */
export interface PlaceSelection {
  artboards: Iterable<string>;
  elements: ReadonlyMap<string, unknown>;
  notes: ReadonlySet<string>;
}

const artboardFragmentPrefix: string = "artboard-";
const prototypeFragmentPrefix: string = "play-";
const canvasPageFragmentPrefix: string = "page-";
const artboardPlaceFragment: (file: string) => string = (file: string): string =>
  artboardFragmentPrefix + stableAnchorHash(file);
const prototypePlaceFragment: (file: string) => string = (file: string): string =>
  prototypeFragmentPrefix + stableAnchorHash(file);
const canvasPagePlaceFragment: (pageId: string) => string = (pageId: string): string =>
  canvasPageFragmentPrefix + stableAnchorHash(pageId);
const artboardPlaybackPlaceFragment: (file: string, isPlaying?: boolean) => string = (
  file: string,
  isPlaying?: boolean,
): string =>
  isPlaying ? prototypePlaceFragment(file) : artboardPlaceFragment(file);
const artboardNavigationGroupLabels: { prototypes: string; others: string } = {
  prototypes: "Prototypes",
  get others() { return uiMessage("canvas.navigation.staticArtboards"); },
};
function defaultPageArtboard<Board extends NavigationBoardRef>(
  manifest: NavigationManifest<Board>,
  pageId?: string,
): Board | undefined {
  let pageArtboards: Board[] = manifest.artboards.filter(
      (artboard: Board): boolean =>
        designPageId(artboard, manifest.pages) === pageId,
    ),
    launchFile: string | undefined =
      manifest.launch?.view === "focused" ? manifest.launch.file : undefined;
  return (
    pageArtboards.find((artboard: Board): boolean => artboard.file === launchFile) ??
    pageArtboards.find((artboard: Board): boolean => !artboard.frameless) ??
    pageArtboards[0]
  );
}
function phoneCanvasFallbackArtboard<Board extends NavigationBoardRef>(
  manifest: NavigationManifest<Board>,
  pageId: string,
  entryFile: string,
  laidOut?: boolean,
): Board | undefined {
  let entryArtboard: Board | undefined = manifest.artboards.find(
      (artboard: Board): boolean =>
        artboard.file === entryFile &&
        !artboard.frameless &&
        designPageId(artboard, manifest.pages) === pageId,
    ),
    preferredArtboard: Board | undefined =
      (laidOut ? undefined : entryArtboard) ?? defaultPageArtboard(manifest, pageId);
  return preferredArtboard?.frameless
    ? (entryArtboard ??
        manifest.artboards.find(
          (artboard: Board): boolean =>
            !artboard.frameless &&
            designPageId(artboard, manifest.pages) === pageId,
        ))
    : preferredArtboard;
}
function oversizedPhoneCanvasFallbackArtboard<Board extends NavigationBoardBox>(
  manifest: NavigationManifest<Board>,
  pageId: string,
  entryFile: string,
  areaBudget: number,
): Board | undefined {
  let pageArtboards: Board[] = manifest.artboards.filter(
    (artboard: Board): boolean =>
      !artboard.frameless &&
      designPageId(artboard, manifest.pages) === pageId,
  );
  if (
    !pageArtboards.some((artboard: Board): boolean => artboard.w * artboard.h <= areaBudget)
  )
    return (
      pageArtboards.find((artboard: Board): boolean => artboard.file === entryFile) ??
      pageArtboards[0]
    );
}
function initialFocusedArtboard(launchState: LaunchState): string | null {
  let {
      manifest: manifest,
      pageId: pageId,
      entryFile: entryFile,
    } = launchState,
    isLaidOutFocused: boolean | undefined = launchState.laidOut && manifest.launch?.view === "focused";
  if (launchState.phoneCanvas && launchState.killedBefore)
    return (
      phoneCanvasFallbackArtboard(manifest, pageId, entryFile, isLaidOutFocused)?.file ?? null
    );
  let phoneFallbackFile: string | null = launchState.phoneCanvas
    ? (oversizedPhoneCanvasFallbackArtboard(
        manifest,
        pageId,
        entryFile,
        launchState.budget,
      )?.file ?? null)
    : null;
  if (launchState.embedded) return phoneFallbackFile;
  let firstArtboardFile: string | null =
    (
      manifest.artboards.find(
        (artboard: NavigationBoardBox): boolean => artboard.file === entryFile,
      ) ?? manifest.artboards[0]
    )?.file ?? null;
  return launchState.laidOut
    ? manifest.launch?.view === "focused"
      ? manifest.launch.file
      : launchState.phoneCanvas
        ? phoneFallbackFile
        : launchState.migrated
          ? firstArtboardFile
          : null
    : firstArtboardFile;
}
function parseCanvasPlaceFragment(
  fragment: string,
  manifest: NavigationManifest<NavigationBoardRef>,
): ParsedPlaceFragment | undefined {
  let [fragmentHead = ""] = fragment.split(".", 1),
    matchedPrefix: string | undefined = [artboardFragmentPrefix, prototypeFragmentPrefix].find(
      (prefix: string): boolean => fragmentHead.startsWith(prefix),
    );
  if (matchedPrefix !== undefined) {
    let artboardHash: string = fragmentHead.slice(matchedPrefix.length),
      matchedArtboard = manifest.artboards.find(
        (artboard: NavigationBoardRef): boolean =>
          stableAnchorHash(artboard.file) === artboardHash,
      );
    return matchedArtboard
      ? {
          kind: "artboard",
          file: matchedArtboard.file,
          play: matchedPrefix === prototypeFragmentPrefix,
        }
      : undefined;
  }
  if (fragmentHead.startsWith(canvasPageFragmentPrefix)) {
    let pageHash: string = fragmentHead.slice(canvasPageFragmentPrefix.length),
      matchedPageId: string | undefined = [
        "",
        ...(manifest.pages ?? []).map((page: { id: string }): string => page.id),
      ].find(
        (pageId: string): boolean =>
          stableAnchorHash(pageId) === pageHash,
      );
    return matchedPageId === undefined
      ? undefined
      : {
          kind: "page",
          id: matchedPageId,
        };
  }
}
function currentCanvasPlaceFragment(
  selection: PlaceSelection,
  focusedFile: string | null,
  pageId: string,
  playing: boolean,
): string {
  if (focusedFile !== null)
    return artboardPlaybackPlaceFragment(focusedFile, playing);
  let selectedFiles: Set<string> = new Set([
      ...selection.artboards,
      ...selection.elements.keys(),
    ]),
    singleFile: string | undefined =
      selectedFiles.size === 1 && selection.notes.size === 0
        ? [...selectedFiles][0]
        : undefined;
  return singleFile !== undefined
    ? artboardPlaceFragment(singleFile)
    : canvasPagePlaceFragment(pageId);
}
// 保留动态类型（spec 例外，经用户确认）：place-navigation.ts 在函数声明 applyPlaceAction 里使用结果，TypeScript 不在函数声明中保留 do 的收窄；改成箭头函数会改变编译产物。
function resolveCanvasPlaceAction(
  fragment: string,
  manifest: NavigationManifest<NavigationBoardRef>,
  state: PlaceActionState,
): Dynamic {
  let parsed: ParsedPlaceFragment | undefined = parseCanvasPlaceFragment(fragment, manifest);
  if (parsed === undefined) return null;
  let artboard: NavigationBoardRef | undefined =
      parsed.kind === "artboard"
        ? manifest.artboards.find(
            (candidate: NavigationBoardRef): boolean => candidate.file === parsed.file,
          )
        : undefined,
    shouldMoveCamera: boolean = state.restoring !== true;
  if (
    artboard &&
    state.filling === null &&
    state.plays &&
    parsed.kind === "artboard" &&
    parsed.play &&
    artboard.frameless !== true
  )
    return {
      do: "play",
      file: artboard.file,
      page: designPageId(artboard, manifest.pages),
      lands: prototypePlaceFragment(artboard.file),
    };
  if (artboard && state.filling === null)
    return {
      do: "artboard",
      file: artboard.file,
      page: designPageId(artboard, manifest.pages),
      focus: state.mayFocus && artboard.frameless !== true,
      camera: shouldMoveCamera,
      lands: artboardPlaceFragment(artboard.file),
    };
  if (artboard && artboard.frameless !== true) {
    let playbackFragment: string = artboardPlaybackPlaceFragment(
      artboard.file,
      state.plays,
    );
    return artboard.file === state.filling
      ? {
          do: "nothing",
          lands: playbackFragment,
        }
      : {
          do: "window",
          file: artboard.file,
          page: designPageId(artboard, manifest.pages),
          lands: playbackFragment,
        };
  }
  let targetPageId: string = artboard
    ? designPageId(artboard, manifest.pages)
    : parsed.kind === "page" && parsed.id !== ""
      ? parsed.id
      : (manifest.pages?.[0]?.id ?? "");
  if (state.filling === null)
    return {
      do: "page",
      id: targetPageId,
      camera: shouldMoveCamera,
      lands: canvasPagePlaceFragment(targetPageId),
    };
  if (targetPageId === state.pageId)
    return {
      do: "nothing",
      lands: artboardPlaybackPlaceFragment(state.filling, state.plays),
    };
  let defaultArtboard: NavigationBoardRef | undefined = defaultPageArtboard(manifest, targetPageId);
  return {
    do: "page",
    id: targetPageId,
    camera: shouldMoveCamera,
    lands: defaultArtboard
      ? artboardPlaybackPlaceFragment(defaultArtboard.file, state.plays)
      : canvasPagePlaceFragment(targetPageId),
  };
}
function prototypeFileFromPlaceFragment(
  fragment: string,
  manifest: NavigationManifest<NavigationBoardRef>,
): string | null {
  let parsed: ParsedPlaceFragment | undefined = parseCanvasPlaceFragment(fragment, manifest);
  return parsed?.kind !== "artboard" ||
    !parsed.play ||
    manifest.artboards.find(
      (artboard: NavigationBoardRef): boolean => artboard.file === parsed.file,
    )?.frameless === true
    ? null
    : parsed.file;
}
function sortArtboardsInReadingOrder(artboards: readonly Artboard[]): Artboard[] {
  let sortedArtboards: Artboard[] = [...artboards].sort(
      (first: Artboard, second: Artboard): number =>
        first.y - second.y || first.x - second.x,
    ),
    orderedArtboards: Artboard[] = [],
    currentRow: Artboard[] = [];
  for (let artboard of sortedArtboards) {
    let rowAnchor: Artboard | undefined = currentRow[0];
    rowAnchor !== undefined &&
      artboard.y >= rowAnchor.y + rowAnchor.h / 2 &&
      (orderedArtboards.push(
        ...currentRow.sort(
          (first: Artboard, second: Artboard): number =>
            first.x - second.x,
        ),
      ),
      (currentRow = []));
    currentRow.push(artboard);
  }
  orderedArtboards.push(
    ...currentRow.sort(
      (first: Artboard, second: Artboard): number => first.x - second.x,
    ),
  );
  return orderedArtboards;
}
function groupNavigableArtboards(artboards: readonly Artboard[]): { prototypes: Artboard[]; others: Artboard[] } {
  let navigableArtboards: Artboard[] = sortArtboardsInReadingOrder(
    artboards.filter((artboard: Artboard): boolean => artboard.frameless !== true),
  );
  return {
    prototypes: navigableArtboards.filter(
      (artboard: Artboard): boolean => artboard.is_interactive === true,
    ),
    others: navigableArtboards.filter(
      (artboard: Artboard): boolean => artboard.is_interactive !== true,
    ),
  };
}
export {
  artboardFragmentPrefix,
  artboardNavigationGroupLabels,
  artboardPlaceFragment,
  artboardPlaybackPlaceFragment,
  canvasPageFragmentPrefix,
  canvasPagePlaceFragment,
  currentCanvasPlaceFragment,
  defaultPageArtboard,
  groupNavigableArtboards,
  initialFocusedArtboard,
  oversizedPhoneCanvasFallbackArtboard,
  parseCanvasPlaceFragment,
  phoneCanvasFallbackArtboard,
  prototypeFileFromPlaceFragment,
  prototypeFragmentPrefix,
  prototypePlaceFragment,
  resolveCanvasPlaceAction,
  sortArtboardsInReadingOrder,
};
