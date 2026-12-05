// @vitest-environment happy-dom
import { afterEach, expect, it } from "vitest";
import { setUiLocale } from "@minedesign/contracts/ui-locale";
import {
  designSystemSections,
  initialDesignSystemSection,
  isDesignSystemSection,
  isExtraTokenSection,
  PENDING_DESIGN_SYSTEM_SECTIONS,
} from "./design-system-sections";

afterEach(() => {
  setUiLocale("en");
  window.history.replaceState(null, "", "/");
});

it("token 族章节需要 family- 前缀并带上族名", () => {
  expect(isExtraTokenSection("family-motion")).toBe(true);
  expect(isExtraTokenSection("family-")).toBe(false);
  expect(isExtraTokenSection("colors")).toBe(false);
});

it("固定章节与 token 族章节都属于本页，其他 id 不属于", () => {
  expect(isDesignSystemSection("readme")).toBe(true);
  expect(isDesignSystemSection("assets")).toBe(true);
  expect(isDesignSystemSection("family-motion")).toBe(true);
  expect(isDesignSystemSection("nope")).toBe(false);
});

it("导航章节顺序：固定章节、token 族章节、组件与素材", () => {
  const rows = designSystemSections([{ key: "motion", id: "motion", title: "Motion", scale: {} as never }]);
  expect(rows.map((row) => row.id)).toEqual(["readme", "colors", "type", "spacing", "corners", "shadows", "family-motion", "components", "assets"]);
  expect(rows.find((row) => row.id === "family-motion")?.label).toBe("Motion");
});

it("章节标题随界面语言切换", () => {
  const colors = designSystemSections([])[1];
  const english = colors.label;
  setUiLocale("zh-Hans");
  expect(colors.label).not.toBe(english);
});

it("等待加载时的章节不含概览", () => {
  expect(PENDING_DESIGN_SYSTEM_SECTIONS.map((row) => row.id)).toEqual(["colors", "type", "spacing", "corners", "shadows", "components", "assets"]);
});

it("打开页面的起始章节取自地址锚点，认不出就回到概览", () => {
  expect(initialDesignSystemSection()).toBe("readme");
  window.history.replaceState(null, "", "/#shadows");
  expect(initialDesignSystemSection()).toBe("shadows");
  window.history.replaceState(null, "", "/#unknown");
  expect(initialDesignSystemSection()).toBe("readme");
});
