/**
 * 编辑器页面（iframe 里的宿主 shim）与 MineDesign 界面（父窗口）之间的 postMessage 协议（docs/design/slides §5、§8.2）。
 * 幻灯片与设计稿编辑器用同一套消息（docs/design/canvas §5），父窗口按消息来自哪个 iframe 区分。
 * 两边都只认这里列出的消息类型；消息里只有标注要的位置与文字，不带 deck 或设计稿文件的内容。
 * 例外是设计稿编辑器导出的文件（`editor:save-file`）：运行时的 `downloads` 能力把导出结果交给父窗口保存（docs/design/canvas §4、§8.3）。
 *
 * - iframe → 父窗口用 `targetOrigin: "*"`（桌面端父页面是 file://，origin 为 null），父窗口按
 *   `event.source === iframe.contentWindow` 认消息；父窗口 → iframe 指定编辑器地址的 origin，shim 按
 *   `event.source === window.parent` 认消息。
 * - 评论 @ 引用的目录与引用由 mentions.ts 核对。
 * - 本文件不依赖 DOM 与 Node，界面与编辑器两边都能导入（`@minedesign/slides/editor-messages`）。
 */

import { readMentionCatalog, readMentionRefs, type MentionCatalog, type MentionRef } from './mentions.ts';

/** 批注框旁边要的位置：iframe 视口里的坐标（CSS 像素）。 */
export interface EditorPoint {
  x: number;
  y: number;
}

/**
 * 运行时为一处标注给出的描述。`label` 给人看，`detail` 给模型看，`area` 表示框选的区域。
 * `section` 是设计系统编辑器里目标所在的章节 id（docs/design/canvas §10.6）：章节按需挂载，跳回去时要先到那一章；幻灯片与设计稿不给。
 */
export interface AnchorDescription {
  label: string;
  detail?: string;
  area?: boolean;
  section?: string;
}

/** 编辑器里画编号标记用的一条标注：`n` 是在整份草稿里的序号（与 composer 列表一致）；`section` 同 `AnchorDescription`。 */
export interface EditorThread {
  id: string;
  anchor: string;
  n: number;
  section?: string;
}

export type FeedbackItemStatus = 'draft' | 'sent';

/** 编辑器右侧面板里显示的一条评论（MineDesign 的反馈批注）：`n` 是序号，`label` 是定位目标，`text` 是意见，`status` 是草稿或已发送。 */
export interface FeedbackItem {
  id: string;
  n: number;
  label: string;
  text: string;
  status: FeedbackItemStatus;
  /** 正文里 @名称 对应的引用；没有时省略。 */
  refs?: MentionRef[];
}
export type ResolvedFeedbackItem = Pick<FeedbackItem, 'id' | 'label' | 'text' | 'refs'> & { anchor?: string; resolvedAt?: string };

/** 编辑器右侧面板对反馈的操作：定位、删除、标为已解决一条，改一条的文字，或连同补充说明复制、发送整轮反馈。 */
export type FeedbackAction =
  | { action: 'reveal' | 'remove' | 'resolve' | 'restore'; id: string }
  | { action: 'edit'; id: string; text: string; refs?: MentionRef[] }
  | { action: 'send' | 'copy'; message: string };

/** MineDesign：外壳顶栏的缩放与播放控件需要的编辑器视图状态。比例是倍数（1 为 100%）。 */
export interface EditorView {
  scale: number;
  minScale: number;
  maxScale: number;
  presets: number[];
  /** 缩放菜单里的视图开关（如参考线），`id` 用于回传操作。 */
  toggles: { id: string; label: string; checked: boolean }[];
  canUndo: boolean;
  canRedo: boolean;
  /** 可播放的画板，按原型与其他分组；空数组表示当前没有可播放的画板。 */
  play: { label: string; items: { file: string; title: string }[] }[];
}

/** MineDesign：外壳顶栏对编辑器视图的操作。 */
export type ViewAction =
  | { action: 'zoom-in' | 'zoom-out' | 'fit' | 'undo' | 'redo' }
  | { action: 'zoom'; scale: number }
  | { action: 'toggle'; id: string }
  | { action: 'play'; file: string };

/** iframe → 父窗口。 */
export type EditorToHostMessage =
  /** 运行时启动了；`canEdit` 为 false 时编辑器只读（Web 服务的只读模式）。 */
  | { type: 'editor:ready'; canEdit: boolean }
  /** 标注模式开关变了（运行时自己的按钮、快捷键 C，或父窗口的 `editor:set-mode`）。 */
  | { type: 'editor:mode'; on: boolean }
  /** 用户点了一个元素或框了一块区域：父窗口在 `point` 旁弹出批注框，并回 `editor:compose-result`。 */
  | ({ type: 'editor:compose'; requestId: string; anchor: string; point: EditorPoint } & AnchorDescription)
  /** 回应 `editor:flush`：未保存的改动都发布完了（`saved` 为 false 表示有改动没能保存）。 */
  | { type: 'editor:flushed'; requestId: string; saved: boolean }
  | { type: 'editor:comment-anchor-checked'; requestId: string; found: boolean }
  /** deck 被编辑器以外的东西改了，编辑器要重新载入。 */
  | { type: 'editor:external-change'; paths: string[] }
  /** 运行时请父窗口把一段提示放进这个会话的输入框（「让智能体修好这页」等），父窗口回 `editor:suggest-prompt-result`。 */
  | { type: 'editor:suggest-prompt'; requestId: string; prompt: string }
  /** 设计稿编辑器导出了一个文件，请父窗口保存（Web 交给浏览器下载，桌面端弹存储对话框），父窗口回 `editor:save-file-result`。 */
  | { type: 'editor:save-file'; requestId: string; filename: string; data: ArrayBuffer | Blob }
  /** MineDesign：用户在编辑器右侧面板里操作反馈，由父窗口保存或发送。 */
  | ({ type: 'editor:feedback-action' } & FeedbackAction)
  /** MineDesign：编辑器右侧面板是否显示（属性面板打开或处于评论模式）。 */
  | { type: 'editor:panel'; open: boolean }
  | { type: 'editor:toast'; text: string; variant: 'info' | 'error' }
  /** MineDesign：视图状态变了（比例、可播放画板、撤销状态等），外壳顶栏据此更新。 */
  | ({ type: 'editor:view' } & EditorView);

/** 父窗口 → iframe。 */
export type HostToEditorMessage =
  /** 当前会话草稿里属于这份 deck 的标注，编辑器据此画编号标记。 */
  | { type: 'editor:threads'; threads: EditorThread[] }
  /** 批注框打开了没有（没打开时运行时撤掉选中）。 */
  | { type: 'editor:compose-result'; requestId: string; opened: boolean }
  /** 批注框关了（添加或取消），运行时结束这一次标注。 */
  | { type: 'editor:composer-closed'; requestId: string }
  /** 跳到这条标注所在的页。 */
  | { type: 'editor:reveal'; id: string }
  | { type: 'editor:check-comment-anchor'; requestId: string; anchor: string; sameVersion: boolean }
  /** 打开或关上标注模式（标签条上的标注开关）。 */
  | { type: 'editor:set-mode'; on: boolean }
  /** 发送消息前：把编辑器里未保存的改动发布完再回 `editor:flushed`。 */
  | { type: 'editor:flush'; requestId: string }
  /** 回应 `editor:suggest-prompt`：提示放进输入框了没有（标签页不属于会话时为 false，运行时改为复制到剪贴板）。 */
  | { type: 'editor:suggest-prompt-result'; requestId: string; ok: boolean }
  /** 回应 `editor:save-file`：`saved` 交出去了，`declined` 用户在存储对话框里取消了，`failed` 没能保存。 */
  | { type: 'editor:save-file-result'; requestId: string; outcome: SaveFileOutcome }
  /** MineDesign：反馈草稿与发送状态，编辑器在评论模式的右侧面板里显示。 */
  | { type: 'editor:feedback'; items: FeedbackItem[]; resolved?: ResolvedFeedbackItem[]; status: string; canSend: boolean; busy: boolean }
  /** MineDesign：父窗口顶栏的面板开关。 */
  | { type: 'editor:set-panel'; open: boolean }
  /** MineDesign：外壳顶栏的缩放、播放等操作。 */
  | ({ type: 'editor:view-action' } & ViewAction)
  /** MineDesign：界面语言（About 里设置，缺省跟随 Codex），编辑器里由 MineDesign 接管的界面据此切换中英文。 */
  | { type: 'editor:locale'; locale: 'zh-Hans' | 'en' }
  /** MineDesign：评论 @ 面板可引用的对象（当前作品与关联设计系统），编辑评论时用。 */
  | { type: 'editor:mention-catalog'; catalog: MentionCatalog };

/** 父窗口保存导出文件的结果（`editor:save-file-result`）。 */
export type SaveFileOutcome = 'saved' | 'declined' | 'failed';

const EDITOR_TYPES = new Set<EditorToHostMessage['type']>([
  'editor:ready',
  'editor:mode',
  'editor:compose',
  'editor:flushed',
  'editor:comment-anchor-checked',
  'editor:external-change',
  'editor:suggest-prompt',
  'editor:save-file',
  'editor:feedback-action',
  'editor:panel',
  'editor:toast',
  'editor:view',
]);
const HOST_TYPES = new Set<HostToEditorMessage['type']>([
  'editor:threads',
  'editor:compose-result',
  'editor:composer-closed',
  'editor:reveal',
  'editor:check-comment-anchor',
  'editor:set-mode',
  'editor:flush',
  'editor:suggest-prompt-result',
  'editor:save-file-result',
  'editor:feedback',
  'editor:set-panel',
  'editor:view-action',
  'editor:locale',
  'editor:mention-catalog',
]);
const SAVE_FILE_OUTCOMES = new Set<SaveFileOutcome>(['saved', 'declined', 'failed']);

/** `editor:suggest-prompt` 的提示最长多少字符（运行时的修复提示远小于这个数）。 */
export const SUGGESTED_PROMPT_MAX = 20_000;

/** 评论意见与补充说明的长度上限，与父窗口批注框的 maxlength 一致或更宽。 */
export const FEEDBACK_TEXT_MAX = 4000;
const FEEDBACK_ITEM_STATUSES = new Set<FeedbackItemStatus>(['draft', 'sent']);
export const FEEDBACK_MESSAGE_MAX = 20_000;

/** `editor:save-file` 的文件最大多少字节（整份设计稿的 HTML 内嵌画板运行时与素材，远小于这个数）。 */
export const SAVE_FILE_MAX_BYTES = 512 * 1024 * 1024;

/**
 * 父窗口肯保存的扩展名与对应的文件类型：设计稿运行时允许交给宿主保存的那些（packages/design-runtime/src/platform/host-downloads.ts）。
 * 文件名的其余部分由父窗口清理（`saveFileName`）；浏览器下载时按扩展名给类型，运行时交来的类型不一定对。
 */
export const SAVE_FILE_TYPES: Readonly<Record<string, string>> = {
  gif: 'image/gif',
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
  mp4: 'video/mp4',
  webm: 'video/webm',
  txt: 'text/plain',
  json: 'application/json',
  md: 'text/markdown',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  epub: 'application/epub+zip',
  csv: 'text/csv',
  ttf: 'font/ttf',
  html: 'text/html',
  svg: 'image/svg+xml',
  pdf: 'application/pdf',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  zip: 'application/zip',
};

/** 去掉文件名里不能出现在本机文件名里的字符（路径分隔符、Windows 保留字符、控制字符），首尾的空白与点；扩展名不在允许的范围里时返回 null。 */
export function saveFileName(name: string): string | null {
  // eslint-disable-next-line no-control-regex -- 去掉控制字符
  const cleaned = name.replace(/[\\/:*?"<>|\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').replace(/^[\s.]+|[\s.]+$/g, '');
  const dot = cleaned.lastIndexOf('.');
  if (dot <= 0 || !Object.hasOwn(SAVE_FILE_TYPES, cleaned.slice(dot + 1).toLowerCase())) return null;
  return cleaned.length <= 255 ? cleaned : null;
}

const isFileData = (value: unknown): value is ArrayBuffer | Blob =>
  value instanceof ArrayBuffer ? value.byteLength <= SAVE_FILE_MAX_BYTES : typeof Blob === 'function' && value instanceof Blob && value.size <= SAVE_FILE_MAX_BYTES;

/** 编辑器地址上带 MineDesign 界面语言的查询参数（值是 `Locale`，如 `zh-Hans`）：标注位置标签按它写（editor/comment-labels.ts）。 */
export const EDITOR_LOCALE_PARAM = 'lang';

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const isString = (value: unknown, max = 4096): value is string => typeof value === 'string' && value.length <= max;
const isFiniteNumber = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);
/** 设计系统章节 id 的长度上限（内置章节与 `family-<名字>`）。 */
const SECTION_MAX = 200;
const isSection = (value: unknown): value is string | undefined => value === undefined || isString(value, SECTION_MAX);

/** 评论引用只保留核对通过的项，没有时不带这个字段。 */
function withRefs(value: unknown): { refs?: MentionRef[] } {
  const refs = readMentionRefs(value);
  return refs.length ? { refs } : {};
}

/** 父窗口收到的数据是不是一条合法的编辑器消息（字段类型与长度都核对，不信任 iframe）。 */
export function readEditorMessage(data: unknown): EditorToHostMessage | null {
  if (!isRecord(data) || !EDITOR_TYPES.has(data.type as EditorToHostMessage['type'])) return null;
  switch (data.type) {
    case 'editor:ready':
      return typeof data.canEdit === 'boolean' ? { type: data.type, canEdit: data.canEdit } : null;
    case 'editor:mode':
      return typeof data.on === 'boolean' ? { type: data.type, on: data.on } : null;
    case 'editor:compose': {
      const point = data.point;
      if (!isString(data.requestId, 100) || !isString(data.anchor) || !isString(data.label, 1000)) return null;
      if (!isRecord(point) || !isFiniteNumber(point.x) || !isFiniteNumber(point.y)) return null;
      if (data.detail !== undefined && !isString(data.detail)) return null;
      if (data.area !== undefined && typeof data.area !== 'boolean') return null;
      if (!isSection(data.section)) return null;
      return {
        type: data.type,
        requestId: data.requestId,
        anchor: data.anchor,
        point: { x: point.x, y: point.y },
        label: data.label,
        ...(data.detail !== undefined ? { detail: data.detail as string } : {}),
        ...(data.area === true ? { area: true } : {}),
        ...(data.section ? { section: data.section } : {}),
      };
    }
    case 'editor:flushed':
      return isString(data.requestId, 100) && typeof data.saved === 'boolean' ? { type: data.type, requestId: data.requestId, saved: data.saved } : null;
    case 'editor:external-change':
      return Array.isArray(data.paths) && data.paths.length <= 1000 && data.paths.every(p => isString(p, 1000))
        ? { type: data.type, paths: data.paths as string[] }
        : null;
    case 'editor:suggest-prompt':
      return isString(data.requestId, 100) && isString(data.prompt, SUGGESTED_PROMPT_MAX) && data.prompt.trim() !== ''
        ? { type: data.type, requestId: data.requestId, prompt: data.prompt }
        : null;
    case 'editor:save-file':
      return isString(data.requestId, 100) && isString(data.filename, 1000) && data.filename.trim() !== '' && isFileData(data.data)
        ? { type: data.type, requestId: data.requestId, filename: data.filename, data: data.data }
        : null;
    case 'editor:feedback-action':
      if ((data.action === 'reveal' || data.action === 'remove' || data.action === 'resolve' || data.action === 'restore') && isString(data.id, 100)) return { type: data.type, action: data.action, id: data.id };
      if (data.action === 'edit' && isString(data.id, 100) && isString(data.text, FEEDBACK_TEXT_MAX) && data.text.trim() !== '') {
        return { type: data.type, action: data.action, id: data.id, text: data.text, ...(data.refs !== undefined ? { refs: readMentionRefs(data.refs) } : {}) };
      }
      if ((data.action === 'send' || data.action === 'copy') && isString(data.message, FEEDBACK_MESSAGE_MAX)) return { type: data.type, action: data.action, message: data.message };
      return null;
    case 'editor:comment-anchor-checked':
      return isString(data.requestId, 100) && typeof data.found === 'boolean'
        ? { type: data.type, requestId: data.requestId, found: data.found }
        : null;
    case 'editor:toast':
      return isString(data.text) && data.text.trim() !== '' && (data.variant === 'info' || data.variant === 'error')
        ? { type: data.type, text: data.text, variant: data.variant }
        : null;
    case 'editor:panel':
      return typeof data.open === 'boolean' ? { type: data.type, open: data.open } : null;
    case 'editor:view': {
      const scales = [data.scale, data.minScale, data.maxScale];
      if (!scales.every(v => isFiniteNumber(v) && v > 0) || typeof data.canUndo !== 'boolean' || typeof data.canRedo !== 'boolean') return null;
      if (!Array.isArray(data.presets) || data.presets.length > 20 || !data.presets.every(v => isFiniteNumber(v) && v > 0)) return null;
      const toggles = data.toggles,
        play = data.play;
      if (!Array.isArray(toggles) || toggles.length > 20 || !toggles.every(t => isRecord(t) && isString(t.id, 100) && isString(t.label, 200) && typeof t.checked === 'boolean')) return null;
      if (
        !Array.isArray(play) ||
        play.length > 10 ||
        !play.every(
          g => isRecord(g) && isString(g.label, 200) && Array.isArray(g.items) && g.items.length <= 500 && g.items.every(i => isRecord(i) && isString(i.file, 1000) && isString(i.title, 1000)),
        )
      )
        return null;
      return {
        type: data.type,
        scale: data.scale as number,
        minScale: data.minScale as number,
        maxScale: data.maxScale as number,
        presets: data.presets as number[],
        toggles: (toggles as EditorView['toggles']).map(t => ({ id: t.id, label: t.label, checked: t.checked })),
        canUndo: data.canUndo,
        canRedo: data.canRedo,
        play: (play as EditorView['play']).map(g => ({ label: g.label, items: g.items.map(i => ({ file: i.file, title: i.title })) })),
      };
    }
    default:
      return null;
  }
}

/** 编辑器收到的数据是不是一条合法的父窗口消息。 */
export function readHostMessage(data: unknown): HostToEditorMessage | null {
  if (!isRecord(data) || !HOST_TYPES.has(data.type as HostToEditorMessage['type'])) return null;
  switch (data.type) {
    case 'editor:threads':
      return Array.isArray(data.threads) &&
        data.threads.every(t => isRecord(t) && isString(t.id, 100) && isString(t.anchor) && isFiniteNumber(t.n) && isSection(t.section))
        ? {
            type: data.type,
            threads: (data.threads as EditorThread[]).map(t => ({ id: t.id, anchor: t.anchor, n: t.n, ...(t.section ? { section: t.section } : {}) })),
          }
        : null;
    case 'editor:compose-result':
      return isString(data.requestId, 100) && typeof data.opened === 'boolean' ? { type: data.type, requestId: data.requestId, opened: data.opened } : null;
    case 'editor:composer-closed':
    case 'editor:flush':
      return isString(data.requestId, 100) ? { type: data.type, requestId: data.requestId } : null;
    case 'editor:reveal':
      return isString(data.id, 100) ? { type: data.type, id: data.id } : null;
    case 'editor:check-comment-anchor':
      return isString(data.requestId, 100) && isString(data.anchor, 1024) && typeof data.sameVersion === 'boolean'
        ? { type: data.type, requestId: data.requestId, anchor: data.anchor, sameVersion: data.sameVersion }
        : null;
    case 'editor:set-mode':
      return typeof data.on === 'boolean' ? { type: data.type, on: data.on } : null;
    case 'editor:suggest-prompt-result':
      return isString(data.requestId, 100) && typeof data.ok === 'boolean' ? { type: data.type, requestId: data.requestId, ok: data.ok } : null;
    case 'editor:save-file-result':
      return isString(data.requestId, 100) && SAVE_FILE_OUTCOMES.has(data.outcome as SaveFileOutcome)
        ? { type: data.type, requestId: data.requestId, outcome: data.outcome as SaveFileOutcome }
        : null;
    case 'editor:feedback':
      return Array.isArray(data.items) &&
        data.items.length <= 1000 &&
        data.items.every(i => isRecord(i) && isString(i.id, 100) && isFiniteNumber(i.n) && isString(i.label, 1000) && isString(i.text, FEEDBACK_TEXT_MAX) && FEEDBACK_ITEM_STATUSES.has(i.status as FeedbackItemStatus)) &&
        (data.resolved === undefined || (Array.isArray(data.resolved) &&
          data.resolved.every(i => isRecord(i) && isString(i.id, 100) && isString(i.label, 1000) &&
            isString(i.text, FEEDBACK_TEXT_MAX) && (i.anchor === undefined || isString(i.anchor, 1024)) &&
            (i.resolvedAt === undefined || isString(i.resolvedAt, 100))))) &&
        isString(data.status, 1000) &&
        typeof data.canSend === 'boolean' &&
        typeof data.busy === 'boolean'
        ? {
            type: data.type,
            items: (data.items as FeedbackItem[]).map(i => ({ id: i.id, n: i.n, label: i.label, text: i.text, status: i.status, ...withRefs(i.refs) })),
            ...(Array.isArray(data.resolved) ? { resolved: (data.resolved as ResolvedFeedbackItem[]).map(i => ({
              id: i.id, label: i.label, text: i.text, ...withRefs(i.refs), ...(i.anchor ? { anchor: i.anchor } : {}),
              ...(i.resolvedAt ? { resolvedAt: i.resolvedAt } : {}),
            })) } : {}),
            status: data.status,
            canSend: data.canSend,
            busy: data.busy,
          }
        : null;
    case 'editor:set-panel':
      return typeof data.open === 'boolean' ? { type: data.type, open: data.open } : null;
    case 'editor:locale':
      return data.locale === 'zh-Hans' || data.locale === 'en' ? { type: data.type, locale: data.locale } : null;
    case 'editor:mention-catalog': {
      const catalog = readMentionCatalog(data.catalog);
      return catalog ? { type: data.type, catalog } : null;
    }
    case 'editor:view-action':
      switch (data.action) {
        case 'zoom-in':
        case 'zoom-out':
        case 'fit':
        case 'undo':
        case 'redo':
          return { type: data.type, action: data.action };
        case 'zoom':
          return isFiniteNumber(data.scale) && data.scale > 0 ? { type: data.type, action: data.action, scale: data.scale } : null;
        case 'toggle':
          return isString(data.id, 100) ? { type: data.type, action: data.action, id: data.id } : null;
        case 'play':
          return isString(data.file, 1000) ? { type: data.type, action: data.action, file: data.file } : null;
        default:
          return null;
      }
    default:
      return null;
  }
}
