import { useUiLocale } from '../../ui-locale.ts';
/** Restored application module; prepare first, initialize in original order. */
import type * as React from "react";
import { ChromeContextMenuConstant, ContextMenu, type ContextMenuPoint } from "@minedesign/cds/menu/context-menu";
import { renderMenuItems } from "@minedesign/cds/menu/menu";
import type { MenuEntry, MenuItems } from "@minedesign/cds/contracts/ui";
import { useEscapeReleaseSuppression, usePopoverDismissal } from "./popover";

interface EditorMenuProps {
  at: ContextMenuPoint | null;
  onClose(): void;
  items: MenuItems;
  minWidth?: number;
  owner?: string;
  label?: string;
  focusFirstItem?: boolean;
}

/** 菜单遮罩沿用设计稿的关闭行为（拖拽、滚轮与点击穿透）。 */
function EditorMenuScrim({ onClose }: { onClose(): void }): React.ReactNode {
  return usePopoverDismissal({ onClose });
}

function ChromeContextMenuIsConnected(element: HTMLElement | null): void {
  element !== null &&
    queueMicrotask(() => {
      element.isConnected &&
        element.focus({
          preventScroll: true,
        });
    });
}

function normalizeEditorMenuItems(items: MenuItems): React.ReactNode {
  return renderMenuItems(
    items.map(
      (item): MenuEntry | "separator" =>
        item === "separator" || !item.disabledReason
          ? item
          : {
              ...item,
              disabled: true,
            },
    ),
  );
}
function EditorMenu({
  at: at,
  onClose: onClose,
  items: items,
  minWidth: minWidth,
  owner: owner,
  label: label,
  focusFirstItem: focusFirstItem,
}: EditorMenuProps): React.ReactElement {
  useUiLocale();
  let isOpen = at !== null;
  useEscapeReleaseSuppression(isOpen && focusFirstItem);
  return (
    <ContextMenu
      at={at}
      onClose={onClose}
      aria-label={label}
      minWidth={minWidth}
      focusFirstItem={focusFirstItem}
      returnFocus={ChromeContextMenuIsConnected}
      popupAttrs={
        owner !== undefined
          ? {
              "data-menu-owner": owner,
            }
          : undefined
      }
      Scrim={EditorMenuScrim}
    >
      {isOpen ? normalizeEditorMenuItems(items) : null}
    </ContextMenu>
  );
}
export {
  ChromeContextMenuConstant,
  EditorMenu,
  normalizeEditorMenuItems,
};
