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

export type DevicePreset = keyof typeof devicePresets;

export type DeviceFinish = "graphite" | "silver" | "mist";
export type DeviceOrientation = "portrait" | "landscape";
export type DeviceStatus = "dark" | "light" | "hidden";

export interface DeviceChromeSettings {
  preset: DevicePreset;
  finish?: DeviceFinish;
  orientation?: DeviceOrientation;
  status?: DeviceStatus;
  safeGuides?: boolean;
}

export interface DeviceChromeIssue {
  path: (string | number)[];
  message: string;
}

export type DeviceChromeParseResult =
  | { success: true; data: DeviceChromeSettings }
  | { success: false; data?: undefined; error: { issues: DeviceChromeIssue[] } };

const PRESET_OPTIONS = Object.keys(devicePresets) as DevicePreset[];
const FINISH_OPTIONS = new Set<string>(["graphite", "silver", "mist"]);
const ORIENTATION_OPTIONS = new Set<string>(["portrait", "landscape"]);
const STATUS_OPTIONS = new Set<string>(["dark", "light", "hidden"]);
const ALLOWED_KEYS = new Set<string>(["preset", "finish", "orientation", "status", "safeGuides"]);

export const devicePresetSchema = {
  options: PRESET_OPTIONS as readonly DevicePreset[],
};

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isDevicePreset(value: unknown): value is DevicePreset {
  return typeof value === "string" && Object.prototype.hasOwnProperty.call(devicePresets, value);
}

function valueTypeLabel(value: unknown): string {
  if (value === null) return "null";
  if (Array.isArray(value)) return "array";
  return typeof value;
}

export const deviceChromeSchema = {
  safeParse(input: unknown): DeviceChromeParseResult {
    if (!isPlainRecord(input)) {
      return { success: false, error: { issues: [{ path: [], message: `Invalid input: expected object, received ${valueTypeLabel(input)}` }] } };
    }
    const issues: DeviceChromeIssue[] = [];
    const unknownKeys: string[] = [];
    for (const key of Object.keys(input)) {
      if (!ALLOWED_KEYS.has(key)) unknownKeys.push(key);
    }
    if (unknownKeys.length > 0) {
      const quoted = unknownKeys.map(k => JSON.stringify(k)).join(", ");
      issues.push({
        path: [],
        message: unknownKeys.length === 1 ? `Unrecognized key: ${quoted}` : `Unrecognized keys: ${quoted}`,
      });
    }
    if (!isDevicePreset(input.preset)) {
      issues.push({ path: ["preset"], message: `Invalid option: expected one of ${PRESET_OPTIONS.map(o => JSON.stringify(o)).join("|")}` });
    }
    if (input.finish !== undefined && (typeof input.finish !== "string" || !FINISH_OPTIONS.has(input.finish))) {
      issues.push({ path: ["finish"], message: 'Invalid option: expected one of "graphite"|"silver"|"mist"' });
    }
    if (input.orientation !== undefined && (typeof input.orientation !== "string" || !ORIENTATION_OPTIONS.has(input.orientation))) {
      issues.push({ path: ["orientation"], message: 'Invalid option: expected one of "portrait"|"landscape"' });
    }
    if (input.status !== undefined && (typeof input.status !== "string" || !STATUS_OPTIONS.has(input.status))) {
      issues.push({ path: ["status"], message: 'Invalid option: expected one of "dark"|"light"|"hidden"' });
    }
    if (input.safeGuides !== undefined && typeof input.safeGuides !== "boolean") {
      issues.push({ path: ["safeGuides"], message: `Invalid input: expected boolean, received ${valueTypeLabel(input.safeGuides)}` });
    }
    if (issues.length > 0) {
      return { success: false, error: { issues } };
    }
    const data: DeviceChromeSettings = { preset: input.preset as DevicePreset };
    if ("finish" in input) data.finish = input.finish as DeviceFinish | undefined;
    if ("orientation" in input) data.orientation = input.orientation as DeviceOrientation | undefined;
    if ("status" in input) data.status = input.status as DeviceStatus | undefined;
    if ("safeGuides" in input) data.safeGuides = input.safeGuides as boolean | undefined;
    return { success: true, data };
  },
};

export function parseDeviceChrome(input: unknown): DeviceChromeSettings | undefined {
  return deviceChromeSchema.safeParse(input).data;
}
