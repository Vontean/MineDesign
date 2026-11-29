import { devicePresets, type DeviceChromeSettings } from "@minedesign/contracts/device-chrome";

export const defaultDeviceChrome: DeviceChromeSettings = { preset: "iphone-18-pro" };
export const deviceChromePreferenceKey = "mdn-presentation-device-chrome";

export function getDeviceChromeLayout(settings: DeviceChromeSettings) {
  const preset = devicePresets[settings.preset];
  const landscape = preset.kind === "mobile" && settings.orientation === "landscape";
  const w = landscape ? preset.h : preset.w;
  const h = landscape ? preset.w : preset.h;
  let bezel = 0;
  let radius = 0;
  let left = 0;
  let top = 0;
  let bottom = 0;

  switch (preset.kind) {
    case "mobile":
      bezel = preset.bezel;
      radius = preset.radius;
      left = top = bottom = bezel + 3;
      break;
    case "laptop":
      bezel = preset.os === "macos" ? 16 : 14;
      radius = preset.os === "macos" ? 10 : 4;
      left = Math.round(((w + 2 * bezel) * 1.13 - w) / 2);
      top = preset.os === "macos" ? 22 : 24;
      bottom = bezel + (settings.preset === "macbook-air" ? 23 : 32);
      break;
    case "web":
    case "window":
      left = bottom = 1;
      radius = preset.kind === "web" ? 10 : 8;
      top = preset.kind === "web" ? 38 : 32;
      break;
  }

  return {
    preset, landscape, settings, w, h, bezel, radius, left, top,
    totalWidth: w + 2 * left,
    totalHeight: h + top + bottom,
    safeTop: preset.kind === "mobile" ? (landscape ? 20 : preset.safeTop) : 0,
    safeBottom: preset.kind === "mobile" ? (landscape ? 20 : preset.safeBottom) : 0,
  };
}

export type DeviceChromeLayout = ReturnType<typeof getDeviceChromeLayout>;

export function setDeviceSafeArea(root: HTMLElement, area?: Pick<DeviceChromeLayout, "safeTop" | "safeBottom"> | null) {
  root.style.setProperty("--mdn-safe-top", `${area?.safeTop ?? 0}px`);
  root.style.setProperty("--mdn-safe-bottom", `${area?.safeBottom ?? 0}px`);
}

export function deviceChromeCamera({
  layout, x, y, width, height, top, padding, fit,
}: {
  layout: DeviceChromeLayout;
  x: number;
  y: number;
  width: number;
  height: number;
  top: number;
  padding: number;
  fit: boolean;
}) {
  const visibleHeight = height - top;
  const { totalWidth, totalHeight, left, top: screenTop } = layout;
  const scale = fit
    ? Math.min(1, Math.max(1, width - padding * 2) / totalWidth, Math.max(1, visibleHeight - padding * 2) / totalHeight)
    : Math.max(width / totalWidth, visibleHeight / totalHeight);
  return {
    x: x - left - (width / scale - totalWidth) / 2,
    y: y - screenTop - top / scale - (visibleHeight / scale - totalHeight) / 2,
    scale,
  };
}
