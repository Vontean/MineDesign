import { uiMessage } from '@minedesign/contracts/ui-messages';
import { useUiLocale } from '../ui-locale.ts';
/** 画板标题栏下方的 Tweaks 快捷芯片与弹出编辑。 */
import { TextArea } from "@minedesign/cds/components/text-area";
import { PopoverPopoverRootTriggerPopupConfig } from "@minedesign/cds/popover/popover";
import { cn } from "@minedesign/cds/theme/class-names";
import { useDesignSystems } from "../design-system/store";
import { choosePopoverPlacement } from "../editor/chrome/focus";
import { ColorPickerConstant, ColorPickerLabel } from "../editor/color/picker";
import { ComponentPropInput, designSystemPropColorOptions, primitivePropText, propColorEditorKind, propColorOptionKeys, propOptionItems, PropPaletteCards, restorePropColorOption } from "../editor/components/prop-editors";
import { isEditablePropMetadata } from "../editor/components/prop-validation";
import { groupComponentProps } from "../editor/components/props-panel";
import type { PropMetadata } from "../editor/components/props";
import type { DcPropsState } from "../editor/components/use-dc-props";
import { ViewOnlyYouCanInspectThisMessage } from "../editor/outline/annotations";
import { ColorPickerWithSwatches } from "../editor/properties/color-picker";
import type { ColorSwatchSource } from "../editor/properties/color-swatches";
import { EditorIcon } from "../editor/properties/primitives";
import { PropertyPanelRoot } from "../editor/properties/rows";
import { sanitizeCssColor } from "../platform/css-sanitization";
import * as react_Uu from "react";

const artboardTweaksRowHeight = 36;
const artboardTweaksChipHeight = 20;
const artboardTweaksChipFontSize = 14;
const tweaksSecondaryTextClass = "text-secondary";
const tweaksValueTextClass = "text-primary tabular-nums";

interface ArtboardTweaksRowProps {
  file: string;
  dcProps: DcPropsState;
  width: number;
  interactive?: boolean;
  keyboardInert?: boolean;
  readonly?: boolean;
  onOpenTweaks?(file: string): void;
}

export interface TweakValuePopoverProps {
  name: string;
  meta: PropMetadata;
  value: unknown;
  onChange(value: unknown): void;
  onOpenChange(isOpen: boolean): void;
  inert?: boolean;
}

interface TweakOptionsEditorProps {
  name: string;
  meta: PropMetadata;
  cur: unknown;
  onChange(value: unknown): void;
}

/** 画板标题下方的 Tweaks 芯片行；宽度不足时收进“更多”。 */
function ArtboardTweaksRow({
  file: file,
  dcProps: dcProps,
  width: width,
  interactive = true,
  keyboardInert = false,
  readonly = false,
  onOpenTweaks: onOpenTweaks,
}: ArtboardTweaksRowProps) {
  useUiLocale();
  let tweakEntries = react_Uu.useMemo(
      (): Array<[string, PropMetadata]> =>
        groupComponentProps(
          (Object.entries(dcProps.propsMeta) as Array<[string, PropMetadata]>).filter(
            ([, meta]: [string, PropMetadata]): boolean =>
              isEditablePropMetadata(meta),
          ),
        ).flatMap((group) => group.rows),
      [dcProps.propsMeta],
    ),
    measureRef = react_Uu.useRef<HTMLDivElement | null>(null),
    openPopoverCountRef = react_Uu.useRef(0),
    [visibleCount, setVisibleCount] = react_Uu.useState(tweakEntries.length),
    [measureTick, setMeasureTick] = react_Uu.useState(0),
    availableWidth = width - 2 * artboardTweaksChipFontSize;
  react_Uu.useEffect((): (() => void) | undefined => {
    let current = measureRef.current;
    if (!current || typeof ResizeObserver === "undefined") return;
    let observer = new ResizeObserver(
      (): void => setMeasureTick((tick: number): number => tick + 1),
    );
    observer.observe(current);
    return (): void => observer.disconnect();
  }, []);
  let handlePopoverOpenChange = (isOpen: boolean): void => {
    openPopoverCountRef.current += isOpen ? 1 : -1;
    openPopoverCountRef.current <= 0 &&
      ((openPopoverCountRef.current = 0),
      setMeasureTick((tick: number): number => tick + 1));
  };
  react_Uu.useLayoutEffect((): void => {
    let current = measureRef.current;
    if (!current || openPopoverCountRef.current > 0) return;
    let chipWidths = [...current.children].map(
        (chip: Element): number => (chip as HTMLElement).offsetWidth,
      ),
      moreChipWidth = chipWidths[chipWidths.length - 1] ?? 0,
      tweakChipWidths = chipWidths.slice(0, -1);
    if (
      tweakChipWidths.reduce(
        (total: number, chipWidth: number): number => total + chipWidth,
        0,
      ) +
        artboardTweaksChipHeight * (tweakChipWidths.length - 1) <=
      availableWidth
    ) {
      setVisibleCount(tweakChipWidths.length);
      return;
    }
    let usedWidth = 0,
      fitCount = 0;
    for (; fitCount < tweakChipWidths.length; fitCount++) {
      let widthWithChip =
        usedWidth + (fitCount > 0 ? artboardTweaksChipHeight : 0) + tweakChipWidths[fitCount];
      if (widthWithChip + artboardTweaksChipHeight + moreChipWidth > availableWidth) break;
      usedWidth = widthWithChip;
    }
    setVisibleCount(fitCount);
  }, [tweakEntries, dcProps.values, availableWidth, measureTick]);
  let hiddenCount = tweakEntries.length - visibleCount,
    renderChips = (isMeasuring: boolean) =>
      tweakEntries
        .slice(0, isMeasuring ? tweakEntries.length : visibleCount)
        .map(
          ([tweakName, tweakMeta]: [string, PropMetadata]) => (
            <TweakValuePopover
              key={tweakName}
              name={tweakName}
              meta={tweakMeta}
              value={dcProps.values[tweakName]}
              onChange={(newValue: unknown): void =>
                dcProps.setProp(tweakName, newValue)
              }
              onOpenChange={handlePopoverOpenChange}
              inert={isMeasuring}
            />
          ),
        ),
    renderMoreChip = (chipCount: number, isMeasuring: boolean) => (
      <button
        type={"button"}
        data-testid={
          isMeasuring ? undefined : "mega-artboard-tweaks-more-" + file
        }
        disabled={readonly}
        title={
          readonly ? (ViewOnlyYouCanInspectThisMessage()) : (uiMessage("canvas.artboardTweaks.showAllTweaks"))
        }
        aria-label={
          chipCount === tweakEntries.length ? (undefined) : (uiMessage("canvas.artboardTweaks.showRemainingTweaks", { remaining: String(String(chipCount)), total: String(String(tweakEntries.length)) }))
        }
        className={
          "pointer-events-auto inline-flex h-6 shrink-0 items-center whitespace-nowrap text-secondary hover:text-primary disabled:opacity-50"
        }
        onPointerDown={(event: React.PointerEvent<HTMLButtonElement>): void =>
          event.stopPropagation()
        }
        onClick={(event: React.MouseEvent<HTMLButtonElement>): void => {
          event.stopPropagation();
          isMeasuring || onOpenTweaks?.(file);
        }}
      >
        {chipCount === tweakEntries.length ? (String(chipCount) + (chipCount === 1 ? (uiMessage("canvas.artboardTweaks.tweak")) : (uiMessage("canvas.artboardTweaks.tweaks")))) : (("+") + (String(chipCount)))}
      </button>
    );
  return (
    <div
      data-mega-chrome={"tweaks"}
      data-testid={"mega-artboard-tweaks-" + file}
      inert={keyboardInert ? true : undefined}
      className={cn(
        "pointer-events-none relative z-[25] w-full shrink-0 overflow-hidden border-b bg-page text-xs",
        !interactive && "[&_*]:!pointer-events-none",
      )}
      style={{
        height: artboardTweaksRowHeight,
      }}
      onPointerDown={(event: React.PointerEvent<HTMLDivElement>): void => event.stopPropagation()}
      onDoubleClick={(event: React.MouseEvent<HTMLDivElement>): void => event.stopPropagation()}
      onKeyDown={(event: React.KeyboardEvent<HTMLDivElement>): void => {
        event.key !== "Escape" && event.stopPropagation();
      }}
    >
      <div
        className={"flex h-full w-full items-center"}
        style={{
          gap: artboardTweaksChipHeight,
          paddingLeft: artboardTweaksChipFontSize,
          paddingRight: artboardTweaksChipFontSize,
        }}
      >
        {renderChips(false)}
        {hiddenCount > 0 && (renderMoreChip(hiddenCount, false))}
      </div>
      <div
        ref={measureRef}
        aria-hidden={"true"}
        className={
          "invisible absolute top-0 left-0 inline-flex h-full items-center"
        }
        style={{
          gap: artboardTweaksChipHeight,
          paddingLeft: artboardTweaksChipFontSize,
          paddingRight: artboardTweaksChipFontSize,
        }}
      >
        {renderChips(true)}
        {renderMoreChip(tweakEntries.length, true)}
      </div>
    </div>
  );
}
/** 把一个 Tweaks 值描述成芯片上的颜色或文本。 */
function describeTweakValue(
  meta: PropMetadata,
  currentValue: unknown,
): { color?: string | null; text?: string } {
  switch (meta.editor) {
    case "color":
      return {
        color:
          typeof currentValue == "string" && currentValue.trim() !== ""
            ? currentValue.trim()
            : Array.isArray(currentValue) && typeof currentValue[0] == "string"
              ? currentValue[0]
              : null,
      };
    case "boolean":
      return {
        text: currentValue ? "On" : "Off",
      };
    case "enum": {
      let optionItems = propOptionItems(meta.options),
        selectedValue = currentValue ?? optionItems[0]?.value;
      return {
        text:
          (typeof selectedValue == "object" && selectedValue !== null
            ? undefined
            : optionItems.find(
                (item) =>
                  String(item.value) === String(selectedValue),
              )
          )?.label ?? primitivePropText(selectedValue),
      };
    }
    case "int":
    case "float":
    case "range": {
      let parsedNumber =
          typeof currentValue == "number"
            ? currentValue
            : parseFloat(primitivePropText(currentValue)),
        unit = typeof meta.unit == "string" ? meta.unit : "";
      return {
        text:
          (Number.isFinite(parsedNumber) ? String(parsedNumber) : "\u2014") +
          (unit ? " " + unit : ""),
      };
    }
    default:
      return {};
  }
}
/** 单个 Tweaks 芯片与其弹出编辑器。 */
function TweakValuePopover({
  name: name,
  meta: meta,
  value: currentValue,
  onChange: onChange,
  onOpenChange: onOpenChange,
  inert: inert,
}: TweakValuePopoverProps) {
  useUiLocale();
  let [isOpen, setIsOpen] = react_Uu.useState(false),
    anchorRef = react_Uu.useRef<HTMLSpanElement | null>(null),
    [placement, setPlacement] = react_Uu.useState<{
      side: react_Uu.ComponentProps<typeof PopoverPopoverRootTriggerPopupConfig.Popup>["side"];
      maxHeight: number | undefined;
    }>({
      side: "bottom",
      maxHeight: undefined,
    });
  react_Uu.useLayoutEffect((): void => {
    isOpen &&
      setPlacement(
        meta.editor === "color"
          ? choosePopoverPlacement(
              anchorRef.current?.firstElementChild,
              ColorPickerConstant,
            )
          : {
              side: "bottom",
              maxHeight: undefined,
            },
      );
  }, [isOpen]);
  let onOpenChangeRef = react_Uu.useRef(onOpenChange);
  onOpenChangeRef.current = onOpenChange;
  react_Uu.useEffect((): (() => void) | undefined => {
    if (isOpen) {
      onOpenChangeRef.current?.(true);
      return (): void => onOpenChangeRef.current?.(false);
    }
  }, [isOpen]);
  let displayValue: unknown = currentValue === undefined ? meta.default : currentValue,
    description = describeTweakValue(meta, displayValue),
    chip: react_Uu.ReactElement = (
      <button
        type={"button"}
        data-testid={inert ? undefined : "mega-tweak-chip-" + name}
        tabIndex={inert ? -1 : undefined}
        title={name}
        className={
          "pointer-events-auto relative inline-flex h-6 shrink-0 items-center gap-1.5 whitespace-nowrap rounded px-1 hover:bg-black/5"
        }
        onPointerDown={(event: React.PointerEvent<HTMLButtonElement>): void => event.stopPropagation()}
        onClick={(event: React.MouseEvent<HTMLButtonElement>): void => event.stopPropagation()}
      >
        <span
          aria-hidden={"true"}
          className={
            "absolute top-1/2 left-1/2 hidden h-10 w-full min-w-10 -translate-x-1/2 -translate-y-1/2 pointer-coarse:block"
          }
        />
        {"color" in description ? (<span
            className={
              "block h-2.5 w-2.5 rounded-[3px] shadow-[inset_0_0_0_1px_rgba(0,0,0,0.15)]"
            }
            style={{
              background:
                description.color == null
                  ? "#000000"
                  : sanitizeCssColor(description.color),
            }}
          />) : (null)}
        <span className={tweaksSecondaryTextClass}>{name}</span>
        {description.text != null && (<span className={tweaksValueTextClass}>{description.text}</span>)}
        <EditorIcon name={"CaretDown"} size={11} />
      </button>
    );
  return inert ? (
    chip
  ) : (
    <PopoverPopoverRootTriggerPopupConfig.Root
      open={isOpen}
      modal={true}
      onOpenChange={(nextOpen: boolean, details: { reason?: string; event: { preventDefault(): void } }): void => {
        !nextOpen &&
          details.reason === "escape-key" &&
          details.event.preventDefault();
        setIsOpen(nextOpen);
      }}
    >
      <span ref={anchorRef} className={"contents"}>
        <PopoverPopoverRootTriggerPopupConfig.Trigger
          render={chip}
        />
      </span>
      <PopoverPopoverRootTriggerPopupConfig.Popup
        data-tweak-popup={""}
        side={placement.side}
        style={
          placement.maxHeight !== undefined
            ? {
                maxHeight: placement.maxHeight,
              }
            : undefined
        }
        align={"start"}
        padding={
          hasTweakValueEditor(meta) || meta.editor === "color" ? "none" : "md"
        }
        aria-label={name}
        className={
          hasTweakValueEditor(meta)
            ? "w-72"
            : meta.editor === "color"
              ? undefined
              : "w-80"
        }
        onPointerDown={(event: React.PointerEvent<HTMLDivElement>): void => event.stopPropagation()}
      >
        <TweakOptionsEditor
          name={name}
          meta={meta}
          cur={displayValue}
          onChange={onChange}
        />
      </PopoverPopoverRootTriggerPopupConfig.Popup>
    </PopoverPopoverRootTriggerPopupConfig.Root>
  );
}
/** 该属性是否有专门的 Tweaks 值编辑器。 */
function hasTweakValueEditor(meta: PropMetadata): boolean {
  return (
    meta.editor !== "color" && meta.editor !== "text" && !!meta.editor
  );
}
/** 按属性元数据渲染 Tweaks 的弹出编辑控件。 */
function TweakOptionsEditor({
  name: name,
  meta: meta,
  cur: cur,
  onChange: onChange,
}: TweakOptionsEditorProps) {
  useUiLocale();
  let optionList = react_Uu.useMemo(
      () =>
        (Array.isArray(meta.options) ? meta.options : []).slice(0, 64),
      [meta.options],
    ),
    isPaletteCards =
      propColorEditorKind(optionList) === "palette-cards",
    stringOptions = react_Uu.useMemo(
      () =>
        isPaletteCards
          ? []
          : optionList.filter(
              (option: unknown): option is string => typeof option == "string",
            ),
      [optionList.join("\0"), optionList.length, isPaletteCards],
    ),
    colorKeys = react_Uu.useMemo(
      () => propColorOptionKeys(stringOptions),
      [stringOptions],
    ),
    designSystems = useDesignSystems(),
    swatches = react_Uu.useMemo(
      () =>
        designSystemPropColorOptions(stringOptions, colorKeys, designSystems),
      [stringOptions, colorKeys, designSystems],
    );
  if (meta.editor === "text" || !meta.editor) {
    let text = primitivePropText(cur);
    return (
      <label className={"flex flex-col gap-1.5"}>
        <span className={"text-caption font-medium text-secondary"}>
          {name}
        </span>
        <TextArea
          autoFocus={true}
          rows={Math.min(4, Math.max(2, Math.ceil(text.length / 40)))}
          value={text}
          aria-label={name}
          onChange={(event) =>
            onChange(event.target.value)
          }
        />
      </label>
    );
  }
  if (hasTweakValueEditor(meta))
    return (
      <PropertyPanelRoot className={"py-1.5 [--pp-label-w:52px]"}>
        <ComponentPropInput
          name={name}
          meta={meta}
          value={cur}
          onChange={onChange}
          tweak={true}
        />
      </PropertyPanelRoot>
    );
  if (isPaletteCards)
    return (
      <div className={"w-64 p-md"}>
        <PropPaletteCards
          aria-label={name}
          options={optionList}
          value={cur}
          onChange={onChange}
        />
      </div>
    );
  let colorValue =
    typeof cur == "string" && cur.trim() !== "" ? cur.trim() : null;
  return (
    <ColorPickerWithSwatches
      title={name}
      value={colorValue ?? "#000000"}
      unset={colorValue === null}
      swatches={swatches as readonly (string | ColorSwatchSource)[]}
      onChange={(color: string): void =>
        onChange(restorePropColorOption(stringOptions, colorKeys, color))
      }
      className={ColorPickerLabel}
    />
  );
}
export {
  artboardTweaksChipFontSize,
  artboardTweaksChipHeight,
  ArtboardTweaksRow,
  artboardTweaksRowHeight,
  describeTweakValue,
  hasTweakValueEditor,
  react_Uu,
  TweakOptionsEditor,
  tweaksSecondaryTextClass,
  tweaksValueTextClass,
  TweakValuePopover,
};
