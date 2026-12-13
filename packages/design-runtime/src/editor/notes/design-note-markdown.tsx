import type { ReactElement } from "react";
import { reactChromeTheme as React } from "../chrome/theme";
import { renderNoteInlineMarkdown } from "./blocks";

type RenderMermaidFn = (code: string, options?: Record<string, unknown>) => string;
let cachedRenderMermaid: RenderMermaidFn | null = null;
let mermaidLoaderPromise: Promise<RenderMermaidFn> | null = null;
const pendingMermaidRenders = new Set<Promise<unknown>>();

function loadRenderMermaid(): Promise<RenderMermaidFn> {
  if (cachedRenderMermaid) return Promise.resolve(cachedRenderMermaid);
  if (!mermaidLoaderPromise) {
    mermaidLoaderPromise = import("beautiful-mermaid").then((mod) => {
      cachedRenderMermaid = mod.renderMermaidSVG as RenderMermaidFn;
      return cachedRenderMermaid;
    });
  }
  return mermaidLoaderPromise;
}

/** 导出（HTML/图片/PDF）与复制图片前等待所有进行中的异步 Mermaid SVG 渲染完成并提交到 DOM，避免缺图。 */
export async function waitForPendingMermaidRenders(): Promise<void> {
  if (mermaidLoaderPromise) {
    await mermaidLoaderPromise.catch(() => {});
  }
  while (pendingMermaidRenders.size > 0) {
    await Promise.all([...pendingMermaidRenders]);
  }
  if (typeof requestAnimationFrame === "function") {
    await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
  }
}

function isDarkTheme(): boolean {
  if (typeof document === "undefined") return false;
  const root = document.documentElement;
  return root.classList.contains("dark") || root.getAttribute("data-theme") === "dark";
}

function useIsDarkTheme(): boolean {
  const [dark, setDark] = React.useState(isDarkTheme);
  React.useEffect(() => {
    if (typeof document === "undefined" || typeof MutationObserver === "undefined") return;
    const sync = () => setDark(isDarkTheme());
    sync();
    const observer = new MutationObserver(sync);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class", "data-theme"],
    });
    return () => observer.disconnect();
  }, []);
  return dark;
}

const mermaidFont = '-apple-system, BlinkMacSystemFont, "SF Pro Text", "PingFang SC", system-ui, sans-serif';

function mermaidThemeOptions(dark: boolean) {
  return dark
    ? {
        bg: "#2d2d2d",
        fg: "#f5f5f5",
        surface: "#222222",
        border: "#444444",
        line: "#7a7a7a",
        accent: "#3a83f7",
        muted: "#a3a3a3",
        font: mermaidFont,
        padding: 16,
        nodeSpacing: 20,
        layerSpacing: 32,
        transparent: true,
      }
    : {
        bg: "#ffffff",
        fg: "#0d0d0d",
        surface: "#f7f7f7",
        border: "#e2e2e2",
        line: "#9ca3af",
        accent: "#3a83f7",
        muted: "#6b7280",
        font: mermaidFont,
        padding: 16,
        nodeSpacing: 20,
        layerSpacing: 32,
        transparent: true,
      };
}

function DesignNoteMermaidBlock({ code }: { code: string }) {
  const dark = useIsDarkTheme();
  const trimmed = code.trim();
  const syncResult = React.useMemo(() => {
    if (!trimmed) return { svg: null as string | null, failed: true, loading: false };
    if (!cachedRenderMermaid) return { svg: null as string | null, failed: false, loading: true };
    try {
      return { svg: cachedRenderMermaid(trimmed, mermaidThemeOptions(dark)), failed: false, loading: false };
    } catch {
      return { svg: null as string | null, failed: true, loading: false };
    }
  }, [trimmed, dark]);

  const [asyncResult, setAsyncResult] = React.useState<{ key: string; svg: string | null; failed: boolean } | null>(null);
  const renderKey = `${dark ? "d" : "l"}:${trimmed}`;

  React.useEffect(() => {
    if (!trimmed || !syncResult.loading) return;
    let cancelled = false;
    const task = loadRenderMermaid()
      .then((renderSvg) => {
        if (cancelled) return;
        try {
          setAsyncResult({ key: renderKey, svg: renderSvg(trimmed, mermaidThemeOptions(dark)), failed: false });
        } catch {
          setAsyncResult({ key: renderKey, svg: null, failed: true });
        }
      })
      .catch(() => {
        if (!cancelled) setAsyncResult({ key: renderKey, svg: null, failed: true });
      });
    pendingMermaidRenders.add(task);
    void task.finally(() => {
      pendingMermaidRenders.delete(task);
    });
    return () => {
      cancelled = true;
    };
  }, [trimmed, dark, renderKey, syncResult.loading]);

  const result = syncResult.loading
    ? (asyncResult && asyncResult.key === renderKey ? asyncResult : { svg: null, failed: false })
    : syncResult;

  if (result.svg) {
    return (
      <div
        className="mdn-md-mermaid"
        data-testid="mdn-md-mermaid"
        // beautiful-mermaid 输出纯静态计算 SVG，无脚本标签
        dangerouslySetInnerHTML={{ __html: result.svg }}
      />
    );
  }

  return (
    <pre data-lang="mermaid" className={result.failed ? "mdn-md-mermaid-fallback" : undefined}>
      <code>{code}</code>
    </pre>
  );
}

type TableAlign = "left" | "center" | "right" | undefined;

type MarkdownBlock =
  | { kind: "heading"; level: 1 | 2 | 3; text: string }
  | { kind: "ul"; items: string[] }
  | { kind: "ol"; start: number; items: string[] }
  | { kind: "table"; headers: string[]; aligns: TableAlign[]; rows: string[][] }
  | { kind: "blockquote"; lines: string[] }
  | { kind: "code"; lang: string; code: string }
  | { kind: "hr" }
  | { kind: "p"; lines: string[] };

const headingPattern = /^(#{1,3})\s+(.+?)\s*#*\s*$/;
const ulPattern = /^\s*[-*•]\s+(.*)$/;
const olPattern = /^\s*(\d{1,3})\.\s+(.*)$/;
const hrPattern = /^\s*(?:---+|\*\*\*+|___+)\s*$/;
const fencePattern = /^\s*```(\S*)\s*$/;
const quotePattern = /^\s*>\s?(.*)$/;
const tableSeparatorPattern = /^\s*\|?\s*:?-{2,}:?\s*(?:\|\s*:?-{2,}:?\s*)+\|?\s*$/;

function splitTableRow(line: string): string[] {
  let trimmed = line.trim();
  if (trimmed.startsWith("|")) trimmed = trimmed.slice(1);
  if (trimmed.endsWith("|")) trimmed = trimmed.slice(0, -1);
  return trimmed.split("|").map((cell) => cell.trim());
}

function parseTableAligns(line: string): TableAlign[] {
  return splitTableRow(line).map((cell) => {
    const left = cell.startsWith(":");
    const right = cell.endsWith(":");
    if (left && right) return "center";
    if (right) return "right";
    if (left) return "left";
    return undefined;
  });
}

function isTableStart(lines: string[], index: number): boolean {
  if (index + 1 >= lines.length) return false;
  const header = lines[index]!;
  const separator = lines[index + 1]!;
  if (!header.includes("|")) return false;
  if (!tableSeparatorPattern.test(separator)) return false;
  return splitTableRow(header).length >= 2;
}

export function parseDesignNoteMarkdown(text: string): MarkdownBlock[] {
  const normalized = text.replace(/\r\n?/g, "\n").replace(/\u00a0/g, " ");
  const lines = normalized.split("\n");
  const blocks: MarkdownBlock[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i]!;
    if (line.trim() === "") {
      i++;
      continue;
    }

    const fence = fencePattern.exec(line);
    if (fence) {
      const lang = fence[1] ?? "";
      const codeLines: string[] = [];
      i++;
      while (i < lines.length && !fencePattern.test(lines[i]!)) {
        codeLines.push(lines[i]!);
        i++;
      }
      if (i < lines.length) i++;
      blocks.push({ kind: "code", lang, code: codeLines.join("\n") });
      continue;
    }

    if (hrPattern.test(line)) {
      blocks.push({ kind: "hr" });
      i++;
      continue;
    }

    const heading = headingPattern.exec(line);
    if (heading) {
      blocks.push({
        kind: "heading",
        level: heading[1]!.length as 1 | 2 | 3,
        text: heading[2]!,
      });
      i++;
      continue;
    }

    if (isTableStart(lines, i)) {
      const headers = splitTableRow(line);
      const aligns = parseTableAligns(lines[i + 1]!);
      const rows: string[][] = [];
      i += 2;
      while (i < lines.length) {
        const rowLine = lines[i]!;
        if (rowLine.trim() === "" || !rowLine.includes("|")) break;
        rows.push(splitTableRow(rowLine));
        i++;
      }
      blocks.push({ kind: "table", headers, aligns, rows });
      continue;
    }

    const quote = quotePattern.exec(line);
    if (quote) {
      const quoteLines: string[] = [quote[1] ?? ""];
      i++;
      while (i < lines.length) {
        const nextQuote = quotePattern.exec(lines[i]!);
        if (!nextQuote) break;
        quoteLines.push(nextQuote[1] ?? "");
        i++;
      }
      blocks.push({ kind: "blockquote", lines: quoteLines });
      continue;
    }

    const ul = ulPattern.exec(line);
    if (ul) {
      const items: string[] = [ul[1] ?? ""];
      i++;
      while (i < lines.length) {
        const nextUl = ulPattern.exec(lines[i]!);
        if (!nextUl) break;
        items.push(nextUl[1] ?? "");
        i++;
      }
      blocks.push({ kind: "ul", items });
      continue;
    }

    const ol = olPattern.exec(line);
    if (ol) {
      const start = Math.max(1, Number(ol[1]));
      const items: string[] = [ol[2] ?? ""];
      i++;
      while (i < lines.length) {
        const nextOl = olPattern.exec(lines[i]!);
        if (!nextOl) break;
        items.push(nextOl[2] ?? "");
        i++;
      }
      blocks.push({ kind: "ol", start, items });
      continue;
    }

    const paragraphLines: string[] = [line];
    i++;
    while (i < lines.length) {
      const next = lines[i]!;
      if (
        next.trim() === "" ||
        fencePattern.test(next) ||
        hrPattern.test(next) ||
        headingPattern.test(next) ||
        quotePattern.test(next) ||
        ulPattern.test(next) ||
        olPattern.test(next) ||
        isTableStart(lines, i)
      ) {
        break;
      }
      paragraphLines.push(next);
      i++;
    }
    blocks.push({ kind: "p", lines: paragraphLines });
  }

  return blocks;
}

function renderLinesWithBreaks(lines: string[]) {
  return lines.map((line, index) => (
    <React.Fragment key={index}>
      {index > 0 && <br />}
      {renderNoteInlineMarkdown(line)}
    </React.Fragment>
  ));
}

export function DesignNoteMarkdown({ text, className }: { text: string; className?: string }): ReactElement {
  // React 经 theme 以宽类型暴露，useMemo 的返回值在这里显式声明为解析结果类型。
  const blocks: MarkdownBlock[] = React.useMemo(() => parseDesignNoteMarkdown(text), [text]);
  return (
    <div className={className ? `mdn-md ${className}` : "mdn-md"}>
      {blocks.map((block, index) => {
        switch (block.kind) {
          case "heading":
            if (block.level === 1) return <h1 key={index}>{renderNoteInlineMarkdown(block.text)}</h1>;
            if (block.level === 2) return <h2 key={index}>{renderNoteInlineMarkdown(block.text)}</h2>;
            return <h3 key={index}>{renderNoteInlineMarkdown(block.text)}</h3>;
          case "ul":
            return (
              <ul key={index}>
                {block.items.map((item, itemIndex) => (
                  <li key={itemIndex}>{renderNoteInlineMarkdown(item)}</li>
                ))}
              </ul>
            );
          case "ol":
            return (
              <ol key={index} start={block.start}>
                {block.items.map((item, itemIndex) => (
                  <li key={itemIndex}>{renderNoteInlineMarkdown(item)}</li>
                ))}
              </ol>
            );
          case "table":
            return (
              <div key={index} className="mdn-md-table-wrap">
                <table>
                  <thead>
                    <tr>
                      {block.headers.map((header, colIndex) => (
                        <th key={colIndex} style={block.aligns[colIndex] ? { textAlign: block.aligns[colIndex] } : undefined}>
                          {renderNoteInlineMarkdown(header)}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  {block.rows.length > 0 && (
                    <tbody>
                      {block.rows.map((row, rowIndex) => (
                        <tr key={rowIndex}>
                          {block.headers.map((_, colIndex) => (
                            <td key={colIndex} style={block.aligns[colIndex] ? { textAlign: block.aligns[colIndex] } : undefined}>
                              {renderNoteInlineMarkdown(row[colIndex] ?? "")}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  )}
                </table>
              </div>
            );
          case "blockquote":
            return <blockquote key={index}>{renderLinesWithBreaks(block.lines)}</blockquote>;
          case "code":
            if (block.lang.toLowerCase() === "mermaid") {
              return <DesignNoteMermaidBlock key={index} code={block.code} />;
            }
            return (
              <pre key={index} data-lang={block.lang || undefined}>
                <code>{block.code}</code>
              </pre>
            );
          case "hr":
            return <hr key={index} />;
          case "p":
            return <p key={index}>{renderLinesWithBreaks(block.lines)}</p>;
        }
      })}
    </div>
  );
}
