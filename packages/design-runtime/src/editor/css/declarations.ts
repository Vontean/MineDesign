/** Restored application module; prepare first, initialize in original order. */
import type { StyleDeclaration } from "../../contracts/editor-model";
import { camelToKebabCss } from "../html/tag-normalization";

const CssDeclarationsAZaZPattern = /^-?[A-Za-z_][\w-]*$/;
const CssDeclarationsBehaviorMozBindingPattern = /^(?:behavior|-moz-binding)$|<\/?script|data-dc-script|<\/?x-dc|<\!--/i;
function normalizeCssProperty(property: string): string {
  return property.startsWith("--")
    ? property
    : CssDeclarationsAZaZPattern.test(property)
      ? camelToKebabCss(property).toLowerCase()
      : property.toLowerCase();
}
function isUnsafeCssProperty(property: string): boolean {
  return (
    CssDeclarationsBehaviorMozBindingPattern.test(property) ||
    CssDeclarationsBehaviorMozBindingPattern.test(normalizeCssProperty(property))
  );
}
function splitCssTokens(css: string, separator: string): string[] {
  let tokens: string[] = [],
    parenDepth = 0,
    braceDepth = 0,
    quoteChar: string | null = null,
    text = "";
  for (let position = 0; position < css.length; position++) {
    let char = css[position];
    if (quoteChar) {
      text += char;
      char === quoteChar && css[position - 1] !== "\\" && (quoteChar = null);
      continue;
    }
    if (char === '"' || char === "'") {
      quoteChar = char;
      text += char;
      continue;
    }
    char === "("
      ? parenDepth++
      : char === ")"
        ? (parenDepth = Math.max(0, parenDepth - 1))
        : char === "{"
          ? braceDepth++
          : char === "}" && (braceDepth = Math.max(0, braceDepth - 1));
    if (char === separator && parenDepth === 0 && braceDepth === 0) {
      tokens.push(text);
      text = "";
      continue;
    }
    text += char;
  }
  tokens.push(text);
  return tokens;
}
function parseStyleDeclarations(style?: string | null): StyleDeclaration[] {
  if (!style) return [];
  let declarations: StyleDeclaration[] = [];
  for (let part of splitCssTokens(style, ";")) {
    let trimmed = part.trim();
    if (!trimmed) continue;
    let colonIndex = trimmed.indexOf(":");
    if (colonIndex <= 0) continue;
    let propName = trimmed.slice(0, colonIndex).trim(),
      propValue = trimmed.slice(colonIndex + 1).trim();
    !propName ||
      !propValue ||
      isUnsafeCssProperty(propName) ||
      declarations.push({
        prop: normalizeCssProperty(propName),
        value: propValue,
      });
  }
  return declarations;
}
function serializeStyleDeclarations(declarations: StyleDeclaration[]): string {
  return declarations
    .map((declaration: StyleDeclaration): string => `${declaration.prop}: ${declaration.value}`)
    .join("; ");
}
function getStyleProperty(style: string | null | undefined, property: string): string {
  let declarations: StyleDeclaration[] = parseStyleDeclarations(style),
    normalizedProperty = normalizeCssProperty(property);
  for (let index = declarations.length - 1; index >= 0; index--)
    if (declarations[index].prop === normalizedProperty)
      return declarations[index].value;
  return "";
}
export {
  CssDeclarationsAZaZPattern,
  CssDeclarationsBehaviorMozBindingPattern,
  getStyleProperty,
  isUnsafeCssProperty,
  normalizeCssProperty,
  parseStyleDeclarations,
  serializeStyleDeclarations,
  splitCssTokens,
};
