// 本文件的函数体会经 `toString()` 注入预览页，必须自包含，不能引用模块作用域。

/** 收集到的一条 `@font-face` 规则：`css` 是文本，`base` 是解析相对地址用的样式表地址。 */
export interface CapturedFontFace {
  css: string;
  base: string | undefined;
}

/** 预览页提供的样式能力（预览页的 window 或测试替身）。 */
interface CaptureFontPlatform {
  matchMedia?: (query: string) => { matches: boolean };
  CSS?: { supports?: (condition: string) => boolean };
}

/** 可能带媒体或条件的样式规则（`@media`、`@supports`、`@import`）。 */
type ConditionalRule = CSSRule & {
  media?: { mediaText?: string };
  conditionText?: string;
  styleSheet?: CSSStyleSheet | null;
  href?: string;
  cssRules?: CSSRuleList;
};

/**
 * 遍历页面的所有样式表（含 `@import`、`@media` 内、adoptedStyleSheets），收集 `@font-face` 规则；
 * 跨域读不了的样式表改用 fetch，仍失败则往 `warnings` 追加警告。
 */
async function resolveCaptureFonts(
  document: Document,
  platform: CaptureFontPlatform,
  warnings: string[],
): Promise<CapturedFontFace[]> {
  let items: CapturedFontFace[] = [],
    values = new Set<unknown>();
  function value(stylesheetUrl: string): boolean {
    let fontMatch =
        /[?&]family=([^:&]+):ital,wght@([01]),([\d.]+)&/.exec(stylesheetUrl),
      fonts = document.fonts;
    if (!fontMatch || !fonts) return true;
    let fontFamily = fontMatch[1].replace(/\+/g, " ").toLowerCase(),
      fontStyle = fontMatch[2] === "1" ? "italic" : "normal",
      fontWeight = fontMatch[3].replace("..", " ");
    try {
      for (let font of fonts as unknown as Iterable<FontFace>)
        if (
          font.status !== "unloaded" &&
          font.status !== "error" &&
          font.style === fontStyle &&
          font.weight === fontWeight &&
          font.family.replace(/["']/g, "").toLowerCase() === fontFamily
        )
          return true;
    } catch {
      return true;
    }
    return false;
  }
  async function fetchStylesheet(stylesheetUrl: string): Promise<void> {
    try {
      let response = await fetch(stylesheetUrl);
      if (!response.ok) throw new Error("http " + response.status);
      let fontFaceRules =
        (await response.text()).match(/@font-face\s*{[^}]*}/g) || [];
      for (let index = 0; index < fontFaceRules.length; index++)
        items.push({
          css: fontFaceRules[index],
          base: stylesheetUrl,
        });
    } catch {
      warnings.push(
        "cross-origin stylesheet " +
          stylesheetUrl +
          " could not be read; its @font-face rules are not inlined and those fonts may fall back",
      );
    }
  }
  function supportsMedia(rule: ConditionalRule): boolean {
    try {
      let mediaQuery = rule.media && rule.media.mediaText;
      if (mediaQuery)
        return platform.matchMedia ? platform.matchMedia(mediaQuery).matches : true;
      if (
        rule.conditionText !== undefined &&
        platform.CSS &&
        platform.CSS.supports
      )
        return platform.CSS.supports(rule.conditionText);
    } catch {}
    return true;
  }
  async function visitStylesheet(
    stylesheet: CSSStyleSheet | null | undefined,
    baseUrl: string | undefined,
  ): Promise<void> {
    if (
      !stylesheet ||
      values.has(stylesheet) ||
      (stylesheet.href && values.has(stylesheet.href))
    )
      return;
    values.add(stylesheet);
    stylesheet.href && values.add(stylesheet.href);
    let ownerNode = stylesheet.ownerNode as Element | null;
    if (
      stylesheet.href &&
      ownerNode &&
      ownerNode.nodeType === 1 &&
      ownerNode.hasAttribute("data-font-variant") &&
      !value(stylesheet.href)
    )
      return;
    let rules: CSSRuleList;
    try {
      rules = stylesheet.cssRules;
    } catch {
      stylesheet.href && (await fetchStylesheet(stylesheet.href));
      return;
    }
    await visitRules(rules, stylesheet.href || baseUrl);
  }
  async function visitRules(
    rules: CSSRuleList,
    baseUrl: string | undefined,
  ): Promise<void> {
    for (let index = 0; index < rules.length; index++) {
      let rule = rules[index] as ConditionalRule;
      if (rule.type === CSSRule.FONT_FACE_RULE)
        items.push({
          css: rule.cssText,
          base: baseUrl,
        });
      else if ("styleSheet" in rule) {
        if (!supportsMedia(rule)) continue;
        if (rule.styleSheet) await visitStylesheet(rule.styleSheet, baseUrl);
        else if (rule.href) {
          let href: string = rule.href;
          try {
            href = new URL(rule.href, baseUrl).href;
          } catch {}
          values.has(href) || (values.add(href), await fetchStylesheet(href));
        }
      } else
        rule.cssRules &&
          supportsMedia(rule) &&
          (await visitRules(rule.cssRules, baseUrl));
    }
  }
  try {
    for (let index = 0; index < document.styleSheets.length; index++)
      await visitStylesheet(document.styleSheets[index], document.baseURI);
    let adoptedSheets = document.adoptedStyleSheets || [];
    for (let index = 0; index < adoptedSheets.length; index++)
      await visitStylesheet(adoptedSheets[index], document.baseURI);
  } catch {}
  return items;
}
/** 页面里已加载、却没被内联的字体（会退回后备字体）逐个往 `warnings` 追加一条警告。 */
function collectUsedFontFaces(
  document: Document,
  items: readonly CapturedFontFace[],
  warnings: string[],
): void {
  try {
    if (!document.fonts || !document.fonts.forEach) return;
    let callback = (familyName: string): string =>
        familyName.replace(/^\s*["']?|["']?\s*$/g, "").toLowerCase(),
      state: Record<string, number> = {};
    for (let index = 0; index < items.length; index++) {
      let value = items[index].css.match(
        /font-family\s*:\s*([^;}]+)/i,
      );
      value && (state[callback(value[1])] = 1);
    }
    let reportedFallbacks: Record<string, number> = {};
    document.fonts.forEach((fontFace: FontFace): void => {
      let value = callback(fontFace.family);
      fontFace.status === "loaded" &&
        !state[value] &&
        !reportedFallbacks[value] &&
        ((reportedFallbacks[value] = 1),
        warnings.push(
          "font not inlined (a fallback face is used): " + fontFace.family,
        ));
    });
  } catch {}
}
export {
  collectUsedFontFaces,
  resolveCaptureFonts,
};
