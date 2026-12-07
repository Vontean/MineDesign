/** Restored application module; prepare first, initialize in original order. */
import { hsvaToRgbHex, parseHsvaColor } from "../color/picker-primitives";
import { classifyStyleValue, parseCssNumber } from "./values";
import { PropertiesAssetPickerAZAZPattern } from "../properties/asset-picker";

/** 解析后的一条渐变停靠点。 */
type CssGradientStop = {
  color: string;
  opaque?: boolean;
  raw?: string;
  pos?: number;
  swatch?: string;
};
/** 序列化停靠点时可接受的输入（颜色可缺省）。 */
type CssGradientStopInput = {
  color?: string;
  opaque?: boolean;
  raw?: string;
  pos?: number;
};
/** 解析后的渐变。 */
interface CssGradient {
  angle: number;
  stops: string[];
  radial?: boolean;
  shape?: string;
}
/** 解析后的阴影。 */
interface CssBoxShadow {
  x: number;
  y: number;
  blur: number;
  spread: number;
  color: string;
}
/** 序列化阴影时可接受的输入（spread 可缺省）。 */
interface CssBoxShadowInput {
  x: number;
  y: number;
  blur: number;
  spread?: number;
  color: string;
}

const CssGradientsXYBlurConfig = {
  x: 0,
  y: 4,
  blur: 12,
  spread: 0,
  color: "rgba(0, 0, 0, 0.15)",
};
const CssGradientsItems = [
  {
    prop: "background",
    value: null,
  },
  {
    prop: "background-clip",
    value: "text",
  },
  {
    prop: "-webkit-background-clip",
    value: "text",
  },
  {
    prop: "-webkit-text-fill-color",
    value: "transparent",
  },
];
function parseCssGradientStop(stopText: string): CssGradientStop {
  let trimmed = stopText.trim(),
    positionMatch = /^(.*\S)\s+(-?\d*\.?\d+)%$/.exec(trimmed),
    colorText = positionMatch ? positionMatch[1] : trimmed;
  if (!PropertiesAssetPickerAZAZPattern.test(colorText)) {
    let bareNumberMatch = /^(-?\d*\.?\d+)%$/.exec(trimmed);
    if (bareNumberMatch)
      return {
        color: trimmed,
        opaque: true,
        raw: trimmed,
        pos: Math.min(100, Math.max(0, Number(bareNumberMatch[1]))),
      };
    let tokens: string[] =
        trimmed.match(/(?:[^\s(]+(?:\((?:[^()]|\([^()]*\))*\))?)+|\S+/g) ?? [],
      swatchToken = [tokens[0], tokens[tokens.length - 1]].find(
        (token: string | undefined) =>
          token !== undefined &&
          PropertiesAssetPickerAZAZPattern.test(token) &&
          !/^-?[\d.]/.test(token),
      );
    return {
      color: trimmed,
      opaque: true,
      raw: trimmed,
      ...(swatchToken
        ? {
            swatch: swatchToken,
          }
        : {}),
    };
  }
  if (!positionMatch)
    return {
      color: colorText,
    };
  let position = Number(positionMatch[2]);
  return position < 0 || position > 100
    ? {
        color: colorText,
        opaque: true,
        raw: trimmed,
        pos: position,
        swatch: colorText,
      }
    : {
        color: colorText,
        pos: position,
      };
}
function serializeCssGradientStop(stop: CssGradientStopInput): string {
  // 保持原实现：停靠点颜色由调用方保证，缺失时与原来一样返回 undefined。
  return stop.opaque
    ? (stop.raw ?? stop.color!)
    : stop.pos === undefined
      ? stop.color!
      : `${stop.color} ${Math.round(stop.pos * 100) / 100}%`;
}
function splitGradientArguments(text: string): string[] {
  let args: string[] = [],
    parenDepth = 0,
    current = "";
  for (let char of text) {
    char === "("
      ? parenDepth++
      : char === ")" && (parenDepth = Math.max(0, parenDepth - 1));
    if (char === "," && parenDepth === 0) {
      args.push(current.trim());
      current = "";
      continue;
    }
    current += char;
  }
  current.trim() && args.push(current.trim());
  return args;
}
function parseCssGradient(gradientText?: string): CssGradient | null {
  let trimmed = (gradientText ?? "").trim(),
    gradientMatch = /^(linear|radial)-gradient\(\s*([\s\S]+)\)$/i.exec(
      trimmed,
    );
  if (!gradientMatch) return null;
  let isRadial = gradientMatch[1].toLowerCase() === "radial",
    args: string[] = splitGradientArguments(gradientMatch[2]);
  if (args.length === 0) return null;
  let angle = 180,
    shape: string | undefined,
    angleMatch = /^(-?[\d.]+)(deg|grad|rad|turn)$/i.exec(args[0]);
  if (isRadial) {
    let shapeTokens: string[] =
        args[0]
          .trim()
          .match(/(?:[^\s(]+(?:\((?:[^()]|\([^()]*\))*\))?)+|\S+/g) ?? [],
      shapeKeyword =
        /^(circle|ellipse|closest-side|closest-corner|farthest-side|farthest-corner|at|center|top|bottom|left|right)$/i;
    shapeTokens.every(
      (token: string) =>
        shapeKeyword.test(token) ||
        /^(-?[\d.]+[a-z%]*|(calc|min|max|clamp|var)\(.*\))$/i.test(token),
    ) &&
      (shapeTokens.some((token: string) => shapeKeyword.test(token)) ||
        !shapeTokens.some(
          (token: string) => /^var\(/i.test(token),
        )) &&
      (shape = args.shift());
  } else if (angleMatch) {
    let angleValue = parseFloat(angleMatch[1]),
      angleUnit = angleMatch[2].toLowerCase();
    angle =
      Math.round(
        (angleUnit === "deg"
          ? angleValue
          : angleUnit === "grad"
            ? angleValue * 0.9
            : angleUnit === "rad"
              ? (angleValue * 180) / Math.PI
              : angleValue * 360) * 100,
      ) / 100;
    args.shift();
  } else if (
    /^(calc|min|max|clamp)\((?:[^()]|\([^()]*\))*\)$/i.test(args[0].trim())
  )
    args.shift();
  else if (/^-?[\d.]+deg$/i.test(args[0])) {
    angle = parseFloat(args[0]);
    args.shift();
  } else if (/^to\s/i.test(args[0])) {
    // 上面的长度检查保证至少有一个参数。
    let direction = args.shift()!.toLowerCase();
    angle = direction.includes("right")
      ? 90
      : direction.includes("left")
        ? 270
        : direction.includes("top")
          ? 0
          : 180;
  }
  return args.length === 0
    ? null
    : isRadial
      ? {
          angle: angle,
          stops: args,
          radial: true,
          ...(shape !== undefined
            ? {
                shape: shape,
              }
            : {}),
        }
      : {
          angle: angle,
          stops: args,
        };
}
function serializeCssGradient(gradient: CssGradient): string {
  return gradient.radial
    ? `radial-gradient(${gradient.shape !== undefined ? gradient.shape + ", " : ""}${gradient.stops.join(", ")})`
    : `linear-gradient(${gradient.angle}deg, ${gradient.stops.join(", ")})`;
}
function parseCssBoxShadow(shadowText?: string | null | undefined): CssBoxShadow | null {
  let trimmed = (shadowText ?? "").trim();
  if (
    !trimmed ||
    trimmed === "none" ||
    classifyStyleValue(trimmed).kind !== "literal"
  )
    return null;
  let firstShadow = splitGradientArguments(trimmed)[0] ?? trimmed,
    tokens: string[] = [],
    parenDepth = 0,
    current = "";
  for (let char of firstShadow) {
    char === "("
      ? parenDepth++
      : char === ")" && (parenDepth = Math.max(0, parenDepth - 1));
    if (/\s/.test(char) && parenDepth === 0) {
      current && tokens.push(current);
      current = "";
      continue;
    }
    current += char;
  }
  current && tokens.push(current);
  let numbers: number[] = [],
    colorParts: string[] = [];
  for (let token of tokens) {
    if (token === "inset") continue;
    let numberToken = parseCssNumber(token);
    numberToken && numbers.length < 4
      ? numbers.push(numberToken.value)
      : colorParts.push(token);
  }
  return numbers.length < 2
    ? null
    : {
        x: numbers[0],
        y: numbers[1],
        blur: numbers[2] ?? 0,
        spread: numbers[3] ?? 0,
        color: colorParts.join(" ") || "rgba(0, 0, 0, 0.15)",
      };
}
function serializeCssBoxShadow(shadow: CssBoxShadowInput): string {
  return `${shadow.x}px ${shadow.y}px ${shadow.blur}px ${shadow.spread}px ${shadow.color}`;
}
function contrastingGradientSeed(color?: string) {
  let accentHex = "#c1672a",
    hex = hsvaToRgbHex(
      parseHsvaColor(color),
    ).toLowerCase(),
    contrastHex = hex === accentHex ? "#ffffff" : accentHex,
    channelValue = (hexText: string, channelIndex: number): number =>
      parseInt(hexText.slice(1 + channelIndex * 2, 3 + channelIndex * 2), 16);
  return (
    "#" +
    [0, 1, 2]
      .map(
        (channelIndex) =>
          Math.round(
            channelValue(hex, channelIndex) +
              (channelValue(contrastHex, channelIndex) - channelValue(hex, channelIndex)) * 0.6,
          )
            .toString(16)
            .padStart(2, "0"),
      )
      .join("")
  );
}
export {
  contrastingGradientSeed,
  CssGradientsItems,
  CssGradientsXYBlurConfig,
  parseCssBoxShadow,
  parseCssGradient,
  parseCssGradientStop,
  serializeCssBoxShadow,
  serializeCssGradient,
  serializeCssGradientStop,
  splitGradientArguments,
};
