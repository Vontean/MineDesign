import { isMediaFile } from "./media-files";

/** 编辑器发出的剪贴板事件：复制/剪切键，或带文件的粘贴。 */
interface ClipboardEmitEvent {
  type: "clipboardKey" | "filePaste";
  key?: "c" | "x" | "v";
  text?: string;
  files?: File[];
  stamp?: string;
  mark?: boolean;
  foreignArtboards?: number;
}
/** 解码后的编辑器剪贴板标记。 */
interface ClipboardMarker {
  stamp: string | null;
  foreignArtboards: number;
}
/** 剪贴板 HTML 里内嵌标记的 JSON 结构；字段来自本文件写入的载荷。 */
interface ClipboardPayload {
  appifact?: number;
  kind?: string;
  data?: {
    stamp?: unknown;
    artboards?: unknown;
    annotations?: unknown;
  };
}

interface ClipboardOptions {
  overlayRoot(): HTMLElement;
  canHandle(): boolean;
  isReadOnly(): boolean;
  selection(): { templateIds: (number | string)[]; componentName: string | null };
  findInstances(templateId: number | string, componentName: string | null): Element[];
  emit(event: ClipboardEmitEvent): void;
}

export function createPickerClipboard(options: ClipboardOptions) {
  let pasteResetTimer: ReturnType<typeof setTimeout> | undefined;
  let lastClipboardEventAt = 0;
  let clipboardSink: HTMLTextAreaElement | null = null;
  let clipboardPreviousFocus: Element | null = null;
  function createClipboardSink(
    this: unknown,
    ..._unusedArgs: unknown[]
  ): void {
    removeClipboardSink();
    clipboardPreviousFocus = document.activeElement;
    clipboardSink = document.createElement("textarea");
    clipboardSink.setAttribute("data-dc-editor-copy-sink", "");
    clipboardSink.setAttribute("aria-hidden", "true");
    clipboardSink.value = " ";
    clipboardSink.style.cssText =
      "position:fixed;left:0;top:0;width:1px;height:1px;opacity:0;pointer-events:none;border:0;padding:0";
    options.overlayRoot().appendChild(clipboardSink);
    try {
      clipboardSink.focus({
        preventScroll: true,
      });
      clipboardSink.select();
    } catch {}
    setTimeout(removeClipboardSink, 0);
  }
  function removeClipboardSink(
    this: unknown,
    ..._unusedArgs: unknown[]
  ): void {
    if (clipboardSink) {
      const clipboardElement = clipboardSink;
      const previousFocus = clipboardPreviousFocus;
      clipboardSink = null;
      clipboardPreviousFocus = null;
      clipboardElement.remove();
      if (
        previousFocus &&
        previousFocus !== document.body &&
        previousFocus.isConnected &&
        "focus" in previousFocus && typeof previousFocus.focus === "function"
      )
        try {
          previousFocus.focus({
            preventScroll: true,
          });
        } catch {}
    }
  }
  var clipboardDataAttribute = "data-appifact-object";
  var clipboardMarkerPattern = /data-appifact-object="([A-Za-z0-9+\/=]+)"/;
  var maxClipboardHtmlSize = 34 * 1024 * 1024;
  function shouldHandleClipboard(
    this: unknown,
    clipboardEvent: ClipboardEvent,
    ..._unusedArgs: unknown[]
  ): boolean {
    if (!clipboardEvent.isTrusted || !options.canHandle()) return false;
    // 保持原实现：预览内事件目标通常是 HTML 元素；非 HTML 元素读取 isContentEditable 得到 undefined，与原来一致。
    var eventTarget = clipboardEvent.target as HTMLElement | null;
    return eventTarget && eventTarget === clipboardSink
      ? true
      : !(
          eventTarget &&
          (eventTarget.tagName === "INPUT" ||
            eventTarget.tagName === "TEXTAREA" ||
            eventTarget.tagName === "SELECT" ||
            eventTarget.isContentEditable)
        );
  }
  function selectionClipboardText(
    this: unknown,
    ..._unusedArgs: unknown[]
  ): string {
    const { templateIds, componentName } = options.selection();
    for (
      var labels: string[] = [], templateIndex = 0;
      templateIndex < templateIds.length && labels.length < 200;
      templateIndex++
    )
      for (
        var instances = options.findInstances(
            templateIds[templateIndex],
            componentName,
          ),
          instanceIndex = 0;
        instanceIndex < instances.length;
        instanceIndex++
      ) {
        // 保持原实现：模板实例是组件渲染出的元素；非 HTML 元素读取 innerText 得到 undefined，继续走 getAttribute。
        var instanceElement = instances[instanceIndex] as HTMLElement;
        var instanceText = (
          instanceElement.innerText ||
          instanceElement.getAttribute("alt") ||
          instanceElement.getAttribute("aria-label") ||
          instanceElement.getAttribute("title") ||
          ""
        ).trim();
        if (instanceText) {
          labels.push(instanceText);
        }
      }
    return labels
      .join(
        `
  `,
      )
      .slice(0, 2e4);
  }
  function onEditorCopyCut(
    this: unknown,
    event: ClipboardEvent,
    ..._unusedArgs: unknown[]
  ): void {
    var clipboardWasFocused =
      clipboardSink !== null && event.target === clipboardSink;
    if (
      !shouldHandleClipboard(event) ||
      options.selection().templateIds.length === 0 ||
      (event.type === "cut" && options.isReadOnly())
    ) {
      if (clipboardWasFocused) {
        event.preventDefault();
      }
      return;
    }
    var clipboardAction: "c" | "x" = event.type === "cut" ? "x" : "c";
    var clipboardStamp: string | null =
      Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
    var clipboardText = selectionClipboardText() || " ";
    try {
      var encodedData = btoa(
        unescape(
          encodeURIComponent(
            JSON.stringify({
              appifact: 1,
              kind: "design-elements",
              data: {
                stamp: clipboardStamp,
              },
            }),
          ),
        ),
      );
      // 运行时保证：copy/cut 事件由浏览器在预览文档内派发，必然带 clipboardData。
      event.clipboardData!.setData("text/plain", clipboardText);
      event.clipboardData!.setData(
        "text/html",
        "<span " +
          clipboardDataAttribute +
          '="' +
          encodedData +
          '">' +
          clipboardText
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;") +
          "</span>",
      );
      event.preventDefault();
      event.stopPropagation();
    } catch {
      clipboardStamp = null;
      if (clipboardWasFocused) {
        event.preventDefault();
      }
    }
    if (clipboardStamp) {
      options.emit({
        type: "clipboardKey",
        key: clipboardAction,
        stamp: clipboardStamp,
        text: clipboardText,
        mark: Date.now() - lastClipboardEventAt < 1e3,
      });
    }
    lastClipboardEventAt = 0;
  }
  function decodeEditorClipboard(
    this: unknown,
    clipboardData: DataTransfer,
    ..._unusedArgs: unknown[]
  ): ClipboardMarker | null {
    try {
      var htmlText = clipboardData.getData("text/html") || "";
      var markerMatch =
        htmlText.length > maxClipboardHtmlSize ? null : clipboardMarkerPattern.exec(htmlText);
      if (!markerMatch) return null;
      var decodedPayload: ClipboardPayload = JSON.parse(
        new TextDecoder().decode(
          Uint8Array.from(
            atob(markerMatch[1]),
            function (
              this: unknown,
              byte: string,
              ..._unusedNestedArgs: unknown[]
            ): number {
              return byte.charCodeAt(0);
            },
          ),
        ),
      );
      if (
        !decodedPayload ||
        decodedPayload.appifact !== 1 ||
        (decodedPayload.kind !== "design-elements" &&
          decodedPayload.kind !== "design-artboards") ||
        !decodedPayload.data
      )
        return null;
      var stamp = decodedPayload.data.stamp;
      var validStamp =
        typeof stamp == "string" && stamp.length > 0 && stamp.length <= 64
          ? stamp
          : null;
      var foreignArtboardCount =
        decodedPayload.kind === "design-artboards"
          ? Math.min(
              [decodedPayload.data.artboards, decodedPayload.data.annotations].reduce(function (
                this: unknown,
                totalCount: number,
                payloadEntries: unknown,
                ..._unusedNestedArgs: unknown[]
              ): number {
                return (
                  totalCount + (Array.isArray(payloadEntries) ? payloadEntries.length : 0)
                );
              }, 0),
              999,
            )
          : 0;
      return validStamp || foreignArtboardCount > 0
        ? {
            stamp: validStamp,
            foreignArtboards: foreignArtboardCount,
          }
        : null;
    } catch {
      return null;
    }
  }
  function onEditorPaste(
    this: unknown,
    event: ClipboardEvent,
    ..._unusedArgs: unknown[]
  ): void {
    if (shouldHandleClipboard(event) && (cancelPendingPaste(), !options.isReadOnly())) {
      for (
        var clipboardData: DataTransfer | null = event.clipboardData,
          files: File[] = [],
          mediaFileCount = 0,
          fileIndex = 0;
        clipboardData && clipboardData.files && fileIndex < clipboardData.files.length;
        fileIndex++
      ) {
        files.push(clipboardData.files[fileIndex]);
        if (isMediaFile(clipboardData.files[fileIndex].type, clipboardData.files[fileIndex].name)) {
          mediaFileCount++;
        }
      }
      var plainText = clipboardData
        ? String(clipboardData.getData("text/plain") || "")
        : "";
      var decodedSelection = clipboardData ? decodeEditorClipboard(clipboardData) : null;
      event.preventDefault();
      event.stopPropagation();
      var pastePayload: ClipboardEmitEvent = mediaFileCount
        ? {
            type: "filePaste",
            files: files,
            text: plainText,
          }
        : {
            type: "clipboardKey",
            key: "v",
            text: plainText,
          };
      if (decodedSelection && decodedSelection.stamp) {
        pastePayload.stamp = decodedSelection.stamp;
      }
      if (decodedSelection && decodedSelection.foreignArtboards > 0) {
        pastePayload.foreignArtboards = decodedSelection.foreignArtboards;
      }
      options.emit(pastePayload);
    }
  }

  function prepareCopyOrCut() {
    lastClipboardEventAt = Date.now();
    createClipboardSink();
  }

  function cancelPendingPaste() {
    clearTimeout(pasteResetTimer);
  }

  function schedulePasteFallback() {
    cancelPendingPaste();
    pasteResetTimer = setTimeout(() => {
      options.emit({ type: "clipboardKey", key: "v" });
    }, 100);
  }

  return { prepareCopyOrCut, schedulePasteFallback, cancelPendingPaste, onEditorCopyCut, onEditorPaste };
}
