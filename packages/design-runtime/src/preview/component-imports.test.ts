import { expect, it } from 'vitest';
import {
  getImportedArtboardNames,
  getLinkedProjectFiles,
  getProjectFileDependencies,
  isProjectSourcePath,
  renameComponentImports,
  rewriteProjectReferences,
  scanComponentImports,
} from './component-imports';

it('dc-import 取 name，x-import 取 component，并给出属性值在标签内的范围', () => {
  const html = '<dc-import name="cards/Card"></dc-import><x-import component="Hero" name="ignored"></x-import>';
  const found = scanComponentImports(html);
  expect(found.map((item) => item.value)).toEqual(['cards/Card', 'Hero']);
  const first = found[0];
  expect(first.tag.slice(first.from, first.to)).toBe('cards/Card');
});

it('没有属性值的导入标签不计入', () => {
  expect(scanComponentImports('<dc-import></dc-import><dc-import name></dc-import>')).toEqual([]);
});

it('按文件名匹配导入与提到的文件，项目相对模式按路径匹配', () => {
  const candidates = ['Card.dc.html', 'ui/Badge.dc.html', 'other.css'];
  const html = '<dc-import name="Card"></dc-import><p>ui/Badge.dc.html</p>';
  expect(getProjectFileDependencies(html, candidates)).toEqual(['Card.dc.html', 'ui/Badge.dc.html']);
  expect(getProjectFileDependencies('<dc-import name="Badge"></dc-import>', candidates, true, 'ui/')).toEqual(['ui/Badge.dc.html']);
  expect(getProjectFileDependencies('<p>x</p>', candidates)).toEqual([]);
});

it('列出导入的画板名，普通组件导入也按名字计入，重复的合并', () => {
  const html = '<dc-import name="Home"></dc-import><dc-import name="a/Home.dc.html"></dc-import><x-import component="Button"></x-import>';
  expect(getImportedArtboardNames(html)).toEqual(['Home']);
});

it('注释里的导入不计入', () => {
  expect(getImportedArtboardNames('<!-- <dc-import name="Gone"></dc-import> --><dc-import name="Live"></dc-import>')).toEqual(['Live']);
});

it('画板改名时只改名字，保留目录、后缀与其他属性', () => {
  const html = '<dc-import name="pages/Home.dc.html" id="x"></dc-import><dc-import name="Other"></dc-import>';
  expect(renameComponentImports(html, new Map([['Home', 'Landing']]))).toBe(
    '<dc-import name="pages/Landing.dc.html" id="x"></dc-import><dc-import name="Other"></dc-import>',
  );
  expect(renameComponentImports(html, new Map())).toBe(html);
});

it('引用改写：最长名字优先，路径片段内的同名文本不动', () => {
  const replacements = new Map([['a.png', 'b.png'], ['a.png.bak', 'c.bak']]);
  expect(rewriteProjectReferences('src="a.png" and href="img/a.png" and xa.png', replacements)).toBe(
    'src="b.png" and href="img/b.png" and xa.png',
  );
  expect(rewriteProjectReferences('a.png.bak', replacements)).toBe('c.bak');
});

it('引用改写：增长预算用完后保持原样', () => {
  const budget = { left: 3 };
  const replacements = new Map([['a', 'abcdef']]);
  expect(rewriteProjectReferences('(a) (a)', replacements, new Set(), budget)).toBe('(a) (a)');
  expect(budget.left).toBe(3);
});

it('已知文件之外的 css/js 外链按文件名列出，外部地址和锚点忽略', () => {
  const html =
    '<link href="x/known.css"><link href="style.css?v=1"><script src="https://cdn/x.js"></script><script src="app.mjs"></script><link href="#top">';
  expect(getLinkedProjectFiles(html, ['known.css'])).toEqual(['style.css', 'app.mjs']);
});

it('可编辑源文件按后缀判断', () => {
  expect(isProjectSourcePath('a.dc.html')).toBe(true);
  expect(isProjectSourcePath('lib/x.MJS')).toBe(true);
  expect(isProjectSourcePath('pic.png')).toBe(false);
});
