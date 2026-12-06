import { uiMessage } from '@minedesign/contracts/ui-messages';
import { useUiLocale } from '../../ui-locale.ts';
import type {
  MenuItemState,
  MenuLabels,
  MenuRootState,
  OverlayActions,
  PopupScrollAreaProps,
} from "@minedesign/cds/contracts/ui";
import * as React from "react";
import { sheetScrollAttribute } from "../sheets/presentation";
import { SheetsScrollAreaClassNames, scrollAreaBodyClassName, scrollAreaHeaderClassName, scrollAreaFooterClassName, SheetsScrollAreaLabel } from "../sheets/scroll-area";
import { cn } from "../theme/class-names";
import { npm_clsx_Ea } from "../../dependencies";

const reactMenuConfiguration = React;
const MenuRootContext: React.Context<MenuRootState | null> =
  React.createContext<MenuRootState | null>(null);
const MenuConfigurationLabelOpenConfig: MenuItemState = {
  label: null,
  open: false,
};
const MenuItemContext: React.Context<MenuItemState> =
  React.createContext<MenuItemState>(MenuConfigurationLabelOpenConfig);
const CdsFocusesNothingAttribute: string = "data-cds-focuses-nothing";
const MenuConfigurationContext: React.Context<boolean> =
  React.createContext(false);
const insideMenuConfigurationContext: React.Context<boolean> =
  React.createContext(false);
const MenuSheetLabelsContext: React.Context<MenuLabels> =
  React.createContext<MenuLabels>({
    sheetTitle: undefined,
    backLabel: undefined,
    closeLabel: undefined,
  });
const MenuConfigurationLabel: string =
  '[data-cds="Menu"], [data-cds="ContextMenu"], [data-cds="DropdownButton"], [data-cds="SplitDropdownButton"], [data-cds="ModelSelector"]';
const MenuTriggerContext: React.Context<React.RefObject<OverlayActions | null> | null> =
  React.createContext<React.RefObject<OverlayActions | null> | null>(null);
const MenuSurfaceContext: React.Context<React.RefObject<OverlayActions | null> | null> =
  React.createContext<React.RefObject<OverlayActions | null> | null>(null);
/** 保留给调用方在各自初始化阶段调用；这里已无初始化工作。 */
function initializeMenuConfiguration(): void {}
function warnNestedMenuLayerOffset(): void {
  console.warn(
    "cds: layerOffset is ignored on nested `Menu.Popup` / `ContextMenu.SubmenuPopup` \u2014 a submenu's parent band is the root menu's own band, where the root's click shield sits; joining it would interleave the submenu with the root's own popup and shield \u2014 below them at low offsets. Set layerOffset on the root popup instead.",
  );
}
function warnNestedMenuInitialFocus(): void {
  console.warn(
    "cds: initialFocus is ignored on nested `Menu.Popup` / `ContextMenu.SubmenuPopup` \u2014 whether an open moves focus is the root popup's decision and its submenus follow it. Set initialFocus on the root Menu.Popup instead.",
  );
}
function useMutableMenuRef<
  Element = HTMLElement,
>(): React.RefObject<Element | null> {
  let [value] = React.useState(() => ({
    current: null,
  }));
  return value;
}
function PopupScrollArea({
  header: header,
  headerClassName: headerClassName,
  footer: footer,
  maxVisibleItems: maxVisibleItems,
  fill = false,
  children: children,
}: PopupScrollAreaProps): React.ReactElement {
  useUiLocale();
  let value =
    maxVisibleItems !== undefined
      ? `calc(${maxVisibleItems} * ${SheetsScrollAreaLabel} + 0.5rem)`
      : undefined;
  return header || footer ? (
    <div
      className={npm_clsx_Ea(
        "flex min-h-0 flex-col overflow-hidden rounded-[inherit]",
        fill && "flex-1",
      )}
    >
      {header && (<div
          className={cn(
            scrollAreaHeaderClassName,
            headerClassName,
          )}
        >
          {header}
        </div>)}
      <div
        style={{
          maxHeight: value,
        }}
        className={`${scrollAreaBodyClassName}${header ? " pt-0" : ""}`}
        {...{
          [sheetScrollAttribute]: "",
        }}
      >
        {children}
      </div>
      {footer && (<div className={scrollAreaFooterClassName}>{footer}</div>)}
    </div>
  ) : (
    <div
      style={{
        maxHeight: value,
      }}
      className={npm_clsx_Ea(
        SheetsScrollAreaClassNames,
        fill && "flex-1",
      )}
      {...{
        [sheetScrollAttribute]: "",
      }}
    >
      {children}
    </div>
  );
}
export {
  CdsFocusesNothingAttribute,
  initializeMenuConfiguration,
  MenuConfigurationContext,
  insideMenuConfigurationContext,
  MenuConfigurationLabel,
  MenuConfigurationLabelOpenConfig,
  MenuItemContext,
  MenuRootContext,
  MenuSheetLabelsContext,
  MenuSurfaceContext,
  MenuTriggerContext,
  PopupScrollArea,
  reactMenuConfiguration,
  useMutableMenuRef,
  warnNestedMenuInitialFocus,
  warnNestedMenuLayerOffset,
};
