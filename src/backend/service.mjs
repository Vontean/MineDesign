import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { randomBytes } from 'node:crypto';
import { DocumentServer } from '@minedesign/document-store';
import { CANVAS_LAYOUT } from '@minedesign/design-files';
import { DESIGN_SYSTEM_LAYOUT } from '@minedesign/design-system-files';
import { ROOT, CHECKOUT, DATA, DEFAULT_WORKSPACE } from '../paths.mjs';
import { createDocumentService } from './documents.mjs';
import { createEditorRelay } from './editor-relay.mjs';
import { createSettings } from './settings.mjs';
import { createUpdates } from './updates.mjs';
import { createRecent } from './recent.mjs';
import { createPicker } from './picker.mjs';
import { createHttpHandler } from '../interfaces/http.mjs';
export { ROOT } from '../paths.mjs';
export { inside } from './workspace.mjs';

// 唯一组合根：连接领域操作、文件适配器和两种外部接口。
export async function startService({ workspace = DEFAULT_WORKSPACE, port = 0, recentFile = path.join(DATA, 'recent.json'), choose } = {}) {
  workspace = await fs.realpath(workspace);
  const token = randomBytes(24).toString('hex');
  const editors = new DocumentServer({
    editorDist: () => null,
    design: {
      editorDist: () => path.join(ROOT, 'apps/design-editor/dist'),
      layout: CANVAS_LAYOUT,
    },
    designSystem: {
      editorDist: () => path.join(ROOT, 'apps/design-system-editor/dist'),
      layout: DESIGN_SYSTEM_LAYOUT,
      userName: () => 'You',
    },
    onError: (message, error) => console.error(message, error),
  });
  let origin;
  const getOrigin = () => origin;
  const documents = createDocumentService({ workspace, editors, origin: getOrigin, annotationRoot: path.join(DATA, 'annotations') });
  const relay = createEditorRelay(getOrigin, {
    dispatch: req => editors.dispatch(req, { canEdit: true, blobScope: 'isolated' }),
  });
  const settings = createSettings(path.join(DATA, 'settings.json'));
  // 更新完成后按 MCP 模式的 SIGHUP 入口重新加载后端；HTTP 模式没有该入口，需重启服务
  const updates = createUpdates({
    root: ROOT,
    source: CHECKOUT ? 'git' : 'npm',
    statusFile: path.join(DATA, 'update.json'),
    reload: async () => {
      if (process.listenerCount('SIGHUP')) process.emit('SIGHUP');
    },
  });
  // 用户可见的打开（外壳、Agent 经工具打开）记入最近列表；导入素材、解决评论等内部打开不记
  const recentStore = createRecent(recentFile);
  const open = async (given, kind) => {
    const doc = await documents.open(given, kind);
    await recentStore.record(doc).catch(() => {});
    return doc;
  };
  // 最近列表：按工作区过滤并重新解析标题与项目，已删除或已移出工作区的作品不显示
  const recent = async () => (await Promise.all((await recentStore.read()).map(async r => {
    const doc = await documents.describe(r.path, r.kind);
    return doc && { ...doc, openedAt: r.openedAt };
  }))).filter(Boolean);
  const picker = createPicker({ workspace, open, ...(choose !== undefined ? { choose } : {}) });
  const service = {
    ...documents,
    open,
    reopen: documents.open,
    recent,
    pick: picker.pick,
    canPick: picker.canPick,
    proxy: relay.proxy,
    events: relay.events,
    about: async (input = {}) => ({ ...await updates.about(input), settings: await settings.read() }),
    settings: patch => settings.update(patch),
    update: async () => ({ ...await updates.update(), settings: await settings.read() }),
  };
  const server = http.createServer(createHttpHandler({ service, editors, token, getOrigin }));
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, '127.0.0.1', resolve);
  });
  origin = `http://127.0.0.1:${server.address().port}`;
  return {
    ...service,
    workspace,
    origin,
    api: `${origin}/api/${token}/`,
    url: `${origin.replace('127.0.0.1', 'localhost')}/app/${token}/`,
    async close() {
      relay.close();
      editors.close();
      server.closeAllConnections();
      await new Promise(resolve => server.close(resolve));
    },
  };
}
