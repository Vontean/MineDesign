import type * as Model from "../contracts";
import type * as Application from "../contracts/application";
import type * as Editor from "../contracts/editor-runtime";
import { inferFontMetadata, readDownloadFileBytes } from "./asset-upload";
import { addressedFileEntry } from "./published-preview";
import { projectFilePath } from "./files-index";
import { parseDataUriHeader, storagePointerForFile } from "../model/file-policy";
import { extractLottieMetadata, type LottieMetadata } from "../model/lottie-detect";

const REVERSED_ASSET_NAME_PATTERN =
  /(?:^|[\s._-])(white|reversed?|knockout|on[-_ ]dark|for[-_ ]dark)(?=$|[\s._-])/i;

const specsCache = new Map<string, Editor.AssetResolvedSpecs>();
const specsListeners = new Set<() => void>();
let specsGeneration = 0;

function notifySpecsListeners(): void {
  specsGeneration++;
  for (const listener of specsListeners) {
    try {
      listener();
    } catch {}
  }
}

export function subscribeAssetSpecs(listener: () => void): () => void {
  specsListeners.add(listener);
  return () => {
    specsListeners.delete(listener);
  };
}

export function assetSpecsSnapshot(): number {
  return specsGeneration;
}

/** 识别文件名中显式标记的反白/深底素材（兼容 `-white`、`_white`、`on_dark` 等命名）。 */
export function isReversedAssetName(name: string): boolean {
  return REVERSED_ASSET_NAME_PATTERN.test(name);
}

/** 根据顶部/弹窗底色模式与素材名称，解析当前实际渲染底色。 */
export function resolveAssetSurface(
  asset: Pick<Application.EditorAsset, "name">,
  mode: Editor.AssetsSurfaceMode | Editor.AssetPreviewSurface = "auto",
): Editor.AssetPreviewSurface {
  if (mode === "dark" || mode === "checker" || mode === "light") {
    return mode;
  }
  return isReversedAssetName(asset.name) ? "dark" : "light";
}

function greatestCommonDivisor(a: number, b: number): number {
  let x = Math.abs(Math.round(a));
  let y = Math.abs(Math.round(b));
  while (y !== 0) {
    const temp = x % y;
    x = y;
    y = temp;
  }
  return x || 1;
}

/** 将宽高尺寸格式化为简明比例（如 `1:1`、`16:10` 或 `3.13:1`）。 */
export function formatAspectRatio(width: number, height: number): string {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
    return "";
  }
  const w = Math.round(width);
  const h = Math.round(height);
  if (w > 0 && h > 0) {
    const divisor = greatestCommonDivisor(w, h);
    const rw = w / divisor;
    const rh = h / divisor;
    if (rw <= 20 && rh <= 20) {
      return `${rw}:${rh}`;
    }
  }
  if (width >= height) {
    return `${Number((width / height).toFixed(2))}:1`;
  }
  return `1:${Number((height / width).toFixed(2))}`;
}

/** 将秒数格式化为简洁时长文本（如 `1.8s`）。 */
export function formatDurationSeconds(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) {
    return "0s";
  }
  return seconds < 10
    ? `${Number(seconds.toFixed(1))}s`
    : `${Math.round(seconds)}s`;
}

export interface SvgAssetMetadata {
  width?: number;
  height?: number;
  viewBox?: string;
  isSmallIcon: boolean;
  hasExplicitSize: boolean;
}

function parseSvgAttrNumber(raw: string | undefined): number | undefined {
  if (raw === undefined) {
    return undefined;
  }
  const trimmed = raw.trim();
  if (trimmed === "" || trimmed.endsWith("%")) {
    return undefined;
  }
  const match = /^([0-9]+(?:\.[0-9]+)?)(?:px)?$/i.exec(trimmed);
  if (match === null) {
    return undefined;
  }
  const parsed = Number(match[1]);
  return Number.isFinite(parsed) && parsed > 0 ? Math.round(parsed) : undefined;
}

function readTagAttr(attrs: string, name: string): string | undefined {
  const match = new RegExp(
    `(?:^|\\s)${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`,
    "i",
  ).exec(attrs);
  return match ? (match[1] ?? match[2] ?? match[3]) : undefined;
}

/** 从 SVG 根标签读取尺寸、`viewBox` 及是否为小尺寸网格图标。 */
export function parseSvgMetadata(svgText: string): SvgAssetMetadata {
  const cleaned = svgText.replace(/<!--[\s\S]*?-->/g, " ");
  const svgMatch = /<svg\b([^>]*)>/i.exec(cleaned);
  if (svgMatch === null) {
    return { isSmallIcon: false, hasExplicitSize: false };
  }
  const attrs = svgMatch[1] ?? "";
  const rawViewBox = readTagAttr(attrs, "viewBox")?.trim().replace(/\s+/g, " ");
  let vbWidth: number | undefined;
  let vbHeight: number | undefined;
  let normalizedViewBox: string | undefined;
  if (rawViewBox !== undefined) {
    const parts = rawViewBox.split(/[\s,]+/).map(Number);
    if (parts.length === 4 && parts.every((n) => Number.isFinite(n))) {
      normalizedViewBox = parts.join(" ");
      if (parts[2]! > 0 && parts[3]! > 0) {
        vbWidth = Math.round(parts[2]!);
        vbHeight = Math.round(parts[3]!);
      }
    }
  }
  const attrWidth = parseSvgAttrNumber(readTagAttr(attrs, "width"));
  const attrHeight = parseSvgAttrNumber(readTagAttr(attrs, "height"));
  const width = attrWidth ?? vbWidth;
  const height = attrHeight ?? vbHeight;
  const hasExplicitSize = attrWidth !== undefined && attrHeight !== undefined;
  const isSmallIcon =
    width !== undefined &&
    height !== undefined &&
    width <= 32 &&
    height <= 32 &&
    Math.max(width, height) / Math.max(1, Math.min(width, height)) <= 1.5;
  return {
    ...(width !== undefined ? { width } : {}),
    ...(height !== undefined ? { height } : {}),
    ...(normalizedViewBox !== undefined ? { viewBox: normalizedViewBox } : {}),
    isSmallIcon,
    hasExplicitSize,
  };
}

/**
 * 为 `<img>` 沙箱中的 inline SVG 预览注入 `currentColor` 前景色（不改动原文件或复制的 SVG 源码）。
 * 带显式写死颜色（如 `#141414`、`#ffffff`）的素材保持原样，以便在浅/深底色下真实反映对比度。
 */
export function buildSvgPreviewDataUrl(
  svgText: string,
  surface: Editor.AssetPreviewSurface,
): string {
  let previewSvg = svgText;
  if (/currentColor/i.test(svgText)) {
    const ink = surface === "dark" ? "#f4f4f5" : "#0d0d0d";
    previewSvg = svgText.replace(/<svg\b([^>]*)>/i, (full, attrs: string) => {
      if (/(?:^|\s)color\s*=/i.test(attrs) || /\bstyle\s*=\s*["'][^"']*(?:^|;)\s*color\s*:/i.test(attrs)) {
        return full;
      }
      if (/\bstyle\s*=\s*"([^"]*)"/i.test(attrs)) {
        return `<svg${attrs.replace(/\bstyle\s*=\s*"([^"]*)"/i, (_, css: string) => ` style="color:${ink};${css}"`)}>`;
      }
      if (/\bstyle\s*=\s*'([^']*)'/i.test(attrs)) {
        return `<svg${attrs.replace(/\bstyle\s*=\s*'([^']*)'/i, (_, css: string) => ` style='color:${ink};${css}'`)}>`;
      }
      return `<svg${attrs} style="color:${ink}">`;
    });
  }
  return "data:image/svg+xml;charset=utf-8," + encodeURIComponent(previewSvg);
}

/** 返回卡片与详情弹窗展示的简洁格式徽标文案。 */
export function assetTypeBadgeLabel(
  asset: Pick<Application.EditorAsset, "kind" | "ext">,
  fallbackLabel = "FILE",
): string {
  if (asset.kind === "lottie") {
    return asset.ext.toLowerCase() === "json" ? "Lottie JSON" : "Lottie";
  }
  if (asset.kind === "svg") {
    return "SVG";
  }
  switch (asset.ext.toLowerCase()) {
    case "jpg":
    case "jpeg":
      return "JPG";
    case "webp":
      return "WebP";
    case "png":
      return "PNG";
    case "gif":
      return "GIF";
    case "avif":
      return "AVIF";
    case "mp4":
      return "MP4";
    case "webm":
      return "WebM";
    case "mov":
      return "MOV";
    case "woff2":
      return "WOFF2";
    case "woff":
      return "WOFF";
    case "ttf":
      return "TTF";
    case "otf":
      return "OTF";
    case "pdf":
      return "PDF";
    case "md":
    case "markdown":
      return "Markdown";
    default:
      return asset.ext !== "" ? asset.ext.toUpperCase() : fallbackLabel;
  }
}

export function formatImageSpecs(width: number, height: number): Editor.AssetResolvedSpecs {
  const w = Math.round(width);
  const h = Math.round(height);
  const ratio = formatAspectRatio(w, h);
  return {
    width: w,
    height: h,
    label: ratio !== "" ? `${w} × ${h} (${ratio})` : `${w} × ${h}`,
  };
}

export function formatSvgSpecs(meta: SvgAssetMetadata): Editor.AssetResolvedSpecs {
  let label = "SVG";
  if (meta.width !== undefined && meta.height !== undefined) {
    if (meta.isSmallIcon && meta.viewBox !== undefined) {
      label = `viewBox ${meta.viewBox}`;
    } else {
      const ratio = formatAspectRatio(meta.width, meta.height);
      label = ratio !== ""
        ? `${meta.width} × ${meta.height} (${ratio})`
        : `${meta.width} × ${meta.height}`;
    }
  } else if (meta.viewBox !== undefined) {
    label = `viewBox ${meta.viewBox}`;
  }
  return {
    ...(meta.width !== undefined ? { width: meta.width } : {}),
    ...(meta.height !== undefined ? { height: meta.height } : {}),
    ...(meta.viewBox !== undefined ? { viewBox: meta.viewBox } : {}),
    label,
  };
}

export function formatLottieSpecs(meta: LottieMetadata): Editor.AssetResolvedSpecs {
  const parts: string[] = [];
  if (meta.width !== undefined && meta.height !== undefined) {
    parts.push(`${meta.width} × ${meta.height}`);
  }
  parts.push(`${Math.round(meta.frameRate)}fps`);
  if (meta.durationSeconds > 0) {
    parts.push(formatDurationSeconds(meta.durationSeconds));
  }
  return {
    ...(meta.width !== undefined ? { width: meta.width } : {}),
    ...(meta.height !== undefined ? { height: meta.height } : {}),
    frameRate: meta.frameRate,
    durationSeconds: meta.durationSeconds,
    totalFrames: meta.totalFrames,
    label: parts.join(" · "),
  };
}

export function formatVideoSpecs(
  width: number,
  height: number,
  durationSeconds: number,
): Editor.AssetResolvedSpecs {
  const parts: string[] = [];
  const w = Number.isFinite(width) && width > 0 ? Math.round(width) : undefined;
  const h = Number.isFinite(height) && height > 0 ? Math.round(height) : undefined;
  if (w !== undefined && h !== undefined) {
    parts.push(`${w} × ${h}`);
  }
  if (Number.isFinite(durationSeconds) && durationSeconds > 0) {
    parts.push(formatDurationSeconds(durationSeconds));
  }
  return {
    ...(w !== undefined ? { width: w } : {}),
    ...(h !== undefined ? { height: h } : {}),
    ...(Number.isFinite(durationSeconds) && durationSeconds > 0 ? { durationSeconds } : {}),
    label: parts.join(" · ") || "Video",
  };
}

export interface AssetSpecsLabels {
  fileAttachment: string;
  weightLabel: (weight: string, italic: boolean) => string;
}

export function assetFileFingerprint(
  files: Model.FileTable,
  path: string,
  storage?: Model.StorageCatalog,
): string {
  const raw = files[path] ?? "";
  const pointer = storagePointerForFile(path, raw);
  if (pointer?.store === "file") {
    const rev = addressedFileEntry(projectFilePath(path))?.sha256 ?? "";
    return `${path}:file:${rev}`;
  }
  if (pointer?.store === "blob") {
    const rev = storage?.files[path]?.sha256 ?? pointer.id;
    return `${path}:blob:${rev}`;
  }
  return `${path}:inline:${raw.length}:${raw.slice(0, 48)}`;
}

export function getCachedAssetSpecs(key: string): Editor.AssetResolvedSpecs | undefined {
  return specsCache.get(key);
}

export function setCachedAssetSpecs(key: string, specs: Editor.AssetResolvedSpecs): void {
  const existing = specsCache.get(key);
  if (existing?.label === specs.label) {
    return;
  }
  if (specsCache.size > 400) {
    const oldest = specsCache.keys().next().value;
    if (oldest !== undefined) {
      specsCache.delete(oldest);
    }
  }
  specsCache.set(key, specs);
  notifySpecsListeners();
}

export function formatInitialAssetSpecs(
  asset: Pick<Application.EditorAsset, "path" | "name" | "kind" | "ext">,
  files: Model.FileTable,
  labels: AssetSpecsLabels,
  storage?: Model.StorageCatalog,
): Editor.AssetResolvedSpecs {
  const cacheKey = assetFileFingerprint(files, asset.path, storage);
  const cached = specsCache.get(cacheKey);
  if (cached !== undefined) {
    return cached;
  }
  const raw = files[asset.path];
  if (
    asset.kind === "svg" &&
    typeof raw === "string" &&
    storagePointerForFile(asset.path, raw) === null &&
    parseDataUriHeader(raw) === null
  ) {
    return formatSvgSpecs(parseSvgMetadata(raw));
  }
  if (
    asset.kind === "lottie" &&
    asset.ext.toLowerCase() === "json" &&
    typeof raw === "string" &&
    storagePointerForFile(asset.path, raw) === null &&
    parseDataUriHeader(raw) === null
  ) {
    try {
      const meta = extractLottieMetadata(JSON.parse(raw.replace(/^\uFEFF/, "")));
      if (meta !== null) {
        return formatLottieSpecs(meta);
      }
    } catch {}
  }
  if (asset.kind === "font") {
    const fontMeta = inferFontMetadata(asset.name);
    return {
      label: labels.weightLabel(fontMeta.weight, fontMeta.style !== "normal"),
    };
  }
  if (asset.kind === "other") {
    return { label: labels.fileAttachment };
  }
  return { label: assetTypeBadgeLabel(asset) };
}

/** 读取 SVG 素材的完整源码文本（同时支持内联文本、blob 与本地文件引用）。 */
export async function readAssetSvgSource(
  asset: Pick<Application.EditorAsset, "path" | "kind">,
  files: Model.FileTable,
  storage: Model.StorageCatalog,
): Promise<string | null> {
  if (asset.kind !== "svg") {
    return null;
  }
  const raw = files[asset.path];
  if (
    typeof raw === "string" &&
    storagePointerForFile(asset.path, raw) === null &&
    parseDataUriHeader(raw) === null
  ) {
    return raw;
  }
  const bytes = await readDownloadFileBytes(files, asset.path, storage);
  if (bytes === null) {
    return null;
  }
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return null;
  }
}
