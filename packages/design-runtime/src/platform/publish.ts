import { uiMessage } from '@minedesign/contracts/ui-messages';
/** Restored application module; prepare first, initialize in original order. */
import type {
  DocumentPublishOptions,
  DocumentPublishResult,
  PublishFailure,
} from "./document-store";
import type { CapabilityGuard } from "./host-capabilities";
import { getCachedHostCapability, hasCapabilityLoader, hasCapabilityMethod, resolveHostCapability } from "./host-capabilities";

/** 归一化后的发布错误；live 是宿主附带的可选说明。 */
interface NormalizedPublishError extends PublishFailure {
  live?: string;
}
interface PublishErrorFields {
  code?: unknown;
  message?: unknown;
  live?: unknown;
  say?: unknown;
}

const publishAuthorizationErrorCodes = [
  "not_writer",
  "not_declared",
  "not_granted",
  "consent_required",
  "capability_disabled",
  "capability_removed",
];
var hasPublishMethod: CapabilityGuard<"publish">;
const publishErrorCodes = new Set([
  "conflict",
  "not_writer",
  "not_declared",
  "too_large",
  "invalid_content",
  "read_only_path",
  "rate_limited",
  "consent_required",
  "upstream_error",
  "not_granted",
  "capability_disabled",
  "capability_removed",
  "transform_error",
]);
function hasCachedPublishCapability(): boolean {
  return hasPublishMethod(getCachedHostCapability("self"));
}
function canRequestPublishCapability(): boolean {
  return hasCachedPublishCapability() || hasCapabilityLoader();
}
function getPublishCapability() {
  return resolveHostCapability("self", hasPublishMethod);
}
function normalizePublishError(
  error?: unknown,
): NormalizedPublishError {
  if (typeof error == "object" && error !== null && "code" in error) {
    // 上面的对象判断与 code 检查保证可按这些可选字段读取。
    let code = (error as PublishErrorFields).code,
      message = (error as PublishErrorFields).message,
      live = (error as PublishErrorFields).live,
      say = (error as PublishErrorFields).say;
    if (typeof code == "string" && publishErrorCodes.has(code))
      return {
        code: code,
        message: typeof message == "string" ? message : code,
        live: typeof live == "string" ? live : undefined,
        ...(typeof say == "string"
          ? {
              say: say,
            }
          : {}),
      };
    if (typeof code == "string")
      return {
        code: "upstream_error",
        message:
          (typeof message == "string" ? message : "publish failed") +
          " (unrecognized code: " +
          code +
          ")",
      };
  }
  return {
    code: "upstream_error",
    message: error instanceof Error ? error.message : String(error),
  };
}
function requirePublishCapability(): (
  files?: string,
  publishOptions?: DocumentPublishOptions,
) => Promise<DocumentPublishResult> {
  if (!canRequestPublishCapability())
    throw new Error(
      // MineDesign: the host global is designHost.
      "window.designHost.self is missing \u2014 this view\u2019s runtime predates the self capability (or this page is running outside a Frame shell and the emulator). Content cannot be saved from here.",
    );
  return async (
    files?: string,
  ): Promise<DocumentPublishResult> => {
    let value = await getPublishCapability();
    if (value === null)
      throw {
        code: "not_granted",
        get message() { return uiMessage("canvas.publish.theSelfCapabilityIsNotAvailableToThisView"); },
      };
    // 宿主 self.publish 的返回值就是文档发布结果。
    return value.publish(files) as Promise<DocumentPublishResult>;
  };
}
export {
  canRequestPublishCapability,
  getPublishCapability,
  hasCachedPublishCapability,
  hasPublishMethod,
  normalizePublishError,
  publishAuthorizationErrorCodes,
  publishErrorCodes,
  requirePublishCapability,
};
// 保留 install（spec 例外 ③ 跨模块调用：调用 host-capabilities 的 hasCapabilityMethod 生成能力判断）
export function installPlatformPublish(): () => void {
  return () => {
    hasPublishMethod = hasCapabilityMethod("publish");
  };
}
