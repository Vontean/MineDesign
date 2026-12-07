/** Restored application module; prepare first, initialize in original order. */
import { isUnsafeCssProperty } from "../css/declarations";
import { escapeHtml } from "../html/escaping";

/** 在宿主文档之外的 DOM（模板正文、解析文档）上读取成员的方法集合。 */
export interface NativeDomAccessors {
  tagName(target: Node): string;
  attributes(target: Node): Attr[];
  children(target: Node): HTMLCollection;
  childNodes(target: Node): NodeListOf<ChildNode>;
  nodeType(target: Node): number;
  getAttribute(target: Node, name: string): string | null;
  removeChild(target: Node, child: Node): Node;
  setAttribute(target: Node, name: string, value: string): void;
  removeAttribute(target: Node, name: string): void;
  remove(target: Node): void;
}

const ClipboardHtmlSanitizationSubscribers = new Set([
  "script",
  "style",
  "link",
  "meta",
  "base",
  "iframe",
  "frame",
  "frameset",
  "portal",
  "embed",
  "object",
  "applet",
  "noembed",
  "noscript",
  "noframes",
  "plaintext",
  "xmp",
  "template",
  "foreignobject",
  "math",
  "annotation-xml",
  "head",
  "title",
  "x-import",
  "dc-import",
  "helmet",
  "sc-helmet",
]);
const ClipboardHtmlSanitizationSrcdocContenteditableFormactionSet = new Set([
  "srcdoc",
  "contenteditable",
  "formaction",
  "ping",
]);
const urlAttributeNames = new Set([
  "href",
  "xlink:href",
  "src",
  "action",
  "poster",
  "data",
  "cite",
  "background",
  "dynsrc",
  "lowsrc",
  "longdesc",
  "usemap",
]);
const ClipboardHtmlSanitizationAnimateSetAnimatemotionSet = new Set([
  "animate",
  "set",
  "animatemotion",
  "animatetransform",
  "animatecolor",
]);
const ClipboardHtmlSanitizationDataKeyframesDataDcDataOmValues = [
  "data-keyframes-",
  "data-dc-",
  "data-om-",
  "data-dm-",
  "data-react-",
];
const ClipboardHtmlSanitizationSome = (attributeName: string): boolean =>
  ClipboardHtmlSanitizationDataKeyframesDataDcDataOmValues.some(
    (prefix): boolean => attributeName.startsWith(prefix),
  );
const ClipboardHtmlSanitizationDataKeyframesAttrPattern = /^data-keyframes-attr-(.*)$/;
const ClipboardHtmlSanitizationDynsrcLowsrcUsemapSet = new Set([
  "dynsrc",
  "lowsrc",
  "usemap",
]);
const ClipboardHtmlSanitizationExpressionMozBindingPattern = /[<>{}\\]|\/\*|expression\s*\(|-moz-binding|behavior\s*:|javascript\s*:/i;
const ClipboardHtmlSanitizationAZPattern = /@[a-z-]/i;
const unsafeCssPatternWithoutTemplates = /[<>{}\\]|\/\*|expression\s*\(|-moz-binding|behavior\s*:|javascript\s*:/i;
const ClipboardHtmlSanitizationScriptDataDcScriptPattern = /<\/?script|data-dc-script|<\/?x-dc|<\!--/i;
function isSafePastedTag(tagName: string): boolean {
  let normalizedTag = tagName.trim().toLowerCase();
  if (!/^[a-z][a-z0-9:-]*$/.test(normalizedTag)) return false;
  let localName = normalizedTag.slice(normalizedTag.lastIndexOf(":") + 1);
  if (localName === "") return false;
  for (let name of (localName === normalizedTag
    ? [normalizedTag]
    : [normalizedTag, localName]))
    if (
      name.startsWith("on") ||
      ClipboardHtmlSanitizationSome(name) ||
      ClipboardHtmlSanitizationSrcdocContenteditableFormactionSet.has(
        name,
      ) ||
      urlAttributeNames.has(name) ||
      name === "srcset" ||
      name === "is" ||
      name === "attributename" ||
      name.startsWith("style") ||
      name.startsWith("sc-") ||
      ClipboardHtmlSanitizationScriptDataDcScriptPattern.test(name)
    )
      return false;
  return true;
}
function isUnsafePastedAttribute(attributeName: string): boolean {
  return !/^[a-z][a-z0-9-]*$/.test(attributeName) ||
    attributeName.startsWith("on") ||
    attributeName.startsWith("sc-") ||
    ClipboardHtmlSanitizationSome(attributeName) ||
    attributeName.startsWith("style") ||
    attributeName === "is" ||
    ClipboardHtmlSanitizationSrcdocContenteditableFormactionSet.has(attributeName) ||
    ClipboardHtmlSanitizationDynsrcLowsrcUsemapSet.has(attributeName)
    ? false
    : attributeName !== "attributename";
}
function isSafePastedProtocol(url: string, allowDataImage: boolean): boolean {
  let protocolMatch = /^([a-z][a-z0-9+.-]*):/.exec(url);
  if (!protocolMatch) return true;
  let protocol = protocolMatch[1];
  return protocol === "http" ||
    protocol === "https" ||
    protocol === "mailto" ||
    protocol === "tel"
    ? true
    : protocol === "data"
      ? allowDataImage && url.startsWith("data:image/")
      : false;
}
function isSafePastedUrl(url: string, allowDataImage: boolean = false): boolean {
  let compactUrl = url.replace(/[\u0000-\u0020]/g, "").toLowerCase(),
    delimiterIndex = compactUrl.search(/[:/?#]/);
  return (delimiterIndex === -1 ? compactUrl : compactUrl.slice(0, delimiterIndex)).includes("{{")
    ? false
    : isSafePastedProtocol(compactUrl, allowDataImage);
}
function isSafePastedSrcset(srcset: string): boolean {
  return srcset
    .split(",")
    .map((candidate): string => candidate.trim().split(/\s+/)[0] ?? "")
    .every(
      (candidate): boolean =>
        candidate === "" || isSafePastedUrl(candidate, true),
    );
}
function removeCssStrings(css: string): string {
  return css.replace(
    /\\[\s\S]|"(?:\\[\s\S]|[^"\\\n\r\f])*"|'(?:\\[\s\S]|[^'\\\n\r\f])*'/g,
    (token): string => (token[0] === "\\" ? token : ""),
  );
}
function decodeCssEscapes(css: string): string {
  return css.replace(
    /\\([0-9a-fA-F]{1,6})[ \t\n\r\f]?|\\([\s\S])|\\$/g,
    (match, hexCode, escapedChar): string => {
      if (hexCode !== undefined) {
        let codePoint = parseInt(hexCode, 16);
        return codePoint > 0 &&
          codePoint <= 1114111 &&
          !(codePoint >= 55296 && codePoint <= 57343)
          ? String.fromCodePoint(codePoint)
          : "\uFFFD";
      }
      return escapedChar ?? "\uFFFD";
    },
  );
}
function splitSafeCssDeclarations(css: string): string[] {
  let declarations: string[] = [],
    parenDepth = 0,
    quote = "",
    current = "",
    isEscaped = false;
  for (let char of css) {
    if (quote) {
      isEscaped
        ? (isEscaped = false)
        : char === "\\"
          ? (isEscaped = true)
          : char === quote && (quote = "");
      current += char;
      continue;
    }
    char === '"' || char === "'"
      ? (quote = char)
      : char === "("
        ? (parenDepth += 1)
        : char === ")" && (parenDepth = Math.max(0, parenDepth - 1));
    char === ";" && parenDepth === 0
      ? (declarations.push(current), (current = ""))
      : (current += char);
  }
  declarations.push(current);
  return declarations;
}
function isSafeStyleAttribute(attributeName: string): boolean {
  return (
    /^style-[a-z][a-z-]*$/.test(attributeName) &&
    !ClipboardHtmlSanitizationScriptDataDcScriptPattern.test(attributeName)
  );
}
function sanitizePastedStyle(style: string): string | null {
  if (style.length > 8192) return null;
  let trimmedStyle = style.trim();
  if (
    /^\{\{[^{}<>'"]*\}\}$/.test(trimmedStyle) &&
    !ClipboardHtmlSanitizationScriptDataDcScriptPattern.test(trimmedStyle)
  )
    return style;
  let safeDeclarations: string[] = [];
  for (let rawDeclaration of splitSafeCssDeclarations(style)) {
    let declaration = rawDeclaration.trim();
    if (!declaration) continue;
    let colonIndex = declaration.indexOf(":");
    if (colonIndex <= 0) continue;
    let property = declaration.slice(0, colonIndex).trim(),
      cssValue = declaration.slice(colonIndex + 1).trim();
    if (
      !/^(?:--[A-Za-z0-9_-]+|-?[A-Za-z][A-Za-z0-9-]*)$/.test(property) ||
      isUnsafeCssProperty(property) ||
      ClipboardHtmlSanitizationScriptDataDcScriptPattern.test(property) ||
      ClipboardHtmlSanitizationScriptDataDcScriptPattern.test(cssValue) ||
      /\\$/.test(cssValue) ||
      /\\[0-9a-fA-F]{0,6}\{\{/.test(cssValue)
    )
      continue;
    let valueWithoutTemplates = cssValue.replace(/\{\{[^{}<>'"]*\}\}/g, "0");
    ClipboardHtmlSanitizationExpressionMozBindingPattern.test(
      decodeCssEscapes(valueWithoutTemplates).replace(/[\u0000\t\n\r\f]/g, ""),
    ) ||
      ClipboardHtmlSanitizationAZPattern.test(
        decodeCssEscapes(removeCssStrings(valueWithoutTemplates)).replace(
          /[\u0000\t\n\r\f]/g,
          "",
        ),
      ) ||
      unsafeCssPatternWithoutTemplates.test(
        decodeCssEscapes(cssValue.replace(/\{\{[^{}<>'"]*\}\}/g, "")).replace(
          /[\u0000\t\n\r\f]/g,
          "",
        ),
      ) ||
      (cssValue.length !== 0 && safeDeclarations.push(property + ": " + cssValue));
  }
  return safeDeclarations.length > 0 ? safeDeclarations.join("; ") : null;
}
function isPastedStylePreserved(style: string): boolean {
  let declarationCount = splitSafeCssDeclarations(style).filter(
      (declaration): boolean => declaration.trim() !== "",
    ).length,
    sanitizedStyle = sanitizePastedStyle(style);
  return sanitizedStyle == null
    ? declarationCount === 0
    : splitSafeCssDeclarations(sanitizedStyle).length === declarationCount;
}
function getNativeDomAccessor(
  node: Node,
  memberName: string,
): (target: Node, ...args: string[]) => unknown {
  let prototype: object | null = Object.getPrototypeOf(node);
  for (; prototype; ) {
    let descriptor = Object.getOwnPropertyDescriptor(prototype, memberName);
    if (descriptor?.get) {
      let getter = descriptor.get;
      // descriptor?.get 已保证 getter 存在。
      return (target: Node): unknown => getter!.call(target);
    }
    if (descriptor && typeof descriptor.value == "function") {
      let method = descriptor.value;
      return (target: Node, ...args: string[]): unknown =>
        method.call(target, ...args);
    }
    prototype = Object.getPrototypeOf(prototype);
  }
  return (target: Node, ...args: string[]): unknown => {
    // 运行时保证：按成员名读取节点的属性或方法。
    let member = (target as Node & Record<string, unknown>)[memberName];
    return typeof member == "function"
      ? member.apply(target, args)
      : member;
  };
}
function createNativeDomAccessors(node: Node): NativeDomAccessors {
  let accessorFor = (memberName: string): ((target: Node, ...args: never[]) => unknown) =>
    getNativeDomAccessor(node, memberName);
  return {
    tagName: accessorFor("tagName"),
    attributes: accessorFor("attributes"),
    children: accessorFor("children"),
    childNodes: accessorFor("childNodes"),
    nodeType: accessorFor("nodeType"),
    getAttribute: accessorFor("getAttribute"),
    removeChild: accessorFor("removeChild"),
    setAttribute: accessorFor("setAttribute"),
    removeAttribute: accessorFor("removeAttribute"),
    remove: accessorFor("remove"),
    // 运行时保证：每个访问器按 DOM 成员名创建，返回该成员对应的值。
  } as NativeDomAccessors;
}
function sanitizePastedDom(parent: Node, accessors: NativeDomAccessors): void {
  for (let child of Array.from(accessors.childNodes(parent)))
    accessors.nodeType(child) === 8 && accessors.removeChild(parent, child);
  for (let element of Array.from(accessors.children(parent))) {
    let tagName = accessors.tagName(element).toLowerCase(),
      rawTagName = tagName.startsWith("sc-raw-")
        ? tagName.slice(7)
        : tagName;
    if (
      tagName.includes(":") ||
      ClipboardHtmlSanitizationSubscribers.has(tagName) ||
      ClipboardHtmlSanitizationSubscribers.has(rawTagName)
    ) {
      accessors.remove(element);
      continue;
    }
    if (
      ClipboardHtmlSanitizationScriptDataDcScriptPattern.test("<" + tagName)
    ) {
      accessors.remove(element);
      continue;
    }
    if (
      (ClipboardHtmlSanitizationAnimateSetAnimatemotionSet.has(tagName) ||
        ClipboardHtmlSanitizationAnimateSetAnimatemotionSet.has(rawTagName)) &&
      Array.from(accessors.attributes(element))
        .filter(
          (attribute): boolean =>
            attribute.name.toLowerCase() === "attributename",
        )
        .some((attribute): boolean => !isSafePastedTag(attribute.value))
    ) {
      accessors.remove(element);
      continue;
    }
    for (let attribute of Array.from(accessors.attributes(element))) {
      let attributeName = attribute.name.toLowerCase();
      if (attributeName === "is") {
        accessors.remove(element);
        break;
      }
      if (
        attributeName.startsWith("on") ||
        ClipboardHtmlSanitizationSrcdocContenteditableFormactionSet.has(
          attributeName,
        )
      ) {
        accessors.removeAttribute(element, attribute.name);
        continue;
      }
      if (attributeName.startsWith("sc-")) {
        accessors.removeAttribute(element, attribute.name);
        continue;
      }
      let keyframesMatch =
        ClipboardHtmlSanitizationDataKeyframesAttrPattern.exec(attributeName);
      if (keyframesMatch != null && !isUnsafePastedAttribute(keyframesMatch[1] ?? "")) {
        accessors.removeAttribute(element, attribute.name);
        continue;
      }
      if (attributeName.startsWith("style-")) {
        if (!isSafeStyleAttribute(attributeName)) {
          accessors.removeAttribute(element, attribute.name);
          continue;
        }
        let sanitizedStyle = sanitizePastedStyle(attribute.value);
        sanitizedStyle == null
          ? accessors.removeAttribute(element, attribute.name)
          : sanitizedStyle !== attribute.value &&
            accessors.setAttribute(element, attribute.name, sanitizedStyle);
        continue;
      }
      if (attributeName === "style") {
        let sanitizedStyle = sanitizePastedStyle(attribute.value);
        sanitizedStyle == null
          ? accessors.removeAttribute(element, attribute.name)
          : sanitizedStyle !== attribute.value &&
            accessors.setAttribute(element, attribute.name, sanitizedStyle);
        continue;
      }
      let allowDataImage =
        attributeName === "src" ||
        attributeName === "poster" ||
        ((attributeName === "href" || attributeName === "xlink:href") &&
          (tagName === "image" || tagName === "feimage"));
      if (
        urlAttributeNames.has(attributeName) &&
        !isSafePastedUrl(attribute.value, allowDataImage)
      ) {
        accessors.removeAttribute(element, attribute.name);
        continue;
      }
      if (attributeName === "srcset" && !isSafePastedSrcset(attribute.value)) {
        accessors.removeAttribute(element, attribute.name);
        continue;
      }
      (ClipboardHtmlSanitizationScriptDataDcScriptPattern.test(
        attribute.value,
      ) ||
        ClipboardHtmlSanitizationScriptDataDcScriptPattern.test(attributeName)) &&
        accessors.removeAttribute(element, attribute.name);
    }
    sanitizePastedDom(element, accessors);
  }
}
function sanitizePastedHtml(html: string): string {
  if (typeof DOMParser === "undefined") return escapeHtml(html);
  let currentHtml = html;
  for (let index = 0; index < 2; index++) {
    let parsedDocument = new DOMParser().parseFromString(currentHtml, "text/html");
    sanitizePastedDom(parsedDocument.body, createNativeDomAccessors(parsedDocument.body));
    currentHtml = parsedDocument.body.innerHTML;
  }
  return currentHtml;
}
export {
  ClipboardHtmlSanitizationAnimateSetAnimatemotionSet,
  ClipboardHtmlSanitizationAZPattern,
  ClipboardHtmlSanitizationDataKeyframesAttrPattern,
  ClipboardHtmlSanitizationDataKeyframesDataDcDataOmValues,
  ClipboardHtmlSanitizationDynsrcLowsrcUsemapSet,
  ClipboardHtmlSanitizationExpressionMozBindingPattern,
  unsafeCssPatternWithoutTemplates,
  ClipboardHtmlSanitizationScriptDataDcScriptPattern,
  ClipboardHtmlSanitizationSome,
  ClipboardHtmlSanitizationSrcdocContenteditableFormactionSet,
  ClipboardHtmlSanitizationSubscribers,
  urlAttributeNames,
  createNativeDomAccessors,
  decodeCssEscapes,
  getNativeDomAccessor,
  isPastedStylePreserved,
  isSafePastedProtocol,
  isSafePastedSrcset,
  isSafePastedTag,
  isSafePastedUrl,
  isSafeStyleAttribute,
  isUnsafePastedAttribute,
  removeCssStrings,
  sanitizePastedDom,
  sanitizePastedHtml,
  sanitizePastedStyle,
  splitSafeCssDeclarations,
};
