/** 导出完成后派发给页面的事件内容；宿主界面据此展示"导出已就绪"卡片，并提供下载与拖出。 */
export interface ExportDelivery {
  /** 图片导出时是 data URL；其他格式为空串，内容在 `file` 里 */
  url: string;
  filename: string;
  /** 页面里没能嵌入、导出后显示为空白的图片数 */
  embedWarningCount: number;
  mime?: string;
  file?: { blob: Blob; mime: string };
  /** 宿主拒绝保存的原因码 */
  refusal?: string;
}

/** 导出完成后派发给页面的事件名。 */
export const exportDeliveryEventName = "appifact:export-delivery";

declare global {
  interface WindowEventMap {
    "appifact:export-delivery": CustomEvent<ExportDelivery>;
  }
}

/** 截图前等待页面安定的参数：等待上限、是否跑完动画、是否等图片加载。 */
export interface CaptureSettleOptions {
  capMs: number;
  finishAnimations: boolean;
  eagerImages?: boolean;
}

/** 等动画跑完与图片加载，最多 1.5 秒。 */
export const settleWithImages: CaptureSettleOptions = {
  capMs: 1500,
  finishAnimations: true,
  eagerImages: true,
};

/** 只等动画跑完，最多 1.5 秒。 */
export const settleAnimationsOnly: CaptureSettleOptions = {
  capMs: 1500,
  finishAnimations: true,
};

/** 用浏览器自带的下载触发保存（点一个隐藏的链接）；失败时静默。 */
export function triggerBrowserDownload(downloadUrl: string, fileName: string): void {
  try {
    const value = document.createElement("a");
    value.href = downloadUrl;
    value.download = fileName;
    value.rel = "noopener";
    value.style.display = "none";
    document.body.appendChild(value);
    value.click();
    value.remove();
  } catch {}
}
