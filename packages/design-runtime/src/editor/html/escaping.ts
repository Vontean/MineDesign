/** Restored application module; prepare first, initialize in original order. */
const HtmlEscapingConfig: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};
function escapeHtml(text: string): string {
  return text.replace(
    /[&<>"']/g,
    (character: string): string => HtmlEscapingConfig[character],
  );
}
function escapeHtmlAttributeValue(attributeValue: string): string {
  return attributeValue
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}
export {
  escapeHtml,
  escapeHtmlAttributeValue,
  HtmlEscapingConfig,
};
