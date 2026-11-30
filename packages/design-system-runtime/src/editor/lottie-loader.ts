import type * as Model from "../contracts";
import type * as Application from "../contracts/application";
import { assetFileFingerprint } from "./asset-metadata";
import { bytesToFileDataUrl } from "./asset-resources";
import { readDownloadFileBytes } from "./asset-upload";
import { parseDataUriHeader, storagePointerForFile } from "../model/file-policy";
import {
  extractLottieMetadata,
  isLottieDataObject,
  type LottieMetadata,
} from "../model/lottie-detect";

export interface ParsedLottieAsset {
  animationData: Record<string, unknown>;
  meta: LottieMetadata;
}

const MAX_LOTTIE_ENTRY_BYTES = 16 * 1024 * 1024;
const MAX_LOTTIE_CACHE_ENTRIES = 100;
const lottieCache = new Map<string, Promise<ParsedLottieAsset | null>>();

interface ZipCentralEntry {
  name: string;
  method: number;
  compressedSize: number;
  uncompressedSize: number;
  localOffset: number;
}

function readZipCentralDirectory(bytes: Uint8Array): ZipCentralEntry[] | null {
  if (bytes.length < 22) {
    return null;
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const searchStart = Math.max(0, bytes.length - 65557);
  let eocdOffset = -1;
  for (let i = bytes.length - 22; i >= searchStart; i--) {
    if (
      view.getUint32(i, true) === 0x06054b50 &&
      i + 22 + view.getUint16(i + 20, true) === bytes.length
    ) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset < 0) {
    return null;
  }
  const cdSize = view.getUint32(eocdOffset + 12, true);
  const cdOffset = view.getUint32(eocdOffset + 16, true);
  if (cdOffset + cdSize > eocdOffset) {
    return null;
  }
  const decoder = new TextDecoder();
  const entries: ZipCentralEntry[] = [];
  for (let cursor = cdOffset; cursor < cdOffset + cdSize;) {
    if (cursor + 46 > cdOffset + cdSize || view.getUint32(cursor, true) !== 0x02014b50) {
      return null;
    }
    const method = view.getUint16(cursor + 10, true);
    const compressedSize = view.getUint32(cursor + 20, true);
    const uncompressedSize = view.getUint32(cursor + 24, true);
    const nameLen = view.getUint16(cursor + 28, true);
    const extraLen = view.getUint16(cursor + 30, true);
    const commentLen = view.getUint16(cursor + 32, true);
    const localOffset = view.getUint32(cursor + 42, true);
    const nameStart = cursor + 46;
    const next = nameStart + nameLen + extraLen + commentLen;
    if (next > cdOffset + cdSize) {
      return null;
    }
    const name = decoder.decode(bytes.subarray(nameStart, nameStart + nameLen));
    entries.push({ name, method, compressedSize, uncompressedSize, localOffset });
    cursor = next;
  }
  return entries;
}

async function inflateRawDeflate(compressed: Uint8Array): Promise<Uint8Array | null> {
  if (typeof DecompressionStream !== "function") {
    return null;
  }
  try {
    const stream = new Blob([compressed as BlobPart])
      .stream()
      .pipeThrough(new DecompressionStream("deflate-raw"));
    const reader = stream.getReader();
    const chunks: Uint8Array[] = [];
    let total = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) {
        break;
      }
      if (value !== undefined) {
        total += value.byteLength;
        if (total > MAX_LOTTIE_ENTRY_BYTES) {
          await reader.cancel();
          return null;
        }
        chunks.push(value);
      }
    }
    const output = new Uint8Array(total);
    let offset = 0;
    for (const chunk of chunks) {
      output.set(chunk, offset);
      offset += chunk.byteLength;
    }
    return output;
  } catch {
    return null;
  }
}

async function extractZipEntryBytes(
  bytes: Uint8Array,
  entry: ZipCentralEntry,
): Promise<Uint8Array | null> {
  if (
    entry.uncompressedSize > MAX_LOTTIE_ENTRY_BYTES ||
    entry.compressedSize > MAX_LOTTIE_ENTRY_BYTES ||
    entry.localOffset + 30 > bytes.length
  ) {
    return null;
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (view.getUint32(entry.localOffset, true) !== 0x04034b50) {
    return null;
  }
  const nameLen = view.getUint16(entry.localOffset + 26, true);
  const extraLen = view.getUint16(entry.localOffset + 28, true);
  const dataStart = entry.localOffset + 30 + nameLen + extraLen;
  const dataEnd = dataStart + entry.compressedSize;
  if (dataEnd > bytes.length) {
    return null;
  }
  const compressed = bytes.subarray(dataStart, dataEnd);
  if (entry.method === 0) {
    return compressed;
  }
  if (entry.method === 8) {
    return inflateRawDeflate(compressed);
  }
  return null;
}

function mimeForEmbeddedAssetName(name: string): string {
  const lower = name.toLowerCase();
  if (lower.endsWith(".png")) return "image/png";
  if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) return "image/jpeg";
  if (lower.endsWith(".webp")) return "image/webp";
  if (lower.endsWith(".gif")) return "image/gif";
  if (lower.endsWith(".avif")) return "image/avif";
  if (lower.endsWith(".svg")) return "image/svg+xml";
  return "application/octet-stream";
}

function decodeUtf8Text(bytes: Uint8Array): string | null {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return null;
  }
}

/** 解析纯 JSON 格式的 Lottie 动效，返回动画对象与元数据。 */
export function parseLottieJsonText(text: string): ParsedLottieAsset | null {
  try {
    const parsed: unknown = JSON.parse(text.replace(/^\uFEFF/, ""));
    if (!isLottieDataObject(parsed)) {
      return null;
    }
    const meta = extractLottieMetadata(parsed);
    if (meta === null) {
      return null;
    }
    return {
      animationData: parsed,
      meta,
    };
  } catch {
    return null;
  }
}

/** 离线解析 `.lottie` (dotLottie v1/v2 ZIP 容器)，支持 STORE 与 DEFLATE 压缩，并内联包内图片资源。 */
export async function parseDotLottieBytes(
  bytes: Uint8Array,
): Promise<ParsedLottieAsset | null> {
  const entries = readZipCentralDirectory(bytes);
  if (entries === null || entries.length === 0) {
    return null;
  }
  const byName = new Map(entries.map((entry) => [entry.name, entry]));
  const candidateNames: string[] = [];

  const manifestEntry = byName.get("manifest.json");
  if (manifestEntry !== undefined) {
    const manifestBytes = await extractZipEntryBytes(bytes, manifestEntry);
    const manifestText = manifestBytes ? decodeUtf8Text(manifestBytes) : null;
    if (manifestText !== null) {
      try {
        const manifest = JSON.parse(manifestText.replace(/^\uFEFF/, "")) as {
          animations?: Array<{ id?: unknown }>;
        };
        const firstId = manifest?.animations?.[0]?.id;
        if (typeof firstId === "string" && firstId !== "") {
          const normalizedId = firstId.replace(/\.json$/i, "");
          candidateNames.push(
            `animations/${normalizedId}.json`,
            `a/${normalizedId}.json`,
            firstId,
          );
        }
      } catch {}
    }
  }

  for (const entry of entries) {
    if (
      /^(?:a|animations)\/[^/]+\.json$/i.test(entry.name) &&
      !candidateNames.includes(entry.name)
    ) {
      candidateNames.push(entry.name);
    }
  }
  for (const entry of entries) {
    if (
      entry.name !== "manifest.json" &&
      /\.json$/i.test(entry.name) &&
      !candidateNames.includes(entry.name)
    ) {
      candidateNames.push(entry.name);
    }
  }

  let animationData: Record<string, unknown> | null = null;
  let meta: LottieMetadata | null = null;
  for (const candidate of candidateNames) {
    const entry = byName.get(candidate);
    if (entry === undefined) {
      continue;
    }
    const rawBytes = await extractZipEntryBytes(bytes, entry);
    const rawText = rawBytes ? decodeUtf8Text(rawBytes) : null;
    if (rawText === null) {
      continue;
    }
    const parsed = parseLottieJsonText(rawText);
    if (parsed !== null) {
      animationData = parsed.animationData;
      meta = parsed.meta;
      break;
    }
  }
  if (animationData === null || meta === null) {
    return null;
  }

  // 将 dotLottie 包内引用的外置图片转为 data URL，确保离线且不触发外部网络请求
  if (Array.isArray(animationData.assets)) {
    for (const item of animationData.assets) {
      if (typeof item !== "object" || item === null) {
        continue;
      }
      const assetObj = item as Record<string, unknown>;
      const fileRef = typeof assetObj.p === "string" ? assetObj.p : "";
      if (fileRef === "" || /^data:/i.test(fileRef)) {
        continue;
      }
      const prefix = typeof assetObj.u === "string" ? assetObj.u : "";
      const lookupPaths = [
        prefix + fileRef,
        `images/${fileRef}`,
        `i/${fileRef}`,
        fileRef,
      ];
      for (const imgPath of lookupPaths) {
        const cleanPath = imgPath.replace(/^\/+/, "");
        const imgEntry = byName.get(cleanPath);
        if (imgEntry === undefined) {
          continue;
        }
        const imgBytes = await extractZipEntryBytes(bytes, imgEntry);
        if (imgBytes !== null) {
          assetObj.u = "";
          assetObj.p = bytesToFileDataUrl(
            mimeForEmbeddedAssetName(cleanPath),
            imgBytes,
          );
          assetObj.e = 1;
          break;
        }
      }
    }
  }

  return { animationData, meta };
}

async function resolveLottieAsset(
  asset: Pick<Application.EditorAsset, "path" | "ext">,
  files: Model.FileTable,
  storage: Model.StorageCatalog,
): Promise<ParsedLottieAsset | null> {
  const raw = files[asset.path];
  if (raw === undefined) {
    return null;
  }
  const isDotLottie = asset.ext.toLowerCase() === "lottie";
  if (
    !isDotLottie &&
    storagePointerForFile(asset.path, raw) === null &&
    parseDataUriHeader(raw) === null
  ) {
    return parseLottieJsonText(raw);
  }
  const bytes = await readDownloadFileBytes(files, asset.path, storage);
  if (bytes === null) {
    return null;
  }
  if (isDotLottie) {
    return parseDotLottieBytes(bytes);
  }
  const text = decodeUtf8Text(bytes);
  return text !== null ? parseLottieJsonText(text) : null;
}

/** 按内容指纹缓存并加载 Lottie 动效，每次返回深拷贝以免 lottie-web 就地修改污染缓存。 */
export async function loadLottieAsset(
  asset: Pick<Application.EditorAsset, "path" | "ext">,
  files: Model.FileTable,
  storage: Model.StorageCatalog,
): Promise<ParsedLottieAsset | null> {
  const key = assetFileFingerprint(files, asset.path, storage);
  let promise = lottieCache.get(key);
  if (promise === undefined) {
    if (lottieCache.size >= MAX_LOTTIE_CACHE_ENTRIES) {
      const oldest = lottieCache.keys().next().value;
      if (oldest !== undefined) {
        lottieCache.delete(oldest);
      }
    }
    promise = resolveLottieAsset(asset, files, storage).then((result) => {
      if (result === null) {
        lottieCache.delete(key);
      }
      return result;
    });
    lottieCache.set(key, promise);
  }
  const resolved = await promise;
  if (resolved === null) {
    return null;
  }
  return {
    animationData: structuredClone(resolved.animationData),
    meta: resolved.meta,
  };
}
