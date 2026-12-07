/** Restored application module; prepare first, initialize in original order. */
import { ClipboardAnnotationsGetLength, ClipboardAnnotationsIncludes, isNoteOrTitleAnnotation, ClipboardAnnotationsResolvedValue, maxAnnotationJsonBytes as totalContentLengthLimit, maxAnnotationClipboardBytes as totalSerializedLengthLimit, normalizeBlobReference as normalizeImageSource, normalizeClipboardAnnotation } from "./annotations";
import { maxOffset as maxOffsetLimit, ClipboardArtboardsMax } from "./artboards";
import { ClipboardStateHandler } from "./state";
import { validateStyleColor } from "../style-schema/color-and-font";
import { StyleSchemaShadowXYBlurConfig } from "../style-schema/shadow";
import { StyleSchemaValuesLimit } from "../style-schema/values";
import { annotationVisibleBounds, parseCanvasMetadata, maxAnnotations as maxAnnotationCount } from "../../platform/file-content";
import type { CanvasAnnotation, ImageAnnotation } from "../../contracts/canvas";
import type { ClipboardNotePlacement, ClipboardPicturePlacement } from "../../contracts/clipboard";

interface ParsedPictureClipboard {
  entries: ClipboardNotePlacement[];
  pictures: ClipboardPicturePlacement[];
  leftOut: number;
  videos: number;
  unread: number;
  unreadPictures: number;
}
interface RawClipboardEntry {
  spec?: unknown;
  dx?: unknown;
  dy?: unknown;
}

const ClipboardPicturesObjectFitObjectPositionOpacityValues = [
  "object-fit",
  "object-position",
  "opacity",
  "border-radius",
  "border-top-left-radius",
  "border-top-right-radius",
  "border-bottom-right-radius",
  "border-bottom-left-radius",
  "border-style",
  "border-color",
  "border-width",
  "border-top-width",
  "border-right-width",
  "border-bottom-width",
  "border-left-width",
];
const ClipboardPicturesPattern = /^(-?[\d.]{1,8})px (-?[\d.]{1,8})px ([\d.]{1,8})px (-?[\d.]{1,8})px (.{1,64})$/;
const ClipboardPicturesJoin = (shadows: string): string =>
  shadows
    .split(/,\s*(?![^(]*\))/)
    .filter(isSafePictureShadow)
    .slice(0, StyleSchemaValuesLimit)
    .join(", ");
function isSafePictureShadow(shadow: string): boolean {
  let isWithinRange = (partValue: string, partName: "x" | "y" | "blur" | "spread"): boolean =>
      Number(partValue) >= StyleSchemaShadowXYBlurConfig[partName].min &&
      Number(partValue) <= StyleSchemaShadowXYBlurConfig[partName].max,
    match = ClipboardPicturesPattern.exec(shadow);
  return (
    match !== null &&
    isWithinRange(match[1], "x") &&
    isWithinRange(match[2], "y") &&
    isWithinRange(match[3], "blur") &&
    isWithinRange(match[4], "spread") &&
    validateStyleColor(match[5]) !== undefined
  );
}
function normalizeClipboardPictureCss<T extends ClipboardNotePlacement>(
  picture: T,
  keepCss: boolean,
): { picture: T; plain: boolean } {
  let { css: css, ...specWithoutCss } = picture.spec;
  if (keepCss || css === undefined)
    return {
      picture: picture,
      plain: false,
    };
  let state: Record<string, string> = {};
  for (let propertyName of ClipboardPicturesObjectFitObjectPositionOpacityValues)
    css[propertyName] !== undefined && (state[propertyName] = css[propertyName]);
  for (let propertyName of ["background", "background-color"])
    css[propertyName] !== undefined &&
      validateStyleColor(css[propertyName]) !== undefined &&
      (state[propertyName] = css[propertyName]);
  let boxShadow = ClipboardPicturesJoin(css["box-shadow"] ?? "");
  boxShadow !== "" && (state["box-shadow"] = boxShadow);
  let wasStripped =
    Object.keys(state).length < Object.keys(css).length ||
    state["box-shadow"] !== css["box-shadow"];
  return {
    picture: {
      ...picture,
      spec:
        Object.keys(state).length > 0
          ? {
              ...specWithoutCss,
              css: state,
            }
          : specWithoutCss,
    },
    plain: wasStripped,
  };
}
function parseAnnotationClipboard(rawClipboard: unknown): ParsedPictureClipboard | null {
  if (typeof rawClipboard != "object" || rawClipboard === null) return null;
  // 上一行的 typeof 与非 null 判断已保证这里是可按字段读取的对象。
  let clipboard: Record<string, unknown> = rawClipboard as Record<string, unknown>,
    leftOutCount = ClipboardStateHandler(clipboard.leftOut),
    videoCount = Math.min(
      ClipboardStateHandler(clipboard.videos),
      leftOutCount,
    ),
    rawAnnotations: unknown[] = Array.isArray(clipboard.annotations)
      ? clipboard.annotations
      : [];
  if (rawAnnotations.length > maxAnnotationCount) return null;
  let totalLength = 0,
    contentLength = 0,
    imageCount = 0,
    seenIds: Set<unknown> = new Set(),
    acceptedIds: Set<unknown> = new Set(),
    entries: ClipboardNotePlacement[] = [],
    pictures: ClipboardPicturePlacement[] = [];
  for (let [order, rawEntry] of rawAnnotations.entries())
    try {
      if (typeof rawEntry != "object" || rawEntry === null) continue;
      // 上面的 typeof 与非 null 判断已排除非对象条目。
      let { spec: rawSpec, dx: dx, dy: dy } = rawEntry as RawClipboardEntry;
      if (
        typeof rawSpec != "object" ||
        rawSpec === null ||
        Array.isArray(rawSpec)
      )
        continue;
      // 上面的 typeof、非 null 与非数组判断已保证这里是可按字段读取的规格对象。
      let specRecord: Record<string, unknown> = rawSpec as Record<string, unknown>,
        kind = ClipboardAnnotationsIncludes(
          Object.hasOwn(specRecord, "kind") ? specRecord.kind : undefined,
        );
      if (
        kind === "image" &&
        (imageCount++,
        Object.hasOwn(specRecord, "video") ||
          typeof specRecord.src != "string" ||
          normalizeImageSource(specRecord.src) !==
            specRecord.src)
      )
        continue;
      let normalizedSpec =
        kind === null || seenIds.has(specRecord.id)
          ? null
          : normalizeClipboardAnnotation(
              specRecord,
              kind === "image",
            );
      if (normalizedSpec === null) continue;
      seenIds.add(specRecord.id);
      let serialized: string = JSON.stringify({
        annotations: [normalizedSpec],
      });
      if (
        (totalLength += serialized.length) >
        totalSerializedLengthLimit
      )
        return null;
      if (serialized.length > ClipboardAnnotationsResolvedValue)
        continue;
      let parsedSpec = parseCanvasMetadata(serialized, {})
        .annotations?.[0];
      if (
        parsedSpec === undefined ||
        (parsedSpec.kind ?? "note") !== kind ||
        acceptedIds.has(parsedSpec.id)
      )
        continue;
      if (
        (contentLength += ClipboardAnnotationsGetLength(parsedSpec)) >
        totalContentLengthLimit
      )
        return null;
      acceptedIds.add(parsedSpec.id);
      let bounds = annotationVisibleBounds(parsedSpec),
        state = {
          dx: ClipboardArtboardsMax(
            dx,
            -maxOffsetLimit,
          ),
          dy: ClipboardArtboardsMax(
            dy,
            -maxOffsetLimit,
          ),
          w: bounds.w,
          h: bounds.h,
          order: order,
        };
      if (parsedSpec.kind === "image") {
        let {
          src: assetSrc,
          video: video,
          page: page,
          ...imageSpec
        } = parsedSpec;
        pictures.push({
          // 运行时保证：imageSpec 是去掉 src/video/page 的图片标注，上传后由 replaceClipboardPictureSource 补回 src。
          spec: imageSpec as CanvasAnnotation,
          asset: assetSrc,
          ...state,
        });
      } else
        entries.push({
          spec: parsedSpec,
          ...state,
        });
    } catch {
      continue;
    }
  let unreadPictures = imageCount - pictures.length,
    unreadCount = rawAnnotations.length - entries.length - pictures.length - unreadPictures;
  return entries.length > 0 || pictures.length > 0 || unreadPictures > 0 || leftOutCount > 0
    ? {
        entries: entries,
        pictures: pictures,
        leftOut: leftOutCount,
        videos: videoCount,
        unread: unreadCount,
        unreadPictures: unreadPictures,
      }
    : null;
}
function clipboardPictureEntries(items: ClipboardNotePlacement[]): {
  entries: ClipboardNotePlacement[];
  shapes: number;
} {
  let specEntries = items.filter(
    (entry): boolean =>
      isNoteOrTitleAnnotation(entry.spec),
  );
  return {
    entries: specEntries,
    shapes: items.length - specEntries.length,
  };
}
export {
  clipboardPictureEntries,
  ClipboardPicturesJoin,
  ClipboardPicturesObjectFitObjectPositionOpacityValues,
  ClipboardPicturesPattern,
  isSafePictureShadow,
  normalizeClipboardPictureCss,
  parseAnnotationClipboard,
};
