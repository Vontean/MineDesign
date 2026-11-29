import { expect, it, vi } from "vitest";

// 块规整依赖界面模块，这里只关心切块与原文记录
vi.mock("./markdown-blocks", () => ({ normalizeMarkdownBlock: (block: unknown) => block }));
import {
  assignMarkdownHeadingIds,
  extractMarkdownHeadings,
  MAX_PARSED_MARKDOWN_BLOCKS,
  parseMarkdownBlocks,
  resolveRelativeDocPath,
  slugifyMarkdownHeading,
  stripInlineMarkdown,
  summarizeMarkdownDocument,
} from "./markdown-parser";

it("标题、段落、列表、引用、分隔线依次切块；中文软换行无缝拼接，引用保留换行", () => {
  const { blocks } = parseMarkdownBlocks(
    "# 标题\n正文一\n正文二\n\n- a\n- b\n\n> 引用\n> 续行\n\n---",
  );
  expect(blocks).toEqual([
    { type: "h1", text: "标题" },
    { type: "p", text: "正文一正文二" },
    { type: "ul", items: ["a", "b"] },
    { type: "quote", text: "引用\n续行" },
    { type: "divider" },
  ]);
});

it("英文软换行保留空格，中英标点邻接不插空格", () => {
  const { blocks } = parseMarkdownBlocks(
    "Hello\nworld here\n\n第一行用\n`space-1` 来完成。\n第二句开始。",
  );
  expect(blocks).toEqual([
    { type: "p", text: "Hello world here" },
    { type: "p", text: "第一行用 `space-1` 来完成。第二句开始。" },
  ]);
});

it("支持 H1–H6 并保留 H4–H6 的精确层级", () => {
  const { blocks } = parseMarkdownBlocks(
    "# H1\n## H2\n### H3\n#### H4\n##### H5\n###### H6",
  );
  expect(blocks).toEqual([
    { type: "h1", text: "H1" },
    { type: "h2", text: "H2" },
    { type: "h3", text: "H3" },
    { type: "h3", level: 4, text: "H4" },
    { type: "h3", level: 5, text: "H5" },
    { type: "h3", level: 6, text: "H6" },
  ]);
});

it("多行引用保留空行分段与逐行换行", () => {
  const { blocks } = parseMarkdownBlocks("> 第一段第一行\n> 第一段第二行\n>\n> 第二段");
  expect(blocks).toEqual([
    { type: "quote", text: "第一段第一行\n第一段第二行\n\n第二段" },
  ]);
});

it("记录每块原文，以及它之前被跳过的空行", () => {
  const { sources } = parseMarkdownBlocks("# A\n\n\nbody");
  expect(sources).toEqual([
    { text: "# A", lead: "" },
    { text: "body", lead: "\n\n" },
  ]);
});

it("围栏代码块支持 ``` 与 ~~~ 并保留语言标记与内部内容；未闭合时回写补全围栏", () => {
  const closed = parseMarkdownBlocks("```ts\nlet a;\n```");
  expect(closed.blocks).toEqual([{ type: "code", text: "let a;", lang: "ts" }]);
  expect(closed.sources[0].text).toBe("```ts\nlet a;\n```");

  const tilde = parseMarkdownBlocks("~~~css\n.btn { color: red; }\n~~~");
  expect(tilde.blocks).toEqual([
    { type: "code", text: ".btn { color: red; }", lang: "css", fence: "~" },
  ]);
  expect(tilde.sources[0].text).toBe("~~~css\n.btn { color: red; }\n~~~");

  const open = parseMarkdownBlocks("```\nx\n\n");
  expect(open.blocks).toEqual([{ type: "code", text: "x\n\n" }]);
  expect(open.sources[0].text).toBe("```\nx\n```");
});

it("表格支持对齐方式、转义竖线以及省略首尾竖线的 GFM 写法", () => {
  const { blocks } = parseMarkdownBlocks(
    "| 名称 | 值 | 对齐 |\n| :--- | :---: | ---: |\n| a \\| b | 1 | right |",
  );
  expect(blocks).toEqual([
    {
      type: "table",
      header: true,
      align: ["left", "center", "right"],
      rows: [
        ["名称", "值", "对齐"],
        ["a | b", "1", "right"],
      ],
    },
  ]);

  const outerPipeLess = parseMarkdownBlocks(
    "属性 | 类型 | 说明\n--- | :---: | ---:\nsize | string | 尺寸\ndisabled | boolean | 禁用",
  );
  expect(outerPipeLess.blocks).toEqual([
    {
      type: "table",
      header: true,
      align: [null, "center", "right"],
      rows: [
        ["属性", "类型", "说明"],
        ["size", "string", "尺寸"],
        ["disabled", "boolean", "禁用"],
      ],
    },
  ]);
});

it("图片行与有序列表", () => {
  const { blocks } = parseMarkdownBlocks("![logo](a.png)\n\n1. 一\n2) 二");
  expect(blocks).toEqual([
    { type: "img", src: "a.png", alt: "logo", size: "m" },
    { type: "ol", items: ["一", "二"] },
  ]);
});

it("超过块数上限后不再解析", () => {
  const markdown = Array.from(
    { length: MAX_PARSED_MARKDOWN_BLOCKS + 50 },
    (_, i) => `p${i}`,
  ).join("\n\n");
  expect(parseMarkdownBlocks(markdown).blocks).toHaveLength(
    MAX_PARSED_MARKDOWN_BLOCKS,
  );
});

it("目录提取：跳过代码块，提取 H2–H4 并去重锚点 slug", () => {
  const md = [
    "# 文档标题",
    "",
    "```md",
    "## 代码块里的伪标题",
    "```",
    "",
    "## **安装**指南",
    "### `Button` 用法",
    "#### 细节",
    "##### 五级不在目录内",
    "## **安装**指南",
  ].join("\n");

  const toc = extractMarkdownHeadings(md, "ds-doc-h");
  expect(toc).toEqual([
    { id: "ds-doc-h-安装指南", slug: "安装指南", level: 2, text: "安装指南" },
    { id: "ds-doc-h-button-用法", slug: "button-用法", level: 3, text: "Button 用法" },
    { id: "ds-doc-h-细节", slug: "细节", level: 4, text: "细节" },
    { id: "ds-doc-h-安装指南-2", slug: "安装指南-2", level: 2, text: "安装指南" },
  ]);

  const map = assignMarkdownHeadingIds(parseMarkdownBlocks(md).blocks, "ds-doc-h");
  expect(map.get(0)?.level).toBe(1);
});

it("文档摘要提取首段纯文本，stripInlineMarkdown 去掉行内符号", () => {
  expect(stripInlineMarkdown("[**`Button`**](components/Button/README.md) 与 ~~旧版~~")).toBe(
    "Button 与 旧版",
  );
  expect(slugifyMarkdownHeading("间距 & Token 规范")).toBe("间距-token-规范");
  expect(
    summarizeMarkdownDocument("# 布局规范\n\n使用 **12 列**栅格与 `space-4` 作为基础间距。\n\n## 细则"),
  ).toBe("使用 12 列栅格与 space-4 作为基础间距。");
});

it("相对路径解析支持基准目录并阻止路径越界与危险协议", () => {
  expect(resolveRelativeDocPath("docs/guide.md", "../assets/logo.svg")).toBe("assets/logo.svg");
  expect(resolveRelativeDocPath(undefined, "./layout.md#grid")).toBe("layout.md");
  expect(resolveRelativeDocPath("layout.md", "../etc/passwd")).toBeNull();
  expect(resolveRelativeDocPath(undefined, "javascript:alert(1)")).toBeNull();
  expect(resolveRelativeDocPath(undefined, "https://example.com/a.png")).toBeNull();
});
