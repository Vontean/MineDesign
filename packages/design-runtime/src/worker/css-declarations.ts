/** CSS 声明文本的纯计算：解析、折叠 flex 简写、序列化与替换。不依赖 DOM。 */
export interface CssDeclaration {
  prop: string;
  value: string;
  text?: string;
  fresh?: boolean;
}
export interface ParsedCssDeclaration extends CssDeclaration {
  text: string;
}
export function parseCssDeclarations(
  css: string,
  ..._unusedArgs: unknown[]
): ParsedCssDeclaration[] {
  let declarations: ParsedCssDeclaration[] = [];
  let parenthesisDepth = 0;
  let quote = "";
  let declarationStart = 0;
  for (let index = 0; index <= css.length; index++) {
    let character = css[index];
    if (
      index === css.length ||
      (character === ";" && !parenthesisDepth && !quote)
    ) {
      let text = css.slice(declarationStart, index).trim();
      let colonIndex = text.indexOf(":");
      if (((declarationStart = index + 1), colonIndex > 0))
        declarations.push({
          prop: text.slice(0, colonIndex).trim().toLowerCase(),
          value: text.slice(colonIndex + 1).trim(),
          text: text,
        });
    } else if (quote) {
      if (character === quote) quote = "";
    } else if (character === '"' || character === "'") quote = character;
    else if (character === "(") parenthesisDepth++;
    else if (character === ")" && parenthesisDepth) parenthesisDepth--;
  }
  return declarations;
}
export const cssDeclarationMap = (
  declarations: string,
  ..._unusedArgs: unknown[]
): Map<string, string> =>
  new Map(
    parseCssDeclarations(declarations).map(
      (declaration: CssDeclaration, ..._unusedCallbackArgs: unknown[]): [string, string] => [
        declaration.prop,
        declaration.value,
      ],
    ),
  );
export const matchesCssDeclarations = (
  declarations: Map<string, string>,
  expectedDeclarations: Map<string, string>,
  seenProperties: Set<string>,
  ..._unusedArgs: unknown[]
): boolean => {
  if (!declarations.size) return false;
  for (let [propertyName, declaration] of declarations)
    if (expectedDeclarations.get(propertyName) !== declaration || seenProperties.has(propertyName)) return false;
  return true;
};
export const freshCssDeclaration = (
  property: string,
  cssValue: string,
  ..._unusedArgs: unknown[]
): CssDeclaration => ({
  prop: property,
  value: cssValue,
  fresh: true,
});
export function collapseFlexShorthand(
  declarations: CssDeclaration[],
  ..._unusedCollapseArgs: unknown[]
): CssDeclaration[] {
  let findDeclaration = (
    property: string,
    ..._unusedArgs: unknown[]
  ): CssDeclaration | undefined =>
    declarations.find(
      (declaration: CssDeclaration, ..._unusedCallbackArgs: unknown[]): boolean | undefined =>
        declaration.fresh && declaration.prop === property,
    );
  let flexGrow = findDeclaration("flex-grow");
  let flexShrink = findDeclaration("flex-shrink");
  let flexBasis = findDeclaration("flex-basis");
  if (
    flexGrow &&
    flexShrink &&
    flexBasis &&
    flexShrink.value === "1" &&
    flexBasis.value === "0%"
  ) {
    flexGrow.prop = "flex";
    declarations = declarations.filter(
      (declaration: CssDeclaration, ..._unusedCallbackArgs: unknown[]): boolean =>
        declaration !== flexShrink && declaration !== flexBasis,
    );
  }
  for (let declaration of declarations)
    if (declaration.fresh && declaration.prop === "flex")
      declaration.value = declaration.value.replace(/^(\d+(?:\.\d+)?) 1 0%$/, "$1");
  return declarations;
}
export const serializeCssDeclarations = (
  declarations: CssDeclaration[],
  ..._unusedArgs: unknown[]
): string =>
  declarations
    .map(
      (declaration: CssDeclaration, ..._unusedCallbackArgs: unknown[]): string | undefined =>
        declaration.fresh
          ? declaration.prop + ": " + declaration.value
          : declaration.text,
    )
    .join("; ");
export const kebabCaseCssProperty = (
  propertyName: string,
  ..._unusedArgs: unknown[]
): string =>
  String(propertyName)
    .replace(/^ms(?=[A-Z])/, "-ms")
    .replace(
      /[A-Z]/g,
      (character: string, ..._unusedCallbackArgs: unknown[]): string =>
        "-" + character.toLowerCase(),
    );
export const extractBackgroundUrl = (
  cssText: string,
  ..._unusedArgs: unknown[]
): string => {
  let urlStart = cssText.search(/url\(/i);
  if (urlStart < 0) return "";
  let text = "";
  for (let index = urlStart + 4; index < cssText.length; index++) {
    let character = cssText[index];
    if (text) {
      if (character === text) text = "";
    } else if (character === '"' || character === "'") text = character;
    else if (character === ")") return cssText.slice(urlStart, index + 1);
  }
  return "";
};
export function replaceCssDeclaration(
  cssText: string,
  propertyName: string,
  propertyValue: string,
  ..._unusedArgs: unknown[]
): string {
  let declarations = parseCssDeclarations(cssText);
  let replaced = false;
  let items: string[] = [];
  for (let declaration of declarations)
    if (declaration.prop !== propertyName) items.push(declaration.text);
    else if (!replaced) {
      items.push(propertyName + ": " + propertyValue);
      replaced = true;
    }
  if (!replaced) items.push(propertyName + ": " + propertyValue);
  return items.join("; ");
}
