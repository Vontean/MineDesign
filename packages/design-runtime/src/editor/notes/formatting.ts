import { uiMessage } from '@minedesign/contracts/ui-messages';
/** Restored application module; prepare first, initialize in original order. */
import {
  type Dynamic,
} from "../../runtime-types";

const NotesFormattingStyledNestsConfig: Dynamic = {
  styled: (formatLabel?: Dynamic) =>
    uiMessage("inspector.formatting.theWholeNoteIsAlready") + formatLabel + " (its style)",
  nests: "Bold and italic do not combine in a note",
};
let noteFormattingExecuting = false;
const NotesFormattingHandler = () => noteFormattingExecuting;
const NotesFormattingExecCommand: Dynamic = (
  ownerDocument?: Dynamic,
  command?: Dynamic,
) => {
  noteFormattingExecuting = true;
  try {
    ownerDocument.execCommand("styleWithCSS", false, "false");
    ownerDocument.execCommand(command);
  } finally {
    noteFormattingExecuting = false;
  }
};
const findEditableRoot: Dynamic = (node?: Dynamic): Dynamic =>
  (node?.nodeType === 1 ? node : (node?.parentElement ?? null))?.closest(
    '[contenteditable="true"]',
  ) ?? null;
const NotesFormattingGetSelection = (ownerDocument = document) => {
  let editableRoot: Dynamic = findEditableRoot(
    ownerDocument.getSelection()?.anchorNode,
  );
  editableRoot && ownerDocument.activeElement !== editableRoot && editableRoot.focus();
};
function getNoteFormattingState(
  ownerDocument = document,
  knownState?: Dynamic,
) {
  let state = {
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
  let editableRoot: Dynamic = null,
    currentNode = selectedRange
      ? selectedRange.commonAncestorContainer
      : (selection?.anchorNode ?? null);
  for (; currentNode && currentNode.nodeType !== 9; currentNode = currentNode.parentNode) {
    if (currentNode.nodeType !== 1) continue;
    let element: Dynamic = currentNode;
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
    let matchesSelector = (selector?: string) =>
      [...editableRoot.querySelectorAll(selector)].some(
        (node: Node) => selectedRange.intersectsNode(node),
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
  format?: Dynamic,
  knownState?: Dynamic,
  ownerDocument = document,
  messages: Dynamic = NotesFormattingStyledNestsConfig,
): Dynamic {
  if (knownState[format]) return messages.styled(format);
  let formatState = getNoteFormattingState(ownerDocument, knownState);
  return (format === "bold" ? formatState.inBold : formatState.inItalic)
    ? ""
    : (format === "bold" ? formatState.italic : formatState.bold)
      ? messages.nests
      : "";
}
function toggleNoteFormatting(
  format?: string,
  knownState?: Dynamic,
  ownerDocument = document,
) {
  noteFormattingRefusal(format, knownState, ownerDocument) === "" &&
    (NotesFormattingGetSelection(ownerDocument),
    NotesFormattingExecCommand(ownerDocument, format));
}
function toggleNoteList(
  listType?: string,
  ownerDocument = document,
) {
  NotesFormattingGetSelection(ownerDocument);
  let selection = ownerDocument.getSelection(),
    findBlock: Dynamic = (node: Node): Dynamic => {
      let element: Dynamic =
        node?.nodeType === 1 ? node : (node?.parentElement ?? null);
      return (
        element?.closest("li") ??
        element?.closest('[contenteditable="true"] > *') ??
        null
      );
    },
    caretOffset = -1;
  if (selection && selection.isCollapsed && selection.anchorNode) {
    let currentBlock: Dynamic = findBlock(selection.anchorNode);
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
  let newBlock: Dynamic =
    caretOffset >= 0 && selection?.anchorNode ? findBlock(selection.anchorNode) : null;
  if (newBlock && selection) {
    let textWalker = ownerDocument.createTreeWalker(newBlock, 4);
    for (
      let textNode = textWalker.nextNode(), remainingOffset = caretOffset;
      textNode;
      textNode = textWalker.nextNode()
    ) {
      let length = (textNode.nodeValue ?? "").length,
        nonEditableAncestor: Dynamic = textNode.parentElement?.closest(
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
