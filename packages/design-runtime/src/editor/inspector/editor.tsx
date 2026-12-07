import { useUiLocale } from '../../ui-locale.ts';
import { uiMessage } from '@minedesign/contracts/ui-messages';
/** Restored application module; prepare first, initialize in original order. */
import type * as ReactTypes from "react";
import { canvasShapeReact as React } from "../../canvas/shape";
import { cn } from "@minedesign/cds/theme/class-names";
import { load_react_jsx_runtime } from "../../dependencies";
import { textContrastContext } from "../accessibility/announcements";
import { utf16SafeSlice } from "../code/unified-diff";
import { isEditablePropMetadata } from "../components/prop-validation";
import { normalizeFontWeight, normalizePixelValue } from "./computed-data";
import type { InspectorContrastGround } from "./computed-data";
import { initializeInspectorLinkPopover, linkPopoverExports } from "./link-popover";
import type { DcLinkPopoverProps, LinkPopoverExports } from "./link-popover";
import { propertySpecifications as propertySpecs } from "./property-schema";
import type { PropertySpecification } from "./property-schema";
import { PropertiesInspectorFieldNameComponentFromSet } from "../properties/inspector-field";
import { HostValue } from "../selection/canvas-selection";
import { toModuleNamespace } from "../../module-helpers";

/** 文字对比度基准的展示数据。 */
export interface InspectorTextContrastGround {
  against: {
    css: string;
    label: string;
  };
  role: string;
  ink: string;
}
/** 面板行的默认标签配置。 */
interface InspectorPropLabelSpecConfig {
  prop: string;
  readonly label: string;
  spec: PropertySpecification;
  value: null;
}
/** 画布对象或元素模型上写标记属性的最小契约。 */
interface InspectorDragModel {
  setAttribute(tid: number, name: string, value: string): void;
}
var jsxInspectorEditor: typeof import("react/jsx-runtime");
var InspectorEditorLazyComponent: ReactTypes.LazyExoticComponent<ReactTypes.ComponentType<DcLinkPopoverProps>>;
const TextListValue = "text:list";
const maxFallbackColorTokens = 12;
const maxArtboardColorTokens = 48;
const noDesignColorTokens: Array<{ name: string; value: string }> = [];
const emptyArtboardColors: string[] = [];
const emptyDefinedVars = new Set();
const toastDedupeWindowMs = 5e3;
const editorStillLoadingMessage = (): string => uiMessage("inspector.editor.editorIsStillLoadingTry");
const maxPastedTextLength = 2 * 1024 * 1024;
const modifierOnlyKeys = new Set([
  "Meta",
  "Control",
  "Shift",
  "Alt",
  "CapsLock",
]);
const pickerInteractionListeners = new Set<() => void>();
const sameTidList = (listA: readonly number[], listB: readonly number[]): boolean =>
  listA.length === listB.length &&
  listA.every(
    (itemA: number, index: number): boolean =>
      itemA === listB[index],
  );
// 调用方传入的是属性元数据表或 undefined，字符串键只用于查找。
const collectEditablePropNames = (metadata?: unknown, excludeInspectorFields: boolean = true): Set<string> =>
  new Set(
    // metadata 缺失时按空对象处理，键只用于查找。
    Object.keys((metadata ?? {}) as Record<string, unknown>).filter(
      (propName: string): boolean =>
        !(
          excludeInspectorFields &&
          PropertiesInspectorFieldNameComponentFromSet.has(propName)
        // 属性名来自上一行的 Object.keys，存在时才取元数据。
        ) && isEditablePropMetadata((metadata as Record<string, unknown> | null | undefined)?.[propName]),
    ),
  );
const inspectorPropertyRowRefKeys = new Set<string>();
const kebabToCamel = (cssProperty: string): string =>
  cssProperty.replace(
    /-([a-z])/g,
    (matchText: string, letter: string): string => letter.toUpperCase(),
  );
const InspectorEditorFontFamilyFontWeightFontSizeSet = new Set([
  "font-family",
  "font-weight",
  "font-size",
  "line-height",
  "letter-spacing",
]);
const contrastAffectingProperties = new Set([
  "color",
  "font-size",
  "font-weight",
  "font",
  "background",
  "background-color",
  "background-image",
  "background-clip",
  "-webkit-background-clip",
  "opacity",
  "filter",
  "backdrop-filter",
  "mix-blend-mode",
]);
var pickerFollowedSelectionKey: string;
var InspectorEditorPropLabelSpecConfig: InspectorPropLabelSpecConfig;
const selectOneElementForPngMessage = (): string => uiMessage("inspector.editor.selectJustOneElementTo");
const selectOneElementForSvgMessage = (): string => uiMessage("inspector.editor.selectJustOneElementTo2");
const contentSizedReason = (): string => uiMessage("inspector.editor.sizedByItsContentDouble");
const inspectorSingleSelectionMessage = (): string => uiMessage("inspector.editor.onePageAtTheFrame");
function markBlockedDragElements(
  model: InspectorDragModel,
  tids?: readonly number[] | null,
  exceptTid?: number,
): void {
  for (let tid of (tids ?? []))
    tid !== exceptTid &&
      model.setAttribute(tid, "data-dc-drag-block", String(tid));
}
function normalizePasteStamp(payload: { stamp?: unknown }): string | null {
  let stamp = payload.stamp;
  return typeof stamp == "string" && stamp.length > 0 && stamp.length <= 64
    ? stamp
    : null;
}
function foreignArtboardPasteContext(payload: { foreignArtboards?: unknown }): { forwarded: number } | undefined {
  let foreignArtboards = payload.foreignArtboards;
  return typeof foreignArtboards == "number" &&
    Number.isFinite(foreignArtboards) &&
    foreignArtboards > 0
    ? {
        forwarded: Math.min(Math.floor(foreignArtboards), 999),
      }
    : undefined;
}
function boundedPasteText(payload: { text?: unknown }): string {
  return typeof payload.text == "string"
    ? utf16SafeSlice(payload.text, maxPastedTextLength)
    : "";
}
function textContrastGround(ground: InspectorContrastGround | null, computed: Record<string, string | undefined>): InspectorTextContrastGround | null {
  if (
    ground === null ||
    computed.backgroundClip === "text" ||
    computed.webkitBackgroundClip === "text"
  )
    return null;
  let fontSize = normalizePixelValue(computed.fontSize),
    fontWeight = normalizeFontWeight(computed.fontWeight);
  return {
    ...textContrastContext(
      ground.behind,
      fontSize === null ? null : parseFloat(fontSize),
      fontWeight === null ? null : parseFloat(fontWeight),
    ),
    ink: ground.ink,
  };
}
function InspectorEmptyState(props: ReactTypes.ComponentPropsWithoutRef<"div">): ReactTypes.JSX.Element {
  useUiLocale();
  return (
    <div
      {...props}
      className={cn(
        "py-7 px-5 text-center text-xs text-secondary leading-normal",
        props.className,
      )}
    />
  );
}
export {
  boundedPasteText,
  foreignArtboardPasteContext,
  maxFallbackColorTokens,
  maxArtboardColorTokens,
  toastDedupeWindowMs,
  sameTidList,
  InspectorEditorFontFamilyFontWeightFontSizeSet,
  noDesignColorTokens,
  emptyArtboardColors,
  collectEditablePropNames,
  editorStillLoadingMessage,
  selectOneElementForPngMessage,
  selectOneElementForSvgMessage,
  contentSizedReason,
  InspectorEditorLazyComponent,
  modifierOnlyKeys,
  InspectorEditorPropLabelSpecConfig,
  kebabToCamel,
  maxPastedTextLength,
  pickerFollowedSelectionKey,
  emptyDefinedVars,
  pickerInteractionListeners,
  inspectorPropertyRowRefKeys,
  contrastAffectingProperties,
  InspectorEmptyState,
  inspectorSingleSelectionMessage,
  jsxInspectorEditor,
  markBlockedDragElements,
  normalizePasteStamp,
  textContrastGround,
  TextListValue,
};
// 保留 install（spec 例外 ① 懒加载：经 load_react_jsx_runtime 取得 React 运行时命名空间，须在启动注入 React 后执行；并调用 initializeInspectorLinkPopover、uiMessage、读取 React、linkPopoverExports 等、访问 window）
export function installEditorInspectorEditor(): () => void {
  return () => {
    jsxInspectorEditor = toModuleNamespace(
      load_react_jsx_runtime(),
      1,
    );
    InspectorEditorLazyComponent = (0, React.lazy)(
      (): Promise<{ default: ReactTypes.ComponentType<DcLinkPopoverProps> }> =>
        Promise.resolve()
          .then(
            () => (
              initializeInspectorLinkPopover(),
              linkPopoverExports
            ),
          )
          .then(
            (linkPopoverModule: LinkPopoverExports): { default: ReactTypes.ComponentType<DcLinkPopoverProps> } => ({
              // 初始化时 defineLiveExports 已注册 DcLinkPopover。
              default: linkPopoverModule.DcLinkPopover!,
            }),
          ),
    );
    if (typeof window !== "undefined") {
      let notifyListeners = (): void =>
        pickerInteractionListeners.forEach(
          (listener: () => void): void => listener(),
        );
      window.addEventListener("pointerdown", notifyListeners, true);
      window.addEventListener(
        "keydown",
        (keyEvent: KeyboardEvent): void => {
          modifierOnlyKeys.has(keyEvent.key) || notifyListeners();
        },
        true,
      );
    }
    pickerFollowedSelectionKey = HostValue + "followed";
    InspectorEditorPropLabelSpecConfig = {
      prop: "background",
      get label() { return uiMessage("inspector.editor.background"); },
      spec: {
        // background 属性规范在安装时必定注册。
        ...propertySpecs.find(
          (propertySpec: PropertySpecification): boolean => propertySpec.prop === "background",
          // background 属性规范在安装时必定注册。
        )!,
        get label() { return uiMessage("inspector.editor.background"); },
      },
      value: null,
    };
  };
}
