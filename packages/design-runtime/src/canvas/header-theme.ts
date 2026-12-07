/** Restored application module; prepare first, initialize in original order. */
import type { RgbaColor } from "../contracts/color";
import type { PageFill } from "../contracts/editor-model";
import { normalizeCssColor } from "../design-system/type-declarations";
import { contrastRatio, parseRgbaColor } from "../editor/color/contrast";

const quickActionImagePreviewMaxBytes: number = 256 * 1024;
const defaultDarkHeaderColor: RgbaColor = {
  r: 20 / 255,
  g: 20 / 255,
  b: 19 / 255,
  a: 1,
};
const defaultLightHeaderColor: RgbaColor = {
  r: 1,
  g: 1,
  b: 1,
  a: 1,
};
const opaqueHeaderColorPattern: RegExp = /^#[0-9a-f]{6}$/;
var headerColorCanvasContext: CanvasRenderingContext2D | null | undefined;
function parseHeaderCssColor(color: string): string | undefined {
  if (color.length > 64 || /currentcolor/i.test(color)) return;
  if (headerColorCanvasContext === undefined) {
    let canvasElement =
      typeof document === "undefined"
        ? null
        : document.createElement("canvas");
    canvasElement && (canvasElement.width = canvasElement.height = 1);
    headerColorCanvasContext = canvasElement?.getContext("2d") ?? null;
  }
  let canvasContext = headerColorCanvasContext;
  if (!canvasContext) return normalizeCssColor(color);
  let probeParse: (seedColor: string) => string = (seedColor: string): string => (
      (canvasContext.fillStyle = seedColor),
      (canvasContext.fillStyle = color),
      String(canvasContext.fillStyle)
    ),
    probeColor: string = probeParse("#010203");
  return probeColor === probeParse("#030201") ? probeColor : undefined;
}
/** 画板 header 主题：底色与浅色/深色墨色的对比结果。 */
export interface ArtboardHeaderTheme {
  bg: string;
  lightInk: boolean;
}
function artboardHeaderTheme(
  // 调用方 pageFill() 返回 PageFill；interaction-layer 目前把该返回值标注为 unknown，这里沿用原实现的属性读取。
  theme?: unknown,
  parseColor: (color: string) => string | undefined = parseHeaderCssColor,
): ArtboardHeaderTheme | null {
  let themeBackground: string = theme ? (theme as PageFill).background || (theme as PageFill).backgroundColor : "";
  if (!theme || !themeBackground) return null;
  let rawColor: string = Object.hasOwn((theme as PageFill).vars, themeBackground)
      ? (theme as PageFill).vars[themeBackground]
      : themeBackground,
    trimmedColor: string = typeof rawColor == "string" ? rawColor.trim() : "",
    parsedColor: string | undefined = trimmedColor === "" ? undefined : parseColor(trimmedColor),
    opaqueColor: string | undefined =
      parsedColor === undefined || opaqueHeaderColorPattern.test(parsedColor)
        ? parsedColor
        : normalizeCssColor(trimmedColor),
    rgbaColor: RgbaColor | undefined =
      opaqueColor !== undefined && opaqueHeaderColorPattern.test(opaqueColor)
        ? parseRgbaColor(opaqueColor)
        : undefined;
  return opaqueColor === undefined || rgbaColor === undefined
    ? null
    : {
        bg: opaqueColor,
        lightInk:
          contrastRatio(defaultLightHeaderColor, rgbaColor) >
          contrastRatio(defaultDarkHeaderColor, rgbaColor),
      };
}
export {
  artboardHeaderTheme,
  defaultDarkHeaderColor,
  defaultLightHeaderColor,
  headerColorCanvasContext,
  opaqueHeaderColorPattern,
  parseHeaderCssColor,
  quickActionImagePreviewMaxBytes,
};
