/** Restored injected script; compiled as an isolated IIFE before insertion into a preview. */

interface Element {
  scrollIntoViewIfNeeded?(centerIfNeeded?: boolean): void;
}

(function (this: unknown, ..._scriptArgs: unknown[]): void {
  /* Viewport guard */
  var previewDocument: Document = document;
  var scrollDelta = function (
    targetStart: number,
    targetEnd: number,
    viewportStart: number,
    viewportEnd: number,
    alignment?: string,
    ..._unusedArgs: unknown[]
  ): number {
    if (alignment === "start") return targetStart - viewportStart;
    if (alignment === "end") return targetEnd - viewportEnd;
    if (alignment === "center")
      return (targetStart + targetEnd) / 2 - (viewportStart + viewportEnd) / 2;
    if (
      (targetStart >= viewportStart && targetEnd <= viewportEnd) ||
      (targetStart < viewportStart && targetEnd > viewportEnd)
    )
      return 0; /* fully visible, or covering */
    /* center-if-needed centres only a fully hidden target; a partly visible one moves to the nearest edge */
    if (alignment === "center-if-needed" && (targetEnd <= viewportStart || targetStart >= viewportEnd))
      return (targetStart + targetEnd) / 2 - (viewportStart + viewportEnd) / 2;
    var targetFits = targetEnd - targetStart <= viewportEnd - viewportStart;
    if (targetStart < viewportStart) return targetFits ? targetStart - viewportStart : targetEnd - viewportEnd;
    return targetFits ? targetEnd - viewportEnd : targetStart - viewportStart;
  };
  var tryComputedStyle = function (
    element: Element,
    ..._unusedArgs: unknown[]
  ): CSSStyleDeclaration | null {
    try {
      return getComputedStyle(element);
    } catch (_error: unknown) {
      return null;
    }
  };
  var isActiveCssValue = function (
    cssValue?: string | null,
    ..._unusedArgs: unknown[]
  ): boolean {
    return !!cssValue && cssValue !== "none" && cssValue !== "auto";
  };
  /* transform-like properties make a box the containing block of its absolute AND fixed descendants */
  var createsFixedContainingBlock = function (
    style: CSSStyleDeclaration,
    ..._unusedArgs: unknown[]
  ): boolean {
    return (
      isActiveCssValue(style.transform) ||
      isActiveCssValue(style.translate) ||
      isActiveCssValue(style.rotate) ||
      isActiveCssValue(style.scale) ||
      isActiveCssValue(style.perspective) ||
      isActiveCssValue(style.filter) ||
      isActiveCssValue(style.backdropFilter) ||
      style.transformStyle === "preserve-3d" ||
      /layout|paint|strict|content/.test(style.contain || "") ||
      /(^|,)\s*(transform|translate|rotate|scale|perspective|filter|backdrop-filter)\s*(,|$)/.test(
        style.willChange || "",
      )
    );
  };
  var canScroll = function (
    element: Element,
    style: CSSStyleDeclaration,
    ..._unusedArgs: unknown[]
  ): boolean {
    var overflow =
      style.overflow + " " + style.overflowX + " " + style.overflowY;
    return (
      /auto|scroll|hidden/.test(overflow) &&
      (element.scrollHeight > element.clientHeight ||
        element.scrollWidth > element.clientWidth)
    );
  };
  var composedParent = function (
    node: Element,
    ..._unusedArgs: unknown[]
  ): Element | null {
    if (node.assignedSlot) return node.assignedSlot;
    var parentNode = node.parentNode;
    // 运行时保证：nodeType 11 是 ShadowRoot，宿主是 Element。
    return parentNode && parentNode.nodeType === 11 && (parentNode as ShadowRoot).host
      ? (parentNode as ShadowRoot).host
      : parentNode as Element | null;
  };
  /* Reveal el inside this document only: each scrolling ancestor, then the frame's own viewport. Never the parent's. */
  var revealInPreview = function (
    element?: Element | null,
    blockAlignment?: string,
    inlineAlignment?: string,
    smoothViewport?: boolean,
    ..._unusedArgs: unknown[]
  ): void {
    if (
      !element ||
      typeof element.getClientRects !== "function" ||
      element.getClientRects().length === 0
    )
      return; /* no box: nothing to reveal */
    var ownerDocument = element.ownerDocument || previewDocument;
    var scrollingRoot =
      ownerDocument.scrollingElement || ownerDocument.documentElement;
    /* Only boxes in el's containing-block chain can move it: an absolute box skips static ancestors up to a positioned or
     * transform-like one; a fixed box skips everything up to a transform-like one (none: not even the viewport moves it). */
    var elementStyle = tryComputedStyle(element);
    var position = (elementStyle && elementStyle.position) || "static";
    var seekingAbsoluteContainer = position === "absolute",
      seekingFixedContainer = position === "fixed";
    for (
      var ancestor = composedParent(element);
      ancestor && ancestor !== scrollingRoot && ancestor.nodeType === 1;
      ancestor = composedParent(ancestor)
    ) {
      var ancestorStyle = tryComputedStyle(ancestor);
      if (!ancestorStyle) continue;
      position = ancestorStyle.position || "static";
      if (
        seekingFixedContainer
          ? !createsFixedContainingBlock(ancestorStyle)
          : seekingAbsoluteContainer &&
            position === "static" &&
            !createsFixedContainingBlock(ancestorStyle)
      )
        continue;
      seekingAbsoluteContainer = position === "absolute";
      seekingFixedContainer = position === "fixed";
      if (!canScroll(ancestor, ancestorStyle)) continue;
      var bounds = element.getBoundingClientRect();
      var ancestorBounds = ancestor.getBoundingClientRect();
      var scrollportTop = ancestorBounds.top + ancestor.clientTop,
        scrollportLeft = ancestorBounds.left + ancestor.clientLeft;
      var scrollTop = scrollDelta(
        bounds.top,
        bounds.bottom,
        scrollportTop,
        scrollportTop + ancestor.clientHeight,
        blockAlignment,
      );
      var scrollLeft = scrollDelta(
        bounds.left,
        bounds.right,
        scrollportLeft,
        scrollportLeft + ancestor.clientWidth,
        inlineAlignment,
      );
      if (!scrollLeft && !scrollTop) continue;
      /* instant even under CSS scroll-behavior:smooth: the next step must read the settled position ('smooth' applies to the viewport step) */
      if (typeof ancestor.scrollTo === "function")
        ancestor.scrollTo({
          left: ancestor.scrollLeft + scrollLeft,
          top: ancestor.scrollTop + scrollTop,
          behavior: "instant",
        });
      else {
        ancestor.scrollTop += scrollTop;
        ancestor.scrollLeft += scrollLeft;
      }
    }
    if (seekingFixedContainer) return;
    var viewportTargetBounds = element.getBoundingClientRect();
    var viewportWidth =
        (scrollingRoot && scrollingRoot.clientWidth) ||
        window.innerWidth,
      viewportHeight =
        (scrollingRoot && scrollingRoot.clientHeight) ||
        window.innerHeight;
    var top = scrollDelta(
      viewportTargetBounds.top,
      viewportTargetBounds.bottom,
      0,
      viewportHeight,
      blockAlignment,
    );
    var left = scrollDelta(
      viewportTargetBounds.left,
      viewportTargetBounds.right,
      0,
      viewportWidth,
      inlineAlignment,
    );
    if (left || top)
      window.scrollBy({
        left: left,
        top: top,
        behavior: smoothViewport ? "smooth" : "auto",
      });
  };
  var findDeepActiveElement = function (
    element: Element,
    fallbackDocument?: Document,
    ..._unusedArgs: unknown[]
  ): Element | null {
    var root = element.getRootNode
      ? element.getRootNode()
      : fallbackDocument; /* el's own (possibly closed) shadow root sees its activeElement */
    // 运行时保证：Document 与 ShadowRoot 都有 activeElement。
    var activeElement = (
      root && "activeElement" in root ? root : fallbackDocument
    )!.activeElement as Element | null;
    while (
      activeElement &&
      activeElement.shadowRoot &&
      activeElement.shadowRoot.activeElement
    )
      activeElement = activeElement.shadowRoot.activeElement;
    return activeElement;
  };
  var isWithinComposedTree = function (
    element: Element,
    ancestor: Element,
    ..._unusedArgs: unknown[]
  ): boolean {
    for (var currentNode: Element | null = element; currentNode; currentNode = composedParent(currentNode))
      if (currentNode === ancestor) return true;
    return false;
  };
  var guardFocusScroll = function (
    prototype?: { focus?: unknown },
    ..._setupArgs: unknown[]
  ): void {
    if (!prototype || typeof prototype.focus !== "function") return;
    // 运行时保证：上面的 typeof 判断已确认 focus 是函数。
    var focus = prototype.focus as (
      this: Element,
      focusOptions?: { preventScroll?: boolean; focusVisible?: boolean },
    ) => void;
    /* reveal only what actually took focus (el, or its delegate inside it), and only if focus moved - as the native does */
    prototype.focus = function value_focus(
      this: Element,
      focusOptions?: { preventScroll?: boolean; focusVisible?: boolean },
      ..._unusedArgs: unknown[]
    ): void {
      var ownerDocument = this.ownerDocument || previewDocument;
      var previousActiveElement = findDeepActiveElement(this, ownerDocument);
      // MineDesign: restorer fix — call the saved native focus, as the original script does (`native.call`); the restored
      // code called the wrapper itself and recursed until the stack overflowed whenever an artboard element was focused.
      focus.call(
        this,
        focusOptions && focusOptions.focusVisible !== undefined
          ? {
              preventScroll: true,
              focusVisible: focusOptions.focusVisible,
            }
          : {
              preventScroll: true,
            },
      );
      if (focusOptions && focusOptions.preventScroll) return;
      try {
        var activeElement = findDeepActiveElement(this, ownerDocument);
        if (activeElement && activeElement !== previousActiveElement && isWithinComposedTree(activeElement, this))
          revealInPreview(activeElement, "center-if-needed", "center-if-needed", false);
      } catch (_error: unknown) {}
    };
  };
  guardFocusScroll(
    window.HTMLElement &&
      window.HTMLElement.prototype,
  );
  guardFocusScroll(
    window.SVGElement && window.SVGElement.prototype,
  );
  guardFocusScroll(
    window.MathMLElement &&
      window.MathMLElement.prototype,
  );
  var Element = window.Element;
  if (Element) {
    Element.prototype.scrollIntoView = function value_scrollIntoView(
      this: Element,
      scrollOptions?: boolean | ScrollIntoViewOptions,
      ..._unusedArgs: unknown[]
    ): void {
      var usesOptionsObject = scrollOptions == null || typeof scrollOptions === "object";
      // 运行时保证：usesOptionsObject 为真时 scrollOptions 是对象或 null。
      var normalizedOptions: ScrollIntoViewOptions = (usesOptionsObject && scrollOptions as ScrollIntoViewOptions) || {};
      var blockAlignment = usesOptionsObject
        ? normalizedOptions.block || "start"
        : scrollOptions
          ? "start"
          : "end";
      try {
        revealInPreview(
          this,
          blockAlignment,
          normalizedOptions.inline || "nearest",
          normalizedOptions.behavior === "smooth",
        );
      } catch (_error: unknown) {}
    };
    Element.prototype.scrollIntoViewIfNeeded =
      function value_scrollIntoViewIfNeeded(
        this: Element,
        centerIfNeeded?: boolean,
        ..._unusedArgs: unknown[]
      ): void {
        var alignment =
          centerIfNeeded === undefined || centerIfNeeded ? "center-if-needed" : "nearest";
        try {
          revealInPreview(this, alignment, alignment, false);
        } catch (_error: unknown) {}
      };
  }
})();
