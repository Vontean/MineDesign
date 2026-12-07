/** Restored injected script; compiled as an isolated IIFE before insertion into a preview. */
import { elementToSVG as elementToSVG, inlineResources as inlineResources } from "dom-to-svg";
var SVG_NAMESPACE: string = "http://www.w3.org/2000/svg",
  CAPTURE_OVERLAY_STYLES: string =
    ":root:root:root body *{user-select:text!important;-webkit-user-select:text!important}[data-dc-editor-overlay],[data-omelette-chrome],[data-noncommentable]{display:none!important}",
  TOP_LEVEL_SHADOW_HOST_SELECTOR: string = ".sc-host:not(.sc-host .sc-host)",
  colorSamplingContext: CanvasRenderingContext2D | null = null;
function toRgbaColor(
  this: unknown,
  cssColor: string,
  ..._unusedArgs: unknown[]
): string | null {
  if (
    ((colorSamplingContext ??= document
      .createElement("canvas")
      .getContext("2d", {
        willReadFrequently: true,
      })),
    !colorSamplingContext || !CSS.supports("color", cssColor))
  )
    return null;
  // 上面的条件已把 null 挡在外面
  colorSamplingContext!.clearRect(0, 0, 1, 1);
  colorSamplingContext!.fillStyle = "#0000";
  colorSamplingContext!.fillStyle = cssColor;
  colorSamplingContext!.fillRect(0, 0, 1, 1);
  let [red, green, blue, alphaByte] = colorSamplingContext!.getImageData(
    0,
    0,
    1,
    1,
  ).data;
  return (
    "rgba(" +
    String(red) +
    ", " +
    String(green) +
    ", " +
    String(blue) +
    ", " +
    String(Math.round(((alphaByte ?? 0) / 255) * 1e3) / 1e3) +
    ")"
  );
}
interface OuterShadow {
  x: number;
  y: number;
  blur: number;
  spread: number;
  color: string;
}
var SHADOW_COLOR_PATTERN: RegExp =
  /(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color|color-mix|light-dark)\((?:[^()]|\([^()]*\))*\)|#[0-9a-f]{3,8}\b/i;
function parseOuterShadows(
  this: unknown,
  boxShadow?: string,
  ..._parserArgs: unknown[]
): OuterShadow[] {
  if (!boxShadow || boxShadow === "none") return [];
  let shadows: OuterShadow[] = [];
  for (let rawShadow of boxShadow.split(/,(?![^(]*\))/)) {
    let shadow: string = rawShadow.trim();
    if (/\binset\b/.test(shadow)) continue;
    let colorMatch: RegExpMatchArray | null = shadow.match(SHADOW_COLOR_PATTERN),
      color: string | null = colorMatch ? toRgbaColor(colorMatch[0]) : null;
    if (!colorMatch || !color) continue;
    let filtered: number[] = shadow
      .replace(colorMatch[0], " ")
      .trim()
      .split(/\s+/)
      .map(parseFloat)
      .filter(
        (length: number, ..._unusedArgs: unknown[]): boolean =>
          !Number.isNaN(length),
      );
    filtered.length < 2 ||
      shadows.push({
        x: filtered[0] ?? 0,
        y: filtered[1] ?? 0,
        blur: filtered[2] ?? 0,
        spread: filtered[3] ?? 0,
        color: color,
      });
  }
  return shadows;
}
function createSvgElement(
  this: unknown,
  svgDocument: XMLDocument,
  tagName: string,
  attributes: Record<string, string | number>,
  ..._unusedArgs: unknown[]
): Element {
  let element: Element = svgDocument.createElementNS(SVG_NAMESPACE, tagName);
  for (let [attribute, attributeValue] of Object.entries(attributes))
    element.setAttribute(attribute, String(attributeValue));
  return element;
}
function appendBoxShadows(
  this: unknown,
  svgDocument: XMLDocument,
  rootSvg: Element,
  captureBounds: DOMRect,
  elements: Element[] | NodeListOf<Element>,
  ..._shadowArgs: unknown[]
): void {
  let definitions: Element | null = rootSvg.querySelector("defs");
  definitions ||
    ((definitions = svgDocument.createElementNS(SVG_NAMESPACE, "defs")),
    rootSvg.insertBefore(definitions, rootSvg.firstChild));
  let rootBackground: Element | null = rootSvg.querySelector(
      'g[data-stacking-layer="rootBackgroundAndBorders"]',
    ),
    index: number = 0;
  for (let sourceElement of elements) {
    let style: CSSStyleDeclaration = getComputedStyle(sourceElement);
    if (
      style.boxShadow === "none" ||
      style.display === "none" ||
      style.visibility === "hidden"
    )
      continue;
    let bounds: DOMRect = sourceElement.getBoundingClientRect();
    if (!bounds.width || !bounds.height) continue;
    let cornerRadius: number = parseFloat(style.borderTopLeftRadius) || 0,
      matchingRect: Element | undefined = [...rootSvg.querySelectorAll("rect")].find(
        (rect: Element, ..._unusedArgs: unknown[]): boolean =>
          !rect.hasAttribute("mask") &&
          Math.abs(Number(rect.getAttribute("x")) - bounds.x) < 0.6 &&
          Math.abs(Number(rect.getAttribute("y")) - bounds.y) < 0.6 &&
          Math.abs(Number(rect.getAttribute("width")) - bounds.width) <
            0.6 &&
          Math.abs(Number(rect.getAttribute("height")) - bounds.height) <
            0.6,
      );
    for (let shadow of parseOuterShadows(style.boxShadow)) {
      let captureArea: string = "dc-shadow-" + String(++index),
        mask: Element = createSvgElement(svgDocument, "mask", {
          id: captureArea + "-cut",
          maskUnits: "userSpaceOnUse",
          x: captureBounds.x,
          y: captureBounds.y,
          width: captureBounds.width,
          height: captureBounds.height,
        });
      mask.append(
        createSvgElement(svgDocument, "rect", {
          x: captureBounds.x,
          y: captureBounds.y,
          width: captureBounds.width,
          height: captureBounds.height,
          fill: "#fff",
        }),
        createSvgElement(svgDocument, "rect", {
          x: bounds.x,
          y: bounds.y,
          width: bounds.width,
          height: bounds.height,
          rx: cornerRadius,
          ry: cornerRadius,
          fill: "#000",
        }),
      );
      definitions.append(mask);
      let shadowRect: Element = createSvgElement(svgDocument, "rect", {
        x: bounds.x - shadow.spread + shadow.x,
        y: bounds.y - shadow.spread + shadow.y,
        width: Math.max(0, bounds.width + 2 * shadow.spread),
        height: Math.max(0, bounds.height + 2 * shadow.spread),
        rx: Math.max(0, cornerRadius + shadow.spread),
        ry: Math.max(0, cornerRadius + shadow.spread),
        fill: shadow.color,
        mask: "url(#" + captureArea + "-cut)",
      });
      if (shadow.blur > 0) {
        let blurFilter: Element = createSvgElement(svgDocument, "filter", {
          id: captureArea,
          x: "-50%",
          y: "-50%",
          width: "200%",
          height: "200%",
        });
        blurFilter.append(
          createSvgElement(svgDocument, "feGaussianBlur", {
            stdDeviation: shadow.blur / 2,
          }),
        );
        definitions.append(blurFilter);
        shadowRect.setAttribute("filter", "url(#" + captureArea + ")");
      }
      matchingRect
        ? matchingRect.before(shadowRect)
        : rootBackground
          ? rootBackground.after(shadowRect)
          : rootSvg.insertBefore(shadowRect, definitions.nextSibling);
    }
  }
}
function appendCanvasImages(
  this: unknown,
  svgDocument: XMLDocument,
  rootSvg: Element,
  sourceRoot: Element,
  ..._unusedArgs: unknown[]
): void {
  for (let canvas of sourceRoot.querySelectorAll("canvas")) {
    let bounds: DOMRect = canvas.getBoundingClientRect();
    if (!bounds.width || !bounds.height) continue;
    let imageUrl: string;
    try {
      imageUrl = canvas.toDataURL("image/png");
    } catch {
      continue;
    }
    rootSvg.append(
      createSvgElement(svgDocument, "image", {
        x: bounds.x,
        y: bounds.y,
        width: bounds.width,
        height: bounds.height,
        href: imageUrl,
      }),
    );
  }
}
interface SvgCaptureResult {
  e?: string;
  s?: string;
  clipped?: boolean;
}
async function __dcSvgCapture(
  this: unknown,
  captureMode?: string,
  requestedSize: { w?: number; h?: number } | null = null,
  ..._captureArgs: unknown[]
): Promise<SvgCaptureResult> {
  let capturePage: boolean = captureMode === "page",
    selectedElement: Element | null = capturePage
      ? null
      : document.querySelector("[data-dc-editor-selected]"),
    captureRoot: Element | null = capturePage
      ? document.documentElement
      : selectedElement &&
        // 原实现按 SVGElement 读取 ownerSVGElement 来判断选区是否在 svg 内
        ((selectedElement as SVGElement).ownerSVGElement != null
          ? (selectedElement.closest("svg") ?? selectedElement)
          : selectedElement);
  if (!captureRoot)
    return {
      e: "no-selection",
    };
  let shadowHost: Element =
      document.querySelector(TOP_LEVEL_SHADOW_HOST_SELECTOR) ?? document.body,
    captureStyleSheet: CSSStyleSheet = new CSSStyleSheet();
  captureStyleSheet.replaceSync(
    CAPTURE_OVERLAY_STYLES +
      // 原实现读取宿主元素的 style（普通元素或自定义宿主都是 HTMLElement）
      ((shadowHost as HTMLElement).style.transform
        ? (shadowHost === document.body ? "body" : TOP_LEVEL_SHADOW_HOST_SELECTOR) +
          "{transform:none!important}"
        : ""),
  );
  let body: HTMLElement = document.body,
    overlayWasHidden: boolean = body.hasAttribute("data-dc-editor-overlay-hidden"),
    wasCapturing: boolean = body.hasAttribute("data-dc-capturing"),
    selection: Selection | null = getSelection(),
    previousSelectionRange: Range | null =
      selection && selection.rangeCount > 0 ? selection.getRangeAt(0) : null,
    svgDocument: XMLDocument,
    captureArea: DOMRect,
    wasClipped: boolean = false,
    rootSvg: Element;
  try {
    if (
      ((document.adoptedStyleSheets = [
        ...document.adoptedStyleSheets,
        captureStyleSheet,
      ]),
      body.setAttribute("data-dc-editor-overlay-hidden", ""),
      capturePage && body.setAttribute("data-dc-capturing", ""),
      (captureArea = capturePage
        ? new DOMRect(
            -scrollX,
            -scrollY,
            requestedSize?.w ??
              Math.max(
                innerWidth,
                document.documentElement.scrollWidth,
              ),
            requestedSize?.h ??
              Math.max(
                innerHeight,
                document.documentElement.scrollHeight,
              ),
          )
        : captureRoot.getBoundingClientRect()),
      !captureArea.width || !captureArea.height)
    )
      return {
        e: "zero-size",
      };
    if (
      (capturePage &&
        requestedSize?.h != null &&
        document.documentElement.scrollHeight > requestedSize.h + 1 &&
        (wasClipped = true),
      (svgDocument = elementToSVG(captureRoot, {
        captureArea: captureArea,
        keepLinks: false,
      })),
      (rootSvg = svgDocument.documentElement),
      capturePage)
    ) {
      let element: Element | null = rootSvg.querySelector(
        'g[data-stacking-layer="rootBackgroundAndBorders"] > rect',
      );
      if (element)
        // 下面的字面量就是 [属性名, 数值] 成对数组
        for (let [attribute, attributeValue] of [
          ["x", captureArea.x],
          ["y", captureArea.y],
          ["width", captureArea.width],
          ["height", captureArea.height],
        ] as [string, number][])
          element.setAttribute(attribute, String(attributeValue));
    }
    appendBoxShadows(
      svgDocument,
      rootSvg,
      captureArea,
      capturePage
        ? body.querySelectorAll("*")
        : [captureRoot, ...captureRoot.querySelectorAll("*")],
    );
    appendCanvasImages(svgDocument, rootSvg, captureRoot);
  } finally {
    document.adoptedStyleSheets = (
      document
    ).adoptedStyleSheets.filter(
      (styleSheet: CSSStyleSheet, ..._unusedArgs: unknown[]): boolean =>
        styleSheet !== captureStyleSheet,
    );
    overlayWasHidden || body.removeAttribute("data-dc-editor-overlay-hidden");
    capturePage && !wasCapturing && body.removeAttribute("data-dc-capturing");
    selection &&
      (selection.removeAllRanges(), previousSelectionRange && selection.addRange(previousSelectionRange));
  }
  for (let styleElement of [...rootSvg.querySelectorAll("style")])
    styleElement.remove();
  await inlineResources(rootSvg);
  let svgText: string = new XMLSerializer().serializeToString(rootSvg);
  return wasClipped
    ? {
        s: svgText,
        clipped: true,
      }
    : {
        s: svgText,
      };
}
window.__dcSvgCapture = __dcSvgCapture;
