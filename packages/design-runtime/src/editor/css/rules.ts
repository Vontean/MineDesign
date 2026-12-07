/** Restored application module; prepare first, initialize in original order. */
import { type Dynamic } from "../../runtime-types";
import type { StyleDeclaration, UtilityRule } from "../../contracts/editor-model";
import { getStyleProperty, parseStyleDeclarations } from "./declarations";
import { resolveCssVariable } from "./inheritance";

/** 一段规则在 CSS 文本中的范围。 */
interface CssRuleRange {
  start: number;
  end: number;
  only: boolean;
  cond?: boolean;
}
/** 一条声明在规则文本中的范围。 */
interface CssRuleDeclarationRange {
  prop: string;
  start: number;
  end: number;
}
/** 命中的一条属性及其来源规则。 */
interface CssRuleProperty {
  prop: string;
  value: string;
  important: boolean;
  rule: CssRuleRange;
  start: number;
  end: number;
}
/** 写回时的一条属性更新。 */
interface CssStyleUpdate {
  prop: string;
  value?: string | null;
}

const CssRulesNoneTransparentPattern = /^(none|transparent|initial|inherit|unset|revert)$/i;
function isUnescapedCharacter(text: string, index: number): boolean {
  let precedingIndex = index - 1;
  for (; precedingIndex >= 0 && text[precedingIndex] === "\\"; )
    precedingIndex--;
  return (index - 1 - precedingIndex) % 2 === 0;
}
function stripCssComments(css: string): string {
  let stripped = "",
    position = 0,
    quoteChar: string | null = null;
  for (; position < css.length; ) {
    let char = css[position];
    if (quoteChar) {
      stripped += char;
      char === quoteChar &&
        isUnescapedCharacter(css, position) &&
        (quoteChar = null);
      position++;
    } else if (char === '"' || char === "'") {
      quoteChar = char;
      stripped += char;
      position++;
    } else if (char === "/" && css[position + 1] === "*") {
      let commentEnd = css.indexOf("*/", position + 2);
      position = commentEnd === -1 ? css.length : commentEnd + 2;
    } else {
      stripped += char;
      position++;
    }
  }
  return stripped;
}
function parseUtilityClasses(css: string): UtilityRule[] {
  let strippedCss = stripCssComments(css),
    rules: UtilityRule[] = [],
    position = 0;
  for (; position < strippedCss.length; ) {
    let braceIndex = strippedCss.indexOf("{", position);
    if (braceIndex === -1) break;
    let semicolonIndex = strippedCss.indexOf(";", position);
    if (semicolonIndex !== -1 && semicolonIndex < braceIndex) {
      position = semicolonIndex + 1;
      continue;
    }
    let selectorList = strippedCss.slice(position, braceIndex).trim(),
      braceDepth = 1,
      bodyPosition = braceIndex + 1,
      quoteChar: string | null = null;
    for (; bodyPosition < strippedCss.length && braceDepth > 0; ) {
      let char = strippedCss[bodyPosition++];
      quoteChar
        ? char === quoteChar &&
          isUnescapedCharacter(strippedCss, bodyPosition - 1) &&
          (quoteChar = null)
        : char === '"' || char === "'"
          ? (quoteChar = char)
          : char === "{"
            ? braceDepth++
            : char === "}" && braceDepth--;
    }
    let ruleBody = strippedCss.slice(
      braceIndex + 1,
      braceDepth === 0 ? bodyPosition - 1 : bodyPosition,
    );
    position = bodyPosition;
    if (selectorList.startsWith("@")) continue;
    let decls: StyleDeclaration[] = parseStyleDeclarations(ruleBody);
    for (let selectorPart of selectorList.split(",")) {
      let selector = selectorPart.trim(),
        simpleMatch = /^\.(-?[_A-Za-z][\w-]*)$/.exec(selector);
      if (simpleMatch) {
        rules.push({
          className: simpleMatch[1],
          decls: decls,
        });
        continue;
      }
      let compoundMatch =
        /^\.(-?[_A-Za-z][\w-]*)\.(-?[_A-Za-z][\w-]*)$/.exec(selector);
      if (compoundMatch) {
        rules.push({
          className: compoundMatch[1],
          also: compoundMatch[2],
          decls: decls,
        });
        continue;
      }
      let descendantMatch =
        /^\.(-?[_A-Za-z][\w-]*)\s+\.(-?[_A-Za-z][\w-]*)$/.exec(selector);
      descendantMatch &&
        rules.push({
          parent: descendantMatch[1],
          className: descendantMatch[2],
          decls: decls,
        });
    }
  }
  return rules;
}
function findCssRules(css: string, selector: string | undefined): CssRuleRange[] {
  let ruleRanges: CssRuleRange[] = [],
    // 保持原实现：调用方都传选择器，缺失时与原来一样抛错。
    targetSelector = selector!.toLowerCase(),
    preludeText = "",
    braceDepth = 0,
    parenDepth = 0,
    bodyStart = -1,
    isTargetRule = false,
    isOnlyTarget = false,
    isConditionalBlock = false,
    quoteChar: string | null = null;
  for (let position = 0; position < css.length; position++) {
    let char = css[position];
    if (quoteChar) {
      char === quoteChar &&
        isUnescapedCharacter(css, position) &&
        (quoteChar = null);
      continue;
    }
    if (char === '"' || char === "'") {
      quoteChar = char;
      braceDepth === 0 && (preludeText += char);
      continue;
    }
    if (char === "/" && css[position + 1] === "*") {
      let commentEnd = css.indexOf("*/", position + 2);
      position = commentEnd === -1 ? css.length : commentEnd + 1;
      continue;
    }
    if (braceDepth === 0) {
      if (char === ";") preludeText = "";
      else if (char === "{") {
        let selectors: string[] = preludeText
          .trim()
          .split(",")
          .map((selectorText: string): string => selectorText.trim().toLowerCase());
        isTargetRule = !selectors[0].startsWith("@") && selectors.includes(targetSelector);
        isOnlyTarget = selectors.every(
          (selectorText: string) => selectorText === targetSelector || selectorText === "html",
        );
        let atRuleName = /^@(media|supports|layer|container)\b/i
            .exec(selectors[0])?.[1]
            ?.toLowerCase(),
          mediaConditions: string[] = [
            selectors[0].replace(/^@media\b/i, ""),
            ...selectors.slice(1),
          ].map((condition: string): string => condition.trim());
        isConditionalBlock =
          atRuleName !== undefined &&
          !(
            atRuleName === "media" &&
            mediaConditions.every(
              (condition: string) => /^(only\s+)?print\b/.test(condition),
            )
          );
        bodyStart = position + 1;
        braceDepth = 1;
        parenDepth = 0;
        preludeText = "";
      } else preludeText += char;
      continue;
    }
    if (char === "(") parenDepth++;
    else if (char === ")") parenDepth = Math.max(0, parenDepth - 1);
    else {
      if (parenDepth > 0) continue;
      if (char === "{") braceDepth++;
      else if (char === "}" && --braceDepth === 0) {
        if (isTargetRule)
          ruleRanges.push({
            start: bodyStart,
            end: position,
            only: isOnlyTarget,
          });
        else if (isConditionalBlock)
          for (let nestedRange of findCssRules(
            css.slice(bodyStart, position),
            selector,
          ))
            ruleRanges.push({
              start: nestedRange.start + bodyStart,
              end: nestedRange.end + bodyStart,
              only: false,
              cond: true,
            });
        isTargetRule = false;
      }
    }
  }
  braceDepth > 0 &&
    isTargetRule &&
    ruleRanges.push({
      start: bodyStart,
      end: css.length,
      only: isOnlyTarget,
    });
  return ruleRanges;
}
function stripCssNestedContent(css: string): boolean {
  let depth = 0,
    quoteChar: string | null = null,
    currentText = "";
  for (let position = 0; position < css.length; position++) {
    let char = css[position];
    if (quoteChar)
      char === quoteChar &&
        isUnescapedCharacter(css, position) &&
        (quoteChar = null);
    else if (char === '"' || char === "'") {
      quoteChar = char;
      depth === 0 && (currentText += char);
    } else if (char === "/" && css[position + 1] === "*") {
      let commentEnd = css.indexOf("*/", position + 2);
      if (commentEnd === -1) return true;
      position = commentEnd + 1;
    } else if (char === "{") {
      depth++;
      currentText = "";
    } else if (char === "}") {
      if (depth === 0) return true;
      depth--;
      currentText = "";
    } else depth === 0 && (currentText = char === ";" ? "" : currentText + char);
  }
  return depth > 0 || quoteChar !== null || currentText.trim() !== "";
}
function parseCssRuleDeclarations(css: string): CssRuleDeclarationRange[] {
  let declarations: CssRuleDeclarationRange[] = [],
    declarationStart = 0,
    parenDepth = 0,
    braceDepth = 0,
    quoteChar: string | null = null,
    pushDeclaration = (
      end: number,
      shouldRecord = true,
    ): void => {
      let declarationText = stripCssComments(css.slice(declarationStart, end)),
        colonIndex = declarationText.indexOf(":"),
        prop =
          colonIndex > 0 ? declarationText.slice(0, colonIndex).trim().toLowerCase() : "";
      shouldRecord &&
        /^-{0,2}[_a-z][\w-]*$/i.test(prop) &&
        declarationText.slice(colonIndex + 1).trim() &&
        declarations.push({
          prop: prop,
          start: declarationStart,
          end: end,
        });
      declarationStart = end;
    };
  for (let position = 0; position < css.length; position++) {
    let char = css[position];
    if (quoteChar)
      char === quoteChar &&
        isUnescapedCharacter(css, position) &&
        (quoteChar = null);
    else if (char === '"' || char === "'") quoteChar = char;
    else if (char === "/" && css[position + 1] === "*") {
      let commentEnd = css.indexOf("*/", position + 2);
      position = commentEnd === -1 ? css.length : commentEnd + 1;
    } else if (char === "(") parenDepth++;
    else if (char === ")") parenDepth = Math.max(0, parenDepth - 1);
    else {
      if (parenDepth > 0) continue;
      char === "{"
        ? braceDepth++
        : char === "}" && braceDepth > 0
          ? --braceDepth === 0 && pushDeclaration(position + 1, false)
          : char === ";" && braceDepth === 0 && pushDeclaration(position + 1);
    }
  }
  pushDeclaration(Math.max(declarationStart, css.trimEnd().length));
  return declarations;
}
function getCssRuleProperties(
  css: string,
  selector: string | undefined,
  props: string[],
): CssRuleProperty[] {
  let properties: CssRuleProperty[] = [];
  for (let rule of findCssRules(css, selector)) {
    let ruleText = css.slice(rule.start, rule.end);
    for (let declaration of parseCssRuleDeclarations(ruleText)) {
      if (!props.includes(declaration.prop)) continue;
      let declarationText = getStyleProperty(
          stripCssComments(ruleText.slice(declaration.start, declaration.end)).replace(
            /;\s*$/,
            "",
          ),
          declaration.prop,
        ),
        isImportant = /!\s*important\s*$/i.test(declarationText);
      properties.push({
        prop: declaration.prop,
        value: declarationText.replace(/\s*!\s*important\s*$/i, ""),
        important: isImportant,
        rule: rule,
        start: rule.start + declaration.start,
        end: rule.start + declaration.end,
      });
    }
  }
  return properties
    .filter((entry: CssRuleProperty) => !entry.important)
    .concat(properties.filter((entry: CssRuleProperty): boolean => entry.important));
}
function getUnconditionalCssDeclarations(
  css: string,
  selector: string,
  props: string[],
): StyleDeclaration[] {
  return getCssRuleProperties(
    css,
    selector,
    props.map((prop: string): string => prop.toLowerCase()),
  )
    .filter((entry: CssRuleProperty) => !entry.rule.cond)
    .map(
      (entry: CssRuleProperty): StyleDeclaration => ({
        prop: entry.prop,
        value: entry.value,
      }),
    );
}
// 返回类型留待 dc-editor-model 的布尔断言调整后改为 string。
function getCssRuleProperty(
  css: string,
  selector: string | undefined,
  prop: string,
): Dynamic {
  return (
    getCssRuleProperties(css, selector, [prop.toLowerCase()])
      .filter((entry: CssRuleProperty) => !entry.rule.cond)
      .at(-1)?.value ?? ""
  );
}
function updateCssRuleProperties(
  css: string,
  selector: string | undefined,
  updates: CssStyleUpdate[],
  propsToClear: string[] = updates.map((update: CssStyleUpdate): string => update.prop),
  shouldClearOverrides = true,
): string {
  let propList: string[] = [
      ...new Set(
        [
          ...propsToClear,
          ...updates.map((update: CssStyleUpdate): string => update.prop),
        ].map((prop: string): string => prop.toLowerCase()),
      ),
    ],
    readProperties = (): CssRuleProperty[] =>
      getCssRuleProperties(css, selector, propList),
    removeRanges = (ranges: Array<{ start: number; end: number }>): void => {
      for (let range of [...ranges].sort(
        (rangeA: { start: number; end: number }, rangeB: { start: number; end: number }): number =>
          rangeB.start - rangeA.start,
      ))
        css = css.slice(0, range.start) + css.slice(range.end);
    };
  for (let update of updates) {
    if (update.value == null || update.value === "") continue;
    let propLower = update.prop.toLowerCase(),
      existing = readProperties(),
      newDeclaration =
        propLower +
        ": " +
        update.value +
        (existing.some(
          (entry: CssRuleProperty): boolean => entry.important && !entry.rule.only,
        )
          ? " !important"
          : "") +
        ";",
      lastExisting = existing
        .filter((entry: CssRuleProperty) => entry.prop === propLower)
        .at(-1);
    if (
      lastExisting?.rule.only &&
      !lastExisting.important &&
      !existing.some(
        (entry: CssRuleProperty): boolean =>
          (!entry.rule.only || entry.important) &&
          existing.indexOf(entry) > existing.indexOf(lastExisting),
      )
    ) {
      if (lastExisting.value === update.value) continue;
      let existingText = css.slice(lastExisting.start, lastExisting.end),
        leadingSpace = /^(?:\s+|\/\*[\s\S]*?\*\/)*/.exec(existingText)![0];
      css =
        css.slice(0, lastExisting.start) +
        leadingSpace +
        newDeclaration +
        css.slice(lastExisting.end);
      continue;
    }
    removeRanges(
      existing.filter(
        (entry: CssRuleProperty): boolean =>
          entry.prop === propLower && entry.rule.only,
      ),
    );
    let lastRule = readProperties()
        .sort(
          (entryA: CssRuleProperty, entryB: CssRuleProperty): number =>
            entryA.start - entryB.start,
        )
        .at(-1)?.rule,
      targetRule = lastRule?.only
        ? lastRule
        : findCssRules(css, selector)
            .filter(
              (rule: CssRuleRange): boolean =>
                rule.only && rule.start > (lastRule?.end ?? -1),
            )
            .at(-1);
    if (!targetRule) {
      css +=
        (css.length === 0 || /\n\s*$/.test(css)
          ? ""
          : `
`) +
        selector +
        " { " +
        newDeclaration +
        ` }
`;
      continue;
    }
    let ruleText = css.slice(targetRule.start, targetRule.end),
      trailingSpace = /\s*$/.exec(ruleText)![0],
      ruleBody = ruleText.slice(0, ruleText.length - trailingSpace.length),
      trimmedBody = stripCssComments(ruleBody).trim(),
      separator = trimmedBody === "" || /[;}]$/.test(trimmedBody) ? " " : "; ";
    css =
      css.slice(0, targetRule.start) +
      ruleBody +
      separator +
      newDeclaration +
      (trailingSpace || " ") +
      css.slice(targetRule.end);
  }
  let removedProps: string[] = updates
    .filter(
      (update: CssStyleUpdate) => update.value == null || update.value === "",
    )
    .map((update: CssStyleUpdate): string => update.prop.toLowerCase());
  if (
    removedProps.length === 0 ||
    (removeRanges(
      readProperties().filter(
        (entry: CssRuleProperty): boolean =>
          removedProps.includes(entry.prop) && entry.rule.only,
      ),
    ),
    !shouldClearOverrides)
  )
    return css;
  let isSimpleValue = (cssValue: string): boolean => {
      let resolvedValue: string = /^var\(/i.test(cssValue)
        ? resolveCssVariable(css, selector, cssValue)
        : cssValue;
      return (
        resolvedValue !== "" &&
        !/\b(url|[\w-]*gradient|image-set|image|cross-fade|element|paint)\(/i.test(
          resolvedValue,
        )
      );
    },
    overrides = (overridingEntry: CssRuleProperty, targetEntry: CssRuleProperty): boolean =>
      (!targetEntry.important || overridingEntry.important) &&
      (overridingEntry.prop === targetEntry.prop ||
        overridingEntry.prop === "background" ||
        (targetEntry.prop === "background" && isSimpleValue(targetEntry.value)));
  for (let pass = 0; pass < 4; pass++) {
    let currentEntries = readProperties(),
      overridden: CssRuleProperty[] = removedProps.flatMap((prop: string): CssRuleProperty[] => {
        let lastForProp = currentEntries
          .filter((entry: CssRuleProperty) => entry.prop === prop)
          .at(-1);
        return lastForProp &&
          !lastForProp.rule.only &&
          !CssRulesNoneTransparentPattern.test(lastForProp.value) &&
          !currentEntries.some(
            (entry: CssRuleProperty): boolean =>
              entry.rule.only &&
              entry.start > lastForProp.start &&
              overrides(entry, lastForProp),
          )
          ? [lastForProp]
          : [];
      });
    if (overridden.length === 0) break;
    removeRanges(overridden);
  }
  return css;
}
export {
  CssRulesNoneTransparentPattern,
  findCssRules,
  getCssRuleProperties,
  getCssRuleProperty,
  getUnconditionalCssDeclarations,
  isUnescapedCharacter,
  parseCssRuleDeclarations,
  parseUtilityClasses,
  stripCssComments,
  stripCssNestedContent,
  updateCssRuleProperties,
};
