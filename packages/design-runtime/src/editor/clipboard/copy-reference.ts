import { formatMineDesignRef } from "@minedesign/contracts/minedesign-ref";
import { uiMessage } from "@minedesign/contracts/ui-messages";
import { referenceDocumentPath, showShellToast } from "@minedesign/editor-host";
import { writeClipboardText } from "./native";

type ShowToast = (message: string, variant?: "error") => void;
function notify(showToast: ShowToast, text: string, variant?: "error") {
  if (!showShellToast(text, variant)) showToast(text, variant);
}

type Preview = { executeJavaScript(source: string, timeout: number): Promise<unknown> };

export async function copyArtboardReference(file: string, title: string, showToast: ShowToast) {
  const documentPath = referenceDocumentPath();
  const uri = documentPath && formatMineDesignRef({ kind: "artboard", documentPath, artboardFile: file });
  if (!uri) {
    notify(showToast, uiMessage("canvas.references.unavailable"), "error");
  } else if (await writeClipboardText(uri)) {
    notify(showToast, uiMessage("canvas.references.artboardCopied", { title }));
  } else {
    notify(showToast, uiMessage("canvas.references.clipboardFailed"), "error");
  }
}

export async function copyElementReference({ file, frame, rootName, templateId, showToast }: {
  file: string; frame: Preview | null; rootName: string | null; templateId: number; showToast: ShowToast;
}) {
  const documentPath = referenceDocumentPath();
  const target = documentPath && frame && Number.isInteger(templateId)
    ? await frame.executeJavaScript(
        `window.__dcEditorPicker?.referenceFor(${JSON.stringify(templateId)},${JSON.stringify(rootName)})`,
        2000,
      ).catch(() => null)
    : null;
  const uri = documentPath && target && typeof target === "object" &&
    "selector" in target && typeof target.selector === "string"
    ? formatMineDesignRef({
        kind: "element", documentPath, artboardFile: file, selector: target.selector, templateId,
        ...("fingerprint" in target && typeof target.fingerprint === "string" &&
          target.fingerprint ? { fingerprint: target.fingerprint } : {}),
      })
    : null;
  if (!uri) {
    notify(showToast, uiMessage("canvas.references.elementUnavailable"), "error");
  } else if (await writeClipboardText(uri)) {
    notify(showToast, uiMessage("canvas.references.elementCopied"));
  } else {
    notify(showToast, uiMessage("canvas.references.clipboardFailed"), "error");
  }
}
