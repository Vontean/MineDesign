/** 设计系统编辑器使用的 Collapsible 差异取值；设计稿编辑器保持 cds 默认值。 */
export const designSystemCollapsibleVariants = {
  /** 折叠箭头随文档方向翻转。 */
  caretClassName: "rtl:rotate-180",
  /** 高度过渡时裁切溢出并观测 data-animating。 */
  clipDuringTransition: true,
  /** hidden="until-found" 面板在浏览器找回前恢复内联样式。 */
  recoverHiddenUntilFound: true,
} as const;
