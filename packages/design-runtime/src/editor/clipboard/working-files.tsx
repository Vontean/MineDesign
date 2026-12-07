import { uiMessage } from '@minedesign/contracts/ui-messages';
/** Restored application module; prepare first, initialize in original order. */
import {
  type Dynamic,
} from "../../runtime-types";
import { internalKeyPrefix } from "../../canvas/working-state";
import { load_react } from "../../dependencies";
import { AccessibilityAnnouncementsHandler } from "../accessibility/announcements";
import { toModuleNamespace } from "../../module-helpers";
import { awaitFeatureFlag } from "../../platform/feature-flags";
import { canvasMetadataFile, parseCanvasMetadata } from "../../platform/file-content";
import type { Artboard } from "../../contracts/canvas";

const ClipboardWorkingFilesHandler = (announcementDetail?: Dynamic): Dynamic =>
  // MineDesign: user-facing copy calls the agent "the agent", not Claude.
  uiMessage("inspector.workingFiles.theAgentIsAddingItems", {
    artboards: AccessibilityAnnouncementsHandler(announcementDetail),
  });
var reactClipboardWorkingFiles: Dynamic;
const AppifactExtraExportFormatsValue = "appifact_extra_export_formats";
let ClipboardWorkingFilesConstant = 0;
function createWorkingFileMap(files?: Dynamic): Dynamic {
  let artboardFiles: Dynamic = new Set(
      parseCanvasMetadata(files[canvasMetadataFile], {
        ...files,
      }).artboards.map((artboard: Artboard): Dynamic => artboard.file),
    ),
    entries: Dynamic = new Map();
  for (let [fileName, fileContent] of Object.entries(files) as Dynamic)
    entries.set(artboardFiles.has(fileName) ? fileName : internalKeyPrefix + fileName, fileContent);
  return entries;
}
function createCurrentWorkingGeneration(): Dynamic {
  let generation: Dynamic = ++ClipboardWorkingFilesConstant;
  return (): Dynamic => generation === ClipboardWorkingFilesConstant;
}
function useClipboardFeatureFlag(): Dynamic {
  let [isEnabled, setIsEnabled]: Dynamic = (0, reactClipboardWorkingFiles.useState)(
    false,
  );
  (0, reactClipboardWorkingFiles.useEffect)((): Dynamic => {
    let isMounted: Dynamic = true;
    awaitFeatureFlag(
      AppifactExtraExportFormatsValue,
      false,
    ).then((enabled?: Dynamic): Dynamic => {
      isMounted && setIsEnabled(enabled);
    });
    return (): Dynamic => {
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
export function installEditorClipboardWorkingFiles(): () => void {
  return () => {
    reactClipboardWorkingFiles = toModuleNamespace(
      load_react(),
      1,
    );
  };
}
