import type * as React from "react";
import * as reactEditorAlignmentGuides from "react";
import * as jsxEditorAlignmentGuides from "react/jsx-runtime";
import { normalizeSelectionScale, selectionMetrics, SelectionPoint } from "./selection-geometry";
import { cn } from "../theme/class-names";

export interface AlignmentGuide {
  axis: "x" | "y";
  pos: number;
  label?: React.ReactNode;
}

interface AlignmentGuidesProps extends Omit<React.ComponentPropsWithoutRef<"div">, "children"> {
  guides: readonly AlignmentGuide[];
  scale?: number;
  className?: string;
  style?: React.CSSProperties;
}

export const AlignmentGuides = reactEditorAlignmentGuides.forwardRef<
  HTMLDivElement,
  AlignmentGuidesProps
>(function AlignmentGuides(
  { guides, scale = 1, className, style, ...props },
  forwardedRef,
): React.ReactElement {
  let safeScale = normalizeSelectionScale(scale),
    guide = selectionMetrics.guide,
    inverseScale = 1 / safeScale;
  return (
    <div
      {...props}
      ref={forwardedRef}
      data-cds={"AlignmentGuides"}
      aria-hidden={"true"}
      className={cn("absolute inset-0", className)}
      style={{
        ...style,
        pointerEvents: "none",
      }}
    >
      {guides.map(
        (alignmentGuide, guideIndex) =>
          (() => {
            const _Component = "span";
            const _props = {
              "data-axis": alignmentGuide.axis,
              children: [
                <span
                  data-guide-line={""}
                  className={"absolute block bg-fill-accent"}
                  style={
                    alignmentGuide.axis === "x"
                      ? {
                          left: 0,
                          top: 0,
                          bottom: 0,
                          width: guide,
                          transformOrigin: "0 0",
                          transform: `translateX(${alignmentGuide.pos}px) scaleX(${inverseScale})`,
                          pointerEvents: "none",
                        }
                      : {
                          top: 0,
                          left: 0,
                          right: 0,
                          height: guide,
                          transformOrigin: "0 0",
                          transform: `translateY(${alignmentGuide.pos}px) scaleY(${inverseScale})`,
                          pointerEvents: "none",
                        }
                  }
                />,
                alignmentGuide.label !== undefined ? (
                  <SelectionPoint
                    data-guide-label={""}
                    scale={safeScale}
                    anchor={"start"}
                    at={
                      alignmentGuide.axis === "x"
                        ? {
                            left: alignmentGuide.pos + 6 / safeScale,
                            top: 8 / safeScale,
                          }
                        : {
                            left: 8 / safeScale,
                            top: alignmentGuide.pos + 6 / safeScale,
                          }
                    }
                  >
                    {alignmentGuide.label}
                  </SelectionPoint>
                ) : null,
              ],
            } as const;
            const _key = `${alignmentGuide.axis}-${alignmentGuide.pos}-${guideIndex}`;
            return <_Component key={_key} {..._props} />;
          })(),
      )}
    </div>
  );
});
AlignmentGuides.displayName = "AlignmentGuides";

/** 对齐参考线已改为直接使用 React，保留空初始化供旧调用方使用。 */
export function initializeEditorAlignmentGuides(): void {}

export { jsxEditorAlignmentGuides, reactEditorAlignmentGuides };
