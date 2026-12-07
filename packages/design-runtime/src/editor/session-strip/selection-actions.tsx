import { useUiLocale } from '../../ui-locale.ts';
import { uiMessage } from '@minedesign/contracts/ui-messages';
/** Restored application module; prepare first, initialize in original order. */
import type * as React from "react";
import { SessionStripButton, SessionStripGroup } from "./session-strip";
import { useTouchToolbar } from "../toolbar/layout";

/** 选择工具条的尾部动作。 */
export interface SelectionSessionActionsProps {
  lead?: React.ReactNode;
  onComment?: ((target: HTMLElement) => void) | null;
  onDelete?: () => void;
  deleteTitle?: string;
  onOpenInspector?: () => void;
  disabledReason?: string | Record<string, string | undefined>;
  moreMenu?: { label?: string; open?: boolean } | null;
  testids?: { comment?: string; delete?: string; more?: string };
}

function SelectionSessionActions({
  lead: lead,
  onComment: onComment,
  onDelete: onDelete,
  deleteTitle = uiMessage("inspector.selectionActions.deleteThisElement"),
  onOpenInspector: onOpenInspector,
  disabledReason: disabledReason,
  moreMenu: moreMenu,
  testids: testids,
}: SelectionSessionActionsProps) {
  useUiLocale();
  let touchDeleteHandler: (() => void) | undefined = useTouchToolbar() ? onDelete : undefined,
    disabledReasons: Record<string, string | undefined> =
      typeof disabledReason == "string"
        ? {
            more: disabledReason,
          }
        : (disabledReason ?? {});
  return lead == null &&
    onComment === null &&
    touchDeleteHandler === undefined &&
    onOpenInspector === undefined &&
    disabledReasons.more === undefined ? null : (
    <SessionStripGroup>
      {lead}
      {/* 上方 onComment !== null 已保证按钮回调里非空。 */}
      {onComment !== null && (<SessionStripButton
          icon={"ChatAdd"}
          data-testid={testids?.comment}
          title={disabledReasons.comment ?? (uiMessage("inspector.selectionActions.commentOnThisElement"))}
          aria-label={uiMessage("inspector.selectionActions.comment")}
          disabled={disabledReasons.comment !== undefined}
          onClick={(event: React.MouseEvent<HTMLElement>): void =>
            onComment!(event.currentTarget)
          }
        />)}
      {touchDeleteHandler !== undefined && (<SessionStripButton
          icon={"Trash"}
          data-testid={testids?.delete ?? "frame-delete"}
          title={disabledReasons.delete ?? (deleteTitle)}
          aria-label={uiMessage("inspector.selectionActions.delete")}
          disabled={disabledReasons.delete !== undefined}
          onClick={touchDeleteHandler}
        />)}
      {(onOpenInspector !== undefined || disabledReasons.more !== undefined) && (<SessionStripButton
          icon={"DotsVertical"}
          data-testid={testids?.more ?? "frame-more"}
          title={
            disabledReasons.more ?? moreMenu?.label ?? (uiMessage("inspector.selectionActions.openThePropertiesPanel"))
          }
          aria-label={moreMenu?.label ?? (uiMessage("inspector.selectionActions.properties"))}
          aria-haspopup={moreMenu ? "menu" : undefined}
          aria-expanded={moreMenu?.open}
          disabled={disabledReasons.more !== undefined}
          onClick={onOpenInspector}
        />)}
    </SessionStripGroup>
  );
}
export {
  SelectionSessionActions,
};
