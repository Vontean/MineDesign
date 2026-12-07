/** Restored application module; prepare first, initialize in original order. */
import { isFrameCaptureDocument } from "./frame-environment";
import { detectDocumentStorageMode } from "./document-compilation";

interface ThumbnailLoadDocument {
  loadState(): string;
  subscribeLoad(listener: () => void): () => void;
}
interface ThumbnailOptions {
  document?: Document;
  whenPainted?: () => Promise<unknown>;
}

const THUMBNAIL_READY_ATTRIBUTE = "data-thumb-ready";
const THUMBNAIL_BLANK_ATTRIBUTE = "data-thumb-blank";
function watchThumbnailDocumentReady(
  doc: ThumbnailLoadDocument,
  thumbnailOptions: ThumbnailOptions = {},
): () => void {
  let previewDocument = thumbnailOptions.document ?? document,
    finished = false,
    unsubscribe: (() => void) | undefined,
    checkReady = (): void => {
      if (finished) return;
      let value = doc.loadState();
      value !== "loading" &&
        ((finished = true),
        unsubscribe?.(),
        value === "live"
          ? completeThumbnailAfterPromise(
              thumbnailOptions.whenPainted ??
                ((): Promise<void> => waitForThumbnailPaint(previewDocument)),
              previewDocument,
            )
          : initializeDatabaseThumbnail(previewDocument));
    };
  unsubscribe = doc.subscribeLoad(checkReady);
  checkReady();
  return () => {
    finished = true;
    unsubscribe?.();
  };
}
function initializeDatabaseThumbnail(
  previewDocument: Document = document,
): void {
  if (detectDocumentStorageMode(previewDocument) === "db") {
    if (!isFrameCaptureDocument(previewDocument))
      return completeThumbnailAfterPromise(
        (): Promise<void> => waitForThumbnailPaint(previewDocument),
        previewDocument,
      );
    blankThumbnailDocument(previewDocument);
    markThumbnailReady(previewDocument);
  }
}
function completeThumbnailAfterPromise(
  whenPainted: () => Promise<unknown> = (): Promise<void> => waitForThumbnailPaint(),
  previewDocument: Document = document,
): void {
  let callback = () => markThumbnailReady(previewDocument);
  whenPainted().then(callback, callback);
}
function markThumbnailReady(doc: Document = document): void {
  doc.documentElement.setAttribute(THUMBNAIL_READY_ATTRIBUTE, "");
}
function blankThumbnailDocument(previewDocument: Document): void {
  if (previewDocument.querySelector("[" + THUMBNAIL_BLANK_ATTRIBUTE + "]") !== null)
    return;
  for (let element of [previewDocument.documentElement, previewDocument.body])
    element.style.overflow = "hidden";
  let value: HTMLDivElement = previewDocument.createElement("div");
  value.setAttribute(THUMBNAIL_BLANK_ATTRIBUTE, "");
  value.setAttribute("aria-hidden", "true");
  value.style.cssText =
    "position:fixed;inset:0;z-index:2147483647;background:" +
    hasOpaqueThumbnailBackground(previewDocument);
  previewDocument.body.appendChild(value);
}
function hasOpaqueThumbnailBackground(previewDocument: Document): string {
  let previewWindow = previewDocument.defaultView;
  for (let value of [previewDocument.body, previewDocument.documentElement]) {
    let backgroundColor: string =
      previewWindow?.getComputedStyle(value).backgroundColor ?? "";
    if (
      backgroundColor !== "" &&
      backgroundColor !== "transparent" &&
      !/^rgba\(.*,\s*0\)$/.test(backgroundColor)
    )
      return backgroundColor;
  }
  return "#fff";
}
async function waitForThumbnailPaint(
  previewDocument: Document = document,
): Promise<void> {
  await waitForRootContent(previewDocument);
  let previewWindow = previewDocument.defaultView,
    nextFrame = (): Promise<void> =>
      new Promise(
        (resolve: () => void) =>
          previewWindow?.requestAnimationFrame
            ? previewWindow.requestAnimationFrame((): void => resolve())
            : setTimeout(resolve, 16),
      );
  await nextFrame();
  await nextFrame();
  await previewDocument.fonts?.ready;
  let value = Array.from(previewDocument.images).filter(
    (image: HTMLImageElement): boolean =>
      !(image.loading === "lazy" && !image.complete) &&
      typeof image.decode == "function",
  );
  await Promise.all(
    value.map(
      (image: HTMLImageElement): Promise<void> => image.decode().catch(() => {}),
    ),
  );
  await nextFrame();
}
function waitForRootContent(previewDocument: Document): Promise<void> {
  let root = previewDocument.getElementById("root"),
    hasContent = (): boolean =>
      root !== null &&
      Array.from(root.children).some(
        (child: Element): boolean => !child.hasAttribute("data-placeholder"),
      );
  if (root === null || hasContent()) return Promise.resolve();
  let value = previewDocument.defaultView?.MutationObserver;
  return value === undefined
    ? Promise.resolve()
    : new Promise((resolve: () => void) => {
        let observer: MutationObserver = new value(() => {
          hasContent() && (observer.disconnect(), resolve());
        });
        observer.observe(root, {
          childList: true,
        });
      });
}
export {
  blankThumbnailDocument,
  completeThumbnailAfterPromise,
  hasOpaqueThumbnailBackground,
  initializeDatabaseThumbnail,
  markThumbnailReady,
  THUMBNAIL_BLANK_ATTRIBUTE,
  THUMBNAIL_READY_ATTRIBUTE,
  waitForRootContent,
  waitForThumbnailPaint,
  watchThumbnailDocumentReady,
};
