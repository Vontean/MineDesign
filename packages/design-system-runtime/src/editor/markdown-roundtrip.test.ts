// @vitest-environment happy-dom
import { beforeAll, expect, it } from "vitest";
import { createDesignSystemRuntime } from "../runtime";
import { normalizeMarkdownBlock } from "./markdown-blocks";
import { serializeMarkdownEditor } from "./markdown-editor";
import { parseMarkdownBlocks } from "./markdown-parser";

beforeAll(() => {
  createDesignSystemRuntime({ boot: false });
});

it("图片归一化放开相对路径与 data:image/svg+xml，并拦截危险 URL 与目录越界", () => {
  expect(
    normalizeMarkdownBlock({
      type: "img",
      src: "assets/Logos/pine-mark.svg",
      alt: "Pine mark",
      size: "m",
    }),
  ).toEqual({
    type: "img",
    src: "assets/Logos/pine-mark.svg",
    alt: "Pine mark",
    size: "m",
  });

  const svgDataUri = "data:image/svg+xml;charset=utf-8,%3Csvg/%3E";
  expect(
    normalizeMarkdownBlock({
      type: "img",
      src: svgDataUri,
      alt: "inline svg",
      size: "s",
    }),
  ).toEqual({
    type: "img",
    src: svgDataUri,
    alt: "inline svg",
    size: "s",
  });

  expect(
    normalizeMarkdownBlock({
      type: "img",
      src: "javascript:alert(1)",
      alt: "bad",
      size: "m",
    }),
  ).toEqual({
    type: "p",
    text: "[blocked image: unsafe URI]",
  });

  expect(
    normalizeMarkdownBlock({
      type: "img",
      src: "../../secret.png",
      alt: "escape",
      size: "m",
    }),
  ).toEqual({
    type: "p",
    text: "[blocked image: unsafe URI]",
  });
});

it("serializeMarkdownEditor 无损保留 H4–H6 层级、代码块语言、多行引用、删除线、相对图片与表格对齐", () => {
  const root = document.createElement("div");

  const h4 = document.createElement("h4");
  h4.setAttribute("data-md-level", "4");
  h4.textContent = "四级标题";

  const quote = document.createElement("blockquote");
  const qp1 = document.createElement("p");
  qp1.textContent = "第一段引用";
  const qp2 = document.createElement("p");
  qp2.textContent = "第二段引用";
  quote.append(qp1, qp2);

  const pre = document.createElement("pre");
  pre.setAttribute("data-lang", "tsx");
  pre.textContent = "<Button />";

  const p = document.createElement("p");
  const del = document.createElement("del");
  del.textContent = "旧方案";
  p.append("请改用 ", del);

  const img = document.createElement("img");
  img.setAttribute("src", "assets/Logos/mark.svg");
  img.setAttribute("alt", "Logo");

  const table = document.createElement("table");
  const thead = document.createElement("thead");
  const thr = document.createElement("tr");
  const th1 = document.createElement("th");
  th1.textContent = "列一";
  th1.style.textAlign = "left";
  const th2 = document.createElement("th");
  th2.textContent = "列二";
  th2.style.textAlign = "right";
  thr.append(th1, th2);
  thead.append(thr);
  const tbody = document.createElement("tbody");
  const tbr = document.createElement("tr");
  const td1 = document.createElement("td");
  td1.textContent = "a";
  const td2 = document.createElement("td");
  td2.textContent = "1";
  tbr.append(td1, td2);
  tbody.append(tbr);
  table.append(thead, tbody);

  root.append(h4, quote, pre, p, img, table);

  const serialized = serializeMarkdownEditor(root);
  expect(serialized).toBe(
    [
      "#### 四级标题",
      "",
      "> 第一段引用\n>\n> 第二段引用",
      "",
      "```tsx\n<Button />\n```",
      "",
      "请改用 ~~旧方案~~",
      "",
      "![Logo](assets/Logos/mark.svg)",
      "",
      "| 列一 | 列二 |\n| :--- | ---: |\n| a | 1 |",
    ].join("\n"),
  );

  // 原文 parse 往返一致性校验
  const reparsed = parseMarkdownBlocks(serialized);
  expect(reparsed.blocks[0]).toEqual({ type: "h3", level: 4, text: "四级标题" });
  expect(reparsed.blocks[2]).toEqual({ type: "code", text: "<Button />", lang: "tsx" });
  expect(reparsed.blocks[4]).toEqual({
    type: "img",
    src: "assets/Logos/mark.svg",
    alt: "Logo",
    size: "m",
  });
});
