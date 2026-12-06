import assert from 'node:assert/strict';
import test from 'node:test';
import { countDynamic, countExplicitAny, countInstallExports, countTscErrors, longFiles } from '../scripts/quality-metrics.mjs';

// 代码终局规范化的质量门槛（docs/specs/codebase-endgame.md）：当前值必须等于记录值。
// 上升即失败；下降也失败，需在同一提交中把记录值下调到新值，让每次变化都留在提交里。统计口径见 scripts/quality-metrics.mjs。
const recorded = {
  dynamic: 41770,
  explicitAny: 57,
  tscErrors: 104,
  longFiles: 109,
  installExports: 397,
};

function ratchet(name, actual) {
  assert.ok(actual <= recorded[name], `${name} 当前 ${actual}，记录值 ${recorded[name]}：不得上升`);
  assert.equal(actual, recorded[name], `${name} 已降到 ${actual}，请把 tests/quality-metrics.test.mjs 的记录值从 ${recorded[name]} 下调到 ${actual}`);
}

test('Dynamic 出现次数等于记录值', () => ratchet('dynamic', countDynamic()));
test('显式 any 类型等于记录值', () => ratchet('explicitAny', countExplicitAny()));
test('全项目 tsc 错误数等于记录值', () => ratchet('tscErrors', countTscErrors()));
test('超过 800 行的源码文件数等于记录值', () => {
  const files = longFiles();
  assert.ok(files.length <= recorded.longFiles, `超过 800 行的文件 ${files.length} 个，记录值 ${recorded.longFiles}：\n${files.map(f => `${f.lines} ${f.file}`).join('\n')}`);
  ratchet('longFiles', files.length);
});
test('installXxx 导出数等于记录值', () => ratchet('installExports', countInstallExports()));
