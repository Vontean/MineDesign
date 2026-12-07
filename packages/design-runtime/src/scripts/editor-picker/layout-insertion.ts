export type InsertionPosition = "before" | "after" | "into";

/** 一次布局插入的位置：目标元素与 before/after/into。 */
export interface LayoutInsertion {
  el: Element;
  position: InsertionPosition;
  slotless?: boolean;
}

export const resolveLayoutInsertion = function (
  this: void,
  targetElement: Element,
  requestedPlacement: InsertionPosition,
  clientX: number,
  clientY: number,
  ..._unusedArgs: unknown[]
): LayoutInsertion {
  const container: Element | null =
    requestedPlacement === "into" ? targetElement : targetElement.parentElement;
  if (!container || container.getAttribute("data-dc-tpl") == null)
    return {
      el: targetElement,
      position: requestedPlacement,
    };
  const inFlowChildren: Element[] = [];
  for (let index = 0; index < container.children.length; index++) {
    const child = container.children[index];
    if (!child.getAttribute || child.getAttribute("data-dc-tpl") == null)
      continue;
    const childPosition = getComputedStyle(child).position;
    if (!(childPosition === "absolute" || childPosition === "fixed")) {
      inFlowChildren.push(child);
    }
  }
  if (inFlowChildren.length === 0)
    return {
      el: targetElement,
      position: requestedPlacement,
      slotless: true,
    };
  const containerStyle = getComputedStyle(container);
  const display = containerStyle.display || "";
  const isFlex = display.indexOf("flex") !== -1;
  const isReversed =
    isFlex && containerStyle.flexDirection.indexOf("-reverse") !== -1;
  if (isReversed) {
    inFlowChildren.reverse();
  }
  const getSourcePlacement = (
    visualPlacement: "before" | "after",
    ..._unusedPlacementArgs: unknown[]
  ): "before" | "after" => (isReversed ? (visualPlacement === "before" ? "after" : "before") : visualPlacement);
  if (display.indexOf("grid") !== -1) {
    let closestChild = inFlowChildren[0];
    let nearestDistanceSquared = 1 / 0;
    for (let index = 0; index < inFlowChildren.length; index++) {
      const childBounds = inFlowChildren[index].getBoundingClientRect();
      const deltaX = clientX - (childBounds.left + childBounds.right) / 2;
      const deltaY = clientY - (childBounds.top + childBounds.bottom) / 2;
      const distanceSquared = deltaX * deltaX + deltaY * deltaY;
      if (distanceSquared < nearestDistanceSquared) {
        nearestDistanceSquared = distanceSquared;
        closestChild = inFlowChildren[index];
      }
    }
    const closestBounds = closestChild.getBoundingClientRect();
    const insertBefore =
      clientY < closestBounds.top || (clientY <= closestBounds.bottom && clientX < (closestBounds.left + closestBounds.right) / 2);
    return {
      el: closestChild,
      position: insertBefore ? "before" : "after",
    };
  }
  const isHorizontal =
    (isFlex && containerStyle.flexDirection.indexOf("row") === 0) ||
    display === "table-row" ||
    container.tagName.toLowerCase() === "tr";
  for (let index = 0; index < inFlowChildren.length; index++) {
    const childBounds = inFlowChildren[index].getBoundingClientRect();
    const midpoint = isHorizontal
      ? (childBounds.left + childBounds.right) / 2
      : (childBounds.top + childBounds.bottom) / 2;
    if ((isHorizontal ? clientX : clientY) < midpoint)
      return {
        el: inFlowChildren[index],
        position: getSourcePlacement("before"),
      };
  }
  return {
    el: inFlowChildren[inFlowChildren.length - 1],
    position: getSourcePlacement("after"),
  };
};
export const fillsReferenceBounds = function (
  this: void,
  candidate?: Element | null,
  referenceElement?: Element,
  ..._unusedArgs: unknown[]
): boolean {
  if (!candidate) return false;
  if (candidate === referenceElement) return true;
  const candidateBounds = candidate.getBoundingClientRect();
  // 保持原实现：referenceElement 缺失时与原来一样抛错。
  const referenceBounds = referenceElement!.getBoundingClientRect();
  return candidateBounds.width >= referenceBounds.width * 0.9 && candidateBounds.height >= referenceBounds.height * 0.9;
};
export const clampPointToNearestBounds = function (
  this: void,
  x: number,
  y: number,
  candidates: Array<Pick<DOMRect, "left" | "top" | "right" | "bottom">>,
  ..._unusedArgs: unknown[]
): { x: number; y: number } | null {
  let closestBounds: Pick<DOMRect, "left" | "top" | "right" | "bottom"> | null = null;
  let nearestDistanceSquared = 1 / 0;
  for (let index = 0; index < candidates.length; index++) {
    const bounds = candidates[index];
    if (bounds.right - bounds.left < 8 || bounds.bottom - bounds.top < 8) continue;
    const deltaX = Math.max(
      bounds.left - x,
      0,
      x - bounds.right,
    );
    const deltaY = Math.max(
      bounds.top - y,
      0,
      y - bounds.bottom,
    );
    const distanceSquared = deltaX * deltaX + deltaY * deltaY;
    if (distanceSquared < nearestDistanceSquared) {
      nearestDistanceSquared = distanceSquared;
      closestBounds = bounds;
    }
  }
  return closestBounds
    ? {
        x: Math.min(Math.max(x, closestBounds.left + 2), closestBounds.right - 2),
        y: Math.min(Math.max(y, closestBounds.top + 2), closestBounds.bottom - 2),
      }
    : null;
};
type EdgeBounds = Pick<DOMRect, "left" | "top" | "right" | "bottom">;

export const remapPointBetweenBounds = function (
  this: void,
  x: number,
  y: number,
  sourceBounds: EdgeBounds,
  targetBounds: EdgeBounds,
  ..._unusedArgs: unknown[]
): { x: number; y: number } | null {
  const sourceWidth = sourceBounds.right - sourceBounds.left;
  const sourceHeight = sourceBounds.bottom - sourceBounds.top;
  const targetWidth = targetBounds.right - targetBounds.left;
  const targetHeight = targetBounds.bottom - targetBounds.top;
  if (sourceWidth < 4 || sourceHeight < 4 || targetWidth < 8 || targetHeight < 8) return null;
  const xFraction = Math.min(
    Math.max((x - sourceBounds.left) / sourceWidth, 0),
    1,
  );
  const yFraction = Math.min(
    Math.max((y - sourceBounds.top) / sourceHeight, 0),
    1,
  );
  return {
    x: Math.min(
      Math.max(targetBounds.left + xFraction * targetWidth, targetBounds.left + 2),
      targetBounds.right - 2,
    ),
    y: Math.min(
      Math.max(targetBounds.top + yFraction * targetHeight, targetBounds.top + 2),
      targetBounds.bottom - 2,
    ),
  };
};

export const isEmptyLayoutWrapper = function (
  this: void,
  element: Element,
  isTextTag: (tag: string) => boolean,
  ..._unusedArgs: unknown[]
): boolean {
  const normalizeTagName = (
    candidate: Element,
    ..._unusedNormalizeArgs: unknown[]
  ): string => {
    const tagName = (candidate.localName || candidate.tagName || "").toLowerCase();
    return tagName.indexOf("sc-raw-") === 0 ? tagName.slice(7) : tagName;
  };
  const isAtomicElement = (
    candidate: Element,
    ..._unusedPredicateArgs: unknown[]
  ): boolean => {
    const tagName = normalizeTagName(candidate);
    return (
      /^(svg|img|video|audio|canvas|picture|iframe|object|embed|input|textarea|select|button|hr|dc-import|x-import)$/.test(
        tagName,
      ) ||
      tagName.indexOf("-") > 0 ||
      candidate.hasAttribute("data-sc-name") ||
      !!(candidate.classList && candidate.classList.contains("sc-host-x"))
    );
  };
  if (
    isAtomicElement(element) ||
    isTextTag(normalizeTagName(element)) ||
    element.querySelector("[data-dc-tpl]")
  )
    return false;
  const descendants = element.querySelectorAll("*");
  for (let index = 0; index < descendants.length; index++)
    if (isAtomicElement(descendants[index])) return false;
  return !(element.textContent || "").trim();
};
export const startsAtViewportEdges = function (
  this: void,
  bounds: Pick<DOMRect, "left" | "top" | "right">,
  viewportWidth: number,
  ..._unusedArgs: unknown[]
): boolean {
  return (
    bounds.left <= 1 &&
    bounds.top <= 1 &&
    bounds.right >= viewportWidth - 1
  );
};
export const canBreakFromFlow = function (
  this: void,
  element: Element,
  style: CSSStyleDeclaration,
  ..._unusedArgs: unknown[]
): boolean {
  return style.position === "absolute" ||
    style.position === "fixed" ||
    /^(LI|TR|TD|TH|THEAD|TBODY|TFOOT)$/i.test(element.tagName)
    ? false
    : !/^table-/.test(style.display) && style.display !== "list-item";
};
export const readInitialWidth = function (
  this: void,
  style: CSSStyleDeclaration,
  ..._unusedArgs: unknown[]
): number {
  const width = parseFloat(style.width);
  return width > 0 ? Math.ceil(width * 100) / 100 : 0;
};
export const readEmptyElementHeight = function (
  this: void,
  element: Element,
  style: CSSStyleDeclaration,
  ..._unusedArgs: unknown[]
): number {
  if (
    (element.textContent || "").trim() !== "" ||
    element.matches("img,svg,video,canvas,iframe,picture") ||
    element.querySelector("img,svg,video,canvas,iframe,picture")
  )
    return 0;
  const height = parseFloat(style.height);
  return height > 0 ? Math.ceil(height * 100) / 100 : 0;
};
export const getDropStyleReset = function (
  this: void,
  style: Pick<CSSStyleDeclaration, "gridRowStart" | "gridRowEnd" | "gridColumnStart" | "gridColumnEnd">,
  containerDisplay: string,
  ..._unusedArgs: unknown[]
): Record<string, string> {
  const resetProperties: Record<string, string> = {
    margin: "0px",
  };
  const gridLines = [
    style.gridRowStart,
    style.gridRowEnd,
    style.gridColumnStart,
    style.gridColumnEnd,
  ];
  if (
    /grid/.test(containerDisplay) ||
    gridLines.some(
      (gridLine: string, ..._unusedPredicateArgs: unknown[]): boolean =>
        !!gridLine && gridLine !== "auto",
    )
  ) {
    resetProperties["grid-area"] = "auto";
  }
  return resetProperties;
};
