import type { Point, Rectangle } from "./geometry";
import type { PaperSizeName } from "./export";
import type { VersionedIndex } from "./storage";
import type { DeviceChromeSettings } from "@minedesign/contracts/device-chrome";
import type { DesignNoteSpec } from "../platform/design-notes";
/** 画板圆角：四角相同时为一个数，否则按左上、右上、右下、左下给四个数。 */
export type ArtboardRadius = number | [number, number, number, number];
export type GuideAlignment = "stretch" | "start" | "center" | "end";
export interface TrackGuide {
  kind: "columns" | "rows";
  count: number | "auto";
  gutter?: number;
  margin?: number;
  align?: GuideAlignment;
  size?: number;
  offset?: number;
  color?: string;
  hidden?: boolean;
}
export interface GridGuide {
  kind: "grid";
  size: number;
  color?: string;
  hidden?: boolean;
}
export type LayoutGuide = TrackGuide | GridGuide;
export interface Artboard extends Rectangle {
  file: string;
  title?: string;
  page?: string;
  is_interactive?: boolean;
  frameless?: boolean;
  expand?: "fill";
  print?: "flow";
  paper?: PaperSizeName;
  guides?: LayoutGuide[];
  radius?: ArtboardRadius;
  deviceChrome?: DeviceChromeSettings;
}
export interface CanvasPage {
  id: string;
  name: string;
}
export type CanvasLaunch =
  | { view: "canvas"; page?: string }
  | { view: "focused"; file: string; page?: string };
/** 标注的 CSS 覆盖：只保留白名单内的属性，值为规范化后的字符串。 */
export type AnnotationCss = Record<string, string>;
export type ArrowHead = "none" | "open" | "filled";
export interface AnnotationCrop {
  zoom: number;
  x: number;
  y: number;
}
export interface AnnotationBase extends Point {
  id: string;
  page?: string;
  rotate?: number;
  /** 颜色名；默认色不写。 */
  color?: string;
  css?: AnnotationCss;
}
/**
 * 文字标注；与默认样式相同的字段不写。
 * 注意：实际数据里普通便签不写 kind、标题为 "title1"，这里的 kind: "note" 与数据不符，
 * 翻转与多选缩放依赖它（见 #92），修复前保持原声明。
 */
export interface NoteAnnotation extends AnnotationBase {
  kind: "note";
  w: number;
  text: string;
  maxW?: number;
  maxH?: number;
  size?: number;
  bold?: boolean;
  italic?: boolean;
  fill?: string;
  spec?: DesignNoteSpec;
}
export interface BoxAnnotation extends AnnotationBase {
  kind: "rect" | "oval";
  w: number;
  h: number;
  flipX?: boolean;
  flipY?: boolean;
}
export interface LineAnnotation extends AnnotationBase {
  kind: "line" | "arrow";
  x2: number;
  y2: number;
  headStart?: ArrowHead;
  headEnd?: "open";
}
export interface ImageAnnotation extends AnnotationBase {
  kind: "image";
  w: number;
  h: number;
  src: string;
  video?: string;
  alt?: string;
  crop?: AnnotationCrop;
  flipX?: boolean;
  flipY?: boolean;
}
export interface PenAnnotation extends AnnotationBase {
  kind: "pen";
  w: number;
  h: number;
  d: string;
}
export type CanvasAnnotation =
  | NoteAnnotation
  | BoxAnnotation
  | LineAnnotation
  | ImageAnnotation
  | PenAnnotation;
/** 元素选区：画板模板名加所选元素的模板序号（tid）列表。 */
export interface SessionSelection {
  readonly name: string;
  readonly tids: number[];
  readonly instances?: number;
}
/** Validated editor model: annotations are an ordered list; artboards contain file names. */
export interface CanvasDocument {
  title?: string;
  artboards: Artboard[];
  annotations: CanvasAnnotation[];
  pages?: CanvasPage[];
  cover?: string;
  launch?: CanvasLaunch;
}
/**
 * canvas.json 解析后的作品元数据（parseCanvasMetadata 的结果、serializeCanvasMetadata 的输入）。
 * 与 CanvasDocument 的区别：没有标注时省略 annotations，并保留设备外框与迁移标记。
 */
export interface CanvasMetadata {
  artboards: Artboard[];
  annotations?: CanvasAnnotation[];
  pages?: CanvasPage[];
  launch?: CanvasLaunch;
  cover?: string;
  migrated?: true;
  deviceChrome?: DeviceChromeSettings;
}
/** Persisted index representation: the codec reconstructs the validated editor model. */
export interface CanvasIndex extends VersionedIndex {
  title?: string;
  boards: Record<string, unknown>;
  order: string[];
  notes: Record<string, unknown>;
  cover?: string;
  launch?: unknown;
  pages?: unknown;
}
/**
 * 画板合并所需的编辑器能力。合并与历史重定基实现在编辑器层，由应用层在创建文档时传入。
 */
export interface BoardMerge {
  /** 三方合并画板 HTML（基准、本地、远端）。 */
  merge(base: string, mine: string, theirs: string): unknown;
  /** 外部改动落地后，让画板的编辑历史以新内容为基准。 */
  rebaseHistory(relativePath: string): void;
  /** 合并冲突中某个属性的可读名称。 */
  describeField(detail: unknown): string;
}
