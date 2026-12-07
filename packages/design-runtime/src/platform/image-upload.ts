/** Restored application module; prepare first, initialize in original order. */
import { isEmulator } from "./emulator";
import { awaitHostCapability, hasCapabilityMethod } from "./host-capabilities";
import { downsampleImageBlob, downsampleImageToDataUrl } from "./image-processing";

interface AssetsUploadResult {
  id?: unknown;
  url?: unknown;
  sizeBytes?: unknown;
}
export interface AssetsCapability {
  upload(
    blob: Blob,
    options?: { type?: string },
  ): Promise<AssetsUploadResult | undefined | null>;
}
export interface UploadedAsset {
  id: string;
  src: string;
  bytes: number;
}
interface ImageUploadOptions {
  downsample?: (image: Blob, options: { maxBytes: number }) => Promise<string>;
  maxDataBytes?: number;
  transcode?: (image: Blob) => Promise<Blob>;
  downsize?: (image: Blob) => Promise<Blob>;
}
interface DataUrlUploadResult {
  kind: "data";
  src: string;
  reason: string;
}
interface BlobUploadResult extends UploadedAsset {
  kind: "blob";
}
type ImageUploadResult = DataUrlUploadResult | BlobUploadResult;
type UploadResultSummary =
  | { kind: "blob" }
  | { kind: "data"; reason: string }
  | { kind: "refused"; reason: string };

const blobAssetPathPattern = /^\/?_blob\/[0-9a-f]{32}$/;
const uploadImageMimeTypes = [
  "image/png",
  "image/jpeg",
  "image/gif",
  "image/webp",
  "image/svg+xml",
];
const maxImageUploadBytes = 2 * 1024 * 1024;
const maxDownsampledImageBytes = 1.5 * 1024 * 1024;
const maxImageUploadEdge = 2560;
const downsampleUploadImage = (image: Blob): Promise<Blob> =>
  downsampleImageBlob(image, {
    maxEdge: maxImageUploadEdge,
    maxBytes: maxDownsampledImageBytes,
  });
const expectedUploadFailureReasons: Set<string> = new Set([
  "unavailable",
  "unsupported_type",
  "old_quicktime",
  "unplayable",
  "too_large",
  "not_granted",
  "capability_disabled",
  "capability_removed",
]);
const uploadFailureCodeMap: Readonly<Record<string, string>> = {
  downsize_failed: "invalid_content",
  bad_result: "capability_error",
  upload_failed: "unknown",
  probe_timeout: "transient",
  invalid_request: "internal",
  quota_or_state: "too_large",
  rate_limited: "backpressure",
  store_unavailable: "transient",
  upstream_auth: "capability_error",
  upstream_error: "capability_error",
  transform_error: "capability_error",
};
async function getAssetsCapability(): Promise<AssetsCapability | null> {
  // MineDesign: the host is globalThis.designHost (packages/design/src/editor/design-host.ts), not globalThis.claude.
  let designHost:
    | {
        use?: unknown;
        assets?: AssetsCapability;
      }
    | undefined = (
    globalThis as {
      designHost?: { use?: unknown; assets?: AssetsCapability };
    }
  ).designHost;
  return typeof designHost?.use == "function"
    // 宿主的能力对象由 hasCapabilityMethod 确认带 upload 方法。
    ? ((awaitHostCapability(
        "assets",
        hasCapabilityMethod("upload"),
      )) as Promise<AssetsCapability | null>)
    : typeof designHost?.assets?.upload == "function"
      ? designHost.assets
      : null;
}
function isEmulatorBlobUrl(url: string): boolean {
  return url.startsWith("blob:") && isEmulator();
}
function isBlobAssetUrl(url: string): boolean {
  return blobAssetPathPattern.test(url) || isEmulatorBlobUrl(url);
}
function normalizeUploadedAsset(response: unknown): UploadedAsset | undefined {
  if (typeof response != "object" || response === null) return;
  // 上面的判断确认 response 是非空对象，可按资产字段读取。
  let asset = response as { id?: unknown; url?: unknown; sizeBytes?: unknown },
    id = typeof asset.id == "string" ? asset.id : "",
    url = typeof asset.url == "string" ? asset.url : "",
    src =
      blobAssetPathPattern.test(url) || isEmulatorBlobUrl(url)
        ? url
        : /^[0-9a-f]{32}$/.test(id)
          ? "_blob/" + id
          : "";
  if (src !== "")
    return {
      id: id || src.slice(-32),
      src: src,
      bytes: typeof asset.sizeBytes == "number" ? asset.sizeBytes : 0,
    };
}
async function readImageMaxEdge(image: Blob): Promise<number> {
  try {
    let bitmap = await createImageBitmap(image),
      maxEdge = Math.max(bitmap.width, bitmap.height);
    bitmap.close();
    return maxEdge;
  } catch {
    return 0;
  }
}
async function prepareImageUpload(image: Blob): Promise<Blob> {
  return image.size <= maxDownsampledImageBytes &&
    (await readImageMaxEdge(image)) <= maxImageUploadEdge
    ? image
    : downsampleUploadImage(image);
}
async function uploadImageWithFallback(
  image: Blob,
  uploadOptions: ImageUploadOptions = {},
): Promise<ImageUploadResult> {
  let downsampleToDataUrl = uploadOptions.downsample ?? downsampleImageToDataUrl,
    fallbackToDataUrl: (reason: string) => Promise<DataUrlUploadResult> = async (reason: string): Promise<DataUrlUploadResult> => ({
      kind: "data",
      src: await downsampleToDataUrl(image, {
        maxBytes: uploadOptions.maxDataBytes ?? 70 * 1024,
      }),
      reason: reason,
    }),
    mimeType = image.type,
    canUploadDirectly: boolean = uploadImageMimeTypes.includes(mimeType),
    shouldTranscode: boolean =
      mimeType === "image/avif" ||
      mimeType === "image/bmp" ||
      mimeType === "image/svg+xml";
  if (!canUploadDirectly && !shouldTranscode) return fallbackToDataUrl("unsupported_type");
  let isGif = mimeType === "image/gif";
  if (isGif && image.size > maxImageUploadBytes)
    return fallbackToDataUrl("too_large");
  let assetsCapability = await getAssetsCapability();
  if (assetsCapability === null || typeof assetsCapability.upload != "function")
    return fallbackToDataUrl("unavailable");
  let preparedImage: Blob = image;
  if (!isGif)
    try {
      preparedImage = shouldTranscode
        ? await (uploadOptions.transcode ?? downsampleUploadImage)(image)
        : await (uploadOptions.downsize ?? prepareImageUpload)(image);
    } catch {
      return fallbackToDataUrl("downsize_failed");
    }
  try {
    let uploadedAsset = normalizeUploadedAsset(
      await assetsCapability.upload.call(assetsCapability, preparedImage, {
        type: preparedImage.type || mimeType,
      }),
    );
    return uploadedAsset === undefined
      ? fallbackToDataUrl("bad_result")
      : {
          kind: "blob",
          ...uploadedAsset,
        };
  } catch (error: unknown) {
    let errorCode: string =
      typeof error == "object" && error !== null
        ? String((error as { code?: unknown }).code ?? "")
        : "";
    return fallbackToDataUrl(errorCode || "upload_failed");
  }
}
function classifyUploadResult(source: UploadResultSummary): string[] | null {
  return source.kind === "blob"
    ? ["upload", "success"]
    : expectedUploadFailureReasons.has(source.reason)
      ? null
      : [
          "upload",
          "failure",
          (Object.hasOwn(uploadFailureCodeMap, source.reason)
            ? uploadFailureCodeMap[source.reason]
            : undefined) ?? "capability_error",
        ];
}
export {
  blobAssetPathPattern,
  classifyUploadResult,
  downsampleUploadImage,
  expectedUploadFailureReasons,
  getAssetsCapability,
  isBlobAssetUrl,
  isEmulatorBlobUrl,
  maxDownsampledImageBytes,
  maxImageUploadBytes,
  maxImageUploadEdge,
  normalizeUploadedAsset,
  prepareImageUpload,
  readImageMaxEdge,
  uploadFailureCodeMap,
  uploadImageMimeTypes,
  uploadImageWithFallback,
};
