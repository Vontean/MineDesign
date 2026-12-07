import { useUiLocale } from '../../ui-locale.ts';
import { uiMessage } from '@minedesign/contracts/ui-messages';
import type * as React from "react";
import { SegmentedControl } from "@minedesign/cds/components/selection-points";
import { DisabledReasonTooltip } from "@minedesign/cds/tooltip/tooltip";
import { joinClassNames } from "../chrome/overlay-state";
import { ColorContrastCopySearchColorsLabel as searchLabel, ColorContrastCopyNoMatchesLabel as noMatchesMessage, TypeValue } from "../color/contrast-copy";
import { alphaCheckerboardBackground, ColorSwatchRow, hsvaToRgbaCss, parseHsvaColor, PickerListGroup, PickerListHeader } from "../color/picker-primitives";
import { ColorHexInput, ColorPicker } from "../color/picker";
import { PropertiesGradientEditorColorMixPattern, PropertiesGradientEditorImageCrossFadePattern, PropertiesGradientEditorLabel } from "./gradient-editor";
import { PropertiesNumericInputLimit } from "./numeric-input";
import { pickerSearchInitialIndex, PickerSearchInput, pickerSearchKeyHandler, pickerSearchMatches } from "./picker-search";
import { PropertyRow } from "./row";
import { PropertiesSelectOnKeyDownCaptureConfig } from "./select";
import { toolSegmentOption } from "./tool-options";
import * as jsxPropertiesGradientEditor from "react/jsx-runtime";
import * as reactPropertiesTooltip from "react";

/** 一个配色选项；颜色来自作品变量、设计系统或自定义值。 */
export interface ColorSwatch {
  name: string;
  color?: string;
  label?: string;
  group?: string;
  subgroup?: string;
  empty?: boolean;
  disabledReason?: string;
  picks?: string;
}

/** 进入规范化前的配色来源，允许用 value 代替 color。 */
export interface ColorSwatchSource extends ColorSwatch {
  value?: string;
}

/** 设计系统提供的颜色清单。 */
export interface DesignSystemSwatchSource {
  label?: string;
  colors: readonly string[];
}

/** 传给底部取色器的配置。 */
export interface ColorPickerConfig {
  value?: string;
  unset?: boolean;
  opaque?: boolean;
  onChange: (value: string) => void;
  onPickEnd?: (value: string) => void;
  contrast?: unknown;
  [key: string]: unknown;
}

const PropertiesColorSwatchesEmpty = (swatch: ColorSwatch): boolean =>
  swatch.empty === true || swatch.name === "default";
const PropertiesColorSwatchesTest = (swatch: ColorSwatch): boolean =>
  /^(#|rgba?\(|hsla?\()/i.test((swatch.label ?? swatch.name).trim());
const PropertiesColorSwatchesLimit = 12;
const NoneValue = ":none";

/** 把绘制值转成色块的内联样式；渐变与带透明度的纯色分别处理。 */
function colorWellStyle(paint?: string) {
  if (paint === undefined) return;
  if (
    /gradient\(/.test(paint) &&
    !PropertiesGradientEditorImageCrossFadePattern.test(paint)
  )
    return {
      background: paint,
    };
  if (
    PropertiesGradientEditorColorMixPattern.test(paint) &&
    !PropertiesGradientEditorImageCrossFadePattern.test(paint)
  )
    return {
      backgroundColor: paint,
    };
  let hsva = parseHsvaColor(paint),
    rgbaCss = hsvaToRgbaCss(hsva);
  return hsva.a < 1
    ? {
        background: `linear-gradient(${rgbaCss}, ${rgbaCss}), ${alphaCheckerboardBackground}`,
      }
    : {
        backgroundColor: rgbaCss,
      };
}
/** 生成用于比较两个绘制值是否同色的键。 */
function normalizedPaintKey(paint?: string): string {
  return PropertiesGradientEditorColorMixPattern.test(paint as string)
    ? "sym:" + (paint as string).trim()
    : hsvaToRgbaCss(parseHsvaColor(paint));
}
/** 两个绘制值是否表示同一种颜色（忽略写法差异）。 */
function samePaint(paintA?: string, paintB?: string): boolean {
  return normalizedPaintKey(paintA) === normalizedPaintKey(paintB);
}
/** 把设计系统里实际用到的颜色并入配色列表；没有匹配时保留原列表。 */
function mergeDesignSystemSwatches(
  designSystemColors: DesignSystemSwatchSource | undefined,
  swatches: readonly ColorSwatch[],
): ColorSwatch[] {
  if (designSystemColors === undefined || designSystemColors.colors.length === 0) return [...swatches];
  let firstSwatchIndex = swatches.findIndex(
      (swatch) => !PropertiesColorSwatchesEmpty(swatch),
    ),
    leadingSwatches = (firstSwatchIndex < 0 ? swatches : swatches.slice(0, firstSwatchIndex)).map(
      (swatch) =>
        swatch.group === undefined
          ? swatch
          : {
              ...swatch,
              group: designSystemColors.label,
              subgroup: undefined,
            },
    ),
    trailingSwatches = firstSwatchIndex < 0 ? [] : swatches.slice(firstSwatchIndex),
    swatchByPaint = new Map<string, ColorSwatch>(),
    swatchesByLabel = new Map<string, ColorSwatch[]>();
  for (let swatch of trailingSwatches) {
    if (
      PropertiesColorSwatchesEmpty(swatch) ||
      PropertiesColorSwatchesTest(swatch) ||
      swatch.picks !== undefined
    )
      continue;
    let paintKey = normalizedPaintKey(swatch.color);
    swatchByPaint.has(paintKey) || swatchByPaint.set(paintKey, swatch);
    let labelKey = (swatch.label ?? swatch.name).replace(/^--/, "");
    swatchesByLabel.set(labelKey, [...(swatchesByLabel.get(labelKey) ?? []), swatch]);
  }
  let findByLabel = (labelKey: string, paint?: string): ColorSwatch | undefined => {
      let candidates = swatchesByLabel.get(labelKey) ?? [];
      return candidates.length <= 1 ||
        candidates.every(
          (candidate) =>
            normalizedPaintKey(candidate.color) ===
            normalizedPaintKey(candidates[0].color),
        )
        ? candidates[0]
        : paint === undefined
          ? undefined
          : candidates.find(
              (candidate) =>
                normalizedPaintKey(candidate.color) ===
                normalizedPaintKey(paint),
            );
    },
    seenNames = new Set<string>(),
    items: ColorSwatch[] = [];
  for (let usedColor of designSystemColors.colors) {
    if (items.length >= PropertiesColorSwatchesLimit) break;
    let varMatch = /^var\(\s*--([\w-]+)\s*(?:,\s*(.+?)\s*)?\)$/.exec(
        usedColor,
      ),
      matchedSwatch =
        varMatch !== null
          ? findByLabel(varMatch[1], varMatch[2])
          : swatchByPaint.get(normalizedPaintKey(usedColor));
    matchedSwatch === undefined ||
      seenNames.has(matchedSwatch.name) ||
      (seenNames.add(matchedSwatch.name),
      items.push({
        name: "used:" + matchedSwatch.name,
        color: matchedSwatch.color,
        label: matchedSwatch.label ?? matchedSwatch.name,
        group: designSystemColors.label,
        picks: matchedSwatch.name,
      }));
  }
  return items.length === 0 ? [...swatches] : [...leadingSwatches, ...items, ...trailingSwatches];
}
export type ColorSwatchTab = "system" | "custom";

/** 填充类型切换的一个选项（纯色、渐变等）。 */
export interface ColorKindOption {
  value: string;
  label?: string;
  disabledReason?: string;
}

/** 填充类型切换的配置。 */
export interface ColorKindConfig {
  value: string;
  colorValue?: string;
  label?: string;
  disabled?: boolean;
  options: readonly ColorKindOption[];
  onChange: (value: string) => void;
}

export interface ColorSwatchPickerProps {
  title?: React.ReactNode;
  swatches: readonly ColorSwatch[];
  current?: string | null;
  repick?: boolean;
  onSwatch: (swatchName: string) => void;
  onPicked?: () => void;
  fold?: boolean;
  color?: ColorPickerConfig;
  kind?: ColorKindConfig;
  face?: React.ReactNode;
  tab?: string;
  onTab?: (tab: string) => void;
  headerEnd?: React.ReactNode;
  heading?: React.ReactNode;
  headless?: boolean;
  testid?: string;
  className?: string;
}

function ColorSwatchPicker({
  title: title,
  swatches: swatches,
  current: current,
  repick = false,
  onSwatch: onSwatch,
  onPicked: onPicked,
  fold = false,
  color: color,
  kind: kind,
  face: face,
  tab: tab,
  onTab: onTab,
  headerEnd: headerEnd,
  heading: heading,
  headless = false,
  testid: testid,
  className: className,
}: ColorSwatchPickerProps) {
  useUiLocale();
  let hasSwatches: boolean = swatches.some(
      (swatch) => !PropertiesColorSwatchesEmpty(swatch),
    ),
    hasColorPicker: boolean = hasSwatches && color !== undefined,
    kindOptions: ColorKindConfig | undefined =
      kind !== undefined && kind.options.length > 1 ? kind : undefined,
    isColorKind: boolean =
      kindOptions === undefined || kindOptions.value === (kindOptions.colorValue ?? "color"),
    [activeTab, setActiveTab] = (0, reactPropertiesTooltip.useState)(
      () => (hasSwatches && isColorKind ? "system" : "custom"),
    ) as [ColorSwatchTab, React.Dispatch<React.SetStateAction<ColorSwatchTab>>],
    currentTab: string = hasColorPicker
      ? (tab ?? activeTab)
      : color === undefined
        ? "system"
        : "custom",
    changeTab = (nextTab: string): void => {
      setActiveTab(nextTab as ColorSwatchTab);
      onTab?.(nextTab);
    },
    isSearchable: boolean =
      hasColorPicker &&
      (swatches.some(
        (swatch) => swatch.subgroup !== undefined,
      ) ||
        swatches.length > PropertiesNumericInputLimit),
    [searchText, setSearchText] = (0, reactPropertiesTooltip.useState)(
      "",
    ) as [string, React.Dispatch<React.SetStateAction<string>>],
    searchQuery: string = isSearchable ? searchText.trim().toLowerCase() : "",
    swatchSignature: string = JSON.stringify(
      swatches.map(
        (swatch) => [
          swatch.name,
          swatch.color,
          swatch.label,
          swatch.group,
          swatch.subgroup,
          swatch.empty === true,
          swatch.disabledReason ?? null,
          swatch.picks ?? null,
        ],
      ),
    ),
    { shown: shownSwatches, foldedInto: foldedInto } = (0,
    reactPropertiesTooltip.useMemo)((): { shown: ColorSwatch[]; foldedInto: Map<string, string> } => {
      let nameByPaint = new Map<string, string>(),
        foldedNames = new Map<string, string>(),
        items: ColorSwatch[] = [];
      for (let swatch of swatches) {
        if (PropertiesColorSwatchesEmpty(swatch) || !fold) {
          items.push(swatch);
          continue;
        }
        let paintKey: string = normalizedPaintKey(swatch.color),
          entry = nameByPaint.get(paintKey);
        if (entry !== undefined && PropertiesColorSwatchesTest(swatch)) {
          foldedNames.set(swatch.name, entry);
          continue;
        }
        entry === undefined && nameByPaint.set(paintKey, swatch.name);
        items.push(swatch);
      }
      return {
        shown: items,
        foldedInto: foldedNames,
      };
    }, [swatchSignature, fold]),
    currentName: string | null | undefined =
      current !== null ? (foldedInto.get(current as string) ?? current) : null,
    visibleSwatches: ColorSwatch[] = shownSwatches.filter(
      (swatch) =>
        pickerSearchMatches(
          searchQuery,
          PropertiesGradientEditorLabel(swatch),
          swatch.color,
          swatch.subgroup,
          swatch.group,
        ),
    ),
    searchInput: React.ReactNode = isSearchable ? (
      <PickerSearchInput
        value={searchText}
        onChange={setSearchText}
        label={searchLabel()}
        className={"mt-1 mb-2 w-0 min-w-full"}
        rowSelector={"[data-swatch]"}
        onEnterIndex={(): number =>
          pickerSearchInitialIndex(
            searchQuery,
            visibleSwatches
              .filter(
                (swatch) =>
                  swatch.disabledReason === undefined,
              )
              .map(
                (swatch) =>
                  PropertiesGradientEditorLabel(swatch),
              ),
          )
        }
        data-testid={testid !== undefined ? testid + "-search" : undefined}
      />
    ) : null,
    renderSwatchRow = (swatch: ColorSwatch): React.ReactNode => {
      let swatchRow = (
        <ColorSwatchRow
          label={PropertiesGradientEditorLabel(swatch)}
          data-testid={
            testid !== undefined ? testid + "-" + swatch.name : undefined
          }
          data-swatch={swatch.name}
          paint={
            swatch.empty === true ? undefined : colorWellStyle(swatch.color)
          }
          current={
            swatch.name === currentName ||
            (swatch.picks !== undefined && swatch.picks === currentName)
          }
          disabled={swatch.disabledReason !== undefined}
          onMouseDown={(event: React.MouseEvent<HTMLElement>) => event.preventDefault()}
          onClick={(): void => {
            onPicked?.();
            (repick ||
              (swatch.picks ?? swatch.name) !== current ||
              PropertiesColorSwatchesEmpty(swatch)) &&
              onSwatch(swatch.picks ?? swatch.name);
          }}
        />
      );
      return swatch.disabledReason === undefined ? (
        swatchRow
      ) : (
        <DisabledReasonTooltip
          reason={swatch.disabledReason}
          wrapperClassName={"flex w-full shrink-0 cursor-not-allowed"}
        >
          {swatchRow}
        </DisabledReasonTooltip>
      );
    },
    renderSwatchGroup = (groupSwatches: readonly ColorSwatch[], groupClassName?: string): React.ReactNode => (
      <PickerListGroup
        label={title}
        className={joinClassNames("w-0 min-w-full", groupClassName)}
      >
        {groupSwatches.map((swatch, swatchIndex) => {
          let startsGroup: boolean =
              swatch.group !== undefined &&
              swatch.group !== groupSwatches[swatchIndex - 1]?.group,
            startsSubgroup: boolean =
              swatch.subgroup !== undefined &&
              (startsGroup || swatch.subgroup !== groupSwatches[swatchIndex - 1]?.subgroup);
          return (() => {
            const _Component = reactPropertiesTooltip.Fragment;
            const _props = {
              children: [
                startsGroup ? (
                  <PickerListHeader
                    text={swatch.group}
                    title={true}
                  />
                ) : null,
                startsSubgroup ? (
                  <PickerListHeader text={swatch.subgroup} />
                ) : null,
                renderSwatchRow(swatch),
              ],
            } as const;
            const _key = swatch.name + ":" + String(swatchIndex);
            return <_Component key={_key} {..._props} />;
          })();
        })}
      </PickerListGroup>
    ),
    header: React.ReactNode =
      !headless && (hasColorPicker || headerEnd !== undefined) ? (
        <div
          className={joinClassNames(
            "-mx-2 -mt-2 mb-1 flex items-center justify-between gap-2",
            !hasColorPicker && "order-first",
          )}
          data-kit={"color-popover-header"}
        >
          {hasColorPicker ? (<ColorHexInput
              value={currentTab}
              onChange={changeTab}
              className={""}
            />) : (<span
              className={
                "min-w-0 flex-1 truncate pl-2 text-body-semibold text-primary"
              }
            >
              {heading}
            </span>)}
          {title !== undefined && hasColorPicker ? (<span className={"sr-only"}>{title}</span>) : (null)}
          {headerEnd}
        </div>
      ) : null,
    inlineSwatches: ColorSwatch[] = !hasColorPicker && color !== undefined ? shownSwatches : [],
    customBody: React.ReactNode = (
      <jsxPropertiesGradientEditor.Fragment>
        {inlineSwatches.length > 0 ? (<div className={"-mx-2 mb-1 flex flex-col"}>
            {renderSwatchGroup(inlineSwatches)}
          </div>) : (null)}
        {kindOptions !== undefined ? (<PropertyRow
            label={TypeValue}
            className={isColorKind ? "mb-1" : undefined}
            {...PropertiesSelectOnKeyDownCaptureConfig}
          >
            <SegmentedControl
              aria-label={kindOptions.label ?? (uiMessage("inspector.colorSwatches.fillType"))}
              fullWidth={true}
              segments={kindOptions.options.map(
                (kindOption) => ({
                  ...toolSegmentOption(
                    kindOption.value,
                    kindOption.label,
                    kindOptions.disabled === true ||
                      kindOption.disabledReason !== undefined
                      ? true
                      : undefined,
                  ),
                  ...(kindOption.disabledReason !== undefined
                    ? {
                        disabledReason: kindOption.disabledReason,
                      }
                    : {}),
                }),
              )}
              value={kindOptions.value}
              onChange={(nextKind: string): void => {
                nextKind !== kindOptions.value &&
                !kindOptions.disabled &&
                kindOptions.onChange(nextKind);
              }}
            />
          </PropertyRow>) : (null)}
        {isColorKind && color !== undefined ? (<ColorPicker {...color} />) : (face)}
      </jsxPropertiesGradientEditor.Fragment>
    );
  return (
    <div
      data-kit={"color-selector"}
      data-search-scope={""}
      onKeyDown={pickerSearchKeyHandler("[data-swatch]")}
      className={joinClassNames(
        "flex min-w-56 flex-col [--pp-gutter-l:0px] [--pp-gutter-r:0px] [--pp-label-w:3rem]",
        className,
      )}
    >
      {hasColorPicker ? (header) : (null)}
      {currentTab === "system" ? (<div
          className={joinClassNames(
            "flex min-h-0 flex-col",
            hasColorPicker ? "-mx-2" : "-m-2",
          )}
        >
          {searchInput}
          {visibleSwatches.length > 0 ? (renderSwatchGroup(
              visibleSwatches,
              hasColorPicker
                ? "mb-[calc(-1*var(--cs-bottom,16px))] pb-[var(--cs-bottom,16px)]"
                : undefined,
            )) : (<p
              role={"status"}
              className={"px-2 py-1 text-footnote text-muted"}
            >
              {noMatchesMessage()}
            </p>)}
        </div>) : (customBody)}
      {hasColorPicker ? (null) : (header)}
    </div>
  );
}
/** 把字符串、value 形式与标准配色统一成 ColorSwatch 列表，可前置「无」。 */
function normalizeColorSwatches(
  swatches?: readonly (ColorSwatchSource | string)[],
  hasNone?: boolean,
  noneDisabledReason?: string,
): ColorSwatch[] {
  let normalizedSwatches: ColorSwatch[] = (swatches ?? []).map(
    (swatch): ColorSwatch =>
      typeof swatch == "string"
        ? {
            name: swatch,
            color: swatch,
          }
        : "value" in swatch
          ? {
              name: swatch.name,
              color: swatch.value,
              label: swatch.label,
              group: swatch.group,
              subgroup: swatch.subgroup,
              ...(swatch.picks !== undefined
                ? {
                    picks: swatch.picks,
                  }
                : {}),
            }
          : swatch,
  );
  if (!hasNone) return normalizedSwatches;
  let noneSwatch: ColorSwatch = {
    name: NoneValue,
    get label() { return uiMessage("inspector.colorSwatches.none"); },
    color: "transparent",
    empty: true,
    group: normalizedSwatches[0]?.group,
    subgroup: normalizedSwatches[0]?.subgroup,
  };
  noneDisabledReason !== undefined && (noneSwatch.disabledReason = noneDisabledReason);
  return [noneSwatch, ...normalizedSwatches];
}
export {
  ColorSwatchPicker,
  colorWellStyle,
  mergeDesignSystemSwatches,
  NoneValue,
  normalizeColorSwatches,
  normalizedPaintKey,
  PropertiesColorSwatchesEmpty,
  PropertiesColorSwatchesLimit,
  PropertiesColorSwatchesTest,
  samePaint,
};
