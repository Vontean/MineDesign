import { describe, expect, it } from 'vitest';
import { formatMineDesignRef } from './minedesign-ref.ts';
import {
  EMPTY_MENTION_NAV, backMentionNav, enterMentionRow, matchMention, mentionRefsInText, mentionRows, mentionSegments,
  moveMentionNav, readMentionCatalog, readMentionRefs, searchMentions, tokenGroups, type MentionCatalog, type MentionItem,
} from './mentions.ts';

const ds = '/w/pine/system';
const design = '/w/pine/app';
const uri = (ref: Parameters<typeof formatMineDesignRef>[0]) => formatMineDesignRef(ref)!;
const component = (name: string, group = '操作'): MentionItem => ({ kind: 'component', name, group, uri: uri({ kind: 'component', documentPath: ds, componentName: name }) });
const token = (group: string, name: string, detail: string, swatch?: string[]): MentionItem => ({ kind: 'token', name, group, detail, ...(swatch ? { swatch } : {}), uri: uri({ kind: 'token', documentPath: ds, category: group, tokenName: name }) });
const catalog: MentionCatalog = {
  designSystem: 'Pine',
  items: [
    component('Button'),
    component('ButtonGroup'),
    component('Badge', '基础'),
    token('radius', 'radius-md', '10px'),
    token('color', 'accent', '#2f6f4f / #5fbf8a', ['#2f6f4f', '#5fbf8a']),
    token('color', 'surface-elevated', '#ffffff / #202124', ['#ffffff', '#202124']),
    token('spacing', 'space-4', '16px'),
    token('custom', 'brand-gradient', 'linear'),
    { kind: 'asset', name: 'check-circle.svg', group: 'Icons', detail: 'assets/Icons/check-circle.svg', uri: uri({ kind: 'asset', documentPath: ds, assetPath: 'assets/Icons/check-circle.svg' }) },
    { kind: 'artboard', name: '移动端 · 今天', group: 'states', detail: 'Mobile.dc.html', uri: uri({ kind: 'artboard', documentPath: design, artboardFile: 'Mobile.dc.html' }) },
    { kind: 'file', name: '布局', detail: 'layout.md', uri: uri({ kind: 'file', documentPath: ds, filePath: 'layout.md' }) },
  ],
};

describe('@ 引用目录与面板状态', () => {
  it('根视图按固定顺序列出有内容的类别与数量；没有设计系统时只剩画板', () => {
    expect(mentionRows(catalog, EMPTY_MENTION_NAV)).toEqual([
      { type: 'branch', category: 'components', count: 3 },
      { type: 'branch', category: 'tokens', count: 5 },
      { type: 'branch', category: 'assets', count: 1 },
      { type: 'branch', category: 'artboards', count: 1 },
      { type: 'branch', category: 'docs', count: 1 },
    ]);
    const boards = { designSystem: null, items: catalog.items.filter(item => item.kind === 'artboard') };
    expect(mentionRows(boards, EMPTY_MENTION_NAV)).toEqual([{ type: 'branch', category: 'artboards', count: 1 }]);
    expect(mentionRows({ designSystem: null, items: [] }, EMPTY_MENTION_NAV)).toEqual([]);
  });

  it('设计变量二次下钻：常见分类在前，未知分类按出现顺序在后', () => {
    expect(tokenGroups(catalog)).toEqual(['color', 'spacing', 'radius', 'custom']);
    const step = enterMentionRow(EMPTY_MENTION_NAV, mentionRows(catalog, EMPTY_MENTION_NAV)[1]);
    expect(step).toEqual({ nav: { path: ['tokens'], query: '', active: 0 } });
    const tokens = (step as { nav: typeof EMPTY_MENTION_NAV }).nav;
    const groups = mentionRows(catalog, tokens);
    expect(groups[0]).toEqual({ type: 'branch', category: 'tokens', group: 'color', count: 2 });
    const colors = (enterMentionRow(tokens, groups[0]) as { nav: typeof EMPTY_MENTION_NAV }).nav;
    expect(colors.path).toEqual(['tokens', 'color']);
    const rows = mentionRows(catalog, colors);
    expect(rows.map(row => row.type === 'item' && row.item.name)).toEqual(['accent', 'surface-elevated']);
    expect(enterMentionRow(colors, rows[1])).toEqual({ insert: catalog.items[5] });
  });

  it('返回上一级并高亮刚离开的分支；根视图无法再返回', () => {
    expect(backMentionNav(catalog, { path: ['tokens', 'radius'], query: '', active: 0 })).toEqual({ path: ['tokens'], query: '', active: 2 });
    expect(backMentionNav(catalog, { path: ['tokens'], query: '', active: 0 })).toEqual({ path: [], query: '', active: 1 });
    expect(backMentionNav(catalog, EMPTY_MENTION_NAV)).toBeNull();
  });

  it('上下移动循环，空列表停在 0', () => {
    const rows = mentionRows(catalog, EMPTY_MENTION_NAV);
    expect(moveMentionNav(EMPTY_MENTION_NAV, rows, -1).active).toBe(4);
    expect(moveMentionNav({ ...EMPTY_MENTION_NAV, active: 4 }, rows, 1).active).toBe(0);
    expect(moveMentionNav(EMPTY_MENTION_NAV, [], 1).active).toBe(0);
  });

  it('跨类模糊搜索：连续片段、逐字缩写与分类都能命中，并标出名称里的高亮片段', () => {
    expect(matchMention(catalog.items[0], 'btn')?.ranges).toEqual([[0, 1], [2, 3], [5, 6]]);
    expect(matchMention(catalog.items[5], 'surface.elevated')?.ranges).toEqual([[0, 7], [8, 16]]);
    expect(matchMention(catalog.items[3], 'MD')?.ranges).toEqual([[7, 9]]);
    expect(matchMention(catalog.items[0], 'xyz')).toBeNull();
    // 只命中分类时低分、不高亮
    expect(matchMention(catalog.items[6], 'spacing')).toEqual({ score: 10, ranges: [] });
    const results = searchMentions(catalog, 'button');
    expect(results.map(row => row.item.name)).toEqual(['Button', 'ButtonGroup']);
    expect(results[0].section).toBe('components');
    const grouped = mentionRows(catalog, { path: ['tokens', 'color'], query: 'a', active: 0 });
    // 搜索不受当前下钻位置限制，按类别分组
    const sections = grouped.map(row => row.type === 'item' && row.section);
    expect([...new Set(sections)]).toEqual(['components', 'tokens/color', 'tokens/spacing', 'tokens/radius', 'tokens/custom', 'assets', 'artboards', 'docs']);
    expect(searchMentions(catalog, '今天')[0]).toMatchObject({ section: 'artboards', ranges: [[6, 8]] });
  });

  it('正文按最长名称切成文字与 @chip，并只保留正文里出现的引用', () => {
    const refs = [catalog.items[0], catalog.items[1], catalog.items[4]];
    expect(mentionSegments('换成 @ButtonGroup，主色 @accent。@Button', refs)).toEqual([
      { text: '换成 ' }, { ref: refs[1] }, { text: '，主色 ' }, { ref: refs[2] }, { text: '。' }, { ref: refs[0] },
    ]);
    expect(mentionSegments('没有引用 @nobody', refs)).toEqual([{ text: '没有引用 @nobody' }]);
    expect(mentionRefsInText('@accent 与 @accent 和 @Button', refs)).toEqual([refs[2], refs[0]]);
  });

  it('核对引用与目录：URI 必须能解析且与种类一致，重复与非法项被丢弃', () => {
    const good = catalog.items[4];
    expect(readMentionRefs([good, good, { ...good, kind: 'component' }, { ...good, uri: 'https://x' }, { ...good, name: '' }, null])).toEqual([good]);
    expect(readMentionCatalog(catalog)).toEqual(catalog);
    expect(readMentionCatalog({ designSystem: null, items: [{ ...good, swatch: [1] }] })).toBeNull();
    expect(readMentionCatalog({ designSystem: 3, items: [] })).toBeNull();
  });
});
