import { describe, expect, it } from "vitest";
import {
  artboardPlaceFragment,
  canvasPagePlaceFragment,
  prototypePlaceFragment,
  resolveCanvasPlaceAction,
  type CanvasPlaceAction,
} from "./navigation";

const manifest = {
  pages: [
    { id: "p1", name: "Page 1" },
    { id: "p2", name: "Page 2" },
  ],
  artboards: [
    { file: "home.html", page: "p1", is_interactive: true },
    { file: "detail.html", page: "p2" },
    { file: "loose.html", page: "p1", frameless: true },
  ],
};

describe("resolveCanvasPlaceAction", () => {
  it("未知或无法解析的位置返回 null（保持当前作品）", () => {
    const result = resolveCanvasPlaceAction("#unknown-fragment", manifest, {
      filling: null,
      plays: true,
      pageId: "p1",
      mayFocus: true,
      restoring: false,
    });
    expect(result).toBeNull();
  });

  it("覆盖 play、artboard、window、page 与 nothing 全部合法分支", () => {
    const play = resolveCanvasPlaceAction(prototypePlaceFragment("home.html"), manifest, {
      filling: null,
      plays: true,
      pageId: "p1",
      mayFocus: true,
      restoring: false,
    });
    expect(play).toEqual<CanvasPlaceAction>({
      do: "play",
      file: "home.html",
      page: "p1",
      lands: prototypePlaceFragment("home.html"),
    });

    const artboard = resolveCanvasPlaceAction(artboardPlaceFragment("detail.html"), manifest, {
      filling: null,
      plays: true,
      pageId: "p1",
      mayFocus: true,
      restoring: false,
    });
    expect(artboard).toEqual<CanvasPlaceAction>({
      do: "artboard",
      file: "detail.html",
      page: "p2",
      focus: true,
      camera: true,
      lands: artboardPlaceFragment("detail.html"),
    });

    const sameFullscreen = resolveCanvasPlaceAction(artboardPlaceFragment("home.html"), manifest, {
      filling: "home.html",
      plays: true,
      pageId: "p1",
      mayFocus: true,
      restoring: false,
    });
    expect(sameFullscreen).toEqual<CanvasPlaceAction>({
      do: "nothing",
      lands: prototypePlaceFragment("home.html"),
    });

    const switchWindow = resolveCanvasPlaceAction(artboardPlaceFragment("detail.html"), manifest, {
      filling: "home.html",
      plays: true,
      pageId: "p1",
      mayFocus: true,
      restoring: false,
    });
    expect(switchWindow).toEqual<CanvasPlaceAction>({
      do: "window",
      file: "detail.html",
      page: "p2",
      lands: prototypePlaceFragment("detail.html"),
    });

    const pageCanvas = resolveCanvasPlaceAction(canvasPagePlaceFragment("p2"), manifest, {
      filling: null,
      plays: true,
      pageId: "p1",
      mayFocus: true,
      restoring: true,
    });
    expect(pageCanvas).toEqual<CanvasPlaceAction>({
      do: "page",
      id: "p2",
      camera: false,
      lands: canvasPagePlaceFragment("p2"),
    });

    const samePageFullscreen = resolveCanvasPlaceAction(canvasPagePlaceFragment("p1"), manifest, {
      filling: "home.html",
      plays: true,
      pageId: "p1",
      mayFocus: true,
      restoring: false,
    });
    expect(samePageFullscreen).toEqual<CanvasPlaceAction>({
      do: "nothing",
      lands: prototypePlaceFragment("home.html"),
    });

    const otherPageFullscreen = resolveCanvasPlaceAction(canvasPagePlaceFragment("p2"), manifest, {
      filling: "home.html",
      plays: true,
      pageId: "p1",
      mayFocus: true,
      restoring: false,
    });
    expect(otherPageFullscreen).toEqual<CanvasPlaceAction>({
      do: "page",
      id: "p2",
      camera: true,
      lands: prototypePlaceFragment("detail.html"),
    });
  });
});
