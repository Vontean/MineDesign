import { uiMessage } from '@minedesign/contracts/ui-messages';
import { useUiLocale } from "../hooks/use-ui-locale";
import type { LayerProps, LayerValue, OverlayKind } from "../contracts/ui";
import * as React from "react";
import * as reactOverlaysLayers from "react";
import * as jsxOverlaysLayers from "react/jsx-runtime";
import { cn, initializeClassNames } from "../theme/class-names";

export const LAYER_BAND_SIZE = 100;
export const GLOBAL_LAYER_BASE = 9e3;
export const LayerBaseContext = reactOverlaysLayers.createContext(0);
export const overlayLayerOffsets: Record<OverlayKind, number> = {
  modal: 40,
  tooltip: 30,
  contextmenu: 30,
  popover: 20,
  menu: 20,
  combobox: 20,
  coachmark: 10,
};
export const portalLayerClassName = "[&>*]:z-[var(--cds-portal-z)]";

/** 层叠常量已提升；依赖初始化保持原调用方的第一次调用时机。 */
export function initializeOverlaysLayers(): void {
  initializeClassNames();
}
function CdsLayer({
  children: children,
  base: base,
  render: render,
}: LayerProps): React.ReactElement {
  useUiLocale();
  let parentBase = (0, reactOverlaysLayers.useContext)(LayerBaseContext),
    layerBase = base ?? parentBase + LAYER_BAND_SIZE;
  base === undefined && undefined;
  let rendered =
    render === undefined
      ? null
      : (0, reactOverlaysLayers.cloneElement)(
          render,
          {
            "data-cds": render.props["data-cds"] ?? "CdsLayer",
            style: {
              ...render.props.style,
              zIndex: layerBase,
              "--cds-layer-base": layerBase,
            },
          },
          children,
        );
  return (
    <LayerBaseContext.Provider value={layerBase}>
      {rendered ?? (children)}
    </LayerBaseContext.Provider>
  );
}
function validateLayerOffset(label: string, offset: number): void {
  if (Number.isInteger(offset) && offset >= 0 && offset < LAYER_BAND_SIZE)
    return;
  let message = `cds: ${label} \u2014 value must be an integer in [0, ${LAYER_BAND_SIZE}). A non-integer is silently invalid as a z-index (the declaration is dropped and the element falls to z-auto); anything outside the range escapes its band and stacks unpredictably against other overlays.`;
  console.warn(message);
}
function useDefaultLayer(kind: OverlayKind): LayerValue {
  return useLayer(kind);
}
function useLayer(kind: OverlayKind, offset?: number): LayerValue {
  let parentBase = (0, reactOverlaysLayers.useContext)(LayerBaseContext);
  if (offset === undefined) {
    let layerBase = parentBase + LAYER_BAND_SIZE;
    let portalZIndex = layerBase + overlayLayerOffsets[kind];
    return {
      base: layerBase,
      style: {
        zIndex: portalZIndex,
        "--cds-layer-base": layerBase,
      },
      portalProps: {
        className: portalLayerClassName,
        style: {
          "--cds-portal-z": portalZIndex,
          "--cds-layer-base": layerBase,
        },
      },
    };
  }
  validateLayerOffset(`layerOffset=${offset}`, offset);
  let zIndex = parentBase + offset;
  return {
    base: parentBase,
    style: {
      zIndex: zIndex,
      "--cds-layer-base": parentBase,
    },
    portalProps: {
      className: portalLayerClassName,
      style: {
        "--cds-portal-z": zIndex,
        "--cds-layer-base": parentBase,
      },
    },
  };
}
function CdsLayerVarBridge({
  children: children,
  className: className,
}: React.PropsWithChildren<{
  className?: string;
}>): React.ReactElement {
  useUiLocale();
  let value = (0, reactOverlaysLayers.useContext)(LayerBaseContext);
  return (
    <div
      className={cn("contents", className)}
      data-cds={"CdsLayerVarBridge"}
      data-cds-layer-var-bridge={""}
      style={
        {
          "--cds-layer-base": value,
        } as React.CSSProperties
      }
    >
      {children}
    </div>
  );
}
/** 在继承的层叠基线上叠加偏移，供固定定位的编辑工具复用。 */
function useCdsLayerAwareZIndex(offset: number): number {
  let parentBase = (0, reactOverlaysLayers.useContext)(LayerBaseContext);
  validateLayerOffset(`useCdsLayerAwareZIndex(${offset})`, offset);
  return parentBase + offset;
}
export {
  CdsLayer,
  CdsLayerVarBridge,
  useCdsLayerAwareZIndex,
  useDefaultLayer,
  useLayer,
  validateLayerOffset,
};

(CdsLayer as React.FC<LayerProps>).displayName = "CdsLayer";
(
  CdsLayerVarBridge as React.FC<
    React.PropsWithChildren<{
      className?: string;
    }>
  >
).displayName = "CdsLayerVarBridge";

/** 保留启动调用，维持样式工具初始化在原有顺序发生。 */
