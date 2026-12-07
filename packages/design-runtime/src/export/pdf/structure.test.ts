import { describe, expect, it } from "vitest";
import { buildPdfStructureTree, collectPdfStructureRoles } from "./structure";

describe("collectPdfStructureRoles", () => {
  it("有标记内容的标题按出现顺序连续编号", () => {
    const pages = [{ blocks: [{ role: "H1" }, { role: "H3" }, { role: "P" }] }];
    const roles = collectPdfStructureRoles(pages, [
      [{ block: 0 }, { block: 1 }, { block: 2 }],
    ]);
    expect(roles).toEqual([["H1", "H2", "P"]]);
  });

  it("没有标记内容的块不参与编号", () => {
    const pages = [{ blocks: [{ role: "H1" }, { role: "H3" }] }];
    expect(collectPdfStructureRoles(pages, [[{ block: 0 }]])).toEqual([["H1", "H3"]]);
  });
});

describe("buildPdfStructureTree", () => {
  it("为页与块建立结构元素，返回对象正文", () => {
    const tree = buildPdfStructureTree(
      5,
      [{ blocks: [{ role: "P" }], widthPt: 100, heightPt: 100 }],
      [{ marks: [{ mcid: 0, block: 0 }] }],
      [{ marks: [{ mcid: 0, block: 0 }] }],
      [["P"]],
      [[]],
      [[]],
      [new Map()],
      (page: number) => 4 + page,
    );
    expect(tree.rootObj).toBe(5);
    expect(tree.nextObj).toBeGreaterThan(5);
    expect(tree.bodies.some((body) => body.includes("/Type /StructTreeRoot"))).toBe(true);
    expect(tree.bodies.some((body) => body.includes("/S /Document"))).toBe(true);
    expect(tree.bodies.some((body) => body.includes("/S /P"))).toBe(true);
  });

  it("没有块内容的页仍生成 Sect", () => {
    const tree = buildPdfStructureTree(
      10,
      [{ widthPt: 100, heightPt: 100 }],
      [{ marks: [] }],
      [{ marks: [] }],
      [[]],
      [[]],
      [[]],
      [new Map()],
      (page: number) => 3 + page,
    );
    expect(tree.bodies.some((body) => body.includes("/S /Sect"))).toBe(true);
  });
});
