/** 页面报告"图片没能嵌入"的警告关键词。 */
export const EMBED_FAILURE_WARNING_PHRASES: readonly string[] = ["image could not be embedded"];
/** 页面报告"字体用了后备字体"的警告关键词。 */
export const FONT_FALLBACK_WARNING_PHRASES: readonly string[] = ["a fallback face is used", "fonts may fall back"];

/** `data:...;base64,xxx` 解码成字节；不是 base64 data URL 或解码失败时返回空数组。 */
export function dataUrlToBytes(dataUrl: string): Uint8Array<ArrayBuffer> {
  const separator = dataUrl.indexOf(",");
  if (separator < 0 || !dataUrl.slice(0, separator).endsWith(";base64")) return new Uint8Array(0);
  try {
    const value = atob(dataUrl.slice(separator + 1));
    const decodedBytes = new Uint8Array(value.length);
    for (let index = 0; index < value.length; index++) decodedBytes[index] = value.charCodeAt(index);
    return decodedBytes;
  } catch {
    return new Uint8Array(0);
  }
}

/** 警告里含任一关键词的条目（逐条计）；`warnings` 不是数组时为空。 */
export function matchingExportWarnings(warnings: unknown, phrases: readonly string[]): string[] {
  return Array.isArray(warnings)
    ? warnings.filter((warning): warning is string => typeof warning == "string" && phrases.some((phrase) => warning.includes(phrase)))
    : [];
}

export function countMatchingExportWarnings(warnings: unknown, phrases: readonly string[]): number {
  return matchingExportWarnings(warnings, phrases).length;
}

/** 合并两份警告：已有的保留，新警告里出现次数多出来的部分追加。 */
export function mergeExportWarnings(existingWarnings: readonly string[], newWarnings: readonly string[]): string[] {
  const items = [...existingWarnings];
  for (const value of new Set(newWarnings)) {
    const additionalCount =
      newWarnings.filter((warning) => warning === value).length - existingWarnings.filter((warning) => warning === value).length;
    for (let index = 0; index < additionalCount; index++) items.push(value);
  }
  return items;
}

/** 把一次截图结果（`w` 字段是页面警告）里匹配的警告并入 `warnings`。 */
export function collectCaptureWarnings(warnings: readonly string[], captureResult: object | null, warningPhrases: readonly string[]): string[] {
  return mergeExportWarnings(
    warnings,
    matchingExportWarnings(captureResult !== null && "w" in captureResult ? captureResult.w : undefined, warningPhrases),
  );
}

/** 截图失败的原因，写成能接在"…because"之后的一句话，给用户看。 */
export function describeCaptureFailure(error: unknown): string {
  const value = error instanceof Error ? error.message : "";
  return /^executeJavaScript timed out/.test(value)
    ? "it took too long to draw; try again once it has finished loading"
    : /^preview is blocked/.test(value)
      ? "its preview is stopped; reload it first"
      : /svg load failed|URI/.test(value)
        ? "something in its HTML can’t be drawn as an image"
        : "its page hit an error while it was being drawn";
}
