import { useUiLocale } from '../../ui-locale.ts';
import { uiMessage } from '@minedesign/contracts/ui-messages';
/** Restored application module; prepare first, initialize in original order. */
import type * as ReactTypes from "react";
import { canvasShapeReact as React } from "../../canvas/shape";
import { SegmentedControl } from "@minedesign/cds/components/selection-points";
import { ArtboardRadiusRow } from "./artboard-radius";
import { InspectorContext, useInspectorContext } from "./context-part-2";
import type { InspectorScrubContextValue } from "./context-part-2";
import { emptyArtboardColors, contentSizedReason, InspectorEditorPropLabelSpecConfig, emptyDefinedVars, inspectorSingleSelectionMessage } from "./editor";
import { ViewOnlyYouCanInspectThisMessage } from "../outline/annotations";
import { PropertyInspectorField } from "../properties/inspector-field";
import { NumericInput } from "../properties/numeric-input";
import { PropertyRow } from "../properties/row";
import { PropertySection } from "../properties/section";
import { paperSizes } from "../capture/paper-and-scale";
import type { PaperSizeName } from "../../contracts/export";
import type { ArtboardRadius } from "../../contracts/canvas";

/** 画板填充：当前值与 CSS 变量。 */
interface ArtboardFillView {
  background: string;
  backgroundColor: string;
  vars: Record<string, string>;
}
/** 画板设置面板读取的字段与写回入口。 */
interface ArtboardInspectorSettings {
  readonly [key: string]: unknown;
  frameless?: boolean;
  w: number;
  h: number;
  print?: string;
  fillPaginates?: boolean;
  paper?: PaperSizeName;
  paperSet?: string;
  label?: string;
  file: string;
  radius?: ArtboardRadius;
  fill?: ArtboardFillView | null;
  onSetPrint(mode: string): void;
  onSetPaper(paper: string): void;
  onSetSize(size: Record<string, number | undefined>, recordHistory?: boolean): void;
  onSetFill(edits: Array<{ prop: string; value: unknown }>): void;
  onSetRadius(radius: ArtboardRadius | undefined, preview?: boolean): void;
  onFitHeight?: () => void;
}
/** 画板设置面板的入参；settings 由画布侧合成，键集合超出面板所需。 */
interface ArtboardInspectorProps {
  settings: { readonly frameless?: boolean; readonly [key: string]: unknown };
  readOnly?: boolean;
  pngFollowsPrint?: boolean;
}

function ArtboardInspector({
  settings: settings,
  readOnly = false,
  pngFollowsPrint = true,
}: ArtboardInspectorProps): ReactTypes.JSX.Element {
  useUiLocale();
  // 画板设置由 useCanvasArtboardSettings 生成，字段齐全，这里按面板读取的视图收窄。
  let effectiveSettings: ArtboardInspectorSettings = readOnly
      ? {
          // 画板设置由 useCanvasArtboardSettings 生成，字段齐全。
          ...(settings as ArtboardInspectorSettings),
          onSetPrint: (): void => {},
          onSetPaper: (): void => {},
          onSetSize: (): void => {},
          onSetFill: (): void => {},
          onSetRadius: (): void => {},
          onFitHeight: undefined,
        }
      // 非只读分支直接使用完整画板设置。
      : settings as ArtboardInspectorSettings,
    isFlow: boolean = effectiveSettings.print === "flow",
    isPaginated: boolean = isFlow || effectiveSettings.fillPaginates === true,
    fill = effectiveSettings.fill,
    readOnlyReason: string | undefined = readOnly
      ? ViewOnlyYouCanInspectThisMessage()
      : undefined,
    inspectorContext = useInspectorContext(),
    artboardContext: InspectorScrubContextValue = (0, React.useMemo)(
      (): InspectorScrubContextValue => ({
        ...inspectorContext,
        iframeDefinedVars: emptyDefinedVars,
        artboardColors: emptyArtboardColors,
        editsAreUndoSteps: false,
      }),
      [inspectorContext],
    ),
    resolveFillVar = (varName?: string): string | null =>
      (varName && fill?.vars[varName]) || varName || null;
  return effectiveSettings.frameless ? (
    <div
      data-testid={"dc-artboard-settings"}
      className={"[--pp-label-w:84px]"}
    >
      <PropertySection title={effectiveSettings.label ?? (uiMessage("inspector.artboard.artboard"))}>
        {["w", "h"].map(
          (dimension: string): ReactTypes.JSX.Element => (
            <PropertyRow
              key={dimension}
              label={dimension === "w" ? (uiMessage("inspector.artboard.width")) : (uiMessage("inspector.artboard.height"))}
              data-testid={"dc-artboard-" + dimension}
              title={contentSizedReason()}
              disabled={true}
            >
              {/* 维度键只来自上面的 w/h 数组。 */}
              <NumericInput
                aria-label={dimension === "w" ? (uiMessage("inspector.artboard.width")) : (uiMessage("inspector.artboard.height"))}
                /* 维度键只来自上面的 w/h 数组。 */
                value={Math.round(effectiveSettings[dimension as "w" | "h"])}
                unit={"px"}
                refuseLetters={true}
                disabled={true}
                smallStep={1}
                onValue={(): void => {}}
              />
            </PropertyRow>
          ),
        )}
      </PropertySection>
    </div>
  ) : (
    <div
      data-testid={"dc-artboard-settings"}
      className={"[--pp-label-w:84px]"}
    >
      <PropertySection title={uiMessage("inspector.artboard.artboard")}>
        {["w", "h"].map(
          (dimension: string): ReactTypes.JSX.Element => (
            <PropertyRow
              key={dimension}
              label={dimension === "w" ? (uiMessage("inspector.artboard.width")) : (uiMessage("inspector.artboard.height"))}
              data-testid={"dc-artboard-" + dimension}
              title={readOnlyReason}
              {...(dimension === "h" && effectiveSettings.onFitHeight
                ? {
                    actions: [
                      {
                        get label() { return uiMessage("inspector.artboard.fitToContent"); },
                        onSelect: effectiveSettings.onFitHeight,
                      },
                    ],
                    actionsLabel: "Height actions",
                  }
                : {})}
            >
              {/* 维度键只来自上面的 w/h 数组。 */}
              <NumericInput
                aria-label={
                  dimension === "w" ? (uiMessage("inspector.artboard.artboardWidth")) : (uiMessage("inspector.artboard.artboardHeight"))
                }
                /* 维度键只来自上面的 w/h 数组。 */
                value={Math.round(effectiveSettings[dimension as "w" | "h"])}
                unit={"px"}
                refuseLetters={true}
                disabled={readOnly}
                min={120}
                max={8e3}
                smallStep={1}
                onValue={(nextSize?: number) =>
                  nextSize !== undefined &&
                  effectiveSettings.onSetSize(
                    {
                      [dimension]: nextSize,
                    },
                    true,
                  )
                }
                onScrub={(nextSize?: number) =>
                  effectiveSettings.onSetSize(
                    {
                      [dimension]: nextSize,
                    },
                    false,
                  )
                }
                onScrubEnd={(): void => effectiveSettings.onSetSize({}, true)}
              />
            </PropertyRow>
          ),
        )}
        <PropertyRow
          label={uiMessage("inspector.artboard.printMode")}
          data-testid={"dc-artboard-print"}
          title={readOnlyReason}
        >
          <SegmentedControl
            aria-label={uiMessage("inspector.artboard.printMode")}
            fullWidth={true}
            value={effectiveSettings.print}
            segments={[
              {
                value: "flow",
                get label() { return uiMessage("inspector.artboard.flow"); },
                get tooltip() { return "Content flows onto Letter/A4 pages (up to 100)" + (pngFollowsPrint
                    ? ", and a PNG keeps its full length"
                    : "") + "\u2014for document-like artboards (memos, reports)"; },
                disabled: readOnly,
                disabledReason: readOnlyReason,
              },
              {
                value: "fixed",
                get label() { return uiMessage("inspector.artboard.fixed"); },
                get tooltip() { return effectiveSettings.fillPaginates ? (inspectorSingleSelectionMessage()) : ("Exactly one page at the frame\u2019s size" + (pngFollowsPrint
                      ? ", and a PNG stops at the frame"
                      : "") + "\u2014for single-page layouts (posters, brochure pages)"); },
                disabled: readOnly,
                disabledReason: readOnlyReason,
              },
            ]}
            onChange={(printMode: string): void => {
              effectiveSettings.print !== printMode && effectiveSettings.onSetPrint(printMode);
            }}
          />
        </PropertyRow>
        <PropertyRow
          label={uiMessage("inspector.artboard.paper")}
          data-testid={"dc-artboard-paper"}
          title={
            readOnlyReason ?? (isPaginated ? (effectiveSettings.paperSet === undefined ? (uiMessage("inspector.artboard.notSetCurrentlyFromThe", { paper: String(paperSizes[effectiveSettings.paper as PaperSizeName].label) })) : (undefined)) : (uiMessage("inspector.artboard.appliesToFlowFixedExports")))
          }
        >
          <SegmentedControl
            aria-label={uiMessage("inspector.artboard.paper")}
            fullWidth={true}
            value={isPaginated ? (effectiveSettings.paperSet ?? "") : ""}
            segments={(["letter", "a4"] as const).map(
              (paperKey: PaperSizeName): { value: PaperSizeName; label: string; readonly tooltip: string | undefined; disabled: boolean; disabledReason: string | undefined } => ({
                value: paperKey,
                label: paperSizes[paperKey].label,
                get tooltip() { return isPaginated ? (uiMessage("inspector.artboard.pages", { prefix: String(isFlow
                      ? "Export PDF paginates onto "
                      : "When Export PDF paginates, it uses "), paper: String(paperSizes[paperKey].label), defaultSuffix: String(effectiveSettings.paperSet === undefined && effectiveSettings.paper === paperKey
                      ? " (the current default)"
                      : "") })) : (undefined); },
                disabled: !isPaginated || readOnly,
                disabledReason: readOnlyReason,
              }),
            )}
            onChange={(paperKey: string): void => {
              paperKey && effectiveSettings.onSetPaper(paperKey);
            }}
          />
        </PropertyRow>
      </PropertySection>
      <PropertySection title={uiMessage("inspector.artboard.appearance")} iconColumn={true}>
        <InspectorContext.Provider value={artboardContext}>
          <PropertyInspectorField
            state={{
              ...InspectorEditorPropLabelSpecConfig,
              value: resolveFillVar(fill?.background),
              companionValue: resolveFillVar(fill?.backgroundColor),
              varSource: fill?.vars[fill.background]
                ? fill.background
                : undefined,
              companionVarSource: fill?.vars[fill.backgroundColor]
                ? fill.backgroundColor
                : undefined,
              fallback: "#ffffff",
              disabled: fill == null || readOnly,
              whyDisabled: readOnlyReason,
            }}
            onCommit={(prop: string, propValue: unknown): void =>
              effectiveSettings.onSetFill([
                {
                  prop: prop,
                  value: propValue,
                },
              ])
            }
            onCommitMany={effectiveSettings.onSetFill}
          />
        </InspectorContext.Provider>
        {(() => {
          const RadiusRowComponent = ArtboardRadiusRow;
          const radiusRowProps = {
            radius: effectiveSettings.radius,
            readOnly: readOnly,
            onSetRadius: effectiveSettings.onSetRadius,
          } as const;
          const radiusRowKey = effectiveSettings.file;
          return <RadiusRowComponent key={radiusRowKey} {...radiusRowProps} />;
        })()}
      </PropertySection>
    </div>
  );
}
export {
  ArtboardInspector,
};
