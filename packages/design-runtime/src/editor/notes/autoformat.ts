/** Restored application module; prepare first, initialize in original order. */
import type { NoteFormattingKnownState } from "./formatting";
import { NotesFormattingHandler, toggleNoteFormatting } from "./formatting";

/** 自动格式化的撤销/重做缓存条目。 */
interface NoteAutoformatCacheEntry {
  intermediate: string;
  undoArmed: boolean;
  redoArmed: boolean;
}
/** 安装输入规则时可选的开关。 */
interface NoteInputRuleOptions {
  lists?: boolean;
}

const NotesAutoformatItems = [
  ["# ", "h1"],
  ["## ", "h2"],
  ["### ", "h3"],
  ["- ", "ul"],
  ["* ", "ul"],
  ["1. ", "ol"],
  ["> ", "quote"],
];
const NotesAutoformatElementCache: WeakMap<Element, NoteAutoformatCacheEntry> = new WeakMap();
let noteAutoformatExecuting = false;
const ContenteditableFalseValue = '[contenteditable="false"]';
const NotesAutoformatParentNode = (
  range: Selection,
  node: Node,
): void => {
  // DOM 里 ParentNode 的实现都是 Node；调用方只传文档内节点。
  let parentNode = node.parentNode as Node;
  range.collapse(
    parentNode,
    // 调用方传的是元素，元素实现 ChildNode。
    [...parentNode.childNodes].indexOf(node as ChildNode) + 1,
  );
};
const NotesAutoformatCaretPositionFromPoint = (
  x: number,
  y: number,
): [Node, number] | null => {
  let caretPosition = (document).caretPositionFromPoint?.(
    x,
    y,
  );
  if (caretPosition) return [caretPosition.offsetNode, caretPosition.offset];
  let caretRange = (document).caretRangeFromPoint?.(
    x,
    y,
  );
  return caretRange ? [caretRange.startContainer, caretRange.startOffset] : null;
};
const NotesAutoformatExecCommand = (text: string) => {
  text && (document).execCommand("insertText", false, text);
};
const NotesAutoformatOnPasteOnDropOnDragStartConfig = {
  onPaste: (event: { preventDefault(): void; clipboardData: { getData(format: string): string } }): void => {
    event.preventDefault();
    NotesAutoformatExecCommand(event.clipboardData.getData("text/plain"));
  },
  onDrop: (event: { preventDefault(): void; stopPropagation(): void; dataTransfer: { getData(format: string): string } }): void => {
    event.preventDefault();
    event.stopPropagation();
    NotesAutoformatExecCommand(event.dataTransfer.getData("text/plain"));
  },
  onDragStart: (event: { preventDefault(): void }): void => event.preventDefault(),
  onDragOver: (event: { preventDefault(): void; stopPropagation(): void }): void => {
    event.preventDefault();
    event.stopPropagation();
  },
};
function noteAutoformatShortcut(
  typedText: string,
  allowListMarkers = false,
): string | null {
  let normalizedText = typedText.replace(/\u00a0/g, " ");
  if (allowListMarkers) {
    normalizedText = normalizedText.replace(/^ +/, "");
    if (normalizedText === "\u2022 ") return "ul";
    if (/^\d{1,3}\. $/.test(normalizedText)) return "ol";
  }
  for (let [marker, blockType] of NotesAutoformatItems)
    if (normalizedText === marker) return blockType;
  return null;
}
function applyNoteAutoformat(ownerDocument: Document, blockType: string): void {
  ownerDocument.execCommand("styleWithCSS", false, "false");
  blockType === "ul"
    ? ownerDocument.execCommand("insertUnorderedList")
    : blockType === "ol"
      ? ownerDocument.execCommand("insertOrderedList")
      : blockType === "quote"
        ? ownerDocument.execCommand("formatBlock", false, "BLOCKQUOTE")
        : ownerDocument.execCommand("formatBlock", false, blockType.toUpperCase());
}
function handleNoteAutoformat(
  element: Element,
  inputEvent: InputEvent,
  readEditorText: (element: Element) => string,
  allowedBlockTypes?: string[],
  allowListMarkers = false,
): boolean {
  if (noteAutoformatExecuting) return false;
  let ownerDocument = element.ownerDocument,
    entry = NotesAutoformatElementCache.get(element);
  NotesAutoformatElementCache.delete(element);
  if (
    inputEvent.inputType === "historyUndo" ||
    inputEvent.inputType === "historyRedo"
  ) {
    if (entry === undefined) return false;
    let isUndo = inputEvent.inputType === "historyUndo";
    if (
      !(isUndo ? entry.undoArmed : entry.redoArmed) ||
      readEditorText(element) !== entry.intermediate
    )
      return false;
    noteAutoformatExecuting = true;
    try {
      ownerDocument.execCommand(isUndo ? "undo" : "redo");
    } finally {
      noteAutoformatExecuting = false;
    }
    NotesAutoformatElementCache.set(element, {
      ...entry,
      undoArmed: !isUndo,
      redoArmed: isUndo,
    });
    return false;
  }
  if (
    inputEvent.inputType !== "insertText" ||
    (inputEvent.data !== " " && inputEvent.data !== "\xA0")
  )
    return false;
  let selection = ownerDocument.getSelection();
  if (selection === null || selection.rangeCount === 0 || !selection.isCollapsed)
    return false;
  let caretRange = selection.getRangeAt(0);
  if (!element.contains(caretRange.startContainer)) return false;
  let blockRoot: Element = element,
    // startContainer 在便签编辑器里是元素或文本节点的父元素。
    currentNode: Element | null =
      caretRange.startContainer.nodeType === 3
        ? caretRange.startContainer.parentElement
        // 文本节点取父元素，其余情况按元素处理。
        : caretRange.startContainer as Element;
  for (
    ;
    currentNode !== null && currentNode !== element;
    currentNode = currentNode.parentElement
  ) {
    if (
      /^(LI|UL|OL|H[1-6]|BLOCKQUOTE|PRE|TABLE|CODE|A)$/.test(currentNode.tagName)
    )
      return false;
    blockRoot === element &&
      (currentNode.tagName === "DIV" || currentNode.tagName === "P") &&
      (blockRoot = currentNode);
  }
  let markerRange = ownerDocument.createRange();
  markerRange.selectNodeContents(blockRoot);
  markerRange.setEnd(caretRange.startContainer, caretRange.startOffset);
  if (markerRange.cloneContents().querySelector('[contenteditable="false"]'))
    return false;
  let blockType = noteAutoformatShortcut(markerRange.toString(), allowListMarkers);
  if (blockType === null || (allowedBlockTypes !== undefined && !allowedBlockTypes.includes(blockType)))
    return false;
  let listStart =
    allowListMarkers && blockType === "ol"
      ? Number.parseInt(markerRange.toString().trim(), 10)
      : 1;
  selection.removeAllRanges();
  selection.addRange(markerRange);
  ownerDocument.execCommand("delete");
  let textBeforeFormat = readEditorText(element);
  applyNoteAutoformat(ownerDocument, blockType);
  if (listStart > 1) {
    let anchorNode: Node | null = ownerDocument.getSelection()?.anchorNode ?? null,
      orderedList = (
        // nodeType 为 1 保证是元素节点。
        anchorNode?.nodeType === 1 ? anchorNode as Element : anchorNode?.parentElement
      )?.closest("li")?.parentElement;
    orderedList?.tagName === "OL" &&
      orderedList.childElementCount === 1 &&
      orderedList.setAttribute("start", String(listStart));
  }
  NotesAutoformatElementCache.set(element, {
    intermediate: textBeforeFormat,
    undoArmed: true,
    redoArmed: false,
  });
  return true;
}
function installNoteInputRules(
  editor: HTMLElement,
  getFormatState: () => NoteFormattingKnownState | null,
  inputOptions?: NoteInputRuleOptions,
): () => void {
  let handleBeforeInput = (event: InputEvent): void => {
    if (
      NotesFormattingHandler() ||
      typeof event.inputType != "string"
    )
      return;
    if (
      inputOptions?.lists === false &&
      /^insert(Un)?orderedList$/i.test(event.inputType)
    )
      return event.preventDefault();
    if (!event.inputType.startsWith("format")) return;
    event.preventDefault();
    let formatState = getFormatState();
    formatState &&
      (event.inputType === "formatBold" ||
        event.inputType === "formatItalic") &&
      toggleNoteFormatting(
        event.inputType === "formatBold" ? "bold" : "italic",
        formatState,
      );
  };
  editor.addEventListener("beforeinput", handleBeforeInput);
  return (): void => editor.removeEventListener("beforeinput", handleBeforeInput);
}
/** 格式化快捷键只读取这些字段；DOM 与 React 键盘事件都满足。 */
interface NoteFormattingShortcutEvent {
  metaKey: boolean;
  ctrlKey: boolean;
  altKey: boolean;
  shiftKey: boolean;
  key: string;
  preventDefault(): void;
}
function handleNoteFormattingShortcut(
  event: NoteFormattingShortcutEvent,
  formatState?: NoteFormattingKnownState | null,
): boolean {
  if (
    !(event.metaKey || event.ctrlKey) ||
    event.altKey ||
    event.shiftKey ||
    !/^[biu]$/i.test(event.key)
  )
    return false;
  event.preventDefault();
  let formatKey = event.key.toLowerCase();
  formatState &&
    formatKey !== "u" &&
    toggleNoteFormatting(
      formatKey === "b" ? "bold" : "italic",
      formatState,
    );
  return true;
}
function moveNoteCaretToEnd(editor: Element): boolean {
  let selection = (window).getSelection();
  if (!selection || !editor.lastChild) return false;
  let deepestNode: Element = editor;
  for (
    ;
    deepestNode.lastChild && /^(DIV|UL|OL|LI)$/.test(deepestNode.lastChild.nodeName);

  )
    // 上面的 nodeName 检查保证是元素节点。
    deepestNode = deepestNode.lastChild as Element;
  let caretRange = (document).createRange();
  caretRange.selectNodeContents(deepestNode);
  caretRange.collapse(false);
  selection.removeAllRanges();
  selection.addRange(caretRange);
  return true;
}
export {
  applyNoteAutoformat,
  ContenteditableFalseValue,
  handleNoteAutoformat,
  handleNoteFormattingShortcut,
  installNoteInputRules,
  moveNoteCaretToEnd,
  noteAutoformatExecuting,
  noteAutoformatShortcut,
  NotesAutoformatCaretPositionFromPoint,
  NotesAutoformatElementCache,
  NotesAutoformatExecCommand,
  NotesAutoformatItems,
  NotesAutoformatOnPasteOnDropOnDragStartConfig,
  NotesAutoformatParentNode,
};
