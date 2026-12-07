import { useUiLocale } from '../ui-locale.ts';
import { uiMessage } from '@minedesign/contracts/ui-messages';
/** Restored application module; prepare first, initialize in original order. */
import type * as ReactTypes from "react";
import { canvasShapeReact as React, reactDomForAnchoredDesignProperties } from "../canvas/shape";
import { activeDesignColorTokens } from "../canvas/working-state";
import { cn } from "@minedesign/cds/theme/class-names";
import { InspectorPanelShell, useInspectorPosture } from "./chrome/inspector-sheet";
import { usePanelWidth, type PanelWidthState } from "./chrome/panel-width";
import { PanelWidthGrip } from "./chrome/resize-grip";
import { ChromeScrollbarLabel } from "./chrome/scrollbar";
import { useDesignColorTokens } from "./code/design-color-tokens";
import { useElementById } from "./hooks/element-and-dismissal";
import { AnnotationInspector, type AnnotationInspectorSettings } from "./inspector/annotation";
import { InspectorContext, type InspectorScrubContextValue } from "./inspector/context-part-2";
import { inspectorPanelId, useInspectorOpen } from "./inspector/context";
import { noDesignColorTokens, emptyArtboardColors } from "./inspector/editor";
import { CdsIsland } from "../platform/cds-island";

function DesignPropertiesSidebar({ children: children }: { children?: ReactTypes.ReactNode }): ReactTypes.ReactNode {
  useUiLocale();
  let panelWidth: PanelWidthState = usePanelWidth(312);
  return (
    <div
      data-testid={"dc-edit-side-panel"}
      data-posture={"sidebar"}
      className={
        "relative flex h-full shrink-0 flex-col border-l bg-surface-panel [--pp-label-w:72px]"
      }
      style={{
        width: panelWidth.width,
      }}
    >
      {children}
      <PanelWidthGrip {...panelWidth} label={uiMessage("inspector.propertiesPanel.resizePropertiesPanel")} />
    </div>
  );
}
function AnchoredDesignProperties({
  settings: settings,
  readOnly = false,
}: {
  settings: AnnotationInspectorSettings;
  readOnly?: boolean;
}): ReactTypes.ReactNode {
  useUiLocale();
  let inspectorPosture: "sheet" | "wide" = useInspectorPosture(),
    panelHost: HTMLElement | null = useElementById(inspectorPanelId),
    [isInspectorOpen] = useInspectorOpen(),
    colorTokenSet: { tokens: unknown; themes: unknown } = useDesignColorTokens("appifact"),
    inspectorContextValue: InspectorScrubContextValue = (0, React.useMemo)(
      (): InspectorScrubContextValue => ({
        dsColorTokens: activeDesignColorTokens(
          colorTokenSet.tokens,
          colorTokenSet.themes,
          undefined,
        ),
        artboardColors: emptyArtboardColors,
        designColorTokens: noDesignColorTokens,
        setOverlayHidden: (): void => {},
        setScrubbing: (): void => {},
        editsAreUndoSteps: true,
      }),
      [colorTokenSet],
    );
  if (panelHost == null || !isInspectorOpen) return null;
  let inspectorContent: ReactTypes.ReactNode = (
    <InspectorContext.Provider value={inspectorContextValue}>
      <div
        data-testid={"dc-anchored-content"}
        className={cn(
          "flex min-h-0 flex-1 flex-col overflow-y-auto pb-3 select-none [&_input]:select-text",
          ChromeScrollbarLabel,
        )}
      >
        <AnnotationInspector
          settings={settings}
          readOnly={readOnly}
        />
      </div>
    </InspectorContext.Provider>
  );
  return (0, reactDomForAnchoredDesignProperties.createPortal)(
    <CdsIsland density={"compact"} className={"contents"}>
      {inspectorPosture === "wide" ? (<DesignPropertiesSidebar>{inspectorContent}</DesignPropertiesSidebar>) : (<InspectorPanelShell
          posture={"sheet"}
          filled={true}
          headerAt={"top"}
          data-testid={"dc-edit-side-panel"}
        >
          {inspectorContent}
        </InspectorPanelShell>)}
    </CdsIsland>,
    panelHost,
  );
}
export {
  AnchoredDesignProperties,
  DesignPropertiesSidebar,
};
