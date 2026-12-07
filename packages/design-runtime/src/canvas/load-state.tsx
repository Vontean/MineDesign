import { useUiLocale } from '../ui-locale.ts';
import { uiMessage } from '@minedesign/contracts/ui-messages';
/** Restored application module; prepare first, initialize in original order. */
import type { ReactElement } from "react";
import { fitArtboardsLabel } from "./design-canvas/messages";
import { CanvasZoomControl } from "./zoom";
import { Icon } from "@minedesign/cds/components/icon";
import { ChromeSkeleton, ChromeTextSkeleton, DocumentLoadGate } from "../editor/chrome/loading";
import { reactChromeTheme as React } from "../editor/chrome/theme";
import { SessionStripPopover } from "../editor/session-strip/popover";
import { ToolbarDivider } from "../editor/toolbar/layout";
import { ToolbarPrimitivesComponent } from "../editor/toolbar/primitives";
import { ToolbarPublishControls } from "../editor/toolbar/publish-controls";
import { EditorToolbar } from "../editor/toolbar/toolbar";
import { useFrameSaveState } from "../platform/frame-host-bridge";
import type { ApplicationBootDocument } from "../contracts/application-boot";
import type { ToolbarUndoApi } from "../contracts/toolbar";

/** 画布尚未加载时的空历史；编辑器工具栏只用到 ToolbarUndoApi 的部分。 */
interface UnavailableCanvasHistory extends ToolbarUndoApi {
  exec(): void;
  seed(): void;
  redoDepth(): number;
  clear(): void;
}
const canvasNotLoadedMessage = (): string => uiMessage("canvas.loadState.availableOnceTheCanvasHas");
const unavailableCanvasHistory: UnavailableCanvasHistory = {
  exec(): void {},
  seed(): void {},
  undo(): void {},
  redo(): void {},
  canUndo: (): boolean => false,
  canRedo: (): boolean => false,
  redoDepth: (): number => 0,
  clear(): void {},
  subscribe: (): (() => void) => (): void => {},
};
function useCanvasLoadState(canvasDocument: ApplicationBootDocument): string {
  let readLoadState: () => string = (): string => {
      let currentLoadState: string =
        "loadState" in canvasDocument ? canvasDocument.loadState() : "live";
      return currentLoadState === "cached" ? "live" : currentLoadState;
    },
    [loadState, setLoadState] = (0, React.useState)(
      readLoadState,
    );
  (0, React.useEffect)(
    (): (() => void) | undefined => (
      setLoadState(readLoadState()),
      "subscribeLoad" in canvasDocument
        ? canvasDocument.subscribeLoad((): void => setLoadState(readLoadState()))
        : undefined
    ),
    [canvasDocument],
  );
  return loadState;
}
function CanvasLoadingPlaceholder(): ReactElement {
  useUiLocale();
  return (
    <div
      className={
        "flex h-full w-full items-start justify-center overflow-hidden px-8 pt-10"
      }
    >
      <div className={"flex w-full max-w-[45rem] flex-col gap-1.5"}>
        <span className={"text-sm leading-none"}>
          <ChromeTextSkeleton chars={9} />
        </span>
        <div className={"aspect-[11/7] w-full"}>
          <ChromeSkeleton className={"h-full w-full rounded-md"} />
        </div>
      </div>
    </div>
  );
}
function CanvasLoadFailure({
  doc: doc,
  filePath: filePath,
}: {
  doc: ApplicationBootDocument;
  filePath: string;
}): ReactElement {
  useUiLocale();
  let [saveState, setSaveState] = (0, React.useState)(
    doc.saveState(),
  );
  (0, React.useEffect)(
    (): (() => void) => doc.subscribeSave(setSaveState),
    [doc],
  );
  let saveDocument: () => void = (): void => {
    doc.save();
  };
  useFrameSaveState(saveState.status, saveDocument);
  return (
    <div
      className={
        "relative flex h-screen w-screen flex-col bg-page text-primary"
      }
    >
      <EditorToolbar
        title={document.title || (filePath)}
        saveState={saveState}
        saveMode={doc.saveMode()}
        syncDot={true}
        onSave={saveDocument}
        undo={unavailableCanvasHistory}
        publishControls={false}
        undoButtons={false}
        touchTargets={"square"}
        variant={"floating"}
        extrasEnd={
          <SessionStripPopover
            icon={"Play"}
            label={uiMessage("canvas.loadState.play")}
            iconOnly={true}
            disabled={true}
            disabledTip={canvasNotLoadedMessage()}
          >
            {null}
          </SessionStripPopover>
        }
        trailing={
          <span className={"flex shrink-0 items-center gap-1"}>
            <fieldset disabled={true} className={"contents"}>
              <ToolbarPrimitivesComponent
                glyph={
                  <Icon
                    name={"SidebarRight"}
                    size={"auto"}
                    className={"max-[599px]:rotate-90"}
                  />
                }
                label={uiMessage("canvas.loadState.properties")}
                iconOnly={true}
                tip={canvasNotLoadedMessage()}
                onClick={(): void => {}}
              />
            </fieldset>
            <ToolbarDivider />
            <span data-view-control={""} className={"contents"}>
              <CanvasZoomControl
                readout={true}
                getScale={(): number => 1}
                onPickScale={(): void => {}}
                onFit={(): void => {}}
                fitLabel={fitArtboardsLabel()}
                disabled={true}
                disabledTip={canvasNotLoadedMessage()}
              />
            </span>
            <ToolbarPublishControls
              saveState={saveState}
              saveMode={doc.saveMode()}
              syncDot={true}
              onSave={saveDocument}
            />
          </span>
        }
      />
      <div className={"relative min-h-0 flex-1 pt-[var(--tb-overlay-h,0px)]"}>
        <DocumentLoadGate
          doc={doc}
          skeleton={<CanvasLoadingPlaceholder />}
        >
          {null}
        </DocumentLoadGate>
      </div>
    </div>
  );
}
export {
  CanvasLoadFailure,
  CanvasLoadingPlaceholder,
  canvasNotLoadedMessage,
  unavailableCanvasHistory,
  useCanvasLoadState,
};
