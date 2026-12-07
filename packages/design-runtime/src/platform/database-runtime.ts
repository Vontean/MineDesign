/** Restored application module; prepare first, initialize in original order. */
import type {
  DatabaseDocumentRuntime,
  DatabaseDocumentSnapshot,
} from "./database-document-store";

/** 旧宿主（appifact）的数据库运行时：在文档端口上额外提供整篇读取与保存模式。 */
interface AppifactDatabaseRuntime extends DatabaseDocumentRuntime {
  saving: DatabaseDocumentRuntime["saving"] & { mode?: string };
  doc: DatabaseDocumentRuntime["doc"] & {
    getAll(): Promise<DatabaseDocumentSnapshot>;
  };
}
/** 运行时探到的数据库快照，供文档存储创建时读取。 */
export interface DatabaseRuntimeSnapshot {
  runtime: AppifactDatabaseRuntime;
  snapshot: DatabaseDocumentSnapshot;
}
/** 旧宿主注入 `window.appifact` 的入口。 */
interface AppifactRuntimeHost {
  ready(): Promise<AppifactDatabaseRuntime>;
}

var databaseRuntimeSnapshot: DatabaseRuntimeSnapshot | undefined;
function setDatabaseRuntimeSnapshot(snapshot?: DatabaseRuntimeSnapshot): void {
  databaseRuntimeSnapshot = snapshot;
}
function getDatabaseRuntimeSnapshot(): DatabaseRuntimeSnapshot | undefined {
  return databaseRuntimeSnapshot;
}
async function initializeDatabaseRuntime(): Promise<void> {
  if (typeof window === "undefined") return;
  let frameWindow: Window & { appifact?: AppifactRuntimeHost } = window;
  if (frameWindow.appifact !== undefined)
    try {
      let databaseRuntime: AppifactDatabaseRuntime = await frameWindow.appifact.ready();
      if (databaseRuntime.saving.mode !== "auto") return;
      let documentSnapshot: DatabaseDocumentSnapshot = await databaseRuntime.doc.getAll();
      setDatabaseRuntimeSnapshot({
        runtime: databaseRuntime,
        snapshot: documentSnapshot,
      });
    } catch (probeError) {
      console.error(
        "appifact runtime probe failed \u2014 booting the frame model",
        probeError,
      );
    }
}
export {
  databaseRuntimeSnapshot,
  getDatabaseRuntimeSnapshot,
  initializeDatabaseRuntime,
  setDatabaseRuntimeSnapshot,
};
