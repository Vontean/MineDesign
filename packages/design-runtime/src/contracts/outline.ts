/** 大纲面板共享的数据形状；只含类型，避免运行期依赖。 */
import type { Dispatch, SetStateAction } from "react";
import type { OutlineEntry } from "./editor-model";

/**
 * 大纲里可选的一个对象（批注）行。
 * kind 供 uiNodeLabel 的签名读取；运行时行数据没有 kind，label 总是直接显示。
 */
export interface OutlineObjectRow {
  id: string;
  label: string;
  glyph: string;
  kind: string;
  detail?: string;
  detailTitle?: string;
}

/** 大纲面板的画板行；kind 供 uiNodeLabel 的签名读取，运行时同样没有。 */
export interface OutlineArtboardRow {
  file: string;
  label: string;
  kind: string;
}

/** 大纲滚动到的一项。 */
export interface OutlineReveal {
  path: string;
  row: string;
}

/** 大纲键盘光标；refocusAt 是请求重新聚焦的时间戳。 */
export interface OutlineCursor {
  key: string | null;
  refocusAt: number;
}

/** 面板滚动位置的 ref。 */
export interface OutlineScrollState {
  current: number;
}

/** 菜单来源项：画布与元素右键菜单共用的宽松形状。 */
export interface OutlineMenuSourceItem {
  label: string;
  hotkey?: string;
  disabled?: boolean;
  disabledReason?: string;
  separatorBefore?: boolean;
  danger?: boolean;
  onClick?: () => void;
}

/** 转给菜单组件的一行。 */
export interface OutlineMenuEntry {
  label: string;
  shortcut?: string;
  disabled?: boolean | undefined;
  disabledReason?: string | undefined;
  separatorBefore?: boolean | undefined;
  variant?: "danger" | undefined;
  onSelect?: (() => void) | undefined;
}

/** 大纲行图标：内置图标名或自定义路径。 */
export interface OutlineGlyphIcon {
  name?: string;
  custom?: {
    viewBox: number | string;
    paths: readonly (string | { d: string; strokeWidth: number })[];
  };
}

/** 打开中的右键菜单。 */
export interface OutlineContextMenuState {
  x: number;
  y: number;
  keyboard: boolean;
  items: OutlineMenuEntry[];
  label: string;
}

/** 指令状态：指示元素上的 sc-if / sc-for 当前取值。 */
export interface OutlineDirectiveEntry {
  on?: boolean;
  count?: number;
}

/** 大纲里的一行。对象行的 file / tid 运行时为 null，使用前都有 == null 判断。 */
export interface OutlineRow {
  key: string;
  level: number;
  parentKey: string | null;
  file: string | null;
  tid: number | null;
  object?: string;
  expandable: boolean;
  open: boolean;
}

/** 大纲面板的 props；回调都由编辑会话提供，这里只声明面板用到的形状。 */
export interface DcOutlineProps {
  nodes: OutlineEntry[];
  selectedTids: number[];
  onSelect(tid: number, isMultiSelect: boolean, source?: string): void;
  onHover(tid: number | null): void;
  onToggleHidden?: (tid: number, hidden: boolean) => void;
  onMove?: (movedTid: number, targetTid: number, position: string) => void;
  onRename?: (tid: number, name: string) => void;
  closeRenameOn: number;
  contextActions?: (tid: string | number) => OutlineMenuSourceItem[];
  directiveState?: Record<number, OutlineDirectiveEntry>;
  fill?: boolean;
  artboards?: OutlineArtboards;
}

/** 一行在树里的位置。 */
export interface OutlineRowPosition {
  index: number;
  count: number;
}

/** React state 元组。 */
export type State<T> = [T, Dispatch<SetStateAction<T>>];

/** 画布传进大纲面板的画板状态。 */
export interface OutlineArtboards {
  focused: string;
  rows: OutlineArtboardRow[];
  objects: OutlineObjectRow[];
  selected: Set<string>;
  selectedObjects: Set<string>;
  selectedIn: Record<string, number[]>;
  open: Set<string>;
  /** 每个文件的层树；读不出内容时画布会存 null，使用前都有 != null 判断。 */
  trees: Record<string, OutlineEntry[]>;
  expanded: Record<string, Set<number> | undefined>;
  scroll: OutlineScrollState;
  cursor: OutlineCursor;
  revealed: OutlineReveal;
  cover?: string | null;
  renaming?: string | null;
  components?: Set<string>;
  contextActions?: (subject: string) => OutlineMenuSourceItem[];
  objectContextActions?: (id: string) => OutlineMenuSourceItem[];
  onRename?: (file: string, newName?: string | null) => void;
  onFocus(file: string): void;
  onSelectIn(file: string, tid: number): void;
  onToggleOpen(file: string, isOpen: boolean): void;
  onToggleSelected(file: string): void;
  onSelectObject(id: string, isToggle: boolean): void;
  onExpandedChange(file: string, isExpanded: Set<number>): void;
}
