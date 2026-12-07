/** Restored application module; prepare first, initialize in original order. */

interface ImageResizeOptions {
  maxBytes?: number;
  maxEdge?: number;
}

const DATA_URL_ENCODING_QUALITIES = [0.8, 0.65, 0.5, 0.35, 0.25];
const IMAGE_RESIZE_STEP = 0.7;
const MIN_DOWNSAMPLE_EDGE = 64;
const BLOB_ENCODING_QUALITIES = [0.85, 0.75, 0.65, 0.5];
function isSvgMimeType(mimeType: string): boolean {
  return (mimeType.split(";")[0] ?? "").trim().toLowerCase() === "image/svg+xml";
}
async function rasterizeSvg(
  blob: Blob,
  maxEdge: number,
): Promise<ImageBitmap> {
  let objectUrl = URL.createObjectURL(blob);
  try {
    let image = new Image();
    await new Promise<void>((resolve: () => void, reject: (error: Error) => void) => {
      let decodeTimeout = setTimeout(
        (): void => reject(new Error("timed out reading the SVG")),
        2e4,
      );
      image.onload = () => {
        clearTimeout(decodeTimeout);
        resolve();
      };
      image.onerror = () => {
        clearTimeout(decodeTimeout);
        reject(new Error("the SVG could not be decoded as an image"));
      };
      image.src = objectUrl;
    });
    let hasIntrinsicSize = image.naturalWidth > 0 && image.naturalHeight > 0,
      naturalWidth = hasIntrinsicSize ? image.naturalWidth : maxEdge,
      naturalHeight = hasIntrinsicSize ? image.naturalHeight : maxEdge,
      scale = maxEdge / Math.max(naturalWidth, naturalHeight),
      width = Math.max(1, Math.round(naturalWidth * scale)),
      height = Math.max(1, Math.round(naturalHeight * scale)),
      canvas = (document).createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    let drawingContext = canvas.getContext("2d");
    if (drawingContext === null) throw new Error("no 2d canvas in this host");
    drawingContext.drawImage(image, 0, 0, width, height);
    try {
      drawingContext.getImageData(0, 0, 1, 1);
    } catch {
      throw new Error(
        "this SVG uses features that can't be imported (embedded web content)",
      );
    }
    return createImageBitmap(canvas);
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
async function decodeImageBlob(
  blob: Blob,
  maxEdge: number,
): Promise<ImageBitmap> {
  return isSvgMimeType(blob.type)
    ? rasterizeSvg(blob, maxEdge)
    : createImageBitmap(blob);
}
function encodeDownsampledImage(
  image: ImageBitmap,
  maxEdge: number,
  quality: number,
  mimeType: string,
): string | undefined {
  let scale = Math.min(
      1,
      maxEdge / Math.max(image.width, image.height),
    ),
    width = Math.max(1, Math.round(image.width * scale)),
    height = Math.max(1, Math.round(image.height * scale)),
    canvas = (document).createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  let drawingContext = canvas.getContext("2d");
  if (!drawingContext) return;
  drawingContext.drawImage(image, 0, 0, width, height);
  let dataUrl = canvas.toDataURL(mimeType, quality);
  return dataUrl.startsWith("data:" + mimeType) ? dataUrl : undefined;
}
async function downsampleImageToDataUrl(
  blob: Blob,
  resizeOptions: ImageResizeOptions = {},
): Promise<string> {
  let maxBytes: number = resizeOptions.maxBytes ?? 71680,
    maxEdge: number = resizeOptions.maxEdge ?? 1280,
    image = await decodeImageBlob(
      blob,
      Math.max(MIN_DOWNSAMPLE_EDGE, maxEdge),
    );
  try {
    let edge = Math.max(
        MIN_DOWNSAMPLE_EDGE,
        Math.min(maxEdge, Math.max(image.width, image.height)),
      ),
      smallestDataUrl: string | undefined;
    for (; edge >= MIN_DOWNSAMPLE_EDGE; ) {
      for (let quality of DATA_URL_ENCODING_QUALITIES) {
        let dataUrl =
          encodeDownsampledImage(image, edge, quality, "image/webp") ??
          encodeDownsampledImage(image, edge, quality, "image/jpeg");
        if (dataUrl && dataUrl.length <= maxBytes) return dataUrl;
        dataUrl &&
          (!smallestDataUrl || dataUrl.length < smallestDataUrl.length) &&
          (smallestDataUrl = dataUrl);
      }
      edge = Math.floor(edge * IMAGE_RESIZE_STEP);
    }
    throw new Error(
      "could not fit the image into " +
        String(maxBytes) +
        " bytes" +
        (smallestDataUrl ? " (smallest attempt: " + String(smallestDataUrl.length) + ")" : ""),
    );
  } finally {
    image.close();
  }
}
async function encodeDownsampledBlob(
  image: ImageBitmap,
  maxEdge: number,
  quality: number,
  mimeType: string,
): Promise<Blob | undefined> {
  let scale = Math.min(
      1,
      maxEdge / Math.max(image.width, image.height),
    ),
    width = Math.max(1, Math.round(image.width * scale)),
    height = Math.max(1, Math.round(image.height * scale)),
    canvas = (document).createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  let drawingContext = canvas.getContext("2d");
  if (!drawingContext) return;
  drawingContext.drawImage(image, 0, 0, width, height);
  let encodedBlob = await new Promise<Blob | null>(
    (resolve: (blob: Blob | null) => void): void => canvas.toBlob(resolve, mimeType, quality),
  );
  return encodedBlob !== null && encodedBlob.type === mimeType ? encodedBlob : undefined;
}
async function downsampleImageBlob(
  blob: Blob,
  resizeOptions: ImageResizeOptions = {},
): Promise<Blob> {
  let maxEdge: number = resizeOptions.maxEdge ?? 2560,
    maxBytes: number = resizeOptions.maxBytes ?? 1.5 * 1024 * 1024,
    image = await decodeImageBlob(blob, maxEdge);
  try {
    let edge = Math.max(
      MIN_DOWNSAMPLE_EDGE,
      Math.min(maxEdge, Math.max(image.width, image.height)),
    );
    for (; edge >= MIN_DOWNSAMPLE_EDGE; ) {
      for (let quality of BLOB_ENCODING_QUALITIES) {
        let encodedBlob =
          (await encodeDownsampledBlob(
            image,
            edge,
            quality,
            "image/webp",
          )) ??
          (await encodeDownsampledBlob(image, edge, quality, "image/jpeg"));
        if (encodedBlob && encodedBlob.size <= maxBytes) return encodedBlob;
      }
      edge = Math.floor(edge * IMAGE_RESIZE_STEP);
    }
    throw new Error(
      "could not fit the image into " + String(maxBytes) + " bytes",
    );
  } finally {
    image.close();
  }
}
function isImageFile(file: string | Blob): boolean {
  // 调用处实际传入的都是文件对象；保持原实现直接读取 type。
  return (file as Blob).type.startsWith("image/");
}
export {
  decodeImageBlob,
  downsampleImageBlob,
  downsampleImageToDataUrl,
  encodeDownsampledBlob,
  encodeDownsampledImage,
  isImageFile,
  isSvgMimeType,
  IMAGE_RESIZE_STEP as PlatformImageProcessingConstant,
  DATA_URL_ENCODING_QUALITIES as PlatformImageProcessingItems,
  MIN_DOWNSAMPLE_EDGE as PlatformImageProcessingLimit,
  rasterizeSvg,
};
