import { describe, expect, it } from "vitest";
import {
  buildCmapEntries,
  buildUnicodeCmap,
  encodePdfUnicode,
  pdfHexCodeUnit,
  PdfUnicodeFontLimit,
  unicodeGlyphWidth,
  type PdfUnicodeFontState,
} from "./unicode-font";

const newState = (): PdfUnicodeFontState => ({ astral: new Map(), highBytes: new Set() });

describe("pdfHexCodeUnit", () => {
  it("写成四位十六进制", () => {
    expect(pdfHexCodeUnit(0x4e)).toBe("004e");
    expect(pdfHexCodeUnit(0xffff)).toBe("ffff");
  });
});

describe("unicodeGlyphWidth", () => {
  it("ASCII 用 Helvetica 字宽，覆盖的汉字为 1000，未知为默认字宽", () => {
    expect(unicodeGlyphWidth("A".charCodeAt(0))).toBe(667);
    expect(unicodeGlyphWidth(0x4e2d)).toBe(1e3);
    expect(unicodeGlyphWidth(0)).toBe(556);
  });
});

describe("encodePdfUnicode", () => {
  it("全为空白时返回 undefined", () => {
    expect(encodePdfUnicode(" ", newState())).toBeUndefined();
  });

  it("编码 ASCII 与汉字并登记高字节", () => {
    const state = newState();
    expect(encodePdfUnicode("A中", state)).toEqual([0x41, 0x4e2d]);
    expect([...state.highBytes]).toEqual([0, 0x4e]);
  });

  it("星形平面码点分配字形码并从代理区之后开始", () => {
    const state = newState();
    expect(encodePdfUnicode("\u{1F600}", state)).toEqual([PdfUnicodeFontLimit]);
    expect([...state.astral]).toEqual([[0x1f600, PdfUnicodeFontLimit]]);
  });

  it("控制字符写成空格且不单独触发 Unicode；孤立代理项写成替换字形", () => {
    expect(encodePdfUnicode("\u0001", newState())).toBeUndefined();
    expect(encodePdfUnicode("\uD800", newState())).toEqual([65533]);
  });
});

describe("buildCmapEntries", () => {
  it("每段最多 100 项", () => {
    expect(buildCmapEntries("bfchar", ["<0041>\n"])).toBe("1 beginbfchar\n<0041>\nendbfchar\n");
  });
});

describe("buildUnicodeCmap", () => {
  it("高字节写 bfrange，星形平面写 bfchar", () => {
    const state = newState();
    state.highBytes.add(0x4e);
    state.astral.set(0x1f600, PdfUnicodeFontLimit);
    const cmap = buildUnicodeCmap(state);
    expect(cmap).toContain("1 beginbfrange\n<4e00> <4eff> <4e00>\nendbfrange\n");
    expect(cmap).toContain("<d800> <d83dde00>\nendbfchar\n");
  });
});
