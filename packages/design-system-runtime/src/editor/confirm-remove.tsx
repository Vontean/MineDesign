import { uiMessage } from '@minedesign/contracts/ui-messages';
import { useUiLocale } from '../ui-locale.ts';
import type * as React from "react";
import type * as Token from "../contracts/token-editors";
import type * as Model from "../contracts";
import type * as Color from "../contracts/color-controls";
/** Restored application module; prepare first, initialize in original order. */
import { loadJsxNamespace } from "../dependencies";
import { BLOCK_FILE_DROP_HANDLERS } from "./shadows";
import { toModuleNamespace } from "../module-helpers";
import { ConfirmationDialog } from "@minedesign/cds/dialog/dialog";
import { designSystemConfirmationDialogRole, designSystemConfirmationDialogWordBreak, designSystemDialogBackdropBlur, designSystemDialogFooterDisabledReasonStack } from "@minedesign/cds/editor-variants/overlays";
import { CdsRoot } from "@minedesign/cds/theme/root";
import { designSystemCdsRootVariants } from "@minedesign/cds/editor-variants/root";

const jsxConfirmDialog: typeof import("react/jsx-runtime") = toModuleNamespace(
  loadJsxNamespace(),
  1,
);
function ConfirmRemoveDialog({
  title: title,
  children: children,
  confirmLabel = "Remove",
  onCancel: onCancel,
  onConfirm: onConfirm,
}: Token.ConfirmRemoveDialogProps): React.ReactElement {
  useUiLocale();
  return (
    <div className={"contents"} {...BLOCK_FILE_DROP_HANDLERS}>
      <CdsRoot {...designSystemCdsRootVariants} density={"compact"} className={"contents"}>
        <ConfirmationDialog
          backdropBlur={designSystemDialogBackdropBlur}
          dismissible={true}
          role={designSystemConfirmationDialogRole}
          wordBreak={designSystemConfirmationDialogWordBreak}
          footerDisabledReasonStack={designSystemDialogFooterDisabledReasonStack}
          open={true}
          cancelLabel={uiMessage("design-system.confirmRemove.cancel")}
          initialFocus={"cancel"}
          onOpenChange={(isOpen: boolean): void => {
            if (!isOpen) {
              onCancel();
            }
          }}
          title={title}
          description={children ?? (uiMessage("design-system.confirmRemove.undoBringsItBack"))}
          confirmLabel={confirmLabel}
          confirmVariant={"danger"}
          onConfirm={onConfirm}
          className={"ds-confirm-remove"}
        />
      </CdsRoot>
    </div>
  );
}
export {
  ConfirmRemoveDialog,
  jsxConfirmDialog,
};
