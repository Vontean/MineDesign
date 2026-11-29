import * as React from "react";
import { uiMessage } from "@minedesign/contracts/ui-messages";
import type {
  MarkdownEditorProps,
  MarkdownInlineOutput,
  MarkdownSerializedItem,
  MarkdownSource,
} from "../contracts/file-browser";
import type { MarkdownCommitQueue } from "../contracts";
import { loadJsxNamespace } from "../dependencies";
import { toModuleNamespace } from "../module-helpers";
import { useUiLocale } from "../ui-locale";
import { Button } from "../ui/buttons";
import { anyMenuOrPopoverOpen } from "../ui/property-focus";
import { linkUrlFromElement } from "./external-links";
import { isAllowedMarkdownImageSource, renderMarkdownBlock } from "./markdown-blocks";
import { createMarkdownCommitQueue } from "./markdown-commit";
import { type LightboxImageState, MarkdownImageLightbox } from "./markdown-media";
import {
  assignMarkdownHeadingIds,
  parseMarkdownBlocks,
  slugifyMarkdownHeading,
} from "./markdown-parser";

var jsxEditableMarkdown: typeof import("react/jsx-runtime");
var MARKDOWN_COMMIT_DELAY_MS: number;
var MARKDOWN_COMMIT_MAX_DELAY_MS: number;
var EDITABLE_MARKDOWN_IMAGE_DATA_URL_PATTERN: RegExp;
var TEXT_NODE_TYPE: number;
var ELEMENT_NODE_TYPE: number;
var trailingBacktickCount: (text: string) => number;
var serializeMarkdownInlineNodes: (nodes: readonly Node[]) => string;

function appendSerializedMarkdownInline(
  output: MarkdownInlineOutput,
  text: string,
): void {
  if (text === "") {
    return;
  }
  const value: string =
    output.ticks > 0 && text.charCodeAt(0) === 96 ? " " : "";
  const backtickCount = trailingBacktickCount(text);
  output.ticks =
    backtickCount === text.length && value === ""
      ? output.ticks + backtickCount
      : backtickCount;
  output.s += value + text;
}

function serializeMarkdownInlineNode(
  node: Node,
  previousTicks: number = 0,
): string {
  if (node.nodeType === TEXT_NODE_TYPE) {
    return node.textContent ?? "";
  }
  if (node.nodeType !== ELEMENT_NODE_TYPE) {
    return "";
  }
  const element: Element = node as Element;
  const tagName = () =>
    serializeMarkdownInlineNodes(Array.from(element.childNodes));
  const collapse = (text: string) => text.replace(/\s*\n\s*/g, " ");
  switch (element.tagName) {
    case "STRONG":
    case "B": {
      const value = collapse(tagName());
      return value.trim() === "" ? value : "**" + value + "**";
    }
    case "EM":
    case "I": {
      const value = collapse(tagName());
      return value.trim() === "" ? value : "*" + value + "*";
    }
    case "DEL":
    case "S": {
      const value = collapse(tagName());
      return value.trim() === "" ? value : "~~" + value + "~~";
    }
    case "CODE": {
      const value = collapse(element.textContent ?? "");
      if (value.trim() === "") {
        return value;
      }
      let backtickCount =
        (value.match(/`+/g) ?? []).reduce(
          (left: number, items: string): number =>
            Math.max(left, items.length),
          0,
        ) + 1;
      if (backtickCount === previousTicks) {
        backtickCount += 1;
      }
      let index: number = 0;
      while (index < value.length && value.charCodeAt(index) === 32) {
        index++;
      }
      let contentEnd: number = value.length - 1;
      while (contentEnd > index && value.charCodeAt(contentEnd) === 32) {
        contentEnd--;
      }
      const contentText: string =
        index < value.length &&
        (value.charCodeAt(index) === 96 || value.charCodeAt(contentEnd) === 96)
          ? " "
          : "";
      const fence = "`".repeat(backtickCount);
      return fence + contentText + value + contentText + fence;
    }
    case "A": {
      const url =
        element.getAttribute("data-href") ||
        element.getAttribute("href") ||
        linkUrlFromElement(element);
      const linkText = collapse(tagName()).replace(/[\][]/g, " ");
      return url !== "" ? "[" + linkText + "](" + url + ")" : linkText;
    }
    case "BR":
      return "\n";
    default:
      return tagName();
  }
}

function escapeMarkdownTableCell(text: string) {
  const value = text.replace(/\|/g, "\\|").replace(/\n/g, " ").trim();
  return /^:?-{1,}:?$/.test(value) ? "\\" + value : value;
}

function serializeMarkdownEditor(
  root: HTMLElement,
  blockModels?: (node: Element) => MarkdownSource | undefined,
): string {
  const items: MarkdownSerializedItem[] = [];
  const callback = (lineText: string): void => {
    const trimmedText = lineText.trim();
    if (trimmedText !== "") {
      items.push({ text: trimmedText, typed: false });
    }
  };
  const appendText = (textValue: string): void => {
    const trimmedText = textValue.trim();
    if (trimmedText !== "") {
      items.push({ text: trimmedText, typed: true });
    }
  };
  let text = "";
  let index = 0;
  const appendInline = (inlineText: string): void => {
    const state = { s: text, ticks: index };
    appendSerializedMarkdownInline(state, inlineText);
    text = state.s;
    index = state.ticks;
  };
  const finishBlock = (): void => {
    appendText(text);
    text = "";
    index = 0;
  };
  const appendHeading = (level: number, element: Element): void => {
    finishBlock();
    const inlineText = serializeMarkdownInlineNode(element)
      .replace(/\s*\n\s*/g, " ")
      .trim();
    if (inlineText !== "") {
      appendText("#".repeat(Math.min(6, Math.max(1, level))) + " " + inlineText);
    }
  };
  const serializeElement = (element: Element): void => {
    switch (element.tagName) {
      case "H1":
      case "H2":
      case "H3":
      case "H4":
      case "H5":
      case "H6": {
        const attrLevel = Number(element.getAttribute("data-md-level") ?? "0");
        const tagLevel = Number(element.tagName.slice(1));
        appendHeading(
          attrLevel >= 1 && attrLevel <= 6 ? attrLevel : tagLevel,
          element,
        );
        return;
      }
      case "PRE": {
        finishBlock();
        const lang = (element.getAttribute("data-lang") ?? "").trim();
        const textContent = (element.textContent ?? "").replace(/\n$/, "");
        const maxFenceLength = [...textContent.matchAll(/`+/g)].reduce(
          (left: number, match: RegExpMatchArray): number =>
            Math.max(left, match[0].length),
          0,
        );
        const fence = "`".repeat(Math.max(3, maxFenceLength + 1));
        callback(fence + lang + "\n" + textContent + "\n" + fence);
        return;
      }
      case "BLOCKQUOTE": {
        finishBlock();
        const paragraphs = Array.from(element.children).filter(
          (child) => child.tagName === "P",
        );
        const rawText =
          paragraphs.length > 0
            ? paragraphs
                .map((p) => serializeMarkdownInlineNode(p).trim())
                .join("\n\n")
            : serializeMarkdownInlineNode(element).trim();
        if (rawText !== "") {
          const quoted = rawText
            .split("\n")
            .map((line) => (line.trim() === "" ? ">" : "> " + line.trim()))
            .join("\n");
          callback(quoted);
        }
        return;
      }
      case "UL":
      case "OL": {
        finishBlock();
        const isOrderedList = element.tagName === "OL";
        const listItems = Array.from(element.children)
          .filter((listElement) => listElement.tagName === "LI")
          .map((listElement) =>
            serializeMarkdownInlineNode(listElement).trim().replace(/\n/g, " "),
          )
          .filter((listText) => listText !== "")
          .map(
            (listText, listIndex) =>
              (isOrderedList ? String(listIndex + 1) + ". " : "- ") + listText,
          );
        if (listItems.length > 0) {
          callback(listItems.join("\n"));
        }
        return;
      }
      case "HR":
        finishBlock();
        callback("---");
        return;
      case "FIGURE": {
        const img = element.querySelector("img");
        if (img !== null) {
          serializeElement(img);
        }
        return;
      }
      case "IMG": {
        finishBlock();
        const imageSource = element.getAttribute("src") ?? "";
        if (
          EDITABLE_MARKDOWN_IMAGE_DATA_URL_PATTERN.test(imageSource) ||
          isAllowedMarkdownImageSource(imageSource)
        ) {
          const imageAlt = (element.getAttribute("alt") ?? "")
            .replace(/[\][()]/g, " ")
            .replace(/\s*\n\s*/g, " ");
          appendText("![" + imageAlt + "](" + imageSource + ")");
        }
        return;
      }
      case "TABLE": {
        finishBlock();
        const tableRows: string[][] = [];
        const alignments: string[] = [];
        let hasHeader = false;
        const tableHead = element.querySelector("thead");
        if (tableHead) {
          const headerCells = Array.from(tableHead.querySelectorAll("th, td"));
          if (headerCells.length > 0) {
            tableRows.push(
              headerCells.map((cell) =>
                escapeMarkdownTableCell(serializeMarkdownInlineNode(cell)),
              ),
            );
            for (const cell of headerCells) {
              const align = (cell as HTMLElement).style?.textAlign;
              alignments.push(
                align === "center"
                  ? ":---:"
                  : align === "right"
                    ? "---:"
                    : align === "left"
                      ? ":---"
                      : "---",
              );
            }
            hasHeader = true;
          }
        }
        for (const tableRow of Array.from(
          element.querySelectorAll("tbody tr"),
        )) {
          tableRows.push(
            Array.from(tableRow.children).map((cell) =>
              escapeMarkdownTableCell(serializeMarkdownInlineNode(cell)),
            ),
          );
        }
        if (tableRows.length === 0) {
          return;
        }
        const tableLines = tableRows.map(
          (row) => "| " + row.join(" | ") + " |",
        );
        if (hasHeader && tableRows[0] !== undefined) {
          tableLines.splice(1, 0, "| " + alignments.join(" | ") + " |");
        }
        callback(tableLines.join("\n"));
        return;
      }
      case "P":
      case "DIV": {
        if (
          Array.from(element.children).some((child) =>
            /^(H[1-6]|PRE|BLOCKQUOTE|UL|OL|HR|IMG|FIGURE|TABLE|P|DIV)$/.test(
              child.tagName,
            ),
          )
        ) {
          finishBlock();
          serializeNode(element);
          return;
        }
        finishBlock();
        appendText(serializeMarkdownInlineNode(element).replace(/\n/g, " "));
        return;
      }
      default: {
        if (
          Array.from(element.children).some((child) =>
            /^(H[1-6]|PRE|BLOCKQUOTE|UL|OL|HR|IMG|FIGURE|TABLE|P|DIV)$/.test(
              child.tagName,
            ),
          )
        ) {
          finishBlock();
          serializeNode(element);
          return;
        }
        finishBlock();
        appendText((element.textContent ?? "").replace(/\s+/g, " "));
      }
    }
  };
  const serializeNode = (node: Element): void => {
    for (const childNode of Array.from(node.childNodes)) {
      if (childNode.nodeType === TEXT_NODE_TYPE) {
        appendInline(childNode.textContent ?? "");
        continue;
      }
      if (childNode.nodeType !== ELEMENT_NODE_TYPE) {
        continue;
      }
      const element: Element = childNode as Element;
      if (element.tagName === "BR") {
        finishBlock();
        continue;
      }
      if (
        /^(STRONG|B|EM|I|DEL|CODE|A|SPAN|U|S|SMALL|SUB|SUP|MARK|FONT)$/.test(
          element.tagName,
        )
      ) {
        appendInline(serializeMarkdownInlineNode(element, index));
        continue;
      }
      const blockModel = node === root ? blockModels?.(element) : undefined;
      if (blockModel !== undefined) {
        finishBlock();
        items.push({
          text: blockModel.text,
          typed: false,
          source: blockModel,
        });
        continue;
      }
      serializeElement(element);
    }
  };
  serializeNode(root);
  finishBlock();
  const value: RegExp = /^\|.*\|$/;
  const unorderedListPattern: RegExp = /^[-*+] /;
  const orderedListPattern: RegExp = /^\d{1,4}[.)] /;
  const quotePattern: RegExp = /^>/;
  let resultText = items[0]?.text ?? "";
  for (let count = 1; count < items.length; count++) {
    const previousBlock = items[count - 1];
    const currentBlock = items[count];
    if (
      previousBlock.source !== undefined &&
      currentBlock.source !== undefined &&
      currentBlock.source.at === previousBlock.source.at + 1
    ) {
      resultText += "\n" + currentBlock.source.lead + currentBlock.text;
      continue;
    }
    const isCompatible =
      previousBlock.typed &&
      currentBlock.typed &&
      ((value.test(previousBlock.text) && value.test(currentBlock.text)) ||
        (unorderedListPattern.test(previousBlock.text) &&
          unorderedListPattern.test(currentBlock.text)) ||
        (orderedListPattern.test(previousBlock.text) &&
          orderedListPattern.test(currentBlock.text)) ||
        (quotePattern.test(previousBlock.text) &&
          quotePattern.test(currentBlock.text)));
    resultText += (isCompatible ? "\n" : "\n\n") + currentBlock.text;
  }
  return resultText;
}

function removeMarkdownModelNodes(
  root: HTMLElement,
  blockModels: Map<Node, MarkdownSource>,
  removedNodes: MutationRecord[],
): void {
  const callback = (node: Node): void => {
    blockModels.delete(node);
    for (const value of blockModels.keys()) {
      if (node.contains(value)) {
        blockModels.delete(value);
      }
    }
  };
  for (const value of removedNodes) {
    for (
      let target: Node | null = value.target;
      target !== null && target !== root;
      target = target.parentNode
    ) {
      blockModels.delete(target);
    }
    value.addedNodes.forEach(callback);
    value.removedNodes.forEach(callback);
  }
}

function autoResizeTextarea(textarea: HTMLTextAreaElement | null): void {
  if (textarea === null) {
    return;
  }
  textarea.style.height = "auto";
  const nextHeight = Math.max(160, textarea.scrollHeight + 4);
  textarea.style.height = String(nextHeight) + "px";
}

function scrollHeadingSlugIntoRoot(
  root: HTMLElement | null,
  hashHref: string,
): boolean {
  if (root === null || !hashHref.startsWith("#")) {
    return false;
  }
  let targetRaw = hashHref.slice(1);
  try {
    targetRaw = decodeURIComponent(targetRaw);
  } catch {}
  const normalizedTarget = slugifyMarkdownHeading(targetRaw);
  const headings = Array.from(
    root.querySelectorAll<HTMLElement>("h1, h2, h3, h4, h5, h6"),
  );
  const matched = headings.find((el) => {
    const slug = el.getAttribute("data-md-slug") ?? "";
    const id = el.getAttribute("id") ?? "";
    return (
      id === targetRaw ||
      slug === targetRaw ||
      slug === normalizedTarget ||
      slug.toLowerCase() === targetRaw.toLowerCase()
    );
  });
  if (matched === undefined) {
    return false;
  }
  matched.scrollIntoView({ behavior: "smooth", block: "start" });
  return true;
}

/** 文档阅读与编辑组件：默认纯阅读态，双击正文进入源码编辑态，点「完成」或 Esc 写回并退出 */
function MarkdownEditor({
  markdown,
  onMarkdown,
  onDone,
  placeholder,
  readOnly,
  label,
  testId,
  docPath,
  hideFirstH1,
  files,
  storage,
  onNavigateLink,
  headingIdPrefix,
  autoEdit = false,
}: MarkdownEditorProps) {
  useUiLocale();
  const canEdit = readOnly !== true;
  const resolvedTestId = testId ?? "ds-readme-rendered";
  const [editing, setEditing] = React.useState(Boolean(canEdit && autoEdit));
  const [draft, setDraft] = React.useState(markdown);
  const [lightboxImage, setLightboxImage] =
    React.useState<LightboxImageState | null>(null);

  const readRootRef = React.useRef<HTMLDivElement | null>(null);
  const editorWrapRef = React.useRef<HTMLDivElement | null>(null);
  const textareaRef = React.useRef<HTMLTextAreaElement | null>(null);
  const initialMarkdownRef = React.useRef(markdown);
  const pushedDuringEditRef = React.useRef(false);
  const exitingRef = React.useRef(false);
  const commitQueueRef = React.useRef<MarkdownCommitQueue<string> | null>(null);
  if (commitQueueRef.current === null) {
    commitQueueRef.current = createMarkdownCommitQueue(
      MARKDOWN_COMMIT_DELAY_MS ?? 150,
      MARKDOWN_COMMIT_MAX_DELAY_MS ?? 1000,
    );
  }
  React.useEffect(() => () => commitQueueRef.current?.dispose(), []);

  // 非编辑态同步外部文档变化
  React.useEffect(() => {
    if (!editing) {
      setDraft(markdown);
    }
  }, [markdown, editing]);

  // 若切换成只读模式，退出编辑态并冲刷已排队的改动
  React.useEffect(() => {
    if (readOnly && editing) {
      commitQueueRef.current?.flush();
      setEditing(false);
      onDone?.();
    }
  }, [readOnly, editing, onDone]);

  // 进入编辑态时自动聚焦文本域并对齐高度
  React.useLayoutEffect(() => {
    if (!editing) {
      return;
    }
    const area = textareaRef.current;
    if (area === null) {
      return;
    }
    exitingRef.current = false;
    autoResizeTextarea(area);
    area.focus({ preventScroll: true });
    const end = area.value.length;
    area.setSelectionRange(end, end);
  }, [editing]);

  React.useEffect(() => {
    if (editing) {
      autoResizeTextarea(textareaRef.current);
    }
  }, [draft, editing]);

  const enterEditMode = (): void => {
    if (!canEdit || editing) {
      return;
    }
    exitingRef.current = false;
    initialMarkdownRef.current = markdown;
    pushedDuringEditRef.current = false;
    setDraft(markdown);
    setEditing(true);
  };

  const commitDraftAndExit = (): void => {
    if (exitingRef.current) {
      return;
    }
    exitingRef.current = true;
    const latest = textareaRef.current?.value ?? draft;
    if (
      onMarkdown !== undefined &&
      (latest !== markdown || pushedDuringEditRef.current)
    ) {
      commitQueueRef.current?.push(latest, onMarkdown);
    }
    commitQueueRef.current?.flush();
    setEditing(false);
    onDone?.();
  };

  const cancelEditAndExit = (): void => {
    if (exitingRef.current) {
      return;
    }
    exitingRef.current = true;
    commitQueueRef.current?.dispose();
    commitQueueRef.current = createMarkdownCommitQueue(
      MARKDOWN_COMMIT_DELAY_MS ?? 150,
      MARKDOWN_COMMIT_MAX_DELAY_MS ?? 1000,
    );
    const original = initialMarkdownRef.current;
    if (pushedDuringEditRef.current && onMarkdown !== undefined && original !== markdown) {
      onMarkdown(original);
    }
    setDraft(original);
    setEditing(false);
    onDone?.();
  };

  const handleLinkNavigate = React.useCallback(
    (href: string): void => {
      if (href.startsWith("#")) {
        if (scrollHeadingSlugIntoRoot(readRootRef.current, href)) {
          return;
        }
      }
      onNavigateLink?.(href, docPath);
    },
    [onNavigateLink, docPath],
  );

  const parsed = React.useMemo(
    () => parseMarkdownBlocks(editing ? draft : markdown),
    [editing, draft, markdown],
  );
  const headingIds = React.useMemo(
    () =>
      assignMarkdownHeadingIds(parsed.blocks, headingIdPrefix ?? "ds-md-h"),
    [parsed.blocks, headingIdPrefix],
  );

  const visibleEntries = React.useMemo(() => {
    const startIndex =
      hideFirstH1 === true && parsed.blocks[0]?.type === "h1" ? 1 : 0;
    return parsed.blocks.slice(startIndex).map((block: import("../contracts").MarkdownBlock, offset: number) => ({
      block,
      index: startIndex + offset,
      heading: headingIds.get(startIndex + offset),
    }));
  }, [parsed.blocks, headingIds, hideFirstH1]);

  if (editing && canEdit) {
    return (
      <div
        ref={editorWrapRef}
        className={"ds-md-editor"}
        data-testid={resolvedTestId + "-editor"}
        data-md-editing={""}
      >
        <div className={"ds-md-editor-bar"}>
          <span className={"ds-md-editor-meta font-mono text-caption text-muted"}>
            {docPath ?? uiMessage("design-system.markdown.rawSource")}
          </span>
          <div className={"flex items-center gap-xs"}>
            <Button
              variant={"ghost"}
              size={"xs"}
              data-testid={"ds-md-edit-cancel"}
              onMouseDown={(event: React.MouseEvent<HTMLButtonElement>) =>
                event.preventDefault()
              }
              onClick={cancelEditAndExit}
            >
              {uiMessage("design-system.markdown.cancel")}
            </Button>
            <Button
              variant={"primary"}
              size={"xs"}
              data-testid={"ds-md-edit-done"}
              onMouseDown={(event: React.MouseEvent<HTMLButtonElement>) =>
                event.preventDefault()
              }
              onClick={commitDraftAndExit}
            >
              {uiMessage("design-system.markdown.done")}
            </Button>
          </div>
        </div>
        <textarea
          ref={textareaRef}
          className={"ds-md-textarea"}
          data-testid={resolvedTestId + "-input"}
          aria-label={label ?? "README"}
          placeholder={placeholder}
          value={draft}
          onChange={(event: React.ChangeEvent<HTMLTextAreaElement>): void => {
            const nextValue = event.target.value;
            setDraft(nextValue);
            autoResizeTextarea(event.target);
            if (onMarkdown !== undefined) {
              pushedDuringEditRef.current = true;
              commitQueueRef.current?.push(nextValue, onMarkdown);
            }
          }}
          onKeyDown={(event: React.KeyboardEvent<HTMLTextAreaElement>): void => {
            if (event.nativeEvent.isComposing) {
              return;
            }
            if (
              event.key === "Escape" &&
              !anyMenuOrPopoverOpen(event.currentTarget.ownerDocument)
            ) {
              event.preventDefault();
              event.stopPropagation();
              commitDraftAndExit();
              return;
            }
            if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
              event.preventDefault();
              event.stopPropagation();
              commitDraftAndExit();
            }
          }}
          onBlur={(event: React.FocusEvent<HTMLTextAreaElement>): void => {
            const related = event.relatedTarget;
            if (
              related instanceof Node &&
              editorWrapRef.current?.contains(related)
            ) {
              return;
            }
            commitDraftAndExit();
          }}
        />
      </div>
    );
  }

  const inlineOptions = {
    links: "live" as const,
    allowInternalLinks: true,
    literalUnsafeLinks: false,
    onNavigateLink: handleLinkNavigate,
  };

  return (
    <React.Fragment>
      <div
        ref={readRootRef}
        className={
          "ds-readme ds-md-body" + (canEdit ? " ds-md-editable-read" : "")
        }
        data-testid={resolvedTestId}
        aria-label={label ?? "README"}
        onDoubleClick={(event: React.MouseEvent<HTMLDivElement>): void => {
          if (!canEdit) {
            return;
          }
          const target = event.target;
          if (
            target instanceof Element &&
            target.closest("a, button, img, figure, [data-md-no-edit]") !== null
          ) {
            return;
          }
          event.preventDefault();
          enterEditMode();
        }}
      >
        {visibleEntries.length === 0 ? (
          <p className={"ds-md-empty text-secondary"}>
            {placeholder ?? uiMessage("design-system.markdown.emptyDocument")}
          </p>
        ) : (
          visibleEntries.map(
            ({
              block,
              index,
              heading,
            }: {
              block: import("../contracts").MarkdownBlock;
              index: number;
              heading: import("../contracts/documentation").MarkdownHeadingItem | undefined;
            }) =>
              renderMarkdownBlock(block, index, inlineOptions, {
                docPath,
                files,
                storage,
                headingId: heading?.id,
                headingSlug: heading?.slug,
                onOpenLightbox: setLightboxImage,
                enhanced: true,
              }),
          )
        )}
      </div>
      <MarkdownImageLightbox
        image={lightboxImage}
        onClose={() => setLightboxImage(null)}
      />
    </React.Fragment>
  );
}

export {
  appendSerializedMarkdownInline,
  EDITABLE_MARKDOWN_IMAGE_DATA_URL_PATTERN,
  ELEMENT_NODE_TYPE,
  escapeMarkdownTableCell,
  jsxEditableMarkdown,
  MARKDOWN_COMMIT_DELAY_MS,
  MARKDOWN_COMMIT_MAX_DELAY_MS,
  MarkdownEditor,
  removeMarkdownModelNodes,
  serializeMarkdownEditor,
  serializeMarkdownInlineNode,
  serializeMarkdownInlineNodes,
  TEXT_NODE_TYPE,
  trailingBacktickCount,
};

export function installEditorMarkdownEditor(): () => void {
  return () => {
    jsxEditableMarkdown = toModuleNamespace(loadJsxNamespace(), 1);
    MARKDOWN_COMMIT_DELAY_MS = 150;
    MARKDOWN_COMMIT_MAX_DELAY_MS = 1000;
    EDITABLE_MARKDOWN_IMAGE_DATA_URL_PATTERN =
      /^data:image\/(png|jpeg|gif|webp|avif|svg\+xml);base64,[A-Za-z0-9+/=]+$/i;
    TEXT_NODE_TYPE = 3;
    ELEMENT_NODE_TYPE = 1;
    trailingBacktickCount = (text: string): number => {
      let index: number = 0;
      while (
        index < text.length &&
        text.charCodeAt(text.length - 1 - index) === 96
      ) {
        index++;
      }
      return index;
    };
    serializeMarkdownInlineNodes = (nodes: readonly Node[]) => {
      const state = { s: "", ticks: 0 };
      for (const value of nodes) {
        appendSerializedMarkdownInline(
          state,
          serializeMarkdownInlineNode(value, state.ticks),
        );
      }
      return state.s;
    };
  };
}
