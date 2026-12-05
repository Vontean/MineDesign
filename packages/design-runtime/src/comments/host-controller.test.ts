import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { CommentHostHandlers } from './host-controller';

vi.mock('../editor/selection/host', () => ({
  awaitEditorReady: () => Promise.resolve(false),
  runSelectionAction: () => {},
}));

type HostCallbacks = {
  mode(on: boolean): void;
  threads(threads: { id: string; anchor: string }[]): void;
  reveal(id: string): void;
  composing(on: boolean): void;
  checkAnchor(anchor: string, sameVersion: boolean): Promise<boolean>;
};

const host = globalThis as { designHost?: unknown };

// 控制器是模块级单例，每个用例重新加载模块
const loadModule = async () => {
  vi.resetModules();
  return import('./host-controller');
};

const makeHandlers = (): CommentHostHandlers => ({
  mode: vi.fn(),
  threads: vi.fn(),
  reveal: vi.fn(),
  checkAnchor: vi.fn(async () => true),
  composing: vi.fn(),
  move: vi.fn(async () => null),
});

// 宿主提供 comments.customAnchors，返回的控制器和宿主回调都可检查
const installHost = () => {
  const controller = {
    compose: vi.fn(async () => ({ opened: true })),
    areas: true,
    placed: vi.fn(),
    release: vi.fn(),
  };
  let callbacks!: HostCallbacks;
  const customAnchors = vi.fn((given: HostCallbacks) => {
    callbacks = given;
    return controller;
  });
  host.designHost = { comments: { customAnchors } };
  return { controller, customAnchors, callbacks: () => callbacks };
};

beforeEach(() => {
  delete host.designHost;
});
afterEach(() => {
  delete host.designHost;
  vi.restoreAllMocks();
});

it('宿主没有评论能力时 bind 返回 null', async () => {
  const { bindCustomAnchors } = await loadModule();
  expect(await bindCustomAnchors(makeHandlers())).toBeNull();
});

it('宿主不给控制器时返回 null 并警告', async () => {
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
  host.designHost = { comments: { customAnchors: () => null } };
  const { bindCustomAnchors } = await loadModule();
  expect(await bindCustomAnchors(makeHandlers())).toBeNull();
  expect(warn).toHaveBeenCalledWith('[design] customAnchors returned no controller; artboard comments stay off');
});

it('宿主拒绝时返回 null 并警告', async () => {
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
  host.designHost = {
    comments: {
      customAnchors: () => {
        throw { code: 'denied', message: 'no' };
      },
    },
  };
  const { bindCustomAnchors } = await loadModule();
  expect(await bindCustomAnchors(makeHandlers())).toBeNull();
  expect(warn).toHaveBeenCalledWith('[design] customAnchors refused; artboard comments stay off:', 'denied', 'no');
});

it('bind 返回的控制器把操作转给宿主控制器', async () => {
  const fake = installHost();
  const { bindCustomAnchors } = await loadModule();
  const controller = await bindCustomAnchors(makeHandlers());
  expect(controller).not.toBeNull();
  expect(controller?.areas).toBe(true);
  await controller?.compose('anchor', { x: 1, y: 2 }, { label: 'L' });
  expect(fake.controller.compose).toHaveBeenCalledWith('anchor', { x: 1, y: 2 }, { label: 'L' });
  controller?.placed({ a: { x: 3, y: 4 } });
  expect(fake.controller.placed).toHaveBeenCalledWith({ a: { x: 3, y: 4 } });
  // 宿主没有 enterMode / exitMode 时不提供
  expect(controller?.enterMode).toBeUndefined();
  expect(controller?.exitMode).toBeUndefined();
});

it('绑定前宿主推送的状态在绑定时补发，绑定后直接转给处理函数', async () => {
  const fake = installHost();
  const { claimCustomAnchors, bindCustomAnchors } = await loadModule();
  claimCustomAnchors();
  await Promise.resolve();
  const early = [{ id: 't1', anchor: 'a1' }];
  fake.callbacks().threads(early);
  fake.callbacks().composing(true);
  fake.callbacks().mode(true);

  const handlers = makeHandlers();
  await bindCustomAnchors(handlers);
  expect(handlers.threads).toHaveBeenCalledWith(early);
  expect(handlers.composing).toHaveBeenCalledWith(true);
  expect(handlers.mode).toHaveBeenCalledWith(true);
  expect(fake.customAnchors).toHaveBeenCalledTimes(1);

  fake.callbacks().reveal('t1');
  expect(handlers.reveal).toHaveBeenCalledWith('t1');
  expect(await fake.callbacks().checkAnchor('a1', true)).toBe(true);
});

it('release 只解除本次绑定，之后宿主回调不再到达处理函数', async () => {
  const fake = installHost();
  const { bindCustomAnchors } = await loadModule();
  const handlers = makeHandlers();
  const controller = await bindCustomAnchors(handlers);
  controller?.release();
  fake.callbacks().reveal('t1');
  expect(handlers.reveal).not.toHaveBeenCalled();
  expect(fake.controller.release).not.toHaveBeenCalled();
  expect(await fake.callbacks().checkAnchor('a', false)).toBe(false);
});
