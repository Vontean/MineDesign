/** Restored application module; prepare first, initialize in original order. */
import {
  type Dynamic,
} from "../../runtime-types";
import { StyleSchemaNodeTypesAZaZAZaZPattern, StyleSchemaNodeTypesSansSerifMonoValues, StyleSchemaNodeTypesSubscribers } from "./node-types";
import { hslStyleColorPattern, isStyleObject, labStyleColorPattern, oklchStyleColorPattern, rgbStyleColorPattern, StyleSchemaValidationPattern, StyleSchemaValidationSubscribers, validateSimpleStyleString, validateStyleEnum } from "./validation";
import { StyleSchemaValuesHandler } from "./values";

const StyleSchemaColorAndFontTest = (familyValue?: Dynamic) =>
  typeof familyValue == "string" &&
  StyleSchemaNodeTypesAZaZAZaZPattern.test(familyValue) &&
  !StyleSchemaNodeTypesSubscribers.has(familyValue.toLowerCase());
const StyleSchemaColorAndFontCall = (
  objectValue?: Dynamic,
  propertyName?: Dynamic,
) => Object.prototype.hasOwnProperty.call(objectValue, propertyName);
var StyleSchemaValuesHandlerValue: { kind: string; lo: number | undefined; hi: number | undefined; };
var shadowBlurRange: { kind: string; lo: number | undefined; hi: number | undefined; };
var shadowSpreadRange: { kind: string; lo: number | undefined; hi: number | undefined; };
function validateStyleColor(colorInput?: Dynamic) {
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
function validateFontFamily(fontInput?: Dynamic): Dynamic {
  let value = validateStyleEnum(
    StyleSchemaNodeTypesSansSerifMonoValues,
    fontInput,
  );
  if (value !== undefined) return value;
  if (!isStyleObject(fontInput)) return;
  let { family: fontFamily, webSafe: webSafeFamily }: Dynamic = fontInput,
    fallbackFamily = validateStyleEnum(
      StyleSchemaNodeTypesSansSerifMonoValues,
      fontInput.fallback,
    );
  if (!(!StyleSchemaColorAndFontTest(fontFamily) || fallbackFamily === undefined))
    return webSafeFamily === undefined
      ? {
          family: fontFamily,
          fallback: fallbackFamily,
        }
      : StyleSchemaColorAndFontTest(webSafeFamily)
        ? {
            family: fontFamily,
            fallback: fallbackFamily,
            webSafe: webSafeFamily,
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
