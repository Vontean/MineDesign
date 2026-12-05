/**
 * MineDesign 的 `feedback` 能力：设计稿编辑器把属性面板与评论合成一个右侧面板，评论列表在 iframe 里显示，
 * 草稿的保存、版本核对与发送仍由父窗口负责（src/frontend/app.mjs）。
 *
 * 父窗口经 `editor:feedback` 推送评论列表（草稿与已发送）和发送状态，运行时用 `read`/`subscribe` 显示；面板里的定位、删除、编辑、标为已解决、复制、发送
 * 转成 `editor:feedback-action` 交回父窗口。面板显示与否经 `editor:panel` 告诉父窗口，父窗口顶栏的开关经 `editor:set-panel` 请求开关。
 * 缩放与播放也在父窗口顶栏：运行时经 `viewChanged` 报告视图状态（`editor:view`），顶栏的操作经 `editor:view-action` 交给 `onViewAction`。
 * 界面语言独立于评论，在 shared/ui-locale.ts 中接收。
 */
import type { EditorView, FeedbackItem, ResolvedFeedbackItem, ViewAction } from '@minedesign/contracts/editor-messages';
import type { MentionCatalog, MentionRef } from '@minedesign/contracts/mentions';
import type { ParentLink } from '@minedesign/editor-host';

export interface HostFeedbackState {
  items: FeedbackItem[];
  resolved?: ResolvedFeedbackItem[];
  status: string;
  canSend: boolean;
  busy: boolean;
  /** 评论 @ 面板可引用的对象；外壳还没读到时省略。 */
  mentions?: MentionCatalog;
}

export interface HostFeedbackCapability {
  read(): HostFeedbackState;
  subscribe(listener: () => void): () => void;
  anchorFor(id: string): string | undefined;
  reveal(id: string): void;
  remove(id: string): void;
  /** 把一条评论标为已解决：从列表与画布编号中消失，数据保留。 */
  resolve(id: string): void;
  restore(id: string): void;
  /** 改一条评论的文字与 @ 引用；空文字由面板拦下，外壳经批注模块再核对一次。 */
  edit(id: string, text: string, refs?: MentionRef[]): void;
  copy(message: string): void;
  send(message: string): void;
  /** 运行时报告右侧面板是否显示；相同的值不重复发送。 */
  panelChanged(open: boolean): void;
  /** 父窗口请求打开或关上右侧面板。 */
  onPanelRequest(listener: (open: boolean) => void): () => void;
  viewChanged(view: EditorView): void;
  onViewAction(listener: (action: ViewAction) => void): () => void;
}

export interface FeedbackBridge {
  capability: HostFeedbackCapability;
  dispose(): void;
}

const EMPTY: HostFeedbackState = { items: [], status: '', canSend: false, busy: false };

export function createFeedbackBridge(link: ParentLink): FeedbackBridge {
  let state = EMPTY;
  let mentions: MentionCatalog | undefined;
  let anchors = new Map<string, string>();
  let panel: boolean | null = null;
  const listeners = new Set<() => void>();
  const panelListeners = new Set<(open: boolean) => void>();
  const viewListeners = new Set<(action: ViewAction) => void>();
  const stop = link.onMessage(message => {
    if (message.type === 'editor:threads') {
      anchors = new Map(message.threads.map(thread => [thread.id, thread.anchor]));
    } else if (message.type === 'editor:feedback') {
      const { type: _type, ...next } = message;
      state = mentions ? { ...next, mentions } : next;
      for (const listener of listeners) listener();
    } else if (message.type === 'editor:mention-catalog') {
      mentions = message.catalog;
      state = { ...state, mentions };
      for (const listener of listeners) listener();
    } else if (message.type === 'editor:set-panel') {
      for (const listener of panelListeners) listener(message.open);
    } else if (message.type === 'editor:view-action') {
      const { type: _type, ...action } = message;
      for (const listener of viewListeners) listener(action);
    }
  });
  const subscribe = <T>(set: Set<T>, listener: T) => {
    set.add(listener);
    return () => void set.delete(listener);
  };
  return {
    capability: {
      read: () => state,
      subscribe: listener => subscribe(listeners, listener),
      anchorFor: id => anchors.get(id),
      reveal: id => link.post({ type: 'editor:feedback-action', action: 'reveal', id }),
      remove: id => link.post({ type: 'editor:feedback-action', action: 'remove', id }),
      resolve: id => link.post({ type: 'editor:feedback-action', action: 'resolve', id }),
      restore: id => link.post({ type: 'editor:feedback-action', action: 'restore', id }),
      edit: (id, text, refs) => link.post({ type: 'editor:feedback-action', action: 'edit', id, text, ...(refs ? { refs } : {}) }),
      copy: message => link.post({ type: 'editor:feedback-action', action: 'copy', message }),
      send: message => link.post({ type: 'editor:feedback-action', action: 'send', message }),
      panelChanged(open) {
        if (panel === open) return;
        panel = open;
        link.post({ type: 'editor:panel', open });
      },
      onPanelRequest: listener => subscribe(panelListeners, listener),
      viewChanged: view => link.post({ type: 'editor:view', ...view }),
      onViewAction: listener => subscribe(viewListeners, listener),
    },
    dispose() {
      stop();
      listeners.clear();
      panelListeners.clear();
      viewListeners.clear();
    },
  };
}
