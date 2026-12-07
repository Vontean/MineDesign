/** Restored application module; prepare first, initialize in original order. */
import { sendStaggeredAnalytics } from "./health-and-analytics";
import { isLoadingArtboardHtml } from "./design-document-adapter";
import { isArtboardFile } from "./file-content";

const DESIGN_OPEN_METRIC_EVENTS: { opened: string; tokens: string; bundle: string; use: { low: string; mid: string; high: string; }; } = {
  opened: "frame_design_opened",
  tokens: "frame_design_ds_tokens",
  bundle: "frame_design_ds_bundle",
  use: {
    low: "frame_design_ds_use_low",
    mid: "frame_design_ds_use_mid",
    high: "frame_design_ds_use_high",
  },
};
const DESIGN_SYSTEM_MID_USAGE_RATIO = 0.1;
const DESIGN_SYSTEM_HIGH_USAGE_RATIO = 0.3;
const NON_CONTENT_HTML_TAGS = new Set([
  "html",
  "head",
  "body",
  "x-dc",
  "link",
  "meta",
  "title",
  "base",
  "br",
  "wbr",
  "script",
  "style",
  "helmet",
]);
const OPAQUE_HTML_TAGS = new Set(["script", "style", "helmet", "svg"]);
const MAX_TELEMETRY_TAGS = 2e3;
const GLOBAL_COMPONENT_ATTRIBUTE_PATTERN = /\scomponent-from-global-scope\s*=\s*"([^"]*)"/i;
const IMPORT_FROM_ATTRIBUTE_PATTERN = /\sfrom\s*=/i;
const COMPONENT_BUNDLE_PATH_PATTERN = /(?:^|[-/])components\.m?js$|(?:^|\/)ds\/[^/]+\/.+\.m?js$/i;
const DESIGN_SYSTEM_METADATA_PATTERN = /(?:^|\/)design-system\.json$/i;
const isAsciiLetterCode = (characterCode: number): boolean =>
  (characterCode | 32) >= 97 && (characterCode | 32) <= 122;
const isHtmlTagNameCode = (characterCode: number): boolean =>
  isAsciiLetterCode(characterCode) || (characterCode >= 48 && characterCode <= 57) || characterCode === 45;
const lowercaseAsciiCode = (characterCode: number): number =>
  characterCode >= 65 && characterCode <= 90 ? characterCode + 32 : characterCode;
function findHtmlClosingTag(
  html: string,
  tagName: string,
  startOffset: number,
): number {
  for (
    let closingTagOffset: number = startOffset;
    (closingTagOffset = html.indexOf("</", closingTagOffset)) !== -1;
    closingTagOffset += 2
  ) {
    let tagNameIndex = 0;
    for (
      ;
      tagNameIndex < tagName.length &&
      lowercaseAsciiCode(html.charCodeAt(closingTagOffset + 2 + tagNameIndex)) ===
        tagName.charCodeAt(tagNameIndex);

    )
      tagNameIndex++;
    if (
      tagNameIndex === tagName.length &&
      !isHtmlTagNameCode(html.charCodeAt(closingTagOffset + 2 + tagNameIndex))
    )
      return closingTagOffset;
  }
  return html.length;
}
function scanHtmlStartTags(
  html: string,
  onTag: (tagName: string, attributes: string) => void,
): void {
  let length: number = html.length,
    offset = 0;
  for (; (offset = html.indexOf("<", offset)) !== -1; ) {
    if (html.startsWith("!--", offset + 1)) {
      let commentEnd = html.indexOf("-->", offset + 4);
      offset = commentEnd === -1 ? length : commentEnd + 3;
      continue;
    }
    let tagNameEnd = offset + 1;
    if (tagNameEnd >= length || !isAsciiLetterCode(html.charCodeAt(tagNameEnd))) {
      offset = tagNameEnd;
      continue;
    }
    for (; tagNameEnd < length && isHtmlTagNameCode(html.charCodeAt(tagNameEnd)); )
      tagNameEnd++;
    let tagName = html.slice(offset + 1, tagNameEnd).toLowerCase(),
      tagEnd = tagNameEnd;
    for (let quoteCode = 0; tagEnd < length; tagEnd++) {
      let characterCode = html.charCodeAt(tagEnd);
      if (quoteCode !== 0) characterCode === quoteCode && (quoteCode = 0);
      else if (characterCode === 34 || characterCode === 39) quoteCode = characterCode;
      else if (characterCode === 62) break;
    }
    if (tagEnd >= length) return;
    NON_CONTENT_HTML_TAGS.has(tagName) ||
      onTag(tagName, html.slice(tagNameEnd, tagEnd));
    offset = tagEnd + 1;
    OPAQUE_HTML_TAGS.has(tagName) &&
      html.charCodeAt(tagEnd - 1) !== 47 &&
      (offset = findHtmlClosingTag(html, tagName, offset));
  }
}
function countDesignSystemImportTags(html: string): {
  mounts: number;
  elements: number;
} {
  let importCount = 0,
    contentTagCount = 0;
  scanHtmlStartTags(html, (tagName: string, attributes: string) => {
    contentTagCount++;
    if (tagName !== "x-import") return;
    let normalizedAttributes = attributes.replace(/'[^']*'/g, "''"),
      componentMatch = GLOBAL_COMPONENT_ATTRIBUTE_PATTERN.exec(normalizedAttributes);
    componentMatch &&
      componentMatch[1].includes(".") &&
      !componentMatch[1].includes("{{") &&
      !IMPORT_FROM_ATTRIBUTE_PATTERN.test(normalizedAttributes.replace(/"[^"]*"/g, '""')) &&
      importCount++;
  });
  return {
    mounts: importCount,
    elements: contentTagCount,
  };
}
function classifyDesignSystemUsage(
  imports: number,
  contentTags: number,
): "low" | "mid" | "high" {
  let ratio = contentTags > 0 ? imports / contentTags : 0;
  return ratio >= DESIGN_SYSTEM_HIGH_USAGE_RATIO
    ? "high"
    : ratio >= DESIGN_SYSTEM_MID_USAGE_RATIO
      ? "mid"
      : "low";
}
function computeDesignOpenMetricEvents({
  files: files,
  published: published,
  designSystems: designSystems,
}: {
  files: Record<string, string>;
  published: string[];
  designSystems: number;
}): string[] {
  let events = [DESIGN_OPEN_METRIC_EVENTS.opened];
  designSystems > 0 && events.push(DESIGN_OPEN_METRIC_EVENTS.tokens);
  [
    ...Object.keys(files).filter(
      (filePath: string) => !isArtboardFile(filePath),
    ),
    ...published,
  ].some(
    (filePath: string) =>
      COMPONENT_BUNDLE_PATH_PATTERN.test(filePath) ||
      DESIGN_SYSTEM_METADATA_PATTERN.test(filePath),
  ) && events.push(DESIGN_OPEN_METRIC_EVENTS.bundle);
  let importCount = 0,
    contentTagCount = 0;
  for (let [filePath, fileHtml] of Object.entries(files)) {
    if (
      !isArtboardFile(filePath) ||
      isLoadingArtboardHtml(fileHtml)
    )
      continue;
    let counts = countDesignSystemImportTags(fileHtml);
    importCount += counts.mounts;
    contentTagCount += counts.elements;
  }
  importCount > 0 &&
    events.push(
      DESIGN_OPEN_METRIC_EVENTS.use[classifyDesignSystemUsage(importCount, contentTagCount)],
    );
  return events;
}
/** 设计指标读取的文档接口。 */
interface DesignMetricDocument {
  loadState(): string;
  subscribeLoad(listener: () => void): () => void;
  subscribe(listener: () => void): () => void;
  content(): { files: Record<string, string> };
}
function whenDocumentLive(
  doc: DesignMetricDocument,
  onLive: () => void,
): void {
  if (doc.loadState() === "live") return onLive();
  let fired = false,
    unsubscribe: () => void = doc.subscribeLoad(() => {
      fired ||
        doc.loadState() !== "live" ||
        ((fired = true), unsubscribe(), onLive());
    });
}
function whenPublishedBoardsReady(
  doc: DesignMetricDocument,
  onReady: () => void,
  timeoutMs = 1e4,
  browserRuntime: typeof globalThis = globalThis,
): void {
  let callSafely = () => {
    try {
      onReady();
    } catch {}
  };
  whenDocumentLive(doc, () => {
    let didNotify = false,
      unsubscribe = () => {},
      readyTimer: ReturnType<typeof setTimeout> | undefined,
      fallbackTimer: ReturnType<typeof setTimeout> | undefined,
      notifyReady = () => {
        didNotify ||
          ((didNotify = true),
          unsubscribe(),
          browserRuntime.clearTimeout(readyTimer),
          browserRuntime.clearTimeout(fallbackTimer),
          typeof browserRuntime.requestIdleCallback == "function"
            ? browserRuntime.requestIdleCallback(callSafely, {
                timeout: timeoutMs,
              })
            : browserRuntime.setTimeout(callSafely, 0));
      },
      readArtboardReadiness = () => {
        try {
          let hasArtboards = false;
          for (let [filePath, fileHtml] of Object.entries(
            doc.content().files,
          ))
            if (isArtboardFile(filePath)) {
              if (isLoadingArtboardHtml(fileHtml))
                return "loading";
              hasArtboards = true;
            }
          return hasArtboards ? "in" : "none";
        } catch {
          return "in";
        }
      },
      scheduleReadinessCheck = (readyDelayMs?: number) => {
        if (didNotify) return;
        browserRuntime.clearTimeout(readyTimer);
        let readiness = readArtboardReadiness();
        readiness !== "none" &&
          ((fallbackTimer ??= browserRuntime.setTimeout(notifyReady, timeoutMs)),
          (readyTimer =
            readiness === "in"
              ? browserRuntime.setTimeout(notifyReady, readyDelayMs)
              : undefined));
      };
    unsubscribe = doc.subscribe(() => scheduleReadinessCheck(MAX_TELEMETRY_TAGS));
    scheduleReadinessCheck(0);
  });
}
function reportDesignOpened(
  doc: DesignMetricDocument,
  openOptions: { canWrite?: boolean; capture?: boolean; embedded?: boolean },
  published: () => { published: string[]; designSystems: number },
  designSystems: (eventName: string) => void,
  browserRuntime: typeof globalThis = globalThis,
): void {
  try {
    if (!openOptions.canWrite || openOptions.capture || openOptions.embedded) return;
    whenPublishedBoardsReady(
      doc,
      () =>
        sendStaggeredAnalytics(
          computeDesignOpenMetricEvents({
            files: doc.content().files,
            ...published(),
          }),
          designSystems,
          browserRuntime,
        ),
      undefined,
      browserRuntime,
    );
  } catch {}
}
export {
  classifyDesignSystemUsage,
  COMPONENT_BUNDLE_PATH_PATTERN,
  computeDesignOpenMetricEvents,
  countDesignSystemImportTags,
  DESIGN_OPEN_METRIC_EVENTS,
  DESIGN_SYSTEM_HIGH_USAGE_RATIO,
  DESIGN_SYSTEM_METADATA_PATTERN,
  DESIGN_SYSTEM_MID_USAGE_RATIO,
  findHtmlClosingTag,
  GLOBAL_COMPONENT_ATTRIBUTE_PATTERN,
  IMPORT_FROM_ATTRIBUTE_PATTERN,
  isAsciiLetterCode,
  isHtmlTagNameCode,
  lowercaseAsciiCode,
  MAX_TELEMETRY_TAGS,
  NON_CONTENT_HTML_TAGS,
  OPAQUE_HTML_TAGS,
  reportDesignOpened,
  scanHtmlStartTags,
  whenDocumentLive,
  whenPublishedBoardsReady,
};
