/** 素材导入白名单：先看扩展名，再对照 MIME 与文件内容，不能只靠改扩展名放行。 */

import { fileExtension } from "../model/file-policy";

type Sniffer = (head: Uint8Array) => boolean;

const startsWith = (head: Uint8Array, bytes: number[], offset = 0): boolean =>
  head.length >= offset + bytes.length && bytes.every((byte, index) => head[offset + index] === byte);
const ascii = (text: string): number[] => Array.from(text, (char) => char.charCodeAt(0));
const asciiAt = (head: Uint8Array, text: string, offset: number): boolean => startsWith(head, ascii(text), offset);
const hasBrand = (head: Uint8Array, brands: string[]): boolean =>
  asciiAt(head, "ftyp", 4) && brands.some((brand) => asciiAt(head, brand, 8));
const looksLikeSvg: Sniffer = (head) =>
  /^\s*(?:(?:<\?[\s\S]*?\?>|<!--[\s\S]*?-->|<!DOCTYPE\s+svg[^>]*>)\s*)*<svg[\s/>]/.test(
    new TextDecoder("utf-8").decode(head),
  );
const looksLikeIsoVideo: Sniffer = (head) =>
  asciiAt(head, "ftyp", 4) || ["moov", "mdat", "wide", "free", "skip"].some((box) => asciiAt(head, box, 4));

/** 扩展名到 { MIME 判断, 内容签名 }。MIME 为空或 octet-stream 时不参与判断。 */
const ALLOWED_ASSETS: Record<string, { mime: RegExp; content: Sniffer }> = {
  png: { mime: /^image\/png$/, content: (head) => startsWith(head, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]) },
  jpg: { mime: /^image\/jpe?g$/, content: (head) => startsWith(head, [0xff, 0xd8, 0xff]) },
  jpeg: { mime: /^image\/jpe?g$/, content: (head) => startsWith(head, [0xff, 0xd8, 0xff]) },
  webp: { mime: /^image\/webp$/, content: (head) => asciiAt(head, "RIFF", 0) && asciiAt(head, "WEBP", 8) },
  gif: { mime: /^image\/gif$/, content: (head) => asciiAt(head, "GIF8", 0) },
  avif: { mime: /^image\/avif$/, content: (head) => hasBrand(head, ["avif", "avis"]) },
  svg: { mime: /^image\/svg\+xml$/, content: looksLikeSvg },
  woff: { mime: /^(font\/woff|application\/(x-)?font-woff)$/, content: (head) => asciiAt(head, "wOFF", 0) },
  woff2: { mime: /^(font\/woff2|application\/(x-)?font-woff2)$/, content: (head) => asciiAt(head, "wOF2", 0) },
  ttf: {
    mime: /^(font\/(ttf|sfnt)|application\/(x-)?(font-ttf|truetype|x-font-ttf))$/,
    content: (head) => startsWith(head, [0, 1, 0, 0]) || asciiAt(head, "true", 0) || asciiAt(head, "ttcf", 0),
  },
  otf: {
    mime: /^(font\/(otf|sfnt)|application\/(x-)?(font-otf|font-opentype|vnd\.ms-opentype))$/,
    content: (head) => asciiAt(head, "OTTO", 0) || startsWith(head, [0, 1, 0, 0]),
  },
  mp4: { mime: /^video\/mp4$/, content: looksLikeIsoVideo },
  mov: { mime: /^video\/quicktime$/, content: looksLikeIsoVideo },
  webm: { mime: /^video\/webm$/, content: (head) => startsWith(head, [0x1a, 0x45, 0xdf, 0xa3]) },
  pdf: { mime: /^application\/pdf$/, content: (head) => asciiAt(head, "%PDF", 0) },
  lottie: {
    mime: /^application\/(zip|x-zip-compressed|x-lottie|zip\+dotlottie)$/,
    content: (head) => startsWith(head, [0x50, 0x4b, 0x03, 0x04]),
  },
  // .json 的内容另由 isLottieJson 判断
  json: { mime: /^(application|text)\/(json|plain)$/, content: () => true },
};

const SNIFF_BYTES = 65536;

// dotLottie 1.x 使用 animations/，2.x 使用 a/。只读取 ZIP 目录，不解压文件。
async function hasDotLottieEntries(file: File): Promise<boolean> {
  const trailer = new DataView(await file.slice(-65557).arrayBuffer());
  for (let end = trailer.byteLength - 22; end >= 0; end--) {
    if (trailer.getUint32(end, true) !== 0x06054b50 ||
        end + 22 + trailer.getUint16(end + 20, true) !== trailer.byteLength) continue;
    const size = trailer.getUint32(end + 12, true);
    const start = trailer.getUint32(end + 16, true);
    if (start + size !== file.size - trailer.byteLength + end) return false;
    const directory = new DataView(await file.slice(start, start + size).arrayBuffer());
    const decoder = new TextDecoder();
    let hasManifest = false;
    let hasAnimation = false;
    for (let entry = 0; entry < size;) {
      if (entry + 46 > size || directory.getUint32(entry, true) !== 0x02014b50) return false;
      const nameLength = directory.getUint16(entry + 28, true);
      const nameStart = entry + 46;
      const next = nameStart + nameLength +
        directory.getUint16(entry + 30, true) + directory.getUint16(entry + 32, true);
      if (next > size) return false;
      const name = decoder.decode(new Uint8Array(directory.buffer, nameStart, nameLength));
      hasManifest ||= name === "manifest.json";
      hasAnimation ||= /^(?:a|animations)\/[^/]+\.json$/.test(name);
      entry = next;
    }
    return hasManifest && hasAnimation;
  }
  return false;
}

/** Lottie 顶层必须有版本、帧率、起止帧与图层。 */
export function isLottieJson(text: string): boolean {
  try {
    const data: unknown = JSON.parse(text.replace(/^\uFEFF/, ""));
    if (typeof data !== "object" || data === null || Array.isArray(data)) return false;

    return (
      "v" in data && typeof data.v === "string" &&
      "fr" in data && typeof data.fr === "number" &&
      "ip" in data && typeof data.ip === "number" &&
      "op" in data && typeof data.op === "number" &&
      "layers" in data && Array.isArray(data.layers)
    );
  } catch {
    return false;
  }
}

/** 同步判断：扩展名在白名单内，且 MIME 不与扩展名矛盾。 */
export function hasAllowedAssetType(name: string, mime: string): boolean {
  const rule = Object.hasOwn(ALLOWED_ASSETS, fileExtension(name)) ? ALLOWED_ASSETS[fileExtension(name)] : undefined;
  if (rule === undefined) return false;
  const type = mime.split(";")[0]?.trim().toLowerCase() ?? "";
  return type === "" || type === "application/octet-stream" || rule.mime.test(type);
}

/** 完整判断：在 hasAllowedAssetType 之上核对文件内容。 */
export async function isSupportedAssetFile(file: File): Promise<boolean> {
  if (!hasAllowedAssetType(file.name, file.type)) return false;
  const extension = fileExtension(file.name);
  if (extension === "json") return isLottieJson(await file.text());
  const head = new Uint8Array(await file.slice(0, SNIFF_BYTES).arrayBuffer());
  return ALLOWED_ASSETS[extension].content(head) &&
    (extension !== "lottie" || await hasDotLottieEntries(file));
}
