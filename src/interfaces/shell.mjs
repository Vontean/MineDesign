import fs from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { ROOT } from '../paths.mjs';
import { DISPLAY_NAME } from '../brand.mjs';

// 外壳、两套编辑器入口与 artifact-type 运行时文件共同决定构建标识与内容哈希。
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

async function listArtifactFiles() {
  const found = [];
  async function walk(kind, baseDir, currentDir) {
    let entries;
    try { entries = await fs.readdir(currentDir, { withFileTypes: true }); } catch { return; }
    entries.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
    for (const entry of entries) {
      const full = path.join(currentDir, entry.name);
      if (entry.isDirectory()) {
        await walk(kind, baseDir, full);
      } else if (entry.isFile()) {
        const rel = path.relative(baseDir, full).split(path.sep).join('/');
        found.push({ key: `${kind}:${rel}`, file: full });
      }
    }
  }
  await Promise.all(ARTIFACT_DIRS.map(([kind, dir]) => walk(kind, dir, dir)));
  found.sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
  return found;
}

async function readShellBase() {
  const artifactFiles = await listArtifactFiles();
  const statTargets = [...ALL_FILES, ...artifactFiles.map(a => a.file)];
  const stats = await Promise.all(statTargets.map(file => fs.stat(file)));
  const statKey = stats.map((s, i) => `${statTargets[i]}:${s.mtimeMs}:${s.size}`).join('|');
  if (cached && cached.statKey === statKey) return cached;
  const raw = await fs.readFile(SHELL_FILE, 'utf8');
  const hash = createHash('sha256').update(raw);
  for (const file of BUILD_FILES) hash.update(await fs.readFile(file));
  const artifactHashes = {};
  for (const item of artifactFiles) {
    const buf = await fs.readFile(item.file);
    const digest = createHash('sha256').update(buf).digest('hex').slice(0, 16);
    artifactHashes[item.key] = digest;
    hash.update(item.key).update(digest);
  }
  const build = hash.digest('hex').slice(0, 16);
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
