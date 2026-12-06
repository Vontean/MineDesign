import { mkdir, mkdtemp, readdir, readFile, realpath, rm, symlink, writeFile } from 'node:fs/promises';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  designEditorCsp,
  designSystemEditorCsp,
  localUserName,
  DocumentServer,
  type DocumentLayout,
  type DocumentRouteOptions,
} from '@minedesign/document-store';
import type { FileListing, UploadResult } from '@minedesign/contracts/file-protocol';
import { BLOBS_DIR, DESIGN_SYSTEM_LAYOUT } from './layout.ts';

const roots: string[] = [];
async function tempDir(files: Record<string, string | Buffer> = {}) {
  const root = await mkdtemp(path.join(tmpdir(), 'design-system-routes-'));
  roots.push(root);
  for (const [p, content] of Object.entries(files)) {
    await mkdir(path.dirname(path.join(root, p)), { recursive: true });
    await writeFile(path.join(root, p), content);
  }
  return root;
}
afterAll(async () => {
  await Promise.all(roots.map(r => rm(r, { recursive: true, force: true })));
});

const SLIDES_INDEX = '<!doctype html><html><head><script>window.slides=1</script></head><body></body></html>';
const DESIGN_INDEX = '<!doctype html><html><head><script>window.design=1</script></head><body></body></html>';
const SYSTEM_INDEX = '<!doctype html><html><head><script>window.designSystem=1</script></head><body></body></html>';
const RUN_HTML = '<!doctype html><html><head><script>window.run=1</script></head><body></body></html>';
const INDEX = JSON.stringify({ v: 3, layout: 'files', createdOnFiles: { v: 1, at: '2026-01-01T00:00:00.000Z' }, title: 'Acme', namespace: 'Acme' });
/** 设计稿的布局（这个包不依赖 @minedesign/design-files）：根目录里不在 assets/ 下的文件。 */
const CANVAS_LAYOUT: DocumentLayout = {
  isFile: rel => !rel.startsWith('assets/') && rel !== 'assets',
  roots: [{ rel: '', descend: true }],
  descendInto: rel => rel !== 'assets',
  watches: () => true,
  readOnlyMessage: p => `${p}: read only`,
};
const CANVAS = JSON.stringify({ v: 3, title: 'Poster', boards: { 'Main.dc.html': { x: 0, y: 0, w: 880, h: 560 } }, order: ['Main.dc.html'] });

describe('DocumentServer 的 /design-system/ 路由（docs/design/canvas §10.4）', () => {
  let slidesDist: string;
  let designDist: string;
  let systemDist: string | null;
  let systemDir: string;
  let canvasDir: string;
  let deckDir: string;
  let userName: string | undefined;
  let server: DocumentServer;
  let http1: http.Server;
  let base: string;
  let options: DocumentRouteOptions;
  let grant: string;

  beforeAll(async () => {
    slidesDist = await tempDir({ 'index.html': SLIDES_INDEX });
    designDist = await tempDir({ 'index.html': DESIGN_INDEX });
    systemDist = await tempDir({ 'index.html': SYSTEM_INDEX, 'artifact-type/run.html': RUN_HTML, 'assets/app-1.js': 'console.log(1)' });
  });

  beforeEach(async () => {
    systemDir = await tempDir({
      'design-system.json': INDEX,
      'README.md': '# Acme',
      'components/bundle.js': 'window.Acme={}',
      'components/lib/react.mjs': 'export {}',
      'components/bundle.css': 'a{}',
      'components/Button/preview.html': '<!-- @dsCard group="Buttons" height=120 -->',
      'fonts/Inter.woff2': 'wOF2',
      'assets/Logos/mark.svg': '<svg/>',
      [`${BLOBS_DIR}/0123456789abcdef0123456789abcdef.png`]: 'png',
    });
    canvasDir = await tempDir({ 'canvas.json': CANVAS, 'Main.dc.html': '<x-dc></x-dc>' });
    deckDir = await tempDir({ 'deck.json': JSON.stringify({ v: 4, title: 'T', order: [] }) });
    options = { canEdit: true };
    userName = 'tester';
    server = new DocumentServer({
      editorDist: () => slidesDist,
      design: { editorDist: () => designDist, layout: CANVAS_LAYOUT },
      designSystem: { editorDist: () => systemDist, layout: DESIGN_SYSTEM_LAYOUT, userName: () => userName },
    });
    http1 = http.createServer((request, response) => {
      if (!server.handle(request, response, options)) response.writeHead(418).end();
    });
    await new Promise<void>(resolve => http1.listen(0, '127.0.0.1', resolve));
    base = `http://127.0.0.1:${(http1.address() as AddressInfo).port}`;
    grant = await server.open(systemDir, 'design-system');
  });

  afterEach(async () => {
    server.close();
    http1.closeAllConnections();
    await new Promise(resolve => http1.close(resolve));
  });

  const at = (rest = '') => `${base}/design-system/${grant}/${rest}`;
  const publish = (files: unknown) =>
    fetch(at('__deck/publish'), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ files }) });
  const upload = async (url: string, body: Buffer, type = 'image/png') =>
    fetch(url, { method: 'POST', headers: { 'Content-Type': type }, body: new Uint8Array(body) });

  it('/design-system/<grant>/ 与 /design/<grant>/ 互不匹配：跨种类的 grant 一律 404；同一个目录按两种打开各有 grant', async () => {
    expect(await server.open(systemDir, 'design-system')).toBe(grant);
    const designGrant = await server.open(canvasDir, 'design');
    const slidesGrant = await server.open(deckDir);
    expect((await fetch(at())).status).toBe(200);
    for (const url of [
      `${base}/design/${grant}/`,
      `${base}/design/${grant}/_files.json`,
      `${base}/slides/${grant}/`,
      `${base}/design-system/${designGrant}/`,
      `${base}/design-system/${designGrant}/_files.json`,
      `${base}/design-system/${slidesGrant}/`,
      `${base}/design-system/not-a-grant/`,
    ]) {
      expect((await fetch(url)).status, url).toBe(404);
    }
    expect((await fetch(`${base}/design/${designGrant}/`)).status).toBe(200);
    const asDesign = await server.open(systemDir, 'design');
    expect(asDesign).not.toBe(grant);
    expect(server.storeOf(await realpath(systemDir), 'design-system')?.layout).toBe(DESIGN_SYSTEM_LAYOUT);
    expect(server.storeOf(await realpath(systemDir), 'design')?.layout).toBe(CANVAS_LAYOUT);
  });

  it('编辑器页面与 artifact-type/run.html 同源提供，都带设计系统的 CSP；缺 / 时带查询重定向', async () => {
    const redirect = await fetch(`${base}/design-system/${grant}?path=brand&lang=en`, { redirect: 'manual' });
    expect(redirect.status).toBe(308);
    expect(redirect.headers.get('location')).toBe(`/design-system/${grant}/?path=brand&lang=en`);

    options = { canEdit: true, frameAncestors: 'http://127.0.0.1:1 http://localhost:1' };
    const page = await fetch(at());
    expect(await page.text()).toBe(SYSTEM_INDEX);
    const csp = page.headers.get('content-security-policy')!;
    expect(csp).toBe(designSystemEditorCsp('http://127.0.0.1:1 http://localhost:1'));
    expect(csp).toContain("script-src 'self' 'unsafe-inline' 'unsafe-eval' blob:");
    expect(csp).not.toContain('sha256-');
    expect(csp).not.toMatch(/cdn|unpkg|jsdelivr/);
    expect(csp).toContain('frame-ancestors http://127.0.0.1:1 http://localhost:1');

    const run = await fetch(at('artifact-type/run.html'));
    expect(run.status).toBe(200);
    expect(run.headers.get('content-type')).toBe('text/html; charset=utf-8');
    expect(run.headers.get('x-content-type-options')).toBe('nosniff');
    expect(run.headers.get('content-security-policy')).toBe(csp);
    expect(await run.text()).toBe(RUN_HTML);
    expect((await fetch(at('assets/app-1.js'))).headers.get('content-type')).toBe('text/javascript; charset=utf-8');
    expect((await fetch(at('artifact-type/missing.html'))).status).toBe(404);
    // 与设计稿编辑器的 CSP 不是同一个函数，但同样不放行 CDN
    expect(designSystemEditorCsp()).toBe(designEditorCsp());
  });

  it('没构建设计系统编辑器时页面回 503，run.html 回 404', async () => {
    const saved = systemDist;
    systemDist = null;
    try {
      const page = await fetch(at());
      expect(page.status).toBe(503);
      expect(await page.text()).toBe('Design system editor is not built');
      expect((await fetch(at('artifact-type/run.html'))).status).toBe(404);
      expect(server.editorAvailable('design-system')).toBe(false);
      expect(server.editorAvailable('design')).toBe(true);
    } finally {
      systemDist = saved;
    }
  });

  it('清单不含 _blobs/；project/* 按扩展名给 Content-Type（.js 是 JavaScript），都带 nosniff 与数据 CSP', async () => {
    const listing = (await (await fetch(at('_files.json'))).json()) as FileListing;
    expect(Object.keys(listing.files)).toEqual([
      'project/README.md',
      'project/assets/Logos/mark.svg',
      'project/components/Button/preview.html',
      'project/components/bundle.css',
      'project/components/bundle.js',
      'project/components/lib/react.mjs',
      'project/design-system.json',
      'project/fonts/Inter.woff2',
    ]);
    const types: Record<string, string> = {
      'components/bundle.js': 'text/javascript',
      'components/lib/react.mjs': 'text/javascript',
      'components/bundle.css': 'text/css',
      'components/Button/preview.html': 'text/html',
      'fonts/Inter.woff2': 'font/woff2',
      'assets/Logos/mark.svg': 'image/svg+xml',
      'design-system.json': 'application/json',
      'README.md': 'text/markdown',
    };
    for (const [file, type] of Object.entries(types)) {
      const response = await fetch(at(`project/${file}`));
      expect(response.status, file).toBe(200);
      expect(response.headers.get('content-type'), file).toBe(type);
      expect(response.headers.get('x-content-type-options'), file).toBe('nosniff');
      expect(response.headers.get('content-security-policy'), file).toContain('sandbox');
    }
    expect((await fetch(at(`project/${BLOBS_DIR}/0123456789abcdef0123456789abcdef.png`))).status).toBe(404);
  });

  it('发布：assets/<组>/ 可写，project/_blobs/… 是 read_only_path', async () => {
    const write = (text: string) => ({ base64: Buffer.from(text).toString('base64'), contentType: 'image/svg+xml' });
    const ok = await publish({ 'project/assets/Icons/cup.svg': write('<svg>cup</svg>') });
    expect(ok.status).toBe(200);
    expect(await readFile(path.join(systemDir, 'assets/Icons/cup.svg'), 'utf8')).toBe('<svg>cup</svg>');
    const refused = await publish({ [`project/${BLOBS_DIR}/ffffffffffffffffffffffffffffffff.svg`]: write('x') });
    expect(refused.status).toBe(400);
    expect(((await refused.json()) as { code: string }).code).toBe('read_only_path');
    expect(await readdir(path.join(systemDir, BLOBS_DIR))).not.toContain('ffffffffffffffffffffffffffffffff.svg');
  });

  it('上传写进 _blobs/；SVG 至多 2 MiB；/design-system/<grant>/_blob/<id> 取得到', async () => {
    const uploaded = (await (await upload(at('__deck/assets'), Buffer.from('system-png'))).json()) as UploadResult;
    expect(uploaded.url).toBe(`/_blob/${uploaded.id}`);
    expect(await readdir(path.join(systemDir, BLOBS_DIR))).toContain(`${uploaded.id}.png`);
    const blob = await fetch(at(`_blob/${uploaded.id}`));
    expect(blob.status).toBe(200);
    expect(blob.headers.get('content-type')).toBe('image/png');
    const svg = await upload(at('__deck/assets'), Buffer.alloc(2 * 1024 * 1024 + 1, 0x20), 'image/svg+xml');
    expect(svg.status).toBe(413);
    const smallSvg = await upload(at('__deck/assets'), Buffer.from('<svg/>'), 'image/svg+xml');
    expect(smallSvg.status).toBe(200);
  });

  describe('素材 list / delete（释放存储）', () => {
    const del = (id: string) => fetch(at(`__deck/assets/${id}/delete`), { method: 'POST' });
    const list = async () => (await (await fetch(at('__deck/assets'))).json()) as { assets: { id: string; sizeBytes: number; contentType: string }[]; usage: { files: number; bytes: number } };
    const SEED = '0123456789abcdef0123456789abcdef';

    it('GET 只列 _blobs/ 里 <id>.<ext> 的普通文件，带类型、大小与用量；符号链接、临时文件与杂项不列', async () => {
      const uploaded = (await (await upload(at('__deck/assets'), Buffer.from('system-png'))).json()) as UploadResult;
      await writeFile(path.join(systemDir, BLOBS_DIR, 'notes.txt'), 'x');
      await writeFile(path.join(systemDir, BLOBS_DIR, `.${uploaded.id}.png.tmp`), 'x');
      const outside = await tempDir({ 'secret.png': 'secret' });
      await symlink(path.join(outside, 'secret.png'), path.join(systemDir, BLOBS_DIR, 'ffffffffffffffffffffffffffffffff.png'));
      const listing = await list();
      expect(listing.assets.map(asset => asset.id).sort()).toEqual([SEED, uploaded.id].sort());
      expect(listing.assets.find(asset => asset.id === uploaded.id)).toMatchObject({ contentType: 'image/png', sizeBytes: 10 });
      expect(listing.usage).toEqual({ files: 2, bytes: 3 + 10 });
    });

    it('POST …/delete 删掉文件与索引记录，再删一次视为已删；没有被引用时才删', async () => {
      const uploaded = (await (await upload(at('__deck/assets'), Buffer.from('system-png'))).json()) as UploadResult;
      const indexFile = path.join(systemDir, BLOBS_DIR, 'index.json');
      expect(JSON.parse(await readFile(indexFile, 'utf8'))).toHaveProperty(uploaded.id);
      const first = await del(uploaded.id);
      expect([first.status, await first.json()]).toEqual([200, { deleted: true }]);
      expect(await readdir(path.join(systemDir, BLOBS_DIR))).not.toContain(`${uploaded.id}.png`);
      expect(JSON.parse(await readFile(indexFile, 'utf8'))).not.toHaveProperty(uploaded.id);
      expect((await fetch(at(`_blob/${uploaded.id}`))).status).toBe(404);
      const again = await del(uploaded.id);
      expect([again.status, await again.json()]).toEqual([200, { deleted: false }]);
    });

    it('作品文件仍引用的素材不会被删（409），文件与索引保持原样', async () => {
      const uploaded = (await (await upload(at('__deck/assets'), Buffer.from('system-png'))).json()) as UploadResult;
      await writeFile(path.join(systemDir, 'README.md'), `![x](/_blob/${uploaded.id})`);
      const refused = await del(uploaded.id);
      expect(refused.status).toBe(409);
      expect(((await refused.json()) as { message: string }).message).toContain('README.md');
      expect(await readdir(path.join(systemDir, BLOBS_DIR))).toContain(`${uploaded.id}.png`);
      expect((await fetch(at(`_blob/${uploaded.id}`))).status).toBe(200);
    });

    it('越界的 id 一律 400，工作区里 _blobs/ 之外的文件原封不动', async () => {
      for (const id of ['..%2Fdesign-system.json', '..%2F..%2Fsecret', '%2Fetc%2Fpasswd', 'README.md', 'index.json', `${SEED}.png`, 'ABCDEF0123456789ABCDEF0123456789', `${SEED}%2F..%2F..%2FREADME.md`, '%00']) {
        expect((await del(id)).status, id).toBe(400);
      }
      expect(await readFile(path.join(systemDir, 'README.md'), 'utf8')).toBe('# Acme');
      expect(await readFile(path.join(systemDir, 'design-system.json'), 'utf8')).toBe(INDEX);
      expect(await readdir(path.join(systemDir, BLOBS_DIR))).toContain(`${SEED}.png`);
    });

    it('指向 _blobs/ 之外的符号链接不会被跟随删除', async () => {
      const outside = await tempDir({ 'secret.png': 'secret' });
      await symlink(path.join(outside, 'secret.png'), path.join(systemDir, BLOBS_DIR, 'ffffffffffffffffffffffffffffffff.png'));
      const result = await del('ffffffffffffffffffffffffffffffff');
      expect(await result.json()).toEqual({ deleted: false });
      expect(await readFile(path.join(outside, 'secret.png'), 'utf8')).toBe('secret');
    });

    it('只读会话与跨源请求不能删；方法不对 405', async () => {
      options = { canEdit: false };
      expect((await del(SEED)).status).toBe(403);
      options = { canEdit: true };
      const crossOrigin = await fetch(at(`__deck/assets/${SEED}/delete`), { method: 'POST', headers: { Origin: 'http://evil.example' } });
      expect(crossOrigin.status).toBe(403);
      expect((await fetch(at(`__deck/assets/${SEED}/delete`), { method: 'GET' })).status).toBe(405);
      expect(await readdir(path.join(systemDir, BLOBS_DIR))).toContain(`${SEED}.png`);
    });
  });

  it('根级 /_blob/<id> 按 blobScope 收窄：design-system 只找设计系统，isolated 找设计稿与设计系统，design 只找设计稿', async () => {
    const systemBlob = ((await (await upload(at('__deck/assets'), Buffer.from('system-png'))).json()) as UploadResult).id;
    const designGrant = await server.open(canvasDir, 'design');
    const designBlob = ((await (await upload(`${base}/design/${designGrant}/__deck/assets`, Buffer.from('design-png'))).json()) as UploadResult).id;
    const slidesGrant = await server.open(deckDir);
    const deckBlob = ((await (await upload(`${base}/slides/${slidesGrant}/__deck/assets`, Buffer.from('deck-png'))).json()) as UploadResult).id;
    const status = async (id: string) => (await fetch(`${base}/_blob/${id}`)).status;
    const expected: Record<NonNullable<DocumentRouteOptions['blobScope']>, [number, number, number]> = {
      all: [200, 200, 200],
      'design-system': [200, 404, 404],
      design: [404, 200, 404],
      isolated: [200, 200, 404],
    };
    for (const [scope, [system, design, deck]] of Object.entries(expected)) {
      options = { canEdit: true, blobScope: scope as DocumentRouteOptions['blobScope'] };
      expect([await status(systemBlob), await status(designBlob), await status(deckBlob)], scope).toEqual([system, design, deck]);
    }
    // grant 下的素材只在自己的目录里找
    expect((await fetch(at(`_blob/${designBlob}`))).status).toBe(404);
  });

  it('session 另带本机用户名（user.name()）；取不到时不带；设计稿的 session 不带', async () => {
    expect(await (await fetch(at('__deck/session'))).json()).toEqual({ canEdit: true, userName: 'tester' });
    userName = undefined;
    expect(await (await fetch(at('__deck/session'))).json()).toEqual({ canEdit: true });
    userName = '';
    expect(await (await fetch(at('__deck/session'))).json()).toEqual({ canEdit: true });
    options = { canEdit: false };
    userName = 'tester';
    expect(await (await fetch(at('__deck/session'))).json()).toEqual({ canEdit: false, userName: 'tester' });
    const designGrant = await server.open(canvasDir, 'design');
    expect(await (await fetch(`${base}/design/${designGrant}/__deck/session`)).json()).toEqual({ canEdit: false });
  });

  it('没给 userName 时取本机用户名；没配置设计系统编辑器时不能打开，/design-system/ 一律 404', async () => {
    const plain = new DocumentServer({ editorDist: () => slidesDist, designSystem: { editorDist: () => systemDist, layout: DESIGN_SYSTEM_LAYOUT } });
    const plainGrant = await plain.open(systemDir, 'design-system');
    const plainHttp = http.createServer((request, response) => {
      if (!plain.handle(request, response, { canEdit: true })) response.writeHead(418).end();
    });
    await new Promise<void>(resolve => plainHttp.listen(0, '127.0.0.1', resolve));
    try {
      const plainBase = `http://127.0.0.1:${(plainHttp.address() as AddressInfo).port}`;
      const session = (await (await fetch(`${plainBase}/design-system/${plainGrant}/__deck/session`)).json()) as { userName?: string };
      expect(session.userName).toBe(localUserName());
    } finally {
      plain.close();
      plainHttp.closeAllConnections();
      await new Promise(resolve => plainHttp.close(resolve));
    }
    const bare = new DocumentServer({ editorDist: () => slidesDist });
    await expect(bare.open(systemDir, 'design-system')).rejects.toThrow('design system editor is not configured');
    expect(bare.editorAvailable('design-system')).toBe(false);
    bare.close();
  });
});
