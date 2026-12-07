/**
 * 流式文档（body 为根）首个流内块的上外边距"尾巴"：让截图从与浏览器一致的位置起算。
 * 不是 body、或布局不满足条件时返回 0。函数体会经 `toString()` 注入预览页，必须自包含。
 */
function calculateFlowTail(
  doc: Document,
  getComputedStyle: (element: Element) => CSSStyleDeclaration,
  flowRoot: HTMLElement,
): number {
  if (flowRoot !== doc.body) return 0;
  let callback = (cssValue: string): number => parseFloat(cssValue) || 0,
    value = getComputedStyle(flowRoot),
    isFlowBlock = (styles: CSSStyleDeclaration): boolean =>
      /^(block|list-item)$/.test(styles.display) &&
      callback(styles.paddingTop) === 0 &&
      callback(styles.borderTopWidth) === 0;
  if (!isFlowBlock(value) || getComputedStyle(doc.documentElement).display !== "block")
    return 0;
  let isUnsetTransform = (propertyValue: string | undefined): boolean =>
    propertyValue === undefined || propertyValue === "" || propertyValue === "none";
  if (
    value.position !== "static" ||
    value.float !== "none" ||
    !isUnsetTransform(value.transform) ||
    !isUnsetTransform(value.translate) ||
    !isUnsetTransform(value.rotate) ||
    !isUnsetTransform(value.scale)
  )
    return 0;
  let findFirstFlowChild = (element: Element): Element | null => {
      for (
        let firstChild = element.firstChild;
        firstChild !== null;
        firstChild = firstChild.nextSibling
      ) {
        if (firstChild.nodeType === 3 && (firstChild as Text).data.trim() !== "")
          return null;
        if (firstChild.nodeType !== 1) continue;
        let childStyles = getComputedStyle(firstChild as Element);
        if (
          !(
            childStyles.display === "none" ||
            childStyles.position === "absolute" ||
            childStyles.position === "fixed" ||
            childStyles.float !== "none"
          )
        )
          return /^(inline|contents|ruby)/.test(childStyles.display)
            ? null
            : (firstChild as Element);
      }
      return null;
    },
    firstFlowChild = findFirstFlowChild(flowRoot);
  if (firstFlowChild === null) return 0;
  let bounds = flowRoot.getBoundingClientRect(),
    layoutScale = flowRoot.offsetWidth || 0,
    documentScale =
      layoutScale > 0 && bounds.width > 0 ? bounds.width / layoutScale : 1;
  if (firstFlowChild.getBoundingClientRect().top - bounds.top > 0.5) return 0;
  let documentElement = doc.documentElement,
    rootStyles = getComputedStyle(documentElement),
    flowOffset =
      (bounds.top -
        (documentElement.getBoundingClientRect().top +
          callback(rootStyles.borderTopWidth) +
          callback(rootStyles.paddingTop))) /
      documentScale,
    marginTop = callback(value.marginTop);
  if (
    doc.compatMode !== "BackCompat" &&
    (marginTop <= 0 || flowOffset > marginTop + 0.5)
  )
    return Math.max(0, flowOffset);
  let index = 0,
    currentChild: Element | null = firstFlowChild;
  for (
    let depth = 0;
    currentChild !== null &&
    depth < 32 &&
    !(currentChild.getBoundingClientRect().top - bounds.top > 0.5);
    depth++
  ) {
    let currentStyles = getComputedStyle(currentChild);
    if (callback(currentStyles.marginTop) < 0) return 0;
    index = Math.max(index, callback(currentStyles.marginTop));
    if (!isFlowBlock(currentStyles) || currentStyles.overflowY !== "visible") break;
    currentChild = findFirstFlowChild(currentChild);
  }
  return doc.compatMode === "BackCompat"
    ? index
    : Math.min(index, Math.max(0, flowOffset));
}
export {
  calculateFlowTail,
};
