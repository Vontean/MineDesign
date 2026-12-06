import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

// 批量改写源码时曾丢掉必要括号（#37）：`(a || b) && <X/>` 变成 `a || (b && <X/>)`，
// `"…" + (c ? x : y)` 变成 `("…" + c) ? x : y`。这两种写法在本项目里没有正当用途，出现即视为丢括号。
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const { parser } = createRequire(import.meta.url)('@babel/standalone').packages;
const sourceRoots = ['packages/cds/src', 'packages/design-runtime/src', 'packages/design-system-runtime/src'];

function sourceFiles(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return sourceFiles(full);
    return /\.(ts|tsx)$/.test(entry.name) && !entry.name.endsWith('.d.ts') ? [full] : [];
  });
}

// 拼接链里含字符串才算文案拼接；`a + b === 1` 这类数字求和后比较是正常写法
function isStringConcat(node) {
  if (node.type === 'StringLiteral' || node.type === 'TemplateLiteral') return true;
  if (node.type === 'CallExpression' && node.callee.type === 'Identifier' && node.callee.name === 'String') return true;
  return node.type === 'BinaryExpression' && node.operator === '+' && (isStringConcat(node.left) || isStringConcat(node.right));
}

function isJsx(node) {
  return node.type === 'JSXElement' || node.type === 'JSXFragment';
}

function findings(file) {
  const text = fs.readFileSync(file, 'utf8');
  const ast = parser.parse(text, {
    sourceType: 'module',
    plugins: ['typescript', 'jsx'],
    createParenthesizedExpressions: true,
  });
  const found = [];
  const report = (node, rule) => found.push(`${path.relative(root, file)}:${node.loc.start.line} ${rule}`);
  (function walk(node) {
    if (!node || typeof node.type !== 'string') return;
    if (
      node.type === 'LogicalExpression' &&
      (node.operator === '||' || node.operator === '??') &&
      node.right.type === 'LogicalExpression' &&
      node.right.operator === '&&' &&
      isJsx(node.right.right.type === 'ParenthesizedExpression' ? node.right.right.expression : node.right.right)
    ) report(node, 'a || b && <JSX>');
    if (node.type === 'ConditionalExpression') {
      const test = node.test;
      const left = test.type === 'BinaryExpression' && /^[!=]==?$/.test(test.operator) ? test.left : test;
      if (left.type === 'BinaryExpression' && left.operator === '+' && isStringConcat(left)) report(node, '"…" + y ? a : b');
    }
    for (const key of Object.keys(node)) {
      if (key === 'loc' || key === 'extra' || key.endsWith('Comments')) continue;
      const value = node[key];
      if (Array.isArray(value)) value.forEach(walk);
      else if (value && typeof value.type === 'string') walk(value);
    }
  })(ast.program);
  return found;
}

test('runtime 源码没有丢失必要括号的条件渲染与字符串拼接', () => {
  const all = sourceRoots.flatMap((dir) => sourceFiles(path.join(root, dir))).flatMap(findings);
  assert.deepEqual(all, []);
});
