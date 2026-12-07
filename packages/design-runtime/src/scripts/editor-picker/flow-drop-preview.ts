import { effectiveTransformSigns } from "./element-transform-geometry";

interface FlowSlot {
  targetTid: number | null;
  position: "root-end" | "into" | "before" | "after";
  n: number;
}

interface FlowDropOptions {
  unwrap(element: Element): Element;
  templateId(element: Element): number;
  overlayRoot(): HTMLElement;
  isParked(): boolean;
  stroke: string;
}

export function createFlowDropPreview(options: FlowDropOptions) {
  function flowChildren(
    this: unknown,
    container: Element,
    source?: Element | null,
    excluded?: Element[] | null,
    ..._unusedArgs: unknown[]
  ): Element[] {
    for (
      var children: Element[] = [], index = 0;
      index < container.children.length;
      index++
    ) {
      var child: Element = container.children[index];
      if (
        !(child === source || (excluded && excluded.indexOf(child) >= 0)) &&
        !(!child.getAttribute || child.getAttribute("data-dc-tpl") == null)
      ) {
        var positioning: string = getComputedStyle(child).position;
        if (!(positioning === "absolute" || positioning === "fixed")) {
          children.push(child);
        }
      }
    }
    return children;
  }
  function flowInsertionCounts(
    this: unknown,
    children: Element[],
    source?: Element | null,
    excluded?: Element[] | null,
    ..._unusedArgs: unknown[]
  ): number[] {
    for (
      var indices: number[] = [], count = 0, index = 0;
      index < children.length;
      index++
    ) {
      if (
        children[index] !== source &&
        !(excluded && excluded.indexOf(children[index]) >= 0)
      ) {
        count++;
      }
      indices[index] = count;
    }
    return indices;
  }
  function pointInsideRect(
    this: unknown,
    rect: DOMRect,
    x: number,
    y: number,
    ..._unusedArgs: unknown[]
  ): boolean {
    return (
      x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom
    );
  }
  function flowInsertionPlan(
    this: unknown,
    container: Element,
    containerTid: number | null,
    source: Element | null,
    pointerX: number,
    pointerY: number,
    previous: { n: number } | null,
    keepPrevious: boolean,
    excluded: Element[] | null,
    ..._unusedArgs: unknown[]
  ): FlowSlot {
    var children: Element[] = flowChildren(container, source, excluded);
    if (children.length === 0)
      return {
        targetTid: containerTid,
        position: containerTid == null ? "root-end" : "into",
        n: 0,
      };
    var slotAt = function (
      this: unknown,
      input: number,
      ..._unusedNestedArgs: unknown[]
    ): FlowSlot {
      return input < children.length
        ? {
            targetTid: options.templateId(children[input]),
            position: "before",
            n: input,
          }
        : {
            targetTid: options.templateId(children[children.length - 1]),
            position: "after",
            n: children.length,
          };
    };
    var previousSlot: FlowSlot | null = previous && previous.n <= children.length ? slotAt(previous.n) : null;
    var style: CSSStyleDeclaration = getComputedStyle(container);
    var display: string = style.display || "";
    var flex: boolean = display.indexOf("flex") !== -1;
    var grid: boolean = display.indexOf("grid") !== -1;
    if (grid || (flex && style.flexWrap !== "nowrap")) {
      if (previousSlot && keepPrevious) return previousSlot;
      for (
        var vertical: boolean = flex
            ? style.flexDirection.indexOf("column") === 0
            : String(style.gridTemplateColumns || "none")
                .trim()
                .split(/\s+/).length < 2,
          reversed: boolean =
            flex && style.flexDirection.indexOf("reverse") !== -1,
          transformSigns: { x: number; y: number } = effectiveTransformSigns(container),
          visuallyReversed: boolean = vertical
            ? reversed !== transformSigns.y < 0
            : ((style.direction === "rtl") !== reversed) != transformSigns.x < 0,
          pointerFraction = function (
            this: unknown,
            input: DOMRect,
            ..._unusedNestedArgs: unknown[]
          ): number {
            var value_et: number = vertical
              ? (pointerY - input.top) / (input.bottom - input.top || 1)
              : (pointerX - input.left) / (input.right - input.left || 1);
            return visuallyReversed ? 1 - value_et : value_et;
          },
          allChildren: Element[] = flowChildren(container, null),
          slotIndices: number[] = flowInsertionCounts(allChildren, source, excluded),
          slotFor = function (
            this: unknown,
            input: Element | null,
            ..._unusedNestedArgs: unknown[]
          ): FlowSlot | null {
            // 原实现把 null 也直接交给 indexOf（结果为 -1），保持原样
            var value_et: number = allChildren.indexOf(input!);
            return value_et < 0 ? null : slotAt(slotIndices[value_et]);
          },
          sourceSlot: FlowSlot | null = slotFor(source),
          movingElements: Element[] = [source as Element].concat(excluded || []),
          movingIndex = 0;
        movingIndex < movingElements.length;
        movingIndex++
      ) {
        var movingSlot: FlowSlot | null = slotFor(movingElements[movingIndex]);
        if (
          movingSlot &&
          pointInsideRect(
            options.unwrap(movingElements[movingIndex]).getBoundingClientRect(),
            pointerX,
            pointerY,
          )
        )
          return movingSlot;
      }
      for (var childIndex = 0; childIndex < children.length; childIndex++) {
        var bounds: DOMRect = options.unwrap(
          children[childIndex],
        ).getBoundingClientRect();
        if (pointInsideRect(bounds, pointerX, pointerY)) {
          var fraction: number = pointerFraction(bounds);
          return previousSlot &&
            ((previousSlot.n === childIndex && fraction < 0.65) ||
              (previousSlot.n === childIndex + 1 && fraction > 0.35))
            ? previousSlot
            : slotAt(fraction < 0.5 ? childIndex : childIndex + 1);
        }
      }
      var lastChildBounds: DOMRect = options.unwrap(
        children[children.length - 1],
      ).getBoundingClientRect();
      var beyondLast: boolean = vertical
        ? (visuallyReversed ? pointerY < lastChildBounds.top : pointerY > lastChildBounds.bottom) &&
          pointerX >= lastChildBounds.left &&
          pointerX <= lastChildBounds.right
        : (visuallyReversed ? pointerX < lastChildBounds.left : pointerX > lastChildBounds.right) &&
          pointerY >= lastChildBounds.top &&
          pointerY <= lastChildBounds.bottom;
      if (beyondLast) return slotAt(children.length);
      // 条件已保证二者至少一个非空
      if (previousSlot || sourceSlot) return (previousSlot || sourceSlot)!;
      for (
        var closestIndex = -1, closestDistance = 1 / 0, candidateIndex = 0;
        candidateIndex < children.length;
        candidateIndex++
      ) {
        var candidateBounds: DOMRect = options.unwrap(
          children[candidateIndex],
        ).getBoundingClientRect();
        if (!(candidateBounds.right <= candidateBounds.left || candidateBounds.bottom <= candidateBounds.top)) {
          var deltaX: number = pointerX - (candidateBounds.left + candidateBounds.right) / 2;
          var deltaY: number = pointerY - (candidateBounds.top + candidateBounds.bottom) / 2;
          if (deltaX * deltaX + deltaY * deltaY < closestDistance) {
            closestDistance = deltaX * deltaX + deltaY * deltaY;
            closestIndex = candidateIndex;
          }
        }
      }
      return closestIndex < 0
        ? slotAt(children.length)
        : slotAt(
            pointerFraction(
              options.unwrap(children[closestIndex]).getBoundingClientRect(),
            ) < 0.5
              ? closestIndex
              : closestIndex + 1,
          );
    }
    for (
      var horizontal: boolean =
          (flex && style.flexDirection.indexOf("row") === 0) ||
          display === "table-row" ||
          (container.tagName || "").toLowerCase() === "tr",
        pointerOffset: number = horizontal ? pointerX : pointerY,
        flipped: boolean = horizontal
          ? effectiveTransformSigns(container).x < 0
          : effectiveTransformSigns(container).y < 0,
        index = 0;
      index < children.length;
      index++
    ) {
      var childBounds: DOMRect = children[index].getBoundingClientRect();
      var midpoint: number = horizontal
        ? (childBounds.left + childBounds.right) / 2
        : (childBounds.top + childBounds.bottom) / 2;
      if (flipped ? pointerOffset > midpoint : pointerOffset < midpoint)
        return slotAt(index);
    }
    return slotAt(children.length);
  }
  let flowOverlay: HTMLDivElement | null = null;
  function ensureFlowOverlay(
    this: unknown,
    ..._unusedArgs: unknown[]
  ): HTMLDivElement {
    return (
      flowOverlay ||
      ((flowOverlay = document.createElement("div")),
      flowOverlay.setAttribute("data-dc-editor-overlay", ""),
      (flowOverlay.style.cssText =
        "position:fixed;inset:0;z-index:2147483643;pointer-events:none;display:none;"),
      options.overlayRoot().appendChild(flowOverlay),
      flowOverlay)
    );
  }
  function clearFlowOverlay(
    this: unknown,
    ..._unusedArgs: unknown[]
  ): void {
    if (flowOverlay)
      for (flowOverlay.style.display = "none"; flowOverlay.firstChild; )
        flowOverlay.removeChild(flowOverlay.firstChild);
  }
  function appendFlowIndicator(
    this: unknown,
    overlay: HTMLDivElement,
    left: number,
    top: number,
    width: number,
    height: number,
    selected: boolean,
    ..._unusedArgs: unknown[]
  ): void {
    var indicator: HTMLDivElement = document.createElement("div");
    indicator.style.cssText =
      "position:fixed;pointer-events:none;border-radius:2px;background:color-mix(in srgb," +
      options.stroke +
      (selected ? " 90%" : " 40%") +
      ",transparent);";
    indicator.style.left = left + "px";
    indicator.style.top = top + "px";
    indicator.style.width = width + "px";
    indicator.style.height = height + "px";
    overlay.appendChild(indicator);
  }
  function paintFlowInsertion(
    this: unknown,
    container: Element,
    source: Element | null,
    slot: FlowSlot | null,
    excluded: Element[] | null,
    placeholderIndex?: number | null,
    ..._unusedArgs: unknown[]
  ): void {
    for (var overlay: HTMLDivElement = ensureFlowOverlay(); overlay.firstChild; )
      overlay.removeChild(overlay.firstChild);
    overlay.style.display = "block";
    var children: Element[] = flowChildren(container, source, excluded);
    var allChildren: Element[] =
      options.isParked() ? flowChildren(container, null) : [];
    // 原实现把 null 也直接交给 indexOf（结果为 -1），保持原样
    var sourceIndex: number = allChildren.indexOf(source!);
    var omittedIndex: number = placeholderIndex ?? -1;
    if (sourceIndex >= 0) {
      omittedIndex = flowInsertionCounts(allChildren, source, excluded)[sourceIndex];
      for (
        var movingElements: Element[] = [source as Element].concat(excluded || []),
          movingBounds: DOMRect[] = [],
          movingIndex = 0;
        movingIndex < movingElements.length;
        movingIndex++
      )
        if (allChildren.indexOf(movingElements[movingIndex]) >= 0) {
          movingBounds.push(
            options.unwrap(movingElements[movingIndex]).getBoundingClientRect(),
          );
        }
      for (movingIndex = 0; movingIndex < movingBounds.length; movingIndex++)
        appendDropBounds(overlay, movingBounds[movingIndex]);
    }
    if (children.length !== 0) {
      var style: CSSStyleDeclaration = getComputedStyle(container);
      var display: string = style.display || "";
      var wrappedFlex: boolean =
        display.indexOf("flex") !== -1 && style.flexWrap !== "nowrap";
      var showCellBounds: boolean =
        display.indexOf("grid") !== -1 ||
        wrappedFlex ||
        display === "table-row" ||
        (container.tagName || "").toLowerCase() === "tr";
      if (showCellBounds) {
        for (
          var cellBounds: DOMRect[] = children.map(function (
              this: unknown,
              K: Element,
              ..._unusedNestedArgs: unknown[]
            ): DOMRect {
              return options.unwrap(K).getBoundingClientRect();
            }),
            cellIndex = 0;
          cellIndex < children.length;
          cellIndex++
        ) {
          var cell: DOMRect = cellBounds[cellIndex];
          var marker: HTMLDivElement = document.createElement("div");
          marker.style.cssText =
            "position:fixed;pointer-events:none;border:1px dotted color-mix(in srgb," +
            options.stroke +
            " 60%,transparent);background:color-mix(in srgb," +
            options.stroke +
            " 5%,transparent);border-radius:3px;";
          marker.style.left = cell.left + "px";
          marker.style.top = cell.top + "px";
          marker.style.width = cell.width + "px";
          marker.style.height = cell.height + "px";
          overlay.appendChild(marker);
        }
        return;
      }
      for (
        var horizontal: boolean =
            display.indexOf("flex") !== -1 &&
            style.flexDirection.indexOf("row") === 0,
          containerBounds: DOMRect = container.getBoundingClientRect(),
          childBounds: DOMRect[] = children.map(function (
            this: unknown,
            K: Element,
            ..._unusedNestedArgs: unknown[]
          ): DOMRect {
            return K.getBoundingClientRect();
          }),
          index = 0;
        index <= children.length;
        index++
      ) {
        var selected: boolean = !!slot && slot.n === index;
        if (index !== omittedIndex) {
          var previous: DOMRect | null = index > 0 ? childBounds[index - 1] : null;
          var next: DOMRect | null =
            index < children.length ? childBounds[index] : null;
          if (horizontal) {
            // previous/next 至少一个非空：index 两侧至少有一侧存在边界框
            var centerX: number =
              previous && next
                ? (previous.right + next.left) / 2
                : previous
                  ? previous.right + 3
                  : next!.left - 3;
            if (
              (!previous && centerX < containerBounds.left) ||
              (!next && centerX > containerBounds.right)
            )
              continue;
            // 插槽两侧的 previous 与 next 至少有一个存在。
            var topEdge: number = Math.min(
              previous ? previous.top : next!.top,
              next ? next.top : previous!.top,
            );
            var bottomEdge: number = Math.max(
              previous ? previous.bottom : next!.bottom,
              next ? next.bottom : previous!.bottom,
            );
            appendFlowIndicator(
              overlay,
              centerX - 1,
              topEdge,
              2,
              bottomEdge - topEdge,
              selected,
            );
          } else {
            // previous/next 至少一个非空：index 两侧至少有一侧存在边界框
            var centerY: number =
              previous && next
                ? (previous.bottom + next.top) / 2
                : previous
                  ? previous.bottom + 3
                  : next!.top - 3;
            if (
              (!previous && centerY < containerBounds.top) ||
              (!next && centerY > containerBounds.bottom)
            )
              continue;
            // 同上：previous 与 next 至少有一个存在。
            var leftEdge: number = Math.min(
              previous ? previous.left : next!.left,
              next ? next.left : previous!.left,
            );
            var rightEdge: number = Math.max(
              previous ? previous.right : next!.right,
              next ? next.right : previous!.right,
            );
            appendFlowIndicator(overlay, leftEdge, centerY - 1, rightEdge - leftEdge, 2, selected);
          }
        }
      }
    }
  }
  function appendDropBounds(
    this: unknown,
    overlay: HTMLDivElement,
    bounds: DOMRect,
    ..._unusedArgs: unknown[]
  ): void {
    var marker: HTMLDivElement = document.createElement("div");
    marker.style.cssText =
      "position:fixed;pointer-events:none;box-sizing:border-box;border-radius:3px;border:calc(1*var(--dc-chrome-unit,1px)) dashed color-mix(in srgb," +
      options.stroke +
      " 75%,transparent);background:color-mix(in srgb," +
      options.stroke +
      " 6%,transparent);";
    marker.style.left = bounds.left + "px";
    marker.style.top = bounds.top + "px";
    marker.style.width = bounds.width + "px";
    marker.style.height = bounds.height + "px";
    overlay.appendChild(marker);
  }
  return {
    children: flowChildren,
    plan: flowInsertionPlan,
    paint: paintFlowInsertion,
    clear: clearFlowOverlay,
    get visible() { return flowOverlay?.style.display === "block"; },
  };
}
