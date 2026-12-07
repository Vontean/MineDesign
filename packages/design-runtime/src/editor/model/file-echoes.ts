/** Restored application module; prepare first, initialize in original order. */
import { getEditorEventRuntime } from "../events/runtime";

/** 文件变更事件里本模块读取的字段。 */
interface FilesChangedEvent {
  projectPath?: string;
  source?: string;
}

/** 刚写过文件的回响记录。 */
interface FileEcho {
  n: number;
  expires: number;
}

/** 一次预期中的文件变更。 */
interface ExpectedChange {
  t: number;
  landed: boolean;
}

var ModelFileEchoesCache: Map<string | undefined, FileEcho>;
const ModelFileEchoesConstant = 5e3;
var ModelFileEchoesRegistry: { hot?: { dispose(unsubscribe: () => void): void } };
var expectedChangesByProject: Map<string | undefined, Map<string, ExpectedChange>>;
const ModelFileEchoesResolvedValue = 10 * 6e4;
var landedChangesByProject: Map<string | undefined, Map<string, number>>;
function normalizeSmartPunctuation(text: string) {
  return text
    .replace(/[\u2018\u2019\u201A\u201B\u2039\u203A]/g, "'")
    .replace(/[\u201C\u201D\u201E\u201F\u00AB\u00BB]/g, '"')
    .replace(/[\u2013\u2014]/g, "-")
    .replace(/\u2026/g, "...")
    .replace(/[\u00A0\u2000-\u200A\u202F\u205F\u3000]/g, " ")
    .replace(
      /[\u200B-\u200F\u2028\u2029\u202A-\u202E\u2066-\u2069\u00AD\uFEFF]/g,
      "",
    )
    .replace(/#/g, "");
}
function normalizeProjectFilePath(filePath: string) {
  let segments: string[] = [];
  for (let segment of filePath.split("/"))
    if (!(segment === "" || segment === ".")) {
      if (segment === "..") {
        segments.pop();
        continue;
      }
      segments.push(segment);
    }
  let fileName = segments.pop();
  return fileName === undefined
    ? ""
    : [...segments, normalizeSmartPunctuation(fileName)].join("/");
}
function expectLocalFileEcho(filePath?: string, count = 1) {
  let now = Date.now(),
    entry = ModelFileEchoesCache.get(filePath),
    pendingCount = entry && entry.expires > now ? entry.n : 0;
  ModelFileEchoesCache.set(filePath, {
    n: pendingCount + count,
    expires: now + ModelFileEchoesConstant,
  });
}
function consumeLocalFileEcho(filePath: string) {
  let entry = ModelFileEchoesCache.get(filePath);
  entry && (entry.n--, entry.n <= 0 && ModelFileEchoesCache.delete(filePath));
}
function normalizeEchoPath(path: string) {
  return path
    .replace(/^(?:\.\/)+/, "")
    .replace(/\/(?:\.\/)+/g, "/")
    .replace(/\/{2,}/g, "/")
    .replace(/\/+$/, "");
}
function markExpectedFileChange(
  projectPath?: string,
  ...changedPaths: string[]
) {
  let entry = expectedChangesByProject.get(projectPath);
  entry || ((entry = new Map()), expectedChangesByProject.set(projectPath, entry));
  // 右侧赋值后 entry 一定有值。
  let now = Date.now(),
    recordExpectedChange = (changedPath: string): Map<string, ExpectedChange> =>
// 保持原实现：上面的检查/调用约定保证非空，缺失时与原来一样抛错。
      entry!.set(changedPath, {
        t: now,
// 保持原实现：上面的检查/调用约定保证非空，缺失时与原来一样抛错。
        landed: entry!.get(changedPath)?.landed ?? false,
      });
  changedPaths.length === 0 && recordExpectedChange("");
  for (let changedPath of changedPaths) changedPath && recordExpectedChange(changedPath);
}
function markLandedFileChange(
  projectPath?: string,
  ...landedPaths: string[]
) {
  if (!landedPaths.some(Boolean)) return;
  let entry = landedChangesByProject.get(projectPath);
  entry || ((entry = new Map()), landedChangesByProject.set(projectPath, entry));
  // 上面的赋值保证 entry 存在。
  let now = Date.now(),
    expectedEntries = expectedChangesByProject.get(projectPath);
  for (let landedPath of landedPaths) {
    if (!landedPath) continue;
    let expectedChange = expectedEntries?.get(landedPath);
    expectedChange && (expectedChange.landed = true);
    // 上面的赋值保证 entry 存在。
    entry!.set(normalizeEchoPath(landedPath), now);
  }
}
function markLocalFileChange(
  projectPath?: string,
  ...changedPaths: string[]
) {
  markExpectedFileChange(projectPath, ...changedPaths);
  markLandedFileChange(projectPath, ...changedPaths);
  if (!changedPaths.some(Boolean)) {
    let emptyPathChange = expectedChangesByProject.get(projectPath)?.get("");
    emptyPathChange && (emptyPathChange.landed = true);
  }
}
export {
  consumeLocalFileEcho,
  expectLocalFileEcho,
  markExpectedFileChange,
  markLandedFileChange,
  markLocalFileChange,
  ModelFileEchoesCache,
  expectedChangesByProject,
  landedChangesByProject,
  ModelFileEchoesConstant,
  ModelFileEchoesRegistry,
  ModelFileEchoesResolvedValue,
  normalizeEchoPath,
  normalizeProjectFilePath,
  normalizeSmartPunctuation,
};
export function installEditorModelFileEchoes(): () => void {
  return () => {
    ModelFileEchoesCache = new Map();
    ModelFileEchoesRegistry = {};
    expectedChangesByProject = new Map();
    landedChangesByProject = new Map();
    {
      let unsubscribe: () => void = getEditorEventRuntime().onOmEvent(
        "files-changed",
        (event?: FilesChangedEvent) => {
          let payload = event,
            projectPath = payload?.projectPath;
          projectPath &&
            (payload?.source === "fanout" || payload?.source === "user-import") &&
            markLocalFileChange(projectPath);
        },
      );
      ModelFileEchoesRegistry.hot?.dispose(unsubscribe);
    }
  };
}
