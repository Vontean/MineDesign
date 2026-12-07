/** 单文件 HTML 导出：挑选画板、把画板打成自包含页面并加上静态副本。 */
import { normalizeDcScriptType } from "../editor/html/dc-document";
import { escapeHtml, escapeHtmlAttributeValue } from "../editor/html/escaping";
import { createExportAssetResolver, exportMimeForPath, type ExportLibraries } from "./asset-resolver";
import { maxExportFileBytes } from "../platform/host-downloads";
import { exportBaseFileName, sanitizeExportFileName } from "../editor/capture/file-names";
import { createFontAwareExportResolver } from "./font-usage";
import { artboardsInReadingOrder } from "./reading-order";
import { bundleStandaloneDesignHtml, decodeBinaryBase64, redactProjectServeAccessToken, type TemplateResource } from "./standalone-html";
import { prepareStaticArtboardExport } from "./static-artboard";
import { artboardRadiusCss, designPageId } from "../platform/file-content";
import type { ExportAsset, ExportAssetResolver, FontDescriptor } from "../contracts/fonts";

/** 单个导出文件（设计文件）字节上限；由 install 从宿主下载模块取值。 */
export var designExportRuntimeSource: number;
const exportImageFilenamePattern = /\.(png|jpe?g|gif|webp|avif|bmp|svg)$/i;
const exportBlobPathPattern = /(?:^|\/)(_blob\/[0-9a-f]{32})$/;
const exportedCanvasOverviewFilename = "__design-canvas__.html";

/** 导出时用到的画板字段。 */
export interface HtmlExportArtboard {
  file: string;
  title?: string;
  w: number;
  h: number;
  frameless?: boolean;
  page?: string;
  radius?: number | string;
}

/** 画板所在页面。 */
export interface HtmlExportPage {
  id: string;
}

/** 画板清单与页面表。 */
export interface HtmlExportManifest {
  artboards: readonly HtmlExportArtboard[];
  pages?: readonly HtmlExportPage[];
}

/** 单文件 HTML 导出的输入。`read`、`fetchBlob` 与 `paths` 提供项目文件。 */
export interface HtmlExportInput extends HtmlExportManifest {
  kind: "canvas" | "project";
  title: string;
  /** 聚焦的画板；不在清单里时报错。 */
  open?: string;
  paths: readonly string[];
  read(path: string): Promise<string | undefined>;
  fetchBlob?(path: string): Promise<Response>;
  assets: ExportLibraries;
  importerReady?: boolean;
  fontLoads?: FontDescriptor[];
}

/** 单文件 HTML 导出的结果。 */
export interface HtmlExportResult {
  filename: string;
  blob: Blob;
  bytes: number;
  warnings: string[];
}

/** 单文件 HTML 导出的选项。 */
export interface HtmlExportOptions {
  signal?: AbortSignal;
}

/** 单文件导出失败的原因码。 */
export type ExportHtmlErrorCode = "empty" | "timeout" | "blocked" | "too_large" | "not_loaded";

/** 单文件导出失败；`code` 是给调用方判断的原因码，`message` 是技术原因。 */
export class ExportHtmlError extends Error {
  code: ExportHtmlErrorCode;
  constructor(code: ExportHtmlErrorCode, cause: string) {
    super(cause);
    this.code = code;
    this.name = "ExportHtmlError";
  }
}

/**
 * 按聚焦画板或页面挑选要导出的画板。
 * 有聚焦画板时只返回它；否则返回该页面里所有非无边框画板。
 */
export function selectHtmlExportArtboards(
  manifest: HtmlExportManifest,
  pageId?: string,
  focusedFile?: string | null,
): { artboards: HtmlExportArtboard[]; open?: string } {
  let value =
    focusedFile === null
      ? undefined
      : manifest.artboards.find(
          (artboard: HtmlExportArtboard) => artboard.file === focusedFile,
        );
  return value !== undefined
    ? {
        artboards: [value],
        open: value.file,
      }
    : {
        artboards: manifest.artboards.filter(
          (artboard: HtmlExportArtboard) =>
            designPageId(artboard, manifest.pages) === pageId &&
            !artboard.frameless,
        ),
      };
}

/** 整个画布的概览页：每块画板一个 iframe，按阅读顺序排列。 */
export function exportedCanvasOverviewHtml(
  title: string,
  manifest: HtmlExportManifest,
): string {
  let value = artboardsInReadingOrder(manifest.artboards).map(
    (artboard: HtmlExportArtboard) => {
      let artboardTitleText =
          artboard.title ?? exportBaseFileName(artboard.file),
        width = Math.max(1, Math.round(artboard.w)),
        height = Math.max(1, Math.round(artboard.h)),
        radius = artboardRadiusCss(artboard.radius);
      return (
        '<section class="board"><h2>' +
        escapeHtml(artboardTitleText) +
        '</h2><iframe src="' +
        escapeHtmlAttributeValue(encodeURI(artboard.file)) +
        '" title="' +
        escapeHtmlAttributeValue(artboardTitleText) +
        '" width="' +
        String(width) +
        '" height="' +
        String(height) +
        '" loading="eager" style="width:' +
        String(width) +
        "px;height:" +
        String(height) +
        "px" +
        (radius === undefined ? "" : ";border-radius:" + radius) +
        '"></iframe></section>'
      );
    },
  ).join(`
`);
  return [
    "<!DOCTYPE html>",
    '<html lang="en">',
    "<head>",
    '<meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    "<title>" + escapeHtml(title) + "</title>",
    "<style>",
    'html{background:#f5f4ef;color:#1f1e1d;font:14px/1.4 system-ui,-apple-system,"Segoe UI",sans-serif}',
    "body{margin:0;padding:48px;display:flex;flex-direction:column;align-items:flex-start;gap:48px}",
    ".board h2{margin:0 0 12px;font-size:13px;font-weight:500;color:#6b6a68}",
    ".board iframe{display:block;border:0;background:#fff;box-shadow:0 1px 3px rgba(0,0,0,.12)}",
    "</style>",
    "</head>",
    "<body>",
    value,
    "</body>",
    "</html>",
    "",
  ].join(`
`);
}

/** 单文件导出的文件名：设计标题（或文件名），有画板标题时附在后面，最长 120 个字符。 */
export function standaloneExportFilename(
  title: string,
  file: string,
  artboardTitle?: string,
): string {
  let value =
      sanitizeExportFileName(title) ||
      exportBaseFileName(file),
    sanitizedArtboardTitle =
      artboardTitle === undefined
        ? ""
        : sanitizeExportFileName(artboardTitle);
  return (
    [...(sanitizedArtboardTitle === "" ? value : value + " \u2013 " + sanitizedArtboardTitle)]
      .slice(0, 120)
      .join("")
      .trimEnd()
      .replace(/ –$/, "") + ".html"
  );
}

/** 找出没有去掉访问令牌的警告；没有时返回 undefined。 */
export function findUnremovedServeTokenWarning(
  warnings: readonly string[],
): string | undefined {
  return warnings.find((warning: string) =>
    warning.startsWith("serve token not removed:"),
  );
}

/** 取一个项目内文件（或 `_blob/` 地址），失败时返回 null。 */
export async function fetchExportProjectBlob(
  fetchBlob: ((path: string) => Promise<Response>) | undefined,
  path: string,
): Promise<{ data: Uint8Array<ArrayBuffer>; mime: string } | null> {
  if (!fetchBlob) return null;
  try {
    let value = await fetchBlob(path);
    if (!value.ok) return null;
    let mimeType =
      value.headers.get("content-type")?.split(";")[0].trim().toLowerCase() ||
      "application/octet-stream";
    return {
      data: new Uint8Array(await value.arrayBuffer()),
      mime: mimeType,
    };
  } catch {
    return null;
  }
}

/**
 * 把导出输入包装成资源解析器：`_blob/` 地址走 `fetchBlob`，项目文件走 `read`，
 * 图片按 base64 解码，HTML 规整脚本类型。取不到时返回 null。
 */
export function createDesignDocumentAssetReader(
  document: HtmlExportInput,
): ExportAssetResolver {
  let values = new Set<string>(document.paths),
    encoder = new TextEncoder();
  return async (path: string): Promise<ExportAsset | null> => {
    let blobPath = exportBlobPathPattern.exec(path)?.[1];
    if (blobPath !== undefined)
      return fetchExportProjectBlob(document.fetchBlob, blobPath);
    if (!values.has(path)) return null;
    let content = await document.read(path);
    if (content === undefined) return null;
    let mimeType = exportMimeForPath(path);
    if (exportImageFilenamePattern.test(path))
      try {
        return {
          data: decodeBinaryBase64(
            content.replace(/^data:[^,]*,/, ""),
          ),
          mime: mimeType,
        };
      } catch {
        return null;
      }
    return {
      data: encoder.encode(
        mimeType === "text/html"
          ? normalizeDcScriptType(content)
          : content,
      ),
      mime: mimeType,
    };
  };
}

/** 把"画板从未加载的 Google Fonts"警告去掉并汇总成一条说明。 */
export function explainSkippedGoogleFontAssets(
  warnings: string[],
  skippedFonts: readonly string[],
): string[] {
  if (skippedFonts.length === 0) return warnings;
  let value = skippedFonts.map(
      (warning: string) =>
        "asset not found: " +
        redactProjectServeAccessToken(warning),
    ),
    callback = (warning: string): boolean =>
      value.some(
        (embeddedWarning: string) =>
          warning === embeddedWarning ||
          warning.startsWith(embeddedWarning + ' \u2014 inside embedded page "'),
      ),
    length = skippedFonts.length,
    fontWarning =
      length === 1
        ? "1 Google Fonts file the artboards never loaded was left as a link on purpose, not inlined"
        : String(length) +
          " Google Fonts files the artboards never loaded were left as links on purpose, not inlined";
  return [
    ...warnings.filter((warning: string) => !callback(warning)),
    fontWarning +
      "; a browser opening the export online still fetches " +
      (length === 1 ? "it" : "them"),
  ];
}

/**
 * 把设计打成单文件 HTML。聚焦画板时只导出它，否则导出整页概览或唯一画板。
 * 失败时抛 `ExportHtmlError`：没有画板/读不到（`empty`）、超时（`timeout`）、
 * 带活动访问链接（`blocked`）、超过字节上限（`too_large`）。
 */
export async function produceStandaloneHtmlExport(
  exportInput: HtmlExportInput,
  exportOptions: HtmlExportOptions = {},
): Promise<HtmlExportResult> {
  let value: string,
    overviewTitle: string,
    overviewFilename: string | undefined,
    assetReader: ExportAssetResolver,
    documentAssetReader: { w: number; h: number; label: string } | undefined;
  if (exportInput.kind === "project")
    throw new ExportHtmlError("empty", "this page has no artboard to send");
  {
    if (exportInput.artboards.length === 0)
      throw new ExportHtmlError("empty", "this page has no artboard to send");
    assetReader = createDesignDocumentAssetReader(exportInput);
    let openArtboard: HtmlExportArtboard | undefined =
      exportInput.open === undefined
        ? undefined
        : exportInput.artboards.find(
            (artboard: HtmlExportArtboard) => artboard.file === exportInput.open,
          );
    if (exportInput.open !== undefined && openArtboard === undefined)
      throw new ExportHtmlError(
        "empty",
        exportInput.open + " is not on this canvas",
      );
    if (openArtboard !== undefined || exportInput.artboards.length === 1) {
      let selectedArtboard = openArtboard ?? exportInput.artboards[0],
        artboardHtml = await exportInput.read(selectedArtboard.file);
      if (artboardHtml === undefined)
        throw new ExportHtmlError(
          "empty",
          selectedArtboard.file + " could not be read",
        );
      value = normalizeDcScriptType(artboardHtml);
      overviewTitle = selectedArtboard.file;
      openArtboard !== undefined &&
        (overviewFilename =
          openArtboard.title ?? exportBaseFileName(openArtboard.file));
      exportInput.importerReady === true &&
        (documentAssetReader = {
          w: selectedArtboard.w,
          h: selectedArtboard.h,
          label:
            selectedArtboard.title?.trim() ||
            exportBaseFileName(selectedArtboard.file),
        });
    } else {
      for (let artboard of exportInput.artboards)
        if ((await exportInput.read(artboard.file)) === undefined)
          throw new ExportHtmlError(
            "empty",
            artboard.file + " could not be read",
          );
      value = exportedCanvasOverviewHtml(exportInput.title, exportInput);
      overviewTitle = exportedCanvasOverviewFilename;
    }
  }
  let assets = exportInput.assets,
    assetResolver = createExportAssetResolver(
      assetReader,
      assets,
      exportOptions,
    ),
    fontAwareResolver =
      exportInput.kind === "canvas" &&
      exportInput.fontLoads !== undefined &&
      exportInput.fontLoads.length > 0
        ? createFontAwareExportResolver(assetResolver, exportInput.fontLoads)
        : undefined,
    { html, warnings } = await bundleStandaloneDesignHtml(
      value,
      overviewTitle,
      fontAwareResolver?.resolve ?? assetResolver,
      {},
      documentAssetReader === undefined
        ? {}
        : {
            finalizeTemplate: (
              template: Document,
              resources: TemplateResource[],
            ): void =>
              prepareStaticArtboardExport(
                template,
                documentAssetReader,
                resources,
              ),
          },
    ),
    warningsWithFonts = explainSkippedGoogleFontAssets(
      warnings,
      fontAwareResolver?.leftOut() ?? [],
    );
  if (exportOptions.signal?.aborted)
    throw new ExportHtmlError("timeout", "preparing the file took too long");
  let serveTokenWarning = findUnremovedServeTokenWarning(warningsWithFonts);
  if (serveTokenWarning !== undefined)
    throw (
      console.warn("[design/export] " + serveTokenWarning),
      new ExportHtmlError(
        "blocked",
        // MineDesign: user-facing copy calls the agent "the agent", not Claude.
        "the design contains what looks like a live access link, which cannot be sent",
      )
    );
  let blob = new Blob([html], {
    type: "text/html",
  });
  if (blob.size > designExportRuntimeSource)
    throw new ExportHtmlError(
      "too_large",
      "the single-file export is " +
        (blob.size / 1048576).toFixed(1) +
        // MineDesign: the limit is no longer 16 MiB (export/downloads.tsx).
        " MiB; the most that can be sent is " +
        (designExportRuntimeSource >> 20) +
        " MiB",
    );
  return {
    filename: standaloneExportFilename(exportInput.title, overviewTitle, overviewFilename),
    blob: blob,
    bytes: blob.size,
    warnings: warningsWithFonts,
  };
}

/** 从宿主下载模块取单个导出文件的字节上限（该值由其他模块的 install 提供）。 */
// 保留 install（spec 例外 ② 跨模块读取：读取其他模块的 maxExportFileBytes）
export function installExportHtmlProducer(): () => void {
  return () => {
    designExportRuntimeSource = maxExportFileBytes;
  };
}
