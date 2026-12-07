import { describe, expect, it } from "vitest";
import { devicePresets, parseDeviceChrome } from "@minedesign/contracts/device-chrome";
import { deviceChromeCamera, getDeviceChromeLayout } from "./device-chrome-layout";

describe("presentation device layout", () => {
  it("preserves preset viewport dimensions and rotates the safe area", () => {
    const phone = getDeviceChromeLayout({ preset: "iphone-18-pro" });
    expect(phone).toMatchObject({ w: 402, h: 874, safeTop: 59, safeBottom: 34 });
    const rotated = getDeviceChromeLayout({ preset: "iphone-18-pro", orientation: "landscape", status: "hidden" });
    expect(rotated).toMatchObject({ w: 874, h: 402, safeTop: 20, safeBottom: 20 });
    expect(getDeviceChromeLayout({ preset: "duo-inner" }).preset).toMatchObject({ island: false });
    expect(getDeviceChromeLayout({ preset: "web-768", orientation: "landscape" })).toMatchObject({ w: 768, safeTop: 0, safeBottom: 0 });
  });

  it("centers the full shell around the existing content origin as available height changes", () => {
    const x = 300, y = 700, width = 1100, height = 750, top = 42, padding = 30;
    const layout = getDeviceChromeLayout({ preset: "macbook-14" });
    const base = { layout, x, y, width, height, top, padding, fit: true };
    const camera = deviceChromeCamera(base);
    const shellLeft = (x - layout.left - camera.x) * camera.scale;
    const shellTop = (y - layout.top - camera.y) * camera.scale;
    expect(shellLeft * 2 + layout.totalWidth * camera.scale).toBeCloseTo(width);
    expect(shellTop * 2 + layout.totalHeight * camera.scale).toBeCloseTo(height + top);
    expect(shellTop).toBeGreaterThanOrEqual(top + padding);
    expect(deviceChromeCamera({ ...base, height: height - 115 }).scale).toBeLessThan(camera.scale);
    const fill = deviceChromeCamera({ ...base, fit: false });
    expect(layout.totalWidth * fill.scale).toBeGreaterThanOrEqual(width);
    expect(layout.totalHeight * fill.scale).toBeGreaterThanOrEqual(height - top);
  });

  it("loads all 15 preset ids and consistently ignores invalid runtime metadata", () => {
    expect(Object.keys(devicePresets)).toHaveLength(15);
    for (const preset of Object.keys(devicePresets)) expect(parseDeviceChrome({ preset })).toEqual({ preset });
    expect(parseDeviceChrome({ preset: "other" })).toBeUndefined();
    expect(parseDeviceChrome({ preset: "macbook-14", visible: true })).toBeUndefined();
    expect(parseDeviceChrome(undefined)).toBeUndefined();
  });
});
