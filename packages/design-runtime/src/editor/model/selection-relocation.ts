/** Restored application module; prepare first, initialize in original order. */
import type { DcEditorModelInstance } from "./dc-editor-model";
import { DcTplAttribute } from "../html/authoring";

/** 重定位用的元素索引。 */
interface RelocationIndex {
  n: number;
  parent: (number | null)[];
  depth: number[];
  end: number[];
  own: string[];
  exact: string[];
  key: string[];
  sig(id: number): string;
  bare(id: number): boolean;
  withSource(signature: string, tagName: string, subtreeSize: number): number[];
  tag(id: number): string;
  kids(id: number): number[];
}

/** 前后两份模型的索引与签名对应关系。 */
interface ModelRelocationPair {
  prev: RelocationIndex;
  now: RelocationIndex;
  to(id: number): number | null;
  head: number;
  tail: number;
}

/** 一处选择或文字编辑位置。 */
interface ModelSelectionState {
  name?: string;
  tids: number[];
  seq?: number;
}

const ModelSelectionRelocationLimit = 2e4;
const maxRelocationTextLength = 1024;
const ModelSelectionRelocationImul = (text: string): string => {
  let hash = 2166136261;
  for (let index = 0; index < text.length; index++)
    hash = Math.imul(hash ^ text.charCodeAt(index), 16777619);
  return "\\#" + text.length + "#" + (hash >>> 0).toString(36);
};
const ModelSelectionRelocationReplace = (text: string): string =>
  text.length > maxRelocationTextLength
    ? ModelSelectionRelocationImul(text)
    : text.replace(
        /[\u0000-\u0004\\]/g,
        (char: string): string => "\\" + char.charCodeAt(0),
      );
var ModelSelectionRelocationElementCache: WeakMap<
  DcEditorModelInstance,
  { nowModel: DcEditorModelInstance; pair: ModelRelocationPair }
>;
let ModelSelectionRelocationConstant = 0;
const ModelSelectionRelocationMap = (ids: (number | null)[]): (number | null)[] =>
  ids.map(
    (id: number | null): number | null =>
      id != null && ids.indexOf(id) !== ids.lastIndexOf(id)
        ? null
        : id,
  );
const ModelSelectionRelocationIncludes = (text: string): string =>
  text.includes("") ? text.slice(text.indexOf("")) : "";
function indexModelForRelocation(model: DcEditorModelInstance): RelocationIndex {
  let elementCount = model.elementCount(),
    parentIds: (number | null)[] = [],
    depths: number[] = [],
    tagNames: string[] = [],
    ownSignatures: string[] = [],
    exactSignatures: string[] = [],
    isPreformatted: boolean[] = [],
    keys: string[] = [],
    subtreeEnds: number[] = new Array(elementCount).fill(0);
  for (let index = 0; index < elementCount; index++) {
    let parentId = model.parentTid(index),
      element = model.element(index);
    parentIds.push(parentId);
    depths.push(parentId == null ? 0 : depths[parentId] + 1);
    tagNames.push(element?.tagName ?? "");
    if (parentId != null && !(parentId < index))
      throw new Error(
        "element " +
          index +
          " has parent " +
          parentId +
          ": not numbered in document order",
      );
    let ownSignature = ModelSelectionRelocationReplace(tagNames[index]);
    for (let attribute of (element ? [...element.attributes] : []))
      attribute.name !== DcTplAttribute &&
        (ownSignature +=
          "" +
          ModelSelectionRelocationReplace(attribute.name) +
          "=" +
          ModelSelectionRelocationReplace(attribute.value));
    let exactSignature = ownSignature;
    isPreformatted.push(
      /^(pre|textarea)$/i.test(tagNames[index]) ||
        (parentId != null && isPreformatted[parentId]),
    );
    if (element && !/^(style|script)$/i.test(tagNames[index])) {
      let text = "",
        childElementCount = 0,
        flushText = (): void => {
          let normalizedText = isPreformatted[index]
            ? text
            : text.replace(/[ \t\n\f\r]+/g, " ").replace(/^ | $/g, "");
          normalizedText !== "" &&
            ((ownSignature += "" + ModelSelectionRelocationReplace(normalizedText)),
            (exactSignature +=
              "" + ModelSelectionRelocationReplace(normalizedText) + "" + childElementCount));
          text = "";
        };
      for (let childNode of [...element.childNodes])
        childNode.nodeType === 3
          ? (text += childNode.nodeValue ?? "")
          : childNode.nodeType === 1 && (flushText(), childElementCount++);
      flushText();
    }
    ownSignatures.push(ownSignature);
    exactSignatures.push(exactSignature);
    keys.push(depths[index] + "" + exactSignature);
  }
  for (let id = elementCount - 1; id >= 0; id--) {
    subtreeEnds[id] = Math.max(subtreeEnds[id], id + 1);
    // 已判断父节点非空，索引可用。
    parentIds[id] != null &&
// 上面的条件已确认父节点非空。
      (subtreeEnds[parentIds[id]!] = Math.max(
// 上面的条件已确认父节点非空。
        subtreeEnds[parentIds[id]!],
        subtreeEnds[id],
      ));
  }
  let signatureCache = new Map<number, string>(),
    getSubtreeSignature = (id: number): string => {
      let signature = signatureCache.get(id);
      if (signature == null) {
        signature = "";
        for (let descendantId = id; descendantId < subtreeEnds[id]; descendantId++)
          signature +=
            depths[descendantId] - depths[id] + "" + exactSignatures[descendantId] + "\0";
        signatureCache.set(id, signature);
      }
      return signature;
    },
    isBareSubtree = (id: number): boolean => {
      for (let descendantId = id; descendantId < subtreeEnds[id]; descendantId++)
        if (
          ownSignatures[descendantId] !== ModelSelectionRelocationReplace(tagNames[descendantId])
        )
          return false;
      return true;
    },
    withSourceCache = new Map<string, Map<string, number[]>>();
  return {
    n: elementCount,
    parent: parentIds,
    depth: depths,
    end: subtreeEnds,
    own: ownSignatures,
    exact: exactSignatures,
    key: keys,
    sig: getSubtreeSignature,
    bare: isBareSubtree,
    withSource: (
      signature: string,
      tagName: string,
      subtreeSize: number,
    ): number[] => {
      let cacheKey = tagName + " " + subtreeSize,
        bucketsBySignature = withSourceCache.get(cacheKey);
      if (!bucketsBySignature) {
        bucketsBySignature = new Map();
        for (let index = 0; index < elementCount; index++) {
          if (subtreeEnds[index] - index !== subtreeSize || tagNames[index] !== tagName)
            continue;
          let bucket = bucketsBySignature.get(getSubtreeSignature(index));
          bucket ? bucket.push(index) : bucketsBySignature.set(getSubtreeSignature(index), [index]);
        }
        withSourceCache.set(cacheKey, bucketsBySignature);
      }
      return bucketsBySignature.get(signature) ?? [];
    },
    tag: (id: number): string => tagNames[id] ?? "",
    kids: (id: number): number[] => model.childTids(id),
  };
}
function buildModelSignatureLookup(
  previousIndex: RelocationIndex,
  currentIndex: RelocationIndex,
): (id: number) => number | null {
  let lookupCache = new Map<number, number | null>();
  return (id: number): number | null => {
    if (!lookupCache.has(id)) {
      let signature = previousIndex.sig(id),
        candidates: number[] =
          (previousIndex.bare(id)
            ? []
            : previousIndex.withSource(
                signature,
                previousIndex.tag(id),
                previousIndex.end[id] - id,
              )
          ).length === 1
            ? currentIndex.withSource(
                signature,
                previousIndex.tag(id),
                previousIndex.end[id] - id,
              )
            : [];
      lookupCache.set(id, candidates.length === 1 ? candidates[0] : null);
    }
    // 缓存项在上面已经写入。
    return lookupCache.get(id)!;
  };
}
function getModelRelocationPair(previousModel: DcEditorModelInstance, currentModel: DcEditorModelInstance): ModelRelocationPair {
  let cachedEntry = ModelSelectionRelocationElementCache.get(previousModel);
  if (cachedEntry?.nowModel === currentModel) return cachedEntry.pair;
  let previousIndex = indexModelForRelocation(previousModel),
    currentIndex = indexModelForRelocation(currentModel),
    headLength = 0;
  for (
    ;
    headLength < previousIndex.n &&
    headLength < currentIndex.n &&
    previousIndex.key[headLength] === currentIndex.key[headLength];

  )
    headLength++;
  let tailLength = 0;
  for (
    ;
    tailLength < previousIndex.n &&
    tailLength < currentIndex.n &&
    previousIndex.key[previousIndex.n - 1 - tailLength] === currentIndex.key[currentIndex.n - 1 - tailLength];

  )
    tailLength++;
  let pair: ModelRelocationPair = {
    prev: previousIndex,
    now: currentIndex,
    to: buildModelSignatureLookup(previousIndex, currentIndex),
    head: headLength,
    tail: tailLength,
  };
  ModelSelectionRelocationElementCache.set(previousModel, {
    nowModel: currentModel,
    pair: pair,
  });
  return pair;
}
function relocateModelElementIds(
  previousModel: unknown,
  currentModel: unknown,
  elementIds: number[],
): (number | null)[] {
  if (previousModel === currentModel) return [...elementIds];
  try {
    // 传进来的是 DcEditorModel 的窄视图，运行时是同一模型实例。
    let uniqueIds: number[] = [...new Set(elementIds)],
      relocatedIds = ModelSelectionRelocationMap(
// 传入的是 DcEditorModel 的窄视图，运行时是同一模型实例。
        matchModelElementIds(previousModel as DcEditorModelInstance, currentModel as DcEditorModelInstance, uniqueIds),
      );
    return elementIds.map(
      (id: number): number | null => relocatedIds[uniqueIds.indexOf(id)],
    );
  } catch (error) {
    ModelSelectionRelocationConstant++;
    console.warn(
      "[dc-editor] the selection could not be followed, so it is dropped:",
      error,
    );
    return elementIds.map((): null => null);
  }
}
function matchModelElementIds(
  previousModel: DcEditorModelInstance,
  currentModel: DcEditorModelInstance,
  elementIds: number[],
): (number | null)[] {
  if (
    previousModel.elementCount() > ModelSelectionRelocationLimit ||
    currentModel.elementCount() > ModelSelectionRelocationLimit
  )
    return elementIds.map((): null => null);
  // 缓存项由 has/set 保证存在，下面的读取可以直接解包。
  let {
      prev: previousIndex,
      now: currentIndex,
      to: lookupBySignature,
      head: headLength,
      tail: tailLength,
    } = getModelRelocationPair(previousModel, currentModel),
    sizeDelta = currentIndex.n - previousIndex.n,
    findMatchingSubtrees = (
      sourceIndex: RelocationIndex,
      sourceId: number,
      targetIndex: RelocationIndex,
      targetParentId: number,
    ): number[] => {
      let subtreeSize = sourceIndex.end[sourceId] - sourceId,
        matches: number[] = [];
      for (
        let candidateId = targetParentId + 1;
        candidateId + subtreeSize <= targetIndex.end[targetParentId];
        candidateId++
      ) {
        if (targetIndex.end[candidateId] - candidateId !== subtreeSize) continue;
        let isMatch = true;
        for (let index = 0; isMatch && index < subtreeSize; index++)
          isMatch =
            targetIndex.exact[candidateId + index] ===
              sourceIndex.exact[sourceId + index] &&
            targetIndex.depth[candidateId + index] - targetIndex.depth[candidateId] ===
              sourceIndex.depth[sourceId + index] - sourceIndex.depth[sourceId];
        isMatch && matches.push(candidateId);
      }
      return matches;
    },
    alignedIdCache = new Map<number, number | null>(),
    getAlignedId = (id: number): number | null => (
      alignedIdCache.has(id) || alignedIdCache.set(id, computeAlignedId(id)),
// 缓存项由 has/set 保证存在。
      alignedIdCache.get(id)!
    ),
    computeAlignedId = (id: number): number | null => {
      if (
        !(
          id <= headLength &&
          previousIndex.n - previousIndex.end[id] <= tailLength &&
          id < currentIndex.n &&
          currentIndex.depth[id] === previousIndex.depth[id] &&
          currentIndex.end[id] === currentIndex.n - (previousIndex.n - previousIndex.end[id])
        )
      )
        return null;
      let isOwnUnchanged = currentIndex.own[id] === previousIndex.own[id],
        movedMatches = findMatchingSubtrees(previousIndex, id, currentIndex, id);
      if (movedMatches.length > 0)
        return movedMatches.length === 1 && !isOwnUnchanged && !previousIndex.bare(id)
          ? movedMatches[0]
          : null;
      if (
        currentIndex.tag(id) !== previousIndex.tag(id) ||
        findMatchingSubtrees(currentIndex, id, previousIndex, id).length > 0
      )
        return null;
      for (
        let descendantId = id + 1;
        descendantId < currentIndex.end[id];
        descendantId++
      )
        if (
          currentIndex.own[descendantId] === previousIndex.own[id] &&
          !(descendantId < headLength || descendantId >= currentIndex.n - tailLength)
        )
          return null;
      if (!isOwnUnchanged) {
        for (
          let descendantId = id + 1;
          descendantId < previousIndex.end[id];
          descendantId++
        )
          if (
            previousIndex.own[descendantId] === currentIndex.own[id] &&
            !(descendantId >= previousIndex.n - tailLength)
          )
            return null;
      }
      return id;
    },
    relocateByPosition = (id: number): number | null => {
      if (
        previousIndex.end[id] <= headLength &&
        currentIndex.end[id] === previousIndex.end[id]
      )
        return id;
      if (previousIndex.n - id > tailLength) return null;
      for (
        let ancestorId = previousIndex.parent[id];
        ancestorId != null;
        ancestorId = previousIndex.parent[ancestorId]
      )
        if (!(ancestorId >= previousIndex.n - tailLength || getAlignedId(ancestorId) === ancestorId))
          return null;
      return id + sizeDelta;
    },
    relocateByAncestor = (id: number): number | null => {
      for (
        let ancestorId: number | null = id;
        ancestorId != null;
        ancestorId = previousIndex.parent[ancestorId]
      )
        if (previousIndex.kids(ancestorId).length >= 2 && lookupBySignature(ancestorId) != null)
          // 上面的判断已确认返回值非空。
          return lookupBySignature(ancestorId)! + (id - ancestorId);
      return null;
    };
  return elementIds.map((id: number): number | null => {
    if (!(id >= 0 && id < previousIndex.n)) return null;
    let relocatedId: number | null =
      relocateByPosition(id) ?? relocateByAncestor(id) ?? getAlignedId(id);
    return relocatedId != null &&
      /^(style|script)$/i.test(previousIndex.tag(id)) &&
      previousModel.element(id)?.textContent !==
        currentModel.element(relocatedId)?.textContent
      ? null
      : relocatedId;
  });
}
function unchangedAncestorRelocation(
  { prev: prev, now: now }: { prev: RelocationIndex; now: RelocationIndex },
  elementId: number,
): boolean {
  let isUniqueSubtree = (id: number): boolean =>
      prev.withSource(
        prev.sig(id),
        prev.tag(id),
        prev.end[id] - id,
      ).length === 1,
    ancestorId: number | null = prev.parent[elementId] ?? null;
  for (
    ;
    ancestorId !== null && (prev.kids(ancestorId).length < 2 || !isUniqueSubtree(ancestorId));

  )
    ancestorId = prev.parent[ancestorId] ?? null;
  let anchorId = ancestorId ?? elementId;
  return (
    isUniqueSubtree(anchorId) &&
    anchorId < now.n &&
    prev.depth[anchorId] === now.depth[anchorId] &&
    prev.sig(anchorId) === now.sig(anchorId)
  );
}
function hasSameModelPrefix(
  { prev: prev, now: now }: { prev: RelocationIndex; now: RelocationIndex },
  elementId: number,
): boolean {
  if (elementId >= now.n) return false;
  let previousOwnSignatures = new Set(
    prev.own.map(ModelSelectionRelocationIncludes),
  );
  for (let index = 0; index <= elementId; index++) {
    if (
      prev.depth[index] !== now.depth[index] ||
      prev.tag(index) !== now.tag(index)
    )
      return false;
    let ownSignature = ModelSelectionRelocationIncludes(now.own[index]);
    if (
      ownSignature !== "" &&
      ownSignature !== ModelSelectionRelocationIncludes(prev.own[index]) &&
      previousOwnSignatures.has(ownSignature)
    )
      return false;
  }
  return true;
}
function relocateTextElementId(
  previousModel: DcEditorModelInstance,
  currentModel: DcEditorModelInstance,
  elementId: number,
): number | null {
  try {
    if (
      Math.max(previousModel.elementCount(), currentModel.elementCount()) >
      ModelSelectionRelocationLimit
    )
      return null;
    ModelSelectionRelocationElementCache.delete(previousModel);
    let pair = getModelRelocationPair(previousModel, currentModel);
    return Number.isInteger(elementId) && elementId >= 0 && elementId < pair.prev.n
      ? unchangedAncestorRelocation(pair, elementId)
        ? elementId
        : (relocateModelElementIds(previousModel, currentModel, [elementId])[0] ??
          pair.to(elementId) ??
          (hasSameModelPrefix(pair, elementId) ? elementId : null))
      : null;
  } catch (error) {
    ModelSelectionRelocationConstant++;
    console.warn(
// 保持原实现：上面的检查/调用约定保证非空，缺失时与原来一样抛错。
      "[dc-editor] could not work out where the typed text belongs, so it is treated as having no certain place:",
      error,
    );
    return null;
  }
}
function relocateTextEditTarget(
  previousModel: unknown,
  currentModel: unknown,
  elementId: number,
  canEditText: (model: DcEditorModelInstance, id: number) => boolean =
    (model: DcEditorModelInstance, id: number): boolean =>
      model.isTextEditable(id),
): { into: DcEditorModelInstance; tid: number } {
  // 传进来的是 DcEditorModel 的窄视图（shown() 也可能是 null）。
  let relocatedId: number | null = previousModel
// 传入的是 DcEditorModel 的窄视图，运行时是同一模型实例。
    ? relocateTextElementId(previousModel as DcEditorModelInstance, currentModel as DcEditorModelInstance, elementId)
    : elementId;
  // 传进来的是 DcEditorModel 的窄视图（shown() 也可能是 null）。
  return previousModel && (relocatedId === null || !canEditText(currentModel as DcEditorModelInstance, relocatedId))
    ? {
// 传入的是 DcEditorModel 的窄视图，运行时是同一模型实例。
        into: previousModel as DcEditorModelInstance,
        tid: elementId,
      }
    : {
// 传入的是 DcEditorModel 的窄视图，运行时是同一模型实例。
        into: currentModel as DcEditorModelInstance,
        tid: relocatedId ?? elementId,
      };
}
function relocateSingleElementId(
  previousModel: unknown,
  currentModel: unknown,
  elementId: number | null,
): number | null {
  // 传进来的是 DcEditorModel 的窄视图（shown() 也可能是 null）。
  return previousModel
// 传入的是 DcEditorModel 的窄视图，运行时是同一模型实例。
    ? (ModelSelectionRelocationElementCache.delete(previousModel as DcEditorModelInstance),
// 保持原实现：上面的检查/调用约定保证非空，缺失时与原来一样抛错。
      relocateModelElementIds(previousModel, currentModel, [elementId!])[0] ?? null)
    : elementId;
}
function relocateSelectedTextElement(
  previousModel: unknown,
  currentModel: unknown,
  selectedId: number | null,
  textEditId: unknown,
): number | null {
  // finishOpenTextEdit 回传的是 picker 编辑落点 tid（number 或 null）。
  let textEditTarget =
// 保持原实现：上面的检查/调用约定保证非空，缺失时与原来一样抛错。
    textEditId === null ? null : relocateTextEditTarget(previousModel, currentModel, textEditId as number);
  if (textEditTarget && textEditId === selectedId)
    return textEditTarget.into === currentModel ? textEditTarget.tid : null;
  let relocatedSelectedId = relocateSingleElementId(previousModel, currentModel, selectedId);
  // 传进来的是 DcEditorModel 的窄视图，运行时是同一模型实例。
  return relocatedSelectedId !== null &&
    textEditTarget?.into === currentModel &&
// 传入的是 DcEditorModel 的窄视图，运行时是同一模型实例。
    !(currentModel as DcEditorModelInstance).element(relocatedSelectedId)?.contains((currentModel as DcEditorModelInstance).element(textEditTarget!.tid) ?? null)
    ? null
    : relocatedSelectedId;
}
function relocateSelectionRef(
  selectionRef: { current: ModelSelectionState | null },
  ownerName: string | undefined,
  previousModel: unknown,
  currentModel: unknown,
): ModelSelectionState | null | undefined {
  let current = selectionRef.current;
  if (current?.name !== ownerName || previousModel === currentModel) return;
  // 上面的条件已确认 current 非空。
  let relocatedIds: number[] = previousModel
// 保持原实现：上面的检查/调用约定保证非空，缺失时与原来一样抛错。
    ? relocateModelElementIds(previousModel, currentModel, current!.tids).filter(
        (id: number | null): id is number => id != null,
      )
    : [];
  selectionRef.current =
    relocatedIds.length > 0
      ? {
          ...current,
          tids: relocatedIds,
        }
      : null;
  return selectionRef.current;
}
interface ModelSelectionCandidate {
  readonly name?: string;
  readonly tids?: number[];
  readonly seq?: number;
}

function latestSelectionSequence(
  currentSelection: ModelSelectionState | null,
  candidateSelection: ModelSelectionCandidate | null,
  expectedSeq: number,
): ModelSelectionState | ModelSelectionCandidate | null {
  return candidateSelection?.seq === expectedSeq ? candidateSelection : currentSelection;
}
function isOtherSelection(
  selection: ModelSelectionState | null | undefined,
  ownerName: string | null | undefined,
  elementId: number,
): boolean {
  // 保持原实现：null 才短路，undefined 时访问属性与原来一样抛错。
  return (
    selection === null ||
// 保持原实现：上面的检查/调用约定保证非空，缺失时与原来一样抛错。
    (selection!.name === ownerName &&
// 保持原实现：上面的检查/调用约定保证非空，缺失时与原来一样抛错。
      !(selection!.tids.length === 1 && selection!.tids[0] === elementId))
  );
}
function deferSelectionClear(
  selectionRef: { current: unknown },
  token: unknown,
  onClear: () => void,
  delayMs?: number | null,
): void {
  let clearIfCurrent = (clearToken: unknown): void => {
    clearToken !== token ||
      selectionRef.current !== clearIfCurrent ||
      ((selectionRef.current = null), onClear());
  };
  selectionRef.current = clearIfCurrent;
  delayMs != null && setTimeout((): void => clearIfCurrent(token), delayMs);
}
function modelSelectionIdentityGuard(
  model: DcEditorModelInstance,
  elementIds: number[],
): (currentModel: DcEditorModelInstance) => boolean {
  let elements = elementIds.map(
    (id: number): Element | null => model.element(id),
  );
  return (currentModel: DcEditorModelInstance): boolean =>
    currentModel === model &&
    elementIds.every(
      (id: number, index: number): boolean =>
        model.element(id) === elements[index],
    );
}
export {
  buildModelSignatureLookup,
  deferSelectionClear,
  getModelRelocationPair,
  hasSameModelPrefix,
  indexModelForRelocation,
  isOtherSelection,
  latestSelectionSequence,
  matchModelElementIds,
  modelSelectionIdentityGuard,
  ModelSelectionRelocationConstant,
  ModelSelectionRelocationElementCache,
  ModelSelectionRelocationImul,
  ModelSelectionRelocationIncludes,
  ModelSelectionRelocationLimit,
  maxRelocationTextLength,
  ModelSelectionRelocationMap,
  ModelSelectionRelocationReplace,
  relocateModelElementIds,
  relocateSelectedTextElement,
  relocateSelectionRef,
  relocateSingleElementId,
  relocateTextEditTarget,
  relocateTextElementId,
  unchangedAncestorRelocation,
};
export function installEditorModelSelectionRelocation(): () => void {
  return () => {
    ModelSelectionRelocationElementCache = new WeakMap();
  };
}
