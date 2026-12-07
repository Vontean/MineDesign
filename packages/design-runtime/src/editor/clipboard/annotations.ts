/** Restored application module; prepare first, initialize in original order. */
import { normalizeDesignNoteSpec } from "../../platform/design-notes";
import { ClipboardArtboardsBlobBlobPattern, ClipboardArtboardsDataImagePattern, ClipboardArtboardsLimit, ClipboardArtboardsResolvedValue, maxAssetBytes } from "./artboards";
import { sanitizePastedHtml } from "./html-sanitization";
import { ClipboardPastePlanningKind } from "./paste-planning";
import { parseDcHtmlDocument } from "../html/dc-document";
import { escapeHtml } from "../html/escaping";
import { annotationVisibleBounds, blankDcDocument, PlatformFileContentBackgroundBackgroundColorOpacityValues, parseAnnotationImageUrl as normalizePictureSource } from "../../platform/file-content";
import type { CanvasAnnotation } from "../../contracts/canvas";
import type { Rectangle } from "../../contracts/geometry";
import type { ClipboardNotePlacement } from "../../contracts/clipboard";

interface ClipboardArtboardPayload {
  artboards: { src: string }[];
  files: Record<string, string>;
  assets: Record<string, string>;
}
interface ClipboardAssetSource {
  read(src: string): string | undefined;
  assets: Record<string, string>;
}
interface ClipboardAnnotationField {
  spec: CanvasAnnotation;
  dx: number;
  dy: number;
}
interface ClipboardAnnotationSkipCounts {
  notRead: number;
  cannot: number;
  noRoom: number;
  overCap: number;
}
interface ClipboardAnnotationEntriesResult {
  fields: {
    annotations?: ClipboardAnnotationField[];
    leftOut?: number;
    videos?: number;
    stayed?: number;
  };
  tooLarge: false | "budget" | "bounds";
  assets: Record<string, string>;
  left: ClipboardAnnotationSkipCounts;
}

const ClipboardAnnotationsWebpAvifPattern = /\.(png|jpe?g|gif|webp|avif|bmp)$/i;
const ClipboardAnnotationsDataImagePattern = /^data:image\/(?:png|jpe?g|gif|webp|avif|bmp);/i;
const ClipboardAnnotationsHelmetScHelmetPattern = /<\/?(?:helmet|sc-helmet|x-import|dc-import|script)\b/i;
const ClipboardAnnotationsTest = (html: string): string => {
  let sanitizedHtml: string = sanitizePastedHtml(html);
  return ClipboardAnnotationsHelmetScHelmetPattern.test(sanitizedHtml)
    ? escapeHtml(html)
    : sanitizedHtml;
};
const ClipboardAnnotationsResolvedValue = 64 * 1024;
const maxAnnotationJsonBytes = 1024 * 1024;
const maxAnnotationClipboardBytes = 2 * maxAnnotationJsonBytes;
const ClipboardAnnotationsLimit = 20;
const ClipboardAnnotationsRectOvalLineValues = [
  "rect",
  "oval",
  "line",
  "arrow",
  "pen",
];
const ClipboardAnnotationsIncludes = (kind: unknown): string | null =>
  kind === undefined || kind === "note"
    ? "note"
    : kind === "title1" ||
        kind === "image" ||
        // 运行时保证：includes 对非字符串返回 false，命中的 kind 一定是标注种类字符串。
        ClipboardAnnotationsRectOvalLineValues.includes(kind as string)
      ? (kind as string)
      : null;
const ClipboardAnnotationsGetLength = (entry: unknown): number =>
  // 运行时保证：调用方传入标注或状态对象，JSON.stringify 总能得到字符串。
  JSON.stringify(entry)!.length;
const isNoteOrTitleAnnotation = (source: CanvasAnnotation): boolean =>
  ["note", "title1"].includes(
    ClipboardAnnotationsIncludes(source.kind) ?? "",
  );
const normalizeBlobReference = (src: string): string | null =>
  /^\/?_blob\/[0-9a-f]{32}$/.test(src)
    ? src.replace(/^\//, "")
    : ClipboardArtboardsBlobBlobPattern.test(src)
      ? src
      : null;
const strictDataImagePattern = /^data:image\/(?:png|jpeg|gif|webp|avif|bmp);/;
const isSupportedDataImage = (src: string): boolean =>
  ClipboardArtboardsDataImagePattern.test(src) &&
  strictDataImagePattern.test(src);
const ClipboardAnnotationsIdKindXValues = [
  "id",
  "kind",
  "x",
  "y",
  "w",
  "h",
  "x2",
  "y2",
  "headStart",
  "headEnd",
  "d",
  "text",
  "size",
  "bold",
  "italic",
  "color",
  "fill",
  "rotate",
  "flipX",
  "flipY",
  "maxW",
  "maxH",
];
const ClipboardAnnotationsSrcAltValues = ["src", "alt"];
const maxCssValueLength = 1200;
const ClipboardAnnotationsCharCodeAt = (text: string): boolean => {
  let letterRun = 0;
  for (let position = 0; position < text.length; position++) {
    let charCode = text.charCodeAt(position);
    letterRun =
      (charCode >= 97 && charCode <= 122) ||
      (charCode >= 65 && charCode <= 90) ||
      charCode === 45
        ? letterRun + 1
        : 0;
    if (letterRun > 32) return true;
  }
  return false;
};
function blankArtboardBody<T extends { src: string }>(
  clipboardPayload: { artboards: T[]; files: Record<string, string>; assets: Record<string, string> },
): { v: number; artboards: T[]; files: Record<string, string>; assets: Record<string, string> } {
  let blankDocument: string = blankDcDocument(),
    stageStart: number = blankDocument.indexOf('<section class="stage"'),
    stageEnd: number = blankDocument.indexOf("</section>", stageStart) + 10;
  if (stageStart < 0 || stageEnd < stageStart)
    throw new Error("blank artboard source has no empty stage");
  let insertStageContent = (stageHtml: string): string =>
      blankDocument.slice(0, stageStart) + stageHtml + blankDocument.slice(stageEnd),
    artboards: T[] = clipboardPayload.artboards.map(
      (artboard: T): T => ({
        ...artboard,
        src: insertStageContent(
          ClipboardAnnotationsTest(
            parseDcHtmlDocument(artboard.src)?.template ??
              artboard.src,
          ),
        ),
      }),
    ),
    imageFiles: Record<string, string> = Object.fromEntries(
      Object.entries(clipboardPayload.files).filter(
        ([filePath]): boolean =>
          ClipboardAnnotationsWebpAvifPattern.test(filePath),
      ),
    ),
    imageAssets: Record<string, string> = Object.fromEntries(
      Object.entries(clipboardPayload.assets).filter(
        ([, assetData]): boolean =>
          ClipboardAnnotationsDataImagePattern.test(assetData),
      ),
    );
  return {
    v: 1,
    artboards: artboards,
    files: imageFiles,
    assets: imageAssets,
  };
}
function annotationImageReferences(annotations: CanvasAnnotation[]): string[] {
  return annotations
    .flatMap(
      (source): string[] =>
        source.kind === "image" &&
        source.video === undefined &&
        normalizeBlobReference(source.src) !== null
          ? [source.src]
          : [],
    )
    .slice(0, ClipboardAnnotationsLimit);
}
function annotationClipboardEntries(
  items: CanvasAnnotation[],
  pasteOrigin: { x: number; y: number } | null,
  maxBytes: number = ClipboardArtboardsResolvedValue,
  enforceLimits: boolean = false,
  assetSource?: ClipboardAssetSource,
): ClipboardAnnotationEntriesResult {
  let skipCounts: ClipboardAnnotationSkipCounts = {
      notRead: 0,
      cannot: 0,
      noRoom: 0,
      overCap: 0,
    },
    isVideoImage = (source: CanvasAnnotation): boolean =>
      source.kind === "image" && source.video !== undefined,
    copyableAnnotations = items
      .filter(
        (source): boolean =>
          ClipboardAnnotationsIncludes(source.kind) !== null &&
          !isVideoImage(source),
      )
      .map(({ page: page, ...props }) => props),
    totalBytes: number = copyableAnnotations.reduce(
      (runningTotal: number, annotation): number =>
        runningTotal + ClipboardAnnotationsGetLength(annotation),
      0,
    ),
    tooLargeReason: false | "budget" | "bounds" =
      totalBytes > maxAnnotationJsonBytes || totalBytes > maxBytes
        ? "budget"
        : enforceLimits &&
            ClipboardPastePlanningKind(
              copyableAnnotations.filter(isNoteOrTitleAnnotation),
            )
          ? "bounds"
          : false;
  if (tooLargeReason)
    return {
      fields: {
        stayed: copyableAnnotations.length,
      },
      tooLarge: tooLargeReason,
      assets: {},
      left: skipCounts,
    };
  let collectedAssets: Record<string, string> = {},
    remainingBytes: number = maxBytes - totalBytes,
    assetCount: number = Object.keys(assetSource?.assets ?? {}).length,
    imageCount = 0,
    readAttempts = 0,
    isOutOfRoom = false,
    keptAnnotations: CanvasAnnotation[] = copyableAnnotations.flatMap((source): CanvasAnnotation[] => {
      if (source.kind !== "image") return [source];
      let blobRef = normalizeBlobReference(source.src);
      if (blobRef === null) skipCounts.cannot++;
      else if (enforceLimits && ++imageCount > ClipboardAnnotationsLimit) skipCounts.overCap++;
      else {
        let existingAsset: string | undefined = assetSource?.assets[blobRef] ?? collectedAssets[blobRef],
          assetContent: string | undefined =
            existingAsset ??
            (!isOutOfRoom &&
            readAttempts < ClipboardAnnotationsLimit &&
            assetCount + readAttempts < ClipboardArtboardsLimit
              ? assetSource?.read(source.src)
              : "");
        if (assetContent === undefined) {
          skipCounts.notRead++;
          readAttempts++;
        } else if (assetContent === "") skipCounts.noRoom++;
        else if (
          assetContent.length > maxAssetBytes ||
          !isSupportedDataImage(assetContent)
        )
          skipCounts.cannot++;
        else if (existingAsset === undefined && assetContent.length > remainingBytes) {
          skipCounts.noRoom++;
          isOutOfRoom = true;
        } else {
          existingAsset === undefined &&
            ((collectedAssets[blobRef] = assetContent),
            (remainingBytes -= assetContent.length),
            assetCount++);
          return [
            {
              ...source,
              src: blobRef,
            },
          ];
        }
      }
      return [];
    }),
    leftOutCount: number = items.length - keptAnnotations.length,
    videoCount: number = items.filter(isVideoImage).length,
    visibleBounds: Rectangle[] = keptAnnotations.map(annotationVisibleBounds),
    origin = pasteOrigin ?? {
      x: Math.min(...visibleBounds.map((bounds): number => bounds.x)),
      y: Math.min(...visibleBounds.map((bounds): number => bounds.y)),
    },
    placements: ClipboardAnnotationField[] = keptAnnotations.map(
      (spec, index): ClipboardAnnotationField => ({
        spec: spec,
        dx: visibleBounds[index].x - origin.x,
        dy: visibleBounds[index].y - origin.y,
      }),
    );
  return {
    fields: {
      ...(placements.length > 0
        ? {
            annotations: placements,
          }
        : {}),
      ...(leftOutCount > 0
        ? {
            leftOut: leftOutCount,
          }
        : {}),
      ...(videoCount > 0
        ? {
            videos: videoCount,
          }
        : {}),
    },
    tooLarge: false,
    assets: collectedAssets,
    left: skipCounts,
  };
}
function normalizeClipboardAnnotation(
  annotation: Record<string, unknown>,
  includeImageFields: boolean = false,
): Record<string, unknown> | null {
  let isAllowedScalar = (fieldValue: unknown): boolean =>
      typeof fieldValue == "boolean" ||
      (typeof fieldValue == "number" && Number.isFinite(fieldValue)) ||
      (typeof fieldValue == "string" &&
        fieldValue.length <= ClipboardAnnotationsResolvedValue),
    normalized: Record<string, unknown> = {},
    totalStringLength = 0;
  for (let field of (includeImageFields
    ? [
        ...ClipboardAnnotationsIdKindXValues,
        ...ClipboardAnnotationsSrcAltValues,
      ]
    : ClipboardAnnotationsIdKindXValues))
    if (Object.hasOwn(annotation, field)) {
      if (!isAllowedScalar(annotation[field])) return null;
      normalized[field] = annotation[field];
      typeof annotation[field] == "string" &&
        // 上一行的 typeof 判断已保证这里取到的是字符串。
        (totalStringLength += (annotation[field] as string).length);
    }
  if (totalStringLength > ClipboardAnnotationsResolvedValue) return null;
  // 设计说明随便签一起复制；关联画板在粘贴到别的作品时，写出前会去掉不存在的画板
  if (Object.hasOwn(annotation, "spec") && annotation.kind === undefined) {
    let spec = normalizeDesignNoteSpec(annotation.spec);
    if (spec === undefined) return null;
    normalized.spec = spec;
  }
  if (includeImageFields && Object.hasOwn(annotation, "crop")) {
    // 上一行的 typeof 与非 null、非数组判断已保证这里是可按字符串取值的对象。
    let crop: Record<string, unknown> = annotation.crop as Record<string, unknown>;
    if (typeof crop != "object" || crop === null || Array.isArray(crop))
      return null;
    let [zoom, x, y] = ["zoom", "x", "y"].map(
      (property): unknown =>
        Object.hasOwn(crop, property) ? crop[property] : undefined,
    );
    if (
      ![zoom, x, y].every(
        (coordinate): boolean =>
          typeof coordinate == "number" && Number.isFinite(coordinate),
      )
    )
      return null;
    normalized.crop = {
      zoom: zoom,
      x: x,
      y: y,
    };
  }
  if (!Object.hasOwn(annotation, "css")) return normalized;
  // 上面的 typeof 与非 null、非数组判断已保证这里是可按字符串取值的对象。
  let css: Record<string, unknown> = annotation.css as Record<string, unknown>;
  if (typeof css != "object" || css === null || Array.isArray(css))
    return null;
  let normalizedCss: Record<string, string> = {};
  for (let cssProperty of PlatformFileContentBackgroundBackgroundColorOpacityValues) {
    if (!Object.hasOwn(css, cssProperty)) continue;
    let cssValue = css[cssProperty];
    if (
      typeof cssValue != "string" ||
      cssValue.length > maxCssValueLength ||
      ClipboardAnnotationsCharCodeAt(cssValue)
    )
      return null;
    normalizedCss[cssProperty] = cssValue;
  }
  return {
    ...normalized,
    css: normalizedCss,
  };
}
function replaceClipboardPictureSource(
  placement: ClipboardNotePlacement,
  source: string,
): ClipboardNotePlacement | null {
  let blobRef = normalizePictureSource(source);
  return blobRef === null
    ? null
    : {
        spec: {
          ...placement.spec,
          src: blobRef,
          // 运行时保证：placement.spec 来自解析后的标注，这里只补回图片地址。
        } as CanvasAnnotation,
        dx: placement.dx,
        dy: placement.dy,
        w: placement.w,
        h: placement.h,
        order: placement.order,
      };
}
export {
  annotationClipboardEntries,
  annotationImageReferences,
  blankArtboardBody,
  ClipboardAnnotationsCharCodeAt,
  ClipboardAnnotationsDataImagePattern,
  strictDataImagePattern,
  ClipboardAnnotationsGetLength,
  ClipboardAnnotationsHelmetScHelmetPattern,
  ClipboardAnnotationsIdKindXValues,
  ClipboardAnnotationsIncludes,
  isNoteOrTitleAnnotation,
  ClipboardAnnotationsLimit,
  maxCssValueLength,
  ClipboardAnnotationsRectOvalLineValues,
  ClipboardAnnotationsResolvedValue,
  maxAnnotationJsonBytes,
  maxAnnotationClipboardBytes,
  ClipboardAnnotationsSrcAltValues,
  ClipboardAnnotationsTest,
  normalizeBlobReference,
  isSupportedDataImage,
  ClipboardAnnotationsWebpAvifPattern,
  normalizeClipboardAnnotation,
  replaceClipboardPictureSource,
};
