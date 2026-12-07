/** Restored application module; prepare first, initialize in original order. */
import { StyleSchemaNodeTypesAZaZAZaZPattern, StyleSchemaNodeTypesSansSerifMonoValues, StyleSchemaNodeTypesSubscribers } from "./node-types";
import { hslStyleColorPattern, isStyleObject, labStyleColorPattern, oklchStyleColorPattern, rgbStyleColorPattern, StyleSchemaValidationPattern, StyleSchemaValidationSubscribers, validateSimpleStyleString, validateStyleEnum } from "./validation";
import { StyleSchemaValuesHandler, type StyleSchemaRangeSpec } from "./values";

/** 字体族的校验结果。 */
export interface StyleSchemaFontFamilyValue {
  family: string;
  fallback: string;
  webSafe?: string;
}

const StyleSchemaColorAndFontTest = (familyValue?: unknown): boolean =>
  typeof familyValue == "string" &&
  StyleSchemaNodeTypesAZaZAZaZPattern.test(familyValue) &&
  !StyleSchemaNodeTypesSubscribers.has(familyValue.toLowerCase());
const StyleSchemaColorAndFontCall = (
  objectValue: unknown,
  propertyName: string,
): boolean => Object.prototype.hasOwnProperty.call(objectValue, propertyName);
var StyleSchemaValuesHandlerValue: StyleSchemaRangeSpec;
var shadowBlurRange: StyleSchemaRangeSpec;
var shadowSpreadRange: StyleSchemaRangeSpec;
function validateStyleColor(colorInput?: unknown): string | undefined {
  let value = validateSimpleStyleString(colorInput);
  if (value === undefined) return;
  let normalizedColor = value.toLowerCase();
  if (
    !(
      StyleSchemaValidationSubscribers.has(normalizedColor) ||
      StyleSchemaValidationPattern.test(normalizedColor) ||
      rgbStyleColorPattern.test(normalizedColor) ||
      hslStyleColorPattern.test(normalizedColor) ||
      oklchStyleColorPattern.test(normalizedColor) ||
      labStyleColorPattern.test(normalizedColor)
    )
  )
    return;
  let cssApi = (globalThis).CSS;
  if (
    !(
      cssApi !== undefined &&
      typeof cssApi.supports == "function" &&
      !cssApi.supports("color", normalizedColor)
    )
  )
    return normalizedColor;
}
function validateFontFamily(
  fontInput?: unknown,
): StyleSchemaFontFamilyValue | string | undefined {
  let value = validateStyleEnum(
    StyleSchemaNodeTypesSansSerifMonoValues,
    fontInput,
  );
  if (value !== undefined) return value;
  if (!isStyleObject(fontInput)) return;
  let { family: fontFamily, webSafe: webSafeFamily }: {
    family?: unknown;
    webSafe?: unknown;
  } = fontInput,
    fallbackFamily = validateStyleEnum(
      StyleSchemaNodeTypesSansSerifMonoValues,
      fontInput.fallback,
    );
  if (!(!StyleSchemaColorAndFontTest(fontFamily) || fallbackFamily === undefined))
    // 上方测试已确认 family 与 webSafe 是合法字符串。
    return webSafeFamily === undefined
      ? {
// 保持原实现：运行时值形状由上方判断或调用方保证，断言不改变行为。
          family: fontFamily as string,
          fallback: fallbackFamily,
        }
      : StyleSchemaColorAndFontTest(webSafeFamily)
        ? {
// 保持原实现：运行时值形状由上方判断或调用方保证，断言不改变行为。
            family: fontFamily as string,
            fallback: fallbackFamily,
// 保持原实现：运行时值形状由上方判断或调用方保证，断言不改变行为。
            webSafe: webSafeFamily as string,
          }
        : undefined;
}
export {
  StyleSchemaColorAndFontCall,
  StyleSchemaColorAndFontTest,
  StyleSchemaValuesHandlerValue,
  shadowBlurRange,
  shadowSpreadRange,
  validateFontFamily,
  validateStyleColor,
};
// 保留 install（spec 例外 ③ 跨模块调用：调用其他模块的 StyleSchemaValuesHandler）
export function installEditorStyleSchemaColorAndFont(): () => void {
  return () => {
    StyleSchemaValuesHandlerValue = StyleSchemaValuesHandler(
      -64,
      64,
    );
    shadowBlurRange = StyleSchemaValuesHandler(
      0,
      64,
    );
    shadowSpreadRange = StyleSchemaValuesHandler(
      -32,
      32,
    );
  };
}
