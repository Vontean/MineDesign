/** Restored application module; prepare first, initialize in original order. */
import { StyleSchemaValuesHandlerValue, shadowBlurRange, shadowSpreadRange, validateStyleColor } from "./color-and-font";
import { isStyleObject, validateOptionalStyleNumber } from "./validation";
import { StyleSchemaValuesItems, transformFieldSpecs, StyleSchemaValuesLimit, type StyleSchemaFieldSpec, type StyleSchemaRangeSpec } from "./values";

/** 数值上下界。 */
export interface StyleSchemaNumericBounds {
  min: number;
  max: number;
}
/** 阴影的校验结果。 */
export interface StyleSchemaShadowValue {
  x: number;
  y: number;
  blur: number;
  color: string;
  spread?: number;
  inset?: boolean;
}

var StyleSchemaShadowXYBlurConfig: Record<string, StyleSchemaNumericBounds>;
var styleFieldBoundsValue: Record<string, StyleSchemaNumericBounds>;
var transformFieldBounds: Record<string, StyleSchemaNumericBounds>;
function numericStyleBounds(bounds: StyleSchemaRangeSpec): StyleSchemaNumericBounds {
  return {
    min: bounds.lo,
    max: bounds.hi,
  };
}
function styleFieldBounds(
  fields: readonly StyleSchemaFieldSpec[],
): Record<string, StyleSchemaNumericBounds> {
  let state: Record<string, StyleSchemaNumericBounds> = {};
  for (let value of fields)
    state[value.field] = numericStyleBounds(value.cls);
  return state;
}
function shadowFieldBounds(
  shadow?: { kind?: string; blur?: unknown },
): Record<string, StyleSchemaNumericBounds> {
  return shadow?.kind === "shadow" && shadow.blur !== undefined
    ? {
        ...StyleSchemaShadowXYBlurConfig,
        // 注册表里 shadow 的 blur 是 range 规则；缺失时与原来一样按对象读取。
        blur: numericStyleBounds(shadow.blur as StyleSchemaRangeSpec),
      }
    : StyleSchemaShadowXYBlurConfig;
}
function validateStyleShadows(
  shadows?: unknown,
  includeSpread?: boolean,
  blurBounds?: StyleSchemaRangeSpec,
): StyleSchemaShadowValue[] | undefined {
  let value: unknown[] = Array.isArray(shadows) ? shadows : [shadows];
  if (value.length === 0 || value.length > StyleSchemaValuesLimit)
    return;
  let items: StyleSchemaShadowValue[] = [];
  for (let shadowValue of value) {
    let validatedShadow = validateStyleShadow(shadowValue, includeSpread, blurBounds);
    if (validatedShadow === undefined) return;
    items.push(validatedShadow);
  }
  return items;
}
function validateStyleShadow(
  shadow?: unknown,
  includeSpread?: boolean,
  blurBounds: StyleSchemaRangeSpec = shadowBlurRange,
): StyleSchemaShadowValue | undefined {
  if (!isStyleObject(shadow)) return;
  let value = validateOptionalStyleNumber(
      StyleSchemaValuesHandlerValue,
      shadow.x,
      0,
    ),
    offsetX = validateOptionalStyleNumber(
      StyleSchemaValuesHandlerValue,
      shadow.y,
      0,
    ),
    offsetY = validateOptionalStyleNumber(
      blurBounds,
      shadow.blur,
      0,
    ),
    color = validateStyleColor(shadow.color);
  if (
    value === undefined ||
    offsetX === undefined ||
    offsetY === undefined ||
    color === undefined
  )
    return;
  if (!includeSpread)
    return {
      x: value,
      y: offsetX,
      blur: offsetY,
      color: color,
    };
  let spread = validateOptionalStyleNumber(
    shadowSpreadRange,
    shadow.spread,
    0,
  );
  if (spread !== undefined)
    return shadow.inset === true
      ? {
          x: value,
          y: offsetX,
          blur: offsetY,
          spread: spread,
          inset: true,
          color: color,
        }
      : {
          x: value,
          y: offsetX,
          blur: offsetY,
          spread: spread,
          color: color,
        };
}
export {
  numericStyleBounds,
  shadowFieldBounds,
  styleFieldBounds,
  styleFieldBoundsValue,
  transformFieldBounds,
  StyleSchemaShadowXYBlurConfig,
  validateStyleShadow,
  validateStyleShadows,
};
// 保留 install（spec 例外 ② 跨模块读取：读取其他模块的 StyleSchemaValuesHandlerValue、shadowBlurRange、shadowSpreadRange 等）
export function installEditorStyleSchemaShadow(): () => void {
  return () => {
    StyleSchemaShadowXYBlurConfig = {
      x: numericStyleBounds(StyleSchemaValuesHandlerValue),
      y: numericStyleBounds(StyleSchemaValuesHandlerValue),
      blur: numericStyleBounds(shadowBlurRange),
      spread: numericStyleBounds(shadowSpreadRange),
    };
    styleFieldBoundsValue = styleFieldBounds(StyleSchemaValuesItems);
    transformFieldBounds = styleFieldBounds(
      transformFieldSpecs,
    );
  };
}
