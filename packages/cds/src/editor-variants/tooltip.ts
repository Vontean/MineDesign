import { designSystemShortcutSpokenLabels } from "./shortcut";

/**
 * 设计系统编辑器使用的 Tooltip 差异参数；设计稿编辑器保持 cds 默认值。
 * 打印时隐藏气泡、提示内快捷键使用固定英文读屏文案是设计系统原有行为。
 */
export const designSystemTooltipVariants = {
  printHidden: true,
  shortcutSpokenLabels: designSystemShortcutSpokenLabels,
  shrinkWrapRejectImprovedLayout: true,
} as const;

/**
 * 设计系统禁用原因提示包裹层的焦点样式。
 * 包裹层带 tabIndex 0，需要焦点环；设计稿编辑器的包裹层没有焦点环。
 */
export const designSystemDisabledReasonWrapperClassName =
  "rounded outline-none focus-visible:outline-hidden [&[data-initial-focus]:focus]:outline-hidden transition-shadow duration-fast focus-visible:shadow-focus [&[data-initial-focus]:focus]:shadow-focus";
