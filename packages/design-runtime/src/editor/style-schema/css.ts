/** Restored application module; prepare first, initialize in original order. */
import { StyleSchemaColorAndFontCall } from "./color-and-font";
import { radialGradientFunction, type StyleSchemaGradientValue } from "./gradient";
import { validateStyleValue } from "./structured-values";
import { propertyAppliesToNode } from "./validation";
import { StyleSchemaValuesItems, supportedStyleProperties as StyleProperties, StyleSchemaValuesSansSerifMonoConfig } from "./values";
import type { StyleSchemaShadowValue } from "./shadow";

/** 长度值的序列化输入。 */
export interface StyleSchemaLengthValue {
  px?: number;
  pct?: number;
}
/** 过渡值的序列化输入。 */
export interface StyleSchemaTransitionValue {
  properties: readonly string[];
  duration: number;
  easing: string;
  delay: number;
}
/** 变换值的序列化输入。 */
export interface StyleSchemaTransformValue {
  translateX?: number;
  translateY?: number;
  rotate?: number;
  scale?: number;
  skewX?: number;
  skewY?: number;
}
/** 字体族值的序列化输入。 */
interface StyleSchemaFontFamilyValue {
  family: string;
  fallback: string;
  webSafe?: string;
}

const pixelsCss = (pixels?: unknown): string => `${pixels}px`;
const StyleSchemaCssTransformOpacityColorConfig: Record<string, string> = {
  transform: "transform",
  opacity: "opacity",
  color: "color",
  backgroundColor: "background-color",
  filter: "filter",
  boxShadow: "box-shadow",
};
const StyleSchemaCssPositionTopRightValues = [
  "position",
  "top",
  "right",
  "bottom",
  "left",
  "zIndex",
  "float",
];
var StyleSchemaCssSupportsValue: boolean | undefined;
function serializeStyleShadows(
  shadows: readonly StyleSchemaShadowValue[],
  includeInset?: boolean,
): string {
  return shadows
    .map(
      (shadow: StyleSchemaShadowValue) =>
        includeInset
          ? `${shadow.inset === true ? "inset " : ""}${pixelsCss(shadow.x)} ${pixelsCss(shadow.y)} ${pixelsCss(shadow.blur)} ${pixelsCss(shadow.spread ?? 0)} ${shadow.color}`
          : `${pixelsCss(shadow.x)} ${pixelsCss(shadow.y)} ${pixelsCss(shadow.blur)} ${shadow.color}`,
    )
    .join(", ");
}
function serializeStyleGradient(gradient: StyleSchemaGradientValue): string {
  if (gradient.repeat !== undefined && gradient.radial !== true) {
    // 上一个条件已确认 repeat 存在。
// 保持原实现：缺失时与原来一样抛错。
    let callback = (percentage: number): string =>
        `${Math.round((percentage / 100) * gradient.repeat! * 100) / 100}px`,
      serializedStops: string = gradient.stops
        .map(
          (stop) =>
            `${stop.color} ${callback(stop.pos)}`,
        )
        .join(", ");
    return `repeating-linear-gradient(${gradient.angle}deg, ${serializedStops})`;
  }
  let value: string = gradient.stops
    .map((stop) => `${stop.color} ${stop.pos}%`)
    .join(", ");
  return gradient.radial === true
    ? `${radialGradientFunction(gradient)}${value})`
    : `linear-gradient(${gradient.angle}deg, ${value})`;
}
function serializeStyleFilter(filter: Record<string, number | undefined>): string {
  let items: string[] = [];
  for (let value of StyleSchemaValuesItems) {
    let filterValue: number | undefined = filter[value.field];
    filterValue !== undefined && items.push(`${value.fn}(${filterValue}${value.unit})`);
  }
  return items.length > 0 ? items.join(" ") : "none";
}
function serializeStyleTransform(transform: StyleSchemaTransformValue): string {
  let items: string[] = [];
  (transform.translateX !== undefined || transform.translateY !== undefined) &&
    items.push(
      `translate(${pixelsCss(transform.translateX ?? 0)}, ${pixelsCss(transform.translateY ?? 0)})`,
    );
  transform.rotate !== undefined && items.push(`rotate(${transform.rotate}deg)`);
  transform.scale !== undefined && items.push(`scale(${transform.scale})`);
  (transform.skewX !== undefined || transform.skewY !== undefined) &&
    items.push(`skew(${transform.skewX ?? 0}deg, ${transform.skewY ?? 0}deg)`);
  return items.length > 0 ? items.join(" ") : "none";
}
function serializeStyleLength(length: StyleSchemaLengthValue): string {
  return "px" in length ? pixelsCss(length.px) : `${length.pct}%`;
}
function serializeStyleTransition(transition: StyleSchemaTransitionValue): string {
  return transition.properties
    .map(
      (property: string) =>
        `${StyleSchemaCssTransformOpacityColorConfig[property]} ${transition.duration}ms ${transition.easing} ${transition.delay}ms`,
    )
    .join(", ");
}
function serializeStyleValue(
  styleObject: Record<string, unknown>,
  propertyName: string,
  propertyValue: unknown,
): void {
  switch (propertyName) {
    case "fontSize":
    case "letterSpacing":
    case "marginTop":
    case "marginRight":
    case "marginBottom":
    case "marginLeft":
    case "paddingTop":
    case "paddingRight":
    case "paddingBottom":
    case "paddingLeft":
    case "borderWidth":
    case "borderRadius":
    case "top":
    case "right":
    case "bottom":
    case "left":
      styleObject[propertyName] = pixelsCss(propertyValue);
      return;
    case "fontWeight":
    case "lineHeight":
    case "opacity":
    case "zIndex":
      styleObject[propertyName] = propertyValue;
      return;
    case "fontFamily": {
      // 调用方传入已校验的字体族对象；非对象时与原来一样抛错。
      let value: string | StyleSchemaFontFamilyValue = propertyValue as string | StyleSchemaFontFamilyValue;
      styleObject.fontFamily =
        typeof value == "string"
          ? StyleSchemaValuesSansSerifMonoConfig[value]
          : '"' +
            value.family +
            '", ' +
            (value.webSafe !== undefined ? '"' + value.webSafe + '", ' : "") +
            StyleSchemaValuesSansSerifMonoConfig[value.fallback];
      return;
    }
    case "backgroundGradient":
      // 校验后的渐变值；缺失时与原来一样按对象读取。
      styleObject.backgroundImage = serializeStyleGradient(propertyValue as StyleSchemaGradientValue);
      return;
    case "boxShadow":
      // 校验后的阴影数组；缺失时与原来一样按数组读取。
      styleObject.boxShadow = serializeStyleShadows(propertyValue as StyleSchemaShadowValue[], true);
      return;
    case "textShadow":
      // 校验后的阴影数组；缺失时与原来一样按数组读取。
      styleObject.textShadow = serializeStyleShadows(propertyValue as StyleSchemaShadowValue[], false);
      return;
    case "filter":
      // 校验后的滤镜字段表；缺失时与原来一样按对象读取。
      styleObject.filter = serializeStyleFilter(propertyValue as Record<string, number | undefined>);
      return;
    case "backdropFilter": {
      // 校验后的滤镜字段表；缺失时与原来一样按对象读取。
      let value: string = serializeStyleFilter(propertyValue as Record<string, number | undefined>);
      styleObject.backdropFilter = value;
      styleObject.WebkitBackdropFilter = value;
      return;
    }
    case "textStrokeWidth":
      styleObject.WebkitTextStrokeWidth = pixelsCss(propertyValue);
      styleObject.paintOrder = "stroke";
      return;
    case "textStrokeColor":
      styleObject.WebkitTextStrokeColor = propertyValue;
      return;
    case "borderSides": {
      // borderSides 校验结果是字符串；缺失时与原来一样按字符串拼接。
      let value: unknown = styleObject.borderWidth ?? "medium",
// 保持原实现：运行时值形状由上方判断或调用方保证，断言不改变行为。
        classNames: string = " " + (propertyValue as string) + " ";
      styleObject.borderWidth = ["top", "right", "bottom", "left"]
        .map(
          (className: string): unknown =>
            classNames.includes(" " + className + " ") ? value : "0",
        )
        .join(" ");
      return;
    }
    case "borderTopWidth":
    case "borderRightWidth":
    case "borderBottomWidth":
    case "borderLeftWidth": {
      let value: string[] = (
          styleObject.borderWidth === undefined
            ? ["0"]
            : String(styleObject.borderWidth).split(" ")
        ).map(
          (size: string): string => (size === "medium" ? "0" : size),
        ),
        borderValues: string[] =
          value.length === 4
            ? value
            : [value[0], value[0], value[0], value[0]];
      borderValues[
        // 四个角/边宽度与索引固定对应。
        ({
            borderTopWidth: 0,
            borderRightWidth: 1,
            borderBottomWidth: 2,
            borderLeftWidth: 3,
// 保持原实现：运行时值形状由上方判断或调用方保证，断言不改变行为。
          } as Record<string, number>)[propertyName]
      ] = pixelsCss(propertyValue);
      styleObject.borderWidth = borderValues.join(" ");
      return;
    }
    case "borderTopLeftRadius":
    case "borderTopRightRadius":
    case "borderBottomRightRadius":
    case "borderBottomLeftRadius": {
      let value: string[] =
          styleObject.borderRadius === undefined
            ? ["0"]
            : String(styleObject.borderRadius).split(" "),
        radiusValues: string[] =
          value.length === 4
            ? value
            : [value[0], value[0], value[0], value[0]];
      radiusValues[
        // 四个圆角与索引固定对应。
        ({
            borderTopLeftRadius: 0,
            borderTopRightRadius: 1,
            borderBottomRightRadius: 2,
            borderBottomLeftRadius: 3,
// 保持原实现：运行时值形状由上方判断或调用方保证，断言不改变行为。
          } as Record<string, number>)[propertyName]
      ] = pixelsCss(propertyValue);
      styleObject.borderRadius = radiusValues.join(" ");
      return;
    }
    case "transform":
      // 校验后的变换值；缺失时与原来一样按对象读取。
      styleObject.transform = serializeStyleTransform(propertyValue as StyleSchemaTransformValue);
      return;
    case "width":
    case "height":
    case "minWidth":
    case "minHeight":
    case "maxWidth":
    case "maxHeight":
      // 校验后的长度值；缺失时与原来一样按对象读取。
      styleObject[propertyName] = serializeStyleLength(propertyValue as StyleSchemaLengthValue);
      return;
    case "transition":
      // 校验后的过渡值；缺失时与原来一样按对象读取。
      styleObject.transition = serializeStyleTransition(propertyValue as StyleSchemaTransitionValue);
      return;
    case "animation":
      return;
    default:
      styleObject[propertyName] = propertyValue;
      return;
  }
}
function supportsPaintContainment(): boolean {
  let cssApi = (globalThis).CSS;
  return cssApi === undefined || typeof cssApi.supports != "function"
    ? true
    : ((StyleSchemaCssSupportsValue ??= cssApi.supports("contain", "paint")),
      StyleSchemaCssSupportsValue);
}
function styleObjectToCss(
  styleObject: Record<string, unknown>,
  nodeType?: string,
): Record<string, unknown> {
  let state: Record<string, unknown> = {},
    value = styleObject;
  for (let propertyName of StyleProperties) {
    if (
      propertyName === "animation" ||
      !StyleSchemaColorAndFontCall(value, propertyName) ||
      !propertyAppliesToNode(propertyName, nodeType) ||
      (StyleSchemaCssPositionTopRightValues.includes(propertyName) &&
        !supportsPaintContainment())
    )
      continue;
    let propertyValue: unknown = validateStyleValue(
      propertyName,
      value[propertyName],
      nodeType,
    );
    propertyValue !== undefined && serializeStyleValue(state, propertyName, propertyValue);
  }
  return state;
}
export {
  pixelsCss,
  serializeStyleFilter,
  serializeStyleGradient,
  serializeStyleLength,
  serializeStyleShadows,
  serializeStyleTransform,
  serializeStyleTransition,
  serializeStyleValue,
  styleObjectToCss,
  StyleSchemaCssPositionTopRightValues,
  StyleSchemaCssSupportsValue,
  StyleSchemaCssTransformOpacityColorConfig,
  supportsPaintContainment,
};
