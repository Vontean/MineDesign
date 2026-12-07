import { projectFilesystem } from "../platform/file-content";
import { markLocalFileChange } from "../editor/model/file-echoes";
import { uploadVideo, videoUploadFailureMessage } from "../editor/media/video-upload";
import { healthReporter } from "../platform/health-and-analytics";
import { blobAssetPathPattern, classifyUploadResult, isBlobAssetUrl, uploadImageWithFallback } from "../platform/image-upload";

/** 上传成功：图片已经存进素材库。 */
export interface StoredDesignFile {
  /** 显示名（无扩展名）。 */
  relName: string;
  /** 项目内相对路径。 */
  relPath: string;
  /** 写文件时用的基础名。 */
  base: string;
  /** 可放进标记里的地址（素材库地址或 ./文件名）。 */
  src: string;
}

/** 视频上传结果：被拒时带文案与是否可重试。 */
export type DesignVideoUpload =
  | { refused: string; repeats: boolean }
  | { src: string };

/** 视频探测结果的必要字段。 */
export interface ProbedVideo {
  width: number;
  height: number;
  duration: number;
  blob?: Blob;
}

type PublishNoticeHandler = (reason: string) => void;

/** 视频上传的原始结果（宿主能力返回 blob，或带原因的拒绝）。 */
type VideoUploadResult =
  | { kind: "blob"; src: string; width: number; height: number; duration: number }
  | { kind: "refused"; reason: string };

// video-upload 的恢复签名把 File 写成了 string；这里只收窄调用边界。
const uploadVideoFile = uploadVideo as unknown as (
  file: File,
  options: { probed: ProbedVideo },
) => Promise<VideoUploadResult>;

let fallbackNoticeHandler: PublishNoticeHandler | null = null;
let fallbackNoticeShown = false;
const dataImagePattern = /^data:image\/([a-z0-9.+-]+);base64,/i;
const retryableVideoRefusals = new Set([
  "quota_or_state", "rate_limited", "store_unavailable", "unavailable",
  "not_granted", "capability_disabled", "capability_removed",
]);

/** 写入项目文件；支持版本化写时用 create-assert，冲突返回 exists。 */
async function writeVersionedProjectFile(
  path: string,
  content: string,
  writeOptions?: { encoding?: "base64" | "utf8" },
): Promise<"unversioned" | "created" | "exists"> {
  if (!projectFilesystem.writeFileVersioned) {
    await projectFilesystem.writeFile(
      path,
      content,
      writeOptions?.encoding,
    );
    return "unversioned";
  }
  try {
    await projectFilesystem.writeFileVersioned(path, content, {
      encoding: writeOptions?.encoding,
      baseline: {
        occToken: 0n,
      },
      conflictPolicy: "fail",
    });
    return "created";
  } catch (error: unknown) {
    const code = typeof error === "object" && error !== null && "code" in error
      ? (error as { code?: unknown }).code
      : undefined;
    if (code === 10) {
      console.warn("[occ] create-assert collision:", path);
      return "exists";
    }
    throw error;
  }
}

/** 素材库不可用时提示一次。 */
function setFilePublishHandler(handler: PublishNoticeHandler | null): void {
  fallbackNoticeHandler = handler;
}

/**
 * 上传图片到当前作品：优先素材库，失败时退回 base64 写入项目目录。
 * designDir 是项目根（"appifact"），subfolder 为可选子目录。
 */
async function uploadDesignFile(
  designDir: string,
  subfolder: string | null,
  file: File,
): Promise<StoredDesignFile> {
  const baseName =
      (file.name.replace(/\.[^.]*$/, "") || "image")
        .toLowerCase()
        .replace(/[^a-z0-9_-]+/g, "-")
        .replace(/^-+/, "")
        .slice(0, 40) || "image";
  const uploadResult = await uploadImageWithFallback(file, {});
  const uploadHealth: string[] | null = classifyUploadResult(uploadResult);
  uploadHealth && healthReporter.report(...uploadHealth);
  if (uploadResult.kind === "blob")
    return {
      relName: uploadResult.src,
      relPath: uploadResult.src,
      base: baseName,
      src: uploadResult.src,
    };
  if (!fallbackNoticeShown) {
    fallbackNoticeShown = true;
    fallbackNoticeHandler?.(uploadResult.reason);
  }
  const dataUrlMatch = dataImagePattern.exec(uploadResult.src);
  if (dataUrlMatch === null) throw new Error("could not encode the image");
  const mimeSubtype = dataUrlMatch[1].toLowerCase();
  const extension =
      mimeSubtype === "jpeg"
        ? "jpg"
        : mimeSubtype === "svg+xml"
          ? "svg"
          : mimeSubtype.replace(/[^a-z0-9]/g, "") || "png";
  const base64Data = uploadResult.src.slice(dataUrlMatch[0].length);
  const makeFileName = (suffix: string): string =>
      `${baseName}-${Date.now().toString(36)}${suffix}.${extension}`;
  let fileName = makeFileName(`-${Math.random().toString(36).slice(2, 6)}`);
  let relPath = subfolder ? `${subfolder}/${fileName}` : fileName;
  if (
    (await writeVersionedProjectFile(`${designDir}/${relPath}`, base64Data, {
      encoding: "base64",
    })) === "exists" &&
    ((fileName = makeFileName(`-${Math.random().toString(36).slice(2, 6)}`)),
    (relPath = subfolder ? `${subfolder}/${fileName}` : fileName),
    (await writeVersionedProjectFile(`${designDir}/${relPath}`, base64Data, {
      encoding: "base64",
    })) === "exists")
  )
    throw new Error(`upload target already exists: ${relPath}`);
  markLocalFileChange(designDir, relPath);
  return {
    relName: fileName,
    relPath: relPath,
    base: baseName,
    src: "./" + fileName,
  };
}

/** 上传视频；被拒时返回可显示的失败文案和是否值得重试。 */
async function uploadDesignVideo(
  file: File,
  probedMeta: ProbedVideo,
): Promise<DesignVideoUpload> {
  const uploadResult = await uploadVideoFile(file, {
      probed: probedMeta,
    });
  const uploadHealth: string[] | null = classifyUploadResult(uploadResult);
  uploadHealth && healthReporter.report(...uploadHealth);
  return uploadResult.kind === "refused"
    ? {
        refused: videoUploadFailureMessage(uploadResult.reason),
        repeats:
          retryableVideoRefusals.has(
            uploadResult.reason,
          ),
      }
    : isBlobAssetUrl(uploadResult.src)
      ? {
          src:
            blobAssetPathPattern.test(uploadResult.src) &&
            !uploadResult.src.startsWith("/")
              ? "/" + uploadResult.src
              : uploadResult.src,
        }
      : {
          refused: videoUploadFailureMessage("bad_result"),
          repeats: false,
        };
}
export { setFilePublishHandler, uploadDesignFile, uploadDesignVideo, writeVersionedProjectFile };

export function resetCanvasFileUploads(): void {
  fallbackNoticeHandler = null;
  fallbackNoticeShown = false;
}
