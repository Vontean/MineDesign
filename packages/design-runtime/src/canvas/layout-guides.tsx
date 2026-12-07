import { uiMessage } from '@minedesign/contracts/ui-messages';
import { useUiLocale } from '../ui-locale.ts';
/** Restored application module; prepare first, initialize in original order. */
import type { CSSProperties, MemoExoticComponent, ReactElement } from "react";
import { useViewportStore } from "./viewport-store";
import { load_react, load_react_jsx_runtime } from "../dependencies";
import { toModuleNamespace, type ModuleNamespace } from "../module-helpers";
import { sanitizeCssColor } from "../platform/css-sanitization";
import { resolveArtboardGuide, type ResolvedArtboardGuide } from "../platform/file-content";
import type { LayoutGuide } from "../contracts/canvas";

var react__kt: ModuleNamespace<typeof import("react")>;
var jsx_MN: ModuleNamespace<typeof import("react/jsx-runtime")>;
var ArtboardLayoutGuides: MemoExoticComponent<(props: ArtboardLayoutGuidesProps) => ReactElement>;
interface ArtboardLayoutGuidesProps {
  guides: LayoutGuide[];
  w: number;
  h: number;
}
/** resolveArtboardGuide 补齐后的轨道参考线：分支里这些字段都是数字。 */
interface ResolvedTrackGuide extends ResolvedArtboardGuide {
  count: number;
  gutter: number;
  margin: number;
  offset: number;
}
interface SquareGridGuideProps {
  size: number;
  color: string;
}
function SquareGridGuide({ size: size, color: color }: SquareGridGuideProps): ReactElement {
  useUiLocale();
  let viewportStore = useViewportStore(),
    safeColor: string = sanitizeCssColor(color),
    buildLineGradient: (direction: string) => string = (direction: string): string =>
      `linear-gradient(${direction}, ${safeColor} calc(1px / var(--mega-scale, 1)), transparent calc(1px / var(--mega-scale, 1)))`;
  return (
    <div
      ref={viewportStore.stamp}
      className={"absolute inset-0"}
      style={{
        opacity: `clamp(0, (${size} * var(--mega-scale, 1) - 3) / 4, 1)`,
        backgroundImage: buildLineGradient("to right") + ", " + buildLineGradient("to bottom"),
        backgroundSize: `${size}px ${size}px`,
      }}
    />
  );
}
function RowColumnLayoutGuide({ r: guide }: { r: ResolvedTrackGuide }): ReactElement {
  useUiLocale();
  let isColumns: boolean = guide.kind === "columns",
    safeColor: string = sanitizeCssColor(guide.color),
    gradientDirection: string = isColumns ? uiMessage("canvas.layoutGuides.toRight") : uiMessage("canvas.layoutGuides.toBottom");
  if (guide.align === "stretch") {
    let cellSize: string = `calc((100% + ${guide.gutter}px) / ${guide.count})`;
    return (
      <div
        className={"absolute inset-0"}
        style={{
          padding: isColumns ? `0 ${guide.margin}px` : `${guide.margin}px 0`,
          backgroundOrigin: "content-box",
          backgroundClip: "content-box",
          backgroundRepeat: isColumns ? "repeat-x" : "repeat-y",
          backgroundImage: `linear-gradient(${gradientDirection}, ${safeColor} calc(100% - ${guide.gutter}px), transparent calc(100% - ${guide.gutter}px))`,
          backgroundSize: isColumns ? `${cellSize} 100%` : `100% ${cellSize}`,
        }}
      />
    );
  }
  let totalSpan: number = guide.count * guide.size + (guide.count - 1) * guide.gutter,
    alignedOffset: string =
      guide.align === "center"
        ? `calc(50% - ${totalSpan / 2}px)`
        : `${guide.offset}px`,
    positionStyle: CSSProperties = isColumns
      ? {
          top: 0,
          bottom: 0,
          width: totalSpan,
          ...(guide.align === "end"
            ? {
                right: alignedOffset,
              }
            : {
                left: alignedOffset,
              }),
        }
      : {
          left: 0,
          right: 0,
          height: totalSpan,
          ...(guide.align === "end"
            ? {
                bottom: alignedOffset,
              }
            : {
                top: alignedOffset,
              }),
        };
  return (
    <div
      className={"absolute"}
      style={{
        ...positionStyle,
        backgroundRepeat: isColumns ? "repeat-x" : "repeat-y",
        backgroundImage: `linear-gradient(${gradientDirection}, ${safeColor} ${guide.size}px, transparent ${guide.size}px)`,
        backgroundSize: isColumns
          ? `${guide.size + guide.gutter}px 100%`
          : `100% ${guide.size + guide.gutter}px`,
      }}
    />
  );
}
export {
  ArtboardLayoutGuides,
  jsx_MN,
  react__kt,
  RowColumnLayoutGuide,
  SquareGridGuide,
};
// 保留 install（spec 例外 ① 懒加载：经 load_react、load_react_jsx_runtime 取得 React 运行时命名空间，须在启动注入 React 后执行；并调用 resolveArtboardGuide）
export function installCanvasLayoutGuides(): () => void {
  return () => {
    react__kt = toModuleNamespace(load_react(), 1);
    jsx_MN = toModuleNamespace(
      load_react_jsx_runtime(),
      1,
    );
    ArtboardLayoutGuides = (0, react__kt.memo)(function ({
      guides: guides,
      w: w,
      h: h,
    }: ArtboardLayoutGuidesProps): ReactElement {
      return (
        <div
          aria-hidden={"true"}
          className={
            "pointer-events-none absolute inset-0 z-[12] overflow-hidden"
          }
        >
          {guides.map((guide: LayoutGuide, guideIndex: number): ReactElement | null => {
            if (guide.hidden === true) return null;
            let resolvedGuide: ResolvedArtboardGuide = resolveArtboardGuide(guide, {
              w: w,
              h: h,
            });
            return resolvedGuide.kind === "grid" ? (
              <SquareGridGuide
                key={guideIndex}
                size={resolvedGuide.size}
                color={resolvedGuide.color}
              />
            ) : (
              // 断言依据：resolveArtboardGuide 已把 count、gutter、margin、offset 补齐为数字。
              <RowColumnLayoutGuide key={guideIndex} r={resolvedGuide as ResolvedTrackGuide} />
            );
          })}
        </div>
      );
    });
  };
}
