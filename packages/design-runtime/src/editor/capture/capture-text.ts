// 本文件的函数体会经 `toString()` 注入预览页，必须自包含，不能引用模块作用域。

/** 一段可读文字：`t` 文本，`x`/`y` 位置，`s` 字号，`w` 宽度，`b` 所属块序号，`i` 列表项序号，`sp` 与上一段之间是否有空格，`a` 辅助文字。 */
export interface ReadableTextSegment {
  t: string;
  x: number;
  y: number;
  s: number;
  w: number;
  b: number;
  i?: number;
  sp?: boolean;
  a?: string;
}

/** 图片或带 `role=img` 的元素：作为"图"块，带替代文字 `a` 与内部文字 `l`。 */
export interface FigureSegment {
  r: "Figure";
  a?: string;
  x: number;
  y: number;
  w: number;
  h: number;
  l?: string;
}

/** 文字截取结果：`runs` 文字段，`blocks` 每个块的类型（`H1`-`H6`、`P`、`L`、`Artifact` 或图），`truncated` 是否超出字数上限。 */
export interface ReadableText {
  runs: ReadableTextSegment[];
  truncated: boolean;
  blocks: (string | FigureSegment)[];
}

/** 文字所占的纵向区间 `[上, 下]`。 */
export type TextRun = [number, number];

interface ElementMetrics {
  none: boolean;
  inline: boolean;
  atomic: boolean;
  ok: boolean;
  size: number;
  collapse: boolean;
  tt: string;
}

interface TableCellInfo {
  list: Element;
  index: number;
}

interface TextClassification {
  b: number;
  i?: number;
}

/**
 * 在预览页内读出 `root` 下的可见文字，按标题、列表、段落、图分块，供 PDF 生成带结构的文字层。
 * 文字总量超过 `maxTextHeight` 个字符时只记录 `textRuns` 的纵向区间并标记 `truncated`。
 */

function captureReadableText(
  document: Document,
  getComputedStyle: (element: Element) => CSSStyleDeclaration,
  root: HTMLElement,
  maxTextHeight: number,
  maxTextWidth?: number,
  maxLineHeight?: number,
  textRuns?: TextRun[],
  baselineOffset?: number,
  textCache?: Map<Node, string>,
): ReadableText {
  let state: Record<string, number> = {
      SCRIPT: 1,
      STYLE: 1,
      NOSCRIPT: 1,
      TEMPLATE: 1,
      IFRAME: 1,
      HEAD: 1,
      TITLE: 1,
    },
    lineHeightFactor = 511 / 2 / 1e3,
    count = 2e3,
    bounds = root.getBoundingClientRect(),
    layoutWidth = root.offsetWidth || 0,
    layoutHeight = root.offsetHeight || 0,
    scale =
      layoutWidth > 0 && bounds.width > 0 ? bounds.width / layoutWidth : 1,
    textWidthLimit = maxTextWidth || layoutWidth || bounds.width / scale,
    textHeightLimit = maxLineHeight || layoutHeight || bounds.height / scale,
    range = document.createRange(),
    items: ReadableTextSegment[] = [],
    index = 0,
    flag = false,
    callback = (node: Node): Element | null => {
      if (node.parentElement) return node.parentElement;
      let parentNode = node.parentNode;
      return (
        (parentNode !== null &&
          parentNode.nodeType === 11 &&
          (parentNode as ShadowRoot).host) ||
        null
      );
    },
    entries = new Map<Element, boolean>(),
    inspectAncestor = (node: Element): boolean => {
      let entry = entries.get(node);
      if (entry !== undefined) return entry;
      let parent = node === root ? null : callback(node),
        ancestorEntry =
          parseFloat(getComputedStyle(node).opacity) <= 0 ||
          (parent !== null && inspectAncestor(parent));
      entries.set(node, ancestorEntry);
      return ancestorEntry;
    },
    layoutEntries = new Map<Element, number>(),
    getScrollOffset = (node: Element, maxScroll: number): number => {
      let entry = layoutEntries.get(node);
      if (entry === undefined) {
        let element = node;
        entry =
          element.scrollHeight - element.clientHeight > maxScroll
            ? 1 / 0
            : (node.getBoundingClientRect().bottom - bounds.top) / scale;
        layoutEntries.set(node, entry);
      }
      return entry;
    },
    styleEntries = new Map<Element, ElementMetrics>(),
    getElementMetrics = (element: Element): ElementMetrics => {
      let entry = styleEntries.get(element);
      if (entry === undefined) {
        let styles = getComputedStyle(element),
          whiteSpace = styles.whiteSpace,
          display = styles.display,
          isDisplayNone = display === "none",
          fontSize = parseFloat(styles.fontSize),
          transform =
            element instanceof SVGGraphicsElement &&
            !(element instanceof SVGSVGElement)
              ? element.getScreenCTM()
              : null;
        transform && (fontSize = (fontSize * Math.abs(transform.d)) / scale);
        entry = {
          none: isDisplayNone,
          inline:
            display.indexOf("inline") >= 0 ||
            display === "contents" ||
            display.indexOf("ruby") === 0,
          atomic: display.indexOf("inline-") === 0,
          ok:
            !isDisplayNone &&
            styles.visibility === "visible" &&
            !inspectAncestor(element),
          size: fontSize,
          collapse:
            whiteSpace !== "pre" &&
            whiteSpace !== "pre-wrap" &&
            whiteSpace !== "break-spaces",
          tt: styles.textTransform,
        };
        styleEntries.set(element, entry);
      }
      return entry;
    },
    textSegments: (string | FigureSegment)[] = [],
    headingRoles: Record<string, number> = {
      H1: 1,
      H2: 2,
      H3: 3,
      H4: 4,
      H5: 5,
      H6: 6,
    },
    headingNames = ["H1", "H2", "H3", "H4", "H5", "H6"],
    listRoles: Record<string, number> = {
      UL: 1,
      OL: 1,
      MENU: 1,
    },
    getHeadingLevel = (element: Element): number => {
      let ariaRole = element.getAttribute("role") || null,
        headingLevel = headingRoles[element.tagName.toUpperCase()];
      if (headingLevel !== undefined && ariaRole === null) return headingLevel;
      if (ariaRole !== "heading") return 0;
      let numericLevel = Math.floor(
        Number(element.getAttribute("aria-level")),
      );
      return numericLevel >= 1
        ? Math.min(numericLevel, 6)
        : headingLevel !== undefined
          ? headingLevel
          : 2;
    },
    headingEntries = new Map<Element, Element | null>(),
    getHeadingInfo = (node: Element): Element | null => {
      let entry = headingEntries.get(node);
      if (entry === undefined) {
        let parent = node === root ? null : callback(node);
        entry =
          getHeadingLevel(node) > 0
            ? node
            : parent === null
              ? null
              : getHeadingInfo(parent);
        headingEntries.set(node, entry);
      }
      return entry;
    },
    isListElement = (element: Element): boolean => {
      let ariaRole = element.getAttribute("role") || null;
      return (
        ariaRole === "list" ||
        (ariaRole === null && listRoles[element.tagName.toUpperCase()] === 1)
      );
    },
    isListItem = (element: Element): boolean => {
      let ariaRole = element.getAttribute("role") || null;
      return (
        ariaRole === "listitem" ||
        (ariaRole === null && element.tagName.toUpperCase() === "LI")
      );
    },
    listEntries = new Map<Element, Element | null>(),
    getListParent = (node: Element): Element | null => {
      let entry = listEntries.get(node);
      if (entry === undefined) {
        let parent = node === root ? null : callback(node),
          listParent = parent === null ? null : getListParent(parent);
        entry =
          listParent !== null ? listParent : isListElement(node) ? node : null;
        listEntries.set(node, entry);
      }
      return entry;
    },
    tableEntries = new Map<Element, TableCellInfo | null>(),
    tableCounts = new Map<Element, number>(),
    getTableCellInfo = (node: Element): TableCellInfo | null => {
      let entry = tableEntries.get(node);
      if (entry === undefined) {
        let parent = node === root ? null : callback(node),
          cellInfo = isListItem(node)
            ? parent && getListParent(parent)
            : null;
        if (cellInfo) {
          let cellIndex = tableCounts.get(cellInfo) || 0;
          tableCounts.set(cellInfo, cellIndex + 1);
          entry = {
            list: cellInfo,
            index: cellIndex,
          };
        } else entry = parent === null ? null : getTableCellInfo(parent);
        tableEntries.set(node, entry);
      }
      return entry;
    },
    inlineEntries = new Map<Element, Element>(),
    getInlineAncestor = (node: Element): Element => {
      let entry = inlineEntries.get(node);
      if (entry === undefined) {
        let parent = node === root ? null : callback(node),
          isSvgElement =
            node.namespaceURI === "http://www.w3.org/2000/svg"
              ? node.tagName !== "text"
              : getElementMetrics(node).inline;
        entry = parent === null || !isSvgElement ? node : getInlineAncestor(parent);
        inlineEntries.set(node, entry);
      }
      return entry;
    },
    visibilityEntries = new Map<Element, Element | null>(),
    getVisibleAncestor = (element: Element): Element | null => {
      let entry = visibilityEntries.get(element);
      if (entry === undefined) {
        let parent = element === root ? null : callback(element),
          visibleAncestor = parent === null ? null : getVisibleAncestor(parent);
        entry =
          visibleAncestor !== null
            ? visibleAncestor
            : element.getAttribute("aria-hidden") === "true" ||
                element.getAttribute("role") === "img"
              ? element
              : null;
        visibilityEntries.set(element, entry);
      }
      return entry;
    },
    inlineMetricEntries = new Map<Element, Element | null>(),
    getInlineMetrics = (node: Element): Element | null => {
      let entry = inlineMetricEntries.get(node);
      if (entry === undefined) {
        let metrics = getElementMetrics(node),
          inlineAncestor =
            node === root || !metrics.inline ? null : callback(node);
        entry =
          metrics.inline && metrics.atomic
            ? node
            : inlineAncestor === null
              ? null
              : getInlineMetrics(inlineAncestor);
        inlineMetricEntries.set(node, entry);
      }
      return entry;
    },
    textEntries = new Map<Element, string | null>(),
    getTextContent = (node: Element): string | undefined => {
      if (textCache === undefined) return;
      let entry = textEntries.get(node);
      if (entry === undefined) {
        let cachedText = textCache.get(node),
          parent = node === root ? null : callback(node),
          textValue =
            cachedText !== undefined || parent === null
              ? undefined
              : getTextContent(parent);
        entry =
          cachedText !== undefined
            ? cachedText
            : textValue === undefined
              ? null
              : textValue;
        textEntries.set(node, entry);
      }
      return entry === null ? undefined : entry;
    },
    getAccessibleLabel = (element: Element, tagName: string): string | undefined => {
      let attribute = element.getAttribute("aria-labelledby");
      if (attribute !== null) {
        let attributeValue = attribute
          .split(/\s+/)
          .map(
            (id: string): HTMLElement | null =>
              id === "" ? null : document.getElementById(id),
          )
          .map(
            (textId: HTMLElement | null): string =>
              textId === null ? "" : (textId.textContent || "").trim(),
          )
          .filter((part: string): boolean => part !== "")
          .join(" ")
          .slice(0, 2e3);
        if (attributeValue !== "") return attributeValue;
      }
      let ariaLabel = element.getAttribute("aria-label");
      if (ariaLabel !== null && ariaLabel.trim() !== "")
        return ariaLabel.trim();
      if (tagName === "IMG") {
        let altText = element.getAttribute("alt");
        if (altText !== null) return altText.trim();
      } else
        for (
          let firstElementChild = element.firstElementChild;
          firstElementChild !== null;
          firstElementChild = firstElementChild.nextElementSibling
        )
          if (firstElementChild.tagName.toLowerCase() === "title")
            return (firstElementChild.textContent || "").trim();
      let titleText = element.getAttribute("title");
      return titleText !== null && titleText.trim() !== ""
        ? titleText.trim()
        : undefined;
    },
    classificationEntries: Map<Element, number>[] = [new Map(), new Map(), new Map()],
    labelEntries = new Map<Element, number>(),
    bestIndex = 0,
    bestPriority = -1,
    classifyTextNode = (node: Element, isFallback?: boolean): TextClassification => {
      let visibleAncestor = getVisibleAncestor(node);
      if (visibleAncestor !== null) {
        let classEntry = labelEntries.get(visibleAncestor);
        classEntry === undefined &&
          ((classEntry = textSegments.length),
          textSegments.push("Artifact"),
          labelEntries.set(visibleAncestor, classEntry));
        return {
          b: classEntry,
        };
      }
      let headingInfo = getHeadingInfo(node),
        tableCellInfo = headingInfo === null ? getTableCellInfo(node) : null,
        classification = headingInfo !== null ? 0 : tableCellInfo !== null ? 1 : 2,
        label =
          headingInfo !== null
            ? headingInfo
            : tableCellInfo !== null
              ? tableCellInfo.list
              : getInlineAncestor(node),
        entry = classificationEntries[classification].get(label);
      entry === undefined ||
      (!isFallback &&
        (entry !== bestPriority || (tableCellInfo !== null && tableCellInfo.index < bestIndex)))
        ? ((entry = textSegments.length),
          textSegments.push(
            headingInfo !== null
              ? headingNames[getHeadingLevel(headingInfo) - 1]
              : tableCellInfo !== null
                ? "L"
                : "P",
          ),
          classificationEntries[classification].set(label, entry),
          (bestPriority = entry))
        : isFallback || (bestPriority = entry);
      tableCellInfo !== null && !isFallback && (bestIndex = tableCellInfo.index);
      return tableCellInfo !== null
        ? {
            b: entry,
            i: tableCellInfo.index,
          }
        : {
            b: entry,
          };
    },
    hasWhitespace = false,
    lastBlockIndex = -1,
    lastBlockType: Element | null = null,
    text = "",
    isPunctuationBoundary = (leftChar: string, rightChar: string): boolean =>
      /[\p{Ps}\p{Pi}]/u.test(leftChar) ||
      /[\p{Pe}\p{Pf}\p{Po}]/u.test(rightChar),
    formControlState: Record<string, number> = {
      SVG: 1,
      CANVAS: 1,
      VIDEO: 1,
      AUDIO: 1,
      INPUT: 1,
      SELECT: 1,
      TEXTAREA: 1,
      BUTTON: 1,
      OBJECT: 1,
      EMBED: 1,
      HR: 1,
      METER: 1,
      PROGRESS: 1,
    },
    countVisibleRects = (): number => {
      let rectCount = 0,
        rects = range.getClientRects();
      for (let rectIndex = 0; rectIndex < rects.length; rectIndex++) {
        let rect = rects[rectIndex];
        rect.width > 0.01 && rect.height > 0.01 && rectCount++;
      }
      return rectCount;
    },
    getTextRanges = (textNode: Text): [number, number][] => {
      let length = textNode.data.length;
      range.setStart(textNode, 0);
      range.setEnd(textNode, length);
      if (countVisibleRects() <= 1) return [[0, length]];
      let ranges: [number, number][] = [],
        rangeStart = 0;
      for (let rangeEnd = 1; rangeEnd <= length; rangeEnd++) {
        range.setStart(textNode, rangeStart);
        range.setEnd(textNode, rangeEnd);
        countVisibleRects() > 1 && rangeEnd - 1 > rangeStart
          ? (ranges.push([rangeStart, rangeEnd - 1]), (rangeStart = rangeEnd - 1))
          : rangeEnd - rangeStart >= count &&
            (ranges.push([rangeStart, rangeEnd]), (rangeStart = rangeEnd));
      }
      length > rangeStart && ranges.push([rangeStart, length]);
      return ranges;
    },
    isWhitespace = (character: string): boolean =>
      character === " " ||
      character ===
        `
` ||
      character === "	" ||
      character === "\r" ||
      character === "\f",
    captureTextNode = (textNode: Text): void => {
      let data = textNode.data;
      if (data.trim() === "") {
        data !== "" && (hasWhitespace = true);
        return;
      }
      let element = callback(textNode);
      if (element === null) return;
      let metrics = getElementMetrics(element),
        textLabel = getTextContent(element);
      if (!metrics.ok || !(metrics.size > 0)) {
        hasWhitespace = true;
        return;
      }
      index += data.length;
      if (index > maxTextHeight) {
        flag = true;
        if (textRuns) {
          range.setStart(textNode, 0);
          range.setEnd(textNode, data.length);
          let rects = range.getClientRects();
          for (let rectIndex = 0; rectIndex < rects.length; rectIndex++) {
            let rect = rects[rectIndex];
            rect.height > 0.01 &&
              textRuns.push([
                (rect.top - bounds.top) / scale,
                Math.min(
                  (rect.bottom - bounds.top) / scale,
                  getScrollOffset(element, metrics.size),
                ),
              ]);
          }
        }
        return;
      }
      let classification: TextClassification | undefined,
        textStart = 0;
      for (let textRange of getTextRanges(textNode)) {
        let rangeStart = textRange[0],
          rangeEnd = textRange[1];
        for (; rangeStart < rangeEnd && isWhitespace(data.charAt(rangeStart)); )
          rangeStart++;
        for (; rangeEnd > rangeStart && isWhitespace(data.charAt(rangeEnd - 1)); )
          rangeEnd--;
        if (rangeStart >= rangeEnd) {
          textRange[1] > textRange[0] && (hasWhitespace = true);
          continue;
        }
        rangeStart > textStart &&
          (hasWhitespace = hasWhitespace || /[ \n\t\r\f]/.test(data.slice(textStart, rangeStart)));
        let textContent = data.slice(rangeStart, rangeEnd);
        metrics.collapse && (textContent = textContent.replace(/[ \n\t\r\f]+/g, " "));
        metrics.tt === "uppercase"
          ? (textContent = textContent.toUpperCase())
          : metrics.tt === "lowercase"
            ? (textContent = textContent.toLowerCase())
            : metrics.tt === "capitalize" &&
              (textContent = textContent.replace(
                /(^|[^A-Za-z0-9\u00C0-\u024F'])([a-z\u00DF-\u00FF])/g,
                (
                  suffixCharacter: string,
                  prefix: string,
                  character: string,
                ): string => prefix + character.toUpperCase(),
              ));
        range.setStart(textNode, rangeStart);
        range.setEnd(textNode, rangeEnd);
        let textBounds = range.getBoundingClientRect(),
          textX = (textBounds.left - bounds.left) / scale,
          textY = (textBounds.top - bounds.top) / scale,
          textHeight = textBounds.height / scale,
          textWidth = textBounds.width / scale;
        if (
          textBounds.width <= 0.01 ||
          textBounds.height <= 0.01 ||
          textX >= textWidthLimit ||
          textX + textWidth <= 0
        ) {
          hasWhitespace = true;
          continue;
        }
        let baselineY = textY + (baselineOffset || 0);
        if (baselineY < textHeightLimit && baselineY + textHeight > 0) {
          let visibleWidth = Math.min(textWidth, textWidthLimit - textX),
            visibleHeight = Math.min(metrics.size, textHeight),
            lineY = Math.min(
              textHeightLimit,
              Math.max(0, baselineY + textHeight / 2 + visibleHeight * lineHeightFactor),
            );
          classification === undefined && (classification = classifyTextNode(element));
          let blockType = getInlineMetrics(element) || getInlineAncestor(element),
            segment: ReadableTextSegment =
              classification.i === undefined
                ? {
                    t: textContent,
                    x: textX,
                    y: lineY,
                    s: visibleHeight,
                    w: visibleWidth,
                    b: classification.b,
                  }
                : {
                    t: textContent,
                    x: textX,
                    y: lineY,
                    s: visibleHeight,
                    w: visibleWidth,
                    b: classification.b,
                    i: classification.i,
                  };
          classification.b === lastBlockIndex &&
            (segment.sp =
              hasWhitespace ||
              (blockType !== lastBlockType && !isPunctuationBoundary(text, textContent.charAt(0))));
          textLabel !== undefined && (segment.a = textLabel);
          items.push(segment);
          textSegments[classification.b] === "Artifact"
            ? (hasWhitespace = true)
            : ((hasWhitespace = false),
              (lastBlockIndex = classification.b),
              (lastBlockType = blockType),
              (text = textContent.charAt(textContent.length - 1)));
        } else hasWhitespace = true;
        textStart = rangeEnd;
        textRuns &&
          textY < textHeightLimit &&
          textY + textHeight > 0 &&
          textRuns.push([
            textY,
            Math.min(textY + textHeight, getScrollOffset(element, metrics.size)),
          ]);
      }
      textStart > 0 && textStart < data.length && (hasWhitespace = true);
    },
    captureElementText = (element: Element, tagName: string): void => {
      let attribute = element.getAttribute("role"),
        parent = element === root ? null : callback(element);
      if (
        attribute === "presentation" ||
        attribute === "none" ||
        element.getAttribute("aria-hidden") === "true" ||
        (parent !== null && getVisibleAncestor(parent) !== null) ||
        !getElementMetrics(element).ok
      )
        return;
      let accessibleLabel = getAccessibleLabel(element, tagName);
      if (accessibleLabel === "") return;
      let elementBounds = element.getBoundingClientRect(),
        elementX = (elementBounds.left - bounds.left) / scale,
        elementY =
          (elementBounds.top - bounds.top) / scale + (baselineOffset || 0),
        elementWidth = elementBounds.width / scale,
        elementHeight = elementBounds.height / scale;
      if (
        elementWidth <= 0.01 ||
        elementHeight <= 0.01 ||
        elementX >= textWidthLimit ||
        elementX + elementWidth <= 0 ||
        elementY >= textHeightLimit ||
        elementY + elementHeight <= 0
      )
        return;
      parent !== null &&
        (getHeadingInfo(parent) !== null || getTableCellInfo(parent) !== null) &&
        classifyTextNode(parent, true);
      let textSegment: FigureSegment =
          accessibleLabel === undefined
            ? {
                r: "Figure",
                x: elementX,
                y: elementY,
                w: elementWidth,
                h: elementHeight,
              }
            : {
                r: "Figure",
                a: accessibleLabel,
                x: elementX,
                y: elementY,
                w: elementWidth,
                h: elementHeight,
              },
        elementText = getTextContent(element);
      elementText !== undefined && (textSegment.l = elementText);
      textSegments.push(textSegment);
    },
    cloneAndCapture = (node: Node): void => {
      if (flag && !textRuns) return;
      if (node.nodeType === 3) {
        captureTextNode(node as Text);
        return;
      }
      if (node.nodeType !== 1) return;
      let element = node as Element,
        tagName = element.tagName.toUpperCase();
      if (
        state[tagName] === 1 ||
        element.hasAttribute("data-omelette-chrome") ||
        element.hasAttribute("data-noncommentable") ||
        element.hasAttribute("data-dc-editor-overlay") ||
        (element !== root && getElementMetrics(element).none)
      )
        return;
      if (tagName === "BR") {
        hasWhitespace = true;
        return;
      }
      let childText =
        element !== root &&
        (!getElementMetrics(element).inline || formControlState[tagName] === 1);
      childText && (hasWhitespace = true);
      getHeadingInfo(element);
      getListParent(element);
      getTableCellInfo(element);
      getInlineAncestor(element);
      getInlineMetrics(element);
      getTextContent(element);
      if (
        (tagName === "IMG" || element.getAttribute("role") === "img") &&
        (captureElementText(element, tagName), (hasWhitespace = true), tagName === "IMG")
      )
        return;
      getVisibleAncestor(element);
      let assignedNodes: ArrayLike<Node>;
      if (element.shadowRoot) assignedNodes = element.shadowRoot.childNodes;
      else if (tagName === "SLOT") {
        let assignedContent = (element as HTMLSlotElement).assignedNodes({
          flatten: true,
        });
        assignedNodes = assignedContent.length ? assignedContent : element.childNodes;
      } else assignedNodes = element.childNodes;
      for (let nodeIndex = 0; nodeIndex < assignedNodes.length; nodeIndex++) {
        let assignedNode = assignedNodes[nodeIndex];
        assignedNode && cloneAndCapture(assignedNode);
      }
      childText && (hasWhitespace = true);
    };
  cloneAndCapture(root);
  return {
    runs: items,
    truncated: flag,
    blocks: textSegments,
  };
}
export {
  captureReadableText,
};
