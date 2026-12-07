// @vitest-environment happy-dom
import { afterEach, expect, it, vi } from 'vitest';

vi.mock('./shared', () => ({
  parallelCanvasCaptureSemaphore: { take: () => true },
  singleCanvasCaptureSemaphore: { take: () => true },
}));
vi.mock('../../platform/file-content', () => ({
  designPageId: (artboard: { page?: string }) => artboard.page ?? 'p1',
  isPreviewMessage: (event: MessageEvent, frame: HTMLIFrameElement | null) => frame !== null && event.source === frame.contentWindow,
}));
vi.mock('../../editor/text/typing-target', () => ({ hasBlockingEditorOverlay: () => false }));
vi.mock('../../editor/keyboard/find', () => ({ isEditingInputTarget: () => false }));
vi.mock('../../preview/project-root', () => ({ stripPreviewProjectRoot: (path: string) => path }));
import { subscribePlayModeKeys, subscribePreviewOpenMessages } from './preview';
import { defaultCanvasCamera } from './playback';

const unsubscribers: Array<(() => void) | undefined> = [];
afterEach(() => {
  for (const off of unsubscribers.splice(0)) off?.();
});

const playKeys = (overrides: Partial<Parameters<typeof subscribePlayModeKeys>[0]> = {}) => {
  const navigateAdjacentArtboard = vi.fn((_direction: number) => true);
  const options = {
    artboardEntriesRef: { current: new Map() },
    commenting: false,
    fullscreenView: { file: 'a.dc.html', prev: defaultCanvasCamera, fit: true },
    restoreCamera: vi.fn(),
    navigateAdjacentArtboard,
    pendingFrameFocus: { current: 0 },
    visiblePageRef: { current: { artboards: [] } },
    ...overrides,
  };
  unsubscribers.push(subscribePlayModeKeys(options));
  return { ...options, navigateAdjacentArtboard };
};

it('没有进入全屏时不订阅', () => {
  expect(subscribePlayModeKeys({ ...playKeys(), fullscreenView: null })).toBeUndefined();
});

it('Esc 退出全屏；评论输入中时不退出', () => {
  const options = playKeys();
  window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
  expect(options.restoreCamera).toHaveBeenCalledTimes(1);
  const commenting = playKeys({ commenting: true });
  window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
  expect(commenting.restoreCamera).not.toHaveBeenCalled();
});

it('左右方向键和 PageUp/PageDown 翻到相邻画板，带修饰键或重复按键时忽略', () => {
  const options = playKeys();
  const press = (init: KeyboardEventInit) => window.dispatchEvent(new KeyboardEvent('keydown', init));
  press({ key: 'ArrowRight' });
  press({ key: 'PageUp' });
  press({ key: 'ArrowRight', shiftKey: true });
  press({ key: 'ArrowRight', repeat: true });
  expect(options.navigateAdjacentArtboard.mock.calls).toEqual([[1], [-1]]);
});

it('预览里的链接打开另一块画板：必须有用户激活，成功后进入全屏查看该画板', () => {
  const frame = document.createElement('iframe');
  const frameWindow = {} as Window;
  Object.defineProperty(frame, 'contentWindow', { value: frameWindow });
  const options = {
    cameraController: { get: () => ({ x: 1, y: 2, scale: 1 }) },
    artboardEntriesRef: { current: new Map([['a.dc.html', { previewFrameRef: { current: frame } }]]) },
    editingRef: { current: false },
    readOnlyRef: { current: false },
    playingFileRef: { current: null },
    pageNavigationGuardRef: { current: false },
    restoredPageRef: { current: true },
    resolvePageArtboard: vi.fn(),
    fullscreenActiveRef: { current: false },
    fullscreenFileRef: { current: null },
    setFullscreenView: vi.fn(),
    openArtboardRef: { current: vi.fn() },
    openInlinePlayback: vi.fn(),
    pendingFrameFocus: { current: 0 },
    documentStateRef: { current: { artboards: [{ file: 'a.dc.html', x: 0, y: 0, w: 1, h: 1 }, { file: 'b.dc.html', x: 0, y: 0, w: 1, h: 1 }], pages: [] } },
    activePageIdRef: { current: 'p1' },
  };
  unsubscribers.push(subscribePreviewOpenMessages(options));
  const send = () =>
    window.dispatchEvent(new MessageEvent('message', { data: { __om_open: 'b.dc.html' }, source: frameWindow as unknown as MessageEventSource }));

  vi.stubGlobal('navigator', { userActivation: { isActive: false } });
  send();
  expect(options.setFullscreenView).not.toHaveBeenCalled();

  vi.stubGlobal('navigator', { userActivation: { isActive: true } });
  send();
  expect(options.setFullscreenView).toHaveBeenCalledTimes(1);
  const update = options.setFullscreenView.mock.calls[0][0] as (previous: null) => unknown;
  expect(update(null)).toEqual({ file: 'b.dc.html', prev: { x: 1, y: 2, scale: 1 }, fit: true });
  vi.unstubAllGlobals();
});
