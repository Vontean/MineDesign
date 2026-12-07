import { uiMessage } from '@minedesign/contracts/ui-messages';
/** Restored application module; prepare first, initialize in original order. */
const TextPlaceholderLabel = (): string => uiMessage("inspector.placeholder.yourTextHere");
function placeholderTextElement(
  textElement: { text(tid: number): string | null } | undefined,
  textNode: number | null,
): number | null {
  return textNode !== null && textElement?.text(textNode) === TextPlaceholderLabel()
    ? textNode
    : null;
}
export {
  placeholderTextElement,
  TextPlaceholderLabel,
};
