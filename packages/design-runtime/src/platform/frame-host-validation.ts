import { load_react } from "../dependencies";
import { toModuleNamespace } from "../module-helpers";

export const hostSaveActionId = "save_now";
export const hostFindActionId = "open_find";
export const exportFormatPattern = /^[a-z0-9]{1,8}$/;
export const normalizeExportWindowMs = (
  durationMs?: unknown,
): number | undefined =>
  typeof durationMs == "number" &&
  Number.isSafeInteger(durationMs) &&
  durationMs > 5e3 &&
  durationMs <= 15 * 6e4
    ? durationMs
    : undefined;
export const maxExportFormats = 8;
export const exportVariantIdPattern = /^[a-z][a-z0-9_-]{0,31}$/;
export const maxExportVariants = 8;
export const exportRequestIdPattern = /^[A-Za-z0-9_-]{16,64}$/;
export const exportDestinationIdPattern = /^[a-z][a-z0-9_-]{0,31}$/;
export const maxExportDestinations = 8;
export const maxFooterInset = 9999;
export const footerGroundColorPattern = /^#[0-9a-f]{6}$/;
export let hostReact: typeof import("react");

/** 宿主操作与导出注册共用的消息验证规则。 */
// 保留 install（spec 例外 ① 懒加载：hostReact 经 load_react 取得 React 命名空间，须在启动注入 React 后执行）
export function installFrameHostValidation(): () => void {
  return () => {
    hostReact = toModuleNamespace(
      load_react(),
      1,
    );
  };
}
