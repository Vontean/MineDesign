// @vitest-environment happy-dom
import { beforeEach, expect, it, vi } from 'vitest';

const environment = vi.hoisted(() => ({ capture: false }));
vi.mock('../platform/frame-environment', () => ({ isFrameCaptureDocument: () => environment.capture }));
vi.mock('../platform/file-content', () => ({ isArtboardFile: (path: string) => path.endsWith('.dc.html') }));

type Readiness = typeof import('./frame-readiness');
let readiness: Readiness;

const settled = async (promise: Promise<void>): Promise<boolean> => {
  let done = false;
  void promise.then(() => (done = true));
  await Promise.resolve();
  await Promise.resolve();
  return done;
};

beforeEach(async () => {
  vi.resetModules();
  environment.capture = false;
  readiness = await import('./frame-readiness');
});

it('预览就绪信号发出前一直等待，发出后（可重复）放行', async () => {
  const waiting = readiness.waitForDesignFramesReady();
  expect(await settled(waiting)).toBe(false);
  readiness.markDesignFramesReady();
  readiness.markDesignFramesReady();
  expect(await settled(waiting)).toBe(true);
});

it('预览出错或被阻止时，unblock 放行同一个等待', async () => {
  const waiting = readiness.waitForDesignFramesReady();
  readiness.unblockDesignFramesReady();
  expect(await settled(waiting)).toBe(true);
});

it('封面截图文档等截图信号，其余文档等预览信号', async () => {
  environment.capture = true;
  const capture = readiness.waitForActiveDesignFramesReady();
  readiness.markDesignFramesReady();
  expect(await settled(capture)).toBe(false);
  readiness.markCaptureFramesReady();
  expect(await settled(capture)).toBe(true);

  environment.capture = false;
  expect(await settled(readiness.waitForActiveDesignFramesReady())).toBe(true);
});

it('项目没有画板文件时立即完成，有画板时等待就绪信号', async () => {
  expect(await settled(readiness.waitForDesignProjectFrames({ files: { 'a.css': '' } }))).toBe(true);
  const waiting = readiness.waitForDesignProjectFrames({ files: { 'Main.dc.html': '' } });
  expect(await settled(waiting)).toBe(false);
  readiness.markDesignFramesReady();
  expect(await settled(waiting)).toBe(true);
});
