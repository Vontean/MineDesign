import { afterEach, describe, expect, it } from "vitest";
import { setUiLocale } from "@minedesign/contracts/ui-locale";
import { designSystemShortcutVariants } from "../editor-variants/shortcut";
import { formatShortcutChord, parseSingleShortcut, splitShortcutChords } from "./shortcut";

describe("快捷键读屏文案", () => {
  afterEach(() => setUiLocale("en"));

  it("cds 默认使用当前界面语言的 Control/Delete", () => {
    setUiLocale("zh-Hans");
    expect(formatShortcutChord("ctrl+delete", true)[0]?.spoken).toBe("控件");
    expect(formatShortcutChord("ctrl+delete", true)[1]?.spoken).toBe("删除");
    expect(parseSingleShortcut("ctrl+a", false)).toBe("控件+a");
    expect(parseSingleShortcut("delete", false)).toBe("Backspace");
  });

  it("设计系统覆盖表保持改造前的英文文案", () => {
    setUiLocale("zh-Hans");
    const chords = formatShortcutChord(
      "ctrl+delete",
      true,
      designSystemShortcutVariants.spokenLabels,
    );
    expect(chords[0]?.spoken).toBe("Control");
    expect(chords[1]?.spoken).toBe("Delete");
    expect(
      parseSingleShortcut(
        "ctrl+a",
        false,
        designSystemShortcutVariants.ariaLabels,
      ),
    ).toBe("Control+a");
    expect(
      parseSingleShortcut(
        "delete",
        false,
        designSystemShortcutVariants.ariaLabels,
      ),
    ).toBe("Backspace");
  });
});

describe("快捷键的字符串与数组形式", () => {
  afterEach(() => setUiLocale("en"));

  it("字符串按空格拆成多段组合键", () => {
    expect(splitShortcutChords(" cmd + k  cmd+s ")).toEqual(["cmd+k", "cmd+s"]);
    expect(splitShortcutChords("")).toEqual([]);
  });

  it("数组每项是一段，结果与等价字符串一致", () => {
    expect(splitShortcutChords(["cmd + k", "cmd+s"])).toEqual(["cmd+k", "cmd+s"]);
    expect(splitShortcutChords([" ", "g d"])).toEqual(["g", "d"]);
    expect(parseSingleShortcut(["ctrl+a"], false)).toBe(parseSingleShortcut("ctrl+a", false));
    expect(parseSingleShortcut(["ctrl+a", "b"], false)).toBeUndefined();
  });
});
