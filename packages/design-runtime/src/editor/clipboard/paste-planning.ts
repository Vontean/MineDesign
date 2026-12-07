/** Restored application module; prepare first, initialize in original order. */
import { ClipboardAnnotationsGetLength, isNoteOrTitleAnnotation, ClipboardAnnotationsLimit } from "./annotations";
import { ClipboardArtboardsEncode, ClipboardArtboardsTextEncoder } from "./artboards";
import { parseClipboardAssets } from "./assets";
import { ClipboardFileTransferRegistry } from "./file-transfer";
import { clipboardPictureEntries, normalizeClipboardPictureCss, parseAnnotationClipboard } from "./pictures";
import { ClipboardStateHandler } from "./state";
import { noteRichTextCost } from "../notes/blocks";
import { defaultDocumentFileBytes as fileSizeLimit, serializeCanvasMetadata } from "../../platform/file-content";
import type { CanvasAnnotation } from "../../contracts/canvas";
import type { ClipboardNotePlacement, ClipboardPicturePlacement } from "../../contracts/clipboard";

interface ClipboardAnnotationPastePlan {
  land: ClipboardNotePlacement[];
  plain: number;
  notesOut: number;
  pictures: ClipboardNotePlacement[];
  plainPictures: Set<string>;
}
interface ClipboardPicturePasteInfo {
  carried: ClipboardPicturePlacement[];
  assets: Map<string, string>;
  said(specs: CanvasAnnotation[], landed: ClipboardNotePlacement[], failed: number): string;
}
interface ClipboardAnnotationPasteResult {
  land: ClipboardNotePlacement[] | null;
  say: string;
  error?: boolean;
  pictures?: ClipboardPicturePasteInfo;
}

const ClipboardPastePlanningResolvedValue = 128 * 1024;
const ClipboardPastePlanningLimit = 1e4;
const ClipboardPastePlanningConstant = 3;
const ClipboardPastePlanningKind = (
  specs: (CanvasAnnotation | { kind: string })[],
): boolean => {
  let textLength: number = 0,
    richTextCost: number = 0;
  for (let spec of specs)
    if (
      ((textLength +=
        ClipboardAnnotationsGetLength(spec) *
        (spec.kind === "title1" ? ClipboardPastePlanningConstant : 1)),
      "text" in spec &&
        (richTextCost += noteRichTextCost(spec.text)),
      textLength > ClipboardPastePlanningResolvedValue ||
        richTextCost > ClipboardPastePlanningLimit)
    )
      return true;
  return false;
};
const ClipboardPastePlanningHandler = (payload: unknown): boolean =>
  // 上面的参数是未知剪贴板载荷，按 stayed 字段读取；非对象时取不到字段。
  ClipboardStateHandler((payload as { stayed?: unknown } | null)?.stayed) > 0;
const ClipboardPastePlanningIsArray = (payload: unknown): boolean =>
  typeof payload == "object" &&
  payload !== null &&
  // 上面的 typeof 与非 null 判断已保证这里有 annotations 字段可读。
  Array.isArray((payload as { annotations?: unknown }).annotations) &&
  (payload as { annotations: unknown[] }).annotations.length > 0;
// 返回值是被序列化元数据的体积判断结果；external-paste 的 fitsLimit 回调按布尔读取。
const ClipboardPastePlanningAnnotations: (
  metadata: Parameters<typeof serializeCanvasMetadata>[0],
  extraAnnotations: CanvasAnnotation[],
  reservedBytes?: number,
) => boolean = (
  metadata: Parameters<typeof serializeCanvasMetadata>[0],
  extraAnnotations: CanvasAnnotation[],
  reservedBytes: number = 0,
): boolean => {
  let serialized = serializeCanvasMetadata({
    ...metadata,
    annotations: [...(metadata.annotations ?? []), ...extraAnnotations],
  });
  return (
    ClipboardArtboardsEncode(serialized) &&
    ClipboardArtboardsTextEncoder.encode(serialized).length + reservedBytes <=
      fileSizeLimit
  );
};
function buildAnnotationPaste(
  items: ClipboardNotePlacement[],
  pictureMode: boolean,
  pictures: ClipboardNotePlacement[] = [],
): ClipboardAnnotationPastePlan {
  let normalizedPictures = pictures.map(
      (picture) =>
        normalizeClipboardPictureCss(picture, pictureMode),
    ),
    carriedPictures = normalizedPictures.map(
      (normalized) => normalized.picture,
    ),
    plainPictureIds: Set<string> = new Set(
      normalizedPictures
        .filter((normalized): boolean => normalized.plain)
        .map((normalized) => normalized.picture.spec.id),
    );
  if (pictureMode)
    return {
      land: [...items],
      plain: 0,
      notesOut: 0,
      pictures: carriedPictures,
      plainPictures: plainPictureIds,
    };
  let noteItems = items.filter(
      (item): boolean =>
        isNoteOrTitleAnnotation(item.spec),
    ),
    exceedsNoteLimit = ClipboardPastePlanningKind(
      noteItems.map((item): CanvasAnnotation => item.spec),
    ),
    plainCount = 0;
  return {
    land: items
      .filter(
        (item): boolean =>
          !(
            exceedsNoteLimit && isNoteOrTitleAnnotation(item.spec)
          ),
      )
      .map((item): ClipboardNotePlacement => {
        if (!("css" in item.spec) || item.spec.css === undefined)
          return item;
        plainCount++;
        let { css: droppedCss, ...specWithoutCss } = item.spec;
        return {
          ...item,
          spec: specWithoutCss,
        };
      }),
    plain: plainCount,
    notesOut: exceedsNoteLimit ? noteItems.length : 0,
    pictures: carriedPictures,
    plainPictures: plainPictureIds,
  };
}
function parseAnnotationPaste(
  clipboardPayload: unknown,
  fitsLimit: (specs: CanvasAnnotation[]) => unknown = () => true,
): ClipboardAnnotationPasteResult {
  let parsed = parseAnnotationClipboard(clipboardPayload);
  if (parsed === null)
    return {
      land: null,
      say: ClipboardPastePlanningHandler(clipboardPayload)
        ? ClipboardFileTransferRegistry.tooMuchStayed
        : ClipboardFileTransferRegistry.unreadable,
    };
  let pictureEntries = clipboardPictureEntries(parsed.entries),
    entrySpecs: CanvasAnnotation[] = pictureEntries.entries.map(
      (entry): CanvasAnnotation => entry.spec,
    ),
    normalizedPictures = parsed.pictures
      .slice(0, ClipboardAnnotationsLimit)
      .map(
        (picture) =>
          normalizeClipboardPictureCss(picture, false),
      ),
    carriedPictures: ClipboardPicturePlacement[] = normalizedPictures.map(
      (normalized): ClipboardPicturePlacement => normalized.picture,
    ),
    unreadNote =
      parsed.unread > 0
        ? ClipboardFileTransferRegistry.alsoUnread(parsed.unread)
        : "";
  if (
    entrySpecs.length === 0 &&
    carriedPictures.length === 0 &&
    parsed.unreadPictures === 0
  )
    return {
      land: null,
      say:
        (pictureEntries.shapes > 0
          ? ClipboardFileTransferRegistry.onlyShapes +
            ClipboardFileTransferRegistry.alsoLeftOut(
              parsed.leftOut,
              parsed.videos,
            )
          : ClipboardFileTransferRegistry.onlyLeftOut(
              parsed.leftOut,
              parsed.videos,
            )) + unreadNote,
    };
  if (ClipboardPastePlanningKind(entrySpecs))
    return {
      land: null,
      say: ClipboardFileTransferRegistry.tooMuchUnasked,
    };
  if (!fitsLimit(entrySpecs))
    return {
      land: null,
      say: ClipboardFileTransferRegistry.wontFit,
      error: true,
    };
  let plainPictureIds: Set<string> = new Set(
      normalizedPictures
        .filter((normalized): boolean => normalized.plain)
        .map((normalized) => normalized.picture.spec.id),
    ),
    buildSay = (
      specs: CanvasAnnotation[],
      landedEntries: ClipboardNotePlacement[],
      failedCount: number,
    ): string =>
      ClipboardFileTransferRegistry.pasted(
        specs,
        parsed.leftOut,
        parsed.unread,
        pictureEntries.shapes,
        {
          videos: parsed.videos,
          failed: failedCount + parsed.unreadPictures,
          overCap: parsed.pictures.length - carriedPictures.length,
          plain: landedEntries.filter(
            (entry): boolean => plainPictureIds.has(entry.spec.id),
          ).length,
        },
      );
  return carriedPictures.length === 0 && entrySpecs.length === 0
    ? {
        land: null,
        say: buildSay([], [], 0),
      }
    : carriedPictures.length === 0
      ? {
          land: pictureEntries.entries,
          say: buildSay(entrySpecs, [], 0),
        }
      : {
          land: pictureEntries.entries,
          say: "",
          pictures: {
            carried: carriedPictures,
            assets: parseClipboardAssets(clipboardPayload, carriedPictures),
            said: buildSay,
          },
        };
}
// 保持每个条目的原有形状，只补上整体平移量。
function normalizeAnnotationPasteOrigin<Item extends { dx: number; dy: number }>(
  items: Item[],
): { group: Item[]; shift: { x: number; y: number } } {
  let origin =
    items.length === 0
      ? {
          x: 0,
          y: 0,
        }
      : {
          x:
            0 -
            Math.min(...items.map((item): number => item.dx)),
          y:
            0 -
            Math.min(...items.map((item): number => item.dy)),
        };
  return {
    group: items.map(
      (item) => ({
        ...item,
        dx: item.dx + origin.x,
        dy: item.dy + origin.y,
      }),
    ),
    shift: origin,
  };
}
export {
  buildAnnotationPaste,
  ClipboardPastePlanningAnnotations,
  ClipboardPastePlanningConstant,
  ClipboardPastePlanningHandler,
  ClipboardPastePlanningIsArray,
  ClipboardPastePlanningKind,
  ClipboardPastePlanningLimit,
  ClipboardPastePlanningResolvedValue,
  normalizeAnnotationPasteOrigin,
  parseAnnotationPaste,
};
