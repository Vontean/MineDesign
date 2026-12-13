import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { pathToFileURL } from 'node:url';
import { build as esbuild } from 'esbuild';
import { chromium } from 'playwright';
import { ROOT } from '../src/paths.mjs';
import { srcdocAsyncChunksPlugin } from '../scripts/vite-srcdoc-chunks.mjs';

// CI 不安装 Playwright 浏览器：真实 Chromium 用例在本机有浏览器时运行，缺浏览器时跳过；其他启动错误照常失败
async function launchChromiumOrSkip(t) {
  try {
    return await chromium.launch();
  } catch (error) {
    if (/Executable doesn't exist/.test(String(error?.message))) {
      t.skip('未安装 Playwright Chromium（npx playwright install chromium）');
      return null;
    }
    throw error;
  }
}

async function bundleVirtual(platform) {
  const result = await esbuild({
    entryPoints: [path.join(ROOT, 'src/frontend/virtual.mjs')],
    bundle: true,
    write: false,
    format: 'esm',
    platform,
    logLevel: 'error',
    plugins: [{
      name: 'shim-as-text',
      setup(b) {
        b.onLoad({ filter: /frame-shim\.js$/ }, args => ({ contents: fs.readFileSync(args.path, 'utf8'), loader: 'text' }));
      },
    }],
  });
  return result.outputFiles[0].text;
}

test('srcdocAsyncChunksPlugin 输出兼容 srcdoc 与直连模式的动态导入包装', () => {
  const plugin = srcdocAsyncChunksPlugin();
  const rendered = plugin.renderDynamicImport();
  assert.ok(rendered.left.includes('__mdnImportChunk'));
  assert.ok(rendered.left.includes('import(s)'));
  assert.equal(rendered.right, ')');
});

test('srcdoc 异步 Chunk 加载器在浏览器直连与 MCP blob 沙箱双模式下加载、缓存复用与错误恢复', async t => {
  // 打包 virtual.mjs（内联真实 frame-shim.js），并在真实 Chromium 中测试双模式
  const browser = await launchChromiumOrSkip(t);
  if (!browser) return;
  const virtualCode = await bundleVirtual('browser');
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

  try {
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    const { port } = server.address();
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
    server.closeAllConnections();
    server.close();
  }
});

test('真实构建产物的压缩 chunk 在 MCP blob 沙箱模式下改写为与主入口同一个 blob URL（纯 Node，CI 必跑）', async () => {
  // 守护 B1/B2：Vite 压缩后的 `import{a as b}from"./index-x.js"` 必须被改写；大量素材之后主入口 URL 仍保持不变，避免入口模块被二次执行
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'mdn-chunks-'));
  const bundleFile = path.join(tmp, 'virtual.mjs');
  fs.writeFileSync(bundleFile, await bundleVirtual('neutral'));
  const blobs = new Map();
  const revoked = new Set();
  let next = 0;
  const originalCreate = URL.createObjectURL;
  const originalRevoke = URL.revokeObjectURL;
  URL.createObjectURL = blob => { const url = `blob:test/${++next}`; blobs.set(url, blob); return url; };
  URL.revokeObjectURL = url => { revoked.add(url); };
  try {
    const { createBridge } = await import(pathToFileURL(bundleFile).href);
    let rewrittenImports = 0;
    for (const kind of ['design', 'design-system']) {
      const dist = path.join(ROOT, kind === 'design' ? 'apps/design-editor/dist' : 'apps/design-system-editor/dist');
      const entry = /<script[^>]+src="\.\/assets\/([^"]+\.js)"/.exec(fs.readFileSync(path.join(dist, 'index.html'), 'utf8'))?.[1];
      assert.ok(entry, `${kind}: index.html 缺少入口脚本（请先运行 npm run build）`);
      const transport = {
        async http({ path: servicePath }) {
          const asset = /\/assets\/([^/?]+)$/.exec(servicePath)?.[1];
          const bytes = asset ? fs.readFileSync(path.join(dist, 'assets', asset)) : Buffer.from('PNG');
          const type = asset ? 'text/javascript; charset=utf-8' : 'image/png';
          return { status: 200, headers: { 'content-type': type }, size: bytes.length, offset: 0, body: bytes.toString('base64') };
        },
        async events() { return { events: [], cursor: 0 }; },
      };
      const bridge = createBridge(transport, { directHttp: false, locationHref: 'https://host.invalid/app/' });
      const entryUrl = await bridge.objectUrl(`/${kind}/g1/assets/${entry}`);
      const entrySource = fs.readFileSync(path.join(dist, 'assets', entry), 'utf8');
      assert.equal(await blobs.get(entryUrl).text(), entrySource, `${kind}: 主入口不应被改写`);
      // 先加载大量内容寻址素材，再懒加载 chunk（素材多的作品里首次打开 Mermaid 便签的场景）
      for (let i = 0; i < 100; i++) await bridge.objectUrl(`/_blob/${i.toString(16).padStart(32, '0')}`);
      for (const name of fs.readdirSync(path.join(dist, 'assets')).filter(file => file.endsWith('.js') && file !== entry)) {
        const original = fs.readFileSync(path.join(dist, 'assets', name), 'utf8');
        const rewritten = await blobs.get(await bridge.objectUrl(`/${kind}/g1/assets/${name}`)).text();
        assert.doesNotMatch(rewritten, /from\s*["']\.\.?\//, `${kind}/${name}: blob 模块里残留相对导入`);
        if (original.includes(`from"./${entry}"`)) {
          const specifiers = [...rewritten.matchAll(/from\s*"(blob:[^"]+)"/g)].map(match => match[1]);
          assert.ok(specifiers.length > 0 && specifiers.every(url => url === entryUrl), `${kind}/${name}: 静态导入必须指向主入口同一个 blob URL`);
          rewrittenImports++;
        }
      }
      assert.equal(revoked.has(entryUrl), false, `${kind}: 会话内不得回收主入口 URL`);
      assert.equal(await bridge.objectUrl(`/${kind}/g2/assets/${entry}`), entryUrl, `${kind}: 跨 grant 主入口 URL 必须保持不变`);
    }
    // 防止测试空转：设计稿 Mermaid、设计系统 Mermaid 与 lottie 都从主入口静态导入
    assert.ok(rewrittenImports >= 3, `expected >= 3 real chunks importing the entry, got ${rewrittenImports}`);
  } finally {
    URL.createObjectURL = originalCreate;
    URL.revokeObjectURL = originalRevoke;
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
