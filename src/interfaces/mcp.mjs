import { errorRecord } from '@minedesign/contracts/service-errors';
import { OPERATIONS } from '@minedesign/contracts/service';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { registerAppTool, registerAppResource, RESOURCE_MIME_TYPE } from '@modelcontextprotocol/ext-apps/server';
import { z } from 'zod';
import { readShell, shellUpdate } from './shell.mjs';
import { annotationsAction } from './annotations-action.mjs';
import { ListToolsRequestSchema } from '@modelcontextprotocol/sdk/types.js';
import { VERSION, MCP_NAME, DISPLAY_NAME, APP_URI, BRAND_ICONS, BRAND_STATES } from '../brand.mjs';

export async function serveMcp(service) {
  const server = new McpServer({ name: MCP_NAME, version: VERSION, icons: BRAND_ICONS });
  const uri = APP_URI;
  const appTools = [];
  // 与 MCX 同样补齐公开 tools/list 的图标；SDK 高层注册不转发此字段。
  function registerBrandedTool(target, name, config, handler) {
    const run = async (...args) => {
      try {
        return await handler(...args);
      } catch (error) {
        const detail = errorRecord(error);
        return { isError: true, content: [{ type: 'text', text: detail.message }], structuredContent: { error: detail } };
      }
    };
    if (config._meta?.ui) registerAppTool(target, name, config, run);
    else target.registerTool(name, config, run);
    appTools.push({
      name,
      title: config.title,
      description: config.description,
      inputSchema: z.toJSONSchema(z.object(config.inputSchema)),
      annotations: config.annotations,
      _meta: config._meta,
      icons: BRAND_ICONS,
    });
  }
  const ui = { resourceUri: uri };
  // 外壳启动配置：已打开的作品、最近打开的作品与能否在本机浏览选择
  const shellConfig = async () => ({ documents: service.documents(), recent: await service.recent(), canPick: service.canPick });
  registerBrandedTool(server, 'minedesign_open', {
    title: DISPLAY_NAME,
    description: 'Open the design canvas and design-system editor.',
    inputSchema: {},
    annotations: { readOnlyHint: true },
    _meta: { ui, 'minedesign/iconStates': BRAND_STATES, 'openai/ui': { entrypoints: [{ type: 'global' }, { type: 'thread' }] } },
  }, async () => ({ content: [], structuredContent: await shellConfig() }));
  registerBrandedTool(server, 'minedesign_reload', {
    description: 'Reload the built backend without closing this MCP connection; preserve open documents and annotation drafts.',
    inputSchema: {},
    _meta: { ui },
  }, async () => ({ content: [{ type: 'text', text: '后端已更新，MCP 连接保持' }], structuredContent: await service.reload() }));
  registerBrandedTool(server, OPERATIONS.open.tool, {
    description: 'Open a MineDesign-format design or design-system directory within the authorized workspace.',
    inputSchema: { path: z.string(), kind: z.enum(['design', 'design-system']).default('design') },
    _meta: { ui },
  }, async ({ path, kind }) => ({
    content: [{ type: 'text', text: '作品已在 MineDesign 打开' }],
    structuredContent: { document: await service.open(path, kind) },
  }));
  for (const kind of ['design', 'design-system']) {
    const prefix = kind === 'design' ? 'design' : 'design_system';
    registerBrandedTool(server, `${prefix}_check`, {
      description: 'Check structure only; render and inspect before claiming visual acceptance.',
      inputSchema: { path: z.string() },
      annotations: { readOnlyHint: true },
    }, async ({ path }) => ({ content: [{ type: 'text', text: JSON.stringify(await service.check(path, kind)) }] }));
    const inputSchema = kind === 'design'
      ? { canvas: z.string(), path: z.string() }
      : { system: z.string(), path: z.string(), group: z.string().optional() };
    registerBrandedTool(server, `${prefix}_import_asset`, {
      description: 'Import authorized local assets; design systems also accept video/PDF and return index metadata.',
      inputSchema,
      annotations: { destructiveHint: false },
    }, async input => ({
      content: [{
        type: 'text',
        text: JSON.stringify(await service.importAsset(input.canvas || input.system, input.path, kind, input.group)),
      }],
    }));
  }
  registerBrandedTool(server, OPERATIONS.annotations.tool, {
    description: 'Read, persist, or restore user-authored design annotations.',
    inputSchema: {
      id: z.string(),
      annotations: z.array(z.record(z.string(), z.unknown())).optional(),
      restore: z.object({ id: z.string().min(1).max(100), version: z.string(), resolvedAt: z.string().optional() }).optional(),
    },
    _meta: { ui: { resourceUri: uri, visibility: ['app'] } },
  }, async ({ id, annotations, restore }) => ({
    content: [],
    structuredContent: { annotations: await annotationsAction(service, id, { annotations, restore }) },
  }));
  registerBrandedTool(server, OPERATIONS.prepareFeedback.tool, {
    description: 'Check source version before explicitly sending user feedback.',
    inputSchema: { id: z.string() },
    _meta: { ui: { resourceUri: uri, visibility: ['app'] } },
  }, async ({ id }) => ({ content: [], structuredContent: await service.prepareFeedback(id) }));
  // 模型可见：Agent 按反馈改完后报告已处理的评论，被报告的评论从设计师的列表与画布编号中消失
  registerBrandedTool(server, OPERATIONS.resolveFeedback.tool, {
    description: 'Mark MineDesign comments as resolved. Call this after you receive a minedesign-feedback message and have finished and checked the corresponding changes. Pass only the ids of comments you actually addressed; leave out comments you did not handle or are unsure about, and explain why in your reply. path and kind identify the document as in minedesign_open_document. Returns how many comments were resolved and how many unresolved comments remain.',
    inputSchema: {
      path: z.string(),
      kind: z.enum(['design', 'design-system']).default('design'),
      ids: z.array(z.string().min(1).max(100)).min(1).max(100),
    },
    annotations: { destructiveHint: false, idempotentHint: true },
  }, async ({ path, kind, ids }) => {
    const result = await service.resolveFeedback(path, kind, ids);
    return {
      content: [{ type: 'text', text: `已解决 ${result.resolved} 条评论，仍有 ${result.remaining} 条未解决` }],
      structuredContent: result,
    };
  });
  // 评论 @ 面板读取可引用对象，只向插件页开放
  registerBrandedTool(server, OPERATIONS.references.tool, {
    description: 'List components, tokens, assets, artboards and docs that a comment can reference with @.',
    inputSchema: { id: z.string() },
    annotations: { readOnlyHint: true },
    _meta: { ui: { resourceUri: uri, visibility: ['app'] } },
  }, async ({ id }) => ({ content: [], structuredContent: { references: await service.references(id) } }));
  registerBrandedTool(server, OPERATIONS.http.tool, {
    description: 'Relay one editor request to the local design service.',
    inputSchema: {
      method: z.enum(['GET', 'HEAD', 'POST']).default('GET'),
      path: z.string(),
      headers: z.record(z.string(), z.string()).optional(),
      body: z.string().optional(),
      offset: z.number().int().min(0).default(0),
      encoding: z.enum(['gzip']).optional(),
    },
    _meta: { ui: { resourceUri: uri, visibility: ['app'] } },
  }, async input => ({ content: [], structuredContent: await service.proxy(input) }));
  registerBrandedTool(server, OPERATIONS.events.tool, {
    description: 'Wait for external changes to an open design document.',
    inputSchema: {
      path: z.string(),
      after: z.number().int().min(-1).default(-1),
      waitMs: z.number().int().min(0).max(25000).default(15000),
    },
    _meta: { ui: { resourceUri: uri, visibility: ['app'] } },
  }, async input => ({ content: [], structuredContent: await service.events(input) }));
  registerBrandedTool(server, OPERATIONS.shell.tool, {
    description: 'Return the latest built shell when it differs from the given build.',
    inputSchema: { build: z.string().optional() },
    annotations: { readOnlyHint: true },
    _meta: { ui: { resourceUri: uri, visibility: ['app'] } },
  }, async ({ build }) => ({ content: [], structuredContent: await shellUpdate(shellConfig, build) }));
  // About：版本、本机更新与界面语言，只向插件页开放
  const appOnly = { ui: { resourceUri: uri, visibility: ['app'] } };
  registerBrandedTool(server, OPERATIONS.about.tool, {
    description: 'Read MineDesign version, update status and UI settings; optionally check the upstream for updates.',
    inputSchema: { check: z.boolean().optional() },
    annotations: { readOnlyHint: true },
    _meta: appOnly,
  }, async input => ({ content: [], structuredContent: await service.about(input) }));
  registerBrandedTool(server, OPERATIONS.settings.tool, {
    description: 'Update MineDesign UI settings such as the interface language.',
    inputSchema: { language: z.enum(['system', 'zh-Hans', 'en']).optional() },
    _meta: appOnly,
  }, async input => ({ content: [], structuredContent: await service.settings(input) }));
  registerBrandedTool(server, OPERATIONS.update.tool, {
    description: 'Fast-forward this MineDesign checkout to its upstream, rebuild and reload the backend.',
    inputSchema: {},
    _meta: appOnly,
  }, async () => ({ content: [], structuredContent: await service.update() }));
  registerBrandedTool(server, OPERATIONS.pick.tool, {
    description: 'Show the system file picker so the user can choose MineDesign work to open; poll with the returned id until it is chosen or cancelled.',
    inputSchema: {
      id: z.string().optional(),
      waitMs: z.number().int().min(0).max(25000).default(20000),
      message: z.string().max(200).optional(),
      prompt: z.string().max(40).optional(),
    },
    _meta: appOnly,
  }, async input => ({ content: [], structuredContent: await service.pick(input) }));
  registerAppResource(server, 'editor', uri, {}, async () => {
    const { html } = await readShell(await shellConfig());
    // 编辑器经 MCP 工具读写；沙箱只需放行插件页自己生成的 blob/data 资源
    return {
      contents: [{
        uri,
        mimeType: RESOURCE_MIME_TYPE,
        text: html,
        _meta: { ui: { csp: { resourceDomains: ['blob:', 'data:'], frameDomains: ['blob:', 'data:'] } } },
      }],
    };
  });
  server.server.setRequestHandler(ListToolsRequestSchema, async () => ({ tools: appTools }));
  server.server.oninitialized = () => server.sendToolListChanged();
  await server.connect(new StdioServerTransport());
  process.stdin.on('end', async () => {
    await service.close();
    process.exit(0);
  });
}
