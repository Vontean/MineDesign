/** Restored application module; prepare first, initialize in original order. */
import { dataUrlToBytes } from "../capture/capture-warnings";
import { downloadsCapabilityDeclared } from "../../platform/host-downloads";
import { capabilityTimeoutMs, hasCapabilityLoader, requestHostCapability } from "../../platform/host-capabilities";

const svgNamespaceUriForCopy = "http://www.w3.org/2000/svg";
const HttpWwwW3Org1999XlinkValue = "http://www.w3.org/1999/xlink";
const HttpWwwW3OrgXML1998NamespaceValue = "http://www.w3.org/XML/1998/namespace";
const HttpWwwW3Org2000XmlnsValue = "http://www.w3.org/2000/xmlns/";
const ClipboardPngCopySubscribers = new Set([
  "svg",
  "g",
  "defs",
  "symbol",
  "use",
  "title",
  "desc",
  "rect",
  "circle",
  "ellipse",
  "line",
  "polyline",
  "polygon",
  "path",
  "text",
  "tspan",
  "textPath",
  "image",
  "marker",
  "clipPath",
  "mask",
  "pattern",
  "linearGradient",
  "radialGradient",
  "stop",
  "filter",
  "feBlend",
  "feColorMatrix",
  "feComponentTransfer",
  "feComposite",
  "feConvolveMatrix",
  "feDiffuseLighting",
  "feDisplacementMap",
  "feDistantLight",
  "feDropShadow",
  "feFlood",
  "feFuncA",
  "feFuncB",
  "feFuncG",
  "feFuncR",
  "feGaussianBlur",
  "feMerge",
  "feMergeNode",
  "feMorphology",
  "feOffset",
  "fePointLight",
  "feSpecularLighting",
  "feSpotLight",
  "feTile",
  "feTurbulence",
]);
const ClipboardPngCopyASwitchSet = new Set(["a", "switch"]);
const ClipboardPngCopyPattern = /^\s*#/;
const ClipboardPngCopyDataImagePattern = /^\s*data:image\/(?:png|jpeg|gif|webp|avif|bmp)[;,]/i;
const ClipboardPngCopyUrlAttributeSet = new Set([
  "src",
  "srcset",
  "srcdoc",
  "imagesrcset",
  "attributionsrc",
  "action",
  "formaction",
  "poster",
  "background",
  "ping",
  "lowsrc",
  "dynsrc",
  "longdesc",
  "codebase",
  "classid",
  "archive",
  "data",
  "manifest",
  "cite",
  "usemap",
  "icon",
  "profile",
  "itemtype",
  "http-equiv",
  "content",
]);
function supportsClipboardImages(hostWindow: typeof window = window): boolean {
  return (
    typeof hostWindow.ClipboardItem == "function" &&
    typeof hostWindow.navigator.clipboard?.write == "function"
  );
}
async function allowsClipboardImages(
  timeoutMs: number = capabilityTimeoutMs,
): Promise<boolean> {
  if (
    !hasCapabilityLoader() ||
    !downloadsCapabilityDeclared()
  )
    return true;
  let timeoutHandle: ReturnType<typeof setTimeout> | undefined;
  try {
    let promise = new Promise<string>(
        (resolve): ReturnType<typeof setTimeout> =>
          (timeoutHandle = setTimeout(resolve, timeoutMs, "late")),
      ),
      outcome = await Promise.race([
        requestHostCapability("downloads"),
        promise,
      ]);
    return outcome != null && outcome !== "late";
  } catch {
    return false;
  } finally {
    clearTimeout(timeoutHandle);
  }
}
function pngDataUrlToBlob(dataUrl: string): Blob {
  return new Blob([dataUrlToBytes(dataUrl)], {
    type: "image/png",
  });
}
async function writeClipboardPng(
  pngPromise: Promise<Blob | null>,
  hostWindow: typeof window = window,
): Promise<"refused" | "copied" | "no-picture"> {
  let ClipboardItem = hostWindow.ClipboardItem,
    clipboard = hostWindow.navigator.clipboard;
  if (
    typeof ClipboardItem != "function" ||
    typeof clipboard?.write != "function"
  )
    return "refused";
  let pngOrNull = pngPromise.catch((): null => null),
    rejectingPromise = pngOrNull.then(
      (blob): Blob | PromiseLike<Blob> =>
        blob ?? Promise.reject(new Error("no picture")),
    );
  rejectingPromise.catch((): void => {});
  try {
    await clipboard.write([
      new ClipboardItem({
        "image/png": rejectingPromise,
      }),
    ]);
    return (await pngOrNull) !== null ? "copied" : "no-picture";
  } catch {
    let blob = await pngOrNull;
    if (!blob) return "no-picture";
    try {
      await clipboard.write([
        new ClipboardItem({
          "image/png": blob,
        }),
      ]);
      return "copied";
    } catch {
      return "refused";
    }
  }
}
export {
  allowsClipboardImages,
  ClipboardPngCopyASwitchSet,
  ClipboardPngCopyDataImagePattern,
  ClipboardPngCopyPattern,
  ClipboardPngCopySubscribers,
  ClipboardPngCopyUrlAttributeSet,
  HttpWwwW3Org1999XlinkValue,
  svgNamespaceUriForCopy,
  HttpWwwW3Org2000XmlnsValue,
  HttpWwwW3OrgXML1998NamespaceValue,
  pngDataUrlToBlob,
  supportsClipboardImages,
  writeClipboardPng,
};
