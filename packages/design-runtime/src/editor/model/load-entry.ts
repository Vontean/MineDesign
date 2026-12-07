import { projectFilesystem } from "../../platform/file-content";
import { parseDcHtmlDocument } from "../html/dc-document";
import { DcEditorModel } from "./dc-editor-model";
import { warnUnreadableDcDocument } from "./model-state";
import type {
  EditorModelEntry,
  ModelHistoryKeeper,
  ParsedDcDocument,
} from "../../contracts/editor-model";

/** 载入模型时需要读取的钩子选项。 */
interface ModelLoadOptions {
  fetchLiveBody?(name: string): Promise<string | null | undefined>;
  historyKeeper?: ModelHistoryKeeper;
  historyEpoch?: unknown;
}

interface ModelLoadDependencies {
  readonly entriesRef: { current: Map<string | undefined, EditorModelEntry> };
  readonly nonDcFileRef: { current: boolean };
  readonly rootName: string;
  readonly optionsRef: { current: ModelLoadOptions };
  readonly filePath: string;
  readonly undoFloorsRef: { current: Map<string | undefined, number> };
  readonly resolveFilePath: (name?: string) => string;
  readonly isMountedRef: { current: boolean };
  readonly projectPath: string;
}

/** 读取模型并恢复适用的历史；并发读取以先完成的条目为准。 */
export async function loadDcModelEntry(deps: ModelLoadDependencies, name?: string): Promise<EditorModelEntry | null> {
  let entry = deps.entriesRef.current.get(name);
  if (entry) return entry;
  if (deps.nonDcFileRef.current) {
    if (name !== deps.rootName) return null;
    let liveBody = await deps.optionsRef.current.fetchLiveBody?.(deps.rootName);
    if (liveBody == null) return null;
    let liveModel = new DcEditorModel(liveBody, {
        raw: true,
      }),
      liveEntry: EditorModelEntry = {
        path: deps.filePath,
        src: "",
        model: liveModel,
        originalTemplate: liveModel.serialize(),
        undo: [],
        redo: [],
        undoFloor: deps.undoFloorsRef.current.get(name) ?? 0,
        dirty: false,
      },
      racedLiveEntry = deps.entriesRef.current.get(name);
    return racedLiveEntry || (deps.entriesRef.current.set(name, liveEntry), liveEntry);
  }
  let relativePath = deps.resolveFilePath(name),
    current = deps.entriesRef.current,
    historyKeeper =
      name === deps.rootName ? deps.optionsRef.current.historyKeeper : undefined,
    isStillCurrent = () =>
      deps.isMountedRef.current && deps.entriesRef.current === current;
  historyKeeper?.holds(relativePath) &&
    !(await historyKeeper.whenSettled(relativePath)) &&
    isStillCurrent() &&
    historyKeeper.drop(relativePath, "unsaved");
  let fileSource: string, fileVersion: bigint | undefined;
  try {
    if (projectFilesystem.readFileWithVersion) {
      let readResult =
        await projectFilesystem.readFileWithVersion(
          `${deps.projectPath}/${relativePath}`,
        );
      fileSource = readResult.content;
      // 版本是宿主写入基线使用的 occurrence token。
      fileVersion = readResult.version as bigint | undefined;
    } else
      fileSource = await projectFilesystem.readFile(
        `${deps.projectPath}/${relativePath}`,
      );
  } catch (readError) {
    console.error("[dc-model] failed to read", relativePath, readError);
    historyKeeper && isStillCurrent() && historyKeeper.drop(relativePath, "load");
    return null;
  }
  let parsedDocument: ParsedDcDocument | null = parseDcHtmlDocument(fileSource);
  if (!parsedDocument) {
    warnUnreadableDcDocument(
      deps.projectPath + "/" + relativePath,
      fileSource,
      "its elements cannot be listed, selected or edited",
    );
    historyKeeper && isStillCurrent() && historyKeeper.drop(relativePath, "load");
    return null;
  }
  let fileModel = new DcEditorModel(parsedDocument.template, {
      raw: false,
    }),
    newEntry: EditorModelEntry = {
      path: relativePath,
      src: fileSource,
      model: fileModel,
      originalTemplate: fileModel.serialize(),
      undo: [],
      redo: [],
      undoFloor: deps.undoFloorsRef.current.get(name) ?? 0,
      dirty: false,
      ...(fileVersion !== undefined
        ? {
            adoptedVersion: fileVersion,
            baseVersion: fileVersion,
          }
        : {}),
    },
    racedFileEntry = deps.entriesRef.current.get(name);
  if (racedFileEntry) return racedFileEntry;
  let restoredHistory =
    historyKeeper && isStillCurrent()
      ? historyKeeper.take(relativePath, fileSource, deps.optionsRef.current.historyEpoch)
      : null;
  restoredHistory &&
    ((newEntry.undo = restoredHistory.undo),
    (newEntry.redo = restoredHistory.redo),
    (newEntry.undoFloor = restoredHistory.undoFloor));
  deps.entriesRef.current.set(name, newEntry);
  return newEntry;
}
