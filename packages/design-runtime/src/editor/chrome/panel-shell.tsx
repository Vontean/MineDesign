import { uiMessage } from '@minedesign/contracts/ui-messages';
import { useUiLocale } from '../../ui-locale.ts';
/** Restored application module; prepare first, initialize in original order. */
import type * as React from "react";
import { Button } from "@minedesign/cds/button/button";
import { Icon } from "@minedesign/cds/components/icon";
import { initializeCdsIndex } from "@minedesign/cds/index";
import { TabsTabsRootListTabConfig } from "@minedesign/cds/tabs/tabs";
import { load_react, load_react_dom, load_react_jsx_runtime } from "../../dependencies";
import { joinClassNames } from "./overlay-state";
import { CloseValue } from "../color/contrast-copy";
import { toModuleNamespace } from "../../module-helpers";

/** 面板头部的标签项。 */
interface PanelTabItem {
  value: string;
  label: React.ReactNode;
  onClick?: React.MouseEventHandler<HTMLElement>;
  "data-testid"?: string;
}

interface PanelHeaderProps {
  tabs?: PanelTabItem[];
  activateOnFocus?: boolean;
  tabsLabel?: string;
  title?: React.ReactNode;
  onClose?(): void;
  closeLabel?: string;
  trailing?: React.ReactNode;
}

interface PanelShellProps extends PanelHeaderProps {
  tab?: string;
  onTabChange?(tab: string): void;
  className?: string;
  "data-testid"?: string;
}

var reactChromePanelShell: typeof import("react") & { default: typeof import("react") };
var reactDomChromePanelShell: typeof import("react-dom") & { default: typeof import("react-dom") };
var reactForUsePanelTab: typeof import("react") & { default: typeof import("react") };
var jsxChromePanelShell: typeof import("react/jsx-runtime") & { default: typeof import("react/jsx-runtime") };
const ChromePanelShellClassNames = "flex min-w-0 shrink-0 items-center gap-xs py-md pr-sm pl-sm";
var jsxForPanelResizeGrip: typeof import("react/jsx-runtime") & { default: typeof import("react/jsx-runtime") };
var ChromePanelShellComponent: typeof Button;
var ChromePanelShellContext: React.Context<null>;
function PanelHeader({
  tabs: tabs,
  activateOnFocus: activateOnFocus,
  tabsLabel: tabsLabel,
  title: title,
  onClose: onClose,
  closeLabel = CloseValue,
  trailing: trailing,
}: PanelHeaderProps): React.ReactElement {
  useUiLocale();
  let hasTabs = tabs !== undefined && tabs.length > 0;
  // hasTabs 已确认 tabs 不是 undefined；渲染 tab 列表时保持原实现直接读取。
  return (
    <jsxChromePanelShell.Fragment>
      {hasTabs ? (<TabsTabsRootListTabConfig.List
          aria-label={tabsLabel}
          activateOnFocus={activateOnFocus}
          className={"min-w-0 flex-1"}
        >
          {/* hasTabs 已确认 tabs 不是 undefined；保持原实现直接遍历。 */}
          {tabs!.map(
            (tab: PanelTabItem): React.ReactElement =>
              (() => {
                const _Component = TabsTabsRootListTabConfig.Tab;
                const _props = {
                  value: tab.value,
                  onClick: tab.onClick,
                  "data-testid": tab["data-testid"],
                  children: tab.label,
                } as const;
                const _key = tab.value;
                return <_Component key={_key} {..._props} />;
              })(),
          )}
        </TabsTabsRootListTabConfig.List>) : (title != null && title !== false ? (<span
          className={
            "min-w-0 flex-1 truncate pl-[calc(var(--pp-gutter-l,var(--cds-pad-lg))-var(--cds-pad-sm))] text-body-semibold text-primary"
          }
        >
          {title}
        </span>) : (<span aria-hidden={"true"} className={"flex-1"} />))}
      {trailing}
      {onClose !== undefined ? (<Button
          variant={"ghost"}
          iconOnly={true}
          icon={
            <Icon
              name={"X"}
              size={"sm"}
              className={"text-secondary"}
            />
          }
          aria-label={closeLabel}
          onClick={onClose}
          className={"relative shrink-0"}
        />) : (null)}
    </jsxChromePanelShell.Fragment>
  );
}
function usePanelTab(props: PanelShellProps): [string, (nextTab: string) => void] {
  let [internalTab, setInternalTab] = (0, reactForUsePanelTab.useState)(
    props.tabs?.[0]?.value ?? "",
  );
  return [
    props.tab ?? internalTab,
    (nextTab: string): void => {
      setInternalTab(nextTab);
      props.onTabChange?.(nextTab);
    },
  ];
}
function PanelShell(props: PanelShellProps): React.ReactElement {
  useUiLocale();
  let {
      tabs: tabItems,
      className: shellClassName,
      "data-testid": testId,
    } = props,
    [activeTab, setActiveTab] = usePanelTab(props);
  return tabItems !== undefined && tabItems.length > 0 ? (
    <TabsTabsRootListTabConfig.Root
      value={activeTab}
      onValueChange={(nextTab: string): void => setActiveTab(nextTab)}
      data-kit={"panel-header"}
      data-testid={testId}
      className={joinClassNames(
        ChromePanelShellClassNames,
        shellClassName,
      )}
    >
      <PanelHeader {...props} />
    </TabsTabsRootListTabConfig.Root>
  ) : (
    <div
      data-kit={"panel-header"}
      data-testid={testId}
      className={joinClassNames(
        ChromePanelShellClassNames,
        shellClassName,
      )}
    >
      <PanelHeader {...props} />
    </div>
  );
}
export {
  ChromePanelShellClassNames,
  ChromePanelShellComponent,
  ChromePanelShellContext,
  jsxChromePanelShell,
  jsxForPanelResizeGrip,
  PanelHeader,
  PanelShell,
  reactChromePanelShell,
  reactForUsePanelTab,
  reactDomChromePanelShell,
  usePanelTab,
};
// 保留 install（spec 例外 ① 懒加载：经 load_react、load_react_dom、load_react_jsx_runtime 取得 React 运行时命名空间，须在启动注入 React 后执行；并调用 initializeCdsIndex、读取 Button）
export function installEditorChromePanelShell(): () => void {
  return () => {
    initializeCdsIndex();
    reactChromePanelShell = toModuleNamespace(
      load_react(),
      1,
    );
    reactDomChromePanelShell = toModuleNamespace(
      load_react_dom(),
      1,
    );
    reactForUsePanelTab = toModuleNamespace(
      load_react(),
      1,
    );
    initializeCdsIndex();
    jsxChromePanelShell = toModuleNamespace(
      load_react_jsx_runtime(),
      1,
    );
    jsxForPanelResizeGrip = toModuleNamespace(
      load_react_jsx_runtime(),
      1,
    );
    ChromePanelShellComponent = (0, reactChromePanelShell.forwardRef)(function (
      props: React.ComponentProps<typeof Button>,
      forwardedRef: React.ForwardedRef<HTMLButtonElement>,
    ): React.ReactElement {
      return (
        <Button
          ref={forwardedRef}
          iconOnly={true}
          size={"xs"}
          variant={"ghost"}
          {...props}
        />
      );
    });
    ChromePanelShellContext = (0, reactChromePanelShell.createContext)(null);
  };
}
