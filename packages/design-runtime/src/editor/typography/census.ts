import { uiMessage } from '@minedesign/contracts/ui-messages';
/** Restored application module; prepare first, initialize in original order. */
import {
  type Dynamic,
} from "../../runtime-types";
import { parseStyleDeclarations } from "../css/declarations";
import { svgShapeTags } from "../inspector/style-metadata";
import { findSvgShaft } from "../svg/arrow-properties";

const TypographyCensusBorderBorderWidthBorderStyleValues = [
  "border",
  "border-width",
  "border-style",
  "border-color",
  "border-top",
  "border-right",
  "border-bottom",
  "border-left",
  "border-top-width",
  "border-right-width",
  "border-bottom-width",
  "border-left-width",
  "border-top-style",
  "border-right-style",
  "border-bottom-style",
  "border-left-style",
  "border-top-color",
  "border-right-color",
  "border-bottom-color",
  "border-left-color",
];
const TypographyCensusSubscribers = new Set(
  TypographyCensusBorderBorderWidthBorderStyleValues,
);
const TypographyCensusPattern = /^\s*M\s*([\d.eE+-]+)[\s,]+([\d.eE+-]+)\s*L\s*([\d.eE+-]+)[\s,]+([\d.eE+-]+)\s*$/;
const TypographyCensusItems: [RegExp, string][] = [
  [/eyebrow|kicker|overline/i, "Eyebrow"],
  [/subhead|\blead\b|\bdek\b|intro|standfirst/i, "Lead"],
  [/display|hero-?title/i, "Display"],
  [/caption|footnote|\bmeta\b|footer|fine-?print|muted|byline/i, "Caption"],
  [/quote/i, "Quote"],
  [/\bcode\b|mono/i, "Code"],
  [/\bstat|metric|kpi|figure|numeral/i, "Stat"],
  [/wordmark|logo|brand/i, "Wordmark"],
  [/\bbtn\b|button|cta/i, "Button"],
  [/\bnav|menu|link/i, "Link"],
  [/label|tag\b|badge|chip|pill/i, "Label"],
];
var TypographyCensusH1H2H3Config: Record<string, string>;
function textRoleDisplayOrder(): string[] {
  return [
    "Display",
    "Heading 1",
    "Heading 2",
    "Heading 3",
    uiMessage("inspector.census.heading4"),
    uiMessage("inspector.census.heading5"),
    uiMessage("inspector.census.heading6"),
    "Lead",
    "Eyebrow",
    "Body",
    "Button",
    "Link",
    "Stat",
    "Wordmark",
    "Quote",
    "Code",
    "Label",
    "Caption",
    "Strong",
  ];
}
const TypographyCensusHeadingPattern = /^Heading( [1-6])?$/;
const CSS_VARIABLE_REFERENCE_PATTERN = /^var\(\s*(--[\w-]+)\s*(?:,[^)]*)?\)$/;
const HEX_COLOR_PATTERN = /^#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i;
const TypographyCensusRgbaPattern = /^rgba?\(\s*(\d{1,3})[\s,]+(\d{1,3})[\s,]+(\d{1,3})(?:[\s,/]+([\d.]+%?))?\s*\)$/i;
function hasAuthoredAppearance(styleText?: string): boolean {
  return parseStyleDeclarations(styleText).some(
    (declaration: { prop: string }): boolean =>
      TypographyCensusSubscribers.has(declaration.prop),
  );
}
function inspectSvgLine(svgElement?: Element | null): "height" | "width" | null {
  if (!svgElement || svgElement.tagName.toLowerCase() !== "svg") return null;
  let value: Element | null = null;
  for (let child of Array.from(svgElement.children))
    if (child.tagName.toLowerCase() === "path") {
      if (value) return null;
      value = child;
    }
  if (!value) return null;
  let pathMatch = TypographyCensusPattern.exec(
    value.getAttribute("d") ?? "",
  );
  if (!pathMatch) return null;
  let startX = +pathMatch[1],
    startY = +pathMatch[2],
    endX = +pathMatch[3],
    endY = +pathMatch[4];
  if (![startX, startY, endX, endY].every(Number.isFinite)) return null;
  let isHorizontal = Math.abs(startY - endY) < 0.01,
    isVertical = Math.abs(startX - endX) < 0.01;
  return isHorizontal && !isVertical ? "height" : isVertical && !isHorizontal ? "width" : null;
}
function selectedSvgElements(
  model: { element(tid: number): Element | null | undefined },
  elementIds: number[],
): number[] {
  let values = new Set(elementIds),
    callback = (element: Element): boolean => {
      let value = parseInt(
        element.getAttribute("data-dc-tpl") ?? "-1",
        10,
      );
      return value >= 0 && values.has(value);
    };
  return [
    ...new Set(
      elementIds.map((elementId: number): number => {
        let value = model.element(elementId);
        if (!value || !svgShapeTags.has(value.tagName.toLowerCase()))
          return elementId;
        let ancestor = value.closest("svg");
        if (!ancestor || !findSvgShaft(ancestor, callback))
          return elementId;
        let index = parseInt(
          ancestor.getAttribute("data-dc-tpl") ?? "-1",
          10,
        );
        return index >= 0 ? index : elementId;
      }),
    ),
  ];
}
function collectFontFamilies(html: string): string[] {
  let values = new Set<string>(),
    callback = (familyText: string): void => {
      let value = familyText.split(",")[0].trim().replace(/['"]/g, "");
      value && !value.includes("{{") && values.add(value);
    };
  for (let value of html.matchAll(
    /<style\b[^>]*>([\s\S]*?)<\/style>/gi,
  ))
    for (let familyMatch of value[1].matchAll(
      /font-family\s*:\s*([^;}]+)/gi,
    ))
      callback(familyMatch[1]);
  for (let value of html.matchAll(/\bstyle="([^"]*)"/gi))
    for (let familyMatch of value[1]
      .replace(/&quot;/g, "'")
      .matchAll(/font-family\s*:\s*([^;]+)/gi))
      callback(familyMatch[1]);
  return [...values];
}
function collectGoogleFontFamilies(html: string): string[] {
  let values = new Set<string>();
  for (let value of html.matchAll(
    /fonts\.googleapis\.com\/css2\?([^"')\s<>]*)/g,
  ))
    for (let familyMatch of value[1]
      .replace(/&amp;/g, "&")
      .replace(/%20|%2B/gi, "+")
      .matchAll(/(?:^|&)family=([^&:%]+)/g))
      values.add(familyMatch[1].replace(/\+/g, " ").slice(0, 60));
  return [...values].slice(0, 40);
}
function collectFontSizes(html: string): string[] {
  let values = new Set<string>(),
    value = /font-size\s*:\s*([^;">}]+)/gi,
    fontSizeMatch: RegExpExecArray | null;
  for (; (fontSizeMatch = value.exec(html)); ) {
    let fontSize = fontSizeMatch[1].trim();
    /^\d+(?:\.\d+)?(?:px|pt|em|rem|%)$/.test(fontSize) && values.add(fontSize);
  }
  return [...values];
}
function collectFontSizeFamilyUsage(html: string): Map<string, Map<string, number>> {
  let entries: Map<string, Map<string, number>> = new Map(),
    callback = (fontSize: string, family?: string | null): void => {
      if (!family || !/^\d+(?:\.\d+)?(?:px|pt)$/.test(fontSize)) return;
      let familyCounts: Map<string, number> = entries.get(fontSize) ?? new Map();
      familyCounts.set(family, (familyCounts.get(family) ?? 0) + 1);
      entries.set(fontSize, familyCounts);
    },
    classEntries: Map<string, Map<string, number>> = new Map(),
    value: RegExpExecArray | null,
    tagPattern = /<([a-z][a-z0-9-]*)\b([^<>]*)>/gi;
  for (; (value = tagPattern.exec(html)); ) {
    let tagName = value[1].toLowerCase(),
      attributes = value[2],
      classNames = /\bclass="([^"]*)"/.exec(attributes)?.[1] ?? "";
    for (let className of classNames.split(/\s+/).filter(Boolean)) {
      let usageCounts: Map<string, number> = classEntries.get(className) ?? new Map();
      usageCounts.set(tagName, (usageCounts.get(tagName) ?? 0) + 1);
      classEntries.set(className, usageCounts);
    }
    let inlineFontSize = /font-size\s*:\s*([^;"]+)/i
      .exec(/\bstyle="([^"]*)"/.exec(attributes)?.[1] ?? "")?.[1]
      ?.trim();
    inlineFontSize &&
      callback(
        inlineFontSize,
        inferTypographyRole(tagName, classNames, /\brole="button"/.test(attributes)),
      );
  }
  let styleBlocks = [
      ...html.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi),
    ].map((declaration: RegExpMatchArray): string => declaration[1]).join(`
`),
    rulePattern = /([^{}]+)\{([^{}]*)\}/g;
  for (; (value = rulePattern.exec(styleBlocks)); ) {
    let fontSizeRule = /(?:^|[\s;])font-size\s*:\s*([^;]+)/i
      .exec(value[2])?.[1]
      ?.trim();
    if (fontSizeRule)
      for (let selector of value[1].split(",")) {
        let selectorText =
            selector
              .trim()
              .split(/[\s>+~]+/)
              .pop() ?? "",
          classNames = [...selectorText.matchAll(/\.([\w-]+)/g)].map(
            (match: RegExpMatchArray): string => match[1],
          ),
          elementName =
            /^[a-z][a-z0-9-]*/i.exec(selectorText)?.[0]?.toLowerCase() ?? "";
        !elementName &&
          classNames.length > 0 &&
          (elementName =
            [...(classEntries.get(classNames[0]) ?? new Map())].sort(
              (left: [string, number], right: [string, number]): number =>
                right[1] - left[1],
            )[0]?.[0] ?? "");
        /^(b|strong)$/.test(elementName) &&
          classNames.length === 0 &&
          (classNames = [...selector.matchAll(/\.([\w-]+)/g)].map(
            (match: RegExpMatchArray): string => match[1],
          ));
        callback(
          fontSizeRule,
          inferTypographyRole(elementName, classNames.join(" "), false),
        );
      }
  }
  return entries;
}
function collectTypographyRoles(html: string): Map<string, string> {
  let state: Record<string, string> = {
      serif: "serif",
      "ui-serif": "serif",
      "sans-serif": "sans-serif",
      "ui-sans-serif": "sans-serif",
      "system-ui": "sans-serif",
      "-apple-system": "sans-serif",
      blinkmacsystemfont: "sans-serif",
      "ui-rounded": "sans-serif",
      monospace: "monospace",
      "ui-monospace": "monospace",
    },
    callback = (styleText?: string): string | null => {
      let normalizedStyle = (styleText ?? "")
        .split(",")
        .map(
          (fontName: string): string =>
            fontName.trim().replace(/^["']|["']$/g, ""),
        )
        .filter(Boolean);
      return (
        normalizedStyle.find(
          (fontName: string): boolean =>
            !(fontName.toLowerCase() in state) &&
            !/^(cursive|fantasy|emoji|math|fangsong|inherit|initial|unset)$/i.test(
              fontName,
            ),
        ) ??
        normalizedStyle
          .map((fontName: string): string | undefined => state[fontName.toLowerCase()])
          .find((role?: string): boolean => role !== undefined) ??
        null
      );
    },
    extractFontSize = (
      styleText: string,
      isInline: boolean = false,
    ): string | null =>
      callback(
        (isInline
          ? /(?:^|[\s;])font-family\s*:\s*([^;}]+)/i
          : /(?:^|[\s;"])font-family\s*:\s*([^;"]+)/i
        )
          .exec(styleText)?.[1]
          ?.trim(),
      ),
    extractFontSizeRule = (styleText: string): string | undefined =>
      /(?:^|[\s;"])font-size\s*:\s*([^;"]+)/i.exec(styleText)?.[1]?.trim(),
    entries: Map<string, Map<string, number>> = new Map(),
    recordUsage = (fontSize?: string | null, familyName?: string | null): void => {
      if (!fontSize || !familyName || !/^\d+(?:\.\d+)?(?:px|pt)$/.test(fontSize))
        return;
      let familyUsage: Map<string, number> = entries.get(fontSize) ?? new Map();
      familyUsage.set(familyName, (familyUsage.get(familyName) ?? 0) + 1);
      entries.set(fontSize, familyUsage);
    },
    value: string | null = null,
    rule: RegExpExecArray | null,
    styleBlocks = [
      ...html.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi),
    ].map((declaration: RegExpMatchArray): string => declaration[1]).join(`
`),
    rulePattern = /([^{}]+)\{([^{}]*)\}/g;
  for (; (rule = rulePattern.exec(styleBlocks)); ) {
    /(^|,)\s*(body|html|:root)\s*(,|$)/i.test(rule[1].trim()) &&
      (value = extractFontSize(rule[2], true) ?? value);
    recordUsage(extractFontSizeRule(rule[2]), extractFontSize(rule[2], true));
  }
  let inlineStylePattern = /<[a-z][a-z0-9-]*\b[^<>]*\bstyle="([^"]*)"[^<>]*>/gi;
  for (; (rule = inlineStylePattern.exec(html)); ) {
    let inlineStyle = rule[1].replace(/&quot;/g, "'");
    recordUsage(extractFontSizeRule(inlineStyle), extractFontSize(inlineStyle));
  }
  let roleEntries: Map<string, string> = new Map(),
    fontSizePattern = /font-size\s*:\s*(\d+(?:\.\d+)?(?:px|pt))/gi;
  for (; (rule = fontSizePattern.exec(html)); )
    if (!roleEntries.has(rule[1])) {
      let roleUsage: string | null =
        [...(entries.get(rule[1]) ?? [])].sort(
          (left: [string, number], right: [string, number]): number =>
            right[1] - left[1],
        )[0]?.[0] ?? value;
      roleUsage && roleEntries.set(rule[1], roleUsage);
    }
  return roleEntries;
}
function inferTypographyRole(
  roleInput: string,
  roleOptions: string,
  elementContext: boolean,
): string | null {
  if (elementContext) return "Button";
  if (/^h[1-6]$/.test(roleInput)) return TypographyCensusH1H2H3Config[roleInput];
  for (let [value, roleName] of TypographyCensusItems)
    if (value.test(roleOptions)) return roleName;
  return TypographyCensusH1H2H3Config[roleInput] ?? null;
}
function summarizeFontSizeUsage(
  items: number[],
  fontSizeUsage: Map<number, Map<string, number>>,
): Map<number, string> {
  const roleOrder = textRoleDisplayOrder();
  let callback = (fontSize: number): number =>
      [...(fontSizeUsage.get(fontSize)?.values() ?? [])].reduce(
        (total: number, usageCount: number): number => total + usageCount,
        0,
      ),
    entries: Map<number, string[]> = new Map();
  for (let measuredFontSize of items)
    entries.set(
      measuredFontSize,
      [...(fontSizeUsage.get(measuredFontSize) ?? [])]
        .sort(
          (leftEntry: [string, number], rightEntry: [string, number]): number =>
            rightEntry[1] - leftEntry[1] ||
            roleOrder.indexOf(leftEntry[0]) -
              roleOrder.indexOf(rightEntry[0]),
        )
        .map(([fontSize]: [string, number]): string => fontSize),
    );
  // entries 的键在上一步由 items 逐个写入，取值必存在。
  let value: number =
    items
      .filter((fontSize: number): boolean => entries.get(fontSize)![0] === "Body")
      .sort(
        (leftSize: number, rightSize: number): number =>
          callback(rightSize) - callback(leftSize) || leftSize - rightSize,
      )[0] ??
    [...items].sort(
      (leftSize: number, rightSize: number): number => leftSize - rightSize,
    )[Math.floor(items.length / 2)] ??
    16;
  for (let fontSize of items)
    entries
      .get(fontSize)!
      .push(
        fontSize > value ? "Heading" : fontSize === value ? "Body" : "Caption",
      );
  let roleByFontSize: Map<number, string> = new Map(),
    headingFontSizes: number[] = [],
    values = new Set(items);
  for (let fontSize of items)
    TypographyCensusHeadingPattern.test(entries.get(fontSize)![0]) &&
      (headingFontSizes.push(fontSize), values.delete(fontSize));
  for (let roleLabel of roleOrder.filter(
    (roleName: string): boolean => !TypographyCensusHeadingPattern.test(roleName),
  )) {
    let candidateSizes: number[] = [...values]
      .filter(
        (fontSize: number): boolean => entries.get(fontSize)!.includes(roleLabel),
      )
      .sort(
        (leftSize: number, rightSize: number): number =>
          entries.get(leftSize)!.indexOf(roleLabel) -
            entries.get(rightSize)!.indexOf(roleLabel) ||
          callback(rightSize) - callback(leftSize) ||
          rightSize - leftSize,
      );
    candidateSizes[0] !== undefined &&
      (roleByFontSize.set(candidateSizes[0], roleLabel), values.delete(candidateSizes[0]));
  }
  for (let fontSize of values) fontSize > value && headingFontSizes.push(fontSize);
  headingFontSizes
    .sort((leftSize: number, rightSize: number): number => rightSize - leftSize)
    .forEach(
      (fontSize: number, headingIndex: number): Map<number, string> =>
        roleByFontSize.set(fontSize, uiMessage("inspector.census.heading") + String(headingIndex + 1)),
    );
  return roleByFontSize;
}
// session.tsx 用可选参数比较 [...collectColorTokens()] 的条目（形如 [颜色, 次数]）；
// 返回值收紧后该处会因 `[string, number] | undefined` 报错，故这里保留动态类型，待调用方补标注后收紧。
function collectColorTokens(html: string, knownTokens?: Set<string>): Dynamic {
  let entries: Map<string, string> = new Map(),
    value = /(--[\w-]+)\s*:\s*([^;"'>}]+)/g,
    colorMatch: RegExpExecArray | null;
  for (; (colorMatch = value.exec(html)); )
    entries.set(colorMatch[1], colorMatch[2].trim());
  let tokenCounts: Map<string, number> = new Map(),
    callback = (token: string): void => {
      tokenCounts.set(token, (tokenCounts.get(token) ?? 0) + 1);
    },
    colorPattern: RegExp =
      /(?:^|[\s;"'{])(?:color|background-color|border-color|fill|stroke)\s*:\s*([^;"'>}]+)/gi;
  for (; (colorMatch = colorPattern.exec(html)); ) {
    let colorValue = colorMatch[1].trim().replace(/\s*!important$/i, ""),
      tokenName: string | undefined = CSS_VARIABLE_REFERENCE_PATTERN.exec(colorValue)?.[1];
    for (
      let index = 0;
      tokenName !== undefined &&
      knownTokens?.has(tokenName) !== true &&
      entries.has(tokenName) &&
      index < 8;
      index++
    ) {
      // 循环条件已确认 entries.has(tokenName)。
      colorValue = entries.get(tokenName)!;
      tokenName = CSS_VARIABLE_REFERENCE_PATTERN.exec(colorValue)?.[1];
    }
    if (tokenName !== undefined) {
      let resolvedValue: string | null = resolveColorToken(entries, tokenName);
      knownTokens?.has(tokenName) === true &&
        callback(
          "var(" + tokenName + (resolvedValue !== null ? ", " + resolvedValue : "") + ")",
        );
      continue;
    }
    if (
      !colorValue ||
      colorValue.includes("{{") ||
      /^(none|inherit|currentcolor|transparent|initial|unset)$/i.test(colorValue)
    )
      continue;
    let normalizedColor = normalizeHexColor(colorValue);
    normalizedColor && callback(normalizedColor);
  }
  return tokenCounts;
}
function resolveColorToken(entries: Map<string, string>, tokenName: string): string | null {
  let entry: string | undefined = entries.get(tokenName);
  for (let index = 0; entry !== undefined && index < 8; index++) {
    let value = CSS_VARIABLE_REFERENCE_PATTERN.exec(entry)?.[1];
    if (value === undefined) return normalizeHexColor(entry);
    entry = entries.get(value);
  }
  return null;
}
// 调用方会把可能为 null 的背景色直接传进来（见 selection-quick-actions），这里保留动态类型以承接该既有用法。
function normalizeHexColor(color: Dynamic): string | null {
  let value: number,
    green: number,
    blue: number,
    count: number = 1,
    hexMatch = HEX_COLOR_PATTERN.exec(color.trim());
  if (hexMatch) {
    let hexValue = hexMatch[1];
    hexValue.length <= 4 &&
      (hexValue = [...hexValue]
        .map((channel: string): string => channel + channel)
        .join(""));
    value = parseInt(hexValue.slice(0, 2), 16);
    green = parseInt(hexValue.slice(2, 4), 16);
    blue = parseInt(hexValue.slice(4, 6), 16);
    hexValue.length === 8 && (count = parseInt(hexValue.slice(6, 8), 16) / 255);
  } else {
    let rgbaMatch = TypographyCensusRgbaPattern.exec(color.trim());
    if (
      !rgbaMatch ||
      ((value = +rgbaMatch[1]),
      (green = +rgbaMatch[2]),
      (blue = +rgbaMatch[3]),
      rgbaMatch[4] !== undefined &&
        (count = rgbaMatch[4].endsWith("%")
          ? parseFloat(rgbaMatch[4]) / 100
          : parseFloat(rgbaMatch[4])),
      [value, green, blue].some(
        (channel: number): boolean => channel > 255,
      ) || !(count >= 0 && count <= 1))
    )
      return null;
  }
  if (count < 0.2) return null;
  let alpha =
    "#" +
    [value, green, blue]
      .map(
        (channel: number): string => channel.toString(16).padStart(2, "0"),
      )
      .join("");
  return count >= 0.999
    ? alpha
    : "rgba(" +
        value +
        ", " +
        green +
        ", " +
        blue +
        ", " +
        String(Math.round(count * 100) / 100) +
        ")";
}
export {
  collectColorTokens,
  collectFontFamilies,
  collectFontSizeFamilyUsage,
  collectFontSizes,
  collectGoogleFontFamilies,
  collectTypographyRoles,
  hasAuthoredAppearance,
  inferTypographyRole,
  inspectSvgLine,
  normalizeHexColor,
  resolveColorToken,
  selectedSvgElements,
  summarizeFontSizeUsage,
  TypographyCensusBorderBorderWidthBorderStyleValues,
  TypographyCensusH1H2H3Config,
  TypographyCensusHeadingPattern,
  TypographyCensusItems,
  TypographyCensusPattern,
  CSS_VARIABLE_REFERENCE_PATTERN,
  HEX_COLOR_PATTERN,
  TypographyCensusRgbaPattern,
  TypographyCensusSubscribers,
};
export function installEditorTypographyCensus(): () => void {
  return () => {
    TypographyCensusH1H2H3Config = {
      get h1() { return uiMessage("inspector.census.heading1"); },
      get h2() { return uiMessage("inspector.census.heading2"); },
      get h3() { return uiMessage("inspector.census.heading3"); },
      get h4() { return uiMessage("inspector.census.heading4"); },
      get h5() { return uiMessage("inspector.census.heading5"); },
      get h6() { return uiMessage("inspector.census.heading6"); },
      get p() { return uiMessage("inspector.census.body"); },
      get li() { return uiMessage("inspector.census.body"); },
      get td() { return uiMessage("inspector.census.body"); },
      get th() { return uiMessage("inspector.census.body"); },
      get dd() { return uiMessage("inspector.census.body"); },
      get dt() { return uiMessage("inspector.census.body"); },
      get div() { return uiMessage("inspector.census.body"); },
      button: "Button",
      get a() { return uiMessage("inspector.census.link"); },
      blockquote: "Quote",
      q: "Quote",
      get code() { return uiMessage("inspector.census.code"); },
      get pre() { return uiMessage("inspector.census.code"); },
      get kbd() { return uiMessage("inspector.census.code"); },
      get small() { return uiMessage("inspector.census.caption"); },
      get figcaption() { return uiMessage("inspector.census.caption"); },
      get caption() { return uiMessage("inspector.census.caption"); },
      get label() { return uiMessage("inspector.census.label"); },
      get span() { return uiMessage("inspector.census.caption"); },
      b: "Strong",
      strong: "Strong",
      get em() { return uiMessage("inspector.census.body"); },
      get i() { return uiMessage("inspector.census.body"); },
    };
  };
}
