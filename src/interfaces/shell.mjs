import fs from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { ROOT } from '../paths.mjs';
import { DISPLAY_NAME } from '../brand.mjs';

// 外壳与两套编辑器入口共同决定构建标识；编辑器入口引用带哈希的资源，重建编辑器也会改变标识。
const SHELL_FILE = path.join(ROOT, 'dist/app.html');
const BUILD_FILES = [
  path.join(ROOT, 'apps/design-editor/dist/index.html'),
  path.join(ROOT, 'apps/design-system-editor/dist/index.html'),
];
const ALL_FILES = [SHELL_FILE, ...BUILD_FILES];
const ARTIFACT_DIRS = [
  ['design', path.join(ROOT, 'apps/design-editor/dist/artifact-type')],
  ['design-system', path.join(ROOT, 'apps/design-system-editor/dist/artifact-type')],
];

let cached = null;

async function collectArtifactHashes() {
  const hashes = {};
  async function walk(kind, baseDir, currentDir) {
    let entries;
    try { entries = await fs.readdir(currentDir, { withFileTypes: true }); } catch { return; }
    for (const entry of entries) {
      const full = path.join(currentDir, entry.name);
      if (entry.isDirectory()) {
        await walk(kind, baseDir, full);
      } else if (entry.isFile()) {
        const rel = path.relative(baseDir, full).split(path.sep).join('/');
        const buf = await fs.readFile(full);
        hashes[`${kind}:${rel}`] = createHash('sha256').update(buf).digest('hex').slice(0, 16);
      }
    }
  }
  await Promise.all(ARTIFACT_DIRS.map(([kind, dir]) => walk(kind, dir, dir)));
  return hashes;
}

async function readShellBase() {
  const stats = await Promise.all(ALL_FILES.map(file => fs.stat(file)));
  const statKey = stats.map(s => `${s.mtimeMs}:${s.size}`).join('|');
  if (cached && cached.statKey === statKey) return cached;
  const raw = await fs.readFile(SHELL_FILE, 'utf8');
  const hash = createHash('sha256').update(raw);
  for (const file of BUILD_FILES) hash.update(await fs.readFile(file));
  const build = hash.digest('hex').slice(0, 16);
  const artifactHashes = await collectArtifactHashes();
  cached = { statKey, build, raw, artifactHashes };
  return cached;
}

function renderShellHtml(raw, build, artifactHashes, config) {
  return raw.replace('/*__CONFIG__*/', () => JSON.stringify({ ...config, displayName: DISPLAY_NAME, build, artifactHashes }).replaceAll('<', '\\u003c'));
}

// 读取构建产物并按文件 stat 缓存原始 HTML 与构建标识，让已打开的外壳发现新构建。
export async function readShell(config) {
  const { build, raw, artifactHashes } = await readShellBase();
  return { build, html: renderShellHtml(raw, build, artifactHashes, config) };
}

// 先基于文件 stat 缓存比对构建标识；一致时零读盘、零哈希、零配置计算（如 recent() 扫描）。
export async function shellUpdate(configOrFactory, clientBuild) {
  const { build, raw, artifactHashes } = await readShellBase();
  if (build === clientBuild) return { build };
  const config = typeof configOrFactory === 'function' ? await configOrFactory() : configOrFactory;
  return { build, html: renderShellHtml(raw, build, artifactHashes, config) };
}
