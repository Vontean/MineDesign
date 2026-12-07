/** Restored application module; prepare first, initialize in original order. */

// nodeType 为 ELEMENT_NODE 时是元素节点。
const isDirectiveElement = (node: Node | null | undefined): boolean =>
  node?.nodeType === Node.ELEMENT_NODE &&
// 上面的 nodeType 检查保证这是元素节点。
  /^(sc-if|sc-for)$/i.test((node as Element).tagName);
const directiveParent = (node: Node): Node | null => {
  let parentNode: Node | null = node.parentNode;
  for (; isDirectiveElement(parentNode); )
    // 循环条件已确认父节点存在。
    parentNode = parentNode!.parentNode;
  return parentNode;
};
var ModelDomTextSubscribers: Set<string>;
var ModelDomTextSplitValue: string[];
var fontInheritanceProperties: string[];
var ModelDomTextH1H2H3Config: Record<string, string>;
const ModelDomTextButtonInputPattern = /^(button|input|select|textarea)$/;
var ModelDomTextRegistry: Record<string, string>;
function editorAssert(
  condition?: unknown,
  message?: string,
  ...details: unknown[]
) {
  condition || console.error(`[dc-editor] ${message}`, ...details);
}
function hasOnlyDirectText(element: Element) {
  let hasText = false;
  for (let childNode of element.childNodes) {
    if (childNode.nodeType === Node.ELEMENT_NODE) return false;
    childNode.nodeType === Node.TEXT_NODE &&
      (childNode.nodeValue ?? "").trim().length > 0 &&
      (hasText = true);
  }
  return hasText;
}
function elementTextPreview(element: Element, maxLength = 40) {
  let text = "",
    collectPreview = (parent: Element): void => {
      // 下面的分支已确认 node 是元素节点。
      for (let childNode of parent.childNodes) {
        if (text.length >= maxLength) return;
        if (childNode.nodeType === Node.TEXT_NODE) {
          let trimmedText = (childNode.nodeValue ?? "").trim();
          trimmedText && (text += (text ? " " : "") + trimmedText);
        } else
          childNode.nodeType === Node.ELEMENT_NODE &&
// 上面的 nodeType 检查保证这是元素节点。
            !/^(style|script|template|sc-helmet)$/i.test((childNode as Element).tagName) &&
// 上面的 nodeType 检查保证这是元素节点。
            collectPreview(childNode as Element);
      }
    };
  collectPreview(element);
  return text;
}
function siblingsSeparatedOnlyByWhitespace(
  startNode: Node,
  endNode: Node | null,
) {
  let nextSibling: Node | null = startNode.nextSibling;
  for (; nextSibling && nextSibling !== endNode; ) {
    if (
      nextSibling.nodeType !== Node.TEXT_NODE ||
      (nextSibling.nodeValue ?? "").trim().length > 0
    )
      return false;
    nextSibling = nextSibling.nextSibling;
  }
  return nextSibling === endNode;
}
function nextDirectiveSibling(node: Node): Node | null {
  let cursor: Node = node;
  for (;;) {
    // 循环条件已确认父节点存在且是指令元素。
    for (; !cursor.nextSibling && isDirectiveElement(cursor.parentNode); )
// 保持原实现：上面的检查/调用约定保证非空，缺失时与原来一样抛错。
      cursor = cursor.parentNode!;
    let nextSibling = cursor.nextSibling;
    // 指令元素已确认是元素节点。
    for (; isDirectiveElement(nextSibling) && (nextSibling as Element).firstChild; )
// 上面的 nodeType 检查保证这是元素节点。
      nextSibling = (nextSibling as Element).firstChild;
    if (!isDirectiveElement(nextSibling)) return nextSibling;
    // 上面刚确认它是指令元素，节点非空。
    cursor = nextSibling!;
  }
}
function directiveSiblingsAdjacent(
  startNode: Node,
  endNode: Node | null,
) {
  let cursor = nextDirectiveSibling(startNode);
  for (; cursor && cursor !== endNode; ) {
    if (
      cursor.nodeType !== Node.TEXT_NODE ||
      (cursor.nodeValue ?? "").trim().length > 0
    )
      return false;
    cursor = nextDirectiveSibling(cursor);
  }
  return cursor === endNode;
}
function containsTemplateText(node: Node) {
  if (node.nodeType === Node.TEXT_NODE)
    return (node.nodeValue ?? "").includes("{{");
  for (let childNode of node.childNodes)
    if (containsTemplateText(childNode)) return true;
  return false;
}
export {
  containsTemplateText,
  directiveParent,
  directiveSiblingsAdjacent,
  editorAssert,
  elementTextPreview,
  hasOnlyDirectText,
  isDirectiveElement,
  ModelDomTextButtonInputPattern,
  ModelDomTextH1H2H3Config,
  ModelDomTextRegistry,
  ModelDomTextSplitValue,
  fontInheritanceProperties,
  ModelDomTextSubscribers,
  nextDirectiveSibling,
  siblingsSeparatedOnlyByWhitespace,
};
export function installEditorModelDomText(): () => void {
  return () => {
    ModelDomTextSubscribers = new Set(
      "p h1 h2 h3 h4 h5 h6 span a li dt dd td th blockquote q cite label button figcaption caption code pre em strong b i u s small mark sub sup".split(
        " ",
      ),
    );
    ModelDomTextSplitValue =
      "font font-family font-size font-weight font-style line-height letter-spacing color text-align text-transform".split(
        " ",
      );
    fontInheritanceProperties =
      "font-family font-size font-weight font-style line-height".split(" ");
    ModelDomTextH1H2H3Config = {
      h1: "font-size font-weight",
      h2: "font-size font-weight",
      h3: "font-size font-weight",
      h4: "font-size font-weight",
      h5: "font-size font-weight",
      h6: "font-size font-weight",
      b: "font-weight",
      strong: "font-weight",
      th: "font-weight text-align",
      caption: "text-align",
      center: "text-align",
      em: "font-style",
      i: "font-style",
      cite: "font-style",
      address: "font-style",
      dfn: "font-style",
      var: "font-style",
      code: "font-family",
      pre: "font-family",
      kbd: "font-family",
      samp: "font-family",
      tt: "font-family",
      small: "font-size",
      big: "font-size",
      sub: "font-size",
      sup: "font-size",
      rt: "font-size",
      mark: "color",
      dialog: "color",
    };
    ModelDomTextRegistry = {
      section: "Section",
      article: "Article",
      header: "Header",
      footer: "Footer",
      nav: "Nav",
      aside: "Aside",
      main: "Main",
      form: "Form",
      ul: "List",
      ol: "List",
      li: "List item",
      table: "Table",
      thead: "Table head",
      tbody: "Table body",
      tfoot: "Table foot",
      tr: "Table row",
      td: "Table cell",
      th: "Table cell",
      p: "Paragraph",
      h1: "Heading",
      h2: "Heading",
      h3: "Heading",
      h4: "Heading",
      h5: "Heading",
      h6: "Heading",
      a: "Link",
      img: "Image",
      picture: "Image",
      video: "Video",
      audio: "Audio",
      svg: "Graphic",
      canvas: "Canvas",
      iframe: "Embed",
      button: "Button",
      input: "Input",
      textarea: "Text area",
      select: "Select",
      figure: "Figure",
      figcaption: "Caption",
      caption: "Caption",
      blockquote: "Quote",
      hr: "Divider",
      rect: "Rectangle",
      circle: "Oval",
      ellipse: "Oval",
      line: "Line",
      polyline: "Path",
      polygon: "Polygon",
      path: "Path",
      text: "Text",
      tspan: "Text",
      textpath: "Text",
      image: "Image",
      symbol: "Symbol",
      use: "Linked copy",
      defs: "Definitions",
      marker: "Marker",
      clippath: "Clip path",
      mask: "Mask",
      lineargradient: "Gradient",
      radialgradient: "Gradient",
      stop: "Gradient stop",
      pattern: "Pattern",
      filter: "Filter",
      feblend: "Filter effect",
      fecolormatrix: "Filter effect",
      fecomponenttransfer: "Filter effect",
      fecomposite: "Filter effect",
      feconvolvematrix: "Filter effect",
      fediffuselighting: "Filter effect",
      fedisplacementmap: "Filter effect",
      fedistantlight: "Filter effect",
      fedropshadow: "Filter effect",
      feflood: "Filter effect",
      fefunca: "Filter effect",
      fefuncb: "Filter effect",
      fefuncg: "Filter effect",
      fefuncr: "Filter effect",
      fegaussianblur: "Filter effect",
      feimage: "Filter effect",
      femerge: "Filter effect",
      femergenode: "Filter effect",
      femorphology: "Filter effect",
      feoffset: "Filter effect",
      fepointlight: "Filter effect",
      fespecularlighting: "Filter effect",
      fespotlight: "Filter effect",
      fetile: "Filter effect",
      feturbulence: "Filter effect",
      animate: "Animation",
      animatemotion: "Animation",
      animatetransform: "Animation",
      set: "Animation",
      discard: "Animation",
      mpath: "Motion path",
      foreignobject: "Embedded HTML",
      desc: "Description",
      metadata: "Metadata",
      view: "View",
    };
  };
}
