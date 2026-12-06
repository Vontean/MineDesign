import { uiMessage } from '@minedesign/contracts/ui-messages';
import { useUiLocale } from '../../ui-locale.ts';
import type * as React from "react";
import type * as Preview from "../../contracts/preview";
import type * as Model from "../../contracts";
/** Restored application module; prepare first, initialize in original order. */
import { loadJsxNamespace, loadReactNamespace } from "../../dependencies";
import { UNCOMMENTABLE_PROPS } from "../../editor/comment-anchors";
import { toModuleNamespace } from "../../module-helpers";
import { DisabledReasonTooltip } from "@minedesign/cds/tooltip/tooltip";
import { designSystemDisabledReasonWrapperClassName, designSystemTooltipVariants } from "@minedesign/cds/editor-variants/tooltip";
import { Button } from "../../ui/buttons";
import { Icon } from "@minedesign/cds/components/icon";
import { MenuMenuAssignValue as Menu } from "@minedesign/cds/menu/menu";

const reactHostTheme: typeof import("react") = toModuleNamespace(
  loadReactNamespace(),
  1,
);
const reactPreviewThemeMenu: typeof import("react") = toModuleNamespace(
  loadReactNamespace(),
  1,
);
const jsxPreviewThemeMenu: typeof import("react/jsx-runtime") = toModuleNamespace(
  loadJsxNamespace(),
  1,
);
function readHostThemeMode(): Preview.PreviewMode {
  let attribute = document.documentElement.getAttribute("data-theme");
  if (attribute === "light" || attribute === "dark") {
    return attribute;
  }
  if (window.matchMedia("(prefers-color-scheme: dark)").matches) {
    return "dark";
  } else {
    return "light";
  }
}
function useHostThemeMode(): Preview.PreviewMode {
  let [value, notifyThemeModeChange] = reactHostTheme.useState(readHostThemeMode);
  reactHostTheme.useEffect(() => {
    let callback = () => notifyThemeModeChange(readHostThemeMode()),
      mediaQuery = window.matchMedia("(prefers-color-scheme: dark)");
    mediaQuery.addEventListener("change", callback);
    let mutationObserver = new (window as Window & typeof globalThis).MutationObserver(
      callback,
    );
    mutationObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme"],
    });
    callback();
    return () => {
      mediaQuery.removeEventListener("change", callback);
      mutationObserver.disconnect();
    };
  }, []);
  return value;
}
function isDarkThemeName(name: string): boolean {
  return /dark|night|深色|暗色|暗黑|夜间/i.test(name);
}
function isDarkPreviewTheme(theme: Preview.PreviewTheme): boolean {
  return isDarkThemeName(theme.id) || isDarkThemeName(theme.name);
}
function previewThemeDisabledReason(
  themeCount: number,
  components: Preview.PreviewComponent[],
  runnable: boolean,
): string | undefined {
  if (themeCount < 2) {
    return uiMessage("design-system.theme.thisDesignSystemHasNo");
  }
  if (!components.some((component) => component.previewHtml !== undefined)) {
    return uiMessage("design-system.theme.noComponentsToPreviewYet");
  }
  if (!runnable) {
    return uiMessage("design-system.theme.theseComponentPreviewsAreStatic");
  }
  return;
}
function resolvePreviewTheme(
  themes: Preview.PreviewTheme[],
  hostMode: Preview.PreviewMode,
  selectedId?: string | null,
): Preview.PreviewThemeResolution {
  let modeOf = (
      theme: Preview.PreviewTheme | undefined,
    ): Preview.PreviewMode =>
      themes.length > 1 && theme !== undefined
        ? isDarkPreviewTheme(theme)
          ? "dark"
          : "light"
        : hostMode,
    hostTheme =
      themes.find(
        (theme) => isDarkPreviewTheme(theme) === (hostMode === "dark"),
      ) ?? themes[0],
    previewTheme =
      themes.find((theme) => theme.id === selectedId) ?? hostTheme,
    stageMode = modeOf(previewTheme);
  return {
    hostThemeId: hostTheme?.id,
    hostThemeMode: modeOf(hostTheme),
    previewThemeId: previewTheme?.id,
    stageMode: stageMode,
    needsGround: previewTheme?.id !== hostTheme?.id || stageMode !== hostMode,
  };
}
function PreviewThemeMenu({
  themes: themes,
  value: themeId,
  onChange: onChange,
  disabledWhy: disabledWhy,
}: Preview.PreviewThemeMenuProps): React.ReactElement {
  useUiLocale();
  let availableThemes =
      themes.length > 0
        ? themes
        : [
            {
              id: "light",
              name: "Light",
            },
          ],
    selectedTheme = availableThemes.find((theme) => theme.id === themeId) ?? availableThemes[0],
    [menuOpen, setMenuOpen] = reactPreviewThemeMenu.useState(false);
  if (menuOpen && disabledWhy !== undefined) {
    setMenuOpen(false);
  }
  if (availableThemes.length === 2) {
    const darkCount = availableThemes.filter((theme) =>
      isDarkPreviewTheme(theme),
    ).length;
    if (darkCount === 1) {
      const ordered = [...availableThemes].sort((left, right) =>
        Number(isDarkPreviewTheme(left)) - Number(isDarkPreviewTheme(right)),
      );
      return (
        <DisabledReasonTooltip
          {...designSystemTooltipVariants}
          wrapperClassName={designSystemDisabledReasonWrapperClassName}
          reason={disabledWhy}>
          <div
            className={"ds-theme-seg"}
            role={"radiogroup"}
            aria-label={uiMessage("design-system.theme.themesInThisSystem")}
            data-testid={"ds-theme-menu"}
            {...UNCOMMENTABLE_PROPS}
          >
            {ordered.map((theme) => {
              const dark = isDarkPreviewTheme(theme);
              const checked = theme.id === selectedTheme.id;
              return (
                <button
                  key={theme.id}
                  type={"button"}
                  role={"radio"}
                  aria-checked={checked}
                  disabled={disabledWhy !== undefined}
                  className={"ds-theme-seg-btn"}
                  data-testid={"ds-theme-" + theme.id}
                  onClick={() => onChange(theme.id)}
                >
                  <Icon name={dark ? "Moon" : "Sun"} size={"xs"} className={"shrink-0"} />
                  <span>{theme.name}</span>
                </button>
              );
            })}
          </div>
        </DisabledReasonTooltip>
      );
    }
  }
  return (
    <Menu.Root open={menuOpen} onOpenChange={setMenuOpen}>
      {[<DisabledReasonTooltip
          {...designSystemTooltipVariants}
          wrapperClassName={designSystemDisabledReasonWrapperClassName}
          reason={disabledWhy}>
          <Menu.Trigger
            disabled={disabledWhy !== undefined}
            render={
              <Button
                variant={"secondary"}
                disabled={disabledWhy !== undefined}
                aria-label={uiMessage("design-system.theme.previewTheme", { subject: String(selectedTheme.name) })}
                className={"max-w-56"}
                data-testid={"ds-theme-menu"}
              >
                {[<span className={"min-w-0 truncate text-left"}>
                    {selectedTheme.name}
                  </span>, <Icon
                    name={"CaretDown"}
                    size={"xs"}
                    className={"shrink-0 text-muted"}
                  />]}
              </Button>
            }
          />
        </DisabledReasonTooltip>, <Menu.Popup
          side={"bottom"}
          align={"end"}
          {...UNCOMMENTABLE_PROPS}
        >
          <Menu.Group data-testid={"ds-theme-menu-list"}>
            {[<Menu.GroupLabel>
                {availableThemes.length > 1 ? (uiMessage("design-system.theme.themesInThisSystem")) : (uiMessage("design-system.theme.theme"))}
              </Menu.GroupLabel>, availableThemes.map((theme) =>
                (() => {
                  const _Element = Menu.Item;
                  const _elementProps = {
                    checkedRole: "radio" as const,
                    checked: theme.id === selectedTheme.id,
                    "data-testid": "ds-theme-" + theme.id,
                    onClick: () => onChange(theme.id),
                    children: (
                      <span className={"ds-menu-label"}>{theme.name}</span>
                    ),
                  };
                  const _elementKey = theme.id;
                  return <_Element key={_elementKey} {..._elementProps} />;
                })(),
              )]}
          </Menu.Group>
        </Menu.Popup>]}
    </Menu.Root>
  );
}
export {
  isDarkPreviewTheme,
  isDarkThemeName,
  jsxPreviewThemeMenu,
  previewThemeDisabledReason,
  PreviewThemeMenu,
  reactHostTheme,
  reactPreviewThemeMenu,
  readHostThemeMode,
  resolvePreviewTheme,
  useHostThemeMode,
};
