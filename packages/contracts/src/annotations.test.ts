import { describe, expect, it } from 'vitest';
import {
  canSendFeedback,
  draftAnnotations,
  editAnnotation,
  feedbackContent,
  markAnnotationsResolved,
  markAnnotationsSent,
  mergeSavedAnnotations,
  normalizeAnnotations,
  restoreAnnotation,
  visibleAnnotations,
} from './annotations.mjs';

const AT = '2026-11-17T08:00:00.000Z';
const note = (id: string, extra: Record<string, unknown> = {}) => ({ id, anchor: `Main.dc.html#${id}`, label: `目标 ${id}`, text: `意见 ${id}`, sourceVersion: 'v1', ...extra });

describe('批注状态', () => {
  it('旧数据没有状态时视为草稿，未知状态也按草稿处理', () => {
    const input = [note('a'), note('b', { status: 'sent', sentAt: AT }), note('c', { status: 'archived' })];
    expect(normalizeAnnotations(input).map(n => n.status)).toEqual(['draft', 'sent', 'draft']);
    expect(input[0]).not.toHaveProperty('status');
    expect(normalizeAnnotations(undefined)).toEqual([]);
  });

  it('编辑草稿只改文字，目标与来源版本不变', () => {
    const input = [note('a'), note('b')];
    const result = editAnnotation(input, 'a', '  标题再大一点  ');
    expect(result[0]).toEqual({ ...note('a'), text: '标题再大一点', status: 'draft' });
    expect(result[1].text).toBe('意见 b');
    expect(input[0].text).toBe('意见 a');
  });

  it('编辑已发送的评论后回到草稿，去掉发送时间与来源版本', () => {
    const result = editAnnotation([note('a', { status: 'sent', sentAt: AT })], 'a', '再紧凑一些');
    expect(result[0]).toEqual({ id: 'a', anchor: 'Main.dc.html#a', label: '目标 a', text: '再紧凑一些', status: 'draft' });
  });

  it('空文字、文字未变或已解决的评论不保存修改', () => {
    const sent = [note('a', { status: 'sent', sentAt: AT })];
    expect(editAnnotation(sent, 'a', '   ')[0]).toEqual(sent[0]);
    expect(editAnnotation(sent, 'a', '意见 a')[0].status).toBe('sent');
    const resolved = [note('a', { status: 'resolved', resolvedAt: AT })];
    expect(editAnnotation(resolved, 'a', '新意见')[0].text).toBe('意见 a');
  });

  it('发送只把列出的草稿标为已发送，并记录发送时间', () => {
    const input = [note('a'), note('b'), note('c', { status: 'resolved', resolvedAt: AT })];
    const result = markAnnotationsSent(input, ['a', 'c'], AT);
    expect(result.map(n => n.status)).toEqual(['sent', 'draft', 'resolved']);
    expect(result[0].sentAt).toBe(AT);
    expect(result[2]).not.toHaveProperty('sentAt');
    expect(input[0]).not.toHaveProperty('sentAt');
  });

  it('解决可以作用于草稿与已发送的评论，并记录解决时间', () => {
    const input = [note('a'), note('b', { status: 'sent', sentAt: AT }), note('c')];
    const result = markAnnotationsResolved(input, ['a', 'b'], AT);
    expect(result.map(n => n.status)).toEqual(['resolved', 'resolved', 'draft']);
    expect(result[1]).toMatchObject({ sentAt: AT, resolvedAt: AT });
  });

  it('可见列表含草稿与已发送，不含已解决，保持原顺序', () => {
    const input = [note('a', { status: 'sent' }), note('b', { status: 'resolved' }), note('c')];
    expect(visibleAnnotations(input).map(n => n.id)).toEqual(['a', 'c']);
    expect(draftAnnotations(input).map(n => n.id)).toEqual(['c']);
  });

  it('只恢复指定的已解决评论，使用当前版本并清除上轮时间', () => {
    const input = [
      note('a', { status: 'resolved', sentAt: AT, resolvedAt: AT }),
      note('b', { status: 'resolved', resolvedAt: AT }),
      note('c', { status: 'sent', sentAt: AT }),
      note('d', { status: 'draft' }),
    ];
    const restored = restoreAnnotation(input, 'a', 'v2');
    expect(restored).toEqual([{ ...note('a'), status: 'draft', sourceVersion: 'v2' }, ...input.slice(1)]);
    expect(input[0]).toMatchObject({ status: 'resolved', sourceVersion: 'v1', sentAt: AT, resolvedAt: AT });
    for (const id of ['a', 'c', 'd', 'missing']) {
      expect(restoreAnnotation(restored, id, 'v3')).toEqual(restored);
    }
    expect(draftAnnotations(restored).map(n => n.id)).toEqual(['a', 'd']);
    expect(markAnnotationsSent(editAnnotation(restored, 'a', '再调整'), ['a'], AT)[0])
      .toMatchObject({ status: 'sent', sourceVersion: 'v2', text: '再调整' });
  });

  it('发送内容只含草稿；没有草稿时只有补充说明也能发送', () => {
    const input = [note('a', { status: 'sent' }), note('b')];
    const content = JSON.parse(feedbackContent({ document: '/w/app', editor: 'design', annotations: input, message: '整体更紧凑' }));
    expect(content).toMatchObject({ kind: 'minedesign-feedback', document: '/w/app', editor: 'design', message: '整体更紧凑' });
    expect(content.annotations.map((n: { id: string }) => n.id)).toEqual(['b']);
    expect(canSendFeedback(input, '')).toBe(true);
    expect(canSendFeedback([note('a', { status: 'sent' })], '  ')).toBe(false);
    expect(canSendFeedback([note('a', { status: 'sent' })], '整体更紧凑')).toBe(true);
  });

  it('整组保存不能把已解决的评论改回草稿或已发送', () => {
    const stored = [note('a', { status: 'resolved', resolvedAt: AT }), note('b', { status: 'sent', sentAt: AT })];
    const incoming = [note('a', { status: 'sent', sentAt: AT, text: '旧副本' }), note('b', { status: 'sent', sentAt: AT })];
    const result = mergeSavedAnnotations(stored, incoming);
    expect(result.map(n => [n.id, n.status])).toEqual([['a', 'resolved'], ['b', 'sent']]);
    expect(result[0]).toEqual(stored[0]);
  });

  it('外壳没有传入的已解决评论保留，未解决的按删除处理，新评论加入', () => {
    const stored = [note('a', { status: 'resolved', resolvedAt: AT }), note('b', { status: 'sent', sentAt: AT }), note('c')];
    const result = mergeSavedAnnotations(stored, [note('c'), note('d')]);
    expect(result.map(n => [n.id, n.status])).toEqual([['c', 'draft'], ['d', 'draft'], ['a', 'resolved']]);
    expect(mergeSavedAnnotations(undefined, [note('d')]).map(n => n.id)).toEqual(['d']);
  });

  it('传入里标为已解决的评论按传入保存（手动解决）', () => {
    const result = mergeSavedAnnotations([note('a', { status: 'sent', sentAt: AT })], [note('a', { status: 'resolved', sentAt: AT, resolvedAt: AT })]);
    expect(result[0]).toMatchObject({ status: 'resolved', resolvedAt: AT });
  });

  it('未知 id 不报错，内容不变', () => {
    const input = [note('a')];
    expect(editAnnotation(input, 'missing', '新意见')).toEqual(normalizeAnnotations(input));
    expect(markAnnotationsSent(input, ['missing'], AT)).toEqual(normalizeAnnotations(input));
    expect(markAnnotationsResolved(input, ['missing'], AT)).toEqual(normalizeAnnotations(input));
  });

  it('编辑可替换 @ 引用；省略引用时保留原引用，空数组去掉全部引用', () => {
    const button = { kind: 'component', name: 'Button', uri: 'minedesign://design-system/%2Fds/component/Button' };
    const input = [note('a', { text: '换成 @Button', refs: [button] })];
    expect(editAnnotation(input, 'a', '换成 @Button 吧')[0].refs).toEqual([button]);
    expect(editAnnotation(input, 'a', '不用组件了', [])[0]).not.toHaveProperty('refs');
    // 只改引用也算修改
    expect(editAnnotation([note('a', { text: '换成 @Button' })], 'a', '换成 @Button', [button])[0].refs).toEqual([button]);
  });

  it('发送内容正文保持 @名称，并在末尾附去重的 references 映射表', () => {
    const accent = { kind: 'token', name: 'accent', uri: 'minedesign://design-system/%2Fds/token/color/accent', group: 'color', detail: '#2f6f4f / #5fbf8a', swatch: ['#2f6f4f', '#5fbf8a'] };
    const button = { kind: 'component', name: 'Button', uri: 'minedesign://design-system/%2Fds/component/Button' };
    const input = [
      note('a', { text: '主色改用 @accent', refs: [accent] }),
      note('b', { text: '换成 @Button，颜色 @accent', refs: [button, accent, { name: 'bad' }] }),
      note('c', { status: 'sent', text: '@Button', refs: [button] }),
    ];
    const text = feedbackContent({ document: '/w/app', editor: 'design', annotations: input, message: '' });
    const content = JSON.parse(text);
    expect(content.annotations.map((n: { text: string }) => n.text)).toEqual(['主色改用 @accent', '换成 @Button，颜色 @accent']);
    expect(content.annotations[1].references).toEqual(['@Button', '@accent']);
    expect(content.annotations[0]).not.toHaveProperty('refs');
    expect(content.references).toEqual([
      { mention: '@accent', kind: 'token', group: 'color', value: '#2f6f4f / #5fbf8a', uri: accent.uri },
      { mention: '@Button', kind: 'component', uri: button.uri },
    ]);
    expect(Object.keys(content).at(-1)).toBe('references');
    expect(JSON.parse(feedbackContent({ document: '/w/app', editor: 'design', annotations: [note('x')], message: '' }))).not.toHaveProperty('references');
  });
});
