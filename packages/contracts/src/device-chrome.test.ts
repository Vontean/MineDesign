import { describe, expect, it } from "vitest";
import { deviceChromeSchema, devicePresets, devicePresetSchema, parseDeviceChrome } from "./device-chrome.ts";

describe("device-chrome validation (without zod)", () => {
  it("accepts every defined preset and returns a fresh object", () => {
    expect(devicePresetSchema.options).toEqual(Object.keys(devicePresets));
    for (const preset of devicePresetSchema.options) {
      const input = { preset };
      const parsed = parseDeviceChrome(input);
      expect(parsed).toEqual({ preset });
      expect(parsed).not.toBe(input);
    }
  });

  it("accepts all optional fields and explicit undefined values", () => {
    const full = {
      preset: "iphone-18-pro",
      finish: "graphite",
      orientation: "landscape",
      status: "dark",
      safeGuides: true,
    } as const;
    expect(parseDeviceChrome(full)).toEqual(full);

    const withUndefined = { preset: "macbook-14", finish: undefined, safeGuides: undefined };
    const res = deviceChromeSchema.safeParse(withUndefined);
    expect(res.success).toBe(true);
    if (res.success) {
      expect(res.data).toEqual({ preset: "macbook-14", finish: undefined, safeGuides: undefined });
      expect("finish" in res.data).toBe(true);
      expect("orientation" in res.data).toBe(false);
    }
  });

  it("rejects unknown keys strictly", () => {
    const res = deviceChromeSchema.safeParse({ preset: "macbook-14", visible: true, extra: 1 });
    expect(res.success).toBe(false);
    expect(parseDeviceChrome({ preset: "macbook-14", visible: true })).toBeUndefined();
    if (!res.success) {
      expect(res.error.issues.some(i => i.message.includes("visible"))).toBe(true);
    }
  });

  it("rejects non-objects, arrays, missing preset, and invalid field values", () => {
    for (const bad of [null, undefined, "iphone-18-pro", 42, [], {}, { preset: "unknown" }, { preset: "__proto__" }]) {
      expect(parseDeviceChrome(bad)).toBeUndefined();
    }
    expect(deviceChromeSchema.safeParse({ preset: "macbook-14", finish: "gold" }).success).toBe(false);
    expect(deviceChromeSchema.safeParse({ preset: "macbook-14", orientation: "diagonal" }).success).toBe(false);
    expect(deviceChromeSchema.safeParse({ preset: "macbook-14", status: "auto" }).success).toBe(false);
    expect(deviceChromeSchema.safeParse({ preset: "macbook-14", safeGuides: "yes" }).success).toBe(false);
  });
});
