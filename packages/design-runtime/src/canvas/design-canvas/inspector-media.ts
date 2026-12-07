import { CanvasWorkingStateReplace } from "../working-state";
import { VideoMp4VideoWebmVideoQuicktimeMovValue } from "../../editor/media/video-upload";
import { announce } from "../../editor/accessibility/announcer";
import { isEmbedFrozen } from "../../platform/file-content";
import { isVideoFile } from "../../editor/media/video-upload";
import { probeVideoFile } from "../../editor/media/video-upload";
import { trackEmbeddedWrite } from "../../platform/file-content";
import type { StoredDesignFile, DesignVideoUpload, ProbedVideo } from "../file-uploads";
import { uploadDesignFile } from "../working-state";
import { uploadDesignVideo } from "../working-state";
import { videoUploadFailureMessage } from "../../editor/media/video-upload";
import { videoUploadRefusal } from "../../editor/media/video-upload";

type Ref<T> = { current: T };

/** 面板上选中视频的身份：地址与同名元素序号。 */
interface VideoIdentity {
  src: string;
  nth: number;
  of: number;
}

/** 画板句柄中替换图片与视频、查询视频身份的方法。 */
interface MediaArtboardEntry {
  replaceImageFor(tid: number, edits: Record<string, string | null>): Promise<boolean>;
  videoKey(tid: number): VideoIdentity | null;
  replaceVideoFor(identity: VideoIdentity, video: { src: string; width: number; height: number }): Promise<string>;
}

/** 选中元素的探针：所属画板文件与模板序号。 */
interface MediaProbeElement {
  file: string;
  tid: number;
}

/** 属性面板的选区探针；调用方仅在 probeEl 存在时触发替换。 */
interface MediaSelectionProbe {
  readonly probeEl: MediaProbeElement | null;
  readonly seed: { readonly imageSrc?: string | null; [key: string]: unknown };
}

/** 当前拾取目标的身份；选中变化后用来丢弃过期的替换结果。 */
interface FramePickIdentity {
  identity: string;
}

interface ReplacementImageDeps {
  readonly artboardEntriesRef: Ref<ReadonlyMap<string, MediaArtboardEntry>>;
  readonly showRejection: (message: string) => void;
  readonly selectionProbe: MediaSelectionProbe;
  readonly framePickState?: FramePickIdentity | null;
  readonly framePickStateRef: Ref<FramePickIdentity | null>;
}

interface ReplacementVideoDeps {
  readonly artboardEntriesRef: Ref<ReadonlyMap<string, MediaArtboardEntry>>;
  readonly showRejection: (message: string) => void;
  readonly selectionProbe: MediaSelectionProbe;
  readonly dropTargetRef: Ref<string | null>;
}

/** 属性面板点击替换图片时运行：打开文件选择框，上传所选图片并替换选中图片元素的地址。 */
export function pickReplacementImage(deps: ReplacementImageDeps): void {
  let probeEl: MediaProbeElement | null = deps.selectionProbe.probeEl;
  if (!probeEl) return;
  if (
    /\{\{/.test(
      deps.selectionProbe.seed.imageSrc ?? "",
    )
  )
    return deps.showRejection(
      "This image comes from the design's script \u2014 change it in Properties.",
    );
  let documentIdentity: string | undefined = deps.framePickState?.identity,
    fileInput: HTMLInputElement = document.createElement("input");
  fileInput.type = "file";
  fileInput.accept = "image/*";
  fileInput.hidden = true;
  document.body.appendChild(
    fileInput,
  );
  fileInput.addEventListener(
    "cancel",
    (): void => fileInput.remove(),
  );
  fileInput.onchange = (): void => {
    let pickedFile: File | undefined =
      fileInput.files?.[0];
    fileInput.remove();
    pickedFile &&
      trackEmbeddedWrite(
        uploadDesignFile(
          "appifact",
          null,
          pickedFile,
        ).then(
          ({
            src: src,
          }: StoredDesignFile): boolean | Promise<boolean> | null =>
            isEmbedFrozen() ||
            deps.framePickStateRef.current?.identity !==
              documentIdentity
              ? null
              : (deps.artboardEntriesRef.current
                  .get(probeEl.file)
                  ?.replaceImageFor(
                    probeEl.tid,
                    {
                      src: src,
                      height: null,
                      srcset: null,
                    },
                  ) ?? false),
        ),
      )
        .then(
          (placed?: unknown): void => {
            placed === false &&
              deps.showRejection(
                "That image could not be placed here.",
              );
          },
        )
        .catch(
          (): void =>
            deps.showRejection(
              "Image upload failed.",
            ),
        );
  };
  fileInput.click();
}

/** 属性面板点击替换视频时运行：打开文件选择框，校验与探测视频、上传后替换选中视频元素，并播报结果。 */
export function pickReplacementVideo(deps: ReplacementVideoDeps): void {
  let probeEl: MediaProbeElement | null = deps.selectionProbe.probeEl;
  if (!probeEl) return;
  let videoKey: VideoIdentity | null =
    deps.artboardEntriesRef.current
      .get(probeEl.file)
      ?.videoKey(probeEl.tid) ?? null;
  if (videoKey === null)
    return deps.showRejection(
      "This video can't be replaced: it has no file of its own.",
    );
  if (videoKey.src.includes("{{"))
    return deps.showRejection(
      "This video's file comes from the design's data, so it can't be replaced here.",
    );
  let fileInput: HTMLInputElement = document.createElement("input");
  fileInput.type = "file";
  fileInput.accept =
    VideoMp4VideoWebmVideoQuicktimeMovValue;
  fileInput.hidden = true;
  document.body.appendChild(
    fileInput,
  );
  fileInput.addEventListener(
    "cancel",
    (): void => fileInput.remove(),
  );
  fileInput.onchange = (): void => {
    let pickedFile: File | undefined =
      fileInput.files?.[0];
    fileInput.remove();
    if (!pickedFile) return;
    if (!isVideoFile(pickedFile))
      return deps.showRejection(
        "Pick a video file to replace a video.",
      );
    let refusal: "unsupported_type" | "too_large" | null = videoUploadRefusal(pickedFile);
    if (refusal !== null)
      return deps.showRejection(
        CanvasWorkingStateReplace(
          videoUploadFailureMessage(
            refusal,
          ),
        ),
      );
    announce(
      "Uploading video",
    );
    trackEmbeddedWrite(
      (async (): Promise<boolean> => {
        let probe: ProbedVideo | string = await probeVideoFile(
          pickedFile,
        ).catch(
          (): string => "probe_timeout",
        );
        if (typeof probe == "string") {
          deps.showRejection(
            CanvasWorkingStateReplace(
              videoUploadFailureMessage(
                probe,
              ),
            ),
          );
          return false;
        }
        let upload: DesignVideoUpload = await uploadDesignVideo(
          pickedFile,
          probe,
        );
        if (isEmbedFrozen())
          return false;
        if ("refused" in upload) {
          deps.showRejection(
            CanvasWorkingStateReplace(
              upload.refused,
            ),
          );
          return false;
        }
        let getFrameEntry: () => MediaArtboardEntry | undefined =
            () =>
              probeEl.file ===
              deps.dropTargetRef.current
                ? undefined
                : deps.artboardEntriesRef.current.get(
                    probeEl.file,
                  ),
          frameEntry: MediaArtboardEntry | undefined = getFrameEntry();
        for (
          let index: number = 0;
          !frameEntry &&
          index < 240 &&
          !isEmbedFrozen();
          index++
        ) {
          await new Promise<void>(
            (resolve: () => void): ReturnType<typeof setTimeout> =>
              setTimeout(resolve, 250),
          );
          frameEntry = getFrameEntry();
        }
        if (isEmbedFrozen())
          return false;
        if (!frameEntry) {
          deps.showRejection(
            "The video wasn't replaced: its artboard isn't open for editing. Open it and replace the video again.",
          );
          return false;
        }
        let replaceResult: string =
          await frameEntry.replaceVideoFor(
            // 运行时保证：上面已确认 videoKey 不为 null，闭包内保持不变。
            videoKey as VideoIdentity,
            {
              src: upload.src,
              width: probe.width,
              height: probe.height,
            },
          );
        replaceResult === "ok"
          ? announce(
              "Video replaced",
            )
          : deps.showRejection(
              replaceResult === "unsure"
                ? "The video wasn't replaced: a copy of it was added or removed meanwhile, so which one you meant can't be told. Select it and replace it again."
                : replaceResult === "gone"
                  ? "The video wasn't replaced: it was changed or removed meanwhile. Select the video and replace it again."
                  : "The video wasn't replaced: the new file couldn't be used. Pick another .mp4, .mov or .webm.",
            );
        return replaceResult === "ok";
      })(),
    );
  };
  fileInput.click();
}
