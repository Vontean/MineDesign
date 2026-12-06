import type {
  ColorMode,
  Elevation,
  SurfaceBackground,
  VirtualTriggerAnchor,
} from "@minedesign/cds/contracts/ui";
import type * as React from "react";
import { MenuConfigurationLabel } from "../menu/configuration";

export const surfaceBackgroundTokens: Record<Elevation, SurfaceBackground> = {
  panel: "surface-2",
  popover: "surface-3",
};
export const ThemeSurfacesPanelPopoverConfig: Record<Elevation, string> = {
  panel: "shadow-panel-sm",
  popover: "shadow-panel",
};
export const ThemeSurfacesSurface2Surface3Config: Record<SurfaceBackground, string> = {
  "surface-2": "bg-surface-2",
  "surface-3": "bg-surface-3",
};
export const focusShadowTokens: Record<ColorMode, string> = {
  light:
    "inset 0 0 0 1px var(--cds-page-bg), 0 0 0 1px var(--cds-fill-accent), 0 0 6px 1px var(--cds-bg-accent)",
  dark: "inset 0 0 0 1px var(--cds-page-bg), 0 0 0 1px var(--cds-fill-accent), 0 0 6px 1px hsl(from var(--cds-role-accent-600) h s l / 60%)",
};
export const dangerFocusShadowTokens: Record<ColorMode, string> = {
  light:
    "inset 0 0 0 1px var(--cds-page-bg), 0 0 0 1px var(--cds-fill-danger), 0 0 6px 1px var(--cds-bg-danger)",
  dark: "inset 0 0 0 1px var(--cds-page-bg), 0 0 0 1px var(--cds-fill-danger), 0 0 6px 1px hsl(from var(--cds-role-danger-600) h s l / 60%)",
};
function virtualTriggerAnchor(anchorOptions: {
  triggerRef: React.RefObject<Element | null>;
}): VirtualTriggerAnchor {
  return {
    get contextElement() {
      return anchorOptions.triggerRef.current ?? undefined;
    },
    getBoundingClientRect: () => {
      let value = anchorOptions.triggerRef.current?.getBoundingClientRect(),
        menuRect = anchorOptions.triggerRef.current
          ?.closest(MenuConfigurationLabel)
          ?.getBoundingClientRect(),
        x = menuRect?.x ?? value?.x ?? 0,
        y = value?.y ?? 0,
        width = menuRect?.width ?? value?.width ?? 0,
        height = value?.height ?? 0;
      return {
        x: x,
        y: y,
        width: width,
        height: height,
        top: y,
        left: x,
        right: x + width,
        bottom: y + height,
      };
    },
  };
}
/** 保留给旧调用方的空初始化；常量已在模块求值时可用。 */
export function initializeThemeSurfaces(): void {}

export { virtualTriggerAnchor };
