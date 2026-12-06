/** 像素换算为按根字号缩放的 rem；独立为叶子模块，避免图标顶层求值时读到未初始化的模块。 */
export const rootRemScaleProperty = "--cds-rem-scale";

export const scaleCssPixels = (pixels: number): string =>
  `calc(${pixels / 16}rem * var(${rootRemScaleProperty}, 1))`;
