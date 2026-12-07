/**
 * 评论 @ 引用：可引用对象目录、下钻浏览与跨类搜索的状态，以及正文与引用之间的转换。
 * 不依赖 DOM 与 Node：后端生成目录，外壳与编辑器面板据此显示 @ 面板与 @chip。
 * 正文只保存可读的 `@名称`，精确定位交给同条评论的 `refs`（每项带 `minedesign://` URI）。
 */
import { parseMineDesignRef } from './minedesign-ref.ts';

export type MentionKind = 'component' | 'token' | 'asset' | 'artboard' | 'file';
/** @ 面板根视图的类别，顺序即显示顺序。 */
export const MENTION_CATEGORIES = ['components', 'tokens', 'assets', 'artboards', 'docs'] as const;
export type MentionCategory = (typeof MENTION_CATEGORIES)[number];
/** 设计变量的常见分类（tokens.json 的键），其余分类排在后面、保持文件顺序。 */
export const TOKEN_GROUP_ORDER = ['color', 'type', 'spacing', 'radius', 'shadow', 'duration', 'zIndex'] as const;

const CATEGORY_OF: Record<MentionKind, MentionCategory> = {
  component: 'components', token: 'tokens', asset: 'assets', artboard: 'artboards', file: 'docs',
};
const URI_KIND: Record<string, MentionKind> = {
  component: 'component', token: 'token', asset: 'asset', artboard: 'artboard', file: 'file',
};

/**
 * 一个可引用对象，插入评论后原样作为引用保存。`name` 是正文里的 `@名称`；`group` 是子分类（设计变量的分类键、
 * 素材组、组件分组）；`detail` 是给人和 Agent 看的关键语义值（色值、尺寸、文件名）；`swatch` 是颜色变量的浅/深色。
 */
export interface MentionItem {
  kind: MentionKind;
  name: string;
  uri: string;
  group?: string;
  detail?: string;
  swatch?: string[];
}
export type MentionRef = MentionItem;

/** 当前作品可引用的对象。`designSystem` 是关联设计系统的标题；没有关联时为 null，只有画板可引用。 */
export interface MentionCatalog {
  designSystem: string | null;
  items: MentionItem[];
}

export const MENTION_LIMITS = { items: 2000, refs: 50, name: 200, group: 100, detail: 300, uri: 4096, swatch: 100 } as const;

export function mentionCategory(kind: MentionKind): MentionCategory {
  return CATEGORY_OF[kind];
}

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const text = (value: unknown, max: number): value is string => typeof value === 'string' && value.length > 0 && value.length <= max && !/[\u0000-\u001f\u007f]/.test(value);

/** 核对一个引用：字段长度、种类与 URI 一致（URI 必须能被 `parseMineDesignRef` 解析，元素引用不在 @ 范围内）。 */
export function readMentionItem(value: unknown): MentionItem | null {
  if (!isRecord(value) || !text(value.name, MENTION_LIMITS.name) || !text(value.uri, MENTION_LIMITS.uri)) return null;
  const parsed = parseMineDesignRef(value.uri);
  if (!parsed || URI_KIND[parsed.kind] !== value.kind) return null;
  if (value.group !== undefined && !text(value.group, MENTION_LIMITS.group)) return null;
  if (value.detail !== undefined && !text(value.detail, MENTION_LIMITS.detail)) return null;
  const swatch = value.swatch;
  if (swatch !== undefined && !(Array.isArray(swatch) && swatch.length >= 1 && swatch.length <= 2 && swatch.every(c => text(c, MENTION_LIMITS.swatch)))) return null;
  return {
    kind: value.kind as MentionKind,
    name: value.name,
    uri: value.uri,
    ...(value.group !== undefined ? { group: value.group as string } : {}),
    ...(value.detail !== undefined ? { detail: value.detail as string } : {}),
    ...(swatch !== undefined ? { swatch: [...(swatch as string[])] } : {}),
  };
}

/** 评论里保存的引用：丢掉不合规的项，同一 URI 只留第一项，最多 `MENTION_LIMITS.refs` 项。 */
export function readMentionRefs(value: unknown): MentionRef[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const refs: MentionRef[] = [];
  for (const entry of value) {
    const ref = readMentionItem(entry);
    if (!ref || seen.has(ref.uri)) continue;
    seen.add(ref.uri);
    refs.push(ref);
    if (refs.length >= MENTION_LIMITS.refs) break;
  }
  return refs;
}

/** 核对外壳转给编辑器的目录；格式不对时 null。 */
export function readMentionCatalog(value: unknown): MentionCatalog | null {
  if (!isRecord(value) || !Array.isArray(value.items) || value.items.length > MENTION_LIMITS.items) return null;
  if (value.designSystem !== null && !text(value.designSystem, MENTION_LIMITS.name)) return null;
  const items = value.items.map(readMentionItem);
  if (items.some(item => !item)) return null;
  return { designSystem: value.designSystem as string | null, items: items as MentionItem[] };
}

// ---------- 浏览与搜索 ----------

/** 面板状态：`path` 为空是根视图，`['tokens']` 是类别，`['tokens', 'color']` 是设计变量的分类；`query` 非空时为跨类搜索。 */
export interface MentionNav {
  path: string[];
  query: string;
  active: number;
}

export type MentionRow =
  | { type: 'branch'; category: MentionCategory; group?: string; count: number }
  /** `section` 是搜索结果的分组（类别，设计变量带分类：`tokens/color`）；`ranges` 是名称里命中的片段 [起, 止)。 */
  | { type: 'item'; item: MentionItem; section?: string; ranges: [number, number][] };

export const EMPTY_MENTION_NAV: MentionNav = { path: [], query: '', active: 0 };

function categoryItems(catalog: MentionCatalog, category: string): MentionItem[] {
  return catalog.items.filter(item => CATEGORY_OF[item.kind] === category);
}

/** 设计变量的分类：常见分类在前，其余按目录里第一次出现的顺序。 */
export function tokenGroups(catalog: MentionCatalog): string[] {
  const groups: string[] = [];
  for (const item of catalog.items) if (item.kind === 'token' && item.group && !groups.includes(item.group)) groups.push(item.group);
  const rank = (group: string) => {
    const known = (TOKEN_GROUP_ORDER as readonly string[]).indexOf(group);
    return known < 0 ? TOKEN_GROUP_ORDER.length : known;
  };
  return groups.map((group, index) => ({ group, index })).sort((a, b) => rank(a.group) - rank(b.group) || a.index - b.index).map(entry => entry.group);
}

const SEPARATORS = /[\s\-_./·]/;

/**
 * 名称或描述是否命中查询。名称里的连续片段得分最高（开头更高），其次是忽略分隔符后的逐字命中（`btn` → `Button`，
 * `surfaceelev` → `surface-elevated`）；名称没命中时再看分类、类别与描述，只算低分、不高亮。
 */
export function matchMention(item: MentionItem, query: string): { score: number; ranges: [number, number][] } | null {
  const q = query.trim().toLowerCase();
  if (!q) return { score: 0, ranges: [] };
  const name = item.name.toLowerCase();
  const at = name.indexOf(q);
  if (at >= 0) return { score: 100 - Math.min(at, 20) + (at === 0 ? 20 : 0) + (q.length === name.length ? 20 : 0), ranges: [[at, at + q.length]] };
  const chars = [...q].filter(c => !SEPARATORS.test(c));
  const ranges: [number, number][] = [];
  let next = 0;
  let gaps = 0;
  for (let i = 0; i < name.length && next < chars.length; i++) {
    if (name[i] !== chars[next]) continue;
    const last = ranges[ranges.length - 1];
    if (last && last[1] === i) last[1] = i + 1;
    else {
      if (last) gaps++;
      ranges.push([i, i + 1]);
    }
    next++;
  }
  // 逐字命中允许少量间断，避免长名称里零散的字母也算命中
  if (chars.length && next === chars.length && gaps <= Math.max(2, Math.floor(chars.length / 2))) {
    return { score: 60 - gaps * 5 - Math.min(ranges[0][0], 10), ranges };
  }
  const hay = [item.group, item.detail, CATEGORY_OF[item.kind], item.kind].filter(Boolean).join(' ').toLowerCase();
  return hay.includes(q) ? { score: 10, ranges: [] } : null;
}

const sectionOf = (item: MentionItem) => (item.kind === 'token' && item.group ? `tokens/${item.group}` : CATEGORY_OF[item.kind]);

/** 跨类搜索：按类别（设计变量再按分类）分组，组内按得分；最多 `limit` 项。 */
export function searchMentions(catalog: MentionCatalog, query: string, limit = 60): Extract<MentionRow, { type: 'item' }>[] {
  const groups = tokenGroups(catalog);
  const sectionRank = (section: string) => {
    const [category, group] = section.split('/');
    return MENTION_CATEGORIES.indexOf(category as MentionCategory) * 1000 + (group ? groups.indexOf(group) : 0);
  };
  const hits = catalog.items.flatMap((item, index) => {
    const match = matchMention(item, query);
    return match ? [{ item, index, section: sectionOf(item), ...match }] : [];
  });
  // 先按得分取前 limit 项，再按分组排列，免得低分的类别挤掉高分结果
  const kept = hits.sort((a, b) => b.score - a.score || a.index - b.index).slice(0, limit);
  return kept
    .sort((a, b) => sectionRank(a.section) - sectionRank(b.section) || b.score - a.score || a.index - b.index)
    .map(({ item, section, ranges }) => ({ type: 'item' as const, item, section, ranges }));
}

/** 当前面板显示的行。没有关联设计系统时目录里只有画板，根视图因此只有画板一类。 */
export function mentionRows(catalog: MentionCatalog, nav: MentionNav): MentionRow[] {
  if (nav.query.trim()) return searchMentions(catalog, nav.query);
  const [category, group] = nav.path;
  if (!category) {
    return MENTION_CATEGORIES.flatMap(id => {
      const count = categoryItems(catalog, id).length;
      return count ? [{ type: 'branch' as const, category: id, count }] : [];
    });
  }
  const items = categoryItems(catalog, category);
  if (category === 'tokens' && !group) {
    return tokenGroups(catalog).map(id => ({ type: 'branch' as const, category: 'tokens' as const, group: id, count: items.filter(item => item.group === id).length }));
  }
  return items.filter(item => group === undefined || item.group === group).map(item => ({ type: 'item' as const, item, ranges: [] }));
}

/** ↑/↓：在可选的行之间循环移动。 */
export function moveMentionNav(nav: MentionNav, rows: readonly MentionRow[], delta: number): MentionNav {
  if (!rows.length) return { ...nav, active: 0 };
  return { ...nav, active: (((nav.active + delta) % rows.length) + rows.length) % rows.length };
}

/** Enter/Tab/→ 在分支上：下钻一层；在对象上：交给调用方插入。 */
export function enterMentionRow(nav: MentionNav, row: MentionRow | undefined): { nav: MentionNav } | { insert: MentionItem } | null {
  if (!row) return null;
  if (row.type === 'item') return { insert: row.item };
  return { nav: { path: row.group ? [row.category, row.group] : [row.category], query: '', active: 0 } };
}

/** ←、空查询时的 Backspace、面包屑返回：回到上一级，并高亮刚离开的那一项。 */
export function backMentionNav(catalog: MentionCatalog, nav: MentionNav): MentionNav | null {
  if (!nav.path.length) return null;
  const path = nav.path.slice(0, -1);
  const left = nav.path[nav.path.length - 1];
  const rows = mentionRows(catalog, { path, query: '', active: 0 });
  const active = rows.findIndex(row => row.type === 'branch' && (path.length ? row.group === left : row.category === left));
  return { path, query: '', active: Math.max(0, active) };
}

// ---------- 正文与引用 ----------

export type MentionSegment = { text: string } | { ref: MentionRef };

/**
 * 把评论正文切成文字与 @chip：在每个 `@` 处取名称最长的匹配引用（`@Button` 与 `@ButtonGroup` 不混淆）。
 * 正文里没出现的引用不显示；没有引用时整段是文字。
 */
export function mentionSegments(body: string, refs: readonly MentionRef[]): MentionSegment[] {
  const sorted = [...refs].sort((a, b) => b.name.length - a.name.length);
  const segments: MentionSegment[] = [];
  let plain = '';
  for (let i = 0; i < body.length; ) {
    const ref = body[i] === '@' ? sorted.find(candidate => body.startsWith(candidate.name, i + 1)) : undefined;
    if (!ref) {
      plain += body[i++];
      continue;
    }
    if (plain) segments.push({ text: plain });
    plain = '';
    segments.push({ ref });
    i += ref.name.length + 1;
  }
  if (plain) segments.push({ text: plain });
  return segments;
}

/** 正文里实际出现的引用（按首次出现顺序、同一 URI 只算一次）；保存评论前用它去掉已删掉的 @chip。 */
export function mentionRefsInText(body: string, refs: readonly MentionRef[]): MentionRef[] {
  const seen = new Set<string>();
  const used: MentionRef[] = [];
  for (const segment of mentionSegments(body, refs)) {
    if (!('ref' in segment) || seen.has(segment.ref.uri)) continue;
    seen.add(segment.ref.uri);
    used.push(segment.ref);
  }
  return used;
}
