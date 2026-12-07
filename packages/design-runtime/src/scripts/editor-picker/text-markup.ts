/** 可编辑文本结构里的一个模板文本位置。 */
export interface MappedText {
  key: string;
  words: string;
}

export const normalizeTextMarkup = function (
  html: string,
  ..._unusedArgs: unknown[]
): string {
  const container = document.createElement("div");
  container.innerHTML = html;
  const elements = container.querySelectorAll("*");
  for (let index = 0; index < elements.length; index++) {
    const element = elements[index];
    for (; element.attributes.length; )
      element.removeAttribute(element.attributes[0].name);
  }
  return container.innerHTML.replace(/\s+/g, " ").replace(/^\s+|\s+$/g, "");
};
export const extractTemplateTextMarkup = function (
  html: unknown,
  requestedTemplateId?: string | number,
  ..._unusedArgs: unknown[]
): string | null {
  if (typeof html != "string") return null;
  const templateElement: Element | null = new DOMParser()
    .parseFromString(html, "text/html")
    .querySelector('[data-dc-tpl="' + requestedTemplateId + '"]');
  if (!templateElement) return null;
  const descendants = templateElement.querySelectorAll("*");
  for (let index = 0; index < descendants.length; index++) {
    const element = descendants[index];
    for (; element.attributes.length; )
      element.removeAttribute(element.attributes[0].name);
  }
  return templateElement.innerHTML;
};
export const unwrapLinkPreservingEdges = function (
  link: Element,
  firstSelectedNode?: Node | null,
  lastSelectedNode?: Node | null,
  ..._unusedArgs: unknown[]
): void {
  const createLinkFragment = (
    fragment: DocumentFragment,
    ..._unusedFragmentArgs: unknown[]
  ): Element | null => {
    if (fragment.textContent === "" && !fragment.querySelector("*")) return null;
    // 运行时保证：link 是 Element，cloneNode(false) 仍是同标签的 Element。
    const linkFragment = link.cloneNode(false) as Element;
    linkFragment.removeAttribute("data-dc-tpl");
    linkFragment.removeAttribute("data-dc-link-new");
    linkFragment.appendChild(fragment);
    const nestedTemplates = linkFragment.querySelectorAll("[data-dc-tpl]");
    for (let index = 0; index < nestedTemplates.length; index++)
      nestedTemplates[index].removeAttribute("data-dc-tpl");
    return linkFragment;
  };
  // 运行时保证：进入编辑的链接仍挂在编辑器文档树上，parentNode 非空。
  const parent = link.parentNode!;
  if (firstSelectedNode && link.contains(firstSelectedNode)) {
    const prefixRange = document.createRange();
    prefixRange.setStart(link, 0);
    prefixRange.setEndBefore(firstSelectedNode);
    if (!prefixRange.collapsed) {
      const prefixLink = createLinkFragment(prefixRange.extractContents());
      if (prefixLink) {
        parent.insertBefore(prefixLink, link);
      }
    }
  }
  if (lastSelectedNode && link.contains(lastSelectedNode)) {
    const suffixRange = document.createRange();
    suffixRange.setStartAfter(lastSelectedNode);
    suffixRange.setEnd(link, link.childNodes.length);
    if (!suffixRange.collapsed) {
      const suffixLink = createLinkFragment(suffixRange.extractContents());
      if (suffixLink) {
        parent.insertBefore(suffixLink, link.nextSibling);
      }
    }
  }
  for (; link.firstChild; )
    parent.insertBefore(link.firstChild, link);
  parent.removeChild(link);
};

export const matchTemplateTextNode = function (
  templateElement: Element,
  mappedText: MappedText[],
  preferredNode?: Node | null,
  ..._unusedArgs: unknown[]
): { node: Text; key: string; words: string } | null {
  const normalizeTextNode = function (
    node: Node,
    ..._unusedNormalizeArgs: unknown[]
  ): string {
    return (node.nodeValue || "")
      .replace(/[ \t\n\r\f]+/g, " ")
      .replace(/^ | $/g, "");
  };
  const isEditableTemplateTextNode = function (
    node: Node,
    ..._unusedPredicateArgs: unknown[]
  ): boolean {
    const parentElement = node.parentElement;
    return (
      node.nodeType === 3 &&
      !!parentElement &&
      templateElement.contains(node) &&
      parentElement.closest("[data-dc-tpl]") === templateElement &&
      !parentElement.closest(".sc-interp") &&
      parentElement.namespaceURI === "http://www.w3.org/1999/xhtml" &&
      !parentElement.closest("textarea,select,option,title,script,style,noscript")
    );
  };
  let matchedNode: Node | null = null;
  const walker = templateElement.ownerDocument.createTreeWalker(templateElement, 4);
  if (preferredNode) {
    if (!isEditableTemplateTextNode(preferredNode)) return null;
    for (
      let node = walker.nextNode();
      node;
      node = walker.nextNode()
    )
      if (node !== preferredNode && isEditableTemplateTextNode(node) && normalizeTextNode(node) === normalizeTextNode(preferredNode))
        return null;
    matchedNode = preferredNode;
  } else
    for (
      let node = walker.nextNode();
      node;
      node = walker.nextNode()
    )
      if (!(!isEditableTemplateTextNode(node) || !/[\p{L}\p{N}]/u.test(node.nodeValue || ""))) {
        if (matchedNode) return null;
        matchedNode = node;
      }
  if (!matchedNode) return null;
  const normalizedWords = normalizeTextNode(matchedNode);
  for (let index = 0; index < mappedText.length; index++)
    if (mappedText[index].words === normalizedWords)
      return {
        // 运行时保证：isEditableTemplateTextNode 已确认 nodeType === 3。
        node: matchedNode as Text,
        key: mappedText[index].key,
        words: normalizedWords,
      };
  return null;
};
const TEXT_RELEVANT_STYLE_PROPERTIES = [
  "font-size",
  "font-family",
  "font-weight",
  "font-style",
  "line-height",
  "letter-spacing",
  "color",
  "text-align",
  "text-transform",
  "white-space",
  "list-style-type",
];
export const collectTextStyles = function (
  element: Element,
  style: CSSStyleDeclaration,
  propertyNames: readonly string[] = TEXT_RELEVANT_STYLE_PROPERTIES,
  ..._unusedArgs: unknown[]
): Record<string, string> | null {
  const isListItem =
    style.display === "list-item" || element.tagName === "LI";
  if (!isListItem && (element.textContent || "").trim() === "") return null;
  const properties: Record<string, string> = {};
  for (let index = 0; index < propertyNames.length; index++) {
    const propertyName = propertyNames[index];
    if (
      (propertyName === "list-style-type" && !isListItem) ||
      (propertyName === "text-align" && style.display === "inline")
    )
      continue;
    const propertyValue = style.getPropertyValue(propertyName);
    if (propertyValue) {
      properties[propertyName] = propertyValue;
    }
  }
  return properties;
};
