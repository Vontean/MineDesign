import type { EditorToHostMessage } from '@minedesign/contracts/editor-messages';
import { isMineDesignDocumentPath } from '@minedesign/contracts/minedesign-ref';
import { getUiLocale } from '@minedesign/contracts/ui-locale';
import { installUiLocale } from './ui-locale.ts';
/**
 * 编辑器页面的入口（`@minedesign/editor-host`）：apps/slides-editor 的 main.ts 先调 installEditorHost 装好 globalThis.slidesHost，
 * 再启动 Slides 运行时（运行时启动时就读宿主能力）。docs/design/slides §5。设计稿编辑器用 connectEditorHost 拿同一个宿主对象，
 * 挂到 globalThis.designHost（docs/design/canvas §5）。
 */
import { DECK_ROUTES, type DeckChangeEvent } from '../../../contracts/src/file-protocol.ts';
import { createChatBridge } from './chat-bridge.ts';
import { createCommentLabels, localeFromSearch } from './comment-labels.ts';
import { createCommentsBridge, domPinLayer, windowParentLink, type ParentLink, type PinLayer } from './comments-bridge.ts';
import { createEditorHost, createHttpBackend, readSessionCanEdit, type Backend } from './editor-host.ts';
import type { HostCommentLabels, HostHotAnswer, HostHotCapability, HostHotUpdate, SlidesHost } from './editor-capabilities.ts';

export { createChatBridge, type ChatBridge } from './chat-bridge.ts';
export { createCommentLabels, localeFromSearch, type CommentLabelMessages } from './comment-labels.ts';
export { createCommentsBridge, domPinLayer, windowParentLink, type CommentsBridge, type ParentLink, type PinLayer } from './comments-bridge.ts';
export { createEditorHost, createHttpBackend, encodeWireBatch, LOCAL_USER, readSessionCanEdit, type Backend, type EditorHostOptions } from './editor-host.ts';
export type * from './editor-capabilities.ts';

/** flush 最多等多久；超时按没保存完回报。 */
const FLUSH_TIMEOUT_MS = 8000;

/**
 * 把编辑器里未保存的改动发布完。运行时只在 beforeunload（有未保存的改动时）立刻发布，
 * 所以发一个可取消的 beforeunload：被取消说明还有改动，等这一轮发布结束再问一次。返回是否都保存了。
 */
export async function flushEdits(win: Window & typeof globalThis, backend: Backend, timeoutMs = FLUSH_TIMEOUT_MS): Promise<boolean> {
  const deadline = Date.now() + timeoutMs;
  const dirty = () => !win.dispatchEvent(new Event('beforeunload', { cancelable: true }));
  while (dirty()) {
    const left = deadline - Date.now();
    if (left <= 0) return false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const timedOut = await Promise.race([
      backend.idle().then(() => false),
      new Promise<boolean>(resolve => (timer = setTimeout(resolve, left, true))),
    ]);
    clearTimeout(timer);
    if (timedOut) return false;
    // 发布结束到运行时清掉 dirty 之间隔一个微任务，让它先处理完回应
    await new Promise(resolve => setTimeout(resolve, 0));
  }
  return true;
}

/** 先发布未保存的改动，再重新载入编辑器。 */
async function flushAndReload(win: Window & typeof globalThis, backend: Backend): Promise<void> {
  await flushEdits(win, backend);
  win.location.reload();
}

/**
 * 外部改动的就地应用（hot）。运行时登记了 accept 时，改动交给运行时：它重新读清单、三方合并，
 * 同一处冲突时弹出三选一，并保留本地撤销历史。运行时没有登记（幻灯片）或要求重启时才重新载入。
 */
export function createHotChannel(win: Window & typeof globalThis, backend: Backend) {
  let accept: ((update: HostHotUpdate) => HostHotAnswer) | null = null;
  let version = '';
  let reloading = false;
  const reload = () => {
    if (reloading) return;
    reloading = true;
    void flushAndReload(win, backend);
  };
  const capability: HostHotCapability = {
    accept(callback) {
      accept = callback;
    },
    restart: reload,
  };
  return {
    capability,
    /** 把一次外部改动交给运行时；没有接手时返回 false，由调用方重新载入。 */
    deliver(change: DeckChangeEvent): boolean {
      if (accept === null || reloading) return false;
      const update: HostHotUpdate = {
        from: { ver: version },
        to: { ver: change.ver },
        changed: null,
        required: 'none',
        adopt() {},
        defer() {},
        restart: reload,
      };
      version = change.ver;
      if (accept(update) === 'restart') reload();
      return true;
    },
  };
}

type HotChannel = ReturnType<typeof createHotChannel>;

/** 订阅 `__deck/events`：deck 被编辑器以外的东西改了时，交给运行时就地应用；运行时不接手时先发布自己的改动再重新载入。 */
function watchDeckEvents(win: Window & typeof globalThis, base: string, backend: Backend, link: ParentLink | null, hot: HotChannel, clientId: string): () => void {
  if (typeof win.EventSource !== 'function') return () => {};
  const source = new win.EventSource(`${base}${DECK_ROUTES.events}?client=${clientId}`);
  let reloading = false;
  source.addEventListener('external-change', async event => {
    if (reloading) return;
    let change: DeckChangeEvent;
    try {
      change = JSON.parse((event as MessageEvent<string>).data) as DeckChangeEvent;
    } catch {
      return;
    }
    link?.post({ type: 'editor:external-change', paths: change.paths });
    if (hot.deliver(change)) return;
    reloading = true;
    await flushEdits(win, backend);
    source.close();
    win.location.reload();
  });
  return () => source.close();
}

export interface InstallEditorHostOptions {
  /** 编辑器页面的地址（以 / 结尾），路由都相对它。默认是页面所在目录。 */
  base?: string;
  win?: Window & typeof globalThis;
  /** 标注位置标签里的词（只有幻灯片运行时会问）。 */
  commentLabels?: HostCommentLabels;
  commentPins?: PinLayer | null;
}

/**
 * 做好宿主对象，并接上父窗口与外部改动的通知；由调用方挂到运行时读的全局上。
 * 幻灯片与设计稿编辑器共用（docs/design/canvas §5）。
 */
export function connectEditorHost(options: InstallEditorHostOptions = {}): SlidesHost {
  const win = options.win ?? window;
  const base = options.base ?? new URL('./', win.location.href).href;
  // 页面 id：同一作品在多个页面打开时，服务按它把一个页面的保存推给其他页面
  const clientId = win.crypto?.randomUUID?.() ?? Math.random().toString(36).slice(2);
  const backend = createHttpBackend(base, (...args) => win.fetch(...args), clientId);
  const canEdit = readSessionCanEdit(base, (...args) => win.fetch(...args));
  const link = windowParentLink(win);
  const disposeLocale = installUiLocale(win, link);
  win.addEventListener('pagehide', disposeLocale, { once: true });
  const bridge = link ? createCommentsBridge(link, options.commentPins === undefined ? domPinLayer(win.document) : options.commentPins) : null;
  // 页面单独打开（不在 MineDesign 的 iframe 里）时没有会话可放提示，不提供 chat，运行时直接复制到剪贴板
  const chat = link ? createChatBridge(link) : null;
  const hot = createHotChannel(win, backend);
  const host = createEditorHost(backend, {
    canEdit,
    hot: hot.capability,
    ...(bridge ? { comments: bridge.capability } : {}),
    ...(chat ? { chat: chat.capability } : {}),
    ...(options.commentLabels ? { commentLabels: options.commentLabels } : {}),
  });
  watchDeckEvents(win, base, backend, link, hot, clientId);
  if (link) {
    link.onMessage(async message => {
      if (message.type !== 'editor:flush') return;
      const saved = await flushEdits(win, backend);
      link.post({ type: 'editor:flushed', requestId: message.requestId, saved });
    });
    void canEdit().then(editable => link.post({ type: 'editor:ready', canEdit: editable }));
  }
  return host;
}

/** 在页面上装好 globalThis.slidesHost（幻灯片编辑器）。 */
export function installEditorHost(options: InstallEditorHostOptions = {}): void {
  const win = options.win ?? window;
  win.slidesHost = connectEditorHost({
    ...options,
    win,
    // 标注位置标签跟随 MineDesign 的界面语言（地址上的 ?lang=）；单独打开时没带，保持英文
    commentLabels: options.commentLabels ?? createCommentLabels(getUiLocale()),
  });
}

/** 真实作品目录随外壳打开的编辑器页面传入，不进入预览资源路径。 */
export function referenceDocumentPath(): string | null {
  const source = document.querySelector<HTMLMetaElement>('meta[name="mdn-document-path"]')?.content;
  if (!source) return null;
  const path = /^(?:[A-Za-z]:\\|\\\\)/.test(source) ? source.replaceAll('\\', '/') : source;
  return isMineDesignDocumentPath(path) ? path : null;
}

/** 外壳负责跨侧栏显示通知，独立打开的编辑器继续使用自己的 Toast。 */
export function showShellToast(text: string, variant: 'info' | 'error' = 'info'): boolean {
  if (!document.querySelector('meta[name="mdn-document-path"]') || window.parent === window) return false;
  window.parent.postMessage({ type: 'editor:toast', text, variant } satisfies EditorToHostMessage, '*');
  return true;
}
