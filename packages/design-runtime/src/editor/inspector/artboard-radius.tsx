import { useUiLocale } from '../../ui-locale.ts';
import { uiMessage } from '@minedesign/contracts/ui-messages';
/** Restored application module; prepare first, initialize in original order. */
import type * as React from "react";
import type { ArtboardRadius } from "../../contracts/canvas";
import { initializeCdsIndex } from "@minedesign/cds/index";
import { load_react, load_react_jsx_runtime } from "../../dependencies";
import { ViewOnlyYouCanInspectThisMessage } from "../outline/annotations";
import { PropertyCornersRow } from "../properties/sides";
import type { SideValue } from "../properties/sides";
import { toModuleNamespace } from "../../module-helpers";
import { artboardRadiusCorners, maxArtboardRadius as maxCornerRadius } from "../../platform/file-content";

/** 画板圆角行的参数。 */
interface ArtboardRadiusRowProps {
  radius?: ArtboardRadius;
  readOnly?: boolean;
  onSetRadius(radius: ArtboardRadius | undefined, scrubbing: boolean): void;
}
var jsxInspectorArtboardRadius: typeof import("react/jsx-runtime");
const InspectorArtboardRadiusItems: (number | undefined)[] = [undefined, undefined, undefined, undefined];
const radiusPlaceholders = ["0", "0", "0", "0"];
var reactInspectorArtboardRadius: typeof import("react");
var reactForSessionTypographyPopup: typeof import("react");
function ArtboardRadiusRow({
  radius: radius,
  readOnly = false,
  onSetRadius: onSetRadius,
}: ArtboardRadiusRowProps): React.JSX.Element {
  useUiLocale();
  let corners = artboardRadiusCorners(radius),
    applyChanges = (changes: SideValue[]): ArtboardRadius => {
      let nextCorners = [...corners];
      for (let change of changes)
        nextCorners[change.side] = change.value ?? 0;
      // artboardRadiusCorners 恒返回 4 个角，展开后仍是四元组。
      return nextCorners as [number, number, number, number];
    };
  return (
    <PropertyCornersRow
      label={uiMessage("inspector.artboardRadius.radius")}
      data-testid={"dc-artboard-radius"}
      title={readOnly ? (ViewOnlyYouCanInspectThisMessage()) : (undefined)}
      values={radius === undefined ? InspectorArtboardRadiusItems : corners}
      placeholders={radiusPlaceholders}
      unit={"px"}
      min={0}
      max={maxCornerRadius}
      disabled={readOnly}
      onSides={(changes: SideValue[]): void =>
        onSetRadius(applyChanges(changes), false)
      }
      onScrubSides={(changes: SideValue[]): void =>
        onSetRadius(applyChanges(changes), true)
      }
      onScrubEnd={(changes: SideValue[]): void =>
        onSetRadius(applyChanges(changes), false)
      }
      onReset={
        radius !== undefined && !readOnly
          ? (): void => onSetRadius(undefined, false)
          : undefined
      }
    />
  );
}
export {
  ArtboardRadiusRow,
  InspectorArtboardRadiusItems,
  radiusPlaceholders,
  jsxInspectorArtboardRadius,
  reactInspectorArtboardRadius,
  reactForSessionTypographyPopup,
};
// 保留 install（spec 例外 ① 懒加载：经 load_react_jsx_runtime、load_react 取得 React 运行时命名空间，须在启动注入 React 后执行；并调用 initializeCdsIndex）
export function installEditorInspectorArtboardRadius(): () => void {
  return () => {
    jsxInspectorArtboardRadius = toModuleNamespace(
      load_react_jsx_runtime(),
      1,
    );
    initializeCdsIndex();
    reactInspectorArtboardRadius = toModuleNamespace(
      load_react(),
      1,
    );
    reactForSessionTypographyPopup = toModuleNamespace(
      load_react(),
      1,
    );
    initializeCdsIndex();
  };
}
