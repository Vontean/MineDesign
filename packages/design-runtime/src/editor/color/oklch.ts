/** Restored application module; prepare first, initialize in original order. */
import type { ContrastResult, ReadableShade, RgbaColor } from "../../contracts/color";
import { clampColorChannel, evaluateColorContrast, parseRgbaColor, rgbaToHex, worstContrastResult } from "./contrast";

/** OKLCH 颜色：亮度、色度与弧度制的色相。 */
interface OklchColor {
  l: number;
  c: number;
  h: number;
}

/** 搜索可读色阶时的候选结果。 */
interface ShadeCandidate {
  rgba: RgbaColor;
  worst: ContrastResult;
  moved: number;
}

const srgbToLinear = (channel: number): number =>
  channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
const linearToSrgb = (channel: number): number =>
  channel <= 0.0031308
    ? 12.92 * channel
    : 1.055 * channel ** (1 / 2.4) - 0.055;
const ColorOklchResolvedValue = 1 / 512;
const isInRgbGamut = (rgb: number[]): boolean =>
  rgb.every(
    (channel: number): boolean =>
      channel >= -ColorOklchResolvedValue &&
      channel <= 1 + ColorOklchResolvedValue,
  );
function rgbToOklch(color: RgbaColor): OklchColor {
  let linearRed: number = srgbToLinear(color.r),
    linearGreen: number = srgbToLinear(color.g),
    linearBlue: number = srgbToLinear(color.b),
    lmsL = Math.cbrt(
      0.4122214708 * linearRed +
        0.5363325363 * linearGreen +
        0.0514459929 * linearBlue,
    ),
    lmsM = Math.cbrt(
      0.2119034982 * linearRed +
        0.6806995451 * linearGreen +
        0.1073969566 * linearBlue,
    ),
    lmsS = Math.cbrt(
      0.0883024619 * linearRed +
        0.2817188376 * linearGreen +
        0.6299787005 * linearBlue,
    ),
    lightness =
      0.2104542553 * lmsL + 0.793617785 * lmsM - 0.0040720468 * lmsS,
    labA =
      1.9779984951 * lmsL - 2.428592205 * lmsM + 0.4505937099 * lmsS,
    labB =
      0.0259040371 * lmsL + 0.7827717662 * lmsM - 0.808675766 * lmsS;
  return {
    l: lightness,
    c: Math.hypot(labA, labB),
    h: Math.atan2(labB, labA),
  };
}
function oklchToRgb(
  lightness: number,
  chroma: number,
  hue: number,
): number[] {
  let labA = chroma * Math.cos(hue),
    labB = chroma * Math.sin(hue),
    lmsL =
      (lightness + 0.3963377774 * labA + 0.2158037573 * labB) ** 3,
    lmsM =
      (lightness - 0.1055613458 * labA - 0.0638541728 * labB) ** 3,
    lmsS =
      (lightness - 0.0894841775 * labA - 1.291485548 * labB) ** 3;
  return [
    linearToSrgb(
      4.0767416621 * lmsL - 3.3077115913 * lmsM + 0.2309699292 * lmsS,
    ),
    linearToSrgb(
      -1.2684380046 * lmsL + 2.6097574011 * lmsM - 0.3413193965 * lmsS,
    ),
    linearToSrgb(
      -0.0041960863 * lmsL - 0.7034186147 * lmsM + 1.707614701 * lmsS,
    ),
  ];
}
function oklchToGamutMappedRgba(
  lightness: number,
  chroma: number,
  hue: number,
  alpha: number = 1,
): RgbaColor {
  let lowChroma = 0,
    currentChroma: number = chroma;
  if (!isInRgbGamut(oklchToRgb(lightness, chroma, hue))) {
    for (let iteration = 0; iteration < 18; iteration++) {
      let midChroma = (lowChroma + currentChroma) / 2;
      isInRgbGamut(oklchToRgb(lightness, midChroma, hue))
        ? (lowChroma = midChroma)
        : (currentChroma = midChroma);
    }
    currentChroma = lowChroma;
  }
  let [red, green, blue]: number[] = oklchToRgb(lightness, currentChroma, hue),
    toByteChannel = (channel: number): number =>
      Math.round(clampColorChannel(channel) * 255) / 255;
  return {
    r: toByteChannel(red),
    g: toByteChannel(green),
    b: toByteChannel(blue),
    a: toByteChannel(alpha),
  };
}
function findReadableShade(color: string | RgbaColor, settings: unknown): ReadableShade | undefined {
  let parsed: RgbaColor | undefined =
    typeof color == "string" ? parseRgbaColor(color) : color;
  if (parsed === undefined) return;
  let evaluateShade = (candidate: RgbaColor): { passes: boolean; worst: ContrastResult } | undefined => {
    let results: ContrastResult[] | undefined = evaluateColorContrast(
      candidate,
      settings,
    );
    return results === undefined
      ? undefined
      : {
          passes: results.every((result: ContrastResult): boolean => result.passes),
          worst: worstContrastResult(results),
        };
  };
  if (evaluateShade(parsed)?.passes !== false) return;
  let { l: lightness, c: chroma, h: hue } = rgbToOklch(parsed),
    effectiveChroma = chroma < 1e-4 ? 0 : chroma,
    lightnessStep = 1 / 256,
    hasSingleGround =
      // 运行时保证：对比度设置由调用方按约定传入，against 是底色对象或对象清单。
      (Array.isArray((settings as { against?: unknown }).against) ? (settings as { against: unknown[] }).against.length : 1) === 1,
    searchTowards = (targetLightness: number): ShadeCandidate | undefined => {
      if (
        hasSingleGround &&
        evaluateShade(oklchToGamutMappedRgba(targetLightness, effectiveChroma, hue, parsed.a))
          ?.passes !== true
      )
        return;
      let previousLightness = lightness;
      for (let stepLightness: number = lightness; stepLightness !== targetLightness; ) {
        previousLightness = stepLightness;
        stepLightness =
          Math.abs(targetLightness - stepLightness) <= lightnessStep
            ? targetLightness
            : stepLightness + Math.sign(targetLightness - lightness) * lightnessStep;
        let candidateRgba: RgbaColor = oklchToGamutMappedRgba(
            stepLightness,
            effectiveChroma,
            hue,
            parsed.a,
          ),
          candidateEval = evaluateShade(candidateRgba);
        if (candidateEval?.passes === true) {
          for (let index = 0; index < 12; index++) {
            let midLightness = (previousLightness + stepLightness) / 2,
              midRgba: RgbaColor = oklchToGamutMappedRgba(
                midLightness,
                effectiveChroma,
                hue,
                parsed.a,
              ),
              midEval = evaluateShade(midRgba);
            midEval?.passes === true
              ? ((stepLightness = midLightness),
                (candidateRgba = midRgba),
                (candidateEval = midEval))
              : (previousLightness = midLightness);
          }
          return {
            rgba: candidateRgba,
            worst: candidateEval.worst,
            moved: Math.abs(rgbToOklch(candidateRgba).l - lightness),
          };
        }
      }
    },
    towardsWhite: ShadeCandidate | undefined = searchTowards(1),
    towardsBlack: ShadeCandidate | undefined = searchTowards(0),
    best: ShadeCandidate | undefined =
      towardsWhite === undefined
        ? towardsBlack
        : towardsBlack === undefined
          ? towardsWhite
          : Math.abs(towardsWhite.moved - towardsBlack.moved) > 0.001
            ? towardsWhite.moved < towardsBlack.moved
              ? towardsWhite
              : towardsBlack
            : towardsWhite.worst.ratio >= towardsBlack.worst.ratio
              ? towardsWhite
              : towardsBlack;
  return best === undefined
    ? undefined
    : {
        rgba: best.rgba,
        css: rgbaToHex(best.rgba),
        ground: best.worst.ground,
        ratio: best.worst.ratio,
      };
}
export {
  ColorOklchResolvedValue,
  findReadableShade,
  isInRgbGamut,
  linearToSrgb,
  oklchToGamutMappedRgba,
  oklchToRgb,
  rgbToOklch,
  srgbToLinear,
};
