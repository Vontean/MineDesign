import { describe, expect, it } from "vitest";
import { detectTextLanguage, inferPdfLanguage, isLanguageTag, scoreLatinLanguages } from "./language";

const english = "The quick brown fox is on the road and we are not sure that this will be fine for you and for all of us in the end.";
const spanish = "El perro de la casa es muy grande y los gatos de la calle no son tan grandes como el perro de los vecinos que viven en la ciudad.";

describe("detectTextLanguage", () => {
  it("字母不足 10 个时不判断", () => {
    expect(detectTextLanguage("hello")).toBeUndefined();
  });
  it("按文字脚本判断日文、中文、韩文、希腊文", () => {
    expect(detectTextLanguage("これは日本語の文章です。ひらがなとカタカナが入っています。")).toBe("ja");
    expect(detectTextLanguage("这是一段用来判断语言的中文文字内容，没有假名。")).toBe("zh");
    expect(detectTextLanguage("이것은 한국어로 작성된 문장입니다 한글만 사용합니다")).toBe("ko");
    expect(detectTextLanguage("Αυτό είναι ένα κείμενο στα ελληνικά για δοκιμή")).toBe("el");
  });
  it("按常用词区分拉丁字母语言", () => {
    expect(detectTextLanguage(english)).toBe("en");
    expect(detectTextLanguage(spanish)).toBe("es");
  });
});

describe("scoreLatinLanguages", () => {
  it("按固定顺序给出每种语言命中的常用词数", () => {
    const scores = scoreLatinLanguages(["the", "and", "der"]);
    expect(scores.map(([language]) => language)).toEqual(["en", "es", "fr", "de", "pt", "it", "nl"]);
    expect(scores[0]).toEqual(["en", 2]);
    expect(scores[3]).toEqual(["de", 1]);
  });
});

describe("isLanguageTag", () => {
  it("只接受 2-3 位语言码加子标签", () => {
    expect(isLanguageTag("en")).toBe(true);
    expect(isLanguageTag("zh-Hans-CN")).toBe(true);
    expect(isLanguageTag("english")).toBe(false);
    expect(isLanguageTag(undefined)).toBe(false);
  });
});

describe("inferPdfLanguage", () => {
  it("文本能判断时以文本为准", () => {
    expect(inferPdfLanguage(spanish, "en-US")).toBe("es");
  });
  it("文本太短时沿用合法区域设置的语言码（地区子标签丢弃），否则为 und", () => {
    expect(inferPdfLanguage("hi", "en-US")).toBe("en");
    expect(inferPdfLanguage("hi", "nonsense")).toBe("und");
  });
  it("区域设置与文字脚本不符时为 und", () => {
    expect(inferPdfLanguage("Съешь же ещё этих мягких французских булок да выпей чаю", "en")).toBe("und");
  });
});
