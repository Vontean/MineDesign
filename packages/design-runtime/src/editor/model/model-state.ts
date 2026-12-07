/** Restored application module; prepare first, initialize in original order. */
import { resetUndoHistory, trimUndoHistory } from "../undo/history";
import type { DcEditorModelInstance } from "./dc-editor-model";
import type { EditorModelEntry } from "../../contracts/editor-model";

/** 一组可遍历的模型条目（由 useDcModel 提供）。 */
interface ModelDocuments {
  each(visit: (fileKey: string, doc: EditorModelEntry) => void): void;
}

const ModelModelStateConstant = 100;
const ModelModelStateLimit = 1200;
const DcModelKey = "dc-model";
const ModelModelStateDataDcDraggingDataDcDragParentDataDcDragFollowerValues = [
  "data-dc-dragging",
  "data-dc-drag-parent",
  "data-dc-drag-follower",
  "data-dc-drag-block",
];
const ModelModelStateSubscribers = new Set<string>();
function serializeAsyncFileTask<T>(
  pendingTasks: Map<string | undefined, Promise<unknown>>,
  taskKey: string | undefined,
  task: () => Promise<T>,
): Promise<T> {
  let taskResult: Promise<T> = (pendingTasks.get(taskKey) ?? Promise.resolve()).then(
      task,
      task,
    ),
    settledTail: Promise<void> = taskResult.then(
      (): void => {},
      (): void => {},
    );
  pendingTasks.set(taskKey, settledTail);
  settledTail.finally((): void => {
    pendingTasks.get(taskKey) === settledTail && pendingTasks.delete(taskKey);
  });
  return taskResult;
}
function recordModelUndo(
  docState: EditorModelEntry,
  previousTemplate: string,
  undoLimit: number = ModelModelStateConstant,
): boolean {
  return docState.model.serialize() === previousTemplate
    ? false
    : (docState.undo.push(previousTemplate),
      trimUndoHistory(docState, docState.undo.length - undoLimit),
      (docState.redo = []),
      true);
}
function resetModelBaselines(documents: ModelDocuments): void {
  documents.each((fileKey: string, doc: EditorModelEntry): void => {
    !doc.dirty &&
    doc.pendingScript === undefined &&
    doc.pendingProps === undefined
      ? ((doc.originalTemplate = doc.model.serialize()),
        (doc.carriedEditCount = 0))
      : (doc.carriedEditCount =
          (doc.carriedEditCount ?? 0) +
          doc.undo.filter(
            (entry): boolean => typeof entry == "string",
          ).length);
    resetUndoHistory(doc);
  });
}
function stripDragAttributes(template: string): string {
  return template.replace(
    / data-dc-drag(?:ging|-parent|-follower|-block)="\d+"/g,
    "",
  );
}
function getPreDragBaseline(doc: EditorModelEntry): string | undefined {
  return doc.previewBaseline !== undefined &&
    / data-dc-dragging="\d+"/.test(doc.model.serialize())
    ? doc.previewBaseline
    : undefined;
}
function serializeStableModel(doc: EditorModelEntry): string {
  return stripDragAttributes(
    getPreDragBaseline(doc) ?? doc.model.serialize(),
  );
}
function hasUnsavedModelChanges(documents: ModelDocuments): boolean {
  let hasChanges = false;
  documents.each((fileKey: string, doc: EditorModelEntry): void => {
    serializeStableModel(doc) !==
      stripDragAttributes(doc.originalTemplate) && (hasChanges = true);
    doc.pendingScript !== undefined &&
      doc.pendingScript !== doc.pendingScriptBase &&
      (hasChanges = true);
    doc.pendingProps !== undefined &&
      Object.keys(doc.pendingProps).length > 0 &&
      (hasChanges = true);
  });
  return hasChanges;
}
function rebuildModelTemplate(model: DcEditorModelInstance, rebuildInput: string): string {
  return model.rebuild(rebuildInput).serialize();
}
function adoptModelVersion(doc: EditorModelEntry, version: bigint): void {
  (doc.adoptedVersion === undefined || version > doc.adoptedVersion) &&
    (doc.adoptedVersion = version);
}
function warnUnreadableDcDocument(
  fileName: string,
  template: string,
  reason: string,
): void {
  let warningKey =
    fileName +
    `
` +
    reason;
  ModelModelStateSubscribers.has(warningKey) ||
    !/<x-dc[\s/>]/i.test(template) ||
    (ModelModelStateSubscribers.add(warningKey),
    console.warn(
      "[dc-model] " +
        fileName +
        ": the editor cannot read where the <x-dc> markup ends, so " +
        reason +
        ". If this file is an artboard, most likely its '</x-dc>' line is missing or misspelt: put '</x-dc>' on its own line after the markup, before the <script data-dc-script> block.",
    ));
}
export {
  adoptModelVersion,
  DcModelKey,
  getPreDragBaseline,
  hasUnsavedModelChanges,
  ModelModelStateConstant,
  ModelModelStateDataDcDraggingDataDcDragParentDataDcDragFollowerValues,
  ModelModelStateLimit,
  ModelModelStateSubscribers,
  rebuildModelTemplate,
  recordModelUndo,
  resetModelBaselines,
  serializeAsyncFileTask,
  serializeStableModel,
  stripDragAttributes,
  warnUnreadableDcDocument,
};
