/** Restored application module; prepare first, initialize in original order. */
import { HtmlTagNormalizationFromEntriesValue, HtmlTagNormalizationSelectTableTbodyConfig, toParserHtml } from "./tag-normalization";
import type { ParsedDcDocument } from "../../contracts/editor-model";

/** 偏移校验用的插入标记。 */
interface DcOffsetMark {
  at: number;
  holds(node: Element): boolean;
}
/** 偏移校验结果缓存项。 */
interface DcOffsetCacheEntry {
  src: string;
  ok: boolean;
}

const SupportJsValue = "support.js";
const HtmlDcDocumentXImportDcImportPattern = /<(x-import|dc-import)((?:[^>"']|"[^"]*"|'[^']*')*)\/>/gi;
const TextXDcValue = "text/x-dc";
const HtmlDcDocumentScriptBdataDcScriptPattern = /<script[^>]*\bdata-dc-script\b[^>]*>([\s\S]*?)<\/script>/;
const HtmlDcDocumentScriptStyleTextareaValues = [
  "script",
  "style",
  "textarea",
  "title",
  "xmp",
  "iframe",
  "noembed",
  "noframes",
  "noscript",
];
const HtmlDcDocumentJoin = (elements: Iterable<Element>): string =>
  [...elements]
    .map(
      (element: Element): string =>
        HtmlTagNormalizationFromEntriesValue[element.localName] ??
        (element.localName === "sc-helmet" ? "helmet" : element.localName),
    )
    .join(" ");
const HtmlDcDocumentLocalName = (node?: Node | null): boolean =>
  node?.nodeType === 1 &&
  // nodeType 为 1 的元素才有 localName 与属性。
  (node as Element).localName === "script" &&
// 保持原实现：运行时值形状由上方判断或调用方保证，断言不改变行为。
  (node as Element).hasAttribute("data-dc-script");
const HtmlDcDocumentNextSibling = (node: Node): boolean =>
  HtmlDcDocumentLocalName(node.nextSibling);
const HtmlDcDocumentClosest = (node: Element): boolean => {
  let ancestor: Element | null = node.closest("x-dc");
  for (
    let currentNode: Node | null = node;
    currentNode && currentNode !== ancestor;
    currentNode = currentNode.parentNode
  )
    for (
      let nextSibling: Node | null = currentNode.nextSibling;
      nextSibling;
      nextSibling = nextSibling.nextSibling
    )
      if (
        nextSibling.nodeType !== 3 ||
        (nextSibling.textContent ?? "").trim() !== ""
      )
        return false;
  return !!ancestor;
};
const HtmlDcDocumentItems: DcOffsetCacheEntry[] = [];
function isDcHtmlDocument(source: string): boolean {
  return (
    /<script[^>]*\bsrc\s*=\s*["'](?:\.\/)?support\.js["']/i.test(source) &&
    /<x-dc[\s>]/i.test(source)
  );
}
function expandSelfClosingImports(html: string): string {
  return html.replace(
    HtmlDcDocumentXImportDcImportPattern,
    (matchedText: string, tagName: string, attributes: string): string =>
      `<${tagName}${attributes}></${tagName}>`,
  );
}
function normalizeDcScriptType(source: string): string {
  let document: ParsedDcDocument | null = parseDcHtmlDocument(source);
  if (!document?.jsMatch) return source;
  let index: number = document.jsMatch.index,
    insertAt: number = index + 7,
    tagEnd: number = findHtmlTagEnd(source, index);
  if (
    index < document.templateEnd ||
    tagEnd === -1 ||
    !/[\s/]/.test(source[insertAt] ?? "")
  )
    return source;
  let tagWithoutQuotedValues: string = source
    .slice(insertAt, tagEnd)
    .replace(/"[^"]*"|'[^']*'/g, '""');
  return /\stype\s*=/i.test(tagWithoutQuotedValues)
    ? source
    : source.slice(0, insertAt) +
        ` type="${TextXDcValue}"` +
        source.slice(insertAt);
}
function artboardComponentName(path: string): string {
  return (path.split("/").pop() || path).replace(/\.dc\.html$/, "");
}
function findHtmlTagEnd(source: string, startIndex: number): number {
  let openQuote: string | null = null;
  for (let position: number = startIndex; position < source.length; position++) {
    let character: string = source[position];
    if (openQuote) character === openQuote && (openQuote = null);
    else if (character === '"' || character === "'") openQuote = character;
    else if (character === ">") return position;
  }
  return -1;
}
function findDcScriptStart(source: string, minIndex: number): RegExpExecArray | null {
  let lastScriptIndex = -1;
  for (let scriptTag of source.matchAll(/<script/gi))
    // matchAll 的匹配项一定有 index。
    lastScriptIndex = scriptTag.index!;
  let tagEnd: number = lastScriptIndex < minIndex ? -1 : findHtmlTagEnd(source, lastScriptIndex),
    markerIndex: number = source.search(/data-dc-script/i);
  if (
    tagEnd === -1 ||
    source.indexOf(">", lastScriptIndex) !== tagEnd ||
    markerIndex < lastScriptIndex ||
    markerIndex > tagEnd ||
    !/\sdata-dc-script[\s=/>]/i.test(source.slice(lastScriptIndex, tagEnd + 1)) ||
    !/<\/script>/i.test(source.slice(tagEnd)) ||
    source.lastIndexOf("<\!--", lastScriptIndex) > source.lastIndexOf("-->", lastScriptIndex)
  )
    return null;
  let scriptPattern: RegExp = new RegExp(
    HtmlDcDocumentScriptBdataDcScriptPattern.source,
    "iy",
  );
  scriptPattern.lastIndex = lastScriptIndex;
  let scriptMatch: RegExpExecArray | null = scriptPattern.exec(source),
    textAfterScript: string = source.slice(lastScriptIndex + (scriptMatch?.[0].length ?? 0));
  return scriptMatch && /^\s*(<\/body\s*>\s*)?(<\/html\s*>\s*)?$/i.test(textAfterScript)
    ? scriptMatch
    : null;
}
function isSourceOffsetCompatible(html: string): boolean {
  if (
    /<plaintext[\s/>]/i.test(html) ||
    Object.keys(HtmlTagNormalizationSelectTableTbodyConfig).some(
      (tagName: string): boolean =>
        new RegExp("<" + tagName + "[\\s/>]", "i").test(html),
    )
  )
    return false;
  let countOccurrences = (name: string): number =>
    html.match(new RegExp(name + "[\\s/>]", "gi"))?.length ?? 0;
  return HtmlDcDocumentScriptStyleTextareaValues.every(
    (tagName: string): boolean =>
      countOccurrences("<" + tagName) === countOccurrences("</" + tagName),
  );
}
function sameDcScriptContent(
  xDcElement: Element,
  scriptMatch: RegExpExecArray,
): boolean {
  let normalizeNewlines = (text: string): string =>
      text.replace(
        /\r\n?/g,
        `
`,
      ),
    nextElementSibling: Element | null = xDcElement.nextElementSibling;
  return (
    HtmlDcDocumentLocalName(nextElementSibling) &&
    // 上一个判断已确认 nextElementSibling 是脚本元素。
    normalizeNewlines(nextElementSibling!.textContent ?? "") === normalizeNewlines(scriptMatch[1])
  );
}
function verifyTemplateOffset(
  source: string,
  doc: Document,
  marks: DcOffsetMark[],
): boolean {
  let lowerSource: string = source.toLowerCase(),
    markerTag: string | undefined = [
      "x-dc-offset-mark",
      "x-dc-offset-mark-a",
      "x-dc-offset-mark-b",
    ].find((candidate: string): boolean => !lowerSource.includes(candidate));
  if (markerTag === undefined) return false;
  let markedSource: string = source,
    insertions: { at: number; i: number }[] = marks
      .map(
        (mark: DcOffsetMark, markIndex: number): { at: number; i: number } => ({
          at: mark.at,
          i: markIndex,
        }),
      )
      .sort(
        (left: { at: number; i: number }, right: { at: number; i: number }): number =>
          right.at - left.at,
      );
  for (let insertion of insertions)
    markedSource =
      markedSource.slice(0, insertion.at) +
      "<" +
      markerTag +
      ' data-n="' +
      insertion.i +
      '"></' +
      markerTag +
      ">" +
      markedSource.slice(insertion.at);
  let markedDocument: Document = new DOMParser().parseFromString(markedSource, "text/html");
  if (
    !marks.every((mark: DcOffsetMark, markIndex: number): boolean => {
      let foundMarkers: NodeListOf<Element> = markedDocument.querySelectorAll(
        markerTag + '[data-n="' + markIndex + '"]',
      );
      return foundMarkers.length === 1 && mark.holds(foundMarkers[0]);
    })
  )
    return false;
  for (let marker of markedDocument.querySelectorAll(markerTag))
    marker.remove();
  markedDocument.normalize();
  doc.normalize();
  return markedDocument.documentElement.outerHTML === doc.documentElement.outerHTML;
}
function validateSourceOffset(
  source: string,
  templateStart: number,
  template: string,
  scriptMatch: RegExpExecArray,
  isUnclosed: boolean,
): boolean {
  if (typeof DOMParser === "undefined" || typeof document === "undefined")
    return false;
  let cachedIndex: number = HtmlDcDocumentItems.findIndex(
      (entry: DcOffsetCacheEntry): boolean => entry.src === source,
    ),
    cacheEntry: DcOffsetCacheEntry =
      cachedIndex === -1
        ? {
            src: source,
            ok: checkOffsets(),
          }
        : HtmlDcDocumentItems.splice(cachedIndex, 1)[0];
  HtmlDcDocumentItems.unshift(cacheEntry);
  HtmlDcDocumentItems.length = Math.min(HtmlDcDocumentItems.length, 8);
  return cacheEntry.ok;
  function checkOffsets(): boolean {
    let parseHtml = (html: string): Document =>
        new DOMParser().parseFromString(html, "text/html"),
      sourceDocument: Document = parseHtml(source),
      sourceXDcElements: Element[] = [...sourceDocument.querySelectorAll("x-dc")],
      xDcElements: Element[] = isUnclosed
        ? [
            ...parseHtml(
              source.slice(0, scriptMatch.index) +
                `</x-dc>
` +
                source.slice(scriptMatch.index),
            ).querySelectorAll("x-dc"),
          ]
        : sourceXDcElements;
    if (
      sourceXDcElements.length !== 1 ||
      xDcElements.length !== 1 ||
      !sameDcScriptContent(xDcElements[0], scriptMatch)
    )
      return false;
    let templateElement: HTMLTemplateElement = (document).createElement("template");
    templateElement.innerHTML = toParserHtml(template);
    let parsedElements: Element[] = [...xDcElements[0].querySelectorAll("*")];
    if (
      HtmlDcDocumentJoin(templateElement.content.querySelectorAll("*")) !==
      HtmlDcDocumentJoin(parsedElements)
    )
      return false;
    if (isUnclosed) {
      let sourceElements: Element[] = [...sourceXDcElements[0].querySelectorAll("*")];
      if (
        !HtmlDcDocumentLocalName(sourceElements.at(-1)) ||
        HtmlDcDocumentJoin(sourceElements.slice(0, -1)) !== HtmlDcDocumentJoin(parsedElements)
      )
        return false;
    }
    let state: DcOffsetMark = {
        at: templateStart,
        holds: (node: Element): boolean =>
          node.parentElement?.localName === "x-dc" &&
          node.previousSibling === null,
      },
      otherMarks: DcOffsetMark[] = isUnclosed
        ? [
            {
              at: scriptMatch.index,
              holds: (node: Element): boolean =>
                !!node.closest("x-dc") && HtmlDcDocumentNextSibling(node),
            },
          ]
        : [
            {
              at: templateStart + template.length,
              holds: HtmlDcDocumentClosest,
            },
            {
              at: scriptMatch.index,
              holds: (node: Element): boolean =>
                HtmlDcDocumentNextSibling(node) &&
                node.previousElementSibling?.localName === "x-dc",
            },
          ];
    return verifyTemplateOffset(source, sourceDocument, [state, ...otherMarks]);
  }
}
function parseDcHtmlDocument(source: string): ParsedDcDocument | null;
function parseDcHtmlDocument(source?: string): ParsedDcDocument | null;
function parseDcHtmlDocument(source?: string): ParsedDcDocument | null {
  // 保持原实现：缺失 source 时与原来一样在读取时抛错。
  let xDcStart: number = source!.search(/<x-dc[\s>]/i);
  if (xDcStart === -1) return null;
// 保持原实现：缺失时与原来一样抛错。
  let xDcTagEnd: number = findHtmlTagEnd(source!, xDcStart);
  if (xDcTagEnd === -1) return null;
  let templateStart: number = xDcTagEnd + 1,
// 保持原实现：缺失时与原来一样抛错。
    xDcCloseIndex: number = source!.lastIndexOf("</x-dc>"),
    parseClosedTemplate = (): ParsedDcDocument | null => {
      if (xDcCloseIndex < xDcTagEnd) return null;
      let closedScriptMatch: RegExpExecArray | null = new RegExp(
        HtmlDcDocumentScriptBdataDcScriptPattern.source,
        "i",
// 保持原实现：缺失时与原来一样抛错。
      ).exec(source!);
      return {
// 保持原实现：缺失时与原来一样抛错。
        template: source!.slice(templateStart, xDcCloseIndex),
        templateStart: templateStart,
        templateEnd: xDcCloseIndex,
        unclosed: false,
        js: closedScriptMatch ? closedScriptMatch[1] : "",
        jsMatch: closedScriptMatch,
      };
    },
    // 保持原实现：缺失时与原来一样抛错。
    scriptMatch: RegExpExecArray | null =
      xDcCloseIndex < xDcTagEnd || /<script/i.test(source!.slice(xDcTagEnd, xDcCloseIndex))
        ? findDcScriptStart(source!, xDcTagEnd)
        : null;
  if (!scriptMatch || (xDcCloseIndex >= xDcTagEnd && xDcCloseIndex < scriptMatch.index))
    return parseClosedTemplate();
// 保持原实现：缺失时与原来一样抛错。
  let textAfterTag: string = source!.slice(xDcTagEnd, scriptMatch.index),
    closeIndexInText: number = textAfterTag.lastIndexOf("</x-dc>");
  if (closeIndexInText !== -1) {
// 保持原实现：缺失时与原来一样抛错。
    let closedTemplate: string = source!.slice(templateStart, xDcTagEnd + closeIndexInText);
    return !(textAfterTag.match(/<\/x-dc[\s/>]/gi)?.length === 1) ||
// 保持原实现：缺失时与原来一样抛错。
      !validateSourceOffset(source!, templateStart, closedTemplate, scriptMatch, false)
      ? parseClosedTemplate()
      : {
          template: closedTemplate,
          templateStart: templateStart,
          templateEnd: xDcTagEnd + closeIndexInText,
          unclosed: false,
          js: scriptMatch[1],
          jsMatch: scriptMatch,
        };
  }
  // 保持原实现：缺失时与原来一样抛错。
  let xDcOpenCount: number | undefined = source!
      .slice(0, scriptMatch.index)
      .match(/<x-dc[\s/>]/gi)?.length,
    isInComment: boolean =
      source!.lastIndexOf("<\!--", xDcStart) > source!.lastIndexOf("-->", xDcStart),
    hasStructuralTag: boolean = /<\/head[\s/>]|<body[\s/>]|<\/x-dc[\s/>]/i.test(
      textAfterTag,
    ),
    shouldFallBack: boolean =
      xDcOpenCount !== 1 || isInComment || hasStructuralTag || !isSourceOffsetCompatible(textAfterTag),
// 保持原实现：缺失时与原来一样抛错。
    unclosedTemplate: string = source!.slice(templateStart, scriptMatch.index);
  return shouldFallBack ||
// 保持原实现：缺失时与原来一样抛错。
    !validateSourceOffset(source!, templateStart, unclosedTemplate, scriptMatch, true)
    ? parseClosedTemplate()
    : {
        template: unclosedTemplate,
        templateStart: templateStart,
        templateEnd: scriptMatch.index,
        unclosed: true,
        js: scriptMatch[1],
        jsMatch: scriptMatch,
      };
}
function sameDcTemplate(current: string, previous?: string): boolean {
  if (current === previous) return true;
  if (previous === undefined) return false;
  let currentDocument: ParsedDcDocument | null = parseDcHtmlDocument(current),
    previousDocument: ParsedDcDocument | null = parseDcHtmlDocument(previous);
  return (
    currentDocument != null &&
    previousDocument != null &&
    currentDocument.template === previousDocument.template &&
    currentDocument.js === previousDocument.js
  );
}
function replaceDcTemplate(
  source: string,
  document: ParsedDcDocument,
  template: string,
): string {
  return document.unclosed && template === document.template
    ? source
    : source.slice(0, document.templateStart) +
        template +
        (document.unclosed
          ? `</x-dc>
`
          : "") +
        source.slice(document.templateEnd);
}
export {
  artboardComponentName,
  expandSelfClosingImports,
  findDcScriptStart,
  findHtmlTagEnd,
  HtmlDcDocumentClosest,
  HtmlDcDocumentItems,
  HtmlDcDocumentJoin,
  HtmlDcDocumentLocalName,
  HtmlDcDocumentNextSibling,
  HtmlDcDocumentScriptBdataDcScriptPattern,
  HtmlDcDocumentScriptStyleTextareaValues,
  HtmlDcDocumentXImportDcImportPattern,
  isDcHtmlDocument,
  isSourceOffsetCompatible,
  normalizeDcScriptType,
  parseDcHtmlDocument,
  replaceDcTemplate,
  sameDcScriptContent,
  sameDcTemplate,
  SupportJsValue,
  TextXDcValue,
  validateSourceOffset,
  verifyTemplateOffset,
};
