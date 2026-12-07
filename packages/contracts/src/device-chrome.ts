import { z } from "zod";

export const devicePresets = {
  "iphone-18-pro": { kind: "mobile", w: 402, h: 874, radius: 46, bezel: 11, safeTop: 59, safeBottom: 34, island: true },
  "iphone-18-max": { kind: "mobile", w: 440, h: 956, radius: 48, bezel: 11, safeTop: 59, safeBottom: 34, island: true },
  "duo-outer": { kind: "mobile", w: 466, h: 678, radius: 42, bezel: 10, safeTop: 54, safeBottom: 30, island: true },
  "duo-inner": { kind: "mobile", w: 626, h: 890, radius: 24, bezel: 10, safeTop: 28, safeBottom: 22, island: false },
  "ipad-11": { kind: "mobile", w: 834, h: 1194, radius: 20, bezel: 14, safeTop: 24, safeBottom: 20, island: false },
  "ipad-13": { kind: "mobile", w: 1032, h: 1376, radius: 20, bezel: 14, safeTop: 24, safeBottom: 20, island: false },
  "web-1440": { kind: "web", w: 1440, h: 860 },
  "web-1280": { kind: "web", w: 1280, h: 800 },
  "web-768": { kind: "web", w: 768, h: 860 },
  "web-402": { kind: "web", w: 402, h: 820 },
  "macbook-14": { kind: "laptop", os: "macos", w: 1512, h: 982 },
  "macbook-air": { kind: "laptop", os: "macos", w: 1440, h: 900 },
  "win-laptop": { kind: "laptop", os: "windows", w: 1440, h: 900 },
  "macos-win": { kind: "window", os: "macos", w: 1280, h: 780 },
  "win-win": { kind: "window", os: "windows", w: 1280, h: 720 },
} as const;

export const devicePresetSchema = z.keyof(z.object(devicePresets));
export const deviceChromeSchema = z.strictObject({
  preset: devicePresetSchema,
  finish: z.enum(["graphite", "silver", "mist"]).optional(),
  orientation: z.enum(["portrait", "landscape"]).optional(),
  status: z.enum(["dark", "light", "hidden"]).optional(),
  safeGuides: z.boolean().optional(),
});

export type DevicePreset = z.infer<typeof devicePresetSchema>;
export type DeviceChromeSettings = z.infer<typeof deviceChromeSchema>;

export function parseDeviceChrome(input: unknown): DeviceChromeSettings | undefined {
  return deviceChromeSchema.safeParse(input).data;
}
