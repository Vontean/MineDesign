import { uiMessage } from '@minedesign/contracts/ui-messages';
/** Restored application module; prepare first, initialize in original order. */

/** 格式化面板读取的已知状态。 */
export interface NoteFormattingKnownState {
  bold?: boolean;
  italic?: boolean;
}
/** 便签当前的格式状态。 */
interface NoteFormattingState {
  bold: boolean;
  italic: boolean;
  inBold: boolean;
  inItalic: boolean;
  allBold: boolean;
  allItalic: boolean;
  ul: boolean;
  ol: boolean;
}
/** 拒绝格式化时给用户的提示。 */
export interface NoteFormattingMessages {
  styled(formatLabel: string): string;
  nests: string;
}
/** 拒绝格式化提示的共享输入：可传结构化文案表，或直接传自定义提示字符串。 */
export type NoteFormattingRefusalInput = NoteFormattingMessages | string;

const NotesFormattingStyledNestsConfig: NoteFormattingMessages = {
  styled: (formatLabel: string): string =>
    uiMessage("inspector.formatting.theWholeNoteIsAlready") + formatLabel + " (its style)",
  nests: "Bold and italic do not combine in a note",
};
function resolveNoteFormattingMessages(
  input?: NoteFormattingRefusalInput,
): NoteFormattingMessages {
  if (input === undefined || input === "") return NotesFormattingStyledNestsConfig;
  if (typeof input === "string") {
    return {
      styled: (): string => input,
      nests: input,
    };
  }
  return input;
}
let noteFormattingExecuting = false;
const NotesFormattingHandler = () => noteFormattingExecuting;
const NotesFormattingExecCommand = (
  ownerDocument: Document,
  command: string,
): void => {
  noteFormattingExecuting = true;
  try {
    ownerDocument.execCommand("styleWithCSS", false, "false");
    ownerDocument.execCommand(command);
  } finally {
    noteFormattingExecuting = false;
  }
};
const findEditableRoot = (node?: Node | null): HTMLElement | null =>
  // nodeType 为 1 保证是元素节点，可编辑根是 HTML 元素。
  (node?.nodeType === 1 ? node as Element : (node?.parentElement ?? null))?.closest(
    '[contenteditable="true"]',
    // 可编辑根是 HTML 元素。
  ) as HTMLElement | null ?? null;
const NotesFormattingGetSelection = (ownerDocument = document): void => {
  let editableRoot = findEditableRoot(
    ownerDocument.getSelection()?.anchorNode,
  );
  editableRoot && ownerDocument.activeElement !== editableRoot && editableRoot.focus();
};
function getNoteFormattingState(
  ownerDocument = document,
  knownState?: NoteFormattingKnownState,
): NoteFormattingState {
  let state: NoteFormattingState = {
      bold: false,
      italic: false,
      inBold: false,
      inItalic: false,
      allBold: false,
      allItalic: false,
      ul: false,
      ol: false,
    },
    selection = ownerDocument.getSelection(),
    selectedRange =
      selection && selection.rangeCount > 0 && !selection.isCollapsed
        ? selection.getRangeAt(0)
        : null;
  !selectedRange &&
    knownState &&
    selection?.rangeCount &&
    typeof ownerDocument.queryCommandState == "function" &&
    (!knownState.bold &&
      ownerDocument.queryCommandState("bold") &&
      (state.bold = state.inBold = true),
    !knownState.italic &&
      ownerDocument.queryCommandState("italic") &&
      (state.italic = state.inItalic = true));
  let editableRoot: HTMLElement | null = null,
    currentNode: Node | null = selectedRange
      ? selectedRange.commonAncestorContainer
      : (selection?.anchorNode ?? null);
  for (; currentNode && currentNode.nodeType !== 9; currentNode = currentNode.parentNode) {
    if (currentNode.nodeType !== 1) continue;
    // nodeType 为 1 保证是元素节点，便签编辑器里是 HTML 元素。
    let element: HTMLElement = currentNode as HTMLElement;
    if (element.contentEditable === "true") {
      editableRoot = element;
      break;
    }
    /^(B|STRONG)$/.test(element.tagName)
      ? (state.bold = state.inBold = true)
      : /^(I|EM)$/.test(element.tagName)
        ? (state.italic = state.inItalic = true)
        : !state.ul && !state.ol && element.tagName === "UL"
          ? (state.ul = true)
          : !state.ul &&
            !state.ol &&
            element.tagName === "OL" &&
            (state.ol = true);
  }
  if (editableRoot && selectedRange) {
    let matchesSelector = (selector: string) =>
      // 上面的检查保证可编辑根与选区存在。
      [...editableRoot!.querySelectorAll(selector)].some(
        (node: Node) => selectedRange!.intersectsNode(node),
      );
    state.bold ||= matchesSelector("b,strong");
    state.italic ||= matchesSelector("i,em");
    let allBold = true,
      allItalic = true,
      allUnorderedList = true,
      allOrderedList = true,
      hasTextNodes = false,
      textWalker = ownerDocument.createTreeWalker(editableRoot, 4);
    for (
      let textNode = textWalker.nextNode();
      textNode;
      textNode = textWalker.nextNode()
    ) {
      if (!selectedRange.intersectsNode(textNode)) continue;
      hasTextNodes = true;
      let parentElement = textNode.parentElement;
      allBold &&= !!parentElement?.closest("b,strong");
      allItalic &&= !!parentElement?.closest("i,em");
      allUnorderedList &&= !!parentElement?.closest("ul");
      allOrderedList &&= !!parentElement?.closest("ol");
    }
    state.allBold = state.inBold || (hasTextNodes && allBold);
    state.allItalic = state.inItalic || (hasTextNodes && allItalic);
    !state.ul &&
      !state.ol &&
      ((state.ul = hasTextNodes && allUnorderedList), (state.ol = hasTextNodes && !allUnorderedList && allOrderedList));
  } else {
    state.allBold = state.inBold;
    state.allItalic = state.inItalic;
  }
  return state;
}
function noteFormattingRefusal(
  format: string,
  knownState?: NoteFormattingKnownState,
  ownerDocument = document,
  messages: NoteFormattingRefusalInput = NotesFormattingStyledNestsConfig,
): string {
  let resolvedMessages: NoteFormattingMessages = resolveNoteFormattingMessages(messages);
  // 调用方只以 "bold" 或 "italic" 调用；保持原实现，knownState 缺失时与原来一样抛错。
  if (knownState![format as keyof NoteFormattingKnownState]) return resolvedMessages.styled(format);
  let formatState = getNoteFormattingState(ownerDocument, knownState);
  return (format === "bold" ? formatState.inBold : formatState.inItalic)
    ? ""
    : (format === "bold" ? formatState.italic : formatState.bold)
      ? resolvedMessages.nests
      : "";
}
function toggleNoteFormatting(
  format: string,
  knownState?: NoteFormattingKnownState,
  ownerDocument = document,
): void {
  noteFormattingRefusal(format, knownState, ownerDocument) === "" &&
    (NotesFormattingGetSelection(ownerDocument),
    NotesFormattingExecCommand(ownerDocument, format));
}
function toggleNoteList(
  listType: string,
  ownerDocument = document,
): void {
  NotesFormattingGetSelection(ownerDocument);
  let selection = ownerDocument.getSelection(),
    findBlock = (node: Node): Element | null => {
      // nodeType 为 1 保证是元素节点。
      let element: Element | null =
        // nodeType 为 1 保证是元素节点。
        node?.nodeType === 1 ? node as Element : (node?.parentElement ?? null);
      return (
        element?.closest("li") ??
        element?.closest('[contenteditable="true"] > *') ??
        null
      );
    },
    caretOffset = -1;
  if (selection && selection.isCollapsed && selection.anchorNode) {
    let currentBlock = findBlock(selection.anchorNode);
    if (currentBlock) {
      let offsetRange = ownerDocument.createRange();
      offsetRange.selectNodeContents(currentBlock);
      offsetRange.setEnd(selection.anchorNode, selection.anchorOffset);
      caretOffset = offsetRange.toString().length;
    }
  }
  NotesFormattingExecCommand(
    ownerDocument,
    listType === "ul" ? "insertUnorderedList" : "insertOrderedList",
  );
  let newBlock: Element | null =
    caretOffset >= 0 && selection?.anchorNode ? findBlock(selection.anchorNode) : null;
  if (newBlock && selection) {
    let textWalker = ownerDocument.createTreeWalker(newBlock, 4);
    for (
      let textNode = textWalker.nextNode(), remainingOffset = caretOffset;
      textNode;
      textNode = textWalker.nextNode()
    ) {
      let length = (textNode.nodeValue ?? "").length,
        nonEditableAncestor = textNode.parentElement?.closest(
          '[contenteditable="false"]',
        );
      if (remainingOffset <= length && !nonEditableAncestor) {
        selection.collapse(textNode, remainingOffset);
        break;
      }
      if (remainingOffset <= length && nonEditableAncestor?.parentNode) {
        selection.collapse(
          nonEditableAncestor.parentNode,
          [...nonEditableAncestor.parentNode.childNodes].indexOf(nonEditableAncestor) + 1,
        );
        break;
      }
      remainingOffset -= length;
    }
  }
}
export {
  getNoteFormattingState,
  noteFormattingExecuting,
  noteFormattingRefusal,
  NotesFormattingExecCommand,
  NotesFormattingGetSelection,
  NotesFormattingHandler,
  findEditableRoot,
  NotesFormattingStyledNestsConfig,
  toggleNoteFormatting,
  toggleNoteList,
};
