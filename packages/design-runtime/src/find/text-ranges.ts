/** Restored application module; prepare first, initialize in original order. */
import type { FindRangeOptions, FindWhitespaceCollapseMode, RenderedTextRun } from "../contracts/find";

var caseFoldSlowPathPattern: RegExp;
var caseFoldReplacementPattern: RegExp;
var replaceCaseFoldCharacter: (character: string) => string;
var findBlockBoundaryTags: Set<string>;
var findExcludedTags: Set<string>;
var findMaxTextRunLength: number;
var findMaxVisitedNodes: number;
var findCollapsibleWhitespacePattern: RegExp;
function foldFindText(text: string): string {
  let value = text.toLowerCase();
  if (value.length === text.length && !caseFoldSlowPathPattern.test(text))
    return value.replace(
      caseFoldReplacementPattern,
      replaceCaseFoldCharacter,
    );
  let foldedText = "";
  for (let index = 0; index < text.length; index++) {
    let foldedCharacter = text[index].toLowerCase();
    foldedText += foldedCharacter.length === 1 ? foldedCharacter : text[index];
  }
  return foldedText.replace(caseFoldReplacementPattern, replaceCaseFoldCharacter);
}
function findTextOffsets(text: string, query: string): number[] {
  if (query === "") return [];
  let value = foldFindText(text),
    foldedQuery = foldFindText(query),
    items: number[] = [];
  for (
    let matchOffset = value.indexOf(foldedQuery);
    matchOffset !== -1;
    matchOffset = value.indexOf(foldedQuery, matchOffset + foldedQuery.length)
  )
    items.push(matchOffset);
  return items;
}
function collapseFindWhitespace(text: string): string {
  return text.replace(findCollapsibleWhitespacePattern, " ");
}
function findWhitespaceCollapseMode(
  whiteSpace: string,
  element: Element,
): FindWhitespaceCollapseMode {
  return whiteSpace === "pre-line"
    ? "keep-newlines"
    : whiteSpace === "normal" ||
        whiteSpace === "nowrap" ||
        (whiteSpace === "" && element.closest("pre, textarea") === null)
      ? "all"
      : "none";
}
function isFindBlockBoundary(element: Element, display: string): boolean {
  return element.tagName === "BR"
    ? true
    : display === ""
      ? findBlockBoundaryTags.has(element.tagName)
      : display !== "inline" &&
        display !== "contents" &&
        display !== "inline-block" &&
        display !== "inline-flex";
}
function isElementPermanentlyTransparent(element: Element): boolean {
  let defaultView = element.ownerDocument.defaultView,
    flag = false;
  for (
    let value: Element | null = element;
    value !== null;
    value = value.parentElement
  ) {
    if (parseFloat(defaultView?.getComputedStyle(value).opacity ?? "") !== 0)
      continue;
    if (
      !(value.getAnimations?.() ?? []).some(
        (animation: Animation): boolean =>
          animation.playState === "running" &&
          // CSS 动画的 effect 是 KeyframeEffect，带 getKeyframes。
          (animation.effect as KeyframeEffect | null)
            ?.getKeyframes?.()
            .some((child: Keyframe): boolean => "opacity" in child) ===
            true,
      )
    )
      return false;
    flag = true;
  }
  return flag;
}
function isFindElementVisible(element: Element, style?: CSSStyleDeclaration): boolean {
  let value = style?.visibility ?? "";
  if (value !== "" && value !== "visible") return false;
  let currentElement: Element | null = element;
  for (
    ;
    currentElement !== null &&
    (currentElement === element
      ? style?.display
      : currentElement.ownerDocument.defaultView?.getComputedStyle(currentElement)
          .display) === "contents";

  )
    currentElement = currentElement.parentElement;
  let visibilityCheck = currentElement?.checkVisibility;
  return currentElement === null ||
    typeof visibilityCheck != "function" ||
    visibilityCheck.call(currentElement, {
      opacityProperty: true,
      checkOpacity: true,
    })
    ? true
    : visibilityCheck.call(currentElement, {}) && isElementPermanentlyTransparent(currentElement);
}
function visitRenderedTextRuns(
  element: Element,
  skip?: (element: Element) => boolean,
  visit?: (run: RenderedTextRun) => boolean,
): void {
  let defaultView = element.ownerDocument.defaultView,
    items: string[] = [],
    state: RenderedTextRun = {
      text: "",
      nodes: [],
      nodeAt: [],
      offsetAt: [],
      collapses: false,
    },
    text = "",
    index = 0,
    value = findMaxVisitedNodes,
    flag = true,
    callback = (): void => {
      state.collapses &&
        text === " " &&
        (items.pop(), state.nodeAt.pop(), state.offsetAt.pop());
      items.length > 0 &&
        flag &&
        // 唯一的调用方 findRenderedTextRanges 始终传入 visit。
        ((state.text = items.join("")), (flag = visit!(state)));
      items = [];
      state = {
        text: "",
        nodes: [],
        nodeAt: [],
        offsetAt: [],
        collapses: false,
      };
      text = "";
    },
    visitTextNode = (node: Text, collapseMode: FindWhitespaceCollapseMode): void => {
      let data = node.data,
        nodeIndex = state.nodes.push(node) - 1;
      collapseMode !== "none" && (state.collapses = true);
      for (
        let characterIndex = 0;
        characterIndex < data.length && value > 0;
        characterIndex++, value--
      ) {
        let character = data[characterIndex];
        if (
          collapseMode !== "none" &&
          (character === " " ||
            character === "	" ||
            character === "\r" ||
            character === "\f" ||
            character === "\xA0" ||
            character === "\u2007" ||
            character === "\u202F" ||
            (character ===
              `
` &&
              collapseMode === "all"))
        ) {
          if (
            text === "" ||
            text === " " ||
            text ===
              `
`
          )
            continue;
          character = " ";
        }
        items.push(character);
        state.nodeAt.push(nodeIndex);
        state.offsetAt.push(characterIndex);
        text = character;
      }
    },
    visitElement = (elementNode: Element): void => {
      if (
        !flag ||
        findExcludedTags.has(elementNode.tagName.toUpperCase()) ||
        skip?.(elementNode) === true
      )
        return;
      let computedStyle = defaultView?.getComputedStyle(elementNode),
        displayMode = computedStyle?.display ?? "";
      if (displayMode === "none") return;
      let isBlockBoundary: boolean =
        elementNode !== element && isFindBlockBoundary(elementNode, displayMode);
      isBlockBoundary && callback();
      let collapseWhitespace: boolean | undefined,
        textCollapseMode: FindWhitespaceCollapseMode = "none";
      for (
        let firstChild: ChildNode | null = elementNode.firstChild;
        firstChild !== null && flag;
        firstChild = firstChild.nextSibling
      ) {
        if (++index > findMaxTextRunLength) {
          flag = false;
          return;
        }
        firstChild.nodeType === 3
          ? (collapseWhitespace === undefined &&
              ((collapseWhitespace = isFindElementVisible(elementNode, computedStyle)),
              (textCollapseMode = collapseWhitespace
                ? findWhitespaceCollapseMode(computedStyle?.whiteSpace ?? "", elementNode)
                : "none")),
            collapseWhitespace &&
              // 上一行已确认 firstChild.nodeType 是文本节点。
              visitTextNode(firstChild as Text, textCollapseMode))
          : firstChild.nodeType === 1 &&
            // 上一行已确认 firstChild.nodeType 是元素节点。
            visitElement(firstChild as Element);
      }
      isBlockBoundary && callback();
    };
  visitElement(element);
  callback();
}
function findRenderedTextRanges(
  element: Element,
  query: string,
  rangeOptions: FindRangeOptions = {},
): Array<Range | StaticRange> {
  let items: Array<Range | StaticRange> = [],
    value = rangeOptions.limit ?? 1 / 0,
    StaticRangeConstructor = element.ownerDocument.defaultView?.StaticRange,
    collapsedQuery = collapseFindWhitespace(query);
  visitRenderedTextRuns(element, rangeOptions.skip, (textRun: RenderedTextRun): boolean => {
    let effectiveQuery = textRun.collapses ? collapsedQuery : query;
    for (let startOffset of findTextOffsets(textRun.text, effectiveQuery)) {
      if (items.length >= value) return false;
      let endOffset = startOffset + effectiveQuery.length - 1,
        state = {
          node: textRun.nodes[textRun.nodeAt[startOffset]],
          offset: textRun.offsetAt[startOffset],
        },
        endPosition = {
          node: textRun.nodes[textRun.nodeAt[endOffset]],
          offset: textRun.offsetAt[endOffset] + 1,
        };
      if (typeof StaticRangeConstructor == "function") {
        items.push(
          new StaticRangeConstructor({
            startContainer: state.node,
            startOffset: state.offset,
            endContainer: endPosition.node,
            endOffset: endPosition.offset,
          }),
        );
        continue;
      }
      let range = element.ownerDocument.createRange();
      range.setStart(state.node, state.offset);
      range.setEnd(endPosition.node, endPosition.offset);
      items.push(range);
    }
    return true;
  });
  return items;
}
function liveRangeFromStaticRange(range: Range | StaticRange): Range | null {
  let ownerDocument = range.startContainer.ownerDocument;
  if (
    !ownerDocument ||
    !range.startContainer.isConnected ||
    !range.endContainer.isConnected
  )
    return null;
  let value = ownerDocument.createRange();
  value.setStart(range.startContainer, range.startOffset);
  value.setEnd(range.endContainer, range.endOffset);
  return value;
}
function safeRangeClientRect(range: Range | StaticRange): DOMRect | null {
  try {
    return liveRangeFromStaticRange(range)?.getBoundingClientRect() ?? null;
  } catch {
    return null;
  }
}
export {
  caseFoldReplacementPattern,
  caseFoldSlowPathPattern,
  collapseFindWhitespace,
  findBlockBoundaryTags,
  findCollapsibleWhitespacePattern,
  findExcludedTags,
  findMaxTextRunLength,
  findMaxVisitedNodes,
  findRenderedTextRanges,
  findTextOffsets,
  findWhitespaceCollapseMode,
  foldFindText,
  isElementPermanentlyTransparent,
  isFindBlockBoundary,
  isFindElementVisible,
  liveRangeFromStaticRange,
  replaceCaseFoldCharacter,
  safeRangeClientRect,
  visitRenderedTextRuns,
};
export function installFindTextRanges(): () => void {
  return () => {
    caseFoldSlowPathPattern = /[\u03a3\ud800-\udfff]/;
    caseFoldReplacementPattern = /[\u00a0\u2007\u202f\u03c2]/g;
    replaceCaseFoldCharacter = (character: string): string =>
      character === "\u03C2" ? "\u03C3" : " ";
    findBlockBoundaryTags = new Set([
      "ADDRESS",
      "ARTICLE",
      "ASIDE",
      "BLOCKQUOTE",
      "DD",
      "DIV",
      "DL",
      "DT",
      "FIGCAPTION",
      "FIGURE",
      "FOOTER",
      "H1",
      "H2",
      "H3",
      "H4",
      "H5",
      "H6",
      "HEADER",
      "HR",
      "LI",
      "MAIN",
      "NAV",
      "OL",
      "P",
      "PRE",
      "SECTION",
      "TABLE",
      "TBODY",
      "TD",
      "TFOOT",
      "TH",
      "THEAD",
      "TR",
      "UL",
    ]);
    findExcludedTags = new Set([
      "SCRIPT",
      "STYLE",
      "TEMPLATE",
      "NOSCRIPT",
      "TEXTAREA",
      "IFRAME",
    ]);
    findMaxTextRunLength = 2e5;
    findMaxVisitedNodes = 2e6;
    findCollapsibleWhitespacePattern = /[ \t\n\r\f\u00a0\u2007\u202f]+/g;
  };
}
