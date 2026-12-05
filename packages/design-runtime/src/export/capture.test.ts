import { describe, expect, it } from "vitest";
import {
  captureExportArtboards,
  describeExportCaptureWarnings,
  drainArtboardExportCaptures,
  selectExportCaptureArtboard,
  type ExportCapturedImage,
} from "./capture";

const board = (file: string, extra: { x?: number; y?: number; title?: string } = {}) => ({ file, h: 100, ...extra });
const image = (size: number, extra: Partial<ExportCapturedImage> = {}): ExportCapturedImage => ({
  bytes: new Uint8Array(size),
  blank: 0,
  ...extra,
});

describe("selectExportCaptureArtboard", () => {
  const boards = [board("a.html"), board("b.html"), board("c.html")];
  it("有聚焦画板时只认它，不在列表里则标记被盖住", () => {
    expect(selectExportCaptureArtboard(boards, "b.html", new Set(), null)).toEqual({ artboard: boards[1], chosen: true });
    expect(selectExportCaptureArtboard(boards, "x.html", new Set(), null)).toEqual({ artboard: null, covered: true });
  });
  it("恰好选中一块时用它", () => {
    expect(selectExportCaptureArtboard(boards, null, new Set(["c.html"]), null)).toEqual({ artboard: boards[2], chosen: true });
  });
  it("否则回退到当前页画板，再回退到第一块；只有一块画板才算选定", () => {
    expect(selectExportCaptureArtboard(boards, null, new Set(), "b.html")).toEqual({ artboard: boards[1], chosen: false });
    expect(selectExportCaptureArtboard(boards, null, new Set(), null)).toEqual({ artboard: boards[0], chosen: false });
    expect(selectExportCaptureArtboard([boards[0]], null, new Set(), null)).toEqual({ artboard: boards[0], chosen: true });
    expect(selectExportCaptureArtboard([], null, new Set(), null)).toEqual({ artboard: null, covered: false });
  });
});

describe("drainArtboardExportCaptures", () => {
  it("返回第一张不超限的结果", async () => {
    const result = await drainArtboardExportCaptures(async (scale: number) => image(scale * 10), [2, 1], 15, Infinity);
    expect(result).toMatchObject({ ok: true, scale: 1, steppedDown: "too_large" });
  });
  it("全部超限时返回 too_large", async () => {
    expect(await drainArtboardExportCaptures(async () => image(100), [2, 1], 10, Infinity)).toEqual({ ok: false, reason: "too_large" });
  });
  it("截图返回空时返回 nothing；空字节抛错", async () => {
    expect(await drainArtboardExportCaptures(async () => null, [1], 10, Infinity)).toEqual({ ok: false, reason: "nothing" });
    await expect(drainArtboardExportCaptures(async () => image(0), [1], 10, Infinity)).rejects.toThrow("came back empty");
  });
  it("前一次失败后换下一档；最后一档失败则抛出", async () => {
    let calls = 0;
    const result = await drainArtboardExportCaptures(
      async () => {
        if (calls++ === 0) throw new Error("boom");
        return image(1);
      },
      [2, 1],
      10,
      Infinity,
    );
    expect(result).toMatchObject({ ok: true, scale: 1, steppedDown: "failed" });
    await expect(
      drainArtboardExportCaptures(async () => Promise.reject(new Error("boom")), [1], 10, Infinity),
    ).rejects.toThrow("boom");
  });
  it("退而求其次时剩余时间不足就停止", async () => {
    const result = await drainArtboardExportCaptures(async () => image(100), [2, 1], 10, 1000, { reserveMs: 500, now: () => 900 });
    expect(result).toEqual({ ok: false, reason: "no_time", after: "too_large" });
  });
});

describe("captureExportArtboards", () => {
  it("按阅读顺序截图，汇总警告并打成 zip", async () => {
    const order: string[] = [];
    const batch = await captureExportArtboards(
      [board("b.html", { x: 200, y: 0 }), board("a.html", { x: 0, y: 0, title: "First" })],
      async (artboard) => {
        order.push(artboard.file);
        return image(3, { blank: 1, clipped: artboard.file === "a.html", fontFallback: 2, hiddenContent: { collapsed: 4 } });
      },
    );
    expect(order).toEqual(["a.html", "b.html"]);
    expect(batch.clipped).toEqual(["First"]);
    expect(batch.blank).toBe(2);
    expect(batch.fontFallback).toBe(4);
    expect(batch.hiddenContent).toEqual({ innerClipped: 0, scrollRegion: 0, collapsed: 2, unrevealed: 0 });
    expect(batch.blob.size).toBeGreaterThan(0);
  });
  it("空画板列表、空字节与中止都会抛出", async () => {
    await expect(captureExportArtboards([], async () => image(1))).rejects.toThrow("no artboards to export");
    await expect(captureExportArtboards([board("a.html")], async () => image(0))).rejects.toThrow("came back empty");
    const controller = new AbortController();
    controller.abort(new Error("cancelled"));
    await expect(captureExportArtboards([board("a.html")], async () => image(1), { signal: controller.signal })).rejects.toThrow("cancelled");
  });
});

describe("describeExportCaptureWarnings", () => {
  it("转成分析上报的警告摘要", () => {
    const summary = describeExportCaptureWarnings(
      { blob: new Blob([]), clipped: ["a"], blank: 2, fontFallback: 1, hiddenContent: { innerClipped: 1, scrollRegion: 0, collapsed: 0, unrevealed: 0 } },
      0,
    );
    expect(summary).toEqual({ blankImages: 2, clipped: true, fontFallback: 1, scaledDown: false, innerClipped: 1, scrollRegion: 0, collapsed: 0, unrevealed: 0 });
  });
});
