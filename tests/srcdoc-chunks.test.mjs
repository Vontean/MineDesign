import assert from 'node:assert/strict';
import http from 'node:http';
import path from 'node:path';
import test from 'node:test';
import { build as esbuild } from 'esbuild';
import { chromium } from 'playwright';
import { ROOT } from '../src/paths.mjs';
import { srcdocAsyncChunksPlugin } from '../scripts/vite-srcdoc-chunks.mjs';

test('srcdocAsyncChunksPlugin 输出兼容 srcdoc 与直连模式的动态导入包装', () => {
  const plugin = srcdocAsyncChunksPlugin();
  const rendered = plugin.renderDynamicImport();
  assert.ok(rendered.left.includes('__mdnImportChunk'));
  assert.ok(rendered.left.includes('import(s)'));
  assert.equal(rendered.right, ')');
});

test('srcdoc 异步 Chunk 加载器在浏览器直连与 MCP blob 沙箱双模式下加载、缓存复用与错误恢复', async () => {
  // 打包 virtual.mjs（内联真实 frame-shim.js），并在真实 Chromium 中测试双模式
  const bundled = await esbuild({
    entryPoints: [path.join(ROOT, 'src/frontend/virtual.mjs')],
    bundle: true,
    write: false,
    format: 'esm',
    platform: 'browser',
    plugins: [{
      name: 'shim-as-text',
      setup(b) {
        b.onLoad({ filter: /frame-shim\.js$/ }, async args => {
          const fs = await import('node:fs/promises');
          return { contents: await fs.readFile(args.path, 'utf8'), loader: 'text' };
        });
      },
    }],
  });
  const virtualCode = bundled.outputFiles[0].text;
  const rendered = srcdocAsyncChunksPlugin().renderDynamicImport();
  const dynamicCall = spec => `${rendered.left}${JSON.stringify(spec)}${rendered.right}`;

  // 模拟 Vite 产出的入口 + 异步 chunk + chunk 反向静态导入入口共享符号 + 可故障 chunk
  let failOnce = true;
  const files = {
    '/design/g1/': {
      type: 'text/html; charset=utf-8',
      body: '<!doctype html><html><head><script type="module" src="./assets/index-entry1.js"></script></head><body><div id="out"></div></body></html>',
    },
    '/design/g1/assets/index-entry1.js': {
      type: 'text/javascript; charset=utf-8',
      body: `export const sharedToken = { id: 'shared-singleton' };
window.__testChunk = async () => {
  const m1 = await ${dynamicCall('./chunk-lazy1.js')};
  const m2 = await ${dynamicCall('./chunk-lazy1.js')};
  let errFirst = null;
  try { await ${dynamicCall('./chunk-flaky1.js')}; } catch (e) { errFirst = String(e); }
  const recovered = await ${dynamicCall('./chunk-flaky1.js')};
  return {
    value: m1.compute(),
    sameModule: m1 === m2,
    sameSingleton: m1.token === sharedToken,
    errFirst,
    recovered: recovered.ok,
  };
};`,
    },
    '/design/g1/assets/chunk-lazy1.js': {
      type: 'text/javascript; charset=utf-8',
      body: `import { sharedToken } from "./index-entry1.js";
export const token = sharedToken;
export function compute() { return 42; }`,
    },
    '/design/g1/assets/chunk-flaky1.js': {
      type: 'text/javascript; charset=utf-8',
      body: `export const ok = true;`,
    },
  };

  let proxyCounts = {};
  const server = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://127.0.0.1');
    if (url.pathname === '/harness.html') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }).end(`<!doctype html><html><body>
<iframe id="editor"></iframe>
<script type="module">
import { createBridge } from '/virtual.mjs';
window.__runMode = async (directHttp) => {
  const proxyLog = [];
  const transport = {
    async http({ path }) {
      proxyLog.push(path);
      const r = await fetch('/proxy?path=' + encodeURIComponent(path));
      const buf = new Uint8Array(await r.arrayBuffer());
      let s = ''; for (let i = 0; i < buf.length; i++) s += String.fromCharCode(buf[i]);
      return { status: r.status, headers: { 'content-type': r.headers.get('content-type') || '' }, size: buf.length, offset: 0, body: btoa(s) };
    },
    async events() { return { events: [], cursor: 0 }; },
  };
  const bridge = window.__mdnBridge = createBridge(transport, { directHttp });
  const frame = document.getElementById('editor');
  frame.srcdoc = await bridge.html('/design/g1/', 'test-doc');
  await new Promise(resolve => {
    const check = () => {
      if (frame.contentWindow && typeof frame.contentWindow.__testChunk === 'function') resolve();
      else setTimeout(check, 20);
    };
    check();
  });
  const result = await frame.contentWindow.__testChunk();
  return { result, proxyLog };
};
</script></body></html>`);
      return;
    }
    if (url.pathname === '/virtual.mjs') {
      res.writeHead(200, { 'Content-Type': 'text/javascript; charset=utf-8' }).end(virtualCode);
      return;
    }
    const target = url.pathname === '/proxy' ? url.searchParams.get('path') : url.pathname;
    if (target === '/design/g1/assets/chunk-flaky1.js' && failOnce) {
      failOnce = false;
      res.writeHead(503, { 'Content-Type': 'text/plain' }).end('temporary error');
      return;
    }
    const item = files[target];
    if (!item) { res.writeHead(404).end(); return; }
    proxyCounts[target] = (proxyCounts[target] || 0) + 1;
    res.writeHead(200, { 'Content-Type': item.type }).end(item.body);
  });

  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const browser = await chromium.launch();
  try {
    for (const directHttp of [true, false]) {
      failOnce = true;
      proxyCounts = {};
      const page = await browser.newPage();
      const errors = [];
      page.on('pageerror', e => errors.push(String(e)));
      await page.goto(`http://127.0.0.1:${port}/harness.html`);
      const { result, proxyLog } = await page.evaluate(mode => window.__runMode(mode), directHttp);
      assert.equal(result.value, 42, `mode directHttp=${directHttp}: chunk value`);
      assert.equal(result.sameModule, true, `mode directHttp=${directHttp}: repeat import reuses module`);
      assert.equal(result.sameSingleton, true, `mode directHttp=${directHttp}: singleton identity preserved`);
      assert.ok(result.errFirst, `mode directHttp=${directHttp}: first flaky load should reject`);
      assert.equal(result.recovered, true, `mode directHttp=${directHttp}: retry should recover`);
      assert.deepEqual(errors, [], `mode directHttp=${directHttp}: no page errors`);
      if (directHttp) {
        assert.equal(proxyLog.filter(p => p.includes('chunk-lazy1.js')).length, 0, 'browser direct mode skips proxy');
      } else {
        assert.equal(proxyLog.filter(p => p.includes('chunk-lazy1.js')).length, 1, 'MCP mode caches chunk across repeat imports');
      }
      await page.close();
    }
  } finally {
    await browser.close();
    server.close();
  }
});

test('真实构建产物（Mermaid 与 lottie 压缩 chunk）在 MCP blob 沙箱模式下完整改写静态导入且可执行', async () => {
  const fs = await import('node:fs');
  const bundled = await esbuild({
    entryPoints: [path.join(ROOT, 'src/frontend/virtual.mjs')],
    bundle: true,
    write: false,
    format: 'esm',
    platform: 'browser',
    plugins: [{
      name: 'shim-as-text',
      setup(b) {
        b.onLoad({ filter: /frame-shim\.js$/ }, async args => ({
          contents: fs.readFileSync(args.path, 'utf8'),
          loader: 'text',
        }));
      },
    }],
  });
  const virtualCode = bundled.outputFiles[0].text;

  // 收集两套编辑器真实 dist/assets/*.js 产物
  const editors = [
    { kind: 'design', dir: path.join(ROOT, 'apps/design-editor/dist') },
    { kind: 'design-system', dir: path.join(ROOT, 'apps/design-system-editor/dist') },
  ];
  const distFiles = new Map();
  const asyncChunks = [];
  for (const { kind, dir } of editors) {
    const html = fs.readFileSync(path.join(dir, 'index.html'), 'utf8');
    const entryMatch = /<script[^>]+src="\.\/(assets\/[^"]+\.js)"/.exec(html);
    assert.ok(entryMatch, `${kind}: missing entry script in index.html`);
    const entryName = path.basename(entryMatch[1]);
    const assetsDir = path.join(dir, 'assets');
    for (const name of fs.readdirSync(assetsDir).filter(n => n.endsWith('.js')).sort()) {
      const route = `/${kind}/g1/assets/${name}`;
      distFiles.set(route, fs.readFileSync(path.join(assetsDir, name)));
      if (name !== entryName) asyncChunks.push({ kind, name, route });
    }
  }
  assert.ok(asyncChunks.length >= 3, `expected >= 3 real async chunks (mermaid x2, lottie, svg-capture), got ${asyncChunks.length}`);

  const server = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://127.0.0.1');
    if (url.pathname === '/harness.html') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }).end(`<!doctype html><html><body>
<script type="module">
import { createBridge } from '/virtual.mjs';
window.__verifyRealChunks = async (chunks) => {
  const transport = {
    async http({ path }) {
      const r = await fetch('/proxy?path=' + encodeURIComponent(path));
      const buf = new Uint8Array(await r.arrayBuffer());
      let s = ''; for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode(...buf.subarray(i, i + 0x8000));
      return { status: r.status, headers: { 'content-type': 'text/javascript; charset=utf-8' }, size: buf.length, offset: 0, body: btoa(s) };
    },
    async events() { return { events: [], cursor: 0 }; },
  };
  const bridge = createBridge(transport, { directHttp: false });
  const results = [];
  for (const item of chunks) {
    const blobUrl = await bridge.objectUrl(item.route);
    const rewrittenText = await fetch(blobUrl).then(r => r.text());
    results.push({ name: item.name, kind: item.kind, blobUrl, head: rewrittenText.slice(0, 4096) });
  }
  return results;
};
</script></body></html>`);
      return;
    }
    if (url.pathname === '/virtual.mjs') {
      res.writeHead(200, { 'Content-Type': 'text/javascript; charset=utf-8' }).end(virtualCode);
      return;
    }
    if (url.pathname === '/proxy') {
      const target = url.searchParams.get('path');
      const buf = distFiles.get(target);
      if (!buf) { res.writeHead(404).end(); return; }
      res.writeHead(200, { 'Content-Type': 'text/javascript; charset=utf-8' }).end(buf);
      return;
    }
    res.writeHead(404).end();
  });

  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    await page.goto(`http://127.0.0.1:${port}/harness.html`);
    const results = await page.evaluate(list => window.__verifyRealChunks(list), asyncChunks);
    const unrewrittenRe = /from\s*["']\.\.?\//;
    const blobImportRe = /from\s*["']blob:/;
    for (const r of results) {
      assert.equal(unrewrittenRe.test(r.head), false, `${r.kind}/${r.name}: still has unrewritten relative import in blob module: ${r.head.slice(0, 200)}`);
      if (!r.name.startsWith('svg-capture')) {
        assert.equal(blobImportRe.test(r.head), true, `${r.kind}/${r.name}: expected static import from entry to be rewritten to blob: URL, got: ${r.head.slice(0, 200)}`);
      }
    }
    await page.close();
  } finally {
    await browser.close();
    server.close();
  }
});
