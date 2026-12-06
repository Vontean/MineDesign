/** Restored application module; prepare first, initialize in original order. */
import {
  type Dynamic,
} from "../runtime-types";

const frameCaptureAttribute: Dynamic = "data-frame-capture";
const forceRefreshEventName: Dynamic = "appifact:force-refresh";
const remoteFilesEventName: Dynamic = "appifact:remote-files";
function isFrameCaptureDocument(targetDocument: Dynamic = document): Dynamic {
  return targetDocument.documentElement.hasAttribute(frameCaptureAttribute);
}
export {
  forceRefreshEventName,
  frameCaptureAttribute,
  isFrameCaptureDocument,
  remoteFilesEventName,
};
