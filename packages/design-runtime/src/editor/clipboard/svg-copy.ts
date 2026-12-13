/** Restored application module; prepare first, initialize in original order. */
import { waitForPendingMermaidRenders } from "../notes/design-note-markdown";
import { conversionFailedMessage as genericCopyFailureMessage } from "../accessibility/announcements";
import { ClipboardPngCopyASwitchSet, ClipboardPngCopyDataImagePattern, ClipboardPngCopyPattern, ClipboardPngCopySubscribers, ClipboardPngCopyUrlAttributeSet as svgUrlAttributeNames, HttpWwwW3Org1999XlinkValue, svgNamespaceUriForCopy, HttpWwwW3Org2000XmlnsValue, HttpWwwW3OrgXML1998NamespaceValue } from "./png-copy";
import { describeCaptureFailure } from "../capture/capture-warnings";

interface SvgCapturePreview {
  executeJavaScript(code: string, timeoutMs: number): Promise<unknown>;
}
export interface SvgCaptureReply {
  ok: boolean;
  softError?: string;
  svg?: string;
  blank?: number;
  clipped?: boolean;
}

function containsSvgExternalResource(cssValue: string): boolean {
  return (
    cssValue.includes("\\") ||
    /(?:url|image|image-set|src)\s*\(/i.test(
      cssValue.replace(/url\(\s*(['"]?)#[^)]*\1\s*\)/gi, ""),
    )
  );
}
function sanitizeSvgClipboardDom(element: Element): number {
  let blankImageCount = 0;
  (element.localName === "title" || element.localName === "desc") &&
    (element.textContent = element.textContent ?? "");
  for (let child of [...element.childNodes])
    if (child.nodeType === Node.CDATA_SECTION_NODE)
      child.replaceWith(
        element.ownerDocument.createTextNode(child.nodeValue ?? ""),
      );
    else if (child.nodeType === Node.ELEMENT_NODE) {
      // 上一行的节点类型判断已保证这是元素节点。
      let childElement = child as Element;
      if (
        childElement.namespaceURI === svgNamespaceUriForCopy &&
        ClipboardPngCopyASwitchSet.has(childElement.localName)
      ) {
        let groupElement: Element = element.ownerDocument.createElementNS(
          svgNamespaceUriForCopy,
          "g",
        );
        if (childElement.localName === "switch") {
          let switchChildren: Element[] = [...childElement.children],
            visibleChild: Element | undefined =
              switchChildren.find(
                (candidate): boolean =>
                  !candidate.hasAttribute("systemLanguage") &&
                  !candidate.hasAttribute("requiredExtensions") &&
                  !candidate.hasAttribute("requiredFeatures"),
              ) ?? switchChildren[0];
          visibleChild && groupElement.append(visibleChild);
        } else groupElement.append(...childElement.childNodes);
        childElement.replaceWith(groupElement);
        blankImageCount += sanitizeSvgClipboardDom(groupElement);
      } else
        childElement.namespaceURI !== svgNamespaceUriForCopy ||
        !ClipboardPngCopySubscribers.has(childElement.localName)
          ? childElement.remove()
          : (blankImageCount += sanitizeSvgClipboardDom(childElement));
    } else child.nodeType !== Node.TEXT_NODE && child.remove();
  for (let attribute of [...element.attributes]) {
    let localName = attribute.localName,
      lowerName = localName.toLowerCase(),
      isHrefAttribute =
        localName === "href" &&
        (attribute.namespaceURI === null ||
          attribute.namespaceURI === HttpWwwW3Org1999XlinkValue);
    if (
      attribute.namespaceURI === HttpWwwW3Org2000XmlnsValue &&
      (attribute.value === svgNamespaceUriForCopy ||
        attribute.value === HttpWwwW3Org1999XlinkValue)
    )
      continue;
    (((attribute.namespaceURI === null && !attribute.name.includes(":")) ||
      isHrefAttribute ||
      (attribute.namespaceURI === HttpWwwW3OrgXML1998NamespaceValue &&
        localName === "space")) &&
      !/^(on|data-|aria-)/i.test(localName) &&
      lowerName !== "class" &&
      !svgUrlAttributeNames.has(lowerName) &&
      (isHrefAttribute || lowerName !== "href") &&
      !containsSvgExternalResource(attribute.value) &&
      (isHrefAttribute
        ? ClipboardPngCopyPattern.test(attribute.value) ||
          (element.localName === "image" &&
            ClipboardPngCopyDataImagePattern.test(attribute.value))
        : !/^\s*(?:javascript|vbscript|data):/i.test(attribute.value))) ||
      element.removeAttributeNS(attribute.namespaceURI, localName);
  }
  element.localName === "image" &&
    !element.getAttribute("href") &&
    !element.getAttributeNS(HttpWwwW3Org1999XlinkValue, "href") &&
    blankImageCount++;
  return blankImageCount;
}
function sanitizeSvgClipboard(svgText: string): { svg: string; blank: number } | null {
  let svgDocument = new DOMParser().parseFromString(
      svgText,
      "image/svg+xml",
    ),
    documentElement = svgDocument.documentElement;
  if (
    documentElement.namespaceURI !== svgNamespaceUriForCopy ||
    documentElement.localName !== "svg" ||
    svgDocument.getElementsByTagNameNS("*", "parsererror").length > 0
  )
    return null;
  let blankCount = sanitizeSvgClipboardDom(documentElement);
  return {
    svg: new XMLSerializer().serializeToString(documentElement),
    blank: blankCount,
  };
}
function svgClipboardMimeTypes(hostWindow: typeof window = window): string[] {
  let ClipboardItem = hostWindow.ClipboardItem;
  return typeof ClipboardItem?.supports == "function" &&
    ClipboardItem.supports("image/svg+xml")
    ? ["text/plain", "image/svg+xml"]
    : ["text/plain"];
}
function parseSvgCaptureReply(reply: unknown): SvgCaptureReply {
  if (typeof reply != "object" || reply === null)
    return {
      ok: false,
      softError: "bad-reply",
    };
  // 上一行的 typeof 与非 null 判断已保证这里是可按字段读取的对象。
  let replyRecord = reply as Record<string, unknown>;
  if (replyRecord.e === "no-selection" || replyRecord.e === "zero-size")
    return {
      ok: false,
      softError: replyRecord.e,
    };
  let sanitized =
    typeof replyRecord.s == "string" ? sanitizeSvgClipboard(replyRecord.s) : null;
  return sanitized === null
    ? {
        ok: false,
        softError: "bad-reply",
      }
    : {
        ok: true,
        ...sanitized,
        clipped: replyRecord.clipped === true,
      };
}
let cachedSvgCaptureScript: string | null = null;
async function loadSvgCaptureScript(): Promise<string> {
  if (cachedSvgCaptureScript !== null) return cachedSvgCaptureScript;
  const mod = await import("../../generated/svg-capture.js?raw");
  cachedSvgCaptureScript = mod.default;
  return cachedSvgCaptureScript;
}

async function captureClipboardSvg(
  preview: SvgCapturePreview | null,
  captureOptions: unknown,
  captureContext: unknown = null,
): Promise<SvgCaptureReply> {
  await waitForPendingMermaidRenders();
  let injected_svgCapture: string = await loadSvgCaptureScript();
  if (!injected_svgCapture)
    return {
      ok: false,
      softError: "bad-reply",
    };
  // 运行时保证：调用方先取得预览句柄再发起捕获。
  let reply = await preview!.executeJavaScript(
    "(function(){" +
      injected_svgCapture +
      ";return window.__dcSvgCapture(" +
      JSON.stringify(captureOptions) +
      "," +
      JSON.stringify(captureContext) +
      ");})()",
    15e3,
  );
  return parseSvgCaptureReply(reply);
}
function svgCopyErrorMessage(error: unknown): string {
  let message: string = error instanceof Error ? error.message : "";
  return /^(executeJavaScript timed out|preview is blocked)/.test(message)
    ? describeCaptureFailure(error)
    : genericCopyFailureMessage();
}
async function writeClipboardSvg(
  svgPromise: Promise<string | null>,
  hostWindow: typeof window = window,
): Promise<"refused" | "copied" | "no-picture"> {
  let ClipboardItem = hostWindow.ClipboardItem,
    clipboard = hostWindow.navigator.clipboard;
  if (
    typeof ClipboardItem != "function" ||
    typeof clipboard?.write != "function"
  )
    return "refused";
  let svgOrNull = svgPromise.catch((): null => null),
    blobPromisesByType: Record<string, Promise<Blob>> = Object.fromEntries(
      svgClipboardMimeTypes(hostWindow).map(
        (mimeType): [string, Promise<Blob>] => [
          mimeType,
          svgOrNull.then(
            (svg): Blob | PromiseLike<Blob> =>
              svg === null
                ? Promise.reject(new Error("no picture"))
                : new Blob([svg], {
                    type: mimeType,
                  }),
          ),
        ],
      ),
    );
  for (let blobPromise of Object.values(blobPromisesByType))
    blobPromise.catch((): void => {});
  try {
    await clipboard.write([new ClipboardItem(blobPromisesByType)]);
    return (await svgOrNull) !== null ? "copied" : "no-picture";
  } catch {
    let svg = await svgOrNull;
    if (svg === null) return "no-picture";
    try {
      await clipboard.write([
        new ClipboardItem({
          "text/plain": new Blob([svg], {
            type: "text/plain",
          }),
        }),
      ]);
      return "copied";
    } catch {
      return "refused";
    }
  }
}
export {
  captureClipboardSvg,
  containsSvgExternalResource,
  parseSvgCaptureReply,
  sanitizeSvgClipboard,
  sanitizeSvgClipboardDom,
  svgClipboardMimeTypes,
  svgCopyErrorMessage,
  writeClipboardSvg,
};
