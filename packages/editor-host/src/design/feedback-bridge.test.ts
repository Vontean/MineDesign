import { describe, expect, it } from 'vitest';
import type { EditorToHostMessage, HostToEditorMessage } from '@minedesign/contracts/editor-messages';
import type { ParentLink } from '@minedesign/editor-host';
import { createFeedbackBridge } from './feedback-bridge.ts';

function fakeLink() {
  const sent: EditorToHostMessage[] = [];
  const listeners = new Set<(message: HostToEditorMessage) => void>();
  const link: ParentLink = {
    post: message => sent.push(message),
    onMessage: listener => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
  const deliver = (message: HostToEditorMessage) => listeners.forEach(l => l(message));
  return { link, sent, deliver, listeners };
}

describe('createFeedbackBridge', () => {
  it('父窗口推送的草稿可读，变化时通知订阅者', () => {
    const parent = fakeLink();
    const { capability } = createFeedbackBridge(parent.link);
    expect(capability.read().items).toEqual([]);
    let notified = 0;
    capability.subscribe(() => notified++);
    const items = [{ id: 'a', n: 1, label: '工作台', text: '更醒目', status: 'sent' as const }];
    const resolved = [{ id: 'b', label: '页脚', text: '留白', resolvedAt: '2026-11-17T08:00:00Z' }];
    parent.deliver({ type: 'editor:feedback', items, resolved, status: '', canSend: true, busy: false });
    expect(notified).toBe(1);
    expect(capability.read()).toEqual({ items, resolved, status: '', canSend: true, busy: false });
  });

  it('面板里的操作交回父窗口，面板状态只在变化时报告', () => {
    const parent = fakeLink();
    const { capability } = createFeedbackBridge(parent.link);
    capability.remove('a');
    capability.resolve('c');
    capability.restore('c');
    capability.edit('b', '标题再大一点');
    capability.send('整体更紧凑');
    capability.panelChanged(true);
    capability.panelChanged(true);
    capability.panelChanged(false);
    expect(parent.sent).toEqual([
      { type: 'editor:feedback-action', action: 'remove', id: 'a' },
      { type: 'editor:feedback-action', action: 'resolve', id: 'c' },
      { type: 'editor:feedback-action', action: 'restore', id: 'c' },
      { type: 'editor:feedback-action', action: 'edit', id: 'b', text: '标题再大一点' },
      { type: 'editor:feedback-action', action: 'send', message: '整体更紧凑' },
      { type: 'editor:panel', open: true },
      { type: 'editor:panel', open: false },
    ]);
  });

  it('引用目录随后续评论状态保留，编辑动作带上 @ 引用', () => {
    const parent = fakeLink();
    const { capability } = createFeedbackBridge(parent.link);
    let notified = 0;
    capability.subscribe(() => notified++);
    const ref = { kind: 'component' as const, name: 'Button', uri: 'minedesign://design-system/%2Fds/component/Button' };
    const catalog = { designSystem: 'Pine', items: [ref] };
    parent.deliver({ type: 'editor:mention-catalog', catalog });
    parent.deliver({ type: 'editor:feedback', items: [], status: '', canSend: true, busy: false });
    expect(notified).toBe(2);
    expect(capability.read().mentions).toEqual(catalog);
    capability.edit('a', '换成 @Button', [ref]);
    expect(parent.sent).toEqual([{ type: 'editor:feedback-action', action: 'edit', id: 'a', text: '换成 @Button', refs: [ref] }]);
  });

  it('父窗口的面板开关交给运行时；dispose 后不再收消息', () => {
    const parent = fakeLink();
    const bridge = createFeedbackBridge(parent.link);
    const requests: boolean[] = [];
    bridge.capability.onPanelRequest(open => requests.push(open));
    parent.deliver({ type: 'editor:set-panel', open: false });
    expect(requests).toEqual([false]);
    bridge.dispose();
    expect(parent.listeners.size).toBe(0);
  });
});

describe('createFeedbackBridge 的视图状态与操作', () => {
  it('视图状态发给父窗口，父窗口的操作去掉消息类型交给运行时', () => {
    const parent = fakeLink();
    const { capability } = createFeedbackBridge(parent.link);
    const view = { scale: 1, minScale: 0.05, maxScale: 8, presets: [1], toggles: [], canUndo: false, canRedo: false, play: [] };
    capability.viewChanged(view);
    expect(parent.sent).toEqual([{ type: 'editor:view', ...view }]);
    const actions: unknown[] = [];
    capability.onViewAction(action => actions.push(action));
    parent.deliver({ type: 'editor:view-action', action: 'zoom', scale: 2 });
    parent.deliver({ type: 'editor:view-action', action: 'play', file: 'Login.dc.html' });
    expect(actions).toEqual([
      { action: 'zoom', scale: 2 },
      { action: 'play', file: 'Login.dc.html' },
    ]);
  });
});
