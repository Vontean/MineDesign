import { uiMessage } from '@minedesign/contracts/ui-messages';
/** Restored application module; prepare first, initialize in original order. */
import { ClipboardAnnotationsLimit } from "./annotations";
import { artboardBaseName, ClipboardArtboardsResolvedValue, ClipboardArtboardsTextEncoder, fileBaseName, getBlobAssetReferences } from "./artboards";
import { canvasMetadataFile, encodeStorePathSegment, isArtboardFile, isSafeProjectPath, isShapeAnnotation, isSupportedProjectAsset, maxAnnotations as canvasLimit, maxProjectPathChars as maxProjectPathLength, defaultDocumentFileBytes as maxFileContentBytes, maxSyncedFileBytes as maxInlineFileContentBytes, PlatformFileContentWebpAvifPattern, uniqueArtboardFile } from "../../platform/file-content";
import { isProjectSourcePath, renameComponentImports, rewriteProjectReferences } from "../../preview/component-imports";
import type { CanvasAnnotation } from "../../contracts/canvas";
import type { ClipboardArtboardClip } from "../../contracts/clipboard";

interface ClipboardPasteSummary {
  plain?: number;
  failed?: number;
  overCap?: number;
  videos?: number;
}
interface ClipboardPreparedBoard {
  path: string;
  entry: ClipboardArtboardClip;
}
interface ClipboardDroppedFile {
  path: string;
  why: string;
}
export interface ClipboardPreparedFiles {
  boards: ClipboardPreparedBoard[];
  files: Record<string, string>;
  reused: string[];
  dropped: ClipboardDroppedFile[];
  images: Record<string, string>;
  ambiguous: Set<string>;
}

const ClipboardFileTransferKind = (annotations: CanvasAnnotation[]): string => {
  let kindOf = (source: CanvasAnnotation): string =>
      source.kind === "image"
        ? "picture"
        : isShapeAnnotation(source)
          ? "shape"
          : "note",
    kinds: string[] = ["note", "shape", "picture"].filter(
      (kind): boolean =>
        annotations.some(
          (annotation: CanvasAnnotation): boolean => kindOf(annotation) === kind,
        ),
    ),
    countText = String(annotations.length);
  return kinds.length === 1
    ? countText + " " + kinds[0] + (annotations.length === 1 ? "" : "s")
    : countText +
        " " +
        kinds
          .slice(0, -1)
          .map((kind): string => kind + "s")
          .join(", ") +
        " and " +
        kinds.at(-1) +
        "s";
};
const ClipboardFileTransferHandler = (
  count: number | undefined,
  noun: string,
): string =>
  count === 1 ? "1 " + noun : String(count) + " " + noun + "s";
const unreadableNotesAndShapesMessage = (count: number): string =>
  `; ${count === 1 ? "1 note or shape" : String(count) + " notes and shapes"} could not be read`;
const leftOutShapesMessage = (count: number): string =>
  `; ${count === 1 ? "1 shape" : String(count) + " shapes"} left out (copy ${count === 1 ? "it" : "them"} with an artboard to bring ${count === 1 ? "it" : "them"})`;
const VideosCanTBePastedFromAnotherMessage = (): string => uiMessage("inspector.fileTransfer.videosCanTBePasted");
const ClipboardFileTransferToUpperCase = (text: string): string =>
  text.charAt(0).toUpperCase() + text.slice(1);
const leftOutPicturesAndVideosMessage = (
  total: number,
  videoCount: number = 0,
): string => {
  let pictureCount = total - videoCount;
  return (
    (videoCount > 0
      ? `; ${ClipboardFileTransferHandler(videoCount, "video")} left out (${VideosCanTBePastedFromAnotherMessage()})`
      : "") +
    (pictureCount > 0
      ? `; ${ClipboardFileTransferHandler(pictureCount, "picture")} left out (${copyAgainMessage(pictureCount)})`
      : "")
  );
};
const copyAgainMessage = (count: number): string =>
  `copy ${count === 1 ? "it" : "them"} again, or add ${count === 1 ? "it" : "them"} to this canvas instead`;
const includedPictureMessage = (count: number): string =>
  `the copied ${count === 1 ? uiMessage("inspector.fileTransfer.pictureWasnT") : uiMessage("inspector.fileTransfer.picturesWerenT")} included`;
const ClipboardFileTransferRegistry = {
  pasted: (
    annotations: CanvasAnnotation[],
    pictureTotal: number,
    unreadCount: number = 0,
    leftOutShapeCount: number = 0,
    summary: ClipboardPasteSummary = {},
  ): string =>
    (annotations.length > 0
      ? uiMessage("inspector.fileTransfer.pasted") +
        ClipboardFileTransferKind(annotations) +
        " from another canvas"
      : uiMessage("inspector.fileTransfer.nothingPasted")) +
    (unreadCount > 0 ? unreadableNotesAndShapesMessage(unreadCount) : "") +
    (leftOutShapeCount > 0 ? leftOutShapesMessage(leftOutShapeCount) : "") +
    (annotations.length > 0 && (summary.plain ?? 0) > 0
      ? ClipboardFileTransferRegistry.plainPictures(summary.plain ?? 0, false)
      : "") +
    ((summary.failed ?? 0) > 0
      ? ClipboardFileTransferRegistry.notBrought(summary.failed ?? 0)
      : "") +
    ((summary.overCap ?? 0) > 0
      ? `; ${ClipboardFileTransferHandler(summary.overCap ?? 0, uiMessage("inspector.fileTransfer.morePicture"))} left out (a paste brings up to ${String(ClipboardAnnotationsLimit)}: copy the rest separately)`
      : "") +
    leftOutPicturesAndVideosMessage(pictureTotal, summary.videos),
  withObjects: (annotations: CanvasAnnotation[]): string =>
    " with " + ClipboardFileTransferKind(annotations),
  onlyLeftOut: (pictureTotal: number, videoCount: number = 0): string =>
    pictureTotal - videoCount <= 0
      ? uiMessage("inspector.fileTransfer.nothingToPasteAddHere", { reason: String(VideosCanTBePastedFromAnotherMessage()), items: String(videoCount === 1 ? "the video" : "them") })
      : uiMessage("inspector.fileTransfer.nothingToPasteReasons", { firstReason: String(includedPictureMessage(pictureTotal - videoCount)), secondReason: String(ClipboardFileTransferToUpperCase(copyAgainMessage(pictureTotal - videoCount))) }) +
        (videoCount > 0
          ? ` ${ClipboardFileTransferToUpperCase(VideosCanTBePastedFromAnotherMessage())}.`
          : ""),
  onlyShapes:
    "Nothing to paste: shapes paste into another canvas only together with an artboard. Copy them with one to bring them.",
  alsoLeftOut: (pictureTotal: number, videoCount: number = 0): string =>
    (videoCount > 0
      ? ` ${ClipboardFileTransferToUpperCase(VideosCanTBePastedFromAnotherMessage())}.`
      : "") +
    (pictureTotal - videoCount > 0
      ? ` ${ClipboardFileTransferToUpperCase(includedPictureMessage(pictureTotal - videoCount))}: ${copyAgainMessage(pictureTotal - videoCount)}.`
      : ""),
  notBrought: (count: number): string =>
    `; ${ClipboardFileTransferHandler(count, "picture")} could not be brought over (try again, or add ${count === 1 ? "it" : "them"} to this canvas instead)`,
  bringing: (count: number): string =>
    uiMessage("inspector.fileTransfer.pastingPicturesFromAnotherCanvas", { pictures: String(count === 1 ? "a picture" : String(count) + " pictures") }),
  stillPasting: "Still working on the previous paste\u2026",
  picturesNotReady: (count: number): string =>
    uiMessage("inspector.fileTransfer.copiedPicturesNotReady", { notReady: String(count === 1 ? uiMessage("inspector.fileTransfer.onePictureWasnT") : String(count) + " pictures weren't"), pronoun: String(count === 1 ? "it" : "them") }),
  picturesCantGo: (count: number): string =>
    uiMessage("inspector.fileTransfer.copiedPicturesCannotTransfer", { pictures: String(count === 1 ? uiMessage("inspector.fileTransfer.onePicture") : String(count) + " pictures"), pronoun: String(count === 1 ? "it" : "them") }),
  picturesWontFit: (count: number): string =>
    uiMessage("inspector.fileTransfer.copiedPicturesDidNotFit", { pictures: String(count === 1 ? uiMessage("inspector.fileTransfer.onePicture") : String(count) + " pictures") }),
  picturesOverCap: (count: number): string =>
    uiMessage("inspector.fileTransfer.copiedPicturesOverLimit", { limit: String(String(ClipboardAnnotationsLimit)), remaining: String(count === 1 ? "one" : String(count)) }),
  wontFitPictures:
    "Couldn't paste: this would make the canvas too large to save. Delete something here first.",
  get atLimit() { return uiMessage("inspector.fileTransfer.couldnTPasteThisWould", { limit: String(String(canvasLimit)) }); },
  tooMuchUnasked:
    "Nothing pasted: this is more than can be pasted from another canvas at once. Copy fewer notes at a time.",
  tooMuchStayed:
    "Nothing pasted: this is more than can be pasted from another canvas at once. Copy less at a time.",
  leftOutCaveat: leftOutPicturesAndVideosMessage,
  unreadable:
    "Nothing to paste: the copied notes and shapes could not be read.",
  tooLargeToCopy:
    "Copied. This is more than can be pasted into another canvas at once: copy less at a time. Paste here still works.",
  tooManyNotesToCopy:
    "Copied. This is more than can be pasted into another canvas at once: copy fewer notes at a time. Paste here still works.",
  stayedBehind:
    "; the notes and shapes stayed behind (too large to come with the artboards)",
  tooLargeBesideArtboards:
    "Copied. The artboards will paste into another canvas, but the notes and shapes won't fit with them: copy fewer of them with the artboards. Paste here still works.",
  wontFit:
    "Couldn't paste: the notes would make this canvas too large to save. Copy fewer at a time, or delete something here first.",
  notLanded:
    "; nothing else you copied was pasted (it would take this canvas past its limit: copy less at a time, or delete something here first)",
  notRead: "; the notes and shapes could not be read",
  plainShapes: (count: number): string =>
    `; ${count === 1 ? "1 shape lost its styling" : String(count) + " shapes lost their styling"} (Paste with code keeps it)`,
  plainPictures: (count: number | undefined, canPasteWithCode?: boolean): string =>
    `; ${ClipboardFileTransferHandler(count, "picture")} lost some effects (${canPasteWithCode ? uiMessage("inspector.fileTransfer.pasteWithCodeKeepsThem") : `to keep them, copy ${count === 1 ? "it" : "them"} with an artboard and choose Paste with code`})`,
  notesTooMuch:
    "; the notes were left out: copy fewer at a time (this is more than can be pasted from another canvas at once)",
  someUnread: unreadableNotesAndShapesMessage,
  alsoUnread: (count: number): string =>
    ` ${count === 1 ? "1 note or shape" : String(count) + " notes and shapes"} could not be read.`,
  notesStayedToo:
    " The notes and shapes are too large to go with the artboards: copy fewer of them with the artboards.",
  notEither: " The notes and shapes were not pasted either.",
  pressAgain: (key?: string): string =>
    uiMessage("inspector.fileTransfer.pressAgainToPaste", { shortcut: String(key) }),
};
const ClipboardFileTransferPasted = (message: string, annotations: CanvasAnnotation[]): boolean =>
  annotations.length > 0 &&
  message === ClipboardFileTransferRegistry.pasted(annotations, 0);
const ClipboardFileTransferSubscribers: Set<string> = new Set([
  "support.js",
  "react.js",
  "react-dom.js",
]);
const ClipboardFileTransferTest = (path: string): boolean =>
  /^(?:artifact-type|project)\//i.test(path);
const isPastableProjectPath = (path: string): boolean =>
  isSafeProjectPath(path) &&
  path.length <= maxProjectPathLength - 16;
function isCarryableProjectFile(filePath: string): boolean {
  let lowerPath = filePath.toLowerCase();
  return (
    isPastableProjectPath(filePath) &&
    isSupportedProjectAsset(filePath) &&
    lowerPath !== canvasMetadataFile &&
    !isArtboardFile(lowerPath) &&
    !ClipboardFileTransferSubscribers.has(fileBaseName(lowerPath)) &&
    !ClipboardFileTransferTest(lowerPath)
  );
}
function dataUrlToBlob(dataUrl: string, baseName: string): File | null {
  let match =
    /^data:([^;,]+)(?:;\s*charset="?[\w-]+"?)?(;base64)?,/i.exec(dataUrl);
  if (!match) return null;
  try {
    let payload = dataUrl.slice(match[0].length),
      bytes = match[2]
        ? Uint8Array.from(
            atob(payload),
            (char: string): number => char.charCodeAt(0),
          )
        : ClipboardArtboardsTextEncoder.encode(
            decodeURIComponent(payload),
          ),
      extension = (match[1].split("/")[1] ?? "png")
        .replace("jpeg", "jpg")
        .replace("svg+xml", "svg");
    return new File([bytes], baseName + "." + extension, {
      type: match[1],
    });
  } catch {
    return null;
  }
}
function detectFontMimeType(bytes: Uint8Array): string | null {
  let signature = String.fromCharCode(...bytes.subarray(0, 4));
  return signature === "wOF2"
    ? "font/woff2"
    : signature === "wOFF"
      ? "font/woff"
      : bytes.length < 5 || bytes[4] !== 0
        ? null
        : signature === "OTTO"
          ? "font/otf"
          : signature === "\0\0\0" || signature === "true"
            ? "font/ttf"
            : null;
}
async function dataUrlToFontFile(
  dataUrl: string,
  baseName: string,
): Promise<File | null> {
  let blob = dataUrlToBlob(dataUrl, baseName),
    mimeType = blob
      ? detectFontMimeType(
          new Uint8Array(await blob.slice(0, 5).arrayBuffer()),
        )
      : null;
  return blob && mimeType
    ? new File([blob], baseName + "." + mimeType.slice(5), {
        type: mimeType,
      })
    : null;
}
function fileDataUrl(fileName: string, base64: string): string {
  let extension = (
    /\.([a-z0-9]+)$/i.exec(fileName)?.[1] ?? "png"
  ).toLowerCase();
  return (
    "data:" +
    (extension === "jpg"
      ? "image/jpeg"
      : extension === "svg"
        ? "image/svg+xml"
        : "image/" + extension) +
    ";base64," +
    base64.replace(/\s+/g, "")
  );
}
function replaceClipboardReferences(
  source: string,
  replacements: Map<string, string>,
  budget?: { left: number },
): string {
  if (replacements.size === 0) return source;
  let escapeRegExp = (text: string): string =>
      text.replace(
        /[.*+?^${}()|[\]\\/]/g,
        (char: string): string => "\\" + char,
      ),
    pattern = [...replacements.keys()]
      .sort(
        (first, second): number =>
          second.length - first.length,
      )
      .map(escapeRegExp)
      .join("|");
  return source.replace(
    new RegExp("(?:\\.?/)?(" + pattern + ")", "g"),
    (match: string, reference: string): string => {
      // 运行时保证：reference 来自 replacements 的键。
      let replacement =
        reference.startsWith("_blob/") || match === reference
          ? replacements.get(reference)
          : match.slice(0, match.length - reference.length) +
            replacements.get(reference);
      if (budget !== undefined) {
        // 运行时保证：reference 来自 replacements 的键。
        let growth = replacement!.length - match.length;
        if (growth > budget.left) return match;
        growth > 0 && (budget.left -= growth);
      }
      // 运行时保证：reference 来自 replacements 的键。
      return replacement!;
    },
  );
}
function preparePastedArtboardFiles(
  clipboard: { artboards: ClipboardArtboardClip[]; files: Record<string, string> },
  existingFiles: Record<string, string>,
  useInlineLimit: boolean,
  reservedNames: Set<string> | "unknown" = new Set(),
  maxFileBytes: number = useInlineLimit
    ? maxInlineFileContentBytes
    : maxFileContentBytes,
): ClipboardPreparedFiles {
  let toLowerCase = (text: string): string => text.toLowerCase(),
    mergedFiles: Record<string, string> = {
      ...existingFiles,
    },
    usedNames: Set<string> = new Set(
      [...Object.keys(existingFiles), ...Object.keys(clipboard.files)].map(toLowerCase),
    ),
    reservedLower: Set<string> = new Set(
      reservedNames === "unknown" ? [] : [...reservedNames].map(toLowerCase),
    ),
    isReserved = (path: string): boolean =>
      reservedLower.has(toLowerCase(path)) ||
      reservedLower.has(toLowerCase(fileBaseName(path))),
    isNameFree = (path: string): boolean =>
      !usedNames.has(toLowerCase(path)) && !isReserved(path),
    pathByLowerName: Map<string, string> = new Map(
      Object.keys(existingFiles).map(
        (path: string): [string, string] => [toLowerCase(path), path],
      ),
    ),
    pathByEncodedName: Map<string, string> = new Map(
      Object.keys(existingFiles).map(
        (path: string): [string, string] => [
          encodeStorePathSegment(path),
          path,
        ],
      ),
    ),
    renamedArtboards: Map<string, string> = new Map(),
    artboardNames: Set<string> = new Set(
      Object.keys(existingFiles)
        .filter(isArtboardFile)
        .map(
          (path: string): string =>
            toLowerCase(artboardBaseName(path)),
        ),
    ),
    seenStems: Set<string> = new Set(),
    boards: ClipboardPreparedBoard[] = clipboard.artboards.map((artboard): ClipboardPreparedBoard => {
      let entry: ClipboardArtboardClip =
          isPastableProjectPath(artboard.stem + ".dc.html") &&
          !ClipboardFileTransferTest(artboard.stem)
            ? artboard
            : {
                ...artboard,
                stem: "Artboard",
              },
        path: string = uniqueArtboardFile(
          mergedFiles,
          entry.stem,
          useInlineLimit,
        );
      for (
        let count = 2;
        artboardNames.has(toLowerCase(artboardBaseName(path))) ||
        (pathByLowerName.has(toLowerCase(path)) && existingFiles[path] === undefined);
        count += 1
      )
        path = uniqueArtboardFile(
          mergedFiles,
          entry.stem + String(count),
          useInlineLimit,
        );
      artboardNames.add(toLowerCase(artboardBaseName(path)));
      usedNames.add(toLowerCase(path));
      mergedFiles[path] = entry.src;
      let stemName = artboardBaseName(entry.stem);
      !seenStems.has(stemName) &&
        artboardBaseName(path) !== stemName &&
        renamedArtboards.set(stemName, artboardBaseName(path));
      seenStems.add(stemName);
      return {
        path: path,
        entry: entry,
      };
    }),
    renamedFiles: Map<string, string> = new Map(),
    pathByBaseName: Map<string, string> = new Map(),
    ambiguousBaseNames: Set<string> = new Set(),
    clipboardFilePaths: string[] = Object.keys(clipboard.files);
  for (let filePath of [...clipboardFilePaths, ...Object.keys(existingFiles)]) {
    let lowerBaseName = toLowerCase(fileBaseName(filePath)),
      entry = pathByBaseName.get(lowerBaseName);
    entry !== undefined &&
      entry !== filePath &&
      (toLowerCase(entry) !== toLowerCase(filePath) ||
        (clipboardFilePaths.includes(entry) && clipboardFilePaths.includes(filePath))) &&
      ambiguousBaseNames
        .add(fileBaseName(filePath))
        .add(fileBaseName(entry))
        .add(lowerBaseName);
    pathByBaseName.set(lowerBaseName, filePath);
  }
  for (let filePath of Object.keys(clipboard.files))
    /\s/.test(filePath) && ambiguousBaseNames.add(fileBaseName(filePath));
  let referenceKey = (filePath: string): string =>
      ambiguousBaseNames.has(fileBaseName(filePath))
        ? filePath
        : fileBaseName(filePath),
    makeUniqueFilePath = (filePath: string): string => {
      let extensionIndex = fileBaseName(filePath).search(
          /(\.[^./]+)+$/,
        ),
        directory = filePath.slice(
          0,
          filePath.length - fileBaseName(filePath).length,
        ),
        [stem, extension]: [string, string] =
          extensionIndex < 0
            ? [fileBaseName(filePath), ""]
            : [
                fileBaseName(filePath).slice(0, extensionIndex),
                fileBaseName(filePath).slice(extensionIndex),
              ],
        suffixFor = (count: number): string =>
          reservedNames === "unknown"
            ? Math.random().toString(36).slice(2, 6).padEnd(4, "0")
            : String(count),
        candidate = directory + stem + "-" + suffixFor(2) + extension;
      for (let count = 3; !isNameFree(candidate); count += 1)
        candidate = directory + stem + "-" + suffixFor(count) + extension;
      return candidate;
    },
    files: Record<string, string> = {},
    addedNames: Set<string> = new Set(),
    reused: string[] = [],
    dropped: ClipboardDroppedFile[] = [],
    images: Record<string, string> = {};
  for (let [filePath, fileContent] of Object.entries(clipboard.files)) {
    if (!isCarryableProjectFile(filePath)) continue;
    let existingPath: string | undefined =
      pathByLowerName.get(toLowerCase(filePath)) ??
      (pathByEncodedName.get(encodeStorePathSegment(filePath)) !== filePath
        ? pathByEncodedName.get(encodeStorePathSegment(filePath))
        : undefined);
    if (existingPath !== undefined && existingFiles[existingPath] === fileContent) {
      reused.push(existingPath);
      if (existingPath !== filePath) {
        let keepFullPath: boolean =
          referenceKey(filePath) === filePath ||
          filePath.slice(
            0,
            filePath.length - fileBaseName(filePath).length,
          ) !==
            existingPath.slice(
              0,
              existingPath.length - fileBaseName(existingPath).length,
            );
        keepFullPath && ambiguousBaseNames.add(fileBaseName(filePath));
        renamedFiles.set(
          keepFullPath ? filePath : fileBaseName(filePath),
          keepFullPath ? existingPath : fileBaseName(existingPath),
        );
      }
    } else if (
      useInlineLimit &&
      PlatformFileContentWebpAvifPattern.test(filePath) &&
      fileContent.length > maxInlineFileContentBytes
    )
      images[filePath] = fileDataUrl(filePath, fileContent);
    else if (
      ClipboardArtboardsTextEncoder.encode(fileContent).length > maxFileBytes
    ) {
      dropped.push({
        path: filePath,
        get why() { return ((uiMessage("inspector.fileTransfer.overThisCanvasS")) + (String(Math.floor(maxFileBytes / 1024)))) + (" KB file limit"); },
      });
      if (existingPath !== undefined || isReserved(filePath) || reservedNames === "unknown") {
        let uniquePath = makeUniqueFilePath(filePath);
        usedNames.add(toLowerCase(uniquePath));
        renamedFiles.set(
          referenceKey(filePath),
          referenceKey(filePath) === filePath
            ? uniquePath
            : fileBaseName(uniquePath),
        );
      }
    } else if (
      reservedNames !== "unknown" &&
      existingPath === undefined &&
      !addedNames.has(toLowerCase(filePath)) &&
      !boards.some(
        (board): boolean =>
          toLowerCase(board.path) === toLowerCase(filePath),
      ) &&
      !isReserved(filePath)
    ) {
      files[filePath] = fileContent;
      addedNames.add(toLowerCase(filePath));
    } else {
      let uniquePath = makeUniqueFilePath(filePath);
      renamedFiles.set(
        referenceKey(filePath),
        referenceKey(filePath) === filePath
          ? uniquePath
          : fileBaseName(uniquePath),
      );
      files[uniquePath] = fileContent;
      usedNames.add(toLowerCase(uniquePath));
      addedNames.add(toLowerCase(uniquePath));
    }
    mergedFiles[filePath] = fileContent;
  }
  let renamedAmbiguous: Set<string> = new Set(
      [...renamedFiles.keys()].filter(
        (path: string): boolean =>
          ambiguousBaseNames.has(fileBaseName(path)),
      ),
    ),
    rewriteSource = (source: string): string =>
      rewriteProjectReferences(
        renameComponentImports(source, renamedArtboards),
        renamedFiles,
        renamedAmbiguous,
      );
  for (let board of boards)
    board.entry = {
      ...board.entry,
      src: rewriteSource(board.entry.src),
    };
  for (let filePath of Object.keys(files))
    isProjectSourcePath(filePath) &&
      (files[filePath] = rewriteSource(files[filePath]));
  return {
    boards: boards,
    files: files,
    reused: reused,
    dropped: dropped,
    images: images,
    ambiguous: ambiguousBaseNames,
  };
}
function remapPastedAssetFiles(
  prepared: ClipboardPreparedFiles,
  blobMap: Map<string, string>,
  assetMap: Map<string, string>,
  maxBytes: number = maxFileContentBytes,
): void {
  let assetByKey: Map<string, string> = new Map(
      [...assetMap].map(
        ([path, reference]): [string, string] => [
          prepared.ambiguous.has(fileBaseName(path))
            ? path
            : fileBaseName(path),
          reference,
        ],
      ),
    ),
    ambiguousKeys: Set<string> = new Set(
      [...assetByKey.keys()].filter(
        (key): boolean =>
          prepared.ambiguous.has(fileBaseName(key)),
      ),
    ),
    remainingBudget = ClipboardArtboardsResolvedValue,
    withRelativePrefix = (map: Map<string, string>, depth: number): Map<string, string> =>
      depth === 0
        ? map
        : new Map(
            [...map].map(
              ([key, assetPath]): [string, string] => [
                key,
                assetPath.startsWith("./")
                  ? "../".repeat(depth) + assetPath.slice(2)
                  : assetPath,
              ],
            ),
          ),
    rewriteSource = (
      source: string,
      sourceBudget: number,
      boardPath: string,
    ): string => {
      let depth = boardPath.split("/").length - 1,
        relativeBlobMap = withRelativePrefix(blobMap, depth),
        budget = {
          left: Math.max(
            0,
            Math.min(
              sourceBudget -
                ClipboardArtboardsTextEncoder.encode(source).length,
              remainingBudget,
            ),
          ),
        },
        left = budget.left,
        rewritten = rewriteProjectReferences(
          source,
          withRelativePrefix(assetByKey, depth),
          ambiguousKeys,
          budget,
        ),
        blobReplacements: Map<string, string> = new Map(
          getBlobAssetReferences(rewritten)
            .filter(
              (reference): boolean =>
                relativeBlobMap.has(reference) && relativeBlobMap.get(reference) !== reference,
            )
            .map((reference): [string, string] => [reference, relativeBlobMap.get(reference)!]),
        );
      rewritten = replaceClipboardReferences(rewritten, blobReplacements, budget);
      remainingBudget -= left - budget.left;
      return rewritten;
    };
  for (let board of prepared.boards)
    board.entry = {
      ...board.entry,
      src: rewriteSource(
        board.entry.src,
        maxFileContentBytes,
        board.path,
      ),
    };
  for (let filePath of Object.keys(prepared.files))
    isProjectSourcePath(filePath) &&
      (prepared.files[filePath] = rewriteSource(prepared.files[filePath], maxBytes, filePath));
}
export {
  ClipboardFileTransferHandler,
  unreadableNotesAndShapesMessage,
  leftOutShapesMessage,
  leftOutPicturesAndVideosMessage,
  copyAgainMessage,
  includedPictureMessage,
  isPastableProjectPath,
  ClipboardFileTransferKind,
  ClipboardFileTransferPasted,
  ClipboardFileTransferRegistry,
  ClipboardFileTransferSubscribers,
  ClipboardFileTransferTest,
  ClipboardFileTransferToUpperCase,
  dataUrlToBlob,
  dataUrlToFontFile,
  detectFontMimeType,
  fileDataUrl,
  isCarryableProjectFile,
  preparePastedArtboardFiles,
  remapPastedAssetFiles,
  replaceClipboardReferences,
  VideosCanTBePastedFromAnotherMessage,
};
