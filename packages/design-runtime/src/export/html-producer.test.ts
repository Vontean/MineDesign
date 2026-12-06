import { describe, expect, it } from "vitest";
import { installEditorHtmlEscaping } from "../editor/html/escaping";
import {
  explainSkippedGoogleFontAssets,
  exportedCanvasOverviewHtml,
  findUnremovedServeTokenWarning,
  selectHtmlExportArtboards,
  standaloneExportFilename,
} from "./html-producer";

installEditorHtmlEscaping()();

const board = (file: string, extra: Record<string, unknown> = {}) => ({
  file,
  w: 100,
  h: 200,
  ...extra,
});

describe("selectHtmlExportArtboards", () => {
  const manifest = {
    artboards: [
      board("a.html", { page: "one" }),
      board("b.html", { page: "two" }),
      board("c.html", { page: "two", frameless: true }),
    ],
    pages: [{ id: "one" }, { id: "two" }],
  };

  it("有聚焦画板时只返回它", () => {
    expect(selectHtmlExportArtboards(manifest, "two", "b.html")).toEqual({
      artboards: [manifest.artboards[1]],
      open: "b.html",
    });
  });

  it("否则返回该页非无边框的画板", () => {
    expect(selectHtmlExportArtboards(manifest, "two", null)).toEqual({
      artboards: [manifest.artboards[1]],
    });
  });
});

describe("standaloneExportFilename", () => {
  it("用设计标题，有画板标题时附在后面", () => {
    expect(standaloneExportFilename("Design", "a.html")).toBe("Design.html");
    expect(standaloneExportFilename("Design", "a.html", "Board")).toBe(
      "Design \u2013 Board.html",
    );
  });

  it("标题为空时用文件名并去掉扩展名", () => {
    expect(standaloneExportFilename("", "boards/Home.dc.html")).toBe("Home.html");
  });
});

describe("exportedCanvasOverviewHtml", () => {
  it("每块画板一个 iframe，标出画板标题与尺寸", () => {
    const html = exportedCanvasOverviewHtml("My Design", {
      artboards: [board("a.html", { title: "Board <One>" })],
    });
    expect(html).toContain("<title>My Design</title>");
    expect(html).toContain('<iframe src="a.html" title="Board &lt;One&gt;"');
    expect(html).toContain('width="100" height="200"');
  });
});

describe("explainSkippedGoogleFontAssets", () => {
  it("没有跳过的字体时原样返回", () => {
    expect(explainSkippedGoogleFontAssets(["a"], [])).toEqual(["a"]);
  });

  it("去掉对应警告并汇总成一条说明", () => {
    const warnings = ["asset not found: https://fonts.example/x.woff2", "other"];
    expect(explainSkippedGoogleFontAssets(warnings, ["https://fonts.example/x.woff2"])).toEqual([
      "other",
      "1 Google Fonts file the artboards never loaded was left as a link on purpose, not inlined; a browser opening the export online still fetches it",
    ]);
  });
});

describe("findUnremovedServeTokenWarning", () => {
  it("只找带访问令牌的警告", () => {
    expect(findUnremovedServeTokenWarning(["ok", "serve token not removed: bad"])).toBe(
      "serve token not removed: bad",
    );
    expect(findUnremovedServeTokenWarning(["ok"])).toBeUndefined();
  });
});
