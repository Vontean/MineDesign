/** 文本编辑会话：模板编辑、外部导入文字与 SVG 文本编辑共用同一份形状。 */
import type { ImportTextTarget } from "./editor-model";
import type { ReopenedScript, ScriptTextTarget } from "../scripts/editor-picker/text-edit-targets";

/** 编辑中一个字符/光标位置的屏幕几何。 */
export interface GlyphStop {
  x: number;
  y: number;
  ex?: number;
  ey?: number;
  ang: number;
  w: number;
  drawn: boolean;
}

export interface TextEditSession {
  /** 普通编辑时是 HTML 编辑器；SVG 编辑 detach 后短暂指回 SVG 文本元素。 */
  el: HTMLElement | SVGElement;
  tid: number;
  name: string | null;
  scriptTarget?: ScriptTextTarget | null;
  propTarget?: { prop: string; value: string } | null;
  reopen?: ReopenedScript | null;
  origNodes?: Node[];
  startHtml?: string;
  startText?: string | null;
  svg?: SVGTextContentElement;
  svgText?: Text;
  svgPre?: boolean;
  svgWs?: string;
  lastStop?: GlyphStop | null;
  mount?: Element;
  importNode?: Node;
  importText?: string | null;
  importTarget?: ImportTextTarget | null;
  watch?: MutationObserver;
  foreign?: boolean;
  tag?: string;
  lost?: boolean;
}
