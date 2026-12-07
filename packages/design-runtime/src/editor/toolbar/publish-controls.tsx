import { useUiLocale } from '../../ui-locale.ts';
import { uiMessage } from '@minedesign/contracts/ui-messages';
/** Restored application module; prepare first, initialize in original order. */
import type * as React from "react";
import type { ToolbarSaveState } from "../../contracts/toolbar";
import { reactCanvasMeasurements } from "../../canvas/measurements";
import { Button } from "@minedesign/cds/button/button";
import { Surface } from "@minedesign/cds/components/surface";
import { Tooltip } from "@minedesign/cds/tooltip/tooltip";
import { jsxToolbarLayout } from "./layout";
import { ToolbarPrimitivesComponent, useDisabledToolbarItem, useToolbarPress } from "./primitives";
import { ToolbarSyncStatus } from "./save-status";
import { PanelValue } from "../../platform/frame-host-bridge";

/** 发布区控件的属性。 */
interface ToolbarPublishControlsProps {
  saveState: ToolbarSaveState;
  saveMode?: string;
  onSave?: () => void;
  syncDot?: boolean;
  editing?: boolean;
  onToggleEdit?: () => void;
}
function ToolbarPublishControls({
  saveState: saveState,
  saveMode = "manual",
  onSave: onSave,
  syncDot = false,
  editing: editing,
  onToggleEdit: onToggleEdit,
}: ToolbarPublishControlsProps): React.JSX.Element {
  useUiLocale();
  let value: boolean = saveState.status === "readonly",
    hasChanges =
      saveState.status === "dirty" || saveState.status === "error",
    isSaveDisabled = !hasChanges || saveState.status === "saving",
    isSaving = saveState.status === "saving",
    saveLabel = isSaving ? "Saving\u2026" : "Save",
    saveDescription = isSaving
      ? saveLabel
      : hasChanges
        ? uiMessage("inspector.publishControls.publishYourChangesEveryOpen")
        : uiMessage("inspector.publishControls.everythingIsPublished"),
    disabledProps = useDisabledToolbarItem({
      disabled: isSaveDisabled,
      name: saveLabel,
      reason: saveDescription,
    }),
    saveButtonRef: { current: HTMLSpanElement | null } = (0, reactCanvasMeasurements.useRef)(null);
  useToolbarPress(saveButtonRef, isSaveDisabled);
  return (
    <jsxToolbarLayout.Fragment>
      {!value && onToggleEdit ? (<ToolbarPrimitivesComponent
          icon={"Edit"}
          label={uiMessage("inspector.publishControls.edit")}
          tip={editing ? (uiMessage("inspector.publishControls.doneEditingBackToThe")) : (uiMessage("inspector.publishControls.edit"))}
          pressed={editing === true}
          onClick={onToggleEdit}
          data-testid={"dc-mode-edit"}
        />) : (null)}
      {!value && syncDot ? (<ToolbarSyncStatus state={saveState} onRetry={onSave} />) : (null)}
      {!value && saveMode === "manual" && !syncDot ? (<Tooltip
          content={saveDescription}
          shortcut={hasChanges ? "cmd+s" : undefined}
          side={"bottom"}
          align={"end"}
          hoverable={false}
        >
          <span
            ref={saveButtonRef}
            tabIndex={isSaveDisabled ? 0 : -1}
            {...disabledProps.props}
            data-tb-save={""}
            className={
              "inline-flex shrink-0 rounded outline-none focus-visible:outline-hidden focus-visible:shadow-focus"
            }
          >
            <Button
              variant={hasChanges ? "primary" : "secondary"}
              disabled={isSaveDisabled}
              onClick={onSave}
              aria-label={saveLabel}
              {...disabledProps.inner}
            >
              {saveLabel}
            </Button>
            {disabledProps.mirror}
          </span>
        </Tooltip>) : (null)}
    </jsxToolbarLayout.Fragment>
  );
}
/** 工具栏表面容器的属性。 */
interface ToolbarSurfaceProps {
  floating?: boolean;
  className?: string;
  children?: React.ReactNode;
}
function ToolbarSurface({ floating: floating, ...props }: ToolbarSurfaceProps): React.JSX.Element {
  useUiLocale();
  return floating ? (
    <Surface elevation={PanelValue} {...props} />
  ) : (
    <div {...props} />
  );
}
export {
  ToolbarPublishControls,
  ToolbarSurface,
};
