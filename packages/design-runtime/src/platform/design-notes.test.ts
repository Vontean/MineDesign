import { describe, expect, it } from "vitest";
import {
  designNotesForArtboard,
  isDesignNote,
  normalizeDesignNoteSpec,
  pruneDesignNoteBoards,
  sortArtboardsByProximity,
  toggleDesignNoteBoard,
} from "./design-notes";

describe("normalizeDesignNoteSpec", () => {
  it("只接受对象，画板去重并丢掉非字符串", () => {
    expect(normalizeDesignNoteSpec({ boards: ["a.dc.html", "a.dc.html", 3, "", "b.dc.html"] }))
      .toEqual({ boards: ["a.dc.html", "b.dc.html"] });
    expect(normalizeDesignNoteSpec({})).toEqual({ boards: [] });
    expect(normalizeDesignNoteSpec(true)).toBeUndefined();
    expect(normalizeDesignNoteSpec(["a.dc.html"])).toBeUndefined();
    expect(normalizeDesignNoteSpec(undefined)).toBeUndefined();
  });
});

describe("designNotesForArtboard", () => {
  const notes = [
    { id: "low", y: 300, x: 0, text: "", spec: { boards: ["a.dc.html", "b.dc.html"] } },
    { id: "plain", y: 0, x: 0, text: "" },
    { id: "top", y: 10, x: 50, text: "", spec: { boards: ["a.dc.html"] } },
    { id: "other", y: 0, x: 0, text: "", spec: { boards: ["b.dc.html"] } },
    { id: "title", kind: "title1", y: 0, x: 0, text: "", spec: { boards: ["a.dc.html"] } },
  ];

  it("只列出关联到这块画板的说明，按先上后下排列；同一条说明可出现在多块画板下", () => {
    expect(designNotesForArtboard(notes, "a.dc.html").map(({ id }) => id)).toEqual(["top", "low"]);
    expect(designNotesForArtboard(notes, "b.dc.html").map(({ id }) => id)).toEqual(["other", "low"]);
    expect(designNotesForArtboard(notes, "c.dc.html")).toEqual([]);
    expect(designNotesForArtboard(undefined, "a.dc.html")).toEqual([]);
  });

  it("普通便签和标题不算说明", () => {
    expect(isDesignNote(notes[1])).toBe(false);
    expect(isDesignNote(notes[4])).toBe(false);
  });
});

describe("pruneDesignNoteBoards", () => {
  it("去掉已删除的画板；没有变化时返回同一个数组", () => {
    const notes = [{ id: "n", text: "", spec: { boards: ["a.dc.html", "gone.dc.html"] } }];
    expect(pruneDesignNoteBoards(notes, new Set(["a.dc.html"]))[0]!.spec).toEqual({ boards: ["a.dc.html"] });
    const kept = pruneDesignNoteBoards(notes, new Set(["a.dc.html", "gone.dc.html"]));
    expect(kept).toBe(notes);
  });
});

describe("toggleDesignNoteBoard", () => {
  it("添加时排在后面，再次切换时移除", () => {
    const added = toggleDesignNoteBoard({ boards: ["a.dc.html"] }, "b.dc.html");
    expect(added).toEqual({ boards: ["a.dc.html", "b.dc.html"] });
    expect(toggleDesignNoteBoard(added, "a.dc.html")).toEqual({ boards: ["b.dc.html"] });
  });
});

describe("sortArtboardsByProximity", () => {
  it("按边缘最短距离排序，正上方画板优先于同距离的左右/下方画板", () => {
    const note = { x: 100, y: 640, w: 300, h: 160 };
    const boards = [
      { id: "far", x: 900, y: 0, w: 400, h: 580 },
      { id: "below", x: 100, y: 860, w: 300, h: 400 },
      { id: "right", x: 460, y: 640, w: 300, h: 400 },
      { id: "above", x: 0, y: 0, w: 400, h: 580 },
    ];
    expect(sortArtboardsByProximity(note, boards).map((item) => item.id)).toEqual([
      "above",
      "below",
      "right",
      "far",
    ]);
  });
});
