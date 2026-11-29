import { describe, expect, it } from "vitest";
import { resolveElementPasteTarget, type ElementPastePointer } from "./element-paste-target";

const boards = [
  { file: "Main.dc.html", x: 10, y: 20, w: 200, h: 100 },
  { file: "Other.dc.html", x: 240, y: 20, w: 120, h: 100 },
];
const camera = { x: -30, y: 40, scale: 2 };
const viewport = { w: 800, h: 600, top: 40 };
const main = { file: "Main.dc.html", x: 56, y: 32 };
const other = { file: "Other.dc.html", x: 255, y: 45 };

function resolve(artboards: string[], elements: string[], pointer: ElementPastePointer | null) {
  const selection = { artboards: new Set(artboards), elements: new Map(elements.map(file => [file, [1, 2]])) };
  return resolveElementPasteTarget(selection, boards, pointer, camera, viewport);
}

describe("resolveElementPasteTarget", () => {
  it("prefers the one selected artboard to the pointer", () => {
    expect(resolve(["Main.dc.html"], [], other)).toEqual(
      { file: "Main.dc.html", x: 110, y: 70, placement: "selection" },
    );
  });

  it("prefers the shared artboard of selected elements", () => {
    expect(resolve([], ["Main.dc.html"], other)).toEqual(
      { file: "Main.dc.html", x: 110, y: 70, placement: "selection" },
    );
  });

  it("uses the pointer on an artboard if nothing identifies one destination", () => {
    const expected = { ...main, placement: "pointer" };
    expect(resolve([], [], main)).toEqual(expected);
    expect(resolve(["Main.dc.html", "Other.dc.html"], [], main)).toEqual(expected);
    expect(resolve([], ["Main.dc.html", "Other.dc.html"], main)).toEqual(expected);
  });

  it("creates an artboard at the pointer on blank canvas or an annotation", () => {
    expect(resolve([], [], { x: 200, y: 400, file: null })).toEqual(
      { file: null, x: 200, y: 400, placement: "new" },
    );
    expect(resolve([], [], { ...main, overAnnotation: true })).toEqual(
      { file: null, x: main.x, y: main.y, placement: "new" },
    );
  });

  it("uses the midpoint of the visible world bounds without a canvas pointer", () => {
    expect(resolve([], [], null)).toEqual({ file: null, x: 170, y: 200, placement: "new" });
  });
});
