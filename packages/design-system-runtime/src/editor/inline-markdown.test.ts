// @vitest-environment happy-dom
import { beforeAll, expect, it } from "vitest";
import { createDesignSystemRuntime } from "../runtime";
import { tokenizeInlineMarkdown } from "./inline-markdown";

beforeAll(() => {
  createDesignSystemRuntime({ boot: false });
});

it("解析基本与下划线变体行内语法：~~删除线~~、_斜体_、__粗体__", () => {
  const tokens = tokenizeInlineMarkdown("这是 ~~已废弃~~ 与 _强调_ 还有 __更强__ 文本");
  expect(tokens).toEqual([
    { kind: "text", text: "这是 " },
    { kind: "strike", text: "已废弃", children: [{ kind: "text", text: "已废弃" }] },
    { kind: "text", text: " 与 " },
    { kind: "italic", text: "强调", children: [{ kind: "text", text: "强调" }] },
    { kind: "text", text: " 还有 " },
    { kind: "bold", text: "更强", children: [{ kind: "text", text: "更强" }] },
    { kind: "text", text: " 文本" },
  ]);
});

it("支持嵌套行内格式：链接内加粗代码、粗体内斜体、斜体内加粗", () => {
  const linkNested = tokenizeInlineMarkdown("[**`Button`**](components/Button/README.md)", {
    allowInternalLinks: true,
  });
  expect(linkNested).toEqual([
    {
      kind: "link",
      linkKind: "internal",
      text: "**`Button`**",
      href: "components/Button/README.md",
      children: [
        {
          kind: "bold",
          text: "`Button`",
          children: [{ kind: "code", text: "Button" }],
        },
      ],
    },
  ]);

  const nestedEm = tokenizeInlineMarkdown("**foo _bar_** 和 *baz __qux__*");
  expect(nestedEm).toEqual([
    {
      kind: "bold",
      text: "foo _bar_",
      children: [
        { kind: "text", text: "foo " },
        { kind: "italic", text: "bar", children: [{ kind: "text", text: "bar" }] },
      ],
    },
    { kind: "text", text: " 和 " },
    {
      kind: "italic",
      text: "baz __qux__",
      children: [
        { kind: "text", text: "baz " },
        { kind: "bold", text: "qux", children: [{ kind: "text", text: "qux" }] },
      ],
    },
  ]);
});

it("词内下划线不误解析为斜体，反引号优先级最高", () => {
  const tokens = tokenizeInlineMarkdown(
    "使用 color_surface_1 与 foo_bar_baz，或 `**[不该解析]**`",
  );
  expect(tokens).toEqual([
    { kind: "text", text: "使用 color_surface_1 与 foo_bar_baz，或 " },
    { kind: "code", text: "**[不该解析]**" },
  ]);
});

it("区分外链、站内相对链接、#anchor 与拦截不安全协议", () => {
  const tokens = tokenizeInlineMarkdown(
    "[官网](https://example.com) · [布局](layout.md) · [节选](#间距节奏) · [危险](javascript:alert(1))",
    { allowInternalLinks: true, literalUnsafeLinks: true },
  );
  expect(tokens).toEqual([
    {
      kind: "link",
      linkKind: "external",
      text: "官网",
      href: "https://example.com",
      children: [{ kind: "text", text: "官网" }],
    },
    { kind: "text", text: " · " },
    {
      kind: "link",
      linkKind: "internal",
      text: "布局",
      href: "layout.md",
      children: [{ kind: "text", text: "布局" }],
    },
    { kind: "text", text: " · " },
    {
      kind: "link",
      linkKind: "anchor",
      text: "节选",
      href: "#间距节奏",
      children: [{ kind: "text", text: "节选" }],
    },
    { kind: "text", text: " · [危险](javascript:alert(1))" },
  ]);
});
