import assert from 'node:assert/strict';
import test from 'node:test';
import path from 'node:path';
import { build } from 'esbuild';
import { ROOT } from '../src/paths.mjs';

// 打包 virtual.mjs（内联 frame-shim.js 为文本）以在 Node 环境中直接测试缓存与直连逻辑。
const bundled = await build({
  entryPoints: [path.join(ROOT, 'src/frontend/virtual.mjs')],
  bundle: true,
  write: false,
  format: 'esm',
  platform: 'browser',
  plugins: [{
    name: 'shim-as-text',
    setup(b) {
      b.onLoad({ filter: /frame-shim\.js$/ }, () => ({ contents: '// shim', loader: 'text' }));
    },
  }],
});
const virtualMod = await import(`data:text/javascript;base64,${Buffer.from(bundled.outputFiles[0].text).toString('base64')}`);
const { createBridge, immutableCacheKey } = virtualMod;

test('immutableCacheKey 按安全规则区分 assets、artifact-type、blob 与 project/*', () => {
  assert.equal(immutableCacheKey('/design/grantA/assets/index-abc123.js'), 'asset:design:index-abc123.js');
  assert.equal(immutableCacheKey('/design-system/grantB/assets/index-xyz.css'), 'asset:design-system:index-xyz.css');
  assert.equal(immutableCacheKey('/_blob/0123456789abcdef0123456789abcdef'), 'blob:0123456789abcdef0123456789abcdef');
  assert.equal(immutableCacheKey('/design/grantA/_blob/0123456789abcdef0123456789abcdef'), 'blob:0123456789abcdef0123456789abcdef');
  // artifact-type 必须绑定服务端内容哈希，缺失时绝不跨 grant 缓存
  assert.equal(immutableCacheKey('/design/grantA/artifact-type/dc-runtime.js', {}), null);
  assert.equal(
    immutableCacheKey('/design/grantA/artifact-type/dc-runtime.js', { 'design:dc-runtime.js': 'deadbeef12345678' }),
    'artifact:design:dc-runtime.js:deadbeef12345678',
  );
  // 作品私有文件绝不跨文档缓存
  assert.equal(immutableCacheKey('/design/grantA/project/canvas.json'), null);
  assert.equal(immutableCacheKey('/design/grantA/_files.json'), null);
  assert.equal(immutableCacheKey('/design/grantA/'), null);
});

test('浏览器模式不可变 GET 直连同源 HTTP，跳过 transport.http', async () => {
  let proxyCalls = 0;
  const directFetches = [];
  const bridge = createBridge(
    {
      async http() { proxyCalls++; throw new Error('should not call proxy for immutable GET'); },
      async events() { return { events: [], cursor: 0 }; },
    },
    {
      directHttp: true,
      locationHref: 'http://127.0.0.1:4321/app/tok/',
      artifactHashes: { 'design:babel.min.js': 'hash1234' },
      async fetchImpl(url) {
        directFetches.push(url);
        return new Response('console.log(1)', { status: 200, headers: { 'content-type': 'text/javascript' } });
      },
    },
  );

  const assetUrl = await bridge.objectUrl('/design/grantA/assets/index-123.js');
  assert.equal(assetUrl, 'http://127.0.0.1:4321/design/grantA/assets/index-123.js');
  const blobUrl = await bridge.objectUrl('/_blob/0123456789abcdef0123456789abcdef');
  assert.equal(blobUrl, 'http://127.0.0.1:4321/_blob/0123456789abcdef0123456789abcdef');
  const res = await bridge.request({ method: 'GET', path: '/design/grantA/artifact-type/babel.min.js' });
  assert.equal(res.status, 200);
  assert.equal(proxyCalls, 0);
  assert.deepEqual(directFetches, ['http://127.0.0.1:4321/design/grantA/artifact-type/babel.min.js']);
});

test('MCP 模式跨 grant 共享不可变资产、会话内绝不回收正在使用的入口与素材、仅在切换文档时回收非活跃条目', async () => {
  const proxyPaths = [];
  const revoked = [];
  const origCreate = URL.createObjectURL;
  const origRevoke = URL.revokeObjectURL;
  let seq = 0;
  URL.createObjectURL = () => `blob:test/${++seq}`;
  URL.revokeObjectURL = url => { revoked.push(url); };
  try {
    const bridge = createBridge(
      {
        async http({ path: p }) {
          proxyPaths.push(p);
          const payload = Buffer.from(`payload:${p}`);
          return { status: 200, headers: { 'content-type': 'text/javascript' }, size: payload.length, offset: 0, body: payload.toString('base64') };
        },
        async events() { return { events: [], cursor: 0 }; },
      },
      {
        directHttp: false,
        locationHref: 'http://127.0.0.1:4321/app/tok/',
        artifactHashes: { 'design:babel.min.js': 'hashA' },
        maxInactiveBlobs: 2,
      },
    );

    // 1. 跨 grant 复用 assets/*
    const entryUrl1 = await bridge.objectUrl('/design/grant1/assets/index-aaa.js');
    const entryUrl2 = await bridge.objectUrl('/design/grant2/assets/index-aaa.js');
    assert.equal(entryUrl1, entryUrl2);
    assert.equal(proxyPaths.filter(p => p.includes('index-aaa.js')).length, 1);

    // 2. 会话内加载大量 _blob 与 project/*，绝不回收入口 asset:* 或正在显示的 _blob URL
    const blobIds = Array.from({ length: 10 }, (_, i) => i.toString(16).padStart(32, '0'));
    const blobUrls = [];
    for (const id of blobIds) blobUrls.push(await bridge.objectUrl(`/_blob/${id}`));
    const projUrl = await bridge.objectUrl('/design/grant1/project/photo.png');
    assert.equal(revoked.length, 0, 'mid-session must not revoke any active blob URL');
    const entryUrlAfter = await bridge.objectUrl('/design/grant1/assets/index-aaa.js');
    assert.equal(entryUrlAfter, entryUrl1, 'entry module URL must stay identical so browser never re-executes entry');

    // 3. project/* 绝不跨 grant 复用
    await bridge.request({ path: '/design/grant1/project/canvas.json' });
    await bridge.request({ path: '/design/grant2/project/canvas.json' });
    assert.equal(proxyPaths.filter(p => p.includes('canvas.json')).length, 2);

    // 4. 切换文档时：清空旧文档 project/* URL，回收超出 maxInactiveBlobs 的旧 _blob，且入口 asset:* 依然保留
    bridge.reclaimOnDocumentSwitch();
    assert.ok(revoked.includes(projUrl), 'previous document project/* URL should be revoked on switch');
    assert.ok(!revoked.includes(entryUrl1), 'entry asset:* URL must never be revoked');
    assert.equal(bridge.stats().ephemeralEntries, 0);
    assert.ok(bridge.stats().blobUrlEntries <= 2, `expected <= 2 inactive blobs, got ${bridge.stats().blobUrlEntries}`);
    assert.equal(await bridge.objectUrl('/design/grant2/assets/index-aaa.js'), entryUrl1);
  } finally {
    URL.createObjectURL = origCreate;
    URL.revokeObjectURL = origRevoke;
  }
});

test('MCP 模式支持 gzip 压缩协商与并发分块拉取', async () => {
  const { gzipSync } = await import('node:zlib');
  const rawText = 'hello minedesign compressed payload '.repeat(200);
  const gz = gzipSync(Buffer.from(rawText));
  const chunkSize = 40;
  const seenOffsets = [];
  const bridge = createBridge(
    {
      async http({ offset = 0, encoding }) {
        assert.equal(encoding, 'gzip');
        seenOffsets.push(offset);
        const part = gz.subarray(offset, offset + chunkSize);
        return {
          status: 200,
          headers: { 'content-type': 'text/plain' },
          size: gz.length,
          offset,
          body: part.toString('base64'),
          encoding: 'gzip',
        };
      },
      async events() { return { events: [], cursor: 0 }; },
    },
    { directHttp: false, locationHref: 'http://127.0.0.1:4321/app/tok/' },
  );
  const res = await bridge.request({ method: 'GET', path: '/design/grant1/project/note.txt' });
  assert.equal(res.status, 200);
  assert.equal(new TextDecoder().decode(res.bytes), rawText);
  assert.ok(seenOffsets.length >= 2, 'should fetch multiple chunks');
});
