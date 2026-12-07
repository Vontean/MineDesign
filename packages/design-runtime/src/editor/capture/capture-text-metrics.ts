/**
 * 探测页面的缩放下文字宽度是否仍按整数像素取整（截图要据此决定能否沿用当前缩放）。
 * 返回 `scale`（按它取整可用）、1（按 1 可用）或 0（都不可用，或不是 XHTML 文档）。
 */
export function adjustCaptureTextMetrics(doc: Document, scale: number): number {
  const documentElement = doc.documentElement;
  if (
    !documentElement ||
    documentElement.namespaceURI !== "http://www.w3.org/1999/xhtml"
  )
    return 0;
  let callback = (candidateScale: number): boolean => {
    let isNonIntegralScale = (
        sampleCount: number,
        sampleScale: number,
      ): boolean =>
        Math.abs(Math.floor((sampleCount + 0.25) * sampleScale) / sampleScale - sampleCount) >
          0.2 &&
        Math.abs(Math.round((sampleCount + 0.25) * sampleScale) / sampleScale - sampleCount) >
          0.2,
      items: number[] = [];
    for (let count = 64; count < 1024 && items.length < 4; count++)
      (candidateScale === 1 || isNonIntegralScale(count, 1 / candidateScale)) &&
        isNonIntegralScale(count, 60 / (64 * candidateScale)) &&
        items.push(count);
    if (items.length < 4) return false;
    let value = doc.createElement("x-layout-probe");
    documentElement.appendChild(value);
    let measureWidth = (sampleCount: number): number => (
        (value.style.cssText =
          "all:initial;display:block;position:absolute;visibility:hidden;left:0;top:0;height:0;width:" +
          String(sampleCount / (64 * candidateScale)) +
          "px"),
        value.getBoundingClientRect().width * candidateScale * 64
      ),
      flag = true;
    for (let index = 0; index < items.length; index++)
      Math.abs(measureWidth(items[index] + 0.25) - items[index]) >= 0.05 &&
        (flag = false);
    let measuredWidth = measureWidth(items[0] + 0.625);
    Math.abs(measuredWidth - Math.round(measuredWidth)) >= 0.05 && (flag = false);
    value.remove();
    return flag;
  };
  return isFinite(scale) &&
    scale > 0 &&
    scale !== 1 &&
    callback(scale)
    ? scale
    : callback(1)
      ? 1
      : 0;
}
