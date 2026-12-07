/** Restored application module; prepare first, initialize in original order. */
import { validateStyleColor } from "./color-and-font";
import { isStyleObject, validateOptionalStyleNumber, validateStyleNumber } from "./validation";
import { StyleSchemaValuesClosestSideClosestCornerFarthestSideValues, StyleSchemaValuesHandler, numberRangeSpec, type StyleSchemaRangeSpec } from "./values";

/** 渐变停靠点。 */
export interface StyleSchemaGradientStop {
  color: string;
  pos: number;
}
/** 渐变值的校验结果。 */
export interface StyleSchemaGradientValue {
  angle: number;
  radial?: true;
  shape?: "ellipse";
  extent?: string;
  at?: { x: number; y: number };
  repeat?: number;
  stops: StyleSchemaGradientStop[];
}

var gradientAngleRange: StyleSchemaRangeSpec;
var gradientStopPositionRange: StyleSchemaRangeSpec;
var radialCenterRange: StyleSchemaRangeSpec;
var gradientRepeatRange: StyleSchemaRangeSpec;
const StyleSchemaGradientLimit = 2;
const maxGradientStops = 8;
function validateStyleGradient(
  gradient?: unknown,
  allowRepeat = false,
): StyleSchemaGradientValue | undefined {
  if (!isStyleObject(gradient)) return;
  let value = validateOptionalStyleNumber(
    gradientAngleRange,
    gradient.angle,
    180,
  );
  if (value === undefined) return;
  let stops: unknown = gradient.stops;
  if (
    !Array.isArray(stops) ||
    stops.length < StyleSchemaGradientLimit ||
    stops.length > maxGradientStops
  )
    return;
  let length = stops.length,
    items: StyleSchemaGradientStop[] = [];
  for (let index = 0; index < length; index += 1) {
    let stop: unknown = stops[index];
    if (!isStyleObject(stop)) return;
    let stopColor = validateStyleColor(stop.color),
      stopPosition = validateOptionalStyleNumber(
        gradientStopPositionRange,
        stop.pos,
        (index / (length - 1)) * 100,
      );
    if (stopColor === undefined || stopPosition === undefined) return;
    items.push({
      color: stopColor,
      pos: stopPosition,
    });
  }
  items.sort(
    (leftStop: StyleSchemaGradientStop, rightStop: StyleSchemaGradientStop): number =>
      leftStop.pos - rightStop.pos,
  );
  let hasRepeat = allowRepeat && gradient.repeat !== undefined,
    repeatValue = hasRepeat
      ? validateStyleNumber(
          gradientRepeatRange,
          gradient.repeat,
        )
      : undefined;
  if (hasRepeat && repeatValue === undefined) return;
  let lastStop: StyleSchemaGradientStop = items[length - 1];
  repeatValue !== undefined &&
    gradient.radial !== true &&
    lastStop.pos < 100 &&
    (length < maxGradientStops
      ? items.push({
          color: lastStop.color,
          pos: 100,
        })
      : (items[length - 1] = {
          color: lastStop.color,
          pos: 100,
        }));
  let radialCenter: { x: number; y: number } | undefined;
  if (isStyleObject(gradient.at)) {
    let centerX = validateStyleNumber(
        radialCenterRange,
        gradient.at.x,
      ),
      centerY = validateStyleNumber(
        radialCenterRange,
        gradient.at.y,
      );
    centerX !== undefined &&
      centerY !== undefined &&
      (centerX !== 50 || centerY !== 50) &&
      (radialCenter = {
        x: centerX,
        y: centerY,
      });
  }
  // extent 原样交给 includes；非字符串与原来一样不匹配。
  let extent: string | undefined =
    StyleSchemaValuesClosestSideClosestCornerFarthestSideValues.includes(
// 保持原实现：运行时值形状由上方判断或调用方保证，断言不改变行为。
      gradient.extent as string,
    )
// 保持原实现：运行时值形状由上方判断或调用方保证，断言不改变行为。
      ? (gradient.extent as string)
      : undefined;
  return {
    angle: value,
    ...(gradient.radial === true
      ? {
          radial: true,
        }
      : {}),
    ...(gradient.shape === "ellipse"
      ? {
          shape: "ellipse",
        }
      : {}),
    ...(extent !== undefined
      ? {
          extent: extent,
        }
      : {}),
    ...(radialCenter !== undefined
      ? {
          at: radialCenter,
        }
      : {}),
    ...(repeatValue !== undefined
      ? {
          repeat: repeatValue,
        }
      : {}),
    stops: items,
  };
}
function radialGradientPrefix(gradient: StyleSchemaGradientValue): string {
  let value =
      StyleSchemaValuesClosestSideClosestCornerFarthestSideValues.find(
        (extentValue: string): boolean => extentValue === gradient.extent,
      ),
    at = gradient.at,
    position =
      isStyleObject(at) &&
      typeof at.x == "number" &&
      typeof at.y == "number" &&
      Number.isFinite(at.x) &&
      Number.isFinite(at.y)
        ? `at ${at.x}% ${at.y}%`
        : undefined;
  return [gradient.shape === "ellipse" ? "ellipse" : "circle", value, position]
    .filter((filteredValue?) => filteredValue !== undefined)
    .join(" ");
}
function radialGradientFunction(gradient: StyleSchemaGradientValue): string {
  let value = radialGradientPrefix(gradient);
  return value === "ellipse"
    ? "radial-gradient("
    : "radial-gradient(" + value + ", ";
}
export {
  radialGradientFunction,
  radialGradientPrefix,
  StyleSchemaGradientLimit,
  maxGradientStops,
  gradientAngleRange,
  gradientStopPositionRange,
  radialCenterRange,
  gradientRepeatRange,
  validateStyleGradient,
};
// 保留 install（spec 例外 ③ 跨模块调用：调用其他模块的 numberRangeSpec、StyleSchemaValuesHandler）
export function installEditorStyleSchemaGradient(): () => void {
  return () => {
    gradientAngleRange = numberRangeSpec(
      0,
      360,
    );
    gradientStopPositionRange = numberRangeSpec(
      0,
      100,
    );
    radialCenterRange = numberRangeSpec(
      -100,
      200,
    );
    gradientRepeatRange = StyleSchemaValuesHandler(
      2,
      2048,
    );
  };
}
