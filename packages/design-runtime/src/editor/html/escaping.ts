/** Restored application module; prepare first, initialize in original order. */
import {
  type Dynamic,
} from "../../runtime-types";

const HtmlEscapingConfig: Dynamic = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};
function escapeHtml(text: string): Dynamic {
  return text.replace(
    /[&<>"']/g,
    (character?: Dynamic): Dynamic => HtmlEscapingConfig[character],
  );
}
function escapeHtmlAttributeValue(attributeValue?: Dynamic): Dynamic {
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
