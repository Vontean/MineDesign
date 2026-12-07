/** Restored application module; prepare first, initialize in original order. */
import type { NoteInlineToken, NoteMarkdownParseOptions } from "../../contracts/notes";
import { NotesBlocksHandler, escapedMarkerPattern, NotesBlocksReplace, parseNoteBlocks } from "./blocks";
import { escapeMarkdownInline } from "./inline-markdown";

/** 序列化时的一段文本及其格式。 */
type NoteDomSegment = {
  k: string;
  text: string;
  href?: string;
};

const NotesDomRepeat = (codeText: string): string | null => {
  let fence = "`".repeat(
    (codeText.match(/\u0060+/g) ?? []).reduce(
      (maxRun: number, run: string): number =>
        Math.max(maxRun, run.length),
      0,
    ) + 1,
  );
  for (let padding of ["", " "]) {
    let candidate = fence + padding + codeText + padding + fence,
      parsedTokens = NotesBlocksHandler(candidate);
    if (
      parsedTokens.length === 1 &&
      parsedTokens[0]?.kind === "code" &&
      parsedTokens[0].text === codeText
    )
      return candidate;
  }
  return null;
};
const NotesDomHandler = (text: string): boolean =>
  NotesDomRepeat(text) !== null;
const NotesDomBSTRONGIConfig: Record<string, string> = {
  B: "bold",
  STRONG: "bold",
  I: "italic",
  EM: "italic",
  CODE: "code",
};
const NotesDomBLOCKQUOTESECTIONPattern = /^(DIV|P|LI|UL|OL|H[1-6]|BLOCKQUOTE|PRE|SECTION|ARTICLE|TABLE|TR)$/;
const NotesDomHttpsPattern = /^https?:\/\/[^)\s]*$/;
const NotesDomJoin = (text: string): string =>
  text
    .split(
      `
`,
    )
    .map(
      (line: string): string =>
        NotesBlocksReplace(
          escapeMarkdownInline(line),
        ),
    ).join(`
`);
const NotesDomReplace = (text: string): string =>
  text
    .split(
      `
`,
    )
    .map(
      (line: string): string =>
        line.replace(escapedMarkerPattern, "$1$2"),
    )
    .join(
      `
`,
    )
    .replace(/\\([*\u0060[\]\\])/g, "$1");
const unescapeNoteText = (text: string): string => {
  let unescapedText = NotesDomReplace(text);
  return NotesDomJoin(unescapedText) === text ? unescapedText : text;
};
function createNoteInlineDom(
  doc: Document,
  markdown: string,
  parseOptions?: ReadonlySet<string>,
): Node[] {
  let tokens = NotesBlocksHandler(markdown, parseOptions);
  return tokens.every((token: NoteInlineToken): boolean => token.text === "")
    ? [doc.createElement("br")]
    : tokens.map((source: NoteInlineToken): Node => {
        if (source.kind === "text") return doc.createTextNode(source.text);
        // 四种行内格式各对应一个 HTML 标签。
        let element = doc.createElement(
          (
            {
              bold: "strong",
              italic: "em",
              code: "code",
              link: "a",
              // 四种格式各对应一个标签名。
            } as Record<string, string>
          )[source.kind],
        );
        element.textContent = source.text;
        (source.kind === "code" || source.kind === "link") &&
          (element.contentEditable = "false");
        source.kind === "link" &&
          // 链接 token 由解析器保证带 href。
          ((element.dataset.href = source.href!), (element.title = source.href!));
        return element;
      });
}
function applyNoteMarkdownDom(
  element: Element,
  markdown: string,
  parseOptions?: NoteMarkdownParseOptions,
) {
  let ownerDocument = element.ownerDocument;
  element.replaceChildren();
  for (let block of parseNoteBlocks(
    markdown,
    parseOptions,
  )) {
    if (block.kind === "p") {
      let paragraph = ownerDocument.createElement("div");
      paragraph.append(
        ...createNoteInlineDom(ownerDocument, block.text, parseOptions?.linksTo),
      );
      element.append(paragraph);
      continue;
    }
    let listElement = ownerDocument.createElement(block.kind);
    block.kind === "ol" &&
      block.start !== 1 &&
      listElement.setAttribute("start", String(block.start));
    for (let itemText of block.items) {
      let listItem = ownerDocument.createElement("li");
      listItem.append(
        ...createNoteInlineDom(ownerDocument, itemText, parseOptions?.linksTo),
      );
      listElement.append(listItem);
    }
    element.append(listElement);
  }
}
function serializeNoteDom(root: Element, serializeOptions?: { lists?: boolean }): string {
  let listsEnabled = serializeOptions?.lists !== false,
    lines: string[] = [],
    linePrefix = "",
    lineSegments: NoteDomSegment[] = [],
    pendingRun: NoteDomSegment | null = null,
    activeFormat: { k: string } | null = null,
    hasLineContent = false,
    formatMarkers: Record<string, string> = {
      bold: "**",
      italic: "*",
      code: "`",
    },
    flushPendingRun = (): void => {
      if (!pendingRun) return;
      let [, leadingSpace = "", innerText = "", trailingSpace = ""] =
        (pendingRun.k === "code" ? /^()(.*)()$/s : /^(\s*)(.*?)(\s*)$/s).exec(
          pendingRun.text,
        ) ?? [];
      innerText === "" || (pendingRun.k === "code" && !NotesDomHandler(innerText))
        ? lineSegments.push({
            k: "text",
            text: pendingRun.text,
          })
        : lineSegments.push(
            {
              k: "text",
              text: leadingSpace,
            },
            {
              k: pendingRun.k,
              text: innerText,
            },
            {
              k: "text",
              text: trailingSpace,
            },
          );
      pendingRun = null;
    },
    fingerprintSegments = (segments: NoteDomSegment[]): string => {
      let mergedSegments: NoteDomSegment[] = [];
      for (let segment of segments) {
        let lastSegment = mergedSegments[mergedSegments.length - 1];
        segment.k === "text" && lastSegment?.k === "text"
          ? (lastSegment.text += segment.text)
          : (segment.text !== "" || segment.k !== "text") &&
            mergedSegments.push({
              ...segment,
            });
      }
      return mergedSegments
        .map(
          (mergedSegment: NoteDomSegment): string =>
            mergedSegment.k + "" + mergedSegment.text + "" + (mergedSegment.href ?? ""),
        )
        .join("");
    },
    escapeLinkText = (text: string): string =>
      text.replace(/[\\[\]]/g, "\\$&"),
    separateAdjacentCode = (segments: NoteDomSegment[]): NoteDomSegment[] => {
      let spacedSegments: NoteDomSegment[] = [];
      for (let segment of segments) {
        segment.k === "code" &&
          spacedSegments[spacedSegments.length - 1]?.k === "code" &&
          spacedSegments.push({
            k: "text",
            text: " ",
          });
        spacedSegments.push(segment);
      }
      return spacedSegments;
    },
    renderSegments = (segments: NoteDomSegment[]): string =>
      segments
        .map(
          (segment: NoteDomSegment): string =>
            segment.k === "text"
              ? escapeMarkdownInline(segment.text)
              : segment.k === "link"
                ? "[" +
                  escapeLinkText(segment.text) +
                  "](" +
                  (segment.href ?? "").replace(/[\\[]/g, "\\$&") +
                  ")"
                : segment.k === "code"
                  ? (NotesDomRepeat(segment.text) ??
                    escapeMarkdownInline(segment.text))
                  : formatMarkers[segment.k] +
                    escapeMarkdownInline(segment.text) +
                    formatMarkers[segment.k],
        )
        .join(""),
    flushLine = (): void => {
      flushPendingRun();
      if (hasLineContent) {
        lineSegments = separateAdjacentCode(lineSegments);
        let lineText = renderSegments(lineSegments);
        linePrefix === "" &&
          listsEnabled &&
          (lineText = NotesBlocksReplace(lineText));
        fingerprintSegments(reparseSegments(lineText)) !== fingerprintSegments(lineSegments) &&
          (lineText = renderSegments(
            lineSegments.map(
              (segment: NoteDomSegment): NoteDomSegment =>
                segment.k === "bold" || segment.k === "italic"
                  ? {
                      k: "text",
                      text: segment.text,
                    }
                  : segment,
            ),
          ));
        lines.push(linePrefix + lineText);
      }
      lineSegments = [];
      hasLineContent = false;
    },
    reparseSegments = (markdownText: string): NoteDomSegment[] =>
      NotesBlocksHandler(
        listsEnabled ? markdownText.replace(escapedMarkerPattern, "$1$2") : markdownText,
      ).map(
        (source: NoteInlineToken): NoteDomSegment => ({
          k: source.kind,
          text: source.text,
          href: source.kind === "link" ? source.href : undefined,
        }),
      ),
    appendText = (rawText: string): void => {
      rawText
        .replace(/\u00a0/g, " ")
        .split(
          `
`,
        )
        .forEach((lineText: string, lineIndex: number) => {
          lineIndex > 0 && ((hasLineContent = true), flushLine());
          lineText !== "" &&
            (activeFormat
              ? ((pendingRun ??= {
                  k: activeFormat.k,
                  text: "",
                }).text += lineText)
              : lineSegments.push({
                  k: "text",
                  text: lineText,
                }),
            (hasLineContent = true));
        });
    },
    listItemMarker = (listItem: Element): string => {
      let parentElement = listItem.parentElement;
      if (!parentElement) return "";
      if (parentElement.tagName !== "OL") return "- ";
      let startAttribute = Number.parseInt(
          parentElement.getAttribute("start") ?? "1",
          10,
        ),
        itemNumber = Number.isFinite(startAttribute) && startAttribute >= 0 ? startAttribute : 1;
      for (
        let previousElementSibling = listItem.previousElementSibling;
        previousElementSibling;
        previousElementSibling = previousElementSibling.previousElementSibling
      )
        previousElementSibling.tagName === "LI" && (itemNumber += 1);
      return String(Math.min(itemNumber, 999)) + ". ";
    },
    walkNode = (node: Node): void => {
      if (node.nodeType === 3) {
        appendText(node.nodeValue ?? "");
        return;
      }
      if (node.nodeType !== 1) return;
      // nodeType 为 1 保证是元素节点，便签编辑器里是 HTML 元素。
      let element: HTMLElement = node as HTMLElement,
        tagName = element.tagName;
      if (tagName === "BR") {
        let parentElement = element.parentElement,
          isBlockBoundary =
            parentElement !== null &&
            (parentElement === root ||
              NotesDomBLOCKQUOTESECTIONPattern.test(parentElement.tagName));
        if (
          isBlockBoundary &&
          element.previousSibling === null &&
          // 便签 DOM 里相邻的可见节点都是 HTML 元素。
          (element.nextSibling as HTMLElement | null)?.contentEditable === "false"
        )
          return;
        isBlockBoundary && element.nextSibling === null
          ? (hasLineContent = true)
          : ((hasLineContent = true), flushLine());
        return;
      }
      if (NotesDomBLOCKQUOTESECTIONPattern.test(tagName)) {
        flushLine();
        let savedPrefix = linePrefix;
        tagName === "LI" && listsEnabled && (linePrefix = listItemMarker(element));
        let length = lines.length;
        element.childNodes.forEach(walkNode);
        tagName === "LI" && lines.length === length && (hasLineContent = true);
        flushLine();
        linePrefix = savedPrefix;
        return;
      }
      let elementText = (element.textContent ?? "").replace(
          /[\n\u00a0]/g,
          " ",
        ),
        specialSegment: NoteDomSegment | null =
          tagName === "A" &&
          NotesDomHttpsPattern.test(element.dataset.href ?? "") &&
          elementText !== ""
            ? {
                k: "link",
                text: elementText,
                href: element.dataset.href ?? "",
              }
            : tagName === "CODE" && elementText !== "" && NotesDomHandler(elementText)
              ? {
                  k: "code",
                  text: elementText,
                }
              : null;
      if (specialSegment !== null) {
        flushPendingRun();
        lineSegments.push(specialSegment);
        hasLineContent = true;
        return;
      }
      if (tagName === "A") {
        element.childNodes.forEach(walkNode);
        return;
      }
      let formatKind = NotesDomBSTRONGIConfig[tagName];
      if (formatKind !== undefined && activeFormat === null) {
        activeFormat = {
          k: formatKind,
        };
        element.childNodes.forEach(walkNode);
        flushPendingRun();
        activeFormat = null;
        return;
      }
      element.childNodes.forEach(walkNode);
    };
  root.childNodes.forEach(walkNode);
  flushLine();
  return lines.join(`
`);
}
function normalizeNoteLineBreaks(editor: Element) {
  for (let lineBreak of [...editor.querySelectorAll<HTMLElement>("br")]) {
    // 便签 DOM 里相邻的可见节点都是 HTML 元素。
    let nextIsUneditable = (lineBreak.nextSibling as HTMLElement | null)?.contentEditable === "false";
    nextIsUneditable && lineBreak.previousSibling === null && lineBreak.parentElement !== editor
      ? (lineBreak.dataset.notePh = "")
      : lineBreak.dataset.notePh !== undefined &&
        (lineBreak.previousSibling !== null || !nextIsUneditable) &&
        lineBreak.remove();
  }
}
export {
  applyNoteMarkdownDom,
  createNoteInlineDom,
  normalizeNoteLineBreaks,
  NotesDomBLOCKQUOTESECTIONPattern,
  NotesDomBSTRONGIConfig,
  NotesDomHandler,
  unescapeNoteText,
  NotesDomHttpsPattern,
  NotesDomJoin,
  NotesDomRepeat,
  NotesDomReplace,
  serializeNoteDom,
};
