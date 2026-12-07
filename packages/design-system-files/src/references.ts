/**
 * 设计系统里可被评论 @ 引用的对象（组件、设计变量、素材、规范文档），给出名称、子分类、关键语义值与 `minedesign://` URI。
 * 只读文件，不跟随符号链接；读不到或格式不对的部分跳过，不让评论面板因为某个文件出错而不可用。
 */
// i18n-ignore-file: 引用的值来自作品文件，给设计师与模型看原文
import fs from 'node:fs/promises';
import path from 'node:path';
import { formatMineDesignRef, type MineDesignRef } from '@minedesign/contracts/minedesign-ref';
import type { MentionItem } from '@minedesign/contracts/mentions';
import { COMPONENT_NAME_PATTERN, DESIGN_SYSTEM_PATHS, isRecord } from './layout.ts';

/** 每类最多列多少项、单个文件最多读多少字节：目录只是索引，不搬运内容。 */
const MAX_PER_KIND = 500;
const MAX_JSON_BYTES = 2 * 1024 * 1024;
const HEADING_BYTES = 4096;
const DETAIL_MAX = 300;

async function readSmallFile(file: string, max: number): Promise<string | null> {
  try {
    const stat = await fs.lstat(file);
    if (!stat.isFile() || stat.size > max) return null;
    return await fs.readFile(file, 'utf8');
  } catch {
    return null;
  }
}

/** 只读文件开头（找标题用）；不是普通文件时 null。 */
async function readHead(file: string): Promise<string | null> {
  try {
    if (!(await fs.lstat(file)).isFile()) return null;
    const handle = await fs.open(file, 'r');
    try {
      const { buffer, bytesRead } = await handle.read(Buffer.alloc(HEADING_BYTES), 0, HEADING_BYTES, 0);
      return buffer.subarray(0, bytesRead).toString('utf8');
    } finally {
      await handle.close();
    }
  } catch {
    return null;
  }
}

async function readJson(file: string): Promise<unknown> {
  const text = await readSmallFile(file, MAX_JSON_BYTES);
  if (text === null) return null;
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return null;
  }
}

async function entries(dir: string) {
  return (await fs.readdir(dir, { withFileTypes: true }).catch(() => [])).filter(entry => !entry.name.startsWith('.'));
}

const clip = (value: string) => (value.length > DETAIL_MAX ? `${value.slice(0, DETAIL_MAX - 1)}…` : value);

function item(ref: MineDesignRef, name: string, extra: Omit<MentionItem, 'kind' | 'name' | 'uri'> = {}): MentionItem | null {
  const uri = formatMineDesignRef(ref);
  if (!uri || !name || name.length > 200) return null;
  const { group, detail, swatch } = extra;
  return {
    kind: ref.kind as MentionItem['kind'],
    name,
    uri,
    ...(group ? { group: group.slice(0, 100) } : {}),
    ...(detail ? { detail: clip(detail) } : {}),
    ...(swatch?.length ? { swatch } : {}),
  };
}

const present = <T>(values: (T | null)[]): T[] => values.filter((value): value is T => value !== null).slice(0, MAX_PER_KIND);

/** 组件：优先用 manifest.json 的组件清单（带分组与摘要），没有时按 components/ 下的组件目录。 */
async function components(dir: string): Promise<MentionItem[]> {
  const manifest = await readJson(path.join(dir, DESIGN_SYSTEM_PATHS.manifest));
  const listed = isRecord(manifest) && Array.isArray(manifest.components) ? manifest.components.filter(isRecord) : null;
  const named = listed
    ? listed.map(c => ({ name: String(c.name ?? ''), group: typeof c.group === 'string' ? c.group : undefined, summary: typeof c.summary === 'string' ? c.summary : undefined }))
    : (await entries(path.join(dir, DESIGN_SYSTEM_PATHS.componentsDir))).filter(entry => entry.isDirectory() && entry.name !== 'lib').map(entry => ({ name: entry.name, group: undefined, summary: undefined }));
  return present(named.filter(c => COMPONENT_NAME_PATTERN.test(c.name)).map(c =>
    item({ kind: 'component', documentPath: dir, componentName: c.name }, c.name, { group: c.group, detail: c.summary })));
}

/** 一个变量值的可读形式：主题值按主题顺序用「 / 」连接（浅色 / 深色）。 */
function tokenValue(value: unknown, themes: string[]): { detail?: string; values: string[] } {
  if (typeof value === 'string' || typeof value === 'number') return { detail: String(value), values: [String(value)] };
  if (!isRecord(value)) return { values: [] };
  const keys = [...themes.filter(theme => theme in value), ...Object.keys(value).filter(key => !themes.includes(key))];
  const values = keys.map(key => value[key]).filter((v): v is string | number => typeof v === 'string' || typeof v === 'number').map(String);
  return { detail: values.join(' / ') || undefined, values };
}

/** 设计变量：tokens.json 里每个带 `tokens` 数组的分类；文字样式在 `type.groups[].styles`。 */
async function tokens(dir: string): Promise<MentionItem[]> {
  const file = await readJson(path.join(dir, DESIGN_SYSTEM_PATHS.tokens));
  if (!isRecord(file)) return [];
  const found: (MentionItem | null)[] = [];
  for (const [category, section] of Object.entries(file)) {
    if (!isRecord(section)) continue;
    const themes = Array.isArray(section.themes) ? section.themes.filter(isRecord).map(theme => String(theme.id ?? '')) : [];
    if (Array.isArray(section.tokens)) {
      for (const token of section.tokens.filter(isRecord)) {
        const name = typeof token.name === 'string' ? token.name : '';
        const { detail, values } = tokenValue(token.value, themes);
        const swatch = category === 'color' ? values.slice(0, 2).filter(v => v.length <= 100) : [];
        found.push(item({ kind: 'token', documentPath: dir, category, tokenName: name }, name, { group: category, detail, swatch }));
      }
    }
    if (category === 'type' && Array.isArray(section.groups)) {
      for (const group of section.groups.filter(isRecord)) {
        for (const style of (Array.isArray(group.styles) ? group.styles : []).filter(isRecord)) {
          const name = typeof style.name === 'string' ? style.name : '';
          const size = [style.fontSize, style.lineHeight].filter(v => typeof v === 'string' || typeof v === 'number').join(' / ');
          const detail = [size, style.fontWeight].filter(v => v !== undefined && v !== '').join(' · ');
          found.push(item({ kind: 'token', documentPath: dir, category, tokenName: name }, name, { group: category, detail }));
        }
      }
    }
  }
  return present(found);
}

/** 素材：assets/<组>/ 下的文件（各组的 README.md 是说明，不算素材）。 */
async function assets(dir: string): Promise<MentionItem[]> {
  const root = path.join(dir, DESIGN_SYSTEM_PATHS.assetsDir);
  const found: (MentionItem | null)[] = [];
  for (const group of await entries(root)) {
    if (!group.isDirectory()) continue;
    for (const file of await entries(path.join(root, group.name))) {
      if (!file.isFile() || file.name.toLowerCase() === 'readme.md') continue;
      const assetPath = `${DESIGN_SYSTEM_PATHS.assetsDir}${group.name}/${file.name}`;
      found.push(item({ kind: 'asset', documentPath: dir, assetPath }, file.name, { group: group.name, detail: assetPath }));
    }
  }
  return present(found);
}

/** 规范文档：根目录的 Markdown（README 在前）与索引 `docs` 里列出的文档；名称取第一个一级标题。 */
async function docs(dir: string, index: unknown): Promise<MentionItem[]> {
  const listed = isRecord(index) && isRecord(index.docs)
    ? [index.docs.readme, ...(Array.isArray(index.docs.sections) ? index.docs.sections : [])].filter((p): p is string => typeof p === 'string').map(p => p.replace(/^project\//, ''))
    : [];
  const root = (await entries(dir)).filter(entry => entry.isFile() && /\.md$/i.test(entry.name)).map(entry => entry.name);
  const files = [...new Set([DESIGN_SYSTEM_PATHS.readme, ...listed, ...root])];
  const found = await Promise.all(files.map(async filePath => {
    const text = await readHead(path.join(dir, ...filePath.split('/')));
    if (text === null) return null;
    const heading = /^#\s+(.+?)\s*#*\s*$/m.exec(text)?.[1];
    return item({ kind: 'file', documentPath: dir, filePath }, heading?.trim() || filePath, { detail: filePath });
  }));
  return present(found);
}

/** 一个设计系统的全部可引用对象，按组件、设计变量、素材、文档的顺序。`dir` 是作品的真实目录。 */
export async function readDesignSystemReferences(dir: string): Promise<MentionItem[]> {
  const index = await readJson(path.join(dir, 'design-system.json'));
  const parts = await Promise.all([components(dir), tokens(dir), assets(dir), docs(dir, index)]);
  return parts.flat();
}
