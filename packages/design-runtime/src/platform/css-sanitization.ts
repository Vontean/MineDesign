/** Restored application module; prepare first, initialize in original order. */
import {
  type Dynamic,
} from "../runtime-types";

const PlatformCssSanitizationExpressionImagePattern: Dynamic =
  /[;{}\\@<>]|\/\*|url\s*\(|expression\s*\(|image(-set)?\s*\(|element\s*\(|cross-fade\s*\(|paint\s*\(|[\r\n]/i;
function sanitizeCssDisplayValue(
  cssValue?: string,
  propertyName?: Dynamic,
): Dynamic {
  if (typeof cssValue != "string") return "transparent";
  let trimmedValue: Dynamic = cssValue.trim();
  return trimmedValue.length === 0 ||
    trimmedValue.length > 512 ||
    PlatformCssSanitizationExpressionImagePattern.test(trimmedValue) ||
    (typeof CSS !== "undefined" &&
      typeof CSS.supports == "function" &&
      !CSS.supports(propertyName, trimmedValue))
    ? "transparent"
    : trimmedValue;
}
function sanitizeCssColor(cssColor?: string): Dynamic {
  return sanitizeCssDisplayValue(cssColor, "color");
}
function sanitizeCssBackground(cssBackground?: string): Dynamic {
  return sanitizeCssDisplayValue(cssBackground, "background");
}
export {
  PlatformCssSanitizationExpressionImagePattern,
  sanitizeCssBackground,
  sanitizeCssColor,
  sanitizeCssDisplayValue,
};
