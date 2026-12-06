#!/usr/bin/env node
// 代码终局规范化的质量数字（docs/specs/codebase-endgame.md）。
// tests/quality-metrics.test.mjs 用它做只降不升的门槛；直接运行打印当前值，用于 ticket 汇报。
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const skipDirs = new Set(['node_modules', 'dist', 'generated']);

function walk(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const name of fs.readdirSync(dir).sort()) {
    if (name.startsWith('.') || skipDirs.has(name)) continue;
    const full = path.join(dir, name);
    if (fs.statSync(full).isDirectory()) walk(full, out);
    else out.push(full);
  }
  return out;
}

const rel = file => path.relative(root, file).split(path.sep).join('/');
const codeFile = /\.(ts|tsx|mjs|js)$/;
const runtimePackages = ['packages/design-runtime/src', 'packages/design-system-runtime/src', 'packages/cds/src'];

// 自行维护的源码：apps、packages、src。scripts、bin 是工具与入口，不计入类型数字。
function sourceFiles() {
  return ['apps', 'packages', 'src'].flatMap(dir => walk(path.join(root, dir))).filter(file => codeFile.test(file));
}

export function countDynamic() {
  let total = 0;
  for (const file of sourceFiles()) total += (fs.readFileSync(file, 'utf8').match(/\bDynamic\b/g) ?? []).length;
  return total;
}

// 显式 any 类型（TSAnyKeyword）。新代码不得引入 any 绕过 Dynamic 的计数。
export function countExplicitAny() {
  const { parser, traverse: traversePkg } = createRequire(import.meta.url)('@babel/standalone').packages;
  const traverse = traversePkg.default ?? traversePkg;
  let total = 0;
  for (const file of sourceFiles()) {
    if (!/\.tsx?$/.test(file) || file.endsWith('.d.ts')) continue;
    const ast = parser.parse(fs.readFileSync(file, 'utf8'), { sourceType: 'module', plugins: ['typescript', ...(file.endsWith('.tsx') ? ['jsx'] : [])] });
    traverse(ast, { TSAnyKeyword() { total += 1; }, noScope: true });
  }
  return total;
}

export function countTscErrors() {
  const tsc = path.join(root, 'node_modules', '.bin', 'tsc');
  let output = '';
  try {
    output = execFileSync(tsc, ['-p', 'tsconfig.json', '--noEmit'], { cwd: root, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 });
  } catch (error) {
    if (typeof error.stdout !== 'string') throw error;
    output = error.stdout;
  }
  return (output.match(/error TS\d+/g) ?? []).length;
}

// 超过 800 行的非生成源码文件。界面文案表（contracts/src/ui-text）是数据，不计入。
export function longFiles(limit = 800) {
  return ['apps', 'packages', 'src', 'scripts', 'bin'].flatMap(dir => walk(path.join(root, dir)))
    .filter(file => codeFile.test(file) && !/\.test\.|\.d\.ts$/.test(file) && !rel(file).startsWith('packages/contracts/src/ui-text/'))
    .map(file => ({ file: rel(file), lines: fs.readFileSync(file, 'utf8').split('\n').length - 1 }))
    .filter(entry => entry.lines > limit);
}

// 注册表迁移留下的 installXxx() 初始化导出，只统计两个编辑器 runtime。
export function countInstallExports() {
  let total = 0;
  for (const dir of runtimePackages) {
    for (const file of walk(path.join(root, dir))) {
      if (!/\.tsx?$/.test(file)) continue;
      total += (fs.readFileSync(file, 'utf8').match(/^export (?:async )?function install[A-Z]\w*/gm) ?? []).length;
    }
  }
  return total;
}

export function measure() {
  return {
    dynamic: countDynamic(),
    explicitAny: countExplicitAny(),
    tscErrors: countTscErrors(),
    longFiles: longFiles().length,
    installExports: countInstallExports(),
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  console.log(JSON.stringify(measure(), null, 2));
}
