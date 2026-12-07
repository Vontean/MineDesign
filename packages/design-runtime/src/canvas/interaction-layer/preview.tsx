import { chooseMountedPreviews } from "../preview-mounting";
import { distanceBetweenRects } from "../preview-mounting";
import { limitMountedPreviewPixels } from "../preview-mounting";
import { previewMountPriority } from "../preview-mounting";
import { previewScaleChanged } from "../preview-mounting";
import { recordVisiblePreviewTimes } from "../preview-mounting";
import type { Viewport } from "../viewport-store";
import type { Artboard } from "../../contracts/canvas";
import type { Rectangle } from "../../contracts/geometry";
import type { BoardSelection } from "../../editor/selection/canvas-selection";

/** 视图对象：最近一次渲染的相机与画板清单。 */
interface PreviewMountDeps {
  readonly getViewRect: () => Rectangle;
  readonly options: { phoneCanvasRunsNothing?: boolean };
  readonly phone: boolean;
  readonly activeGesturesRef: { current: Set<string> };
  readonly manifestRef: { current: { artboards: readonly Artboard[] } };
  readonly focusedFileRef: { current: string | null };
  readonly livePinsRef: { current: ReadonlySet<string> | null | undefined };
  readonly inUseFilesRef: { current: ReadonlySet<string> | null | undefined };
  readonly recentPreviewsRef: { current: readonly string[] };
  readonly maxInteractivePreviewCount: number;
  readonly maxMountedPreviewCount: number;
  readonly canEditCanvasRef: { current: boolean };
  readonly mountedFilesRef: { current: ReadonlySet<string> };
  readonly previewVisibleTimesRef: { current: Map<string, number> };
  readonly cachedViewRectRef: { current: Rectangle | null | undefined };
  readonly previewScaleRef: { current: number | null | undefined };
  readonly previewPickStateRef: { current: number | null };
  readonly hasFullscreenedRef: { current: boolean };
  readonly cameraRef: { current: { get(): Viewport } };
  readonly usesCameraPortal: boolean;
  readonly fullscreenFileRef: { current: string | null };
  readonly playingFileRef: { current: string | null };
  readonly selectionRef: { current: BoardSelection };
  readonly mountedPreviewsRef: { current: ReadonlySet<string> };
  readonly isWheelingRef: { current: boolean };
  readonly canvasRootRef: { current: HTMLElement | null };
}

/** 视口或缩放变化时运行：按画板与视口的距离、可见时长、像素预算和手机端限制，挑选需要保持挂载实时预览的画板集合。 */
export function pickMountedArtboardPreviews(deps: PreviewMountDeps, nowMs: number = performance.now()): Set<string> {
      let viewport: Rectangle = deps.getViewRect(),
        artboards: readonly Artboard[] = deps.manifestRef.current.artboards,
        isRelaxedMount: boolean = deps.fullscreenFileRef.current != null && deps.maxMountedPreviewCount > deps.maxInteractivePreviewCount;
      isRelaxedMount
        ? (deps.previewPickStateRef.current ??= Math.min(
            deps.maxMountedPreviewCount,
            Math.max(deps.maxInteractivePreviewCount, deps.mountedFilesRef.current.size + 1),
          ))
        : (deps.previewPickStateRef.current = null);
      if (deps.fullscreenFileRef.current == null && deps.hasFullscreenedRef.current) {
        deps.hasFullscreenedRef.current = false;
        for (let mountedFile of deps.mountedFilesRef.current)
          deps.previewVisibleTimesRef.current.set(mountedFile, nowMs);
      }
      let mountedFilesByPriority: string[] = isRelaxedMount
          ? artboards
              .filter(
                (board: Artboard): boolean =>
                  deps.mountedFilesRef.current.has(board.file),
              )
              .sort(
                (boardA: Artboard, boardB: Artboard): number =>
                  previewMountPriority(boardA, viewport) -
                  previewMountPriority(boardB, viewport),
              )
              .map((board: Artboard): string => board.file)
          : [],
        scale: number = deps.cameraRef.current.get().scale,
        isCameraIdle: boolean = !deps.isWheelingRef.current && deps.activeGesturesRef.current.size === 0,
        hasZoomChanged: boolean =
          !isRelaxedMount &&
          isCameraIdle &&
          previewScaleChanged(deps.previewScaleRef.current, scale);
      deps.canvasRootRef.current?.clientWidth &&
        !isRelaxedMount &&
        (recordVisiblePreviewTimes(
          deps.previewVisibleTimesRef.current,
          artboards,
          viewport,
          deps.cachedViewRectRef.current,
          nowMs,
        ),
        (deps.cachedViewRectRef.current = viewport),
        isCameraIdle && (deps.previewScaleRef.current = scale));
      let primaryFile: string | undefined = deps.recentPreviewsRef.current[0],
        primaryBoard: Artboard | undefined =
          primaryFile != null
            ? artboards.find(
                (board: Artboard): boolean => board.file === primaryFile,
              )
            : undefined,
        isPrimaryInViewport: boolean =
          primaryBoard != null &&
          distanceBetweenRects(primaryBoard, viewport) === 0;
      return chooseMountedPreviews({
        artboards: artboards,
        viewport: viewport,
        cap: deps.maxInteractivePreviewCount,
        // 没有额外上限时 pickState 为 null，与 MountedPreviewParams 的 undefined 等价。
        ceiling: isRelaxedMount ? deps.previewPickStateRef.current as number | undefined : deps.maxMountedPreviewCount,
        lastOnScreen: isRelaxedMount ? undefined : deps.previewVisibleTimesRef.current,
        now: nowMs,
        zoomed: hasZoomChanged,
        areaBudget: deps.usesCameraPortal
          ? deps.options.phoneCanvasRunsNothing === true
            ? 0
            : 15e5
          : undefined,
        required:
          deps.usesCameraPortal && deps.fullscreenFileRef.current == null
            ? limitMountedPreviewPixels(
                [...(deps.livePinsRef.current ?? [])],
                [
                  deps.canEditCanvasRef.current ? deps.focusedFileRef.current : null,
                  deps.playingFileRef.current,
                  ...(deps.inUseFilesRef.current ?? []),
                ],
                artboards,
                deps.options.phoneCanvasRunsNothing === true ? 0 : 15e5,
              )
            : [
                ...(deps.livePinsRef.current ?? []),
                deps.focusedFileRef.current,
                deps.fullscreenFileRef.current,
                deps.playingFileRef.current,
                isPrimaryInViewport && !(deps.phone && deps.fullscreenFileRef.current == null)
                  ? primaryFile
                  : null,
                ...(deps.inUseFilesRef.current ?? []),
                ...mountedFilesByPriority,
              ],
        recent:
          deps.usesCameraPortal && deps.fullscreenFileRef.current == null
            ? deps.recentPreviewsRef.current.slice(0, 1)
            : [
                ...deps.recentPreviewsRef.current,
                ...[
                  ...(deps.activeGesturesRef.current.has("marquee")
                    ? deps.mountedPreviewsRef.current
                    : deps.selectionRef.current.files),
                ].reverse(),
              ],
        current: deps.mountedFilesRef.current,
      });
    }
