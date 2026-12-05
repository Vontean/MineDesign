/**
 * 评论面板里的 @ 引用：正文的 @chip 展示与支持 @ 面板的编辑框。
 * DOM 与键盘交互共用 editor-host 的 mention-input（外壳评论框是同一份实现），这里只做 React 挂载。
 */
import { attachMentionInput, renderMentionText, type MentionInput } from "@minedesign/editor-host/mention-input";
import type { MentionCatalog, MentionRef } from "@minedesign/contracts/mentions";
import type { Dynamic } from "../runtime-types";
import { canvasShapeReact as React } from "../canvas/shape";
import { useUiLocale } from "../ui-locale.ts";

/** 评论正文：文字原样，`@名称` 显示为 chip。 */
export function MentionText({ text, refs, className }: { text: string; refs?: readonly MentionRef[]; className?: string }): Dynamic {
  const locale = useUiLocale();
  const element: { current: HTMLElement | null } = React.useRef(null);
  React.useLayoutEffect(() => {
    const node = element.current;
    if (node) node.replaceChildren(renderMentionText(node.ownerDocument, text, refs ?? []));
  }, [text, refs, locale]);
  return React.createElement("p", { className, ref: element });
}

export interface MentionValue {
  text: string;
  refs: MentionRef[];
}

/** 可插入 @chip 的编辑框；内容只在挂载时写入一次，之后由输入框自己维护并经 onChange 报告。 */
export function MentionField({ text, refs, catalog, onChange, onKeyDown, label, testId, fieldRef }: {
  text: string;
  refs?: readonly MentionRef[];
  catalog?: MentionCatalog;
  onChange(value: MentionValue, field: HTMLElement): void;
  onKeyDown?(event: Dynamic): void;
  label: string;
  testId?: string;
  fieldRef?: { current: HTMLElement | null };
}): Dynamic {
  const element: { current: HTMLElement | null } = React.useRef(null);
  const input: { current: MentionInput | null } = React.useRef(null);
  const latest = React.useRef({ catalog, onChange });
  latest.current = { catalog, onChange };
  React.useLayoutEffect(() => {
    const field = element.current;
    if (!field) return;
    const mention = attachMentionInput({
      field,
      catalog: () => latest.current.catalog ?? null,
      onChange: () => latest.current.onChange(mention.value(), field),
    });
    mention.setValue(text, refs ?? []);
    input.current = mention;
    return () => {
      mention.dispose();
      input.current = null;
    };
  }, []);
  React.useEffect(() => input.current?.refresh(), [catalog]);
  return React.createElement("div", {
    ref: (node: HTMLElement | null) => {
      element.current = node;
      if (fieldRef) fieldRef.current = node;
    },
    className: "mdn-feedback-edit-field mdn-mention-field",
    contentEditable: "plaintext-only",
    suppressContentEditableWarning: true,
    role: "textbox",
    "aria-multiline": "true",
    "aria-label": label,
    "data-testid": testId,
    spellCheck: false,
    onKeyDown,
  });
}
