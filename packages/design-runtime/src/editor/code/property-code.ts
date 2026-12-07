import { uiMessage } from '@minedesign/contracts/ui-messages';
/** Restored application module; prepare first, initialize in original order. */
import { pausedChangesAnnouncement } from "../accessibility/announcements";
import { AccessibilityAnnouncerConstant, announce } from "../accessibility/announcer";
import { normalizeCssProperty, parseStyleDeclarations } from "../css/declarations";
import { reactInspectorAnnotation } from "../inspector/annotation";
import { InspectorClassTargetsDataDcDataScPattern } from "../inspector/class-targets";

/** 代码面板里的一条属性。 */
interface CodePropertyEntry {
  key: string;
  value: string;
}
/** 选区里共享的属性与混合的属性名。 */
interface SelectionCodeEntries {
  entries: CodePropertyEntry[];
  mixed: string[];
}
/** 代码面板解析结果。 */
type ParsedInspectorCode =
  | { ok: true; map: Map<string, string> }
  | { ok: false; line: number; message: string };
/** 读取代码面板需要的模型能力。 */
interface CodeSelectionModel {
  effectiveStyleAttr(tid: number): string;
  attributes(tid: number): Record<string, string | undefined>;
}

const CodePropertyCodeConstant = 2e3;
const CodePropertyCodeDiscardDelayMs = 1e3;
var CodePropertyCodeResolvedValue: number;
function getSelectionCodeEntries(
  model: CodeSelectionModel,
  tids: number[],
): SelectionCodeEntries {
  let perElementMaps: Map<string, string | undefined>[] = tids.map((tid: number): Map<string, string | undefined> => {
    let entries = new Map<string, string | undefined>();
    for (let declaration of parseStyleDeclarations(
      model.effectiveStyleAttr(tid),
    ))
      entries.set(declaration.prop, declaration.value);
    let attributes = model.attributes(tid);
    for (let [attributeName, attributeValue] of Object.entries(attributes))
      InspectorClassTargetsDataDcDataScPattern.test(attributeName) ||
        entries.set("@" + attributeName, attributeValue);
    return entries;
  });
  if (perElementMaps.length === 0)
    return {
      entries: [],
      mixed: [],
    };
  let firstMap = perElementMaps[0],
    sharedEntries: CodePropertyEntry[] = [],
    mixedKeys: string[] = [],
    allKeys = new Set<string>();
  for (let map of perElementMaps)
    for (let key of map.keys()) allKeys.add(key);
  let orderedKeys: string[] = [
    ...firstMap.keys(),
    ...[...allKeys].filter((key: string): boolean => !firstMap.has(key)),
  ].sort(
    (key: string, otherKey: string): number =>
      Number(key.startsWith("@")) - Number(otherKey.startsWith("@")),
  );
  for (let key of orderedKeys) {
    let values: Array<string | undefined> = perElementMaps.map(
      (map: Map<string, string | undefined>): string | undefined => map.get(key),
    );
    values.every(
      (entryValue: string | undefined): boolean =>
        entryValue !== undefined && entryValue === values[0],
    )
      // 上面的 every 检查保证首个值存在。
      ? sharedEntries.push({
          key: key,
          value: values[0]!,
        })
      : mixedKeys.push(key);
  }
  return {
    entries: sharedEntries,
    mixed: mixedKeys,
  };
}
function serializeSelectionCode(entries: CodePropertyEntry[], mixedKeys: string[]): string {
  let styleEntries: CodePropertyEntry[] = entries.filter(
      (entry: CodePropertyEntry): boolean => !entry.key.startsWith("@"),
    ),
    attributeEntries: CodePropertyEntry[] = entries.filter(
      (entry: CodePropertyEntry): boolean => entry.key.startsWith("@"),
    ),
    lines: string[] = [];
  for (let entry of styleEntries)
    lines.push(entry.key + ": " + entry.value + ";");
  for (let mixedKey of mixedKeys.filter(
    (key: string): boolean => !key.startsWith("@"),
  ))
    lines.push("// " + mixedKey + ": (mixed)");
  if (
    attributeEntries.length > 0 ||
    mixedKeys.some((key: string): boolean => key.startsWith("@"))
  ) {
    lines.length > 0 && lines.push("");
    for (let entry of attributeEntries)
      lines.push(entry.key + ": " + entry.value);
    for (let mixedKey of mixedKeys.filter(
      (key: string): boolean => key.startsWith("@"),
    ))
      lines.push("// " + mixedKey + ": (mixed)");
  }
  return lines.join(`
`);
}
function selectionCodeText(model: CodeSelectionModel, tids: number[]): string {
  let selection = getSelectionCodeEntries(model, tids);
  return serializeSelectionCode(selection.entries, selection.mixed);
}
function focusPropertyCodeLine(textarea: HTMLTextAreaElement, property: string): void {
  let lines = textarea.value.split(`
`),
    lineIndex = lines.findIndex(
      (line: string): boolean =>
        line.trimStart().startsWith(property + ":"),
    );
  if (lineIndex < 0) return;
  let currentLine = lines[lineIndex],
    lineStart = lines
      .slice(0, lineIndex)
      .reduce(
        (offset: number, previousLine: string): number =>
          offset + previousLine.length + 1,
        0,
      ),
    afterColon = currentLine.slice(
      currentLine.indexOf(property + ":") + property.length + 1,
    );
  textarea.setSelectionRange(
    lineStart + currentLine.length - afterColon.trimStart().length,
    lineStart + currentLine.length,
  );
  let parentElement = textarea.parentElement;
  parentElement &&
    (parentElement.scrollTop = Math.max(
      0,
      textarea.offsetTop -
        parentElement.offsetTop +
        (lineStart / Math.max(1, textarea.value.length)) * textarea.offsetHeight -
        parentElement.clientHeight / 2,
    ));
}
function parseInspectorCode(code: string): ParsedInspectorCode {
  let entries = new Map<string, string>(),
    lines = code.split(`
`);
  for (let index = 0; index < lines.length; index++) {
    let lineText = lines[index].trim();
    if (lineText === "" || lineText.startsWith("//")) continue;
    if (lineText.startsWith("/*")) {
      if (lineText.endsWith("*/")) continue;
      return {
        ok: false,
        line: index + 1,
        get message() { return uiMessage("inspector.propertyCode.unterminatedComment"); },
      };
    }
    lineText.endsWith(";") && (lineText = lineText.slice(0, -1).trimEnd());
    let match = lineText.startsWith("@")
      ? (/^(@[A-Za-z_][\w-]*(?::[A-Za-z_][\w-]*)*?)\s*:(?=\s|$)\s*([\s\S]*)$/.exec(
          lineText,
        ) ?? /^(@[A-Za-z_][\w-]*)\s*:\s*([\s\S]*)$/.exec(lineText))
      : /^(-{0,2}[A-Za-z_][\w-]*)\s*:\s*([\s\S]*)$/.exec(lineText);
    if (!match)
      return {
        ok: false,
        line: index + 1,
        get message() { return uiMessage("inspector.propertyCode.expectedNameValue"); },
      };
    let property = match[1].startsWith("@")
        ? match[1]
        : normalizeCssProperty(match[1]),
      valueText = match[2].trim();
    if (valueText === "" && !property.startsWith("@"))
      return {
        ok: false,
        line: index + 1,
        get message() { return uiMessage("inspector.propertyCode.missingValue"); },
      };
    if (!property.startsWith("@")) {
      let parenDepth = 0,
        quoteChar: string | null = null,
        text = "",
        flag = true;
      for (let charIndex = 0; charIndex < valueText.length; charIndex++) {
        let char = valueText[charIndex];
        if (quoteChar) {
          char === quoteChar && (quoteChar = null);
          continue;
        }
        if (flag && char === "{" && valueText[charIndex + 1] === "{") {
          let closeIndex = valueText.indexOf("}}", charIndex + 3);
          flag = closeIndex >= 0;
          if (flag) {
            let expression = valueText.slice(charIndex + 2, closeIndex);
            if (expression.replace(/"[^"]*"|'[^']*'/g, "").includes(";"))
              return {
                ok: false,
                line: index + 1,
                get message() { return uiMessage("inspector.propertyCode.unexpected"); },
              };
            text += expression;
            charIndex = closeIndex + 1;
            continue;
          }
        }
        if (char === '"' || char === "'") quoteChar = char;
        else if (char === "(") parenDepth++;
        else if (char === ")") parenDepth--;
        else if (
          parenDepth === 0 &&
          (char === "{" || char === "}" || char === ";")
        )
          return {
            ok: false,
            line: index + 1,
            message: uiMessage("inspector.propertyCode.unexpected2") + char,
          };
        if (parenDepth < 0)
          return {
            ok: false,
            line: index + 1,
            get message() { return uiMessage("inspector.propertyCode.unbalanced"); },
          };
      }
      if (parenDepth !== 0 || quoteChar)
        return {
          ok: false,
          line: index + 1,
          get message() { return uiMessage("inspector.propertyCode.unbalancedOrQuote"); },
        };
      if (/[{}]/.test(valueText)) {
        let probe = parseStyleDeclarations(
          "--a: " + valueText + "; --b: 0",
        );
        if (probe.length !== 2 || probe[0].value !== valueText) {
          let hasUnbalancedQuote = (quote: string): boolean =>
              text.split(quote).length % 2 === 0,
            isUnbalanced =
              hasUnbalancedQuote("'") ||
              hasUnbalancedQuote('"') ||
              text.split("(").length !== text.split(")").length;
          return {
            ok: false,
            line: index + 1,
            message: isUnbalanced ? uiMessage("inspector.propertyCode.unbalancedOrQuote2") : uiMessage("inspector.propertyCode.unexpected3"),
          };
        }
      }
    }
    if (entries.has(property))
      return {
        ok: false,
        line: index + 1,
        message: uiMessage("inspector.propertyCode.duplicate") + property,
      };
    entries.set(property, valueText);
  }
  return {
    ok: true,
    map: entries,
  };
}
function useCodeErrorAnnouncement(
  errorAnnouncement: string | undefined,
  codeText: string,
): void {
  let lastAnnouncedRef: { current: string | undefined } = (0, reactInspectorAnnotation.useRef)(
    undefined,
  );
  (0, reactInspectorAnnotation.useEffect)((): void | (() => void) => {
    errorAnnouncement === undefined && (lastAnnouncedRef.current = undefined);
    if (errorAnnouncement === undefined || errorAnnouncement === lastAnnouncedRef.current) return;
    let timer = (window).setTimeout((): void => {
      lastAnnouncedRef.current = errorAnnouncement;
      announce(pausedChangesAnnouncement(errorAnnouncement));
    }, CodePropertyCodeConstant);
    return (): void => (window).clearTimeout(timer);
  }, [errorAnnouncement, codeText]);
}
export {
  CodePropertyCodeConstant,
  CodePropertyCodeDiscardDelayMs,
  CodePropertyCodeResolvedValue,
  focusPropertyCodeLine,
  getSelectionCodeEntries,
  parseInspectorCode,
  selectionCodeText,
  serializeSelectionCode,
  useCodeErrorAnnouncement,
};
// 保留 install（spec 例外 ② 跨模块读取：读取其他模块的 AccessibilityAnnouncerConstant）
export function installEditorCodePropertyCode(): () => void {
  return () => {
    CodePropertyCodeResolvedValue =
      AccessibilityAnnouncerConstant + 250;
  };
}
