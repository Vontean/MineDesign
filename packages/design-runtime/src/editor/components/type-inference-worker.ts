/** 在 Worker 里运行组件属性类型推断，并缓存结果。 */
import { propertyScrubberSource } from "../../dependencies";
import {
  ComponentsDeclarationResolverDelayMs,
  ComponentsDeclarationResolverElementCache,
  ComponentsDeclarationResolverNameTypeValueValues,
  componentTypeCandidates,
  inferPropsFromDeclarations,
  typeExpressionTooDeep,
  type InferredProp,
} from "./declaration-resolver";

interface WorkerRequest {
  id: number;
  names: string[];
  texts: string[];
  keep: readonly string[];
}
interface WorkerResponse {
  id: number;
  specs?: InferredProp[];
}
interface PendingWorkerRequest {
  resolve: (specs: InferredProp[]) => void;
  timer: ReturnType<typeof setTimeout>;
  texts: string[];
}

const ComponentsTypeInferenceWorkerObservedElements = new WeakSet<string[]>();
const ComponentsTypeInferenceWorkerCache = new Map<number, PendingWorkerRequest>();
const ComponentsTypeInferenceWorkerElementCache = new WeakMap<
  Record<string, string>,
  Map<string, InferredProp[]>
>();

let ComponentsTypeInferenceWorkerCurrentState: Worker | null = null;
let ComponentsTypeInferenceWorkerCreateObjectURLValue: string | null = null;
let ComponentsTypeInferenceWorkerConstant = 1;

/** 选出与组件相关的声明文件内容，按相关性排序并缓存。 */
function componentDeclarationFiles(
  componentName: string,
  declarationFiles: Record<string, string>,
): string[] {
  let prefix = componentName.split(".")[0].toLowerCase(),
    cacheByFiles =
      ComponentsDeclarationResolverElementCache.get(declarationFiles);
  cacheByFiles === undefined &&
    ComponentsDeclarationResolverElementCache.set(
      declarationFiles,
      (cacheByFiles = new Map()),
    );
  let cachedTexts = cacheByFiles.get(prefix);
  if (cachedTexts !== undefined) return cachedTexts;
  let designSystemPrefix =
      "ds/" +
      prefix
        .replace(/[^a-z0-9_-]+/g, "-")
        .replace(/^[-_]+/, "")
        .slice(0, 64)
        .replace(/-+$/, "") +
      "/",
    pathRelevance = (filePath: string) => {
      let lowerPath = filePath.toLowerCase();
      return Number(
        lowerPath.startsWith("ds/")
          ? lowerPath.startsWith(designSystemPrefix)
          : lowerPath.startsWith(prefix),
      );
    },
    sortedTexts = Object.entries(declarationFiles)
      .filter(
        ([, text]) =>
          !typeExpressionTooDeep(text),
      )
      .sort(
        ([pathA], [pathB]) =>
          pathRelevance(pathB) - pathRelevance(pathA) ||
          (pathA < pathB ? -1 : pathA > pathB ? 1 : 0),
      )
      .map(([, text]) => text);
  cacheByFiles.set(prefix, sortedTexts);
  return sortedTexts;
}
/** 当前环境是否支持用 Worker 与 Blob 做类型推断。 */
function supportsTypeInferenceWorker(): boolean {
  return typeof Worker != "undefined" && typeof Blob != "undefined";
}
/** 取得（必要时创建）类型推断 Worker；重复调用返回同一个实例。 */
function getTypeInferenceWorker(): Worker {
  if (ComponentsTypeInferenceWorkerCurrentState !== null)
    return ComponentsTypeInferenceWorkerCurrentState;
  ComponentsTypeInferenceWorkerCreateObjectURLValue ??= URL.createObjectURL(
    new Blob([propertyScrubberSource], {
      type: "text/javascript",
    }),
  );
  let worker = new Worker(
    ComponentsTypeInferenceWorkerCreateObjectURLValue,
  );
  worker.onmessage = (message) => {
    let data = message.data as WorkerResponse;
    let entry = ComponentsTypeInferenceWorkerCache.get(
      data.id,
    );
    entry !== undefined &&
      (ComponentsTypeInferenceWorkerCache.delete(data.id),
      clearTimeout(entry.timer),
      entry.resolve(Array.isArray(data.specs) ? data.specs : []));
  };
  worker.onerror = () => {
    console.warn(
      "design (props panel): the type-declaration reader could not run here \u2014 showing values only",
    );
    ComponentsTypeInferenceWorkerCurrentState === worker &&
      terminateTypeInferenceWorker();
  };
  return (ComponentsTypeInferenceWorkerCurrentState = worker);
}
/** 停止 Worker，并让所有等待中的请求得到空结果。 */
function terminateTypeInferenceWorker(): void {
  ComponentsTypeInferenceWorkerCurrentState?.terminate();
  ComponentsTypeInferenceWorkerCurrentState = null;
  for (let pendingRequest of ComponentsTypeInferenceWorkerCache.values()) {
    clearTimeout(pendingRequest.timer);
    pendingRequest.resolve([]);
  }
  ComponentsTypeInferenceWorkerCache.clear();
}
/** 把推断请求交给 Worker；超时或环境不支持时返回空结果。 */
function inferPropsInWorker(
  candidateNames: string[],
  declarationTexts: string[],
): Promise<InferredProp[]> {
  return ComponentsTypeInferenceWorkerObservedElements.has(declarationTexts)
    ? Promise.resolve([])
    : new Promise((resolve) => {
        let requestId = ComponentsTypeInferenceWorkerConstant++,
          timeoutTimer = setTimeout(() => {
            ComponentsTypeInferenceWorkerCache.has(requestId) &&
              (ComponentsTypeInferenceWorkerObservedElements.add(declarationTexts),
              console.warn(
                "design (props panel): reading the design system's type declarations took over " +
                  String(ComponentsDeclarationResolverDelayMs) +
                  " ms \u2014 showing values only",
              ),
              terminateTypeInferenceWorker());
          }, ComponentsDeclarationResolverDelayMs);
        ComponentsTypeInferenceWorkerCache.set(requestId, {
          resolve: resolve,
          timer: timeoutTimer,
          texts: declarationTexts,
        });
        try {
          getTypeInferenceWorker().postMessage({
            id: requestId,
            names: candidateNames,
            texts: declarationTexts,
            keep: ComponentsDeclarationResolverNameTypeValueValues,
          } as WorkerRequest);
        } catch {
          console.warn(
            "design (props panel): the type-declaration reader could not start here \u2014 showing values only",
          );
          terminateTypeInferenceWorker();
        }
      });
}
/** 读取某个组件在某组声明文件上的缓存结果。 */
function cachedInferredComponentProps(
  componentName: string,
  declarationTexts: Record<string, string>,
): InferredProp[] | undefined {
  return ComponentsTypeInferenceWorkerElementCache.get(declarationTexts)?.get(componentName);
}
/** 推断已安装组件的属性：优先 Worker，无法使用时同步推断，并缓存结果。 */
async function inferInstalledComponentProps(
  componentName: string,
  declarationFiles: Record<string, string>,
): Promise<InferredProp[]> {
  let cachedProps = cachedInferredComponentProps(componentName, declarationFiles);
  if (cachedProps !== undefined) return cachedProps;
  let declarationTexts = componentDeclarationFiles(componentName, declarationFiles),
    items: InferredProp[] = [];
  if (declarationTexts.length > 0) {
    let candidateNames = componentTypeCandidates(componentName);
    items = supportsTypeInferenceWorker()
      ? await inferPropsInWorker(candidateNames, declarationTexts)
      : inferPropsFromDeclarations(
          candidateNames,
          declarationTexts,
          ComponentsDeclarationResolverNameTypeValueValues,
        );
  }
  let entry = ComponentsTypeInferenceWorkerElementCache.get(declarationFiles);
  entry === undefined &&
    ComponentsTypeInferenceWorkerElementCache.set(
      declarationFiles,
      (entry = new Map()),
    );
  entry.set(componentName, items);
  return items;
}
export {
  cachedInferredComponentProps,
  componentDeclarationFiles,
  ComponentsTypeInferenceWorkerCache,
  ComponentsTypeInferenceWorkerConstant,
  ComponentsTypeInferenceWorkerCreateObjectURLValue,
  ComponentsTypeInferenceWorkerCurrentState,
  ComponentsTypeInferenceWorkerElementCache,
  ComponentsTypeInferenceWorkerObservedElements,
  getTypeInferenceWorker,
  inferInstalledComponentProps,
  inferPropsInWorker,
  supportsTypeInferenceWorker,
  terminateTypeInferenceWorker,
};
