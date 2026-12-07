import { errorMessage } from "../../platform/rate-limiter";
import { getAllFileReferencePaths } from "../../platform/external-files";
import { hasPendingFileOverlay } from "../../design-system/type-declarations";
import { saveExternalFileReference } from "../../platform/external-files";
import { ClipboardArtboardsLimit } from "../../editor/clipboard/artboards";
import { ClipboardArtboardsTest } from "../../editor/clipboard/artboards";
import { isFontDataUrl } from "../../editor/clipboard/artboards";
import { PlatformFileContentWebpAvifPattern } from "../../platform/file-content";
import { dataUrlToBlob } from "../../editor/clipboard/file-transfer";
import { dataUrlToFontFile } from "../../editor/clipboard/file-transfer";
import { fileDataUrl } from "../../editor/clipboard/file-transfer";
import { getAssetsCapability } from "../../platform/image-upload";
import { isBlobAssetUrl } from "../../platform/image-upload";
import { isPlayableImage } from "../../editor/clipboard/image-validation";
import { resolveClipboardPictures } from "../../editor/clipboard/assets";
import { uiMessage } from "@minedesign/contracts/ui-messages";
import { uploadDesignFile } from "../working-state";
import {
  makePictureOptions,
  type NotePastePlan,
  type ParsedArtboardClipboard,
  type PasteNoteClip,
  type PastePictureInfo,
  type PreparedPasteFiles,
} from "./external-paste-shared";

interface TransferOptions {
  artboardClipboard: ParsedArtboardClipboard;
  preparedFiles: PreparedPasteFiles;
  pictureAssets: Map<string, string>;
  notePaste: NotePastePlan;
  canAddNotes: boolean;
  signal: AbortSignal;
  uploadedFiles: string[];
  storedPictureFiles: string[];
  announce(message: string): void;
}

export interface PastedAssetTransfers {
  assetUrls: Map<string, string>;
  imageUrls: Map<string, string>;
  uploadedPaths: string[];
  skippedImages: Set<string>;
  assetMeta: Map<string, { bytes: number; type: string }>;
  skippedAssets: Set<string>;
  fontsLeftOutCount: number;
  pictureResult: { landed: PasteNoteClip[]; failed: number };
  undecodableImageKeys: Set<string>;
}

/** 图片可解码性缓存键：扩展名加内容。 */
export function imageKey(path: string, content: string): string {
  return (/\.([^./]+)$/.exec(path)?.[1] ?? "").toLowerCase() + ":" + content;
}

/**
 * Transfer referenced files and collect replacements for the copied artwork.
 * 上传顺序先非字体资源、再字体；图片按最多 4 路并发，失败记为跳过。
 */
export async function transferPastedAssets({
  artboardClipboard, preparedFiles, pictureAssets, notePaste, canAddNotes,
  signal, uploadedFiles, storedPictureFiles, announce,
}: TransferOptions): Promise<PastedAssetTransfers> {
  const assetEntries: [string, string, "asset" | "image"][] = [
      ...Object.entries(artboardClipboard.assets).map(
        ([path, data]): [string, string, "asset"] => [path, data, "asset"],
      ),
      ...Object.entries(preparedFiles.images).map(
        ([path, data]): [string, string, "image"] => [path, data, "image"],
      ),
    ];
  const isFontAsset = assetEntries.map(
    ([, data, kind]) => kind === "asset" && isFontDataUrl(data),
  );
  const sortedEntries = [
      ...assetEntries.filter((assetItem, index) => !isFontAsset[index]),
      ...assetEntries.filter((assetItem, index) => isFontAsset[index]),
    ];
  const assetUrls = new Map<string, string>();
  const imageUrls = new Map<string, string>();
  const uploadedPaths: string[] = [];
  const skippedImages = new Set<string>();
  const assetMeta = new Map<string, { bytes: number; type: string }>();
  const skippedAssets = new Set<string>();
  let fontsLeftOutCount = artboardClipboard.fontsLeftOut ?? 0;
  const uploadBlob = async (blob: Blob): Promise<string | undefined> => {
      const assetsCapability = await getAssetsCapability();
      if (assetsCapability === null || typeof assetsCapability.upload != "function")
        return;
      const mimeType: string = blob.type.split(";")[0].trim();
      const uploadResult = await assetsCapability.upload(
        new Blob([blob], {
          type: mimeType,
        }),
        {
          type: mimeType,
        },
      );
      const uploadedUrl: string | undefined =
        typeof uploadResult?.url == "string" &&
        isBlobAssetUrl(uploadResult.url)
          ? uploadResult.url
          : typeof uploadResult?.id == "string"
            ? "_blob/" + uploadResult.id
            : undefined;
      return uploadedUrl !== undefined &&
        isBlobAssetUrl(uploadedUrl)
        ? uploadedUrl
        : undefined;
    };
  const totalFiles = sortedEntries.length + pictureAssets.size;
  if (totalFiles > 0) {
    const boardCount = preparedFiles.boards.length;
    announce(
      (boardCount === 1
        ? uiMessage("canvas.designCanvas.pastingAnArtboard")
        : uiMessage("canvas.designCanvas.pastingArtboards", { count: String(String(boardCount)) })) +
        `, bringing over ${String(totalFiles)} file${totalFiles === 1 ? "" : "s"}\u2026`,
    );
  }
  if (sortedEntries.length > 0) {
    let nextIndex = 0;
    const uploadWorker = async (): Promise<void> => {
        for (
          let entryIndex = nextIndex++;
          entryIndex < sortedEntries.length && !signal.aborted;
          entryIndex = nextIndex++
        ) {
          const [path, data, kind] = sortedEntries[entryIndex];
          if (
            kind === "asset" &&
            isFontDataUrl(data)
          ) {
            const fontFile = await dataUrlToFontFile(
              data,
              "pasted-font-" + String(entryIndex + 1),
            );
            if (signal.aborted) break;
            const fontUrl = fontFile
              ? await uploadBlob(fontFile).catch((): undefined => undefined)
              : undefined;
            fontUrl === undefined
              ? (fontsLeftOutCount += 1)
              : assetUrls.set(
                  path,
                  fontUrl.startsWith("blob:")
                    ? fontUrl
                    : "/" + fontUrl.replace(/^\//, ""),
                );
            continue;
          }
          const blob: File | null = dataUrlToBlob(
            data,
            kind === "asset"
              ? "pasted-image-" + String(entryIndex + 1)
              : (path.split("/").pop() ?? path).replace(
                  /\.[^.]+$/,
                  "",
                ),
          );
          if (
            kind === "asset" &&
            ClipboardArtboardsTest(data)
          ) {
            const blobUrl = blob
              ? await uploadBlob(blob).catch((): undefined => undefined)
              : undefined;
            blobUrl === undefined || !blob
              ? skippedAssets.add(path)
              : (assetUrls.set(
                  path,
                  blobUrl.startsWith("blob:")
                    ? blobUrl
                    : "/" + blobUrl.replace(/^\//, ""),
                ),
                assetMeta.set(path, {
                  bytes: blob.size,
                  type: blob.type.split(";")[0].trim(),
                }));
            continue;
          }
          if (
            !blob ||
            !(await isPlayableImage(blob))
          ) {
            skippedImages.add(path);
            continue;
          }
          if (signal.aborted) break;
          let storedSrc = data;
          try {
            storedSrc = (
              await uploadDesignFile(
                "appifact",
                null,
                blob,
              )
            ).src;
            storedSrc.startsWith("./") &&
              (uploadedPaths.push(storedSrc.slice(2)),
              uploadedFiles.push(storedSrc.slice(2)));
          } catch {}
          (kind === "asset" ? assetUrls : imageUrls).set(
            path,
            storedSrc,
          );
        }
      };
    await Promise.all(
      Array.from(
        {
          length: Math.min(4, sortedEntries.length),
        },
        uploadWorker,
      ),
    );
  }
  const pictureResult: { landed: PasteNoteClip[]; failed: number } = canAddNotes
      ? await resolveClipboardPictures(
          notePaste.pictures,
          pictureAssets,
          signal,
          makePictureOptions((file: string): void => {
            storedPictureFiles.push(file);
            uploadedPaths.push(file);
            uploadedFiles.push(file);
          }, ClipboardArtboardsLimit),
        )
      : {
          landed: [],
          failed: 0,
        };
  const undecodableImageKeys = new Set<string>();
  for (const [path, content] of Object.entries(
    artboardClipboard.files,
  )) {
    if (signal.aborted) break;
    if (
      !PlatformFileContentWebpAvifPattern.test(path) ||
      imageUrls.has(path) ||
      skippedImages.has(path)
    )
      continue;
    const imageBlob: File | null = dataUrlToBlob(
      fileDataUrl(path, content),
      "carried",
    );
    (!imageBlob ||
      !(await isPlayableImage(imageBlob))) &&
      undecodableImageKeys.add(imageKey(path, content));
  }
  return { assetUrls, imageUrls, uploadedPaths, skippedImages, assetMeta,
    skippedAssets, fontsLeftOutCount, pictureResult, undecodableImageKeys };
}

interface HeldFileOptions {
  artboardClipboard: ParsedArtboardClipboard;
  files: Record<string, string>;
  dropped: { path: string; why: string }[];
  assetUrls: Map<string, string>;
  assetMeta: Map<string, { bytes: number; type: string }>;
  skippedAssets: Set<string>;
  isEditing(): boolean;
}

/** Record uploaded file references and add omissions to the paste report. */
export async function recordPastedReferences({
  artboardClipboard, files, dropped, assetUrls, assetMeta, skippedAssets, isEditing,
}: HeldFileOptions): Promise<void> {
  const heldAssets: [string, string][] = Object.entries(
      artboardClipboard.held ?? {},
    ).filter(
      (
        [path],
        index,
        allHeld,
      ) =>
        allHeld.findIndex(
          ([otherPath]) =>
            otherPath.toLowerCase() === path.toLowerCase(),
        ) === index,
    );
  const knownFilesLower = new Set(
      [
        ...Object.keys(files),
        ...getAllFileReferencePaths(),
      ].map((path) => path.toLowerCase()),
    );
  const isKnownFile = (path: string): boolean =>
      !hasPendingFileOverlay() ||
      knownFilesLower.has(path.toLowerCase());
  isEditing() &&
    (await Promise.all(
      heldAssets.map(
        async ([path, assetKey]): Promise<void> => {
          const assetUrl = assetUrls.get(assetKey);
          const assetInfo = assetMeta.get(assetKey);
          if (assetUrl === undefined || assetInfo === undefined) return;
          const savePromise = saveExternalFileReference(
            path,
            assetUrl,
            assetInfo.bytes,
            assetInfo.type,
            isKnownFile,
          );
          await Promise.race([
            savePromise,
            new Promise(
              (resolve, reject) =>
                setTimeout(
                  () =>
                    reject(new Error("no answer from the store")),
                  8e3,
                ),
            ),
          ]).catch((error: unknown): void => {
            console.warn(
              "design (paste): the pointer document for " +
                path +
                " was not written \u2014 " +
                errorMessage(error),
            );
            dropped.push({
              path: path,
              why: "its upload came over, but could not be recorded here",
            });
          });
        },
      ),
    ));
  const droppedByKind = new Map<string, number>();
  for (const assetKey of skippedAssets) {
    const heldPaths = heldAssets
      .filter(([, key]) => key === assetKey)
      .map(([path]) => path);
    for (const path of heldPaths)
      dropped.push({
        path: path,
        why: "this canvas would not take the upload",
      });
    const assetData = artboardClipboard.assets[assetKey] ?? "";
    const kindLabel = /^data:text\/css/i.test(assetData)
        ? "stylesheet"
        : /^data:text\/javascript/i.test(assetData)
          ? "script"
          : "data file";
    heldPaths.length === 0 &&
      droppedByKind.set(kindLabel, (droppedByKind.get(kindLabel) ?? 0) + 1);
  }
  for (const [kindLabel, count] of droppedByKind)
    dropped.push({
      path:
        count === 1
          ? "a " + kindLabel
          : String(count) + " " + kindLabel + "s",
      why: "this canvas would not take the upload",
    });
}
