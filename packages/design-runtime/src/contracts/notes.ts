/** 便签 Markdown 解析结果的共享数据形状；只含类型。 */

/** 行内 Markdown 解析出的一枚 token。 */
export interface NoteInlineToken {
  kind: "text" | "bold" | "italic" | "code" | "link";
  text: string;
  href?: string;
}

/** 行内 Markdown 的解析选项。 */
export interface NoteInlineParseOptions {
  escapes?: boolean;
  literalUnsafeLinks?: boolean;
  linksTo?: ReadonlySet<string>;
}

/** 便签文本解析出的一个块。 */
export type NoteBlock =
  | { kind: "p"; text: string }
  | { kind: "ul"; items: string[] }
  | { kind: "ol"; start: number; items: string[] };

/** 便签块的解析选项。 */
export interface NoteBlocksParseOptions {
  lists?: boolean;
}

/** 便签 Markdown 写回 DOM 时的解析选项。 */
export interface NoteMarkdownParseOptions extends NoteBlocksParseOptions {
  linksTo?: ReadonlySet<string>;
}
