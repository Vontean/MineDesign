// @vitest-environment happy-dom
import { expect, it, vi } from 'vitest';
vi.mock('../dependencies', () => ({
  injected_$7t: 'BLOB_BRIDGE',
  injected_K7t: 'GUARD("__ARROW_OWNER__")',
  injected_q7t: 'ASSET_LOADER',
  injected_X7t: 'EVALUATION',
  injected_Y7t: 'RESIZE',
  injected_Z7t: 'VIEWPORT',
  injected_wZt: 'CHANNEL',
}));
import {
  buildPreviewDocument,
  componentRuntimeDependencies,
  evaluationOnlyDocumentHtml,
  prepareExportDcDocument,
  replaceRuntimeScriptTags,
} from './build-document';

const assets = { reactUmd: 'REACT_SRC', reactDomUmd: 'REACTDOM_SRC', supportJs: 'SUPPORT_SRC' };
const files = {
  'Main.dc.html': '<!doctype html><html><head></head><body><dc-import name="Card"></dc-import></body></html>',
  'Card.dc.html': '<p>card</p>',
  'unrelated.dc.html': '<p>other</p>',
};

it('入口不在文件表里时报错', () => {
  expect(() => buildPreviewDocument(files, 'Missing.dc.html', assets)).toThrow('no such file in the document: Missing.dc.html');
});

it('预览文档带上入口的依赖文件，不带无关文件，运行时内联进文档', () => {
  const { doc, parts } = buildPreviewDocument(files, 'Main.dc.html', assets);
  expect(doc.startsWith('<!doctype html>')).toBe(true);
  expect(doc).toContain('window.__dcRootPath = "Main.dc.html"');
  expect(doc).toContain('"Card.dc.html"');
  expect(doc).not.toContain('unrelated.dc.html');
  expect(doc).toContain('REACT_SRC');
  expect(doc).toContain('SUPPORT_SRC');
  expect(parts).toEqual({});
});

it('无边框预览带透明背景样式，有边框的没有', () => {
  expect(buildPreviewDocument(files, 'Main.dc.html', assets, undefined, { frameless: true }).doc).toContain('data-dc-frameless');
  expect(buildPreviewDocument(files, 'Main.dc.html', assets).doc).not.toContain('data-dc-frameless');
});

it('超过分片阈值的文件放进 parts，不内联', () => {
  const big = { ...files, 'Card.dc.html': '<p>' + 'x'.repeat(200) + '</p>' };
  const { doc, parts } = buildPreviewDocument(big, 'Main.dc.html', assets, undefined, { partMin: 100 });
  expect(Object.keys(parts)).toEqual(['file:Card.dc.html']);
  expect(doc).not.toContain('xxxxxxxxxx');
});

it('按已发布地址预览时写入 base 与项目根', () => {
  const { doc } = buildPreviewDocument(files, 'Main.dc.html', assets, undefined, {
    atAddress: { projectRoot: '/p/v1/', base: 'http://h/p/v1/Main.dc.html' },
  });
  expect(doc).toContain('<base href="http://h/p/v1/Main.dc.html">');
  expect(doc).toContain('window.__dcProjectRoot = "/p/v1/"');
});

it('有运行时地址时用 script 引用而不内联', () => {
  const { doc } = buildPreviewDocument(files, 'Main.dc.html', { ...assets, urls: { file: '/rt.js' } });
  expect(doc).toContain('<script src="/rt.js"></script>');
  expect(doc).not.toContain('REACT_SRC');
});

it('收集本次内联的样式表', () => {
  const sheets = new Set<string>(['stale.css']);
  const withCss = {
    'Main.dc.html': '<html><head><link rel="stylesheet" href="a.css"></head><body></body></html>',
    'a.css': 'p{}',
  };
  buildPreviewDocument(withCss, 'Main.dc.html', assets, sheets);
  expect([...sheets]).toEqual(['a.css']);
});

it('导出文档把运行时脚本标签换成 vendor 引用；没有 head 时整体包进新文档', () => {
  const exported = prepareExportDcDocument('<html><head><script src="./support.js"></script></head></html>');
  expect(exported).toContain('./vendor/react.js');
  expect(exported.match(/support\.js/g)).toHaveLength(1);
  expect(replaceRuntimeScriptTags('<p>x</p>', '<b></b>')).toBe('<!doctype html><html><head><b></b></head><body><p>x</p></body></html>');
});

it('组件热更新只返回预览还没加载的新依赖', () => {
  const projectFiles = { 'Main.dc.html': '<p></p>', 'Card.dc.html': '<p>card</p>', 'Badge.dc.html': '<p>badge</p>' };
  const update = { kind: 'html', path: 'Main.dc.html', content: '<dc-import name="Badge"></dc-import>' };
  const deps = componentRuntimeDependencies(projectFiles, 'Main.dc.html', new Set(['Card.dc.html']), update, new Set());
  expect(Object.keys(deps)).toContain('Badge.dc.html');
  expect(Object.keys(deps)).not.toContain('Card.dc.html');
  expect(componentRuntimeDependencies(projectFiles, 'Main.dc.html', new Set(Object.keys(projectFiles)), update, new Set())).toEqual({});
});

it('占位文档只带脚本执行通道', () => {
  expect(evaluationOnlyDocumentHtml).toContain('CHANNEL');
});
