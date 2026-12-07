/** Restored injected script; compiled as an isolated IIFE before insertion into a preview. */
/** 造 TrustedHTML 的最小策略接口；TS 内置库不含 Trusted Types 声明。 */
interface TrustedHtmlPolicy {
  createHTML(input: string, ...args: unknown[]): string;
}
/** 宿主投递给注入脚本的文档消息：doc 是整页 HTML，parts/urls 是分片。 */
interface PreviewDocMessage {
  __dc_doc?: number;
  doc?: unknown;
  parts?: Record<string, unknown>;
  urls?: Record<string, unknown>;
}
(function (): void {
  "use strict";

  var parent = window.parent;
  if (!parent || parent === window) return;
  /* Authored script CAN run between write steps, in this realm (when the head loads its runtime by URL the parser instead
   * buffers every later chunk behind that fetch and runs them after the writer has closed: stricter, same order). So:
   * strict mode throughout (a sloppy step would be reachable through Function#caller from script running inside its write); everything a step touches is captured HERE, before the
   * first authored byte, and used only through these locals - no step evaluates a property an authored script could have
   * redefined (MessageChannel#port2, MessagePort#postMessage/onmessage, Array.prototype indices, String, ...); a step that
   * finds the parser already ended writes nothing more (a write then would re-open the document and parse the remaining
   * chunks as a fresh one); a finished writer holds no native and answers nothing. */
  var value_doc: Document | null = document,
    prototype: Document = Document.prototype,
    open: Document["open"] | null = prototype.open,
    write: Document["write"] | null = prototype.write,
    close: Document["close"] | null = prototype.close,
    applyMethod: typeof Reflect.apply | null = Reflect.apply,
    value_Str: StringConstructor | null = String;
  // 运行时保证：Document.prototype 一定带 readyState 访问器，描述符与 getter 都存在。
  var get: (() => DocumentReadyState) | null = Object.getOwnPropertyDescriptor(
    prototype,
    "readyState",
  )!.get!;
  /* every chunk is written as TrustedHTML minted by the loader's own policy: a write of TrustedHTML never consults the realm's
   * 'default' policy, which an authored script could otherwise register (and switch enforcement on with a <meta> CSP) to
   * rewrite the remaining chunks on their way into the parser */
  var value_mint: ((html: string) => string) | null = null;
  try {
    if (
      window.trustedTypes &&
      window.trustedTypes.createPolicy
    ) {
      var value_policy: TrustedHtmlPolicy = window.trustedTypes.createPolicy(
        "dc-boot#" + Math.random().toString(36).slice(2),
        {
          createHTML: function (
            this: unknown,
            html: string,
            ..._extraArguments: unknown[]
          ): string {
            return html;
          },
        },
      );
      value_mint = function (
        this: unknown,
        html: string,
        ..._policyArgs: unknown[]
      ): string {
        return value_policy.createHTML(html);
      };
    }
  } catch (value_e: unknown) {
    value_mint = null;
  }
  var value_ch = new MessageChannel(),
    receivePort: MessagePort | null = value_ch.port1,
    sendPort: MessagePort | null = value_ch.port2,
    postMessage: typeof MessagePort.prototype.postMessage | null = MessagePort.prototype.postMessage,
    closePort: typeof MessagePort.prototype.close | null = MessagePort.prototype.close;
  var value_fail: ((html?: unknown) => void) | null = function (
    this: unknown,
    html?: unknown,
    ..._normalizeArgs: unknown[]
  ): void {
    var text = "boot failed";
    try {
      // 运行时保证：清理发生在整段写入之后，这里 value_Str 仍是捕获的 String。
      text = value_Str!(html);
    } catch (value_e: unknown) {}
    try {
      parent.postMessage(
        {
          __dc_boot_failed: 1,
          e: text,
        },
        "*",
      );
    } catch (value_e: unknown) {}
  };
  var value_writeDoc: ((html: string) => void) | null = function (
    this: unknown,
    html: string,
    ..._writeArgs: unknown[]
  ): void {
    var value_re = /<\/script[^>]*>/gi,
      items: string[] | null = [],
      index = 0;
    while (value_re.exec(html) !== null) {
      items.push(html.slice(index, value_re.lastIndex));
      index = value_re.lastIndex;
    }
    items.push(html.slice(index));
    if (value_mint) {
      for (var chunkIndex = 0; chunkIndex < items.length; chunkIndex += 1)
        items[chunkIndex] = value_mint(items[chunkIndex]);
    }
    var nextChunkIndex = 0,
      length = items.length,
      value_closed = false;
    var onmessage: () => void = function (
      this: unknown,
      ..._pumpArgs: unknown[]
    ): void {
      if (value_closed || nextChunkIndex >= length) return;
      // 运行时保证：清理在本回调末尾才把 items 置 null，触发时仍是字符串数组。
      var value_chunk = items![nextChunkIndex];
      nextChunkIndex += 1;
      try {
        /* window.stop() or a navigation start ended the parser between steps (or an authored document.close did):
         * another write would re-open the document and parse the rest as a fresh one - stop instead */
        // 运行时保证：这些捕获的原生引用只在调用栈末尾的清理里置 null，此处仍是原函数与原文档。
        if (nextChunkIndex > 1 && applyMethod!(get!, value_doc!, []) !== "loading")
          throw "the document was closed before it was fully written";
        applyMethod!(write!, value_doc!, [value_chunk]);
        if (nextChunkIndex < length) {
          applyMethod!(postMessage!, sendPort!, [0]);
          return;
        }
        value_closed = true;
        applyMethod!(closePort!, receivePort!, []);
        applyMethod!(close!, value_doc!, []);
      } catch (value_err: unknown) {
        value_closed = true;
        try {
          applyMethod!(closePort!, receivePort!, []);
        } catch (value_e: unknown) {}
        value_fail!(value_err);
      }
      open =
        write =
        close =
        get =
        postMessage =
        closePort =
        applyMethod =
        value_Str =
        value_fail =
        value_mint =
        items =
        receivePort =
        sendPort =
        value_doc =
          null;
    };
    // 运行时保证：本回调下一步就调用 onmessage，清理尚未执行，这些引用仍非空。
    receivePort!.onmessage = onmessage;
    applyMethod!(open!, value_doc!, []);
    onmessage();
  };
  var value_onDoc: (event: MessageEvent) => void = function (
    this: unknown,
    event: MessageEvent,
    ..._messageArgs: unknown[]
  ): void {
    if (event.source !== parent) return;
    var data: PreviewDocMessage = event.data;
    if (!data || data.__dc_doc !== 1 || typeof data.doc !== "string") return;
    // 运行时保证：message 监听注册与移除使用同一回调，消息事件就是 MessageEvent。
    window.removeEventListener("message", value_onDoc as EventListener);
    var value_parts: Record<string, unknown> =
      data.parts && typeof data.parts === "object"
        ? // 运行时保证：上一行的 typeof 已确认 parts 是对象。
          (data.parts as Record<string, unknown>)
        : {};
    /* script parts the host minted a page URL for (part-blobs.ts partScriptUrls): project path to blob: URL */
    var __dcPartUrls: Record<string, string> = {},
      value_given: Record<string, unknown> =
        data.urls && typeof data.urls === "object"
          ? // 运行时保证：上一行的 typeof 已确认 urls 是对象。
            (data.urls as Record<string, unknown>)
          : {};
    for (var value_k in value_given) {
      if (
        Object.prototype.hasOwnProperty.call(
          value_given,
          value_k,
        ) &&
        // 运行时保证：上一行的 typeof 已确认该键对应的值是字符串。
        typeof value_given[value_k] === "string" &&
        (value_given[value_k] as string).indexOf("blob:") === 0
      )
        // 运行时保证：同一个 typeof 检查此时仍成立，值是字符串。
        __dcPartUrls[value_k] = value_given[value_k] as string;
    }
    window.__dcPartUrls = __dcPartUrls;
    var value_ids = Object.keys(value_parts);
    Promise.all(
      value_ids.map(function (
        this: unknown,
        key: string,
        ..._lookupArgs: unknown[]
      ): string | Promise<string> {
        var value_b = value_parts[key];
        return value_b instanceof Blob ? value_b.text() : String(value_b);
      }),
    )
      .then(function (
        this: unknown,
        parts: string[],
        ..._partsArgs: unknown[]
      ): void {
        var __dcParts: Record<string, string> = {},
          __dcPartBlobs: Record<string, Blob> = {};
        for (var index = 0; index < value_ids.length; index += 1) {
          __dcParts[value_ids[index]] = parts[index];
          if (
            value_ids[index].indexOf("file:") === 0 &&
            value_parts[value_ids[index]] instanceof Blob
          )
            __dcPartBlobs[value_ids[index].slice(5)] =
              // 运行时保证：上一行的 instanceof 已确认该键值是 Blob。
              value_parts[value_ids[index]] as Blob;
        }
        window.__dcParts = __dcParts;
        window.__dcPartBlobs = __dcPartBlobs;
        // 运行时保证：上面 typeof 已确认 doc 是字符串，这里沿用同一份消息数据。
        value_writeDoc!(data.doc as string);
      })
      .then(null, value_fail!);
  };
  // 运行时保证：message 监听注册与移除使用同一回调，消息事件就是 MessageEvent。
  window.addEventListener("message", value_onDoc as EventListener);
})();
