import { describe, expect, it } from 'vitest';
import type { PublishBatch, PublishResult, UploadResult } from '../../../contracts/src/file-protocol.ts';
import { createEditorHost, createHttpBackend, encodeWireBatch, LOCAL_USER, readSessionCanEdit, type Backend } from './editor-host.ts';
import { createHotChannel, flushEdits } from './index.ts';

/** 记录请求、按预设返回响应的假 fetch。 */
function fakeFetch(respond: (url: string, init: RequestInit) => Response | Promise<Response>) {
  const calls: { url: string; init: RequestInit }[] = [];
  const impl: typeof fetch = async (input, init = {}) => {
    const url = String(input);
    calls.push({ url, init });
    return respond(url, init);
  };
  return { impl, calls };
}

describe('encodeWireBatch', () => {
  it('字符串按 UTF-8、Blob 按原始字节转 base64，保留 contentType 和 ifMatch（null 也原样）', async () => {
    const wire = await encodeWireBatch({
      'project/a.html': { content: '中文 ✓', contentType: 'text/html', ifMatch: 'a'.repeat(64) },
      'project/b.bin': { content: new Blob([new Uint8Array([0, 255])]), contentType: 'application/octet-stream' },
      'project/c.css': { content: 'a{}', contentType: 'text/css', ifMatch: null },
    });
    expect(wire.files['project/a.html']).toEqual({
      base64: Buffer.from('中文 ✓').toString('base64'),
      contentType: 'text/html',
      ifMatch: 'a'.repeat(64),
    });
    expect(wire.files['project/b.bin']).toEqual({ base64: 'AP8=', contentType: 'application/octet-stream', ifMatch: undefined });
    expect(wire.files['project/c.css']).toEqual({ base64: Buffer.from('a{}').toString('base64'), contentType: 'text/css', ifMatch: null });
  });

  it('删除项原样传过去', async () => {
    const wire = await encodeWireBatch({ 'project/x': { delete: true, ifMatch: 'b'.repeat(64) }, 'project/y': null });
    expect(wire.files).toEqual({ 'project/x': { delete: true, ifMatch: 'b'.repeat(64) }, 'project/y': null });
  });

  it('大文件分块编码不爆栈', async () => {
    const big = 'x'.repeat(200_000);
    const wire = await encodeWireBatch({ 'project/big.txt': { content: big, contentType: 'text/plain' } });
    const entry = wire.files['project/big.txt'];
    expect(entry && 'base64' in entry).toBe(true);
    if (entry && 'base64' in entry) expect(Buffer.from(entry.base64, 'base64').toString()).toBe(big);
  });
});

describe('createHttpBackend', () => {
  it('POST 到 <base>__deck/publish，成功时返回路由的 PublishResult', async () => {
    const result: PublishResult = { version: 'local-1', seq: 1, shas: {} };
    const { impl, calls } = fakeFetch(() => Response.json(result));
    const backend = createHttpBackend('/slides/g1/', impl);
    expect(await backend.publish({ 'project/a': { content: 'x', contentType: 'text/plain' } })).toEqual(result);
    expect(calls[0]!.url).toBe('/slides/g1/__deck/publish');
    expect(calls[0]!.init.method).toBe('POST');
    expect(JSON.parse(String(calls[0]!.init.body))).toEqual({ files: { 'project/a': { base64: 'eA==', contentType: 'text/plain' } } });
  });

  it('路由返回 PublishError 时原样抛出，运行时据 code 处理', async () => {
    const conflict = { code: 'conflict', live: 'v2', paths: [] };
    const { impl } = fakeFetch(() => Response.json(conflict, { status: 409 }));
    await expect(createHttpBackend('/', impl).publish({})).rejects.toEqual(conflict);
  });

  it('返回的不是 PublishError（比如代理的 HTML 错误页）时抛 upstream_error', async () => {
    const { impl } = fakeFetch(() => new Response('<h1>Bad Gateway</h1>', { status: 502 }));
    await expect(createHttpBackend('/', impl).publish({})).rejects.toEqual({ code: 'upstream_error', message: 'publish failed: HTTP 502' });
  });

  it('upload 用 options.type、其次 file.type 作为 Content-Type，发到 <base>__deck/assets', async () => {
    const uploaded: UploadResult = { id: 'c'.repeat(32), url: `/_blob/${'c'.repeat(32)}` };
    const { impl, calls } = fakeFetch(() => Response.json(uploaded));
    const backend = createHttpBackend('/s/', impl);
    expect(await backend.upload(new Blob(['x'], { type: 'image/png' }))).toEqual(uploaded);
    await backend.upload(new Blob(['x'], { type: 'image/png' }), { type: 'image/webp' });
    expect(calls.map(c => c.url)).toEqual(['/s/__deck/assets', '/s/__deck/assets']);
    expect(calls.map(c => (c.init.headers as Record<string, string>)['Content-Type'])).toEqual(['image/png', 'image/webp']);
  });

  it('listAssets 取 <base>__deck/assets；deleteAsset 向 <base>__deck/assets/<id>/delete 发 POST，id 编码后再拼', async () => {
    const listing = { assets: [], usage: { files: 0, bytes: 0 } };
    const list = fakeFetch(() => Response.json(listing));
    expect(await createHttpBackend('/s/', list.impl).listAssets!()).toEqual(listing);
    expect(list.calls.map(c => c.url)).toEqual(['/s/__deck/assets']);
    const del = fakeFetch(() => Response.json({ deleted: true }));
    expect(await createHttpBackend('/s/', del.impl).deleteAsset!('../x')).toEqual({ deleted: true });
    expect(del.calls.map(c => [c.url, c.init.method])).toEqual([['/s/__deck/assets/..%2Fx/delete', 'POST']]);
  });

  it('deleteAsset 失败：服务给的 PublishError 原样抛（仍被引用），没有抛 upstream_error', async () => {
    const inUse = { code: 'invalid_content', message: 'project/README.md still uses this asset' };
    await expect(createHttpBackend('/', fakeFetch(() => Response.json(inUse, { status: 409 })).impl).deleteAsset!('a'.repeat(32))).rejects.toEqual(inUse);
    await expect(createHttpBackend('/', fakeFetch(() => new Response(null, { status: 500 })).impl).deleteAsset!('a'.repeat(32))).rejects.toMatchObject({ code: 'upstream_error' });
  });

  it('upload 失败：有 PublishError 原样抛（只读模式），没有抛 upstream_error', async () => {
    const readOnly = { code: 'not_writer', message: 'read only' };
    await expect(createHttpBackend('/', fakeFetch(() => Response.json(readOnly, { status: 403 })).impl).upload(new Blob(['x']))).rejects.toEqual(readOnly);
    await expect(createHttpBackend('/', fakeFetch(() => new Response(null, { status: 413 })).impl).upload(new Blob(['x']))).rejects.toMatchObject({
      code: 'upstream_error',
    });
  });

  it('idle 等所有还没回来的请求结束，失败的也算结束', async () => {
    const gates: (() => void)[] = [];
    const { impl } = fakeFetch(
      (url) => new Promise<Response>(resolve => gates.push(() => resolve(url.endsWith('publish') ? Response.json({ version: 'v' }) : new Response(null, { status: 500 })))),
    );
    const backend = createHttpBackend('/', impl);
    const publish = backend.publish({});
    const upload = backend.upload(new Blob(['x'])).catch(() => 'failed');
    let idle = false;
    const waiting = backend.idle().then(() => (idle = true));
    await new Promise(resolve => setTimeout(resolve, 0));
    expect(idle).toBe(false);
    for (const open of gates) open();
    await waiting;
    expect(idle).toBe(true);
    await publish;
    expect(await upload).toBe('failed');
  });
});

describe('createEditorHost', () => {
  const makeBackend = () => {
    const batches: PublishBatch[] = [];
    const backend: Backend = {
      async publish(batch) {
        batches.push(batch);
        return { version: 'v' };
      },
      async upload() {
        return { id: 'd'.repeat(32), url: `/_blob/${'d'.repeat(32)}` };
      },
      async idle() {},
    };
    return { backend, batches };
  };

  it('只有一个用户；默认能编辑、什么都能做', async () => {
    const host = createEditorHost(makeBackend().backend);
    expect(await host.user.id()).toBe(LOCAL_USER.id);
    expect(await host.user.canEdit()).toBe(true);
    expect(await host.user.can('comment')).toBe(true);
    expect(await host.user.profiles([LOCAL_USER.id, 'someone'])).toEqual({
      [LOCAL_USER.id]: { name: LOCAL_USER.name },
      someone: { name: 'someone' },
    });
  });

  it('只读时 canEdit 与 can 都是 false', async () => {
    const host = createEditorHost(makeBackend().backend, { canEdit: async () => false });
    expect(await host.user.canEdit()).toBe(false);
    expect(await host.user.can('edit')).toBe(false);
  });

  it('artifact.publish 和 self.publish 都转给同一个 backend；不提供 use()，给了 comments 才有 comments', async () => {
    const { backend, batches } = makeBackend();
    const host = createEditorHost(backend);
    await host.artifact.publish({ 'project/a': null });
    await host.self.publish({ 'project/b': null });
    expect(batches).toEqual([{ 'project/a': null }, { 'project/b': null }]);
    expect((await host.assets.upload(new Blob())).id).toBe('d'.repeat(32));
    expect(host.use).toBeUndefined();
    expect(host.comments).toBeUndefined();
    const comments = { customAnchors: async () => ({}) as never };
    expect(createEditorHost(backend, { comments }).comments).toBe(comments);
  });
});

describe('readSessionCanEdit', () => {
  it('读 __deck/session 一次并缓存', async () => {
    const { impl, calls } = fakeFetch(() => Response.json({ canEdit: false }));
    const canEdit = readSessionCanEdit('/s/', impl);
    expect(await canEdit()).toBe(false);
    expect(await canEdit()).toBe(false);
    expect(calls.map(c => c.url)).toEqual(['/s/__deck/session']);
  });

  it('读不到时按能编辑处理', async () => {
    expect(await readSessionCanEdit('/', fakeFetch(() => new Response(null, { status: 404 })).impl)()).toBe(true);
    expect(await readSessionCanEdit('/', async () => Promise.reject(new Error('offline')))()).toBe(true);
  });
});

describe('flushEdits', () => {
  /** 一个假窗口：有未保存改动时 beforeunload 被取消，并开始一次发布。 */
  function fakeEditor(rounds: number, publishMs = 5) {
    const target = new EventTarget();
    let left = rounds;
    let inflight: Promise<void> | null = null;
    target.addEventListener('beforeunload', event => {
      if (left === 0) return;
      event.preventDefault();
      inflight ??= new Promise<void>(resolve =>
        setTimeout(() => {
          left -= 1;
          inflight = null;
          resolve();
        }, publishMs),
      );
    });
    const backend: Backend = {
      publish: async () => ({ version: 'v' }),
      upload: async () => ({ id: '', url: '' }),
      idle: async () => {
        await inflight;
      },
    };
    return { win: target as unknown as Window & typeof globalThis, backend };
  }

  it('没有未保存的改动时立刻回 true', async () => {
    const { win, backend } = fakeEditor(0);
    expect(await flushEdits(win, backend)).toBe(true);
  });

  it('有改动时等发布结束再问，直到不再 dirty', async () => {
    const { win, backend } = fakeEditor(2);
    expect(await flushEdits(win, backend)).toBe(true);
  });

  it('超时回 false', async () => {
    const { win, backend } = fakeEditor(1, 200);
    expect(await flushEdits(win, backend, 20)).toBe(false);
  });
});

describe('createHotChannel', () => {
  // 只记录 reload 的窗口；没有 beforeunload 监听，flushEdits 立即完成
  function fakeWin() {
    let reloads = 0;
    const win = Object.assign(new EventTarget(), { location: { reload: () => void reloads++ } }) as unknown as Window & typeof globalThis;
    return { win, reloads: () => reloads };
  }
  const idle: Backend = { publish: async () => ({}) as PublishResult, upload: async () => ({}) as UploadResult, idle: async () => {} };
  const change = (ver: string) => ({ type: 'external-change' as const, paths: ['project/a.md'], ver });

  it('运行时没有登记 accept 时不接手，由调用方重新载入', () => {
    const { win } = fakeWin();
    expect(createHotChannel(win, idle).deliver(change('v2'))).toBe(false);
  });

  it('登记后交给运行时就地应用：清单版本前后相连，运行时自己对比文件', () => {
    const { win, reloads } = fakeWin();
    const hot = createHotChannel(win, idle);
    const updates: unknown[] = [];
    hot.capability.accept(update => void updates.push({ from: update.from, to: update.to, changed: update.changed, required: update.required }));
    expect(hot.deliver(change('v2'))).toBe(true);
    expect(hot.deliver(change('v3'))).toBe(true);
    expect(updates).toEqual([
      { from: { ver: '' }, to: { ver: 'v2' }, changed: null, required: 'none' },
      { from: { ver: 'v2' }, to: { ver: 'v3' }, changed: null, required: 'none' },
    ]);
    expect(reloads()).toBe(0);
  });

  it('运行时要求重启时先发布再重新载入，之后的改动不再交给运行时', async () => {
    const { win, reloads } = fakeWin();
    const hot = createHotChannel(win, idle);
    hot.capability.accept(() => 'restart');
    expect(hot.deliver(change('v2'))).toBe(true);
    await new Promise(resolve => setTimeout(resolve, 0));
    expect(reloads()).toBe(1);
    expect(hot.deliver(change('v3'))).toBe(false);
  });
});
