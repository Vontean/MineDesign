/** PDF 页面捕获：在预览里截图并读取文字层、图片块与链接。 */
import { buildCaptureScript } from "../../editor/capture/capture-script";
import {
  artboardChangedWhilePaginatedMessage,
  lockCaptureViewport,
  type CaptureClient,
} from "../../editor/capture/capture-viewport";
import {
  collectCaptureWarnings,
  countMatchingExportWarnings,
  EMBED_FAILURE_WARNING_PHRASES,
  FONT_FALLBACK_WARNING_PHRASES,
} from "../../editor/capture/capture-warnings";
import { settleAnimationsOnly, settleWithImages } from "../../editor/capture/delivery";
import { isLanguageTag } from "./language";
import { normalizePdfLink } from "./link-annotations";
import { maxListItemIndex as pdfTextOperatorsLimit } from "./text-operators";
import { normalizeExportWarnings, type ExportWarningCounts } from "../../editor/capture/warnings";

/** 默认截图倍率。 */
export const PdfCaptureLimit = 3;
/** JPEG 质量。 */
export const PdfCaptureConstant = 0.9;
/** 截图目标栅格宽度（像素）。 */
const targetRasterWidth = 2550;
/** 根据画板宽度选择截图倍率：目标宽度够用时降到 1，其次 2，最高 3。 */
export function getPdfRasterScale(scale: number): number {
  let value = Math.ceil(targetRasterWidth / scale);
  return value >= PdfCaptureLimit ? PdfCaptureLimit : value >= 2 ? 2 : 1;
}
/** 流式分页的页边距占页高的比例。 */
const flowPageMarginRatio = 0.05;
/** 每批截取的页数。 */
const flowCaptureBatchPages = 6;
/** 流式导出最多页数。 */
export const maxFlowPages = 100;
/** 单页最多文字段。 */
const maxTextRuns = 2e4;
/** 单页最多捕获项（链接、字体索引等）。 */
const maxCapturedItemsPerPage = 4e3;
/** 单张页面图片 data URL 的最大字符数。 */
const maxPageImageUriChars = 64e6;
/** 一次捕获所有页面图片 data URL 的总字符上限。 */
const maxTotalImageUriChars = 52e7;
/** 单段文字的最大字符数。 */
const maxTextRunChars = 4e3;
/** 单页文字层总字符上限。 */
const maxCapturedTextChars = 15e4;
/** 允许的块角色。 */
const PdfCapturePH1H2Set: ReadonlySet<string> = new Set([
  "P",
  "H1",
  "H2",
  "H3",
  "H4",
  "H5",
  "H6",
  "L",
  "Artifact",
]);
/** 捕获结果里的元素是否是块角色字符串。 */
function PdfCaptureHas(captureValue: unknown): captureValue is string {
  return typeof captureValue == "string" && PdfCapturePH1H2Set.has(captureValue);
}
/** 图片替代文字的最大字符数。 */
const maxFigureAltChars = 1e3;

/** 捕获到的一段文字。 */
export interface CapturedTextRun {
  t: string;
  x: number;
  y: number;
  s: number;
  w: number;
  b?: number;
  i?: number;
  sp?: boolean;
  a?: number;
}

/** 捕获到的图片块。 */
export interface CapturedFigure {
  r: "Figure";
  a?: string;
  l?: number;
  x: number;
  y: number;
  w: number;
  h: number;
}

/** 捕获到的链接。 */
export interface CapturedLink {
  u: string;
  x: number;
  y: number;
  w: number;
  h: number;
  a?: number;
}

/** 重排后的块：普通块只有角色，图片块带位置与替代文字/链接。 */
export interface CapturedBlock {
  role: string;
  alt?: string;
  link?: number;
  x?: number;
  y?: number;
  w?: number;
  h?: number;
}

/** 捕获到的一页：图片 data URL、文字层、块与链接。 */
export interface PdfCapturedPage {
  uri: string;
  textRuns: CapturedTextRun[];
  blocks: CapturedBlock[];
  links: CapturedLink[];
}

/** 捕获失败（画板没有可截取的内容）。 */
export interface PdfCaptureFailure {
  ok: false;
  softError: "no-selection" | "zero-size";
}

/** 捕获成功的一页或多页。 */
export interface PdfCaptureSuccess {
  ok: true;
  pages: PdfCapturedPage[];
  lang?: string;
  cw: number;
  ch: number;
  cssW: number;
  cssH: number;
  embedWarningCount: number;
  fontWarningCount?: number;
  scaledDown?: boolean;
  textPartial: boolean;
  linksPartial: boolean;
  overflowed: boolean;
  boxed: boolean;
  atFrame?: boolean;
  hiddenContent?: ExportWarningCounts;
  settleMs?: number;
}

export type PdfCaptureResult = PdfCaptureFailure | PdfCaptureSuccess;

/** 捕获一页时的选项：是否流式分页、页高、倍率与是否先探测滚动。 */
export interface PdfCaptureContext {
  flow: boolean;
  pageH?: number;
  maxScale?: number;
  ifScrolls?: boolean;
}

/** 预览脚本返回的原始结果。 */
interface RawCaptureResponse {
  e?: string;
  u?: string;
  pg?: string[];
  pt?: number[];
  pc?: number[];
  lh?: number;
  w?: string[];
  hc?: unknown;
  t?: unknown;
  tb?: unknown;
  l?: unknown;
  lg?: unknown;
  cw?: number;
  ch?: number;
  po?: number;
  pm?: number;
  tt?: unknown;
}

/** 校验并截断捕获到的文字段；超过上限时 `capped` 为真。 */
export function parseCapturedTextRuns(
  items: unknown,
  maxTextWidth: number,
  maxTextHeight: number,
): { runs: CapturedTextRun[]; capped: boolean } {
  if (!Array.isArray(items))
    return {
      runs: [],
      capped: false,
    };
  let textRuns: CapturedTextRun[] = [],
    index = 0,
    value = Math.min(items.length, 4 * maxTextRuns);
  for (let runIndex = 0; runIndex < value; runIndex++) {
    let runInput = items[runIndex];
    if (typeof runInput != "object" || runInput === null) continue;
    let {
      t: text,
      x: x,
      y: y,
      s: fontSize,
      w: width,
      b: baseline,
      i: fontIndex,
      sp: smallCaps,
      a: colorIndex,
    } = runInput as {
      t?: unknown;
      x?: unknown;
      y?: unknown;
      s?: unknown;
      w?: unknown;
      b?: unknown;
      i?: unknown;
      sp?: unknown;
      a?: unknown;
    };
    if (
      typeof text != "string" ||
      typeof x != "number" ||
      typeof y != "number" ||
      typeof fontSize != "number" ||
      typeof width != "number" ||
      !Number.isFinite(x) ||
      !Number.isFinite(y) ||
      !Number.isFinite(fontSize) ||
      !Number.isFinite(width) ||
      fontSize <= 0 ||
      fontSize > maxTextHeight ||
      width < 0 ||
      width > 3 * maxTextWidth ||
      x > maxTextWidth ||
      x + width < 0 ||
      y < 0 ||
      y > maxTextHeight
    )
      continue;
    let textStart =
        text.charCodeAt(maxTextRunChars) >= 56320 &&
        text.charCodeAt(maxTextRunChars) <= 57343
          ? maxTextRunChars - 1
          : maxTextRunChars,
      textChunk = text.slice(0, textStart);
    if (
      textRuns.length >= maxTextRuns ||
      index + textChunk.length > maxCapturedTextChars
    )
      return {
        runs: textRuns,
        capped: true,
      };
    index += textChunk.length;
    let state: CapturedTextRun = {
      t: textChunk,
      x: x,
      y: y,
      s: fontSize,
      w: width,
    };
    typeof baseline == "number" &&
      Number.isInteger(baseline) &&
      baseline >= 0 &&
      baseline < maxTextRuns &&
      ((state.b = baseline),
      typeof fontIndex == "number" &&
        Number.isInteger(fontIndex) &&
        fontIndex >= 0 &&
        fontIndex < pdfTextOperatorsLimit &&
        (state.i = fontIndex),
      typeof smallCaps == "boolean" && (state.sp = smallCaps));
    typeof colorIndex == "number" &&
      Number.isInteger(colorIndex) &&
      colorIndex >= 0 &&
      colorIndex < maxCapturedItemsPerPage &&
      (state.a = colorIndex);
    textRuns.push(state);
  }
  return {
    runs: textRuns,
    capped: false,
  };
}

/** 校验并裁到页面内的图片块；不是有效图片块时返回 undefined。 */
export function parseCapturedFigure(
  figureInput: unknown,
  maxFigureWidth: number,
  maxFigureHeight: number,
): CapturedFigure | undefined {
  if (typeof figureInput != "object" || figureInput === null) return;
  let {
    r: value,
    a: figureAltText,
    l: figureLabelIndex,
    x: figureX,
    y: figureY,
    w: figureWidth,
    h: figureHeight,
  } = figureInput as {
    r?: unknown;
    a?: unknown;
    l?: unknown;
    x?: unknown;
    y?: unknown;
    w?: unknown;
    h?: unknown;
  };
  if (
    value !== "Figure" ||
    typeof figureX != "number" ||
    typeof figureY != "number" ||
    typeof figureWidth != "number" ||
    typeof figureHeight != "number" ||
    ![figureX, figureY, figureWidth, figureHeight].every(Number.isFinite) ||
    !(figureWidth > 0) ||
    !(figureHeight > 0)
  )
    return;
  let clippedX = Math.max(0, figureX),
    clippedY = Math.max(0, figureY),
    clippedRight = Math.min(maxFigureWidth, figureX + figureWidth),
    clippedBottom = Math.min(maxFigureHeight, figureY + figureHeight);
  if (!(clippedRight - clippedX > 0) || !(clippedBottom - clippedY > 0)) return;
  let state: Omit<CapturedFigure, "r" | "a"> = {
    ...(typeof figureLabelIndex == "number" &&
    Number.isInteger(figureLabelIndex) &&
    figureLabelIndex >= 0 &&
    figureLabelIndex < maxCapturedItemsPerPage
      ? {
          l: figureLabelIndex,
        }
      : {}),
    x: clippedX,
    y: clippedY,
    w: clippedRight - clippedX,
    h: clippedBottom - clippedY,
  };
  if (typeof figureAltText != "string")
    return {
      r: "Figure",
      ...state,
    };
  let altTextStart =
    figureAltText.charCodeAt(maxFigureAltChars - 1) >= 55296 &&
    figureAltText.charCodeAt(maxFigureAltChars - 1) <= 56319
      ? maxFigureAltChars - 1
      : maxFigureAltChars;
  return {
    r: "Figure",
    a: figureAltText.slice(0, altTextStart),
    ...state,
  };
}

/** 校验捕获到的块列表：块角色字符串原样保留，图片块裁到页面内。 */
export function parseCapturedBlocks(
  items: unknown,
  maxBlockWidth: number,
  maxBlockHeight: number,
): (string | CapturedFigure | undefined)[] {
  if (!Array.isArray(items)) return [];
  let blocks: (string | CapturedFigure | undefined)[] = [],
    value = Math.min(items.length, maxTextRuns);
  for (let index = 0; index < value; index++) {
    let blockInput = items[index];
    blocks.push(
      PdfCaptureHas(blockInput)
        ? blockInput
        : parseCapturedFigure(blockInput, maxBlockWidth, maxBlockHeight),
    );
  }
  return blocks;
}

/** 一行文字的纵向范围，用于把行内块重排到分页后的坐标。 */
export interface CapturedLineBounds {
  y0: number;
  y1: number;
  off: number;
  base?: number;
}

/**
 * 把捕获的文字段按块角色重建结构：块角色字符串生成结构块，图片块按行范围裁切；
 * 文字段里的基线索引重排为新的块序号。
 */
export function remapCapturedTextBlocks(
  capturedBlocks: CapturedTextRun[],
  fontRoles: (string | CapturedFigure | undefined)[],
  lineBounds?: CapturedLineBounds,
): {
  textRuns: CapturedTextRun[];
  blocks: CapturedBlock[];
} {
  let values = new Set<number>();
  for (let value of capturedBlocks) {
    let blockText =
      value.b === undefined ? undefined : fontRoles[value.b];
    typeof blockText == "string" &&
      !(blockText === "L" && value.i === undefined) &&
      values.add(value.b!);
  }
  let items: CapturedBlock[] = [],
    entries = new Map<number, number>();
  fontRoles.forEach((roleName, roleIndex) => {
    if (
      !(
        items.length >= pdfTextOperatorsLimit ||
        roleName === undefined
      )
    ) {
      if (typeof roleName == "string") {
        if (!values.has(roleIndex)) return;
        entries.set(roleIndex, items.length);
        items.push({
          role: roleName,
        });
      } else if (
        lineBounds === undefined ||
        (roleName.y >= lineBounds.y0 && roleName.y < lineBounds.y1)
      ) {
        let value =
            lineBounds === undefined
              ? roleName.y
              : Math.max(roleName.y, lineBounds.base ?? lineBounds.y0),
          blockY =
            lineBounds === undefined
              ? value
              : value - (lineBounds.base ?? lineBounds.y0) + lineBounds.off,
          blockHeight =
            lineBounds === undefined
              ? roleName.h
              : Math.min(roleName.y + roleName.h, lineBounds.y1) - value;
        if (!(blockHeight > 0)) return;
        let state: CapturedBlock = {
          role: "Figure",
          ...(roleName.a !== undefined
            ? {
                alt: roleName.a,
              }
            : {}),
          ...(roleName.l !== undefined
            ? {
                link: roleName.l,
              }
            : {}),
          x: roleName.x,
          y: blockY,
          w: roleName.w,
          h: blockHeight,
        };
        items.push(state);
      }
    }
  });
  return {
    textRuns: capturedBlocks.map((runInput): CapturedTextRun => {
      let { b: value, i: fontIndex, sp: smallCaps, ...runProperties } = runInput,
        baseline: number | undefined =
          value === undefined ? undefined : entries.get(value),
        isLargeCaps = value !== undefined && fontRoles[value] === "L";
      if (baseline === undefined || (isLargeCaps && fontIndex === undefined))
        return runProperties;
      let normalizedRun: CapturedTextRun = isLargeCaps
        ? {
            ...runProperties,
            b: baseline,
            i: fontIndex,
          }
        : {
            ...runProperties,
            b: baseline,
          };
      smallCaps !== undefined && (normalizedRun.sp = smallCaps);
      return normalizedRun;
    }),
    blocks: items,
  };
}

/** 只保留合法的语言标签。 */
export function normalizeCaptureLanguage(languageInput: unknown): string | undefined {
  return isLanguageTag(languageInput) ? languageInput : undefined;
}

/** 校验并裁到页面内的链接；最多保留单页上限。 */
export function parseCapturedLinks(
  items: unknown,
  maxLinkWidth: number,
  maxLinkHeight: number,
): CapturedLink[] {
  if (!Array.isArray(items)) return [];
  let links: CapturedLink[] = [],
    value = Math.min(items.length, 4 * maxCapturedItemsPerPage);
  for (
    let index = 0;
    index < value && links.length < maxCapturedItemsPerPage;
    index++
  ) {
    let linkInput = items[index];
    if (typeof linkInput != "object" || linkInput === null) continue;
    let {
        u: linkUrl,
        x: linkX,
        y: linkY,
        w: linkWidth,
        h: linkHeight,
        a: linkIndex,
      } = linkInput as {
        u?: unknown;
        x?: unknown;
        y?: unknown;
        w?: unknown;
        h?: unknown;
        a?: unknown;
      },
      normalizedLink = normalizePdfLink(linkUrl);
    if (
      normalizedLink === undefined ||
      typeof linkX != "number" ||
      typeof linkY != "number" ||
      typeof linkWidth != "number" ||
      typeof linkHeight != "number"
    )
      continue;
    let clippedX = Math.max(0, linkX),
      clippedY = Math.max(0, linkY),
      clippedRight = Math.min(maxLinkWidth, linkX + linkWidth),
      clippedBottom = Math.min(maxLinkHeight, linkY + linkHeight);
    if (!(clippedRight - clippedX >= 1 && clippedBottom - clippedY >= 1)) continue;
    let state: CapturedLink = {
      u: normalizedLink,
      x: clippedX,
      y: clippedY,
      w: clippedRight - clippedX,
      h: clippedBottom - clippedY,
    };
    typeof linkIndex == "number" &&
      Number.isInteger(linkIndex) &&
      linkIndex >= 0 &&
      linkIndex < maxCapturedItemsPerPage &&
      (state.a = linkIndex);
    links.push(state);
  }
  return links;
}

/** 把链接裁到当前页的纵向范围，并换算到页内坐标。 */
export function clipCapturedLinks(
  capturedLinks: CapturedLink[],
  clipTop: number,
  clipBottom: number,
  offsetTop: number,
): CapturedLink[] {
  return capturedLinks.flatMap((link): CapturedLink[] => {
    let linkTop = Math.max(link.y, clipTop),
      linkBottom = Math.min(link.y + link.h, clipBottom);
    return linkBottom - linkTop >= 1
      ? [
          {
            ...link,
            y: linkTop - clipTop + offsetTop,
            h: linkBottom - linkTop,
          },
        ]
      : [];
  });
}

/**
 * 捕获一块画板为 PDF 页面。流式分页时逐批截图并按页切分文字层、图片块与链接；
 * 预览返回错误、页面过大、分页过程中画板变化等情况下抛错，画板隐藏或为空时返回 `ok: false`。
 */
export async function captureArtboardPdfPages(
  browserPage: CaptureClient,
  artboard: { w: number; h: number },
  captureContext: PdfCaptureContext = {
    flow: false,
  },
  waitForSettle = false,
): Promise<PdfCaptureResult> {
  let settleConfiguration = waitForSettle
      ? captureContext?.flow
        ? settleAnimationsOnly
        : settleWithImages
      : null,
    viewportLock = await lockCaptureViewport(
      browserPage,
      artboard,
      settleConfiguration,
    ),
    release = viewportLock.release,
    settleMs = viewportLock.settleMs;
  try {
    let flag = false;
    captureContext?.flow &&
      captureContext.ifScrolls &&
      (await browserPage
        .executeJavaScript(
          "Math.max(document.documentElement.scrollHeight,document.body?document.body.scrollHeight:0)>" +
            String(Number(artboard.h) + 4),
          2e3,
        )
        .catch((): null => null)) !== true &&
      ((captureContext = {
        flow: false,
      }),
      (flag = true));
    let pageCountLimit = captureContext?.flow ? maxFlowPages : 1,
      captureSize: { w: number; h: number } =
        captureContext?.flow && captureContext.pageH
          ? {
              w: artboard.w,
              h: captureContext.pageH,
            }
          : artboard,
      pageMargin = captureContext?.flow
        ? Math.round(captureSize.h * flowPageMarginRatio)
        : 0,
      callback = async (
        captureInput?: number,
        pageOffset?: number,
        pageTops?: number[],
      ): Promise<RawCaptureResponse | null> => {
        let captureScript = buildCaptureScript(
            "image/jpeg",
            PdfCaptureConstant,
            0,
            captureInput,
            false,
            false,
            0,
            "",
            false,
            true,
            false,
            "",
            "body",
            "",
            false,
            true,
            captureSize,
            captureContext && {
              h: captureSize.h,
              max: pageCountLimit,
              margin: pageMargin,
              from: pageOffset,
              count: flowCaptureBatchPages,
              tops: pageTops,
            },
          ),
          captureResult: unknown;
        try {
          let timeoutMs =
            15e3 + (captureContext?.flow ? 4e3 * flowCaptureBatchPages : 0);
          captureResult = await browserPage.executeJavaScript(captureScript, timeoutMs);
        } catch (captureError) {
          throw (
            console.error("[pdf-export] capture failed:", captureError),
            new Error("its page hit an error while it was being drawn")
          );
        }
        return typeof captureResult == "object" && captureResult !== null
          ? (captureResult as RawCaptureResponse)
          : null;
      },
      isJpegDataUri = (items: unknown): items is string =>
        typeof items == "string" &&
        items.length <= maxPageImageUriChars &&
        items.startsWith("data:image/jpeg;base64,"),
      validatePageTops = (items: unknown): number[] | null => {
        if (
          !Array.isArray(items) ||
          items.length < 1 ||
          items.length > pageCountLimit ||
          items[0] !== 0
        )
          return null;
        for (let count = 1; count < items.length; count++) {
          let pageTop = items[count];
          if (
            typeof pageTop != "number" ||
            !Number.isFinite(pageTop) ||
            !(pageTop > items[count - 1])
          )
            return null;
        }
        return items;
      },
      capturePages = async (
        captureScale?: number,
      ): Promise<{ res: RawCaptureResponse | null; uris: string[] }> => {
        let firstCapture = await callback(captureScale, 0);
        if (!captureContext || !firstCapture || "e" in firstCapture)
          return {
            res: firstCapture,
            uris: firstCapture && "u" in firstCapture ? [firstCapture.u!] : [],
          };
        let pageTops = validatePageTops(firstCapture.pt),
          pageCounts = validatePageTops(firstCapture.pc);
        if (
          pageTops === null ||
          pageCounts === null ||
          pageCounts.length !== pageTops.length ||
          !Array.isArray(firstCapture.pg)
        )
          throw new Error(
            "its preview returned no usable pages; reload it and try again",
          );
        let pageUris = firstCapture.pg.slice(0, pageTops.length),
          count = 1,
          withinPayloadLimit = (): boolean =>
            pageUris.reduce(
              (part: number, items: string): number =>
                part + (typeof items == "string" ? items.length : 0),
              0,
            ) <= maxTotalImageUriChars;
        if (!withinPayloadLimit())
          throw new Error("the pages are too large to export");
        for (
          ;
          pageUris.length < pageTops.length && pageUris.every(isJpegDataUri);

        ) {
          if (++count > Math.ceil(pageCountLimit / flowCaptureBatchPages) + 1)
            throw new Error(artboardChangedWhilePaginatedMessage);
          let nextCapture = await callback(
              captureScale,
              pageUris.length,
              pageCounts,
            ),
            nextPageUris =
              nextCapture && !("e" in nextCapture) && Array.isArray(nextCapture.pg)
                ? nextCapture.pg.slice(0, pageTops.length - pageUris.length)
                : [];
          if (
            nextPageUris.length === 0 ||
            !nextCapture ||
            "e" in nextCapture ||
            typeof nextCapture.lh != "number" ||
            typeof firstCapture.lh != "number" ||
            !(Math.abs(nextCapture.lh - firstCapture.lh) <= 4)
          )
            throw new Error(artboardChangedWhilePaginatedMessage);
          if (!nextPageUris.every(isJpegDataUri))
            throw new Error(
              "a page image came back empty; it may be too large to export",
            );
          pageUris.push(...nextPageUris);
          if (!withinPayloadLimit())
            throw new Error("the pages are too large to export");
        }
        return {
          res: firstCapture,
          uris: pageUris,
        };
      };
    captureContext?.flow &&
      (await browserPage
        .executeJavaScript(
          "window.__omCaptureCache={};window.__omCaptureFontCss=null;null",
          5e3,
        )
        .catch((): void => {}));
    let retryUsed = false,
      captureWithRetry = (retryScale?: number): Promise<{ res: RawCaptureResponse | null; uris: string[] }> =>
        capturePages(retryScale).catch(
          async (retryError): Promise<{ res: RawCaptureResponse | null; uris: string[] }> => {
            if (
              settleConfiguration === null ||
              retryUsed ||
              !(retryError instanceof Error) ||
              retryError.message !== artboardChangedWhilePaginatedMessage
            )
              throw retryError;
            retryUsed = true;
            let retryStartedAt = Date.now();
            await browserPage.awaitSettled(settleConfiguration);
            settleMs += Date.now() - retryStartedAt;
            await browserPage
              .executeJavaScript("window.__omCaptureFontCss=null;null", 5e3)
              .catch((): void => {});
            return capturePages(retryScale);
          },
        ),
      scale = captureContext?.maxScale ?? PdfCaptureLimit,
      scaledDown = false,
      { res: captureResponse, uris: responsePageUris } = await captureWithRetry(scale),
      captureWarnings = collectCaptureWarnings(
        [],
        captureResponse,
        FONT_FALLBACK_WARNING_PHRASES,
      );
    for (let fallbackScale of [2, 1].filter(
      (candidateScale: number): boolean => candidateScale < scale,
    )) {
      if (
        !captureResponse ||
        "e" in captureResponse ||
        (responsePageUris.length > 0 && responsePageUris.every(isJpegDataUri))
      )
        break;
      scale = fallbackScale;
      scaledDown = true;
      ({ res: captureResponse, uris: responsePageUris } = await captureWithRetry(fallbackScale));
      captureWarnings = collectCaptureWarnings(
        captureWarnings,
        captureResponse,
        FONT_FALLBACK_WARNING_PHRASES,
      );
    }
    if (!captureResponse)
      throw new Error(
        "its preview returned no image; reload it and try again",
      );
    if ("e" in captureResponse) {
      if (captureResponse.e !== "no-selection" && captureResponse.e !== "zero-size")
        throw new Error(
          "its preview returned no image; reload it and try again",
        );
      return {
        ok: false,
        softError: captureResponse.e,
      };
    }
    let embedWarningCount = countMatchingExportWarnings(
        captureResponse.w,
        EMBED_FAILURE_WARNING_PHRASES,
      ),
      hiddenContent = normalizeExportWarnings(captureResponse.hc),
      length = captureWarnings.length,
      state: { fontWarningCount?: number; scaledDown?: boolean } = {
        ...(length
          ? {
              fontWarningCount: length,
            }
          : {}),
        ...(scaledDown
          ? {
              scaledDown: true,
            }
          : {}),
      },
      validPageUris = responsePageUris.filter(isJpegDataUri);
    if (validPageUris.length === 0 || validPageUris.length !== responsePageUris.length)
      throw new Error(
        "a page image came back empty; it may be too large to export",
      );
    let canvasWidth =
        typeof captureResponse.cw == "number" && Number.isInteger(captureResponse.cw)
          ? captureResponse.cw
          : 0,
      canvasHeight =
        typeof captureResponse.ch == "number" && Number.isInteger(captureResponse.ch)
          ? captureResponse.ch
          : 0;
    if (canvasWidth <= 0 || canvasHeight <= 0 || canvasWidth > 1e6 || canvasHeight > 1e6)
      throw new Error("its preview returned an image with no usable size");
    let linksPartial =
        Array.isArray(captureResponse.w) &&
        captureResponse.w.some(
          (warning: string): boolean =>
            warning === "links could not be measured" ||
            warning === "some links were left out",
        ),
      textPartial =
        captureResponse.tt === true ||
        (Array.isArray(captureResponse.w) &&
          captureResponse.w.some(
            (warning: string): boolean =>
              warning === "text layer could not be measured",
          )),
      language = normalizeCaptureLanguage(captureResponse.lg);
    if (!captureContext) {
      let lineHeight =
          typeof captureResponse.lh == "number" && captureResponse.lh < 1e7 ? captureResponse.lh : 0,
        singlePageText = parseCapturedTextRuns(captureResponse.t, canvasWidth, canvasHeight);
      return {
        ok: true,
        pages: [
          {
            uri: validPageUris[0]!,
            ...remapCapturedTextBlocks(
              singlePageText.runs,
              parseCapturedBlocks(captureResponse.tb, canvasWidth, canvasHeight),
            ),
            links: parseCapturedLinks(captureResponse.l, canvasWidth, canvasHeight),
          },
        ],
        ...(language !== undefined
          ? {
              lang: language,
            }
          : {}),
        cw: canvasWidth,
        ch: canvasHeight,
        cssW: captureSize.w,
        cssH: Math.max(captureSize.h, lineHeight > 0 ? lineHeight : canvasHeight / scale),
        embedWarningCount: embedWarningCount,
        ...state,
        textPartial: singlePageText.capped || textPartial,
        linksPartial: linksPartial,
        overflowed: false,
        boxed: false,
        ...(Object.keys(hiddenContent).length > 0
          ? {
              hiddenContent: hiddenContent,
            }
          : {}),
        ...(waitForSettle
          ? {
              settleMs: settleMs,
            }
          : {}),
      };
    }
    let allPageTops = validatePageTops(captureResponse.pt)!;
    if (!(allPageTops[allPageTops.length - 1]! < pageCountLimit * canvasHeight))
      throw new Error(
        "its preview returned no usable pages; reload it and try again",
      );
    let basePageOffset =
        typeof captureResponse.po == "number" && captureResponse.po >= 0 && captureResponse.po < canvasHeight
          ? captureResponse.po
          : 0,
      allTextRuns = parseCapturedTextRuns(
        captureResponse.t,
        canvasWidth,
        allPageTops[allPageTops.length - 1]! + canvasHeight,
      ),
      allBlocks = parseCapturedBlocks(
        captureResponse.tb,
        canvasWidth,
        allPageTops[allPageTops.length - 1]! + canvasHeight,
      ),
      allLinks = parseCapturedLinks(
        captureResponse.l,
        canvasWidth,
        allPageTops[allPageTops.length - 1]! + canvasHeight,
      );
    return {
      ok: true,
      pages: validPageUris.map((pageUri, pageIndex): PdfCapturedPage => {
        let pageOffset = pageIndex > 0 ? basePageOffset : 0;
        return {
          uri: pageUri,
          links: clipCapturedLinks(
            allLinks,
            allPageTops[pageIndex]!,
            Math.min(
              pageIndex + 1 < allPageTops.length ? allPageTops[pageIndex + 1]! : 1 / 0,
              allPageTops[pageIndex]! + canvasHeight - pageOffset,
            ),
            pageOffset,
          ),
          ...remapCapturedTextBlocks(
            allTextRuns.runs
              .filter(
                (textRun: CapturedTextRun): boolean =>
                  textRun.y >= allPageTops[pageIndex]! &&
                  (pageIndex + 1 === allPageTops.length ||
                    textRun.y < allPageTops[pageIndex + 1]!) &&
                  textRun.y - allPageTops[pageIndex]! + pageOffset <= canvasHeight,
              )
              .map(
                (textRun: CapturedTextRun): CapturedTextRun => ({
                  ...textRun,
                  y: textRun.y - allPageTops[pageIndex]! + pageOffset,
                }),
              ),
            allBlocks,
            {
              y0: pageIndex > 0 ? allPageTops[pageIndex]! : -1 / 0,
              y1: Math.min(
                pageIndex + 1 < allPageTops.length ? allPageTops[pageIndex + 1]! : 1 / 0,
                allPageTops[pageIndex]! + canvasHeight - pageOffset,
              ),
              off: pageOffset,
              base: allPageTops[pageIndex]!,
            },
          ),
        };
      }),
      ...(language !== undefined
        ? {
            lang: language,
          }
        : {}),
      cw: canvasWidth,
      ch: canvasHeight,
      cssW: captureSize.w,
      cssH: captureSize.h,
      embedWarningCount: embedWarningCount,
      ...state,
      textPartial: allTextRuns.capped || textPartial,
      linksPartial: linksPartial,
      overflowed: captureResponse.pm === 1,
      boxed: captureResponse.pm === 2,
      ...(flag
        ? {
            atFrame: true,
          }
        : {}),
      ...(Object.keys(hiddenContent).length > 0
        ? {
            hiddenContent: hiddenContent,
          }
        : {}),
      ...(waitForSettle
        ? {
            settleMs: settleMs,
          }
        : {}),
    };
  } finally {
    release();
    await browserPage
      .executeJavaScript(
        "window.__omCaptureCache=undefined;window.__omCaptureFontCss=undefined;null",
        5e3,
      )
      .catch((): void => {});
  }
}
