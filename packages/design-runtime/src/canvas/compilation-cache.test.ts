// @vitest-environment happy-dom
import { afterEach, expect, it, vi } from 'vitest';

vi.mock('../design-system/published-files', () => ({
  getDesignSystemFiles: () => ({ 'ds.css': 'x' }),
  getDesignSystemFileUrl: (path: string) => (path === 'ds.css' ? 'http://localhost:3000/ds.css' : undefined),
}));
vi.mock('../preview/css-rewriting', () => ({ isStandaloneStylesheet: (path: string) => path.endsWith('.css') }));
vi.mock('../preview/build-document', () => ({ defaultPartMinLength: 65536 }));
vi.mock('../preview/addressed-artboards', () => ({ isDcHtmlPath: (path: string) => path.endsWith('.dc.html') }));
import {
  cacheArtboardCompilation,
  createProjectAssetReadinessProbe,
  effectiveDesignPartMinScale,
  equivalentDesignImportTags,
  getCachedArtboardCompilation,
  navigationProbeAttemptCount,
  projectFileNamesKey,
  recordDesignEditActivity,
  selectPageFiles,
  type ArtboardCompilation,
} from './compilation-cache';

const compilation = (files: Record<string, string>, opts = 'o1'): ArtboardCompilation => ({
  names: projectFileNamesKey(files),
  opts,
  closure: { ...files },
  doc: '',
  parts: {},
  sheetUrls: {},
  byAddress: {},
  rootSheets: new Set(),
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it('dc-import 与 x-import 视为同一种导入标签', () => {
  expect(equivalentDesignImportTags('dc-import', 'x-import')).toBe(true);
  expect(equivalentDesignImportTags('x-import', 'dc-import')).toBe(true);
  expect(equivalentDesignImportTags('div', 'dc-import')).toBe(false);
  expect(equivalentDesignImportTags('div', 'div')).toBe(true);
});

it('文件名集合的键与顺序无关，同一份文件表复用结果', () => {
  expect(projectFileNamesKey({ b: '', a: '' })).toBe('a\nb');
  const files = { b: '', a: '' };
  expect(projectFileNamesKey(files)).toBe(projectFileNamesKey(files));
});

it('页面文件只含 .dc.html，同一份文件表复用同一个结果', () => {
  const files = { 'A.dc.html': '', 'site.css': '' };
  expect(Object.keys(selectPageFiles(files))).toEqual(['A.dc.html']);
  expect(selectPageFiles(files)).toBe(selectPageFiles(files));
});

it('编译缓存：依赖内容、文件名集合或选项任何一项变了都不命中', () => {
  const files = { 'A.dc.html': 'a', 'b.css': 'b' };
  const entry = compilation(files);
  cacheArtboardCompilation('A.dc.html', entry);
  expect(getCachedArtboardCompilation('A.dc.html', files, 'o1')).toBe(entry);
  expect(getCachedArtboardCompilation('A.dc.html', files, 'o2')).toBeNull();
  expect(getCachedArtboardCompilation('A.dc.html', { ...files, 'b.css': 'changed' }, 'o1')).toBeNull();
  expect(getCachedArtboardCompilation('A.dc.html', { ...files, 'c.css': '' }, 'o1')).toBeNull();
  expect(getCachedArtboardCompilation('Other.dc.html', files, 'o1')).toBeNull();
});

it('编译缓存超过 64 条时淘汰最久未使用的', () => {
  const files = { 'x.dc.html': '' };
  for (let index = 0; index < 64; index++) cacheArtboardCompilation(`f${index}`, compilation(files));
  getCachedArtboardCompilation('f0', files, 'o1');
  cacheArtboardCompilation('f64', compilation(files));
  expect(getCachedArtboardCompilation('f0', files, 'o1')).not.toBeNull();
  expect(getCachedArtboardCompilation('f1', files, 'o1')).toBeNull();
});

it('预览分片阈值默认取编译默认值，调试覆盖值须是非负数', () => {
  const holder = globalThis as { __designPartMin?: unknown };
  expect(effectiveDesignPartMinScale()).toBe(65536);
  holder.__designPartMin = 0;
  expect(effectiveDesignPartMinScale()).toBe(0);
  holder.__designPartMin = -1;
  expect(effectiveDesignPartMinScale()).toBe(65536);
  holder.__designPartMin = '5';
  expect(effectiveDesignPartMinScale()).toBe(65536);
  delete holder.__designPartMin;
});

it('刚编辑过的 3 秒内，导航探测多试几次', () => {
  let now = 10_000;
  vi.spyOn(performance, 'now').mockImplementation(() => now);
  expect(navigationProbeAttemptCount()).toBe(3);
  recordDesignEditActivity();
  now += 2999;
  expect(navigationProbeAttemptCount()).toBe(6);
  now += 1;
  expect(navigationProbeAttemptCount()).toBe(3);
});

it('同源的设计系统独立样式表有地址，其余没有', () => {
  vi.stubGlobal('origin', 'http://localhost:3000');
  vi.stubGlobal('location', { origin: 'http://localhost:3000' });
  const files = { 'ds.css': 'x', 'mine.css': 'y' };
  const probe = createProjectAssetReadinessProbe(files)!;
  expect(probe('ds.css')).toBe('http://localhost:3000/ds.css');
  expect(probe('mine.css')).toBeUndefined();
  vi.stubGlobal('origin', 'null');
  expect(createProjectAssetReadinessProbe(files)).toBeUndefined();
});
