/** Restored application module; prepare first, initialize in original order. */
/** CSS Custom Highlight API 的入口；不支持时由调用方返回 null。 */
interface FindHighlightApi {
  highlights: HighlightRegistry;
  Highlight: typeof Highlight;
  CSSStyleSheet: typeof CSSStyleSheet;
}

var findHighlightName: string;
var activeFindHighlightName: string;
var findHighlightStyles: string;
var findHighlightStylesheetCache: WeakMap<Document, CSSStyleSheet>;
function getFindHighlightApi(document: Document): FindHighlightApi | null {
  let defaultView = document.defaultView,
    value = defaultView?.CSS?.highlights;
  return !defaultView ||
    !value ||
    typeof defaultView.Highlight != "function" ||
    typeof defaultView.CSSStyleSheet != "function"
    ? null
    : {
        highlights: value,
        Highlight: defaultView.Highlight,
        CSSStyleSheet: defaultView.CSSStyleSheet,
      };
}
function adoptFindStylesheet(
  document: Document,
  stylesheet: CSSStyleSheet,
): void {
  if (!document.adoptedStyleSheets.includes(stylesheet))
    try {
      document.adoptedStyleSheets.push(stylesheet);
    } catch {
      document.adoptedStyleSheets = [
        ...document.adoptedStyleSheets,
        stylesheet,
      ];
    }
}
function unadoptFindStylesheet(
  document: Document,
  stylesheet: CSSStyleSheet,
): void {
  let value = document.adoptedStyleSheets.indexOf(stylesheet);
  if (value !== -1)
    try {
      document.adoptedStyleSheets.splice(value, 1);
    } catch {
      document.adoptedStyleSheets = document.adoptedStyleSheets.filter(
        (stylesheetCandidate: CSSStyleSheet): boolean => stylesheetCandidate !== stylesheet,
      );
    }
}
function applyFindHighlights(
  document: Document,
  ranges: Array<Range | StaticRange>,
  activeRange: Range | StaticRange | null,
): boolean {
  let value = getFindHighlightApi(document);
  if (value === null) return false;
  let entry = findHighlightStylesheetCache.get(document);
  entry === undefined &&
    ((entry = new value.CSSStyleSheet()),
    entry.replaceSync(findHighlightStyles),
    findHighlightStylesheetCache.set(document, entry));
  adoptFindStylesheet(document, entry);
  value.highlights.set(
    findHighlightName,
    new value.Highlight(
      ...ranges.filter((range: Range | StaticRange): boolean => range !== activeRange),
    ),
  );
  activeRange === null
    ? value.highlights.delete(activeFindHighlightName)
    : value.highlights.set(
        activeFindHighlightName,
        new value.Highlight(activeRange),
      );
  return true;
}
function clearFindHighlights(document: Document): void {
  let value = getFindHighlightApi(document);
  value?.highlights.delete(findHighlightName);
  value?.highlights.delete(activeFindHighlightName);
  let entry = findHighlightStylesheetCache.get(document);
  entry !== undefined &&
    (unadoptFindStylesheet(document, entry),
    findHighlightStylesheetCache.delete(document));
}
export {
  activeFindHighlightName,
  adoptFindStylesheet,
  applyFindHighlights,
  clearFindHighlights,
  findHighlightName,
  findHighlightStyles,
  findHighlightStylesheetCache,
  getFindHighlightApi,
  unadoptFindStylesheet,
};
export function installFindHighlights(): () => void {
  return () => {
    findHighlightName = "mc-find";
    activeFindHighlightName = "mc-find-active";
    findHighlightStyles = `::highlight(${findHighlightName}) { background-color: rgb(255 213 0); color: #000; } ::highlight(${activeFindHighlightName}) { background-color: rgb(255 150 50); color: #000; }`;
    findHighlightStylesheetCache = new WeakMap();
  };
}
