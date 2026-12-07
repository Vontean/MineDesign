/** Restored application module; prepare first, initialize in original order. */
import { isPastableProjectPath, ClipboardFileTransferSubscribers, ClipboardFileTransferTest, isCarryableProjectFile } from "./file-transfer";
import { isLoadingArtboardHtml } from "../../platform/design-document-adapter";
import { artboardAppearanceProperties, artboardSpecFromProps, canvasMetadataFile, isArtboardFile, isProjectTextFilePath, isTypeDeclarationPath, PlatformFileContentFilesValue, maxProjectPathChars as maxProjectPathLength, defaultDocumentFileBytes as maxFileContentBytes, PlatformFileContentWebpAvifPattern } from "../../platform/file-content";
import { isEmulatorBlobUrl } from "../../platform/image-upload";
import { getImportedArtboardNames, isProjectSourcePath } from "../../preview/component-imports";
import { collectProjectDependencyFiles } from "../../preview/dependency-graph";
import type { CanvasArtboard } from "../../canvas/manifest-history";
import type { ClipboardArtboardClip } from "../../contracts/clipboard";

interface ClipboardArtboardSpec {
  file: string;
  x: number;
  y: number;
  w: number;
  h: number;
  title?: string;
  [key: string]: unknown;
}
interface ClipboardHeldFile {
  path: string;
  ref: string;
}
interface ClipboardClipboardSource {
  artboards: { src: string }[];
  carried: Record<string, string>;
}
interface ClipboardArtboardClipData {
  v: number;
  artboards: ClipboardArtboardClip[];
  files: Record<string, string>;
  assets: Record<string, string>;
  held?: Record<string, string>;
  fontsLeftOut?: number;
}
interface ClipboardArtboardBuildResult {
  clip: ClipboardArtboardClipData;
  json: string;
  missingAssets: number;
  unsupportedAssets: number;
  origin: { x: number; y: number };
  tooLarge: boolean;
}
interface ParsedArtboardClipboardData {
  v: number;
  artboards: ClipboardArtboardClip[];
  files: Record<string, string>;
  assets: Record<string, string>;
  held?: Record<string, string>;
  fontsLeftOut?: number;
}
interface ParsedRawArtboard {
  src?: unknown;
  stem?: unknown;
  dx?: unknown;
  dy?: unknown;
}

const ClipboardArtboardsResolvedValue = 8 * 1024 * 1024;
const ClipboardArtboardsLimit = 80;
const maxAssetBytes = 6 * 1024 * 1024;
const ClipboardArtboardsBlobBlobPattern = /^(?:_blob\/[0-9a-f]{32}|blob:https?:\/\/[A-Za-z0-9.:-]{1,80}\/[0-9a-f-]{36})$/;
const ClipboardArtboardsDataImagePattern = /^data:image\/(?:png|jpe?g|gif|webp|avif|bmp|svg\+xml);base64,[A-Za-z0-9+/=\s]*$/i;
const ClipboardArtboardsDataTextPattern = /^data:(?:text\/(?:css|javascript|plain)|application\/json)(?:;\s*charset="?[\w-]+"?)?;base64,[A-Za-z0-9+/=\s]*$/i;
const ClipboardArtboardsTest = (text: string): boolean =>
  ClipboardArtboardsDataTextPattern.test(text);
const ClipboardArtboardsDataFontPattern = /^data:font\/(?:woff2?|ttf|otf);base64,[A-Za-z0-9+/=\s]*$/i;
const anyDataFontPattern = /^data:font\//i;
const isFontDataUrl = (text: string): boolean =>
  ClipboardArtboardsDataFontPattern.test(text);
const maxFontAssets = 24;
const ClipboardArtboardsConstant = 24;
const isSupportedAssetDataUrl = (dataUrl: string): boolean =>
  ClipboardArtboardsDataImagePattern.test(dataUrl) ||
  ClipboardArtboardsDataTextPattern.test(dataUrl) ||
  ClipboardArtboardsDataFontPattern.test(dataUrl);
const maxReferencedAssetFiles = 24;
const ClipboardArtboardsReplace = (fileName: string): string =>
  fileName.replace(/\.(?:d\.ts|css|m?js)$/i, "");
const isCarryableAssetPath = (path: string): boolean =>
  typeof path == "string" &&
  ((isProjectTextFilePath(path) &&
    /\.(?:css|m?js)$/i.test(path)) ||
    isTypeDeclarationPath(path)) &&
  path.length <= maxProjectPathLength - 16 &&
  !/^(?:artifact-type|project)\//i.test(path) &&
  !ClipboardFileTransferSubscribers.has(
    (path.split("/").pop() ?? path).toLowerCase(),
  );
const ClipboardArtboardsAZaZPattern = /^[A-Za-z0-9+/=\s]*$/;
const artboardGap = 80;
const maxOffset = 1e6;
const ClipboardArtboardsBlobPattern = /_blob\/([0-9a-f]{32})(?![0-9a-f])/g;
const ClipboardArtboardsBlobHttpsPattern = /blob:https?:\/\/[A-Za-z0-9.:-]{1,80}\/[0-9a-f-]{36}/g;
const stripArtboardExtension = (fileName: string): string =>
  fileName.replace(/\.dc\.html$/, "");
const artboardBaseName = (path: string): string =>
  stripArtboardExtension(path.split("/").pop() ?? path);
const fileBaseName = (path: string): string =>
  path.split("/").pop() ?? path;
const clipboardSourceStrings = (source: ClipboardClipboardSource): string[] => [
  ...source.artboards.map((artboard): string => artboard.src),
  ...Object.entries(source.carried)
    .filter(
      ([path]): boolean =>
        isProjectSourcePath(path),
    )
    .map(([, content]): string => content),
];
var ClipboardArtboardsTextEncoder: TextEncoder;
const ClipboardArtboardsEncode = (text: string): boolean =>
  text.length <= maxFileContentBytes &&
  (text.length * 3 <= maxFileContentBytes ||
    ClipboardArtboardsTextEncoder.encode(text).length <=
      maxFileContentBytes);
const ClipboardArtboardsMax = (amount: unknown, minimum: number = 0): number =>
  typeof amount == "number" && Number.isFinite(amount)
    ? Math.max(minimum, Math.min(maxOffset, amount))
    : 0;
function referencedAssetFiles(sourceStrings: string[], candidateFiles: ClipboardHeldFile[]): ClipboardHeldFile[] {
  if (candidateFiles.length === 0) return [];
  let referencedBlobs = new Set(sourceStrings.flatMap(getBlobAssetReferences)),
    referencedPaths = new Set(
      candidateFiles
        .filter((file): boolean => referencedBlobs.has(file.ref))
        .map(
          (file): string =>
            ClipboardArtboardsReplace(file.path),
        ),
    );
  return candidateFiles
    .filter(
      (file): boolean =>
        referencedPaths.has(ClipboardArtboardsReplace(file.path)) &&
        isCarryableAssetPath(file.path),
    )
    .slice(0, maxReferencedAssetFiles);
}
function getBlobAssetReferences(source: string): string[] {
  let references: Set<string> = new Set();
  if (source.includes("_blob/"))
    for (let match of source.matchAll(
      ClipboardArtboardsBlobPattern,
    ))
      references.add("_blob/" + match[1]);
  if (source.includes("blob:") && isEmulatorBlobUrl("blob:"))
    for (let match of source.matchAll(
      ClipboardArtboardsBlobHttpsPattern,
    ))
      references.add(match[0]);
  return [...references];
}
function collectArtboardClipboardSource(
  selectedArtboards: CanvasArtboard[],
  artboardSpecs: CanvasArtboard[],
  files: Record<string, string>,
): { artboards: ClipboardArtboardClip[]; carried: Record<string, string>; origin: { x: number; y: number } } | null {
  // 运行时保证：画板元数据解析后带数字几何字段，标题是字符串。
  let loadedArtboards = (selectedArtboards as ClipboardArtboardSpec[]).filter(
    (artboard): boolean =>
      typeof files[artboard.file] == "string" &&
      !isLoadingArtboardHtml(files[artboard.file]),
  );
  if (loadedArtboards.length === 0) return null;
  let originX: number = Math.min(
      ...loadedArtboards.map((artboard): number => artboard.x),
    ),
    originY: number = Math.min(
      ...loadedArtboards.map((artboard): number => artboard.y),
    ),
    toClipboardArtboard = (
      spec: ClipboardArtboardSpec,
      offsetX: number,
      offsetY: number,
    ): ClipboardArtboardClip => ({
      src: files[spec.file],
      stem: stripArtboardExtension(spec.file),
      dx: offsetX,
      dy: offsetY,
      w: spec.w,
      h: spec.h,
      ...(spec.title
        ? {
            title: spec.title,
          }
        : {}),
      ...artboardAppearanceProperties(spec),
    }),
    clipboardArtboards: ClipboardArtboardClip[] = loadedArtboards.map(
      (artboard): ClipboardArtboardClip =>
        toClipboardArtboard(artboard, artboard.x - originX, artboard.y - originY),
    ),
    artboardFileByName: Map<string, string> = new Map(
      Object.keys(files)
        .filter(isArtboardFile)
        .map(
          (file): [string, string] => [artboardBaseName(file), file],
        ),
    ),
    includedFiles: Set<string> = new Set(
      loadedArtboards.map((artboard): string => artboard.file),
    ),
    nextImportX: number =
      Math.max(
        ...clipboardArtboards.map((placed): number => placed.dx + placed.w),
      ) + artboardGap;
  for (let index = 0; index < clipboardArtboards.length; index++)
    for (let importedName of getImportedArtboardNames(
      clipboardArtboards[index].src,
    )) {
      let entry = artboardFileByName.get(importedName);
      if (
        entry === undefined ||
        includedFiles.has(entry) ||
        isLoadingArtboardHtml(files[entry])
      )
        continue;
      includedFiles.add(entry);
      // 运行时保证：画板元数据解析后带数字几何字段与字符串标题。
      let importedSpec: ClipboardArtboardSpec = (artboardSpecs as ClipboardArtboardSpec[]).find(
        (spec): boolean => spec.file === entry,
      ) ?? {
        file: entry,
        x: 0,
        y: 0,
        ...artboardSpecFromProps({}),
      };
      clipboardArtboards.push(toClipboardArtboard(importedSpec, nextImportX, 0));
      nextImportX += importedSpec.w + artboardGap;
    }
  let nonArtboardFiles: Record<string, string> = {};
  for (let [filePath, fileContent] of Object.entries(files))
    !isArtboardFile(filePath) &&
      filePath !== canvasMetadataFile &&
      (nonArtboardFiles[filePath] = fileContent);
  let carriedFiles: Record<string, string> = {};
  for (let placedArtboard of clipboardArtboards) {
    let artboardPath: string = placedArtboard.stem + ".dc.html";
    for (let [dependencyPath, dependencyContent] of Object.entries(
      collectProjectDependencyFiles(
        {
          ...nonArtboardFiles,
          [artboardPath]: placedArtboard.src,
        },
        artboardPath,
      ),
    ))
      dependencyPath !== artboardPath && (carriedFiles[dependencyPath] = dependencyContent);
  }
  return {
    artboards: clipboardArtboards,
    carried: carriedFiles,
    origin: {
      x: originX,
      y: originY,
    },
  };
}
function clipboardBlobAssets(
  selectedArtboards: CanvasArtboard[],
  artboardSpecs: CanvasArtboard[],
  files: Record<string, string>,
  heldFiles: ClipboardHeldFile[] = [],
): string[] {
  if (
    !Object.values(files).some(
      (content): boolean =>
        getBlobAssetReferences(content).length > 0,
    )
  )
    return [];
  let source = collectArtboardClipboardSource(
    selectedArtboards,
    artboardSpecs,
    files,
  );
  if (source === null) return [];
  let sourceStrings = clipboardSourceStrings(source);
  return [
    ...new Set([
      ...sourceStrings.flatMap(getBlobAssetReferences),
      ...referencedAssetFiles(sourceStrings, heldFiles).map(
        (file): string => file.ref,
      ),
    ]),
  ];
}
function buildArtboardClipboard(
  selectedArtboards: CanvasArtboard[],
  artboardSpecs: CanvasArtboard[],
  files: Record<string, string>,
  readAsset: (assetRef: string) => string | undefined,
  heldFiles: ClipboardHeldFile[] = [],
): ClipboardArtboardBuildResult | null {
  let source = collectArtboardClipboardSource(
    selectedArtboards,
    artboardSpecs,
    files,
  );
  if (source === null) return null;
  let {
      artboards: artboards,
      carried: carriedFiles,
      origin: origin,
    } = source,
    assets: Record<string, string> = {},
    missingRefs: Set<string> = new Set(),
    unsupportedRefs: Set<string> = new Set(),
    fontAssets: Map<string, string> = new Map(),
    fontsLeftOut = 0,
    sourceStrings = clipboardSourceStrings(source),
    heldAssetFiles = referencedAssetFiles(sourceStrings, heldFiles);
  for (let assetRef of [
    ...sourceStrings.flatMap(getBlobAssetReferences),
    ...heldAssetFiles.map((file): string => file.ref),
  ]) {
    if (
      assets[assetRef] !== undefined ||
      fontAssets.has(assetRef) ||
      missingRefs.has(assetRef) ||
      unsupportedRefs.has(assetRef)
    )
      continue;
    let assetData = readAsset(assetRef);
    assetData === undefined
      ? missingRefs.add(assetRef)
      : assetData.length > maxAssetBytes ||
          !isSupportedAssetDataUrl(assetData)
        ? (unsupportedRefs.add(assetRef),
          anyDataFontPattern.test(assetData) && (fontsLeftOut += 1))
        : ClipboardArtboardsDataFontPattern.test(assetData)
          ? fontAssets.set(assetRef, assetData)
          : Object.keys(assets).length < ClipboardArtboardsLimit
            ? (assets[assetRef] = assetData)
            : missingRefs.add(assetRef);
  }
  let heldMap: Record<string, string> = Object.fromEntries(
      heldAssetFiles
        .filter(
          (file): boolean => assets[file.ref] !== undefined,
        )
        .map((file): [string, string] => [file.path, file.ref]),
    ),
    clip: ClipboardArtboardClipData = {
      v: 1,
      artboards: artboards,
      files: carriedFiles,
      assets: assets,
      ...(Object.keys(heldMap).length > 0
        ? {
            held: heldMap,
          }
        : {}),
    },
    countSkippedAssets = (): { missingAssets: number; unsupportedAssets: number } => ({
      missingAssets: missingRefs.size,
      unsupportedAssets: unsupportedRefs.size,
    }),
    totalChars = 0;
  for (let artboard of artboards) totalChars += artboard.src.length;
  for (let fileContent of Object.values(carriedFiles))
    totalChars += fileContent.length;
  for (let assetContent of Object.values(assets))
    totalChars += assetContent.length;
  if (totalChars > ClipboardArtboardsResolvedValue)
    return {
      clip: clip,
      json: "",
      ...countSkippedAssets(),
      origin: origin,
      tooLarge: true,
    };
  // clip 是对象，JSON.stringify 一定返回字符串。
  let clipJson: string = JSON.stringify(clip)!,
    remainingBudget: number =
      ClipboardArtboardsResolvedValue -
      clipJson.length -
      ClipboardArtboardsConstant;
  if (remainingBudget < 0)
    for (let fontRef of fontAssets.keys()) unsupportedRefs.add(fontRef);
  if (remainingBudget < 0 || (fontAssets.size === 0 && fontsLeftOut === 0))
    return {
      clip: clip,
      json: clipJson,
      ...countSkippedAssets(),
      origin: origin,
      tooLarge: clipJson.length > ClipboardArtboardsResolvedValue,
    };
  let keptFonts = 0;
  for (let [fontRef, fontData] of fontAssets) {
    let entrySize =
      JSON.stringify(fontRef).length + JSON.stringify(fontData).length + 2;
    keptFonts < maxFontAssets &&
    Object.keys(assets).length < ClipboardArtboardsLimit &&
    entrySize <= remainingBudget
      ? ((assets[fontRef] = fontData), (remainingBudget -= entrySize), (keptFonts += 1))
      : (fontsLeftOut += 1);
  }
  fontsLeftOut > 0 && (clip.fontsLeftOut = fontsLeftOut);
  // clip 是对象，JSON.stringify 一定返回字符串。
  let finalJson: string = JSON.stringify(clip)!;
  return {
    clip: clip,
    json: finalJson,
    ...countSkippedAssets(),
    origin: origin,
    tooLarge: finalJson.length > ClipboardArtboardsResolvedValue,
  };
}
function parseArtboardClipboard(clipboard: unknown): ParsedArtboardClipboardData | null {
  if (typeof clipboard != "object" || clipboard === null) return null;
  // 上一行的 typeof 与非 null 判断已保证这里是可按字段读取的对象。
  let parsed: Record<string, unknown> = clipboard as Record<string, unknown>;
  if (!Array.isArray(parsed.artboards)) return null;
  let totalChars = 0,
    fitsBudget = (text: string): boolean =>
      (totalChars += text.length) <= ClipboardArtboardsResolvedValue,
    artboards: ClipboardArtboardClip[] = [];
  for (let rawArtboard of parsed.artboards) {
    if (artboards.length >= PlatformFileContentFilesValue) break;
    if (typeof rawArtboard != "object" || rawArtboard === null) continue;
    // 上一行的 typeof 与非 null 判断已排除非对象条目。
    let artboardEntry = rawArtboard as ParsedRawArtboard;
    if (
      typeof artboardEntry.src != "string" ||
      !ClipboardArtboardsEncode(artboardEntry.src)
    )
      continue;
    if (!fitsBudget(artboardEntry.src)) return null;
    let stem: string =
      typeof artboardEntry.stem == "string" &&
      isPastableProjectPath(artboardEntry.stem + ".dc.html") &&
      !ClipboardFileTransferTest(artboardEntry.stem)
        ? artboardEntry.stem
        : "Artboard";
    artboards.push({
      src: artboardEntry.src,
      stem: stem,
      dx: ClipboardArtboardsMax(artboardEntry.dx),
      dy: ClipboardArtboardsMax(artboardEntry.dy),
      ...artboardSpecFromProps(artboardEntry),
    });
  }
  if (artboards.length === 0) return null;
  let files: Record<string, string> = {};
  if (typeof parsed.files == "object" && parsed.files !== null) {
    let fileCount = 0;
    for (let [filePath, fileContent] of Object.entries(
      // 上面的 typeof 与非 null 判断已保证这里是可按字段读取的对象。
      parsed.files as Record<string, unknown>,
    )) {
      if (fileCount >= PlatformFileContentFilesValue) break;
      if (
        !(
          !isCarryableProjectFile(filePath) ||
          typeof fileContent != "string" ||
          !ClipboardArtboardsEncode(fileContent)
        ) &&
        !(
          PlatformFileContentWebpAvifPattern.test(filePath) &&
          !ClipboardArtboardsAZaZPattern.test(fileContent)
        )
      ) {
        if (!fitsBudget(fileContent)) return null;
        files[filePath] = fileContent;
        fileCount += 1;
      }
    }
  }
  let assets: Record<string, string> = {},
    droppedFonts = 0;
  if (typeof parsed.assets == "object" && parsed.assets !== null) {
    let assetCount = 0,
      fontCount = 0;
    for (let [assetRef, assetData] of Object.entries(
      // 上面的 typeof 与非 null 判断已保证这里是可按字段读取的对象。
      parsed.assets as Record<string, unknown>,
    )) {
      if (assetCount >= ClipboardArtboardsLimit) break;
      if (
        !(
          !ClipboardArtboardsBlobBlobPattern.test(assetRef) ||
          typeof assetData != "string" ||
          assetData.length > maxAssetBytes ||
          !isSupportedAssetDataUrl(assetData)
        )
      ) {
        if (ClipboardArtboardsDataFontPattern.test(assetData)) {
          if (fontCount >= maxFontAssets) {
            droppedFonts += 1;
            continue;
          }
          fontCount += 1;
        }
        if (!fitsBudget(assetData)) return null;
        assets[assetRef] = assetData;
        assetCount += 1;
      }
    }
  }
  let sourceStrings: string[] = [
      ...artboards.map((artboard): string => artboard.src),
      ...Object.entries(files)
        .filter(
          ([path]): boolean =>
            isProjectSourcePath(path),
        )
        .map(([, content]): string => content),
    ],
    heldFiles: ClipboardHeldFile[] = [];
  if (typeof parsed.held == "object" && parsed.held !== null)
    for (let [heldPath, heldRef] of Object.entries(
      // 上面的 typeof 与非 null 判断已保证这里是可按字段读取的对象。
      parsed.held as Record<string, unknown>,
    )) {
      if (heldFiles.length >= maxReferencedAssetFiles * 4) break;
      isCarryableAssetPath(heldPath) &&
        typeof heldRef == "string" &&
        assets[heldRef] !== undefined &&
        ClipboardArtboardsTest(assets[heldRef]) &&
        heldFiles.push({
          path: heldPath,
          ref: heldRef,
        });
    }
  let heldMap: Record<string, string> = Object.fromEntries(
      referencedAssetFiles(sourceStrings, heldFiles).map(
        (file): [string, string] => [file.path, file.ref],
      ),
    ),
    referencedRefs: Set<string> = new Set([
      ...sourceStrings.flatMap(getBlobAssetReferences),
      ...Object.values(heldMap),
    ]);
  for (let ref of Object.keys(assets))
    referencedRefs.has(ref) || delete assets[ref];
  let missingCount: number = [...referencedRefs].filter(
      (ref): boolean => assets[ref] === undefined,
    ).length,
    declaredFontsLeftOut: number =
      typeof parsed.fontsLeftOut == "number" &&
      Number.isInteger(parsed.fontsLeftOut)
        ? Math.max(0, parsed.fontsLeftOut)
        : 0,
    fontsLeftOutCount: number = Math.min(
      missingCount,
      declaredFontsLeftOut + droppedFonts,
      ClipboardArtboardsLimit,
    );
  return {
    v: 1,
    artboards: artboards,
    files: files,
    assets: assets,
    ...(Object.keys(heldMap).length > 0
      ? {
          held: heldMap,
        }
      : {}),
    ...(fontsLeftOutCount > 0
      ? {
          fontsLeftOut: fontsLeftOutCount,
        }
      : {}),
  };
}
export {
  artboardBaseName,
  buildArtboardClipboard,
  ClipboardArtboardsAZaZPattern,
  ClipboardArtboardsBlobBlobPattern,
  ClipboardArtboardsBlobHttpsPattern,
  ClipboardArtboardsBlobPattern,
  ClipboardArtboardsConstant,
  maxReferencedAssetFiles,
  artboardGap,
  maxOffset,
  ClipboardArtboardsDataFontPattern,
  anyDataFontPattern,
  ClipboardArtboardsDataImagePattern,
  ClipboardArtboardsDataTextPattern,
  ClipboardArtboardsEncode,
  ClipboardArtboardsLimit,
  maxFontAssets,
  ClipboardArtboardsMax,
  ClipboardArtboardsReplace,
  stripArtboardExtension,
  ClipboardArtboardsResolvedValue,
  maxAssetBytes,
  ClipboardArtboardsTest,
  isFontDataUrl,
  isSupportedAssetDataUrl,
  isCarryableAssetPath,
  ClipboardArtboardsTextEncoder,
  clipboardBlobAssets,
  clipboardSourceStrings,
  collectArtboardClipboardSource,
  fileBaseName,
  getBlobAssetReferences,
  parseArtboardClipboard,
  referencedAssetFiles,
};
// 保留 install（spec 例外 ④ 宿主 API：访问宿主 API TextEncoder）
export function installEditorClipboardArtboards(): () => void {
  return () => {
    ClipboardArtboardsTextEncoder = new TextEncoder();
  };
}
