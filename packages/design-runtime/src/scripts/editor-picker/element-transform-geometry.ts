import type { Point, Rectangle, Size, SizeLimits } from "../../contracts/geometry";
import type {
  DecomposedPose,
  ParsedTransform,
  PositioningAxis,
  TransformMatrix,
} from "../../contracts/element-transform";

/** computedBoxDimensions 读取的像素样式字段。 */
type PixelStyleProperty =
  | "width" | "height"
  | "paddingLeft" | "paddingRight" | "paddingTop" | "paddingBottom"
  | "borderLeftWidth" | "borderRightWidth" | "borderTopWidth" | "borderBottomWidth";



export function composedParent(
  element: Element,
  ..._unusedArgs: unknown[]
): Element | null {
  return (
    element.assignedSlot ||
    element.parentElement ||
    // 运行时保证：parentNode 为 ShadowRoot 时宿主才是合法父元素。
    (element.parentNode && (element.parentNode as ShadowRoot).host) ||
    null
  );
}
const angleUnitToDegrees: Record<string, number> = {
  "": 1,
  deg: 1,
  rad: 180 / Math.PI,
  turn: 360,
  grad: 0.9,
};
const transformFunctionOrder: Record<string, number> = {
  translate: 0,
  translatex: 0,
  translatey: 0,
  rotate: 1,
  scale: 2,
  scalex: 2,
  scaley: 2,
};
const transformFunctionFields: Record<string, string[]> = {
  translate: ["x", "y"],
  translatex: ["x"],
  translatey: ["y"],
  rotate: ["r"],
  scale: ["sx", "sy"],
  scalex: ["sx"],
  scaley: ["sy"],
};
export function parseTransformFunctions(
  transform?: string,
  ..._unusedArgs: unknown[]
): ParsedTransform | null {
  transform = String(transform || "").trim();
  var parsedTransform: ParsedTransform = {
    x: "0px",
    y: "0px",
    deg: 0,
    sx: 1,
    sy: 1,
  };
  if (!transform || transform === "none") return parsedTransform;
  if (/\{\{|var\(/.test(transform)) return null;
  var functionPattern = /([a-zA-Z]+)\(([^)]*)\)/g;
  var argumentPattern = /^(-?\d*\.?\d+)([a-z%]*)$/i;
  if (transform.replace(functionPattern, "").trim() !== "") return null;
  for (
    var functionMatch: RegExpExecArray | null, seenFields: Record<string, number> = {}, previousOrder = 0;
    (functionMatch = functionPattern.exec(transform));

  ) {
    var functionName = functionMatch[1].toLowerCase();
    var argumentsList = functionMatch[2].split(",");
    if (
      !Object.prototype.hasOwnProperty.call(transformFunctionOrder, functionName) ||
      transformFunctionOrder[functionName] < previousOrder
    )
      return null;
    for (
      var fields = transformFunctionFields[functionName], fieldIndex = 0;
      fieldIndex < fields.length;
      fieldIndex++
    ) {
      if (seenFields[fields[fieldIndex]]) return null;
      seenFields[fields[fieldIndex]] = 1;
    }
    if (argumentsList.length > fields.length) return null;
    previousOrder = transformFunctionOrder[functionName];
    var firstArgument = argumentPattern.exec(argumentsList[0].trim());
    var secondArgument = argumentsList.length > 1 ? argumentPattern.exec(argumentsList[1].trim()) : null;
    if (!firstArgument) return null;
    var hasMissingUnit = function (
      argument?: RegExpExecArray | null,
      ..._unusedNestedArgs: unknown[]
    ): boolean {
      return !!argument && !argument[2] && parseFloat(argument[1]) !== 0;
    };
    if (transformFunctionOrder[functionName] < 2 && (hasMissingUnit(firstArgument) || hasMissingUnit(secondArgument))) return null;
    var firstLength = firstArgument[1] + (firstArgument[2] || "px");
    var secondLength = secondArgument ? secondArgument[1] + (secondArgument[2] || "px") : null;
    if (functionName === "translate") {
      if (argumentsList.length > 1 && !secondArgument) return null;
      parsedTransform.x = firstLength;
      if (secondLength) {
        parsedTransform.y = secondLength;
      }
    } else if (functionName === "translatex") parsedTransform.x = firstLength;
    else if (functionName === "translatey") parsedTransform.y = firstLength;
    else if (functionName === "rotate") {
      var angleUnit = (firstArgument[2] || "").toLowerCase();
      if (!Object.prototype.hasOwnProperty.call(angleUnitToDegrees, angleUnit))
        return null;
      var degreesPerUnit = angleUnitToDegrees[angleUnit];
      parsedTransform.deg = parseFloat(firstArgument[1]) * degreesPerUnit;
    } else if (functionName === "scale") {
      if ((argumentsList.length > 1 && !secondArgument) || firstArgument[2] || (secondArgument && secondArgument[2]))
        return null;
      parsedTransform.sx = parseFloat(firstArgument[1]);
      parsedTransform.sy = secondArgument ? parseFloat(secondArgument[1]) : parsedTransform.sx;
    } else if (functionName === "scalex" || functionName === "scaley") {
      if (firstArgument[2]) return null;
      if (functionName === "scalex") {
        parsedTransform.sx = parseFloat(firstArgument[1]);
      } else {
        parsedTransform.sy = parseFloat(firstArgument[1]);
      }
    } else return null;
  }
  return parsedTransform;
}
export function serializeRotatedTransform(
  transform: ParsedTransform,
  degrees: number,
  ..._unusedArgs: unknown[]
): string {
  var functions: string[] = [];
  if (parseFloat(transform.x) !== 0 || parseFloat(transform.y) !== 0) {
    functions.push("translate(" + transform.x + ", " + transform.y + ")");
  }
  functions.push("rotate(" + degrees + "deg)");
  if (transform.sx !== 1 || transform.sy !== 1) {
    functions.push(
      transform.sx === transform.sy
        ? "scale(" + transform.sx + ")"
        : "scale(" + transform.sx + ", " + transform.sy + ")",
    );
  }
  return functions.join(" ");
}
export const decomposeAxisTransform = function (
  matrix?: TransformMatrix | null,
  ..._unusedArgs: unknown[]
): DecomposedPose | null {
  if (!matrix) return null;
  var scaleX = Math.sqrt(
    matrix.a * matrix.a + matrix.b * matrix.b,
  );
  var scaleY = Math.sqrt(
    matrix.c * matrix.c + matrix.d * matrix.d,
  );
  var determinant = matrix.a * matrix.d - matrix.b * matrix.c;
  if (
    !(scaleX > 0) ||
    !(scaleY > 0) ||
    !(
      Math.abs(matrix.a * matrix.c + matrix.b * matrix.d) <=
      0.001 * scaleX * scaleY
    )
  )
    return null;
  var rotation = Math.atan2(matrix.b, matrix.a);
  var mirrored = determinant < 0;
  if (mirrored) {
    var alternateRotation = Math.atan2(-matrix.b, -matrix.a);
    if (Math.abs(alternateRotation) <= Math.abs(rotation)) {
      rotation = alternateRotation;
      scaleX = -scaleX;
    } else {
      scaleY = -scaleY;
    }
  }
  return {
    m: matrix,
    rot: rotation,
    sx: scaleX,
    sy: scaleY,
    mirror: mirrored,
    plain:
      !mirrored &&
      Math.abs(rotation) < 1e-6 &&
      Math.abs(scaleX - 1) < 1e-6 &&
      Math.abs(scaleY - 1) < 1e-6,
  };
};
export function transformedResizeDirections(
  direction: string,
  pose: DecomposedPose | null | undefined,
  ancestorSigns: Point,
  ..._unusedArgs: unknown[]
): { dir: string; west: boolean; east: boolean; north: boolean; south: boolean; rot: number; sx: number; sy: number } {
  var plain = !pose || pose.plain;
  // 运行时保证：plain 为 false 时 pose 一定存在。
  var scaleX = (plain ? 1 : pose!.sx) * ancestorSigns.x;
  var scaleY = (plain ? 1 : pose!.sy) * ancestorSigns.y;
  var west = direction.indexOf(scaleX < 0 ? "e" : "w") >= 0;
  var east = direction.indexOf(scaleX < 0 ? "w" : "e") >= 0;
  var north = direction.indexOf(scaleY < 0 ? "s" : "n") >= 0;
  var south = direction.indexOf(scaleY < 0 ? "n" : "s") >= 0;
  return {
    dir: (north ? "n" : south ? "s" : "") + (west ? "w" : east ? "e" : ""),
    west: west,
    east: east,
    north: north,
    south: south,
    // 同上：plain 为 false 时 pose 一定存在。
    rot: (plain ? 0 : pose!.rot) * ancestorSigns.x * ancestorSigns.y,
    sx: scaleX,
    sy: scaleY,
  };
}
const intrinsicallySizedTags: Record<string, number> = {
  img: 1,
  svg: 1,
  video: 1,
  canvas: 1,
  iframe: 1,
  embed: 1,
  object: 1,
  audio: 1,
  input: 1,
  textarea: 1,
  select: 1,
  button: 1,
};
export function computedBoxDimensions(
  tagName: string,
  offsetWidth: number,
  offsetHeight: number,
  computed: CSSStyleDeclaration,
  ..._unusedArgs: unknown[]
): { centre: Point; inline: boolean; flat: { x: boolean; y: boolean } } {
  var readPixels = function (
    propertyName: PixelStyleProperty,
    ..._unusedNestedArgs: unknown[]
  ): number {
    return parseFloat(computed[propertyName]) || 0;
  };
  var paddingMultiplier = computed.boxSizing === "border-box" ? 0 : 1;
  var resolveDimension = function (
    cssDimension: string,
    offsetDimension: number,
    paddingAndBorder: number,
    ..._unusedNestedArgs: unknown[]
  ): number {
    var computedDimension = parseFloat(cssDimension) + paddingMultiplier * paddingAndBorder;
    return typeof offsetDimension != "number"
      ? isFinite(computedDimension)
        ? computedDimension
        : 0
      : isFinite(computedDimension) && Math.abs(computedDimension - offsetDimension) <= 0.501
        ? computedDimension
        : offsetDimension;
  };
  var width = resolveDimension(
    computed.width,
    offsetWidth,
    readPixels("paddingLeft") +
      readPixels("paddingRight") +
      readPixels("borderLeftWidth") +
      readPixels("borderRightWidth"),
  );
  var height = resolveDimension(
    computed.height,
    offsetHeight,
    readPixels("paddingTop") +
      readPixels("paddingBottom") +
      readPixels("borderTopWidth") +
      readPixels("borderBottomWidth"),
  );
  var origin = String(computed.transformOrigin || "").split(" ");
  var originX = parseFloat(origin[0]);
  var originY = parseFloat(origin[1]);
  var allowsInlineGeometry = !intrinsicallySizedTags[tagName];
  return {
    centre: {
      x: width / 2 - (isFinite(originX) ? originX : width / 2),
      y: height / 2 - (isFinite(originY) ? originY : height / 2),
    },
    inline: computed.display === "inline" && allowsInlineGeometry,
    flat: {
      x: allowsInlineGeometry && !(width > 0),
      y: allowsInlineGeometry && !(height > 0),
    },
  };
}
function axisTransformSigns(
  pose?: DecomposedPose | null,
  ..._unusedArgs: unknown[]
): Point | null {
  if (!pose || Math.abs(Math.sin(pose.rot)) > 1e-4) return null;
  var rotationSign = Math.cos(pose.rot) < 0 ? -1 : 1;
  return {
    x: rotationSign * (pose.sx < 0 ? -1 : 1),
    y: rotationSign * (pose.sy < 0 ? -1 : 1),
  };
}
export function resizeBoxDimensions(
  box: Rectangle,
  direction: string,
  dx: number,
  dy: number,
  preserveRatio: boolean,
  sizeLimits: SizeLimits,
  ..._unusedArgs: unknown[]
): Rectangle {
  var resizeWest = direction.indexOf("w") >= 0;
  var resizeEast = direction.indexOf("e") >= 0;
  var resizeNorth = direction.indexOf("n") >= 0;
  var resizeSouth = direction.indexOf("s") >= 0;
  var width = resizeWest ? box.w - dx : resizeEast ? box.w + dx : box.w;
  var height = resizeNorth ? box.h - dy : resizeSouth ? box.h + dy : box.h;
  if (
    preserveRatio &&
    (resizeWest || resizeEast) &&
    (resizeNorth || resizeSouth) &&
    box.w > 0 &&
    box.h > 0
  ) {
    var widthRatio = width / box.w;
    var heightRatio = height / box.h;
    var scale =
      Math.abs(widthRatio - 1) >= Math.abs(heightRatio - 1) ? widthRatio : heightRatio;
    scale = Math.min(scale, sizeLimits.max.w / box.w, sizeLimits.max.h / box.h);
    scale = Math.max(scale, sizeLimits.min.w / box.w, sizeLimits.min.h / box.h);
    width = box.w * scale;
    height = box.h * scale;
  } else {
    if (resizeWest || resizeEast) {
      width = Math.min(sizeLimits.max.w, Math.max(sizeLimits.min.w, width));
    }
    if (resizeNorth || resizeSouth) {
      height = Math.min(sizeLimits.max.h, Math.max(sizeLimits.min.h, height));
    }
  }
  return {
    x: resizeWest ? box.x + box.w - width : box.x,
    y: resizeNorth ? box.y + box.h - height : box.y,
    w: width,
    h: height,
  };
}
export function transformOriginCompensation(
  originalMatrix: TransformMatrix,
  nextMatrix: TransformMatrix,
  originX: number,
  originY: number,
  originalWidth: number,
  originalHeight: number,
  nextWidth: number,
  nextHeight: number,
  ..._unusedArgs: unknown[]
): Point {
  var originalOffsetX = (0.5 - originX) * originalWidth;
  var originalOffsetY = (0.5 - originY) * originalHeight;
  var nextOffsetX = (0.5 - originX) * nextWidth;
  var nextOffsetY = (0.5 - originY) * nextHeight;
  return {
    x:
      originX * (nextWidth - originalWidth) +
      (nextMatrix.a * nextOffsetX + nextMatrix.c * nextOffsetY) -
      (originalMatrix.a * originalOffsetX + originalMatrix.c * originalOffsetY),
    y:
      originY * (nextHeight - originalHeight) +
      (nextMatrix.b * nextOffsetX + nextMatrix.d * nextOffsetY) -
      (originalMatrix.b * originalOffsetX + originalMatrix.d * originalOffsetY),
  };
}
export function rotateMatrix(
  matrix: TransformMatrix,
  radians: number,
  ..._unusedArgs: unknown[]
): TransformMatrix {
  var cosine = Math.cos(radians);
  var sine = Math.sin(radians);
  return {
    a: cosine * matrix.a - sine * matrix.b,
    b: sine * matrix.a + cosine * matrix.b,
    c: cosine * matrix.c - sine * matrix.d,
    d: sine * matrix.c + cosine * matrix.d,
  };
}
export function normalizeDegrees(
  degrees: number,
  ..._unusedArgs: unknown[]
): number {
  degrees = ((degrees % 360) + 360) % 360;
  return degrees > 180 ? degrees - 360 : degrees;
}
export function positioningAnchors(
  style: CSSStyleDeclaration,
  ..._unusedArgs: unknown[]
): PositioningAxis {
  var hasAnchor = function (
    anchor?: string,
    ..._unusedNestedArgs: unknown[]
  ): boolean {
    return !!anchor && anchor !== "auto";
  };
  return {
    x:
      hasAnchor(style.left) || !hasAnchor(style.right)
        ? "left"
        : "right",
    y:
      hasAnchor(style.top) || !hasAnchor(style.bottom)
        ? "top"
        : "bottom",
  };
}
export function hasIndependentTransforms(
  style: CSSStyleDeclaration,
  ..._unusedArgs: unknown[]
): boolean {
  var hasTransform = function (
    value?: string,
    ..._unusedNestedArgs: unknown[]
  ): boolean {
    return !!value && value !== "none";
  };
  return (
    hasTransform(style.rotate) ||
    hasTransform(style.scale) ||
    hasTransform(style.translate)
  );
}
export function pixelLengthOrFallback(
  length?: string,
  fallback?: string,
  ..._unusedArgs: unknown[]
): number {
  return /^-?[\d.]+px$/i.test(String(length || "").trim())
    // 运行时保证：正则命中说明 length 是带 px 的字符串。
    ? parseFloat(length!)
    // 保持原实现：缺失时与原来一样得到 NaN。
    : parseFloat(fallback as string) || 0;
}
export const identityTransformMatrix: TransformMatrix = {
  a: 1,
  b: 0,
  c: 0,
  d: 1,
  none: true,
};
export function computedTransformMatrix(
  element: Element,
  ..._unusedArgs: unknown[]
): TransformMatrix | null {
  var computed: CSSStyleDeclaration;
  try {
    computed = getComputedStyle(element);
  } catch {
    return null;
  }
  if (hasIndependentTransforms(computed)) return null;
  var transform = computed.transform;
  if (!transform || transform === "none") return identityTransformMatrix;
  var match = /^matrix\(([^)]+)\)$/.exec(transform);
  if (!match) return null;
  var components = match[1].split(",");
  var matrix: TransformMatrix = {
    a: +components[0],
    b: +components[1],
    c: +components[2],
    d: +components[3],
  };
  return isFinite(matrix.a) &&
    isFinite(matrix.b) &&
    isFinite(matrix.c) &&
    isFinite(matrix.d)
    ? matrix
    : null;
}
export function decomposedElementTransform(
  element: Element,
  ..._unusedArgs: unknown[]
): DecomposedPose | null {
  return decomposeAxisTransform(computedTransformMatrix(element));
}
export function effectiveTransformSigns(
  element: Element,
  ..._unusedArgs: unknown[]
): Point {
  var ancestors = ancestorTransformSigns(element);
  var matrix = computedTransformMatrix(element);
  var localSigns: Point | null =
    matrix && !matrix.none
      ? axisTransformSigns(decomposeAxisTransform(matrix))
      : {
          x: 1,
          y: 1,
        };
  return localSigns && matrix
    ? {
        x: ancestors.x * localSigns.x,
        y: ancestors.y * localSigns.y,
      }
    : {
        x: 1,
        y: 1,
      };
}
export function ancestorTransformSigns(
  element: Element | null,
  ..._unusedArgs: unknown[]
): Point {
  for (
    var signX = 1,
      signY = 1,
      ancestor = element ? composedParent(element) : null;
    ancestor;
    ancestor = composedParent(ancestor)
  )
    if (ancestor.nodeType === 1) {
      var matrix = computedTransformMatrix(ancestor);
      if (!matrix)
        return {
          x: 1,
          y: 1,
        };
      if (!matrix.none) {
        var signs = axisTransformSigns(decomposeAxisTransform(matrix));
        if (!signs)
          return {
            x: 1,
            y: 1,
          };
        signX *= signs.x;
        signY *= signs.y;
      }
    }
  return {
    x: signX,
    y: signY,
  };
}
export function elementLayoutDimensions(
  element: Element,
  computed?: CSSStyleDeclaration,
  ..._unusedArgs: unknown[]
): Size {
  // 运行时保证：参与布局的元素在浏览器里都有 offsetWidth/offsetHeight。
  return (element as HTMLElement).offsetWidth > 0 || (element as HTMLElement).offsetHeight > 0
    ? {
        w: (element as HTMLElement).offsetWidth,
        h: (element as HTMLElement).offsetHeight,
      }
    : ((computed = computed || getComputedStyle(element)),
      {
        w: parseFloat(computed.width) || 0,
        h: parseFloat(computed.height) || 0,
      });
}
export function fractionalTransformOrigin(
  computed: CSSStyleDeclaration,
  size: Size,
  ..._unusedArgs: unknown[]
): { fx: number; fy: number } {
  var origin = String(computed.transformOrigin || "").split(" ");
  var x = parseFloat(origin[0]);
  var y = parseFloat(origin[1]);
  return {
    fx: size.w > 0 && isFinite(x) ? x / size.w : 0.5,
    fy: size.h > 0 && isFinite(y) ? y / size.h : 0.5,
  };
}
export function boundsWithoutTransform(
  element: Element,
  ..._unusedArgs: unknown[]
): DOMRect | null {
  // 运行时保证：需要读写内联样式的元素都是 HTML/SVG 元素。
  var style = (element as HTMLElement | SVGElement).style;
  var originalStyle = element.getAttribute("style");
  if (!style || !element.getBoundingClientRect) return null;
  function disableTransitions(..._unusedNestedArgs: unknown[]): void {
    style.setProperty("transition", "none", "important");
  }
  try {
    disableTransitions();
    style.setProperty("transform", "none", "important");
    style.setProperty("rotate", "none", "important");
    style.setProperty("scale", "none", "important");
    style.setProperty("translate", "none", "important");
    var bounds = element.getBoundingClientRect();
    if (originalStyle == null) {
      element.removeAttribute("style");
    } else {
      element.setAttribute("style", originalStyle);
    }
    disableTransitions();
    element.getBoundingClientRect();
    return bounds;
  } catch {
    return null;
  } finally {
    if (originalStyle == null) {
      element.removeAttribute("style");
    } else {
      element.setAttribute("style", originalStyle);
    }
  }
}

export function hasComplexAncestorTransform(element: Element) {
  for (let ancestor = element.parentElement; ancestor && ancestor !== document.documentElement; ancestor = ancestor.parentElement) {
    const matrix = computedTransformMatrix(ancestor);
    if (!matrix) return true;
    if (matrix.none) continue;
    const axis = decomposeAxisTransform(matrix);
    if (!axis || axis.mirror || Math.abs(axis.rot) > 1e-4 ||
        Math.abs(axis.sx - axis.sy) > 1e-4 * axis.sx) return true;
  }
  return false;
}

export function ancestorTransformInfo(element: Element | null) {
  let scale = 1;
  let reference: HTMLElement | null = null;
  let rotated = false;
  for (let ancestor = element ? composedParent(element) : null; ancestor; ancestor = composedParent(ancestor)) {
    if (ancestor.nodeType !== Node.ELEMENT_NODE) continue;
    const style = getComputedStyle(ancestor);
    if (style.transform && style.transform !== "none") {
      try {
        const matrix = new DOMMatrixReadOnly(style.transform);
        scale *= Math.sqrt(matrix.a * matrix.a + matrix.b * matrix.b) || 1;
        if (Math.abs(matrix.b) > 1e-6 || Math.abs(matrix.c) > 1e-6 || matrix.a < 0 || matrix.d < 0) rotated = true;
      } catch {}
    }
    if (style.rotate && style.rotate !== "none" && parseFloat(style.rotate) !== 0) rotated = true;
    const independentScale = style.scale && style.scale !== "none" ? Math.abs(parseFloat(style.scale)) : NaN;
    if (independentScale > 0) scale *= independentScale;
    if (style.scale && /(^| )-/.test(style.scale)) rotated = true;
    const zoom = parseFloat(style.zoom);
    if (zoom > 0 && zoom !== 1) scale *= zoom;
    // 运行时保证：祖先元素参与布局，具备 offsetWidth。
    if (!reference && (ancestor as HTMLElement).offsetWidth >= 16) reference = ancestor as HTMLElement;
  }
  if (reference && !rotated) {
    const measuredScale = reference.getBoundingClientRect().width / reference.offsetWidth;
    if (measuredScale > 0 && Math.abs(scale - measuredScale) > measuredScale * (1.25 / reference.offsetWidth + 0.005)) {
      scale = measuredScale;
    }
  }
  return { scale: scale > 0 && Number.isFinite(scale) ? scale : 1, rotated };
}
