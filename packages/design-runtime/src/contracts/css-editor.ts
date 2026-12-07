/** 编辑器 CSS 解析结果的共享数据形状；只含类型。 */

/** parseCssNumber 的返回值：数值与单位。 */
export interface ParsedCssNumberValue {
  value: number;
  unit: string;
}

/** 变换状态里单个轴的数值与单位。 */
export interface CssNumberValue {
  value: number;
  unit: string;
}

/** 解析后的 transform 状态。 */
export interface CssTransformState {
  x: CssNumberValue;
  y: CssNumberValue;
  rotate: CssNumberValue;
  scaleX: number;
  scaleY: number;
}

/** 序列化 transform 时可接受的输入（单位可省略）。 */
export interface CssTransformInput {
  x: { value: number; unit?: string };
  y: { value: number; unit?: string };
  rotate: { value: number; unit?: string };
  scaleX: number;
  scaleY: number;
}
