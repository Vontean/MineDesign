// @vitest-environment happy-dom
import { afterEach, expect, it, vi } from 'vitest';
vi.mock('../dependencies', () => ({
  injected_$7t: 'BLOB_BRIDGE',
  injected_K7t: 'GUARD("__ARROW_OWNER__")',
  injected_q7t: 'ASSET_LOADER',
  injected_X7t: 'EVALUATION',
  injected_Y7t: 'RESIZE',
  injected_Z7t: 'VIEWPORT',
}));
import {
  combinePreviewRuntime,
  fontVariantLoaderScript,
  getBabelFileUrl,
  getRuntimeFileUrl,
  inlineScriptHtml,
  markRuntimeUrlBlocked,
  preparePreviewRuntime,
  previewGuardRuntimeScript,
  selectRuntimeUrl,
  type RuntimeAssets,
} from './runtime-loading';

const assets: RuntimeAssets = { reactUmd: 'REACT', reactDomUmd: 'REACTDOM', supportJs: 'SUPPORT' };

afterEach(() => {
  document.head.innerHTML = '';
});

it('内联脚本转义会提前结束标签和开始注释的片段', () => {
  expect(inlineScriptHtml('a</script>b<!--c')).toBe('<script>a<\\/script>b<!-\\x2Dc</script>');
});

it('守卫脚本里的占位符换成交互元素选择器', () => {
  expect(previewGuardRuntimeScript).not.toContain('__ARROW_OWNER__');
  expect(previewGuardRuntimeScript).toContain('input,textarea');
});

it('运行时三段脚本按顺序拼接，之间用分号隔开', () => {
  expect(combinePreviewRuntime(assets).join('')).toBe('REACT\n;\nREACTDOM\n;\nSUPPORT');
});

it('运行时地址：文件优先，其次 Blob，两者都没有时为 undefined', () => {
  expect(selectRuntimeUrl({ ...assets, urls: { file: '/rt.js', blob: 'blob:1' } })).toBe('/rt.js');
  expect(selectRuntimeUrl({ ...assets, urls: { blob: 'blob:1' } })).toBe('blob:1');
  expect(selectRuntimeUrl(assets)).toBeUndefined();
});

it('已有地址的运行时原样返回；没有文件地址也不用 Blob 时同样原样返回', () => {
  const prepared = { ...assets, urls: { file: '/rt.js' } };
  expect(preparePreviewRuntime(prepared, true, '/x.js')).toBe(prepared);
  expect(preparePreviewRuntime(assets, false, undefined)).toBe(assets);
});

it('只有文件地址时补上 urls.file', () => {
  expect(preparePreviewRuntime(assets, false, '/rt.js')).toEqual({ ...assets, urls: { file: '/rt.js', blob: undefined } });
});

it('宿主页的 meta 声明运行时与 Babel 文件的路径', () => {
  expect(getRuntimeFileUrl()).toBeUndefined();
  document.head.innerHTML = '<meta name="dc-runtime-file" content="/assets/dc-runtime.js"><meta name="dc-babel-file" content="/assets/babel.js">';
  expect(getRuntimeFileUrl()).toBe('/assets/dc-runtime.js');
  expect(getBabelFileUrl()).toBe('/assets/babel.js');
});

it('字体补载脚本是自执行片段，且每次得到同一份', () => {
  const script = fontVariantLoaderScript();
  expect(script).toContain('data-font-variant');
  expect(fontVariantLoaderScript()).toBe(script);
});

// 放最后：标记之后进程内的选择结果不可逆
it('预览拒绝文件地址后改用 Blob；拒绝 Blob 后一律内联', () => {
  const urls = { file: '/rt.js', blob: 'blob:1' };
  markRuntimeUrlBlocked('/rt.js');
  expect(selectRuntimeUrl({ ...assets, urls })).toBe('blob:1');
  markRuntimeUrlBlocked('blob:1');
  expect(selectRuntimeUrl({ ...assets, urls })).toBeUndefined();
});
