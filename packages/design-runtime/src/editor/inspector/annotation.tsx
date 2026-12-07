import { useUiLocale } from '../../ui-locale.ts';
/** Restored application module; prepare first, initialize in original order. */
import type * as ReactTypes from "react";
import { initializeCdsIndex } from "@minedesign/cds/index";
import { load_react, load_react_jsx_runtime } from "../../dependencies";
import { useToast } from "../chrome/toast";
import { parseCssNumber } from "../css/values";
import { InspectorContext, useInspectorContext } from "./context-part-2";
import { inspectSingleElement } from "./selection";
import { MediaPlaybackControlsQuerySelector, reactMediaPlaybackControls, VideoSeekControl } from "../media/playback-controls";
import { ViewOnlyYouCanInspectThisMessage } from "../outline/annotations";
import { ACanvasPictureShowsAnUploadedMessage, InspectorAppearanceSection, PropertiesAppearanceSectionBoxShadowFilterBackdropFilterSet, PropertiesAppearanceSectionFontSizeFontWeightSet, PropertiesAppearanceSectionHandler, PropertiesAppearanceSectionImageRectOvalConfig, PropertiesAppearanceSectionImageVideoRectConfig, PropertiesAppearanceSectionFontStyleOptions as fontWeightFaces, PropertiesAppearanceSectionLabel, PropertiesAppearanceSectionFixedSizeMessage as fixedCanvasObjectSizeReason, PropertiesAppearanceSectionNoteHeightMessage as noteSizeReason, PropertiesAppearanceSectionTitleSizeMessage as titleSizeReason, PropertiesAppearanceSectionOvalRoundMessage as ovalRoundReason, PropertiesAppearanceSectionFillOnlyMessage as canvasObjectPaintReason, PropertiesAppearanceSectionReplaceVideoMessage as videoSourceReason, PropertiesAppearanceSectionNoteTitle1Config, PropertiesAppearanceSectionSubscribers, PropertiesAppearanceSectionFillProperties as canvasCssPropertySet, PropertiesAppearanceSectionImageProperties as imageMediaPropertySet, PropertiesAppearanceSectionWidthHeightPositionSet, useVisibleInspectorProperties } from "../properties/appearance-section";
import { CssEffectsSection } from "../properties/css-effects";
import { InspectorLayoutSection } from "../properties/layout-section";
import { PropertyActions } from "../properties/primitives";
import { PropertySection } from "../properties/section";
import { DesignNoteLinksSection } from "./design-note-links";
import { SessionArtboardStateEscape } from "../session/artboard-state";
import { toModuleNamespace } from "../../module-helpers";
import { initializePlatformCdsIsland } from "../../platform/cds-island";
import { parseAnnotationImageUrl as isBlobPath } from "../../platform/file-content";
import type { ElementInspectorResult, ElementInspectorRow, ElementInspectorSection } from "./element";
import type { InspectorScrubContextValue } from "./context-part-2";
import type { DesignNoteLinksSpec } from "./design-note-links";
import type { VisibleInspectorProperties, AppearanceEdit } from "../properties/appearance-section";
import type { InspectorLayoutSectionConfig } from "../properties/layout-section";
import type { InspectorAppearanceSectionConfig } from "../properties/appearance-section";
import type { CssEffectRow } from "../properties/css-effects";

/** 画布对象文字样式。 */
interface AnnotationTextStyle {
  size: number;
  bold?: boolean;
  italic?: boolean;
}
/** 待提交的文字样式变化。 */
interface AnnotationTextStyleChanges {
  size?: number;
  bold?: boolean;
  italic?: boolean;
}
/** 画布对象（说明）属性面板读取的设置；由 canvas/design-canvas/annotations.tsx 的 deriveAnnotationSettings 生成。 */
export interface AnnotationInspectorSettings {
  id: string;
  kind: string;
  x: number;
  y: number;
  w?: number;
  h?: number;
  css?: Record<string, string | undefined>;
  paint?: string;
  strokeWidth?: number;
  maxW?: number;
  maxH?: number;
  defaultMaxW?: number;
  defaultMaxH?: number;
  textStyle?: AnnotationTextStyle;
  heads?: { start?: string; end?: string } | null;
  src?: string;
  alt?: string;
  video?: string;
  spec?: DesignNoteLinksSpec;
  onSetHeads?(which: "start" | "end", value: "none" | "open" | "filled"): void;
  onSetBox(changes: Record<string, unknown>, shouldRecordHistory: boolean): void;
  onSetCss?(changes: unknown, skipHistory: boolean): void;
  onSetTextStyle?(changes: AnnotationTextStyleChanges, skipHistory: boolean): void;
  onReplaceImage?(picture: string | File): void;
}
/** parseCssNumber 的返回值。 */
interface ParsedCssNumberValue {
  value: number;
  unit: string;
}
var reactInspectorAnnotation: typeof import("react");
var reactForClassStyleTargets: typeof import("react");
var jsxInspectorAnnotation: typeof import("react/jsx-runtime");
const InspectorAnnotationLargerSmallerPattern = /\d(em|ex|ch|lh|cap|ic|%|cq(w|h|i|b|min|max))(?![\w-])|(^|\s)(larger|smaller|bolder|lighter)(\s|$)/i;
const InspectorAnnotationFontFontSizeFontWeightSet = new Set([
  "font",
  "font-size",
  "font-weight",
  "line-height",
  "letter-spacing",
]);
function annotationClientRect(annotationId: string): Record<string, string> {
  let element: Element | null = document.querySelector(
      '[data-mega-annotation="' + CSS.escape(annotationId) + '"]',
    ),
    shapeElement: Element | null =
      element?.querySelector(
        '[data-testid^="mega-shape-svg-"], div[data-testid^="mega-shape-body-"], img[data-testid^="mega-shape-body-"], video[data-testid^="mega-shape-body-"], [data-testid^="mega-note-text-"]',
      ) ?? element;
  if (!shapeElement) return {};
  let computedStyle: CSSStyleDeclaration = getComputedStyle(shapeElement),
    styleMap: Record<string, string> = {};
  for (let index = 0; index < computedStyle.length; index++) {
    let propertyName: string = computedStyle.item(index);
    propertyName.startsWith("-") ||
      (styleMap[
        propertyName.replace(
          /-([a-z])/g,
          (matchText: string, letter: string): string =>
            letter.toUpperCase(),
        )
      ] = computedStyle.getPropertyValue(propertyName));
  }
  return styleMap;
}
function AnnotationInspector({
  settings: settings,
  readOnly = false,
}: {
  settings: AnnotationInspectorSettings;
  readOnly?: boolean;
}): ReactTypes.JSX.Element {
  useUiLocale();
  let { showToast: showToast }: { showToast(title?: string, variant?: string): void } = useToast(),
    isImage: boolean = settings.kind === "image",
    isVideo: boolean = isImage && settings.video !== undefined,
    isLineLike: boolean = settings.kind === "line" || settings.kind === "arrow",
    isStrokeLike: boolean = isLineLike || settings.kind === "pen",
    hasTextStyle: boolean = settings.textStyle !== undefined,
    selectionKey: string = "canvas:" + settings.id,
    [forceShown, setForceShown]: [Set<string>, ReactTypes.Dispatch<ReactTypes.SetStateAction<Set<string>>>] = (0,
    reactMediaPlaybackControls.useState)((): Set<string> => new Set());
  (0, reactMediaPlaybackControls.useEffect)(
    (): void => setForceShown(new Set()),
    [selectionKey],
  );
  let [clientRect, setClientRect]: [Record<string, string>, ReactTypes.Dispatch<ReactTypes.SetStateAction<Record<string, string>>>] = (0,
  reactMediaPlaybackControls.useState)({});
  (0, reactMediaPlaybackControls.useEffect)(
    (): void => setClientRect(annotationClientRect(settings.id)),
    [
      settings.id,
      settings.css,
      settings.w,
      settings.h,
      settings.paint,
      settings.textStyle,
    ],
  );
  let inspectorContext: InspectorScrubContextValue = useInspectorContext(),
    annotationContext: InspectorScrubContextValue = (0, reactMediaPlaybackControls.useMemo)(
      (): InspectorScrubContextValue => ({
        ...inspectorContext,
        iframeDefinedVars: PropertiesAppearanceSectionSubscribers,
      }),
      [inspectorContext],
    ),
    inspectedElement: ElementInspectorResult = (0,
    reactMediaPlaybackControls.useMemo)((): ElementInspectorResult => {
      let css: Record<string, string | undefined> = settings.css ?? {},
        styleDeclarations: string[] = [
          "position: absolute",
          "left: " + String(Math.round(settings.x)) + "px",
          "top: " + String(Math.round(settings.y)) + "px",
          ...(isLineLike || settings.kind === "title1"
            ? []
            /* 此分支已排除线条与标题类批注，其余批注的宽度由几何写入，w 一定存在。 */
            : ["width: " + String(Math.round(settings.w!)) + "px"]),
          ...(settings.h !== undefined && !isLineLike
            ? ["height: " + String(Math.round(settings.h)) + "px"]
            : []),
          ...(isStrokeLike
            ? [
                "fill: none",
                "stroke: " +
                  (css.stroke ?? settings.paint ?? "currentColor"),
                "stroke-width: " +
                  (css["stroke-width"] ??
                    String(settings.strokeWidth ?? 4) + "px"),
              ]
            : []),
          ...((settings.kind === "rect" || settings.kind === "oval") &&
          css.background === undefined &&
          css["background-color"] === undefined &&
          settings.paint
            ? ["background: " + settings.paint]
            : []),
          ...(settings.maxW !== undefined
            ? ["max-width: " + String(settings.maxW) + "px"]
            : []),
          // MineDesign：便签的 maxH 是拖出来的高度（文字更多时继续长高），在面板里就是「高度」
          ...(settings.maxH !== undefined
            ? [
                (settings.kind === "note" ? "height: " : "max-height: ") +
                  String(settings.maxH) +
                  "px",
              ]
            : []),
          ...(hasTextStyle
            ? [
                // hasTextStyle 已确认 textStyle 存在。
                "font-size: " + String(settings.textStyle!.size) + "px",
                "font-weight: " + (settings.textStyle!.bold ? "700" : "400"),
                "font-style: " +
                  (settings.textStyle!.italic ? "italic" : "normal"),
              ]
            : []),
          ...Object.entries(css)
            .filter(
              ([propName]: [string, string | undefined]): boolean =>
                !(isStrokeLike && (propName === "stroke" || propName === "stroke-width")),
            )
            .map(
              ([propName, propValue]: [string, string | undefined]): string =>
                propName + ": " + String(propValue),
            ),
        ];
      return inspectSingleElement({
        tag: isVideo
          ? "video"
          : (PropertiesAppearanceSectionImageRectOvalConfig[
              settings.kind
            ] ?? "div"),
        authoredStyle: styleDeclarations.join("; "),
        attrs: isVideo
          ? {
              src: settings.video ?? "",
            }
          : isImage
            ? {
                src: settings.src ?? "",
                ...(settings.alt
                  ? {
                      alt: settings.alt,
                    }
                  : {}),
              }
            : {},
        text: null,
        canvasEditable: true,
        computed: clientRect,
        disabled: readOnly,
        heads:
          isLineLike && settings.heads
            ? {
                ...settings.heads,
                width: 1,
              }
            : null,
      });
    }, [
      settings.heads,
      settings.x,
      settings.y,
      settings.w,
      settings.h,
      settings.maxW,
      settings.maxH,
      settings.css,
      settings.src,
      settings.video,
      isVideo,
      settings.alt,
      settings.kind,
      settings.paint,
      settings.strokeWidth,
      settings.textStyle,
      isImage,
      isLineLike,
      isStrokeLike,
      hasTextStyle,
      clientRect,
      readOnly,
    ]),
    visibleSections: ElementInspectorSection[] = (0,
    reactMediaPlaybackControls.useMemo)((): ElementInspectorSection[] => {
      let allowedSectionIds: ReadonlySet<string> =
          (isVideo
            ? PropertiesAppearanceSectionImageVideoRectConfig.video
            : PropertiesAppearanceSectionImageVideoRectConfig[
                settings.kind
              ]) ??
          PropertiesAppearanceSectionImageVideoRectConfig.rect,
        readOnlyReason: string | undefined = readOnly
          ? ViewOnlyYouCanInspectThisMessage()
          : undefined,
        fixedSizeReason: string =
          settings.kind === "title1"
            ? titleSizeReason()
            : noteSizeReason();
      return inspectedElement.sections
        .filter((section: ElementInspectorSection): boolean => allowedSectionIds.has(section.id))
        .map(
          (section: ElementInspectorSection): ElementInspectorSection => ({
            ...section,
            rows: section.rows
              .filter(
                (row: ElementInspectorRow): boolean =>
                  section.id === "size" || section.id === "sizing"
                    ? (PropertiesAppearanceSectionWidthHeightPositionSet.has(
                        row.prop,
                      ) ||
                        PropertiesAppearanceSectionNoteTitle1Config[
                          settings.kind
                        ]?.has(row.prop) === true) &&
                      !(
                        isLineLike &&
                        (row.prop === "width" || row.prop === "height")
                      )
                    : section.id === "image" || section.id === "media"
                      ? imageMediaPropertySet.has(
                          row.prop,
                        )
                      : section.id === "effects"
                        ? PropertiesAppearanceSectionBoxShadowFilterBackdropFilterSet.has(
                            row.prop,
                          )
                        : section.id === "svgPaint"
                          ? row.prop === "stroke" ||
                            row.prop === "stroke-width" ||
                            row.prop === "__headStart" ||
                            row.prop === "__headEnd"
                          : section.id === "text"
                            ? PropertiesAppearanceSectionFontSizeFontWeightSet.has(
                                row.prop,
                              )
                            : isStrokeLike
                              ? row.prop === "opacity"
                              : canvasCssPropertySet.has(
                                  row.prop,
                                ) || row.prop === "background",
              )
              .map(
                (row: ElementInspectorRow): ElementInspectorRow =>
                  row.prop === "position"
                    ? {
                        ...row,
                        disabled: true,
                        whyDisabled:
                          readOnlyReason ?? PropertiesAppearanceSectionLabel(),
                      }
                    : row.prop === "max-height" ||
                        row.prop === "max-width"
                      ? {
                          ...row,
                          fallback: PropertiesAppearanceSectionHandler(
                            row.prop === "max-width"
                              ? settings.defaultMaxW
                              : settings.defaultMaxH,
                          ),
                          spec:
                            settings.kind === "note" && row.spec
                              ? {
                                  ...row.spec,
                                  longTail: false,
                                }
                              : row.spec,
                          whyDisabled: readOnlyReason,
                        }
                      : (row.prop === "width" ||
                            row.prop === "height") &&
                          hasTextStyle &&
                          (row.prop === "height"
                            ? settings.kind !== "note"
                            : settings.kind === "title1")
                        ? {
                            ...row,
                            fixedSizeReason: fixedSizeReason,
                            disabled: true,
                            whyDisabled: readOnlyReason ?? fixedSizeReason,
                          }
                        : row.prop === "width" || row.prop === "height"
                          ? {
                              ...row,
                              fixedSizeReason:
                                fixedCanvasObjectSizeReason(),
                              whyDisabled: readOnlyReason,
                            }
                          : row.prop === "@src" && isVideo
                            ? {
                                ...row,
                                disabled: true,
                                whyDisabled:
                                  readOnlyReason ??
                                  videoSourceReason(),
                              }
                            : row.prop === "@src"
                              ? {
                                  ...row,
                                  imageUploadOnlyReason:
                                    ACanvasPictureShowsAnUploadedMessage(),
                                  whyDisabled: readOnlyReason,
                                }
                              : row.prop === "background"
                                ? {
                                    ...row,
                                    fillNoImageReason:
                                      canvasObjectPaintReason(),
                                    whyDisabled: readOnlyReason,
                                    ...(settings.css?.background ===
                                      undefined &&
                                    settings.css?.["background-color"] ===
                                      undefined &&
                                    settings.paint
                                      ? {
                                          inheritedFrom: "the canvas palette",
                                        }
                                      : {}),
                                  }
                                : row.prop === "stroke" &&
                                    settings.css?.stroke === undefined
                                  ? {
                                      ...row,
                                      inheritedFrom: "the canvas palette",
                                      whyDisabled: readOnlyReason,
                                    }
                                  : row.prop === "font-weight"
                                    ? {
                                        ...row,
                                        faces:
                                          fontWeightFaces,
                                        whyDisabled: readOnlyReason,
                                      }
                                    : settings.kind === "oval" &&
                                        /radius/.test(row.prop)
                                      ? {
                                          ...row,
                                          disabled: true,
                                          whyDisabled:
                                            readOnlyReason ??
                                            ovalRoundReason(),
                                        }
                                      : {
                                          ...row,
                                          whyDisabled: readOnlyReason,
                                        },
              ),
          }),
        )
        .filter((section: ElementInspectorSection): boolean => section.rows.length > 0);
    }, [
      inspectedElement,
      isLineLike,
      isStrokeLike,
      hasTextStyle,
      readOnly,
      settings.kind,
      settings.defaultMaxW,
      settings.defaultMaxH,
    ]),
    commitProperties = (changedProps: AppearanceEdit[]): void => {
      let boxChanges: Record<string, unknown> = {},
        cssChanges: AppearanceEdit[] = [],
        textStyleChanges: AnnotationTextStyleChanges = {};
      // 属性行提交的值是字符串或 null。
      for (let change of changedProps)
        if (
          change.prop === "left" ||
          change.prop === "top" ||
          change.prop === "width" ||
          change.prop === "height"
        ) {
          let parsedNumber: ParsedCssNumberValue | null =
            change.value == null
              ? null
              : parseCssNumber(change.value);
          if (!parsedNumber || (parsedNumber.unit !== "px" && parsedNumber.unit !== ""))
            continue;
          boxChanges[
            change.prop === "left"
              ? "x"
              : change.prop === "top"
                ? "y"
                : change.prop === "width"
                  ? "w"
                  : settings.kind === "note"
                    ? "maxH"
                    : "h"
          ] = parsedNumber.value;
        } else if (
          hasTextStyle &&
          (change.prop === "max-width" || change.prop === "max-height")
        ) {
          let parsedNumber: ParsedCssNumberValue | null =
            change.value == null
              ? null
              : parseCssNumber(change.value);
          if (
            change.value != null &&
            (!parsedNumber || (parsedNumber.unit !== "px" && parsedNumber.unit !== ""))
          )
            continue;
          boxChanges[change.prop === "max-width" ? "maxW" : "maxH"] = parsedNumber
            ? parsedNumber.value
            : null;
        } else if (
          change.prop === "__headStart" ||
          change.prop === "__headEnd"
        )
          (change.value === "none" ||
            change.value === "open" ||
            change.value === "filled") &&
            settings.onSetHeads?.(
              change.prop === "__headStart" ? "start" : "end",
              change.value,
            );
        else if (change.prop === "@src")
          change.value != null &&
          isBlobPath(change.value) !== null
            ? // 运行时保证：isBlobPath 非 null 时该值就是已上传图片的路径字符串。
              settings.onReplaceImage?.(change.value as string)
            : change.value != null &&
              showToast(
                ACanvasPictureShowsAnUploadedMessage() + ".",
                "info",
              );
        else if (hasTextStyle && change.prop === "font-size") {
          let parsedNumber: ParsedCssNumberValue | null =
            change.value == null
              ? null
              : parseCssNumber(change.value);
          parsedNumber &&
            (parsedNumber.unit === "px" || parsedNumber.unit === "") &&
            (textStyleChanges.size = parsedNumber.value);
        } else
          hasTextStyle && change.prop === "font-weight"
            ? change.value == null
              ? (textStyleChanges.bold = false)
              // 属性行的值在非空分支中必为字符串。
              : ((textStyleChanges.bold = /bold|[6-9]00/.test(change.value as string)),
                // 同一来源的字符串值用于判断是否斜体。
                /italic/.test(change.value as string) && (textStyleChanges.italic = true))
            : hasTextStyle && change.prop === "font-style"
              ? (textStyleChanges.italic =
                  change.value != null &&
                  // 非空分支中的值必为字符串。
                  /italic|oblique/.test(change.value as string))
              : canvasCssPropertySet.has(
                  change.prop,
                ) && cssChanges.push(change);
      Object.keys(boxChanges).length > 0 &&
        (isScrubbingRef.current && (boxDirtyRef.current = true),
        settings.onSetBox(boxChanges, !isScrubbingRef.current));
      cssChanges.length > 0 &&
        (isScrubbingRef.current && (cssPendingRef.current = cssChanges),
        settings.onSetCss?.(cssChanges, isScrubbingRef.current));
      Object.keys(textStyleChanges).length > 0 &&
        (isScrubbingRef.current && (textStylePendingRef.current = textStyleChanges),
        settings.onSetTextStyle?.(textStyleChanges, isScrubbingRef.current));
    },
    boxDirtyRef: { current: boolean } = reactMediaPlaybackControls.default.useRef(false),
    cssPendingRef: { current: AppearanceEdit[] | null } = reactMediaPlaybackControls.default.useRef(null),
    textStylePendingRef: { current: AnnotationTextStyleChanges | null } = reactMediaPlaybackControls.default.useRef(null),
    isScrubbingRef: { current: boolean } = reactMediaPlaybackControls.default.useRef(false),
    scrubbingContext: InspectorScrubContextValue = (0, reactMediaPlaybackControls.useMemo)(
      (): InspectorScrubContextValue => ({
        ...annotationContext,
        setScrubbing: (isScrubbing: boolean): void => {
          isScrubbingRef.current = isScrubbing;
          annotationContext.setScrubbing(isScrubbing);
          !isScrubbing &&
            (boxDirtyRef.current && settings.onSetBox({}, true),
            cssPendingRef.current && settings.onSetCss?.(cssPendingRef.current, false),
            textStylePendingRef.current && settings.onSetTextStyle?.(textStylePendingRef.current, false),
            (boxDirtyRef.current = false),
            (cssPendingRef.current = null),
            (textStylePendingRef.current = null));
        },
      }),
      [annotationContext, settings],
    ),
    visibleProperties: VisibleInspectorProperties = useVisibleInspectorProperties({
      selKey: selectionKey,
      forceShown: forceShown,
      setForceShown: setForceShown,
      onCommit: (prop: string, propValue: unknown): void =>
        commitProperties([
          {
            prop: prop,
            value: propValue,
          },
        ]),
      onCommitMany: commitProperties,
      onPickImageFile: (file: File): void =>
        settings.onReplaceImage?.(file),
    }),
    {
      addItemsFor: addItemsFor,
      renderRow: renderRow,
      renderRows: renderRows,
    }: VisibleInspectorProperties = visibleProperties;
  return (
    <InspectorContext.Provider value={scrubbingContext}>
      <div
        data-testid={"dc-canvas-object-settings"}
        data-object-kind={settings.kind}
        className={"contents"}
      >
        {settings.spec !== undefined && (<DesignNoteLinksSection spec={settings.spec} readOnly={readOnly} />)}
        {visibleSections
          .filter((section: ElementInspectorSection): boolean => settings.spec === undefined || section.id !== "text")
          .map((section: ElementInspectorSection): ReactTypes.ReactNode => {
          if (section.id === "sizing" || section.id === "size")
            return (() => {
              const SizingSectionComponent = InspectorLayoutSection;
              const sizingSectionProps = {
                // 布局区块的 mode 允许 block，布局面板按默认布局处理。
                sec: section as InspectorLayoutSectionConfig,
                selKey: selectionKey,
                isNested: false,
                readOnly: readOnly,
                renderRows: renderRows,
                renderRow: renderRow,
                addItemsFor: addItemsFor,
                onCommitMany: commitProperties,
              } as const;
              const sizingSectionKey = section.id;
              return <SizingSectionComponent key={sizingSectionKey} {...sizingSectionProps} />;
            })();
          if (section.id === "appearance")
            return (() => {
              const AppearanceSectionComponent = InspectorAppearanceSection;
              const appearanceSectionProps = {
                sec: section,
                selKey: selectionKey,
                isNested: false,
                readOnly: readOnly,
                rows: visibleProperties,
                onCommitMany: commitProperties,
                fillInline:
                  !!settings.css?.background ||
                  !!settings.css?.["background-color"],
              } as const;
              const appearanceSectionKey = section.id;
              return <AppearanceSectionComponent key={appearanceSectionKey} {...appearanceSectionProps} />;
            })();
          let sectionElement: ReactTypes.ReactNode = (() => {
            const PropertySectionComponent = PropertySection;
            const propertySectionProps = {
              title: section.title,
              iconColumn: section.id === "text",
              actions: (
                <PropertyActions
                  section={section.title}
                  data-testid={"dc-add-" + section.id}
                  items={addItemsFor(section.rows)}
                  disabled={readOnly}
                />
              ),
              children: [
                renderRows(section.rows),
                section.id === "media" && isVideo && (
                  <VideoSeekControl
                    key={selectionKey}
                    find={(): Element | null =>
                      document.querySelector(
                        SessionArtboardStateEscape(settings.id),
                      )
                    }
                    whyAbsent={(): string | undefined =>
                      MediaPlaybackControlsQuerySelector(
                        settings.id,
                      )
                    }
                  />
                ),
              ],
            } as const;
            const propertySectionKey = section.id;
            return <PropertySectionComponent key={propertySectionKey} {...propertySectionProps} />;
          })();
          return section.id === "effects" && !readOnly ? (
            // 效果行只读取 prop/value/mixed 等共有字段。
            <CssEffectsSection
              key={"effects|" + selectionKey}
              /* 效果行只读取 prop/value/mixed 等共有字段。 */
              rows={section.rows as CssEffectRow[]}
              onCommitMany={commitProperties}
              /* 渲染与下拉动作都只读取效果行的共有字段。 */
              renderRows={renderRows as (rows: readonly CssEffectRow[]) => ReactTypes.ReactNode}
              addItemsFor={addItemsFor as (rows: readonly CssEffectRow[]) => ReturnType<typeof addItemsFor>}
              fallback={sectionElement}
            />
          ) : (
            sectionElement
          );
        })}
      </div>
    </InspectorContext.Provider>
  );
}
export {
  annotationClientRect,
  AnnotationInspector,
  InspectorAnnotationFontFontSizeFontWeightSet,
  InspectorAnnotationLargerSmallerPattern,
  jsxInspectorAnnotation,
  reactInspectorAnnotation,
  reactForClassStyleTargets,
};
// 保留 install（spec 例外 ① 懒加载：经 load_react、load_react_jsx_runtime 取得 React 运行时命名空间，须在启动注入 React 后执行；并调用 initializeCdsIndex、initializePlatformCdsIsland）
export function installEditorInspectorAnnotation(): () => void {
  return () => {
    reactInspectorAnnotation = toModuleNamespace(
      load_react(),
      1,
    );
    reactForClassStyleTargets = toModuleNamespace(
      load_react(),
      1,
    );
    initializeCdsIndex();
    initializePlatformCdsIsland();
    jsxInspectorAnnotation = toModuleNamespace(
      load_react_jsx_runtime(),
      1,
    );
  };
}
