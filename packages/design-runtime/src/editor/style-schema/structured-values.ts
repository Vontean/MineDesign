/** Restored application module; prepare first, initialize in original order. */
import { StyleSchemaColorAndFontCall, validateFontFamily, validateStyleColor } from "./color-and-font";
import { validateStyleGradient } from "./gradient";
import { StyleSchemaNodeTypesLinearEaseEaseInValues } from "./node-types";
import { validateStyleShadows } from "./shadow";
import { getPropertyValidationClass, isStyleObject, validateOptionalStyleNumber, validateStyleEnum, validateStyleNumber } from "./validation";
import { StyleSchemaValuesHandler, numberRangeSpec, integerRangeSpec, StyleSchemaValuesItems, transformFieldSpecs, StyleSchemaValuesTransformOpacityColorValues, type StyleSchemaFieldSpec, type StyleSchemaRangeSpec } from "./values";

/** 过渡值的校验结果。 */
interface StyleSchemaTransitionValue {
  properties: string[];
  duration: number;
  delay: number;
  easing: string;
}

var pixelLengthRange: StyleSchemaRangeSpec;
var percentLengthRange: StyleSchemaRangeSpec;
var transitionDurationRange: StyleSchemaRangeSpec;
var transitionDelayRange: StyleSchemaRangeSpec;
var range200To10000: StyleSchemaRangeSpec;
var range0To5000: StyleSchemaRangeSpec;
var integerRange1To1000: StyleSchemaRangeSpec;
var range0To100: StyleSchemaRangeSpec;
function validateStyleFields(
  fieldDefinitions: readonly StyleSchemaFieldSpec[],
  styleObject?: unknown,
): Record<string, number> | undefined {
  if (!isStyleObject(styleObject)) return;
  let value: Record<string, number> = Object.create(null),
    index = 0;
  for (let fieldDefinition of fieldDefinitions) {
    if (!StyleSchemaColorAndFontCall(styleObject, fieldDefinition.field))
      continue;
    let fieldValue = validateStyleNumber(
      fieldDefinition.cls,
      styleObject[fieldDefinition.field],
    );
    if (fieldValue === undefined) return;
    value[fieldDefinition.field] = fieldValue;
    index += 1;
  }
  return index > 0 ? value : undefined;
}
function validateStyleLength(
  lengthValue?: unknown,
): { px: number } | { pct: number } | undefined {
  if (!isStyleObject(lengthValue)) return;
  let value = StyleSchemaColorAndFontCall(lengthValue, "px"),
    hasPercent = StyleSchemaColorAndFontCall(lengthValue, "pct");
  if (value === hasPercent) return;
  if (value) {
    let pixelValue = validateStyleNumber(
      pixelLengthRange,
      lengthValue.px,
    );
    return pixelValue === undefined
      ? undefined
      : {
          px: pixelValue,
        };
  }
  let percentValue = validateStyleNumber(
    percentLengthRange,
    lengthValue.pct,
  );
  return percentValue === undefined
    ? undefined
    : {
        pct: percentValue,
      };
}
function validateStyleTransition(
  transition?: unknown,
): StyleSchemaTransitionValue | undefined {
  if (!isStyleObject(transition)) return;
  let value: string[],
    properties: unknown = transition.properties;
  if (properties === undefined || properties === "all")
    value = [...StyleSchemaValuesTransformOpacityColorValues];
  else {
    let propertyNames: unknown[] = Array.isArray(properties)
      ? properties
      : [properties];
    if (
      propertyNames.length === 0 ||
      propertyNames.length >
        StyleSchemaValuesTransformOpacityColorValues.length
    )
      return;
    let items: string[] = [];
    for (let propertyName of propertyNames) {
      let validatedProperty = validateStyleEnum(
        StyleSchemaValuesTransformOpacityColorValues,
        propertyName,
      );
      if (validatedProperty === undefined) return;
      items.includes(validatedProperty) || items.push(validatedProperty);
    }
    value = items;
  }
  let duration = validateOptionalStyleNumber(
      transitionDurationRange,
      transition.duration,
      200,
    ),
    delay = validateOptionalStyleNumber(
      transitionDelayRange,
      transition.delay,
      0,
    ),
    easing =
      transition.easing === undefined
        ? "ease"
        : validateStyleEnum(
            StyleSchemaNodeTypesLinearEaseEaseInValues,
            transition.easing,
          );
  if (!(duration === undefined || delay === undefined || easing === undefined))
    return {
      properties: value,
      duration: duration,
      delay: delay,
      easing: easing,
    };
}
function validateStyleValue(
  propertyName: string,
  propertyValue?: unknown,
  nodeType?: string,
): unknown {
  let value = getPropertyValidationClass(
    propertyName,
    nodeType,
  );
  switch (value.kind) {
    case "len":
    case "num":
    case "int":
      return validateStyleNumber(value, propertyValue);
    case "enum":
      return validateStyleEnum(value.values, propertyValue);
    case "color":
      return validateStyleColor(propertyValue);
    case "fontFamily":
      return validateFontFamily(propertyValue);
    case "shadow":
      return validateStyleShadows(
        propertyValue,
        value.spread,
        value.blur,
      );
    case "gradient":
      return validateStyleGradient(
        propertyValue,
        value.repeat === true,
      );
    case "filter":
      return validateStyleFields(StyleSchemaValuesItems, propertyValue);
    case "transform":
      return validateStyleFields(transformFieldSpecs, propertyValue);
    case "size":
      return validateStyleLength(propertyValue);
    case "transition":
      return validateStyleTransition(propertyValue);
    case "animation":
      return;
  }
}
export {
  transitionDurationRange,
  transitionDelayRange,
  range200To10000,
  range0To5000,
  integerRange1To1000,
  range0To100,
  pixelLengthRange,
  percentLengthRange,
  validateStyleFields,
  validateStyleLength,
  validateStyleTransition,
  validateStyleValue,
};
// 保留 install（spec 例外 ③ 跨模块调用：调用其他模块的 StyleSchemaValuesHandler、numberRangeSpec、integerRangeSpec）
export function installEditorStyleSchemaStructuredValues(): () => void {
  return () => {
    pixelLengthRange = StyleSchemaValuesHandler(
      0,
      4096,
    );
    percentLengthRange = numberRangeSpec(
      1,
      100,
    );
    transitionDurationRange = numberRangeSpec(
      0,
      5e3,
    );
    transitionDelayRange = numberRangeSpec(
      0,
      5e3,
    );
    range200To10000 = numberRangeSpec(
      200,
      1e4,
    );
    range0To5000 = numberRangeSpec(
      0,
      5e3,
    );
    integerRange1To1000 = integerRangeSpec(
      1,
      1e3,
      1,
    );
    range0To100 = numberRangeSpec(
      0,
      100,
    );
  };
}
