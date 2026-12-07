import { useUiLocale } from '../../ui-locale.ts';
import { uiMessage } from '@minedesign/contracts/ui-messages';
import type * as React from "react";
import { TextInput } from "@minedesign/cds/components/text-input";
import { MenuMenuAssignValue } from "@minedesign/cds/menu/menu";
import { joinClassNames } from "../chrome/overlay-state";
import { PickerListHeader } from "../color/picker-primitives";
import { pickerSelectRowClassName, pickerSearchInitialIndex, PickerSearchInput, PropertiesPickerSearchMdLgConfig } from "./picker-search";
import { EditorIcon } from "./primitives";
import { useTouchToolbar } from "../toolbar/layout";
import * as reactPropertiesNumericInput from "react";
import * as jsxPropertiesPickerSearch from "react/jsx-runtime";

/** 下拉选择的一项；label 同时用于搜索与显示。 */
export interface PropertySelectOption {
  value: string;
  label: string;
  icon?: React.ReactNode | string;
  disabled?: boolean;
  title?: string;
  hint?: string;
  group?: string;
  subgroup?: string;
  separatorBefore?: boolean;
  labelStyle?: React.CSSProperties;
}

interface SelectKeyEvent extends React.KeyboardEvent<HTMLElement> {
  preventBaseUIHandler(): void;
}

const PropertiesSelectOnKeyDownCaptureConfig = {
  onKeyDownCapture: (event: React.KeyboardEvent<HTMLElement>): void => {
    let radioElement =
      event.target instanceof HTMLElement
        ? event.target.closest('[role="radio"]')
        : null;
    if (radioElement)
      if (
        event.key === "ArrowRight" ||
        event.key === "ArrowLeft" ||
        event.key === "ArrowDown" ||
        event.key === "ArrowUp"
      ) {
        event.preventDefault();
        event.stopPropagation();
        let items = [
            ...(radioElement
              .closest('[role="radiogroup"]')
              ?.querySelectorAll('[role="radio"]') ?? []),
          ],
          stepDirection =
            event.key === "ArrowRight" || event.key === "ArrowDown"
              ? 1
              : -1;
        (items[
          (items.indexOf(radioElement) + stepDirection + items.length) % items.length
        ] as HTMLElement | undefined)?.focus();
      } else
        event.key === "Enter" &&
          (event.preventDefault(), event.stopPropagation(), (radioElement as HTMLElement).click());
  },
};
const PropertiesSelectMin = (
  valueToClamp: number,
  minimum: number,
  maximum: number,
): number => Math.min(maximum, Math.max(minimum, valueToClamp));

interface PropertyPickerRowProps {
  disabledReason?: string;
  className?: string | ((state: unknown) => string);
  rowSize?: "md" | "lg";
  hint?: string;
  children?: React.ReactNode;
  checked?: boolean;
  checkedRole?: "checkbox" | "radio";
  label?: string;
  icon?: React.ReactNode;
  disabled?: boolean;
  title?: string;
  onClick?: () => void;
}

function PropertyPickerRow({
  disabledReason: disabledReason,
  className: className,
  rowSize = "md",
  hint: hint,
  children: children,
  ...props
}: PropertyPickerRowProps) {
  useUiLocale();
  let sizeClassName = PropertiesPickerSearchMdLgConfig[rowSize],
    rowContent =
      hint !== undefined && hint !== "" ? (
        <span className={"flex min-w-0 flex-1 items-center gap-1.5"}>
          <span className={"min-w-0 truncate"}>{children}</span>
          <span className={"shrink-0 text-footnote text-muted"}>{hint}</span>
        </span>
      ) : (
        children
      ),
    itemClassName =
      typeof className == "function"
        ? (state: unknown): string =>
            joinClassNames(sizeClassName, className(state))
        : joinClassNames(sizeClassName, className),
    hasDisabledReason = disabledReason !== undefined && disabledReason !== "";
  return (
    <MenuMenuAssignValue.Item
      {...props}
      className={itemClassName}
      disabled={props.disabled === true || hasDisabledReason}
      disabledReason={hasDisabledReason ? (disabledReason) : (undefined)}
    >
      {rowContent}
    </MenuMenuAssignValue.Item>
  );
}

export interface PropertySelectProps {
  items: readonly PropertySelectOption[];
  value?: string | null;
  onChange: (value: string) => void;
  "aria-label"?: string;
  placeholder?: string;
  hint?: string;
  icon?: React.ReactNode;
  compact?: boolean;
  disabled?: boolean;
  title?: string;
  align?: "start" | "end";
  popupAttrs?: Record<string, unknown>;
  defaultOpen?: boolean;
  searchable?: boolean;
  searchLabel?: string;
  onOpenChange?: (open: boolean) => void;
  className?: string;
  "data-testid"?: string;
}

function PropertySelect({
  items: items,
  value: selectedValue,
  onChange: onChange,
  "aria-label": ariaLabel,
  placeholder: placeholder,
  hint: hint,
  icon: icon,
  compact = false,
  disabled: isDisabled,
  title: title,
  align: align,
  popupAttrs: popupAttrs,
  defaultOpen: defaultOpen,
  searchable = false,
  searchLabel = "Search\u2026",
  onOpenChange: onOpenChange,
  className: className,
  "data-testid": dataTestid,
}: PropertySelectProps) {
  useUiLocale();
  let selectedItem: PropertySelectOption | undefined =
      selectedValue === null
        ? undefined
        : items.find((item) => item.value === selectedValue),
    displayIcon: React.ReactNode | string = selectedItem?.icon ?? icon,
    hasIcons: boolean = items.some(
      (item) => item.icon != null,
    ),
    selectedLabel: string | undefined =
      selectedItem?.label ??
      placeholder ??
      (selectedValue !== null && selectedValue !== "" ? String(selectedValue) : undefined),
    triggerText: string = selectedLabel ?? hint ?? "",
    [searchText, setSearchText] = (0,
    reactPropertiesNumericInput.useState)("") as [
    string,
    React.Dispatch<React.SetStateAction<string>>,
  ],
    searchInputRef = (0, reactPropertiesNumericInput.useRef)(null) as React.MutableRefObject<HTMLInputElement | null>,
    isTouchToolbar: boolean = useTouchToolbar(),
    normalizedQuery: string = searchable ? searchText.trim().toLowerCase() : "",
    visibleItems: readonly PropertySelectOption[] =
      normalizedQuery === ""
        ? items
        : items.filter(
            (item) =>
              item.label.toLowerCase().includes(normalizedQuery),
          ),
    queryMenuItems = (
      menuElement: Element,
      includeDisabled: boolean = false,
    ): HTMLElement[] =>
      Array.from(
        menuElement
          .closest('[role="menu"]')
          ?.querySelectorAll(
            '[role^="menuitem"]' +
              (includeDisabled ? "" : ':not([aria-disabled="true"])'),
          ) ?? [],
      ) as HTMLElement[],
    handleTypeToSearch = (event: SelectKeyEvent): void => {
      let searchInput = searchInputRef.current,
        isAltGraph = event.getModifierState("AltGraph");
      !searchInput ||
        (event.target as Element).closest("input") ||
        event.nativeEvent.isComposing ||
        event.keyCode === 229 ||
        event.key.length !== 1 ||
        event.key === " " ||
        ((event.ctrlKey || event.altKey) && !isAltGraph) ||
        event.metaKey ||
        (event.preventDefault(),
        event.stopPropagation(),
        event.preventBaseUIHandler(),
        searchInput.focus({
          preventScroll: true,
        }),
        setSearchText(searchInput.value + event.key));
    },
    handleMouseDown = (event: React.MouseEvent<HTMLElement>): void => {
      let target = event.target as HTMLElement;
      target instanceof
        (target.ownerDocument.defaultView ?? window).HTMLInputElement ||
        target === event.currentTarget ||
        (target.classList.contains("overflow-y-auto") &&
          event.nativeEvent.offsetX >= target.clientWidth) ||
        event.preventDefault();
    };
  return (
    <MenuMenuAssignValue.Root
      disabled={isDisabled}
      defaultOpen={defaultOpen}
      onOpenChange={(isOpen: boolean): void => {
        isOpen || setSearchText("");
        onOpenChange?.(isOpen);
      }}
    >
      <MenuMenuAssignValue.Trigger
        disabled={isDisabled}
        render={
          <button
            type={"button"}
            data-kit={"PropertySelect"}
            data-testid={dataTestid}
            aria-label={triggerText === "" ? (ariaLabel) : (((ariaLabel) + (": ")) + (triggerText))}
            title={title}
            className={joinClassNames(
              pickerSelectRowClassName,
              compact ? "w-[4.5rem] shrink-0" : "w-full flex-1",
              className,
            )}
          >
            {displayIcon != null && typeof displayIcon != "string" ? (
              // 选项可以带图形（如缓动曲线缩略图），与菜单项一样原样显示
              displayIcon
            ) : displayIcon != null ? (<EditorIcon
                name={displayIcon}
                size={13}
                className={
                  selectedItem?.icon != null ? "text-primary" : "text-muted"
                }
              />) : (null)}
            <span
              className={joinClassNames(
                "min-w-0 flex-1 truncate",
                selectedLabel === undefined && "text-muted",
                selectedItem === undefined && triggerText === "Mixed" && "text-muted",
              )}
            >
              {triggerText}
            </span>
            <EditorIcon
              name={"CaretDown"}
              size={16}
              className={
                "mr-0.5 shrink-0 text-muted transition-colors group-enabled/select:group-hover/select:text-secondary"
              }
            />
          </button>
        }
      />
      <MenuMenuAssignValue.Popup
        {...popupAttrs}
        align={align ?? (hasIcons ? "end" : "start")}
        className={joinClassNames(
          hasIcons
            ? "w-[calc(var(--anchor-width)+1.375rem)]"
            : "w-[var(--anchor-width)]",
          "max-w-none min-w-[12rem] [&_.scroll-fade-y]:[scrollbar-width:none]",
          searchable && "[&_.scroll-fade-y]:[--cds-scroll-fade-size:0px]",
        )}
        {...(searchable
          ? {
              stableWhileOpen: true,
              collisionAvoidance: {
                side: "flip",
                align: "shift",
                fallbackAxisSide: "none",
              },
              maxVisibleItems: 10.5,
              onKeyDown: handleTypeToSearch,
              onMouseDown: handleMouseDown,
              header: (
                <div className={"m-1 mb-2"}>
                  <TextInput
                    ref={searchInputRef}
                    value={searchText}
                    onChange={(event: React.ChangeEvent<HTMLInputElement>): void =>
                      setSearchText(event.target.value)
                    }
                    onKeyDown={(event: React.KeyboardEvent<HTMLInputElement>): void => {
                      if (event.nativeEvent.isComposing) {
                        event.stopPropagation();
                        return;
                      }
                      let itemElements = queryMenuItems(
                          event.currentTarget,
                          true,
                        ),
                        edgeItem =
                          event.key === "ArrowDown"
                            ? itemElements[0]
                            : event.key === "ArrowUp"
                              ? itemElements[itemElements.length - 1]
                              : undefined;
                      if (edgeItem !== undefined || event.key === "Enter") {
                        event.preventDefault();
                        event.stopPropagation();
                        edgeItem !== undefined
                          ? edgeItem.focus()
                          : normalizedQuery !== "" &&
                            queryMenuItems(event.currentTarget)[
                              pickerSearchInitialIndex(
                                normalizedQuery,
                                visibleItems
                                  .filter(
                                    (item) =>
                                      item.disabled !== true,
                                  )
                                  .map(
                                    (item) => item.label,
                                  ),
                              )
                            ]?.click();
                        return;
                      }
                      event.key === "Escape"
                        ? event.preventDefault()
                        : event.key !== "Tab" && event.stopPropagation();
                    }}
                    slotStart={
                      <EditorIcon
                        name={"Search"}
                        size={14}
                        className={"text-muted"}
                      />
                    }
                    placeholder={searchLabel}
                    aria-label={searchLabel}
                    autoComplete={"off"}
                    spellCheck={false}
                    clearable={true}
                    onClear={(): void => setSearchText("")}
                    autoFocus={!isTouchToolbar}
                    tabIndex={isTouchToolbar ? -1 : undefined}
                    data-kit={"list-search"}
                    className={"w-full"}
                  />
                </div>
              ),
            }
          : {})}
      >
        {groupPickerRows(visibleItems).map(
          (
            groupItems,
            groupIndex,
            groups,
          ) => {
            let { group: groupName, subgroup: subgroupName } = groupItems[0];
            return (() => {
              const GroupFragment =
                reactPropertiesNumericInput.Fragment;
              const groupProps = {
                children: [
                  groupName !== undefined &&
                  groupName !== groups[groupIndex - 1]?.[0]?.group ? (
                    <jsxPropertiesPickerSearch.Fragment>
                      {groupIndex > 0 ? (<MenuMenuAssignValue.Separator />) : (null)}
                      <PickerListHeader text={groupName} title={true} />
                    </jsxPropertiesPickerSearch.Fragment>
                  ) : null,
                  <MenuMenuAssignValue.Group
                    aria-label={
                      groupName !== undefined && subgroupName !== undefined ? (((groupName) + (" \xB7 ")) + (subgroupName)) : (groupName)
                    }
                  >
                    {subgroupName !== undefined ? (<PickerListHeader text={subgroupName} />) : (null)}
                    {groupItems.map(
                      (item) =>
                        (() => {
                          const _Component =
                            reactPropertiesNumericInput.Fragment;
                          const _props = {
                            children: [
                              item.separatorBefore === true ? (
                                <MenuMenuAssignValue.Separator />
                              ) : null,
                              <PropertyPickerRow
                                checked={item.value === selectedValue}
                                checkedRole={"radio"}
                                label={item.label}
                                icon={item.icon}
                                disabled={item.disabled}
                                title={item.title}
                                disabledReason={
                                  item.disabled === true ? (item.title) : (undefined)
                                }
                                hint={item.hint}
                                rowSize={
                                  item.labelStyle !== undefined
                                    ? "lg"
                                    : "md"
                                }
                                onClick={(): void => {
                                  item.value !== selectedValue &&
                                    onChange(item.value);
                                }}
                              >
                                {item.labelStyle !== undefined ? (<span
                                    className={
                                      "truncate leading-tight [font-variation-settings:normal]"
                                    }
                                    style={item.labelStyle}
                                  >
                                    {item.label}
                                  </span>) : (item.label)}
                              </PropertyPickerRow>,
                            ],
                          } as const;
                          const _key = item.value;
                          return <_Component key={_key} {..._props} />;
                        })(),
                    )}
                  </MenuMenuAssignValue.Group>,
                ],
              } as const;
              const groupKey =
                (groupName ?? "") +
                ":" +
                (subgroupName ?? "") +
                ":" +
                groupItems[0].value;
              return <GroupFragment key={groupKey} {...groupProps} />;
            })();
          },
        )}
        {searchable && visibleItems.length === 0 ? (<MenuMenuAssignValue.Item disabled={true}>
            {uiMessage("inspector.select.noMatches")}
          </MenuMenuAssignValue.Item>) : (null)}
      </MenuMenuAssignValue.Popup>
    </MenuMenuAssignValue.Root>
  );
}
/** 按 group/subgroup 把相邻选项分组，保持原有顺序。 */
function groupPickerRows(rows: readonly PropertySelectOption[]): PropertySelectOption[][] {
  let items: PropertySelectOption[][] = [];
  for (let row of rows) {
    let previousGroup = items[items.length - 1];
    previousGroup !== undefined &&
    previousGroup[0].group === row.group &&
    previousGroup[0].subgroup === row.subgroup
      ? previousGroup.push(row)
      : items.push([row]);
  }
  return items;
}
export {
  groupPickerRows,
  PropertiesSelectMin,
  PropertiesSelectOnKeyDownCaptureConfig,
  PropertyPickerRow,
  PropertySelect,
};
