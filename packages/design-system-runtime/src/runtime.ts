import type { RuntimeBindings } from "./runtime-types";
import type { DesignSystemRuntime } from "./types";
import { installUiOverlays } from "./ui/overlays";
import { installUiAvatars } from "./ui/avatars";
import { installHostHotReload } from "./host/hot-reload";
import { installUiDisclosure } from "./ui/disclosure";
import { installUiButtons } from "./ui/buttons";
import { installUiSkeleton } from "./ui/skeleton";
import { installUiSurfaces } from "./ui/surfaces";
import { installUiTextInput } from "./ui/text-input";
import { installUiTextInputOverlay } from "./ui/text-input-overlay";
import { installUiMenu } from "./ui/menu";
import { installUiAdaptiveSheets } from "./ui/adaptive-sheets";
import { installUiPopover } from "./ui/popover";
import { installUiTextArea } from "./ui/text-area";
import { installUiBadges } from "./ui/badges";
import { installUiIcons } from "./ui/icons";
import { initializeComponentsTextLink } from "@minedesign/cds/components/text-link";
import { installUiTooltips } from "./ui/tooltips";
import { installUiDialog } from "./ui/dialog";
import { installUiSwitch } from "./ui/switch";
import { installUiSegmentedControl } from "./ui/segmented-control";
import { installUiNumberInput } from "./ui/number-input";
import { installUiTabs } from "./ui/tabs";
import { installUiToast } from "./ui/toast";
import { installUiField } from "./ui/field";
import { installUiComboboxPrimitives } from "./ui/combobox-primitives";
import { installUiCombobox } from "./ui/combobox";
import { installUiCheckbox } from "./ui/checkbox";
import { installUiPropertyFocus } from "./ui/property-focus";
import { installUiPropertyRow } from "./ui/property-row";
import { installUiSelect } from "./ui/select";
import { installUiToolbarControls } from "./ui/toolbar-controls";
import { installModelSystemSync } from "./model/system-sync";
import { installEditorMarkdownCommit } from "./editor/markdown-commit";
import { installEditorAssetThumbnails } from "./editor/asset-thumbnails";
import { installFilesMigrationEngine } from "./files/migration-engine";
import { installFilesUiNavigationSearch } from "./files/ui/navigation-search";
import { installFilesApplicationBoot } from "./files/application-boot";
import { installFilesReopen } from "./files/reopen";
import { installBootstrap } from "./files/bootstrap";

/** Preserve hoisting, live bindings, and initialization order from the shipped IIFE. */
export function createDesignSystemRuntime(
  runtimeOptions: { boot?: boolean } = {},
): void {
  const initializers = [
    installUiOverlays(),
    installUiAvatars(),
    installHostHotReload(),
    installUiDisclosure(),
    installUiButtons(),
    installUiSkeleton(),
    installUiSurfaces(),
    installUiTextInput(),
    installUiTextInputOverlay(),
    installUiMenu(),
    installUiAdaptiveSheets(),
    installUiPopover(),
    installUiTextArea(),
    installUiBadges(),
    installUiIcons(),
    initializeComponentsTextLink,
    installUiTooltips(),
    installUiDialog(),
    installUiSwitch(),
    installUiSegmentedControl(),
    installUiNumberInput(),
    installUiTabs(),
    installUiToast(),
    installUiField(),
    installUiComboboxPrimitives(),
    installUiCombobox(),
    installUiCheckbox(),
    installUiPropertyFocus(),
    installUiPropertyRow(),
    installUiSelect(),
    installUiToolbarControls(),
    installModelSystemSync(),
    installEditorMarkdownCommit(),
    installEditorAssetThumbnails(),
    installFilesMigrationEngine(),
    installFilesUiNavigationSearch(),
    installFilesApplicationBoot(),
    installFilesReopen(),
    installBootstrap(),
  ];
  for (let index = 0; index < initializers.length; index++) {
    if (runtimeOptions.boot === false && index === initializers.length - 1) continue;
    initializers[index]();
  }
}
