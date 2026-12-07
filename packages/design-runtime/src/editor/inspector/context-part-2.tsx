/** Restored application module; prepare first, initialize in original order. */
import type { Context } from "react";
import { initializeCdsIndex } from "@minedesign/cds/index";
import { iconFontMetadata, initializeIconFontMetadata } from "@minedesign/cds/platform/root-font-size";
import { load_react, load_react_jsx_runtime } from "../../dependencies";
import { toModuleNamespace } from "../../module-helpers";

/** 颜色变量在属性面板里的最小形状。 */
interface InspectorColorToken {
  name: string;
  value: string;
}
/** 属性面板向属性行提供的拖拽、配色与对比度上下文。 */
export interface InspectorScrubContextValue {
  dsColorTokens: InspectorColorToken[];
  artboardColors: readonly string[];
  designColorTokens: InspectorColorToken[];
  iframeDefinedVars?: ReadonlySet<unknown>;
  setOverlayHidden(hidden: boolean): void;
  setScrubbing(scrubbing: boolean): void;
  textContrast?: unknown;
  editsAreUndoSteps?: boolean;
}
var reactForUseInspectorContext: typeof import("react");
const InspectorContextDsColorTokensArtboardColorsDesignColorTokensConfig: InspectorScrubContextValue = {
  dsColorTokens: [],
  artboardColors: [],
  designColorTokens: [],
  setOverlayHidden: (): void => {},
  setScrubbing: (): void => {},
};
var InspectorContext: Context<InspectorScrubContextValue>;
var reactForPropColorInput: typeof import("react");
var InspectorContextIconsValue: Record<string, unknown>;
const InspectorContextLimit = 8;
const InspectorContextConstant = 0.9;
var reactForPropertyRow: typeof import("react");
var jsxInspectorContext: typeof import("react/jsx-runtime");
function useInspectorContext(): InspectorScrubContextValue {
  return (0, reactForUseInspectorContext.useContext)(InspectorContext);
}
function getSupportedTool(toolName?: unknown): string | undefined {
  return typeof toolName == "string" &&
    Object.hasOwn(InspectorContextIconsValue, toolName)
    ? toolName
    : undefined;
}
function isToolNameList(items: readonly unknown[]): boolean {
  if (items.length < InspectorContextLimit) return false;
  let index = 0;
  for (let value of items)
    getSupportedTool(value) !== undefined && index++;
  return index >= items.length * InspectorContextConstant;
}
export {
  getSupportedTool,
  InspectorContext,
  InspectorContextConstant,
  InspectorContextDsColorTokensArtboardColorsDesignColorTokensConfig,
  InspectorContextIconsValue,
  InspectorContextLimit,
  isToolNameList,
  jsxInspectorContext,
  reactForUseInspectorContext,
  reactForPropColorInput,
  reactForPropertyRow,
  useInspectorContext,
};
// 保留 install（spec 例外 ① 懒加载：经 load_react、load_react_jsx_runtime 取得 React 运行时命名空间，须在启动注入 React 后执行；并调用 initializeCdsIndex、initializeIconFontMetadata、读取 iconFontMetadata）
export function installEditorInspectorContextPart2(): () => void {
  return () => {
    reactForUseInspectorContext = toModuleNamespace(
      load_react(),
      1,
    );
    InspectorContext = (0, reactForUseInspectorContext.createContext)(
      InspectorContextDsColorTokensArtboardColorsDesignColorTokensConfig,
    );
    reactForPropColorInput = toModuleNamespace(
      load_react(),
      1,
    );
    initializeCdsIndex();
    initializeIconFontMetadata();
    InspectorContextIconsValue = iconFontMetadata.icons;
    reactForPropertyRow = toModuleNamespace(
      load_react(),
      1,
    );
    initializeCdsIndex();
    initializeCdsIndex();
    jsxInspectorContext = toModuleNamespace(
      load_react_jsx_runtime(),
      1,
    );
  };
}
