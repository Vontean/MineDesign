/** Restored application module; prepare first, initialize in original order. */
const frameCaptureAttribute = "data-frame-capture";
const forceRefreshEventName = "appifact:force-refresh";
const remoteFilesEventName = "appifact:remote-files";
// 运行时派发的自定义窗口事件：强制刷新预览，以及远端文件变更（detail.paths 为变更路径）。
declare global {
  interface WindowEventMap {
    "appifact:force-refresh": Event;
    "appifact:remote-files": CustomEvent<{ paths?: string[] }>;
  }
}
function isFrameCaptureDocument(targetDocument = document) {
  return targetDocument.documentElement.hasAttribute(frameCaptureAttribute);
}
export {
  forceRefreshEventName,
  frameCaptureAttribute,
  isFrameCaptureDocument,
  remoteFilesEventName,
};
