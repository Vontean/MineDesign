import { uiMessage } from '@minedesign/contracts/ui-messages';
import { useUiLocale } from '../ui-locale.ts';
/** Restored application module; prepare first, initialize in original order. */
import { ArtboardFrame } from "../canvas/artboard-frame";
import { markCaptureFramesReady } from "../canvas/frame-readiness";
import { load_react, load_react_jsx_runtime } from "../dependencies";
import { EditorChromeRoot } from "../editor/chrome/root";
import { EditorToastProvider } from "../editor/chrome/toast";
import { toModuleNamespace, type ModuleNamespace } from "../module-helpers";
import { isLoadingArtboardHtml } from "../platform/design-document-adapter";
import { artboardRadiusCss, canvasMetadataFile, designPageContents, designPageId, isArtboardFile, parseCanvasMetadata, primaryDesignFile } from "../platform/file-content";
import type { Artboard } from "../contracts/canvas";
import type { ApplicationBootDocument } from "../contracts/application-boot";
import type { RuntimeAssets } from "../preview/runtime-loading";

/** 封面显示的画板尺寸与缩放。 */
interface CoverBounds {
  left: number;
  top: number;
  w: number;
  h: number;
  scale: number;
}
/** 封面选中的画板与是否为快照封面。 */
interface CoverSelection {
  boards: Artboard[];
  snapshot: boolean;
}
/** 封面读取的作品内容。 */
interface CoverContent {
  files: Record<string, string>;
}
/** 封面画板组件：完整画板道具的子集即可渲染。 */
type CoverBoardComponent = {
  bivarianceHack(props: Partial<import("react").ComponentProps<typeof ArtboardFrame>>): React.ReactNode;
}["bivarianceHack"];

var ReactCover: ModuleNamespace<typeof import("react")>;
var MAX_COVER_ARTBOARDS: number;
var COVER_VIEWPORT_PADDING: number;
var COVER_ASPECT_LIMITS: { narrow: number; wide: number };
var coverJsxRuntime: ModuleNamespace<typeof import("react/jsx-runtime")>;
var ignoreCoverCallback: () => void;
var COVER_PAINT_TIMEOUT_MS: number;
function computeCoverBounds(
  boards: readonly Artboard[],
  viewportWidth: number,
  viewportHeight: number,
): CoverBounds {
  let left: number = Math.min(
      ...boards.map((board: Artboard): number => board.x),
    ),
    top: number = Math.min(
      ...boards.map((board: Artboard): number => board.y),
    ),
    width: number =
      Math.max(
        ...boards.map((board: Artboard): number => board.x + board.w),
      ) - left,
    height: number =
      Math.max(
        ...boards.map((board: Artboard): number => board.y + board.h),
      ) - top,
    availableWidth: number = Math.min(
      viewportWidth - 2 * COVER_VIEWPORT_PADDING,
      viewportHeight * COVER_ASPECT_LIMITS.narrow,
    ),
    availableHeight: number = Math.min(
      viewportHeight - 2 * COVER_VIEWPORT_PADDING,
      viewportWidth / COVER_ASPECT_LIMITS.wide,
    );
  return {
    left: left,
    top: top,
    w: width,
    h: height,
    scale:
      availableWidth > 0 && availableHeight > 0 && width > 0 && height > 0
        ? Math.min(availableWidth / width, availableHeight / height)
        : 0,
  };
}
function selectCoverArtboard(content: CoverContent): Artboard | undefined {
  let manifest = parseCanvasMetadata(
      content.files[canvasMetadataFile] ?? null,
      content.files,
    ),
    hasContent = (board: Artboard): boolean =>
      !isLoadingArtboardHtml(content.files[board.file] ?? ""),
    coverBoard: Artboard | undefined = manifest.artboards.find(
      (board: Artboard): boolean => board.file === manifest.cover,
    );
  return coverBoard !== undefined && hasContent(coverBoard)
    ? coverBoard
    : (manifest.artboards.find(
        (board: Artboard): boolean => !board.frameless && hasContent(board),
      ) ?? manifest.artboards.find(hasContent));
}
function selectCoverSnapshotBoards(content: CoverContent): Artboard[] | undefined {
  let manifest = parseCanvasMetadata(
    content.files[canvasMetadataFile] ?? null,
    content.files,
  );
  if (manifest.cover !== undefined) return;
  let isSnapshotBoard = (board: Artboard): boolean =>
      !board.frameless &&
      !isLoadingArtboardHtml(content.files[board.file] ?? ""),
    firstBoard: Artboard | undefined = manifest.artboards.find(isSnapshotBoard);
  if (firstBoard === undefined) return;
  let boardsForPage = (pageId: string): Artboard[] =>
      designPageContents(manifest, pageId)
        .artboards.filter(isSnapshotBoard)
        .slice(0, MAX_COVER_ARTBOARDS),
    launchFile: string | null =
      manifest.launch?.view === "focused"
        ? manifest.launch.file
        : primaryDesignFile(content),
    launchBoard: Artboard | undefined = manifest.artboards.find(
      (board: Artboard): boolean => board.file === launchFile,
    ),
    launchPage: string | undefined =
      manifest.launch?.view === "canvas" && manifest.launch.page !== undefined
        ? manifest.launch.page
        : launchBoard !== undefined
          ? designPageId(launchBoard, manifest.pages)
          : undefined,
    pageBoards: Artboard[] =
      launchPage !== undefined ? boardsForPage(launchPage) : [];
  return pageBoards.length > 0
    ? pageBoards
    : boardsForPage(designPageId(firstBoard, manifest.pages));
}
function selectDesignCover(
  content: CoverContent,
  allowSnapshot: boolean = true,
): CoverSelection | undefined {
  let snapshotBoards: Artboard[] | undefined = allowSnapshot
    ? selectCoverSnapshotBoards(content)
    : undefined;
  if (snapshotBoards !== undefined)
    return {
      boards: snapshotBoards,
      snapshot: true,
    };
  let coverBoard: Artboard | undefined = selectCoverArtboard(content);
  return coverBoard !== undefined
    ? {
        boards: [coverBoard],
        snapshot: false,
      }
    : undefined;
}
function DesignCover({
  doc: doc,
  assets: assets,
  maySnapshot = true,
  Board = ArtboardFrame,
}: {
  doc: ApplicationBootDocument;
  assets: RuntimeAssets;
  maySnapshot?: boolean;
  Board?: CoverBoardComponent;
}): React.ReactNode {
  useUiLocale();
  let exitGuardRef = (0, ReactCover.useRef)(null),
    textEditOpenRef = (0, ReactCover.useRef)(null),
    settleSessionRef = (0, ReactCover.useRef)(null),
    actionsRef = (0, ReactCover.useRef)(null),
    content: CoverContent = (0, ReactCover.useSyncExternalStore)(
      (0, ReactCover.useCallback)(
        (onChange: () => void): (() => void) => doc.subscribe((): void => onChange()),
        [doc],
      ),
      (): CoverContent => doc.content(),
    ),
    isLoaded: boolean = (0, ReactCover.useSyncExternalStore)(
      (0, ReactCover.useCallback)(
        (onChange: () => void): (() => void) =>
          "subscribeLoad" in doc
            ? doc.subscribeLoad(onChange)
            : (): void => {},
        [doc],
      ),
      (): boolean => !("loadState" in doc) || doc.loadState() === "live",
    );
  (0, ReactCover.useEffect)((): void => {
    let value: string = doc.title();
    value !== "" &&
      value !== document.title &&
      (document.title = value);
  }, [doc, content]);
  let coverRef: { current: CoverSelection | undefined } = (0, ReactCover.useRef)(undefined);
  isLoaded &&
    coverRef.current === undefined &&
    (coverRef.current = selectDesignCover(content, maySnapshot));
  let hasCover: boolean = coverRef.current !== undefined,
    boards: Artboard[] = coverRef.current?.boards ?? [],
    isSnapshot: boolean = coverRef.current?.snapshot ?? false,
    hasArtboards: boolean = Object.keys(content.files).some(
      isArtboardFile,
    ),
    [paintStates, setPaintStates] = (0, ReactCover.useState)(
      (): Map<string, "painted" | "failed"> => new Map(),
    ),
    onBoardPainted = (0, ReactCover.useCallback)(
      (file: string): void =>
        setPaintStates(
          (previousStates: Map<string, "painted" | "failed">): Map<string, "painted" | "failed"> =>
            previousStates.get(file) === "painted"
              ? previousStates
              : new Map(previousStates).set(file, "painted"),
        ),
      [],
    ),
    onBoardBlocked = (0, ReactCover.useCallback)(
      (file: string, isBlocked?: boolean): void => {
        isBlocked &&
          setPaintStates(
            (previousStates: Map<string, "painted" | "failed">): Map<string, "painted" | "failed"> =>
              previousStates.get(file) === "failed"
                ? previousStates
                : new Map(previousStates).set(file, "failed"),
          );
      },
      [],
    ),
    hasPaintedBoard: boolean = [...paintStates.values()].includes("painted"),
    [paintTimeoutElapsed, setPaintTimeoutElapsed] = (0,
    ReactCover.useState)(false);
  (0, ReactCover.useEffect)((): (() => void) | undefined => {
    if (!hasCover) return;
    let value = setTimeout(
      (): void => setPaintTimeoutElapsed(true),
      COVER_PAINT_TIMEOUT_MS,
    );
    return (): void => clearTimeout(value);
  }, [hasCover]);
  let thumbnailReady: boolean = hasCover
    ? paintStates.size >= boards.length ||
      (paintTimeoutElapsed && hasPaintedBoard)
    : isLoaded && !hasArtboards;
  (0, ReactCover.useEffect)((): void => {
    thumbnailReady &&
      requestAnimationFrame(
        (): void => markCaptureFramesReady(),
      );
  }, [thumbnailReady]);
  let renderBoard = (board: Artboard): React.ReactNode =>
      (() => {
        const _Component = Board;
        const _props = {
          file: board.file,
          displayTitle: board.title ?? board.file,
          assets: assets,
          doc: doc,
          focused: false,
          editable: false,
          panelMounted: false,
          frameArmed: true,
          expanded: true,
          onReadyGen: onBoardPainted,
          onBlockedChange: onBoardBlocked,
          onHandle: ignoreCoverCallback,
          onPreviewDropNotice: ignoreCoverCallback,
          onSessionDirtyChange: ignoreCoverCallback,
          onUndoStack: ignoreCoverCallback,
          exitGuardRef: exitGuardRef,
          textEditOpenRef: textEditOpenRef,
          settleSessionRef: settleSessionRef,
          actionsRef: actionsRef,
        } as const;
        const _key = board.file;
        return <_Component key={_key} {..._props} />;
      })(),
    firstBoard: Artboard | undefined = boards[0];
  return (
    <EditorChromeRoot>
      <EditorToastProvider>
        {isSnapshot ? (<CanvasSnapshotCover
            boards={boards}
            veiled={!hasPaintedBoard}
            empty={(board: Artboard): boolean =>
              paintStates.get(board.file) !== "painted"
            }
          >
            {renderBoard}
          </CanvasSnapshotCover>) : (<SingleArtboardCover
            w={firstBoard?.w}
            h={firstBoard?.h}
            veiled={firstBoard !== undefined && !hasPaintedBoard}
          >
            {firstBoard !== undefined ? (renderBoard(firstBoard)) : (null)}
          </SingleArtboardCover>)}
      </EditorToastProvider>
    </EditorChromeRoot>
  );
}
function SingleArtboardCover({
  w: width,
  h: height,
  veiled: veiled,
  children: children,
}: {
  w?: number;
  h?: number;
  veiled: boolean;
  children: React.ReactNode;
}): React.ReactNode {
  useUiLocale();
  let containerRef: { current: HTMLDivElement | null } = (0, ReactCover.useRef)(null),
    [scale, setScale] = (0, ReactCover.useState)(1);
  (0, ReactCover.useLayoutEffect)((): (() => void) | undefined => {
    let current = containerRef.current;
    if (!current || width === undefined || height === undefined) return;
    let callback = (): void =>
      setScale(
        Math.max(
          current.clientWidth / width,
          current.clientHeight / height,
        ) || 1,
      );
    callback();
    let observer = new ResizeObserver(callback);
    observer.observe(current);
    return (): void => observer.disconnect();
  }, [width, height]);
  return (
    <div
      ref={containerRef}
      data-design-cover={""}
      className={
        "fixed inset-0 flex items-start justify-center overflow-clip bg-om-bg-canvas"
      }
    >
      {width === undefined || height === undefined ? (children) : (<div
          style={{
            width: width * scale,
            height: height * scale,
            flex: "none",
          }}
        >
          <div
            className={"relative flex flex-col overflow-hidden bg-white"}
            style={{
              width: width,
              height: height,
              transform: "scale(" + String(scale) + ")",
              transformOrigin: "top left",
            }}
          >
            {children}
          </div>
        </div>)}
      {veiled ? (<div
          data-design-cover-veil={""}
          className={"absolute inset-0 bg-om-bg-canvas"}
        />) : (null)}
    </div>
  );
}
function CanvasSnapshotCover({
  boards: boards,
  veiled: veiled,
  empty: isEmptyBoard,
  children: renderBoard,
}: {
  boards: Artboard[];
  veiled: boolean;
  empty: (board: Artboard) => boolean;
  children: (board: Artboard) => React.ReactNode;
}): React.ReactNode {
  useUiLocale();
  let containerRef: { current: HTMLDivElement | null } = (0, ReactCover.useRef)(null),
    [viewport, setViewport] = (0, ReactCover.useState)({
      w: 0,
      h: 0,
    });
  (0, ReactCover.useLayoutEffect)((): (() => void) | undefined => {
    let current = containerRef.current;
    if (!current) return;
    let callback = (): void =>
      setViewport({
        w: current.clientWidth,
        h: current.clientHeight,
      });
    callback();
    let observer = new ResizeObserver(callback);
    observer.observe(current);
    return (): void => observer.disconnect();
  }, []);
  let {
      left: left,
      top: top,
      w: width,
      h: height,
      scale: scale,
    } = computeCoverBounds(boards, viewport.w, viewport.h),
    borderShadow: string =
      "0 0 0 " + String(scale > 0 ? 1 / scale : 0) + "px var(--cds-border)";
  return (
    <div
      ref={containerRef}
      data-design-cover={""}
      className={
        "fixed inset-0 flex items-center justify-center overflow-clip bg-om-bg-canvas"
      }
    >
      <div
        style={{
          width: width * scale,
          height: height * scale,
          flex: "none",
        }}
      >
        <div
          className={"relative"}
          style={{
            width: width,
            height: height,
            transform: "scale(" + String(scale) + ")",
            transformOrigin: "top left",
          }}
        >
          {boards.map(
            (board: Artboard): React.ReactNode =>
              (() => {
                const BoardElement = "div";
                const boardProps = {
                  className:
                    "absolute isolate flex flex-col overflow-hidden bg-white",
                  style: {
                    left: board.x - left,
                    top: board.y - top,
                    width: board.w,
                    height: board.h,
                    boxShadow: borderShadow,
                    borderRadius: artboardRadiusCss(
                      board.radius,
                    ),
                  },
                  children: [
                    renderBoard(board),
                    isEmptyBoard(board) ? (
                      <div
                        data-design-cover-empty={""}
                        className={"absolute inset-0 z-20 bg-om-bg-canvas"}
                      />
                    ) : null,
                  ],
                } as const;
                const boardKey = board.file;
                return <BoardElement key={boardKey} {...boardProps} />;
              })(),
          )}
        </div>
      </div>
      {veiled ? (<div
          data-design-cover-veil={""}
          className={"absolute inset-0 bg-om-bg-canvas"}
        />) : (null)}
    </div>
  );
}
export {
  CanvasSnapshotCover,
  computeCoverBounds,
  COVER_ASPECT_LIMITS,
  COVER_PAINT_TIMEOUT_MS,
  COVER_VIEWPORT_PADDING,
  coverJsxRuntime,
  DesignCover,
  ignoreCoverCallback,
  MAX_COVER_ARTBOARDS,
  ReactCover,
  selectCoverArtboard,
  selectCoverSnapshotBoards,
  selectDesignCover,
  SingleArtboardCover,
};
export function installApplicationDesignCover(): () => void {
  return () => {
    ReactCover = toModuleNamespace(load_react(), 1);
    MAX_COVER_ARTBOARDS = 24;
    COVER_VIEWPORT_PADDING = 24;
    COVER_ASPECT_LIMITS = {
      narrow: 1.5,
      wide: 2.5,
    };
    coverJsxRuntime = toModuleNamespace(
      load_react_jsx_runtime(),
      1,
    );
    ignoreCoverCallback = (): void => {};
    COVER_PAINT_TIMEOUT_MS = 6e3;
  };
}
