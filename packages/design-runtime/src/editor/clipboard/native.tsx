/** Restored application module; prepare first, initialize in original order. */
import { load_react } from "../../dependencies";
import { toModuleNamespace } from "../../module-helpers";

interface ClipboardMirror {
  kind: string;
  data: Record<string, unknown>;
}
interface ClipboardObjectPayload {
  data: Record<string, unknown>;
  text: string;
}
interface ClipboardWrittenObject {
  kind: string;
  data: Record<string, unknown>;
  text: string;
}
interface ClipboardReadObject {
  kind: string;
  data: Record<string, unknown>;
}

var reactClipboardNative: typeof import("react");
var ClipboardNativeAlias: ClipboardMirror | undefined;
const ClipboardNativeObservedElements: WeakSet<object> = new WeakSet();
const AppifactObjectAttribute = "data-appifact-object";
const clipboardObjectAttributePattern: RegExp = new RegExp(
  AppifactObjectAttribute + '="([A-Za-z0-9+/=]+)"',
);
var ClipboardNativeResolvedValue: ClipboardWrittenObject | undefined;
function setClipboardMirror(mirror?: ClipboardMirror): void {
  ClipboardNativeAlias = mirror;
  if (mirror === undefined || ClipboardNativeObservedElements.has(document))
    return;
  ClipboardNativeObservedElements.add(document);
  let clearMirror = (): void => setClipboardMirror(undefined);
  document.addEventListener("copy", clearMirror, true);
  document.addEventListener("cut", clearMirror, true);
  window.addEventListener("blur", clearMirror);
}
async function writeClipboardText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    setClipboardMirror(undefined);
    return true;
  } catch {}
  try {
    let textarea: HTMLTextAreaElement = document.createElement("textarea");
    textarea.value = text;
    textarea.style.position = "fixed";
    textarea.style.opacity = "0";
    document.body.appendChild(textarea);
    textarea.select();
    let didCopy: boolean = document.execCommand("copy");
    textarea.remove();
    return didCopy;
  } catch {
    return false;
  }
}
function encodeClipboardUtf8(plainText: string): string {
  let bytes = new TextEncoder().encode(plainText),
    text = "";
  for (let index = 0; index < bytes.length; index += 32768)
    text += String.fromCharCode(...bytes.subarray(index, index + 32768));
  return btoa(text);
}
function decodeClipboardUtf8(encoded: string): string | undefined {
  try {
    let binary = atob(encoded),
      bytes = new Uint8Array(binary.length);
    for (let index = 0; index < binary.length; index++)
      bytes[index] = binary.charCodeAt(index);
    return new TextDecoder().decode(bytes);
  } catch {
    return;
  }
}
function escapeClipboardHtml(html: string): string {
  return html
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}
function writeClipboardObject(
  event: ClipboardEvent | undefined,
  kind: string,
  payload: ClipboardObjectPayload,
): boolean {
  // 运行时保证：调用方在 copy 事件处理器里传入事件对象。
  let clipboardData = event!.clipboardData;
  if (!clipboardData) return false;
  let state = {
    appifact: 1,
    kind: kind,
    data: payload.data,
  };
  try {
    clipboardData.setData("text/plain", payload.text);
    clipboardData.setData(
      "text/html",
      "<span " +
        AppifactObjectAttribute +
        '="' +
        encodeClipboardUtf8(JSON.stringify(state)) +
        '">' +
        escapeClipboardHtml(payload.text) +
        "</span>",
    );
  } catch {
    return false;
  }
  ClipboardNativeResolvedValue =
    payload.text === ""
      ? undefined
      : {
          kind: kind,
          data: payload.data,
          text: payload.text,
        };
  setClipboardMirror({
    kind: kind,
    data: payload.data,
  });
  return true;
}
function readClipboardObject(event: ClipboardEvent | undefined): ClipboardReadObject | undefined {
  // 运行时保证：调用方在 paste 事件处理器里传入事件对象。
  let clipboardData = event!.clipboardData;
  if (!clipboardData) return;
  let html = clipboardData.getData("text/html"),
    match =
      html === "" ? null : clipboardObjectAttributePattern.exec(html);
  if (match?.[1] !== undefined) {
    let decodedJson = decodeClipboardUtf8(match[1]);
    if (decodedJson !== undefined)
      try {
        let parsed: unknown = JSON.parse(decodedJson);
        if (
          typeof parsed == "object" &&
          parsed !== null &&
          // 上面的 typeof 与非 null 判断已保证可按字段读取。
          (parsed as { appifact?: unknown }).appifact === 1 &&
          typeof (parsed as { kind?: unknown }).kind == "string" &&
          Object.hasOwn(parsed, "data")
        )
          return {
            // 上面的字段判断已保证 kind 是字符串。
            kind: (parsed as { kind: string }).kind,
            // Object.hasOwn 已保证 data 存在。
            data: (parsed as { data: Record<string, unknown> }).data,
          };
      } catch {}
  }
  if (
    ClipboardNativeResolvedValue !== undefined &&
    ClipboardNativeResolvedValue.text !== "" &&
    clipboardData.getData("text/plain") === ClipboardNativeResolvedValue.text
  )
    return {
      kind: ClipboardNativeResolvedValue.kind,
      data: ClipboardNativeResolvedValue.data,
    };
}
function clipboardContainsFileNames(
  files: File[],
  text: string,
): boolean {
  let trimmedText = text.trim();
  if (trimmedText === "" || /^https?:\/\/\S+$/.test(trimmedText)) return true;
  let fileNames: Set<string> = new Set(
    files.map((file): string => file.name),
  );
  return trimmedText
    .split(/\r\n|\r|\n/)
    .every(
      (line): boolean =>
        fileNames.has(normalizeClipboardFileName(line)),
    );
}
function normalizeClipboardFileName(fileName: string): string {
  let name = fileName.trim().replace(/^"(.*)"$/, "$1");
  if (!/^(file:\/\/|\/|\\\\|[A-Za-z]:[\\/])/i.test(name)) return name;
  if (/^file:/i.test(name))
    try {
      name = decodeURIComponent(name);
    } catch {}
  return name.slice(
    Math.max(name.lastIndexOf("/"), name.lastIndexOf("\\")) + 1,
  );
}
function copyClipboardObject(kind: string, payload: ClipboardObjectPayload): boolean {
  let didWrite = false,
    handleCopy = (event: ClipboardEvent): void => {
      event.preventDefault();
      didWrite = writeClipboardObject(event, kind, payload);
    },
    activeElement = document.activeElement,
    textarea: HTMLTextAreaElement = document.createElement("textarea");
  textarea.value = payload.text === "" ? " " : payload.text;
  textarea.style.position = "fixed";
  textarea.style.opacity = "0";
  document.body.appendChild(textarea);
  textarea.select();
  document.addEventListener("copy", handleCopy, {
    capture: true,
    once: true,
  });
  try {
    document.execCommand("copy");
  } catch {}
  document.removeEventListener("copy", handleCopy, {
    capture: true,
  });
  textarea.remove();
  activeElement instanceof HTMLElement &&
    activeElement.isConnected &&
    activeElement.focus({
      preventScroll: true,
    });
  return didWrite;
}
export {
  AppifactObjectAttribute,
  clipboardContainsFileNames,
  ClipboardNativeAlias,
  ClipboardNativeObservedElements,
  ClipboardNativeResolvedValue,
  clipboardObjectAttributePattern,
  copyClipboardObject,
  decodeClipboardUtf8,
  encodeClipboardUtf8,
  escapeClipboardHtml,
  normalizeClipboardFileName,
  reactClipboardNative,
  readClipboardObject,
  setClipboardMirror,
  writeClipboardObject,
  writeClipboardText,
};
// 保留 install（spec 例外 ① 懒加载：经 load_react 取得 React 运行时命名空间，须在启动注入 React 后执行）
export function installEditorClipboardNative(): () => void {
  return () => {
    reactClipboardNative = toModuleNamespace(
      load_react(),
      1,
    );
  };
}
