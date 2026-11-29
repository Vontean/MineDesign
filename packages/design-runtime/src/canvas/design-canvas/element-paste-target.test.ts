import { describe, expect, it } from "vitest";
import { selectedArtboardPasteTarget } from "./element-paste-target";

describe("selectedArtboardPasteTarget", () => {
  const boards = [{ file: "Main.dc.html", x: 10, y: 20, w: 200, h: 100 }];

  it("uses the center of the one explicitly selected artboard", () => {
    expect(selectedArtboardPasteTarget({ artboards: new Set(["Main.dc.html"]), elements: new Map(), notes: new Set() }, boards))
      .toEqual({ file: "Main.dc.html", x: 110, y: 70 });
  });

  it("uses the source artboard while copied elements remain selected", () => {
    expect(selectedArtboardPasteTarget({ artboards: new Set(), elements: new Map([["Main.dc.html", {}]]), notes: new Set() }, boards))
      .toEqual({ file: "Main.dc.html", x: 110, y: 70 });
  });

  it("requires one unambiguous selected or source artboard", () => {
    expect(selectedArtboardPasteTarget({ artboards: new Set(), elements: new Map(), notes: new Set() }, boards)).toBeNull();
    expect(selectedArtboardPasteTarget({ artboards: new Set(["Main.dc.html", "Other.dc.html"]), elements: new Map(), notes: new Set() }, boards)).toBeNull();
    expect(selectedArtboardPasteTarget({ artboards: new Set(), elements: new Map([["Main.dc.html", {}], ["Other.dc.html", {}]]), notes: new Set() }, boards)).toBeNull();
  });
});
