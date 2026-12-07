import { uiMessage } from '@minedesign/contracts/ui-messages';
/** Restored application module; prepare first, initialize in original order. */
import type {
  ArtboardHtmlReference,
  DesignSystemColor,
  DesignSystemFileFetcher,
  DesignSystemGroupLabels,
  DesignSystemLabelSource,
  DesignSystemModel,
  DesignSystemSource,
  DesignSystemSourceRecord,
  DesignSystemTokenGroup,
  DesignSystemTypeStyle,
  HtmlReferenceStore,
} from "../contracts/design-system";
import type { FileReference, FileReferenceList } from "../platform/file-references";
import { DesignSystemPublishedFilesAlias, DesignSystemPublishedFilesCache, DesignSystemPublishedFilesFromEntriesValue, DesignSystemPublishedFilesSubscribers } from "./published-files";
import { parseCompleteDesignSystem } from "./token-parsing";
import { getTypeDeclarationReferences, parseFileReferencesValue, parseFontFileReferences, PlatformExternalFilesItems } from "../platform/external-files";
import { maxDeclarationFileBytes as maxDeclarationFileLength, ProjectValue } from "../platform/file-content";
import { loadReferencedFiles, parseFileReferences, PlatformFileReferencesLimit, maxDeclarationFiles as maxDeclarationFileCount } from "../platform/file-references";
import { getAssetsCapability, isBlobAssetUrl } from "../platform/image-upload";

import { set_DesignSystemPublishedFilesAlias, set_DesignSystemPublishedFilesFromEntriesValue } from "./published-files";
import { set_PlatformExternalFilesItems, set_PlatformExternalFilesResolvedValue, set_PlatformExternalFilesResolvedValue_2, set_parseFileReferencesValue } from "../platform/external-files";
let DesignSystemTypeDeclarationsRegistry: Record<string, string> = {};
let DesignSystemTypeDeclarationsAlias: string = "[]";
let DesignSystemTypeDeclarationsFailedValue: FileReference[] = [];
let DesignSystemTypeDeclarationsResolvedValue: number = 0;
var declarationFetcher: DesignSystemFileFetcher | undefined;
const DesignSystemTypeDeclarationsSubscribers: Set<() => void> = new Set();
let pendingFileOverlay: boolean = false;
const DesignSystemTypeDeclarationsItems: number[] = [3e3, 15e3, 6e4];
const retryCooldownMs: number = 5 * 6e4;
let failedOverlayFiles: FileReference[] = [];
let nextOverlayRetryAt: number = 0;
var DesignSystemTypeDeclarationsTextEncoder: TextEncoder;
const DesignSystemTypeDeclarationsReduce: () => number = (): number =>
  Object.values(DesignSystemPublishedFilesFromEntriesValue).reduce(
    (totalBytes: number, text: string): number =>
      totalBytes +
      DesignSystemTypeDeclarationsTextEncoder.encode(text).length,
    0,
  );
const maxHtmlReferenceBytes: number = 2 * 1024 * 1024;
const ApplicationJsonValue: string = "application/json";
const DesignSystemTypeDeclarationsDelayMs: number = 15e3;
const DesignSystemTypeDeclarationsCache: Map<string, string> = new Map();
const blobUrlByHtmlHash: Map<string, string> = new Map();
const pendingHtmlFetches: Set<string> = new Set();
const lastPublishAtByHtmlHash: Map<string, number> = new Map();
const DesignSystemTypeDeclarationsLimit: number = 6e4;
const htmlReferenceByArtboardPath: Map<string, ArtboardHtmlReference> = new Map();
var htmlReferenceStore: HtmlReferenceStore | undefined;
const htmlReferenceListeners: Set<(artboardPaths: string[]) => void> = new Set();
var htmlReferenceUploadWaiters: ReturnType<typeof setTimeout> | undefined;
const oversizedHtmlHashes: Set<string> = new Set();
const DesignSystemTypeDeclarationsReplace: (path: string) => string = (path: string): string =>
  path.replace(/^\//, "");
const DesignSystemTypeDeclarationsGet: (htmlHash: string) => boolean = (htmlHash: string): boolean => {
  let entry = lastPublishAtByHtmlHash.get(htmlHash);
  return (
    entry !== undefined &&
    Date.now() - entry < DesignSystemTypeDeclarationsLimit
  );
};
let isUploadUnavailable: boolean = false;
const declarationDebounceMs: number = 800;
const pendingHtmlByArtboardPath: Map<string, string> = new Map();
const publishTimerByArtboardPath: Map<string, ReturnType<typeof setTimeout>> = new Map();
const uploadingArtboardPaths: Set<string> = new Set();
const DesignSystemTypeDeclarationsGetLength: (text: string) => number = (text: string): number =>
  new TextEncoder().encode(text).length;
const DesignSystemsKey: string = "design-systems";
const DesignSystemTypeDeclarationsAZaZAZaZPattern: RegExp = /^[A-Za-z0-9][A-Za-z0-9_.-]{0,63}$/;
const DesignSystemTypeDeclarationsMax: (unitValue: number) => number = (unitValue: number): number =>
  Math.max(0, Math.min(1, unitValue));
const DesignSystemTypeDeclarationsPadStart: (unitValue: number) => string = (unitValue: number): string =>
  Math.round(DesignSystemTypeDeclarationsMax(unitValue) * 255)
    .toString(16)
    .padStart(2, "0");
const DesignSystemTypeDeclarationsPow: (linearChannel: number) => number = (linearChannel: number): number =>
  linearChannel <= 0.0031308
    ? 12.92 * linearChannel
    : 1.055 * Math.pow(linearChannel, 1 / 2.4) - 0.055;
const PaletteValue: string = "Palette";
const DesignSystemTypeDeclarationsPattern: RegExp = /^(.*?)-\d{1,4}$/;
const DesignSystemTypeDeclarationsRgbaHslaPattern: RegExp = /^(#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})|(rgba?|hsla?|oklch|oklab|lab|lch|color)\([0-9a-z.,%/ \-]{1,60}\)|\{.+\})$/i;
const DesignSystemTypeDeclarationsElementCache: WeakMap<object, boolean> = new WeakMap();
function getDeclarationFiles(): Record<string, string> {
  return DesignSystemTypeDeclarationsRegistry;
}
function subscribeDeclarationFiles(listener: () => void): () => void {
  DesignSystemTypeDeclarationsSubscribers.add(listener);
  return (): void => {
    DesignSystemTypeDeclarationsSubscribers.delete(listener);
  };
}
function setDeclarationReferences(
  references: FileReference[],
  fetcher?: DesignSystemFileFetcher,
): void {
  let referencesKey = JSON.stringify(references);
  if (referencesKey !== DesignSystemTypeDeclarationsAlias)
    if (
      ((DesignSystemTypeDeclarationsAlias = referencesKey),
      (DesignSystemTypeDeclarationsRegistry = {}),
      (DesignSystemTypeDeclarationsFailedValue = []),
      (declarationFetcher = fetcher),
      fetcher !== undefined && references.length > 0)
    )
      // 上面的条件已确认 fetcher 存在。
      loadTypeDeclarationFiles(referencesKey, references, fetcher!, 0);
    else
      for (let notifyListener of DesignSystemTypeDeclarationsSubscribers)
        notifyListener();
}
function loadTypeDeclarationFiles(
  referencesKey: string,
  references: FileReference[],
  fetcher: DesignSystemFileFetcher,
  attempt: number,
): void {
  loadReferencedFiles(references, fetcher).then(
    (loadResult): void => {
      if (DesignSystemTypeDeclarationsAlias !== referencesKey) return;
      let loadedFiles = Object.entries(loadResult.files).filter(
        ([, fileText]: [string, string]): boolean =>
          fileText.length <= maxDeclarationFileLength,
      );
      if (loadedFiles.length > 0) {
        DesignSystemTypeDeclarationsRegistry = {
          ...DesignSystemTypeDeclarationsRegistry,
          ...Object.fromEntries(loadedFiles),
        };
        for (let notifyListener of DesignSystemTypeDeclarationsSubscribers)
          notifyListener();
      }
      let retryDelay = DesignSystemTypeDeclarationsItems[attempt];
      DesignSystemTypeDeclarationsFailedValue = [];
      loadResult.failed.length > 0 && retryDelay !== undefined
        ? setTimeout((): void => {
            DesignSystemTypeDeclarationsAlias === referencesKey &&
              loadTypeDeclarationFiles(
                referencesKey,
                loadResult.failed,
                fetcher,
                attempt + 1,
              );
          }, retryDelay)
        : loadResult.failed.length > 0 &&
          ((DesignSystemTypeDeclarationsFailedValue = loadResult.failed),
          (DesignSystemTypeDeclarationsResolvedValue =
            Date.now() + retryCooldownMs));
    },
  );
}
function retryTypeDeclarationFiles(): void {
  DesignSystemTypeDeclarationsFailedValue.length > 0 &&
    declarationFetcher !== undefined &&
    Date.now() >= DesignSystemTypeDeclarationsResolvedValue &&
    ((DesignSystemTypeDeclarationsResolvedValue =
      Date.now() + retryCooldownMs),
    loadTypeDeclarationFiles(
      DesignSystemTypeDeclarationsAlias,
      DesignSystemTypeDeclarationsFailedValue,
      declarationFetcher,
      DesignSystemTypeDeclarationsItems.length,
    ));
}
function hasPendingFileOverlay(): boolean {
  return pendingFileOverlay;
}
function clearPendingFileOverlay(): void {
  pendingFileOverlay = false;
}
function setPublishedFileReferences(
  publishedFiles: unknown,
  fetcher: DesignSystemFileFetcher | undefined = sameOriginFileFetcher(),
): void {
  pendingFileOverlay = true;
  let fontReferences = parseFontFileReferences(publishedFiles);
  set_PlatformExternalFilesResolvedValue(typeof publishedFiles == "object" && publishedFiles !== null
      ? Object.keys(publishedFiles)
          .filter(
            (path: string): boolean =>
              path.startsWith(ProjectValue),
          )
          .map(
            (path: string): string =>
              path.slice(ProjectValue.length),
          )
      : []);
  set_PlatformExternalFilesResolvedValue_2(fontReferences.types ?? []);
  setDeclarationReferences(
    getTypeDeclarationReferences(),
    fetcher,
  );
  fontReferences.dropped !== undefined &&
    console.warn(
      "design (instance files): not serving " +
        String(fontReferences.dropped) +
        " file(s) published under project/ (not a .css/.js/.mjs/.jsx/.tsx/.json support file, over 20 MiB, or past " +
        String(PlatformFileReferencesLimit) +
        "; or a .d.ts over 2 MiB / past " +
        String(maxDeclarationFileCount) +
        ")",
    );
  set_PlatformExternalFilesItems([...fontReferences]);
  loadInstanceFileReferences(fetcher);
}
function setInstanceFileReferences(
  fileReferences?: { files?: unknown },
  fetcher: DesignSystemFileFetcher | undefined = sameOriginFileFetcher(),
): void {
  set_parseFileReferencesValue(parseFileReferences(fileReferences));
  loadInstanceFileReferences(fetcher);
  retryTypeDeclarationFiles();
}
function loadInstanceFileReferences(
  fetcher?: DesignSystemFileFetcher,
): void {
  let references: FileReferenceList = Object.assign(
      [
        ...PlatformExternalFilesItems,
        ...parseFileReferencesValue.filter(
          (reference: FileReference): boolean =>
            !PlatformExternalFilesItems.some(
              (existing: FileReference): boolean => existing.path === reference.path,
            ),
        ),
      ].slice(0, PlatformFileReferencesLimit),
      parseFileReferencesValue.dropped !== undefined
        ? {
            dropped: parseFileReferencesValue.dropped,
          }
        : {},
    ),
    referencesKey = JSON.stringify([references, references.dropped ?? 0]);
  if (referencesKey === DesignSystemPublishedFilesAlias) {
    failedOverlayFiles.length > 0 &&
      fetcher !== undefined &&
      Date.now() >= nextOverlayRetryAt &&
      ((nextOverlayRetryAt =
        Date.now() + retryCooldownMs),
      loadDesignSystemFileOverlay(
        referencesKey,
        references,
        failedOverlayFiles,
        DesignSystemTypeDeclarationsItems.length,
        DesignSystemTypeDeclarationsReduce(),
        fetcher,
      ));
    return;
  }
  set_DesignSystemPublishedFilesAlias(referencesKey);
  failedOverlayFiles = [];
  references.dropped !== undefined &&
    console.warn(
      "design (instance files): ignoring " +
        String(references.dropped) +
        " listed entr" +
        (references.dropped === 1 ? "y" : "ies") +
        " (not a files/ kind of store path, a file outside project/, over 20 MiB, duplicate, or past " +
        String(PlatformFileReferencesLimit) +
        ")",
    );
  if (fetcher === undefined) return;
  let loadedReferences = references.filter(
    (reference: FileReference): boolean =>
      DesignSystemPublishedFilesCache.get(reference.path) ===
      reference.file,
  );
  loadDesignSystemFileOverlay(
    referencesKey,
    references,
    references.filter((reference: FileReference): boolean => !loadedReferences.includes(reference)),
    0,
    loadedReferences.reduce(
      (totalBytes: number, reference: FileReference): number =>
        totalBytes +
        DesignSystemTypeDeclarationsTextEncoder.encode(
          DesignSystemPublishedFilesFromEntriesValue[reference.path] ??
            "",
        ).length,
      0,
    ),
    fetcher,
  );
}
function loadDesignSystemFileOverlay(
  overlayKey: string,
  references: FileReference[],
  pendingReferences: FileReference[],
  attempt: number,
  loadedBytes: number,
  fetcher: DesignSystemFileFetcher,
): void {
  loadReferencedFiles(pendingReferences, fetcher, loadedBytes).then(
    (loadResult): void => {
      if (DesignSystemPublishedFilesAlias !== overlayKey) return;
      let listedPaths: Set<string> = new Set(
          references.map((reference: FileReference): string => reference.path),
        ),
        previousFileCount = Object.keys(
          DesignSystemPublishedFilesFromEntriesValue,
        ).length;
      set_DesignSystemPublishedFilesFromEntriesValue(Object.fromEntries(
        Object.entries({
          ...DesignSystemPublishedFilesFromEntriesValue,
          ...loadResult.files,
        }).filter(([path]: [string, unknown]): boolean => listedPaths.has(path)),
      ));
      for (let pendingReference of pendingReferences)
        pendingReference.path in loadResult.files &&
          DesignSystemPublishedFilesCache.set(
            pendingReference.path,
            pendingReference.file,
          );
      for (let cachedPath of [
        ...DesignSystemPublishedFilesCache.keys(),
      ])
        cachedPath in DesignSystemPublishedFilesFromEntriesValue ||
          DesignSystemPublishedFilesCache.delete(cachedPath);
      console.info(
        "design (instance files): " +
          String(
            Object.keys(DesignSystemPublishedFilesFromEntriesValue)
              .length,
          ) +
          " of " +
          String(references.length) +
          " listed file(s) loaded" +
          (loadResult.skipped > 0
            ? ", " + String(loadResult.skipped) + " skipped"
            : ""),
      );
      if (
        Object.keys(loadResult.files).length > 0 ||
        Object.keys(DesignSystemPublishedFilesFromEntriesValue)
          .length !== previousFileCount
      )
        for (let notifyListener of DesignSystemPublishedFilesSubscribers)
          notifyListener();
      let retryDelay = DesignSystemTypeDeclarationsItems[attempt];
      failedOverlayFiles = [];
      loadResult.failed.length > 0 && retryDelay !== undefined
        ? setTimeout((): void => {
            DesignSystemPublishedFilesAlias === overlayKey &&
              loadDesignSystemFileOverlay(
                overlayKey,
                references,
                loadResult.failed,
                attempt + 1,
                DesignSystemTypeDeclarationsReduce(),
                fetcher,
              );
          }, retryDelay)
        : loadResult.failed.length > 0 &&
          ((failedOverlayFiles = loadResult.failed),
          (nextOverlayRetryAt =
            Date.now() + retryCooldownMs));
    },
  );
}
function sameOriginFileFetcher(): DesignSystemFileFetcher | undefined {
  return typeof location === "undefined" || typeof fetch === "undefined"
    ? undefined
    : (url: string): Promise<Response> =>
        fetch(url, {
          credentials: "same-origin",
        });
}
function isKnownHtmlReference(html: string): boolean {
  return oversizedHtmlHashes.has(
    hashHtmlReference(html),
  );
}
function subscribeHtmlReferences(
  listener: (artboardPaths: string[]) => void,
): () => void {
  htmlReferenceListeners.add(listener);
  return (): void => {
    htmlReferenceListeners.delete(listener);
  };
}
function hashHtmlReference(text: string): string {
  let hashHigh = 3735928559 ^ text.length,
    hashLow = 1103547991 ^ text.length;
  for (let index = 0; index < text.length; index++) {
    let charCode = text.charCodeAt(index);
    hashHigh = Math.imul(hashHigh ^ charCode, 2654435761);
    hashLow = Math.imul(hashLow ^ charCode, 1597334677);
  }
  hashHigh =
    (Math.imul(hashHigh ^ (hashHigh >>> 16), 2246822507) ^
      Math.imul(hashLow ^ (hashLow >>> 13), 3266489909)) >>>
    0;
  hashLow =
    (Math.imul(hashLow ^ (hashLow >>> 16), 2246822507) ^
      Math.imul(hashHigh ^ (hashHigh >>> 13), 3266489909)) >>>
    0;
  return (
    hashLow.toString(16) + hashHigh.toString(16) + "." + String(text.length)
  );
}
function setHtmlReferenceStore(store?: HtmlReferenceStore): void {
  htmlReferenceStore = store;
}
function getReferencedHtml(blobUrl: string): string | undefined {
  return DesignSystemTypeDeclarationsCache.get(
    DesignSystemTypeDeclarationsReplace(blobUrl),
  );
}
function getArtboardHtmlReference(
  artboardPath: string,
): ArtboardHtmlReference | undefined {
  return htmlReferenceByArtboardPath.get(artboardPath);
}
function htmlReferenceForText(html: string): string | undefined {
  let entry = blobUrlByHtmlHash.get(
    hashHtmlReference(html),
  );
  return entry !== undefined &&
    DesignSystemTypeDeclarationsCache.get(entry) === html
    ? entry
    : undefined;
}
function getHtmlReferenceState(): boolean {
  return isUploadUnavailable;
}
function cacheReferencedHtml(blobUrl: string, html: string): void {
  DesignSystemTypeDeclarationsCache.set(
    DesignSystemTypeDeclarationsReplace(blobUrl),
    html,
  );
  blobUrlByHtmlHash.set(
    hashHtmlReference(html),
    DesignSystemTypeDeclarationsReplace(blobUrl),
  );
}
function setArtboardHtmlReferences(
  artboardReferences: Iterable<[string, ArtboardHtmlReference]>,
  fetcher: DesignSystemFileFetcher | undefined = sameOriginAssetFetcher(),
): void {
  let blobUrlByKey: Map<string, string> = new Map();
  for (let [artboardPath, reference] of artboardReferences)
    isBlobAssetUrl(reference.ref) &&
      (htmlReferenceByArtboardPath.set(artboardPath, {
        ref: DesignSystemTypeDeclarationsReplace(reference.ref),
        bytes: reference.bytes,
      }),
      blobUrlByKey.set(
        DesignSystemTypeDeclarationsReplace(reference.ref),
        reference.ref,
      ));
  if (fetcher !== undefined)
    for (let [
      cachedArtboardPath,
      { ref: referenceKey },
    ] of htmlReferenceByArtboardPath)
      DesignSystemTypeDeclarationsCache.has(referenceKey) ||
        pendingHtmlFetches.has(referenceKey) ||
        DesignSystemTypeDeclarationsGet(referenceKey) ||
        (pendingHtmlFetches.add(referenceKey),
        fetchHtmlReference(blobUrlByKey.get(referenceKey) ?? referenceKey, fetcher).then(
          (html: string | undefined): void => {
            pendingHtmlFetches.delete(referenceKey);
            if (html === undefined) {
              lastPublishAtByHtmlHash.set(referenceKey, Date.now());
              clearTimeout(htmlReferenceUploadWaiters);
              htmlReferenceUploadWaiters = setTimeout(
                (): void =>
                  setArtboardHtmlReferences(
                    new Map(htmlReferenceByArtboardPath),
                    fetcher,
                  ),
                DesignSystemTypeDeclarationsLimit + 50,
              );
              return;
            }
            lastPublishAtByHtmlHash.delete(referenceKey);
            cacheReferencedHtml(referenceKey, html);
            let artboardPaths: string[] = [...htmlReferenceByArtboardPath]
              .filter(([, reference]: [string, ArtboardHtmlReference]): boolean => reference.ref === referenceKey)
              .map(([artboardPath]: [string, ArtboardHtmlReference]): string => artboardPath);
            for (let artboardPath of artboardPaths)
              htmlReferenceStore?.hydrate(artboardPath, html);
            for (let notifyListener of htmlReferenceListeners)
              notifyListener(artboardPaths);
          },
        ));
}
async function fetchHtmlReference(
  url: string,
  fetcher: DesignSystemFileFetcher,
): Promise<string | undefined> {
  try {
    let timeoutId: ReturnType<typeof setTimeout>,
      response = await Promise.race([
        fetcher(url),
        new Promise<never>((resolve, reject): void => {
          timeoutId = setTimeout(
            (): void => reject(new Error("timeout")),
            DesignSystemTypeDeclarationsDelayMs,
          );
        }),
      ]).finally((): void => clearTimeout(timeoutId));
    if (!response.ok) throw new Error("not found");
    let responseText = await response.text();
    if (
      DesignSystemTypeDeclarationsGetLength(responseText) >
      maxHtmlReferenceBytes
    )
      throw new Error(
        "over " +
          String(maxHtmlReferenceBytes) +
          " bytes",
      );
    let blobContent: { html?: unknown } = JSON.parse(responseText);
    if (
      blobContent === null ||
      typeof blobContent != "object" ||
      typeof blobContent.html != "string"
    )
      throw new Error("not a board blob");
    return blobContent.html;
  } catch (error: unknown) {
    console.warn(
      "design (board blob): could not read " +
        url +
        ": " +
        String(error).slice(0, 120),
    );
    return;
  }
}
function scheduleHtmlUpload(artboardPath: string, html: string): void {
  htmlReferenceForText(html) === undefined &&
    (pendingHtmlByArtboardPath.set(artboardPath, html),
    clearTimeout(publishTimerByArtboardPath.get(artboardPath)),
    publishTimerByArtboardPath.set(
      artboardPath,
      setTimeout((): void => {
        publishHtmlReference(artboardPath);
      }, declarationDebounceMs),
    ));
}
async function publishHtmlReference(artboardPath: string): Promise<void> {
  publishTimerByArtboardPath.delete(artboardPath);
  let entry = pendingHtmlByArtboardPath.get(artboardPath);
  if (
    entry === undefined ||
    uploadingArtboardPaths.has(artboardPath)
  )
    return;
  let htmlHash = hashHtmlReference(entry);
  if (htmlReferenceForText(entry) !== undefined) {
    htmlReferenceStore?.resync();
    return;
  }
  if (oversizedHtmlHashes.has(htmlHash)) return;
  if (DesignSystemTypeDeclarationsGet(htmlHash)) {
    publishTimerByArtboardPath.set(
      artboardPath,
      setTimeout(
        (): void => {
          publishHtmlReference(artboardPath);
        },
        DesignSystemTypeDeclarationsLimit -
          (Date.now() -
            (lastPublishAtByHtmlHash.get(htmlHash) ?? 0)) +
          50,
      ),
    );
    return;
  }
  let blobJson = JSON.stringify({
    v: 1,
    path: artboardPath,
    html: entry,
  });
  if (
    DesignSystemTypeDeclarationsGetLength(blobJson) >
    maxHtmlReferenceBytes
  ) {
    oversizedHtmlHashes.add(htmlHash);
    htmlReferenceStore?.resync();
    return;
  }
  uploadingArtboardPaths.add(artboardPath);
  try {
    let assetsCapability = await getAssetsCapability();
    isUploadUnavailable =
      assetsCapability === null || typeof assetsCapability.upload != "function";
    if (assetsCapability === null || typeof assetsCapability.upload != "function")
      throw (
        htmlReferenceStore?.resync(),
        new Error("this view cannot upload")
      );
    let uploadResult = await assetsCapability.upload(
        new Blob([blobJson], {
          type: ApplicationJsonValue,
        }),
        {
          type: ApplicationJsonValue,
        },
      ),
      blobUrl: string | undefined =
        typeof uploadResult?.url == "string" &&
        isBlobAssetUrl(uploadResult.url)
          ? uploadResult.url
          : typeof uploadResult?.id == "string"
            ? "_blob/" + uploadResult.id
            : undefined;
    if (blobUrl === undefined || !isBlobAssetUrl(blobUrl))
      throw new Error("upload returned no usable reference");
    cacheReferencedHtml(blobUrl, entry);
    htmlReferenceStore?.resync();
  } catch (error: unknown) {
    lastPublishAtByHtmlHash.set(htmlHash, Date.now());
    console.warn(
      "design (board blob): upload of " +
        artboardPath +
        " failed: " +
        String(error).slice(0, 120),
    );
    !isUploadUnavailable &&
      !publishTimerByArtboardPath.has(artboardPath) &&
      publishTimerByArtboardPath.set(
        artboardPath,
        setTimeout((): void => {
          publishHtmlReference(artboardPath);
        }, DesignSystemTypeDeclarationsLimit + 50),
      );
  } finally {
    uploadingArtboardPaths.delete(artboardPath);
    pendingHtmlByArtboardPath.get(artboardPath) !== entry &&
      !publishTimerByArtboardPath.has(artboardPath) &&
      publishTimerByArtboardPath.set(
        artboardPath,
        setTimeout((): void => {
          publishHtmlReference(artboardPath);
        }, declarationDebounceMs),
      );
  }
}
function knownHtmlReferenceState(html: string): boolean {
  return DesignSystemTypeDeclarationsGet(hashHtmlReference(html));
}
function sameOriginAssetFetcher(): DesignSystemFileFetcher | undefined {
  return typeof location === "undefined" || typeof fetch === "undefined"
    ? undefined
    : (url: string): Promise<Response> =>
        fetch(url, {
          credentials: "same-origin",
        });
}
function cssColorNumber(
  valueText: string,
  percentBase: number,
): number | undefined {
  if (valueText === "none") return 0;
  let numberMatch = /^(-?\d*\.?\d+(?:e-?\d+)?)(%?)$/.exec(valueText);
  if (numberMatch !== null)
    return numberMatch[2] === "%"
      ? (Number(numberMatch[1]) / 100) * percentBase
      : Number(numberMatch[1]);
}
function cssColorAngle(angleText: string): number | undefined {
  let angleMatch = /^(-?\d*\.?\d+)(deg|rad|grad|turn)?$/.exec(
    angleText === "none" ? "0" : angleText,
  );
  return angleMatch === null
    ? undefined
    : (((Number(angleMatch[1]) *
        (angleMatch[2] === "rad"
          ? 180 / Math.PI
          : angleMatch[2] === "grad"
            ? 0.9
            : angleMatch[2] === "turn"
              ? 360
              : 1)) %
        360) +
        360) %
        360;
}
function parseColorFunction(
  colorText: string,
  functionName: string,
): string[] | undefined {
  let functionMatch = new RegExp("^" + functionName + "\\((.*)\\)$").exec(colorText);
  if (functionMatch === null) return;
  let parts = functionMatch[1].trim().split(/\s*[,/]\s*|\s+/);
  return parts.length === 3 || parts.length === 4 ? parts : undefined;
}
function oklabToCssRgb(
  lightness: number,
  axisA: number,
  axisB: number,
): number[] {
  let lCubed =
      (lightness + 0.3963377774 * axisA + 0.2158037573 * axisB) ** 3,
    mCubed =
      (lightness - 0.1055613458 * axisA - 0.0638541728 * axisB) ** 3,
    sCubed =
      (lightness - 0.0894841775 * axisA - 1.291485548 * axisB) ** 3;
  return [
    DesignSystemTypeDeclarationsPow(
      4.0767416621 * lCubed - 3.3077115913 * mCubed + 0.2309699292 * sCubed,
    ),
    DesignSystemTypeDeclarationsPow(
      -1.2684380046 * lCubed + 2.6097574011 * mCubed - 0.3413193965 * sCubed,
    ),
    DesignSystemTypeDeclarationsPow(
      -0.0041960863 * lCubed - 0.7034186147 * mCubed + 1.707614701 * sCubed,
    ),
  ];
}
function labToCssRgb(
  lightness: number,
  axisA: number,
  axisB: number,
): number[] {
  let fy = (lightness + 16) / 116,
    fx = fy + axisA / 500,
    fz = fy - axisB / 200,
    inverseLabCurve = (curveInput: number): number =>
      curveInput ** 3 > 216 / 24389
        ? curveInput ** 3
        : (116 * curveInput - 16) / (24389 / 27),
    [xD50, yD50, zD50]: [number, number, number] = [
      inverseLabCurve(fx) * 0.96422,
      (lightness > 8 ? fy ** 3 : lightness / (24389 / 27)) * 1,
      inverseLabCurve(fz) * 0.82521,
    ],
    xD65 =
      0.9555766 * xD50 - 0.0230393 * yD50 + 0.0631636 * zD50,
    yD65 =
      -0.0282895 * xD50 + 1.0099416 * yD50 + 0.0210077 * zD50,
    zD65 =
      0.0122982 * xD50 - 0.020483 * yD50 + 1.3299098 * zD50;
  return [
    DesignSystemTypeDeclarationsPow(
      3.2404542 * xD65 - 1.5371385 * yD65 - 0.4985314 * zD65,
    ),
    DesignSystemTypeDeclarationsPow(
      -0.969266 * xD65 + 1.8760108 * yD65 + 0.041556 * zD65,
    ),
    DesignSystemTypeDeclarationsPow(
      0.0556434 * xD65 - 0.2040259 * yD65 + 1.0572252 * zD65,
    ),
  ];
}
function normalizeCssColor(colorText: string): string | undefined {
  let lowered = colorText.trim().toLowerCase();
  if (lowered.length > 96) return;
  let hexDigits = /^#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/.exec(
    lowered,
  )?.[1];
  if (hexDigits !== undefined) {
    let expandedHex: string =
      hexDigits.length <= 4
        ? [...hexDigits]
            .map((character: string): string => character + character)
            .join("")
        : hexDigits;
    return (
      "#" +
      (expandedHex.endsWith("ff") && expandedHex.length === 8
        ? expandedHex.slice(0, 6)
        : expandedHex)
    );
  }
  let colorFunction = /^(rgba?|hsla?|oklch|oklab|lab|lch)\(/.exec(
      lowered,
    )?.[1],
    components: string[] | undefined =
      colorFunction !== undefined ? parseColorFunction(lowered, colorFunction) : undefined;
  if (colorFunction === undefined || components === undefined) return;
  let alpha =
      components[3] !== undefined ? cssColorNumber(components[3], 1) : 1,
    rgbChannels: number[] | undefined;
  if (colorFunction === "rgb" || colorFunction === "rgba") {
    let [red, green, blue]: Array<number | undefined> = [
      cssColorNumber(components[0], 255),
      cssColorNumber(components[1], 255),
      cssColorNumber(components[2], 255),
    ];
    red !== undefined &&
      green !== undefined &&
      blue !== undefined &&
      (rgbChannels = [red / 255, green / 255, blue / 255]);
  } else if (colorFunction === "hsl" || colorFunction === "hsla") {
    let [hue, saturation, lightness] = [
      cssColorAngle(components[0]),
      cssColorNumber(components[1].replace(/%$/, ""), 100),
      cssColorNumber(components[2].replace(/%$/, ""), 100),
    ];
    if (hue !== undefined && saturation !== undefined && lightness !== undefined) {
      let [saturationRatio, lightnessRatio]: [number, number] = [
          DesignSystemTypeDeclarationsMax(saturation / 100),
          DesignSystemTypeDeclarationsMax(lightness / 100),
        ],
        channelForOffset = (channelOffset: number): number => {
          let hueSector = (channelOffset + hue / 30) % 12;
          return (
            lightnessRatio -
            saturationRatio *
              Math.min(lightnessRatio, 1 - lightnessRatio) *
              Math.max(-1, Math.min(hueSector - 3, 9 - hueSector, 1))
          );
        };
      rgbChannels = [channelForOffset(0), channelForOffset(8), channelForOffset(4)];
    }
  } else if (colorFunction === "oklab" || colorFunction === "oklch") {
    let lightness = cssColorNumber(components[0], 1),
      axisA: number | undefined = cssColorNumber(components[1], 0.4),
      axisB: number | undefined =
        colorFunction === "oklab" ? cssColorNumber(components[2], 0.4) : undefined;
    if (colorFunction === "oklch") {
      let hueAngle = cssColorAngle(components[2]);
      axisA !== undefined &&
        hueAngle !== undefined &&
        ([axisA, axisB] = [
          Math.max(0, axisA) * Math.cos((hueAngle * Math.PI) / 180),
          Math.max(0, axisA) * Math.sin((hueAngle * Math.PI) / 180),
        ]);
    }
    lightness !== undefined &&
      axisA !== undefined &&
      axisB !== undefined &&
      (rgbChannels = oklabToCssRgb(
        DesignSystemTypeDeclarationsMax(lightness),
        axisA,
        axisB,
      ));
  } else {
    let lightness = cssColorNumber(components[0], 100),
      axisA: number | undefined = cssColorNumber(
        components[1],
        colorFunction === "lab" ? 125 : 150,
      ),
      axisB: number | undefined =
        colorFunction === "lab" ? cssColorNumber(components[2], 125) : undefined;
    if (colorFunction === "lch") {
      let hueAngle = cssColorAngle(components[2]);
      axisA !== undefined &&
        hueAngle !== undefined &&
        ([axisA, axisB] = [
          Math.max(0, axisA) * Math.cos((hueAngle * Math.PI) / 180),
          Math.max(0, axisA) * Math.sin((hueAngle * Math.PI) / 180),
        ]);
    }
    lightness !== undefined &&
      axisA !== undefined &&
      axisB !== undefined &&
      (rgbChannels = labToCssRgb(
        Math.max(0, Math.min(100, lightness)),
        axisA,
        axisB,
      ));
  }
  if (
    rgbChannels === undefined ||
    alpha === undefined ||
    rgbChannels.some((channel: number): boolean => !Number.isFinite(channel))
  )
    return;
  let hexColor =
    "#" +
    DesignSystemTypeDeclarationsPadStart(rgbChannels[0]) +
    DesignSystemTypeDeclarationsPadStart(rgbChannels[1]) +
    DesignSystemTypeDeclarationsPadStart(rgbChannels[2]);
  return alpha >= 1
    ? hexColor
    : hexColor + DesignSystemTypeDeclarationsPadStart(alpha);
}
function sharedColorTokenPrefix(tokenNames: string[]): string {
  if (tokenNames.length < 2) return "";
  let firstName = tokenNames[0],
    text = "";
  for (
    let dashIndex = firstName.indexOf("-");
    dashIndex > 0;
    dashIndex = firstName.indexOf("-", dashIndex + 1)
  ) {
    let candidatePrefix = firstName.slice(0, dashIndex + 1);
    if (
      !tokenNames.every(
        (tokenName: string): boolean =>
          tokenName.startsWith(candidatePrefix) && tokenName.length > candidatePrefix.length,
      )
    )
      break;
    tokenNames.some(
      (tokenName: string): boolean => hasColorTokenGroup(tokenName, candidatePrefix),
    ) && (text = candidatePrefix);
  }
  return text;
}
function colorTokenGroup(tokenName: string, prefix = ""): string {
  let localName: string =
      prefix !== "" &&
      tokenName.startsWith(prefix) &&
      tokenName.length > prefix.length
        ? tokenName.slice(prefix.length)
        : tokenName,
    groupMatch = DesignSystemTypeDeclarationsPattern.exec(localName);
  if (groupMatch !== null && groupMatch[1] !== undefined && groupMatch[1] !== "")
    return groupMatch[1];
  let dashIndex = localName.indexOf("-");
  return dashIndex > 0 ? localName.slice(0, dashIndex) : localName;
}
function hasColorTokenGroup(tokenName: string, prefix = ""): boolean {
  let localName: string =
    prefix !== "" && tokenName.startsWith(prefix) && tokenName.length > prefix.length
      ? tokenName.slice(prefix.length)
      : tokenName;
  return colorTokenGroup(tokenName, prefix) !== localName;
}
function groupColorTokens(tokenNames: string[]): DesignSystemTokenGroup[] {
  let sharedPrefix = sharedColorTokenPrefix(tokenNames),
    entries: Map<string, string[]> = new Map();
  for (let tokenName of tokenNames) {
    let groupName = colorTokenGroup(tokenName, sharedPrefix),
      entry = entries.get(groupName);
    entry === undefined && entries.set(groupName, (entry = []));
    entry.push(tokenName);
  }
  let namedGroups: DesignSystemTokenGroup[] = [],
    ungroupedNames: string[] = [];
  for (let [groupLabel, groupNames] of entries)
    groupNames.some(
      (tokenName: string): boolean => hasColorTokenGroup(tokenName, sharedPrefix),
    )
      ? namedGroups.push({
          label: groupLabel,
          names: groupNames,
        })
      : ungroupedNames.push(...groupNames);
  let orderByName: Map<string, number> = new Map(
    tokenNames.map(
      (tokenName: string, position: number): [string, number] => [tokenName, position],
    ),
  );
  ungroupedNames.sort(
    (firstName: string, secondName: string): number =>
      (orderByName.get(firstName) ?? 0) - (orderByName.get(secondName) ?? 0),
  );
  return ungroupedNames.length > 0
    ? [
        {
          label: PaletteValue,
          names: ungroupedNames,
        },
        ...namedGroups,
      ]
    : namedGroups;
}
function normalizeColorTokenName(name: unknown): string | undefined {
  if (typeof name != "string") return;
  let bareName = name.replace(/^(--|\.)/, "");
  return DesignSystemTypeDeclarationsAZaZAZaZPattern.test(bareName)
    ? bareName
    : undefined;
}
function boundedDesignSystemText(
  text: unknown,
  maxLength: number,
): string | undefined {
  if (typeof text != "string" || text.trim() === "") return;
  let trimmed = text.trim();
  return trimmed.length > maxLength
    ? Array.from(trimmed).slice(0, maxLength).join("")
    : trimmed;
}
function designSystemName(designSystem?: { name?: unknown }): string | undefined {
  return boundedDesignSystemText(designSystem?.name, 80);
}
function createDesignSystemModel(
  title: unknown,
  url: string | undefined,
  themeName: unknown,
  colors: DesignSystemColor[],
  typeStyles: DesignSystemTypeStyle[] = [],
): DesignSystemModel | undefined {
  if (colors.length === 0 && typeStyles.length === 0) return;
  let safeUrl = boundedDesignSystemText(url, 2e3),
    safeThemeName = boundedDesignSystemText(themeName, 80);
  return {
    get title() { return boundedDesignSystemText(title, 80) ?? (uiMessage("canvas.typeDeclarations.designSystem")); },
    ...(safeUrl !== undefined && /^https:\/\//.test(safeUrl)
      ? {
          url: safeUrl,
        }
      : {}),
    ...(safeThemeName !== undefined
      ? {
          theme: safeThemeName,
        }
      : {}),
    colors: colors,
    ...(typeStyles.length > 0
      ? {
          type: typeStyles,
        }
      : {}),
  };
}
function colorTokenGroupLabels(
  system: DesignSystemLabelSource,
  color: { group?: unknown; [key: string]: unknown },
): DesignSystemGroupLabels {
  return hasSingleColorGroup(system)
    ? {
        // 解析后的设计系统 title 一定是字符串。
        group: system.title as string,
      }
    : {
        // 解析后的设计系统 title 一定是字符串。
        group: system.title as string,
        subgroup: color.group as string | undefined,
      };
}
function hasSingleColorGroup(system: DesignSystemLabelSource): boolean {
  let entry = DesignSystemTypeDeclarationsElementCache.get(system);
  entry === undefined &&
    DesignSystemTypeDeclarationsElementCache.set(
      system,
      (entry = system.colors.every(
        (color: { group?: unknown }): boolean => color.group === system.colors[0].group,
      )),
    );
  return entry;
}
function typographyGroupLabels(
  system: DesignSystemModel,
  typeStyle: DesignSystemTypeStyle,
): DesignSystemGroupLabels {
  let styles = system.type ?? [];
  return styles.every(
    (style: DesignSystemTypeStyle): boolean => style.group === styles[0].group,
  )
    ? {
        group: system.title,
      }
    : {
        group: system.title,
        subgroup: typeStyle.group,
      };
}
function parseDesignSystemEntry(entry?: unknown): DesignSystemModel | undefined {
  if (typeof entry != "object" || entry === null) return;
  // 上一行已确认 entry 是非空对象，可按索引记录字段读取。
  let entryRecord: DesignSystemSourceRecord = entry;
  return parseCompleteDesignSystem(entryRecord.tokens, {
    title: boundedDesignSystemText(entryRecord.title, 80),
    url: boundedDesignSystemText(entryRecord.url, 2e3),
  });
}
function parseDesignSystems(source?: unknown): DesignSystemModel[] {
  if (typeof source != "object" || source === null) return [];
  // 上一行已确认 source 是非空对象，可按索引记录字段读取。
  let sourceRecord: DesignSystemSourceRecord = source;
  if (
    sourceRecord.systems === undefined &&
    ((typeof sourceRecord.color == "object" && sourceRecord.color !== null) ||
      (typeof sourceRecord.type == "object" && sourceRecord.type !== null))
  )
    return parseDesignSystems({
      v: 1,
      systems: [
        {
          // 上面已确认 source 是非空对象，与其它设计系统来源同为索引记录。
          tokens: source as DesignSystemSource,
        },
      ],
    });
  if (
    (sourceRecord.v !== undefined && sourceRecord.v !== 1) ||
    !Array.isArray(sourceRecord.systems)
  )
    return [];
  let parsedSystems: DesignSystemModel[] = sourceRecord.systems
      .map(parseDesignSystemEntry)
      .filter((system: DesignSystemModel | undefined): system is DesignSystemModel => system !== undefined),
    uniqueSystems: DesignSystemModel[] = [];
  for (let system of parsedSystems) {
    if (uniqueSystems.length >= 4) break;
    let title = system.title;
    for (
      let count = 2;
      uniqueSystems.some((existing: DesignSystemModel): boolean => existing.title === title) ||
      (title !== system.title &&
        parsedSystems.some((candidate: DesignSystemModel): boolean => candidate.title === title));
      count++
    )
      title = system.title + " " + String(count);
    uniqueSystems.push(
      title === system.title
        ? system
        : {
            ...system,
            title: title,
          },
    );
  }
  return uniqueSystems;
}
export {
  ApplicationJsonValue,
  boundedDesignSystemText,
  cacheReferencedHtml,
  clearPendingFileOverlay,
  colorTokenGroup,
  colorTokenGroupLabels,
  createDesignSystemModel,
  cssColorAngle,
  cssColorNumber,
  designSystemName,
  DesignSystemsKey,
  DesignSystemTypeDeclarationsAlias,
  DesignSystemTypeDeclarationsAZaZAZaZPattern,
  DesignSystemTypeDeclarationsCache,
  blobUrlByHtmlHash,
  lastPublishAtByHtmlHash,
  htmlReferenceByArtboardPath,
  pendingHtmlByArtboardPath,
  publishTimerByArtboardPath,
  DesignSystemTypeDeclarationsDelayMs,
  declarationDebounceMs,
  DesignSystemTypeDeclarationsElementCache,
  DesignSystemTypeDeclarationsFailedValue,
  DesignSystemTypeDeclarationsGet,
  DesignSystemTypeDeclarationsGetLength,
  DesignSystemTypeDeclarationsItems,
  DesignSystemTypeDeclarationsLimit,
  DesignSystemTypeDeclarationsMax,
  DesignSystemTypeDeclarationsPadStart,
  DesignSystemTypeDeclarationsPattern,
  DesignSystemTypeDeclarationsPow,
  DesignSystemTypeDeclarationsReduce,
  DesignSystemTypeDeclarationsRegistry,
  DesignSystemTypeDeclarationsReplace,
  DesignSystemTypeDeclarationsResolvedValue,
  DesignSystemTypeDeclarationsRgbaHslaPattern,
  DesignSystemTypeDeclarationsSubscribers,
  DesignSystemTypeDeclarationsTextEncoder,
  fetchHtmlReference,
  getArtboardHtmlReference,
  getDeclarationFiles,
  getHtmlReferenceState,
  getReferencedHtml,
  groupColorTokens,
  hasColorTokenGroup,
  hashHtmlReference,
  hasPendingFileOverlay,
  hasSingleColorGroup,
  htmlReferenceForText,
  htmlReferenceUploadWaiters,
  isKnownHtmlReference,
  knownHtmlReferenceState,
  labToCssRgb,
  loadDesignSystemFileOverlay,
  loadInstanceFileReferences,
  loadTypeDeclarationFiles,
  normalizeColorTokenName,
  normalizeCssColor,
  oklabToCssRgb,
  PaletteValue,
  parseColorFunction,
  parseDesignSystemEntry,
  parseDesignSystems,
  pendingFileOverlay,
  publishHtmlReference,
  retryTypeDeclarationFiles,
  sameOriginAssetFetcher,
  sameOriginFileFetcher,
  scheduleHtmlUpload,
  setArtboardHtmlReferences,
  setDeclarationReferences,
  setHtmlReferenceStore,
  setInstanceFileReferences,
  setPublishedFileReferences,
  sharedColorTokenPrefix,
  subscribeDeclarationFiles,
  subscribeHtmlReferences,
  typographyGroupLabels,
};
// 保留 install（spec 例外 ④ 宿主 API：访问宿主 API TextEncoder）
export function installDesignSystemTypeDeclarations(): () => void {
  return () => {
    DesignSystemTypeDeclarationsTextEncoder = new TextEncoder();
  };
}
