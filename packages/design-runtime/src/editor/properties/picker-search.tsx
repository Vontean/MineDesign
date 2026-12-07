import { useUiLocale } from '../../ui-locale.ts';
import type * as React from "react";
import { TextInput } from "@minedesign/cds/components/text-input";
import { joinClassNames } from "../chrome/overlay-state";
import { EditorIcon, PropertiesPrimitivesClassNames } from "./primitives";

const PropertiesPickerSearchMdLgConfig: Record<string, string> = {
  md: "min-h-6",
  lg: "min-h-7",
};

/** 搜索词是否为空，或任一候选（忽略大小写）包含搜索词。 */
function pickerSearchMatches(
  query: string,
  ...candidates: ReadonlyArray<string | undefined>
): boolean {
  let normalizedQuery = query.trim().toLowerCase();
  return (
    normalizedQuery === "" ||
    candidates.some(
      (candidate) =>
        candidate !== undefined && candidate.toLowerCase().includes(normalizedQuery),
    )
  );
}
/** 找到第一个完全匹配的标签，其次前缀匹配，都没有时取第一项。 */
function pickerSearchInitialIndex(
  query: string,
  labels: readonly string[],
): number {
  let normalizedQuery = query.trim().toLowerCase(),
    findLabelIndex = (predicate: (label: string) => boolean): number =>
      labels.findIndex(
        (label) => predicate(label.toLowerCase()),
      );
  return (
    [
      findLabelIndex((label) => label === normalizedQuery),
      findLabelIndex((label) => label.startsWith(normalizedQuery)),
    ].find((index: number) => index >= 0) ?? 0
  );
}
/** 方向键 / Home / End 在列表项之间移动焦点；返回可绑定的键盘处理器。 */
function pickerSearchKeyHandler(
  itemSelector: string,
  { across: acrossColumns = false }: { across?: boolean } = {},
): (event: React.KeyboardEvent<HTMLElement>) => void {
  return (event: React.KeyboardEvent<HTMLElement>): void => {
    if (
      event.defaultPrevented ||
      event.altKey ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.nativeEvent.isComposing
    )
      return;
    let isPrevious: boolean =
        event.key === "ArrowUp" || (acrossColumns && event.key === "ArrowLeft"),
      isNext: boolean =
        event.key === "ArrowDown" || (acrossColumns && event.key === "ArrowRight");
    if (!isPrevious && !isNext && event.key !== "Home" && event.key !== "End")
      return;
    let target: EventTarget | null = event.target;
    if (!(target instanceof HTMLElement)) return;
    let focusableItems: HTMLElement[] = Array.from(
        event.currentTarget.querySelectorAll(itemSelector),
      ).flatMap((item): HTMLElement[] => {
        if (!item.matches(":disabled")) return [item as HTMLElement];
        let parentElement = item.parentElement;
        return parentElement !== null &&
          parentElement !== event.currentTarget &&
          parentElement.tabIndex >= 0 &&
          parentElement.firstElementChild === item &&
          parentElement.querySelectorAll(itemSelector).length === 1
          ? [parentElement]
          : [];
      }),
      currentIndex: number = focusableItems.indexOf(target);
    if (currentIndex === -1) return;
    let nextIndex: number =
      event.key === "Home"
        ? 0
        : event.key === "End"
          ? focusableItems.length - 1
          : (currentIndex + (isNext ? 1 : -1) + focusableItems.length) % focusableItems.length;
    event.preventDefault();
    focusableItems[nextIndex].focus();
  };
}

interface PickerSearchInputProps {
  value: string;
  onChange: (value: string) => void;
  label: string;
  rowSelector: string;
  onEnterIndex?: () => number;
  className?: string;
  "data-testid"?: string;
}

function PickerSearchInput({
  value: searchText,
  onChange: onChange,
  label: label,
  rowSelector: rowSelector,
  onEnterIndex: onEnterIndex,
  className: className,
  "data-testid": dataTestid,
}: PickerSearchInputProps) {
  useUiLocale();
  return (
    <div className={className ?? "mt-0.5 mb-2 w-0 min-w-full"}>
      <TextInput
        value={searchText}
        onChange={(event: React.ChangeEvent<HTMLInputElement>) => onChange(event.target.value)}
        onKeyDown={(event: React.KeyboardEvent<HTMLInputElement>) => {
          if (event.nativeEvent.isComposing) return;
          let rows: HTMLElement[] = Array.from(
              event.currentTarget
                .closest("[data-search-scope]")
                ?.querySelectorAll(rowSelector) ?? [],
            ).filter(
              (row) => !row.matches(":disabled"),
            ) as HTMLElement[],
            edgeRow =
              event.key === "ArrowDown"
                ? rows[0]
                : event.key === "ArrowUp"
                  ? rows[rows.length - 1]
                  : undefined;
          if (edgeRow !== undefined) {
            event.preventDefault();
            edgeRow.focus();
          } else if (
            event.key === "Enter" &&
            searchText.trim() !== "" &&
            rows.length > 0
          ) {
            event.preventDefault();
            rows[onEnterIndex?.() ?? 0]?.click();
          } else if (event.key === "Escape" && searchText !== "") {
            event.preventDefault();
            event.stopPropagation();
            onChange("");
            return;
          }
          event.key !== "Escape" &&
            event.key !== "Tab" &&
            event.stopPropagation();
        }}
        slotStart={
          <EditorIcon
            name={"Search"}
            size={14}
            className={"text-muted"}
          />
        }
        placeholder={label}
        aria-label={label}
        clearable={true}
        onClear={() => onChange("")}
        autoComplete={"off"}
        spellCheck={false}
        data-testid={dataTestid}
        data-kit-search={""}
        data-kit={"list-search"}
        className={"w-full"}
      />
    </div>
  );
}
const pickerSelectRowClassName = joinClassNames(
  "group/select flex h-control min-w-0 items-center gap-1.5 border-0 pl-md pr-sm text-left font-sans text-body enabled:cursor-default pointer-coarse:h-10",
  PropertiesPrimitivesClassNames,
);
export {
  pickerSelectRowClassName,
  pickerSearchInitialIndex,
  PickerSearchInput,
  pickerSearchKeyHandler,
  pickerSearchMatches,
  PropertiesPickerSearchMdLgConfig,
};
