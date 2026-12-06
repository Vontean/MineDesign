/** Restored application module; prepare first, initialize in original order. */
import {
  type Dynamic,
} from "../../runtime-types";
import { propertyScrubberSource } from "../../dependencies";
import { ComponentsDeclarationResolverDelayMs, ComponentsDeclarationResolverElementCache, ComponentsDeclarationResolverNameTypeValueValues, componentTypeCandidates, inferPropsFromDeclarations, typeExpressionTooDeep } from "./declaration-resolver";

const ComponentsTypeInferenceWorkerObservedElements = new WeakSet();
const ComponentsTypeInferenceWorkerCache = new Map();
const ComponentsTypeInferenceWorkerElementCache = new WeakMap();

let ComponentsTypeInferenceWorkerCurrentState: Worker | null = null;
let ComponentsTypeInferenceWorkerCreateObjectURLValue: string | null = null;
let ComponentsTypeInferenceWorkerConstant = 1;

function componentDeclarationFiles(
  componentName?: Dynamic,
  declarationFiles?: Dynamic,
) {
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
function supportsTypeInferenceWorker() {
  return typeof Worker !== "undefined" && typeof Blob !== "undefined";
}
function getTypeInferenceWorker() {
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
    let entry = ComponentsTypeInferenceWorkerCache.get(
      message.data.id,
    );
    entry !== undefined &&
      (ComponentsTypeInferenceWorkerCache.delete(message.data.id),
      clearTimeout(entry.timer),
      entry.resolve(Array.isArray(message.data.specs) ? message.data.specs : []));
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
function terminateTypeInferenceWorker() {
  ComponentsTypeInferenceWorkerCurrentState?.terminate();
  ComponentsTypeInferenceWorkerCurrentState = null;
  for (let pendingRequest of ComponentsTypeInferenceWorkerCache.values() as Dynamic) {
    clearTimeout(pendingRequest.timer);
    pendingRequest.resolve([]);
  }
  ComponentsTypeInferenceWorkerCache.clear();
}
function inferPropsInWorker(candidateNames?: Dynamic, declarationTexts?: Dynamic) {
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
          });
        } catch {
          console.warn(
            "design (props panel): the type-declaration reader could not start here \u2014 showing values only",
          );
          terminateTypeInferenceWorker();
        }
      });
}
function cachedInferredComponentProps(
  componentName?: Dynamic,
  declarationTexts?: Dynamic,
) {
  return ComponentsTypeInferenceWorkerElementCache.get(declarationTexts)?.get(componentName);
}
async function inferInstalledComponentProps(
  componentName?: Dynamic,
  declarationFiles?: Dynamic,
): Promise<Dynamic> {
  let cachedProps = cachedInferredComponentProps(componentName, declarationFiles);
  if (cachedProps !== undefined) return cachedProps;
  let declarationTexts = componentDeclarationFiles(componentName, declarationFiles),
    items = [];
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
