import type * as React from "react";
import type * as Core from "../contracts";
import { loadJsxNamespace } from "../dependencies";
import {
  classifyExternalLink,
  EXTERNAL_LINK_CLASS_NAME,
  EXTERNAL_LINK_OPEN_HINT,
  EXTERNAL_LINK_PATTERN,
  externalLinkProps,
  openExternalLink,
} from "./external-links";
import { toModuleNamespace } from "../module-helpers";

var jsxInlineMarkdown: typeof import("react/jsx-runtime");
var INLINE_MARKDOWN_PATTERN: RegExp;
var MARKDOWN_ESCAPABLE_CHARACTERS: string;
var MARKDOWN_ESCAPE_SENTINEL_PATTERN: RegExp;
var encodeMarkdownEscapes: (markdown: string) => string;
var decodeMarkdownEscapes: (
  markdown: string,
  preserveBackslashes?: boolean,
) => string;
var renderInlineCode: (key: number, text: string) => React.ReactElement;

const WORD_CHAR_PATTERN = /[A-Za-z0-9]/;
const MAX_INLINE_NESTING_DEPTH = 6;

function isWordChar(ch: string | undefined): boolean {
  return ch !== undefined && WORD_CHAR_PATTERN.test(ch);
}

function codeSpanText(markdown: string, span: Core.MarkdownCodeSpan): string {
  if (
    span.to - span.from > 2 &&
    markdown.charCodeAt(span.from) === 32 &&
    markdown.charCodeAt(span.to - 1) === 32
  ) {
    let from = span.from;
    while (from < span.to && markdown.charCodeAt(from) === 32) {
      from++;
    }
    let value: number = span.to - 1;
    while (value > from && markdown.charCodeAt(value) === 32) {
      value--;
    }
    if (
      from < span.to &&
      (markdown.charCodeAt(from) === 96 || markdown.charCodeAt(value) === 96)
    ) {
      return markdown.slice(span.from + 1, span.to - 1);
    }
  }
  return markdown.slice(span.from, span.to);
}

function createCodeSpanScanner(
  markdown: string,
): (offset: number) => Core.MarkdownCodeSpan | undefined {
  let delimiterOffsets: number[] = [],
    delimiterLengths: number[] = [];
  for (let index = 0; index < markdown.length; ) {
    if (markdown.charCodeAt(index) !== 96) {
      index++;
      continue;
    }
    let value = index;
    while (value < markdown.length && markdown.charCodeAt(value) === 96) {
      value++;
    }
    delimiterOffsets.push(index);
    delimiterLengths.push(value - index);
    index = value;
  }
  let matchingDelimiterIndices: number[] = Array(
      delimiterOffsets.length,
    ).fill(-1),
    lastDelimiterByLength = new Map<number, number>();
  for (let value: number = delimiterOffsets.length - 1; value >= 0; value--) {
    matchingDelimiterIndices[value] =
      lastDelimiterByLength.get(delimiterLengths[value]) ?? -1;
    lastDelimiterByLength.set(delimiterLengths[value], value);
  }
  let cursor: number = 0;
  return (cursorIndex: number) => {
    for (; cursor < delimiterOffsets.length; cursor++) {
      let value = delimiterOffsets[cursor];
      if (value < cursorIndex) {
        continue;
      }
      let delimiterIndex = matchingDelimiterIndices[cursor];
      if (delimiterIndex < 0) {
        continue;
      }
      let delimiterLength = delimiterLengths[cursor];
      return {
        start: value,
        end: delimiterOffsets[delimiterIndex] + delimiterLength,
        from: value + delimiterLength,
        to: delimiterOffsets[delimiterIndex],
      };
    }
    return;
  };
}

interface ParsedLinkCandidate {
  start: number;
  end: number;
  label: string;
  href: string;
  raw: string;
}

function findNextLink(
  text: string,
  fromIndex: number,
): ParsedLinkCandidate | undefined {
  for (let i = fromIndex; i < text.length; i++) {
    if (text[i] !== "[" || (i > 0 && text[i - 1] === "!")) {
      continue;
    }
    // 查找匹配的 ]，跳过内部的反引号与一层嵌套 []
    let j = i + 1;
    let bracketDepth = 0;
    let foundCloseBracket = -1;
    while (j < text.length) {
      const ch = text[j]!;
      if (ch === "\n") {
        break;
      }
      if (ch === "`") {
        let ticks = 1;
        while (j + ticks < text.length && text[j + ticks] === "`") {
          ticks++;
        }
        const closeTicks = text.indexOf("`".repeat(ticks), j + ticks);
        if (closeTicks >= 0 && text.slice(j + ticks, closeTicks).indexOf("\n") === -1) {
          j = closeTicks + ticks;
          continue;
        }
      }
      if (ch === "[") {
        bracketDepth++;
      } else if (ch === "]") {
        if (bracketDepth === 0) {
          foundCloseBracket = j;
          break;
        }
        bracketDepth--;
      }
      j++;
    }
    if (foundCloseBracket < 0 || text[foundCloseBracket + 1] !== "(") {
      continue;
    }
    const label = text.slice(i + 1, foundCloseBracket);
    if (label === "") {
      continue;
    }
    // 解析 (href)，允许一层平衡括号，不允许空白字符
    let k = foundCloseBracket + 2;
    let parenDepth = 0;
    let foundCloseParen = -1;
    while (k < text.length) {
      const ch = text[k]!;
      if (/\s/.test(ch)) {
        break;
      }
      if (ch === "(") {
        parenDepth++;
      } else if (ch === ")") {
        if (parenDepth === 0) {
          foundCloseParen = k;
          break;
        }
        parenDepth--;
      }
      k++;
    }
    if (foundCloseParen < 0) {
      continue;
    }
    const href = text.slice(foundCloseBracket + 2, foundCloseParen);
    if (href === "") {
      continue;
    }
    return {
      start: i,
      end: foundCloseParen + 1,
      label,
      href,
      raw: text.slice(i, foundCloseParen + 1),
    };
  }
  return undefined;
}

interface ParsedDelimiterCandidate {
  kind: "bold" | "italic" | "strike";
  start: number;
  end: number;
  inner: string;
}

function findNextDelimited(
  text: string,
  fromIndex: number,
  marker: "**" | "__" | "~~" | "*" | "_",
  kind: "bold" | "italic" | "strike",
): ParsedDelimiterCandidate | undefined {
  const len = marker.length;
  const isUnderscore = marker[0] === "_";
  for (let i = fromIndex; i <= text.length - len * 2; i++) {
    if (!text.startsWith(marker, i)) {
      continue;
    }
    // 单星号/单下划线不匹配双重分隔符
    if (len === 1 && (text[i + 1] === marker || text[i - 1] === marker)) {
      i += text[i + 1] === marker ? 1 : 0;
      continue;
    }
    if (isUnderscore && isWordChar(text[i - 1])) {
      continue;
    }
    const afterOpen = text[i + len];
    if (afterOpen === undefined || afterOpen === "\n" || /\s/.test(afterOpen)) {
      continue;
    }
    // 查找闭合分隔符（跳过内部的反引号 span）
    let j = i + len;
    while (j <= text.length - len) {
      if (text[j] === "`") {
        let ticks = 1;
        while (j + ticks < text.length && text[j + ticks] === "`") {
          ticks++;
        }
        const closeTicks = text.indexOf("`".repeat(ticks), j + ticks);
        if (closeTicks >= 0) {
          j = closeTicks + ticks;
          continue;
        }
      }
      if (text.startsWith(marker, j)) {
        // 对于单字符 * / _，如果后面紧跟着同名字符，跳过闭合双字符边界让内部嵌套优先闭合
        if (len === 1 && text[j + 1] === marker) {
          // 例：*foo **bar*** 中在 "**" 处跳过成对 "**"，直到最后单个 "*"
          if (text[j + 2] === marker && j > i + len) {
            j += 2;
            continue;
          }
          j++;
          continue;
        }
        const beforeClose = text[j - 1];
        if (beforeClose !== undefined && !/\s/.test(beforeClose)) {
          if (!isUnderscore || !isWordChar(text[j + len])) {
            const inner = text.slice(i + len, j);
            if (inner !== "") {
              return {
                kind,
                start: i,
                end: j + len,
                inner,
              };
            }
          }
        }
      }
      j++;
    }
  }
  return undefined;
}

function isSafeInternalRelativeHref(href: string): boolean {
  if (href === "" || href.startsWith("#") || href.startsWith("//")) {
    return false;
  }
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(href)) {
    return false;
  }
  return !/[\u0000-\u001f\u007f]/.test(href);
}

function decodeTokensEscapes(
  tokens: Core.InlineMarkdownToken[],
): void {
  for (const token of tokens) {
    token.text = decodeMarkdownEscapes(token.text, token.kind === "code");
    if (token.kind === "link") {
      token.href = decodeMarkdownEscapes(token.href);
    }
    if ("children" in token && token.children !== undefined) {
      decodeTokensEscapes(token.children);
    }
  }
}

function mergeAdjacentTextTokens(
  tokens: Core.InlineMarkdownToken[],
): Core.InlineMarkdownToken[] {
  const merged: Core.InlineMarkdownToken[] = [];
  for (const token of tokens) {
    const last = merged[merged.length - 1];
    if (token.kind === "text" && last?.kind === "text") {
      last.text += token.text;
    } else {
      merged.push(token);
    }
  }
  return merged;
}

function tokenizeInlineRecursive(
  markdown: string,
  rawMarkdown: string,
  wasEscaped: boolean,
  tokenizeOptions: Core.InlineMarkdownOptions | undefined,
  depth: number,
  insideLink: boolean,
): Core.InlineMarkdownToken[] {
  if (markdown === "") {
    return [];
  }
  if (depth >= MAX_INLINE_NESTING_DEPTH) {
    return [{ kind: "text", text: markdown }];
  }
  const tokens: Core.InlineMarkdownToken[] = [];
  const nextCodeSpan = createCodeSpanScanner(markdown);
  let offset = 0;
  while (offset < markdown.length) {
    const codeSpan = nextCodeSpan(offset);
    const link = insideLink ? undefined : findNextLink(markdown, offset);
    const strike = findNextDelimited(markdown, offset, "~~", "strike");
    const boldStar = findNextDelimited(markdown, offset, "**", "bold");
    const boldUnder = findNextDelimited(markdown, offset, "__", "bold");
    const italicStar = findNextDelimited(markdown, offset, "*", "italic");
    const italicUnder = findNextDelimited(markdown, offset, "_", "italic");

    let earliestStart = Number.POSITIVE_INFINITY;
    let choice:
      | { kind: "code"; span: Core.MarkdownCodeSpan }
      | { kind: "link"; link: ParsedLinkCandidate }
      | { kind: "delim"; delim: ParsedDelimiterCandidate }
      | null = null;

    if (codeSpan !== undefined && codeSpan.start < earliestStart) {
      earliestStart = codeSpan.start;
      choice = { kind: "code", span: codeSpan };
    }
    if (link !== undefined && link.start < earliestStart) {
      earliestStart = link.start;
      choice = { kind: "link", link };
    }
    for (const delim of [strike, boldStar, boldUnder, italicStar, italicUnder]) {
      if (delim !== undefined && delim.start < earliestStart) {
        earliestStart = delim.start;
        choice = { kind: "delim", delim };
      }
    }

    if (choice === null) {
      tokens.push({ kind: "text", text: markdown.slice(offset) });
      break;
    }
    if (earliestStart > offset) {
      tokens.push({ kind: "text", text: markdown.slice(offset, earliestStart) });
    }

    if (choice.kind === "code") {
      tokens.push({
        kind: "code",
        text: codeSpanText(markdown, choice.span),
      });
      offset = choice.span.end;
      continue;
    }

    if (choice.kind === "link") {
      const candidate = choice.link;
      const decodedHref = wasEscaped
        ? decodeMarkdownEscapes(candidate.href)
        : candidate.href;
      const children = tokenizeInlineRecursive(
        candidate.label,
        rawMarkdown,
        wasEscaped,
        tokenizeOptions,
        depth + 1,
        true,
      );
      const isExternal =
        EXTERNAL_LINK_PATTERN.test(candidate.href) &&
        (tokenizeOptions?.linksTo === undefined ||
          tokenizeOptions.linksTo.has(decodedHref));
      const isAnchor =
        decodedHref.startsWith("#") &&
        decodedHref.length > 1 &&
        tokenizeOptions?.allowInternalLinks !== false;
      const isInternal =
        tokenizeOptions?.allowInternalLinks === true &&
        isSafeInternalRelativeHref(decodedHref);

      if (isExternal) {
        tokens.push({
          kind: "link",
          linkKind: "external",
          text: candidate.label,
          href: candidate.href,
          ...(children.length > 0 ? { children } : {}),
        });
      } else if (isAnchor) {
        tokens.push({
          kind: "link",
          linkKind: "anchor",
          text: candidate.label,
          href: candidate.href,
          ...(children.length > 0 ? { children } : {}),
        });
      } else if (isInternal) {
        tokens.push({
          kind: "link",
          linkKind: "internal",
          text: candidate.label,
          href: candidate.href,
          ...(children.length > 0 ? { children } : {}),
        });
      } else {
        tokens.push({
          kind: "text",
          text:
            tokenizeOptions?.literalUnsafeLinks === true
              ? candidate.raw
              : candidate.label,
        });
      }
      offset = candidate.end;
      continue;
    }

    const delim = choice.delim;
    const children = tokenizeInlineRecursive(
      delim.inner,
      rawMarkdown,
      wasEscaped,
      tokenizeOptions,
      depth + 1,
      insideLink,
    );
    tokens.push({
      kind: delim.kind,
      text: delim.inner,
      ...(children.length > 0 ? { children } : {}),
    });
    offset = delim.end;
  }
  return mergeAdjacentTextTokens(tokens);
}

function tokenizeInlineMarkdown(
  markdown: string,
  tokenizeOptions?: Core.InlineMarkdownOptions,
): Core.InlineMarkdownToken[] {
  const escapedMarkdown =
    tokenizeOptions?.escapes === true
      ? encodeMarkdownEscapes(markdown)
      : markdown;
  const wasEscaped = escapedMarkdown !== markdown;
  const tokens = tokenizeInlineRecursive(
    escapedMarkdown,
    markdown,
    wasEscaped,
    tokenizeOptions,
    0,
    false,
  );
  if (wasEscaped) {
    decodeTokensEscapes(tokens);
  }
  return tokens;
}

function tokenizeCodeSpans(markdown: string): Core.InlineMarkdownToken[] {
  let tokens: Core.InlineMarkdownToken[] = [],
    nextCodeSpan = createCodeSpanScanner(markdown),
    offset = 0;
  for (
    let value = nextCodeSpan(offset);
    value !== undefined;
    value = nextCodeSpan(offset)
  ) {
    if (value.start > offset) {
      tokens.push({
        kind: "text",
        text: markdown.slice(offset, value.start),
      });
    }
    tokens.push({
      kind: "code",
      text: codeSpanText(markdown, value),
    });
    offset = value.end;
  }
  if (offset < markdown.length) {
    tokens.push({
      kind: "text",
      text: markdown.slice(offset),
    });
  }
  return tokens;
}

function renderCodeSpans(markdown: string): React.ReactNode {
  if (!markdown.includes("`")) {
    return markdown;
  }
  return tokenizeCodeSpans(markdown).map(
    (source: Core.InlineMarkdownToken, tokenIndex: number) =>
      source.kind === "code"
        ? renderInlineCode(tokenIndex, source.text)
        : source.text,
  );
}

function renderInlineTokens(
  tokens: readonly Core.InlineMarkdownToken[],
  renderOptions: Core.InlineMarkdownOptions | undefined,
  escapesEnabled: boolean,
): React.ReactNode {
  return tokens.map((source, tokenIndex) => {
    const renderChildren = () =>
      "children" in source && source.children !== undefined
        ? renderInlineTokens(source.children, renderOptions, escapesEnabled)
        : escapesEnabled
          ? source.text
          : renderCodeSpans(source.text);

    switch (source.kind) {
      case "bold":
        return <strong key={tokenIndex}>{renderChildren()}</strong>;
      case "italic":
        return <em key={tokenIndex}>{renderChildren()}</em>;
      case "strike":
        return <del key={tokenIndex}>{renderChildren()}</del>;
      case "code":
        return renderInlineCode(tokenIndex, source.text);
      case "link": {
        const linkMode = renderOptions?.links ?? "live";
        const linkKind = source.linkKind ?? "external";
        const linkTabIndex = renderOptions?.linkTabIndex;
        const content =
          source.children !== undefined
            ? renderInlineTokens(source.children, renderOptions, escapesEnabled)
            : source.text;

        if (linkKind === "internal" || linkKind === "anchor") {
          return (
            <a
              key={tokenIndex}
              href={linkKind === "anchor" ? source.href : "#"}
              data-href={source.href}
              data-md-link={linkKind}
              className={EXTERNAL_LINK_CLASS_NAME + " ds-md-link-internal cursor-pointer"}
              tabIndex={linkTabIndex}
              onClick={(event: React.MouseEvent<HTMLAnchorElement>) => {
                event.preventDefault();
                event.stopPropagation();
                renderOptions?.onNavigateLink?.(source.href);
              }}
            >
              {content}
            </a>
          );
        }

        if (
          linkMode === "live" &&
          classifyExternalLink(source.href) === null
        ) {
          return content;
        }
        const baseProps = externalLinkProps(source.href, linkMode);
        if (linkMode === "live") {
          return (
            <a
              key={tokenIndex}
              {...baseProps}
              data-href={source.href}
              data-md-link={"external"}
              title={source.href + EXTERNAL_LINK_OPEN_HINT}
              tabIndex={linkTabIndex}
              onClick={(event: React.MouseEvent<HTMLAnchorElement>) => {
                event.preventDefault();
                event.stopPropagation();
                if (event.metaKey || event.ctrlKey) {
                  openExternalLink(source.href);
                }
              }}
            >
              {content}
            </a>
          );
        }
        return (
          <a
            key={tokenIndex}
            {...baseProps}
            {...(linkTabIndex === undefined ? {} : { tabIndex: linkTabIndex })}
          >
            {content}
          </a>
        );
      }
      default:
        return source.text;
    }
  });
}

function renderInlineMarkdown(
  markdown: string,
  renderOptions?: Core.InlineMarkdownOptions,
): React.ReactNode {
  const escapesEnabled = renderOptions?.escapes === true;
  const tokens = tokenizeInlineMarkdown(markdown, {
    escapes: escapesEnabled,
    literalUnsafeLinks: renderOptions?.literalUnsafeLinks === true,
    linksTo: renderOptions?.linksTo,
    links: renderOptions?.links,
    allowInternalLinks: renderOptions?.allowInternalLinks,
    onNavigateLink: renderOptions?.onNavigateLink,
  });
  if (tokens.length === 1 && tokens[0]?.kind === "text") {
    return tokens[0].text;
  }
  return renderInlineTokens(tokens, renderOptions, escapesEnabled);
}

export {
  codeSpanText,
  createCodeSpanScanner,
  decodeMarkdownEscapes,
  encodeMarkdownEscapes,
  INLINE_MARKDOWN_PATTERN,
  jsxInlineMarkdown,
  MARKDOWN_ESCAPABLE_CHARACTERS,
  MARKDOWN_ESCAPE_SENTINEL_PATTERN,
  renderCodeSpans,
  renderInlineCode,
  renderInlineMarkdown,
  renderInlineTokens,
  tokenizeCodeSpans,
  tokenizeInlineMarkdown,
};

export function installEditorInlineMarkdown(): () => void {
  return () => {
    jsxInlineMarkdown = toModuleNamespace(
      loadJsxNamespace(),
      1,
    );
    INLINE_MARKDOWN_PATTERN =
      /(\*\*([^*]+)\*\*)|(\*([^*]+)\*)|(\[([^\]\[]+)\]\(([^)\s\[]+)\))/g;
    MARKDOWN_ESCAPABLE_CHARACTERS = "*`[]\\~_";
    MARKDOWN_ESCAPE_SENTINEL_PATTERN = /[\uFDD0-\uFDD6]/g;
    encodeMarkdownEscapes = (markdown: string) =>
      markdown
        .replace(MARKDOWN_ESCAPE_SENTINEL_PATTERN, "")
        .replace(/\\([*\u0060[\]\\~_])/g, (_escapedChar: string, character: string) =>
          String.fromCharCode(
            64976 + MARKDOWN_ESCAPABLE_CHARACTERS.indexOf(character),
          ),
        );
    decodeMarkdownEscapes = (markdown: string, preserveBackslashes = false) =>
      markdown.replace(
        MARKDOWN_ESCAPE_SENTINEL_PATTERN,
        (character: string): string =>
          (preserveBackslashes ? "\\" : "") +
          (MARKDOWN_ESCAPABLE_CHARACTERS[character.charCodeAt(0) - 64976] ?? ""),
      );
    renderInlineCode = (key: number, text: string) => (
      <code
        key={key}
        className={"ds-md-inline-code rounded bg-bg-warm px-1 font-mono text-[0.9em]"}
      >
        {text}
      </code>
    );
  };
}
