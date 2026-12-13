/**
 * Vite / Rollup 插件：为运行在 srcdoc + blob: 主模块下的编辑器提供异步 Chunk 加载路由。
 * - 在 srcdoc 中：由 frame-shim.js 注入的 globalThis.__mdnImportChunk 通过 virtual.mjs 桥按需拉取并缓存 chunk。
 * - 在直连 editorUrl 模式中：globalThis.__mdnImportChunk 未定义，自动回退到浏览器原生 import()。
 */
export function srcdocAsyncChunksPlugin() {
  return {
    name: 'minedesign-srcdoc-async-chunks',
    apply: 'build',
    renderDynamicImport() {
      return {
        left: '((s)=>globalThis.__mdnImportChunk?globalThis.__mdnImportChunk(s,import.meta.url):import(s))(',
        right: ')',
      };
    },
  };
}
