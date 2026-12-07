/** 从设计系统源码里声明式地推断组件属性（类型、枚举选项、默认值）。 */

/** 已找到的 TypeScript 声明。 */
export interface TypeDeclaration {
  kind: "interface" | "type" | "const" | "enum";
  head: string;
  body: string;
}

/** 接口或对象类型里的一个成员。 */
export interface TypeMember {
  name: string;
  optional: boolean;
  type: string;
  doc: string;
}

/** 一个类型表达式解析后的可编辑形态。 */
export interface InferredType {
  kind: "enum" | "boolean" | "number" | "string";
  options?: string[];
  numeric?: boolean;
  withBool?: boolean;
  typeName?: string;
}

/** 推断过程中累积的类型线索。 */
export interface InferredTypeState {
  literals: string[];
  numeric: boolean;
  str: boolean;
  num: boolean;
  bool: boolean;
  node: boolean;
  other: boolean;
  unresolved: string[];
}

const ComponentsTypeInferenceLimit = 24;
const maxReferencedTypes = 32;
const maxMembersPerBody = 2e3;
const maxWorkUnits = 5e4;
const ComponentsTypeInferenceResolvedValue = 256 * 1024 * 1024;
const TYPE_INFERENCE_OVER_BUDGET = Symbol("over budget");
const maxReferenceDepth = 4;
const ComponentsTypeInferenceAZaZPattern = /^[A-Za-z_$][\w$]*$/;
const ComponentsTypeInferencePattern = /^(?:"([^"\\]*)"|'([^'\\]*)')$/;
const numberLiteralPattern = /^-?\d+(?:\.\d+)?$/;
const maxResolveDepth = 12;
const maxTemplateCombinations = 64;
const maxEnumOptions = 400;
const fewNumberLiteralsLimit = 3;
const ComponentsTypeInferenceSubscribers = new Set([
  "ReactElement",
  "JSX.Element",
  "Element",
  "HTMLElement",
  "ComponentType",
  "FC",
  "FunctionComponent",
  "ElementType",
  "Ref",
  "RefObject",
  "CSSProperties",
]);
const ComponentsTypeInferenceElementCache = new WeakMap<string[], Set<string>>();
const reservedPropNames = new Set([
  "ref",
  "key",
  "render",
  "style",
  "className",
  "id",
  "tabIndex",
  "role",
  "name",
  "form",
  "type",
  "value",
  "defaultValue",
  "suppressHydrationWarning",
]);

/** 最近一次类型推断使用的源码与解析器缓存。 */
var ComponentsTypeInferenceTextsRsConfig: { texts: string[]; rs: TypeDeclarationResolver } | null = null;
/** 最近一次推断是否因为工作量预算提前结束。 */
var typeInferenceIncomplete = false;
/** 把枚举文本按类型转换成数字或布尔；其他类型原样返回。 */
function convertInferredEnumValue(
  inferredType: { numeric?: boolean; withBool?: boolean },
  text: unknown,
): unknown {
  return inferredType.numeric === true
    ? Number(text)
    : inferredType.withBool === true && (text === "true" || text === "false")
      ? text === "true"
      : text;
}
/** 类型名是否是合法的 TypeScript 标识符且不超过 80 字符。 */
function isValidTypeDeclarationName(name: string) {
  return ComponentsTypeInferenceAZaZPattern.test(name) && name.length <= 80;
}
/** 从开括号位置跳到配对的闭括号之后；找不到配对时返回 -1。 */
function skipBalancedTypeExpression(source: string, start: number): number {
  let openChar = source[start],
    closeChar =
      openChar === "{" ? "}" : openChar === "(" ? ")" : openChar === "[" ? "]" : ">",
    depth = 0;
  for (let position = start; position < source.length; position++) {
    let char = source[position];
    if (char === '"' || char === "'" || char === "`") {
      let quote = char;
      for (position++; position < source.length && source[position] !== quote; ) {
        source[position] === "\\" && position++;
        position++;
      }
      continue;
    }
    if (char === "/" && source[position + 1] === "*") {
      let commentEnd = source.indexOf("*/", position + 2);
      if (commentEnd === -1) return -1;
      position = commentEnd + 1;
      continue;
    }
    if (char === "/" && source[position + 1] === "/") {
      let lineEnd = source.indexOf(
        `
`,
        position,
      );
      if (lineEnd === -1) return -1;
      position = lineEnd;
      continue;
    }
    if (char === openChar) depth++;
    else if (char === closeChar && (depth--, depth === 0)) return position + 1;
  }
  return -1;
}
/** 从成员起点找到它结束的分号或源码末尾。 */
function typeDeclarationEnd(source: string, start: number): number {
  let position = start;
  for (; position < source.length; ) {
    let char = source[position];
    if (char === ";") return position;
    if (char === "{" || char === "(" || char === "[") {
      let balancedEnd = skipBalancedTypeExpression(source, position);
      if (balancedEnd === -1) return source.length;
      position = balancedEnd;
      continue;
    }
    if (char === '"' || char === "'" || char === "`") {
      let quote = char;
      for (position++; position < source.length && source[position] !== quote; ) {
        source[position] === "\\" && position++;
        position++;
      }
      position++;
      continue;
    }
    if (char === "/" && source[position + 1] === "*") {
      let commentEnd = source.indexOf("*/", position + 2);
      position = commentEnd === -1 ? source.length : commentEnd + 2;
      continue;
    }
    if (char === "/" && source[position + 1] === "/") {
      let lineEnd = source.indexOf(
        `
`,
        position,
      );
      position = lineEnd === -1 ? source.length : lineEnd + 1;
      continue;
    }
    position++;
  }
  return source.length;
}
/** 在多份源码里查找某个名字的接口、类型别名、常量或枚举声明；没有则返回 null。 */
function findTypeDeclaration(texts: string[], name: string): TypeDeclaration | null {
  for (let text of texts)
    for (let kind of ["interface", "type", "const", "enum"] as const) {
      let searchFrom = 0,
        keywordPhrase = kind + " " + name;
      for (;;) {
        let matchIndex = text.indexOf(keywordPhrase, searchFrom);
        if (matchIndex === -1) break;
        searchFrom = matchIndex + keywordPhrase.length;
        let charBefore = matchIndex === 0 ? " " : (text[matchIndex - 1] ?? " "),
          charAfter = text[searchFrom] ?? " ";
        if (/[\w$]/.test(charBefore) || /[\w$]/.test(charAfter)) continue;
        if (kind === "interface" || kind === "enum") {
          let braceIndex = text.indexOf("{", searchFrom);
          if (braceIndex === -1) break;
          let bodyEnd = skipBalancedTypeExpression(text, braceIndex);
          if (bodyEnd === -1) break;
          return {
            kind: kind,
            head: text.slice(searchFrom, braceIndex),
            body: text.slice(braceIndex + 1, bodyEnd - 1),
          };
        }
        let headSource = text
            .slice(searchFrom)
            .replace(/^\s*(?:<[^=]*>\s*)?[=:]\s*/, ""),
          strippedLength = text.length - searchFrom - headSource.length,
          headStart = searchFrom + strippedLength,
          headEnd = typeDeclarationEnd(text, headStart);
        return {
          kind: kind,
          head: text.slice(headStart, headEnd),
          body: "",
        };
      }
    }
  return null;
}
/** 把对象类型体切成成员列表，附带可选标记与紧挨着的 JSDoc。 */
function tokenizeTypeExpression(source: string): TypeMember[] {
  let members: TypeMember[] = [],
    position = 0,
    pendingDoc = "";
  for (
    ;
    position < source.length && members.length < maxMembersPerBody;

  ) {
    let char = source[position];
    if (
      char === " " ||
      char ===
        `
` ||
      char === "	" ||
      char === "\r"
    ) {
      position++;
      continue;
    }
    if (char === "/" && source[position + 1] === "*") {
      let commentEnd = source.indexOf("*/", position + 2),
        comment = source.slice(
          position,
          commentEnd === -1 ? source.length : commentEnd + 2,
        );
      pendingDoc = comment.startsWith("/**") ? comment : "";
      position = commentEnd === -1 ? source.length : commentEnd + 2;
      continue;
    }
    if (char === "/" && source[position + 1] === "/") {
      let lineEnd = source.indexOf(
        `
`,
        position,
      );
      position = lineEnd === -1 ? source.length : lineEnd + 1;
      continue;
    }
    let memberEnd = typeDeclarationEnd(source, position),
      memberText = source.slice(position, memberEnd);
    position = memberEnd + 1;
    let memberMatch =
      /^\s*(?:readonly\s+)?(?:"([^"]+)"|'([^']+)'|([A-Za-z_$][\w$]*))(?:\s*(\?))?\s*:\s*([\s\S]+)$/.exec(
        memberText,
      );
    if (memberMatch !== null) {
      let memberName = memberMatch[1] ?? memberMatch[2] ?? memberMatch[3] ?? "";
      members.push({
        name: memberName,
        optional: memberMatch[4] !== undefined,
        type: (memberMatch[5] ?? "").trim(),
        doc: pendingDoc,
      });
    }
    pendingDoc = "";
  }
  return members;
}
/** 收集类型表达式头部引用的大写开头类型名，最多 32 个。 */
function typeExpressionReferences(source: string): string[] {
  let outerText = "",
    position = 0;
  for (; position < source.length; ) {
    if (source[position] === "{") {
      let blockEnd = skipBalancedTypeExpression(source, position);
      if (blockEnd === -1) break;
      position = blockEnd;
      continue;
    }
    outerText += source[position];
    position++;
  }
  let references: string[] = [],
    namePattern = /\b([A-Z][\w$]*)\b(\s*\[)?/g,
    match: RegExpExecArray | null;
  for (; (match = namePattern.exec(outerText)) !== null; ) {
    let typeName = match[1] ?? "";
    if (
      match[2] === undefined &&
      !(
        typeName === "Omit" ||
        typeName === "Pick" ||
        typeName === "Partial" ||
        typeName === "Required" ||
        typeName === "NonNullable" ||
        typeName === "Readonly" ||
        typeName === "React"
      ) &&
      (references.includes(typeName) || references.push(typeName),
      references.length >= maxReferencedTypes)
    )
      break;
  }
  return references;
}
/** 取出类型表达式里所有对象体的内部文本。 */
function typeObjectBodies(source: string): string[] {
  let bodies = [],
    position = 0;
  for (; position < source.length; ) {
    let char = source[position];
    if (char === "{") {
      let blockEnd = skipBalancedTypeExpression(source, position);
      if (blockEnd === -1) break;
      bodies.push(source.slice(position + 1, blockEnd - 1));
      position = blockEnd;
      continue;
    }
    if (char === "(" || char === "[") {
      position++;
      continue;
    }
    if (char === "<") {
      let angleEnd = skipBalancedTypeExpression(source, position);
      position = angleEnd === -1 ? source.length : angleEnd;
      continue;
    }
    position++;
  }
  return bodies;
}
/** 新建一份空的推断状态。 */
function createTypeInferenceState(): InferredTypeState {
  return {
    literals: [],
    numeric: true,
    str: false,
    num: false,
    bool: false,
    node: false,
    other: false,
    unresolved: [],
  };
}
/** 记录一个字面量；数字字面量以外会关闭 numeric。 */
function addInferredLiteral(
  state: InferredTypeState,
  literal: string,
  isQuoted = false,
): void {
  let literalSet = ComponentsTypeInferenceElementCache.get(
    state.literals,
  );
  literalSet === undefined &&
    ComponentsTypeInferenceElementCache.set(
      state.literals,
      (literalSet = new Set(state.literals)),
    );
  !(literalSet.size > maxEnumOptions) &&
    (literalSet.has(literal) || (literalSet.add(literal), state.literals.push(literal)),
    (isQuoted || !numberLiteralPattern.test(literal)) &&
      (state.numeric = false));
}
/** 把另一个推断结果合并进当前状态；null 表示无法识别。 */
function mergeInferredType(state: InferredTypeState, source: InferredType | null): void {
  if (source === null) {
    state.other = true;
    return;
  }
  if (source.kind === "enum") {
    let enumOptions = source.options ?? [];
    source.withBool === true && (state.bool = true);
    for (let literal of (source.withBool === true
      ? enumOptions.slice(2)
      : enumOptions) as string[])
      addInferredLiteral(state, literal);
    source.numeric !== true && (state.numeric = false);
  } else
    source.kind === "boolean"
      ? (state.bool = true)
      : source.kind === "number"
        ? (state.num = true)
        : ((state.str = true),
          source.typeName !== undefined &&
            state.unresolved.push(source.typeName));
}
/** 把字面量去重后组成枚举推断结果，纯数字时标记 numeric。 */
function inferredEnumType(literals: string[]): InferredType {
  let state: InferredType = {
    kind: "enum",
    options: [...new Set(literals)].slice(0, maxEnumOptions + 1),
  };
  state.options !== undefined &&
    state.options.length > 0 &&
    state.options.every(
      (literal: string): boolean =>
        numberLiteralPattern.test(literal),
    ) &&
    (state.numeric = true);
  return state;
}
/** 把 enum 声明的体转成枚举推断结果；无法解析时返回 null。 */
function inferDeclaredEnum(body: string): InferredType | null {
  let values: string[] = [],
    isNumeric = true,
    nextIndex = 0;
  for (let member of splitTypeExpression(
    stripTypeComments(body),
    ",",
  ) as string[]) {
    let memberMatch =
      /^\s*(?:"([^"]+)"|'([^']+)'|([A-Za-z_$][\w$]*))\s*(?:=([\s\S]*))?$/.exec(
        member.trim(),
      );
    if (memberMatch === null) continue;
    let initializer: string | undefined =
      memberMatch[4] === undefined ? undefined : memberMatch[4].trim() || undefined;
    if (initializer === undefined) {
      values.push(String(nextIndex++));
      continue;
    }
    let quotedInitializer = ComponentsTypeInferencePattern.exec(initializer);
    if (quotedInitializer !== null) {
      values.push(quotedInitializer[1] ?? quotedInitializer[2] ?? "");
      isNumeric = false;
      continue;
    }
    if (numberLiteralPattern.test(initializer)) {
      values.push(initializer);
      nextIndex = Number(initializer) + 1;
      continue;
    }
    return null;
  }
  if (values.length === 0) return null;
  let state: InferredType = {
    kind: "enum",
    options: values,
  };
  isNumeric && (state.numeric = true);
  return state;
}
/** 把数组类型还原成元素类型，元组还原成联合。 */
function normalizeArrayType(typeText: string): string {
  let unwrapped = unwrapTypeExpression(stripTypeComments(typeText)).replace(
    /^readonly\s+/,
    "",
  );
  if (unwrapped.startsWith("[") && unwrapped.endsWith("]"))
    return splitTypeExpression(unwrapped.slice(1, -1), ",").join(" | ");
  let arrayMatch = /^(?:ReadonlyArray|Array)\s*<([\s\S]*)>$/.exec(unwrapped);
  return arrayMatch !== null
    ? (arrayMatch[1] ?? "")
    : unwrapped.endsWith("[]")
      ? unwrapped.slice(0, -2)
      : unwrapped;
}
/** 去掉类型表达式里的块注释并修剪首尾空白。 */
function stripTypeComments(source: string): string {
  let kept = "",
    segmentStart = 0,
    position = 0;
  for (; position < source.length; ) {
    let char = source[position];
    if (char === '"' || char === "'" || char === "`") {
      for (position++; position < source.length && source[position] !== char; )
        position += source[position] === "\\" ? 2 : 1;
      position++;
      continue;
    }
    if (char === "/" && source[position + 1] === "*") {
      kept += source.slice(segmentStart, position);
      let commentEnd = source.indexOf("*/", position + 2);
      if (commentEnd === -1) return kept.trim();
      position = segmentStart = commentEnd + 2;
      continue;
    }
    position++;
  }
  return (kept + source.slice(segmentStart)).trim();
}
/** 去掉完全包住整个类型的多余圆括号，最多 8 层。 */
function unwrapTypeExpression(typeText: string): string {
  let inner = typeText.trim();
  for (
    let index = 0;
    index < 8 &&
    inner.startsWith("(") &&
    skipBalancedTypeExpression(inner, 0) === inner.length;
    index++
  )
    inner = inner.slice(1, -1).trim();
  return inner;
}
/** 生成不超过 40 字符的类型摘要。 */
function conciseTypeDescription(typeText: string): string {
  let collapsed = stripTypeComments(typeText).replace(/\s+/g, " ");
  return collapsed.length > 40 ? collapsed.slice(0, 37) + "\u2026" : collapsed;
}
/** 按顶层的分隔符拆分类型表达式，保留泛型、括号与字符串里的分隔符。 */
function splitTypeExpression(source: string, separator: string): string[] {
  let parts = [],
    depth = 0,
    partStart = 0,
    position = 0;
  for (; position < source.length; ) {
    let char = source[position];
    if (char === '"' || char === "'" || char === "`") {
      let quote = char;
      for (position++; position < source.length && source[position] !== quote; ) {
        source[position] === "\\" && position++;
        position++;
      }
      position++;
      continue;
    }
    char === "{" || char === "(" || char === "[" || char === "<"
      ? depth++
      : char === "}" || char === ")" || char === "]" || char === ">"
        ? (char === ">" && source[position - 1] === "=") || depth--
        : char === separator &&
          depth === 0 &&
          (parts.push(source.slice(partStart, position).trim()),
          (partStart = position + 1));
    position++;
  }
  parts.push(source.slice(partStart).trim());
  return parts.filter((part: string) => part !== "");
}
/** 解析 VariantProps<typeof X>["member"]，返回该成员的原始类型文本；不匹配时返回 null。 */
function inferVariantPropsType(typeText: string, resolver: TypeDeclarationResolver): string | null {
  let variantMatch =
    /VariantProps<typeof\s+([A-Za-z_$][\w$]*)>\s*\[\s*"([^"]+)"\s*\]/.exec(
      typeText,
    );
  if (variantMatch === null) return null;
  let declaration = resolver.decl(variantMatch[1] ?? "");
  if (declaration === null) return null;
  let variantName = variantMatch[2] ?? "";
  for (let head of resolver.heads(declaration.head))
    for (let member of resolver.members(head))
      if (member.name === variantName) return member.type;
  return null;
}
/** 读取 JSDoc 的 @default，并按推断类型转换成数字或布尔；没有可用默认值时返回 undefined。 */
function inferJSDocDefault(doc: string, source: InferredType): unknown {
  let match =
    /@default\s+(?:`([^`]*)`|"([^"]*)"|'([^']*)'|(\S+))/.exec(doc);
  if (match === null) return;
  let defaultText = (
    match[1] ??
    match[2] ??
    match[3] ??
    match[4] ??
    ""
  ).replace(/^["'`]|["'`]$/g, "");
  if (source.kind === "boolean")
    return defaultText === "true" ? true : defaultText === "false" ? false : undefined;
  if (source.kind === "number") {
    let numberValue = Number(defaultText);
    return Number.isFinite(numberValue) ? numberValue : undefined;
  }
  return source.kind === "enum"
    ? source.options?.includes(defaultText) !== true
      ? undefined
      : convertInferredEnumValue(source, defaultText)
    : defaultText;
}
/** 解析一份设计系统源码里的类型声明；带内存与工作量预算。 */
class TypeDeclarationResolver {
  constructor(texts: string[]) {
    this.texts = texts;
    this.textBytes = texts.reduce(
      (total: number, text: string): number => total + text.length,
      0,
    );
  }
  texts: string[];
  decls: Map<string, TypeDeclaration | null> = new Map();
  named: Map<string, InferredType | null> = new Map();
  busy = new Set<string>();
  textBytes: number;
  work = 0;
  scanned = 0;
  reuse(): this {
    this.work = 0;
    this.scanned = 0;
    this.busy.clear();
    this.named.clear();
    return this;
  }
  tick(units = 1): void {
    if ((this.work += units) > maxWorkUnits)
      throw TYPE_INFERENCE_OVER_BUDGET;
  }
  charge(chars: number): void {
    if ((this.scanned += chars) > ComponentsTypeInferenceResolvedValue)
      throw TYPE_INFERENCE_OVER_BUDGET;
  }
  headBodies: Map<string, string[]> = new Map();
  heads(headText: string): string[] {
    let entry = this.headBodies.get(headText);
    entry === undefined &&
      (this.charge(headText.length),
      (entry = typeObjectBodies(headText)),
      this.headBodies.set(headText, entry));
    this.tick();
    return entry;
  }
  bodies: Map<string, TypeMember[]> = new Map();
  members(bodyText: string): TypeMember[] {
    let entry = this.bodies.get(bodyText);
    entry === undefined &&
      (this.charge(bodyText.length),
      (entry = tokenizeTypeExpression(bodyText)),
      this.bodies.set(bodyText, entry));
    this.tick(1 + (entry.length >> 4));
    return entry;
  }
  decl(name: string): TypeDeclaration | null {
    let entry = this.decls.get(name);
    if (entry !== undefined) return entry;
    this.tick(25);
    this.charge(this.textBytes);
    let declaration = findTypeDeclaration(this.texts, name);
    this.decls.set(name, declaration);
    return declaration;
  }
  resolve(typeText: string, depth: number): InferredType | null {
    this.tick();
    let state = createTypeInferenceState();
    this.arms(typeText, depth, state);
    return this.control(state, typeText);
  }
  resolveName(name: string, depth: number): InferredType | null {
    let entry = this.named.get(name);
    if (entry !== undefined) return entry;
    if (this.busy.has(name) || depth > maxResolveDepth)
      return {
        kind: "string",
        typeName: name,
      };
    this.busy.add(name);
    let resolved: InferredType | null,
      declaration = this.decl(name);
    declaration === null
      ? (resolved = ComponentsTypeInferenceSubscribers.has(name)
          ? null
          : {
              kind: "string",
              typeName: name,
            })
      : declaration.kind === "type"
        ? ((resolved = this.resolve(declaration.head, depth + 1)),
          resolved !== null &&
            resolved.kind === "string" &&
            resolved.typeName !== undefined &&
            this.decl(resolved.typeName) === null &&
            (resolved = {
              kind: "string",
              typeName: name,
            }))
        : declaration.kind === "enum"
          ? (resolved = inferDeclaredEnum(declaration.body))
          : (resolved = null);
    this.busy.delete(name);
    this.named.set(name, resolved);
    return resolved;
  }
  arms(typeText: string, depth: number, state: InferredTypeState): void {
    this.charge(typeText.length);
    for (let arm of splitTypeExpression(
      stripTypeComments(typeText),
      "|",
    ) as string[]) {
      this.tick();
      this.charge(arm.length);
      let armText = unwrapTypeExpression(arm);
      if (
        armText === "" ||
        armText === "undefined" ||
        armText === "null" ||
        armText === "never"
      )
        continue;
      let quotedMatch = ComponentsTypeInferencePattern.exec(armText);
      if (quotedMatch !== null) {
        addInferredLiteral(state, quotedMatch[1] ?? quotedMatch[2] ?? "", true);
        continue;
      }
      if (numberLiteralPattern.test(armText)) {
        addInferredLiteral(state, armText);
        continue;
      }
      if (armText === "boolean" || armText === "true" || armText === "false") {
        state.bool = true;
        continue;
      }
      if (armText === "number") {
        state.num = true;
        continue;
      }
      if (armText === "string") {
        state.str = true;
        continue;
      }
      if (armText === "ReactNode" || armText === "React.ReactNode") {
        state.node = true;
        continue;
      }
      if (armText.startsWith("`") && armText.endsWith("`")) {
        let templateValues = this.template(armText.slice(1, -1), depth);
        if (templateValues === null) state.str = true;
        else
          for (let templateValue of templateValues as string[])
            addInferredLiteral(state, templateValue);
        continue;
      }
      let specialType = this.special(armText, depth);
      if (specialType !== undefined) {
        mergeInferredType(state, specialType);
        continue;
      }
      if (ComponentsTypeInferenceAZaZPattern.test(armText)) {
        mergeInferredType(state, this.resolveName(armText, depth));
        continue;
      }
      state.other = true;
    }
  }
  special(typeText: string, depth: number): InferredType | null | undefined {
    let genericMatch = /^([A-Za-z_$][\w$]*)\s*<([\s\S]*)>$/.exec(typeText);
    if (genericMatch !== null) {
      if (depth > maxResolveDepth) return null;
      let genericName = genericMatch[1] ?? "",
        genericArgs = splitTypeExpression(genericMatch[2] ?? "", ",");
      return genericName === "NonNullable" && genericArgs.length === 1
        ? this.resolve(genericArgs[0] ?? "", depth + 1)
        : (genericName === "Extract" || genericName === "Exclude") &&
            genericArgs.length === 2
          ? this.extract(
              genericName === "Extract",
              genericArgs[0] ?? "",
              genericArgs[1] ?? "",
              depth,
            )
          : null;
    }
    let variantType = inferVariantPropsType(typeText, this);
    if (variantType !== null) return this.resolve(variantType, depth + 1);
    let keyofMatch = /^keyof\s+(typeof\s+)?([A-Za-z_$][\w$]*)$/.exec(
      typeText,
    );
    if (keyofMatch !== null) {
      let keys = this.keysOf(
        keyofMatch[2] ?? "",
        keyofMatch[1] !== undefined,
        depth,
      );
      return keys === null ? null : inferredEnumType(keys);
    }
    let typeofIndexMatch =
      /^\(?\s*typeof\s+([A-Za-z_$][\w$]*)\s*\)?\s*\[\s*number\s*\]$/.exec(
        typeText,
      );
    if (typeofIndexMatch !== null) {
      let constDeclaration = this.decl(typeofIndexMatch[1] ?? "");
      return constDeclaration === null || constDeclaration.kind !== "const"
        ? null
        : (this.charge(constDeclaration.head.length),
          this.resolve(normalizeArrayType(constDeclaration.head), depth + 1));
    }
    let memberMatch =
      /^([A-Za-z_$][\w$]*)\s*\[\s*(?:"([^"]+)"|'([^']+)')\s*\]$/.exec(
        typeText,
      );
    if (memberMatch !== null) {
      let memberTypeText = this.memberType(
        memberMatch[1] ?? "",
        memberMatch[2] ?? memberMatch[3] ?? "",
        depth,
      );
      return memberTypeText === null ? null : this.resolve(memberTypeText, depth + 1);
    }
    if (typeText.startsWith("typeof ")) return null;
  }
  extract(
    isExtract: boolean,
    sourceText: string,
    filterText: string,
    depth: number,
  ): InferredType | null {
    let filterState = createTypeInferenceState();
    this.arms(filterText, depth + 1, filterState);
    let sourceState = createTypeInferenceState();
    this.arms(sourceText, depth + 1, sourceState);
    if (isExtract) {
      if (
        sourceState.literals.length === 0 &&
        !sourceState.str &&
        !sourceState.num &&
        !sourceState.bool &&
        filterState.literals.length > 0 &&
        !filterState.str
      )
        return inferredEnumType(filterState.literals);
      let extractedState: InferredTypeState = {
        ...createTypeInferenceState(),
        literals: filterState.str
          ? sourceState.literals
          : sourceState.literals.filter(
              (literal: string): boolean =>
                filterState.literals.includes(literal),
            ),
      };
      extractedState.numeric = extractedState.literals.every(
        (literal: string): boolean =>
          numberLiteralPattern.test(literal),
      );
      extractedState.str = sourceState.str && filterState.str;
      extractedState.num = sourceState.num && filterState.num;
      extractedState.bool = sourceState.bool && filterState.bool;
      extractedState.node = sourceState.node && filterState.node;
      return this.control(extractedState, sourceText);
    }
    let state: InferredTypeState = {
      ...sourceState,
      literals: sourceState.literals.filter(
        (literal: string): boolean => !filterState.literals.includes(literal),
      ),
      unresolved: [...sourceState.unresolved],
    };
    filterState.str && (state.literals = []);
    state.numeric = state.literals.every(
      (literal: string): boolean =>
        numberLiteralPattern.test(literal),
    );
    filterState.bool && (state.bool = false);
    filterState.num && (state.num = false);
    filterState.str && (state.str = false);
    return this.control(state, sourceText);
  }
  keysOf(name: string, isTypeof: boolean, depth: number): string[] | null {
    if (depth > maxResolveDepth) return null;
    let declaration = this.decl(name);
    if (declaration === null) return null;
    if (isTypeof) {
      if (declaration.kind !== "const") return null;
      let typeofHeads = this.heads(declaration.head);
      return typeofHeads.length === 0
        ? null
        : this.members(typeofHeads[0] ?? "").map(
            (member: TypeMember): string => member.name,
          );
    }
    if (declaration.kind === "interface")
      return this.members(declaration.body).map(
        (member: TypeMember): string => member.name,
      );
    if (declaration.kind !== "type") return null;
    this.charge(declaration.head.length);
    let headText = unwrapTypeExpression(
        stripTypeComments(declaration.head),
      ),
      typeofMatch = /^typeof\s+([A-Za-z_$][\w$]*)$/.exec(headText);
    if (typeofMatch !== null)
      return this.keysOf(typeofMatch[1] ?? "", true, depth + 1);
    if (ComponentsTypeInferenceAZaZPattern.test(headText))
      return this.keysOf(headText, false, depth + 1);
    let aliasHeads = this.heads(headText);
    return aliasHeads.length === 0
      ? null
      : this.members(aliasHeads[0] ?? "").map(
          (member: TypeMember): string => member.name,
        );
  }
  memberType(name: string, memberName: string, depth: number): string | null {
    if (depth > maxResolveDepth) return null;
    let declaration = this.decl(name);
    if (declaration === null || declaration.kind === "enum") return null;
    let bodies =
      declaration.kind === "interface" ? [declaration.body] : this.heads(declaration.head);
    for (let body of bodies as string[])
      for (let member of this.members(body) as TypeMember[])
        if (member.name === memberName) return member.type;
    if (declaration.kind === "type") {
      this.charge(declaration.head.length);
      let aliasTarget = unwrapTypeExpression(
        stripTypeComments(declaration.head),
      );
      if (ComponentsTypeInferenceAZaZPattern.test(aliasTarget))
        return this.memberType(aliasTarget, memberName, depth + 1);
    }
    return null;
  }
  template(templateText: string, depth: number): string[] | null {
    let combinations = [""],
      position = 0;
    for (; position < templateText.length; ) {
      let dollarIndex = templateText.indexOf("${", position);
      if (dollarIndex === -1) {
        let rest = templateText.slice(position);
        combinations = combinations.map((prefix: string): string => prefix + rest);
        break;
      }
      let literalPart = templateText.slice(position, dollarIndex),
        expressionEnd = skipBalancedTypeExpression(templateText, dollarIndex + 1);
      if (expressionEnd === -1) return null;
      let expressionType = this.resolve(
        templateText.slice(dollarIndex + 2, expressionEnd - 1),
        depth + 1,
      );
      if (expressionType === null || expressionType.kind !== "enum") return null;
      let expressionOptions = expressionType.options ?? [];
      if (combinations.length * expressionOptions.length > maxTemplateCombinations)
        return null;
      combinations = combinations.flatMap(
        (prefix: string): string[] =>
          expressionOptions.map(
            (option: string): string => prefix + literalPart + option,
          ),
      );
      position = expressionEnd;
    }
    return combinations;
  }
  control(inferenceState: InferredTypeState, typeText: string): InferredType | null {
    let literals = inferenceState.literals,
      isStringLike = inferenceState.str || inferenceState.node;
    if (literals.length > 0 && !isStringLike) {
      if (inferenceState.num && literals.length < fewNumberLiteralsLimit)
        return {
          kind: "string",
          typeName: conciseTypeDescription(typeText),
        };
      if (literals.length > maxEnumOptions)
        return {
          kind: "string",
          typeName: conciseTypeDescription(typeText),
        };
      let state: InferredType = {
        kind: "enum",
        options: inferenceState.bool ? ["true", "false", ...literals] : literals,
      };
      inferenceState.bool
        ? (state.withBool = true)
        : inferenceState.numeric && (state.numeric = true);
      return state;
    }
    return isStringLike
      ? !inferenceState.str && inferenceState.other && inferenceState.unresolved.length === 0
        ? {
            kind: "string",
            typeName: "ReactNode",
          }
        : inferenceState.unresolved.length > 0
          ? {
              kind: "string",
              typeName: inferenceState.unresolved[0],
            }
          : {
              kind: "string",
            }
      : inferenceState.num && !inferenceState.bool
        ? {
            kind: "number",
          }
        : inferenceState.bool && !inferenceState.num
          ? {
              kind: "boolean",
            }
          : inferenceState.num && inferenceState.bool
            ? {
                kind: "string",
                typeName: conciseTypeDescription(typeText),
              }
            : inferenceState.unresolved.length > 0
              ? {
                  kind: "string",
                  typeName: inferenceState.unresolved[0],
                }
              : null;
  }
}
export {
  addInferredLiteral,
  ComponentsTypeInferenceAZaZPattern,
  ComponentsTypeInferenceElementCache,
  ComponentsTypeInferenceLimit,
  maxReferencedTypes,
  maxMembersPerBody,
  maxWorkUnits,
  maxReferenceDepth,
  maxResolveDepth,
  maxTemplateCombinations,
  maxEnumOptions,
  fewNumberLiteralsLimit,
  ComponentsTypeInferencePattern,
  numberLiteralPattern,
  ComponentsTypeInferenceResolvedValue,
  ComponentsTypeInferenceSubscribers,
  reservedPropNames,
  ComponentsTypeInferenceTextsRsConfig,
  conciseTypeDescription,
  convertInferredEnumValue,
  createTypeInferenceState,
  findTypeDeclaration,
  inferDeclaredEnum,
  inferJSDocDefault,
  inferredEnumType,
  inferVariantPropsType,
  isValidTypeDeclarationName,
  mergeInferredType,
  normalizeArrayType,
  skipBalancedTypeExpression,
  splitTypeExpression,
  stripTypeComments,
  tokenizeTypeExpression,
  TYPE_INFERENCE_OVER_BUDGET,
  typeDeclarationEnd,
  TypeDeclarationResolver,
  typeExpressionReferences,
  typeInferenceIncomplete,
  typeObjectBodies,
  unwrapTypeExpression,
};
/** 替换最近一次推断的源码与解析器缓存；返回写入的值。 */
export function set_ComponentsTypeInferenceTextsRsConfig(
  value: { texts: string[]; rs: TypeDeclarationResolver } | null,
): typeof value {
  ComponentsTypeInferenceTextsRsConfig = value;
  return value;
}
/** 记录最近一次推断是否超出预算；返回写入的值。 */
export function set_typeInferenceIncomplete(value: boolean): boolean {
  typeInferenceIncomplete = value;
  return value;
}
