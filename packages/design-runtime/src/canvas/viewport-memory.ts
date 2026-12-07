/** Restored application module; prepare first, initialize in original order. */
import { getDocumentStashKey } from "../platform/document-stash";
import { getEmbedContext } from "../platform/file-content";
import type { CanvasView } from "../contracts/geometry";

export interface ViewportScaleLimits {
  minScale: number;
  maxScale: number;
}
interface ViewportMemory {
  recall(expectedPage: string | undefined): CanvasView | undefined;
  remember(page: string, view: CanvasView): void;
}
var isFiniteNumber: (candidate?: unknown) => boolean;
var viewportScaleLimits: ViewportScaleLimits;
var createViewportMemoryValue: ViewportMemory;
var recallCanvasView: (expectedPage: string | undefined) => CanvasView | undefined;
var rememberCanvasView: (page: string, view: CanvasView) => void;
function getArtifactMemoryScope(): string {
  let pathname: string =
    typeof location === "undefined" ? "/" : location.pathname;
  return getDocumentStashKey(pathname).slice(
    getDocumentStashKey("").length,
  );
}
function createViewportMemory(getStorageKey: () => string, scaleLimits: ViewportScaleLimits): ViewportMemory {
  return {
    recall(expectedPage: string | undefined): CanvasView | undefined {
      try {
        let storedText: string | null = sessionStorage.getItem(getStorageKey());
        if (storedText === null) return;
        let storedView: unknown = JSON.parse(storedText);
        if (
          typeof storedView != "object" ||
          storedView === null ||
          !(
            "page" in storedView &&
            "x" in storedView &&
            "y" in storedView &&
            "scale" in storedView
          )
        )
          return;
        // 断言依据：上面已确认四个字段存在，x、y、scale 由 isFiniteNumber 校验为数字。
        let {
          page: storedPage,
          x: storedX,
          y: storedY,
          scale: storedScale,
        }: { page: string; x: number; y: number; scale: number } = storedView as { page: string; x: number; y: number; scale: number };
        return storedPage !== expectedPage ||
          !isFiniteNumber(storedX) ||
          !isFiniteNumber(storedY) ||
          !isFiniteNumber(storedScale) ||
          storedScale < scaleLimits.minScale ||
          storedScale > scaleLimits.maxScale
          ? undefined
          : {
              x: storedX,
              y: storedY,
              scale: storedScale,
            };
      } catch {
        return;
      }
    },
    remember(page: string, view: CanvasView): void {
      try {
        sessionStorage.setItem(
          getStorageKey(),
          JSON.stringify({
            page: page,
            x: view.x,
            y: view.y,
            scale: view.scale,
          }),
        );
      } catch {}
    },
  };
}
function getViewportMemoryScope(): string {
  let embedContext = getEmbedContext();
  return embedContext !== null
    ? "embed/" + embedContext.memoryScope
    : getArtifactMemoryScope();
}
export {
  createViewportMemory,
  createViewportMemoryValue,
  getArtifactMemoryScope,
  getViewportMemoryScope,
  isFiniteNumber,
  recallCanvasView,
  rememberCanvasView,
  viewportScaleLimits,
};
export function installCanvasViewportMemory(): () => void {
  return () => {
    isFiniteNumber = (candidate?: unknown): boolean =>
      typeof candidate == "number" && Number.isFinite(candidate);
    viewportScaleLimits = {
      minScale: 0.05,
      maxScale: 8,
    };
    createViewportMemoryValue = createViewportMemory(
      (): string => "design-view/" + getViewportMemoryScope(),
      viewportScaleLimits,
    );
    recallCanvasView = createViewportMemoryValue.recall;
    rememberCanvasView = createViewportMemoryValue.remember;
  };
}
