/** Restored application module; prepare first, initialize in original order. */
import { isBlobAssetUrl } from "./image-upload";

const blobFetchPromises: Map<string, Promise<string>> = new Map();
const blobObjectUrls: Map<string, string> = new Map();
const blobCacheSizes: Map<string, number> = new Map();
let blobCacheBytes = 0;
const maxBlobCacheBytes = 48 * 1024 * 1024;
const blobFetchFailures: Map<string, number> = new Map();
const blobFailureCooldownMs = 3e4;
function recordBlobCacheSize(assetUrl: string, byteSize: number): void {
  blobCacheSizes.set(assetUrl, byteSize);
  blobCacheBytes += byteSize;
  for (let [value, cachedSize] of blobCacheSizes) {
    if (blobCacheBytes <= maxBlobCacheBytes) break;
    value !== assetUrl &&
      (blobCacheSizes.delete(value),
      blobFetchPromises.delete(value),
      blobObjectUrls.delete(value),
      (blobCacheBytes -= cachedSize));
  }
}
function fetchBlobAsset(
  url: string,
  timeoutMs = 8e3,
  fetchOptions: { ignoreRecentFailure?: boolean } = {},
): Promise<string> {
  let entry = blobFetchPromises.get(url);
  if (entry !== undefined) return entry;
  let recentFailureAt = blobFetchFailures.get(url);
  if (
    recentFailureAt !== undefined &&
    fetchOptions.ignoreRecentFailure !== true &&
    Date.now() - recentFailureAt < blobFailureCooldownMs
  )
    return Promise.reject(new Error("blob fetch failed recently"));
  let value = (async (): Promise<string> => {
    if (!isBlobAssetUrl(url))
      throw new Error("not a blob ref");
    let abortController =
        typeof AbortController == "function"
          ? new AbortController()
          : undefined,
      timeoutId = setTimeout(() => abortController?.abort(), timeoutMs);
    try {
      let response = await fetch(url, {
        credentials: "same-origin",
        signal: abortController?.signal,
      });
      if (!response.ok)
        throw Object.assign(
          new Error("blob fetch " + String(response.status)),
          {
            status: response.status,
          },
        );
      let blob = await response.blob();
      return await new Promise<string>(
        (resolveDataUrl: (dataUrl: string) => void, rejectDataUrl: (error: Error) => void) => {
          let reader = new FileReader();
          reader.onload = (): void => resolveDataUrl(String(reader.result));
          reader.onerror = (): void =>
            rejectDataUrl(new Error("blob read failed"));
          reader.readAsDataURL(blob);
        },
      );
    } finally {
      clearTimeout(timeoutId);
    }
  })();
  blobFetchPromises.set(url, value);
  value.then(
    (items: string) => {
      blobObjectUrls.set(url, items);
      recordBlobCacheSize(url, items.length);
    },
    () => {
      blobFetchPromises.delete(url);
      blobFetchFailures.set(url, Date.now());
    },
  );
  return value;
}
function getCachedBlobObjectUrl(assetUrl: string): string | undefined {
  return blobObjectUrls.get(assetUrl);
}
export {
  blobCacheBytes,
  blobCacheSizes,
  blobFailureCooldownMs,
  blobFetchFailures,
  blobFetchPromises,
  blobObjectUrls,
  fetchBlobAsset,
  getCachedBlobObjectUrl,
  maxBlobCacheBytes,
  recordBlobCacheSize,
};
