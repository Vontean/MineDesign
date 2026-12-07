import { uiMessage } from '@minedesign/contracts/ui-messages';
/** Restored application module; prepare first, initialize in original order. */
import { internalKeyPrefix } from "../../canvas/working-state";
import { load_react } from "../../dependencies";
import { AccessibilityAnnouncementsHandler } from "../accessibility/announcements";
import { toModuleNamespace } from "../../module-helpers";
import { awaitFeatureFlag } from "../../platform/feature-flags";
import { canvasMetadataFile, parseCanvasMetadata } from "../../platform/file-content";
import type { Artboard } from "../../contracts/canvas";

const ClipboardWorkingFilesHandler = (announcementDetail: number): string =>
  // MineDesign: user-facing copy calls the agent "the agent", not Claude.
  uiMessage("inspector.workingFiles.theAgentIsAddingItems", {
    artboards: AccessibilityAnnouncementsHandler(announcementDetail),
  });
var reactClipboardWorkingFiles: typeof import("react");
const AppifactExtraExportFormatsValue = "appifact_extra_export_formats";
let ClipboardWorkingFilesConstant = 0;
function createWorkingFileMap(files: Record<string, string>): Map<string, string> {
  let artboardFiles = new Set(
      parseCanvasMetadata(files[canvasMetadataFile], {
        ...files,
      }).artboards.map((artboard: Artboard): string => artboard.file),
    ),
    entries: Map<string, string> = new Map();
  for (let [fileName, fileContent] of Object.entries(files))
    entries.set(artboardFiles.has(fileName) ? fileName : internalKeyPrefix + fileName, fileContent);
  return entries;
}
function createCurrentWorkingGeneration(): () => boolean {
  let generation = ++ClipboardWorkingFilesConstant;
  return (): boolean => generation === ClipboardWorkingFilesConstant;
}
function useClipboardFeatureFlag(): boolean {
  let [isEnabled, setIsEnabled] = (0, reactClipboardWorkingFiles.useState)(
    false,
  );
  (0, reactClipboardWorkingFiles.useEffect)((): (() => void) | void => {
    let isMounted = true;
    awaitFeatureFlag(
      AppifactExtraExportFormatsValue,
      false,
    ).then((enabled: boolean): void => {
      isMounted && setIsEnabled(enabled);
    });
    return (): void => {
      isMounted = false;
    };
  }, []);
  return isEnabled;
}
export {
  AppifactExtraExportFormatsValue,
  ClipboardWorkingFilesConstant,
  ClipboardWorkingFilesHandler,
  createCurrentWorkingGeneration,
  createWorkingFileMap,
  reactClipboardWorkingFiles,
  useClipboardFeatureFlag,
};
// 保留 install（spec 例外 ① 懒加载：经 load_react 取得 React 运行时命名空间，须在启动注入 React 后执行）
export function installEditorClipboardWorkingFiles(): () => void {
  return () => {
    reactClipboardWorkingFiles = toModuleNamespace(
      load_react(),
      1,
    );
  };
}
