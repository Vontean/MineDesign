import { useUiLocale } from '../ui-locale.ts';
/** Restored application module; prepare first, initialize in original order. */
import type { ReactElement } from "react";
import type { ChromeMeasure } from "./frame-payloads";
import { jsxCanvasNote } from "./note";
import { initializeCdsIndex } from "@minedesign/cds/index";
import { load_react } from "../dependencies";
import { toModuleNamespace } from "../module-helpers";

var reactCanvasMeasurements: typeof import("react") & { default: typeof import("react") };
/**
 * 测距叠层：在画板坐标里画线段与数值标注，线宽和字号按画布缩放反向补偿。
 * labelProps 让可编辑的标注接收鼠标事件；hiddenLabel 是正在编辑、由编辑层接管的标注。
 */
function MeasurementOverlay({ m: m, scale: scale, labelProps: labelExtra, hiddenLabel }: {
  m: ChromeMeasure;
  scale: number;
  labelProps?: (index: number) => (Record<string, unknown> & { style?: Record<string, unknown> }) | null;
  hiddenLabel?: number;
}): ReactElement {
  useUiLocale();
  return (
    <jsxCanvasNote.Fragment>
      <svg
        data-testid={"measure-overlay"}
        aria-hidden={"true"}
        style={{
          position: "absolute",
          left: 0,
          top: 0,
          overflow: "visible",
          pointerEvents: "none",
        }}
        width={1}
        height={1}
      >
        {m.lines.map(
          (line: ChromeMeasure["lines"][number], lineIndex: number): ReactElement =>
            (() => {
              const _Component = "line";
              const _props = {
                x1: line.x1,
                y1: line.y1,
                x2: line.x2,
                y2: line.y2,
                style: {
                  stroke: "var(--t-measure)",
                  strokeWidth: 1 / scale,
                  strokeDasharray: line.ext
                    ? String(3 / scale) + " " + String(3 / scale)
                    : undefined,
                  opacity: line.ext ? 0.6 : 1,
                },
              } as const;
              const _key = "ml" + String(lineIndex);
              return <_Component key={_key} {..._props} />;
            })(),
        )}
      </svg>
      {m.labels.map(
        (label: ChromeMeasure["labels"][number], labelIndex: number): ReactElement | null =>
          labelIndex === hiddenLabel ? null : (() => {
            const extra = labelExtra?.(labelIndex) ?? null;
            const LabelElement = "div";
            const labelProps = {
              "data-testid": "measure-label",
              "aria-hidden": "true",
              style: {
                position: "absolute",
                left: label.x,
                top: label.y,
                transform:
                  label.axis === "x"
                    ? "translate(-50%, " + String(5 / scale) + "px)"
                    : "translate(" + String(5 / scale) + "px, -50%)",
                background: "var(--t-measure)",
                color: "#FFFFFF",
                fontFamily: "system-ui, sans-serif",
                fontSize: 12 / scale,
                lineHeight: 1.4,
                fontVariantNumeric: "tabular-nums",
                padding: String(1 / scale) + "px " + String(5 / scale) + "px",
                borderRadius: 4 / scale,
                whiteSpace: "nowrap",
                pointerEvents: "none",
                ...extra?.style,
              },
              children: label.text,
            } as const;
            const labelKey = "mt" + String(labelIndex);
            return <LabelElement key={labelKey} {...extra} {...labelProps} />;
          })(),
      )}
    </jsxCanvasNote.Fragment>
  );
}
export {
  MeasurementOverlay,
  reactCanvasMeasurements,
};
// 保留 install（spec 例外 ① 懒加载：经 load_react 取得 React 运行时命名空间，须在启动注入 React 后执行；并调用 initializeCdsIndex）
export function installCanvasMeasurements(): () => void {
  return () => {
    reactCanvasMeasurements = toModuleNamespace(
      load_react(),
      1,
    );
    initializeCdsIndex();

  };
}
