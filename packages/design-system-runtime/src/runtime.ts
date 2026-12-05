import { installDependencies } from "./dependencies";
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
import { installUiLinks } from "./ui/links";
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
import { installUiArtifactShell } from "./files/ui/artifact-shell";
import { installDocumentsSelfPublish } from "./documents/self-publish";
import { installModelLibraries } from "./model/libraries";
import { installModelSystemSync } from "./model/system-sync";
import { installEditorExternalLinks } from "./editor/external-links";
import { installEditorMarkdownCommit } from "./editor/markdown-commit";
import { installEditorTypography } from "./editor/typography";
import { installEditorAssetThumbnails } from "./editor/asset-thumbnails";
import { installEditorDownloadPermission } from "./editor/download-permission";
import { installFilesMigrationEngine } from "./files/migration-engine";
import { installFilesUiHandoffRuntime } from "./files/ui/handoff-runtime";
import { installFilesUiNavigationSearch } from "./files/ui/navigation-search";
import { installFilesUiNavigation } from "./files/ui/navigation";
import { installFilesBrowserPort } from "./files/browser-port";
import { installFilesApplicationBoot } from "./files/application-boot";
import { installFilesSingleFileMigrationBoot } from "./files/single-file-migration-boot";
import { installFilesReopen } from "./files/reopen";
import { installBootstrap } from "./bootstrap";

/** Preserve hoisting, live bindings, and initialization order from the shipped IIFE. */
export function createDesignSystemRuntime(
  runtimeOptions: { boot?: boolean } = {},
): void {
  installDependencies();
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
    installUiLinks(),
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
    installUiArtifactShell(),
    installDocumentsSelfPublish(),
    installModelLibraries(),
    installModelSystemSync(),
    installEditorExternalLinks(),
    installEditorMarkdownCommit(),
    installEditorTypography(),
    installEditorAssetThumbnails(),
    installEditorDownloadPermission(),
    installFilesMigrationEngine(),
    installFilesUiHandoffRuntime(),
    installFilesUiNavigationSearch(),
    installFilesUiNavigation(),
    installFilesBrowserPort(),
    installFilesApplicationBoot(),
    installFilesSingleFileMigrationBoot(),
    installFilesReopen(),
    installBootstrap(),
  ];
  for (let index = 0; index < initializers.length; index++) {
    if (runtimeOptions.boot === false && index === initializers.length - 1) continue;
    initializers[index]();
  }
}
