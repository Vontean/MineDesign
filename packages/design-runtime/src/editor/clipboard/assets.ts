/** Restored application module; prepare first, initialize in original order. */
import { isSupportedDataImage, replaceClipboardPictureSource } from "./annotations";
import { ClipboardArtboardsLimit, ClipboardArtboardsResolvedValue, maxAssetBytes } from "./artboards";
import { dataUrlToBlob } from "./file-transfer";
import { readRasterImagePixels } from "./image-validation";
import type { ClipboardNotePlacement } from "../../contracts/clipboard";

interface ClipboardPictureUploadHooks {
  gate(file: Blob): string | null | Promise<string | null>;
  upload(file: Blob): Promise<{ src: string }>;
  stored(path: string): void;
  discard(path: string): Promise<boolean>;
  maxPixels: number;
  timeoutMs?: number;
}
type ClipboardPictureUploadPlacement = ClipboardNotePlacement & { asset?: string };
interface ClipboardPayloadUsage {
  count: number;
  chars: number;
  has(assetKey: string): boolean;
}

const ClipboardAssetsConstant = 6e4;
const ClipboardAssetsHandler = (count: number): number => count * 2560 * 2560;
const clipboardPayloadUsage = (clipboard: {
  assets: Record<string, string>;
  artboards: { src: string }[];
  files: Record<string, string>;
}): ClipboardPayloadUsage => ({
  count: Object.keys(clipboard.assets).length,
  chars: [
    ...clipboard.artboards.map((artboard): string => artboard.src),
    ...Object.values(clipboard.files),
    ...Object.values(clipboard.assets),
  ].reduce(
    (total: number, text: string): number => total + text.length,
    0,
  ),
  has: (assetKey: string): boolean => Object.hasOwn(clipboard.assets, assetKey),
});
async function resolveClipboardPictures(
  placements: ClipboardPictureUploadPlacement[],
  assetsByKey: Map<string, string>,
  abortState: AbortSignal,
  uploadHooks: ClipboardPictureUploadHooks,
): Promise<{ landed: ClipboardNotePlacement[]; failed: number }> {
  let blobsByKey: Map<string, Blob> = new Map(),
    totalPixels = 0;
  // 运行时保证：图片条目由解析流程构造时都带 asset。
  for (let assetKey of new Set(
    placements.map((placement): string | undefined => placement.asset),
  )) {
    // 运行时保证：assetKey 来自带 asset 的图片条目。
    let entry = assetsByKey.get(assetKey!),
      blob: Blob | null =
        entry === undefined
          ? null
          : dataUrlToBlob(
              entry,
              "pasted-picture-" + String(blobsByKey.size + 1),
            ),
      pixelCount: number | undefined =
        blob === null
          ? undefined
          : readRasterImagePixels(
              new Uint8Array(await blob.arrayBuffer()),
            );
    blob === null ||
      pixelCount === undefined ||
      totalPixels + pixelCount > uploadHooks.maxPixels ||
      // 运行时保证：assetKey 来自带 asset 的图片条目。
      ((totalPixels += pixelCount), blobsByKey.set(assetKey!, blob));
  }
  let uploadedSources: Map<string, string> = new Map(),
    pendingBlobs: [string, Blob][] = [...blobsByKey],
    uploadTimeout = (): Promise<null> =>
      new Promise(
        (resolve): ReturnType<typeof setTimeout> =>
          setTimeout(resolve, uploadHooks.timeoutMs ?? ClipboardAssetsConstant, null),
      ),
    uploadWorker = async (): Promise<void> => {
      for (
        let pendingEntry = pendingBlobs.shift();
        pendingEntry !== undefined && !abortState.aborted;
        pendingEntry = pendingBlobs.shift()
      ) {
        let [blobKey, pendingBlob] = pendingEntry;
        if (
          (await Promise.resolve()
            .then(() => uploadHooks.gate(pendingBlob))
            .catch((): string => "refused")) !== null ||
          abortState.aborted
        )
          continue;
        let uploadPromise = Promise.resolve()
            .then((): Promise<{ src: string }> => uploadHooks.upload(pendingBlob))
            .then(
              (uploaded): string | null =>
                typeof uploaded?.src == "string" ? uploaded.src : null,
              (): null => null,
            ),
          uploadedSrc = await Promise.race([uploadPromise, uploadTimeout()]);
        if (uploadedSrc === null) {
          uploadPromise
            .then((abandonedSrc): void => {
              abandonedSrc?.startsWith("./") && uploadHooks.discard(abandonedSrc.slice(2));
            })
            .catch((): void => {});
          continue;
        }
        uploadedSrc.startsWith("./") && uploadHooks.stored(uploadedSrc.slice(2));
        uploadedSources.set(blobKey, uploadedSrc);
      }
    };
  await Promise.all(
    Array.from(
      {
        length: Math.min(4, pendingBlobs.length),
      },
      uploadWorker,
    ),
  );
  let landed = placements.flatMap((placement): ClipboardNotePlacement[] => {
    // 运行时保证：图片条目由解析流程构造时都带 asset。
    let entry = uploadedSources.get(placement.asset!),
      replaced =
        entry === undefined
          ? null
          : replaceClipboardPictureSource(placement, entry);
    return replaced === null ? [] : [replaced];
  });
  return {
    landed: landed,
    failed: placements.length - landed.length,
  };
}
function parseClipboardAssets(
  clipboard: unknown,
  placements: { asset?: string }[],
  usage: ClipboardPayloadUsage = {
    count: 0,
    chars: 0,
    has: (): boolean => false,
  },
): Map<string, string> {
  let entries: Map<string, string> = new Map(),
    // 参数是未知剪贴板载荷；非对象会在下面的 typeof 判断处返回空表。
    clipboardAssets = (clipboard as { assets?: Record<string, string> } | null | undefined)?.assets;
  if (typeof clipboardAssets != "object" || clipboardAssets === null) return entries;
  let { count: assetCount, chars: charCount } = usage;
  for (let { asset: assetKey } of placements) {
    // 运行时保证：图片条目由 parseAnnotationClipboard 构造时都带 asset。
    if (entries.has(assetKey!) || !Object.hasOwn(clipboardAssets, assetKey!)) continue;
    let assetData = clipboardAssets[assetKey!];
    if (
      !(
        typeof assetData != "string" ||
        assetData.length > maxAssetBytes ||
        !isSupportedDataImage(assetData)
      )
    ) {
      // 运行时保证：图片条目由解析流程构造时都带 asset。
      if (!usage.has(assetKey!)) {
        if (
          assetCount >= ClipboardArtboardsLimit ||
          charCount + assetData.length > ClipboardArtboardsResolvedValue
        )
          continue;
        assetCount++;
        charCount += assetData.length;
      }
      // 运行时保证：图片条目由解析流程构造时都带 asset。
      entries.set(assetKey!, assetData);
    }
  }
  return entries;
}
export {
  ClipboardAssetsConstant,
  ClipboardAssetsHandler,
  clipboardPayloadUsage,
  parseClipboardAssets,
  resolveClipboardPictures,
};
