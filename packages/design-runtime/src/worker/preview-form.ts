/** 流式预览：识别未完成语句里的编辑形态与字符串字面量。纯文本计算，不触碰 DOM。 */
export type PreviewStep = [method: string, argument?: string | number];
export interface PreviewForm {
  method: string;
  at: number;
  steps: PreviewStep[] | null;
}
export interface StringLiteral {
  value: string;
  closed: boolean;
  end?: number;
}
export const quotedStringPattern = (
  captureGroupIndex: number,
  ..._unusedArgs: unknown[]
): string => `(['"])((?:\\\\.|(?!\\` + captureGroupIndex + ")[^\\\\\\n])*)\\" + captureGroupIndex;
export const PREVIEW_PATTERNS: Record<string, RegExp> = {
  assign: /^(?:(?:var|let|const)\s+)?(?:[A-Za-z_$][\w$]*\s*=\s*)?/,
  sel: new RegExp("^\\$\\(\\s*" + quotedStringPattern(1) + "\\s*\\)"),
  all: /^\$\(\s*\)/,
  me: /^(?:\$\.slide|slide)\b/,
  k: /^(?:k|\$k)\(\s*([\w\s,'"]*?)\s*\)/,
  file: new RegExp(
    "^(?:file|deck\\.slide)\\(\\s*" + quotedStringPattern(1) + "\\s*\\)",
  ),
  step: new RegExp(
    "^\\s*\\.(find|children|eq|first|last|parent|next|prev|closest|filter|not)\\(\\s*(?:" +
      quotedStringPattern(2) +
      "|(-?\\d+))?\\s*\\)",
  ),
  into: /^\s*\.(html|append|prepend|after|before)\(\s*(?=['"`])/,
  make: /^(?:\$|(?:deck\.)?add)\(\s*(?=['"`])/,
};
export const unescapeSelector = (
  selector: string,
  ..._unusedArgs: unknown[]
): string => selector.replace(/\\(.)/g, "$1");
export function parsePreviewForm(
  code: string,
  chainMode: boolean,
  ..._unusedPreviewFormArgs: unknown[]
): PreviewForm | null | undefined {
  let offset = (code.match(/^\s*/) || [""])[0].length;
  offset += (code.slice(offset).match(PREVIEW_PATTERNS.assign) || [""])[0]
    .length;
  let remaining = (..._unusedArgs: unknown[]): string =>
    code.slice(offset);
  let match: string[] | null;
  if ((match = remaining().match(PREVIEW_PATTERNS.make))) {
    let literalOffset = offset + match[0].length;
    let usesJquery = match[0][0] === "$";
    let literal = readStringLiteral(code, literalOffset);
    if (!literal) return null;
    let firstCharacter = (literal.value.match(/^\s*(\S)/) || [])[1];
    if (firstCharacter === undefined) return literal.closed ? null : undefined;
    if (!usesJquery || firstCharacter === "<")
      return {
        method: usesJquery ? "create" : "add",
        at: literalOffset,
        steps: null,
      };
  }
  let steps: PreviewStep[] = [];
  if (chainMode && remaining()[0] === ".") {
    steps.push(["prev"]);
    match = [""];
  } else if ((match = remaining().match(PREVIEW_PATTERNS.sel))) {
    let selectorLiteral = readStringLiteral(
      code,
      offset + match[0].indexOf(match[1]),
    );
    if (!selectorLiteral || !selectorLiteral.closed || /^\s*</.test(selectorLiteral.value)) return null;
    steps.push(["$", selectorLiteral.value]);
  } else if ((match = remaining().match(PREVIEW_PATTERNS.all)))
    steps.push(["files"]);
  else if ((match = remaining().match(PREVIEW_PATTERNS.me)))
    steps.push(["me"]);
  else if ((match = remaining().match(PREVIEW_PATTERNS.k)))
    steps.push(["k", match[1].replace(/['"]/g, " ")]);
  else if ((match = remaining().match(PREVIEW_PATTERNS.file)))
    steps.push(["file", unescapeSelector(match[2])]);
  else
    return code.length - offset < 80 &&
      /^[$\w.]*\(?\s*['"]?[^'"]*$/.test(remaining())
      ? undefined
      : null;
  offset += match[0].length;
  while ((match = remaining().match(PREVIEW_PATTERNS.step))) {
    steps.push([
      match[1],
      match[3] !== undefined
        ? unescapeSelector(match[3])
        : match[4] !== undefined
          ? +match[4]
          : undefined,
    ]);
    offset += match[0].length;
  }
  if ((match = remaining().match(PREVIEW_PATTERNS.into)))
    return {
      method: match[1],
      at: offset + match[0].length,
      steps: steps,
    };
  return /^\s*(?:\.\w*(?:\(\s*(?:['"][^'"\n]*|-?\d*)?\s*)?)?$/.test(
    remaining(),
  )
    ? undefined
    : null;
}
export function readStringLiteral(
  code: string,
  start: number,
  ..._unusedArgs: unknown[]
): StringLiteral | null {
  let quote = code[start];
  let escapes: Record<string, string> = {
    n: `
`,
    t: "\t",
    r: "\r",
    b: "\b",
    f: "\f",
    v: "\v",
    0: "\x00",
  };
  let literalText = "";
  for (let index = start + 1; index < code.length; index++) {
    let character = code[index];
    if (character === "\\") {
      let escapedCharacter = code[++index];
      if (escapedCharacter === undefined) break;
      if (escapedCharacter === "u" || escapedCharacter === "x") {
        let hexLength = escapedCharacter === "x" ? 2 : 4;
        let hexDigits = code.slice(index + 1, index + 1 + hexLength);
        if (code[index + 1] === "{") {
          let braceEnd = code.indexOf("}", index);
          if (braceEnd < 0) break;
          literalText += String.fromCodePoint(
            parseInt(code.slice(index + 2, braceEnd), 16) || 65533,
          );
          index = braceEnd;
          continue;
        }
        if (hexDigits.length < hexLength) break;
        literalText += String.fromCharCode(parseInt(hexDigits, 16) || 65533);
        index += hexLength;
        continue;
      }
      literalText +=
        escapedCharacter ===
        `
`
          ? ""
          : escapes[escapedCharacter] !== undefined
            ? escapes[escapedCharacter]
            : escapedCharacter;
      continue;
    }
    if (character === quote)
      return {
        value: literalText,
        closed: true,
        end: index,
      };
    if (quote === "`" && character === "$") {
      if (code[index + 1] === "{") return null;
      if (code[index + 1] === undefined) break;
    }
    if (
      quote !== "`" &&
      character ===
        `
`
    )
      return null;
    literalText += character;
  }
  return {
    value: literalText,
    closed: false,
  };
}
