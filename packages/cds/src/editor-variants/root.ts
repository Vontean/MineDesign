/** 设计系统编辑器的根节点差异参数；设计稿编辑器保持 cds 默认值。 */
export const designSystemCdsRootVariants = {
  /** 设计系统在触屏上按舒适密度渲染。 */
  densityFromCoarsePointer: true,
  /** 设计系统不使用移动端 Sheet，保持不预载。 */
  preloadMobileSheets: false,
} as const;
