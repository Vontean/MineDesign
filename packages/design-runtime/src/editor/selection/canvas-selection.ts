import { SelectionActionsReplace } from "./actions";

/** 某个画板里选中的元素。 */
export interface ElementSelectionEntry {
  /** 画板组件名；null 表示选区还没有对应的画板内容。 */
  name: string | null;
  /** 选中元素的模板序号。 */
  tids: number[];
  /** 选中元素在画板里的外框（由画板脚本给出）；未知时为 null。 */
  rect: unknown;
  count: number;
  /** 预览回报的元素位于文字内；未回报时没有该字段。 */
  part?: string;
}

/**
 * 画布选区：选中的画板（文件名）、便签（id）与画板内的元素。
 * 选区是不可变值，更新时返回新对象；空选区始终是同一个 emptyCanvasSelection。
 */
export interface CanvasSelection {
  readonly artboards: ReadonlySet<string>;
  readonly notes: ReadonlySet<string>;
  readonly elements: ReadonlyMap<string, ElementSelectionEntry>;
  /** 最近操作的元素所在画板；没有选中元素时为 null。 */
  readonly primary: string | null;
}

/** 只含画板与便签的选区部分。 */
export interface BoardSelection {
  readonly files: ReadonlySet<string>;
  readonly notes: ReadonlySet<string>;
}

/** 一个画板或一个便签。 */
export type BoardItem = { file: string } | { note: string };

/** 合并进现有选区的新选择（例如框选的结果）。 */
export interface IncomingSelection {
  files: Iterable<string>;
  notes: Iterable<string>;
  elements: ReadonlyMap<string, ElementSelectionEntry>;
}

/** 画板脚本回报选区后，画布该如何处理。 */
export type HostSelectionOutcome =
  | { kind: "confirm" }
  | { kind: "apply"; next: CanvasSelection; pushback?: "clear" };

/** 画板脚本回执的消息标记前缀。 */
export const HostValue = "host:";

// 空选区共用的空集合，保持引用不变。
const noFiles: ReadonlySet<string> = new Set();
const noElements: ReadonlyMap<string, ElementSelectionEntry> = new Map();

export const emptyCanvasSelection: CanvasSelection = {
  artboards: noFiles,
  notes: noFiles,
  elements: noElements,
  primary: null,
};
export const emptyBoardSelection: BoardSelection = { files: noFiles, notes: noFiles };

export const boardSelectionCount = (boards: BoardSelection): number => boards.files.size + boards.notes.size;

export const hasBoardSelection = (boards: BoardSelection, item: BoardItem): boolean =>
  "file" in item ? boards.files.has(item.file) : boards.notes.has(item.note);

export const boardSelectionItems = (item: BoardItem): BoardSelection =>
  "file" in item ? { files: new Set([item.file]), notes: noFiles } : { files: noFiles, notes: new Set([item.note]) };

export const isEmptyCanvasSelection = (selection: CanvasSelection): boolean =>
  selection.artboards.size === 0 && selection.notes.size === 0 && selection.elements.size === 0;

export const canvasBoardSelection = (selection: CanvasSelection): BoardSelection => ({
  files: selection.artboards,
  notes: selection.notes,
});

/** 只选了画板或便签、没有选任何元素。 */
export const canvasElementSelectionCount = (selection: CanvasSelection): boolean =>
  selection.elements.size === 0 && selection.artboards.size + selection.notes.size > 0;

/** 画板或便签在选区里存在则取消、不存在则加入；返回新的选区部分。 */
export function toggleBoardSelection(selection: BoardSelection, item: BoardItem): BoardSelection {
  const files = new Set(selection.files);
  const notes = new Set(selection.notes);
  const [targetSet, targetKey] = "file" in item ? [files, item.file] : [notes, item.note];
  targetSet.has(targetKey) ? targetSet.delete(targetKey) : targetSet.add(targetKey);
  return { files, notes };
}

/** 由三部分构造选区；全空时返回共用的 emptyCanvasSelection。primary 不在 elements 里时取第一个有元素的画板。 */
export function createCanvasSelection(
  artboards: ReadonlySet<string>,
  annotations: ReadonlySet<string>,
  elements: ReadonlyMap<string, ElementSelectionEntry>,
  primary?: string | null,
): CanvasSelection {
  if (artboards.size === 0 && annotations.size === 0 && elements.size === 0) return emptyCanvasSelection;
  const resolvedPrimary = primary != null && elements.has(primary) ? primary : (elements.keys().next().value ?? null);
  return { artboards, notes: annotations, elements, primary: resolvedPrimary };
}

export function selectionFromParts(
  artboards: ReadonlySet<string>,
  notes: ReadonlySet<string>,
  elements: ReadonlyMap<string, ElementSelectionEntry>,
  primary?: string | null,
): CanvasSelection {
  return createCanvasSelection(artboards, notes, elements, primary);
}

/** 只含画板与便签的选区（不含元素）。 */
export function selectionFromBoards(boards: BoardSelection): CanvasSelection {
  return createCanvasSelection(boards.files, boards.notes, noElements, null);
}

export function selectionFromArtboards(artboards: ReadonlySet<string>): CanvasSelection {
  return selectionFromBoards({ files: artboards, notes: noFiles });
}

/** 在现有选区上切换一批画板与便签；不再被选中的画板同时丢掉它的元素选区。 */
export function toggleCanvasSelection(selection: CanvasSelection, boards: IncomingBoards): CanvasSelection {
  let boardSelection = canvasBoardSelection(selection);
  for (const file of boards.files) boardSelection = toggleBoardSelection(boardSelection, { file });
  for (const note of boards.notes) boardSelection = toggleBoardSelection(boardSelection, { note });
  let elements = selection.elements;
  for (const file of boardSelection.files)
    if (!selection.artboards.has(file) && elements.has(file)) {
      const entries = new Map(elements);
      entries.delete(file);
      elements = entries;
    }
  return createCanvasSelection(boardSelection.files, boardSelection.notes, elements, selection.primary);
}

type IncomingBoards = { files: Iterable<string>; notes: Iterable<string> };

/** 只选中一个画板里的元素，清空其他所有选择。 */
export function selectionFromElements(file: string, entry: ElementSelectionEntry): CanvasSelection {
  return createCanvasSelection(noFiles, noFiles, new Map([[file, entry]]), file);
}

/** 把画板里的元素选区升级为选中整个画板（元素选区被丢弃）。 */
export function promoteToArtboardSelection(selection: CanvasSelection, file: string): CanvasSelection {
  if (selection.artboards.has(file) && !selection.elements.has(file)) return selection;
  const artboards = selection.artboards.has(file) ? selection.artboards : new Set([...selection.artboards, file]);
  let elements = selection.elements;
  if (elements.has(file)) {
    const entries = new Map(elements);
    entries.delete(file);
    elements = entries;
  }
  return createCanvasSelection(artboards, selection.notes, elements, selection.primary);
}

/**
 * 已选中画板时，再选这个画板里原本没选的元素，应当升级为选中整个画板而不是混合选择。
 */
export function shouldPromoteElementSelection(
  selection: CanvasSelection,
  file: string,
  tids: readonly number[],
): boolean {
  const currentTids = selection.elements.get(file)?.tids ?? [];
  return selection.artboards.size > 0 && tids.some((tid) => !currentTids.includes(tid));
}

/**
 * 设置一个画板里的元素选区。isAdditive 为 false 时替换整个选区（entry 为空则清空）；
 * 为 true 时在现有选区上叠加，必要时升级为选中整个画板。
 */
export function setCanvasElementSelection(
  selection: CanvasSelection,
  file: string,
  entry: ElementSelectionEntry | null | undefined,
  isAdditive: boolean,
): CanvasSelection {
  if (!isAdditive) return entry == null ? emptyCanvasSelection : selectionFromElements(file, entry);
  if (entry != null && shouldPromoteElementSelection(selection, file, entry.tids))
    return promoteToArtboardSelection(selection, file);
  const entries = new Map(selection.elements);
  entry == null ? entries.delete(file) : entries.set(file, entry);
  return createCanvasSelection(selection.artboards, selection.notes, entries, entry != null ? file : selection.primary);
}

/** 对一个画板里的一批元素逐个切换选中状态（Shift 点击）。 */
export function toggleCanvasElementIds(
  selection: CanvasSelection,
  file: string,
  tids: readonly number[],
  entryInfo: { name: string | null; rect?: unknown },
): CanvasSelection {
  const entry = selection.elements.get(file);
  const nextTids = entry ? entry.tids.filter((tid) => !tids.includes(tid)) : [];
  for (const tid of tids) (!entry || !entry.tids.includes(tid)) && nextTids.push(tid);
  return updateCanvasElementSelection(selection, file, nextTids, entryInfo);
}

/** 把一个画板的元素选区设为 items（空数组表示取消）。 */
export function updateCanvasElementSelection(
  selection: CanvasSelection,
  file: string,
  items: readonly number[],
  entryInfo: { name: string | null; rect?: unknown },
): CanvasSelection {
  if (shouldPromoteElementSelection(selection, file, items)) return promoteToArtboardSelection(selection, file);
  const entries = new Map(selection.elements);
  items.length === 0
    ? entries.delete(file)
    : entries.set(file, { name: entryInfo.name, tids: [...items], rect: entryInfo.rect ?? null, count: items.length });
  return createCanvasSelection(selection.artboards, selection.notes, entries, items.length > 0 ? file : selection.primary);
}

const copyEntry = (entry: ElementSelectionEntry, tids: number[]): ElementSelectionEntry => ({
  name: entry.name,
  tids,
  rect: null,
  count: tids.length,
});

/**
 * 把框选等得到的新选择并入现有选区。
 * isToggle 为 true（Shift）时与现有选区逐项切换，否则替换；已选中画板的元素选区并入画板选择。
 */
export function mergeCanvasSelection(
  selection: CanvasSelection,
  incoming: IncomingSelection,
  isToggle: boolean,
): CanvasSelection {
  let artboards: Set<string>;
  let notes: Set<string>;
  const entries = new Map<string, ElementSelectionEntry>();
  if (isToggle) {
    let boardSelection = canvasBoardSelection(selection);
    for (const file of incoming.files) boardSelection = toggleBoardSelection(boardSelection, { file });
    for (const note of incoming.notes) boardSelection = toggleBoardSelection(boardSelection, { note });
    artboards = new Set(boardSelection.files);
    notes = new Set(boardSelection.notes);
    for (const [file, currentEntry] of selection.elements) {
      const incomingTids = incoming.elements.get(file)?.tids ?? [];
      const mergedTids = [
        ...currentEntry.tids.filter((tid) => !incomingTids.includes(tid)),
        ...incomingTids.filter((tid) => !currentEntry.tids.includes(tid)),
      ];
      mergedTids.length > 0 && entries.set(file, copyEntry(currentEntry, mergedTids));
    }
    for (const [file, incomingEntry] of incoming.elements)
      !selection.elements.has(file) &&
        incomingEntry.tids.length > 0 &&
        entries.set(file, copyEntry(incomingEntry, [...incomingEntry.tids]));
  } else {
    artboards = new Set(incoming.files);
    notes = new Set(incoming.notes);
    for (const [file, incomingEntry] of incoming.elements)
      incomingEntry.tids.length > 0 && entries.set(file, copyEntry(incomingEntry, [...incomingEntry.tids]));
  }
  if (artboards.size > 0)
    for (const [file, entry] of entries) {
      const previousTids = isToggle ? (selection.elements.get(file)?.tids ?? []) : [];
      (entry.tids.some((tid) => !previousTids.includes(tid)) || artboards.has(file)) &&
        (entries.delete(file), artboards.add(file));
    }
  return createCanvasSelection(artboards, notes, entries, selection.primary);
}

/** 只保留 shouldKeep 为真的画板，同时丢掉被移除画板里的元素选区。没有变化时返回原对象。 */
export function filterSelectedArtboards(
  selection: CanvasSelection,
  shouldKeep: (file: string) => boolean,
): CanvasSelection {
  const keptArtboards = new Set([...selection.artboards].filter(shouldKeep));
  const keptEntries = new Map([...selection.elements].filter(([file]) => shouldKeep(file)));
  return keptArtboards.size === selection.artboards.size && keptEntries.size === selection.elements.size
    ? selection
    : createCanvasSelection(keptArtboards, selection.notes, keptEntries, selection.primary);
}

/** 整体替换元素选区，画板与便签选择不变。 */
export function replaceSelectedElements(
  selection: CanvasSelection,
  elements: ReadonlyMap<string, ElementSelectionEntry>,
  primary?: string | null,
): CanvasSelection {
  return createCanvasSelection(selection.artboards, selection.notes, elements, primary);
}

/** 只保留 shouldKeep 为真的画板里的元素选区。没有变化时返回原对象。 */
export function filterSelectedElements(
  selection: CanvasSelection,
  shouldKeep: (file: string) => boolean,
): CanvasSelection {
  const entries = new Map([...selection.elements].filter(([file]) => shouldKeep(file)));
  return entries.size === selection.elements.size
    ? selection
    : createCanvasSelection(selection.artboards, selection.notes, entries, selection.primary);
}

/**
 * 画板内容重新解析后，把 file 的元素选区对应到新的元素序号。
 * resolveTids 把旧序号映射为新序号（找不到时为 null）；全部找不到则取消该画板的元素选区；没有变化时返回原对象。
 */
export function synchronizeSelectedElementIds(
  selection: CanvasSelection,
  file: string,
  resolveTids: (tids: number[]) => ReadonlyArray<number | null | undefined>,
): CanvasSelection {
  const entry = selection.elements.get(file);
  if (!entry || (entry.name != null && entry.name !== SelectionActionsReplace(file))) return selection;
  const liveTids: number[] =
    entry.name == null ? [] : resolveTids(entry.tids).filter((tid): tid is number => tid != null);
  if (liveTids.length === 0) return filterSelectedElements(selection, (candidate) => candidate !== file);
  if (liveTids.length === entry.tids.length && liveTids.every((tid, index) => tid === entry.tids[index]))
    return selection;
  const entries = new Map(selection.elements);
  entries.set(file, {
    ...entry,
    tids: liveTids,
    rect: null,
    count: liveTids.length === entry.tids.length ? entry.count : liveTids.length,
  });
  return createCanvasSelection(selection.artboards, selection.notes, entries, selection.primary);
}

/**
 * 画板重新解析后同步选区，并给出是否需要通知画板脚本重新显示选框。
 * next 是同步后的选区；tell 是需要重新推给画板的元素序号，不需要通知时为 null
 * （选区不属于当前画板内容，或没有变化且仍是原来聚焦的画板）。
 */
export function reconcileSelectedElementIds(
  selection: CanvasSelection,
  file: string,
  resolveTids: ((tids: number[]) => ReadonlyArray<number | null | undefined>) | null | undefined,
  previousFile: string | null | undefined,
): { next: CanvasSelection; tell: number[] | null } {
  const synced = synchronizeSelectedElementIds(selection, file, resolveTids ?? (() => []));
  const entry = synced.elements.get(file);
  const isCurrent = entry != null && entry.name === SelectionActionsReplace(file);
  return { next: synced, tell: isCurrent && !(synced === selection && file === previousFile) ? entry.tids : null };
}

/** 只保留 shouldKeep 为真的便签。没有变化时返回原对象。 */
export function filterSelectedAnnotations(
  selection: CanvasSelection,
  shouldKeep: (noteId: string) => boolean,
): CanvasSelection {
  const values = new Set([...selection.notes].filter(shouldKeep));
  return values.size === selection.notes.size
    ? selection
    : createCanvasSelection(selection.artboards, values, selection.elements, selection.primary);
}

/** 取消画板与便签的选择，保留元素选区。没有可取消的内容时返回原对象。 */
export function clearSelectedBoards(selection: CanvasSelection): CanvasSelection {
  return selection.artboards.size === 0 && selection.notes.size === 0
    ? selection
    : createCanvasSelection(noFiles, noFiles, selection.elements, selection.primary);
}

/**
 * 画板脚本回报了 file 里的选中元素，决定画布怎么处理。
 * 回执（re 以 HostValue 开头）只在画布已有该画板的元素选区且不需要升级时更新选区，否则要求画布重新确认；
 * 用户直接点选则按 additive 叠加或替换，叠加到需要升级时同时要求画板清除自己的选框（pushback）。
 */
export function applyHostSelectionResponse(
  selection: CanvasSelection,
  file: string,
  response: { entry: ElementSelectionEntry | null | undefined; additive?: boolean; re?: string | null },
): HostSelectionOutcome {
  const { entry } = response;
  if (response.re != null && response.re.startsWith(HostValue)) {
    if (entry == null || !selection.elements.has(file) || shouldPromoteElementSelection(selection, file, entry.tids))
      return { kind: "confirm" };
    const entries = new Map(selection.elements);
    entries.set(file, entry);
    return { kind: "apply", next: createCanvasSelection(selection.artboards, selection.notes, entries, file) };
  }
  return response.additive
    ? entry != null && shouldPromoteElementSelection(selection, file, entry.tids)
      ? { kind: "apply", next: promoteToArtboardSelection(selection, file), pushback: "clear" }
      : { kind: "apply", next: setCanvasElementSelection(selection, file, entry, true) }
    : { kind: "apply", next: setCanvasElementSelection(selection, file, entry, false) };
}
