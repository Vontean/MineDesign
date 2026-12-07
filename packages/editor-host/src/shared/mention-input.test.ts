// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest';
import { formatMineDesignRef } from '../../../contracts/src/minedesign-ref.ts';
import type { MentionCatalog, MentionItem } from '../../../contracts/src/mentions.ts';
import { attachMentionInput, renderMentionText } from './mention-input.ts';

const ds = '/w/pine/system';
const button: MentionItem = { kind: 'component', name: 'Button', group: '操作', uri: formatMineDesignRef({ kind: 'component', documentPath: ds, componentName: 'Button' })! };
const accent: MentionItem = { kind: 'token', name: 'accent', group: 'color', detail: '#2f6f4f / #5fbf8a', swatch: ['#2f6f4f', '#5fbf8a'], uri: formatMineDesignRef({ kind: 'token', documentPath: ds, category: 'color', tokenName: 'accent' })! };
const catalog: MentionCatalog = { designSystem: 'Pine', items: [button, accent] };

function setup(source: () => MentionCatalog | null = () => catalog) {
  const field = document.createElement('div');
  field.contentEditable = 'true';
  document.body.append(field);
  let changes = 0;
  const input = attachMentionInput({ field, catalog: source, onChange: () => changes++ });
  /** 模拟在末尾打字：写进文字节点，把光标放到末尾，再发 input。 */
  const type = (text: string) => {
    let node = field.lastChild;
    if (!node || node.nodeType !== 3) node = field.appendChild(document.createTextNode(''));
    (node as Text).appendData(text);
    const range = document.createRange();
    range.setStart(node, (node as Text).length);
    range.collapse(true);
    getSelection()!.removeAllRanges();
    getSelection()!.addRange(range);
    field.dispatchEvent(new Event('input', { bubbles: true }));
  };
  const key = (key: string) => {
    const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
    field.dispatchEvent(event);
    return event;
  };
  const popover = () => document.querySelector<HTMLElement>('.mdn-mention');
  const rows = () => [...document.querySelectorAll<HTMLElement>('.mdn-mention-row')].map(row => row.querySelector('.mdn-mention-title')!.textContent);
  return { field, input, type, key, popover, rows, changes: () => changes };
}

afterEach(() => document.body.replaceChildren());

describe('评论输入框的 @ 引用', () => {
  it('输入 @ 打开类别浏览，下钻后插入 chip，正文写成 @名称并带引用', () => {
    const { input, type, key, popover, rows, field } = setup();
    type('主色改用 @');
    expect(popover()?.hidden).toBe(false);
    expect(rows()).toEqual(['Components', 'Tokens']);
    key('ArrowDown');
    expect(key('ArrowRight').defaultPrevented).toBe(true);
    expect(rows()).toEqual(['Colors']);
    key('Enter');
    expect(rows()).toEqual(['accent']);
    // 空查询时 Backspace 返回上一级，不删字
    expect(key('Backspace').defaultPrevented).toBe(true);
    expect(rows()).toEqual(['Colors']);
    key('Enter');
    key('Tab');
    expect(popover()?.hidden).toBe(true);
    expect(field.querySelector('.mdn-mention-chip-mark-swatch')).not.toBeNull();
    expect(input.value()).toEqual({ text: '主色改用 @accent ', refs: [accent] });
    type('，再深一点');
    expect(input.value().text).toBe('主色改用 @accent，再深一点');
  });

  it('继续输入切换为跨类搜索并高亮命中；Esc 关闭面板保留文字，且不再为同一个 @ 弹出', () => {
    const { input, type, key, popover, rows } = setup();
    type('换成 @btn');
    expect(rows()).toEqual(['Button']);
    expect(document.querySelector('.mdn-mention-section')?.textContent).toBe('Components');
    expect([...document.querySelectorAll('.mdn-mention-title mark')].map(m => m.textContent)).toEqual(['B', 't', 'n']);
    const escape = key('Escape');
    expect(escape.defaultPrevented).toBe(true);
    expect(popover()?.hidden).toBe(true);
    type('x');
    expect(popover()?.hidden).toBe(true);
    expect(input.value()).toEqual({ text: '换成 @btnx', refs: [] });
    // 删掉这个 @ 再在同一位置重新输入，面板照常弹出
    const node = document.querySelector('[contenteditable]')!.lastChild as Text;
    node.deleteData(3, 5);
    type('');
    type('@b');
    expect(popover()?.hidden).toBe(false);
    expect(key('Enter').defaultPrevented).toBe(true);
  });

  it('面板关闭时不拦截 Enter；面板打开时 Enter 不交给宿主提交', () => {
    const { type, key } = setup();
    let submitted = 0;
    const field = document.querySelector('[contenteditable]')!;
    field.addEventListener('keydown', event => { if ((event as KeyboardEvent).key === 'Enter') submitted++; });
    type('普通文字');
    expect(key('Enter').defaultPrevented).toBe(false);
    type(' @');
    key('Enter');
    expect(submitted).toBe(1);
  });

  it('@ 前不是空白或行首时不弹出；没有关联设计系统时提示可引用的范围', () => {
    const { type, popover } = setup(() => ({ designSystem: null, items: [] }));
    type('mail@');
    expect(popover()).toBeNull();
    type(' @');
    expect(document.querySelector('.mdn-mention-empty')?.textContent).toBe('Nothing to reference yet');
    expect(document.querySelector('.mdn-mention-note')).not.toBeNull();
  });

  it('设置内容时把 @名称 还原为 chip，读回内容不变', () => {
    const { input, field } = setup();
    input.setValue('换成 @Button\n主色 @accent', [button, accent]);
    expect(field.querySelectorAll('.mdn-mention-chip')).toHaveLength(2);
    expect(input.value()).toEqual({ text: '换成 @Button\n主色 @accent', refs: [button, accent] });
    const shown = document.createElement('p');
    shown.append(renderMentionText(document, '只有 @accent', [button, accent]));
    expect(shown.querySelector('.mdn-mention-chip')?.getAttribute('title')).toContain(accent.uri);
    expect(shown.textContent).toBe('只有 @accent');
  });
});
