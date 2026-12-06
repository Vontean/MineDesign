/**
 * 设计系统按钮的填充/焦点类名。
 * Tooltip、Shortcut 与 ShrinkWrap 已迁入共享包 `@minedesign/cds`；
 * 下方转发仅服务尚未迁移的 `ui/buttons.tsx` 与旧调用点的初始化顺序。
 */
import type { ShortcutProps } from "@minedesign/cds/components/shortcut";
import { parseSingleShortcut, Shortcut as CdsShortcut } from "@minedesign/cds/components/shortcut";
import { designSystemShortcutVariants } from "@minedesign/cds/editor-variants/shortcut";
export { initializeComponentsShortcut as initializeShortcuts } from "@minedesign/cds/components/shortcut";
export { useAppleKeyboard } from "@minedesign/cds/components/shortcut";
export { initializeTooltipDisabledReason as initializeDisabledReason } from "@minedesign/cds/tooltip/disabled-reason";
export { useTooltipTrigger as useTooltipsDisabled } from "@minedesign/cds/tooltip/trigger";
export { initializeTooltipTooltip as initializeTooltip } from "@minedesign/cds/tooltip/tooltip";

/** 设计系统快捷键组件保持改造前的英文读屏文案。 */
export function Shortcut(props: ShortcutProps) {
  return <CdsShortcut spokenLabels={designSystemShortcutVariants.spokenLabels} {...props} />;
}

/** 设计系统 aria-keyshortcuts 保持改造前的英文名称。 */
export function shortcutToAriaKeyShortcuts(
  shortcut: string,
  useAppleLabels: boolean,
): string | undefined {
  return parseSingleShortcut(shortcut, useAppleLabels, designSystemShortcutVariants.ariaLabels);
}

export const buttonBackgroundLayerClasses: string = "absolute -z-[1] rounded-[inherit]";
export const buttonFocusClasses: string = "focus-visible:shadow-focus [&[data-initial-focus]:focus]:shadow-focus";
export const dangerButtonFocusClasses: string = "focus-visible:shadow-focus-danger [&[data-initial-focus]:focus]:shadow-focus-danger";
export const buttonFillLayerClasses: string = "absolute inset-0 rounded-[inherit] transition-[background-color,box-shadow,color] duration-fast ease-out group-focus-visible/btn:shadow-[inset_0_0_0_1px_var(--cds-page-bg)] group-[[data-initial-focus]:focus]/btn:shadow-[inset_0_0_0_1px_var(--cds-page-bg)]";
export const buttonBackgroundShadowClasses: string = "cds-btn-squish";
export const buttonJoinedFillClasses: string = "shadow-field group-aria-pressed/btn:shadow-field-pressed group-focus-visible/btn:group-aria-pressed/btn:shadow-[inset_0_0_0_1px_var(--cds-page-bg)]";
export const buttonPressedFillClasses: string = "group-aria-pressed/btn:bg-accent group-hover/btn:group-aria-pressed/btn:bg-accent";
export const secondaryButtonFillClasses: string = "bg-fill-secondary group-hover/btn:bg-fill-secondary-hover group-[[aria-haspopup][aria-expanded=true]]/btn:bg-fill-secondary-hover";
export const buttonSolidInsetClasses: string = "inset-[0.5px]";

export function getButtonBackgroundLayerClasses(layerOptions: {
  joined?: boolean;
  solid?: boolean;
}): string {
  return `${buttonBackgroundLayerClasses} ${!layerOptions.joined && layerOptions.solid ? buttonSolidInsetClasses : "inset-0"} ${layerOptions.joined ? "" : buttonBackgroundShadowClasses}`;
}

/** Tooltip 上下文已由 cds 在模块内创建；旧调用点仍按原时机调用。 */
export function initializeTooltipContext(): void {}

/** 无运行时工作，保留给旧调用点的初始化顺序。 */
export function initializeDisabledReasonDebug(): void {}

/** Tooltip 实现已迁入 cds，启动时无需再登记设计系统侧的 live 导出。 */
export function installUiAvatars(): () => void {
  return () => {};
}
