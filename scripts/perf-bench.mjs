#!/usr/bin/env node
/**
 * MineDesign 全链路性能基准脚本（P0）。
 * 用法：
 *   node scripts/perf-bench.mjs [--label <name>] [--compare <prev.json>] [--skip-browser]
 * 产物写入 output/perf/<label>.json（不入库）。
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { performance } from 'node:perf_hooks';
import { gzipSync, brotliCompressSync, constants as zlibConstants } from 'node:zlib';
import { DocumentStore } from '@minedesign/document-store';
import { CANVAS_LAYOUT } from '@minedesign/design-files';
import { DESIGN_SYSTEM_LAYOUT } from '@minedesign/design-system-files';
import { OPERATIONS } from '@minedesign/contracts/service';
import { startService, ROOT } from '../src/backend/service.mjs';
import { readShell, shellUpdate } from '../src/interfaces/shell.mjs';

const args = process.argv.slice(2);
function flagValue(name) {
  const idx = args.indexOf(name);
  return idx >= 0 ? args[idx + 1] : undefined;
}
const label = flagValue('--label') || new Date().toISOString().replace(/[:.]/g, '-');
const comparePath = flagValue('--compare');
const skipBrowser = args.includes('--skip-browser');

const MCP_SIM_RTT_MS = 12;
const MCP_SIM_BANDWIDTH_MBPS = 25;

const round = (n, digits = 2) => Number(n.toFixed(digits));
const toKB = bytes => round(bytes / 1024, 1);

async function measureFile(relPath) {
  const abs = path.join(ROOT, relPath);
  const buf = await fs.readFile(abs);
  const gz = gzipSync(buf, { level: 9 });
  const br = brotliCompressSync(buf, {
    params: { [zlibConstants.BROTLI_PARAM_QUALITY]: 6 },
  });
  return { file: relPath, raw: buf.length, gzip: gz.length, brotli: br.length };
}

async function findAssetFiles(dirRel, predicate) {
  const dir = path.join(ROOT, dirRel);
  const entries = await fs.readdir(dir);
  return entries.filter(predicate).sort().map(name => path.posix.join(dirRel, name));
}

async function findEntryAsset(editorDirRel, ext) {
  const html = await fs.readFile(path.join(ROOT, editorDirRel, 'index.html'), 'utf8');
  const pattern = ext === 'js'
    ? /<script[^>]+src="\.\/(assets\/[^"]+\.js)"/
    : /<link[^>]+href="\.\/(assets\/[^"]+\.css)"/;
  const match = pattern.exec(html);
  return match ? path.posix.join(editorDirRel, match[1]) : null;
}

async function measureBundles() {
  const designJsAll = await findAssetFiles('apps/design-editor/dist/assets', f => f.endsWith('.js'));
  const dsJsAll = await findAssetFiles('apps/design-system-editor/dist/assets', f => f.endsWith('.js'));

  const designEntryJs = await findEntryAsset('apps/design-editor/dist', 'js');
  const designChunksJs = designJsAll.filter(f => f !== designEntryJs);
  const designEntryCss = await findEntryAsset('apps/design-editor/dist', 'css');

  const dsEntryJs = await findEntryAsset('apps/design-system-editor/dist', 'js');
  const dsChunksJs = dsJsAll.filter(f => f !== dsEntryJs);
  const dsEntryCss = await findEntryAsset('apps/design-system-editor/dist', 'css');

  const sumMetrics = list => list.reduce(
    (acc, item) => ({ raw: acc.raw + item.raw, gzip: acc.gzip + item.gzip, brotli: acc.brotli + item.brotli }),
    { raw: 0, gzip: 0, brotli: 0 },
  );

  const designChunkMetrics = await Promise.all(designChunksJs.map(measureFile));
  const dsChunkMetrics = await Promise.all(dsChunksJs.map(measureFile));

  return {
    appHtml: await measureFile('dist/app.html'),
    appJs: await measureFile('dist/app.js'),
    backendMjs: await measureFile('dist/backend.mjs'),
    designEntryJs: designEntryJs ? await measureFile(designEntryJs) : null,
    designEntryCss: designEntryCss ? await measureFile(designEntryCss) : null,
    designAsyncChunks: { count: designChunkMetrics.length, total: sumMetrics(designChunkMetrics), files: designChunkMetrics },
    dcRuntimeJs: await measureFile('apps/design-editor/dist/artifact-type/dc-runtime.js'),
    babelMinJs: await measureFile('apps/design-editor/dist/artifact-type/babel.min.js'),
    fastEditWorkerJs: await measureFile('apps/design-editor/dist/artifact-type/fast-edit-worker.js'),
    designSystemEntryJs: dsEntryJs ? await measureFile(dsEntryJs) : null,
    designSystemEntryCss: dsEntryCss ? await measureFile(dsEntryCss) : null,
    designSystemAsyncChunks: { count: dsChunkMetrics.length, total: sumMetrics(dsChunkMetrics), files: dsChunkMetrics },
  };
}

async function benchAvg(fn, iterations) {
  const start = performance.now();
  for (let i = 0; i < iterations; i++) await fn(i);
  return round((performance.now() - start) / iterations, 3);
}

async function createSynthetic200Fixture(dir) {
  await fs.mkdir(dir, { recursive: true });
  const boards = [];
  for (let i = 0; i < 199; i++) {
    const file = `Board${String(i).padStart(3, '0')}.dc.html`;
    boards.push({ id: `b-${i}`, file, x: (i % 10) * 400, y: Math.floor(i / 10) * 300, width: 320, height: 240 });
    await fs.writeFile(
      path.join(dir, file),
      `<!doctype html><html><body><div data-tid="root-${i}">Board ${i} ${'x'.repeat(256)}</div></body></html>\n`,
    );
  }
  await fs.writeFile(path.join(dir, 'canvas.json'), JSON.stringify({ version: 3, pages: [{ id: 'p-1', name: 'Main', boards }] }, null, 2));
}

async function measureStoreFixture(dir, layout, iterations) {
  const store = new DocumentStore(dir, layout);
  const t0 = performance.now();
  const initial = await store.listing();
  const listingColdMs = round(performance.now() - t0, 3);

  const listingWarmAvgMs = await benchAvg(() => store.listing(), iterations);

  const targetPath = Object.keys(initial.files).find(k => k.endsWith('.json')) || Object.keys(initial.files)[0];
  const diskTarget = path.join(dir, targetPath.replace(/^project\//, ''));
  const originalContent = await fs.readFile(diskTarget);

  const publishAvgMs = await benchAvg(async i => {
    const cur = await store.listing();
    const content = Buffer.from(originalContent.toString('utf8') + `\n/* bench-${i} */`);
    const res = await store.publish({
      [targetPath]: {
        base64: content.toString('base64'),
        contentType: cur.files[targetPath].contentType,
        ifMatch: cur.files[targetPath].sha256,
      },
    });
    if (res.status !== 200) throw new Error(`bench publish failed: ${JSON.stringify(res)}`);
  }, Math.min(iterations, 5));

  const externalChangesAvgMs = await benchAvg(async () => {
    const cur = await store.listing();
    await store.externalChanges(Object.keys(cur.files));
  }, Math.min(iterations, 10));

  return {
    fileCount: Object.keys(initial.files).length,
    listingColdMs,
    listingWarmAvgMs,
    publishAvgMs,
    externalChangesAvgMs,
  };
}

async function measureBackend() {
  const sampleConfig = { api: '/api/bench/', documents: [], recent: [], canPick: false };
  const initialShell = await readShell(sampleConfig);
  const readShellAvgMs = await benchAvg(() => readShell(sampleConfig), 20);
  const shellUpdateHitAvgMs = await benchAvg(() => shellUpdate(sampleConfig, initialShell.build), 50);
  const shellUpdateMissAvgMs = await benchAvg(() => shellUpdate(sampleConfig, 'stale-build-id'), 10);

  const tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'mdn-perf-store-'));
  try {
    const dir15 = path.join(tmp, 'f15');
    const dir53 = path.join(tmp, 'f53');
    const dir200 = path.join(tmp, 'f200');
    await fs.cp(path.join(ROOT, 'examples/showcase'), dir15, { recursive: true });
    await fs.cp(path.join(ROOT, 'examples/showcase-system'), dir53, { recursive: true });
    await createSynthetic200Fixture(dir200);

    return {
      shell: { readShellAvgMs, shellUpdateHitAvgMs, shellUpdateMissAvgMs },
      store: {
        files15: await measureStoreFixture(dir15, CANVAS_LAYOUT, 20),
        files53: await measureStoreFixture(dir53, DESIGN_SYSTEM_LAYOUT, 20),
        files200: await measureStoreFixture(dir200, CANVAS_LAYOUT, 10),
      },
    };
  } finally {
    await fs.rm(tmp, { recursive: true, force: true });
  }
}

async function getJsHeapMB(cdp) {
  try { await cdp.send('HeapProfiler.collectGarbage'); } catch {}
  const { metrics } = await cdp.send('Performance.getMetrics');
  const used = metrics.find(m => m.name === 'JSHeapUsedSize')?.value ?? 0;
  return round(used / (1024 * 1024), 2);
}

async function waitForDesignReady(page, hostFrame = null, prevSrcdoc = null) {
  const shellFrame = hostFrame || page.mainFrame();
  if (prevSrcdoc !== null) {
    await shellFrame.waitForFunction(
      old => {
        const el = document.getElementById('editor');
        return el && el.srcdoc && el.srcdoc !== old;
      },
      prevSrcdoc,
      { timeout: 60000 },
    );
  }
  await shellFrame.waitForFunction(
    () => document.getElementById('viewport-state')?.hidden === true
      && !document.getElementById('editor')?.hidden
      && !document.getElementById('view-controls')?.hidden,
    null,
    { timeout: 60000 },
  );
  const deadline = Date.now() + 60000;
  while (Date.now() < deadline) {
    const editorFrame = page.frames().find(f => f.parentFrame() === shellFrame);
    if (editorFrame) {
      const hasArtboard = await editorFrame.evaluate(() => {
        const iframes = document.querySelectorAll('[data-testid="mega-canvas"] [data-testid^="mega-artboard-frame-"] iframe');
        if (!iframes.length) return false;
        for (const frame of iframes) {
          try {
            if (frame.contentDocument?.body?.childElementCount > 0) return true;
          } catch {}
        }
        return false;
      }).catch(() => false);
      if (hasArtboard) return shellFrame.evaluate(() => document.getElementById('editor')?.srcdoc || '');
    }
    await page.waitForTimeout(50);
  }
  throw new Error('Timed out waiting for first artboard iframe to render');
}

async function runBrowserBench(browser, service) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, locale: 'en-US' });
  const page = await context.newPage();
  const cdp = await context.newCDPSession(page);
  await cdp.send('Performance.enable');

  let phase = 'cold';
  const stats = {
    cold: { proxyRequests: 0, proxyBytes: 0, directRequests: 0, directBytes: 0 },
    switchNew: { proxyRequests: 0, proxyBytes: 0, directRequests: 0, directBytes: 0 },
  };
  page.on('response', async res => {
    const bucket = stats[phase];
    if (!bucket) return;
    const pathname = new URL(res.url()).pathname;
    const headers = res.headers();
    const len = Number(headers['content-length'] || 0) || (await res.body().then(b => b.length, () => 0));
    if (pathname.endsWith('/http')) {
      bucket.proxyRequests++;
      bucket.proxyBytes += len;
    } else if (/^\/(?:design|design-system|_blob)\//.test(pathname)) {
      bucket.directRequests++;
      bucket.directBytes += len;
    }
  });

  const t0 = performance.now();
  await page.goto(service.url);
  let lastSrcdoc = await waitForDesignReady(page);
  const coldReadyMs = round(performance.now() - t0, 1);

  const clickTab = async index => {
    await page.locator('#files button').nth(index).click();
  };

  phase = 'switchNew';
  const t1 = performance.now();
  await clickTab(1);
  lastSrcdoc = await waitForDesignReady(page, null, lastSrcdoc);
  const switchNewSameKindMs = round(performance.now() - t1, 1);

  phase = 'other';
  const t2 = performance.now();
  await clickTab(0);
  lastSrcdoc = await waitForDesignReady(page, null, lastSrcdoc);
  const switchBackMs = round(performance.now() - t2, 1);

  const heapStartMB = await getJsHeapMB(cdp);
  for (let i = 0; i < 10; i++) {
    await clickTab(i % 2 === 0 ? 1 : 0);
    lastSrcdoc = await waitForDesignReady(page, null, lastSrcdoc);
  }
  const heapEndMB = await getJsHeapMB(cdp);

  await context.close();
  return {
    coldReadyMs,
    switchNewSameKindMs,
    switchBackMs,
    heapStartMB,
    heapEndMB,
    heapDeltaMB: round(heapEndMB - heapStartMB, 2),
    coldTransfer: stats.cold,
    switchNewTransfer: stats.switchNew,
  };
}

function buildMcpHostHtml(shellUrl, apiBase, rttMs, bandwidthMBps) {
  const toolToHttp = {};
  for (const op of Object.values(OPERATIONS)) {
    toolToHttp[op.tool] = { http: op.http, field: op.field || null };
  }
  return `<!doctype html>
<html><head><meta charset="utf-8"><style>html,body,iframe{margin:0;padding:0;width:100%;height:100%;border:0;display:block}</style></head>
<body>
<iframe id="shell" src="${shellUrl}"></iframe>
<script>
const API = ${JSON.stringify(apiBase)};
const TOOLS = ${JSON.stringify(toolToHttp)};
const RTT_MS = ${rttMs};
const BYTES_PER_MS = (${bandwidthMBps} * 1024 * 1024) / 1000;
const stats = { phase: 'cold', cold: { calls: 0, httpCalls: 0, wireBytes: 0 }, switchNew: { calls: 0, httpCalls: 0, wireBytes: 0 } };
window.__mcpBench = {
  setPhase(p) { stats.phase = p; },
  getStats() { return JSON.parse(JSON.stringify(stats)); },
};
const sleep = ms => new Promise(r => setTimeout(r, ms));
window.addEventListener('message', async event => {
  const msg = event.data;
  if (!msg || msg.jsonrpc !== '2.0') return;
  const reply = (result, error) => {
    if (msg.id === undefined) return;
    event.source.postMessage(error ? { jsonrpc: '2.0', id: msg.id, error } : { jsonrpc: '2.0', id: msg.id, result }, '*');
  };
  if (msg.method === 'ui/initialize') {
    return reply({
      protocolVersion: msg.params?.protocolVersion || '2026-01-26',
      hostInfo: { name: 'codex-mcp-sim', version: '1.0.0' },
      hostCapabilities: { serverTools: {} },
      hostContext: { theme: 'light', locale: 'en' },
    });
  }
  if (msg.method === 'tools/call') {
    const { name, arguments: args = {} } = msg.params || {};
    const spec = TOOLS[name];
    if (!spec) return reply({ isError: true, content: [{ type: 'text', text: 'Unknown tool ' + name }] });
    try {
      const reading = name === 'minedesign_annotations' && args.annotations === undefined && args.restore === undefined;
      const url = API + (reading ? spec.http + '?id=' + encodeURIComponent(args.id) : spec.http);
      const reqBody = reading ? undefined : JSON.stringify(args);
      const res = await fetch(url, reading ? { method: 'GET' } : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: reqBody });
      const text = await res.text();
      const wireBytes = (reqBody ? reqBody.length : 0) + text.length;
      const bucket = stats[stats.phase];
      if (bucket) {
        bucket.calls++;
        if (name === 'minedesign_http') bucket.httpCalls++;
        bucket.wireBytes += wireBytes;
      }
      await sleep(RTT_MS + wireBytes / BYTES_PER_MS);
      const parsed = JSON.parse(text);
      if (!res.ok) return reply({ isError: true, content: [{ type: 'text', text: parsed.error || 'error' }], structuredContent: { error: parsed } });
      const structuredContent = spec.field ? { [spec.field]: parsed } : parsed;
      return reply({ content: [], structuredContent });
    } catch (err) {
      return reply({ isError: true, content: [{ type: 'text', text: String(err) }] });
    }
  }
  if (msg.id !== undefined) reply({});
});
</script>
</body></html>`;
}

async function runMcpSimBench(browser, service) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, locale: 'en-US' });
  const page = await context.newPage();
  const cdp = await context.newCDPSession(page);
  await cdp.send('Performance.enable');

  const shellHtml = await fetch(service.url).then(r => r.text());
  const shellSimUrl = service.origin + '/__mcp-sim-shell';
  const hostUrl = service.origin + '/__mcp-sim-host';
  const hostHtml = buildMcpHostHtml(shellSimUrl, new URL(service.api).pathname, MCP_SIM_RTT_MS, MCP_SIM_BANDWIDTH_MBPS);
  await page.route(shellSimUrl, route => route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: shellHtml }));
  await page.route(hostUrl, route => route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: hostHtml }));

  const t0 = performance.now();
  await page.goto(hostUrl);
  const shellFrame = await (async () => {
    const deadline = Date.now() + 15000;
    while (Date.now() < deadline) {
      const f = page.frames().find(fr => fr.parentFrame() === page.mainFrame());
      if (f) return f;
      await page.waitForTimeout(25);
    }
    throw new Error('Shell iframe did not mount in MCP sim');
  })();
  let lastSrcdoc = await waitForDesignReady(page, shellFrame);
  const coldReadyMs = round(performance.now() - t0, 1);

  const clickTab = async index => {
    await shellFrame.locator('#files button').nth(index).click();
  };

  await page.evaluate(() => window.__mcpBench.setPhase('switchNew'));
  const t1 = performance.now();
  await clickTab(1);
  lastSrcdoc = await waitForDesignReady(page, shellFrame, lastSrcdoc);
  const switchNewSameKindMs = round(performance.now() - t1, 1);

  await page.evaluate(() => window.__mcpBench.setPhase('other'));
  const t2 = performance.now();
  await clickTab(0);
  lastSrcdoc = await waitForDesignReady(page, shellFrame, lastSrcdoc);
  const switchBackMs = round(performance.now() - t2, 1);

  const heapStartMB = await getJsHeapMB(cdp);
  for (let i = 0; i < 10; i++) {
    await clickTab(i % 2 === 0 ? 1 : 0);
    lastSrcdoc = await waitForDesignReady(page, shellFrame, lastSrcdoc);
  }
  const heapEndMB = await getJsHeapMB(cdp);
  const mcpStats = await page.evaluate(() => window.__mcpBench.getStats());

  await context.close();
  return {
    model: { rttMs: MCP_SIM_RTT_MS, bandwidthMBps: MCP_SIM_BANDWIDTH_MBPS },
    coldReadyMs,
    switchNewSameKindMs,
    switchBackMs,
    heapStartMB,
    heapEndMB,
    heapDeltaMB: round(heapEndMB - heapStartMB, 2),
    coldTransfer: mcpStats.cold,
    switchNewTransfer: mcpStats.switchNew,
  };
}

async function runEditorUrlSmoke(browser, doc) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, locale: 'en-US' });
  const page = await context.newPage();
  const errors = [];
  let dcRuntimeStatus = null;
  let dcRuntimeBytes = 0;
  page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()); });
  page.on('pageerror', err => errors.push(String(err)));
  page.on('response', async res => {
    if (res.url().includes('/artifact-type/dc-runtime.js')) {
      dcRuntimeStatus = res.status();
      dcRuntimeBytes = await res.body().then(b => b.length, () => 0);
    }
  });

  const t0 = performance.now();
  await page.goto(doc.editorUrl);
  await page.waitForSelector('[data-testid="mega-canvas"] [data-testid^="mega-artboard-frame-"] iframe', { timeout: 60000 });
  const deadline = Date.now() + 60000;
  let rendered = false;
  while (Date.now() < deadline) {
    rendered = await page.evaluate(() => {
      const iframes = document.querySelectorAll('[data-testid="mega-canvas"] [data-testid^="mega-artboard-frame-"] iframe');
      for (const frame of iframes) {
        try { if (frame.contentDocument?.body?.childElementCount > 0) return true; } catch {}
      }
      return false;
    }).catch(() => false);
    if (rendered) break;
    await page.waitForTimeout(50);
  }
  const readyMs = round(performance.now() - t0, 1);
  await context.close();
  return { ok: rendered && errors.length === 0, rendered, readyMs, dcRuntimeStatus, dcRuntimeBytes, errors };
}

async function measurePlaywright() {
  const { chromium } = await import('playwright');
  const tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'mdn-perf-pw-'));
  const workspace = path.join(tmp, 'workspace');
  const home = path.join(tmp, 'home');
  await fs.mkdir(workspace, { recursive: true });
  await fs.mkdir(home, { recursive: true });
  await fs.writeFile(path.join(home, 'settings.json'), JSON.stringify({ language: 'en' }));
  await fs.cp(path.join(ROOT, 'tests/fixtures/studio'), path.join(workspace, 'design-a'), { recursive: true });
  await fs.cp(path.join(ROOT, 'tests/fixtures/studio'), path.join(workspace, 'design-b'), { recursive: true });
  await fs.cp(path.join(ROOT, 'examples/design-system'), path.join(workspace, 'system-a'), { recursive: true });
  await fs.writeFile(
    path.join(workspace, 'project.json'),
    JSON.stringify({
      name: 'PerfBench',
      files: [
        { kind: 'design', path: 'design-a' },
        { kind: 'design', path: 'design-b' },
        { kind: 'design-system', path: 'system-a' },
      ],
    }),
  );

  const prevHome = process.env.MINEDESIGN_HOME;
  process.env.MINEDESIGN_HOME = home;
  const service = await startService({ workspace, port: 0, recentFile: path.join(home, 'recent.json') });
  const browser = await chromium.launch();
  try {
    const docA = await service.open('design-a', 'design');
    const browserResult = await runBrowserBench(browser, service);
    const mcpSimResult = await runMcpSimBench(browser, service);
    const editorUrlSmoke = await runEditorUrlSmoke(browser, docA);
    return { browser: browserResult, mcpSimulated: mcpSimResult, editorUrlSmoke };
  } finally {
    await browser.close();
    await service.close();
    if (prevHome === undefined) delete process.env.MINEDESIGN_HOME;
    else process.env.MINEDESIGN_HOME = prevHome;
    await fs.rm(tmp, { recursive: true, force: true });
  }
}

function formatDelta(before, after, unit = '') {
  if (typeof before !== 'number' || typeof after !== 'number' || before === 0) return `${after}${unit}`;
  const pct = round(((after - before) / before) * 100, 1);
  const sign = pct > 0 ? '+' : '';
  return `${before}${unit} → ${after}${unit} (${sign}${pct}%)`;
}

function printSummary(result, prev) {
  console.log(`\n=== MineDesign Perf Bench (${result.label}) ===`);
  console.log('\n[Bundles (raw KB / brotli KB)]');
  for (const key of ['appHtml', 'appJs', 'backendMjs', 'designEntryJs', 'designEntryCss', 'dcRuntimeJs', 'fastEditWorkerJs', 'designSystemEntryJs', 'designSystemEntryCss']) {
    const cur = result.bundles[key];
    if (!cur) continue;
    const old = prev?.bundles?.[key];
    const line = old
      ? `${formatDelta(toKB(old.raw), toKB(cur.raw), ' KB')} raw | ${formatDelta(toKB(old.brotli), toKB(cur.brotli), ' KB')} br`
      : `${toKB(cur.raw)} KB raw | ${toKB(cur.gzip)} KB gz | ${toKB(cur.brotli)} KB br`;
    console.log(`  ${key.padEnd(22)} ${line}`);
  }
  console.log(`  ${'designAsyncChunks'.padEnd(22)} count=${result.bundles.designAsyncChunks.count}, raw=${toKB(result.bundles.designAsyncChunks.total.raw)} KB`);
  console.log(`  ${'dsAsyncChunks'.padEnd(22)} count=${result.bundles.designSystemAsyncChunks.count}, raw=${toKB(result.bundles.designSystemAsyncChunks.total.raw)} KB`);

  console.log('\n[Backend Microbench (ms)]');
  const sh = result.backend.shell, psh = prev?.backend?.shell;
  console.log(`  readShell              ${psh ? formatDelta(psh.readShellAvgMs, sh.readShellAvgMs, ' ms') : `${sh.readShellAvgMs} ms`}`);
  console.log(`  shellUpdate (hit)      ${psh ? formatDelta(psh.shellUpdateHitAvgMs, sh.shellUpdateHitAvgMs, ' ms') : `${sh.shellUpdateHitAvgMs} ms`}`);
  console.log(`  shellUpdate (miss)     ${psh ? formatDelta(psh.shellUpdateMissAvgMs, sh.shellUpdateMissAvgMs, ' ms') : `${sh.shellUpdateMissAvgMs} ms`}`);
  for (const k of ['files15', 'files53', 'files200']) {
    const st = result.backend.store[k], pst = prev?.backend?.store?.[k];
    console.log(`  store.${k} (${st.fileCount} files): listingWarm=${pst ? formatDelta(pst.listingWarmAvgMs, st.listingWarmAvgMs, ' ms') : `${st.listingWarmAvgMs} ms`}, publish=${pst ? formatDelta(pst.publishAvgMs, st.publishAvgMs, ' ms') : `${st.publishAvgMs} ms`}, extCheck=${pst ? formatDelta(pst.externalChangesAvgMs, st.externalChangesAvgMs, ' ms') : `${st.externalChangesAvgMs} ms`}`);
  }

  if (result.playwright) {
    const b = result.playwright.browser, pb = prev?.playwright?.browser;
    console.log('\n[Browser Mode (Playwright)]');
    console.log(`  coldReady              ${pb ? formatDelta(pb.coldReadyMs, b.coldReadyMs, ' ms') : `${b.coldReadyMs} ms`} (proxy=${b.coldTransfer.proxyRequests} req / ${toKB(b.coldTransfer.proxyBytes)} KB, direct=${b.coldTransfer.directRequests} req / ${toKB(b.coldTransfer.directBytes)} KB)`);
    console.log(`  switchNewSameKind      ${pb ? formatDelta(pb.switchNewSameKindMs, b.switchNewSameKindMs, ' ms') : `${b.switchNewSameKindMs} ms`} (proxy=${b.switchNewTransfer.proxyRequests} req / ${toKB(b.switchNewTransfer.proxyBytes)} KB)`);
    console.log(`  switchBack             ${pb ? formatDelta(pb.switchBackMs, b.switchBackMs, ' ms') : `${b.switchBackMs} ms`}`);
    console.log(`  10x switch heap delta  ${b.heapStartMB} MB → ${b.heapEndMB} MB (delta ${b.heapDeltaMB} MB)`);

    const m = result.playwright.mcpSimulated, pm = prev?.playwright?.mcpSimulated;
    console.log(`\n[Simulated MCP Sandbox (RTT=${m.model.rttMs}ms, BW=${m.model.bandwidthMBps}MB/s)]`);
    console.log(`  coldReady              ${pm ? formatDelta(pm.coldReadyMs, m.coldReadyMs, ' ms') : `${m.coldReadyMs} ms`} (httpCalls=${m.coldTransfer.httpCalls}, wire=${toKB(m.coldTransfer.wireBytes)} KB)`);
    console.log(`  switchNewSameKind      ${pm ? formatDelta(pm.switchNewSameKindMs, m.switchNewSameKindMs, ' ms') : `${m.switchNewSameKindMs} ms`} (httpCalls=${m.switchNewTransfer.httpCalls}, wire=${toKB(m.switchNewTransfer.wireBytes)} KB)`);
    console.log(`  switchBack             ${pm ? formatDelta(pm.switchBackMs, m.switchBackMs, ' ms') : `${m.switchBackMs} ms`}`);
    console.log(`  10x switch heap delta  ${m.heapStartMB} MB → ${m.heapEndMB} MB (delta ${m.heapDeltaMB} MB)`);

    const s = result.playwright.editorUrlSmoke;
    console.log(`\n[Direct editorUrl Smoke]`);
    console.log(`  ok=${s.ok}, readyMs=${s.readyMs} ms, dc-runtime=${s.dcRuntimeStatus} (${toKB(s.dcRuntimeBytes)} KB), errors=${s.errors.length}`);
  }
}

const result = {
  label,
  timestamp: new Date().toISOString(),
  bundles: await measureBundles(),
  backend: await measureBackend(),
  playwright: skipBrowser ? null : await measurePlaywright(),
};

const outDir = path.join(ROOT, 'output/perf');
await fs.mkdir(outDir, { recursive: true });
const outFile = path.join(outDir, `${label}.json`);
await fs.writeFile(outFile, JSON.stringify(result, null, 2) + '\n');

const prev = comparePath ? JSON.parse(await fs.readFile(path.resolve(comparePath), 'utf8')) : null;
printSummary(result, prev);
console.log(`\nSaved: ${path.relative(ROOT, outFile)}`);

if (result.playwright && !result.playwright.editorUrlSmoke.ok) {
  console.error('Direct editorUrl smoke check failed:', result.playwright.editorUrlSmoke.errors);
  process.exit(1);
}
