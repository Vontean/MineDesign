import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { ROOT } from '../src/paths.mjs';

// 产物体积预算守卫（docs/specs/performance-optimization.md §3.1）：
// 防止大依赖回流首屏；随 P1a / P3b 落地逐步收紧至 §1.2 目标上限。
const KB = 1024;
const BUDGETS = {
  appHtml: 1700 * KB,
  designEntryJs: 7200 * KB,
  designSystemEntryJs: 4400 * KB,
  dcRuntimeJs: 1250 * KB,
  fastEditWorkerJs: 2800 * KB,
};

function findEntryJs(dirRel) {
  const dir = path.join(ROOT, dirRel);
  const match = fs.readdirSync(dir).find(name => /^index-[^/]+\.js$/.test(name));
  assert.ok(match, `未找到入口脚本：${dirRel}/index-*.js（请先运行 npm run build）`);
  return path.join(dir, match);
}

function assertUnderBudget(label, filePath, maxBytes) {
  assert.ok(fs.existsSync(filePath), `缺少构建产物：${path.relative(ROOT, filePath)}（请先运行 npm run build）`);
  const actual = fs.statSync(filePath).size;
  assert.ok(
    actual <= maxBytes,
    `${label} 体积 ${(actual / KB).toFixed(1)} KB 超过预算 ${(maxBytes / KB).toFixed(1)} KB（${path.relative(ROOT, filePath)}）`,
  );
}

test('构建产物不超过体积预算上限', () => {
  assertUnderBudget('外壳 dist/app.html', path.join(ROOT, 'dist/app.html'), BUDGETS.appHtml);
  assertUnderBudget('设计稿首屏入口 JS', findEntryJs('apps/design-editor/dist/assets'), BUDGETS.designEntryJs);
  assertUnderBudget('设计系统首屏入口 JS', findEntryJs('apps/design-system-editor/dist/assets'), BUDGETS.designSystemEntryJs);
  assertUnderBudget('画板运行时 dc-runtime.js', path.join(ROOT, 'apps/design-editor/dist/artifact-type/dc-runtime.js'), BUDGETS.dcRuntimeJs);
  assertUnderBudget('快速编辑 Worker', path.join(ROOT, 'apps/design-editor/dist/artifact-type/fast-edit-worker.js'), BUDGETS.fastEditWorkerJs);
});
