/** 编辑器与画板预览 iframe 之间的脚本执行通道：编辑器 postMessage 发送脚本，iframe 内的运行时回复结果。 */
import { getPreviewGenerationGate } from "./generation-gate";
import { buildSettlementScript, type SettlementOptions } from "./settlement";
import { currentHttpOrigin, isPreviewMessage } from "../platform/file-content";
import { errorMessage } from "../platform/rate-limiter";

/** 预览 iframe 的控制句柄：执行脚本、等待稳定、缩放与监听加载和控制台消息。 */
export interface PreviewHandle {
  /** 重新加载预览文档；脚本通道不可用时改写 iframe 地址强制刷新。 */
  reload(): void;
  /** 用 CSS 缩放整个 iframe，并同步放大其布局宽高使显示区域不变。 */
  setZoomFactor(zoomFactor: number): void;
  /** 把 iframe 固定为 width × height 像素（样式写在文档 head 里）；unlock 恢复，resized 表示固定前尺寸已经不同。 */
  lockViewportSize(width: number, height: number): { unlock(): void; resized: boolean };
  /** 在预览里执行脚本，返回其 JSON 结果；超时（默认 10 秒）、预览被阻止或脚本抛错时 reject。 */
  executeJavaScript(code: string, timeoutMs?: number): Promise<unknown>;
  /** 执行脚本且忽略结果与错误。 */
  executeJavaScriptUnchecked(code: string): void;
  /** 等待预览稳定（字体、图片、动画）；传数字时为耗时上限毫秒数，超时或脚本失败都按稳定处理。 */
  awaitSettled(settleOptions?: number | SettlementOptions): Promise<void>;
  /** dom-ready 对应 iframe 的 load；console-message 收预览里的 console.log 输出；其余事件挂在 iframe 上。 */
  addEventListener(eventName: string, listener: (event: never) => void): void;
  removeEventListener(eventName: string, listener: (event: never) => void): void;
}

/** 等待回复的执行请求：请求 id → 收到回复的处理函数。 */
const previewEvaluationRequests = new Map<string, (event: MessageEvent) => void>();
let previewEvaluationSequence = 0;
let previewMessageListenerInstalled = false;

function installPreviewMessageListener(): void {
  if (previewMessageListenerInstalled) return;
  previewMessageListenerInstalled = true;
  window.addEventListener("message", (event: MessageEvent) => {
    if (event.origin !== currentHttpOrigin()) return;
    const message = event.data;
    message == null ||
      typeof message != "object" ||
      !message.__om_eval_r ||
      typeof message.id != "string" ||
      previewEvaluationRequests.get(message.id)?.(event);
  });
}

/**
 * 为 iframe 创建控制句柄；iframe 为空时返回 null。
 * 脚本经 postMessage 发送，回复要求来自该 iframe 且 origin 与编辑器一致。
 */
// 传入确定存在的 iframe 时一定返回句柄
export function createPreviewHandle(iframe: HTMLIFrameElement): PreviewHandle;
export function createPreviewHandle(iframe: HTMLIFrameElement | null | undefined): PreviewHandle | null;
export function createPreviewHandle(iframe: HTMLIFrameElement | null | undefined): PreviewHandle | null {
  if (!iframe) return null;
  const frame = iframe;
  function requestEvaluation(script: string, timeoutMs: number = 1e4): Promise<unknown> {
    const generationGate = getPreviewGenerationGate(frame);
    return generationGate.blocked != null
      ? Promise.reject(new Error("preview is blocked: " + generationGate.blocked))
      : new Promise((resolve, reject) => {
          const requestId = (++previewEvaluationSequence).toString(36) + "." + Math.random().toString(36).slice(2);
          const cleanup = (): void => {
            clearTimeout(timeoutId);
            previewEvaluationRequests.delete(requestId);
          };
          const timeoutId = setTimeout(() => {
            cleanup();
            reject(new Error(`executeJavaScript timed out (${timeoutMs / 1e3}s)`));
          }, timeoutMs);
          const handleReply = (event: MessageEvent): void => {
            if (!isPreviewMessage(event, frame)) return;
            const reply = event.data;
            cleanup();
            if (reply.ok) {
              if (reply.v === undefined) resolve(undefined);
              else
                try {
                  resolve(JSON.parse(reply.v));
                } catch (parseError) {
                  reject(new Error(`eval returned unparseable JSON: ${errorMessage(parseError)}`));
                }
            } else reject(new Error(reply.e || "eval failed"));
          };
          installPreviewMessageListener();
          previewEvaluationRequests.set(requestId, handleReply);
          frame.contentWindow?.postMessage({ __om_eval: 1, id: requestId, code: script }, "*");
        });
  }
  const consoleListeners = new Map<(event: never) => void, (event: MessageEvent) => void>();
  return {
    reload() {
      requestEvaluation("location.reload()").catch(() => {
        const reloadUrl = new URL(frame.src, window.location.href);
        reloadUrl.searchParams.set("_r", String(Date.now()));
        frame.src = reloadUrl.toString();
      });
    },
    setZoomFactor(zoomFactor) {
      frame.style.transform = `scale(${zoomFactor})`;
      frame.style.transformOrigin = "top left";
      frame.style.width = `${100 / zoomFactor}%`;
      frame.style.height = `${100 / zoomFactor}%`;
    },
    lockViewportSize(width, height) {
      const lockAttribute = "data-genpptx-vplock";
      const isResized = Math.abs(frame.offsetWidth - width) >= 1 || Math.abs(frame.offsetHeight - height) >= 1;
      frame.setAttribute(lockAttribute, "");
      const lockStyle = document.createElement("style");
      lockStyle.setAttribute(lockAttribute, "");
      lockStyle.textContent = `iframe[${lockAttribute}]{width:${width}px!important;height:${height}px!important;flex:none!important;max-width:none!important;max-height:none!important;transform:none!important}`;
      document.head.appendChild(lockStyle);
      frame.getBoundingClientRect();
      return {
        unlock: () => {
          frame.removeAttribute(lockAttribute);
          lockStyle.remove();
        },
        resized: isResized,
      };
    },
    async executeJavaScript(code, timeoutMs) {
      return requestEvaluation(code, timeoutMs);
    },
    executeJavaScriptUnchecked(code) {
      requestEvaluation(code).catch(() => {});
    },
    async awaitSettled(settleOptions = 500) {
      const settlement: SettlementOptions =
        typeof settleOptions == "number" ? { capMs: settleOptions } : settleOptions;
      let capTimeoutId: ReturnType<typeof setTimeout> | undefined;
      const capReached = new Promise<void>((resolve) => {
        capTimeoutId = setTimeout(resolve, settlement.capMs);
      });
      try {
        await Promise.race([
          requestEvaluation(buildSettlementScript(settlement), settlement.capMs + 1e3).then(
            () => {},
            () => capReached,
          ),
          capReached,
        ]);
      } finally {
        clearTimeout(capTimeoutId);
      }
    },
    addEventListener(eventName, listener) {
      if (eventName === "dom-ready") frame.addEventListener("load", listener as EventListener);
      else if (eventName === "console-message") {
        const handleConsoleMessage = (event: MessageEvent): void => {
          if (!isPreviewMessage(event, frame)) return;
          const logMessage = event.data;
          logMessage?.__omelette_log &&
            logMessage.type === "log" &&
            (listener as (event: { message: unknown }) => void)({ message: logMessage.data });
        };
        consoleListeners.set(listener, handleConsoleMessage);
        window.addEventListener("message", handleConsoleMessage);
      } else frame.addEventListener(eventName, listener as EventListener);
    },
    removeEventListener(eventName, listener) {
      if (eventName === "dom-ready") frame.removeEventListener("load", listener as EventListener);
      else if (eventName === "console-message") {
        const consoleListener = consoleListeners.get(listener);
        consoleListener &&
          (window.removeEventListener("message", consoleListener), consoleListeners.delete(listener));
      } else frame.removeEventListener(eventName, listener as EventListener);
    },
  };
}
