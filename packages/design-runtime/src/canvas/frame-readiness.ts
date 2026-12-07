/** 画板预览“全部就绪”的信号：启动流程与封面截图据此等待首批画板加载完。 */
import { isFrameCaptureDocument } from "../platform/frame-environment";
import { isArtboardFile } from "../platform/file-content";

let resolveDesignFramesReady: () => void = () => {};
const designFramesReadyPromise = new Promise<void>((resolve) => {
  resolveDesignFramesReady = resolve;
});
let resolveCaptureFramesReady: () => void = () => {};
const captureFramesReadyPromise = new Promise<void>((resolve) => {
  resolveCaptureFramesReady = resolve;
});

/** 首批画板预览已加载完成（信号只触发一次，重复调用无影响）。 */
export function markDesignFramesReady(): void {
  resolveDesignFramesReady();
}

/** 画板预览不会再加载（出错或被阻止）：放行等待者，避免启动流程一直等下去。 */
export function unblockDesignFramesReady(): void {
  resolveDesignFramesReady();
}

/** 封面截图所用的预览已就绪。 */
export function markCaptureFramesReady(): void {
  resolveCaptureFramesReady();
}

/** 等待画板预览就绪。 */
export function waitForDesignFramesReady(): Promise<void> {
  return designFramesReadyPromise;
}

/** 等待当前文档对应的就绪信号：封面截图文档等截图信号，其余等画板预览信号。 */
export function waitForActiveDesignFramesReady(): Promise<void> {
  return isFrameCaptureDocument() ? captureFramesReadyPromise : designFramesReadyPromise;
}

/** 项目里有画板文件时等待就绪信号；没有画板时立即完成。 */
export function waitForDesignProjectFrames(project: { files: Record<string, unknown> }): Promise<void> {
  return Object.keys(project.files).some(isArtboardFile) ? waitForActiveDesignFramesReady() : Promise.resolve();
}
