// 本文件的函数体会经 `toString()` 注入预览页，必须自包含，不能引用模块作用域。

/** 页面内链接的一块可点击区域（相对画板的 CSS 像素）：`u` 链接地址，`a` 调用方给的锚点标记。 */
export interface DomSnapshotLink {
  u: string;
  x: number;
  y: number;
  w: number;
  h: number;
  a?: unknown;
}

/** 链接快照：`truncated` 表示区域数量超过上限被截断。 */
export interface DomSnapshot {
  links: DomSnapshotLink[];
  truncated: boolean;
}

/** 快照的可选参数。 */
export interface DomSnapshotOptions {
  /** 遇到带这些属性的元素就整棵跳过 */
  skipAttrs?: string[];
  /** 内容整体向上偏移的 CSS 像素 */
  dy?: number;
  /** 用元素的内联 `visibility` 判断隐藏，而不是计算样式 */
  inlineVisibility?: boolean;
  /** 给链接元素生成锚点标记 */
  anchorId?: (element: Element) => unknown;
  /** 自定义链接地址的读取方式 */
  hrefOf?: (element: Element) => string | null | undefined;
}

/** 链接区域（元素坐标系下的左上右下）。 */
interface SnapshotRect {
  l: number;
  t: number;
  r: number;
  b: number;
}

/**
 * 在预览页内收集 `rootElement` 下所有 http(s)/mailto 链接的可点击区域，供 PDF 生成链接注释。
 * 最多 4000 块，每个链接最多访问 500 个元素；被裁剪、透明、隐藏的部分不计入。
 */
function captureDomSnapshot(
  getComputedStyle: (element: Element) => CSSStyleDeclaration,
  rootElement: HTMLElement,
  viewportWidth?: number,
  viewportHeight?: number,
  captureOptions?: DomSnapshotOptions,
): DomSnapshot {
  let state: Record<string, number> = {
      SCRIPT: 1,
      STYLE: 1,
      NOSCRIPT: 1,
      TEMPLATE: 1,
      IFRAME: 1,
      HEAD: 1,
    },
    count = 4e3,
    maxTextItems = 64,
    maxVisitedElements = 500,
    maxHrefLength = 2048,
    minRectSize = 2,
    text = "http://www.w3.org/1999/xlink",
    skippedAttributes = (captureOptions && captureOptions.skipAttrs) || [],
    bounds = rootElement.getBoundingClientRect(),
    rootWidth = rootElement.offsetWidth || 0,
    rootHeight = rootElement.offsetHeight || 0,
    scaleFactor =
      rootWidth > 0 && bounds.width > 0 ? bounds.width / rootWidth : 1,
    contentWidth = viewportWidth || rootWidth || bounds.width / scaleFactor,
    contentHeight = viewportHeight || rootHeight || bounds.height / scaleFactor,
    topOffset = bounds.top - ((captureOptions && captureOptions.dy) || 0) * scaleFactor,
    items: DomSnapshotLink[] = [],
    flag = false,
    callback = (getParentElement: Element): Element | null => {
      if (getParentElement.parentElement) return getParentElement.parentElement;
      let parentNode = getParentElement.parentNode;
      return (
        (parentNode !== null &&
          parentNode.nodeType === 11 &&
          (parentNode as ShadowRoot).host) ||
        null
      );
    },
    isIgnoredElement = (element: Element): boolean => {
      if (state[element.tagName.toUpperCase()] === 1) return true;
      for (let index = 0; index < skippedAttributes.length; index++)
        if (element.hasAttribute(skippedAttributes[index])) return true;
      return false;
    },
    entries = new Map<Element, boolean>(),
    hasTransparentAncestor = (element: Element): boolean => {
      let entry = entries.get(element);
      if (entry !== undefined) return entry;
      let parentElement = element === rootElement ? null : callback(element),
        isTransparent =
          parseFloat(getComputedStyle(element).opacity) <= 0 ||
          (parentElement !== null && hasTransparentAncestor(parentElement));
      entries.set(element, isTransparent);
      return isTransparent;
    },
    visibilityCache = new Map<Element, boolean>(),
    hasHiddenAncestor = (element: Element): boolean => {
      let entry = visibilityCache.get(element);
      if (entry !== undefined) return entry;
      let style = (element as HTMLElement).style,
        visibility = style ? style.visibility : "",
        parentElement = element === rootElement ? null : callback(element),
        isHidden =
          visibility === "hidden" ||
          visibility === "collapse" ||
          (visibility !== "visible" && parentElement !== null && hasHiddenAncestor(parentElement));
      visibilityCache.set(element, isHidden);
      return isHidden;
    },
    isDisplayHidden = (element: Element): boolean => {
      let display = getComputedStyle(element).display;
      return display === "contents" ||
        typeof element.checkVisibility != "function"
        ? display === "none"
        : !element.checkVisibility();
    },
    isInlineHidden = (element: Element): boolean =>
      captureOptions && captureOptions.inlineVisibility
        ? hasHiddenAncestor(element)
        : /^(hidden|collapse)$/.test(getComputedStyle(element).visibility),
    findContainingBlock = (element: Element): Element | null => {
      let position = getComputedStyle(element).position,
        parentElement = callback(element);
      if (position !== "absolute" && position !== "fixed") return parentElement;
      let isDefaultTransformValue = (styleValue?: string): boolean =>
        styleValue === undefined ||
        styleValue === "" ||
        styleValue === "none" ||
        styleValue === "normal" ||
        styleValue === "auto";
      for (; parentElement !== null && parentElement !== rootElement; ) {
        let parentStyle = getComputedStyle(parentElement);
        if (
          (position === "absolute" && parentStyle.position !== "static") ||
          !isDefaultTransformValue(parentStyle.transform) ||
          !isDefaultTransformValue(parentStyle.translate) ||
          !isDefaultTransformValue(parentStyle.rotate) ||
          !isDefaultTransformValue(parentStyle.scale) ||
          !isDefaultTransformValue(parentStyle.perspective) ||
          !isDefaultTransformValue(parentStyle.filter) ||
          !isDefaultTransformValue(parentStyle.backdropFilter) ||
          !isDefaultTransformValue(parentStyle.contain) ||
          /transform|perspective|filter|translate|rotate|scale|contain/.test(
            parentStyle.willChange || "",
          )
        )
          return parentElement;
        parentElement = callback(parentElement);
      }
      return position === "fixed" ? null : parentElement;
    },
    clippingCache = new Map<Element, SnapshotRect | null>(),
    getClippingRect = (element: Element): SnapshotRect | null => {
      if (element === rootElement) return null;
      if (clippingCache.has(element)) return clippingCache.get(element) as SnapshotRect | null;
      let containingBlock = findContainingBlock(element),
        ancestorClip = containingBlock !== null ? getClippingRect(containingBlock) : null;
      if (containingBlock !== null && containingBlock !== rootElement) {
        let containingStyle = getComputedStyle(containingBlock),
          clipsHorizontally = /^(hidden|clip|scroll|auto)$/.test(
            containingStyle.overflowX,
          ),
          clipsVertically = /^(hidden|clip|scroll|auto)$/.test(
            containingStyle.overflowY,
          );
        if (clipsHorizontally || clipsVertically) {
          let containerBounds = containingBlock.getBoundingClientRect(),
            containerClip: SnapshotRect = {
              l: clipsHorizontally
                ? containerBounds.left + (parseFloat(containingStyle.borderLeftWidth) || 0)
                : -1 / 0,
              t: clipsVertically
                ? containerBounds.top + (parseFloat(containingStyle.borderTopWidth) || 0)
                : -1 / 0,
              r: clipsHorizontally
                ? containerBounds.right - (parseFloat(containingStyle.borderRightWidth) || 0)
                : 1 / 0,
              b: clipsVertically
                ? containerBounds.bottom -
                  (parseFloat(containingStyle.borderBottomWidth) || 0)
                : 1 / 0,
            };
          ancestorClip =
            ancestorClip === null
              ? containerClip
              : {
                  l: Math.max(ancestorClip.l, containerClip.l),
                  t: Math.max(ancestorClip.t, containerClip.t),
                  r: Math.min(ancestorClip.r, containerClip.r),
                  b: Math.min(ancestorClip.b, containerClip.b),
                };
        }
      }
      clippingCache.set(element, ancestorClip);
      return ancestorClip;
    },
    getChildNodes = (element: Element): ArrayLike<Node> => {
      if (element.shadowRoot) return element.shadowRoot.childNodes;
      if (element.tagName.toUpperCase() === "SLOT") {
        let assignedNodes = (element as HTMLSlotElement).assignedNodes({
          flatten: true,
        });
        if (assignedNodes.length) return assignedNodes;
      }
      return element.childNodes;
    },
    collectRectangles = (rootElementForRects: Element, anchorId: string): void => {
      let rectangles: SnapshotRect[] = [],
        index = 0,
        collectElementRectangles = (element: Element): void => {
          if (++index > maxVisitedElements || hasTransparentAncestor(element) || isDisplayHidden(element))
            return;
          let clipRect = getClippingRect(element),
            clientRects: ArrayLike<DOMRect> = isInlineHidden(element)
              ? []
              : element.getClientRects();
          for (let rectIndex = 0; rectIndex < clientRects.length; rectIndex++) {
            let clientRect = clientRects[rectIndex],
              left = clientRect.left,
              top = clientRect.top,
              right = clientRect.right,
              bottom = clientRect.bottom;
            clipRect !== null &&
              ((left = Math.max(left, clipRect.l)),
              (top = Math.max(top, clipRect.t)),
              (right = Math.min(right, clipRect.r)),
              (bottom = Math.min(bottom, clipRect.b)));
            let normalizedRect: SnapshotRect = {
              l: Math.max(0, (left - bounds.left) / scaleFactor),
              t: Math.max(0, (top - topOffset) / scaleFactor),
              r: Math.min(contentWidth, (right - bounds.left) / scaleFactor),
              b: Math.min(contentHeight, (bottom - topOffset) / scaleFactor),
            };
            normalizedRect.r - normalizedRect.l >= minRectSize &&
              normalizedRect.b - normalizedRect.t >= minRectSize &&
              rectangles.push(normalizedRect);
          }
          let childNodes = getChildNodes(element);
          for (let childIndex = 0; childIndex < childNodes.length; childIndex++) {
            let childNode = childNodes[childIndex] as Element;
            childNode &&
              childNode.nodeType === 1 &&
              !isIgnoredElement(childNode) &&
              collectElementRectangles(childNode);
          }
        };
      collectElementRectangles(rootElementForRects);
      rectangles.sort(
        (rectA: SnapshotRect, rectB: SnapshotRect): number =>
          (rectB.r - rectB.l) * (rectB.b - rectB.t) -
          (rectA.r - rectA.l) * (rectA.b - rectA.t),
      );
      let candidateRects: SnapshotRect[] = [];
      for (let candidateRect of rectangles) {
        if (candidateRects.length >= maxTextItems) break;
        let isContained = false;
        for (let acceptedRect of candidateRects)
          if (
            candidateRect.l >= acceptedRect.l - 0.5 &&
            candidateRect.t >= acceptedRect.t - 0.5 &&
            candidateRect.r <= acceptedRect.r + 0.5 &&
            candidateRect.b <= acceptedRect.b + 0.5
          ) {
            isContained = true;
            break;
          }
        isContained || candidateRects.push(candidateRect);
      }
      candidateRects.sort(
        (rectA: SnapshotRect, rectB: SnapshotRect): number =>
          rectA.t - rectB.t || rectA.l - rectB.l,
      );
      let mergedLines: SnapshotRect[] = [];
      for (let lineRect of candidateRects) {
        let previousLine = mergedLines[mergedLines.length - 1];
        previousLine &&
        Math.abs(previousLine.t - lineRect.t) < 1 &&
        Math.abs(previousLine.b - lineRect.b) < 1 &&
        lineRect.l <= previousLine.r + 1 &&
        lineRect.r >= previousLine.l - 1
          ? ((previousLine.l = Math.min(previousLine.l, lineRect.l)),
            (previousLine.t = Math.min(previousLine.t, lineRect.t)),
            (previousLine.r = Math.max(previousLine.r, lineRect.r)),
            (previousLine.b = Math.max(previousLine.b, lineRect.b)))
          : mergedLines.push(lineRect);
      }
      let anchor =
        mergedLines.length > 0 && items.length < count && captureOptions && captureOptions.anchorId
          ? captureOptions.anchorId(rootElementForRects)
          : undefined;
      for (let line of mergedLines) {
        if (items.length >= count) {
          flag = true;
          return;
        }
        items.push(
          anchor === undefined
            ? {
                u: anchorId,
                x: line.l,
                y: line.t,
                w: line.r - line.l,
                h: line.b - line.t,
              }
            : {
                u: anchorId,
                x: line.l,
                y: line.t,
                w: line.r - line.l,
                h: line.b - line.t,
                a: anchor,
              },
        );
      }
    },
    collectLinks = (element: Element): void => {
      if (
        flag ||
        isIgnoredElement(element) ||
        (element !== rootElement && isDisplayHidden(element))
      )
        return;
      if (element.localName.toLowerCase() === "a") {
        let href =
            captureOptions && captureOptions.hrefOf
              ? captureOptions.hrefOf(element)
              : element.getAttribute("href") ||
                element.getAttributeNS(text, "href"),
          normalizedHref = typeof href == "string" ? href.trim() : "";
        if (
          normalizedHref !== "" &&
          normalizedHref.length <= maxHrefLength &&
          /^(?:https?:\/\/|mailto:)/i.test(normalizedHref)
        ) {
          collectRectangles(element, normalizedHref);
          return;
        }
      }
      let childNodes = getChildNodes(element);
      for (let index = 0; index < childNodes.length; index++) {
        let childNode = childNodes[index] as Element;
        childNode && childNode.nodeType === 1 && collectLinks(childNode);
      }
    };
  collectLinks(rootElement);
  return {
    links: items,
    truncated: flag,
  };
}
export {
  captureDomSnapshot,
};
