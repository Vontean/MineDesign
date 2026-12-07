import type * as Host from "../contracts/platform-host";
import type * as React from "react";
/** Restored application module; prepare first, initialize in original order. */
import { loadReactNamespace } from "../dependencies";
import { toModuleNamespace } from "../module-helpers";

const reactForPlatformFrameChrome: typeof React = toModuleNamespace(
  loadReactNamespace(),
  1,
);
const reactForFrameChrome: typeof React = toModuleNamespace(
  loadReactNamespace(),
  1,
);
const OPEN_OVERLAY_SELECTOR: string = [
  "[data-mc-popover]",
  "[data-mc-menu]",
  "[data-mc-scrim]",
  '[data-cds="Menu"]',
  '[data-cds="Popover"]',
  '[data-cds="Dialog"]',
  '[role="alertdialog"]:not([aria-modal="false"])',
  '[role="dialog"][aria-modal="true"]',
].join(", ");
const MENU_POPOVER_OPEN_SELECTORS: string = [
  '[data-cds="Menu"]',
  '[data-cds="ContextMenu"]',
  '[data-cds="DropdownButton"]',
  '[data-cds="SplitDropdownButton"]',
  '[data-cds="ModelSelector"]',
].join(", ");
export {
  MENU_POPOVER_OPEN_SELECTORS,
  OPEN_OVERLAY_SELECTOR,
  reactForPlatformFrameChrome,
  reactForFrameChrome,
};
