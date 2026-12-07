/** Restored application module; prepare first, initialize in original order. */
/** 模板表达式可读取的作用域：按属性路径逐级取值。 */
export type TemplateScope = Readonly<Record<string, unknown>>;
// 路径上的中间值可能是任意类型；?. 读取原始值的属性只会得到 undefined 或原型属性，与原逻辑一致
type PathValue = Readonly<Record<string, unknown>> | null | undefined;

const EditorTemplateExpressionsAZaZAZaZPattern = /^[A-Za-z_$][A-Za-z0-9_$]*/;
const EditorTemplateExpressionsPattern = /^-?\d+(\.\d+)?$/;
function evaluateTemplateExpression(
  scope?: TemplateScope,
  expression?: unknown,
): unknown {
  let value = String(expression).trim();
  if (!value) return;
  if (
    value[0] === "(" &&
    value[value.length - 1] === ")" &&
    hasOuterExpressionParentheses(value)
  )
    return evaluateTemplateExpression(scope, value.slice(1, -1));
  let comparison = findExpressionComparison(value);
  if (comparison) {
    let leftValue = evaluateTemplateExpression(
        scope,
        value.slice(0, comparison.index),
      ),
      rightValue = evaluateTemplateExpression(
        scope,
        value.slice(comparison.index + comparison.op.length),
      );
    switch (comparison.op) {
      case "===":
        return leftValue === rightValue;
      case "!==":
        return leftValue !== rightValue;
      case "==":
        return leftValue == rightValue;
      default:
        return leftValue != rightValue;
    }
  }
  if (value[0] === "!")
    return !evaluateTemplateExpression(scope, value.slice(1));
  if (value === "true") return true;
  if (value === "false") return false;
  if (value === "null") return null;
  if (value !== "undefined")
    return EditorTemplateExpressionsPattern.test(value)
      ? Number(value)
      : value.length >= 2 &&
          (value[0] === '"' || value[0] === "'") &&
          value[value.length - 1] === value[0]
        ? value.slice(1, -1)
        : resolveExpressionPath(scope, value);
}
function hasOuterExpressionParentheses(items: string) {
  let index = 0;
  for (let position = 0; position < items.length - 1; position++)
    if (items[position] === "(") index++;
    else if (items[position] === ")" && (index--, index === 0)) return false;
  return true;
}
function findExpressionComparison(items: string) {
  let index = 0;
  for (let position = 0; position < items.length; position++) {
    let value = items[position];
    if (value === "[" || value === "(") index++;
    else if (value === "]" || value === ")") index--;
    else if (
      index === 0 &&
      (value === "=" || value === "!") &&
      items[position + 1] === "="
    ) {
      if (
        (position > 0 &&
          (items[position - 1] === "=" || items[position - 1] === "!")) ||
        !items.slice(0, position).trim()
      )
        continue;
      let operator =
        items[position + 2] === "=" ? value + "==" : value + "=";
      return {
        index: position,
        op: operator,
      };
    }
  }
  return null;
}
function resolveExpressionPath(scope: TemplateScope | undefined, items: string): unknown {
  let value = items.match(EditorTemplateExpressionsAZaZAZaZPattern);
  if (!value) return;
  let resolvedValue: unknown = scope?.[value[0]],
    length = value[0].length;
  for (; length < items.length; )
    if (items[length] === ".") {
      let pathSegment =
        items
          .slice(length + 1)
          .match(EditorTemplateExpressionsAZaZAZaZPattern) ||
        items.slice(length + 1).match(/^\d+/);
      if (!pathSegment) return;
      // 见 PathValue 的说明
      resolvedValue = (resolvedValue as PathValue)?.[pathSegment[0]];
      length += 1 + pathSegment[0].length;
    } else if (items[length] === "[") {
      let count = 1,
        bracketEnd = length + 1;
      for (; bracketEnd < items.length && count > 0; ) {
        if (items[bracketEnd] === "[") count++;
        else if (items[bracketEnd] === "]" && (count--, count === 0)) break;
        bracketEnd++;
      }
      if (count !== 0) return;
      let indexExpression = evaluateTemplateExpression(
        scope,
        items.slice(length + 1, bracketEnd),
      );
      // 见 PathValue 的说明；索引按属性键使用，与原逻辑一致
      resolvedValue = (resolvedValue as PathValue)?.[indexExpression as string];
      length = bracketEnd + 1;
    } else return;
  return resolvedValue;
}
export {
  EditorTemplateExpressionsAZaZAZaZPattern,
  EditorTemplateExpressionsPattern,
  evaluateTemplateExpression,
  findExpressionComparison,
  hasOuterExpressionParentheses,
  resolveExpressionPath,
};
