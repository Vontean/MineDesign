import { afterEach, describe, expect, it } from "vitest";
import { setUiLocale } from "@minedesign/contracts/ui-locale";
import { noteFormattingRefusal } from "./formatting";

afterEach(() => setUiLocale("en"));

function fakeDocument(selectionHtml?: string): Document {
  if (!selectionHtml) {
    return {
      getSelection: () => null,
    } as unknown as Document;
  }
  const italicEl = {
    nodeType: 1,
    tagName: "I",
    contentEditable: "inherit",
    parentNode: {
      nodeType: 1,
      tagName: "DIV",
      contentEditable: "true",
      parentNode: null,
    },
  };
  return {
    getSelection: () => ({
      rangeCount: 1,
      isCollapsed: true,
      anchorNode: italicEl,
    }),
  } as unknown as Document;
}

describe("noteFormattingRefusal", () => {
  it("默认输入在整条便签已有样式时返回本地化默认提示", () => {
    setUiLocale("en");
    expect(noteFormattingRefusal("bold", { bold: true }, fakeDocument())).toBe(
      "The whole note is already bold (its style)",
    );
    setUiLocale("zh-Hans");
    expect(noteFormattingRefusal("bold", { bold: true }, fakeDocument())).toBe(
      "整个便签已为 bold (its style)",
    );
  });

  it("空字符串回退到默认提示，不静默放行冲突样式", () => {
    setUiLocale("en");
    expect(noteFormattingRefusal("bold", { bold: true }, fakeDocument(), "")).toBe(
      "The whole note is already bold (its style)",
    );
  });

  it("默认输入在粗体与斜体嵌套时返回默认嵌套提示，合法状态返回空串", () => {
    expect(noteFormattingRefusal("bold", { bold: false, italic: false }, fakeDocument("italic"))).toBe(
      "Bold and italic do not combine in a note",
    );
    expect(noteFormattingRefusal("italic", { bold: false, italic: false }, fakeDocument("italic"))).toBe(
      "",
    );
  });

  it("自定义字符串输入在整条样式冲突与嵌套冲突时均返回该提示而不抛错", () => {
    expect(
      noteFormattingRefusal("bold", { bold: true }, fakeDocument(), "自定义格式提示"),
    ).toBe("自定义格式提示");
    expect(
      noteFormattingRefusal("bold", { bold: false, italic: false }, fakeDocument("italic"), "自定义嵌套提示"),
    ).toBe("自定义嵌套提示");
    expect(
      noteFormattingRefusal("italic", { bold: false, italic: false }, fakeDocument("italic"), "自定义嵌套提示"),
    ).toBe("");
  });

  it("自定义结构化文案对象输入按原契约格式化", () => {
    const customMessages = {
      styled: (formatLabel: string) => `already:${formatLabel}`,
      nests: "no-nesting",
    };
    expect(noteFormattingRefusal("italic", { italic: true }, fakeDocument(), customMessages)).toBe(
      "already:italic",
    );
    expect(
      noteFormattingRefusal("bold", { bold: false, italic: false }, fakeDocument("italic"), customMessages),
    ).toBe("no-nesting");
  });
});
