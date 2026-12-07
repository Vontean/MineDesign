import { uiMessage } from '@minedesign/contracts/ui-messages';
/** Restored application module; prepare first, initialize in original order. */
import { getAssetsCapability, isBlobAssetUrl, normalizeUploadedAsset, type UploadedAsset } from "../../platform/image-upload";

/** 视频探测得到的尺寸与时长。 */
export interface VideoMetadata {
  width: number;
  height: number;
  duration: number;
}

/** 探测视频：inspect 在元数据或指定帧可用时产出结果，超时与不可播放返回字符串原因。 */
type VideoInspect<T> = (video: HTMLVideoElement) => T | Promise<T>;

/** 取探测用的跳转秒数。 */
type VideoSeekTime = (video: HTMLVideoElement) => number;

/** 截帧结果：JPEG blob 加原始尺寸与时长。 */
export interface VideoPoster extends VideoMetadata {
  blob: Blob;
}

interface VideoPosterOptions {
  at?: number;
  timeoutMs?: number;
  maxEdge?: number;
}

interface VideoUploadOptions {
  probed?: VideoMetadata | string;
  probe?: (file: File) => Promise<VideoMetadata | string>;
}

/** 上传结果：宿主返回的 blob 资产，或带原因的拒绝。 */
type VideoUploadResult =
  | { kind: "refused"; reason: string }
  | ({ kind: "blob" } & UploadedAsset & VideoMetadata);

const allowedVideoMimeTypes: string[] = ["video/mp4", "video/webm"];
const maxVideoBytes: number = 20 * 1024 * 1024;
const quicktimeMimeType: string = "video/quicktime";
const acceptedVideoTypes: string = "video/mp4,video/webm,video/quicktime,.mov";
const darkFrameLuminanceThreshold: number = 8;
const videoReactProps = {
  autoPlay: true,
  loop: true,
  muted: true,
  playsInline: true,
};
const videoHtmlAttributes: Record<string, string> = {
  autoplay: "autoplay",
  loop: "loop",
  muted: "muted",
  playsinline: "playsinline",
};
const escapeHtmlAttribute = (text: string): string =>
  text
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;");
function videoMimeType(file: string | Blob): string {
  // 调用处实际传入的都是文件对象；保持原实现直接读取 type。
  let declaredType = ((file as File).type.split(";")[0] ?? "").trim().toLowerCase();
  // 同上：调用处传的是文件对象，按 File 读取 name。
  return declaredType === "" && /\.mov$/i.test((file as File).name ?? "")
    ? quicktimeMimeType
    : declaredType;
}
function isVideoFile(file: string | Blob): boolean {
  return videoMimeType(file).startsWith("video/");
}
function videoUploadRefusal(file: File): "unsupported_type" | "too_large" | null {
  let mimeType = videoMimeType(file);
  return mimeType !== quicktimeMimeType &&
    !allowedVideoMimeTypes.includes(mimeType)
    ? "unsupported_type"
    : file.size > maxVideoBytes
      ? "too_large"
      : null;
}
async function sniffQuicktimeFormat(file: File): Promise<string | null> {
  let mimeType = videoMimeType(file);
  if (mimeType !== quicktimeMimeType) return mimeType;
  let header = new Uint8Array(
    await file.slice(0, 12).arrayBuffer(),
  );
  return header.length === 12 &&
    String.fromCharCode(...header.subarray(4, 8)) === "ftyp"
    ? "video/mp4"
    : null;
}
async function normalizeQuicktimeUpload(
  file: File,
  timeoutMs: number = 8e3,
): Promise<{ type: string } | "probe_timeout" | "old_quicktime"> {
  if (videoMimeType(file) !== quicktimeMimeType)
    return {
      type: videoMimeType(file),
    };
  let clearProbeTimer = (): void => {},
    timeoutPromise = new Promise<void>((resolveTimeout: () => void): void => {
      let timerId = setTimeout(resolveTimeout, timeoutMs);
      clearProbeTimer = (): void => clearTimeout(timerId);
    });
  try {
    let format = await Promise.race([
      sniffQuicktimeFormat(file),
      timeoutPromise,
    ]);
    return format === undefined
      ? "probe_timeout"
      : format === null
        ? "old_quicktime"
        : {
            type: format,
          };
  } catch {
    return "probe_timeout";
  } finally {
    clearProbeTimer();
  }
}
function withVideoProbe<T>(
  file: File,
  timeoutMs: number | undefined,
  inspect: VideoInspect<T>,
  seekTime?: VideoSeekTime,
): Promise<T | string> {
  return videoMimeType(file) !== quicktimeMimeType
    ? probeVideoElement(file, timeoutMs, inspect, seekTime)
    : normalizeQuicktimeUpload(file, timeoutMs).then(
        (normalized): T | string | Promise<T | string> =>
          typeof normalized == "string"
            ? normalized
            : probeVideoElement(file, timeoutMs, inspect, seekTime),
      );
}
function probeVideoElement<T>(
  file: File,
  timeoutMs: number | undefined,
  inspect: VideoInspect<T>,
  seekTime?: VideoSeekTime,
): Promise<T | string> {
  return new Promise((resolve: (outcome: T | string) => void): void => {
    let objectUrl = URL.createObjectURL(file),
      video = document.createElement("video"),
      isSettled = false,
      settle = (outcome: T | string): void => {
        isSettled ||
          ((isSettled = true),
          clearTimeout(timeoutId),
          video.removeAttribute("src"),
          video.load(),
          URL.revokeObjectURL(objectUrl),
          resolve(outcome));
      },
      timeoutId = setTimeout(
        (): void => settle("probe_timeout"),
        timeoutMs,
      ),
      isInspecting = false,
      inspectVideo = (): void => {
        isInspecting ||
          isSettled ||
          ((isInspecting = true),
          Promise.resolve()
            .then((): T | Promise<T> => inspect(video))
            .then(settle, (): void => settle("probe_timeout")));
      };
    video.muted = true;
    video.playsInline = true;
    video.preload = "auto";
    video.onerror = (): void => settle("unplayable");
    seekTime
      ? ((video.onloadeddata = (): void => {
          let seekTarget = seekTime(video);
          Number.isFinite(seekTarget) && seekTarget > 0
            ? (video.currentTime = seekTarget)
            : inspectVideo();
        }),
        (video.onseeked = inspectVideo))
      : (video.onloadedmetadata = inspectVideo);
    video.src = objectUrl;
  });
}
function videoMetadata(video: HTMLVideoElement): VideoMetadata | "unplayable" {
  return video.videoWidth > 0 && video.videoHeight > 0
    ? {
        width: video.videoWidth,
        height: video.videoHeight,
        duration: Number.isFinite(video.duration) ? video.duration : 0,
      }
    : "unplayable";
}
function probeVideoFile(file: File, timeoutMs: number = 6e3): Promise<VideoMetadata | string> {
  return withVideoProbe(file, timeoutMs, videoMetadata);
}
function videoFrameLuminance(video: HTMLVideoElement): number {
  try {
    let canvas = document.createElement("canvas");
    canvas.width = 32;
    canvas.height = 18;
    let context2d = canvas.getContext("2d");
    if (context2d === null) return 255;
    context2d.drawImage(video, 0, 0, 32, 18);
    let data = context2d.getImageData(0, 0, 32, 18).data,
      luminanceSum = 0;
    for (let offset = 0; offset < data.length; offset += 4)
      luminanceSum +=
        0.2126 * (data[offset] ?? 0) +
        0.7152 * (data[offset + 1] ?? 0) +
        0.0722 * (data[offset + 2] ?? 0);
    return luminanceSum / (data.length / 4);
  } catch {
    return 255;
  }
}
function captureVideoPoster(
  file: File,
  posterOptions: VideoPosterOptions = {},
): Promise<VideoPoster | string> {
  let getSeekTime = (video: HTMLVideoElement): number =>
    posterOptions.at ??
    (Number.isFinite(video.duration) && video.duration > 0
      ? Math.min(0.1, video.duration / 2)
      : 0);
  return withVideoProbe(
    file,
    posterOptions.timeoutMs ?? 8e3,
    async (video: HTMLVideoElement): Promise<VideoPoster | string> => {
      let metadata = videoMetadata(video);
      if (typeof metadata == "string") return metadata;
      let targetTime = Math.min(1, metadata.duration / 2);
      posterOptions.at === undefined &&
        targetTime > video.currentTime &&
        videoFrameLuminance(video) < darkFrameLuminanceThreshold &&
        (await new Promise<void>((resolve: () => void): void => {
          video.onseeked = (): void => resolve();
          video.currentTime = targetTime;
        }));
      let scale = Math.min(
          1,
          (posterOptions.maxEdge ?? 1920) / Math.max(metadata.width, metadata.height),
        ),
        canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(metadata.width * scale));
      canvas.height = Math.max(1, Math.round(metadata.height * scale));
      let context2d = canvas.getContext("2d");
      if (context2d === null) return "probe_timeout";
      context2d.drawImage(video, 0, 0, canvas.width, canvas.height);
      let blob: Blob | null = await new Promise(
        (resolve: (blob: Blob | null) => void): void =>
          canvas.toBlob(resolve, "image/jpeg", 0.85),
      );
      return blob === null
        ? "probe_timeout"
        : {
            blob: blob,
            ...metadata,
          };
    },
    getSeekTime,
  );
}
async function uploadVideo(
  file: File,
  uploadOptions: VideoUploadOptions = {},
): Promise<VideoUploadResult> {
  let refused = (reason: string): VideoUploadResult => ({
      kind: "refused",
      reason: reason,
    }),
    refusal = videoUploadRefusal(file);
  if (refusal !== null) return refused(refusal);
  let normalized = await normalizeQuicktimeUpload(file);
  if (typeof normalized == "string") return refused(normalized);
  let probed =
    uploadOptions.probed ??
    (await (uploadOptions.probe ?? probeVideoFile)(file).catch(
      (): string => "probe_timeout",
    ));
  if (typeof probed == "string") return refused(probed);
  let dimensions: VideoMetadata = {
      width: probed.width,
      height: probed.height,
      duration: probed.duration,
    },
    assets = await getAssetsCapability();
  if (assets === null || typeof assets.upload != "function")
    return refused("unavailable");
  try {
    let uploaded = normalizeUploadedAsset(
      await assets.upload.call(assets, file, {
        type: normalized.type,
      }),
    );
    return uploaded === undefined
      ? refused("bad_result")
      : {
          kind: "blob",
          ...uploaded,
          ...dimensions,
        };
  } catch (uploadError) {
    let errorCode =
      typeof uploadError == "object" && uploadError !== null
        // 上一行已确认是非空对象，按未知字段读取错误码。
        ? String((uploadError as { code?: unknown }).code ?? "")
        : "";
    return refused(errorCode || "upload_failed");
  }
}
function videoUploadFailureMessage(reason?: string): string {
  switch (reason) {
    case "unsupported_type":
      return uiMessage("inspector.videoUpload.onlyMp4MovAndWebm");
    case "old_quicktime":
      return uiMessage("inspector.videoUpload.thisMovIsInAn");
    case "too_large":
      return uiMessage("inspector.videoUpload.videosOver20MBCan");
    case "unplayable":
      return uiMessage("inspector.videoUpload.thisBrowserCanTPlay");
    case "probe_timeout":
      return uiMessage("inspector.videoUpload.couldnTReadThatVideo");
    case "quota_or_state":
      return uiMessage("inspector.videoUpload.noMoreUploadsCanBe");
    case "unavailable":
    case "not_granted":
    case "capability_disabled":
    case "capability_removed":
      return uiMessage("inspector.videoUpload.uploadsArenTAvailableIn");
    default:
      return uiMessage("inspector.videoUpload.theVideoCouldnTBe");
  }
}
function uploadedVideoHtml(
  src: string,
  videoProps: { style?: string; label?: string; width: number; height: number },
): string {
  if (!isBlobAssetUrl(src)) return "";
  let mediaAttributes = Object.entries(videoHtmlAttributes)
      .map(([name, attributeValue]): string => `${name}="${attributeValue}"`)
      .join(" "),
    styleAttribute = videoProps.style
      ? ` style="${escapeHtmlAttribute(videoProps.style)}"`
      : "",
    labelAttribute = videoProps.label
      ? ` aria-label="${escapeHtmlAttribute(videoProps.label)}"`
      : "";
  return `<video src="${escapeHtmlAttribute(src)}"${labelAttribute} ${mediaAttributes} width="${String(Math.round(videoProps.width))}" height="${String(Math.round(videoProps.height))}"${styleAttribute}></video>`;
}
export {
  captureVideoPoster,
  isVideoFile,
  videoHtmlAttributes as MediaVideoUploadAutoplayLoopMutedConfig,
  videoReactProps as MediaVideoUploadAutoPlayLoopMutedConfig,
  allowedVideoMimeTypes as MediaVideoUploadItems,
  darkFrameLuminanceThreshold as MediaVideoUploadLimit,
  escapeHtmlAttribute as MediaVideoUploadReplace,
  maxVideoBytes as MediaVideoUploadResolvedValue,
  normalizeQuicktimeUpload,
  probeVideoElement,
  probeVideoFile,
  sniffQuicktimeFormat,
  uploadedVideoHtml,
  uploadVideo,
  videoFrameLuminance,
  videoMetadata,
  videoMimeType,
  acceptedVideoTypes as VideoMp4VideoWebmVideoQuicktimeMovValue,
  quicktimeMimeType as VideoQuicktimeValue,
  videoUploadFailureMessage,
  videoUploadRefusal,
  withVideoProbe,
};
