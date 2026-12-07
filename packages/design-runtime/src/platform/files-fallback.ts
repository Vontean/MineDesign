/** Restored application module; prepare first, initialize in original order. */
import { truncateUtf16Safely } from "./comments";
import type { DocumentState } from "./database-document-store";

/** 文件模式启动结果中本模块用到的字段。 */
interface FilesBootResult {
  origin: string;
  state: { title?: unknown };
  error?: string;
  indexFound?: boolean;
  skipped?: string[];
}

const escapeErrorHtml = (text: string): string =>
  text.replace(
    /[&<>"'{]/g,
    (character: string) =>
      "&#" + String(character.charCodeAt(0)) + ";",
  );
const CANVAS_LOAD_ERROR_TITLE = "Couldn\u2019t load this canvas";
const SKIPPED_FILE_NAME_PATTERN = /^[A-Za-z0-9._-]{1,40}$/;
const EMPTY_FILES_FALLBACK_CONTENT = {
  title: "",
  readme: "",
  readmeMeta: "",
  css: "",
  js: "",
  emulator: false,
};
const unavailableFilesCache = {
  read: () => null,
  write: () => false,
  clear() {},
};
const SHARED_RUNTIME_SAVE_REASON =
  "This canvas is served from the shared Design runtime. Saving from the page isn\u2019t available yet; it opens here for viewing only.";
function createCanvasErrorState(
  failureReason: string,
  messagePrefix = "The canvas could not be opened",
): DocumentState {
  return createErrorDocumentState(
    CANVAS_LOAD_ERROR_TITLE,
    messagePrefix + " (" + failureReason + ").",
  );
}
function createErrorDocumentState(
  title: string,
  message: string,
): DocumentState {
  let html =
    `<!doctype html>
<html>
<head>
<meta charset="utf-8">
<script src="./support.js"><\/script>
</head>
<body>
<x-dc>
<helmet>
<style>body { margin: 0; background: #faf9f5; font-family: system-ui, sans-serif; color: #141413; }</style>
</helmet>
<div style="padding: 56px 64px; max-width: 720px">
<h1 style="margin: 0 0 16px 0; font-size: 32px; font-weight: 600">` +
    escapeErrorHtml(title) +
    `</h1>
<p style="margin: 0; font-size: 16px; line-height: 1.55; color: #5e5d59">` +
    escapeErrorHtml(message) +
    `</p>
</div>
</x-dc>
</body>
</html>
`;
  return {
    title: title,
    content: {
      files: {
        "Main.dc.html": html,
        "canvas.json": JSON.stringify({
          artboards: [
            {
              file: "Main.dc.html",
              x: 0,
              y: 0,
              w: 880,
              h: 360,
            },
          ],
        }),
      },
    },
    comments: [],
  };
}
function readBootstrapTitle(embeddedState: { title?: unknown }): string | undefined {
  let title = embeddedState.title;
  return typeof title == "string" && title.length > 0
    ? truncateUtf16Safely(title, 200)
    : undefined;
}
function createStaticWritableCache(cachedValue?: string) {
  return {
    read: () => cachedValue,
    write: () => true,
    clear() {},
  };
}
function createFilesFallbackDocument(bootResult: FilesBootResult) {
  let state: DocumentState | { title?: unknown } =
      bootResult.origin === "failed"
        ? createCanvasErrorState(bootResult.error ?? "")
        : bootResult.state,
    skipped: string[] = bootResult.skipped ?? [],
    displayedSkippedFiles = skipped
      .filter(
        (fileName: string) => SKIPPED_FILE_NAME_PATTERN.test(fileName),
      )
      .slice(0, 5),
    readOnlyReason =
      bootResult.origin === "failed"
        ? "This canvas couldn\u2019t be loaded."
        : (bootResult.origin === "demo" && bootResult.indexFound === true
            ? SHARED_RUNTIME_SAVE_REASON +
              " This is the demo canvas: the canvas\u2019s own design.json couldn\u2019t be used (" +
              truncateUtf16Safely(bootResult.error ?? "", 300) +
              ")."
            : SHARED_RUNTIME_SAVE_REASON) +
          (skipped.length > 0
            ? " " +
              String(skipped.length) +
              " listed file" +
              (skipped.length > 1 ? "s" : "") +
              " couldn\u2019t be loaded" +
              (displayedSkippedFiles.length > 0
                ? " (" +
                  displayedSkippedFiles.join(", ") +
                  (skipped.length > displayedSkippedFiles.length
                    ? ", \u2026"
                    : "") +
                  ")"
                : "") +
              "."
            : "");
  return {
    options: {
      embeddedState: state,
      pageParts: EMPTY_FILES_FALLBACK_CONTENT,
      roFlag: createStaticWritableCache(readOnlyReason),
      stash: unavailableFilesCache,
      canPublish: true,
    },
    title: readBootstrapTitle(state),
  };
}
function logFilesBootstrapError(bootResult: FilesBootResult) {
  bootResult.error !== undefined &&
    (bootResult.origin === "failed" || bootResult.indexFound === true) &&
    console.warn("design (files mode): " + bootResult.error);
  let { options: fallbackOptions, title: title } =
    createFilesFallbackDocument(bootResult);
  title !== undefined && ((document).title = title);
  return fallbackOptions;
}
export {
  CANVAS_LOAD_ERROR_TITLE,
  createCanvasErrorState,
  createErrorDocumentState,
  createFilesFallbackDocument,
  createStaticWritableCache,
  EMPTY_FILES_FALLBACK_CONTENT,
  escapeErrorHtml,
  logFilesBootstrapError,
  readBootstrapTitle,
  SHARED_RUNTIME_SAVE_REASON,
  SKIPPED_FILE_NAME_PATTERN,
  unavailableFilesCache,
};
