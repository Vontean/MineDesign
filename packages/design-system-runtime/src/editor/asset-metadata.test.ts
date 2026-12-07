// @vitest-environment happy-dom
import { beforeAll, describe, expect, it } from "vitest";
import { createDesignSystemRuntime } from "../runtime";
import {
  buildSvgPreviewDataUrl,
  formatAspectRatio,
  formatImageSpecs,
  formatLottieSpecs,
  isReversedAssetName,
  parseSvgMetadata,
  resolveAssetSurface,
} from "./asset-metadata";
import { extractLottieMetadata, isLottieJson } from "../model/lottie-detect";

beforeAll(() => {
  createDesignSystemRuntime({ boot: false });
});

describe("asset metadata & reversed surface detection", () => {
  it("recognizes reversed/white filenames including underscore separators", () => {
    for (const name of [
      "logo-white.svg",
      "brand_white.png",
      "mark-reversed.svg",
      "wordmark_knockout.svg",
      "icon-on-dark.svg",
      "lockup_on_dark.png",
      "badge-for-dark.svg",
    ]) {
      expect(isReversedAssetName(name)).toBe(true);
      expect(resolveAssetSurface({ name }, "auto")).toBe("dark");
    }

    for (const name of [
      "logo-primary.svg",
      "whitespace.svg",
      "arrow-right.svg",
      "hero.png",
    ]) {
      expect(isReversedAssetName(name)).toBe(false);
      expect(resolveAssetSurface({ name }, "auto")).toBe("light");
    }
  });

  it("lets manual dark/checker/light override reversed auto-detection", () => {
    expect(resolveAssetSurface({ name: "logo-white.svg" }, "light")).toBe("light");
    expect(resolveAssetSurface({ name: "logo-white.svg" }, "checker")).toBe("checker");
    expect(resolveAssetSurface({ name: "logo-primary.svg" }, "dark")).toBe("dark");
  });

  it("formats aspect ratios cleanly and extracts SVG & Lottie specs", () => {
    expect(formatAspectRatio(24, 24)).toBe("1:1");
    expect(formatAspectRatio(320, 200)).toBe("8:5");
    expect(formatAspectRatio(1000, 320)).toBe("3.13:1");

    const img = formatImageSpecs(1280, 720);
    expect(img.label).toBe("1280 × 720 (16:9)");

    const iconSvg = parseSvgMetadata(
      '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24"><path d="M0 0h24v24"/></svg>',
    );
    expect(iconSvg.isSmallIcon).toBe(true);
    expect(iconSvg.viewBox).toBe("0 0 24 24");

    const wideWordmarkSvg = parseSvgMetadata(
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 48"><rect width="240" height="48"/></svg>',
    );
    expect(wideWordmarkSvg.isSmallIcon).toBe(false);
    expect(wideWordmarkSvg.width).toBe(240);
    expect(wideWordmarkSvg.height).toBe(48);

    const lottieRaw = JSON.stringify({
      v: "5.9.0",
      fr: 60,
      ip: 0,
      op: 108,
      w: 280,
      h: 120,
      layers: [{ ty: 4 }],
    });
    expect(isLottieJson(lottieRaw)).toBe(true);
    const meta = extractLottieMetadata(JSON.parse(lottieRaw));
    expect(meta).not.toBeNull();
    expect(formatLottieSpecs(meta!).label).toBe("280 × 120 · 60fps · 1.8s");
  });

  it("injects currentColor preview ink only when currentColor is present", () => {
    const icon = '<svg viewBox="0 0 24 24"><path stroke="currentColor" d="M2 2"/></svg>';
    const lightUrl = decodeURIComponent(buildSvgPreviewDataUrl(icon, "light"));
    const darkUrl = decodeURIComponent(buildSvgPreviewDataUrl(icon, "dark"));
    expect(lightUrl).toContain("color:#0d0d0d");
    expect(darkUrl).toContain("color:#f4f4f5");

    const fixedWhite = '<svg viewBox="0 0 24 24"><path fill="#ffffff" d="M2 2"/></svg>';
    const fixedUrl = decodeURIComponent(buildSvgPreviewDataUrl(fixedWhite, "light"));
    expect(fixedUrl).not.toContain("color:#0d0d0d");
  });
});
