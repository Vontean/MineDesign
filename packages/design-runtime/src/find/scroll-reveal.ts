/** Restored application module; prepare first, initialize in original order. */
import type { FindClientContentRect, FindRevealOptions } from "../contracts/find";
import type { Rectangle } from "../contracts/geometry";
import { CanvasPanZoomScrollTop } from "../canvas/pan-zoom";
import { safeRangeClientRect } from "./text-ranges";

const isNontrivialCssTransformValue = (transformValue?: string): boolean =>
  transformValue !== undefined &&
  transformValue !== "" &&
  transformValue !== "none" &&
  transformValue !== "auto";
const scrollRevealPixelTolerance = (element: Element): number =>
  0.625 *
  Math.max(
    1,
    1 / (element.ownerDocument.defaultView?.devicePixelRatio || 1),
  );
const rangeVisibleTolerance = 2;
const intervalsDoNotOverlap = (
  start: number,
  end: number,
  rangeStart: number,
  rangeEnd: number,
): boolean => end <= rangeStart || start >= rangeEnd;
const intervalOverlapLength = (
  start: number,
  end: number,
  rangeStart: number,
  rangeEnd: number,
): number => Math.min(end, rangeEnd) - Math.max(start, rangeStart);
function scrollDeltaToRevealInterval(
  start: number,
  end: number,
  visibleStart: number,
  visibleEnd: number,
  padding = 0,
  edges: { lo?: boolean; hi?: boolean } | FindRevealOptions["onScroll"] = {
    lo: true,
    hi: true,
  },
): number {
  // 原实现把探针的 onScroll 也传到这里，读取它的 lo/hi 得到 undefined。
  if (
    (start >= visibleStart + ((edges as { lo?: boolean }).lo ? padding : 0) &&
      end <= visibleEnd - ((edges as { hi?: boolean }).hi ? padding : 0)) ||
    (start < visibleStart && end > visibleEnd)
  )
    return 0;
  if (
    end <= visibleStart ||
    start >= visibleEnd ||
    (padding > 0 && end - start > visibleEnd - visibleStart - 2 * padding)
  )
    return (start + end) / 2 - (visibleStart + visibleEnd) / 2;
  let [items, endOffset] = [
      visibleStart + padding,
      visibleEnd - padding,
    ],
    value = end - start <= endOffset - items;
  return start < items
    ? value
      ? start - items
      : end - endOffset
    : value
      ? end - endOffset
      : start - items;
}
function rangeCanvasRect(range: Range | StaticRange): Rectangle | null {
  let value = safeRangeClientRect(range);
  if (value === null) return null;
  let state: Rectangle = {
    x: value.left,
    y: value.top,
    w: value.width,
    h: value.height,
  };
  return [state.x, state.y, state.w, state.h].every(Number.isFinite) &&
    state.w >= 0 &&
    state.h >= 0
    ? state
    : null;
}
function createsFixedContainingBlock(style: CSSStyleDeclaration): boolean {
  return (
    isNontrivialCssTransformValue(style.transform) ||
    isNontrivialCssTransformValue(style.translate) ||
    isNontrivialCssTransformValue(style.rotate) ||
    isNontrivialCssTransformValue(style.scale) ||
    isNontrivialCssTransformValue(style.perspective) ||
    isNontrivialCssTransformValue(style.filter) ||
    /layout|paint|strict|content/.test(style.contain)
  );
}
function composedParentNode(node: Node): Element | null {
  // 调用方传入的都是元素节点，元素才有 assignedSlot。
  let assignedSlot = (node as Element).assignedSlot;
  if (assignedSlot) return assignedSlot;
  let parentNode = node.parentNode;
  // 节点 11 是 ShadowRoot 的文档片段，host 指向宿主元素。
  return parentNode !== null && (parentNode as Node).nodeType === 11
    ? ((parentNode as ShadowRoot).host ?? null)
    : (parentNode as Element | null);
}
function elementClientContentRect(element: HTMLElement): FindClientContentRect {
  let bounds = element.getBoundingClientRect(),
    callback = (distance: number, size: number): number =>
      size > 0 && distance > 0 ? distance / size : 1,
    value = callback(bounds.width, element.offsetWidth),
    scale: number = callback(bounds.height, element.offsetHeight);
  return {
    left: bounds.left + element.clientLeft * value,
    top: bounds.top + element.clientTop * scale,
    w: element.clientWidth * value,
    h: element.clientHeight * scale,
    sx: value,
    sy: scale,
  };
}
function describeScrollTransform(transform: string): { spun: boolean; even: boolean } {
  let value =
      /^matrix\(([^)]*)\)/.exec(transform)?.[1]?.split(",").map(Number) ?? [],
    [scaleX = 1, skewX = 0, skewY = 0, scaleY = 1]: number[] = value;
  return {
    spun: value.length >= 4 && (Math.abs(skewX) > 1e-4 || scaleX < 0),
    even:
      Math.abs(scaleX - scaleY) < 1e-4 && Math.abs(skewX + skewY) < 1e-4,
  };
}
function probeScrollableRangePosition(
  element: Element,
  range: Range | StaticRange,
  viewport: boolean,
  tolerance: number,
  onScroll?: { lo?: boolean; hi?: boolean } | FindRevealOptions["onScroll"],
  environment?: FindRevealOptions["onScroll"],
): void {
  let callback = (rect: Rectangle): { x: number; y: number } => ({
      x: rect.x + rect.w / 2,
      y: rect.y + rect.h / 2,
    }),
    value = element.scrollHeight - element.clientHeight,
    scrollTop = element.scrollTop,
    rangeRect = rangeCanvasRect(range);
  if (rangeRect === null || value <= 0) return;
  environment?.(element);
  element.scrollTo({
    top:
      value - scrollTop >= scrollTop
        ? Math.min(value, scrollTop + 40)
        : Math.max(0, scrollTop - 40),
    behavior: "instant",
  });
  let bounds = element.getBoundingClientRect(),
    nextRangeRect = rangeCanvasRect(range),
    scrollDistance = element.scrollTop - scrollTop,
    direction: { x: number; y: number } | null =
      nextRangeRect === null || scrollDistance === 0
        ? null
        : {
            x: (callback(nextRangeRect).x - callback(rangeRect).x) / scrollDistance,
            y: (callback(nextRangeRect).y - callback(rangeRect).y) / scrollDistance,
          },
    directionLength: number =
      direction === null ? 0 : direction.x * direction.x + direction.y * direction.y;
  if (direction === null || directionLength === 0)
    return void element.scrollTo({
      top: scrollTop,
      behavior: "instant",
    });
  let projectRect = (rect: Rectangle, scrollDelta: number): [number, number] => {
      let center: number =
          element.clientHeight / 2 +
          scrollDelta +
          ((bounds.left + bounds.width / 2 - callback(rect).x) * direction.x +
            (bounds.top + bounds.height / 2 - callback(rect).y) * direction.y) /
            directionLength,
        halfExtent: number =
          (rect.w * Math.abs(direction.x) + rect.h * Math.abs(direction.y)) /
          directionLength /
          2;
      return [center - halfExtent, center + halfExtent];
    },
    [startPosition, endPosition]: [number, number] = projectRect(rangeRect, 0),
    startContainer = range.startContainer,
    textRangeRect: Array<Rectangle | null> =
      viewport &&
      startContainer === range.endContainer &&
      startContainer.nodeType === 3 &&
      range.endOffset - range.startOffset > 1
        ? [range.startOffset, range.endOffset - 1].map(
            (offset: number): Rectangle | null => {
              // 文本节点的 ownerDocument 一定存在。
              let textRange =
                startContainer.ownerDocument!.createRange();
              textRange.setStart(startContainer, offset);
              textRange.setEnd(startContainer, offset + 1);
              return rangeCanvasRect(textRange);
            },
          )
        : [],
    [startRect, endRect] = textRangeRect;
  if (startRect != null && endRect != null && startRect.h > 0 && endRect.h > 0) {
    let [items, viewportRange] = [
      projectRect(startRect, scrollDistance),
      projectRect(endRect, scrollDistance),
    ];
    [startPosition, endPosition] = [
      Math.max(startPosition, Math.min(items[0], viewportRange[0])),
      Math.min(endPosition, Math.max(items[1], viewportRange[1])),
    ];
  }
  let desiredScroll: number =
    endPosition - startPosition > element.clientHeight
      ? (startPosition + endPosition) / 2 - element.clientHeight / 2
      : scrollDeltaToRevealInterval(
          startPosition,
          endPosition,
          0,
          element.clientHeight,
          tolerance,
          onScroll,
        );
  element.scrollTo({
    top:
      Math.abs(desiredScroll) < scrollRevealPixelTolerance(element)
        ? scrollTop
        : Math.max(0, Math.min(value, scrollTop + desiredScroll)),
    behavior: "instant",
  });
}
function revealTextRange(range: Range | StaticRange, revealOptions: FindRevealOptions): void {
  let startContainer = range.startContainer,
    value: Node | null =
      startContainer.nodeType === 1
        ? startContainer
        : startContainer.parentElement,
    document = value?.ownerDocument,
    window = document?.defaultView;
  if (!value || !document || !window) return;
  let scrollContainer: Element = document.scrollingElement ?? document.documentElement,
    transform =
      revealOptions.within !== undefined
        ? describeScrollTransform(
            window.getComputedStyle(revealOptions.within).transform,
          )
        : {
            spun: false,
            even: false,
          },
    flag = false,
    crossedViewport = false;
  for (
    // 上面已确认 value 非空，且它来自元素节点或元素的父元素。
    let ancestor: (Element | null) = value as Element;
    ancestor !== null && ancestor !== scrollContainer && ancestor.nodeType === 1;
    ancestor = ancestor === revealOptions.within ? null : composedParentNode(ancestor)
  ) {
    // 祖先节点是元素，带 offsetWidth/offsetHeight 与滚动尺寸。
    let element: HTMLElement = ancestor as HTMLElement,
      style = window.getComputedStyle(element);
    if (
      ((crossedViewport || (flag && style.position === "static")) &&
        !createsFixedContainingBlock(style)) ||
      ((flag = style.position === "absolute"),
      (crossedViewport = style.position === "fixed"),
      style.display === "inline" || style.display === "contents")
    )
      continue;
    let elementRect: Rectangle | null =
      (element === revealOptions.card ||
        /auto|scroll/.test(
          style.overflow + " " + style.overflowX + " " + style.overflowY,
        )) &&
      (element.scrollHeight > element.clientHeight ||
        element.scrollWidth > element.clientWidth)
        ? rangeCanvasRect(range)
        : null;
    if (elementRect === null) continue;
    let scrollAmount =
        revealOptions.fade !== undefined && revealOptions.fade > 0 ? revealOptions.fade : 0,
      panZoomScroll: { above: boolean; below: boolean } = CanvasPanZoomScrollTop(element);
    if (transform.spun) {
      probeScrollableRangePosition(
        element,
        range,
        transform.even,
        scrollAmount,
        {
          lo: panZoomScroll.above,
          hi: panZoomScroll.below,
        },
        revealOptions.onScroll,
      );
      continue;
    }
    let contentRect = elementClientContentRect(element),
      scrollTopDelta: number =
        scrollDeltaToRevealInterval(
          elementRect.y,
          elementRect.y + elementRect.h,
          contentRect.top,
          contentRect.top + contentRect.h,
          scrollAmount * contentRect.sy,
          {
            lo: panZoomScroll.above,
            hi: panZoomScroll.below,
          },
        ) / contentRect.sy,
      scrollLeftDelta: number =
        scrollDeltaToRevealInterval(
          elementRect.x,
          elementRect.x + elementRect.w,
          contentRect.left,
          contentRect.left + contentRect.w,
        ) / contentRect.sx;
    (scrollAmount > 0
      ? Math.max(Math.abs(scrollLeftDelta), Math.abs(scrollTopDelta)) >=
        scrollRevealPixelTolerance(element)
      : scrollLeftDelta !== 0 || scrollTopDelta !== 0) &&
      (revealOptions.onScroll?.(element),
      element.scrollTo({
        left: element.scrollLeft + scrollLeftDelta,
        top: element.scrollTop + scrollTopDelta,
        behavior: "instant",
      }));
  }
  if (!revealOptions.viewport || crossedViewport) return;
  let rangeRect = rangeCanvasRect(range);
  if (rangeRect === null) return;
  let verticalDelta: number = scrollDeltaToRevealInterval(
      rangeRect.y,
      rangeRect.y + rangeRect.h,
      0,
      scrollContainer.clientHeight || window.innerHeight,
    ),
    horizontalDelta: number = scrollDeltaToRevealInterval(
      rangeRect.x,
      rangeRect.x + rangeRect.w,
      0,
      scrollContainer.clientWidth || window.innerWidth,
    );
  (horizontalDelta === 0 && verticalDelta === 0) ||
    (revealOptions.onScroll?.(window),
    window.scrollBy({
      left: horizontalDelta,
      top: verticalDelta,
      behavior: "instant",
    }));
}
function classifyTextRangeVisibility(
  range: Range | StaticRange,
  visibilityOptions: { within?: Element } = {},
): "never" | "shown" | "scroll" {
  let value = rangeCanvasRect(range),
    startContainer = range.startContainer,
    // nodeType 判断为元素时，startContainer 就是元素。
    document: Element | null = startContainer.nodeType === 1
        ? (startContainer as Element)
        : startContainer.parentElement,
    window = document?.ownerDocument.defaultView;
  if (value === null || !document || !window || value.w <= 0 || value.h <= 0)
    return "never";
  let scrollingElement: Element =
      document.ownerDocument.scrollingElement ??
      document.ownerDocument.documentElement,
    state = {
      x: window.scrollX,
      y: window.scrollY,
    };
  for (
    let ancestor: (Element | null) = document;
    ancestor !== null && ancestor !== scrollingElement && ancestor.nodeType === 1;
    ancestor = composedParentNode(ancestor)
  ) {
    state.x += ancestor.scrollLeft;
    state.y += ancestor.scrollTop;
  }
  if (
    visibilityOptions.within === undefined &&
    (value.x + value.w + state.x <= 0 || value.y + value.h + state.y <= 0)
  )
    return "never";
  let text: "never" | "shown" | "scroll" = "shown",
    flag = false,
    crossedViewport = false;
  for (
    let ancestor: (Element | null) = document;
    ancestor !== null && ancestor !== scrollingElement && ancestor.nodeType === 1;
    ancestor = ancestor === visibilityOptions.within ? null : composedParentNode(ancestor)
  ) {
    // 祖先节点是元素，带 offsetWidth/offsetHeight 与滚动尺寸。
    let element: HTMLElement = ancestor as HTMLElement,
      style = window.getComputedStyle(element);
    if (
      ((crossedViewport || (flag && style.position === "static")) &&
        !createsFixedContainingBlock(style)) ||
      ((flag = style.position === "absolute"),
      (crossedViewport = style.position === "fixed"),
      style.display === "inline" || style.display === "contents")
    )
      continue;
    let contentRect = elementClientContentRect(element);
    for (let [overflowMode, visibleBefore, visibleAfter, clippedBefore, clippedAfter] of [
      [
        style.overflowX || style.overflow,
        intervalOverlapLength(
          value.x,
          value.x + value.w,
          contentRect.left,
          contentRect.left + contentRect.w,
        ),
        value.w,
        element.clientWidth,
        element.scrollWidth > element.clientWidth,
      ],
      [
        style.overflowY || style.overflow,
        intervalOverlapLength(
          value.y,
          value.y + value.h,
          contentRect.top,
          contentRect.top + contentRect.h,
        ),
        value.h,
        element.clientHeight,
        element.scrollHeight > element.clientHeight,
      ],
    // 每行依次是 overflow 值、可见与裁剪前的长度、容器长度与是否可滚动。
    ] as Array<[string, number, number, number, boolean]>)
      if (
        !(
          visibleBefore >= Math.min(rangeVisibleTolerance, visibleAfter) ||
          overflowMode === "visible" ||
          overflowMode === ""
        )
      )
        return !/auto|scroll/.test(overflowMode) ||
          !clippedAfter ||
          clippedBefore < rangeVisibleTolerance
          ? "never"
          : "scroll";
  }
  visibilityOptions.within !== undefined ||
    crossedViewport ||
    ((intervalsDoNotOverlap(
      value.x,
      value.x + value.w,
      0,
      scrollingElement.clientWidth || window.innerWidth,
    ) ||
      intervalsDoNotOverlap(
        value.y,
        value.y + value.h,
        0,
        scrollingElement.clientHeight || window.innerHeight,
      )) &&
      (text = "scroll"));
  return text;
}
export {
  classifyTextRangeVisibility,
  composedParentNode,
  createsFixedContainingBlock,
  describeScrollTransform,
  elementClientContentRect,
  intervalOverlapLength,
  intervalsDoNotOverlap,
  isNontrivialCssTransformValue,
  probeScrollableRangePosition,
  rangeCanvasRect,
  rangeVisibleTolerance,
  revealTextRange,
  scrollDeltaToRevealInterval,
  scrollRevealPixelTolerance,
};
