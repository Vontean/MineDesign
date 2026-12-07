/** 画板脚本 editor-picker 内部状态与宿主窗口扩展的共享类型。 */

/** 发回编辑器的选择器消息；字段由各调用点决定。 */
export type PickerOutboundMessage = { type: string } & Record<string, unknown>;

/** 组件导入描述。 */
export interface ComponentImportDescriptor {
  kind: "canvas" | "system" | "module";
  ref: string;
  name: string;
  scope?: string;
}

/** 指向元素或事件的悬停输入。 */
export interface PickerHitInput {
  clientX?: number;
  clientY?: number;
  nodeType?: number;
  target?: EventTarget | null;
}

/** 按下后尚未开始拖动的候选。 */
export interface PickerPendingDrag {
  el: HTMLElement | SVGElement;
  tid: number;
  name: string | null;
  x: number;
  y: number;
}

/** 鼠标事件与宿主合成的移动事件共同的字段。 */
export interface PickerPointerEvent {
  type: string;
  clientX: number;
  clientY: number;
  buttons: number;
  button: number;
  altKey: boolean;
  ctrlKey: boolean;
  metaKey: boolean;
  shiftKey: boolean;
  target: EventTarget | null;
  isTrusted?: boolean;
  pointerType?: string;
  preventDefault(): void;
  stopPropagation(): void;
}

/** 恢复布局尺寸需要的起始状态。 */
export interface PickerResizeState {
  startW: number;
  startH: number;
  startLines: Pick<CSSStyleDeclaration, "gridRowStart" | "gridRowEnd" | "gridColumnStart" | "gridColumnEnd">;
}

/** 预览脚本调试计数。 */
export interface PickerDebugState {
  clicks?: number;
  lastEvents?: unknown[];
  enabled?: boolean;
  tool?: string;
  suppressClick?: boolean;
  editing?: boolean;
}

/** 幻灯片切换事件 detail。 */
export interface PickerSlideDetail {
  reason?: string;
  index?: number;
  previousIndex?: number;
  slide?: Element | null;
}

import type { ImportTextTarget } from "./editor-model";

/** 文本可编辑模板的更新输入。 */
export interface PickerTextTemplate {
  tid: number;
  seed?: string | null;
}

/** 文本脚本目标。 */
export interface PickerScriptTarget {
  tid: number;
  targets: ImportTextTarget[];
}

declare global {
  interface Window {
    __dcEditorPicker?: unknown;
    __dcAnnotatedTemplate?: (name?: string) => unknown;
    __dcEditorDebug?: PickerDebugState;
    __dcRootName?: () => string | null;
    __dcTemplateSource?: (name: string) => string | null;
    __dcUpdate?: (name: string, kind: "html", content: string, streaming: boolean) => void;
  }
}
