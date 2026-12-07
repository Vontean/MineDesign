import { describe, expect, it } from "vitest";
import {
  cssVariableReferencesProperty,
  escapeStaticExportStyleTag,
  hasNonGoogleFontsCssImports,
  isGoogleFontsCssUrl,
  parseExportTweakMetadata,
  removeUnsafeCssDeclarations,
  scanJavaScriptExpressionEnd,
  scanQuotedStringEnd,
  splitCssDeclarations,
  splitCssRuleBlocks,
  staticTemplateValueString,
  substituteStaticCssVariables,
} from "./static-artboard";

describe("parseExportTweakMetadata", () => {
  it("分开属性默认值与 $preview", () => {
    expect(parseExportTweakMetadata('{"a":{"default":1},"$preview":{"x":1}}')).toEqual({
      props: { a: { default: 1 } },
      preview: { x: 1 },
    });
  });

  it("空值或非法 JSON 返回空结果", () => {
    expect(parseExportTweakMetadata(null)).toEqual({ props: null, preview: null });
    expect(parseExportTweakMetadata("not json")).toEqual({ props: null, preview: null });
    expect(parseExportTweakMetadata("[]")).toEqual({ props: null, preview: null });
  });
});

describe("CSS 拆分与替换", () => {
  it("按花括号拆规则", () => {
    expect(splitCssRuleBlocks("a{color:red}b{margin:0}")).toEqual([
      { selector: "a", body: "color:red", clean: true },
      { selector: "b", body: "margin:0", clean: true },
    ]);
  });

  it("按分号拆声明，引号里的分号不算分隔", () => {
    expect(splitCssDeclarations('color:red;content:"a;b"')).toEqual([
      { name: "color", value: "red", balanced: true },
      { name: "content", value: '"a;b"', balanced: true },
    ]);
  });

  it("替换能确定的变量并保留无法替换的", () => {
    expect(
      substituteStaticCssVariables("color:var(--a);background:var(--b, red)", new Map([["--a", "blue"]])),
    ).toBe("color:blue;background:var(--b, red)");
  });

  it("变量引用可以递归判断", () => {
    const variables = new Map([
      ["--a", "var(--b)"],
      ["--b", "red"],
    ]);
    expect(cssVariableReferencesProperty(variables, "--a", "--b")).toBe(true);
    expect(cssVariableReferencesProperty(variables, "--b", "--a")).toBe(false);
  });

  it("只在必要时改写属性名，注释与引号原样保留", () => {
    expect(removeUnsafeCssDeclarations('content:"a;b";background:url("x:y")')).toBe(
      'content:"a;b";background:url("x:y")',
    );
  });

  it("转义样式结束标记", () => {
    expect(escapeStaticExportStyleTag("a</style>b")).toBe("a<\\/style>b");
  });
});

describe("字体与资源地址", () => {
  it("识别 Google Fonts 地址", () => {
    expect(isGoogleFontsCssUrl("https://fonts.googleapis.com/css2?family=A")).toBe(true);
    expect(isGoogleFontsCssUrl("https://example.test/a.css")).toBe(false);
  });

  it("找出非 Google Fonts 的 @import", () => {
    expect(hasNonGoogleFontsCssImports('@import "https://example.test/a.css";')).toBe(true);
    expect(hasNonGoogleFontsCssImports('@import "https://fonts.googleapis.com/css2";')).toBe(false);
  });
});

describe("模板扫描工具", () => {
  it("找到引号字符串结束位置", () => {
    expect(scanQuotedStringEnd('"abc"', 0)).toBe(4);
    expect(scanQuotedStringEnd('"abc', 0)).toBe(4);
  });

  it("找到表达式结束位置", () => {
    expect(scanJavaScriptExpressionEnd("a,b", 1)).toBe(1);
    expect(scanJavaScriptExpressionEnd("(a,b)", 1)).toBe(2);
  });

  it("把模板插值结果转成字符串", () => {
    expect(staticTemplateValueString(1)).toBe("1");
    expect(staticTemplateValueString("a")).toBe("a");
    expect(staticTemplateValueString(["a", 1, null])).toBe("a1");
    expect(staticTemplateValueString(null)).toBeNull();
  });
});
