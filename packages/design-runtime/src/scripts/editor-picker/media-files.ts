export function isMediaFile(
  this: void,
  mediaType?: string,
  fileName?: string,
  ..._unusedArgs: unknown[]
): boolean {
  mediaType = mediaType || "";
  return mediaType === ""
    ? String(fileName || "")
        .slice(-4)
        .toLowerCase() === ".mov"
    : mediaType.indexOf("image/") === 0 || mediaType.indexOf("video/") === 0;
}
