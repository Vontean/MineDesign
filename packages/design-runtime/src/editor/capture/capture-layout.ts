// 本文件的函数体会经 `toString()` 注入预览页，必须自包含，不能引用模块作用域。

/**
 * 画板内容的布局检查结果（各项为命中的元素或文字块数）：
 * `ic` 被裁掉的内容，`sr` 需要滚动才能看到的内容，`cd` 折叠在 `details` 或高度过小的容器里的内容，`ur` 几乎透明的文字块。
 */
export interface CaptureLayoutReport {
  ic: number;
  sr: number;
  cd: number;
  ur: number;
}

/** 一个会裁剪或滚动内容的祖先元素的测量。 */
interface OverflowEntry {
  el: Element;
  scrolls: boolean;
  clamps: boolean;
  top: number;
  bottom: number;
  width: number;
  height: number;
}

/**
 * 在预览页内检查 `root` 下的元素与文字是否超出画板或被祖先裁掉、折叠、隐藏，统计命中数。
 * 最多检查 2 万个元素与 2 万段文字，超过 `timeoutMs`（默认 300 毫秒）即停。
 */
function inspectCaptureLayout(
  doc: Document,
  getComputedStyle: (element: Element) => CSSStyleDeclaration,
  root: ParentNode & Node,
  artboardHeight: number,
  timeoutMs: number = 300,
): CaptureLayoutReport {
  let mediaElementPattern = /^(IMG|SVG|CANVAS|VIDEO)$/i,
    text =
      "[data-dc-editor-overlay],[data-omelette-chrome],[data-noncommentable]",
    state: CaptureLayoutReport = {
      ic: 0,
      sr: 0,
      cd: 0,
      ur: 0,
    },
    body = doc.body,
    documentElement = doc.documentElement;
  if (!body) return state;
  let defaultView = doc.defaultView,
    scrollY = defaultView ? defaultView.scrollY : 0,
    startedAt = Date.now(),
    callback = (): boolean => Date.now() - startedAt > timeoutMs,
    hasScrollableOverflow = (element: Element): string =>
      getComputedStyle(element).overflowY,
    hasClippingOverflow = /hidden|clip/.test(
      hasScrollableOverflow(documentElement) + hasScrollableOverflow(body),
    ),
    clippingMode =
      /auto|scroll/.test(hasScrollableOverflow(body)) &&
      body.scrollHeight > body.clientHeight + 1,
    hasLineClamp = (propertyValue?: string): boolean =>
      propertyValue !== undefined && propertyValue !== "" && propertyValue !== "none",
    getClampInfo = (element: CSSStyleDeclaration): boolean => {
      let styles = element as CSSStyleDeclaration & { lineClamp?: string; webkitLineClamp?: string };
      return (
        hasLineClamp(styles.webkitLineClamp) ||
        hasLineClamp(styles.lineClamp) ||
        element.textOverflow === "ellipsis"
      );
    },
    entries = new Map<Element, OverflowEntry | null>(),
    inspectScrollableElement = (element: Element): OverflowEntry | null => {
      let entry = entries.get(element);
      if (entry !== undefined) return entry;
      let styles = getComputedStyle(element),
        isScrollable = /auto|scroll/.test(styles.overflowY);
      if (isScrollable || /hidden|clip/.test(styles.overflowY)) {
        let bounds = element.getBoundingClientRect();
        entry = {
          el: element,
          scrolls: isScrollable,
          clamps: getClampInfo(styles),
          top: bounds.top + scrollY,
          bottom: bounds.bottom + scrollY,
          width: bounds.width,
          height: bounds.height,
        };
      } else entry = null;
      entries.set(element, entry);
      return entry;
    },
    ancestorEntries = new Map<Element, OverflowEntry | null>(),
    findRelevantAncestor = (element: Element | null): OverflowEntry | null => {
      let items: Element[] = [],
        relevantEntry: OverflowEntry | null = null;
      for (
        let ancestor = element;
        ancestor !== null && ancestor !== body && ancestor !== documentElement;
        ancestor = ancestor.parentElement
      ) {
        let entry = ancestorEntries.get(ancestor);
        if (entry !== undefined) {
          relevantEntry = entry;
          break;
        }
        items.push(ancestor);
        relevantEntry = inspectScrollableElement(ancestor);
        if (relevantEntry !== null) break;
      }
      for (let ancestor of items) ancestorEntries.set(ancestor, relevantEntry);
      return relevantEntry;
    },
    values = new Set<Element>(),
    inspectAncestor = (
      top: number,
      bottom: number,
      element: Element | null,
    ): void => {
      for (
        let ancestorInfo = findRelevantAncestor(element);
        ancestorInfo !== null;
        ancestorInfo = findRelevantAncestor(ancestorInfo.el.parentElement)
      ) {
        if (ancestorInfo.width < 8 && ancestorInfo.height < 8) return;
        if (!(top < ancestorInfo.bottom - 2)) {
          if (ancestorInfo.clamps) return;
          ancestorInfo.height < 16
            ? values.has(ancestorInfo.el) ||
              (values.add(ancestorInfo.el), (state.cd += 1))
            : bottom >= ancestorInfo.bottom + 24 &&
              (ancestorInfo.scrolls ? (state.sr += 1) : (state.ic += 1));
          return;
        }
      }
      hasClippingOverflow &&
        top >= artboardHeight - 2 &&
        bottom >= artboardHeight + 24 &&
        (clippingMode ? (state.sr += 1) : (state.ic += 1));
    },
    isVisible = (element: Element): boolean => {
      let checkVisibility = element.checkVisibility;
      return typeof checkVisibility == "function"
        ? checkVisibility.call(element)
        : getComputedStyle(element).display !== "none";
    },
    isInsideClosedDetails = (element: Element): boolean => {
      let ancestor = element.closest("details:not([open])");
      if (ancestor === null || ancestor === element) return false;
      let summary = element.closest("summary");
      return !(summary !== null && summary.parentElement === ancestor);
    },
    hasVisibleContent = (element: Element): boolean => {
      for (
        let firstChild = element.firstChild;
        firstChild !== null;
        firstChild = firstChild.nextSibling
      ) {
        if (firstChild.nodeType === 3 && (firstChild as Text).data.trim() !== "")
          return true;
        if (firstChild.nodeType !== 1 || (firstChild as Element).tagName === "SUMMARY")
          continue;
        let child = firstChild as Element;
        if (
          (child.textContent ?? "").trim() !== "" ||
          mediaElementPattern.test(child.tagName) ||
          child.querySelector("img,svg,canvas,video") !== null
        )
          return true;
      }
      return false;
    },
    isNearlyTransparent = (element: Element): boolean =>
      parseFloat(getComputedStyle(element).opacity) <= 0.05,
    isInsideClippedAncestor = (element: Element): boolean => {
      for (
        let parentElement = element.parentElement;
        parentElement !== null && parentElement !== body;
        parentElement = parentElement.parentElement
      )
        if (isNearlyTransparent(parentElement)) return true;
      return false;
    },
    hasRunningAnimation = (element: Element): boolean => {
      try {
        let documentTimeline = defaultView && defaultView.DocumentTimeline;
        return element
          .getAnimations()
          .some(
            (animation: Animation): boolean =>
              animation.timeline !== null &&
              !(documentTimeline && animation.timeline instanceof documentTimeline),
          );
      } catch {
        return false;
      }
    },
    elements = root.querySelectorAll("*");
  for (
    let elementIndex = 0;
    elementIndex < elements.length && elementIndex < 2e4 && !callback();
    elementIndex++
  ) {
    let element = elements[elementIndex];
    if (
      (element.namespaceURI !== "http://www.w3.org/1999/xhtml" &&
        !mediaElementPattern.test(element.tagName)) ||
      element.closest(text) !== null ||
      isInsideClosedDetails(element) ||
      !isVisible(element)
    )
      continue;
    let styles = getComputedStyle(element);
    if (element.tagName === "DETAILS" && !(element as HTMLDetailsElement).open) {
      hasVisibleContent(element) && (state.cd += 1);
      continue;
    }
    if (mediaElementPattern.test(element.tagName)) {
      let bounds = element.getBoundingClientRect();
      bounds.width > 0 &&
        bounds.height > 0 &&
        styles.visibility === "visible" &&
        inspectAncestor(
          bounds.top + scrollY,
          bounds.bottom + scrollY,
          element.parentElement,
        );
      continue;
    }
    parseFloat(styles.opacity) <= 0.05 &&
      /^(static|relative|sticky)$/.test(styles.position) &&
      element.getBoundingClientRect().height >= 40 &&
      (element.textContent ?? "").trim().length >= 20 &&
      !isInsideClippedAncestor(element) &&
      !hasRunningAnimation(element) &&
      (state.ur += 1);
  }
  let textWalker = doc.createTreeWalker(root, 4),
    range = doc.createRange(),
    index = 0;
  for (
    let textNode = textWalker.nextNode() as Text | null;
    textNode !== null && index < 2e4 && !callback();
    textNode = textWalker.nextNode() as Text | null
  ) {
    if (textNode.data.trim() === "") continue;
    let parentElement = textNode.parentElement;
    if (
      parentElement === null ||
      parentElement.closest("script,style,template,noscript") !== null ||
      parentElement.closest(text) !== null ||
      isInsideClosedDetails(parentElement)
    )
      continue;
    let parentStyles = getComputedStyle(parentElement);
    if (parentStyles.display === "none" || parentStyles.visibility !== "visible")
      continue;
    range.selectNodeContents(textNode);
    let clientRects = range.getClientRects();
    for (let rectIndex = 0; rectIndex < clientRects.length; rectIndex++) {
      let rect = clientRects[rectIndex];
      rect.height < 0.5 ||
        rect.width < 0.5 ||
        ((index += 1),
        inspectAncestor(
          rect.top + scrollY,
          rect.bottom + scrollY,
          parentElement,
        ));
    }
  }
  return state;
}
export {
  inspectCaptureLayout,
};
