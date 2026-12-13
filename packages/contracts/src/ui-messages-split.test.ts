import { describe, expect, it } from "vitest";
import { chineseMessages as fullZh, englishMessages as fullEn } from "./ui-messages.ts";
import { chineseMessages as shellZh, englishMessages as shellEn } from "./ui-messages-shell.ts";
import { chineseMessages as designZh, englishMessages as designEn } from "./ui-messages-design.ts";
import { chineseMessages as dsZh, englishMessages as dsEn } from "./ui-messages-design-system.ts";

describe("ui-messages surface split", () => {
  it("each surface dictionary matches the canonical bilingual values 1:1", () => {
    for (const [en, zh] of [
      [shellEn, shellZh],
      [designEn, designZh],
      [dsEn, dsZh],
    ] as const) {
      expect(Object.keys(en).sort()).toEqual(Object.keys(zh).sort());
      for (const [key, value] of Object.entries(en)) {
        expect(value).toBe((fullEn as Record<string, string>)[key]);
        expect((zh as Record<string, string>)[key]).toBe((fullZh as Record<string, string>)[key]);
      }
    }
  });

  it("shell excludes heavy editor domains, and editors exclude each other", () => {
    expect("canvas.deviceChrome.title" in shellEn).toBe(false);
    expect("design-system.markdown.codeBlock" in shellEn).toBe(false);
    expect("design-system.markdown.codeBlock" in designEn).toBe(false);
    expect("inspector.color.hex" in dsEn).toBe(false);
  });
});
