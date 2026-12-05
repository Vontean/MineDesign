import { expect, it } from 'vitest';
import { addressRefusedMessageKey, rewriteHtmlDependencies, rewritePreviewAssets } from './dependency-injection';

const files = {
  'site.css': 'body{color:red}',
  'ui/theme.css': '@import "base.css";\n.x{color:blue}',
  'ui/base.css': '.base{margin:0}',
  'app.js': 'console.log(1)',
  'support.js': 'runtime',
};

it('没有 link、script、style 的文档原样返回', () => {
  expect(rewriteHtmlDependencies('<p>hi</p>', files, '')).toBe('<p>hi</p>');
});

it('项目内的样式表内联成 style，其中的 @import 一并展开', () => {
  const out = rewriteHtmlDependencies('<link rel="stylesheet" href="theme.css">', files, 'ui/');
  expect(out).toContain('<style>');
  expect(out).toContain('.base{margin:0}');
  expect(out).toContain('.x{color:blue}');
  expect(out).not.toContain('<link');
});

it('找不到的样式表与外部样式表保持原样', () => {
  const html = '<link rel="stylesheet" href="missing.css"><link rel="stylesheet" href="https://cdn/x.css">';
  expect(rewriteHtmlDependencies(html, files, '')).toBe(html);
});

it('已被别处内联过的样式表只留带路径标记的空 style', () => {
  const out = rewriteHtmlDependencies('<link rel="stylesheet" href="site.css">', files, '', { covered: new Set(['site.css']) });
  expect(out).toBe('<style data-dc-sheet="site.css"></style>');
});

it('内联时把用到的样式表记进 inlined', () => {
  const inlined = new Set<string>();
  rewriteHtmlDependencies('<link rel="stylesheet" href="theme.css">', files, 'ui/', { inlined });
  expect([...inlined].sort()).toEqual(['ui/base.css', 'ui/theme.css']);
});

it('样式表有已发布地址时，改写成指向该地址的 link，并出错时通知编辑器', () => {
  const byAddress: Record<string, string> = {};
  const out = rewriteHtmlDependencies('<head><link rel="stylesheet" href="site.css"></head>', files, '', {
    installedUrlFor: (path) => (path === 'site.css' ? '/p/site.css' : undefined),
    byAddress,
  });
  expect(out).toContain('href="/p/site.css"');
  expect(out).toContain(addressRefusedMessageKey);
  expect(byAddress).toEqual({ 'site.css': '/p/site.css' });
});

it('项目内脚本换成运行时执行，module 脚本换成导入，support.js 不动', () => {
  expect(rewriteHtmlDependencies('<script src="app.js"></script>', files, '')).toBe('<script>__dcRun("app.js")</script>');
  expect(rewriteHtmlDependencies('<script type="module" src="app.js"></script>', files, '')).toBe(
    '<script type="module">import "/appifact/app.js";</script>',
  );
  const support = '<script src="support.js"></script>';
  expect(rewriteHtmlDependencies(support, files, '')).toBe(support);
});

it('style 里的 @import 展开成被导入文件的内容', () => {
  const out = rewriteHtmlDependencies('<style>@import "site.css";.y{}</style>', files, '');
  expect(out).toContain('body{color:red}');
  expect(out).not.toContain('@import');
});

it('rewritePreviewAssets 按画板所在目录解析引用', () => {
  const out = rewritePreviewAssets('<link rel="stylesheet" href="base.css">', files, 'ui/page.dc.html');
  expect(out).toContain('.base{margin:0}');
});
