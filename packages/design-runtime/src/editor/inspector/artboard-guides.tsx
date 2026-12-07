import { useUiLocale } from '../../ui-locale.ts';
import { uiMessage } from '@minedesign/contracts/ui-messages';
/** Restored application module; prepare first, initialize in original order. */
import type * as ReactTypes from "react";
import { Button } from "@minedesign/cds/button/button";
import { load_react_jsx_runtime } from "../../dependencies";
import { reactChromeInspectorSheet } from "../chrome/inspector-sheet";
import { joinClassNames } from "../chrome/overlay-state";
import { ColorEffectButton, PropertyEditorPopover, PropertyPopupBody, RemovePropertyButton } from "../properties/effect-popup";
import { PropertyActions } from "../properties/primitives";
import type { PropertyActionItem } from "../properties/primitives";
import { PropertyRow } from "../properties/row";
import { PropertyHexRow, PropertyNumberRow, PropertySelectRow } from "../properties/rows";
import { PropertySection } from "../properties/section";
import { toModuleNamespace } from "../../module-helpers";
import { PlatformFileContentGridSizeCountSizeConfig, resolveArtboardGuide } from "../../platform/file-content";
import type { ArtboardGuideRecord, ResolvedArtboardGuide } from "../../platform/file-content";
import type { GuideAlignment } from "../../contracts/canvas";

/** 画板参考线设置面板从画板设置里读取的字段。 */
interface ArtboardGuidesSettings {
  readonly [key: string]: unknown;
  guides: ArtboardGuideRecord[];
  onSetGuides(guides: ArtboardGuideRecord[]): void;
  onLiveGuides(guides: ArtboardGuideRecord[]): void;
  onLiveEnd(): void;
  w: number;
  h: number;
}
/** 面板入参；settings 由画布侧合成。 */
interface ArtboardGuidesPanelProps {
  settings: { readonly frameless?: boolean; readonly [key: string]: unknown };
}
/** 单条参考线行的入参。 */
interface ArtboardGuideRowProps {
  index: number;
  guide: ArtboardGuideRecord;
  frame: { w: number; h: number };
  open: boolean;
  onOpenChange(open: boolean): void;
  onRemove(): void;
  onChange(guide: ArtboardGuideRecord): void;
  onLive(guide: ArtboardGuideRecord): void;
  onLiveEnd(): void;
}
/** 参考线编辑弹层的入参。 */
interface ArtboardGuideEditorProps {
  guide: ArtboardGuideRecord;
  r: ResolvedArtboardGuide;
  onChange(guide: ArtboardGuideRecord): void;
  onLive(guide: ArtboardGuideRecord): void;
  onLiveEnd(): void;
  onClose(): void;
}
/** 数字属性行生成的回调组。 */
interface ArtboardGuideNumberRowHandlers {
  onValue(value?: number): void;
  onScrub(value?: number): void;
  onScrubEnd(): void;
}
var jsxInspectorArtboardGuides: typeof import("react/jsx-runtime");
var InspectorArtboardGuidesColumnsRowsGridConfig: Record<string, string>;
var InspectorArtboardGuidesColumnsRowsConfig: Record<string, Record<GuideAlignment, string>>;
var InspectorArtboardGuidesStretchStartCenterValues: GuideAlignment[];
var ArtboardGuidesPanel: ReactTypes.MemoExoticComponent<ReactTypes.ComponentType<ArtboardGuidesPanelProps>>;
function artboardGuideDescription(source: ResolvedArtboardGuide): string {
  if (source.kind === "grid") return `${source.size}px`;
  let alignLabel: string =
      // resolveArtboardGuide 会为 columns/rows 补齐 align。
      InspectorArtboardGuidesColumnsRowsConfig[source.kind][source.align!],
    countLabel: string = source.auto ? "Auto" : String(source.count);
  return source.align === "stretch"
    ? `${countLabel} \xB7 ${alignLabel}`
    : `${countLabel} \xD7 ${source.size} \xB7 ${alignLabel}`;
}
function defaultArtboardGuide(kind: string, frameWidth: number): ArtboardGuideRecord {
  return kind === "grid"
    ? {
        kind: "grid",
        size: 8,
      }
    : kind === "rows"
      ? {
          kind: "rows",
          count: "auto",
          size: 8,
          gutter: 8,
        }
      : frameWidth >= 1024
        ? {
            kind: "columns",
            count: 12,
            gutter: 24,
            margin: 80,
          }
        : frameWidth >= 600
          ? {
              kind: "columns",
              count: 8,
              gutter: 16,
              margin: 32,
            }
          : {
              kind: "columns",
              count: 4,
              gutter: 12,
              margin: 16,
            };
}
function ArtboardGuideRow({
  index: index,
  guide: guide,
  frame: frame,
  open: open,
  onOpenChange: onOpenChange,
  onRemove: onRemove,
  ...props
}: ArtboardGuideRowProps): ReactTypes.JSX.Element {
  useUiLocale();
  let [shouldFocusOnOpen, setShouldFocusOnOpen]: [boolean, ReactTypes.Dispatch<ReactTypes.SetStateAction<boolean>>] = (0,
    reactChromeInspectorSheet.useState)(false),
    anchorRef: ReactTypes.RefObject<HTMLSpanElement | null> = (0, reactChromeInspectorSheet.useRef)(null),
    kindLabel: string =
      InspectorArtboardGuidesColumnsRowsGridConfig[guide.kind],
    isHidden: boolean = guide.hidden === true,
    resolvedGuide: ResolvedArtboardGuide = resolveArtboardGuide(guide, frame);
  return (
    <PropertyRow
      label={kindLabel}
      data-testid={"dc-guide-" + String(index)}
    >
      <span
        ref={anchorRef}
        className={joinClassNames(
          "relative flex min-w-0 flex-1",
          isHidden && "opacity-60",
        )}
      >
        <PropertyEditorPopover
          open={open}
          onOpenChange={onOpenChange}
          trigger={
            <ColorEffectButton
              label={uiMessage("inspector.artboardGuides.guide", { kind: String(kindLabel) })}
              color={resolvedGuide.color}
              text={artboardGuideDescription(resolvedGuide)}
              onClick={(clickEvent) =>
                setShouldFocusOnOpen(clickEvent.detail === 0)
              }
            />
          }
          anchor={(): Element | null =>
            anchorRef.current?.closest("[data-property-row]") ?? null
          }
          focusOnOpen={shouldFocusOnOpen}
        >
          <ArtboardGuideEditor
            guide={guide}
            r={resolvedGuide}
            onClose={(): void => onOpenChange(false)}
            {...props}
          />
        </PropertyEditorPopover>
      </span>
      <Button
        variant={"ghost"}
        size={"sm"}
        iconOnly={true}
        icon={isHidden ? "EyeSlash" : "Eye"}
        aria-label={uiMessage("inspector.artboardGuides.hideGuide", { kind: String(kindLabel.toLowerCase()) })}
        aria-pressed={isHidden}
        tooltip={isHidden ? (uiMessage("inspector.artboardGuides.showOnTheCanvas")) : (uiMessage("inspector.artboardGuides.hideOnTheCanvas"))}
        className={joinClassNames(
          "shrink-0",
          isHidden && "text-muted",
        )}
        data-testid={"dc-guide-eye-" + String(index)}
        onClick={(): void => {
          let { hidden: hiddenFlag, ...guideWithoutHidden } = guide;
          props.onChange(
            isHidden
              ? guideWithoutHidden
              : {
                  ...guideWithoutHidden,
                  hidden: true,
                },
          );
        }}
      />
      <RemovePropertyButton
        label={uiMessage("inspector.artboardGuides.guide", { kind: String(kindLabel) })}
        onClick={onRemove}
      />
    </PropertyRow>
  );
}
function ArtboardGuideEditor({
  guide: guide,
  r: r8,
  onChange: onChange,
  onLive: onLive,
  onLiveEnd: onLiveEnd,
  onClose: onClose,
}: ArtboardGuideEditorProps): ReactTypes.JSX.Element {
  useUiLocale();
  let numberRowHandlers = (guideKey: string, toGuideValue: (nextValue?: number) => number | "auto"): ArtboardGuideNumberRowHandlers => ({
      onValue: (nextValue?: number): void =>
        onChange({
          ...guide,
          [guideKey]: toGuideValue(nextValue),
        }),
      onScrub: (nextValue?: number): void =>
        onLive({
          ...guide,
          [guideKey]: toGuideValue(nextValue),
        }),
      onScrubEnd: onLiveEnd,
    }),
    colorRow: ReactTypes.JSX.Element = (
      <PropertyHexRow
        label={uiMessage("inspector.artboardGuides.color")}
        value={r8.color}
        onChange={(nextColor) => {
          let { color: previousColor, ...guideWithoutColor } = guide;
          onChange(
            nextColor === undefined
              ? guideWithoutColor
              : {
                  ...guideWithoutColor,
                  color: nextColor,
                },
          );
        }}
        onLive={(liveColor) =>
          onLive({
            ...guide,
            color: liveColor,
          })
        }
        onLiveEnd={onLiveEnd}
      />
    );
  if (r8.kind === "grid")
    return (
      <PropertyPopupBody title={uiMessage("inspector.artboardGuides.grid")} onClose={onClose}>
        <PropertyNumberRow
          label={uiMessage("inspector.artboardGuides.size")}
          value={r8.size}
          {...PlatformFileContentGridSizeCountSizeConfig.gridSize}
          step={1}
          smallStep={1}
          unit={"px"}
          {...numberRowHandlers(
            "size",
            (nextValue: number | undefined): number | "auto" => nextValue ?? r8.size,
          )}
        />
        {colorRow}
      </PropertyPopupBody>
    );
  let isStretch: boolean = r8.align === "stretch";
  return (
    <PropertyPopupBody
      title={InspectorArtboardGuidesColumnsRowsGridConfig[r8.kind]}
      onClose={onClose}
    >
      {/* 解析后的 count 为数字，auto 由单独标记表达。 */}
      <PropertyNumberRow
        label={uiMessage("inspector.artboardGuides.count")}
        /* 解析后的 count 为数字，auto 由单独标记表达。 */
        value={r8.auto ? undefined : r8.count as number | undefined}
        placeholder={isStretch ? (undefined) : (uiMessage("inspector.artboardGuides.auto"))}
        /* 同一份解析结果，count 必为数字。 */
        emptyStepFrom={r8.count as number | undefined}
        clearable={!isStretch}
        {...PlatformFileContentGridSizeCountSizeConfig.count}
        step={1}
        smallStep={1}
        {...numberRowHandlers("count", (nextValue: number | undefined): number | "auto" => nextValue ?? "auto")}
      />
      {/* r8.kind 已排除 grid，这里构造的是轨道参考线。 */}
      <PropertySelectRow
        label={uiMessage("inspector.artboardGuides.type")}
        value={r8.align}
        options={InspectorArtboardGuidesStretchStartCenterValues.map(
          (alignKey: GuideAlignment): { value: string; label: string } => ({
            value: alignKey,
            label: InspectorArtboardGuidesColumnsRowsConfig[r8.kind][alignKey],
          }),
        )}
        onChange={(nextAlign: string): void =>
          onChange({
            ...guide,
            // 下拉项只来自 stretch/start/center/end 四个对齐值。
            align: nextAlign as GuideAlignment,
            ...(nextAlign === "stretch" && r8.auto
              ? {
                  count: Math.min(
                    // 轨道参考线解析后 count 一定已补齐为数字。
                    r8.count as number,
                    PlatformFileContentGridSizeCountSizeConfig.count
                      .max,
                  ),
                }
              : {}),
            // 构造的是轨道参考线，与 r8.kind 一致。
          } as ArtboardGuideRecord)
        }
      />
      {isStretch ? (<PropertyNumberRow
          label={uiMessage("inspector.artboardGuides.margin")}
          value={r8.margin}
          {...PlatformFileContentGridSizeCountSizeConfig.margin}
          step={1}
          smallStep={1}
          unit={"px"}
          {...numberRowHandlers("margin", (nextValue: number | undefined): number | "auto" => nextValue ?? 0)}
        />) : (<jsxInspectorArtboardGuides.Fragment>
          <PropertyNumberRow
            label={r8.kind === "columns" ? (uiMessage("inspector.artboardGuides.width")) : (uiMessage("inspector.artboardGuides.height"))}
            value={r8.size}
            {...PlatformFileContentGridSizeCountSizeConfig.size}
            step={1}
            smallStep={1}
            unit={"px"}
            {...numberRowHandlers(
              "size",
              (nextValue: number | undefined): number | "auto" => nextValue ?? r8.size,
            )}
          />
          {r8.align !== "center" && (<PropertyNumberRow
              label={uiMessage("inspector.artboardGuides.offset")}
              value={r8.offset}
              {...PlatformFileContentGridSizeCountSizeConfig.offset}
              step={1}
              smallStep={1}
              unit={"px"}
              {...numberRowHandlers(
                "offset",
                (nextValue: number | undefined): number | "auto" => nextValue ?? 0,
              )}
            />)}
        </jsxInspectorArtboardGuides.Fragment>)}
      <PropertyNumberRow
        label={uiMessage("inspector.artboardGuides.gutter")}
        value={r8.gutter}
        {...PlatformFileContentGridSizeCountSizeConfig.gutter}
        step={1}
        smallStep={1}
        unit={"px"}
        {...numberRowHandlers("gutter", (nextValue: number | undefined): number | "auto" => nextValue ?? 0)}
      />
      {colorRow}
    </PropertyPopupBody>
  );
}
export {
  artboardGuideDescription,
  ArtboardGuideEditor,
  ArtboardGuideRow,
  ArtboardGuidesPanel,
  defaultArtboardGuide,
  InspectorArtboardGuidesColumnsRowsConfig,
  InspectorArtboardGuidesColumnsRowsGridConfig,
  InspectorArtboardGuidesStretchStartCenterValues,
  jsxInspectorArtboardGuides,
};
export function installEditorInspectorArtboardGuides(): () => void {
  return () => {
    jsxInspectorArtboardGuides = toModuleNamespace(
      load_react_jsx_runtime(),
      1,
    );
    InspectorArtboardGuidesColumnsRowsGridConfig = {
      get columns() { return uiMessage("inspector.artboardGuides.columns"); },
      get rows() { return uiMessage("inspector.artboardGuides.rows"); },
      grid: "Grid",
    };
    InspectorArtboardGuidesColumnsRowsConfig = {
      columns: {
        stretch: "Stretch",
        start: "Left",
        center: "Center",
        end: "Right",
      },
      rows: {
        stretch: "Stretch",
        start: "Top",
        center: "Center",
        end: "Bottom",
      },
    };
    InspectorArtboardGuidesStretchStartCenterValues = [
      "stretch",
      "start",
      "center",
      "end",
    ];
    ArtboardGuidesPanel = (0, reactChromeInspectorSheet.memo)(
      function ({ settings: settings }: ArtboardGuidesPanelProps): ReactTypes.JSX.Element {
        // 画板设置由 useCanvasArtboardSettings 生成，参考线字段齐全，这里按面板视图收窄。
        let {
            guides: guides,
            onSetGuides: setGuides,
            onLiveGuides: setLiveGuides,
            onLiveEnd: endLiveGuides,
            w: frameWidth,
            h: frameHeight,
            // 画板设置由 useCanvasArtboardSettings 生成，字段齐全。
          }: ArtboardGuidesSettings = settings as ArtboardGuidesSettings,
          // state 初值为 null，随后由面板写入数字索引；保持原实现的初始值。
          [openIndex, setOpenIndex]: [number | null, ReactTypes.Dispatch<ReactTypes.SetStateAction<number | null>>] = (0,
          reactChromeInspectorSheet.useState)(null as number | null),
          limitReachedProps: { disabled?: boolean; description?: string } =
            guides.length >= 6
              ? {
                  disabled: true,
                  description: uiMessage("inspector.artboardGuides.atMostPerArtboard", { limit: String(6) }),
                }
              : {},
          addGuideItems: PropertyActionItem[] = ["columns", "rows", "grid"].map(
            (kind: string): PropertyActionItem => ({
              label: InspectorArtboardGuidesColumnsRowsGridConfig[kind],
              onSelect: (): void => {
                setOpenIndex(guides.length);
                setGuides([...guides, defaultArtboardGuide(kind, frameWidth)]);
              },
              ...limitReachedProps,
            }),
          ),
          replaceGuideAt = (index: number, nextGuide: ArtboardGuideRecord): ArtboardGuideRecord[] =>
            guides.map(
              (guide: ArtboardGuideRecord, guideIndex: number): ArtboardGuideRecord =>
                guideIndex === index ? nextGuide : guide,
            );
        return (
          <PropertySection
            title={uiMessage("inspector.artboardGuides.layoutGuide")}
            actions={
              <PropertyActions
                aria-label={uiMessage("inspector.artboardGuides.addLayoutGuide")}
                items={addGuideItems}
              />
            }
          >
            {guides.map(
              (guideItem: ArtboardGuideRecord, index: number): ReactTypes.JSX.Element => (
                <ArtboardGuideRow
                  key={index}
                  index={index}
                  guide={guideItem}
                  frame={{
                    w: frameWidth,
                    h: frameHeight,
                  }}
                  open={openIndex === index}
                  onOpenChange={(isOpen: boolean): void =>
                    setOpenIndex(
                      (currentIndex: number | null): number | null =>
                        isOpen ? index : currentIndex === index ? null : currentIndex,
                    )
                  }
                  onChange={(nextGuide: ArtboardGuideRecord): void =>
                    setGuides(replaceGuideAt(index, nextGuide))
                  }
                  onLive={(nextGuide: ArtboardGuideRecord): void =>
                    setLiveGuides(replaceGuideAt(index, nextGuide))
                  }
                  onLiveEnd={endLiveGuides}
                  onRemove={(): void => {
                    setOpenIndex(
                      (currentIndex: number | null): number | null =>
                        currentIndex === null || currentIndex === index
                          ? null
                          : currentIndex > index
                            ? currentIndex - 1
                            : currentIndex,
                    );
                    setGuides(
                      guides.filter(
                        (guide: ArtboardGuideRecord, guideIndex: number): boolean =>
                          guideIndex !== index,
                      ),
                    );
                  }}
                />
              ),
            )}
          </PropertySection>
        );
      },
    );
  };
}
