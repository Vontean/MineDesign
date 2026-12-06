/** Restored application module; prepare first, initialize in original order. */
import type * as React from "react";
import { loadReactNamespace } from "../dependencies";
import { toModuleNamespace } from "../module-helpers";
import { initializeIconSupport } from "./foundation";
import { initializeClassNames, initializeIcons, initializePointerDismissal, initializeTranslations } from "./interactions";
import { initializeCdsLink, initializeCdsRoot, initializeHrefWhitespace, initializeLinkTargets } from "./overlays";

const reactLinkElements: typeof React = toModuleNamespace(
  loadReactNamespace(),
  1,
);
export { reactLinkElements };

export function installUiIcons(): () => void {
  return () => {
    initializeClassNames();
    initializeTranslations();
    initializeCdsRoot();
    initializeIconSupport();
    initializeIcons();
    initializeClassNames();
    initializeHrefWhitespace();
    initializeLinkTargets();
    initializeCdsLink();
    initializePointerDismissal();
    initializeIcons();
    initializeCdsLink();
  };
}
