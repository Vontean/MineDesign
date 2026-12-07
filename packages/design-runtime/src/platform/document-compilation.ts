/** Restored application module; prepare first, initialize in original order. */
import { buildColorModeScript, cdsRootAttributes } from "./document-theme";

/** 编译页面所需的分片；存储侧以 Record 传入，字段由编译流程保证。 */
interface CompiledPageParts {
  title: string;
  capabilities?: string;
  readme: string;
  readmeMeta: string;
  css: string;
  js: string;
  emulator: boolean;
  emulatorShim?: string;
  colorMode?: string;
  [key: string]: unknown;
}

const documentDataElementId = "appifact-doc";
const documentAppElementId = "appifact-app";
const documentStyleElementId = "appifact-style";
const documentModeElementId = "appifact-mode";
const emulatorShimMetaName: string = ["appifact", "emulator", "shim"].join("-");
const capabilityMetaName = "appifact-capabilities";
const defaultCapabilitiesJson = '{"self":{}}';
const maxCompiledDocumentBytes = 16 * 1024 * 1024;
const deferThumbnailAttribute = "data-thumb-defer";
const DbValue = "db";
function emulatorBuildMetaName() {
  return ["appifact", "emulator", "build"].join("-");
}
function escapeHtmlAttribute(attribute: string): string {
  return attribute
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll('"', "&quot;");
}
function escapeHtmlComment(comment: string): string {
  return comment
    .replaceAll("-->", "--\u200B>")
    .replaceAll("--!>", "--\u200B!>");
}
function safeInlineJson(jsonValue: unknown): string {
  return JSON.stringify(jsonValue).replaceAll("<", "\\u003c");
}
function buildDocumentHtmlAttributes(
  serializedCapabilities: string,
): string {
  return (
    'lang="en" ' +
    cdsRootAttributes +
    (hasDatabaseCapability(serializedCapabilities) ? " " + deferThumbnailAttribute : "")
  );
}
function compileArtifactDocument(
  pageParts: Record<string, unknown>,
  serializedDocument?: string,
): string {
  // pageParts 来自 readCompiledPageParts 或调用方提供的同形 Record，按已确认的字段类型读取。
  return [
    "<!doctype html>",
    "<html " +
      buildDocumentHtmlAttributes(
        (pageParts as CompiledPageParts).capabilities ?? defaultCapabilitiesJson,
      ) +
      ">",
    "<head>",
    '<meta charset="utf-8">',
    "<title>" + escapeHtmlAttribute((pageParts as CompiledPageParts).title) + "</title>",
    "<\!-- README",
    escapeHtmlComment((pageParts as CompiledPageParts).readme),
    "-->",
    '<meta name="README" content="' +
      escapeHtmlAttribute((pageParts as CompiledPageParts).readmeMeta) +
      '">',
    '<meta name="' +
      capabilityMetaName +
      '" content="' +
      escapeHtmlAttribute((pageParts as CompiledPageParts).capabilities ?? defaultCapabilitiesJson) +
      '">',
    ...((pageParts as CompiledPageParts).emulator
      ? [
          '<meta name="' +
            emulatorBuildMetaName() +
            '" content="unshippable">',
        ]
      : []),
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    '<script id="' +
      documentModeElementId +
      '">' +
      buildColorModeScript((pageParts as CompiledPageParts).colorMode) +
      "<\/script>",
    ...((pageParts as CompiledPageParts).emulator && (pageParts as CompiledPageParts).emulatorShim !== undefined
      ? [
          '<script id="' + emulatorShimMetaName + '">',
          (pageParts as CompiledPageParts).emulatorShim,
          "<\/script>",
        ]
      : []),
    '<style id="' + documentStyleElementId + '">',
    (pageParts as CompiledPageParts).css,
    "</style>",
    "</head>",
    "<body>",
    '<div id="root"></div>',
    ...(serializedDocument !== undefined
      ? [
          '<script type="application/json" id="' +
            documentDataElementId +
            '">',
          serializedDocument,
          "<\/script>",
        ]
      : []),
    '<script id="' + documentAppElementId + '">',
    (pageParts as CompiledPageParts).js,
    "<\/script>",
    "</body>",
    "</html>",
    "",
  ].join(`
`);
}
function readEmbeddedDocument(
  document: Document,
): Record<string, unknown> | undefined {
  let dataElement = document.getElementById(documentDataElementId);
  if (dataElement)
    try {
      return JSON.parse(dataElement.textContent ?? "");
    } catch {
      return;
    }
}
function readCompiledPageParts(document: Document): CompiledPageParts {
  let scriptElement = document.getElementById(documentAppElementId),
    styleElement = document.getElementById(documentStyleElementId);
  if (!scriptElement || !styleElement)
    throw new Error(
      "page anatomy missing (#" +
        documentAppElementId +
        " / #" +
        documentStyleElementId +
        ") \u2014 this page was not assembled by the appifact compile step, so it cannot safely re-render itself.",
    );
  let readme = "";
  for (let headNode of Array.from(document.head.childNodes))
    if (headNode.nodeType === 8) {
      // nodeType 8 是注释节点，因此可以读 data。
      let commentText = (headNode as Comment).data;
      if (
        commentText.startsWith(` README
`) &&
        commentText.endsWith(`
`)
      ) {
        readme = commentText.slice(8, -1);
        break;
      }
    }
  let readmeMeta =
      document.querySelector('meta[name="README"]')?.getAttribute("content") ??
      "",
    isEmulator: boolean =
      document.querySelector(
        'meta[name="' + emulatorBuildMetaName() + '"]',
      ) !== null,
    emulatorShimElement = document.getElementById(emulatorShimMetaName),
    trimSurroundingNewlines = (sourceText?: string | null): string => {
      let text: string = sourceText ?? "";
      return text.startsWith(`
`) &&
        text.endsWith(`
`)
        ? text.slice(1, -1)
        : text;
    },
    serializedCapabilities: string =
      document
        .querySelector('meta[name="' + capabilityMetaName + '"]')
        ?.getAttribute("content") ?? defaultCapabilitiesJson,
    colorModeScript: string =
      document.getElementById(documentModeElementId)?.textContent ?? "",
    explicitColorMode: string | undefined = ["light", "dark"].find(
      (mode: string): boolean =>
        colorModeScript === buildColorModeScript(mode),
    );
  return {
    title: document.querySelector("title")?.textContent ?? "",
    capabilities: serializedCapabilities,
    readme: readme,
    readmeMeta: readmeMeta,
    css: trimSurroundingNewlines(styleElement.textContent),
    js: trimSurroundingNewlines(scriptElement.textContent),
    emulator: isEmulator,
    emulatorShim: isEmulator && emulatorShimElement ? trimSurroundingNewlines(emulatorShimElement.textContent) : undefined,
    ...(explicitColorMode !== undefined
      ? {
          colorMode: explicitColorMode,
        }
      : {}),
  };
}
function detectDocumentStorageMode(
  document: Document,
): "db" | "page" | "files" {
  let serializedCapabilities: string =
    document
      .querySelector('meta[name="' + capabilityMetaName + '"]')
      ?.getAttribute("content") ?? "";
  return hasDatabaseCapability(serializedCapabilities)
    ? "db"
    : document.getElementById(documentDataElementId) !== null
      ? "page"
      : "files";
}
function hasDatabaseCapability(serializedCapabilities: string): boolean {
  try {
    let capabilities: unknown = JSON.parse(serializedCapabilities);
    return (
      typeof capabilities == "object" &&
      capabilities !== null &&
      Object.hasOwn(capabilities, DbValue)
    );
  } catch {
    return false;
  }
}
export {
  buildDocumentHtmlAttributes,
  capabilityMetaName,
  compileArtifactDocument,
  DbValue,
  defaultCapabilitiesJson,
  deferThumbnailAttribute,
  detectDocumentStorageMode,
  documentAppElementId,
  documentDataElementId,
  documentModeElementId,
  documentStyleElementId,
  emulatorBuildMetaName,
  emulatorShimMetaName,
  escapeHtmlAttribute,
  escapeHtmlComment,
  hasDatabaseCapability,
  maxCompiledDocumentBytes,
  readCompiledPageParts,
  readEmbeddedDocument,
  safeInlineJson,
};
