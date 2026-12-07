/** Restored application module; prepare first, initialize in original order. */
import type {
  GroupCaptureMetrics,
  GroupLayoutCapture,
  GroupLayoutConstraints,
} from "../../contracts/layout-group";

/** 捕获脚本在预览帧里测得的三个角基准。 */
interface CaptureAnchorBasis {
  ox: number;
  oy: number;
  ux: number;
  uy: number;
  vx: number;
  vy: number;
}

/** 一组插入到容器里的测量锚点。 */
interface CaptureAnchorSet {
  container: Element;
  fixed: boolean;
  made: Element[];
  a: CaptureAnchorBasis | null;
  b: CaptureAnchorBasis | null;
}

/** 参与测量的元素及其计算样式。 */
interface CaptureRecord {
  el: Element;
  cs: CSSStyleDeclaration;
  fixed: boolean;
  abs: boolean;
  rendered: GroupLayoutConstraints | null;
}

const LayoutGroupCaptureBackgroundColorBorderStyleBorderColorValues = [
  "background-color",
  "border-style",
  "border-color",
  "border-top-width",
  "border-right-width",
  "border-bottom-width",
  "border-left-width",
  "border-top-left-radius",
  "border-top-right-radius",
  "border-bottom-right-radius",
  "border-bottom-left-radius",
  "padding-top",
  "padding-right",
  "padding-bottom",
  "padding-left",
];
function captureGroupLayout(
  scopeName: string,
  tids: number[],
  ancestorTids: number[],
  textStyleProps: string[] | null,
  carryProps: string[],
  metrics: GroupCaptureMetrics,
): Array<GroupLayoutCapture | null> | null {
  let transformProps: string[] = ["transform", "translate", "rotate", "scale"];
  function scopeNameOf(element: Element): string | null {
    let host = element.hasAttribute("data-sc-name")
        ? element.parentElement
        : element,
      scopeElement = host ? host.closest("[data-sc-name]") : null;
    return scopeElement ? scopeElement.getAttribute("data-sc-name") : null;
  }
  function findElementByTid(tid: number): Element | null {
    let matches = document.querySelectorAll(
      '[data-dc-tpl="' + String(tid) + '"]',
    );
    for (let i = 0; i < matches.length; i++) {
      let candidate = matches[i];
      if (
        scopeNameOf(candidate) === scopeName &&
        !candidate.closest("[data-dc-editor-overlay]")
      )
        return candidate;
    }
    return null;
  }
  let toNumber: (text: string) => number = function (text: string): number {
      let parsed = parseFloat(text);
      return isFinite(parsed) ? parsed : 0;
    },
    restoreActions: Array<() => void> = [];
  function pinStyle(element: Element, extraStyle: string): void {
    let attribute = element.getAttribute("style"),
      baseStyle = (attribute || "") + ";transition:none!important";
    element.setAttribute("style", baseStyle + extraStyle);
    restoreActions.push(function (): void {
      element.setAttribute("style", baseStyle);
      element.getBoundingClientRect();
      attribute === null
        ? element.removeAttribute("style")
        : element.setAttribute("style", attribute);
    });
  }
  function transformSignature(computedStyle: CSSStyleDeclaration): string {
    let text = "";
    for (let i = 0; i < transformProps.length; i++)
      text +=
        ";" +
        transformProps[i] +
        ":" +
        (computedStyle.getPropertyValue(transformProps[i]) || "none");
    return text;
  }
  function readTransformValues(element: Element): string[] | null {
    let values: string[] = [];
    for (let i = 0; i < transformProps.length; i++) {
      let entry = readStyleMapValue(element, transformProps[i]);
      if (entry === null) return null;
      values.push(entry || "none");
    }
    return values;
  }
  function measureInSandbox(
    element: Element,
    parent: Node,
    beforeNode: Node | null,
    shouldWrap: boolean,
    measure: (clone: Element) => void,
  ): void {
    // 运行时保证：cloneNode(false) 复制的是元素节点本身；元素与 SVG 元素都提供 style。
    let clone = element.cloneNode(false) as Element & { style: CSSStyleDeclaration };
    element.firstChild &&
      clone.appendChild(document.createTextNode("x"));
    clone.style.setProperty("transition", "none", "important");
    clone.style.setProperty("animation", "none", "important");
    let container = clone;
    shouldWrap &&
      ((container = document.createElement("div")),
      container.appendChild(clone));
    try {
      parent.insertBefore(container, beforeNode);
      measure(clone);
    } finally {
      container.parentNode && container.parentNode.removeChild(container);
    }
  }
  let anchorSets: CaptureAnchorSet[] = [];
  function findAnchorSet(container: Element, fixed: boolean): CaptureAnchorSet | null {
    for (let i = 0; i < anchorSets.length; i++)
      if (
        anchorSets[i].container === container &&
        anchorSets[i].fixed === fixed
      )
        return anchorSets[i];
    return null;
  }
  function createAnchors(
    container: Element,
    fixed: boolean,
    beforeNode: Node | null,
  ): void {
    if (findAnchorSet(container, fixed)) return;
    let anchorSet: CaptureAnchorSet = {
      container: container,
      fixed: fixed,
      made: [],
      a: null,
      b: null,
    };
    anchorSets.push(anchorSet);
    restoreActions.push(function (): void {
      for (let i = 0; i < anchorSet.made.length; i++)
        // 运行时保证：条件已确认该锚点仍在文档里，父节点非空。
        anchorSet.made[i].parentNode &&
          anchorSet.made[i].parentNode!.removeChild(anchorSet.made[i]);
    });
    let corners: number[][] = [
      [0, 0],
      [100, 0],
      [0, 100],
    ];
    for (let i = 0; i < 3; i++) {
      let marker = document.createElement("div");
      marker.style.cssText =
        "all:initial!important;display:block!important;position:" +
        (fixed ? "fixed" : "absolute") +
        "!important;left:" +
        String(corners[i][0]) +
        "px!important;top:" +
        String(corners[i][1]) +
        "px!important;width:0!important;height:0!important;visibility:hidden!important;pointer-events:none!important";
      anchorSet.made.push(marker);
      container.insertBefore(
        marker,
        beforeNode && beforeNode.parentNode === container ? beforeNode : null,
      );
    }
  }
  function measureAnchors(slot: "a" | "b"): void {
    for (let i = 0; i < anchorSets.length; i++) {
      let points = anchorSets[i].made.map(function (
        marker: Element,
      ): [number, number] {
        let bounds = marker.getBoundingClientRect();
        return [bounds.left, bounds.top];
      });
      points.length < 3 ||
        (anchorSets[i][slot] = {
          ox: points[0][0],
          oy: points[0][1],
          ux: (points[1][0] - points[0][0]) / 100,
          uy: (points[1][1] - points[0][1]) / 100,
          vx: (points[2][0] - points[0][0]) / 100,
          vy: (points[2][1] - points[0][1]) / 100,
        });
    }
  }
  function isSameBasis(basisA: CaptureAnchorBasis, basisB: CaptureAnchorBasis): boolean {
    return (
      Math.abs(basisA.ux - basisB.ux) < 0.002 &&
      Math.abs(basisA.uy - basisB.uy) < 0.002 &&
      Math.abs(basisA.vx - basisB.vx) < 0.002 &&
      Math.abs(basisA.vy - basisB.vy) < 0.002
    );
  }
  function readStyleMapValue(element: Element, property: string): string | null {
    // 运行时保证：computedStyleMap 在不支持的浏览器上不存在，下面的 typeof 检查兜住缺失。
    let computedStyleMap = element.computedStyleMap;
    if (typeof computedStyleMap != "function") return null;
    try {
      let entry = computedStyleMap.call(element).get(property);
      return entry == null ? "" : String(entry);
    } catch {
      return null;
    }
  }
  let opaqueTagPattern =
      /^(INPUT|SELECT|TEXTAREA|OPTION|IMG|IFRAME|VIDEO|AUDIO|CANVAS|OBJECT|EMBED|SCRIPT|LINK|STYLE)$/,
    elements: Array<Element | null> = [],
    firstElement: Element | null = null;
  for (let i = 0; i < tids.length; i++) {
    let element = findElementByTid(tids[i]);
    elements.push(element);
    element && !firstElement && (firstElement = element);
  }
  if (!firstElement) return null;
  let scopeRoot: Element | null = null;
  for (let i = 0; i < ancestorTids.length && !scopeRoot; i++)
    scopeRoot = findElementByTid(ancestorTids[i]);
  if (!scopeRoot) {
    let ancestorElement = firstElement.hasAttribute("data-sc-name")
      ? firstElement.parentElement
      : firstElement;
    scopeRoot = ancestorElement ? ancestorElement.closest("[data-sc-name]") : null;
  }
  if (!scopeRoot) return null;
  let groupRoot = scopeRoot,
    records: CaptureRecord[] = [],
    hoverAncestors: Element[] = [],
    hoverTransformStates: Array<[Element, string[]]> = [],
    layouts: Array<GroupLayoutCapture | null> = [],
    rects: DOMRect[] = [];
  try {
    for (let i = 0; i < elements.length; i++) {
      let element = elements[i];
      if (
        !element ||
        !element.parentElement ||
        !groupRoot.contains(element) ||
        element === groupRoot
      )
        continue;
      let computed = getComputedStyle(element),
        widthValue = readStyleMapValue(element, "width"),
        rendered: GroupLayoutConstraints | null = null;
      if (widthValue !== null) {
        let heightValue = readStyleMapValue(element, "height") || "",
          sidesPinned = ["left", "right", "top", "bottom"].map(function (
            side: string,
          ): boolean {
            return (readStyleMapValue(element, side) || "auto") !== "auto";
          }),
          hasAutoMargin = [
            "margin-left",
            "margin-right",
            "margin-top",
            "margin-bottom",
          ].some(function (property: string): boolean {
            return readStyleMapValue(element, property) === "auto";
          });
        rendered = {
          widthAuto: widthValue === "auto",
          heightAuto: heightValue === "auto",
          widthPercent: widthValue.indexOf("%") >= 0,
          heightPercent: heightValue.indexOf("%") >= 0,
          left: sidesPinned[0],
          right: sidesPinned[1],
          top: sidesPinned[2],
          bottom: sidesPinned[3],
          marginAuto: hasAutoMargin,
        };
      }
      records.push({
        el: element,
        cs: computed,
        fixed: computed.position === "fixed",
        abs: computed.position === "absolute",
        rendered: rendered,
      });
      for (
        let parentElement: Element | null = element.parentElement;
        parentElement && parentElement !== groupRoot;
        parentElement = parentElement.parentElement
      ) {
        if (
          hoverAncestors.indexOf(parentElement) >= 0 ||
          !parentElement.matches(":hover") ||
          !parentElement.parentNode ||
          opaqueTagPattern.test(parentElement.tagName) ||
          parentElement.tagName.indexOf("-") >= 0
        )
          continue;
        hoverAncestors.push(parentElement);
        let baselineTransforms = readTransformValues(parentElement);
        if (!baselineTransforms) continue;
        let hoverTransforms: string[] | null = null;
        measureInSandbox(
          parentElement,
          parentElement.parentNode,
          parentElement,
          false,
          function (sandboxElement: Element): void {
            hoverTransforms = readTransformValues(sandboxElement);
          },
        );
        // 运行时保证：hoverTransforms 由上面的测量回调写入，类型与声明一致；显式断言避免 TS 按初始值把类型收窄成 null。
        let hoverResult: string[] | null = hoverTransforms as string[] | null;
        !hoverResult ||
          hoverResult.join("|") === baselineTransforms.join("|") ||
          (hoverTransformStates.push([parentElement, hoverResult]),
          pinStyle(
            parentElement,
            hoverResult
              .map(function (transformValue: string, index: number): string {
                return ";" + transformProps[index] + ":" + transformValue + "!important";
              })
              .join(""),
          ));
      }
    }
    for (let i = 0; i < records.length; i++)
      transformSignature(records[i].cs) !==
        ";transform:none;translate:none;rotate:none;scale:none" &&
        pinStyle(
          records[i].el,
          ";transform:none!important;translate:none!important;rotate:none!important;scale:none!important",
        );
    let hasFixed = records.some(function (record: CaptureRecord): boolean {
        return record.fixed;
      }),
      insertBefore: Node | null = null;
    if (records.length > 0) {
      let el = records[records.length - 1].el;
      for (; el.parentElement && el.parentElement !== groupRoot; )
        el = el.parentElement;
      el.parentElement === groupRoot && (insertBefore = textStyleProps ? el.nextSibling : el);
    }
    createAnchors(groupRoot, false, insertBefore);
    hasFixed && createAnchors(groupRoot, true, insertBefore);
    measureAnchors("a");
    for (let i = 0; i < records.length; i++)
      rects.push(records[i].el.getBoundingClientRect());
    for (let i = 0; i < records.length; i++)
      // 运行时保证：记录只在元素有父节点时写入，上面已排除没有父级的目标。
      createAnchors(records[i].el.parentElement!, records[i].fixed, null);
    measureAnchors("b");
  } finally {
    for (let actionIndex = restoreActions.length - 1; actionIndex >= 0; actionIndex--)
      try {
        restoreActions[actionIndex]();
      } catch {}
    restoreActions = [];
  }
  let recordIndex = 0;
  for (let i = 0; i < elements.length; i++) {
    let element = elements[i];
    if (
      !element ||
      !element.parentElement ||
      !groupRoot.contains(element) ||
      element === groupRoot
    ) {
      layouts.push(null);
      continue;
    }
    let record = records[recordIndex],
      rect = rects[recordIndex];
    recordIndex++;
    let elementStyle = record.cs,
      groupAnchors = findAnchorSet(groupRoot, record.fixed),
      parentAnchors = findAnchorSet(element.parentElement, record.fixed),
      groupBasisA = groupAnchors ? groupAnchors.a : null,
      groupBasisB = groupAnchors ? groupAnchors.b : null,
      parentBasisB = parentAnchors ? parentAnchors.b : null,
      determinant = groupBasisA
        ? groupBasisA.ux * groupBasisA.vy - groupBasisA.uy * groupBasisA.vx
        : 0,
      zoomValue = elementStyle.zoom || "1";
    if (
      !groupBasisA ||
      !groupBasisB ||
      !parentBasisB ||
      !rect ||
      Math.abs(determinant) < 1e-6 ||
      elementStyle.display === "none" ||
      !/^(1|normal)$/.test(zoomValue) ||
      (rect.width === 0 &&
        rect.height === 0 &&
        element.getClientRects().length === 0)
    ) {
      layouts.push(null);
      continue;
    }
    let boxWidth = toNumber(elementStyle.width),
      boxHeight = toNumber(elementStyle.height);
    elementStyle.boxSizing !== "border-box" &&
      ((boxWidth +=
        toNumber(elementStyle.paddingLeft) +
        toNumber(elementStyle.paddingRight) +
        toNumber(elementStyle.borderLeftWidth) +
        toNumber(elementStyle.borderRightWidth)),
      (boxHeight +=
        toNumber(elementStyle.paddingTop) +
        toNumber(elementStyle.paddingBottom) +
        toNumber(elementStyle.borderTopWidth) +
        toNumber(elementStyle.borderBottomWidth)));
    // 运行时保证：测量分支只处理有布局的 HTML 元素，SVG 会在上面的 opaque 判断里走另一支。
    let measuredElement = element as HTMLElement,
      isAxisAligned =
        Math.abs(groupBasisA.uy) < 0.001 && Math.abs(groupBasisA.vx) < 0.001;
    toNumber(elementStyle.width) > 0 ||
      (boxWidth = isAxisAligned
        ? rect.width / Math.abs(groupBasisA.ux)
        : measuredElement.offsetWidth || 0);
    toNumber(elementStyle.height) > 0 ||
      (boxHeight = isAxisAligned
        ? rect.height / Math.abs(groupBasisA.vy)
        : measuredElement.offsetHeight || 0);
    let offsetX = rect.left + rect.width / 2 - groupBasisA.ox,
      offsetY = rect.top + rect.height / 2 - groupBasisA.oy,
      centerU =
        (groupBasisA.vy * offsetX - groupBasisA.vx * offsetY) / determinant,
      centerV =
        (groupBasisA.ux * offsetY - groupBasisA.uy * offsetX) / determinant,
      zIndex = 0,
      hasStackingContext = false;
    for (
      let parentElement: Element | null = element.parentElement;
      parentElement && parentElement !== groupRoot;
      parentElement = parentElement.parentElement
    ) {
      let ancestorStyle = getComputedStyle(parentElement),
        ancestorZ = parseInt(ancestorStyle.zIndex, 10),
        ancestorZApplies =
          ancestorStyle.zIndex !== "auto" &&
          (/^(relative|absolute|fixed|sticky)$/.test(ancestorStyle.position) ||
            /flex|grid/.test(
              parentElement.parentElement
                ? getComputedStyle(parentElement.parentElement).display
                : "",
            )),
        ancestorHoverState: string[] | null = null;
      for (let j = 0; j < hoverTransformStates.length; j++)
        hoverTransformStates[j][0] === parentElement &&
          (ancestorHoverState = hoverTransformStates[j][1]);
      let ancestorHasTransform = ancestorHoverState
        ? ancestorHoverState.some(function (transformValue: string): boolean {
            return transformValue !== "none";
          })
        : (!!ancestorStyle.transform && ancestorStyle.transform !== "none") ||
          ["translate", "rotate", "scale"].some(function (
            property: string,
          ): boolean {
            let propertyValue = ancestorStyle.getPropertyValue(property);
            return !!propertyValue && propertyValue !== "none";
          });
      (ancestorZApplies ||
        parseFloat(ancestorStyle.opacity) < 1 ||
        ancestorHasTransform ||
        (ancestorStyle.filter && ancestorStyle.filter !== "none") ||
        ancestorStyle.isolation === "isolate" ||
        (ancestorStyle.mixBlendMode && ancestorStyle.mixBlendMode !== "normal") ||
        /transform|opacity|filter|translate|rotate|scale|perspective|clip-path|mask/.test(
          ancestorStyle.willChange || "",
        ) ||
        /paint|layout|strict|content/.test(ancestorStyle.contain || "") ||
        ancestorStyle.position === "fixed" ||
        ancestorStyle.position === "sticky" ||
        [
          "perspective",
          "clip-path",
          "mask-image",
          "-webkit-mask-image",
          "backdrop-filter",
        ].some(function (property: string): boolean {
          let propertyValue = ancestorStyle.getPropertyValue(property);
          return !!propertyValue && propertyValue !== "none";
        })) &&
        ((zIndex =
          ancestorZApplies && isFinite(ancestorZ) && ancestorZ > 0
            ? Math.min(ancestorZ, 2147483647)
            : 0),
        (hasStackingContext = true));
    }
    let ownZIndex = /^(relative|absolute|fixed|sticky)$/.test(
      elementStyle.position,
    )
      ? parseInt(elementStyle.zIndex, 10)
      : NaN;
    !hasStackingContext &&
      isFinite(ownZIndex) &&
      ownZIndex > zIndex &&
      (zIndex = Math.min(ownZIndex, 2147483647));
    let wraps = false;
    if (
      (element.textContent || "").trim() !== "" &&
      document.createRange
    ) {
      let range = document.createRange();
      range.selectNodeContents(element);
      let lineRects = range.getClientRects();
      for (let count = 1; count < lineRects.length && !wraps; count++)
        Math.abs(lineRects[count].top - lineRects[0].top) >
          lineRects[0].height / 2 && (wraps = true);
    }
    // 运行时保证：上面的循环已确认每个参与测量的元素都有父节点。
    let display = getComputedStyle(element.parentElement!).display,
      paddingBorderWidth =
        elementStyle.boxSizing === "border-box"
          ? 0
          : toNumber(elementStyle.paddingLeft) +
            toNumber(elementStyle.paddingRight) +
            toNumber(elementStyle.borderLeftWidth) +
            toNumber(elementStyle.borderRightWidth),
      pinWidth =
        record.abs || record.fixed
          ? 0
          : metrics.width(elementStyle) ||
            Math.ceil(Math.max(0, boxWidth - paddingBorderWidth) * 100) / 100,
      pinHeight =
        record.abs || record.fixed
          ? 0
          : /flex|grid/.test(display)
            ? Math.ceil(toNumber(elementStyle.height) * 100) / 100
            : metrics.height(element, elementStyle),
      freeze: Record<string, string> | null = null,
      changed: string[] = [],
      carry: Record<string, string> = {},
      lostPosition = false,
      lostWidth = false,
      lostHeight = false,
      lostBoxSizing: "" | "border-box" | "content-box" = "";
    if (textStyleProps)
      if (
        opaqueTagPattern.test(element.tagName) ||
        element.tagName.indexOf("-") >= 0 ||
        !(element instanceof HTMLElement)
      ) {
        freeze = metrics.capture(element, elementStyle, textStyleProps);
        let parentStyle = getComputedStyle(element.parentElement),
          groupStyle = getComputedStyle(groupRoot);
        if (freeze)
          for (let property in freeze)
            parentStyle.getPropertyValue(property) !==
              groupStyle.getPropertyValue(property) && changed.push(property);
      } else {
        let rootCapture: Record<string, string> | null = null,
          rootStyles: Record<string, string> = {},
          hostStyles: Record<string, string> = {},
          snapshotStyles = function (
            sandboxElement: Element,
            target: Record<string, string>,
          ): void {
            let computedSnapshot = getComputedStyle(sandboxElement);
            for (let k = 0; k < carryProps.length; k++)
              target[carryProps[k]] = computedSnapshot.getPropertyValue(
                carryProps[k],
              );
            target.position = computedSnapshot.position;
            target["box-sizing"] = computedSnapshot.boxSizing;
            target.width = readStyleMapValue(sandboxElement, "width") || "";
            target.height = readStyleMapValue(sandboxElement, "height") || "";
          };
        if (element.matches(":hover")) {
          let captureHere: Record<string, string> | null = null,
            captureNext: Record<string, string> | null = null,
            nextStyles: Record<string, string> = {},
            liveStyles: Record<string, string> = {};
          measureInSandbox(
            element,
            element.parentElement,
            element,
            false,
            function (sandboxClone: Element): void {
              captureHere = metrics.capture(
                element,
                getComputedStyle(sandboxClone),
                textStyleProps,
              );
              snapshotStyles(sandboxClone, hostStyles);
            },
          );
          measureInSandbox(
            element,
            element.parentElement,
            element.nextSibling,
            false,
            function (sandboxClone: Element): void {
              captureNext = metrics.capture(
                element,
                getComputedStyle(sandboxClone),
                textStyleProps,
              );
              snapshotStyles(sandboxClone, nextStyles);
            },
          );
          let liveCapture = metrics.capture(element, elementStyle, textStyleProps);
          snapshotStyles(element, liveStyles);
          freeze = captureHere;
          // 运行时保证：两个值由上面的测量回调写入，类型与声明一致；显式断言避免类型被初始值收窄成 null。
          let hoverCapture: Record<string, string> | null = captureHere as Record<string, string> | null,
            nextCapture: Record<string, string> | null = captureNext as Record<string, string> | null;
          if (hoverCapture && nextCapture && liveCapture)
            for (let property in hoverCapture)
              hoverCapture[property] !== nextCapture[property] &&
                liveCapture[property] !== undefined &&
                (hoverCapture[property] = liveCapture[property]);
          for (let property in hostStyles)
            hostStyles[property] !== nextStyles[property] &&
              (hostStyles[property] = liveStyles[property] || "");
        } else
          try {
            pinStyle(element, ";animation:none!important");
            freeze = metrics.capture(
              element,
              getComputedStyle(element),
              textStyleProps,
            );
            snapshotStyles(element, hostStyles);
          } finally {
            // 运行时保证：循环条件已确认栈非空。
            for (; restoreActions.length > 0; ) restoreActions.pop()!();
          }
        measureInSandbox(
          element,
          groupRoot,
          null,
          true,
          function (sandboxClone: Element): void {
            rootCapture = metrics.capture(
              element,
              getComputedStyle(sandboxClone),
              textStyleProps,
            );
            snapshotStyles(sandboxClone, rootStyles);
          },
        );
        if (freeze)
          for (let property in freeze)
            (!rootCapture || rootCapture[property] !== freeze[property]) &&
              changed.push(property);
        let hasBorder = [
          "border-top-width",
          "border-right-width",
          "border-bottom-width",
          "border-left-width",
        ].some(function (property: string): boolean {
          return toNumber(hostStyles[property] || "") > 0;
        });
        for (let k = 0; k < carryProps.length; k++) {
          let property = carryProps[k];
          (!hasBorder &&
            (property === "border-style" || property === "border-color")) ||
            (hostStyles[property] !== rootStyles[property] &&
              (carry[property] = hostStyles[property] || ""));
        }
        lostPosition = hostStyles.position !== rootStyles.position;
        lostWidth =
          hostStyles.width !== rootStyles.width &&
          hostStyles.width !== "auto" &&
          hostStyles.width !== "";
        lostHeight =
          hostStyles.height !== rootStyles.height &&
          hostStyles.height !== "auto" &&
          hostStyles.height !== "";
        hostStyles["box-sizing"] !== rootStyles["box-sizing"] &&
          (lostBoxSizing =
            hostStyles["box-sizing"] === "border-box"
              ? "border-box"
              : "content-box");
        if (readStyleMapValue(element, "width") === null) {
          let inPlaceSize: string[] = ["", ""],
            rootSize: string[] = ["", ""];
          measureInSandbox(
            element,
            element.parentElement,
            element,
            false,
            function (sandboxClone: Element): void {
              let computedSnapshot = getComputedStyle(sandboxClone);
              inPlaceSize = [computedSnapshot.width, computedSnapshot.height];
            },
          );
          measureInSandbox(
            element,
            groupRoot,
            null,
            true,
            function (sandboxClone: Element): void {
              let computedSnapshot = getComputedStyle(sandboxClone);
              rootSize = [computedSnapshot.width, computedSnapshot.height];
            },
          );
          lostWidth = inPlaceSize[0] !== rootSize[0];
          lostHeight = inPlaceSize[1] !== rootSize[1];
        }
      }
    layouts.push({
      left: centerU - boxWidth / 2,
      top: centerV - boxHeight / 2,
      width: boxWidth,
      height: boxHeight,
      marginLeft: toNumber(elementStyle.marginLeft),
      marginTop: toNumber(elementStyle.marginTop),
      marginRight: toNumber(elementStyle.marginRight),
      marginBottom: toNumber(elementStyle.marginBottom),
      cssWidth: Math.ceil(toNumber(elementStyle.width) * 100) / 100,
      cssHeight: Math.ceil(toNumber(elementStyle.height) * 100) / 100,
      position: record.fixed ? "fixed" : record.abs ? "absolute" : "flow",
      pinWidth: pinWidth,
      pinHeight: pinHeight,
      freeze: freeze,
      changed: changed,
      carry: carry,
      lostPosition: lostPosition,
      lostWidth: lostWidth,
      lostHeight: lostHeight,
      lostBoxSizing: lostBoxSizing,
      rendered: record.rendered,
      transformed: !isSameBasis(parentBasisB, groupBasisB),
      sameSpace:
        isSameBasis(parentBasisB, groupBasisB) &&
        Math.abs(parentBasisB.ox - groupBasisB.ox) < 0.01 &&
        Math.abs(parentBasisB.oy - groupBasisB.oy) < 0.01,
      zIndex: zIndex,
      localZ: hasStackingContext && isFinite(ownZIndex) && ownZIndex > 0,
      liftable:
        !/^(LI|TR|TD|TH|THEAD|TBODY|TFOOT|CAPTION|COL|COLGROUP)$/.test(
          element.tagName,
        ) &&
        !(
          !record.abs &&
          !record.fixed &&
          (/^table-/.test(elementStyle.display) || elementStyle.display === "list-item")
        ),
      positioned: /^(relative|absolute|fixed|sticky)$/.test(elementStyle.position),
      wraps: wraps,
      opaque:
        opaqueTagPattern.test(element.tagName) ||
        element.tagName.indexOf("-") >= 0 ||
        !(element instanceof HTMLElement),
    });
  }
  return layouts;
}
export {
  captureGroupLayout,
  LayoutGroupCaptureBackgroundColorBorderStyleBorderColorValues,
};
