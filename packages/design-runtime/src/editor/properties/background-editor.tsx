import { useUiLocale } from '../../ui-locale.ts';
import { uiMessage } from '@minedesign/contracts/ui-messages';
import type * as React from "react";
import { cn } from "@minedesign/cds/theme/class-names";
import { resolveColorTokenValue } from "../accessibility/announcements";
import { ColorValue } from "../color/contrast-copy";
import { parseHsvaColor } from "../color/picker-primitives";
import { ColorHexInput, ColorPickerConstant } from "../color/picker";
import { contrastingGradientSeed, CssGradientsItems, parseCssGradient, parseCssGradientStop, serializeCssGradient, serializeCssGradientStop } from "../css/gradients";
import { classifyStyleValue, describeColorValue, splitColorAlpha } from "../css/values";
import { useInspectorContext } from "../inspector/context-part-2";
import { InspectorPropertySchemaItems } from "../inspector/property-schema";
import { AssetColorWell, escapeCssUrl, ImageAssetPicker, PropertiesAssetPickerPattern, PropertyAssetPopup } from "./asset-picker";
import { GradientEditor, normalizedGradientStops } from "./gradient-editor";
import { useLiveStyleScrub, useStyleCommitScrub } from "./live-scrub";
import { NumericInput } from "./numeric-input";
import { PropertyColorWell, PropertyPickerButton } from "./primitives";
import { PropertyRow } from "./row";
import { PropertySelect } from "./select";
import { artboardColorSwatchGroup, matchArtboardColorToken, TokenColorPicker, type ColorToken } from "./token-color-picker";
import { sanitizeCssBackground } from "../../platform/css-sanitization";
import * as reactForUseBackgroundEditor from "react";
import * as jsxForUseBackgroundEditor from "react/jsx-runtime";

const PropertiesBackgroundEditorItems: readonly ColorToken[] = [];

/** 背景 / 文字填充写回的一条样式属性。 */
export interface BackgroundEdit {
  prop: string;
  value: string | null | undefined;
}

interface GradientStop {
  color?: string;
  swatch?: string;
  pos?: number;
  raw?: string;
  opaque?: boolean;
  locked?: boolean;
  hint?: boolean;
  [key: string]: unknown;
}

interface GradientValue {
  angle: number;
  radial?: boolean;
  shape?: string;
  stops: string[];
  [key: string]: unknown;
}

interface TextFillValue {
  clipped?: boolean;
  layer?: string | null;
  computedLayer?: string | null;
  size?: string | null;
  inlineClip?: boolean;
  transparentInk?: unknown;
  [key: string]: unknown;
}

interface BackgroundWriter {
  commit(edits: BackgroundEdit[]): void;
  live?(edits: BackgroundEdit[]): void;
  settle?(): void;
}

type PropertySelectTriggerProps = React.ComponentProps<typeof PropertyPickerButton>;

function PropertySelectTrigger({
  className: className,
  ...props
}: PropertySelectTriggerProps) {
  useUiLocale();
  return (
    <PropertyPickerButton
      className={cn("w-full", className)}
      {...props}
    />
  );
}
function CssColorWell({ css: css }: { css?: string }) {
  useUiLocale();
  return (
    <PropertyColorWell
      background={css ? sanitizeCssBackground(css) : undefined}
    />
  );
}
interface AuthoredColorPickerProps {
  value?: string;
  authoredValue?: string;
  seed?: string;
  onChange(color?: string): void;
  disabled?: boolean;
  plain?: boolean;
  [key: string]: unknown;
}

function AuthoredColorPicker({
  value: value,
  authoredValue: authoredValue,
  seed: seed,
  onChange: onChange,
  disabled: disabled,
  plain = false,
  ...props
}: AuthoredColorPickerProps) {
  useUiLocale();
  let {
      dsColorTokens: dsColorTokens,
      artboardColors: artboardColors,
      iframeDefinedVars: iframeDefinedVars,
    } = useInspectorContext() as {
      dsColorTokens: ColorToken[];
      artboardColors: readonly string[];
      iframeDefinedVars: ReadonlySet<string>;
    },
    [swatchGroup] = (0, reactForUseBackgroundEditor.useState)(
      () =>
        plain ? undefined : artboardColorSwatchGroup(artboardColors),
    );
  return disabled ? null : (
    <TokenColorPicker
      {...props}
      value={value || seed || "#ffffff"}
      authoredValue={authoredValue}
      unset={!value}
      onChange={onChange}
      tokens={(plain ? PropertiesBackgroundEditorItems : dsColorTokens) as readonly ColorToken[]}
      context={swatchGroup}
      iframeDefinedVars={plain ? undefined : iframeDefinedVars}
      title={ColorValue}
    />
  );
}
interface CssNumericPopupInputProps {
  name: string;
  prefix?: React.ReactNode;
  unit?: string;
  ownUnit?: string;
  value: number;
  shown?: number | null;
  min?: number;
  max?: number;
  steppers?: boolean;
  disabled?: boolean;
  onChange(value: number): void;
}

function CssNumericPopupInput({
  name: name,
  prefix: prefix,
  unit = "px",
  ownUnit = "px",
  value: value,
  shown: shown,
  min: min,
  max: max,
  steppers = true,
  disabled: disabled,
  onChange: onChange,
}: CssNumericPopupInputProps) {
  useUiLocale();
  let [draftValue, setDraftValue] = (0,
    reactForUseBackgroundEditor.useState)(null) as [
      number | null,
      React.Dispatch<React.SetStateAction<number | null>>,
    ],
    scrub = useStyleCommitScrub(
      (nextValue: number): void => {
        setDraftValue(nextValue);
        onChange(nextValue);
      },
    ),
    currentValue: number = Number.isFinite(value) ? value : 0;
  return (
    <NumericInput
      value={draftValue ?? shown ?? currentValue}
      prefix={prefix}
      unit={unit}
      refuseLetters={true}
      ownUnit={ownUnit}
      min={min}
      max={max}
      steppers={steppers}
      disabled={disabled}
      aria-label={name}
      onValue={(nextValue?: number): void => {
        nextValue === undefined || nextValue === currentValue || onChange(nextValue);
      }}
      onScrub={scrub.onScrub}
      onScrubEnd={() => {
        scrub.onScrubEnd();
        setDraftValue(null);
      }}
    />
  );
}
interface CssNumericPopupRowProps {
  label: string;
  value: number;
  unit?: string;
  ownUnit?: string;
  min?: number;
  max?: number;
  steppers?: boolean;
  disabled?: boolean;
  onChange(value: number): void;
}

function CssNumericPopupRow({
  label: label,
  value: value,
  unit: unit,
  ownUnit: ownUnit,
  min: min,
  max: max,
  steppers: steppers,
  disabled: disabled,
  onChange: onChange,
}: CssNumericPopupRowProps) {
  useUiLocale();
  let { start: startScrub, live: liveValue } = useLiveStyleScrub({
    value: Number.isFinite(value) ? value : 0,
    min: min,
    max: max,
    disabled: disabled,
    onScrub: (rawValue: number): void => onChange(Math.round(rawValue)),
  });
  return (
    <PropertyRow
      label={label}
      labelProps={
        disabled
          ? undefined
          : {
              onPointerDown: startScrub,
              className: "cursor-ew-resize touch-none",
            }
      }
    >
      <CssNumericPopupInput
        name={label}
        unit={unit}
        ownUnit={ownUnit}
        value={value}
        shown={liveValue != null ? Math.round(liveValue) : null}
        min={min}
        max={max}
        steppers={steppers}
        disabled={disabled}
        onChange={onChange}
      />
    </PropertyRow>
  );
}
export interface BackgroundEditorOptions {
  value?: string | null;
  companionValue?: string | null;
  companionAuthored?: string;
  valueAuthored?: string;
  varPartial?: boolean | string;
  companionVarPartial?: boolean | string;
  fallback?: string | null;
  disabled?: boolean;
  mixed?: boolean;
  inherited?: boolean;
  noImageReason?: string;
  textFill?: TextFillValue;
  varSource?: string;
  writer: BackgroundWriter;
  open: boolean;
  tokens: readonly unknown[];
  definedVars?: ReadonlySet<string>;
}

export interface BackgroundEditorState {
  mode: string;
  tab: string;
  kind: {
    value: string;
    options: Array<{ value: string; label?: string; disabledReason?: string }>;
    onChange(nextMode: string): void;
    disabled?: boolean;
  };
  face: React.ReactNode;
  solid: string;
  solidCss: string | undefined;
  solidAuthored: string | undefined;
  fallbackColor: string | undefined;
  setSolid(color?: string, shouldClearPendingMode?: boolean): void;
  solidEdits(color?: string): BackgroundEdit[];
  imageUrl: string | null;
  previewCss: string | undefined;
  summary: string;
  summaryMain: string;
  summaryAlpha: number | undefined;
  endSession(): void;
}

function useBackgroundEditor({
  value: value,
  companionValue: companionValue,
  companionAuthored: companionAuthored,
  valueAuthored: valueAuthored,
  varPartial: varPartial,
  companionVarPartial: companionVarPartial,
  fallback: fallback,
  disabled: disabled,
  mixed: mixed,
  inherited: inherited,
  noImageReason: noImageReason,
  textFill: textFill,
  varSource: varSource,
  writer: writer,
  open: open,
  tokens: tokens,
  definedVars: definedVars,
}: BackgroundEditorOptions): BackgroundEditorState {
  let commit = writer.commit,
    [selectedStopIndex, setSelectedStopIndex] = (0,
    reactForUseBackgroundEditor.useState)(0),
    [pendingMode, setPendingMode] = (0,
    reactForUseBackgroundEditor.useState)(null) as [
      string | null,
      React.Dispatch<React.SetStateAction<string | null>>,
    ],
    isTextFill: boolean = textFill !== undefined,
    layerCss: string = isTextFill
      ? textFill!.clipped
        ? (textFill!.layer ?? textFill!.computedLayer ?? "")
        : ""
      : (value ?? ""),
    solidColorValue: string = isTextFill ? (value ?? "") : (companionValue ?? ""),
    gradient = parseCssGradient(layerCss) as GradientValue | null,
    imageUrl: string | null =
      /url\("((?:[^"\\]|\\.)*)"\)/
        .exec(layerCss)?.[1]
        ?.replace(/\\(.)/g, "$1") ??
      /url\((['"]?)([^'")]+)\1\)/.exec(layerCss)?.[2] ??
      null,
    strippedLayerCss: string = layerCss;
  for (
    let index = 0;
    index < 8 && /\([^()]*\)/.test(strippedLayerCss);
    index++
  )
    strippedLayerCss = strippedLayerCss.replace(/[\w-]*\([^()]*\)/g, "");
  let layerSize: string | undefined =
      /\/\s*([^;,]+?)(?:\s+(?:no-repeat|repeat|repeat-[xy]|space|round)\b)?\s*(?:,|$)/i
        .exec(strippedLayerCss)?.[1]
        ?.trim(),
    imageSize: string =
      (isTextFill ? textFill!.size?.trim().toLowerCase() : undefined) ??
      layerSize?.toLowerCase() ??
      (isTextFill ? "cover" : "auto"),
    presetImageSize: string | null = /^(cover|contain|auto)$/i.test(imageSize)
      ? imageSize
      : null,
    detectedMode: string = imageUrl
      ? "image"
      : gradient
        ? "gradient"
        : layerCss || solidColorValue
          ? "color"
          : "none",
    [previousDetectedMode, setPreviousDetectedMode] = (0,
    reactForUseBackgroundEditor.useState)(detectedMode);
  previousDetectedMode !== detectedMode &&
    (setPreviousDetectedMode(detectedMode), pendingMode !== null && pendingMode !== "image" && setPendingMode(null));
  let mode: string = pendingMode ?? detectedMode,
    solid: string = isTextFill
      ? solidColorValue
      : solidColorValue || (gradient ? "" : layerCss) || "",
    lastGradientRef = (0, reactForUseBackgroundEditor.useRef)(null) as React.MutableRefObject<GradientValue | null>;
  open && gradient && (lastGradientRef.current = gradient);
  let radialMemoryRef = (0, reactForUseBackgroundEditor.useRef)({} as { angle?: number; shape?: string }),
    angleScrub = useStyleCommitScrub(
      (angle: number): void => {
        gradient &&
          commitGradient({
            ...gradient,
            angle: angle,
          });
      },
    ),
    fallbackColor: string | undefined =
      fallback &&
      fallback !== "rgba(0, 0, 0, 0)" &&
      fallback !== "transparent" &&
      classifyStyleValue(fallback).kind === "literal"
        ? fallback
        : undefined,
    kind: string = classifyStyleValue(solid).kind,
    solidCss: string | undefined =
      kind === "literal"
        ? solid
        : resolveColorTokenValue(solid, tokens),
    previewCss: string | undefined = mixed
      ? undefined
      : gradient
        ? serializeCssGradient(gradient)
        : imageUrl
          ? undefined
          : (solidCss ??
            (mode === "none" || (mode === "color" && kind !== "literal")
              ? fallbackColor
              : undefined)),
    summaryLabel: string = mixed
      ? "Mixed"
      : mode === "none"
        ? fallbackColor
          ? describeColorValue(fallbackColor)
          : "None"
        : mode === "gradient"
          ? gradient?.radial
            ? "Radial"
            : "Linear"
          : mode === "image"
            ? "Image"
            : describeColorValue(solid),
    solidAuthoredSource: string | undefined = isTextFill
      ? (varSource ?? valueAuthored)
      : solidColorValue
        ? companionAuthored
        : valueAuthored,
    tokenSourceValue: string | undefined = mixed
      ? undefined
      : mode === "color"
        ? (((isTextFill || !solidColorValue ? varPartial : companionVarPartial) === true
            ? undefined
            : solidAuthoredSource) ?? solid)
        : mode === "none"
          ? ((varPartial === true ? undefined : varSource) ?? fallbackColor)
          : undefined,
    matchedToken = (0, reactForUseBackgroundEditor.useMemo)(
      (): string | undefined =>
        matchArtboardColorToken(tokenSourceValue, tokens as readonly ColorToken[], definedVars),
      [tokenSourceValue, tokens, definedVars],
    ),
    { main: summaryMain, alphaPct: summaryAlpha } = splitColorAlpha(matchedToken ?? summaryLabel) as {
      main: string;
      alphaPct: number | undefined;
    },
    inkResetEdits: BackgroundEdit[] =
      isTextFill && textFill!.transparentInk !== undefined
        ? [
            {
              prop: "color",
              value: textFill!.transparentInk === "inline" ? null : "inherit",
            },
          ]
        : [],
    clearTextFillEdits: BackgroundEdit[] =
      !isTextFill || !textFill!.clipped
        ? []
        : [
            {
              prop: "background",
              value:
                textFill!.inlineClip && textFill!.layer !== null
                  ? null
                  : "none",
            },
            ...InspectorPropertySchemaItems.map(
              (propName: string): BackgroundEdit => ({
                prop: propName,
                value:
                  propName === "-webkit-text-fill-color" && !textFill!.inlineClip
                    ? "currentcolor"
                    : null,
              }),
            ),
            ...inkResetEdits,
          ],
    buildSolidEdits = (color?: string): BackgroundEdit[] =>
      isTextFill
        ? [
            ...clearTextFillEdits.filter(
              (edit) => edit.prop !== "color",
            ),
            {
              prop: "color",
              value: color || null,
            },
          ]
        : [
            {
              prop: "background-color",
              value: color || null,
            },
            {
              prop: "background",
              value: null,
            },
          ],
    commitSolid = (color?: string): void =>
      commit(buildSolidEdits(color)),
    buildGradientEdits = (nextGradient: GradientValue): BackgroundEdit[] =>
      isTextFill
        ? [
            {
              prop: "background-image",
              value: serializeCssGradient(nextGradient),
            },
            {
              prop: "background-size",
              value: null,
            },
            {
              prop: "background-position",
              value: null,
            },
            {
              prop: "background-repeat",
              value: null,
            },
            ...CssGradientsItems,
          ]
        : [
            {
              prop: "background",
              value: serializeCssGradient(nextGradient),
            },
            {
              prop: "background-color",
              value: null,
            },
          ],
    commitGradient = (nextGradient: GradientValue): void =>
      commit(buildGradientEdits(nextGradient)),
    toCssUrl = (url: string): string =>
      /^https?:/i.test(url)
        ? `url("${escapeCssUrl(url)}")`
        : `url("${url.replace(/["\\]/g, "\\$&")}")`,
    commitImage = (url?: string | null, size?: string): void =>
      commit(
        isTextFill
          ? url
            ? [
                {
                  prop: "background-image",
                  value: toCssUrl(url),
                },
                {
                  prop: "background-size",
                  value: size,
                },
                {
                  prop: "background-position",
                  value: "center",
                },
                {
                  prop: "background-repeat",
                  value: "no-repeat",
                },
                ...CssGradientsItems,
              ]
            : clearTextFillEdits
          : [
              {
                prop: "background",
                value: url
                  ? `${toCssUrl(url)} center / ${size} no-repeat`
                  : null,
              },
              {
                prop: "background-color",
                value: null,
              },
            ],
      ),
    switchMode = (nextMode: string): void => {
      if (nextMode === mode) return;
      setPendingMode(nextMode);
      let isUsableLiteralColor = (color?: string): boolean =>
        !!color &&
        classifyStyleValue(color).kind === "literal" &&
        !/url\(/i.test(color);
      if (nextMode === "color" && isTextFill) {
        textFill!.clipped && commit(clearTextFillEdits);
        return;
      }
      if (nextMode === "color") {
        if (solidColorValue || (layerCss && !gradient && !imageUrl)) {
          (gradient || imageUrl) &&
            commit([
              {
                prop: "background",
                value: null,
              },
            ]);
          return;
        }
        let firstStopColor: string | undefined = gradient?.stops[0]
            ?.replace(/(\s+-?[\d.]+[a-z%]*)+$/i, "")
            .trim(),
          seedColor: string | undefined =
            firstStopColor &&
            (!/\s/.test(firstStopColor) || /^[a-z-]+\([^)]*\)$/i.test(firstStopColor))
              ? firstStopColor
              : undefined;
        commitSolid(isUsableLiteralColor(seedColor) ? seedColor : "#cccccc");
      } else if (nextMode === "image") setSelectedStopIndex(0);
      else {
        let current = lastGradientRef.current,
          isVisibleColor = (color?: string): color is string =>
            isUsableLiteralColor(color) && parseHsvaColor(color).a > 0,
          gradientStartColor: string = isVisibleColor(solidCss)
            ? solidCss
            : isTextFill && isVisibleColor(fallbackColor)
              ? describeColorValue(fallbackColor).toLowerCase()
              : "#c1672a",
          gradientEndColor: string = isTextFill
            ? contrastingGradientSeed(gradientStartColor)
            : "#28211a",
          initialGradient: GradientValue = current ?? {
            angle: 180,
            stops: [gradientStartColor, gradientEndColor],
          };
        setSelectedStopIndex(0);
        if (
          (isTextFill || !solidColorValue) &&
          gradient &&
          serializeCssGradient(gradient) ===
            serializeCssGradient(initialGradient)
        )
          return;
        commitGradient(initialGradient);
      }
    },
    selectedStop: number = gradient ? Math.min(selectedStopIndex, gradient.stops.length - 1) : 0,
    activeTab: string = mode === "none" ? "color" : mode,
    endSession = (): void => {
      setPendingMode(null);
      lastGradientRef.current = null;
      radialMemoryRef.current = {};
    },
    face: React.ReactNode =
      activeTab === "image" ? (
        <jsxForUseBackgroundEditor.Fragment>
          <ImageAssetPicker
            value={imageUrl}
            disabled={disabled}
            previewSize={presetImageSize ?? "cover"}
            onChange={(nextImageUrl: string | null): void =>
              commitImage(nextImageUrl, imageUrl ? imageSize : "cover")
            }
          />
          <PropertyRow
            label={uiMessage("inspector.backgroundEditor.size")}
            title={imageUrl ? (undefined) : (uiMessage("inspector.backgroundEditor.pickAnImageFirst"))}
          >
            <PropertySelect
              aria-label={uiMessage("inspector.backgroundEditor.imageSize")}
              data-testid={"dc-fill-image-size"}
              items={[
                {
                  value: "cover",
                  get label() { return uiMessage("inspector.backgroundEditor.cover2"); },
                },
                {
                  value: "contain",
                  get label() { return uiMessage("inspector.backgroundEditor.contain"); },
                },
                {
                  value: "auto",
                  get label() { return uiMessage("inspector.backgroundEditor.original"); },
                },
              ]}
              value={imageUrl ? presetImageSize : null}
              placeholder={imageUrl ? (imageSize) : (uiMessage("inspector.backgroundEditor.cover"))}
              disabled={disabled || !imageUrl}
              onChange={(nextSize: string): void => {
                !imageUrl || nextSize === presetImageSize || commitImage(imageUrl, nextSize);
              }}
            />
          </PropertyRow>
        </jsxForUseBackgroundEditor.Fragment>
      ) : activeTab === "gradient" && gradient ? (
        ((): React.ReactNode => {
          let resolveStopColor = (color?: string): string | undefined =>
              color && /^var\(/i.test(color)
                ? resolveColorTokenValue(color, tokens)
                : color,
            stops: GradientStop[] = gradient.stops
              .map(parseCssGradientStop)
              .map((stop: GradientStop): GradientStop => {
                let resolvedSwatch = resolveStopColor(stop.swatch ?? stop.color),
                  displayStop: GradientStop =
                    resolvedSwatch !== undefined && resolvedSwatch !== stop.color
                      ? {
                          ...stop,
                          swatch: resolvedSwatch,
                        }
                      : stop;
                return stop.opaque
                  ? {
                      ...displayStop,
                      locked: true,
                      ...(PropertiesAssetPickerPattern.test(
                        stop.raw ?? "",
                      )
                        ? {
                            hint: true,
                          }
                        : {}),
                    }
                  : displayStop;
              }),
            buildGradientFromStops = (stopList: GradientStop[]): GradientValue => ({
              ...gradient,
              stops: stopList.map(serializeCssGradientStop),
            }),
            commitStops = (stopList: GradientStop[]): void =>
              commitGradient(buildGradientFromStops(stopList)),
            live = writer.live,
            replaceStopColor = (
              stopIndex: number,
              color?: string,
            ): GradientStop[] =>
              stops.map(
                (stop, index): GradientStop =>
                  index !== stopIndex
                    ? stop
                    : stop.opaque
                      ? {
                          color: color,
                          pos:
                            stop.pos ??
                            normalizedGradientStops(stops)[
                              stopIndex
                            ],
                        }
                      : {
                          ...stop,
                          color: color,
                          swatch: undefined,
                        },
              );
          return (
            <GradientEditor
              testid={"dc-fill-gradient"}
              radial={gradient.radial === true}
              onRadial={(isRadial: boolean): void => {
                let current = radialMemoryRef.current;
                if (isRadial) {
                  current.angle = gradient.angle;
                  commitGradient({
                    ...gradient,
                    radial: true,
                    ...(current.shape !== undefined
                      ? {
                          shape: current.shape,
                        }
                      : {}),
                  });
                } else {
                  gradient.shape !== undefined &&
                    (current.shape = gradient.shape);
                  let { shape: unusedShape, ...gradientWithoutShape } = gradient;
                  commitGradient({
                    ...gradientWithoutShape,
                    radial: false,
                    angle: current.angle ?? gradient.angle,
                  });
                }
              }}
              angle={gradient.angle}
              onAngle={(nextAngle: number): void =>
                commitGradient({
                  ...gradient,
                  angle: nextAngle ?? 180,
                })
              }
              onAngleScrub={
                live
                  ? (nextAngle: number): void =>
                      live(
                        buildGradientEdits({
                          ...gradient,
                          angle: nextAngle,
                        }),
                      )
                  : angleScrub.onScrub
              }
              onAngleScrubEnd={
                live ? (): void => writer.settle?.() : angleScrub.onScrubEnd
              }
              stops={stops}
              selected={selectedStop}
              onSelect={setSelectedStopIndex}
              onStops={(stopList: GradientStop[]): void => commitStops(stopList)}
              {...(live
                ? {
                    onStopsLive: (stopList: GradientStop[]): void =>
                      live(buildGradientEdits(buildGradientFromStops(stopList))),
                    onLiveEnd: (): void => writer.settle?.(),
                  }
                : {})}
              maxStops={8}
              disabled={disabled}
              renderStopPicker={(stopIndex: number): React.ReactNode => (
                <AuthoredColorPicker
                  value={
                    stops[stopIndex]?.swatch ?? stops[stopIndex]?.color ?? ""
                  }
                  disabled={disabled}
                  plain={true}
                  onChange={(color?: string): void =>
                    live
                      ? live(buildGradientEdits(buildGradientFromStops(replaceStopColor(stopIndex, color))))
                      : commitStops(replaceStopColor(stopIndex, color))
                  }
                  {...(live
                    ? {
                        onPickEnd: (color?: string): void => {
                          writer.settle?.();
                          commitStops(replaceStopColor(stopIndex, color));
                        },
                      }
                    : {})}
                />
              )}
            />
          );
        })()
      ) : null;
  return {
    mode: mode,
    tab: activeTab,
    kind: {
      value: activeTab,
      options: [
        {
          value: "color",
          get label() { return uiMessage("inspector.backgroundEditor.color"); },
        },
        {
          value: "gradient",
          get label() { return uiMessage("inspector.backgroundEditor.gradient"); },
        },
        {
          value: "image",
          get label() { return uiMessage("inspector.backgroundEditor.image"); },
          ...(noImageReason !== undefined
            ? {
                disabledReason: noImageReason,
              }
            : {}),
        },
      ],
      onChange: (nextMode: string): void => switchMode(nextMode),
      disabled: disabled,
    },
    face: face,
    solid: solid,
    solidCss: solidCss,
    solidAuthored:
      solidAuthoredSource ?? (mode === "none" || kind === "var" ? tokenSourceValue : undefined),
    fallbackColor: fallbackColor,
    setSolid: (color?: string, shouldClearPendingMode: boolean = false): void => {
      shouldClearPendingMode && setPendingMode(null);
      commitSolid(color);
    },
    solidEdits: buildSolidEdits,
    imageUrl: imageUrl,
    previewCss: previewCss,
    summary: matchedToken ?? summaryLabel,
    summaryMain: summaryMain,
    summaryAlpha: summaryAlpha,
    endSession: endSession,
  };
}
export interface PropertyBackgroundRowProps
  extends Omit<BackgroundEditorOptions, "writer" | "open" | "tokens" | "definedVars"> {
  label?: string;
  onCommitMany(edits: BackgroundEdit[]): void;
  testId?: string;
  contrast?: unknown;
}

function PropertyBackgroundRow({
  label: label,
  onCommitMany: onCommitMany,
  testId: testId,
  contrast: contrast,
  ...props
}: PropertyBackgroundRowProps) {
  useUiLocale();
  let [isOpen, setIsOpen] = (0,
    reactForUseBackgroundEditor.useState)(false),
    {
      dsColorTokens: dsColorTokens,
      iframeDefinedVars: iframeDefinedVars,
      editsAreUndoSteps: editsAreUndoSteps,
    } = useInspectorContext() as {
      dsColorTokens: ColorToken[];
      iframeDefinedVars: ReadonlySet<string>;
      editsAreUndoSteps?: boolean;
    },
    editor = useBackgroundEditor({
      ...props,
      writer: {
        commit: onCommitMany,
      },
      open: isOpen,
      tokens: dsColorTokens,
      definedVars: iframeDefinedVars,
    }),
    { disabled: disabled, mixed: mixed } = props,
    hasDsTokens: boolean = dsColorTokens.length > 0,
    [activeTab, setActiveTab] = (0,
    reactForUseBackgroundEditor.useState)("system"),
    isSystemTab: boolean = hasDsTokens && activeTab === "system";
  return (
    <PropertyAssetPopup
      open={isOpen}
      onOpenChange={(nextOpen: boolean): void => {
        setIsOpen(nextOpen);
        nextOpen
          ? setActiveTab(
              hasDsTokens && (editor.mode === "color" || editor.mode === "none")
                ? "system"
                : "custom",
            )
          : editor.endSession();
      }}
      title={label}
      header={
        hasDsTokens ? (
          <ColorHexInput
            value={activeTab}
            onChange={setActiveTab}
            className={""}
          />
        ) : undefined
      }
      planHeight={ColorPickerConstant}
      editsAreUndoSteps={editsAreUndoSteps}
      data-testid={"dc-fill-popover"}
      trigger={
        <PropertySelectTrigger
          aria-label={uiMessage("inspector.backgroundEditor.backgroundValue", { label: String(label), value: String(mixed ? (uiMessage("inspector.backgroundEditor.mixed")) : (editor.summary)) })}
          disabled={disabled}
          data-testid={testId}
          chip={
            editor.imageUrl && !mixed ? (
              <AssetColorWell src={editor.imageUrl} />
            ) : (
              <CssColorWell css={editor.previewCss} />
            )
          }
          muted={mixed}
          caption={editor.summaryAlpha}
        >
          {editor.summaryMain}
        </PropertySelectTrigger>
      }
    >
      <div
        className={cn(
          hasDsTokens ? "px-4" : "px-lg",
          "[--pp-edge:0px]",
        )}
      >
        <AuthoredColorPicker
          value={
            isSystemTab && editor.mode !== "color" ? "" : (editor.solidCss ?? "")
          }
          authoredValue={
            editor.mode === "gradient" || editor.mode === "image"
              ? undefined
              : editor.solidAuthored
          }
          seed={editor.fallbackColor}
          onChange={(color?: string): void =>
            editor.setSolid(color, isSystemTab)
          }
          disabled={disabled}
          tab={hasDsTokens ? activeTab : undefined}
          headless={true}
          kind={editor.kind}
          face={editor.face}
          contrast={
            editor.mode === "color" || editor.mode === "none"
              ? contrast
              : undefined
          }
        />
      </div>
    </PropertyAssetPopup>
  );
}
export {
  AuthoredColorPicker,
  CssColorWell,
  CssNumericPopupInput,
  CssNumericPopupRow,
  PropertiesBackgroundEditorItems,
  PropertyBackgroundRow,
  PropertySelectTrigger,
  useBackgroundEditor,
};
