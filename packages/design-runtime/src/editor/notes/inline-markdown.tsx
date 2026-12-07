/** Restored application module; prepare first, initialize in original order. */
import type { NoteInlineParseOptions, NoteInlineToken } from "../../contracts/notes";
import { load_react_jsx_runtime } from "../../dependencies";
import { LinksNavigationHttpsPattern } from "../links/navigation";
import { toModuleNamespace } from "../../module-helpers";

/** 一段代码片段在文本中的位置。 */
interface MarkdownCodeSpan {
  start: number;
  end: number;
  from: number;
  to: number;
}

var jsxNotesInlineMarkdown: typeof import("react/jsx-runtime");
const NotesInlineMarkdownPattern = /(\*\*([^*]+)\*\*)|(\*([^*]+)\*)|(\[([^\]\[]+)\]\(([^)\s\[]+)\))/g;
const inlineMarkdownEscapedChars = "*`[]\\";
const NotesInlineMarkdownUFDDUFDDPattern = /[\uFDD0-\uFDD4]/g;
const encodeEscapes = (text: string) =>
  text
    .replace(NotesInlineMarkdownUFDDUFDDPattern, "")
    .replace(
      /\\([*\u0060[\]\\])/g,
      (matchedText: string, escapedChar: string): string =>
        String.fromCharCode(64976 + inlineMarkdownEscapedChars.indexOf(escapedChar)),
    );
const decodeEscapes = (
  text: string,
  shouldEscape = false,
): string =>
  text.replace(
    NotesInlineMarkdownUFDDUFDDPattern,
    (placeholder: string): string =>
      (shouldEscape ? "\\" : "") + (inlineMarkdownEscapedChars[placeholder.charCodeAt(0) - 64976] ?? ""),
  );
function trimCodeSpanPadding(text: string, span: MarkdownCodeSpan): string {
  if (
    span.to - span.from > 2 &&
    text.charCodeAt(span.from) === 32 &&
    text.charCodeAt(span.to - 1) === 32
  ) {
    let from = span.from;
    for (; from < span.to && text.charCodeAt(from) === 32; ) from++;
    let innerEnd = span.to - 1;
    for (; innerEnd > from && text.charCodeAt(innerEnd) === 32; ) innerEnd--;
    if (
      from < span.to &&
      (text.charCodeAt(from) === 96 || text.charCodeAt(innerEnd) === 96)
    )
      return text.slice(span.from + 1, span.to - 1);
  }
  return text.slice(span.from, span.to);
}
function scanMarkdownCodeSpans(text: string): (fromIndex: number) => MarkdownCodeSpan | undefined {
  let runStarts: number[] = [],
    runLengths: number[] = [];
  for (let scanIndex = 0; scanIndex < text.length; ) {
    if (text.charCodeAt(scanIndex) !== 96) {
      scanIndex++;
      continue;
    }
    let runEnd = scanIndex;
    for (; runEnd < text.length && text.charCodeAt(runEnd) === 96; )
      runEnd++;
    runStarts.push(scanIndex);
    runLengths.push(runEnd - scanIndex);
    scanIndex = runEnd;
  }
  let closingRunIndex: number[] = new Array(runStarts.length).fill(-1),
    nextRunByLength = new Map<number, number>();
  for (let runIndex = runStarts.length - 1; runIndex >= 0; runIndex--) {
    closingRunIndex[runIndex] = nextRunByLength.get(runLengths[runIndex]) ?? -1;
    nextRunByLength.set(runLengths[runIndex], runIndex);
  }
  let index = 0;
  return (fromIndex: number) => {
    for (; index < runStarts.length; index++) {
      let openStart = runStarts[index];
      if (openStart < fromIndex) continue;
      let closeRun = closingRunIndex[index];
      if (closeRun < 0) continue;
      let runLength = runLengths[index];
      return {
        start: openStart,
        end: runStarts[closeRun] + runLength,
        from: openStart + runLength,
        to: runStarts[closeRun],
      };
    }
  };
}
function escapeMarkdownInline(text: string) {
  return text.replace(/[*\u0060[\]\\]/g, "\\$&");
}
function parseNoteInlineMarkdown(
  markdown: string,
  parseOptions?: NoteInlineParseOptions,
): NoteInlineToken[] {
  let tokens: NoteInlineToken[] = [],
    workingText: string =
      parseOptions?.escapes === true ? encodeEscapes(markdown) : markdown,
    findNextCodeSpan = scanMarkdownCodeSpans(workingText),
    pendingMatch: RegExpExecArray | null | undefined,
    index = 0;
  for (; index < workingText.length; ) {
    let codeSpan: MarkdownCodeSpan | undefined = findNextCodeSpan(index);
    (pendingMatch === undefined || (pendingMatch !== null && pendingMatch.index < index)) &&
      ((NotesInlineMarkdownPattern.lastIndex = index),
      (pendingMatch = NotesInlineMarkdownPattern.exec(workingText)));
    if (pendingMatch === null && codeSpan === undefined) {
      tokens.push({
        kind: "text",
        text: workingText.slice(index),
      });
      break;
    }
    if (
      codeSpan !== undefined &&
      (pendingMatch === null || codeSpan.start < pendingMatch.index)
    ) {
      codeSpan.start > index &&
        tokens.push({
          kind: "text",
          text: workingText.slice(index, codeSpan.start),
        });
      tokens.push({
        kind: "code",
        text: trimCodeSpanPadding(workingText, codeSpan),
      });
      index = codeSpan.end;
      continue;
    }
    // 上面的分支保证这里一定有一处行内匹配。
    let match: RegExpExecArray = pendingMatch!;
    match.index > index &&
      tokens.push({
        kind: "text",
        text: workingText.slice(index, match.index),
      });
    match[2] !== undefined
      ? tokens.push({
          kind: "bold",
          text: match[2],
        })
      : match[4] !== undefined
        ? tokens.push({
            kind: "italic",
            text: match[4],
          })
        : match[6] !== undefined &&
          match[7] !== undefined &&
          (LinksNavigationHttpsPattern.test(match[7]) &&
          (parseOptions?.linksTo === undefined ||
            parseOptions.linksTo.has(
              workingText === markdown
                ? match[7]
                : decodeEscapes(match[7]),
            ))
            ? tokens.push({
                kind: "link",
                text: match[6],
                href: match[7],
              })
            : tokens.push({
                kind: "text",
                text:
                  parseOptions?.literalUnsafeLinks === true
                    ? match[0]
                    : match[6],
              }));
    index = match.index + match[0].length;
  }
  let mergedTokens: NoteInlineToken[] = [];
  for (let token of tokens) {
    let lastToken = mergedTokens[mergedTokens.length - 1];
    token.kind === "text" && lastToken?.kind === "text"
      ? (lastToken.text += token.text)
      : mergedTokens.push(token);
  }
  if (workingText !== markdown)
    for (let mergedToken of mergedTokens) {
      mergedToken.text = decodeEscapes(
        mergedToken.text,
        mergedToken.kind === "code",
      );
      mergedToken.kind === "link" &&
        // 链接 token 由上面的构造保证带 href。
        (mergedToken.href = decodeEscapes(mergedToken.href!));
    }
  return mergedTokens;
}
export {
  escapeMarkdownInline,
  jsxNotesInlineMarkdown,
  NotesInlineMarkdownPattern,
  encodeEscapes as NotesInlineMarkdownReplace,
  decodeEscapes,
  NotesInlineMarkdownUFDDUFDDPattern,
  parseNoteInlineMarkdown,
  scanMarkdownCodeSpans,
  trimCodeSpanPadding,
  inlineMarkdownEscapedChars,
};
// 保留 install（spec 例外 ① 懒加载：经 load_react_jsx_runtime 取得 React 运行时命名空间，须在启动注入 React 后执行）
export function installEditorNotesInlineMarkdown(): () => void {
  return () => {
    jsxNotesInlineMarkdown = toModuleNamespace(
      load_react_jsx_runtime(),
      1,
    );
  };
}
