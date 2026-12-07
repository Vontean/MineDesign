/** Restored application module; prepare first, initialize in original order. */
import { parseDcHtmlDocument, replaceDcTemplate } from "./html/dc-document";

/** 设计稿源码对比结果：只有模板变化时可原位应用，并带上先前的模板。 */
export type DesignSourceComparison =
  | { ok: false; why: string }
  | { ok: true; template: string };
/** 撤销手势观察者：接收事件名与附带数据，用于调试面板记录。 */
export type UndoGestureObserver = (phase?: string, scope?: unknown) => void;

let editorOwnsUndoProbe = () => false;
var undoGestureObserver: UndoGestureObserver | undefined;
function setEditorOwnsUndoProbe(probe: () => boolean) {
  editorOwnsUndoProbe = probe;
}
function editorOwnsUndo() {
  try {
    return editorOwnsUndoProbe();
  } catch {
    return false;
  }
}
function compareDesignSourceScripts(
  currentSource?: string,
  previousSource?: string,
): DesignSourceComparison {
  if (previousSource === undefined || currentSource === undefined)
    return {
      ok: false,
      why: "no earlier source to compare with",
    };
  let currentDocument = parseDcHtmlDocument(currentSource),
    previousDocument = parseDcHtmlDocument(previousSource);
  return !currentDocument || !previousDocument
    ? {
        ok: false,
        why: "not a parseable .dc.html",
      }
    : currentDocument.js !== previousDocument.js
      ? {
          ok: false,
          why: "the logic script changed",
        }
      : replaceDcTemplate(
            currentSource,
            currentDocument,
            previousDocument.template,
          ) !== previousSource
        ? {
            ok: false,
            why: "something outside the template changed (props, head)",
          }
        : {
            ok: true,
            template: previousDocument.template,
          };
}
function setUndoGestureObserver(observer: UndoGestureObserver) {
  undoGestureObserver = observer;
}
function notifyUndoGesture(phase?: string, scope?: unknown) {
  try {
    undoGestureObserver?.(phase, scope);
  } catch {}
}
export {
  compareDesignSourceScripts,
  editorOwnsUndo,
  editorOwnsUndoProbe,
  notifyUndoGesture,
  setEditorOwnsUndoProbe,
  setUndoGestureObserver,
  undoGestureObserver,
};
