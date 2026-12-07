/** zlib 压缩流长度的上界（deflate 存储块的开销 + zlib 头尾）。 */
export function deflateSizeBound(byteLength: number): number {
  return (
    byteLength +
    Math.floor(byteLength / 4096) +
    Math.floor(byteLength / 16384) +
    Math.floor(byteLength / 33554432) +
    13
  );
}
/**
 * 校验页面给的无损图：必须是对象，尺寸与 JPEG 一致，zlib 流的头部与长度合理。
 * 不符时抛出带原因的 Error（PDF 导出据此放弃无损图）。
 */
export function validateLosslessPicture(picture: unknown, jpegSize: { width: number; height: number }): void {
  if (typeof picture != "object" || picture === null)
    throw new Error("its lossless picture is not an object");
  const { width, height, zlib } = picture as { width?: unknown; height?: unknown; zlib?: unknown };
  if (
    typeof width != "number" ||
    typeof height != "number" ||
    !Number.isInteger(width) ||
    !Number.isInteger(height) ||
    width !== jpegSize.width ||
    height !== jpegSize.height
  )
    throw new Error(
      "its lossless picture is " +
        String(width) +
        "\xD7" +
        String(height) +
        " pixels but its JPEG is " +
        String(jpegSize.width) +
        "\xD7" +
        String(jpegSize.height),
    );
  if (
    Object.prototype.toString.call(zlib) !== "[object Uint8Array]" ||
    (zlib as Uint8Array).length < 8 ||
    (zlib as Uint8Array).length > deflateSizeBound(width * height * 3) ||
    ((zlib as Uint8Array)[0] & 15) !== 8 ||
    (zlib as Uint8Array)[0] >> 4 > 7 ||
    (((zlib as Uint8Array)[0] << 8) | (zlib as Uint8Array)[1]) % 31 !== 0 ||
    ((zlib as Uint8Array)[1] & 32) !== 0
  )
    throw new Error(
      "its lossless picture is not a zlib stream of its pixels",
    );
}
