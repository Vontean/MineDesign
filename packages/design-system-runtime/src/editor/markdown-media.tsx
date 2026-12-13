import * as React from "react";
import { createPortal } from "react-dom";
import { uiMessage } from "@minedesign/contracts/ui-messages";

type RenderMermaidFn = (code: string, options?: Record<string, unknown>) => string;
let cachedDsRenderMermaid: RenderMermaidFn | null = null;
let dsMermaidLoaderPromise: Promise<RenderMermaidFn> | null = null;

function loadDsRenderMermaid(): Promise<RenderMermaidFn> {
  if (cachedDsRenderMermaid) return Promise.resolve(cachedDsRenderMermaid);
  if (!dsMermaidLoaderPromise) {
    dsMermaidLoaderPromise = import("beautiful-mermaid").then((mod) => {
      cachedDsRenderMermaid = mod.renderMermaidSVG as RenderMermaidFn;
      return cachedDsRenderMermaid;
    });
  }
  return dsMermaidLoaderPromise;
}
import type { FileTable, StorageCatalog } from "../contracts";
import type { ThumbnailEvent } from "../contracts/editor-runtime";
import { binaryFileBytes, filePreviewUrl } from "../model/derive-system";
import {
  encodeRelativeUrlPath,
  estimateDataUriBytes,
  isHeldFilePointer,
  storagePointerForFile,
} from "../model/file-policy";
import { useUiLocale } from "../ui-locale";
import { Button } from "../ui/buttons";
import { Icon } from "@minedesign/cds/components/icon";
import { resolvedAssetFileBytes, useAssetThumbnailSource } from "./asset-thumbnails";
import { projectFilePath } from "./files-index";
import { resolveRelativeDocPath } from "./markdown-parser";
import { addressedFileEntry } from "./published-preview";
import { copyTextToClipboard } from "./row-context-menu";

/** Markdown 嵌入图片自动加载体积上限（2 MB） */
export const MARKDOWN_IMAGE_AUTO_LOAD_LIMIT_BYTES = 2 * 1024 * 1024;

const PROJECT_LISTING_CACHE_TTL_MS = 3000;
let cachedListingSizes: Map<string, number> | null = null;
let cachedListingAt = 0;
let inflightListingPromise: Promise<Map<string, number> | null> | null = null;

function readCachedListingSize(projectPath: string): number | undefined {
  if (
    cachedListingSizes !== null &&
    Date.now() - cachedListingAt <= PROJECT_LISTING_CACHE_TTL_MS
  ) {
    return cachedListingSizes.get(projectPath);
  }
  return undefined;
}

async function fetchProjectListingSizes(): Promise<Map<string, number> | null> {
  if (
    cachedListingSizes !== null &&
    Date.now() - cachedListingAt <= PROJECT_LISTING_CACHE_TTL_MS
  ) {
    return cachedListingSizes;
  }
  if (typeof fetch !== "function") {
    return null;
  }
  if (inflightListingPromise !== null) {
    return inflightListingPromise;
  }
  inflightListingPromise = fetch("_files.json", {
    credentials: "same-origin",
  })
    .then(async (res): Promise<Map<string, number> | null> => {
      if (!res.ok) {
        return null;
      }
      const data = (await res.json()) as {
        files?: Record<string, { size?: unknown } | undefined>;
      } | null;
      const files = data?.files;
      if (files === null || files === undefined || typeof files !== "object") {
        return null;
      }
      const sizes = new Map<string, number>();
      for (const [key, entry] of Object.entries(files)) {
        if (typeof entry?.size === "number" && Number.isFinite(entry.size)) {
          sizes.set(key, entry.size);
        }
      }
      cachedListingSizes = sizes;
      cachedListingAt = Date.now();
      return sizes;
    })
    .catch(() => null)
    .finally(() => {
      inflightListingPromise = null;
    });
  return inflightListingPromise;
}

export interface LightboxImageState {
  src: string;
  alt: string;
  title?: string;
  isSvg?: boolean;
}

const DOWNSAMPLED_MAX_DIMENSION = 720;

async function decodeImageDimensionsFromBlob(
  blob: Blob,
  signal: AbortSignal,
): Promise<{
  width: number;
  height: number;
  draw(ctx: CanvasRenderingContext2D, w: number, h: number): void;
  cleanup(): void;
}> {
  if (typeof createImageBitmap === "function") {
    const bitmap = await createImageBitmap(blob);
    if (signal.aborted) {
      bitmap.close();
      throw new DOMException("Aborted", "AbortError");
    }
    return {
      width: bitmap.width,
      height: bitmap.height,
      draw(ctx, w, h) {
        ctx.drawImage(bitmap, 0, 0, w, h);
      },
      cleanup() {
        bitmap.close();
      },
    };
  }
  const sourceUrl = URL.createObjectURL(blob);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      const onAbort = (): void => reject(new DOMException("Aborted", "AbortError"));
      signal.addEventListener("abort", onAbort, { once: true });
      el.onload = () => {
        signal.removeEventListener("abort", onAbort);
        resolve(el);
      };
      el.onerror = () => {
        signal.removeEventListener("abort", onAbort);
        reject(new Error("Image decode failed"));
      };
      el.src = sourceUrl;
    });
    return {
      width: img.naturalWidth,
      height: img.naturalHeight,
      draw(ctx, w, h) {
        ctx.drawImage(img, 0, 0, w, h);
      },
      cleanup() {
        URL.revokeObjectURL(sourceUrl);
      },
    };
  } catch (err) {
    URL.revokeObjectURL(sourceUrl);
    throw err;
  }
}

async function createDownsampledImageUrl(
  srcUrl: string,
  maxDimension: number,
  signal: AbortSignal,
): Promise<string> {
  if (typeof document === "undefined" || typeof fetch !== "function") {
    throw new Error("Canvas downsampling unavailable");
  }
  const res = await fetch(srcUrl, { credentials: "same-origin", signal });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status}`);
  }
  const blob = await res.blob();
  if (signal.aborted) {
    throw new DOMException("Aborted", "AbortError");
  }
  const decoded = await decodeImageDimensionsFromBlob(blob, signal);
  try {
    const maxSide = Math.max(decoded.width, decoded.height, 1);
    const scale = Math.min(1, maxDimension / maxSide);
    const targetW = Math.max(1, Math.round(decoded.width * scale));
    const targetH = Math.max(1, Math.round(decoded.height * scale));
    const canvas = document.createElement("canvas");
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext("2d");
    if (ctx === null) {
      throw new Error("2D context unavailable");
    }
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    decoded.draw(ctx, targetW, targetH);

    const outBlob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (b) => {
          if (b !== null) {
            resolve(b);
            return;
          }
          canvas.toBlob(
            (fallback) =>
              fallback !== null
                ? resolve(fallback)
                : reject(new Error("toBlob failed")),
            "image/png",
          );
        },
        "image/webp",
        0.84,
      );
    });
    if (signal.aborted) {
      throw new DOMException("Aborted", "AbortError");
    }
    return URL.createObjectURL(outBlob);
  } finally {
    decoded.cleanup();
  }
}

function safeEstimateDataUriBytes(uri: string): number {
  if (typeof estimateDataUriBytes === "function") {
    const measured = estimateDataUriBytes(uri);
    if (measured > 0) {
      return measured;
    }
  }
  const comma = uri.indexOf(",");
  if (comma < 0) {
    return 0;
  }
  const meta = uri.slice(0, comma).toLowerCase();
  const payload = uri.slice(comma + 1);
  if (meta.includes(";base64")) {
    const pad = payload.endsWith("==") ? 2 : payload.endsWith("=") ? 1 : 0;
    return Math.max(0, Math.floor((payload.length * 3) / 4) - pad);
  }
  return payload.length;
}

function resolveProjectPath(relativePath: string): string {
  return typeof projectFilePath === "function"
    ? projectFilePath(relativePath)
    : `project/${relativePath}`;
}

function resolveProjectUrl(relativePath: string): string {
  const full = resolveProjectPath(relativePath);
  return typeof encodeRelativeUrlPath === "function"
    ? encodeRelativeUrlPath(full)
    : full.split("/").map(encodeURIComponent).join("/");
}

type HighlightToken = { cls?: string; text: string };

const JS_TOKEN_PATTERN =
  /(\/\/[^\n]*|\/\*[\s\S]*?\*\/)|("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`)|\b(const|let|var|function|return|import|from|export|default|type|interface|extends|implements|if|else|for|while|switch|case|break|new|class|async|await|try|catch|throw|true|false|null|undefined|as)\b|\b(\d+(?:\.\d+)?)\b/g;
const JSON_TOKEN_PATTERN =
  /("(?:\\.|[^"\\])*")(\s*:)?|\b(true|false|null)\b|\b(-?\d+(?:\.\d+)?)\b/g;
const CSS_TOKEN_PATTERN =
  /(\/\*[\s\S]*?\*\/)|("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*')|(--[A-Za-z0-9_-]+|[A-Za-z-]+(?=\s*:))|(#[0-9a-fA-F]{3,8}\b|\b\d+(?:\.\d+)?(?:px|rem|em|%|vh|vw|s|ms)?\b)/g;
const HTML_TOKEN_PATTERN =
  /(<!--[\s\S]*?-->)|(<\/?[A-Za-z][A-Za-z0-9-]*|\/>|>)|(\s[A-Za-z-:]+(?==))|("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*')/g;
const SHELL_TOKEN_PATTERN =
  /(#[^\n]*)|("(?:\\.|[^"\\])*"|'[^']*')|\b(npm|npx|pnpm|node|git|cd|ls|cp|mv|mkdir|echo|export)\b|(--?[A-Za-z0-9_-]+)/g;

function highlightCodeText(code: string, lang?: string): HighlightToken[] {
  const norm = (lang ?? "").trim().toLowerCase();
  let pattern: RegExp | null = null;
  let mapper: ((m: RegExpExecArray) => HighlightToken[]) | null = null;

  if (/^(ts|tsx|js|jsx|mjs|cjs|typescript|javascript)$/.test(norm)) {
    pattern = JS_TOKEN_PATTERN;
    mapper = (m) => {
      if (m[1]) return [{ cls: "ds-hl-cmt", text: m[1] }];
      if (m[2]) return [{ cls: "ds-hl-str", text: m[2] }];
      if (m[3]) return [{ cls: "ds-hl-kw", text: m[3] }];
      if (m[4]) return [{ cls: "ds-hl-num", text: m[4] }];
      return [{ text: m[0] }];
    };
  } else if (/^(json|jsonc)$/.test(norm)) {
    pattern = JSON_TOKEN_PATTERN;
    mapper = (m) => {
      if (m[1] && m[2]) {
        return [{ cls: "ds-hl-prop", text: m[1] }, { text: m[2] }];
      }
      if (m[1]) return [{ cls: "ds-hl-str", text: m[1] }];
      if (m[3]) return [{ cls: "ds-hl-kw", text: m[3] }];
      if (m[4]) return [{ cls: "ds-hl-num", text: m[4] }];
      return [{ text: m[0] }];
    };
  } else if (/^(css|scss|less)$/.test(norm)) {
    pattern = CSS_TOKEN_PATTERN;
    mapper = (m) => {
      if (m[1]) return [{ cls: "ds-hl-cmt", text: m[1] }];
      if (m[2]) return [{ cls: "ds-hl-str", text: m[2] }];
      if (m[3]) return [{ cls: "ds-hl-prop", text: m[3] }];
      if (m[4]) return [{ cls: "ds-hl-num", text: m[4] }];
      return [{ text: m[0] }];
    };
  } else if (/^(html|xml|svg)$/.test(norm)) {
    pattern = HTML_TOKEN_PATTERN;
    mapper = (m) => {
      if (m[1]) return [{ cls: "ds-hl-cmt", text: m[1] }];
      if (m[2]) return [{ cls: "ds-hl-kw", text: m[2] }];
      if (m[3]) return [{ cls: "ds-hl-prop", text: m[3] }];
      if (m[4]) return [{ cls: "ds-hl-str", text: m[4] }];
      return [{ text: m[0] }];
    };
  } else if (/^(sh|bash|zsh|shell)$/.test(norm)) {
    pattern = SHELL_TOKEN_PATTERN;
    mapper = (m) => {
      if (m[1]) return [{ cls: "ds-hl-cmt", text: m[1] }];
      if (m[2]) return [{ cls: "ds-hl-str", text: m[2] }];
      if (m[3]) return [{ cls: "ds-hl-kw", text: m[3] }];
      if (m[4]) return [{ cls: "ds-hl-prop", text: m[4] }];
      return [{ text: m[0] }];
    };
  }

  if (pattern === null || mapper === null) {
    return [{ text: code }];
  }

  const out: HighlightToken[] = [];
  pattern.lastIndex = 0;
  let last = 0;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(code)) !== null) {
    if (match.index > last) {
      out.push({ text: code.slice(last, match.index) });
    }
    out.push(...mapper(match));
    last = match.index + match[0].length;
    if (out.length > 5000) {
      break;
    }
  }
  if (last < code.length) {
    out.push({ text: code.slice(last) });
  }
  return out;
}

const MERMAID_FONT =
  '-apple-system, BlinkMacSystemFont, "SF Pro Text", "PingFang SC", system-ui, sans-serif';

function isDocumentDarkTheme(): boolean {
  if (typeof document === "undefined") {
    return false;
  }
  const root = document.documentElement;
  return (
    root.classList.contains("dark") ||
    root.getAttribute("data-theme") === "dark" ||
    root.style.colorScheme === "dark"
  );
}

function useDocumentDarkTheme(): boolean {
  const [dark, setDark] = React.useState(isDocumentDarkTheme);
  React.useEffect(() => {
    if (
      typeof document === "undefined" ||
      typeof MutationObserver === "undefined"
    ) {
      return;
    }
    const sync = (): void => setDark(isDocumentDarkTheme());
    sync();
    const observer = new MutationObserver(sync);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class", "data-theme", "style"],
    });
    return () => observer.disconnect();
  }, []);
  return dark;
}

function mermaidThemeOptions(dark: boolean) {
  return dark
    ? {
        bg: "#2d2d2d",
        fg: "#f5f5f5",
        surface: "#222222",
        border: "#444444",
        line: "#7a7a7a",
        accent: "#3a83f7",
        muted: "#a3a3a3",
        font: MERMAID_FONT,
        padding: 16,
        nodeSpacing: 20,
        layerSpacing: 32,
        transparent: true,
      }
    : {
        bg: "#ffffff",
        fg: "#0d0d0d",
        surface: "#f7f7f7",
        border: "#e2e2e2",
        line: "#9ca3af",
        accent: "#3a83f7",
        muted: "#6b7280",
        font: MERMAID_FONT,
        padding: 16,
        nodeSpacing: 20,
        layerSpacing: 32,
        transparent: true,
      };
}

function MarkdownMermaidDiagram({
  code,
  fallback,
}: {
  code: string;
  fallback: React.ReactElement;
}): React.ReactElement {
  const dark = useDocumentDarkTheme();
  const trimmed = code.trim();
  const syncState = React.useMemo(() => {
    if (trimmed === "") return { status: "failed" as const, svg: null as string | null };
    if (!cachedDsRenderMermaid) return { status: "loading" as const, svg: null as string | null };
    try {
      return { status: "ready" as const, svg: cachedDsRenderMermaid(trimmed, mermaidThemeOptions(dark)) };
    } catch {
      return { status: "failed" as const, svg: null as string | null };
    }
  }, [trimmed, dark]);

  const renderKey = `${dark ? "d" : "l"}:${trimmed}`;
  const [asyncState, setAsyncState] = React.useState<{ key: string; status: "ready" | "failed"; svg: string | null } | null>(null);

  React.useEffect(() => {
    if (trimmed === "" || syncState.status !== "loading") return;
    let cancelled = false;
    void loadDsRenderMermaid()
      .then((renderSvg) => {
        if (cancelled) return;
        try {
          setAsyncState({ key: renderKey, status: "ready", svg: renderSvg(trimmed, mermaidThemeOptions(dark)) });
        } catch {
          setAsyncState({ key: renderKey, status: "failed", svg: null });
        }
      })
      .catch(() => {
        if (!cancelled) setAsyncState({ key: renderKey, status: "failed", svg: null });
      });
    return () => {
      cancelled = true;
    };
  }, [trimmed, dark, renderKey, syncState.status]);

  const active = syncState.status === "loading"
    ? (asyncState && asyncState.key === renderKey ? asyncState : { status: "loading" as const, svg: null })
    : syncState;

  if (active.status === "ready" && active.svg !== null) {
    return (
      <div
        className={"ds-md-mermaid not-prose"}
        data-testid={"ds-md-mermaid"}
        // beautiful-mermaid 输出纯静态计算 SVG，无脚本标签
        dangerouslySetInnerHTML={{ __html: active.svg }}
      />
    );
  }

  if (active.status === "loading") {
    return (
      <div
        className={"ds-md-mermaid ds-md-mermaid-loading not-prose"}
        style={{ minHeight: 120 }}
        aria-busy="true"
      />
    );
  }

  return fallback;
}

/** 带语言标签、轻量高亮与一键复制的围栏代码块；mermaid 围栏优先渲染矢量图 */
export function MarkdownCodeBlock({
  code,
  lang,
}: {
  code: string;
  lang?: string;
}): React.ReactElement {
  useUiLocale();
  const isMermaid = lang?.trim().toLowerCase() === "mermaid";
  const [copied, setCopied] = React.useState(false);
  const timerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);

  React.useEffect(
    () => () => {
      if (timerRef.current !== null) {
        clearTimeout(timerRef.current);
      }
    },
    [],
  );

  const tokens = React.useMemo(
    () => (isMermaid ? [] : highlightCodeText(code, lang)),
    [code, lang, isMermaid],
  );

  const handleCopy = (event: React.MouseEvent<HTMLButtonElement>): void => {
    event.preventDefault();
    event.stopPropagation();
    void copyTextToClipboard(code).then((ok) => {
      if (!ok) {
        return;
      }
      setCopied(true);
      if (timerRef.current !== null) {
        clearTimeout(timerRef.current);
      }
      timerRef.current = setTimeout(() => {
        setCopied(false);
        timerRef.current = null;
      }, 1600);
    });
  };

  const codeBlock = (
    <div
      className={"ds-md-codeblock not-prose"}
      data-md-no-edit={""}
      data-testid={"ds-md-codeblock"}
    >
      <div className={"ds-md-codehead"}>
        <span className={"ds-md-codelang"} data-testid={"ds-md-codelang"}>
          {lang && lang.trim() !== ""
            ? lang
            : uiMessage("design-system.markdown.codeBlock")}
        </span>
        <Button
          variant={"ghost"}
          size={"xs"}
          icon={copied ? "Check" : "Copy"}
          className={"ds-md-codecopy"}
          data-testid={"ds-md-code-copy"}
          onClick={handleCopy}
        >
          {copied
            ? uiMessage("design-system.markdown.copied")
            : uiMessage("design-system.markdown.copyCode")}
        </Button>
      </div>
      <pre data-lang={lang}>
        <code>
          {tokens.map((tok: HighlightToken, i: number) =>
            tok.cls !== undefined ? (
              <span key={i} className={tok.cls}>
                {tok.text}
              </span>
            ) : (
              tok.text
            ),
          )}
        </code>
      </pre>
    </div>
  );

  if (isMermaid && code.trim() !== "") {
    return <MarkdownMermaidDiagram code={code} fallback={codeBlock} />;
  }

  return codeBlock;
}

/** 支持相对路径、SVG、>2 MB 阈值按需加载及点击放大灯箱的 Markdown 图片块 */
export function MarkdownImageBlock({
  src,
  alt,
  size,
  docPath,
  files,
  storage,
  onOpenLightbox,
}: {
  src: string;
  alt: string;
  size: "s" | "m" | "full";
  docPath?: string;
  files?: FileTable;
  storage?: StorageCatalog;
  onOpenLightbox?: (image: LightboxImageState) => void;
}): React.ReactElement {
  useUiLocale();
  const isDataUri = /^data:/i.test(src);
  const resolvedPath = isDataUri
    ? null
    : resolveRelativeDocPath(docPath, src);
  const effectivePath = resolvedPath ?? "";
  const thumbnailSource = useAssetThumbnailSource(files ?? {}, effectivePath);

  const previewFromFiles =
    !isDataUri && resolvedPath !== null && files && Object.hasOwn(files, resolvedPath)
      ? typeof filePreviewUrl === "function"
        ? filePreviewUrl(files, resolvedPath, storage)
        : null
      : null;

  const projectUrl =
    !isDataUri && resolvedPath !== null
      ? resolveProjectUrl(resolvedPath)
      : null;

  const activeSrc = isDataUri
    ? src
    : thumbnailSource.src ?? previewFromFiles ?? projectUrl;

  // 计算已知体积（内联 data URI / SVG、catalog、_files.json 缓存）
  const projectPath =
    !isDataUri && resolvedPath !== null
      ? resolveProjectPath(resolvedPath)
      : null;
  let syncBytes = 0;
  if (isDataUri) {
    syncBytes = safeEstimateDataUriBytes(src);
  } else if (resolvedPath !== null && projectPath !== null) {
    const heldBytes =
      files && typeof resolvedAssetFileBytes === "function"
        ? resolvedAssetFileBytes(files, resolvedPath)
        : 0;
    const catalogBytes =
      files && storage && typeof binaryFileBytes === "function"
        ? binaryFileBytes(files, resolvedPath, storage)
        : 0;
    const entryBytes =
      typeof addressedFileEntry === "function"
        ? (addressedFileEntry(projectPath)?.size ?? 0)
        : 0;
    const listedBytes = readCachedListingSize(projectPath) ?? 0;
    let inlineContentBytes = 0;
    if (files && Object.hasOwn(files, resolvedPath)) {
      const content = files[resolvedPath];
      const pointer =
        typeof storagePointerForFile === "function"
          ? storagePointerForFile(resolvedPath, content)
          : null;
      if (pointer === null && typeof content === "string") {
        if (/^data:/i.test(content)) {
          inlineContentBytes = safeEstimateDataUriBytes(content);
        } else if (/\.svg$/i.test(resolvedPath)) {
          inlineContentBytes = new TextEncoder().encode(content).length;
        }
      }
    }
    syncBytes =
      heldBytes || catalogBytes || entryBytes || listedBytes || inlineContentBytes;
  }

  const isSvg = Boolean(
    (resolvedPath !== null && /\.svg$/i.test(resolvedPath)) ||
      /\.svg(?:[?#].*)?$/i.test(src) ||
      (activeSrc !== null && /^data:image\/svg\+xml/i.test(activeSrc)),
  );

  const [probedBytes, setProbedBytes] = React.useState<number | null>(null);
  const [probing, setProbing] = React.useState<boolean>(
    !isDataUri &&
      syncBytes === 0 &&
      activeSrc !== null &&
      !/^data:/i.test(activeSrc),
  );
  const [loadFailed, setLoadFailed] = React.useState(false);
  const [thumbState, setThumbState] = React.useState<{
    status: "idle" | "loading" | "ready" | "fallback";
    url: string | null;
  }>({ status: "idle", url: null });

  React.useEffect(() => {
    setLoadFailed(false);
    setProbedBytes(null);
    if (
      isDataUri ||
      syncBytes > 0 ||
      activeSrc === null ||
      /^data:/i.test(activeSrc) ||
      typeof fetch !== "function"
    ) {
      setProbing(false);
      return;
    }
    let cancelled = false;
    const controller = new AbortController();
    setProbing(true);

    (async () => {
      // 优先读取 _files.json 文件大小（同时兼容直连 HTTP 与 editor-relay srcdoc 通道）
      if (projectPath !== null) {
        const listingSizes = await fetchProjectListingSizes();
        if (cancelled) {
          return;
        }
        const listedSize = listingSizes?.get(projectPath);
        if (listedSize !== undefined && listedSize > 0) {
          setProbedBytes(listedSize);
          return;
        }
      }
      if (!/^blob:/i.test(activeSrc)) {
        const res = await fetch(activeSrc, {
          method: "HEAD",
          credentials: "same-origin",
          signal: controller.signal,
        });
        const lenHeader = res.headers.get("content-length");
        const parsed = lenHeader ? Number(lenHeader) : Number.NaN;
        if (!cancelled && Number.isFinite(parsed) && parsed > 0) {
          setProbedBytes(parsed);
        }
      }
    })()
      .catch(() => {})
      .finally(() => {
        if (!cancelled && !controller.signal.aborted) {
          setProbing(false);
        }
      });

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [src, activeSrc, isDataUri, syncBytes, projectPath]);

  const effectiveBytes = syncBytes > 0 ? syncBytes : (probedBytes ?? 0);
  const isLargeImage =
    !probing &&
    effectiveBytes > MARKDOWN_IMAGE_AUTO_LOAD_LIMIT_BYTES &&
    !isSvg;

  // > 2 MB 位图在离屏按比例降采样后内嵌正文，点击再打开原图灯箱
  React.useEffect(() => {
    if (!isLargeImage || activeSrc === null) {
      setThumbState({ status: "idle", url: null });
      return;
    }
    let cancelled = false;
    let createdUrl: string | null = null;
    const controller = new AbortController();
    setThumbState({ status: "loading", url: null });

    createDownsampledImageUrl(
      activeSrc,
      DOWNSAMPLED_MAX_DIMENSION,
      controller.signal,
    )
      .then((objectUrl) => {
        if (cancelled) {
          URL.revokeObjectURL(objectUrl);
          return;
        }
        createdUrl = objectUrl;
        setThumbState({ status: "ready", url: objectUrl });
      })
      .catch(() => {
        if (!cancelled && !controller.signal.aborted) {
          setThumbState({ status: "fallback", url: null });
        }
      });

    return () => {
      cancelled = true;
      controller.abort();
      if (createdUrl !== null) {
        URL.revokeObjectURL(createdUrl);
      }
    };
  }, [isLargeImage, activeSrc]);

  if (
    probing ||
    (isLargeImage &&
      (thumbState.status === "idle" || thumbState.status === "loading"))
  ) {
    return (
      <div
        className={"ds-md-img-guard ds-md-img-checking not-prose"}
        data-md-no-edit={""}
        data-testid={"ds-md-img-checking"}
      >
        <Icon name={"Image"} size={"sm"} className={"text-muted"} />
        <span className={"text-caption text-secondary"}>
          {uiMessage("design-system.markdown.loadingImage")}
        </span>
      </div>
    );
  }

  if (activeSrc === null || loadFailed) {
    return (
      <div
        className={"ds-md-img-guard ds-md-img-error not-prose"}
        data-md-no-edit={""}
        data-testid={"ds-md-img-error"}
      >
        <Icon name={"Image"} size={"sm"} className={"text-muted"} />
        <span className={"min-w-0 truncate text-caption text-secondary"}>
          {uiMessage("design-system.markdown.imageLoadFailed")}
          {": "}
          <span className={"font-mono"}>{src}</span>
        </span>
      </div>
    );
  }

  const sizeClass =
    size === "s"
      ? "ds-md-img--s"
      : size === "m"
        ? "ds-md-img--m"
        : "ds-md-img--full";

  const isHeld =
    resolvedPath !== null &&
    files !== undefined &&
    typeof isHeldFilePointer === "function" &&
    isHeldFilePointer(resolvedPath, files[resolvedPath] ?? "");

  const inlineSrc =
    isLargeImage && thumbState.status === "ready" && thumbState.url !== null
      ? thumbState.url
      : activeSrc;

  const openImageLightbox = (event: React.SyntheticEvent): void => {
    if (onOpenLightbox === undefined) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    onOpenLightbox({
      src: activeSrc,
      alt,
      title: resolvedPath ?? (alt || src),
      isSvg,
    });
  };

  return (
    <figure className={"ds-md-figure"}>
      <button
        type={"button"}
        className={"ds-md-figure-frame not-prose"}
        aria-label={alt || uiMessage("design-system.markdown.enlargeImage")}
        title={uiMessage("design-system.markdown.enlargeImage")}
        onClick={openImageLightbox}
      >
        <img
          key={thumbnailSource.part}
          src={inlineSrc}
          alt={alt}
          className={"ds-md-img " + sizeClass}
          data-testid={"ds-md-image"}
          data-md-large={isLargeImage ? "true" : undefined}
          data-md-downsampled={
            isLargeImage && thumbState.status === "ready" ? "true" : undefined
          }
          loading={"lazy"}
          onLoad={thumbnailSource.onLoad}
          onError={(event: React.SyntheticEvent<HTMLImageElement>) => {
            if (isLargeImage && thumbState.status === "ready") {
              setThumbState({ status: "fallback", url: null });
              return;
            }
            if (isHeld) {
              thumbnailSource.onError?.(event as unknown as ThumbnailEvent);
              return;
            }
            setLoadFailed(true);
          }}
        />
        {onOpenLightbox !== undefined ? (
          <span className={"ds-md-img-zoom-hint"} aria-hidden={"true"}>
            <Icon name={"ZoomIn"} size={"xs"} />
          </span>
        ) : null}
      </button>
      {alt !== "" ? (
        <figcaption className={"ds-md-figcaption"}>{alt}</figcaption>
      ) : null}
    </figure>
  );
}

/** 点击图片后弹出毛玻璃全屏放大预览灯箱（支持 Esc、点击背景与右上关闭按钮退出） */
export function MarkdownImageLightbox({
  image,
  onClose,
}: {
  image: LightboxImageState | null;
  onClose: () => void;
}): React.ReactElement | null {
  useUiLocale();
  const [naturalDims, setNaturalDims] = React.useState<{
    w: number;
    h: number;
  } | null>(null);

  React.useEffect(() => {
    setNaturalDims(null);
  }, [image?.src]);

  React.useEffect(() => {
    if (image === null || typeof window === "undefined") {
      return;
    }
    const handleKeyDown = (event: KeyboardEvent): void => {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown, true);
    return () => window.removeEventListener("keydown", handleKeyDown, true);
  }, [image, onClose]);

  if (image === null || typeof document === "undefined") {
    return null;
  }

  const isSmallGraphic =
    Boolean(image.isSvg) ||
    (naturalDims !== null &&
      naturalDims.w > 0 &&
      naturalDims.h > 0 &&
      Math.max(naturalDims.w, naturalDims.h) < 240);

  const label =
    image.alt || image.title || uiMessage("design-system.markdown.zoomImage");
  const showPath =
    image.title !== undefined &&
    image.title !== "" &&
    image.title !== image.alt;

  return createPortal(
    <div
      className={"cds-root ds-md-lightbox-backdrop"}
      role={"dialog"}
      aria-modal={"true"}
      aria-label={label}
      data-testid={"ds-md-lightbox"}
      onClick={(event: React.MouseEvent<HTMLDivElement>) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <button
        type={"button"}
        className={"ds-md-lightbox-close"}
        aria-label={uiMessage("design-system.fileBrowser.closePreview")}
        data-testid={"ds-md-lightbox-close"}
        onClick={(event: React.MouseEvent<HTMLButtonElement>) => {
          event.stopPropagation();
          onClose();
        }}
      >
        <Icon name={"X"} size={"sm"} />
      </button>
      <div
        className={"ds-md-lightbox-panel"}
        onClick={(event: React.MouseEvent<HTMLDivElement>) =>
          event.stopPropagation()
        }
      >
        <div
          className={
            isSmallGraphic
              ? "ds-md-lightbox-stage ds-md-lightbox-small-frame"
              : "ds-md-lightbox-stage"
          }
        >
          <img
            src={image.src}
            alt={image.alt}
            className={
              isSmallGraphic
                ? "ds-md-lightbox-img ds-md-lightbox-img--small"
                : "ds-md-lightbox-img"
            }
            onLoad={(event: React.SyntheticEvent<HTMLImageElement>) => {
              const target = event.currentTarget;
              setNaturalDims({
                w: target.naturalWidth,
                h: target.naturalHeight,
              });
            }}
          />
        </div>
        {label !== "" || showPath ? (
          <div className={"ds-md-lightbox-caption"}>
            {label !== "" ? (
              <span className={"ds-md-lightbox-caption-title"}>{label}</span>
            ) : null}
            {showPath ? (
              <span className={"ds-md-lightbox-caption-path"}>{image.title}</span>
            ) : null}
          </div>
        ) : null}
      </div>
    </div>,
    document.body,
  );
}
