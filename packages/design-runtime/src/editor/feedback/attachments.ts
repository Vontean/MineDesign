/** Restored application module; prepare first, initialize in original order. */
import { emitEditorEvent } from "../events/runtime";

const feedbackControlCharacterPattern = new RegExp(
  `[<>\r
\x85\u2028\u2029]`,
  "g",
);
var FeedbackAttachmentsCache: Map<string, string>;
function escapeFeedbackHtml(text: string): string {
  return String(text ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}
function normalizeFeedbackText(text: string): string {
  return String(text ?? "").replace(feedbackControlCharacterPattern, "?");
}
function rememberFeedbackLabel(
  label: string,
  cacheKey: string | undefined,
  labelOptions: { delegated?: boolean },
): void {
  if (labelOptions.delegated) return;
  let normalizedLabel: string = normalizeFeedbackText(label.trim());
  normalizedLabel && FeedbackAttachmentsCache.set(cacheKey ?? normalizedLabel, normalizedLabel);
}
function sendEditorAttachments(
  label: string,
  attachments: readonly unknown[],
  attachmentKind: string,
  sendOptions: { via?: string; queueOnly?: boolean },
): void {
  emitEditorEvent("autosend-attachments", {
    label: label,
    attachments: attachments,
    kind: attachmentKind,
    via: sendOptions.via,
    queueOnly: sendOptions.queueOnly,
  });
}
export {
  escapeFeedbackHtml,
  FeedbackAttachmentsCache,
  feedbackControlCharacterPattern,
  normalizeFeedbackText,
  rememberFeedbackLabel,
  sendEditorAttachments,
};
export function installEditorFeedbackAttachments(): () => void {
  return () => {
    FeedbackAttachmentsCache = new Map();
  };
}
