import { expect, it } from "vitest";
import {
  artboardNeedsScaledDownExport,
  describeExportScaleOption,
  exportPickerInstructions,
  initialExportPickedFiles,
  initialExportScale,
  interactiveExportDeadline,
  toggleExportPickedFile,
  validExportSessionScale,
  type PickableArtboard,
} from "./picker-selection";

const board = (file: string, w = 1280, h = 800): PickableArtboard => ({ file, w, h });
const boards = [board("a.dc.html"), board("b.dc.html"), board("c.dc.html")];

it("进入选择时的默认选中：聚焦优先，PDF 全选，PNG 多选时清空", () => {
  expect([...initialExportPickedFiles("png", boards, "b.dc.html", new Set(), null)]).toEqual(["b.dc.html"]);
  expect([...initialExportPickedFiles("pdf", boards, "b.dc.html", new Set(), null)]).toEqual(["a.dc.html", "b.dc.html", "c.dc.html"]);
  const selected = new Set(["a.dc.html", "c.dc.html"]);
  expect([...initialExportPickedFiles("png", boards, null, selected, null)]).toEqual([]);
  expect([...initialExportPickedFiles("pngs", boards, null, selected, null)]).toEqual(["a.dc.html", "c.dc.html"]);
  expect([...initialExportPickedFiles("pngs", boards, null, new Set(), "c.dc.html")]).toEqual(["c.dc.html"]);
  expect([...initialExportPickedFiles("pngs", boards, null, new Set(), null)]).toEqual(["a.dc.html"]);
});

it("点选画板：单张 PNG 直接替换，其余切换选中", () => {
  expect([...toggleExportPickedFile("png", new Set(["a.dc.html"]), "b.dc.html")]).toEqual(["b.dc.html"]);
  expect([...toggleExportPickedFile("pngs", new Set(["a.dc.html"]), "b.dc.html")]).toEqual(["a.dc.html", "b.dc.html"]);
  expect([...toggleExportPickedFile("pngs", new Set(["a.dc.html", "b.dc.html"]), "a.dc.html")]).toEqual(["b.dc.html"]);
});

it("倍率：放得下 2x 时默认 2x，有画板超限就退回 1x，确认时按已选画板校正", () => {
  const huge = board("huge.dc.html", 20000, 20000);
  expect(initialExportScale(boards, null)).toBe(2);
  expect(initialExportScale([...boards, huge], null)).toBe(1);
  expect(validExportSessionScale({ picked: new Set(["a.dc.html"]), scale: 2 }, [...boards, huge])).toBe(2);
  expect(validExportSessionScale({ picked: new Set(["huge.dc.html"]), scale: 2 }, [...boards, huge])).toBe(1);
  expect(artboardNeedsScaledDownExport(huge)).toBe(true);
  expect(artboardNeedsScaledDownExport(boards[0])).toBe(false);
});

it("倍率按钮：超限的倍率不可选，并说明原因", () => {
  const huge = board("big.dc.html", 20000, 20000);
  const unsupported = describeExportScaleOption([boards[0], huge], 2);
  expect(unsupported.offered).toBe(false);
  expect(unsupported.title).toContain("too large to export at 2");
  expect(describeExportScaleOption([boards[0]], 1).offered).toBe(true);
});

it("选择条的确认按钮文字随种类与数量变化", () => {
  expect(exportPickerInstructions("png", 1, 3).action).toBe("Export PNG");
  expect(exportPickerInstructions("pngs", 2, 3).action).toBe("Export 2 of 3 PNGs (.zip)");
  expect(exportPickerInstructions("pngs", 1, 3).action).toBe("Export 1 of 3 as PNG");
  expect(exportPickerInstructions("pdf", 0, 3).action).toBe("Export PDF");
  expect(exportPickerInstructions("pdf", 3, 3).action).toBe("Export 3 as PDF");
});

it("交互导出的截止时间至少再给 55 秒，从开始起最长 265 秒", () => {
  expect(interactiveExportDeadline(1000, 2000)).toBe(266000);
  expect(interactiveExportDeadline(1000, 300000)).toBe(355000);
});
