import { uiMessage } from '@minedesign/contracts/ui-messages';
import { useUiLocale } from '../ui-locale.ts';
import { getUiLocale, subscribeUiLocale } from '@minedesign/contracts/ui-locale';
import { canSendFeedback } from '@minedesign/contracts/annotations';
import type { FeedbackItem, ResolvedFeedbackItem } from '@minedesign/contracts/editor-messages';
/**
 * 设计稿右侧面板的「评论」标签用于查看和管理批注。
 * 评论列表由父窗口经宿主的 feedback 能力推送，保存、版本核对与发送也在父窗口。
 */
import { uiText } from "@minedesign/contracts/ui-text";
import * as React from "react";
import type { UiText } from "@minedesign/contracts/ui-text";
import type { FeedbackBridge } from "@minedesign/editor-host/design";
import { Button } from "@minedesign/cds/button/button";
import { Icon } from "@minedesign/cds/components/icon";
import { CdsIsland } from "../platform/cds-island";
import { MenuMenuAssignValue as Menu } from "@minedesign/cds/menu/menu";
import { parseDesignCommentAnchor } from "./anchor-codec";
import { commentRevealTarget } from "./thread-placement";
import { mentionRefsInText, type MentionRef } from "@minedesign/contracts/mentions";
import { MentionField, MentionText } from "./mention-field";

function useUiText(): UiText {
  const locale = React.useSyncExternalStore(subscribeUiLocale, getUiLocale, getUiLocale);
  return uiText(locale);
}
// 离开「评论」标签后保留补充说明。
let draft = "";
const editMinHeight = 52;
const editAutoMaxHeight = 240;

function syncEditHeight(field: HTMLElement, autoHeightRef: { current: number | null }, manualResizeRef: { current: boolean }): void {
  if (manualResizeRef.current) return;
  if (autoHeightRef.current !== null && Math.abs(field.offsetHeight - autoHeightRef.current) > 2) {
    manualResizeRef.current = true;
    return;
  }
  field.style.height = "0px";
  const next = Math.min(editAutoMaxHeight, Math.max(editMinHeight, field.scrollHeight));
  field.style.height = `${next}px`;
  autoHeightRef.current = next;
}

function ResolvedCommentTime({ value }: { value?: string }) {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  const formatted = new Intl.DateTimeFormat(getUiLocale(), { dateStyle: "medium", timeStyle: "short" }).format(date);
  return React.createElement("time", { dateTime: value }, uiMessage("feedback.comments.resolvedAt", { date: formatted }));
}

/** 面板需要的宿主反馈能力（ParentLink 另一侧由 editor-host 提供）。 */
type FeedbackHost = FeedbackBridge["capability"];

/** 正在编辑的一条评论草稿。 */
interface EditingComment {
  id: string;
  text: string;
  refs: MentionRef[];
}

/**
 * 编辑器右侧面板的评论标签：列出、定位、编辑、解决、恢复和删除评论，并发送或复制整轮反馈。
 * 输入：host 是宿主 feedback 能力；adding 表示评论模式开着；artboards 是当前选中的画板（用于“仅选中画板”过滤）；
 * editRequest 请求编辑某一条（处理后调用 consumeEditRequest）。输出：面板 React 元素。
 */
function FeedbackPanel({ host, adding = false, artboards = [], editRequest, consumeEditRequest }: {
  host: FeedbackHost;
  adding?: boolean;
  artboards?: readonly string[];
  editRequest?: { id: string } | null;
  consumeEditRequest?(request: { id: string }): void;
}) {
  useUiLocale();
  const react = React;
  const element = React.createElement;
  const state = react.useSyncExternalStore(host.subscribe, host.read, host.read);
  const [message, setMessage] = react.useState(draft);
  // 正在编辑的一条；同一时间只编辑一条
  const [editing, setEditing] = react.useState<EditingComment | null>(null);
  const [viewingResolved, setShowResolved] = React.useState(false);
  const [selectedOnly, setSelectedOnly] = React.useState(false);
  const restoreId = react.useRef<string | null>(null);
  const listRef = react.useRef<HTMLOListElement | null>(null);
  const editFieldRef = react.useRef<HTMLElement | null>(null);
  const editAutoHeightRef = react.useRef<number | null>(null);
  const editManualResizeRef = react.useRef(false);
  // 保存或取消后把焦点交回该条的编辑按钮
  const focusAfterEdit = react.useRef<string | null>(null);
  const t = useUiText();
  const allItems: FeedbackItem[] = state.items;
  const matchesScope = (serialized: unknown): boolean => {
    if (!selectedOnly) return true;
    const anchor = parseDesignCommentAnchor(serialized);
    if (!anchor) return false;
    const target = commentRevealTarget(anchor);
    return target.kind === "artboard" && artboards.some(file => target.match(file));
  };
  const items = allItems.filter(item => matchesScope(host.anchorFor(item.id)));
  const resolved: ResolvedFeedbackItem[] = (state.resolved ?? []).filter(
    (item: ResolvedFeedbackItem) => matchesScope(item.anchor),
  );
  const filterStatus = uiMessage(viewingResolved ? "feedback.comments.resolved" : "feedback.comments.open");
  const hasArtboardSelection = artboards.length > 0;
  // 没有草稿也没有补充说明时不能发送
  const hasContent = canSendFeedback(allItems.map((item) => ({ ...item })), message);
  const restoredId = restoreId.current;
  const editingId = editing?.id ?? null;
  const editingGone: boolean = editingId !== null && !allItems.some((item): boolean => item.id === editingId);
  react.useEffect((): void => {
    if (editingGone) setEditing(null);
  }, [editingGone]);
  React.useLayoutEffect(() => {
    if (!editRequest) return;
    const item = allItems.find(comment => comment.id === editRequest.id);
    if (!item) {
      consumeEditRequest?.(editRequest);
      return;
    }
    if (viewingResolved) setShowResolved(false);
    if (!matchesScope(host.anchorFor(item.id))) setSelectedOnly(false);
    setEditing((current) => current?.id === item.id ? current : { id: item.id, text: item.text, refs: item.refs ?? [] });
  }, [editRequest]);
  React.useLayoutEffect(() => {
    editAutoHeightRef.current = null;
    editManualResizeRef.current = false;
    const field = editFieldRef.current as HTMLElement | null;
    if (!field) return;
    syncEditHeight(field, editAutoHeightRef, editManualResizeRef);
    field.closest('li')?.scrollIntoView({ block: 'nearest' });
    field.focus({ preventScroll: true });
    // 光标放到末尾
    const range = field.ownerDocument.createRange();
    range.selectNodeContents(field);
    range.collapse(false);
    const selection = field.ownerDocument.getSelection();
    selection?.removeAllRanges();
    selection?.addRange(range);
    if (editRequest && editingId === editRequest.id) consumeEditRequest?.(editRequest);
  }, [editingId, viewingResolved, selectedOnly, editRequest]);
  react.useEffect((): void => {
    const id = focusAfterEdit.current;
    if (id === null || editingId !== null || viewingResolved) return;
    focusAfterEdit.current = null;
    const row = [...(listRef.current?.children ?? [])].find((li) => (li as HTMLElement).dataset.id === id);
    row?.querySelector<HTMLElement>('[data-testid="mdn-feedback-edit"]')?.focus();
  });
  React.useEffect(() => {
    if (state.busy || restoredId === null) return;
    const restored = allItems.some(item => item.id === restoredId);
    restoreId.current = null;
    if (restored) {
      focusAfterEdit.current = restoredId;
      setShowResolved(false);
    }
  }, [state, restoredId, allItems]);
  const finishEdit = (save: boolean): void => {
    if (!editing) return;
    if (save) {
      if (!editing.text.trim() || editing.text.length > 4000) return;
      host.edit(editing.id, editing.text, mentionRefsInText(editing.text, editing.refs ?? []));
    }
    focusAfterEdit.current = editing.id;
    setEditing(null);
  };
  return (
    <CdsIsland density={"compact"} className={"contents"}>
      <section
        className={"mdn-feedback"}
        aria-label={t.comment}
        data-mega-chrome={"comments"}
        data-testid={"mdn-feedback"}
      >
        {element("div", { className: "mdn-feedback-list-controls" },
          <Button variant="ghost" size="sm" icon={<Icon name="ChatAdd" size="sm" />}
            data-testid="mdn-feedback-add" aria-pressed={adding}
            aria-label={uiMessage("feedback.comments.addLabel")}
            onClick={() => window.dispatchEvent(new Event("canvas-comment-key"))}
          >{uiMessage("feedback.comments.add")}</Button>,
          <Menu.Root>
            <Menu.TriggerButton
              variant="ghost" size="sm" icon="Filter"
              aria-label={uiMessage("feedback.comments.filter")}
              data-testid="mdn-feedback-filter"
            >
              {selectedOnly ? uiMessage("feedback.comments.filterSelection", { status: filterStatus }) : filterStatus}
            </Menu.TriggerButton>
            <Menu.Popup align="end" data-mega-chrome="comments">
              <Menu.Group>
                <Menu.Item checked={!viewingResolved} checkedRole="radio" onClick={() => setShowResolved(false)}>
                  {uiMessage("feedback.comments.open")}
                </Menu.Item>
                <Menu.Item checked={viewingResolved} checkedRole="radio" onClick={() => setShowResolved(true)}>
                  {uiMessage("feedback.comments.resolved")}
                </Menu.Item>
              </Menu.Group>
              <Menu.Separator />
              <Menu.Group>
                <Menu.Item checked={!selectedOnly} checkedRole="radio" onClick={() => setSelectedOnly(false)}>
                  {uiMessage("feedback.comments.allArtboards")}
                </Menu.Item>
                <Menu.Item checked={selectedOnly} checkedRole="radio" disabled={!hasArtboardSelection}
                  disabledReason={!hasArtboardSelection ? uiMessage("feedback.comments.selectArtboardFirst") : undefined}
                  onClick={() => setSelectedOnly(true)}>
                  {uiMessage("feedback.comments.selectedArtboards")}
                </Menu.Item>
              </Menu.Group>
            </Menu.Popup>
          </Menu.Root>,
        )}
        {viewingResolved && resolved.length > 0 ? (
          element("ol", { className: "mdn-feedback-list mdn-feedback-resolved" },
            [...resolved].sort((a, b) => (b.resolvedAt ?? "").localeCompare(a.resolvedAt ?? "")).map(item =>
              element("li", { key: item.id, "data-id": item.id, "data-status": "resolved" },
                element("div", { className: "mdn-feedback-resolved-meta" },
                  element("span", null, item.label),
                  <ResolvedCommentTime value={item.resolvedAt} />,
                ),
                <MentionText className="mdn-feedback-text" text={item.text} refs={item.refs} />,
                element("div", { className: "mdn-feedback-row-actions" },
                  <Button
                    variant="ghost"
                    size="xxs"
                    iconOnly={true}
                    icon={<Icon name="ArrowCounterClockwise" size="sm" />}
                    aria-label={uiMessage("feedback.comments.restore")}
                    aria-disabled={state.busy}
                    data-testid="mdn-feedback-restore"
                    onClick={() => {
                      if (state.busy) return;
                      restoreId.current = item.id;
                      host.restore(item.id);
                    }}
                  />,
                ),
              ),
            ),
          )
        ) : !viewingResolved && items.length > 0 ? (<ol className={"mdn-feedback-list"} ref={listRef}>
            {items.map(
              (item) => (
                <li key={item.id} data-id={item.id} data-status={item.status}>
                  <span className={"mdn-feedback-index"}>{item.n}</span>
                  <div className={"mdn-feedback-meta"}>
                    <button
                      type={"button"}
                      className={"mdn-feedback-target"}
                      title={t.locate(item.label)}
                      onClick={() => host.reveal(item.id)}
                    >
                      {item.label}
                    </button>
                    {item.status === "sent" ? (<span className={"mdn-feedback-state"} data-testid={"mdn-feedback-sent"}>
                        {uiMessage("feedback.comments.sent")}
                      </span>) : null}
                  </div>
                  {editing && editing.id === item.id ? (<div className={"mdn-feedback-edit"}>
                      <MentionField
                        key={item.id}
                        fieldRef={editFieldRef}
                        text={editing.text}
                        refs={editing.refs}
                        catalog={state.mentions}
                        label={uiMessage("feedback.comments.editField", { n: item.n })}
                        testId={"mdn-feedback-edit-field"}
                        onChange={(value, field): void => {
                          setEditing({ id: item.id, text: value.text, refs: value.refs });
                          syncEditHeight(field, editAutoHeightRef, editManualResizeRef);
                        }}
                        onKeyDown={(event): void => {
                          // Enter 保存，Shift+Enter 换行，Esc 取消；Esc 不再交给画布（不退出评论模式）。@ 面板打开时这些键由面板处理
                          if (event.key === "Escape") {
                            event.preventDefault();
                            event.stopPropagation();
                            finishEdit(false);
                          } else if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
                            event.preventDefault();
                            finishEdit(true);
                          }
                        }}
                      />
                      <div className={"mdn-feedback-edit-actions"}>
                        <Button
                          variant={"ghost"}
                          size={"sm"}
                          data-testid={"mdn-feedback-edit-cancel"}
                          onClick={(): void => finishEdit(false)}
                        >
                          {uiMessage("feedback.comments.cancel")}
                        </Button>
                        <Button
                          variant={"primary"}
                          size={"sm"}
                          disabled={!editing.text.trim() || editing.text.length > 4000}
                          data-testid={"mdn-feedback-edit-save"}
                          onClick={(): void => finishEdit(true)}
                        >
                          {uiMessage("feedback.comments.save")}
                        </Button>
                      </div>
                    </div>) : (<MentionText className={"mdn-feedback-text"} text={item.text} refs={item.refs} />)}
                  <div className={"mdn-feedback-row-actions"}>
                    {editingId === item.id ? null : (<Button
                        variant={"ghost"}
                        size={"xxs"}
                        iconOnly={true}
                        icon={<Icon name={"Edit"} size={"sm"} />}
                        aria-label={uiMessage("feedback.comments.editN", { n: item.n })}
                        title={uiMessage("feedback.comments.edit")}
                        className={"mdn-feedback-row-action"}
                        data-testid={"mdn-feedback-edit"}
                        onClick={(): void => setEditing({ id: item.id, text: item.text, refs: item.refs ?? [] })}
                      />)}
                    <Button
                      variant={"ghost"}
                      size={"xxs"}
                      iconOnly={true}
                      icon={<Icon name={"Check"} size={"sm"} />}
                      aria-label={uiMessage("feedback.comments.resolveN", { n: item.n })}
                      title={uiMessage("feedback.comments.resolve")}
                      className={"mdn-feedback-row-action"}
                      data-testid={"mdn-feedback-resolve"}
                      onClick={() => host.resolve(item.id)}
                    />
                    <Button
                      variant={"ghost"}
                      size={"xxs"}
                      iconOnly={true}
                      icon={<Icon name={"Trash"} size={"sm"} />}
                      aria-label={t.removeCommentN(item.n)}
                      title={t.removeComment}
                      className={"mdn-feedback-row-action mdn-feedback-remove"}
                      onClick={() => host.remove(item.id)}
                    />
                  </div>
                </li>
              ),
            )}
          </ol>) : (<div className={"mdn-feedback-empty"}>
            <span className={"mdn-feedback-empty-icon"} aria-hidden={"true"}>
              <Icon name={"Chat"} size={"md"} />
            </span>
            <p className={"mdn-feedback-empty-title"}>{selectedOnly
              ? uiMessage("feedback.comments.noMatching")
              : viewingResolved ? uiMessage("feedback.comments.noResolved") : t.noComments}</p>
            {!selectedOnly && !viewingResolved && (
              <p className={"mdn-feedback-empty-hint"}>
                {adding ? t.noCommentsEditorHint : t.noCommentsHint}
              </p>
            )}
          </div>)}
        <div className={"mdn-feedback-composer"}>
          <textarea
            rows={3}
            value={message}
            aria-label={t.messageLabel}
            placeholder={t.messagePlaceholder}
            onChange={(event) => {
              draft = event.target.value;
              setMessage(draft);
            }}
          />
          <div className={"mdn-feedback-actions"}>
            <Button
              variant={"ghost"}
              size={"sm"}
              iconOnly={true}
              icon={<Icon name={"Copy"} size={"sm"} />}
              aria-label={t.copyFeedback}
              title={t.copyFeedback}
              disabled={state.busy}
              onClick={() => host.copy(message)}
            />
            <Button
              variant={"primary"}
              size={"sm"}
              disabled={!state.canSend || state.busy || !hasContent}
              title={state.canSend && !hasContent ? uiMessage("feedback.send.empty") : undefined}
              data-testid={"mdn-feedback-send"}
              onClick={() => host.send(message)}
            >
              {t.send}
            </Button>
          </div>
        </div>
        <p className={"mdn-feedback-status"} role={"status"}>
          {state.status}
        </p>
      </section>
    </CdsIsland>
  );
}
export {
  FeedbackPanel,
  useUiText,
};
