import { letterPattern } from "./text-encoding";

/** 语言代码与它的常用词表（空格分隔），用来区分拉丁字母语言。 */
const latinCommonWords: readonly (readonly [string, string])[] = [
  [
    "en",
    "the and of to in is for that with on are as be this by from at or an was it you your we our not have has will can",
  ],
  [
    "es",
    "de la el en y los las del que por con para una un es se no su al como m\xE1s lo sus este esta son",
  ],
  [
    "fr",
    "de la le les et des en du une un est pour que dans qui par sur au pas plus avec ce cette nous vous sont ne",
  ],
  [
    "de",
    "der die und das in den von zu mit ist f\xFCr auf dem des eine ein im nicht sich auch als an es wir sie werden bei oder",
  ],
  [
    "pt",
    "de da do em para com que os as uma um dos das n\xE3o por mais se na no ao como \xE9 s\xE3o seu sua",
  ],
  [
    "it",
    "di il la che in per del con le della un una dei \xE8 al non da sono alla pi\xF9 come gli delle nel questo",
  ],
  [
    "nl",
    "de het van een en in is op te voor met dat die zijn niet aan er om ook als bij door wordt deze dit wij",
  ],
];
/** 文字几乎全属于某个非拉丁文字时，直接判定语言。 */
const languageScriptDetectors: readonly (readonly [string, RegExp])[] = [
  ["he", /(?=\p{L})[֐-׿]/gu],
  ["th", /(?=\p{L})[฀-๿]/gu],
  ["el", /(?=\p{L})[Ͱ-Ͽ]/gu],
];
const kanaPattern = /(?=\p{L})[぀-ヿｦ-ﾟ]/gu;
const hanPattern = /[㐀-䶿一-鿿]/gu;
const hangulPattern = /(?=\p{L})[가-힣ᄀ-ᇿ]/gu;
const latinScriptPattern = /\p{Script=Latin}/gu;
const languageTagPattern = /^[A-Za-z]{2,3}(?:-[A-Za-z0-9]{1,8}){0,3}$/;
/** 区域设置核对用：文字脚本、对应的 ISO 15924 码、属于该脚本的语言码。 */
const localeScriptRules: readonly (readonly [RegExp, string, string])[] = [
  [
    /\p{Script=Latin}/gu,
    "Latn",
    "en es fr de pt it nl ca gl eu pl cs sk sl hu ro hr bs sq sv da nb nn no fi et lv lt is ga cy mt tr az uz tk id ms vi tl fil sw af zu xh yo ha so lb eo la",
  ],
  [/\p{Script=Cyrillic}/gu, "Cyrl", "ru uk be bg mk sr kk ky mn tg"],
  [/\p{Script=Arabic}/gu, "Arab", "ar fa ur ps ug sd ckb"],
  [/\p{Script=Devanagari}/gu, "Deva", "hi mr ne sa"],
  [/\p{Script=Bengali}/gu, "Beng", "bn as"],
  [/\p{Script=Gurmukhi}/gu, "Guru", "pa"],
  [/\p{Script=Gujarati}/gu, "Gujr", "gu"],
  [/\p{Script=Tamil}/gu, "Taml", "ta"],
  [/\p{Script=Telugu}/gu, "Telu", "te"],
  [/\p{Script=Kannada}/gu, "Knda", "kn"],
  [/\p{Script=Malayalam}/gu, "Mlym", "ml"],
  [/\p{Script=Sinhala}/gu, "Sinh", "si"],
  [/\p{Script=Thai}/gu, "Thai", "th"],
  [/\p{Script=Lao}/gu, "Laoo", "lo"],
  [/\p{Script=Khmer}/gu, "Khmr", "km"],
  [/\p{Script=Myanmar}/gu, "Mymr", "my"],
  [/\p{Script=Georgian}/gu, "Geor", "ka"],
  [/\p{Script=Armenian}/gu, "Armn", "hy"],
  [/\p{Script=Ethiopic}/gu, "Ethi", "am ti"],
  [/\p{Script=Hebrew}/gu, "Hebr", "he iw yi"],
  [/\p{Script=Greek}/gu, "Grek", "el"],
  [
    /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/gu,
    "Hani Hans Hant Jpan",
    "zh ja yue",
  ],
  [/\p{Script=Hangul}/gu, "Hang Kore", "ko"],
];

/**
 * 从文本判断语言，返回 BCP 47 语言码（`ja`、`zh`、`ko`、`he`、`th`、`el` 或拉丁字母语言）。
 * 只看前 20 万个字符；字母不足 10 个、或没有一种语言明显占优时返回 `undefined`。
 */
export function detectTextLanguage(text: string): string | undefined {
  let value = text.slice(0, 2e5),
    callback = (pattern: RegExp): number => (value.match(pattern) ?? []).length,
    letterCount = callback(/\p{L}/gu);
  if (letterCount < 10) return;
  let [kanaCount, cjkCount, koreanCount] = [
      callback(kanaPattern),
      callback(hanPattern),
      callback(hangulPattern),
    ],
    weightedCount = letterCount + 2 * (kanaCount + cjkCount + koreanCount),
    exceedsThreshold = (count: number, weight: number = 1): boolean =>
      count * weight * 2 > weightedCount;
  if (exceedsThreshold(kanaCount + cjkCount, 3))
    return kanaCount >= 2 && kanaCount * 12 >= kanaCount + cjkCount
      ? "ja"
      : kanaCount * 12 < kanaCount + cjkCount && koreanCount === 0
        ? "zh"
        : undefined;
  if (exceedsThreshold(koreanCount, 3)) return "ko";
  for (let [language, pattern] of languageScriptDetectors)
    if (exceedsThreshold(callback(pattern))) return language;
  if (!exceedsThreshold(callback(latinScriptPattern))) return;
  let latinScores = [
      ...scoreLatinLanguages(value.toLowerCase().match(/\p{L}+/gu) ?? []),
    ].sort((left, right) => right[1] - left[1]),
    [bestLanguage, secondBest] = [latinScores[0], latinScores[1]];
  return bestLanguage[1] >= 5 && bestLanguage[1] >= 2 * secondBest[1] ? bestLanguage[0] : undefined;
}
/** 每种拉丁字母语言的常用词在 `words` 里出现的次数，顺序同 `latinCommonWords`。 */
export function scoreLatinLanguages(words: readonly string[]): [string, number][] {
  return latinCommonWords.map(([language, commonWords]): [string, number] => {
    let values = new Set(commonWords.split(" "));
    return [language, words.reduce((score, word) => score + (values.has(word) ? 1 : 0), 0)];
  });
}
/** 是否是形如 `en`、`zh-Hans-CN` 的语言标签（2-3 位语言码加至多 3 段子标签）。 */
export function isLanguageTag(tag: unknown): tag is string {
  return typeof tag == "string" && languageTagPattern.test(tag);
}
/**
 * 给 PDF 的 `/Lang` 定语言：先看文本内容，判断不出再用 `locale`（默认浏览器语言）。
 * 区域设置与文本的文字不符时返回 `und`（未确定）。
 */
export function inferPdfLanguage(
  text: string,
  locale: string | undefined = (globalThis as { navigator?: { language?: string } }).navigator?.language,
): string {
  let value = detectTextLanguage(text);
  if (value !== undefined) return value;
  if (!isLanguageTag(locale)) return "und";
  let [localeLanguageCode, ...scriptSubtag] = locale.toLowerCase().split("-"),
    scriptMatch = scriptSubtag.find((subtag) => /^[a-z]{4}$/.test(subtag)),
    localeTag =
      localeLanguageCode +
      (scriptMatch === undefined
        ? ""
        : "-" + scriptMatch[0].toUpperCase() + scriptMatch.slice(1)),
    sampleText = text.slice(0, 2e5),
    length = (sampleText.match(/\p{L}/gu) ?? []).length;
  if (length < 10) return localeTag;
  for (let [scriptPattern, scriptCodes, languageCodes] of localeScriptRules) {
    let scriptLetterCount = (sampleText.match(scriptPattern) ?? []).filter((character) =>
      letterPattern.test(character),
    ).length;
    if (scriptLetterCount * 2 <= length) continue;
    if (
      !(scriptMatch !== undefined
        ? scriptCodes.toLowerCase().split(" ").includes(scriptMatch)
        : languageCodes.split(" ").includes(localeLanguageCode)) ||
      (localeLanguageCode === "en" &&
        (sampleText.match(/[A-Za-z]/g) ?? []).length * 40 < scriptLetterCount * 39)
    )
      return "und";
    if (latinCommonWords.some(([languageCode]) => languageCode === localeLanguageCode)) {
      let words = sampleText.toLowerCase().match(/\p{L}+/gu) ?? [],
        scores = scoreLatinLanguages(words),
        languageScore = scores.find(([languageCode]) => languageCode === localeLanguageCode)![1];
      if (
        scores.some(([, score]) => score > languageScore) ||
        (words.length >= 30 && languageScore * 16 < words.length)
      )
        return "und";
    }
    return localeTag;
  }
  return "und";
}
