/** Restored application module; prepare first, initialize in original order. */
import { fromParserHtml } from "../html/authoring";
import { parseDcHtmlDocument } from "../html/dc-document";
import { getDcPropsJson, setDcPropsJson } from "../html/dc-props";
import { toParserHtml } from "../html/tag-normalization";

interface ClipboardHtmlPlacement {
  ew?: number | null;
  ox: number;
  oy: number;
}

const ClipboardHtmlPlacementHtml: string = `<!doctype html>
<html>
<head><meta charset="utf-8"><script src="./support.js"><\/script></head>
<body>
<x-dc>`;
function positionPastedHtml(
  html: string,
  placement: ClipboardHtmlPlacement | number,
  doc: Document = document,
): string {
  let placementBox: ClipboardHtmlPlacement =
      typeof placement == "number"
        ? {
            ew: placement,
            ox: 0,
            oy: 0,
          }
        : placement,
    left: number = Math.round(placementBox.ox),
    top: number = Math.round(placementBox.oy),
    template: HTMLTemplateElement = doc.createElement("template");
  template.innerHTML = toParserHtml(html);
  let widthStyle: string =
      placementBox.ew == null
        ? ""
        : " box-sizing: border-box; width: " +
          String(Math.ceil(placementBox.ew)) +
          "px;",
    rootElements: Element[] = Array.from(template.content.children).filter(
      (element): boolean =>
        !/^(style|script|link|meta|title|template|noscript|sc-helmet)$/i.test(
          element.tagName,
        ),
    );
  for (let rootElement of rootElements) {
    let existingStyle: string = (rootElement.getAttribute("style") ?? "")
        .replace(/(^|;)\s*margin-(?:top|right|bottom|left)\s*:[^;]*/gi, "$1")
        .replace(/^[;\s]+/, "")
        .trim(),
      positionStyle: string =
        "position: absolute; left: " +
        String(left) +
        "px; top: " +
        String(top) +
        "px; right: auto; bottom: auto; margin: 0px;" +
        widthStyle;
    rootElement.setAttribute(
      "style",
      (existingStyle === "" ? "" : existingStyle.replace(/;?$/, "; ")) + positionStyle,
    );
  }
  return fromParserHtml(template.innerHTML);
}
function unpositionPastedHtml(
  html: string,
  doc: Document = document,
): string {
  let template: HTMLTemplateElement = doc.createElement("template");
  template.innerHTML = toParserHtml(html);
  let rootElements: Element[] = Array.from(template.content.children).filter(
      (element): boolean =>
        !/^(style|script|link|meta|title|template|noscript|sc-helmet)$/i.test(
          element.tagName,
        ),
    ),
    unwrapImport = (element: Element): Element =>
      /^x-import$/i.test(element.tagName) && element.children.length === 1
        ? unwrapImport(element.children[0])
        : element;
  for (let rootElement of rootElements.map(unwrapImport)) {
    let declarations: string[] = (rootElement.getAttribute("style") ?? "")
      .split(";")
      .map((declaration): string => declaration.trim())
      .filter((declaration): boolean => declaration !== "");
    if (
      !declarations.some(
        (declaration): boolean =>
          /^position\s*:\s*absolute$/i.test(declaration),
      )
    )
      continue;
    let normalizedProperty = (declaration: string): string | null =>
        /^(position\s*:\s*absolute|left\s*:\s*-?\d+(?:\.\d+)?px|top\s*:\s*-?\d+(?:\.\d+)?px|right\s*:\s*auto|bottom\s*:\s*auto|margin\s*:\s*0(?:px)?)$/i.exec(
          declaration,
        )
          ? declaration.split(":")[0].trim().toLowerCase()
          : null,
      seenProperties: Set<string> = new Set(),
      removableIndexes: Set<number> = new Set();
    for (let index = declarations.length - 1; index >= 0; index--) {
      let property = normalizedProperty(declarations[index]);
      property &&
        !seenProperties.has(property) &&
        (seenProperties.add(property), removableIndexes.add(index));
    }
    let keptIndexes: number[] = declarations
        .map((declaration, declarationIndex): number => declarationIndex)
        .filter((declarationIndex): boolean => !removableIndexes.has(declarationIndex)),
      absoluteIndex = declarations.findIndex(
        (declaration): boolean =>
          /^position\s*:\s*absolute$/i.test(declaration),
      ),
      sizingPairStart = -1;
    for (let position = keptIndexes.length - 2; position >= 0; position--) {
      let boxSizingIndex = keptIndexes[position],
        widthIndex = keptIndexes[position + 1];
      if (
        boxSizingIndex > absoluteIndex &&
        /^box-sizing\s*:\s*border-box$/i.test(declarations[boxSizingIndex]) &&
        /^width\s*:\s*\d+(\.\d+)?px$/i.test(declarations[widthIndex])
      ) {
        sizingPairStart = position;
        break;
      }
    }
    let cleanedStyle: string = keptIndexes
      .filter(
        (declarationIndex, position): boolean =>
          sizingPairStart < 0 || (position !== sizingPairStart && position !== sizingPairStart + 1),
      )
      .map((declarationIndex): string => declarations[declarationIndex])
      .join("; ");
    cleanedStyle === ""
      ? rootElement.removeAttribute("style")
      : rootElement.setAttribute("style", cleanedStyle);
  }
  return fromParserHtml(template.innerHTML);
}
function buildDcDocument(
  artboardHtml: string,
  sourceHtml: string = "",
  buildOptions: { logic?: boolean } = {},
): string {
  let parsedDocument = parseDcHtmlDocument(sourceHtml),
    headerHtml: string = parsedDocument ? sourceHtml.slice(0, parsedDocument.templateStart) : "",
    documentHead: string = /<script\b[^>]*support\.js/i.test(headerHtml)
      ? headerHtml
      : ClipboardHtmlPlacementHtml,
    items: RegExpMatchArray[] = [
      ...(parsedDocument ? parsedDocument.template : sourceHtml).matchAll(
        /<helmet\b([^>]*)>([\s\S]*?)<\/helmet>/gi,
      ),
    ];
  return [
    documentHead.trimEnd(),
    "  <helmet" + (items[0]?.[1] ?? "") + ">",
    "    <style>",
    "      html, body { margin: 0; height: 100%; }",
    "    </style>",
    items
      .map((helmet): string => (helmet[2] ?? "").trim())
      .filter((css): boolean => css !== "").join(`
`),
    "  </helmet>",
    artboardHtml,
    "</x-dc>",
    ...(buildOptions.logic === false
      ? []
      : [stripPrivateDcProps(sourceHtml)].filter(
          (block): boolean => block != null,
        )),
    "</body>",
    "</html>",
    "",
  ].join(`
`);
}
function stripPrivateDcProps(html: string): string | null {
  let strippedHtml = html,
    propsJson = getDcPropsJson(html);
  if (propsJson != null) {
    let text = "";
    try {
      let props: unknown = JSON.parse(propsJson),
        publicProps: Record<string, unknown> = Object.fromEntries(
          Object.entries(
            // JSON 解析结果是属性对象，按字符串键读取。
            props as Record<string, unknown>,
          ).filter(
            ([key]): boolean => !key.startsWith("$"),
          ),
        );
      text = Object.keys(publicProps).length > 0 ? JSON.stringify(publicProps) : "";
    } catch {
      text = "";
    }
    strippedHtml = setDcPropsJson(html, text) ?? html;
  }
  let parsedHtml = parseDcHtmlDocument(strippedHtml);
  return parsedHtml?.jsMatch && parsedHtml.jsMatch.index >= parsedHtml.templateEnd
    ? parsedHtml.jsMatch[0]
    : null;
}
export {
  buildDcDocument,
  ClipboardHtmlPlacementHtml,
  positionPastedHtml,
  stripPrivateDcProps,
  unpositionPastedHtml,
};
