/**
 * 设计系统编辑器对共享分段控件的差异取值。
 * 设计稿编辑器保持 cds 默认值；这里的取值只由设计系统调用方传入。
 */
export const designSystemSegmentedControlVariants = {
  /** 包含式分段未选中文字使用次级色。 */
  containedTextClassName: "text-secondary",
  /**
   * 禁用原因提示包裹层需要铺满、定位与焦点样式。
   * 先声明焦点类，再声明圆角，保持与设计系统原类名合并顺序一致的最终半径。
   */
  disabledReasonWrapperClassName:
    "rounded outline-none focus-visible:outline-hidden [&[data-initial-focus]:focus]:outline-hidden transition-shadow duration-fast focus-visible:shadow-focus [&[data-initial-focus]:focus]:shadow-focus h-full relative z-[1] rounded-[calc(var(--cds-radius)-2px)]",
  /** 分段的禁用原因提示与常规提示在打印时隐藏。 */
  tooltipPrintHidden: true,
} as const;
