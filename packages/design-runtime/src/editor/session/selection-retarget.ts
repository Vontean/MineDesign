/** 可重定向的选区：只读取名字、tid 列表与最后一项标签。 */
interface RetargetableSelection<T> {
  readonly name: string;
  readonly tids: T[];
  readonly tag?: string;
}

/** 判断两个 tid 列表是否逐项相同。 */
function sameTids<T>(left?: readonly T[], right?: readonly T[]): boolean {
  if (left === right) return true;
  if (!left || !right || left.length !== right.length) return false;
  return left.every((tid: T, index: number): boolean => tid === right[index]);
}

/**
 * 模型替换后，把根画板上的当前选区改指向新的 tid 列表。
 * 非根画板选区或空列表返回 null（不重定向）；`changed` 表示 tid 与原来不同。
 */
function retargetedSelection<T>(
  previous: RetargetableSelection<T> | null | undefined,
  rootName: string,
  relocatedTids: T[] | undefined,
  tagOfLast: (tid: T) => string | null | undefined,
): { selection: RetargetableSelection<T>; changed: boolean } | null {
  // 调用方总在取得重定向列表后调用；传入 undefined 与原实现一样在读取 length 时抛错。
  if (previous?.name !== rootName || relocatedTids!.length === 0) return null;
  return {
    selection: {
      ...previous,
      // 保持原实现：缺失时与原来一样抛错。
      tids: relocatedTids!,
      tag: tagOfLast(relocatedTids![relocatedTids!.length - 1]) ?? previous.tag,
    },
    changed: !sameTids(previous.tids, relocatedTids),
  };
}

/** document 捕获 keydown：仅修饰键或长按重复不消耗 picker 选区同步。 */
function keyConsumesSelectionSync(
  keyEvent: { key: string; repeat?: boolean },
  modifierOnlyKeys: { has(key: string): boolean },
): boolean {
  return !(modifierOnlyKeys.has(keyEvent.key) || keyEvent.repeat);
}

export { keyConsumesSelectionSync, retargetedSelection };
