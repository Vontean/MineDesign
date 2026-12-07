import { uiMessage } from '@minedesign/contracts/ui-messages';
/** Restored application module; prepare first, initialize in original order. */
/** 文字编辑的列表状态；tid 为 null 表示没有定位到元素。 */
export interface TextEditListState {
  tid: number | null;
  plain: boolean;
  ul: boolean;
  ol: boolean;
}
/** normalize 的输入：picker 消息里的字段可能缺失或类型不确定。 */
export interface TextEditListStateInput {
  readonly active?: unknown;
  readonly plain?: unknown;
  readonly tid?: unknown;
  readonly formats?: { readonly ul?: unknown; readonly ol?: unknown };
  readonly ul?: unknown;
  readonly ol?: unknown;
}
/** 列表状态比较只读取这四个字段。 */
interface TextEditListStateComparison {
  readonly tid?: unknown;
  readonly plain?: unknown;
  readonly ul?: unknown;
  readonly ol?: unknown;
}
/** 列表编辑前后的可比较快照，字段与撤销栈、模板和待提交属性对应。 */
interface TextEditListSnapshot {
  readonly undoLength: number;
  readonly template: string;
  readonly pendingScript: unknown;
  readonly pendingProps: unknown;
  readonly pendingPropsJson: string;
}
/** 列表面板读取的状态形状。 */
export interface TextListState {
  value: string;
  mixed: boolean;
  live: boolean;
  off: string | null;
}

function getTextListKind(element: Element): "none" | "number" | "bullet" {
  if (!element) return "none";
  let value: string = element.tagName.toLowerCase(),
    listElement: Element | null =
      value === "ul" || value === "ol"
        ? element
        : value === "li"
          ? element.parentElement
          : element.children.length === 1 &&
              /^(ul|ol)$/i.test(element.children[0].tagName)
            ? element.children[0]
            : null;
  return listElement == null
    ? "none"
    : listElement.tagName.toLowerCase() === "ol"
      ? "number"
      : "bullet";
}
function listKindToTag(
  listKind?: string,
  fallbackKind?: string,
): string | null {
  return listKind === "number"
    ? "ol"
    : listKind === "bullet"
      ? "ul"
      : fallbackKind === "number"
        ? "ol"
        : fallbackKind === "bullet"
          ? "ul"
          : null;
}
function normalizeTextEditListState(
  state: TextEditListStateInput,
): TextEditListState | null {
  if (state.active !== true) return null;
  let value: boolean = state.plain === true;
  return {
    // Number.isInteger 已保证这里的值是非 NaN 的整数。
    tid: Number.isInteger(state.tid) ? (state.tid as number) : null,
    plain: value,
    ul: !value && state.formats?.ul === true,
    ol: !value && state.formats?.ol === true,
  };
}
function createPendingTextListCounter(): {
  begin(hasPending?: boolean): () => void;
  pending(): boolean;
} {
  let index = 0;
  return {
    begin: (hasPending?: boolean): (() => void) => {
      let value: number = hasPending ? 1 : 0;
      index += value;
      return (): void => {
        index -= value;
      };
    },
    pending: (): boolean => index > 0,
  };
}
function sameTextEditListState(
  firstState?: TextEditListStateComparison | null,
  secondState?: TextEditListStateComparison | null,
): boolean {
  return (
    firstState === secondState ||
    (firstState !== null &&
      secondState !== null &&
      // 保持原实现：缺失时与原来一样抛错。
      firstState!.tid === secondState!.tid &&
// 保持原实现：缺失时与原来一样抛错。
      firstState!.plain === secondState!.plain &&
      firstState!.ul === secondState!.ul &&
      firstState!.ol === secondState!.ol)
  );
}
function resolveTextListState(
  items: string[],
  candidate?: unknown,
  transactionId?: number,
  editingMode?: boolean,
): TextListState {
  let matchedState: TextEditListStateInput | null =
      candidate !== null && transactionId !== undefined &&
      // 保持原实现：调用方传入 picker 状态对象；缺失时与原来一样抛错。
      (candidate as TextEditListStateInput).tid === transactionId
// 保持原实现：运行时值形状由上方判断或调用方保证，断言不改变行为。
        ? (candidate as TextEditListStateInput)
        : null,
    activeList: TextEditListStateInput | null =
      matchedState !== null && !matchedState.plain ? matchedState : null,
    listKind: string = activeList
      ? activeList.ol
        ? "number"
        : activeList.ul
          ? "bullet"
          : "none"
      : (items[0] ?? "none"),
    isMixed: boolean =
      activeList === null &&
      items.some((item: string): boolean => item !== items[0]),
    disabledReason: string | null =
      items.length !== 1
        ? uiMessage("inspector.listState.makeListsOneTextAt")
        : matchedState?.plain
          ? uiMessage("inspector.listState.thisTextIsBoundTo")
          : activeList === null && !editingMode
            ? uiMessage("inspector.listState.thisTextIsNotEditable")
            : null;
  return {
    value: listKind,
    mixed: isMixed,
    live: activeList !== null,
    off: disabledReason,
  };
}
function classifyTextListEdit(
  beforeState: TextEditListSnapshot | null,
  afterState: TextEditListSnapshot | null,
): "applied" | "refused" {
  return beforeState === null || afterState === null
    ? "refused"
    : beforeState.undoLength !== afterState.undoLength ||
        beforeState.template !== afterState.template ||
        beforeState.pendingScript !== afterState.pendingScript ||
        beforeState.pendingProps !== afterState.pendingProps ||
        beforeState.pendingPropsJson !== afterState.pendingPropsJson
      ? "applied"
      : "refused";
}
function isSuccessfulTextListEdit(
  status?: string,
  hasOptions?: boolean,
): boolean {
  return status === "applied" || (status === "none" && !hasOptions);
}
export {
  classifyTextListEdit,
  createPendingTextListCounter,
  getTextListKind,
  isSuccessfulTextListEdit,
  listKindToTag,
  normalizeTextEditListState,
  resolveTextListState,
  sameTextEditListState,
};
