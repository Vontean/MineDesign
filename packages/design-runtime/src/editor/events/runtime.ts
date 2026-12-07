/** Restored application module; prepare first, initialize in original order. */
import { OutlineAnnotationsResolvedValue, type EditorEventBridge } from "../outline/annotations";

function getEditorEventRuntime(): EditorEventBridge {
  return OutlineAnnotationsResolvedValue;
}
function emitEditorEvent(eventName: string, eventDetail?: unknown): true {
  getEditorEventRuntime().emitOmEvent(eventName, eventDetail);
  return true;
}
export {
  emitEditorEvent,
  getEditorEventRuntime,
};
