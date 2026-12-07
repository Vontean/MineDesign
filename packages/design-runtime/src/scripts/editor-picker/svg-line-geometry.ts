import type { Point } from "../../contracts/geometry";

/** 可编辑线条的端点坐标，坐标系与 SVG viewBox 一致。 */
export interface LineEndpoints {
  sx: number;
  sy: number;
  ex: number;
  ey: number;
}
/** 识别出的单条 SVG 线：shaft 是承载端点的子元素。 */
export interface SvgLineGeometry extends LineEndpoints {
  shaft: SVGElement;
  tag: string;
  legacy: boolean;
}
/** 线端标记在 viewBox 里的位置，用于把线框扩到标记范围。 */
interface LineMarkerGeometry {
  back: number;
  startBack: number;
  px: number;
  py: number;
  tx: number;
  ty: number;
  vbW: number;
  vbH: number;
}
/** 缩放线条需要的起始状态。 */
interface LineResizeState {
  scl: number;
  startLeft: number;
  startTop: number;
  startRect: { left: number; top: number };
  back?: number;
  startBack?: number;
}
/** 写回 SVG 的线条几何（与 svg-line-preview 的 LinePreviewGeometry 同形）。 */
interface LineEndpointGeometry extends LineEndpoints {
  left: number;
  top: number;
  w: number;
  h: number;
  d: string;
}
/** 被标记撑大后的视口矩形。 */
interface ExpandedLineBounds {
  left: number;
  top: number;
  right: number;
  bottom: number;
  width: number;
  height: number;
}

export const readSvgLineGeometry = function (
  this: unknown,
  svg: SVGSVGElement,
  ..._unusedArgs: unknown[]
): SvgLineGeometry | null {
  const ignoredTags: Record<string, number> = {
    defs: 1,
    title: 1,
    desc: 1,
    metadata: 1,
    style: 1,
    script: 1,
  };
  let lineElement: SVGElement | null = null;
  for (let index = 0; index < svg.children.length; index++) {
    // 运行时保证：svg 的 children 只会是 SVG 元素。
    const child = svg.children[index] as SVGElement;
    if (ignoredTags[(child.tagName || "").toLowerCase()] !== 1) {
      if (lineElement) return null;
      lineElement = child;
    }
  }
  if (
    !lineElement ||
    lineElement.hasAttribute("transform") ||
    /transform\s*:/.test(lineElement.getAttribute("style") || "")
  )
    return null;
  const tagName = (lineElement.tagName || "").toLowerCase();
  const parseCoordinate = (
    attribute: string | null,
    ..._unusedParseArgs: unknown[]
  ): number | null => {
    if (attribute == null) return 0;
    const coordinateText = attribute.trim();
    return /^[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?(?:px)?$/.test(coordinateText)
      ? parseFloat(coordinateText)
      : null;
  };
  const createGeometry = (
    startX: number,
    startY: number,
    endX: number,
    endY: number,
    isLegacyArrow: boolean,
    ..._unusedGeometryArgs: unknown[]
  ): SvgLineGeometry => ({
    // 保持原实现：上面的守卫已排除 null，闭包内按同一引用返回。
    shaft: lineElement!,
    tag: tagName,
    sx: startX,
    sy: startY,
    ex: endX,
    ey: endY,
    legacy: isLegacyArrow,
  });
  if (tagName === "line") {
    const lineStartX = parseCoordinate(lineElement.getAttribute("x1"));
    const lineStartY = parseCoordinate(lineElement.getAttribute("y1"));
    const lineEndX = parseCoordinate(lineElement.getAttribute("x2"));
    const lineEndY = parseCoordinate(lineElement.getAttribute("y2"));
    return lineStartX == null || lineStartY == null || lineEndX == null || lineEndY == null
      ? null
      : createGeometry(lineStartX, lineStartY, lineEndX, lineEndY, false);
  }
  if (tagName === "polyline") {
    const coordinates = (lineElement.getAttribute("points") || "")
      .trim()
      .split(/[\s,]+/)
      .filter(
        (token: string, ..._unusedFilterArgs: unknown[]): boolean =>
          token !== "",
      )
      .map(parseCoordinate);
    return coordinates.length !== 4 ||
      coordinates.some(
        (coordinate: number | null, ..._unusedPredicateArgs: unknown[]): boolean =>
          coordinate == null,
      )
      ? null
      : createGeometry(
          // 运行时保证：上面 some 已排除 null，四个坐标都是数字。
          coordinates[0] as number,
          coordinates[1] as number,
          coordinates[2] as number,
          coordinates[3] as number,
          false,
        );
  }
  if (tagName !== "path") return null;
  const pathData = lineElement.getAttribute("d") || "";
  const pathTokens: string[] =
    pathData.match(/[a-zA-Z]|[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?/g) || [];
  if (pathTokens.join("").length !== pathData.replace(/[\s,]/g, "").length) return null;
  const isCoordinateToken = (
    token: string | null | undefined,
    ..._unusedPredicateArgs: unknown[]
  ): boolean => token != null && /^[-+.\d]/.test(token);
  if (
    pathTokens.length === 15 &&
    pathTokens[0] === "M" &&
    pathTokens[3] === "L" &&
    pathTokens[6] === "M" &&
    pathTokens[9] === "L" &&
    pathTokens[12] === "L" &&
    [1, 2, 4, 5, 7, 8, 10, 11, 13, 14].every(
      (tokenIndex: number, ..._unusedPredicateArgs: unknown[]): boolean =>
        isCoordinateToken(pathTokens[tokenIndex]),
    )
  )
    return (svg.getAttribute("preserveAspectRatio") ||
      svg.getAttribute("sc-camel-preserve-aspect-ratio")) === "none" &&
      /(^|;)\s*fill:\s*none/.test(svg.getAttribute("style") || "")
      ? createGeometry(+pathTokens[1], +pathTokens[2], +pathTokens[4], +pathTokens[5], true)
      : null;
  if (
    pathTokens.length < 5 ||
    (pathTokens[0] !== "M" && pathTokens[0] !== "m") ||
    !isCoordinateToken(pathTokens[1]) ||
    !isCoordinateToken(pathTokens[2])
  )
    return null;
  const pathStartX: number = +pathTokens[1];
  const pathStartY: number = +pathTokens[2];
  const pathCommand: string = pathTokens[3];
  const isRelative = pathCommand === pathCommand.toLowerCase();
  let pathEndX: number;
  let pathEndY: number;
  let expectedTokens: number;
  if (isCoordinateToken(pathCommand)) {
    if (!isCoordinateToken(pathTokens[4])) return null;
    pathEndX = +pathCommand;
    pathEndY = +pathTokens[4];
    expectedTokens = 5;
    if (pathTokens[0] === "m") {
      pathEndX += pathStartX;
      pathEndY += pathStartY;
    }
  } else if (pathCommand === "L" || pathCommand === "l") {
    if (!isCoordinateToken(pathTokens[4]) || !isCoordinateToken(pathTokens[5])) return null;
    pathEndX = +pathTokens[4];
    pathEndY = +pathTokens[5];
    expectedTokens = 6;
    if (isRelative) {
      pathEndX += pathStartX;
      pathEndY += pathStartY;
    }
  } else if (pathCommand === "H" || pathCommand === "h") {
    if (!isCoordinateToken(pathTokens[4])) return null;
    pathEndX = +pathTokens[4] + (isRelative ? pathStartX : 0);
    pathEndY = pathStartY;
    expectedTokens = 5;
  } else if (pathCommand === "V" || pathCommand === "v") {
    if (!isCoordinateToken(pathTokens[4])) return null;
    pathEndX = pathStartX;
    pathEndY = +pathTokens[4] + (isRelative ? pathStartY : 0);
    expectedTokens = 5;
  } else return null;
  return pathTokens.length === expectedTokens ? createGeometry(pathStartX, pathStartY, pathEndX, pathEndY, false) : null;
};
export const measureSvgMarkerOverhang = function (
  this: unknown,
  svg: SVGSVGElement,
  lineElement: SVGElement,
  endpoint: "start" | "end" = "end",
  ..._unusedArgs: unknown[]
): number {
  const markerReference = /^\s*url\(\s*["']?#([^"')\s]+)["']?\s*\)\s*$/.exec(
    lineElement.getAttribute("marker-" + endpoint) || "",
  );
  if (!markerReference) return 0;
  const markers = svg.getElementsByTagName("marker");
  let marker: SVGMarkerElement | null = null;
  for (let index = 0; index < markers.length; index++)
    if (markers[index].getAttribute("id") === markerReference[1]) {
      marker = markers[index];
      break;
    }
  if (!marker) return 0;
  const readMarkerAttribute = (
    attribute: string,
    ..._unusedAttributeArgs: unknown[]
  ): string | null =>
    // 运行时保证：上面 !marker 已提前返回，闭包内 marker 仍是找到的元素。
    marker!.getAttribute(attribute) ??
    marker!.getAttribute(
      "sc-camel-" +
        attribute.replace(
          /[A-Z]/g,
          (capital: string, ..._unusedReplaceArgs: unknown[]): string =>
            "-" + capital.toLowerCase(),
        ),
    );
  const orientation = marker.getAttribute("orient") || "";
  if (
    readMarkerAttribute("viewBox") != null ||
    (readMarkerAttribute("markerUnits") ?? "strokeWidth") !== "strokeWidth" ||
    !(endpoint === "start"
      ? orientation === "auto-start-reverse"
      : /^auto/.test(orientation))
  )
    return 0;
  const markerPath: SVGPathElement | undefined = marker.getElementsByTagName("path")[0];
  const pathData = (markerPath && markerPath.getAttribute("d")) || "";
  if (
    !markerPath ||
    markerPath.hasAttribute("transform") ||
    !/^[MLZz\d\s,.+-]+$/.test(pathData)
  )
    return 0;
  const coordinates = pathData.match(/[-+]?(?:\d+\.?\d*|\.\d+)/g) || [];
  let rightmost = -1 / 0;
  for (let index = 0; index + 1 < coordinates.length; index += 2)
    rightmost = Math.max(rightmost, parseFloat(coordinates[index]));
  if (
    marker.getAttribute("overflow") !== "visible" &&
    !/(^|;)\s*overflow\s*:\s*visible/.test(marker.getAttribute("style") || "")
  ) {
    rightmost = Math.min(rightmost, parseFloat(readMarkerAttribute("markerWidth") || "3") || 0);
  }
  const overhang = rightmost - parseFloat(readMarkerAttribute("refX") || "0");
  return overhang > 0 && overhang < 64 ? overhang : 0;
};
export const shortenLineEndpoint = function (
  this: unknown,
  startX: number,
  startY: number,
  endX: number,
  endY: number,
  inset: number,
  ..._unusedArgs: unknown[]
): Point {
  const length = Math.hypot(endX - startX, endY - startY);
  if (!(length > 0) || !(inset > 0))
    return {
      x: endX,
      y: endY,
    };
  const remainingFraction = Math.max(length - inset, Math.min(length, 0.5)) / length;
  const roundCoordinate = (
    coordinate: number,
    ..._unusedRoundArgs: unknown[]
  ): number => Math.round(coordinate * 100) / 100;
  return {
    x: roundCoordinate(startX + (endX - startX) * remainingFraction),
    y: roundCoordinate(startY + (endY - startY) * remainingFraction),
  };
};
export const extendLineEndpoint = function (
  this: unknown,
  geometry: LineEndpoints,
  extension: number,
  ..._unusedArgs: unknown[]
): Point {
  const length = Math.hypot(
    geometry.ex - geometry.sx,
    geometry.ey - geometry.sy,
  );
  return length > 0 && extension > 0
    ? {
        x: geometry.ex + ((geometry.ex - geometry.sx) * extension) / length,
        y: geometry.ey + ((geometry.ey - geometry.sy) * extension) / length,
      }
    : {
        x: geometry.ex,
        y: geometry.ey,
      };
};
export const resolveSelectedSvgElement = function (
  this: unknown,
  element: Element,
  groupMembers: readonly { el: Element; sep?: unknown }[] | null | undefined,
  getOuterSvgElement: (element: Element) => Element,
  getEditableGeometry: (element: Element) => unknown,
  ..._unusedArgs: unknown[]
): Element {
  const svg = getOuterSvgElement(element);
  if (svg === element) return element;
  for (let index = 0; groupMembers && index < groupMembers.length; index++)
    if (groupMembers[index].el === svg) return groupMembers[index].sep ? svg : element;
  return getEditableGeometry(svg) ? svg : element;
};
export const expandBoundsForLineMarkers = function (
  this: unknown,
  geometry: LineMarkerGeometry | null,
  svgBounds: Pick<DOMRectReadOnly, "left" | "top" | "width" | "height">,
  elementBounds: Pick<DOMRectReadOnly, "left" | "top" | "right" | "bottom">,
  ..._unusedArgs: unknown[]
): ExpandedLineBounds | null {
  if (!geometry || !(geometry.back > 0 || geometry.startBack > 0))
    return null;
  const markerX =
    svgBounds.left + (geometry.px / geometry.vbW) * svgBounds.width;
  const markerY =
    svgBounds.top + (geometry.py / geometry.vbH) * svgBounds.height;
  const endpointX =
    svgBounds.left + (geometry.tx / geometry.vbW) * svgBounds.width;
  const endpointY =
    svgBounds.top + (geometry.ty / geometry.vbH) * svgBounds.height;
  const hasSameX = geometry.px === geometry.tx;
  const hasSameY = geometry.py === geometry.ty;
  const left = hasSameX ? elementBounds.left : Math.min(markerX, endpointX, elementBounds.left);
  const right = hasSameX
    ? elementBounds.right
    : Math.max(markerX, endpointX, elementBounds.right);
  const top = hasSameY ? elementBounds.top : Math.min(markerY, endpointY, elementBounds.top);
  const bottom = hasSameY
    ? elementBounds.bottom
    : Math.max(markerY, endpointY, elementBounds.bottom);
  return {
    left: left,
    top: top,
    right: right,
    bottom: bottom,
    width: right - left,
    height: bottom - top,
  };
};
export const resizeLineFromEndpoints = function (
  this: unknown,
  resizeState: LineResizeState,
  startPoint: Point,
  endPoint: Point,
  ..._unusedArgs: unknown[]
): LineEndpointGeometry {
  const viewportLeft = Math.min(startPoint.x, endPoint.x);
  const viewportTop = Math.min(startPoint.y, endPoint.y);
  const unpaddedWidth = Math.abs(endPoint.x - startPoint.x) / resizeState.scl;
  const unpaddedHeight = Math.abs(endPoint.y - startPoint.y) / resizeState.scl;
  const width = Math.max(Math.round(unpaddedWidth), 8);
  const height = Math.max(Math.round(unpaddedHeight), 8);
  const paddingX = (width - unpaddedWidth) / 2;
  const paddingY = (height - unpaddedHeight) / 2;
  const roundCoordinate = (
    coordinate: number,
    ..._unusedRoundArgs: unknown[]
  ): number => Math.round(coordinate * 100) / 100;
  let startX = roundCoordinate(paddingX + (startPoint.x - viewportLeft) / resizeState.scl);
  let startY = roundCoordinate(paddingY + (startPoint.y - viewportTop) / resizeState.scl);
  let endX = roundCoordinate(paddingX + (endPoint.x - viewportLeft) / resizeState.scl);
  let endY = roundCoordinate(paddingY + (endPoint.y - viewportTop) / resizeState.scl);
  const endMarkerInset =
    resizeState.back && resizeState.back > 0 ? resizeState.back : 0;
  const startMarkerInset =
    resizeState.startBack && resizeState.startBack > 0 ? resizeState.startBack : 0;
  const lineLength = Math.hypot(endX - startX, endY - startY);
  if (endMarkerInset + startMarkerInset > 0 && lineLength > 0) {
    const minimumLength = Math.min(lineLength, 0.5);
    const allowsFullInsets = lineLength - startMarkerInset - endMarkerInset >= minimumLength;
    const coordinatePrecision = startMarkerInset > 0 && endMarkerInset > 0 ? 1e4 : 100;
    const roundEndpoint = (
      coordinate: number,
      ..._unusedRoundArgs: unknown[]
    ): number => Math.round(coordinate * coordinatePrecision) / coordinatePrecision;
    const startDistance = allowsFullInsets
      ? startMarkerInset
      : ((lineLength - minimumLength) * startMarkerInset) / (startMarkerInset + endMarkerInset);
    const endDistance = allowsFullInsets ? lineLength - endMarkerInset : startDistance + minimumLength;
    const originalStartX = startX;
    const originalStartY = startY;
    const directionX = (endX - startX) / lineLength;
    const directionY = (endY - startY) / lineLength;
    if (startMarkerInset > 0) {
      startX = roundEndpoint(originalStartX + directionX * startDistance);
      startY = roundEndpoint(originalStartY + directionY * startDistance);
    }
    endX = roundEndpoint(originalStartX + directionX * endDistance);
    endY = roundEndpoint(originalStartY + directionY * endDistance);
  }
  return {
    left: Math.round(
      resizeState.startLeft +
        (viewportLeft - resizeState.startRect.left) / resizeState.scl -
        paddingX,
    ),
    top: Math.round(
      resizeState.startTop +
        (viewportTop - resizeState.startRect.top) / resizeState.scl -
        paddingY,
    ),
    w: width,
    h: height,
    sx: startX,
    sy: startY,
    ex: endX,
    ey: endY,
    d: "M " + startX + " " + startY + " L " + endX + " " + endY,
  };
};
export const readSvgLineAttributes = function (
  this: unknown,
  element: Element,
  ..._unusedArgs: unknown[]
): Record<string, string | null> {
  const attributes: Record<string, string | null> = {};
  for (const attribute of (element.tagName || "").toLowerCase() === "line"
    ? ["x1", "y1", "x2", "y2"]
    : ["d", "points"])
    attributes[attribute] = element.getAttribute(attribute);
  return attributes;
};
export const writeSvgLineEndpoints = function (
  this: unknown,
  element: Element,
  startX: number,
  startY: number,
  endX: number,
  endY: number,
  ..._unusedArgs: unknown[]
): void {
  const tagName = (element.tagName || "").toLowerCase();
  if (tagName === "line") {
    element.setAttribute("x1", String(startX));
    element.setAttribute("y1", String(startY));
    element.setAttribute("x2", String(endX));
    element.setAttribute("y2", String(endY));
  } else {
    if (tagName === "polyline") {
      element.setAttribute(
        "points",
        startX + "," + startY + " " + endX + "," + endY,
      );
    } else {
      element.setAttribute(
        "d",
        "M " + startX + " " + startY + " L " + endX + " " + endY,
      );
    }
  }
};
export const hasOnlyMatchingSvgContent = function (
  this: unknown,
  svg: Element,
  matchesElement: (element: Element) => boolean,
  ..._unusedArgs: unknown[]
): boolean {
  const ignoredTags: Record<string, number> = {
    defs: 1,
    marker: 1,
    metadata: 1,
    title: 1,
    desc: 1,
    style: 1,
  };
  const matchesChildren = (
    parent: Element,
    ..._unusedRecursiveArgs: unknown[]
  ): boolean => {
    for (let index = 0; index < parent.children.length; index++) {
      const child = parent.children[index];
      const tagName = (child.tagName || "").toLowerCase();
      if (
        !(ignoredTags[tagName] === 1 || matchesElement(child)) &&
        !(tagName === "g" && matchesChildren(child))
      )
        return false;
    }
    return true;
  };
  return matchesChildren(svg);
};
export const resolveSingleContentSvg = function (
  this: unknown,
  element: Element,
  svg: Element,
  hasOnlyMatchingContent: (
    svg: Element,
    matchesElement: (child: Element) => boolean,
  ) => boolean,
  ..._unusedArgs: unknown[]
): Element {
  return svg &&
    svg !== element &&
    svg.contains(element) &&
    hasOnlyMatchingContent(
      svg,
      (child: Element, ..._unusedPredicateArgs: unknown[]): boolean =>
        child === element,
    )
    ? svg
    : element;
};
