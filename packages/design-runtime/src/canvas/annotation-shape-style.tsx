import { useUiLocale } from '../ui-locale.ts';
/** Restored application module; prepare first, initialize in original order. */
import type { CSSProperties, ReactElement, ReactNode } from "react";
import { load_react_jsx_runtime } from "../dependencies";
import { joinClassNames } from "../editor/chrome/overlay-state";
import { B6b0a7Value, defaultAnnotationStrokeColor } from "../editor/media/video-playback";
import { NotesLinkEditingGrayRedOrangeConfig, noteFillColors as shapeFillColors } from "../editor/notes/link-editing";
import { toModuleNamespace, type ModuleNamespace } from "../module-helpers";
import type { AnnotationCss } from "../contracts/canvas";

var jsxCanvasAnnotationShapeStyle: ModuleNamespace<typeof import("react/jsx-runtime")>;
var annotationStrokeWidth: (css: AnnotationCss | undefined, defaultWidth: number) => number;
var CanvasAnnotationShapeStyleLineArrowPenConfig: Record<string, number>;
var getAnnotationStrokeWidth: (source: { css?: AnnotationCss; kind?: string }) => number;
var CanvasAnnotationShapeStyleReplace: (cssName: string) => string;
var CanvasAnnotationShapeStyleBorderTopLeftRadiusBorderTopRightRadiusBorderBottomRightRadiusValues: string[];
var CanvasAnnotationShapeStyleBorderTopWidthBorderRightWidthBorderBottomWidthValues: string[];
var annotationColor: (shapeKind?: string, colorName?: string) => string;
var CanvasAnnotationShapeStyleConstant: number;
var defaultArrowStrokeWidth: number;
var svgOverflowPadding: number;
var CanvasAnnotationShapeStyleMatches: () => boolean;
function annotationEffectsCss(css?: AnnotationCss): CSSProperties {
  let effects: Record<string, string> = {};
  for (let effectProperty of [
    "opacity",
    "box-shadow",
    "filter",
    "backdrop-filter",
  ])
    css?.[effectProperty] !== undefined &&
      (effects[
        effectProperty.replace(
          /-([a-z])/g,
          (match: string, letter: string): string =>
            letter.toUpperCase(),
        )
      // 前面的条件已确认该属性存在。
      ] = css[effectProperty]!);
  // 断言依据：只写入上面四个 CSS 属性，键与值都来自标注的 CSS 白名单。
  return effects as CSSProperties;
}
function annotationCssStyle(css: AnnotationCss = {}): CSSProperties {
  let style: Record<string, string> = {};
  for (let [cssName, cssValue] of Object.entries(css))
    cssValue !== undefined &&
      (style[CanvasAnnotationShapeStyleReplace(cssName)] = cssValue);
  let hasBorderWidth: boolean = [
    "border-width",
    "border-top-width",
    "border-right-width",
    "border-bottom-width",
    "border-left-width",
  ].some((borderProperty: string): boolean => css[borderProperty] !== undefined);
  style.borderStyle ??= hasBorderWidth ? "solid" : "none";
  // 断言依据：属性名来自标注的 CSS 白名单，值为字符串。
  return style as CSSProperties;
}
function annotationFillDefaults(
  css: AnnotationCss = {},
  background: string,
  useDefaultRadius?: boolean,
): CSSProperties {
  let fillStyle: Record<string, string | number> = {};
  css["background-color"] === undefined && (fillStyle.background = background);
  if (
    useDefaultRadius ||
    CanvasAnnotationShapeStyleBorderTopLeftRadiusBorderTopRightRadiusBorderBottomRightRadiusValues.every(
      (radiusProperty: string): boolean => css[radiusProperty] === undefined,
    )
  )
    fillStyle.borderRadius = 8;
  else if (css["border-radius"] === undefined)
    for (let radiusProperty of CanvasAnnotationShapeStyleBorderTopLeftRadiusBorderTopRightRadiusBorderBottomRightRadiusValues)
      css[radiusProperty] === undefined &&
        (fillStyle[CanvasAnnotationShapeStyleReplace(radiusProperty)] = 8);
  // 断言依据：只写入 background、borderRadius 与四角圆角，值为字符串或数字。
  return fillStyle as CSSProperties;
}
function annotationFillSignature(
  css: AnnotationCss = {},
  isOval?: boolean,
): string {
  let joinIfDefined: (firstPart: string | undefined, otherParts: (string | undefined)[]) => string = (firstPart: string | undefined, otherParts: (string | undefined)[]): string =>
    firstPart !== undefined &&
    otherParts.some((part: string | undefined): boolean => part !== undefined)
      ? [firstPart, ...otherParts].join(" ")
      : "";
  return [
    joinIfDefined(css.background, [css["background-color"]]),
    joinIfDefined(
      isOval ? "50%" : css["border-radius"],
      CanvasAnnotationShapeStyleBorderTopLeftRadiusBorderTopRightRadiusBorderBottomRightRadiusValues.map(
        (radiusProperty: string): string | undefined => css[radiusProperty],
      ),
    ),
    joinIfDefined(
      css["border-width"],
      CanvasAnnotationShapeStyleBorderTopWidthBorderRightWidthBorderBottomWidthValues.map(
        (widthProperty: string): string | undefined => css[widthProperty],
      ),
    ),
  ].join("/");
}
interface AnnotationShapeBodyProps {
  on: boolean;
  id: string;
  css?: AnnotationCss;
  mirror?: CSSProperties;
  children?: ReactNode;
}
function AnnotationShapeBody({
  on: on,
  id: id,
  css: css,
  mirror: mirror,
  children: children,
}: AnnotationShapeBodyProps): ReactElement {
  useUiLocale();
  return (
    <div
      data-testid={on ? "mega-shape-body-" + id : undefined}
      className={joinClassNames(
        "pointer-events-none absolute inset-0 box-border",
        on && "overflow-hidden",
      )}
      style={
        on
          ? {
              ...annotationCssStyle(css),
              ...mirror,
            }
          : mirror
      }
    >
      {children}
    </div>
  );
}
function annotationPathViewBox(pathData: string): { w: number; h: number } {
  let numbers: number[] = pathData.match(/-?\d+(\.\d+)?/g)?.map(Number) ?? [],
    [maxX, maxY]: [number, number] = [1, 1];
  for (let index: number = 0; index + 1 < numbers.length; index += 2)
    [maxX, maxY] = [
      Math.max(maxX, numbers[index]),
      Math.max(maxY, numbers[index + 1]),
    ];
  return {
    w: maxX,
    h: maxY,
  };
}
export {
  annotationColor,
  annotationCssStyle,
  annotationEffectsCss,
  annotationFillDefaults,
  annotationFillSignature,
  annotationPathViewBox,
  AnnotationShapeBody,
  annotationStrokeWidth,
  CanvasAnnotationShapeStyleBorderTopLeftRadiusBorderTopRightRadiusBorderBottomRightRadiusValues,
  CanvasAnnotationShapeStyleBorderTopWidthBorderRightWidthBorderBottomWidthValues,
  CanvasAnnotationShapeStyleConstant,
  defaultArrowStrokeWidth,
  svgOverflowPadding,
  CanvasAnnotationShapeStyleLineArrowPenConfig,
  CanvasAnnotationShapeStyleMatches,
  CanvasAnnotationShapeStyleReplace,
  getAnnotationStrokeWidth,
  jsxCanvasAnnotationShapeStyle,
};
export function installCanvasAnnotationShapeStyle(): () => void {
  return () => {
    jsxCanvasAnnotationShapeStyle = toModuleNamespace(
      load_react_jsx_runtime(),
      1,
    );
    annotationStrokeWidth = (css: AnnotationCss | undefined, defaultWidth: number): number => {
      let strokeWidth: number = parseFloat(css?.["stroke-width"] ?? "");
      return Number.isFinite(strokeWidth) && strokeWidth >= 0 ? strokeWidth : defaultWidth;
    };
    CanvasAnnotationShapeStyleLineArrowPenConfig = {
      line: 4,
      arrow: 4,
      pen: 2,
    };
    getAnnotationStrokeWidth = (source: { css?: AnnotationCss; kind?: string }): number =>
      annotationStrokeWidth(
        source.css,
        // kind 缺省时与原实现一样按 "undefined" 键读取，结果为 undefined。
        CanvasAnnotationShapeStyleLineArrowPenConfig[source.kind as string],
      );
    CanvasAnnotationShapeStyleReplace = (cssName: string): string =>
      cssName.replace(
        /-([a-z])/g,
        (_match: string, letter: string): string => letter.toUpperCase(),
      );
    CanvasAnnotationShapeStyleBorderTopLeftRadiusBorderTopRightRadiusBorderBottomRightRadiusValues =
      [
        "border-top-left-radius",
        "border-top-right-radius",
        "border-bottom-right-radius",
        "border-bottom-left-radius",
      ];
    CanvasAnnotationShapeStyleBorderTopWidthBorderRightWidthBorderBottomWidthValues =
      [
        "border-top-width",
        "border-right-width",
        "border-bottom-width",
        "border-left-width",
      ];
    annotationColor = (shapeKind?: string, colorName?: string): string =>
      shapeKind === "rect" || shapeKind === "oval"
        ? colorName === "default"
          ? B6b0a7Value
          // colorName 缺省时与原实现一样按 "undefined" 键读取，结果为 undefined。
          : shapeFillColors[colorName as string]
        : colorName === "default"
          ? defaultAnnotationStrokeColor
          // 同上：colorName 缺省时读取结果为 undefined。
          : NotesLinkEditingGrayRedOrangeConfig[colorName as string];
    CanvasAnnotationShapeStyleConstant = 2;
    defaultArrowStrokeWidth = 4;
    svgOverflowPadding = 16;
    CanvasAnnotationShapeStyleMatches = (): boolean =>
      typeof matchMedia == "function" &&
      matchMedia("(prefers-reduced-motion: reduce)").matches;
  };
}
