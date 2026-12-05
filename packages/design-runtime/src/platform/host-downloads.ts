import { useEffect, useState } from "react";
import { capabilityMetaName } from "./document-compilation";
import { capabilityTimeoutMs, getCachedHostCapability, hasCapabilityLoader, hasCapabilityMethod, requestHostCapability, resolveHostCapability } from "./host-capabilities";

/** 交给宿主保存的内容：Blob，或可转成字节的数据。 */
export type HostSaveData = Blob | ArrayBuffer | ArrayLike<number>;

/** 宿主保存的结果；`code` 是宿主给的错误码（成功时为空串）。 */
export interface HostSaveResult {
  outcome: "saved" | "withheld" | "unsupported" | "declined";
  code: string;
}

/** 宿主不提供下载时给用户的提示。 */
export const downloadsWithheldMessage = "Downloads aren't available to you for this artifact.";

// MineDesign: the original hands the host at most 16 MB. MineDesign saves to disk instead of sending, so a file may be as large as a
// design's own files (256 MB, docs/design/canvas §2); the save bridge allows 512 MB (SAVE_FILE_MAX_BYTES).
/** 单个导出文件的字节上限。 */
export const maxExportFileBytes = 256 * 1024 * 1024;

/** 文件名里要去掉的不可见与控制字符。 */
export const ignorableFileNameChars =
  /[\p{Cf}\p{Cs}\p{Zl}\p{Zp}\p{Default_Ignorable_Code_Point}⠀￼\u{13441}\u{13442}\u{1D159}\u0000-\u001F\u007F-\u009F]/gu;

const imageAndTextExtensions = new Set(["gif", "png", "jpg", "jpeg", "webp", "mp4", "webm", "txt", "json", "md"]);
const documentExtensions = new Set(["docx", "pptx", "epub", "csv", "ttf", "html", "svg", "pdf", "xlsx", "zip"]);

const hasSaveMethod = hasCapabilityMethod("save");

/** 宿主允许保存的文件名：去掉不可见字符与结尾空白后，扩展名在宿主白名单内。 */
export function isSavableDownloadName(fileName: string): boolean {
  const value = fileName
    .replace(ignorableFileNameChars, "")
    .replace(/(^|[\s.])\p{M}+/gu, "$1")
    .replace(/[\s.]+$/, "");
  const extensionIndex = value.lastIndexOf(".");
  const extension = extensionIndex === -1 ? "" : value.slice(extensionIndex + 1).toLowerCase();
  return imageAndTextExtensions.has(extension) || documentExtensions.has(extension);
}

/** 宿主已提供保存方法，或能按需加载下载能力。 */
export function hasDownloadCapability(): boolean {
  return hasSaveMethod(getCachedHostCapability("downloads")) || hasCapabilityLoader();
}

/** 页面声明了 downloads 能力（meta 里的能力表含 downloads）。 */
export function downloadsCapabilityDeclared(): boolean {
  if (typeof document === "undefined") return false;
  const value = document.querySelector('meta[name="' + capabilityMetaName + '"]')?.getAttribute("content");
  if (value == null) return false;
  try {
    const capabilities: unknown = JSON.parse(value);
    return typeof capabilities == "object" && capabilities !== null && Object.hasOwn(capabilities, "downloads");
  } catch {
    return false;
  }
}

/**
 * 宿主是否拒绝提供下载：页面声明了 downloads 能力，但宿主在限定时间内回应为不可用。
 * 没有加载器、没声明或出错都按"没拒绝"处理。
 */
export async function downloadsWithheld(timeoutMs: number = capabilityTimeoutMs): Promise<boolean> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    if (!hasCapabilityLoader() || !downloadsCapabilityDeclared()) return false;
    const timeout = new Promise<undefined>((resolve) => (timer = setTimeout(resolve, timeoutMs, undefined)));
    return (await Promise.race([requestHostCapability("downloads"), timeout])) === null;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

let lastDownloadsWithheld: boolean | undefined;

/** 界面用：宿主是否拒绝下载。首次渲染沿用上一次查询的结果，查询完成后更新。 */
export function useDownloadsWithheld(): boolean | undefined {
  const [value, setWithheld] = useState(lastDownloadsWithheld);
  useEffect(() => {
    let active = true;
    void downloadsWithheld().then((isWithheld) => {
      lastDownloadsWithheld = isWithheld;
      active && setWithheld(isWithheld);
    });
    return () => {
      active = false;
    };
  }, []);
  return value;
}

function downloadErrorCode(error: unknown): string {
  if (typeof error == "object" && error !== null && "code" in error) {
    const code = error.code;
    if (typeof code == "string") return code;
  }
  return "";
}

/**
 * 把文件交给宿主保存。
 * 返回 `saved`；宿主拒绝下载为 `withheld`；没有可用的保存方法为 `unsupported`（code `no_shell_save`）；
 * 用户取消为 `declined`；其余保存失败为 `unsupported` 并带宿主错误码。不抛出。
 * `options.request` 是宿主发起导出时给的请求 id，保存时带回。
 */
export async function saveThroughHost(
  data: HostSaveData,
  filename: string,
  options: { request?: string } = {},
): Promise<HostSaveResult> {
  if (await downloadsWithheld()) return { outcome: "withheld", code: "withheld" };
  const capability = await resolveHostCapability("downloads", hasSaveMethod);
  if (capability === null) return { outcome: "unsupported", code: "no_shell_save" };
  try {
    const buffer = data instanceof Blob ? data : new Uint8Array(data).buffer;
    await capability.save(
      options.request === undefined ? { filename, data: buffer } : { filename, data: buffer, request: options.request },
    );
    return { outcome: "saved", code: "" };
  } catch (error: unknown) {
    const errorCode = downloadErrorCode(error);
    return { outcome: errorCode === "declined" ? "declined" : "unsupported", code: errorCode };
  }
}
