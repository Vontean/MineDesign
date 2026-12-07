/** Restored application module; prepare first, initialize in original order. */
import type { StyleDeclaration } from "../../contracts/editor-model";
import { normalizeCssProperty, parseStyleDeclarations, serializeStyleDeclarations, splitCssTokens } from "./declarations";
import { classifyStyleValue, parseCssNumber } from "./values";

const CssShorthandTopRightBottomValues = ["top", "right", "bottom", "left"];
const CssShorthandTopLeftTopRightBottomRightValues = [
  "top-left",
  "top-right",
  "bottom-right",
  "bottom-left",
];
const CssShorthandNoneHiddenDottedSet = new Set([
  "none",
  "hidden",
  "dotted",
  "dashed",
  "solid",
  "double",
  "groove",
  "ridge",
  "inset",
  "outset",
]);
const CssShorthandBorderBorderWidthBorderStyleSet = new Set([
  "border",
  "border-width",
  "border-style",
  "border-color",
  "border-radius",
]);
var CssShorthandTextDecorationLineTextDecorationStyleTextDecorationColorConfig: Record<string, string[]>;
function expandCssSides(sides: string[]): string[] | null {
  if (sides.length === 0 || sides.length > 4) return null;
  let [top, right = top, bottom = top, left = right]: string[] =
    sides;
  return [top, right, bottom, left];
}
function expandCssShorthand(declaration: StyleDeclaration): StyleDeclaration[] | null {
  let { prop: prop, value: cssValue }: StyleDeclaration = declaration;
  if (classifyStyleValue(cssValue).kind !== "literal") return null;
  let tokens: string[] = splitCssTokens(cssValue, " ")
    .map((token: string): string => token.trim())
    .filter(Boolean);
  switch (prop) {
    case "margin":
    case "padding":
    case "inset": {
      let sides: string[] | null = expandCssSides(tokens);
      if (!sides) return null;
      let propPrefix = prop === "inset" ? "" : `${prop}-`;
      return CssShorthandTopRightBottomValues.map(
        (side: string, index: number): StyleDeclaration => ({
          prop: prop === "inset" ? side : `${propPrefix}${side}`,
          value: sides[index],
        }),
      );
    }
    case "border-width": {
      if (tokens.length < 2) return null;
      let sides: string[] | null = expandCssSides(tokens);
      return sides
        ? CssShorthandTopRightBottomValues.map(
            (side: string, index: number): StyleDeclaration => ({
              prop: `border-${side}-width`,
              value: sides[index],
            }),
          )
        : null;
    }
    case "border-radius": {
      if (cssValue.includes("/") || tokens.length < 2) return null;
      let corners: string[] | null = expandCssSides(tokens);
      return corners
        ? CssShorthandTopLeftTopRightBottomRightValues.map(
            (corner: string, index: number): StyleDeclaration => ({
              prop: `border-${corner}-radius`,
              value: corners[index],
            }),
          )
        : null;
    }
    case "border": {
      let items: StyleDeclaration[] = [];
      for (let token of tokens)
        CssShorthandNoneHiddenDottedSet.has(token.toLowerCase())
          ? items.push({
              prop: "border-style",
              value: token,
            })
          : parseCssNumber(token) ||
              ["thin", "medium", "thick"].includes(token.toLowerCase())
            ? items.push({
                prop: "border-width",
                value: token,
              })
            : items.push({
                prop: "border-color",
                value: token,
              });
      return items.length ? items : null;
    }
    case "border-top":
    case "border-right":
    case "border-bottom":
    case "border-left": {
      let items: StyleDeclaration[] = [];
      for (let token of tokens)
        CssShorthandNoneHiddenDottedSet.has(token.toLowerCase())
          ? items.push({
              prop: `${prop}-style`,
              value: token,
            })
          : parseCssNumber(token) ||
              ["thin", "medium", "thick"].includes(token.toLowerCase())
            ? items.push({
                prop: `${prop}-width`,
                value: token,
              })
            : items.push({
                prop: `${prop}-color`,
                value: token,
              });
      return items.length ? items : null;
    }
    case "list-style": {
      let items: StyleDeclaration[] = [];
      for (let token of tokens) {
        let lowerToken = token.toLowerCase();
        lowerToken === "inside" || lowerToken === "outside"
          ? items.push({
              prop: "list-style-position",
              value: token,
            })
          : /^url\(/i.test(token)
            ? items.push({
                prop: "list-style-image",
                value: token,
              })
            : items.push({
                prop: "list-style-type",
                value: token,
              });
      }
      return items.length ? items : null;
    }
    case "text-decoration": {
      let lineKeywords = new Set([
          "none",
          "underline",
          "overline",
          "line-through",
        ]),
        styleKeywords = new Set([
          "solid",
          "double",
          "dotted",
          "dashed",
          "wavy",
        ]),
        lineParts: string[] = [],
        longhands: StyleDeclaration[] = [];
      for (let token of tokens) {
        let lowerToken = token.toLowerCase();
        lineKeywords.has(lowerToken)
          ? lineParts.push(lowerToken)
          : styleKeywords.has(lowerToken)
            ? longhands.push({
                prop: "text-decoration-style",
                value: token,
              })
            : parseCssNumber(token) ||
                lowerToken === "auto" ||
                lowerToken === "from-font"
              ? longhands.push({
                  prop: "text-decoration-thickness",
                  value: token,
                })
              : longhands.push({
                  prop: "text-decoration-color",
                  value: token,
                });
      }
      lineParts.length &&
        longhands.unshift({
          prop: "text-decoration-line",
          value: lineParts.join(" "),
        });
      return longhands.length ? longhands : null;
    }
    default:
      return null;
  }
}
function expandShorthandForProperty(
  styleText: string | null | undefined,
  property: string,
  includeBorderShorthands: boolean = false,
): string {
  property = normalizeCssProperty(property);
  let shorthands: string[] = (
    CssShorthandTextDecorationLineTextDecorationStyleTextDecorationColorConfig[
      property
    ] ?? []
  ).filter(
    (name: string): boolean =>
      includeBorderShorthands || !CssShorthandBorderBorderWidthBorderStyleSet.has(name),
  );
  if (shorthands.length === 0 || !styleText) return styleText ?? "";
  let declarations: StyleDeclaration[] = parseStyleDeclarations(styleText),
    hasExpanded = false;
  for (let shorthandName of shorthands)
    declarations.some((declaration: StyleDeclaration): boolean => declaration.prop === shorthandName) &&
      (declarations = declarations.flatMap((declaration: StyleDeclaration): StyleDeclaration[] => {
        if (declaration.prop !== shorthandName) return [declaration];
        let longhands = expandCssShorthand(declaration);
        longhands && (hasExpanded = true);
        return longhands ?? [declaration];
      }));
  return hasExpanded &&
    includeBorderShorthands &&
    !declarations.some((declaration: StyleDeclaration): boolean => declaration.prop === property)
    ? styleText
    : hasExpanded
      ? serializeStyleDeclarations(declarations)
      : styleText;
}
function expandCssDeclarations(declarations: StyleDeclaration[]): StyleDeclaration[] {
  let expanded: StyleDeclaration[] = [];
  for (let declaration of declarations) {
    let longhands = expandCssShorthand(declaration);
    longhands ? expanded.push(...longhands) : expanded.push(declaration);
  }
  return expanded;
}
export {
  CssShorthandBorderBorderWidthBorderStyleSet,
  CssShorthandNoneHiddenDottedSet,
  CssShorthandTextDecorationLineTextDecorationStyleTextDecorationColorConfig,
  CssShorthandTopLeftTopRightBottomRightValues,
  CssShorthandTopRightBottomValues,
  expandCssDeclarations,
  expandCssShorthand,
  expandCssSides,
  expandShorthandForProperty,
};
export function installEditorCssShorthand(): () => void {
  return () => {
    CssShorthandTextDecorationLineTextDecorationStyleTextDecorationColorConfig =
      {
        "text-decoration-line": ["text-decoration"],
        "text-decoration-style": ["text-decoration"],
        "text-decoration-color": ["text-decoration"],
        "text-decoration-thickness": ["text-decoration"],
        "border-width": ["border"],
        "border-style": ["border"],
        "border-color": ["border"],
        ...Object.fromEntries(
          ["top", "right", "bottom", "left"].flatMap(
            (side: string): Array<[string, string[]]> =>
              ["width", "style", "color"].map(
                (kind: string): [string, string[]] => [
                  `border-${side}-${kind}`,
                  ["border", `border-${kind}`, `border-${side}`],
                ],
              ),
          ),
        ),
        ...Object.fromEntries(
          CssShorthandTopLeftTopRightBottomRightValues.map(
            (corner: string): [string, string[]] => [
              `border-${corner}-radius`,
              ["border-radius"],
            ],
          ),
        ),
        "list-style-type": ["list-style"],
        "list-style-position": ["list-style"],
        "list-style-image": ["list-style"],
      };
  };
}
