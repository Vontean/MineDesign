import { initializeCdsIndex } from "@minedesign/cds/index";
import { registerCdsIconFontMetadata } from "@minedesign/cds/components/icon";
import { designSystemIconFontMetadata } from "@minedesign/cds/editor-variants/icon-font";
import { installCdsTooltipTooltip } from "@minedesign/cds/tooltip/tooltip";
import type { RuntimeBindings } from "./runtime-types";
import type { DesignSystemRuntime } from "./types";
import { installUiAvatars } from "./ui/avatars";
import { installHostHotReload } from "./host/hot-reload";
import { installUiDisclosure } from "./ui/disclosure";
import { initializeComponentsTextLink } from "@minedesign/cds/components/text-link";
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
  // 共享控件包依赖自身的类名与常量初始化；设计系统启动时先完成一次。
  initializeCdsIndex();
  // 设计系统字体快照比设计稿多出若干图标码位，作为宿主差异注册。
  registerCdsIconFontMetadata(designSystemIconFontMetadata);
  const initializers = [
    installCdsTooltipTooltip(),
    installUiAvatars(),
    installHostHotReload(),
    installUiDisclosure(),
    initializeComponentsTextLink,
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
