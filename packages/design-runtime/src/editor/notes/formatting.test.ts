// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from "vitest";
import { setUiLocale } from "@minedesign/contracts/ui-locale";
import { noteFormattingRefusal } from "./formatting";

afterEach(() => {
  document.getSelection()?.removeAllRanges();
  document.body.replaceChildren();
  setUiLocale("en");
});

function selectItalicText(): void {
  const editable = document.createElement("div");
  editable.contentEditable = "true";
  const italic = editable.appendChild(document.createElement("i"));
  const text = italic.appendChild(document.createTextNode("便签文字"));
  document.body.append(editable);
  const selection = document.getSelection();
  if (!selection) throw new Error("测试文档缺少选区");
  selection.collapse(text, 1);
}

describe("noteFormattingRefusal", () => {
  it("默认输入在整条便签已有样式时返回本地化默认提示", () => {
    setUiLocale("en");
    expect(noteFormattingRefusal("bold", { bold: true }, document)).toBe(
      "The whole note is already bold (its style)",
    );
    setUiLocale("zh-Hans");
    expect(noteFormattingRefusal("bold", { bold: true }, document)).toBe(
      "整个便签已为 bold (its style)",
    );
  });

  it("空字符串回退到默认提示，不静默放行冲突样式", () => {
    setUiLocale("en");
    expect(noteFormattingRefusal("bold", { bold: true }, document, "")).toBe(
      "The whole note is already bold (its style)",
    );
  });

  it("默认输入在粗体与斜体嵌套时返回默认嵌套提示，合法状态返回空串", () => {
    selectItalicText();
    expect(noteFormattingRefusal("bold", { bold: false, italic: false }, document)).toBe(
      "Bold and italic do not combine in a note",
    );
    expect(noteFormattingRefusal("italic", { bold: false, italic: false }, document)).toBe(
      "",
    );
  });

  it("自定义字符串输入在整条样式冲突与嵌套冲突时均返回该提示而不抛错", () => {
    selectItalicText();
    expect(
      noteFormattingRefusal("bold", { bold: true }, document, "自定义格式提示"),
    ).toBe("自定义格式提示");
    expect(
      noteFormattingRefusal("bold", { bold: false, italic: false }, document, "自定义嵌套提示"),
    ).toBe("自定义嵌套提示");
    expect(
      noteFormattingRefusal("italic", { bold: false, italic: false }, document, "自定义嵌套提示"),
    ).toBe("");
  });

  it("自定义结构化文案对象输入按原契约格式化", () => {
    selectItalicText();
    const customMessages = {
      styled: (formatLabel: string) => `already:${formatLabel}`,
      nests: "no-nesting",
    };
    expect(noteFormattingRefusal("italic", { italic: true }, document, customMessages)).toBe(
      "already:italic",
    );
    expect(
      noteFormattingRefusal("bold", { bold: false, italic: false }, document, customMessages),
    ).toBe("no-nesting");
  });
});
