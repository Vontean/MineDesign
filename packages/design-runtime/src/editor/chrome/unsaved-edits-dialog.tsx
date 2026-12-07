import { useUiLocale } from '../../ui-locale.ts';
import { uiMessage } from '@minedesign/contracts/ui-messages';
/** Restored application module; prepare first, initialize in original order. */
import type * as React from "react";
import { Button } from "@minedesign/cds/button/button";
import { ComponentsRadioGroupAssignValue } from "@minedesign/cds/components/radio-group";
import { DialogDialogRootTriggerPopupConfig } from "@minedesign/cds/dialog/dialog";
import { reactCodeDesignColorTokens } from "../code/design-color-tokens";
import { CdsIsland } from "../../platform/cds-island";

interface UnsavedEditsDialogProps {
  open: boolean;
  editCount: number;
  onChoose(choice: string): void;
}

function UnsavedEditsDialog({
  open: open,
  editCount: editCount,
  onChoose: onChoose,
}: UnsavedEditsDialogProps): React.ReactElement {
  useUiLocale();
  let [choice, setChoice]: [string, (next: string) => void] = (0,
  reactCodeDesignColorTokens.useState)("keep");
  (0, reactCodeDesignColorTokens.useEffect)((): void => {
    open || setChoice("keep");
  }, [open]);
  let editsDescription =
    editCount === 1
      ? uiMessage("inspector.unsavedEditsDialog.yourUnsavedEdit")
      : editCount > 1
        ? `your ${editCount} unsaved edits`
        : uiMessage("inspector.unsavedEditsDialog.yourUnsavedEdits");
  return (
    <CdsIsland className={"contents"}>
      <DialogDialogRootTriggerPopupConfig.Root
        open={open}
        onOpenChange={(isOpen: boolean) =>
          !isOpen && onChoose("keep")
        }
      >
        <DialogDialogRootTriggerPopupConfig.Popup size={"sm"}>
          <DialogDialogRootTriggerPopupConfig.Header
            showClose={false}
            description={uiMessage("inspector.unsavedEditsDialog.itWasUpdatedOutsideThisEditorWhatDoYouWantToDoWith", { edits: String(editsDescription) })}
          >
            {uiMessage("inspector.unsavedEditsDialog.thisFileChanged")}
          </DialogDialogRootTriggerPopupConfig.Header>
          <ComponentsRadioGroupAssignValue
            value={choice}
            onChange={setChoice}
            options={[
              {
                value: "reload",
                get label() { return uiMessage("inspector.unsavedEditsDialog.discardAndReload"); },
                get description() { return uiMessage("inspector.unsavedEditsDialog.loadTheLatestVersionThe"); },
              },
              {
                value: "keep",
                get label() { return uiMessage("inspector.unsavedEditsDialog.keepThem"); },
                get description() { return uiMessage("inspector.unsavedEditsDialog.yourEditsStayInThis"); },
              },
            ]}
          />
          <DialogDialogRootTriggerPopupConfig.Footer>
            <Button
              variant={"primary"}
              onClick={(): void => onChoose(choice)}
            >
              {uiMessage("inspector.unsavedEditsDialog.okay")}
            </Button>
          </DialogDialogRootTriggerPopupConfig.Footer>
        </DialogDialogRootTriggerPopupConfig.Popup>
      </DialogDialogRootTriggerPopupConfig.Root>
    </CdsIsland>
  );
}
export {
  UnsavedEditsDialog,
};
