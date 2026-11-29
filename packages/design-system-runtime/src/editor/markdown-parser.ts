import type {
  MarkdownBlock,
  MarkdownBlockSource,
  MarkdownParseResult,
  MarkdownTableAlignment,
} from "../contracts";
import type { MarkdownHeadingItem } from "../contracts/documentation";
import { normalizeMarkdownBlock } from "./markdown-blocks";

/** 单篇文档最多解析的块数，超出的内容不再解析 */
export const MAX_PARSED_MARKDOWN_BLOCKS = 1000;
export const MARKDOWN_IMAGE_LINE_PATTERN = /^!\[([^\]]*)\]\(([^)\s]+)\)$/;
export const MARKDOWN_ORDERED_LIST_PATTERN = /^\d{1,4}[.)]\s+/;

const CJK_CHAR_PATTERN = /[\u3400-\u4DBF\u4E00-\u9FFF\uF900-\uFAFF]/;
const CJK_PUNCT_PATTERN = /[\u3000-\u303F\uFF00-\uFFEF]/;
const TABLE_SEPARATOR_CELL_PATTERN = /^:?-{1,}:?$/;
const FENCE_START_PATTERN = /^(`{3,}|~{3,})(.*)$/;

function isCjkChar(char: string | undefined): boolean {
  return char !== undefined && CJK_CHAR_PATTERN.test(char);
}

function isCjkPunct(char: string | undefined): boolean {
  return char !== undefined && CJK_PUNCT_PATTERN.test(char);
}

/** 段落软换行拼接：中文及全角标点相邻处无缝连接，其余保留空格 */
export function joinParagraphLines(lines: readonly string[]): string {
  if (lines.length === 0) {
    return "";
  }
  let combined = lines[0] ?? "";
  for (let i = 1; i < lines.length; i += 1) {
    const next = lines[i] ?? "";
    if (next === "") {
      continue;
    }
    if (combined === "") {
      combined = next;
      continue;
    }
    const lastChar = combined[combined.length - 1];
    const firstChar = next[0];
    const noSpace =
      (isCjkChar(lastChar) && isCjkChar(firstChar)) ||
      isCjkPunct(lastChar) ||
      isCjkPunct(firstChar);
    combined += (noSpace ? "" : " ") + next;
  }
  return combined;
}

function splitTableRowCells(rowLine: string): string[] {
  let inner = rowLine;
  if (inner.startsWith("|")) {
    inner = inner.slice(1);
  }
  if (inner.endsWith("|") && !inner.endsWith("\\|")) {
    inner = inner.slice(0, -1);
  }
  return inner.split(/(?<!\\)\|/).map((cell) => cell.trim());
}

function parseTableSeparatorRow(
  rowLine: string,
): MarkdownTableAlignment[] | null {
  if (!rowLine.includes("-")) {
    return null;
  }
  const hasPipe = rowLine.includes("|");
  const cells = splitTableRowCells(rowLine);
  if (cells.length === 0) {
    return null;
  }
  if (!hasPipe && cells.length === 1) {
    // 无竖线且只有一列时，要求由 ---+ 或 :---+ 构成且不与分割线混淆
    return null;
  }
  if (!cells.every((cell) => TABLE_SEPARATOR_CELL_PATTERN.test(cell))) {
    return null;
  }
  return cells.map((cell) => {
    const left = cell.startsWith(":");
    const right = cell.endsWith(":");
    if (left && right) {
      return "center";
    }
    if (right) {
      return "right";
    }
    if (left) {
      return "left";
    }
    return null;
  });
}

function isPipeTableRow(line: string, nextLine: string | undefined): boolean {
  if (line.length <= 1) {
    return false;
  }
  if (line.startsWith("|") && line.endsWith("|")) {
    return true;
  }
  if (/(?<!\\)\|/.test(line) && nextLine !== undefined) {
    return parseTableSeparatorRow(nextLine.trim()) !== null;
  }
  return false;
}

/** 去除常见行内 Markdown 语法，供目录与摘要使用 */
export function stripInlineMarkdown(text: string): string {
  return text
    .replace(/`([^`]+)`/g, "$1")
    .replace(/!\[([^\]]*)\]\([^)]+\)/g, "$1")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/(\*\*|__|~~)(.+?)\1/g, "$2")
    .replace(/(^|[^\w])(\*|_)([^*_]+?)\2(?=[^\w]|$)/g, "$1$3")
    .replace(/\\([*`~_[\]\\|])/g, "$1")
    .replace(/\s+/g, " ")
    .trim();
}

/** 生成标题锚点 slug */
export function slugifyMarkdownHeading(text: string): string {
  const plain = stripInlineMarkdown(text)
    .toLowerCase()
    .replace(/[\s/]+/g, "-")
    .replace(/[^\p{L}\p{N}_-]+/gu, "")
    .replace(/-{2,}/g, "-")
    .replace(/^-+|-+$/g, "");
  return plain || "section";
}

/** 为解析结果中的每个标题生成唯一锚点 */
export function assignMarkdownHeadingIds(
  blocks: readonly MarkdownBlock[],
  idPrefix = "ds-md-h",
): Map<number, MarkdownHeadingItem> {
  const map = new Map<number, MarkdownHeadingItem>();
  const slugCounts = new Map<string, number>();
  for (let i = 0; i < blocks.length; i += 1) {
    const block = blocks[i];
    if (
      block === undefined ||
      (block.type !== "h1" && block.type !== "h2" && block.type !== "h3")
    ) {
      continue;
    }
    const level =
      block.level ?? (block.type === "h1" ? 1 : block.type === "h2" ? 2 : 3);
    const plainText = stripInlineMarkdown(block.text);
    const baseSlug = slugifyMarkdownHeading(plainText);
    const seen = (slugCounts.get(baseSlug) ?? 0) + 1;
    slugCounts.set(baseSlug, seen);
    const slug = seen === 1 ? baseSlug : `${baseSlug}-${seen}`;
    map.set(i, {
      id: `${idPrefix}-${slug}`,
      slug,
      level,
      text: plainText,
    });
  }
  return map;
}

/** 提取 H2–H4 标题供目录侧栏使用（跳过代码块与首个文档标题） */
export function extractMarkdownHeadings(
  markdown: string,
  idPrefix = "ds-md-h",
): MarkdownHeadingItem[] {
  const { blocks } = parseMarkdownBlocks(markdown);
  const headingMap = assignMarkdownHeadingIds(blocks, idPrefix);
  const items: MarkdownHeadingItem[] = [];
  for (const item of headingMap.values()) {
    if (item.level >= 2 && item.level <= 4) {
      items.push(item);
    }
  }
  return items;
}

/** 提取文档首个正文段落的简短摘要 */
export function summarizeMarkdownDocument(
  markdown: string,
  maxLength = 120,
): string {
  const { blocks } = parseMarkdownBlocks(markdown);
  for (const block of blocks) {
    if (block.type === "p") {
      const plain = stripInlineMarkdown(block.text);
      if (plain !== "") {
        return plain.length > maxLength
          ? plain.slice(0, maxLength - 1).trimEnd() + "…"
          : plain;
      }
    }
  }
  for (const block of blocks) {
    if (block.type === "quote") {
      const plain = stripInlineMarkdown(block.text.replace(/\n+/g, " "));
      if (plain !== "") {
        return plain.length > maxLength
          ? plain.slice(0, maxLength - 1).trimEnd() + "…"
          : plain;
      }
    }
    if (block.type === "ul" || block.type === "ol") {
      const first = block.items[0] ? stripInlineMarkdown(block.items[0]) : "";
      if (first !== "") {
        return first.length > maxLength
          ? first.slice(0, maxLength - 1).trimEnd() + "…"
          : first;
      }
    }
  }
  return "";
}

/** 解析 Markdown 中的相对路径并防止跳出根目录或执行危险协议 */
export function resolveRelativeDocPath(
  basePath: string | undefined,
  href: string,
): string | null {
  const trimmed = href.trim();
  if (
    trimmed === "" ||
    trimmed.startsWith("#") ||
    trimmed.startsWith("//") ||
    /^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed)
  ) {
    return null;
  }
  const cleanHref = trimmed.split(/[?#]/, 1)[0] ?? "";
  if (cleanHref === "") {
    return null;
  }
  const decoded = (() => {
    try {
      return decodeURIComponent(cleanHref);
    } catch {
      return cleanHref;
    }
  })();
  if (/[\u0000-\u001f\u007f]/.test(decoded)) {
    return null;
  }
  const isRootRelative = decoded.startsWith("/");
  const baseDir =
    isRootRelative || !basePath || !basePath.includes("/")
      ? []
      : basePath.slice(0, basePath.lastIndexOf("/")).split("/").filter(Boolean);
  const stack = [...baseDir];
  for (const segment of decoded.replace(/\\/g, "/").split("/")) {
    if (segment === "" || segment === ".") {
      continue;
    }
    if (segment === "..") {
      if (stack.length === 0) {
        return null;
      }
      stack.pop();
      continue;
    }
    stack.push(segment);
  }
  return stack.length > 0 ? stack.join("/") : null;
}

/**
 * 把 Markdown 切成块，并记录每块的原文（text）与它之前被跳过的内容（lead，如空行），
 * 供编辑后按块回写。
 */
export function parseMarkdownBlocks(markdown: string): MarkdownParseResult {
  const blocks: MarkdownBlock[] = [];
  const sources: MarkdownBlockSource[] = [];
  const lines = markdown.split("\n");
  let sourceCursor = 0;
  // 加入一个块，原文取 [startLine, endLine) 行，再接上 tail
  const appendBlock = (
    block: MarkdownBlock,
    startLine: number,
    endLine: number,
    tail = "",
  ): boolean => {
    if (blocks.length >= MAX_PARSED_MARKDOWN_BLOCKS) {
      return false;
    }
    blocks.push(normalizeMarkdownBlock(block));
    sources.push({
      text: lines.slice(startLine, endLine).join("\n") + tail,
      lead: lines
        .slice(sourceCursor, startLine)
        .map((line: string): string => line + "\n")
        .join(""),
    });
    sourceCursor = endLine;
    return true;
  };
  let lineIndex = 0;
  let paragraphLines: string[] = [];
  let paragraphStart = 0;
  const flushParagraph = (): void => {
    if (paragraphLines.length > 0) {
      appendBlock(
        {
          type: "p",
          text: joinParagraphLines(paragraphLines),
        },
        paragraphStart,
        lineIndex,
      );
      paragraphLines = [];
    }
  };
  while (
    lineIndex < lines.length &&
    blocks.length < MAX_PARSED_MARKDOWN_BLOCKS
  ) {
    const line = (lines[lineIndex] ?? "").trim();
    if (line === "") {
      flushParagraph();
      lineIndex += 1;
      continue;
    }
    // 围栏代码块：支持 ``` 与 ~~~，反引号信息串中不能再包含反引号
    const fenceMatch = FENCE_START_PATTERN.exec(line);
    if (
      fenceMatch !== null &&
      fenceMatch[1] !== undefined &&
      !(fenceMatch[1][0] === "`" && (fenceMatch[2] ?? "").includes("`"))
    ) {
      flushParagraph();
      const fenceStart = lineIndex;
      const fence = fenceMatch[1];
      const fenceChar = fence[0]!;
      const fenceLength = fence.length;
      const info = (fenceMatch[2] ?? "").trim();
      const lang = info.split(/\s+/)[0] ?? "";
      const closingPattern = new RegExp(`^\\${fenceChar}{${fenceLength},}$`);
      const codeLines: string[] = [];
      let closed = false;
      lineIndex += 1;
      while (lineIndex < lines.length) {
        const codeLine = (lines[lineIndex] ?? "").replace(/\r$/, "");
        if (closingPattern.test(codeLine.trim())) {
          closed = true;
          lineIndex += 1;
          break;
        }
        codeLines.push(codeLine);
        lineIndex += 1;
      }
      // 没有结束行时，原文不包含末尾的空行，回写时补上结束围栏
      let fenceEnd = lineIndex;
      if (!closed) {
        while (
          fenceEnd > fenceStart + 1 &&
          (lines[fenceEnd - 1] ?? "").trim() === ""
        ) {
          fenceEnd -= 1;
        }
      }
      appendBlock(
        {
          type: "code",
          text: codeLines.join("\n"),
          ...(lang !== "" ? { lang } : {}),
          ...(fenceChar === "~" ? { fence: "~" } : {}),
        },
        fenceStart,
        fenceEnd,
        closed ? "" : "\n" + fence,
      );
      continue;
    }
    if (line.startsWith("#")) {
      flushParagraph();
      const heading = /^(#{1,6})\s+([\s\S]*)$/.exec(line);
      if (heading && heading[1] !== undefined && heading[2] !== undefined) {
        const level = heading[1].length as 1 | 2 | 3 | 4 | 5 | 6;
        const cleanHeading = heading[2].replace(/\s+#+\s*$/, "").trim();
        appendBlock(
          {
            type: level === 1 ? "h1" : level === 2 ? "h2" : "h3",
            ...(level >= 4 ? { level } : {}),
            text: cleanHeading,
          },
          lineIndex,
          lineIndex + 1,
        );
      } else {
        appendBlock(
          {
            type: "p",
            text: line,
          },
          lineIndex,
          lineIndex + 1,
        );
      }
      lineIndex += 1;
      continue;
    }
    if (/^(---+|\*\*\*+|___+)$/.test(line)) {
      flushParagraph();
      appendBlock(
        {
          type: "divider",
        },
        lineIndex,
        lineIndex + 1,
      );
      lineIndex += 1;
      continue;
    }
    if (line.startsWith(">")) {
      flushParagraph();
      const quoteStart = lineIndex;
      const quoteLines: string[] = [];
      while (lineIndex < lines.length) {
        const quoteLine = (lines[lineIndex] ?? "").trim();
        if (!quoteLine.startsWith(">")) {
          break;
        }
        quoteLines.push(quoteLine.replace(/^>[ \t]?/, ""));
        lineIndex += 1;
      }
      appendBlock(
        {
          type: "quote",
          text: quoteLines.join("\n"),
        },
        quoteStart,
        lineIndex,
      );
      continue;
    }
    if (
      /^[-*+]\s+/.test(line) ||
      MARKDOWN_ORDERED_LIST_PATTERN.test(line)
    ) {
      flushParagraph();
      const ordered = MARKDOWN_ORDERED_LIST_PATTERN.test(line);
      const listStart = lineIndex;
      const items = [];
      while (lineIndex < lines.length) {
        const itemLine = (lines[lineIndex] ?? "").trim();
        if (
          !(ordered
            ? MARKDOWN_ORDERED_LIST_PATTERN.test(itemLine)
            : /^[-*+]\s+/.test(itemLine))
        ) {
          break;
        }
        items.push(
          itemLine.replace(
            ordered ? MARKDOWN_ORDERED_LIST_PATTERN : /^[-*+]\s+/,
            "",
          ),
        );
        lineIndex += 1;
      }
      appendBlock(
        {
          type: ordered ? "ol" : "ul",
          items,
        },
        listStart,
        lineIndex,
      );
      continue;
    }
    const image = MARKDOWN_IMAGE_LINE_PATTERN.exec(line);
    if (image && image[2] !== undefined) {
      flushParagraph();
      appendBlock(
        {
          type: "img",
          src: image[2],
          alt: image[1] ?? "",
          size: "m",
        },
        lineIndex,
        lineIndex + 1,
      );
      lineIndex += 1;
      continue;
    }
    if (isPipeTableRow(line, lines[lineIndex + 1])) {
      flushParagraph();
      const tableStart = lineIndex;
      const rows: string[][] = [];
      let header = false;
      let align: MarkdownTableAlignment[] | undefined;
      let rowIndex = 0;
      while (lineIndex < lines.length) {
        const rowLine = (lines[lineIndex] ?? "").trim();
        if (rowLine === "" || !/(?<!\\)\|/.test(rowLine)) {
          break;
        }
        if (rowIndex === 1) {
          const parsedAlign = parseTableSeparatorRow(rowLine);
          if (parsedAlign !== null) {
            header = true;
            align = parsedAlign;
            rowIndex += 1;
            lineIndex += 1;
            continue;
          }
        }
        if (
          rowIndex > 1 &&
          !(rowLine.startsWith("|") && rowLine.endsWith("|")) &&
          header === false
        ) {
          break;
        }
        const cells = splitTableRowCells(rowLine);
        rows.push(
          cells.map((cell: string) =>
            cell.replace(/\\\|/g, "|").replace(/^\\(?=:?-{1,}:?$)/, ""),
          ),
        );
        rowIndex += 1;
        lineIndex += 1;
      }
      const hasCustomAlign =
        align !== undefined && align.some((item) => item !== null);
      appendBlock(
        {
          type: "table",
          header,
          rows,
          ...(hasCustomAlign ? { align } : {}),
        },
        tableStart,
        lineIndex,
      );
      continue;
    }
    if (paragraphLines.length === 0) {
      paragraphStart = lineIndex;
    }
    paragraphLines.push(line);
    lineIndex += 1;
  }
  flushParagraph();
  return {
    blocks,
    sources,
  };
}
