/** 取色与对比度计算共用的颜色形状；只含类型，避免运行期依赖。 */

/** 0–1 之间的 RGBA 颜色。 */
export interface RgbaColor {
  r: number;
  g: number;
  b: number;
  a: number;
}

/** 0–1 之间的 HSVA 颜色。 */
export interface HsvaColor {
  h: number;
  s: number;
  v: number;
  a: number;
}

/** 对比度底色：CSS 颜色与读屏用的名称。 */
export interface ContrastGround {
  css: string;
  label: string;
}

/** 对比度的判定角色，决定最低比值。 */
export type ContrastRole = "text" | "largeText" | "graphic";

/** 单个底色的对比度结果。 */
export interface ContrastResult {
  ground: ContrastGround;
  ratio: number;
  min: number;
  passes: boolean;
}

/** 送给读屏与提示文字的对比度摘要。 */
export interface ContrastSummary {
  worst: ContrastResult;
  title: string;
  sentence: string;
  spoken: string;
}

/** 可读色阶建议：映射后的颜色与最差底色结果。 */
export interface ReadableShade {
  rgba: RgbaColor;
  css: string;
  ground: ContrastGround;
  ratio: number;
}

/** 对比度句子的公共部分。 */
export interface ContrastSentenceState {
  passes: boolean;
  ratio: string | number;
  ground: string;
  min: string | number;
}

/** 详细句子还列出失败的底色名称。 */
export interface DetailedContrastState extends ContrastSentenceState {
  alsoFailing?: string[];
  alsoPassing?: number;
}

/** 摘要句子只给出失败底色数量。 */
export interface SummarizedContrastState extends ContrastSentenceState {
  alsoFailing?: number;
  alsoPassing?: number;
}
