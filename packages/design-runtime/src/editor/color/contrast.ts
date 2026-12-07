/** Restored application module; prepare first, initialize in original order. */
import { type ContrastGround, type ContrastResult, type ContrastRole, type RgbaColor } from "../../contracts/color";

const hexColorPattern = /^#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i;
const rgbColorPattern = /^rgba?\(\s*([\d.]+)(%?)[\s,]+([\d.]+)(%?)[\s,]+([\d.]+)(%?)(?:[\s,/]+([\d.]+)(%?))?\s*\)$/i;
const clampColorChannel = (channel: number): number =>
  channel < 0 ? 0 : channel > 1 ? 1 : channel;
const ColorContrastConstant = 1e-9;
const contrastThresholds: Record<ContrastRole, number> = {
  text: 4.5,
  largeText: 3,
  graphic: 3,
};
const formatContrastNumber = (ratio: number) => {
  let rounded: number =
    Math.floor((ratio + ColorContrastConstant) * 10) / 10;
  return rounded < 10 || !Number.isInteger(rounded)
    ? rounded.toFixed(1)
    : String(rounded);
};
function parseRgbaColor(cssColor: string): RgbaColor | undefined {
  let normalized: string = cssColor.trim(),
    hexDigits = hexColorPattern.exec(normalized)?.[1];
  if (hexDigits !== undefined) {
    let expandedHex: string =
        hexDigits.length <= 4
          ? hexDigits.replace(
              /[0-9a-f]/gi,
              (char: string): string => char + char,
            )
          : hexDigits,
      channelAt = (index: number): number =>
        parseInt(expandedHex.slice(index * 2, index * 2 + 2), 16) / 255;
    return {
      r: channelAt(0),
      g: channelAt(1),
      b: channelAt(2),
      a: expandedHex.length === 8 ? channelAt(3) : 1,
    };
  }
  let rgbMatch = rgbColorPattern.exec(normalized);
  if (rgbMatch === null) return;
  let normalizeChannel = (raw?: string, unit?: string): number =>
      clampColorChannel(Number(raw) / (unit === "%" ? 100 : 255)),
    red: number = normalizeChannel(rgbMatch[1], rgbMatch[2]),
    green: number = normalizeChannel(rgbMatch[3], rgbMatch[4]),
    blue: number = normalizeChannel(rgbMatch[5], rgbMatch[6]),
    alpha: number =
      rgbMatch[7] === undefined
        ? 1
        : clampColorChannel(Number(rgbMatch[7]) / (rgbMatch[8] === "%" ? 100 : 1));
  return [red, green, blue, alpha].every(Number.isFinite)
    ? {
        r: red,
        g: green,
        b: blue,
        a: alpha,
      }
    : undefined;
}
function relativeLuminance(color: RgbaColor): number {
  let linearize = (channel: number): number =>
    channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  return (
    0.2126 * linearize(color.r) +
    0.7152 * linearize(color.g) +
    0.0722 * linearize(color.b)
  );
}
function compositeRgbaColor(
  foreground: RgbaColor,
  background: RgbaColor,
): RgbaColor {
  let blend = (foregroundChannel: number, backgroundChannel: number): number =>
    foreground.a * foregroundChannel + (1 - foreground.a) * backgroundChannel;
  return {
    r: blend(foreground.r, background.r),
    g: blend(foreground.g, background.g),
    b: blend(foreground.b, background.b),
    a: 1,
  };
}
function contrastRatio(foreground: RgbaColor, background: RgbaColor): number {
  let foregroundLuminance = relativeLuminance(
      compositeRgbaColor(foreground, background),
    ),
    backgroundLuminance = relativeLuminance(background);
  return foregroundLuminance > backgroundLuminance
    ? (foregroundLuminance + 0.05) / (backgroundLuminance + 0.05)
    : (backgroundLuminance + 0.05) / (foregroundLuminance + 0.05);
}
function evaluateColorContrast(color: string | RgbaColor, settings: unknown): ContrastResult[] | undefined {
  let foreground: RgbaColor | undefined =
    typeof color == "string" ? parseRgbaColor(color) : color;
  if (foreground === undefined) return;
  let minRatio: number = contrastThresholds[
      // 运行时保证：对比度设置由调用方按约定传入，role 是判定角色。
      (settings as { role?: ContrastRole }).role ?? "text"
    ],
    grounds: ContrastGround[] = Array.isArray(
      // 运行时保证：对比度设置由调用方按约定传入，against 是底色对象或对象清单。
      (settings as { against?: ContrastGround | ContrastGround[] }).against,
    )
      // 同上：同一底色清单在分支里取值。
      ? (settings as { against: ContrastGround[] }).against
      : [(settings as { against: ContrastGround }).against],
    results: ContrastResult[] = [];
  for (let ground of grounds) {
    let groundColor: RgbaColor | undefined = parseRgbaColor(ground.css);
    if (groundColor === undefined) continue;
    let ratio: number = contrastRatio(foreground, {
      ...groundColor,
      a: 1,
    });
    results.push({
      ground: ground,
      ratio: ratio,
      min: minRatio,
      passes: ratio + ColorContrastConstant >= minRatio,
    });
  }
  return results.length > 0 ? results : undefined;
}
function worstContrastResult(results: ContrastResult[]): ContrastResult {
  let worst: ContrastResult = results[0];
  for (let result of results)
    result.ratio < worst.ratio && (worst = result);
  return worst;
}
function formatContrastRatio(ratio: number): string {
  return formatContrastNumber(ratio) + ":1";
}
function formatSpokenContrastRatio(ratio: number): string {
  return formatContrastNumber(ratio) + " to 1";
}
function rgbaToHex(color: RgbaColor): string {
  let channelToHex = (channel: number): string =>
    Math.round(clampColorChannel(channel) * 255)
      .toString(16)
      .padStart(2, "0")
      .toUpperCase();
  return (
    "#" +
    channelToHex(color.r) +
    channelToHex(color.g) +
    channelToHex(color.b) +
    (color.a < 1 ? channelToHex(color.a) : "")
  );
}
export {
  clampColorChannel,
  ColorContrastConstant,
  compositeRgbaColor,
  contrastRatio,
  contrastThresholds,
  evaluateColorContrast,
  formatContrastNumber,
  formatContrastRatio,
  formatSpokenContrastRatio,
  hexColorPattern,
  parseRgbaColor,
  relativeLuminance,
  rgbaToHex,
  rgbColorPattern,
  worstContrastResult,
};
