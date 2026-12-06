import type * as React from "react";
import type {
  CollapsiblePanelProps,
  CollapsibleTriggerProps,
  ForwardComponent,
} from "../contracts/overlays";
/** Restored application module; prepare first, initialize in original order. */
import { loadJsxNamespace, loadReactDomClientNamespace, loadReactNamespace } from "../dependencies";
import { CollapsiblePanel as CdsCollapsiblePanel, CollapsibleRoot as CdsCollapsibleRoot, CollapsibleTrigger as CdsCollapsibleTrigger } from "@minedesign/cds/components/collapsible";
import { designSystemCollapsibleVariants } from "@minedesign/cds/editor-variants/collapsible";
import { toModuleNamespace } from "../module-helpers";
import { initializeDisabledReason, initializeDisabledReasonDebug, initializeShortcuts, initializeTooltip, initializeTooltipContext } from "./avatars";
import { initializeElementAccess } from "./foundation";
import { initializeClassNames } from "@minedesign/cds/theme/class-names";
import { initializeIcons, initializeLayers, initializeMergedRefs, initializeRemScale } from "./interactions";
import { initializeCdsLink, initializeCdsRoot } from "./overlays";

const reactDOMClientForUiDisclosure: typeof import("react-dom/client") = toModuleNamespace(
  loadReactDomClientNamespace(),
  1,
);
const reactArtifactRoot: typeof React = toModuleNamespace(
  loadReactNamespace(),
  1,
);
const reactForUiDisclosure: typeof React = toModuleNamespace(
  loadReactNamespace(),
  1,
);
const reactCollapsible: typeof React = toModuleNamespace(
  loadReactNamespace(),
  1,
);
const CollapsibleTrigger: ForwardComponent<
  HTMLButtonElement,
  CollapsibleTriggerProps
> = reactCollapsible.forwardRef(
  (
    props: CollapsibleTriggerProps,
    forwardedRef: React.ForwardedRef<HTMLButtonElement>,
  ): React.ReactElement => (
    <CdsCollapsibleTrigger
      ref={forwardedRef}
      caretClassName={designSystemCollapsibleVariants.caretClassName}
      {...props}
    />
  ),
);
const CollapsiblePanel: ForwardComponent<
  HTMLDivElement,
  CollapsiblePanelProps
> = reactCollapsible.forwardRef(
  (
    props: CollapsiblePanelProps,
    forwardedRef: React.ForwardedRef<HTMLDivElement>,
  ): React.ReactElement => (
    <CdsCollapsiblePanel
      ref={forwardedRef}
      clipDuringTransition={
        designSystemCollapsibleVariants.clipDuringTransition
      }
      recoverHiddenUntilFound={
        designSystemCollapsibleVariants.recoverHiddenUntilFound
      }
      {...props}
    />
  ),
);
/** 折叠控件本体来自共享 cds；这里只补设计系统的折叠箭头与面板动画取值。 */
const Collapsible = {
  Root: CdsCollapsibleRoot,
  Trigger: CollapsibleTrigger,
  Panel: CollapsiblePanel,
};
const reactcK: typeof React = toModuleNamespace(
  loadReactNamespace(),
  1,
);
const jsxEq: typeof import("react/jsx-runtime") = toModuleNamespace(loadJsxNamespace(), 1);
const jsxForUiDisclosure: typeof import("react/jsx-runtime") = toModuleNamespace(
  loadJsxNamespace(),
  1,
);
export {
  Collapsible,
  jsxEq,
  jsxForUiDisclosure,
  reactArtifactRoot,
  reactcK,
  reactDOMClientForUiDisclosure,
  reactForUiDisclosure,
};
export function installUiDisclosure(): () => void {
  return () => {
    initializeCdsRoot();
    initializeLayers();
    initializeIcons();
    initializeShortcuts();
    initializeTooltip();
    initializeClassNames();
    initializeMergedRefs();
    initializeIcons();
    initializeClassNames();
    initializeRemScale();
    initializeClassNames();
    initializeCdsLink();
    initializeCdsRoot();
    initializeRemScale();
    initializeIcons();
    initializeShortcuts();
    initializeDisabledReasonDebug();
    initializeTooltipContext();
    initializeElementAccess();
    initializeDisabledReason();
    initializeTooltipContext();
  };
}
