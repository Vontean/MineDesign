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
import { installModelComponentInference } from "./model/component-inference";
import { installModelLibraries } from "./model/libraries";
import { installModelDocumentation } from "./model/documentation";
import { installModelBoot } from "./model/boot";
import { installModelStorage } from "./model/storage";
import { installModelStoreConversion } from "./model/store-conversion";
import { installModelRemoteText } from "./model/remote-text";
import { installModelSystemSync } from "./model/system-sync";
import { installModelAssetStore } from "./model/asset-store";
import { installModelSystemStore } from "./model/system-store";
import { installEditorExternalLinks } from "./editor/external-links";
import { installEditorMarkdownFormatting } from "./editor/markdown-formatting";
import { installEditorMarkdownCommit } from "./editor/markdown-commit";
import { installEditorAssetResources } from "./editor/asset-resources";
import { installEditorClaudeDelivery } from "./editor/claude-delivery";
import { installEditorEmptyStates } from "./editor/empty-states";
import { installEditorTypography } from "./editor/typography";
import { installEditorIndexFileStore } from "./editor/index-file-store";
import { installEditorPreviewPool } from "./editor/preview-pool";
import { installEditorComponentPreview } from "./editor/component-preview";
import { installEditorAssetThumbnails } from "./editor/asset-thumbnails";
import { installEditorDownloadPermission } from "./editor/download-permission";
import { installFilesPaths } from "./files/paths";
import { installFilesMigrationEngine } from "./files/migration-engine";
import { installFilesUiWelcome } from "./files/ui/welcome";
import { installFilesUiHandoffRuntime } from "./files/ui/handoff-runtime";
import { installFilesUiNavigationSearch } from "./files/ui/navigation-search";
import { installFilesUiNavigation } from "./files/ui/navigation";
import { installFilesUiDesignSystemFiles } from "./files/ui/design-system-files";
import { installFilesUiDesignSystemApp } from "./files/ui/design-system-app";
import { installFilesLegacyStateReader } from "./files/legacy-state-reader";
import { installFilesBrowserPort } from "./files/browser-port";
import { installFilesBootReader } from "./files/boot-reader";
import { installFilesCarry } from "./files/carry";
import { installFilesMigrationCodec } from "./files/migration-codec";
import { installFilesCoverCapture } from "./files/cover-capture";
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
    installModelComponentInference(),
    installModelLibraries(),
    installModelDocumentation(),
    installModelBoot(),
    installModelStorage(),
    installModelStoreConversion(),
    installModelRemoteText(),
    installModelSystemSync(),
    installModelAssetStore(),
    installModelSystemStore(),
    installEditorExternalLinks(),
    installEditorMarkdownFormatting(),
    installEditorMarkdownCommit(),
    installEditorAssetResources(),
    installEditorClaudeDelivery(),
    installEditorEmptyStates(),
    installEditorTypography(),
    installEditorIndexFileStore(),
    installEditorPreviewPool(),
    installEditorComponentPreview(),
    installEditorAssetThumbnails(),
    installEditorDownloadPermission(),
    installFilesPaths(),
    installFilesMigrationEngine(),
    installFilesUiWelcome(),
    installFilesUiHandoffRuntime(),
    installFilesUiNavigationSearch(),
    installFilesUiNavigation(),
    installFilesUiDesignSystemFiles(),
    installFilesUiDesignSystemApp(),
    installFilesLegacyStateReader(),
    installFilesBrowserPort(),
    installFilesBootReader(),
    installFilesCarry(),
    installFilesMigrationCodec(),
    installFilesCoverCapture(),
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
