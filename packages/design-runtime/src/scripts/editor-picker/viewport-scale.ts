import type { Size } from "../../contracts/geometry";
import { boundsWithoutTransform, computedTransformMatrix, elementLayoutDimensions } from "./element-transform-geometry";

/** Element box and zoom of a preview element, in the element's own CSS pixels. */
export interface ElementScale {
  s: number;
  w: number;
  h: number;
  ew: number;
  eh: number;
  ox: number;
  oy: number;
}

/** Measurement routines share the preview's current zoom as a fallback for boxes without a measurable size. */
export function createViewportScaleReader(readViewportScale: () => number) {
  function inferredElementScale(
    this: unknown,
    element: Element,
    previewBounds: DOMRect,
    ..._unusedArgs: unknown[]
  ): ElementScale {
    var layoutBounds: DOMRect = boundsWithoutTransform(element) || previewBounds;
    var layoutSize: Size = elementLayoutDimensions(element);
    var computed: CSSStyleDeclaration = getComputedStyle(element);
    var cssWidth: number = parseFloat(computed.width);
    if (cssWidth > 0 && computed.boxSizing !== "border-box") {
      cssWidth +=
        (parseFloat(computed.paddingLeft) || 0) +
        (parseFloat(computed.paddingRight) || 0) +
        (parseFloat(computed.borderLeftWidth) || 0) +
        (parseFloat(computed.borderRightWidth) || 0);
    }
    var layoutWidth: number = cssWidth > 0 && Math.abs(cssWidth - layoutSize.w) < 1 ? cssWidth : layoutSize.w;
    var scale: number =
      layoutWidth > 0 && layoutBounds.width > 0
        ? layoutBounds.width / layoutWidth
        : elementViewportScale(element);
    if (!(scale > 0) || !isFinite(scale)) {
      scale = 1;
    }
    return {
      s: scale,
      w: Math.ceil(previewBounds.width / scale),
      h: Math.ceil(previewBounds.height / scale),
      ew: Math.ceil(layoutWidth) || Math.ceil(layoutBounds.width / scale),
      eh: Math.ceil(layoutSize.h) || Math.ceil(layoutBounds.height / scale),
      ox: Math.round((layoutBounds.left - previewBounds.left) / scale),
      oy: Math.round((layoutBounds.top - previewBounds.top) / scale),
    };
  }
  function parentLayoutScale(
    this: unknown,
    element: Element,
    ..._unusedArgs: unknown[]
  ): number {
    var matrix: { none?: boolean } | null = element && computedTransformMatrix(element);
    if (!matrix || matrix.none) return elementViewportScale(element);
    for (
      var parent: Element | null = element.parentElement;
      parent &&
      parent.parentElement &&
      // 原实现按 HTMLElement 的布局尺寸判断父级，Element 声明类型没有该字段
      !((parent as HTMLElement).offsetWidth > 0 || (parent as HTMLElement).offsetHeight > 0);

    )
      parent = parent.parentElement;
    return elementViewportScale(parent || element);
  }
  function elementViewportScale(
    this: unknown,
    element?: Element | null,
    ..._unusedArgs: unknown[]
  ): number {
    try {
      if (element && element.getBoundingClientRect) {
        var bounds: DOMRect = element.getBoundingClientRect();
        // 原实现按 HTMLElement 的布局尺寸换算，Element 声明类型没有 offsetWidth/offsetHeight
        if ((element as HTMLElement).offsetWidth > 0 && bounds.width > 0)
          return bounds.width / (element as HTMLElement).offsetWidth;
        if ((element as HTMLElement).offsetHeight > 0 && bounds.height > 0)
          return bounds.height / (element as HTMLElement).offsetHeight;
      }
    } catch {}
    return readViewportScale() || 1;
  }
  return { inferredElementScale, parentLayoutScale, elementViewportScale };
}
