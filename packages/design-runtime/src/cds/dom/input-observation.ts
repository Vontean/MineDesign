import type { DocumentInputState, InputFocusEvent } from "@minedesign/cds/contracts/ui";
import type * as React from "react";
export const documentInputStates = new WeakMap<Document, DocumentInputState>();
export const dismissalKeys = new Set(["Escape", "Enter", " "]);

/** 观察状态已提升为模块声明，保留空初始化供旧调用方使用。 */
export function initializeDomInputObservation(): void {}
function observeDocumentInput(doc?: Document): void {
  if (doc === undefined || documentInputStates.has(doc)) return;
  let state: DocumentInputState = {
    observedInput: false,
    lastInputDismissing: false,
  };
  documentInputStates.set(doc, state);
  let eventTarget: Pick<Document, "addEventListener"> = doc.defaultView ?? doc;
  eventTarget.addEventListener(
    "keydown",
    (event) => {
      event.isTrusted &&
        ((state.observedInput = true),
        (state.lastInputDismissing =
          !event.isComposing && dismissalKeys.has(event.key)));
    },
    true,
  );
  eventTarget.addEventListener(
    "pointerdown",
    (event) => {
      event.isTrusted &&
        ((state.observedInput = true), (state.lastInputDismissing = true));
    },
    true,
  );
  doc.defaultView?.addEventListener("blur", () => {
    state.observedInput = false;
    state.lastInputDismissing = false;
  });
}
function ensureDocumentInputObserver(element?: Element | null): void {
  observeDocumentInput(element?.ownerDocument);
}
function isRestoredFocus(event: InputFocusEvent): boolean {
  if (event.relatedTarget !== null && event.relatedTarget !== undefined)
    return false;
  let ownerDocument = (event.target as Element | null)?.ownerDocument ?? undefined,
    inputState = ownerDocument == null ? undefined : documentInputStates.get(ownerDocument);
  return inputState === undefined || !inputState.observedInput
    ? false
    : inputState.lastInputDismissing;
}
export {
  ensureDocumentInputObserver,
  isRestoredFocus,
  observeDocumentInput,
};
