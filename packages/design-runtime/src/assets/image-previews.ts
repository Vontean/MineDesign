/** Restored application module; prepare first, initialize in original order. */
import { isBlobAssetUrl } from "../platform/image-upload";

/** 已缓存的内联预览：原始 base64 用于判断是否命中。 */
interface ImagePreviewCacheEntry {
  b64: string;
  url: string;
}

var imagePreviewMaxBytes: number;
var imageMimeByExtension: Map<string, string>;
var imagePreviewCache: Map<string, ImagePreviewCacheEntry>;
var inlineImagePreview: (assetUrl: string) => string | null;
function resolveImagePreviewUrl(
  source: unknown,
  files: Readonly<Record<string, string | undefined>>,
): string | null {
  // 图片地址是作品里的 src 字符串，按原实现直接使用；非字符串时与原来一样抛错。
  let inlineUrl: string | null = inlineImagePreview(source as string);
  if (inlineUrl !== null) return inlineUrl;
  // 图片地址是作品里的 src 字符串，按原实现直接使用；非字符串时与原来一样抛错。
  if (!(source as string).startsWith("./")) return null;
  // 图片地址是作品里的 src 字符串；非字符串时与原来一样抛错。
  let relativePath: string = (source as string).slice(2),
    base64Data: string | undefined = files[relativePath];
  if (typeof base64Data != "string" || base64Data.length > imagePreviewMaxBytes)
    return null;
  let cachedPreview: ImagePreviewCacheEntry | undefined =
    imagePreviewCache.get(relativePath);
  if (cachedPreview !== undefined && cachedPreview.b64 === base64Data) return cachedPreview.url;
  let mimeType: string | undefined = imageMimeByExtension.get(
    relativePath.slice(relativePath.lastIndexOf(".") + 1).toLowerCase(),
  );
  if (mimeType === undefined) return null;
  let dataUrl: string = "data:" + mimeType + ";base64," + base64Data;
  imagePreviewCache.set(relativePath, {
    b64: base64Data,
    url: dataUrl,
  });
  // size > 64 保证至少有一个键。
  imagePreviewCache.size > 64 &&
    // size > 64 保证至少有一个键。
    imagePreviewCache.delete(imagePreviewCache.keys().next().value!);
  return dataUrl;
}
export {
  imageMimeByExtension,
  imagePreviewCache,
  imagePreviewMaxBytes,
  inlineImagePreview,
  resolveImagePreviewUrl,
};
export function installAssetsImagePreviews(): () => void {
  return () => {
    imagePreviewMaxBytes = 256 * 1024;
    imageMimeByExtension = new Map([
      ["png", "image/png"],
      ["jpg", "image/jpeg"],
      ["jpeg", "image/jpeg"],
      ["gif", "image/gif"],
      ["webp", "image/webp"],
      ["svg", "image/svg+xml"],
      ["avif", "image/avif"],
    ]);
    imagePreviewCache = new Map();
    inlineImagePreview = (assetUrl: string): string | null =>
      isBlobAssetUrl(assetUrl)
        ? assetUrl.startsWith("_blob/")
          ? "/" + assetUrl
          : assetUrl
        : null;
  };
}
