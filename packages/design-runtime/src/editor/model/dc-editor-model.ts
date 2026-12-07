/** Restored application module; prepare first, initialize in original order. */
import { parseComponentImport } from "../components/imports";
import { componentTextOptions } from "../components/text-edits";
import { getStyleProperty, normalizeCssProperty, parseStyleDeclarations, serializeStyleDeclarations } from "../css/declarations";
import { getCssPropertySources, mergeAuthoredStyle, resolveCssVariable } from "../css/inheritance";
import { getCssRuleProperty, getUnconditionalCssDeclarations, parseUtilityClasses, stripCssNestedContent, updateCssRuleProperties } from "../css/rules";
import { expandCssDeclarations, expandShorthandForProperty } from "../css/shorthand";
import { setStyleProperty } from "../css/values";
import { canContainHtmlChildren, canContainHtmlTag, DcTplAttribute, fromParserHtml, HtmlAuthoringCss, HtmlAuthoringSubscribers, HtmlAuthoringTextTspanTextpathSet, isIconOnlyElement, isInlineTextContainer, parseUtilityClassesValue, stripLeadingCssAtRules } from "../html/authoring";
import { HtmlTagNormalizationSubscribers, kebabToCamelCase, safeJsonStringify, ScCamelValue, toParserHtml } from "../html/tag-normalization";
import { containsTemplateText, directiveParent, directiveSiblingsAdjacent, editorAssert, elementTextPreview, hasOnlyDirectText, ModelDomTextButtonInputPattern, ModelDomTextH1H2H3Config, ModelDomTextSplitValue, fontInheritanceProperties, ModelDomTextSubscribers, siblingsSeparatedOnlyByWhitespace } from "./dom-text";
import { detectContainerLayout, isImportedIcon, labelToElementKind, readableTagName, slideElementLabel, tagIcon } from "./labels";
import { regenerateArrowHeadIds } from "../svg/arrows";
import { buildGoogleFontsUrl } from "../../fonts/font-catalog";
import type {
  DeckStage,
  EditorModelOptions,
  HelmetAsset,
  HelmetAssets,
  ImportTextEntry,
  ImportTextTarget,
  InheritedTextStyle,
  OutlineEntry,
  PageFill,
  PageSheets,
  PageTextCache,
  SlideAnchor,
  StyleDeclaration,
  StyleDeclarationWithSource,
  TextEditEntry,
  UtilityRule,
} from "../../contracts/editor-model";
import type { ComponentImport, ImportAttributes } from "../components/imports";

const ModelDcEditorModelStyleScriptPattern = /^(style|script|template|title|noscript|textarea|helmet|sc-helmet|sc-raw-script|sc-raw-style)$/i;
const ModelDcEditorModelAbbrCitePattern = /^(a|abbr|b|bdi|bdo|cite|code|em|font|i|kbd|label|mark|q|s|samp|small|span|strong|sub|sup|time|u|var)$/i;
const DcEditorModel = class ModelClass {
  tpl: HTMLTemplateElement;
  byTid: Map<number, Element> = new Map();
  classRuleCache: UtilityRule[] | null = null;
  pageTextCache: PageTextCache | null | undefined;
  serialized: string | null = null;
  edits: MutationObserver | null = null;
  raw: boolean;
  constructor(template: string, modelOptions?: EditorModelOptions) {
    this.raw = modelOptions?.raw ?? false;
    this.tpl = document.createElement("template");
    this.tpl.innerHTML = this.raw
      ? template
      : toParserHtml(template);
    typeof MutationObserver !== "undefined" &&
      ((this.edits = new MutationObserver((): void => {
        this.serialized = null;
      })),
      this.edits.observe(this.tpl.content, {
        subtree: true,
        childList: true,
        attributes: true,
        characterData: true,
      }));
    this.restamp();
    for (let element of this.byTid.values())
      isImportedIcon(element) &&
        !element.hasAttribute("data-uneditable") &&
        element.setAttribute("data-uneditable", "");
  }
  rebuild(template: string): ModelClass {
    return new ModelClass(template, {
      raw: this.raw,
    });
  }
  rootText(): string {
    return [...this.tpl.content.childNodes]
      .map(
        (node: Node): string =>
          node.nodeType === 3 ? (node.nodeValue ?? "") : "",
      )
      .join("");
  }
  textRuns(): string[] {
    let runs: string[] = [],
      text = "",
      flushText = (): void => {
        text.trim() !== "" && runs.push(text);
        text = "";
      },
      collectText = (parent: Node): void => {
        for (let child of parent.childNodes) {
          child.nodeType === Node.TEXT_NODE &&
            (text += child.nodeValue ?? "");
          if (child.nodeType !== Node.ELEMENT_NODE) continue;
          // 上面的分支已确认这是元素节点。
          let childElement = child as Element;
          ModelDcEditorModelStyleScriptPattern.test(childElement.tagName) ||
            childElement.hasAttribute("hidden") ||
            (ModelDcEditorModelAbbrCitePattern.test(childElement.tagName)
              ? collectText(childElement)
              : (flushText(), collectText(childElement), flushText()));
        }
      };
    collectText(this.tpl.content);
    flushText();
    return runs;
  }
  element(tid: number): Element | null {
    return this.byTid.get(tid) ?? null;
  }
  elementsByAttr(attributeName: string, attributeValue: string): Element[] {
    let matches: Element[] = [];
    for (let candidate of this.byTid.values())
      candidate.getAttribute(attributeName) === attributeValue && matches.push(candidate);
    return matches;
  }
  isUneditable(tid: number): boolean {
    let element = this.element(tid);
    return element
      ? element.hasAttribute("data-uneditable") ||
          element.tagName.toLowerCase() === "deck-stage"
      : false;
  }
  targetParentLocked(tid: number | null, position: string): boolean {
    if (tid == null) return false;
    let element = this.element(tid);
    if (!element) return false;
    let targetParent: Element | null =
      position === "into" ? element : element.parentElement;
    return targetParent
      ? targetParent.tagName.toLowerCase() === "deck-stage" ||
          targetParent.hasAttribute("data-uneditable")
      : false;
  }
  isLoopDriven(tid: number): boolean {
    let current: Element | null = this.element(tid);
    for (; current; ) {
      if (current.tagName.toLowerCase() === "sc-for") return true;
      current = current.parentElement;
    }
    return false;
  }
  elementCount(): number {
    return this.byTid.size;
  }
  sameSkeleton(other: ModelClass): boolean {
    if (this.byTid.size !== other.elementCount()) return false;
    for (let [tid, element] of this.byTid)
      if (other.element(tid)?.tagName !== element.tagName) return false;
    return true;
  }
  survivesReparse(): boolean {
    let html = this.serialize();
    return this.rebuild(html).serialize() === html;
  }
  serialize(): string {
    if (
      this.edits !== null &&
      this.edits.takeRecords().length === 0 &&
      this.serialized !== null
    )
      return this.serialized;
    // cloneNode(true) 复制模板时保持 HTMLTemplateElement 的 content 结构。
    let templateClone = this.tpl.cloneNode(true) as HTMLTemplateElement;
    for (let templateNode of templateClone.content.querySelectorAll(
      `[${DcTplAttribute}]`,
    ))
      templateNode.removeAttribute(DcTplAttribute);
    let html: string = fromParserHtml(templateClone.innerHTML);
    this.edits !== null && (this.serialized = html);
    return html;
  }
  snapshot(): string {
    let skippedTags = new Set(["SCRIPT", "STYLE", "NOSCRIPT"]),
      lines: string[] = [],
      appendElement = (element: Element, depth: number): void => {
        let indent = "  ".repeat(depth),
          tagName: string = this.raw
            ? element.tagName.toLowerCase()
            : readableTagName(element.tagName.toLowerCase()),
          openTag = `${indent}<${tagName}`;
        for (let attribute of element.attributes)
          attribute.name !== DcTplAttribute &&
            (openTag += ` ${attribute.name}="${attribute.value.replace(/"/g, "&quot;").replace(/\n/g, " ")}"`);
        lines.push(`${openTag}>`);
        if (skippedTags.has(element.tagName)) lines.push(`${indent}  \u2026`);
        else {
          let isPreformatted = element.closest("pre, textarea") != null;
          for (let childNode of element.childNodes)
            if (childNode.nodeType === Node.ELEMENT_NODE)
              // 分支已确认这是元素节点。
              appendElement(childNode as Element, depth + 1);
            else if (childNode.nodeType === Node.TEXT_NODE) {
              let text = childNode.nodeValue ?? "";
              if (isPreformatted)
                for (let line of text.split(`
`))
                  lines.push(`${indent}  ${line}`);
              else {
                let collapsedText = text.replace(/\s+/g, " ").trim();
                collapsedText && lines.push(`${indent}  ${collapsedText}`);
              }
            }
        }
        lines.push(`${indent}</${tagName}>`);
      };
    for (let rootChild of this.tpl.content.children)
      appendElement(rootChild, 0);
    return lines.join(`
`);
  }
  setStyleProperty(
    tid: number,
    property: string,
    propertyValue: string | null | undefined,
  ): boolean {
    let element = this.element(tid);
    if (!element) return false;
    let nextStyle: string = setStyleProperty(
      expandShorthandForProperty(
        element.getAttribute("style"),
        property,
        propertyValue === null,
      ),
      property,
      propertyValue,
    );
    nextStyle === ""
      ? element.removeAttribute("style")
      : element.setAttribute("style", nextStyle);
    return true;
  }
  setInlineStyleAttr(tid: number, style: string): boolean {
    let element = this.element(tid);
    return element
      ? (style === ""
          ? element.removeAttribute("style")
          : element.setAttribute("style", style),
        true)
      : false;
  }
  setText(tid: number, text: string): boolean {
    let element = this.element(tid);
    return !element ||
      (element.tagName !== "TEXTAREA" &&
        !hasOnlyDirectText(element))
      ? false
      : ((element.textContent = text),
        element.tagName === "STYLE" && (this.classRuleCache = null),
        true);
  }
  setAttribute(
    tid: number,
    name: string,
    attributeValue: string | null | undefined,
  ): boolean {
    let element = this.element(tid);
    if (!element) return false;
    let attributeName = /[A-Z]/.test(name)
      ? ScCamelValue +
        name.replace(
          /[A-Z]/g,
          (char: string): string => "-" + char.toLowerCase(),
        )
      : name;
    attributeValue == null || attributeValue === ""
      ? element.removeAttribute(attributeName)
      : element.setAttribute(attributeName, attributeValue);
    return true;
  }
  pageFillStageTid(): number | null {
    let firstTid = this.childTids(null).find(
        (tid: number): boolean =>
          !/^(helmet|sc-helmet|script|style|template)$/i.test(
            this.tagName(tid) ?? "",
          ),
      ),
      stage = firstTid == null ? null : this.element(firstTid);
    if (
      !stage ||
      stage.tagName.toLowerCase() !== "section" ||
      !(stage.getAttribute("class") ?? "").split(/\s+/).includes("stage")
    )
      return null;
    let readStageStyle = (property: string): string =>
      getStyleProperty(
        stage.getAttribute("style"),
        property,
      ).replace(/\s/g, "");
    // stage 非空意味着 firstTid 已定义。
    return readStageStyle("width") === "100%" &&
      readStageStyle("height") === "100vh" &&
      (readStageStyle("background") || readStageStyle("background-color"))
// stage 非空意味着 firstTid 已定义。
      ? firstTid!
      : null;
  }
  pageSheets(): PageSheets {
    let styles: Element[] = [
      ...this.tpl.content.querySelectorAll("sc-helmet style"),
    ];
    return {
      styles: styles,
      css: styles
        .map((style: Element): string => style.textContent ?? "")
        .join(HtmlAuthoringCss),
    };
  }
  pageFill(): PageFill {
    let stageTid = this.pageFillStageTid(),
      { css: css } = this.pageSheets(),
      readBackground = (selector: string, property: string): string =>
        stageTid != null
          ? this.inlineStyleValue(stageTid, property)
          : getCssRuleProperty(css, selector, property),
      fill: PageFill = {
        background: readBackground("body", "background"),
        backgroundColor: readBackground("body", "background-color"),
        vars: {},
      };
    !fill.background &&
      !fill.backgroundColor &&
      (fill = {
        ...fill,
        background: readBackground("html", "background"),
        backgroundColor: readBackground("html", "background-color"),
      });
    for (let colorValue of [
      fill.background,
      fill.backgroundColor,
    ]) {
      let resolvedColor: string =
        colorValue && resolveCssVariable(css, "body", colorValue);
      resolvedColor && (fill.vars[colorValue] = resolvedColor);
    }
    return fill;
  }
  setPageFill(declarations: StyleDeclaration[]): boolean {
    let stageTid = this.pageFillStageTid();
    if (stageTid != null) {
      let hasChanged = false;
      for (let declaration of declarations)
        this.inlineStyleValue(stageTid, declaration.prop) !==
          (declaration.value ?? "") &&
          this.setStyleProperty(stageTid, declaration.prop, declaration.value) &&
          (hasChanged = true);
      return hasChanged;
    }
    let backgroundProps = ["background", "background-color"],
      { styles: styleElements, css: css } = this.pageSheets();
    if (
      styleElements.some(
        (style: Element): unknown =>
          stripCssNestedContent(style.textContent ?? ""),
      )
    )
      return false;
    let updatedCss: string =
      backgroundProps.every(
        (property: string): boolean =>
          !getCssRuleProperty(css, "body", property),
      ) &&
      backgroundProps.some(
        (property: string): boolean =>
          getCssRuleProperty(css, "html", property),
      )
        ? updateCssRuleProperties(
            css,
            "html",
            backgroundProps.map(
              (property: string): { prop: string; value: null } => ({
                prop: property,
                value: null,
              }),
            ),
            backgroundProps,
            false,
          )
        : css;
    updatedCss = updateCssRuleProperties(
      updatedCss,
      "body",
      declarations,
      backgroundProps,
    );
    let cssParts = updatedCss.split(HtmlAuthoringCss);
    if (updatedCss === css || cssParts.length !== Math.max(1, styleElements.length))
      return false;
    if (styleElements.length === 0) {
      let helmet = document.createElement(
          "sc-helmet",
        ),
        styleElement = document.createElement("style");
      styleElement.textContent = cssParts[0];
      helmet.appendChild(styleElement);
      this.tpl.content.appendChild(helmet);
    } else
      cssParts.forEach((partCss: string, index: number): void => {
        styleElements[index].textContent !== partCss &&
          (styleElements[index].textContent = partCss);
      });
    this.classRuleCache = null;
    return true;
  }
  trailingHelmet(): Element | null {
    let lastElementChild = this.tpl.content.lastElementChild;
    return lastElementChild &&
      lastElementChild.tagName.toLowerCase() === "sc-helmet" &&
      lastElementChild !== this.tpl.content.firstElementChild
      ? lastElementChild
      : null;
  }
  ensureWebfontLink(fontFamily: string): boolean {
    let fontUrl: string = buildGoogleFontsUrl(fontFamily),
      familyParam = fontFamily.trim().replace(/\s+/g, "+"),
      familyPattern = new RegExp(
        "[?&]family=" + familyParam.replace(/\+/g, "\\+") + "(?:[:&]|$)",
        "i",
      );
    for (let linkElement of this.tpl.content.querySelectorAll(
      'link[rel="stylesheet"]',
    ))
      if (
        familyPattern.test(
          (linkElement.getAttribute("href") ?? "").replace(/%20/gi, "+"),
        )
      )
        return false;
    this.appendHelmetLink(fontUrl);
    return true;
  }
  appendHelmetLink(href: string): void {
    let helmet: Element | null = this.trailingHelmet();
    helmet ||
      ((helmet = document.createElement("sc-helmet")),
      this.tpl.content.appendChild(helmet));
    let linkElement = document.createElement("link");
    linkElement.setAttribute("rel", "stylesheet");
    linkElement.setAttribute("href", href);
    helmet.appendChild(linkElement);
  }
  helmetAssets(): HelmetAssets {
    let content = this.tpl.content,
      helmets: Element[] = [...content.children].filter(
        (element: Element): boolean =>
          element.tagName.toLowerCase() === "sc-helmet",
      ),
      assets: HelmetAsset[] = [],
      hasOtherContent =
        content.querySelectorAll("sc-helmet").length !== helmets.length,
      allowedLinkAttributes = new Set([
        "rel",
        "href",
        "crossorigin",
        "referrerpolicy",
        DcTplAttribute,
      ]);
    for (let helmetChild of helmets.flatMap(
      (helmet: Element): Element[] => [...helmet.children],
    )) {
      let tagName = helmetChild.tagName.toLowerCase(),
        relValues = (helmetChild.getAttribute("rel") ?? "")
          .toLowerCase()
          .split(/\s+/);
      if (tagName === "style") {
        let cssText = helmetChild.textContent ?? "";
        [...helmetChild.attributes].some(
          (attribute: Attr): boolean =>
            attribute.name !== DcTplAttribute,
        ) || !stripLeadingCssAtRules(cssText)
          ? (hasOtherContent = true)
          : cssText.trim() !== "" &&
            assets.push({
              css: cssText,
            });
      } else if (tagName === "link" && relValues.includes("stylesheet")) {
        let href = helmetChild.getAttribute("href") ?? "";
        href === "" ||
        relValues.length !== 1 ||
        [...helmetChild.attributes].some(
          (attribute: Attr): boolean => !allowedLinkAttributes.has(attribute.name),
        )
          ? (hasOtherContent = true)
          : assets.push({
              link: href,
            });
      } else
        (tagName === "link"
          ? !relValues.every(
              (relValue: string): boolean =>
                /^(preconnect|dns-prefetch|icon|)$/.test(relValue),
            )
          : tagName !== "title" && tagName !== "meta") && (hasOtherContent = true);
    }
    for (let strayElement of content.querySelectorAll(
      'style, script, link[rel~="stylesheet" i]',
    ))
      strayElement.closest("sc-helmet") || (hasOtherContent = true);
    return {
      assets: assets,
      atomics: helmets.some(
        (helmet: Element): boolean => helmet.hasAttribute("data-dc-atomics"),
      ),
      other: hasOtherContent,
    };
  }
  carryHelmet(assets: HelmetAsset[]): boolean {
    let hasOnlyTemplateAttribute = (element: Element): boolean =>
        [...element.attributes].every(
          (attribute: Attr): boolean =>
            attribute.name === DcTplAttribute,
        ),
      existingCss = new Set(
        this.pageSheets()
          .styles.filter(hasOnlyTemplateAttribute)
          .map(
            (style: Element): string =>
              (style.textContent ?? "").trim(),
          ),
      ),
      existingLinks = new Set(
        [
          ...this.tpl.content.querySelectorAll('link[rel~="stylesheet" i]'),
        ].map((element: Element): string | null => element.getAttribute("href")),
      ),
      newAssets: HelmetAsset[] = [];
    for (let asset of assets) {
      let assetKey: string =
          "css" in asset ? asset.css.trim() : asset.link,
        knownKeys: Set<string | null> = "css" in asset ? existingCss : existingLinks;
      assetKey === "" ||
        knownKeys.has(assetKey) ||
        (knownKeys.add(assetKey), newAssets.push(asset));
    }
    if (!newAssets.some((asset: HelmetAsset): boolean => "css" in asset)) {
      for (let asset of newAssets)
        "link" in asset && this.appendHelmetLink(asset.link);
      return true;
    }
    let helmets: Element[] = [...this.tpl.content.children].filter(
        (helmet: Element): boolean =>
          helmet.tagName.toLowerCase() === "sc-helmet",
      ),
      contentIndexes = (helmet: Element): number[] =>
        [...helmet.children].flatMap(
          (child: Element, index: number): number[] =>
            /^(link|meta|script)$/i.test(child.tagName) ? [] : [index],
        ),
      allHelmets: Element[] = [...this.tpl.content.querySelectorAll("sc-helmet")],
      canHostCss = (candidateHelmet: Element | null, childCount: number): boolean =>
        newAssets.every(
          (asset: HelmetAsset, offset: number): boolean =>
            "link" in asset ||
            !allHelmets.some(
              (otherHelmet: Element): boolean =>
                otherHelmet !== candidateHelmet &&
                contentIndexes(otherHelmet).includes(childCount + offset),
            ),
        ),
      trailing = this.trailingHelmet(),
      targetHelmet: Element | null =
        helmets.find(
          (helmet: Element): boolean =>
            (helmet !== trailing || contentIndexes(helmet).length > 0) &&
            canHostCss(helmet, helmet.children.length),
        ) ?? null;
    if (!targetHelmet) {
      if (!canHostCss(null, 0)) return false;
      targetHelmet = document.createElement("sc-helmet");
      this.tpl.content.insertBefore(targetHelmet, this.tpl.content.firstChild);
    }
    for (let asset of newAssets) {
      let node: Element = document.createElement(
        "css" in asset ? "style" : "link",
      );
      "css" in asset
        ? (node.textContent = asset.css.trim())
        : (node.setAttribute("rel", "stylesheet"),
          node.setAttribute("href", asset.link));
      targetHelmet.appendChild(node);
    }
    this.classRuleCache = null;
    return true;
  }
  ensureHelmetAtomics(): boolean {
    if (this.tpl.content.querySelector("sc-helmet[data-dc-atomics]"))
      return false;
    let helmet: Element | null =
      [...this.tpl.content.children].find(
        (element: Element): boolean =>
          element.tagName.toLowerCase() === "sc-helmet",
      ) ?? null;
    helmet ||
      ((helmet = document.createElement("sc-helmet")),
      this.tpl.content.insertBefore(helmet, this.tpl.content.firstChild));
    helmet.setAttribute("data-dc-atomics", "");
    return true;
  }
  findDeckStage(targetTid?: number): DeckStage | null {
    let isDeckStage = (element: Element): boolean => {
        let tagName = element.tagName.toLowerCase();
        return (
          (tagName === "x-import" &&
            element.getAttribute("component-from-global-scope") ===
              "deck-stage") ||
          tagName === "deck-stage"
        );
      },
      isSlideTag = (tagName: string): boolean =>
        tagName !== "template" &&
        tagName !== "script" &&
        tagName !== "style" &&
        tagName !== "sc-helmet",
      describeDeckStage = (
        mountTid: number,
        mountElement: Element,
      ): DeckStage => ({
        mountTid: mountTid,
        slideEls: [...mountElement.children].filter(
          (child: Element): boolean =>
            isSlideTag(child.tagName.toLowerCase()),
        ),
        slideTids: this.childTids(mountTid).filter(
          (slideTid: number): boolean =>
            isSlideTag(this.element(slideTid)?.tagName.toLowerCase() ?? ""),
        ),
      });
    if (targetTid !== undefined) {
      let element = this.element(targetTid);
      return element && isDeckStage(element) ? describeDeckStage(targetTid, element) : null;
    }
    for (let [tid, element] of this.byTid)
      if (isDeckStage(element)) return describeDeckStage(tid, element);
    return null;
  }
  speakerNotesJson(): string[] | null {
    let element = this.tpl.content.querySelector(
      "script#speaker-notes",
    );
    if (!element) return null;
    try {
      let notes: unknown = JSON.parse(element.textContent ?? "[]");
      return Array.isArray(notes)
        ? notes.map(
            (note: unknown): string =>
              typeof note == "string" ? note : "",
          )
        : null;
    } catch {
      return null;
    }
  }
  speakerNotes(tid: number): string[] | null {
    let deckStage = this.findDeckStage(tid),
      jsonNotes = this.speakerNotesJson();
    if (deckStage) {
      let attributeNotes = deckStage.slideEls.map(
        (element: Element): string | null =>
          element.getAttribute("data-speaker-notes"),
      );
      if (attributeNotes.some((note: string | null): boolean => note !== null))
        return attributeNotes.map(
          (note: string | null, index: number): string =>
            note ?? jsonNotes?.[index] ?? "",
        );
    }
    return jsonNotes;
  }
  syncSpeakerNotesJson(tid: number): void {
    let element = this.tpl.content.querySelector(
      "script#speaker-notes",
    );
    if (!element) return;
    let notes = this.speakerNotes(tid);
    notes !== null &&
      (element.textContent =
        `
` +
        safeJsonStringify(notes, {
          space: 2,
        }) +
        `
`);
  }
  setSpeakerNote(element: Element, note: string): boolean {
    return element.getAttribute("data-speaker-notes") === note
      ? false
      : (element.setAttribute("data-speaker-notes", note), true);
  }
  attributes(tid: number): ImportAttributes {
    let element = this.element(tid);
    if (!element) return {};
    let result: ImportAttributes = {};
    for (let { name: attributeName, value: attributeValue } of [
      ...element.attributes,
    ]) {
      if (attributeName === DcTplAttribute || attributeName === "style") continue;
      let exposedName: string = attributeName.startsWith(ScCamelValue)
        ? kebabToCamelCase(
            attributeName.slice(ScCamelValue.length),
          )
        : attributeName;
      result[exposedName] = attributeValue;
    }
    return result;
  }
  removeElement(tid: number): boolean {
    let element = this.element(tid);
    return element
      ? (element.remove(),
        editorAssert(
          !element.isConnected || !this.tpl.content.contains(element),
          `removeElement(${tid}) left the element in the template`,
        ),
        true)
      : false;
  }
  restamp(): void {
    this.byTid.clear();
    this.classRuleCache = null;
    let index = 0,
      stampNode = (node: Node): void => {
        if (node.nodeType === Node.ELEMENT_NODE) {
          // 分支已确认这是元素节点。
          let element = node as Element;
          element.setAttribute(DcTplAttribute, String(index));
          this.byTid.set(index, element);
          index++;
          if (this.raw && element.tagName === "NOSCRIPT") return;
        }
        for (let child of node.childNodes) stampNode(child);
      };
    stampNode(this.tpl.content);
  }
  parentTid(tid: number): number | null {
    let parentElement = this.element(tid)?.parentElement;
    if (!parentElement) return null;
    let attribute = parentElement.getAttribute(DcTplAttribute);
    return attribute == null ? null : parseInt(attribute, 10);
  }
  childTids(tid: number | null): number[] {
    let container: Element | DocumentFragment | null =
      tid == null ? this.tpl.content : this.element(tid);
    if (!container) return [];
    let tids: number[] = [];
    for (let child of container.children) {
      let attribute = child.getAttribute(DcTplAttribute);
      attribute != null && tids.push(parseInt(attribute, 10));
    }
    return tids;
  }
  wrapElements(tids: number[], wrapperHtml: string): Element | null {
    let elements: Element[] = tids
        .map((tid: number): Element | null => this.element(tid))
        .filter((element): element is Element => element != null),
      topLevelElements: Element[] = elements
        .filter(
          (element: Element): boolean =>
            !elements.some(
              (other: Element): boolean =>
                other !== element && other.contains(element),
            ),
        )
        .sort(
          (first: Element, second: Element): number =>
            first.compareDocumentPosition(second) &
            Node.DOCUMENT_POSITION_FOLLOWING
              ? -1
              : 1,
        );
    if (topLevelElements.length === 0) return null;
    let parentNode: Node | null = topLevelElements[0].parentNode;
    // 循环条件已确认 parentNode 非空。
    for (
      ;
      parentNode &&
      !topLevelElements.every(
// 保持原实现：上面的检查/调用约定保证非空，缺失时与原来一样抛错。
        (element: Element): boolean => parentNode!.contains(element),
      );

    )
      parentNode = parentNode.parentNode;
    if (!parentNode) return null;
    for (let element of topLevelElements)
      for (
        let parentElement: Element | null = element.parentElement;
        parentElement && parentElement !== parentNode;
        parentElement = parentElement.parentElement
      ) {
        let ancestorTag = parentElement.tagName.toLowerCase();
        if (
          /^(sc-for|sc-if|svg|deck-stage|x-import|dc-import)$/.test(
            ancestorTag,
          ) ||
          parentElement.hasAttribute("data-uneditable")
        )
          return null;
      }
    if (
      parentNode instanceof Element &&
      (parentNode.tagName.toLowerCase() === "deck-stage" ||
        parentNode.hasAttribute("data-uneditable")) &&
      !topLevelElements.every(
        (element: Element): boolean => element.parentNode === parentNode,
      )
    )
      return null;
    let anchor: Node = topLevelElements[0];
    for (; anchor.parentNode && anchor.parentNode !== parentNode; )
      anchor = anchor.parentNode;
    let wrapperTemplate = document.createElement("template");
    wrapperTemplate.innerHTML = this.raw
      ? wrapperHtml
      : toParserHtml(wrapperHtml);
    let firstElementChild = wrapperTemplate.content.firstElementChild;
    if (!firstElementChild) return null;
    let container: Node | null = parentNode;
    for (
      ;
      container instanceof Element &&
      /^(sc-if|sc-for)$/.test(container.tagName.toLowerCase());

    )
      container = container.parentNode;
    if (container instanceof Element) {
      if (container.namespaceURI !== "http://www.w3.org/1999/xhtml")
        return null;
      let parentTag: string = readableTagName(
        container.tagName.toLowerCase(),
      );
      if (
        !canContainHtmlTag(parentTag, firstElementChild.tagName)
      ) {
        if (!canContainHtmlTag(parentTag, "span")) return null;
        let spanElement =
          firstElementChild.ownerDocument.createElement("span");
        for (let attribute of [...firstElementChild.attributes])
          spanElement.setAttribute(attribute.name, attribute.value);
        firstElementChild = spanElement;
      }
    }
    parentNode.insertBefore(firstElementChild, anchor);
    for (let element of topLevelElements)
      firstElementChild.appendChild(element);
    return firstElementChild;
  }
  wrapTextRuns(tid: number, includeInlineElements: boolean): Element[] {
    let element = this.element(tid),
      tagName = this.tagName(tid) ?? "";
    if (
      !element ||
      element.namespaceURI !== "http://www.w3.org/1999/xhtml" ||
      !canContainHtmlChildren(tagName) ||
      tagName === "helmet" ||
      tagName === "x-import" ||
      tagName === "dc-import"
    )
      return [];
    let hasText = (node: Node): boolean =>
        node.nodeType === 3 && (node.nodeValue ?? "").trim() !== "",
      isDroppableEdge = (node: Node): boolean =>
        (node.nodeType === 3 && !hasText(node)) ||
        node.nodeType === 8,
      // 下面的分支已确认 node 是元素节点。
      isInlineElement = (node: Node): boolean =>
        includeInlineElements &&
        node.nodeType === 1 &&
        HtmlTagNormalizationSubscribers.has(
// 上面的 nodeType 检查保证这是元素节点。
          (node as Element).tagName.toLowerCase(),
        ) &&
// 上面的 nodeType 检查保证这是元素节点。
        [...(node as Element).querySelectorAll("*")].every(
          (descendant: Element): boolean =>
            HtmlTagNormalizationSubscribers.has(
              descendant.tagName.toLowerCase(),
            ),
        ),
      runs: Node[][] = [],
      currentRun: Node[] = [],
      flushRun = (): void => {
        for (; currentRun.length > 0 && isDroppableEdge(currentRun[currentRun.length - 1]); )
          currentRun.pop();
        currentRun.some(hasText) && runs.push(currentRun);
        currentRun = [];
      };
    for (let childNode of [...element.childNodes])
      hasText(childNode) ||
      isInlineElement(childNode) ||
      (isDroppableEdge(childNode) && currentRun.length > 0)
        ? currentRun.push(childNode)
        : flushRun();
    flushRun();
    let wrappers: Element[] = [];
    for (let run of runs) {
      let firstNode = run[0];
      if (firstNode.nodeType === 3) {
        // 正则总能匹配到（可能为空串），首项一定存在。
        let leadingWhitespace = /^\s*/.exec(firstNode.nodeValue ?? "")![0]
          .length;
        // nodeType 为 3 时是 Text，可调用 splitText。
        leadingWhitespace > 0 && (run[0] = (firstNode as Text).splitText(leadingWhitespace));
      }
      let lastNode = run[run.length - 1];
      if (lastNode.nodeType === 3) {
        let lastText = lastNode.nodeValue ?? "",
          trailingWhitespace =
            lastText.length - lastText.replace(/\s+$/, "").length;
        // nodeType 为 3 时是 Text，可调用 splitText。
        trailingWhitespace > 0 && (lastNode as Text).splitText(lastText.length - trailingWhitespace);
      }
      let span = element.ownerDocument.createElement("span");
      element.insertBefore(span, run[0]);
      for (let node of run) span.appendChild(node);
      wrappers.push(span);
    }
    for (let childElement of [...element.children]) {
      if (!/^(sc-if|sc-for)$/.test(childElement.tagName.toLowerCase())) continue;
      let childTid = parseInt(
        childElement.getAttribute("data-dc-tpl") ?? "-1",
        10,
      );
      childTid >= 0 && wrappers.push(...this.wrapTextRuns(childTid, includeInlineElements));
    }
    return wrappers;
  }
  unwrapElement(tid: number): Element[] | null {
    let element = this.element(tid),
      parent: ParentNode | null | undefined = element?.parentNode;
    if (!element || !parent) return null;
    let children: Element[] = [...element.children];
    for (; element.firstChild; )
      parent.insertBefore(element.firstChild, element);
    element.remove();
    return children;
  }
  isWithin(ancestorTid: number, descendantTid: number): boolean {
    let ancestor = this.element(ancestorTid),
      current: Element | null = this.element(descendantTid);
    for (; current; ) {
      if (current === ancestor) return true;
      current = current.parentElement;
    }
    return false;
  }
  duplicateElement(tid: number): Element | null {
    let element = this.element(tid);
    if (!element || !element.parentNode) return null;
    // 元素节点的 cloneNode(true) 仍是元素节点。
    let copy = element.cloneNode(true) as Element;
    element.parentNode.insertBefore(copy, element.nextSibling);
    regenerateArrowHeadIds(this.tpl.content, [copy]);
    return copy;
  }
  subtreeHtml(tid: number): string | null {
    let element = this.element(tid);
    if (!element) return null;
    // 元素节点的 cloneNode(true) 仍是元素节点。
    let copy = element.cloneNode(true) as Element;
    copy.removeAttribute(DcTplAttribute);
    for (let node of copy.querySelectorAll(
      `[${DcTplAttribute}]`,
    ))
      node.removeAttribute(DcTplAttribute);
    let template = document.createElement("template");
    template.content.appendChild(copy);
    return fromParserHtml(template.innerHTML);
  }
  deckSlides(deckIndex: number): Element[] | null {
    let deck = [
      ...this.tpl.content.querySelectorAll(
        'x-import[component-from-global-scope="deck-stage"], deck-stage',
      ),
    ][deckIndex];
    return deck
      ? [...deck.children].filter(
          (child: Element): boolean =>
            !/^(template|script|style)$/i.test(child.tagName),
        )
      : null;
  }
  resolveSlideAnchor(anchor: SlideAnchor): Element | null {
    let slides = this.deckSlides(anchor.deck);
    if (!slides) return null;
    if (anchor.label != null) {
      let labelMatches = slides.filter(
        (element: Element): boolean =>
          element.getAttribute("data-label") === anchor.label,
      );
      if (labelMatches.length === 1) return labelMatches[0];
    }
    return slides.length !== anchor.count
      ? null
      : (slides[anchor.index] ?? null);
  }
  topLevelTags(html: string): string[] {
    let template = document.createElement("template");
    template.innerHTML = this.raw ? html : toParserHtml(html);
    return [...template.content.children].map(
      (child: Element): string =>
        readableTagName(child.tagName.toLowerCase()),
    );
  }
  insertHtml(html: string, targetTid: number | null, position: string): Element[] | null {
    let template = document.createElement("template");
    template.innerHTML = this.raw ? html : toParserHtml(html);
    let inserted: Element[] = [...template.content.children];
    if (inserted.length === 0) return null;
    let content = template.content;
    if (position === "root-end" || targetTid == null) {
      this.tpl.content.insertBefore(content, this.trailingHelmet());
      regenerateArrowHeadIds(this.tpl.content, inserted);
      return inserted;
    }
    let target = this.element(targetTid);
    if (!target) return null;
    if (position === "into") {
      if (!canContainHtmlChildren(target.tagName)) return null;
      target.appendChild(content);
    } else if (target.parentNode)
      position === "before"
        ? target.parentNode.insertBefore(content, target)
        : target.parentNode.insertBefore(content, target.nextSibling);
    else return null;
    editorAssert(
      inserted.every(
        (node: Node): boolean => this.tpl.content.contains(node),
      ),
      `insertHtml(${targetTid}, ${position}) did not land in the template`,
    );
    regenerateArrowHeadIds(this.tpl.content, inserted);
    return inserted;
  }
  isRenderedInPlace(
    tid: number,
    referenceTid: number | null,
    position: string,
  ): boolean {
    let element = this.element(tid),
      reference = referenceTid == null ? null : this.element(referenceTid);
    return !element || !reference || element === reference
      ? false
      : position === "before"
        ? directiveSiblingsAdjacent(element, reference)
        : position === "after"
          ? directiveSiblingsAdjacent(reference, element)
          : position === "into"
            ? directiveParent(element) === reference &&
              directiveSiblingsAdjacent(element, null)
            : false;
  }
  isInPlace(tid: number, referenceTid: number | null, position: string): boolean {
    let element = this.element(tid),
      reference = referenceTid == null ? null : this.element(referenceTid);
    return !element || !reference || element === reference
      ? false
      : position === "before"
        ? siblingsSeparatedOnlyByWhitespace(element, reference)
        : position === "after"
          ? siblingsSeparatedOnlyByWhitespace(reference, element)
          : position === "into"
            ? element.parentNode === reference &&
              siblingsSeparatedOnlyByWhitespace(element, null)
            : false;
  }
  blockEls(tids: number[]): Element[] | null {
    let elements: (Element | null)[] = tids.map(
      (tid: number): Element | null => this.element(tid),
    );
    if (
      elements.length === 0 ||
      elements.some((element: Element | null): boolean => !element) ||
      new Set(elements).size !== elements.length
    )
      return null;
    // 上面的检查排除了 null 元素。
    let sorted: Element[] = (elements as Element[]).sort(
      (first: Element, second: Element): number =>
        first.compareDocumentPosition(second) &
        Node.DOCUMENT_POSITION_FOLLOWING
          ? -1
          : 1,
    );
    for (let count = 1; count < sorted.length; count++)
      if (sorted[count - 1].contains(sorted[count])) return null;
    return sorted;
  }
  blockInPlace(
    blocks: Element[],
    reference: Element,
    position: string,
  ): boolean {
    if (blocks.includes(reference)) return false;
    for (let count = 1; count < blocks.length; count++)
      if (
        !directiveSiblingsAdjacent(
          blocks[count - 1],
          blocks[count],
        )
      )
        return false;
    let firstBlock = blocks[0],
      lastBlock = blocks[blocks.length - 1];
    return position === "before"
      ? directiveSiblingsAdjacent(lastBlock, reference)
      : position === "after"
        ? directiveSiblingsAdjacent(reference, firstBlock)
        : position === "into"
          ? directiveParent(firstBlock) === reference &&
            directiveSiblingsAdjacent(lastBlock, null)
          : false;
  }
  isBlockInPlace(
    tids: number[],
    referenceTid: number | null,
    position: string,
  ): boolean {
    let blocks = this.blockEls(tids),
      reference = referenceTid == null ? null : this.element(referenceTid);
    return (
      !!blocks && !!reference && this.blockInPlace(blocks, reference, position)
    );
  }
  moveBlockRelative(
    tids: number[],
    referenceTid: number,
    position: string,
  ): boolean {
    if (!this.canMoveBlockRelative(tids, referenceTid, position)) return false;
    // canMoveBlockRelative 已确认块、参考元素与父节点存在；beforeNode 只是与元素列表比较。
    let blocks = this.blockEls(tids)!,
// 保持原实现：上面的检查/调用约定保证非空，缺失时与原来一样抛错。
      reference: Element = this.element(referenceTid)!,
      newParent: Node,
      beforeNode: Node | null;
    if (position === "into") {
      newParent = reference;
      beforeNode = null;
    } else
      for (
// 保持原实现：上面的检查/调用约定保证非空，缺失时与原来一样抛错。
        newParent = reference.parentNode!,
          beforeNode = position === "before" ? reference : reference.nextSibling;
// 上面的 nodeType 检查保证这是元素节点。
        beforeNode && blocks.includes(beforeNode as Element);

      )
        beforeNode = beforeNode.nextSibling;
    for (let block of blocks)
      newParent.insertBefore(block, beforeNode);
    editorAssert(
      blocks.every(
        (block: Element): boolean => block.parentNode === newParent,
      ),
      `moveBlockRelative(${tids.join(",")} ${position} ${referenceTid}) did not land together`,
    );
    return true;
  }
  canMoveBlockRelative(
    tids: number[],
    referenceTid: number | null,
    position: string,
  ): boolean {
    let blocks = this.blockEls(tids);
    if (!blocks || position === "root-end" || referenceTid == null) return false;
    let reference = this.element(referenceTid);
    if (
      !reference ||
      blocks.some((block: Element): boolean => block.contains(reference)) ||
      this.blockInPlace(blocks, reference, position)
    )
      return false;
    if (position === "into")
      return blocks.every(
        (block: Element): boolean =>
          canContainHtmlTag(reference.tagName, block.tagName),
      );
    if (!reference.parentNode) return false;
    let parentTagName: string | null =
      reference.parentNode instanceof Element
        ? reference.parentNode.tagName
        : null;
    return (
      parentTagName == null ||
      blocks.every(
        (block: Element): boolean =>
          canContainHtmlTag(parentTagName, block.tagName),
      )
    );
  }
  canMoveRelative(
    tid: number,
    referenceTid: number | null,
    position: string,
  ): boolean {
    let element = this.element(tid);
    if (!element) return false;
    if (position === "root-end" || referenceTid == null) return true;
    let reference = this.element(referenceTid);
    return !reference ||
      reference === element ||
      this.isWithin(tid, referenceTid) ||
      this.isInPlace(tid, referenceTid, position)
      ? false
      : position === "into"
        ? canContainHtmlTag(reference.tagName, element.tagName)
        : reference.parentNode != null;
  }
  moveRelative(
    tid: number,
    referenceTid: number | null,
    position: string,
  ): boolean {
    if (!this.canMoveRelative(tid, referenceTid, position)) return false;
    // canMoveRelative 已确认元素存在。
    let element = this.element(tid)!;
    if (position === "root-end" || referenceTid == null) {
      this.tpl.content.insertBefore(element, this.trailingHelmet());
      return true;
    }
    // canMoveRelative 已确认参考元素存在。
    let reference = this.element(referenceTid)!;
    // canMoveRelative 已确认参考元素的父节点存在。
    position === "into"
      ? (reference.appendChild(element),
        editorAssert(
          element.parentElement === reference,
          `moveRelative(${tid} into ${referenceTid}) did not land in the target`,
        ))
      : position === "before"
// 保持原实现：上面的检查/调用约定保证非空，缺失时与原来一样抛错。
        ? reference.parentNode!.insertBefore(element, reference)
// 保持原实现：上面的检查/调用约定保证非空，缺失时与原来一样抛错。
        : reference.parentNode!.insertBefore(element, reference.nextSibling);
    (position === "before" || position === "after") &&
      editorAssert(
        element.parentNode === reference.parentNode,
        `moveRelative(${tid} ${position} ${referenceTid}) did not land beside the target`,
      );
    return true;
  }
  helmetClassRules(): UtilityRule[] {
    if (this.classRuleCache) return this.classRuleCache;
    let text = "";
    for (let style of this.tpl.content.querySelectorAll(
      "sc-helmet style",
    ))
      text +=
        (style.textContent ?? "") +
        `
`;
    let rules: UtilityRule[] = parseUtilityClasses(text),
      hasAtomics = !!this.tpl.content.querySelector(
        "sc-helmet[data-dc-atomics]",
      );
    this.classRuleCache = hasAtomics
      ? [...parseUtilityClassesValue, ...rules]
      : rules;
    return this.classRuleCache;
  }
  ancestorClassesOf(element: Element): Set<string> {
    let classNames = new Set<string>(),
      parentElement: Element | null = element.parentElement;
    for (; parentElement; ) {
      let attribute = parentElement.getAttribute("class");
      if (attribute)
        for (let className of attribute.split(/\s+/))
          className && classNames.add(className);
      parentElement = parentElement.parentElement;
    }
    return classNames;
  }
  effectiveStyleFor(element: Element): string {
    let inlineStyle = element.getAttribute("style") ?? "",
      classes = (element.getAttribute("class") ?? "").trim();
    return classes === ""
      ? inlineStyle
      : serializeStyleDeclarations(
          this.effectiveDeclsFor(element, classes, inlineStyle),
        );
  }
  effectiveDeclsFor(
    element: Element,
    classes: string,
    inlineStyle: string,
  ): StyleDeclarationWithSource[] {
    return mergeAuthoredStyle(
      this.helmetClassRules(),
      classes.split(/\s+/),
      inlineStyle,
      this.ancestorClassesOf(element),
    );
  }
  inlineStyleValue(tid: number, property: string): string {
    let element = this.element(tid);
    return element
      ? getStyleProperty(element.getAttribute("style"), property)
      : "";
  }
  inlineStyleAttr(tid: number): string {
    return this.element(tid)?.getAttribute("style") ?? "";
  }
  anyHasInlineDecl(tids: number[], property: string): boolean {
    let normalizedProperty: string = normalizeCssProperty(property);
    return tids.some((tid: number): boolean => {
      let declarations: StyleDeclaration[] = parseStyleDeclarations(
        this.inlineStyleAttr(tid),
      );
      return (
        declarations.some(
          (declaration: StyleDeclaration): boolean => declaration.prop === normalizedProperty,
        ) ||
        expandCssDeclarations(declarations).some(
          (declaration: StyleDeclaration): boolean => declaration.prop === normalizedProperty,
        )
      );
    });
  }
  hasAuthoredStyle(tid: number, property: string): boolean {
    let normalizedProperty: string = normalizeCssProperty(property);
    return expandCssDeclarations(
      parseStyleDeclarations(this.effectiveStyleAttr(tid)),
    ).some((declaration: StyleDeclaration): boolean => declaration.prop === normalizedProperty);
  }
  effectiveStyleAttr(tid: number): string {
    let element = this.element(tid);
    return element ? this.effectiveStyleFor(element) : "";
  }
  effectiveStyleValue(tid: number, property: string): string {
    return getStyleProperty(
      this.effectiveStyleAttr(tid),
      property,
    );
  }
  classSources(tid: number): Record<string, string> {
    let element = this.element(tid);
    if (!element) return {};
    let classes = (element.getAttribute("class") ?? "").trim();
    return classes === ""
      ? {}
      : getCssPropertySources(
          this.effectiveDeclsFor(
            element,
            classes,
            element.getAttribute("style") ?? "",
          ),
        );
  }
  classOnlyStyleAttr(tid: number): string {
    let element = this.element(tid);
    if (!element) return "";
    let classes = (element.getAttribute("class") ?? "").trim();
    return classes === ""
      ? ""
      : serializeStyleDeclarations(
          this.effectiveDeclsFor(element, classes, ""),
        );
  }
  inferDisplayValue(tid: number): string | null {
    let element = this.element(tid);
    if (!element) return null;
    let inlineProps = new Set(
        parseStyleDeclarations(
          element.getAttribute("style"),
        ).map((declaration: StyleDeclaration): string => declaration.prop),
      ),
      hasAny = (...props: string[]): boolean =>
        props.some((prop: string): boolean => inlineProps.has(prop));
    return hasAny(
      "grid",
      "grid-template",
      "grid-template-columns",
      "grid-template-rows",
      "grid-template-areas",
      "grid-auto-columns",
      "grid-auto-rows",
      "grid-auto-flow",
      "justify-items",
    )
      ? "grid"
      : hasAny(
            "flex-direction",
            "flex-wrap",
            "flex-flow",
            "justify-content",
            "align-items",
            "align-content",
            "gap",
            "row-gap",
            "column-gap",
          )
        ? "flex"
        : HtmlTagNormalizationSubscribers.has(
              this.tagName(tid) ?? "",
            )
          ? "inline"
          : null;
  }
  attribute(tid: number, name: string): string | null {
    return this.element(tid)?.getAttribute(name) ?? null;
  }
  takeMarkerAttr(attributeName: string, scopeTid?: number | null): number | null {
    let scope = scopeTid != null ? this.element(scopeTid) : null,
      firstTid: number | null = null;
    for (let [tid, element] of this.byTid)
      (scope && !scope.contains(element)) ||
        (element.hasAttribute(attributeName) &&
          (firstTid == null && (firstTid = tid),
          element.removeAttribute(attributeName)));
    return firstTid;
  }
  tagName(tid: number): string | null {
    let element = this.element(tid);
    if (!element) return null;
    let rawTag = element.tagName.toLowerCase();
    return rawTag === "sc-helmet"
      ? "helmet"
      : readableTagName(rawTag);
  }
  text(tid: number): string | null {
    let element = this.element(tid);
    return element &&
      (element.tagName === "TEXTAREA" ||
        hasOnlyDirectText(element))
      ? (element.textContent ?? "")
      : null;
  }
  setInnerHtml(tid: number, html: string): boolean {
    let element = this.element(tid);
    if (!element) return false;
    this.classRuleCache = null;
    element.innerHTML = html;
    for (let descendant of element.querySelectorAll("*")) {
      descendant.removeAttribute(DcTplAttribute);
      for (let attribute of [...descendant.attributes])
        attribute.name.startsWith("data-dc-editor-") &&
          descendant.removeAttribute(attribute.name);
    }
    return true;
  }
  setTagName(tid: number, tagName: string): boolean {
    let element = this.element(tid);
    if (!element || element.tagName.toLowerCase() === tagName) return false;
    let replacement = document.createElement(tagName);
    for (let attribute of element.attributes)
      replacement.setAttribute(attribute.name, attribute.value);
    for (; element.firstChild; ) replacement.appendChild(element.firstChild);
    element.replaceWith(replacement);
    this.byTid.set(tid, replacement);
    return true;
  }
  innerTemplateHtml(tid: number): string {
    let element = this.element(tid);
    if (!element) return "";
    // 元素节点的 cloneNode(true) 仍是元素节点。
    let copy = element.cloneNode(true) as Element;
    for (let node of copy.querySelectorAll(
      `[${DcTplAttribute}]`,
    ))
      node.removeAttribute(DcTplAttribute);
    return fromParserHtml(copy.innerHTML);
  }
  isTextEditable(tid: number): boolean {
    let element = this.element(tid);
    if (!element) return false;
    let tagName = this.tagName(tid) ?? "";
    return !canContainHtmlChildren(tagName) ||
      tagName === "helmet" ||
      tagName === "x-import" ||
      tagName === "dc-import" ||
      (HtmlAuthoringTextTspanTextpathSet.has(tagName) &&
        element.children.length > 0)
      ? false
      : isInlineTextContainer(element) &&
          !isIconOnlyElement(element);
  }
  textEditables(): TextEditEntry[] {
    let entries: TextEditEntry[] = [];
    for (let [tid, element] of this.byTid)
      this.isTextEditable(tid) &&
        entries.push(
          containsTemplateText(element)
            ? {
                tid: tid,
                seed: this.innerTemplateHtml(tid),
              }
            : {
                tid: tid,
              },
        );
    return entries;
  }
  isOutlineRow(tid: number): boolean {
    let tagName = this.tagName(tid);
    return tagName != null && this.outlineListsTag(tagName);
  }
  outlineListsTag(tagName: string): boolean {
    return tagName === "helmet"
      ? false
      : !(
          this.raw &&
          (tagName === "script" ||
            tagName === "style" ||
            tagName === "link" ||
            tagName === "noscript" ||
            tagName === "template")
        );
  }
  importTextTargets(tid: number, importOptions: { has(words: string): boolean }): ImportTextTarget[] {
    let element = this.element(tid);
    if (!element || this.isLoopDriven(tid)) return [];
    let ownTexts: string[] = [],
      deepTexts: string[] = [],
      collectTexts = (
        parent: Element,
        isDeep: boolean,
      ): void => {
        // 下面的分支已确认 node 是元素节点。
        for (let child of parent.childNodes)
          child.nodeType === Node.TEXT_NODE
            ? (isDeep ? deepTexts : ownTexts).push(child.nodeValue ?? "")
            : child.nodeType === Node.ELEMENT_NODE &&
// 上面的 nodeType 检查保证这是元素节点。
              collectTexts(child as Element, true);
      };
    collectTexts(element, false);
    ownTexts.filter((text: string): boolean => text.trim() !== "")
      .length > 1 && deepTexts.push(...ownTexts);
    // 元素存在时 tagName 非空；attributes 只收录字符串属性值。
    return componentTextOptions(
      {
// 保持原实现：上面的检查/调用约定保证非空，缺失时与原来一样抛错。
        tag: this.tagName(tid)!,
        text: this.text(tid),
        ownText: ownTexts.join(""),
        deepText: deepTexts,
// 上面的判断保证这是普通对象。
        attrs: this.attributes(tid) as Record<string, string>,
      },
      importOptions,
    );
  }
  importTexts(importOptions: { has(words: string): boolean }): ImportTextEntry[] {
    let entries: ImportTextEntry[] = [];
    for (let [tid, element] of this.byTid) {
      if (element.tagName.toLowerCase() !== "x-import") continue;
      let targets = this.importTextTargets(tid, importOptions);
      targets.length > 0 &&
        entries.push({
          tid: tid,
          targets: targets,
        });
    }
    return entries;
  }
  outline(): OutlineEntry[] {
    let shortenText = (text: string): string => {
        let collapsed = text.trim().replace(/\s+/g, " ");
        return collapsed.length > 26 ? `${collapsed.slice(0, 26)}\u2026` : collapsed;
      },
      buildOutlineNode = (element: Element): OutlineEntry | null => {
        let attribute = element.getAttribute(
          DcTplAttribute,
        );
        if (attribute == null) return null;
        let tid = parseInt(attribute, 10),
          tag: string =
            this.tagName(tid) ?? element.tagName.toLowerCase();
        if (!this.outlineListsTag(tag)) return null;
        let userLabel: string | null = element.getAttribute("data-om-label"),
          isImport = tag === "x-import" || tag === "dc-import",
          style = this.effectiveStyleFor(element),
          icon: string | undefined = tagIcon(tag),
          layout: string | null = detectContainerLayout(
            element,
            style,
          ),
          isEditableText =
            !layout &&
            tag !== "sc-if" &&
            tag !== "sc-for" &&
            this.isTextEditable(tid),
          kind = "group";
        isImport
          ? (kind = "Component")
          : tag === "sc-if"
            ? (kind = "Conditional group")
            : tag === "sc-for"
              ? (kind = "Repeating group")
              : icon
                ? (kind = icon)
                : layout === "column"
                  ? (kind = "Column")
                  : layout === "row"
                    ? (kind = "Row")
                    : layout === "grid"
                      ? (kind = "Grid")
                      : (ModelDomTextSubscribers.has(tag) ||
                          (element.children.length === 0 &&
                            (element.textContent ?? "").trim() !== "") ||
                          isEditableText) &&
                        (kind = "Text");
        let component: ComponentImport | null = isImport
            ? parseComponentImport(
                tag,
                this.attributes(tid),
              )
            : null,
          label = userLabel || component?.name || kind,
          glyph: string | undefined = labelToElementKind(kind, layout),
          authoredLabel =
            element.getAttribute("data-label") ||
            element.getAttribute("data-screen-label") ||
            element.getAttribute("aria-label") ||
            element.getAttribute("label") ||
            "",
          slideLabel: string | null = slideElementLabel(element),
          detail: string | undefined;
        if (component) detail = userLabel ? component.ref : component.scope;
        else if (isImport)
          detail =
            element.getAttribute("component-from-global-scope") ||
            element.getAttribute("component") ||
            element.getAttribute("name") ||
            (element.getAttribute("from") || "")
              .split("/")
              .pop()
              ?.replace(/(\.dc)?\.[a-z]+(\?.*)?$/i, "") ||
            undefined;
        else if (slideLabel) {
          let titleElement = element.querySelector(
              "h1, h2, h3, [data-title]",
            ),
            sourceText: string =
              authoredLabel ||
              (titleElement?.textContent ?? "") ||
              (hasOnlyDirectText(element)
                ? (element.textContent ?? "")
                : "");
          detail = sourceText.trim()
            ? `${slideLabel} \xB7 ${shortenText(sourceText)}`
            : slideLabel;
        } else if (authoredLabel) detail = shortenText(authoredLabel);
        else if (hasOnlyDirectText(element) || isEditableText) {
          let ownText = (element.textContent ?? "").trim();
          ownText && (detail = `\u201C${shortenText(ownText)}\u201D`);
        } else if (
          element.children.length > 0 &&
          tag !== "sc-if" &&
          tag !== "sc-for"
        ) {
          let handle = this.handleOf(element),
            previewText = handle.startsWith("<")
              ? elementTextPreview(element)
              : "";
          handle.startsWith("<")
            ? previewText && (detail = `\u201C${shortenText(previewText)}\u201D`)
            : (detail = handle);
        }
        let isHidden =
            getStyleProperty(
              element.getAttribute("style"),
              "display",
            ).trim() === "none",
          isLocked =
            element.parentElement?.tagName.toLowerCase() === "deck-stage" ||
            element.parentElement?.hasAttribute("data-uneditable") ===
              true ||
            element.hasAttribute("data-uneditable") ||
            tag === "deck-stage",
          childNodes: OutlineEntry[] = [];
        for (let childElement of element.children) {
          let childNode = buildOutlineNode(childElement);
          childNode && childNodes.push(childNode);
        }
        return {
          tid: tid,
          tag: tag,
          kind: kind,
          label: label,
          hidden: isHidden,
          children: childNodes,
          ...(glyph
            ? {
                glyph: glyph,
              }
            : {}),
          ...(userLabel
            ? {
                userLabel: userLabel,
              }
            : {}),
          ...(detail
            ? {
                detail: detail,
              }
            : {}),
          ...(isImport && !component
            ? {
                grayed: true,
              }
            : {}),
          ...(component
            ? {
                component: component,
              }
            : {}),
          ...(isLocked
            ? {
                noHide: true,
              }
            : {}),
        };
      },
      nodes: OutlineEntry[] = [];
    for (let rootElement of this.tpl.content.children) {
      let node = buildOutlineNode(rootElement);
      node && nodes.push(node);
    }
    return nodes;
  }
  isTextual(tid: number): boolean {
    let element = this.element(tid);
    if (!element) return false;
    if (ModelDomTextSubscribers.has(this.tagName(tid) ?? ""))
      return true;
    for (let child of element.childNodes)
      if (
        child.nodeType === Node.TEXT_NODE &&
        (child.nodeValue ?? "").trim() !== ""
      )
        return true;
    return false;
  }
  handleOf(element: Element): string {
    let id = (element.getAttribute("id") ?? "").trim(),
      className = (element.getAttribute("class") ?? "")
        .replace(/\{\{[\s\S]*?\}\}/g, " ")
        .split(/\s+/)
        .find(
          (name: string): boolean =>
            /^[\w-]+$/.test(name) &&
            !HtmlAuthoringSubscribers.has(name),
        ),
      handle = /^[\w-]+$/.test(id)
        ? "#" + id
        : className
          ? "." + className
          : `<${readableTagName(element.tagName.toLowerCase())}>`;
    return handle.length > 28 ? handle.slice(0, 27) + "\u2026" : handle;
  }
  typeTextRules(css: string, tagName: string): StyleDeclaration[] {
    this.pageTextCache?.css !== css &&
      (this.pageTextCache = {
        css: css,
        byTag: new Map(),
      });
    // 下面的分支会保证缓存与 entry 有值。
    let entry: StyleDeclaration[] | undefined = this.pageTextCache!.byTag.get(tagName);
    // 右侧赋值后 entry 一定有值。
    entry ||
      ((entry = getUnconditionalCssDeclarations(
        css,
        tagName,
        ModelDomTextSplitValue,
      )),
// 保持原实现：上面的检查/调用约定保证非空，缺失时与原来一样抛错。
      this.pageTextCache!.byTag.set(tagName, entry!));
    // 上面的赋值保证 entry 有值。
    return entry!;
  }
  inheritedTextStyle(tid: number): InheritedTextStyle[] {
    let element = this.element(tid);
    if (!element) return [];
    let { css: css } = this.pageSheets(),
      coveredProps = new Set<string>(),
      inherited: InheritedTextStyle[] = [],
      isNeutral = (cssValue: string): boolean =>
        /^(|inherit|unset)$/i.test(cssValue),
      collectFrom = (
        declarations: StyleDeclaration[],
        source: string | null,
        sourceTid: number | null = null,
      ): void => {
        let entries = new Map<string, { v: string; i: number }>(
            declarations.map(
              (declaration: StyleDeclaration, index: number): [string, { v: string; i: number }] => [
                declaration.prop,
                {
                  v: declaration.value.trim(),
                  i: index,
                },
              ],
            ),
          ),
          fontEntry = entries.get("font"),
          fontIndex = fontEntry && !isNeutral(fontEntry.v) ? fontEntry.i : -1;
        for (let prop of ModelDomTextSplitValue) {
          let propEntry = entries.get(prop);
          if (
            coveredProps.has(prop) ||
            !propEntry ||
            isNeutral(propEntry.v) ||
            (propEntry.i < fontIndex &&
              fontInheritanceProperties.includes(prop))
          )
            continue;
          // 前面的比较已确认该长属性存在。
          let longhandsOverrideFont =
            prop === "font" &&
            fontInheritanceProperties.some(
              (longhand: string): boolean =>
                coveredProps.has(longhand) ||
                ((entries.get(longhand)?.i ?? -1) > fontIndex &&
// 保持原实现：上面的检查/调用约定保证非空，缺失时与原来一样抛错。
                  !isNeutral(entries.get(longhand)!.v)),
            );
          coveredProps.add(prop);
          !longhandsOverrideFont &&
            source != null &&
            !/^(initial|revert|revert-layer)$/i.test(propEntry.v) &&
            inherited.push({
              prop: prop,
              value: propEntry.v,
              from: source,
              fromTid: sourceTid,
            });
        }
        if (fontIndex >= 0)
          for (let prop of fontInheritanceProperties)
            coveredProps.add(prop);
      };
    for (
      let ancestor: Element | null = element;
      ancestor;
      ancestor = ancestor.parentElement
    ) {
      let tagName: string = readableTagName(
        ancestor.tagName.toLowerCase(),
      );
      if (
        ancestor === element &&
        ModelDomTextButtonInputPattern.test(tagName)
      )
        return [];
      let ancestorTid = parseInt(
        ancestor.getAttribute(DcTplAttribute) ?? "",
        10,
      );
      collectFrom(
        [
          ...this.typeTextRules(css, tagName),
          ...parseStyleDeclarations(
            this.effectiveStyleFor(ancestor),
          ),
        ],
        ancestor === element ? null : this.handleOf(ancestor),
        Number.isNaN(ancestorTid) ? null : ancestorTid,
      );
      if (ModelDomTextButtonInputPattern.test(tagName)) return inherited;
      for (let inheritedProp of (Object.hasOwn(
        ModelDomTextH1H2H3Config,
        tagName,
      )
        ? ModelDomTextH1H2H3Config[tagName]
        : ""
      ).split(" "))
        coveredProps.add(inheritedProp);
      tagName === "a" && ancestor.hasAttribute("href") && coveredProps.add("color");
    }
    for (let selector of ["body", "html"])
      collectFrom(this.typeTextRules(css, selector), selector);
    return inherited;
  }
};
export type DcEditorModelInstance = InstanceType<typeof DcEditorModel>;
export {
  DcEditorModel,
  ModelDcEditorModelAbbrCitePattern,
  ModelDcEditorModelStyleScriptPattern,
};
