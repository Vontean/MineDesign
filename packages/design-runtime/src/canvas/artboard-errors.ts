import { uiMessage } from '@minedesign/contracts/ui-messages';
/** Restored application module; prepare first, initialize in original order. */
import { maxDesignContextBytes, sanitizeDesignContextText } from "./context-publisher";

const emptyArtboardErrors: string[] = [];
const maxArtboardErrorMessages: number = 10;
const maxArtboardErrorFields: number = 32;
const serializeErrorMessages: (messages: string[]) => string = (messages: string[]): string =>
  JSON.stringify(messages);
function sanitizeArtboardErrorContext(errorContext?: unknown): unknown {
  return Array.isArray(errorContext)
    ? errorContext.map(
        // 断言前的条件先确认 contextItem 是非空对象、label 是字符串。
        (contextItem: unknown): unknown =>
          typeof contextItem == "object" &&
          contextItem !== null &&
          typeof (contextItem as { label?: unknown }).label == "string"
            ? {
                ...contextItem,
                label: sanitizeDesignContextText((contextItem as { label: string }).label),
              }
            : contextItem,
      )
    : typeof errorContext == "object" && errorContext !== null
      // 条件已确认 errorContext 是非空对象。
      ? sanitizeDesignContextText((errorContext as { text?: unknown }).text)
      : errorContext;
}
function serializeArtboardErrorContext(
  errors: string[],
  firstError: unknown,
  baseContext: Record<string, unknown>,
): string[] {
  if (errors.length === 0) return [];
  let state = {
      ...Object.fromEntries(
        Object.entries(baseContext).map(
          ([contextKey, contextValue]: [string, unknown]): [string, unknown] => [
            contextKey,
            sanitizeArtboardErrorContext(contextValue),
          ],
        ),
      ),
      erroredArtboards: [],
      firstError: sanitizeDesignContextText(firstError),
    },
    usedBytes: number =
      new TextEncoder().encode(JSON.stringify(state)).length +
      maxArtboardErrorFields,
    items: string[] = [];
  for (let message of errors.slice(0, maxArtboardErrorMessages)) {
    usedBytes += message.length + 3;
    if (usedBytes > maxDesignContextBytes) break;
    items.push(message);
  }
  return items;
}
function artboardLoadErrorMessage(
  loadError?: unknown,
  previewError?: unknown,
): string | null {
  return loadError != null
    ? uiMessage("canvas.artboardErrors.couldnTLoadThisArtboard", { error: String(loadError) })
    : previewError != null
      ? uiMessage("canvas.artboardErrors.previewStopped", { error: String(previewError) })
      : null;
}
function artboardLoadErrorMessages(
  loadError: unknown,
  previewError: unknown,
  messages: string[],
): string[] {
  let loadMessage: string | null = artboardLoadErrorMessage(loadError, previewError);
  if (loadMessage === null) return messages;
  let sanitizedMessage: string = sanitizeDesignContextText(loadMessage, 300);
  return sanitizedMessage === "" ? emptyArtboardErrors : [sanitizedMessage];
}
function normalizeArtboardErrorMessages(errors?: unknown): string[] {
  if (!Array.isArray(errors)) return [];
  let items: string[] = [];
  for (let errorEntry of errors.slice(0, 10)) {
    let rawMessage: unknown =
      // errorEntry 已确认是非空对象，按可选字段读取 message。
      typeof errorEntry == "object" && errorEntry !== null ? (errorEntry as { message?: unknown }).message : undefined;
    if (typeof rawMessage != "string") continue;
    let sanitizedMessage: string = sanitizeDesignContextText(rawMessage, 300);
    sanitizedMessage !== "" && !items.includes(sanitizedMessage) && items.push(sanitizedMessage);
  }
  return items;
}
function reuseEqualStringArray(previous: string[], next: string[]): string[] {
  return previous.length === next.length &&
    previous.every(
      (previousMessage: string, messageIndex: number): boolean =>
        previousMessage === next[messageIndex],
    )
    ? previous
    : next;
}
function updateArtboardErrorMap(
  errorMap: Map<string, string[]>,
  file: string,
  messages: string[],
): Map<string, string[]> {
  let entry = errorMap.get(file);
  if (
    messages.length === 0
      ? entry === undefined
      : entry !== undefined &&
        reuseEqualStringArray(entry, messages) === entry
  )
    return errorMap;
  let entries: Map<string, string[]> = new Map(errorMap);
  messages.length === 0 ? entries.delete(file) : entries.set(file, messages);
  return entries;
}
function errorMessagesMatch(
  dismissedMap: Map<string, string>,
  file: string | undefined,
  messages: string[],
): boolean {
  // 保持原实现：文件缺失时与原来一样以 undefined 为键。
  return dismissedMap.get(file!) === serializeErrorMessages(messages);
}
function setDismissedArtboardErrors(
  dismissedMap: Map<string, string>,
  file: string | undefined,
  messages: string[],
): Map<string, string> {
  // 保持原实现：文件缺失时与原来一样以 undefined 为键。
  return errorMessagesMatch(dismissedMap, file, messages)
    ? dismissedMap
    : new Map(dismissedMap).set(file!, serializeErrorMessages(messages));
}
function clearDismissedArtboardErrors(
  dismissedMap: Map<string, string>,
  file: string | undefined,
): Map<string, string> {
  // 保持原实现：文件缺失时与原来一样以 undefined 为键。
  if (!dismissedMap.has(file!)) return dismissedMap;
  let entries: Map<string, string> = new Map(dismissedMap);
  entries.delete(file!);
  return entries;
}
function retainMatchingDismissedErrors(
  errors: Map<string, string[]>,
  dismissedMap: Map<string, string>,
): Map<string, string[]> {
  return new Map(
    [...errors].filter(
      ([file, messages]: [string, string[]]): boolean =>
        errorMessagesMatch(dismissedMap, file, messages),
    ),
  );
}
export {
  artboardLoadErrorMessage,
  artboardLoadErrorMessages,
  clearDismissedArtboardErrors,
  emptyArtboardErrors,
  errorMessagesMatch,
  maxArtboardErrorFields,
  maxArtboardErrorMessages,
  normalizeArtboardErrorMessages,
  retainMatchingDismissedErrors,
  reuseEqualStringArray,
  sanitizeArtboardErrorContext,
  serializeArtboardErrorContext,
  serializeErrorMessages,
  setDismissedArtboardErrors,
  updateArtboardErrorMap,
};
