/** Restored application module; prepare first, initialize in original order. */
import { CanvasWorkingStateFloorValue, isSvgFile } from "./working-state";
import { load_react_jsx_runtime } from "../dependencies";
import { maxDecodableImageBytes as maxClipboardImageBytes, isPlayableImage } from "../editor/clipboard/image-validation";
import { toModuleNamespace } from "../module-helpers";

/** 放置图片失败时抛出的错误类型；具体消息由调用方传入。 */
interface CanvasImagePlacementErrorConstructor {
  new (message?: string): Error;
}
var jsx_Gn: typeof import("react/jsx-runtime");
var maxAnimatedGifPlacementBytes: number;
var maxCanvasImagePlacementBytes: number;
var CanvasImagePlacementError: CanvasImagePlacementErrorConstructor;
function imagePlacementRejectionReason(file: File): string | null {
  return file.type === "image/gif" && file.size > maxAnimatedGifPlacementBytes
    ? `animated GIFs over ${maxAnimatedGifPlacementBytes >> 20} MB can't be placed`
    : file.size > maxCanvasImagePlacementBytes ||
        ((isSvgFile(file) || file.type === "image/gif") &&
          file.size > CanvasWorkingStateFloorValue)
      ? "too large to place here"
      : null;
}
async function validateCanvasPlacedImage(
  file: File,
  decodeOptions?: boolean,
): Promise<string | null> {
  return (
    imagePlacementRejectionReason(file) ??
    ((await isPlayableImage(file, decodeOptions).catch(
      (): boolean => false,
    ))
      ? null
      : "not an image the editor can decode")
  );
}
export {
  CanvasImagePlacementError,
  imagePlacementRejectionReason,
  jsx_Gn,
  maxAnimatedGifPlacementBytes,
  maxCanvasImagePlacementBytes,
  validateCanvasPlacedImage,
};
export function installAssetsImagePlacement(): () => void {
  return () => {
    jsx_Gn = toModuleNamespace(
      load_react_jsx_runtime(),
      1,
    );
    maxAnimatedGifPlacementBytes = 2 * 1024 * 1024;
    maxCanvasImagePlacementBytes =
      maxClipboardImageBytes;
    CanvasImagePlacementError = class extends Error {};
  };
}
