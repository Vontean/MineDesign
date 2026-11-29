/**
 * 设计说明：带 `spec` 字段的便签，记录原型代码里看不出来的意图与约定。
 * `spec.boards` 是关联画板的文件路径，可以为空；一条说明可关联多块画板，一块画板也可有多条说明。
 */
export interface DesignNoteSpec {
  boards: string[];
}

interface NoteLike {
  id: string;
  kind?: string;
  spec?: DesignNoteSpec;
  x?: number;
  y?: number;
  page?: string;
  [key: string]: unknown;
}

/** 一条说明最多关联的画板数，与 canvas.json 的画板上限同量级，防止异常数据撑大文件。 */
export const maxDesignNoteBoards = 200;

/** 读入 `spec`：只接受对象形式，画板路径去重、去掉非字符串；不是说明时返回 undefined。 */
export function normalizeDesignNoteSpec(raw: unknown): DesignNoteSpec | undefined {
  if (raw === null || typeof raw !== "object" || Array.isArray(raw)) return undefined;
  const boards = (raw as { boards?: unknown }).boards;
  const unique = new Set<string>();
  if (Array.isArray(boards)) {
    for (const file of boards) {
      if (typeof file === "string" && file !== "" && unique.size < maxDesignNoteBoards) unique.add(file);
    }
  }
  return { boards: [...unique] };
}

export function isDesignNote(note: NoteLike | null | undefined): note is NoteLike & { spec: DesignNoteSpec } {
  return note != null && note.kind === undefined && note.spec !== undefined;
}

/** 去掉已不存在的画板；没有变化时原样返回，便于保持引用相等。 */
export function pruneDesignNoteBoards<T extends NoteLike>(notes: T[], files: ReadonlySet<string>): T[] {
  let changed = false;
  const next = notes.map((note) => {
    if (!isDesignNote(note)) return note;
    const boards = note.spec.boards.filter((file) => files.has(file));
    if (boards.length === note.spec.boards.length) return note;
    changed = true;
    return { ...note, spec: { boards } };
  });
  return changed ? next : notes;
}

/** 与某块画板关联的说明，按画布上的阅读顺序（先上后下、再左到右）排列。 */
export function designNotesForArtboard<T extends NoteLike>(notes: readonly T[] | undefined, file: string): T[] {
  return (notes ?? [])
    .filter((note) => isDesignNote(note) && note.spec.boards.includes(file))
    .sort((a, b) => (a.y ?? 0) - (b.y ?? 0) || (a.x ?? 0) - (b.x ?? 0));
}

/** 切换某块画板的关联，返回新的 spec；画板顺序保持用户添加的先后。 */
export function toggleDesignNoteBoard(spec: DesignNoteSpec, file: string): DesignNoteSpec {
  return spec.boards.includes(file)
    ? { boards: spec.boards.filter((item) => item !== file) }
    : { boards: [...spec.boards, file] };
}
