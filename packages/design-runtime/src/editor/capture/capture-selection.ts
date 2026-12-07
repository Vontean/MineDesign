/** 选区测量结果：找不到选区、选区零尺寸，或选区根元素及其布局尺寸。 */
export type CaptureSelectionResult = { e: "no-selection" | "zero-size" } | { root: Element; w: number; h: number };

/**
 * 在预览页内找到要截的选区根元素并量出布局尺寸（SVG 元素取最外层 svg）。
 * 函数体会经 `toString()` 注入预览页，必须自包含，不能引用模块作用域。
 */
function captureSelectionSvg(
  element: ParentNode,
  selector?: string,
  selectionSize?: { w: number; h: number } | null,
  scrollContainer?: boolean | null,
): CaptureSelectionResult {
  let selectedElement = element.querySelector(selector || "[data-dc-editor-selected]") as SVGElement | null;
  if (!selectedElement)
    return {
      e: "no-selection",
    };
  let svgRoot = ((selectedElement.ownerSVGElement != null && selectedElement.closest("svg")) ||
      selectedElement) as unknown as HTMLElement,
    width = svgRoot.offsetWidth || 0,
    height = svgRoot.offsetHeight || 0;
  if (!width || !height) {
    let bounds = svgRoot.getBoundingClientRect(),
      count = 1;
    for (
      let parentElement = svgRoot.parentElement;
      parentElement;
      parentElement = parentElement.parentElement
    )
      if (parentElement.offsetWidth > 0) {
        let parentBounds = parentElement.getBoundingClientRect();
        if (parentBounds.width > 0) {
          count = parentBounds.width / parentElement.offsetWidth;
          break;
        }
      }
    width = Math.round(bounds.width / count) || width;
    height = Math.round(bounds.height / count) || height;
  }
  selectionSize &&
    width > 0 &&
    ((width = selectionSize.w),
    (height = Math.max(
      selectionSize.h,
      height,
      (scrollContainer && svgRoot.scrollHeight) || 0,
    )));
  return !width || !height
    ? {
        e: "zero-size",
      }
    : {
        root: svgRoot,
        w: width,
        h: height,
      };
}
export {
  captureSelectionSvg,
};
