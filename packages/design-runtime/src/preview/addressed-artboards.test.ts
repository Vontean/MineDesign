import { beforeEach, expect, it, vi } from 'vitest';

const published = vi.hoisted(() => ({
  root: undefined as string | undefined,
  paths: new Set<string>(),
  heldOk: true,
}));
vi.mock('../design-system/published-files', () => ({
  describesPublishedRoot: (root: string) => root === published.root,
  getCurrentPublishedProjectRoot: () => published.root,
  isFilePublishedAtAddress: (path: string) => published.paths.has(path),
  isFilePublishedWithMimeType: () => published.heldOk,
  publishedProjectCacheKey: () => 'key:' + published.root,
}));
vi.mock('../platform/design-document-adapter', () => ({ isLoadingArtboardHtml: (html: string) => html === 'LOADING' }));
vi.mock('../platform/file-content', () => ({ PlatformFileContentWebpAvifPattern: /\.(webp|avif)$/i }));
import {
  addressedArtboardCacheKey,
  addressedArtboardFailure,
  filterAddressedFiles,
  isDcHtmlPath,
  isRequiredProjectFile,
  resolveAddressedArtboard,
} from './addressed-artboards';

const root = 'http://host/p/v1/';
const files = { 'Main.dc.html': '<p>main</p>', 'site.css': 'p{}' };

beforeEach(() => {
  published.root = root;
  published.paths = new Set(['Main.dc.html', 'site.css']);
  published.heldOk = true;
});

it('功能关闭时按复制方式预览', () => {
  expect(resolveAddressedArtboard(files, 'Main.dc.html', false)).toEqual({ copied: 'the flag is off' });
  expect(addressedArtboardCacheKey(false)).toBe('');
  expect(addressedArtboardCacheKey(true)).toBe('key:' + root);
});

it('已发布版本未知时说明原因', () => {
  published.root = undefined;
  expect(resolveAddressedArtboard(files, 'Main.dc.html', true)).toMatchObject({ copied: expect.stringContaining('not known') });
});

it('文件齐全且按发布字节持有时，返回页面地址与随文档带上的 html', () => {
  expect(resolveAddressedArtboard(files, 'Main.dc.html', true)).toEqual({
    projectRoot: root,
    projectPath: '/p/v1/',
    pageUrl: root + 'Main.dc.html',
    files: { 'Main.dc.html': '<p>main</p>' },
  });
});

it('画板不在已发布版本、内容未到达或素材字节不同时，说明原因', () => {
  published.paths.delete('Main.dc.html');
  expect(resolveAddressedArtboard(files, 'Main.dc.html', true)).toMatchObject({ copied: expect.stringContaining('not in the published version') });
  published.paths.add('Main.dc.html');
  expect(resolveAddressedArtboard({ 'Main.dc.html': 'LOADING' }, 'Main.dc.html', true)).toEqual({
    copied: "the artboard's content has not arrived",
  });
  published.heldOk = false;
  expect(resolveAddressedArtboard(files, 'Main.dc.html', true)).toMatchObject({ copied: expect.stringContaining('site.css') });
});

it('引用 /appifact/、向上越出项目目录或自带 base 时退回复制方式', () => {
  const copied = (html: string) => (resolveAddressedArtboard({ 'Main.dc.html': html }, 'Main.dc.html', true) as { copied?: string }).copied;
  expect(copied('<img src="/appifact/a.png">')).toBe('Main.dc.html names a path under /appifact/');
  expect(copied('<img src="../x.png">')).toBe('Main.dc.html names a path that climbs above the project folder');
  expect(copied('<base href="/x/"><p></p>')).toBe('a base element of its own in Main.dc.html');
  expect(copied('<script type="module">1</script>')).toBe('an inline module script in Main.dc.html');
});

it('热更新复查：版本已变且旧版本不再描述当前文件列表时给出原因，仍可按地址时为 undefined', () => {
  expect(addressedArtboardFailure(files, 'Main.dc.html', root)).toBeUndefined();
  expect(addressedArtboardFailure(files, 'Main.dc.html', 'http://host/p/old/')).toContain('no longer describes');
});

it('判断影响预览的文件：自身、依赖、已加载组件，其余看兜底文件表', () => {
  const dependencies = new Set(['Card.dc.html']);
  const loaded = new Set(['Badge.dc.html']);
  expect(isRequiredProjectFile('Main.dc.html', 'Main.dc.html', dependencies, loaded)).toBe(true);
  expect(isRequiredProjectFile('Card.dc.html', 'Main.dc.html', dependencies, loaded)).toBe(true);
  expect(isRequiredProjectFile('Badge.dc.html', 'Main.dc.html', dependencies, loaded)).toBe(true);
  expect(isRequiredProjectFile('x.css', 'Main.dc.html', dependencies, loaded)).toBe(false);
  const fallback = vi.fn(() => ({ 'site.css': '' }));
  expect(filterAddressedFiles(['x.css', 'site.css', 'Card.dc.html'], 'Main.dc.html', dependencies, loaded, fallback)).toEqual([
    'site.css',
    'Card.dc.html',
  ]);
  expect(fallback).toHaveBeenCalledTimes(1);
});

it('只有 .dc.html 算画板文件', () => {
  expect(isDcHtmlPath('a/B.DC.HTML')).toBe(true);
  expect(isDcHtmlPath('a.html')).toBe(false);
});
