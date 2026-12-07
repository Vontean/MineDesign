import { uiMessage } from '@minedesign/contracts/ui-messages';
/** Restored application module; prepare first, initialize in original order. */
import type { ReactNode } from "react";
import type { NoteBlock, NoteBlocksParseOptions, NoteInlineToken } from "../../contracts/notes";
import { load_react_jsx_runtime } from "../../dependencies";
import { parseNoteInlineMarkdown } from "./inline-markdown";
import { toModuleNamespace } from "../../module-helpers";

var jsxNotesBlocks: typeof import("react/jsx-runtime");
const bulletListPattern = /^ *[-•*] (.*)$/;
const orderedListPattern = /^ *(\d{1,3})\. (.*)$/;
const escapedMarkerPattern = /^( *(?:\d{1,3})?)\\([-•.](?= ))/;
const NotesBlocksReplace = (text: string): string =>
  text
    .replace(/^( *)([-•])(?= )/, "$1\\$2")
    .replace(/^( *\d{1,3})\.(?= )/, "$1\\.");
const normalizeBlocksText = (text: string): string =>
  serializeNoteBlocks(parseNoteBlocks(text))
    .replace(/(?:\n(?:- |\d{1,3}\. )?)+$/, "")
    .replace(/^(?:- |\d{1,3}\. )$/, "");
const NotesBlocksEscapesLiteralUnsafeLinksConfig = {
  escapes: true,
  literalUnsafeLinks: true,
};
const NotesBlocksHandler = (text: string, linksTo?: ReadonlySet<string>): NoteInlineToken[] =>
  parseNoteInlineMarkdown(
    text,
    linksTo
      ? {
          ...NotesBlocksEscapesLiteralUnsafeLinksConfig,
          linksTo: linksTo,
        }
      : NotesBlocksEscapesLiteralUnsafeLinksConfig,
  );
const NotesBlocksMap = (items: string[]): ReactNode[] =>
  items.map(
    (item: string, index: number): ReactNode => (
      <li key={index}>
        {item === "" ? (<br />) : (renderNoteInlineMarkdown(item))}
      </li>
    ),
  );
function parseNoteBlocks(text: string, parseOptions?: NoteBlocksParseOptions): NoteBlock[] {
  let blocks: NoteBlock[] = [],
    listsEnabled = parseOptions?.lists !== false;
  for (let line of text
    .replace(/\u00a0/g, " ")
    .replace(/[\uFDD0-\uFDD4]/g, "")
    .replace(/\n$/, "").split(`
`)) {
    let lastBlock = blocks[blocks.length - 1],
      bulletMatch = listsEnabled ? bulletListPattern.exec(line) : null,
      orderedMatch =
        bulletMatch || !listsEnabled ? null : orderedListPattern.exec(line);
    bulletMatch
      ? lastBlock?.kind === "ul"
        ? lastBlock.items.push(bulletMatch[1] ?? "")
        : blocks.push({
            kind: "ul",
            items: [bulletMatch[1] ?? ""],
          })
      : orderedMatch
        ? lastBlock?.kind === "ol"
          ? lastBlock.items.push(orderedMatch[2] ?? "")
          : blocks.push({
              kind: "ol",
              start: Number(orderedMatch[1]),
              items: [orderedMatch[2] ?? ""],
            })
        : blocks.push({
            kind: "p",
            text: listsEnabled
              ? line.replace(escapedMarkerPattern, "$1$2")
              : line,
          });
  }
  return blocks;
}
function serializeNoteBlocks(blocks: NoteBlock[]): string {
  let lines: string[] = [];
  for (let block of blocks)
    if (block.kind === "p") lines.push(NotesBlocksReplace(block.text));
    else if (block.kind === "ul")
      for (let item of block.items) lines.push("- " + item);
    else
      block.items.forEach(
        (item: string, itemIndex: number): number =>
          lines.push(
            String(Math.min(block.start + itemIndex, 999)) + ". " + item,
          ),
      );
  return lines.join(`
`);
}
function renderNoteInlineMarkdown(text: string): ReactNode[] {
  return NotesBlocksHandler(text).map(
    (source: NoteInlineToken, index: number): ReactNode =>
      source.kind === "bold" ? (
        <strong key={index}>{source.text}</strong>
      ) : source.kind === "italic" ? (
        <em key={index}>{source.text}</em>
      ) : source.kind === "code" ? (
        <code key={index}>{source.text}</code>
      ) : source.kind === "link" ? (
        <a key={index} data-href={source.href} title={source.href}>
          {source.text}
        </a>
      ) : (
        source.text
      ),
  );
}
function noteRichTextCost(text: string): number {
  let cost = 0;
  for (let block of parseNoteBlocks(text))
    for (let item of (block.kind === "p"
      ? [block.text]
      : block.items))
      cost +=
        1 +
        NotesBlocksHandler(item).filter(
          (source: NoteInlineToken): boolean => source.kind !== "text",
        ).length;
  return cost;
}
function renderNoteMarkdown(text: string): ReactNode[] {
  return parseNoteBlocks(text).map(
    (source: NoteBlock, index: number): ReactNode =>
      source.kind === "p" ? (
        <div key={index}>
          {source.text === "" ? (<br />) : (renderNoteInlineMarkdown(source.text))}
        </div>
      ) : source.kind === "ul" ? (
        <ul key={index}>{NotesBlocksMap(source.items)}</ul>
      ) : (
        <ol key={index} start={source.start}>
          {NotesBlocksMap(source.items)}
        </ol>
      ),
  );
}
export {
  jsxNotesBlocks,
  noteRichTextCost,
  NotesBlocksEscapesLiteralUnsafeLinksConfig,
  NotesBlocksHandler,
  NotesBlocksMap,
  bulletListPattern as NotesBlocksPattern,
  orderedListPattern,
  escapedMarkerPattern,
  NotesBlocksReplace,
  normalizeBlocksText,
  parseNoteBlocks,
  renderNoteInlineMarkdown,
  renderNoteMarkdown,
  serializeNoteBlocks,
};
// 保留 install（spec 例外 ① 懒加载：经 load_react_jsx_runtime 取得 React 运行时命名空间，须在启动注入 React 后执行）
export function installEditorNotesBlocks(): () => void {
  return () => {
    jsxNotesBlocks = toModuleNamespace(
      load_react_jsx_runtime(),
      1,
    );
  };
}
