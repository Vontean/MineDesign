import { expect, it } from "vitest";
import {
  buildPdfTextOperators,
  buildPdfTextRuns,
  getTableCellStructureRole,
  textRunsNeedSpace,
  type PdfTextPlacement,
  type PdfTextRun,
} from "./text-operators";

const run = (extra: Partial<PdfTextRun> = {}): PdfTextRun => ({
  text: "Hi",
  xPt: 10,
  yPt: 20,
  sizePt: 12,
  widthPt: 12,
  ...extra,
});
const encode = (text: string) => ({ operand: "(" + text + ")", em: text.length });

it("校验并保留页内文字，记录块、列表项、单元格与链接", () => {
  const blocks = [
    { role: "P" },
    { role: "L" },
    { role: "Table", rows: 1, cols: 2 },
    { role: "Artifact" },
  ];
  const items = buildPdfTextRuns(
    [
      run({ block: 0, link: 1 }),
      run({ block: 1, item: 2 }),
      run({ block: 2, cell: 1 }),
      run({ block: 3, link: 1 }),
    ],
    0,
    1000,
    1000,
    encode,
    blocks,
    true,
  );
  expect(items.map((item: PdfTextPlacement) => [item.block, item.item, item.link])).toEqual([
    [0, undefined, 1],
    [1, 2, undefined],
    [2, 1, undefined],
    [3, undefined, undefined],
  ]);
});

it("页外的文字被跳过；不合法的文字抛错", () => {
  expect(buildPdfTextRuns([run({ yPt: 2000 })], 0, 1000, 1000, encode, undefined, false)).toEqual([]);
  expect(() => buildPdfTextRuns([run({ sizePt: 0 })], 0, 1000, 1000, encode, undefined, false)).toThrow(
    "page 1 text run 1 is not a valid text run",
  );
  expect(() => buildPdfTextRuns([run({ block: 5 })], 0, 1000, 1000, encode, [{ role: "P" }], true)).toThrow(
    "names a block the page does not have",
  );
});

it("相邻文字的间距按显式标记或纵向位置判断", () => {
  expect(textRunsNeedSpace({ text: "a" }, { text: "b", spaceBefore: true })).toBe(true);
  expect(textRunsNeedSpace({ text: "a" }, { text: "b", spaceBefore: false })).toBe(false);
  expect(textRunsNeedSpace({ text: "a", yPt: 0, sizePt: 10 }, { text: "b", yPt: 20, sizePt: 10 })).toBe(true);
  expect(textRunsNeedSpace({ text: "a", yPt: 0, sizePt: 10 }, { text: "b", yPt: 1, sizePt: 10 })).toBe(false);
});

it("表头行的单元格是 TH，其余是 TD", () => {
  expect(getTableCellStructureRole({ cols: 3, headerRows: 1 }, 0)).toBe("TH");
  expect(getTableCellStructureRole({ cols: 3, headerRows: 1 }, 3)).toBe("TD");
  expect(getTableCellStructureRole({ cols: 3 }, 0)).toBe("TD");
});

it("生成文字操作数；带标记时按结构块写标记内容", () => {
  const item: PdfTextPlacement = {
    run: run(),
    encoded: { operand: "(Hi)", em: 2 },
    block: 0,
    item: undefined,
    link: undefined,
  };
  expect(buildPdfTextOperators([item], { operand: "( )", em: 0.25 }, false, ["P"], undefined, new Set()).marks).toEqual([]);
  expect(buildPdfTextOperators([item], { operand: "( )", em: 0.25 }, false, ["P"], undefined, new Set()).ops).toBe(
    "BT\n3 Tr\n/F0 12 Tf\n50 Tz\n1 0 0 1 10 20 Tm\n(Hi) Tj\nET\n",
  );
  const tagged = buildPdfTextOperators([item], { operand: "( )", em: 0.25 }, true, ["P"], undefined, new Set());
  expect(tagged.ops).toContain("/P << /MCID 0 >> BDC");
  expect(tagged.marks).toEqual([{ mcid: 0, block: 0, item: undefined, link: undefined }]);
});

it("文件里已不存在的链接会被去掉", () => {
  const item: PdfTextPlacement = {
    run: run({ link: 7 }),
    encoded: { operand: "(Hi)", em: 2 },
    block: 0,
    item: undefined,
    link: 7,
  };
  const result = buildPdfTextOperators([item], { operand: "( )", em: 0.25 }, true, ["P"], undefined, new Set());
  expect(result.ops).not.toContain("/Link");
  expect(result.marks).toEqual([{ mcid: 0, block: 0, item: undefined, link: undefined }]);
});
