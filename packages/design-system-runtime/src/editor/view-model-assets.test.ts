// @vitest-environment happy-dom
import { beforeAll, describe, expect, it } from "vitest";
import { createDesignSystemRuntime } from "../runtime";
import { parsedDesignSystem, parseDesignSystemContent } from "../model/derive-system";
import { assetKindForPath } from "../model/file-policy";
import { assetGroupsForEditor } from "./view-model";

beforeAll(() => {
  createDesignSystemRuntime({ boot: false });
});

describe("asset groups view-model, README extraction & kind policy", () => {
  it("extracts group README.md out of asset cards and preserves visual/font/lottie/pdf kinds", () => {
    const lottiePayload = JSON.stringify({
      v: "5.9.0",
      fr: 60,
      ip: 0,
      op: 60,
      w: 120,
      h: 120,
      layers: [{ ty: 4 }],
    });
    const files: Record<string, string> = {
      "design-system.json": JSON.stringify({ v: 1, name: "Assets Spec" }),
      "tokens.json": JSON.stringify({ color: { tokens: [{ name: "ink", value: "#111111" }] } }),
      "assets/Icons/README.md": "# Icons\n\nUse 24px icons with currentColor stroke across light and dark surfaces.",
      "assets/Icons/check.svg": '<svg viewBox="0 0 24 24"><path stroke="currentColor" d="M4 12"/></svg>',
      "assets/Icons/guide.pdf": "data:application/pdf;base64,JVBERi0xLjcK",
      "assets/Motion/pulse.json": lottiePayload,
      "assets/Motion/badge.lottie": "data:application/zip+dotlottie;base64,UEsFBgAAAAAAAAAAAAAAAAAAAAAAAA==",
      "assets/Fonts/display.woff2": "data:font/woff2;base64,d09GMg==",
    };

    const parsed = parsedDesignSystem(parseDesignSystemContent({ v: 2, files }));
    const groups = assetGroupsForEditor(parsed.assetGroups, parsed.files);

    const icons = groups.find((g) => g.name === "Icons");
    expect(icons).toBeDefined();
    expect(icons!.readme?.path).toBe("assets/Icons/README.md");
    expect(icons!.readme?.summary).toContain("Use 24px icons");
    expect(icons!.assets.map((a) => a.name)).toEqual(["check.svg", "guide.pdf"]);
    expect(icons!.assets.find((a) => a.name === "guide.pdf")?.kind).toBe("other");

    const motion = groups.find((g) => g.name === "Motion");
    expect(motion).toBeDefined();
    expect(motion!.assets.map((a) => [a.name, a.kind])).toEqual([
      ["badge.lottie", "lottie"],
      ["pulse.json", "lottie"],
    ]);

    const fonts = groups.find((g) => g.name === "Fonts");
    expect(fonts).toBeDefined();
    expect(fonts!.assets.map((a) => [a.name, a.kind])).toEqual([
      ["display.woff2", "font"],
    ]);

    expect(assetKindForPath("assets/Motion/pulse.json", lottiePayload)).toBe("lottie");
    expect(assetKindForPath("assets/Motion/config.json", '{"name":"x"}')).toBe("other");
    expect(assetKindForPath("assets/Icons/guide.pdf")).toBe("other");
  });
});
