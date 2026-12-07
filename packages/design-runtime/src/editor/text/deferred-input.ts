/** Restored application module; prepare first, initialize in original order. */
/** 延迟文字输入的接收端；具体实现由文字编辑入口提供。 */
interface DeferredTextSink {
  key(text: string): void;
  drop(fromKeys: boolean): void;
}

/** 正在收集的打字状态；keys 为真时监听键盘，sink 为真时接收文本。 */
interface DeferredTextInputState {
  token: number;
  typed: string;
  sink?: DeferredTextSink | null;
  keys: boolean;
  timer: ReturnType<typeof setTimeout>;
  at: number;
}

let TextDeferredInputTokenTypedSinkConfig: DeferredTextInputState | null = null;
let TextDeferredInputConstant = 0;
const TextDeferredInputHandler: () => void = (): void => finishDeferredTextInput("keys");
const finishDeferredTextEdit: () => void = (): void => finishDeferredTextInput("edit");
const TextDeferredInputNow: (event?: Event) => void = (event?: Event): void => {
  TextDeferredInputTokenTypedSinkConfig?.keys &&
    (event?.timeStamp ?? performance.now()) -
      TextDeferredInputTokenTypedSinkConfig.at >
      500 &&
    finishDeferredTextEdit();
};
const isEditableHtmlElement = (
  node: Node | EventTarget | null,
): node is HTMLElement =>
  node != null && "tagName" in node && "isContentEditable" in node;
function eventTargetsInput(event: KeyboardEvent): boolean {
  let value: EventTarget | null = event.composedPath?.()[0] ?? event.target;
  return (
    isEditableHtmlElement(value) &&
    (value.tagName === "INPUT" ||
      value.tagName === "TEXTAREA" ||
      value.tagName === "SELECT" ||
      value.isContentEditable === true)
  );
}
function removeDeferredTextListeners(): void {
  // keydown 事件名保证监听器收到 KeyboardEvent。
  window.removeEventListener(
    "keydown",
// 保持原实现：运行时值形状由上方判断或调用方保证，断言不改变行为。
    collectDeferredTypedText as EventListener,
    true,
  );
  window.removeEventListener(
    "pointerdown",
    TextDeferredInputNow,
    true,
  );
}
function collectDeferredTypedText(event: KeyboardEvent): void {
  let value: string = event.key ?? "";
  if (
    !TextDeferredInputTokenTypedSinkConfig?.keys ||
    !value ||
    event.isComposing ||
    value === "Shift" ||
    value === "Alt" ||
    value === "AltGraph" ||
    value === "Meta" ||
    value === "Control" ||
    value === "CapsLock"
  )
    return;
  let isAltGraph: boolean = event.getModifierState?.("AltGraph") === true;
  if (
    ((event.metaKey || event.ctrlKey) && !isAltGraph) ||
    value === "Escape" ||
    eventTargetsInput(event)
  ) {
    finishDeferredTextEdit();
    return;
  }
  if (event.altKey && !isAltGraph && /^[a-z0-9]$/i.test(value)) return;
  let typedKey: string = value === "Backspace" ? "" : value;
  (typedKey.length > 1 && typedKey !== "Enter" && typedKey !== "Delete") ||
    (event.preventDefault(),
    event.stopImmediatePropagation(),
    !(typedKey.length > 1 || event.repeat) &&
      ((TextDeferredInputTokenTypedSinkConfig.typed = typedKey
        ? TextDeferredInputTokenTypedSinkConfig.typed + typedKey
        : TextDeferredInputTokenTypedSinkConfig.typed.slice(0, -1)),
      TextDeferredInputTokenTypedSinkConfig.sink?.key(typedKey)));
}
function beginDeferredTextInput(): number | null {
  return TextDeferredInputTokenTypedSinkConfig?.keys
    ? null
    : (TextDeferredInputTokenTypedSinkConfig &&
        finishDeferredTextInput("edit"),
      // keydown 事件名保证监听器收到 KeyboardEvent。
      window.addEventListener(
        "keydown",
// 保持原实现：运行时值形状由上方判断或调用方保证，断言不改变行为。
        collectDeferredTypedText as EventListener,
        true,
      ),
      window.addEventListener(
        "pointerdown",
        TextDeferredInputNow,
        true,
      ),
      (TextDeferredInputTokenTypedSinkConfig = {
        token: ++TextDeferredInputConstant,
        typed: "",
        sink: null,
        keys: true,
        timer: setTimeout(TextDeferredInputHandler, 3e3),
        at: performance.now(),
      }),
      TextDeferredInputTokenTypedSinkConfig.token);
}
function hasDeferredTextSink(): boolean {
  return TextDeferredInputTokenTypedSinkConfig?.sink != null;
}
function cancelDeferredTextSink(): void {
  hasDeferredTextSink() && finishDeferredTextInput("edit");
}
function attachDeferredTextSink(
  token?: unknown,
  sink?: DeferredTextSink,
): { typed: string; until: number } | null {
  // 保持原实现：token 与当前 token 相等时配置必然存在；缺失时与原来一样抛错。
  return TextDeferredInputTokenTypedSinkConfig?.token !== token
    ? null
// 保持原实现：缺失时与原来一样抛错。
    : (clearTimeout(TextDeferredInputTokenTypedSinkConfig!.timer),
      (TextDeferredInputTokenTypedSinkConfig!.sink = sink),
      (TextDeferredInputTokenTypedSinkConfig!.timer = setTimeout(
        finishDeferredTextEdit,
        2100,
      )),
      {
// 保持原实现：缺失时与原来一样抛错。
        typed: TextDeferredInputTokenTypedSinkConfig!.typed,
        until: Date.now() + 2e3,
      });
}
function resetDeferredTextPointer(): void {
  TextDeferredInputNow();
}
function finishDeferredTextInput(
  reason?: string,
  expectedToken?: unknown,
): void {
  if (
    !TextDeferredInputTokenTypedSinkConfig ||
    (expectedToken !== undefined &&
      TextDeferredInputTokenTypedSinkConfig.token !== expectedToken) ||
    (reason === "opened" && !TextDeferredInputTokenTypedSinkConfig.sink)
  )
    return;
  let { sink: value, keys: hasKeys } =
    TextDeferredInputTokenTypedSinkConfig;
  hasKeys && removeDeferredTextListeners();
  if (reason === "keys" && !value) {
    hasKeys &&
      (clearTimeout(TextDeferredInputTokenTypedSinkConfig.timer),
      (TextDeferredInputTokenTypedSinkConfig.keys = false),
      (TextDeferredInputTokenTypedSinkConfig.typed = ""));
    return;
  }
  clearTimeout(TextDeferredInputTokenTypedSinkConfig.timer);
  TextDeferredInputTokenTypedSinkConfig = null;
  reason !== "opened" && value?.drop(reason === "keys");
}
export {
  attachDeferredTextSink,
  beginDeferredTextInput,
  cancelDeferredTextSink,
  collectDeferredTypedText,
  eventTargetsInput,
  finishDeferredTextInput,
  hasDeferredTextSink,
  removeDeferredTextListeners,
  resetDeferredTextPointer,
  TextDeferredInputConstant,
  TextDeferredInputHandler,
  finishDeferredTextEdit,
  isEditableHtmlElement,
  TextDeferredInputNow,
  TextDeferredInputTokenTypedSinkConfig,
};
