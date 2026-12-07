/** Restored application module; prepare first, initialize in original order. */
import type { CanvasView } from "../contracts/geometry";
import type {
  FindCameraGlide,
  FindNavigationOrigin,
  FindReturnToScopeState,
} from "../contracts/find";
import { isCompatibleFindCameraGlide } from "./canvas-adapter";

function findReturnToScope(
  state: FindReturnToScopeState,
): "page" | "canvas" | "fit" {
  return state.crossPage
    ? "page"
    : state.findShowed === null
      ? "canvas"
      : isCompatibleFindCameraGlide(state.now, {
            from: state.findShowed,
            to: state.findShowed,
          }) ||
          (state.glide !== null &&
            isCompatibleFindCameraGlide(state.now, state.glide))
        ? "fit"
        : "canvas";
}
function createFindNavigationOriginTracker(): FindNavigationOrigin {
  let value: { page: string; view: CanvasView } | null = null;
  return {
    showedPage(page: string, view: CanvasView): void {
      value = {
        page: page,
        view: view,
      };
    },
    pageIs(page: string): void {
      value !== null && value.page !== page && (value = null);
    },
    pansFrom(now: CanvasView, glide: FindCameraGlide | null): void {
      value !== null &&
        findReturnToScope({
          crossPage: false,
          findShowed: value.view,
          glide: glide,
          now: now,
        }) === "canvas" &&
        (value = null);
    },
    opensWindow(
      page: string,
      crossPage: boolean,
      now: CanvasView,
      glide: FindCameraGlide | null,
    ): "page" | "canvas" | "fit" {
      return findReturnToScope({
        crossPage: crossPage,
        findShowed:
          value !== null && value.page === page ? value.view : null,
        glide: glide,
        now: now,
      });
    },
  };
}
export {
  createFindNavigationOriginTracker,
  findReturnToScope,
};
