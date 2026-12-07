/** Restored application module; prepare first, initialize in original order. */
import type {
  StyleDeclaration,
  StyleDeclarationWithSource,
  UtilityRule,
} from "../../contracts/editor-model";
import { parseStyleDeclarations } from "./declarations";
import { getCssRuleProperty } from "./rules";
import { expandCssShorthand } from "./shorthand";

function resolveCssVariable(
  cssRules: string,
  selector: string | undefined,
  varExpression: string,
): string {
  let varMatch = /^var\(\s*(--[\w-]+)\s*(?:,\s*(.+))?\)$/s.exec(
    varExpression.trim(),
  );
  if (!varMatch) return "";
  for (let candidateSelector of [selector, "html", ":root"]) {
    let resolved = getCssRuleProperty(
      cssRules,
      candidateSelector,
      varMatch[1],
    );
    if (resolved && !/^var\(/i.test(resolved)) return resolved;
  }
  return varMatch[2]?.trim() ?? "";
}
function utilityClassSelector(rule: UtilityRule): string {
  return rule.parent !== undefined
    ? `.${rule.parent} .${rule.className}`
    : rule.also !== undefined
      ? `.${rule.className}.${rule.also}`
      : `.${rule.className}`;
}
function mergeAuthoredStyle(
  utilityRules: UtilityRule[],
  classNames: string[],
  styleText: string,
  parentClasses: Set<string>,
): StyleDeclarationWithSource[] {
  let authored: StyleDeclaration[] = parseStyleDeclarations(styleText);
  if (classNames.length === 0 || utilityRules.length === 0) return authored;
  let classSet = new Set(classNames),
    entries = new Map<string, StyleDeclarationWithSource>(),
    setProperty = (declaration: StyleDeclaration, selector?: string | undefined): void => {
      entries.delete(declaration.prop);
      entries.set(
        declaration.prop,
        selector === undefined
          ? {
              prop: declaration.prop,
              value: declaration.value,
            }
          : {
              prop: declaration.prop,
              value: declaration.value,
              selector: selector,
            },
      );
    };
  for (let rule of utilityRules)
    if (
      !(rule.parent !== undefined || rule.also !== undefined) &&
      classSet.has(rule.className)
    )
      for (let declaration of rule.decls)
        setProperty(declaration, utilityClassSelector(rule));
  for (let rule of utilityRules)
    if (classSet.has(rule.className)) {
      if (rule.also !== undefined) {
        if (!classSet.has(rule.also)) continue;
      } else if (rule.parent !== undefined) {
        if (!parentClasses || !parentClasses.has(rule.parent)) continue;
      } else continue;
      for (let declaration of rule.decls)
        setProperty(declaration, utilityClassSelector(rule));
    }
  for (let declaration of authored) setProperty(declaration);
  return [...entries.values()];
}
function getCssPropertySources(declarations: StyleDeclarationWithSource[]): Record<string, string> {
  let entries = new Map<string, string | undefined>(),
    recordSource = (prop: string, selector?: string): void => {
      entries.delete(prop);
      entries.set(prop, selector);
    };
  for (let declaration of declarations) {
    let expanded = expandCssShorthand(declaration);
    if (expanded) {
      recordSource(declaration.prop, declaration.selector);
      for (let longhand of expanded)
        recordSource(longhand.prop, declaration.selector);
    } else recordSource(declaration.prop, declaration.selector);
  }
  let sources: Record<string, string> = Object.create(null);
  for (let [prop, selector] of entries)
    selector !== undefined && (sources[prop] = selector);
  return sources;
}
export {
  getCssPropertySources,
  mergeAuthoredStyle,
  resolveCssVariable,
  utilityClassSelector,
};
