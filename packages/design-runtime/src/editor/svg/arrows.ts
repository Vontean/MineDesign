/** Restored application module; prepare first, initialize in original order. */

/** 箭头几何：轴元素、标签与端点。 */
export interface SvgArrowGeometry {
  shaft: Element;
  tag: string;
  sx: number;
  sy: number;
  ex: number;
  ey: number;
  legacy: boolean;
}

/** 箭头两端的头部状态与几何。 */
export interface SvgArrowHeads {
  shaft: Element;
  legacy: boolean;
  start: string;
  end: string;
}

/** 缩线后的线段端点。 */
export interface SvgShortenedLine {
  sx: number;
  sy: number;
  ex: number;
  ey: number;
}

var SvgArrowsConstant: number;
var arrowHeadCenterY: number;
var arrowHeadTipInset: number;
var SvgArrowsCss: string;
const openArrowHeadHalfHeight = 1.7;
var openArrowHeadPath: string;
var SvgArrowsFilledOpenConfig: Record<string, { d: string; refX: number }>;
const SvgArrowsRefX = (kind: string): number =>
  kind === "none"
    ? 0
    : SvgArrowsConstant - SvgArrowsFilledOpenConfig[kind].refX;
const OpenValue = "open";
const SvgArrowsHandler = (kind: string): string => "dc-arrow-head-" + kind;
const SvgArrowsDcArrowHeadFilledPattern = /dc-arrow-head-(filled|open)(-[0-9a-z]+)?/g;
const SvgArrowsExec = (url?: string | null): string | null =>
  /^\s*url\(\s*["']?#([^"')\s]+)["']?\s*\)\s*$/.exec(url ?? "")?.[1] ??
  null;
function inspectSvgArrow(element: Element): SvgArrowGeometry | null {
  let state: Record<string, number> = {
      defs: 1,
      title: 1,
      desc: 1,
      metadata: 1,
      style: 1,
      script: 1,
    },
    value: Element | null = null;
  for (let index = 0; index < element.children.length; index++) {
    let child = element.children[index];
    if (state[(child.tagName || "").toLowerCase()] !== 1) {
      if (value) return null;
      value = child;
    }
  }
  if (
    !value ||
    value.hasAttribute("transform") ||
    /transform\s*:/.test(value.getAttribute("style") || "")
  )
    return null;
  let tagName = (value.tagName || "").toLowerCase(),
    callback = (attribute?: string | null): number | null => {
      if (attribute == null) return 0;
      let attributeValue = attribute.trim();
      return /^[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?(?:px)?$/.test(
        attributeValue,
      )
        ? parseFloat(attributeValue)
        : null;
    },
    setGeometry = (
      startX: number,
      startY: number,
      endX: number,
      endY: number,
      isLegacy: boolean,
    ): SvgArrowGeometry => ({
      shaft: value,
      tag: tagName,
      sx: startX,
      sy: startY,
      ex: endX,
      ey: endY,
      legacy: isLegacy,
    });
  if (tagName === "line") {
    let startX = callback(value.getAttribute("x1")),
      startY = callback(value.getAttribute("y1")),
      endX = callback(value.getAttribute("x2")),
      endY = callback(value.getAttribute("y2"));
    return startX == null ||
      startY == null ||
      endX == null ||
      endY == null
      ? null
      : setGeometry(startX, startY, endX, endY, false);
  }
  if (tagName === "polyline") {
    // 运行时保证：下面的检查确认四个点都解析成了数字。
    let points = (value.getAttribute("points") || "")
      .trim()
      .split(/[\s,]+/)
      .filter((point: string): boolean => point !== "")
      .map(callback);
    return points.length !== 4 ||
      points.some((point): boolean => point == null)
      ? null
      : setGeometry(points[0]!, points[1]!, points[2]!, points[3]!, false);
  }
  if (tagName !== "path") return null;
  let pathData = value.getAttribute("d") || "",
    commands: string[] =
      pathData.match(/[a-zA-Z]|[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?/g) ||
      [];
  if (commands.join("").length !== pathData.replace(/[\s,]/g, "").length)
    return null;
  let isNumeric = (token?: string): boolean =>
    token != null && /^[-+.\d]/.test(token);
  if (
    commands.length === 15 &&
    commands[0] === "M" &&
    commands[3] === "L" &&
    commands[6] === "M" &&
    commands[9] === "L" &&
    commands[12] === "L" &&
    [1, 2, 4, 5, 7, 8, 10, 11, 13, 14].every(
      (index: number): boolean => isNumeric(commands[index]),
    )
  )
    return (element.getAttribute("preserveAspectRatio") ||
      element.getAttribute("sc-camel-preserve-aspect-ratio")) === "none" &&
      /(^|;)\s*fill:\s*none/.test(element.getAttribute("style") || "")
      ? setGeometry(+commands[1], +commands[2], +commands[4], +commands[5], true)
      : null;
  if (
    commands.length < 5 ||
    (commands[0] !== "M" && commands[0] !== "m") ||
    !isNumeric(commands[1]) ||
    !isNumeric(commands[2])
  )
    return null;
  let deltaX = +commands[1],
    deltaY = +commands[2],
    command = commands[3],
    isRelative = command === command.toLowerCase(),
    currentX: number,
    currentY: number,
    expectedLength: number;
  if (isNumeric(command)) {
    if (!isNumeric(commands[4])) return null;
    currentX = +command;
    currentY = +commands[4];
    expectedLength = 5;
    commands[0] === "m" && ((currentX += deltaX), (currentY += deltaY));
  } else if (command === "L" || command === "l") {
    if (!isNumeric(commands[4]) || !isNumeric(commands[5])) return null;
    currentX = +commands[4];
    currentY = +commands[5];
    expectedLength = 6;
    isRelative && ((currentX += deltaX), (currentY += deltaY));
  } else if (command === "H" || command === "h") {
    if (!isNumeric(commands[4])) return null;
    currentX = +commands[4] + (isRelative ? deltaX : 0);
    currentY = deltaY;
    expectedLength = 5;
  } else if (command === "V" || command === "v") {
    if (!isNumeric(commands[4])) return null;
    currentX = deltaX;
    currentY = +commands[4] + (isRelative ? deltaY : 0);
    expectedLength = 5;
  } else return null;
  return commands.length === expectedLength
    ? setGeometry(deltaX, deltaY, currentX, currentY, false)
    : null;
}
function recognizeArrowHeadPath(pathData: string): "filled" | "open" | null {
  let callback = (tokens: string): string[] =>
      tokens.match(/[A-Za-z]|[-+]?(?:\d+\.?\d*|\.\d+)/g) ?? [],
    value = callback(pathData),
    matchesPath = (items: string[]): boolean =>
      items.length === value.length &&
      items.every(
        (actual: string, expected: number): boolean =>
          /[A-Za-z]/.test(actual)
            ? actual === value[expected]
            : Math.abs(parseFloat(actual) - parseFloat(value[expected])) <=
              0.001,
      );
  return matchesPath(callback(SvgArrowsCss))
    ? "filled"
    : matchesPath(callback(openArrowHeadPath))
      ? "open"
      : null;
}
function arrowHeadKindFromId(markerId: string): "filled" | "open" | null {
  // 运行时保证：正则只捕获 filled / open 之一。
  return /^dc-arrow-head-(filled|open)(?:-|$)/.exec(markerId)?.[1] as
    | "filled"
    | "open"
    | undefined ?? null;
}
function createArrowHeadId(
  headKind: string = "filled",
  random: () => number = Math.random,
): string {
  return (
    SvgArrowsHandler(headKind) +
    "-" +
    Math.floor(random() * 36 ** 6)
      .toString(36)
      .padStart(6, "0")
  );
}
function normalizeSvgPaint(paint?: string | null): string | null {
  let value = (paint ?? "").trim();
  if (/^(none|transparent)$/i.test(value)) return "none";
  if (
    value === "" ||
    value.length > 64 ||
    !/^[#\w(),.%\s/-]+$/.test(value) ||
    /url\(/i.test(value) ||
    /^(inherit|initial|unset|context-(stroke|fill))$/i.test(value)
  )
    return null;
  let index = 0;
  for (let character of value)
    if (character === "(") index++;
    else if (character === ")" && --index < 0) return null;
  return index === 0 ? value : null;
}
function arrowHeadFillStyle(paint?: string | null, style: string = ""): string {
  return [
    ...style
      .split(";")
      .map((declaration: string): string => declaration.trim())
      .filter(
        (declaration: string): boolean =>
          declaration !== "" && !/^(fill|stroke)\s*:/i.test(declaration),
      ),
    "stroke: none",
    `fill: ${normalizeSvgPaint(paint) ?? "none"}`,
    "fill: context-stroke",
  ].join("; ");
}
function arrowHeadFillAttribute(paint?: string | null): string {
  let value = normalizeSvgPaint(paint);
  return value != null &&
    /^(#[0-9a-f]{3,8}|[a-z]+|(rgb|hsl)a?\([^()]*\)|var\(--[\w-]+\))$/i.test(
      value,
    )
    ? ` fill="${value}"`
    : "";
}
function arrowHeadMarkerHtml(
  markerId: string,
  headKind: string,
  end: string,
  paintStyle?: string | null,
): string {
  return `<marker id="${markerId}" orient="${end === "start" ? "auto-start-reverse" : "auto"}" markerWidth="5" markerHeight="5" refX="${SvgArrowsFilledOpenConfig[headKind].refX}" refY="${arrowHeadCenterY}" overflow="visible"><path d="${SvgArrowsFilledOpenConfig[headKind].d}"${arrowHeadFillAttribute(paintStyle)} stroke="none" style="${arrowHeadFillStyle(paintStyle)}"/></marker>`;
}
function defaultArrowHeadDefs(markerId: string, paintStyle?: string | null): string {
  return `<defs>${arrowHeadMarkerHtml(markerId, "filled", "end", paintStyle)}</defs>`;
}
function shortenLineEnd(
  startX: number,
  startY: number,
  endX: number,
  endY: number,
  shortenBy: number,
): { x: number; y: number } {
  let length = Math.hypot(endX - startX, endY - startY);
  if (!(length > 0) || !(shortenBy > 0))
    return {
      x: endX,
      y: endY,
    };
  let ratio =
      Math.max(length - shortenBy, Math.min(length, 0.5)) / length,
    callback = (coordinate: number): number =>
      Math.round(coordinate * 100) / 100;
  return {
    x: callback(startX + (endX - startX) * ratio),
    y: callback(startY + (endY - startY) * ratio),
  };
}
function shortenLineEnds(
  lineStartX: number,
  lineStartY: number,
  lineEndX: number,
  lineEndY: number,
  lineStartInset: number,
  lineEndInset: number,
): SvgShortenedLine {
  let length = Math.hypot(lineEndX - lineStartX, lineEndY - lineStartY),
    startInset = Math.max(lineStartInset, 0),
    endInset = Math.max(lineEndInset, 0),
    callback = (coordinate: number): number =>
      Math.round(coordinate * 100) / 100;
  if (!(length > 0) || startInset + endInset === 0)
    return {
      sx: callback(lineStartX),
      sy: callback(lineStartY),
      ex: callback(lineEndX),
      ey: callback(lineEndY),
    };
  let maxInset = Math.min(length, 0.5),
    fits = length - startInset - endInset >= maxInset,
    precision = startInset > 0 && endInset > 0 ? 1e4 : 100,
    roundCoordinate = (coordinate: number): number =>
      Math.round(coordinate * precision) / precision,
    startOffset = fits
      ? startInset
      : ((length - maxInset) * startInset) / (startInset + endInset),
    endOffset = fits ? length - endInset : startOffset + maxInset,
    pointAtOffset = (offset: number): number[] => [
      roundCoordinate(lineStartX + ((lineEndX - lineStartX) * offset) / length),
      roundCoordinate(lineStartY + ((lineEndY - lineStartY) * offset) / length),
    ],
    [startX, startY] =
      startInset > 0 ? pointAtOffset(startOffset) : [callback(lineStartX), callback(lineStartY)],
    [endX, endY] = pointAtOffset(endOffset);
  return {
    sx: startX,
    sy: startY,
    ex: endX,
    ey: endY,
  };
}
function arrowMarkerLength(
  svgRoot: Document | Element,
  element: Element,
  end: string = "end",
): number {
  let value = /^\s*url\(\s*["']?#([^"')\s]+)["']?\s*\)\s*$/.exec(
    element.getAttribute("marker-" + end) || "",
  );
  if (!value) return 0;
  let markers = svgRoot.getElementsByTagName("marker"),
    marker: Element | null = null;
  for (let index = 0; index < markers.length; index++)
    if (markers[index].getAttribute("id") === value[1]) {
      marker = markers[index];
      break;
    }
  if (!marker) return 0;
  // 运行时保证：上面的判断已排除空值，闭包里读到的仍是同一个 marker 元素。
  let callback = (attributeName: string): string | null =>
      marker!.getAttribute(attributeName) ??
      marker!.getAttribute(
        "sc-camel-" +
          attributeName.replace(
            /[A-Z]/g,
            (attribute: string): string => "-" + attribute.toLowerCase(),
          ),
      ),
    orientation = marker.getAttribute("orient") || "";
  if (
    callback("viewBox") != null ||
    (callback("markerUnits") ?? "strokeWidth") !== "strokeWidth" ||
    !(end === "start"
      ? orientation === "auto-start-reverse"
      : /^auto/.test(orientation))
  )
    return 0;
  let path = marker.getElementsByTagName("path")[0],
    pathData = (path && path.getAttribute("d")) || "";
  if (
    !path ||
    path.hasAttribute("transform") ||
    !/^[MLZz\d\s,.+-]+$/.test(pathData)
  )
    return 0;
  let coordinates: string[] = pathData.match(/[-+]?(?:\d+\.?\d*|\.\d+)/g) || [],
    maxX = -1 / 0;
  for (let index = 0; index + 1 < coordinates.length; index += 2)
    maxX = Math.max(maxX, parseFloat(coordinates[index]));
  marker.getAttribute("overflow") !== "visible" &&
    !/(^|;)\s*overflow\s*:\s*visible/.test(
      marker.getAttribute("style") || "",
    ) &&
    (maxX = Math.min(
      maxX,
      parseFloat(callback("markerWidth") || "3") || 0,
    ));
  let markerLength = maxX - parseFloat(callback("refX") || "0");
  return markerLength > 0 && markerLength < 64 ? markerLength : 0;
}
function regenerateArrowHeadIds(
  svgRoot: ParentNode,
  roots: Element[],
  random: () => number = Math.random,
): boolean {
  let flag = false,
    value: Element[] | null = null;
  for (let root of roots) {
    let items: Element[] = [
      ...(root.tagName.toLowerCase() === "marker" ? [root] : []),
      ...root.querySelectorAll("marker"),
    ];
    for (let marker of items) {
      let markerId = marker.getAttribute("id") ?? "",
        headKind = arrowHeadKindFromId(markerId);
      if (
        !headKind ||
        ((value ??= [...svgRoot.querySelectorAll("marker")]),
        !value.some(
          (element: Element): boolean =>
            element !== marker && element.getAttribute("id") === markerId,
        ))
      )
        continue;
      let newId = createArrowHeadId(headKind, random);
      marker.setAttribute("id", newId);
      let svgElement = marker.closest("svg") ?? root;
      for (let attributeName of svgElement.querySelectorAll(
        "[marker-end], [marker-start]",
      ))
        for (let markerAttribute of ["marker-end", "marker-start"])
          /#([^"')\s]+)/.exec(attributeName.getAttribute(markerAttribute) ?? "")?.[1] ===
            markerId && attributeName.setAttribute(markerAttribute, `url(#${newId})`);
      flag = true;
    }
  }
  return flag;
}
function inheritedSvgPaint(element: Element, propertyName: string): boolean {
  for (
    let value: Element | null = element;
    value;
    value = value.tagName.toLowerCase() === "svg" ? null : value.parentElement
  ) {
    let styleText = (value.getAttribute("style") ?? "")
        .split(";")
        .map((declaration: string): string[] => declaration.split(":"))
        .filter(
          (declaration: string[]): boolean =>
            declaration[0].trim().toLowerCase() === propertyName,
        ),
      paintValue = (
        styleText.length > 0
          ? styleText[styleText.length - 1].slice(1).join(":")
          : (value.getAttribute(propertyName) ?? "")
      ).trim();
    if (paintValue !== "") return !/^(none|transparent)$/i.test(paintValue);
  }
  return propertyName === "fill";
}
function inspectArrowHeadElement(element: Element): "filled" | "open" | null {
  return inheritedSvgPaint(element, "fill")
    ? recognizeArrowHeadPath(element.getAttribute("d") ?? "")
    : inheritedSvgPaint(element, "stroke")
      ? "open"
      : null;
}
function inspectSvgArrowHeads(element: Element): SvgArrowHeads | null {
  let value =
    element.tagName.toLowerCase() === "svg" ? inspectSvgArrow(element) : null;
  if (!value) return null;
  let styleText = element.getAttribute("style") ?? "",
    callback = (side: string): boolean =>
      [value.shaft, element].some(
        (styledElement: Element): boolean =>
          new RegExp("(^|;)\\s*marker(-" + side + ")?\\s*:", "i").test(
            styledElement.getAttribute("style") ?? "",
          ),
      ),
    arrowHeadState =
      value.tag === "path" &&
      /(^|;)\s*fill\s*:\s*none/.test(styleText) &&
      /(^|;)\s*overflow\s*:\s*visible/.test(styleText) &&
      (value.legacy ||
        ((element.getAttribute("preserveAspectRatio") ??
          element.getAttribute("sc-camel-preserve-aspect-ratio")) ===
          "none" &&
          /^\s*M\s*[-\d.e+]+[\s,]+[-\d.e+]+\s+L\s*[-\d.e+]+[\s,]+[-\d.e+]+\s*$/i.test(
            value.shaft.getAttribute("d") ?? "",
          ))),
    markerIdForSide = (side: string): boolean =>
      /^\s*(none)?\s*$/i.test(
        value.shaft.getAttribute("marker-" + side) ?? "",
      );
  if (
    !arrowHeadState &&
    ["start", "end"].every(
      (side: string): boolean => markerIdForSide(side) && !callback(side),
    )
  )
    return null;
  let getHeadState = (side: string): string => {
    if (callback(side)) return "unknown";
    if (markerIdForSide(side)) return "none";
    let attribute = value.shaft.getAttribute("marker-" + side),
      markerId = SvgArrowsExec(attribute),
      markerElement: Element | undefined =
        markerId == null
          ? undefined
          : [...element.getElementsByTagName("marker")].find(
              (markerCandidate: Element): boolean =>
                markerCandidate.getAttribute("id") === markerId,
            ),
      markerChildren: Element[] = markerElement ? [...markerElement.children] : [],
      orientation = markerElement?.getAttribute("orient") ?? "";
    return markerChildren.length !== 1 ||
      markerChildren[0].tagName.toLowerCase() !== "path" ||
      !(side === "start"
        ? orientation === "auto-start-reverse"
        : /^auto/.test(orientation))
      ? "unknown"
      : (inspectArrowHeadElement(markerChildren[0]) ?? "unknown");
  };
  return value.legacy
    ? {
        shaft: value.shaft,
        legacy: true,
        start: "none",
        end: "open",
      }
    : {
        shaft: value.shaft,
        legacy: false,
        start: getHeadState("start"),
        end: getHeadState("end"),
      };
}
export {
  arrowHeadFillAttribute,
  arrowHeadFillStyle,
  arrowHeadKindFromId,
  arrowHeadMarkerHtml,
  arrowMarkerLength,
  createArrowHeadId,
  defaultArrowHeadDefs,
  inheritedSvgPaint,
  inspectArrowHeadElement,
  inspectSvgArrow,
  inspectSvgArrowHeads,
  normalizeSvgPaint,
  openArrowHeadPath,
  OpenValue,
  recognizeArrowHeadPath,
  regenerateArrowHeadIds,
  shortenLineEnd,
  shortenLineEnds,
  SvgArrowsConstant,
  arrowHeadCenterY,
  arrowHeadTipInset,
  openArrowHeadHalfHeight,
  SvgArrowsCss,
  SvgArrowsDcArrowHeadFilledPattern,
  SvgArrowsExec,
  SvgArrowsFilledOpenConfig,
  SvgArrowsHandler,
  SvgArrowsRefX,
};
export function installEditorSvgArrows(): () => void {
  return () => {
    SvgArrowsConstant = 4;
    arrowHeadCenterY = 2;
    arrowHeadTipInset = 2;
    SvgArrowsCss = `M0 0 L${SvgArrowsConstant} ${arrowHeadCenterY} L0 ${2 * arrowHeadCenterY} Z`;
    openArrowHeadPath = ((): string => {
      let value = Math.hypot(SvgArrowsConstant, openArrowHeadHalfHeight),
        halfHeight = (openArrowHeadHalfHeight / value) * 0.5,
        halfWidth = (SvgArrowsConstant / value) * 0.5,
        callback = (coordinate: number): string =>
          String(Math.round(coordinate * 1e3) / 1e3),
        arcCommand = `A${0.5} ${0.5} 0 0 1 `,
        tipX = callback(SvgArrowsConstant + halfHeight),
        baseY = arrowHeadCenterY - openArrowHeadHalfHeight,
        baseBottom = arrowHeadCenterY + openArrowHeadHalfHeight;
      return `M${callback(halfHeight)} ${callback(baseY - halfWidth)} L${tipX} ${callback(arrowHeadCenterY - halfWidth)} ${arcCommand}${tipX} ${callback(arrowHeadCenterY + halfWidth)} L${callback(halfHeight)} ${callback(baseBottom + halfWidth)} ${arcCommand}${callback(-halfHeight)} ${callback(baseBottom - halfWidth)} L${callback(SvgArrowsConstant - (0.5 * value) / openArrowHeadHalfHeight)} ${arrowHeadCenterY} L${callback(-halfHeight)} ${callback(baseY + halfWidth)} ${arcCommand}${callback(halfHeight)} ${callback(baseY - halfWidth)} Z`;
    })();
    SvgArrowsFilledOpenConfig = {
      filled: {
        d: SvgArrowsCss,
        refX: SvgArrowsConstant - arrowHeadTipInset,
      },
      open: {
        d: openArrowHeadPath,
        refX: SvgArrowsConstant,
      },
    };
  };
}
