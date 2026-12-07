import { describe, expect, it } from "vitest";
import { designSystemIconFontMetadata } from "../editor-variants/icon-font";
import {
  ComponentsIconIconsValue,
  ComponentsIconResolvedValue,
  registerCdsIconFontMetadata,
} from "./icon";

describe("registerCdsIconFontMetadata", () => {
  it("补充设计系统字体快照独有的码位，且不改动 cds 默认图标", () => {
    expect(ComponentsIconIconsValue.Images).toBeUndefined();
    registerCdsIconFontMetadata(designSystemIconFontMetadata);
    expect(ComponentsIconIconsValue.Images).toBe(57736);
    expect(ComponentsIconResolvedValue.JustifyCenter).toBe(57731);
    expect(ComponentsIconIconsValue.Activity).toBe(57344);
  });
});
