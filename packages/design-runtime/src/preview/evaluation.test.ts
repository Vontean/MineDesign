// @vitest-environment happy-dom
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

const origin = 'http://editor.test';
vi.mock('../platform/file-content', () => ({
  currentHttpOrigin: () => origin,
  isPreviewMessage: (event: MessageEvent, frame: HTMLIFrameElement) => event.source === frame.contentWindow,
}));
vi.mock('../platform/rate-limiter', () => ({ errorMessage: (error: unknown) => String((error as Error).message ?? error) }));
import { createPreviewHandle } from './evaluation';
import { PreviewGenerationGate, setPreviewGenerationGate } from './generation-gate';

let frame: HTMLIFrameElement;
let sent: Array<{ __om_eval: number; id: string; code: string }>;

function reply(data: Record<string, unknown>, id = sent[sent.length - 1].id) {
  window.dispatchEvent(
    new MessageEvent('message', { data: { __om_eval_r: 1, id, ...data }, origin, source: frame.contentWindow as unknown as MessageEventSource }),
  );
}

beforeEach(() => {
  vi.useFakeTimers();
  // happy-dom 不加载 iframe 页面，没有 contentWindow；用只会记录 postMessage 的替身
  frame = document.createElement('iframe');
  sent = [];
  const fakeWindow = { postMessage: (message: never) => void sent.push(message) };
  Object.defineProperty(frame, 'contentWindow', { value: fakeWindow });
});
afterEach(() => {
  vi.useRealTimers();
});

it('没有 iframe 时没有句柄', () => {
  expect(createPreviewHandle(null)).toBeNull();
  expect(createPreviewHandle(undefined)).toBeNull();
});

it('执行脚本：把脚本发给 iframe，收到回复后返回解析后的 JSON', async () => {
  const handle = createPreviewHandle(frame)!;
  const pending = handle.executeJavaScript('1+1');
  expect(sent[0]).toMatchObject({ __om_eval: 1, code: '1+1' });
  reply({ ok: true, v: '{"a":[1,2]}' });
  await expect(pending).resolves.toEqual({ a: [1, 2] });
});

it('脚本没有返回值时结果为 undefined', async () => {
  const pending = createPreviewHandle(frame)!.executeJavaScript('void 0');
  reply({ ok: true });
  await expect(pending).resolves.toBeUndefined();
});

it('脚本报错时用预览给出的错误信息 reject；回复不是合法 JSON 时也 reject', async () => {
  const handle = createPreviewHandle(frame)!;
  const failed = handle.executeJavaScript('boom()');
  reply({ ok: false, e: 'boom is not defined' });
  await expect(failed).rejects.toThrow('boom is not defined');
  const broken = handle.executeJavaScript('x');
  reply({ ok: true, v: '{' });
  await expect(broken).rejects.toThrow('eval returned unparseable JSON');
});

it('超时（默认 10 秒）后 reject，迟到的回复被忽略', async () => {
  const pending = createPreviewHandle(frame)!.executeJavaScript('slow()');
  const assertion = expect(pending).rejects.toThrow('executeJavaScript timed out (10s)');
  await vi.advanceTimersByTimeAsync(10_000);
  await assertion;
  expect(() => reply({ ok: true, v: '1' })).not.toThrow();
});

it('来自其他来源的回复不会完成请求', async () => {
  const handle = createPreviewHandle(frame)!;
  const pending = handle.executeJavaScript('1', 50);
  window.dispatchEvent(new MessageEvent('message', { data: { __om_eval_r: 1, id: sent[0].id, ok: true, v: '1' }, origin: 'http://evil.test' }));
  const assertion = expect(pending).rejects.toThrow('timed out');
  await vi.advanceTimersByTimeAsync(50);
  await assertion;
});

it('预览被阻止时直接 reject，不发送脚本', async () => {
  const gate = new PreviewGenerationGate();
  setPreviewGenerationGate(frame, gate);
  gate.generationMounted(gate.hostWillLoad());
  gate.frameLoaded();
  gate.frameLoaded(); // 第二次加载视为预览自行导航，被阻止
  await expect(createPreviewHandle(frame)!.executeJavaScript('1')).rejects.toThrow('preview is blocked');
  expect(sent).toEqual([]);
});

it('忽略结果的执行不会抛出未处理的拒绝', async () => {
  const handle = createPreviewHandle(frame)!;
  handle.executeJavaScriptUnchecked('x');
  reply({ ok: false, e: 'ignored' });
  await vi.advanceTimersByTimeAsync(0);
});

it('等待稳定：脚本失败也按稳定处理，且不晚于耗时上限', async () => {
  const handle = createPreviewHandle(frame)!;
  const settled = handle.awaitSettled(200);
  expect(sent[0].code).toContain('cap=200');
  await vi.advanceTimersByTimeAsync(200);
  await expect(settled).resolves.toBeUndefined();
});

it('缩放按倍数放大布局尺寸；固定尺寸可以解除', () => {
  const handle = createPreviewHandle(frame)!;
  handle.setZoomFactor(0.5);
  expect(frame.style.transform).toBe('scale(0.5)');
  expect(frame.style.width).toBe('200%');
  const lock = handle.lockViewportSize(300, 200);
  expect(frame.hasAttribute('data-genpptx-vplock')).toBe(true);
  expect(document.head.querySelector('style[data-genpptx-vplock]')?.textContent).toContain('width:300px!important');
  lock.unlock();
  expect(frame.hasAttribute('data-genpptx-vplock')).toBe(false);
  expect(document.head.querySelector('style[data-genpptx-vplock]')).toBeNull();
});

it('dom-ready 对应 iframe 的 load；console-message 只转发预览的日志', () => {
  const handle = createPreviewHandle(frame)!;
  const onReady = vi.fn();
  handle.addEventListener('dom-ready', onReady);
  frame.dispatchEvent(new Event('load'));
  expect(onReady).toHaveBeenCalledTimes(1);
  handle.removeEventListener('dom-ready', onReady);
  frame.dispatchEvent(new Event('load'));
  expect(onReady).toHaveBeenCalledTimes(1);

  const onLog = vi.fn();
  handle.addEventListener('console-message', onLog);
  const post = (data: unknown) =>
    window.dispatchEvent(new MessageEvent('message', { data, source: frame.contentWindow as unknown as MessageEventSource }));
  post({ __omelette_log: 1, type: 'log', data: 'hello' });
  post({ __omelette_log: 1, type: 'warn', data: 'skipped' });
  expect(onLog).toHaveBeenCalledWith({ message: 'hello' });
  expect(onLog).toHaveBeenCalledTimes(1);
  handle.removeEventListener('console-message', onLog);
  post({ __omelette_log: 1, type: 'log', data: 'again' });
  expect(onLog).toHaveBeenCalledTimes(1);
});
