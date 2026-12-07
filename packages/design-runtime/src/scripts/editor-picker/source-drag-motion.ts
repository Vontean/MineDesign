import type { BreakoutFollower, FlowSlot, PositionedFollower, ResizeDimensions, SourceDragGesture } from "../../contracts/source-drag";
import type { Point } from "../../contracts/geometry";

interface DragPointer {
  clientX: number;
  clientY: number;
  altKey: boolean;
  ctrlKey: boolean;
  metaKey?: boolean;
  shiftKey?: boolean;
}

interface DropPosition {
  el: Element | null;
  tid: number | null;
  invalid?: boolean;
}

interface MotionOptions {
  exit(copy: boolean): void;
  refreshChrome(): void;
  emit(event: object): void;
  isBreakoutModifier(event: DragPointer): boolean;
  preview: {
    cancel(gesture: SourceDragGesture): void;
    syncCopy(): void;
    positionProxy(event: DragPointer, invalid?: boolean): void;
    hideProxy(gesture: SourceDragGesture): void;
    emitFlow(plan: FlowSlot, clearPositioning: boolean): void;
  };
  elements: {
    dragged(): Element | null;
    breakoutFollowers(gesture: SourceDragGesture): Record<string, Element> | null;
    group(): Element[] | null;
    mark(element: Element, group: Element[]): void;
    isRootComponent(name: string | null): boolean;
    find(id: string, name: string | null): Element[];
    followerInstances(follower: PositionedFollower, name: string | null): Element[];
  };
  drop: {
    resolve(x: number, y: number, gesture: SourceDragGesture, element: Element, group: Element[] | null): DropPosition;
    clearFlow(): void;
    planFlow(container: Element, tid: number | null, source: Element, x: number, y: number, previous: FlowSlot | null, preserve: boolean, group: Element[] | null): FlowSlot;
    paintFlow(container: Element, source: Element, plan: FlowSlot, group: Element[] | null): void;
  };
  guides: {
    clearSnap(): boolean;
    hideParent(): void;
    showParent(bounds: DOMRectReadOnly, label: string): void;
    snapAbsolute(event: DragPointer, element: Element, dx: number, dy: number, bounds?: { x: boolean; y: boolean }): Point;
    hideBox(): void;
    ensureBox(): { box: HTMLDivElement; parent: HTMLDivElement; label: HTMLDivElement };
    cssPixels(pixels: number): number;
  };
  styles: {
    patch(key: string, elements: Element[], styles: Record<string, string>): void;
    queue(event: object): void;
    clearPending(): void;
    restoreResizeDimensions(style: Record<string, string>, gesture: ResizeDimensions, layout: string): void;
    inheritedText(element: Element): Record<string, unknown> | null;
  };
}

/** Calculates and paints the active source drag for one pointer sample. */
export function createSourceDragMotion(options: MotionOptions) {
  return function updateSourceDrag(gesture: SourceDragGesture, event: DragPointer) {
    gesture.lastPt = {
      x: event.clientX,
      y: event.clientY,
      shift: event.shiftKey,
    };
    var dragMode =
      event.clientX < 0 ||
      event.clientY < 0 ||
      event.clientX > window.innerWidth ||
      event.clientY > window.innerHeight;
    const hadSnapGuides = options.guides.clearSnap();
    if (
      dragMode &&
      !gesture.followers &&
      !gesture.group &&
      !gesture.hostKey
    ) {
      if (!gesture.exited) {
        options.exit(!!event.altKey);
      }
      if (hadSnapGuides) {
        options.refreshChrome();
      }
      if (
        !gesture.lastStream ||
        Date.now() - gesture.lastStream > 30
      ) {
        gesture.lastStream = Date.now();
        options.emit({
          type: "dragMove",
          gestureKey: gesture.gestureKey,
          x: event.clientX,
          y: event.clientY,
          alt: !!event.altKey,
          ctrl: !!event.ctrlKey,
        });
      }
      return;
    }
    if (gesture.exited) {
      gesture.exited = false;
      options.emit({
        type: "dragReturn",
        gestureKey: gesture.gestureKey,
      });
    }
    var elementX = gesture.alt;
    gesture.alt =
      gesture.followers || gesture.group ? false : event.altKey;
    var elementY = gesture.canBreak && options.isBreakoutModifier(event);
    gesture.brk = elementY;
    if (
      elementY !== document.body.hasAttribute("data-dc-editor-brk")
    ) {
      if (elementY) {
        document.body.setAttribute("data-dc-editor-brk", "");
      } else {
        document.body.removeAttribute("data-dc-editor-brk");
      }
    }
    var groupIndex = elementY && !!gesture.brkFollowers;
    if (groupIndex) {
      gesture.alt = false;
    }
    if (gesture.alt && !elementX) {
      options.preview.cancel(gesture);
    }
    options.preview.syncCopy();
    var groupBounds = options.elements.dragged();
    if (!groupBounds) {
      if (hadSnapGuides) {
        options.refreshChrome();
      }
      return;
    }
    var groupPosition = groupIndex
      ? options.elements.breakoutFollowers(gesture)
      : null;
    var groupItems: Element[] = [];
    if (groupPosition)
      // 运行时保证：groupPosition 非空意味着 groupIndex 已确认 brkFollowers 存在。
      for (
        var itemIndex = 0;
        itemIndex < gesture.brkFollowers!.length;
        itemIndex++
      )
        if (groupPosition[gesture.brkFollowers![itemIndex].tid]) {
          groupItems.push(groupPosition[gesture.brkFollowers![itemIndex].tid]);
        }
    var groupDragState =
      gesture.group && !elementY ? options.elements.group() : null;
    if (groupDragState && gesture.groupProxies && gesture.epoch > 0) {
      // 运行时保证：data-dc-drag-block 是拖拽时给块级成员打上的标记。
      for (
        var dragState: Record<string, boolean> = {}, blockIndex = 0;
        blockIndex < groupDragState.length;
        blockIndex++
      )
        dragState[groupDragState[blockIndex].getAttribute("data-dc-drag-block")!] = true;
      for (
        var textStyle = 0;
        textStyle < gesture.groupProxies.length;
        textStyle++
      )
        gesture.groupProxies[textStyle].out =
          !dragState[gesture.groupProxies[textStyle].tid];
    }
    options.elements.mark(groupBounds, groupDragState || groupItems);
    var elementPositioning: DropPosition = gesture.followers
      ? {
          el: gesture.origParentStamped,
          tid: null,
        }
      : options.drop.resolve(
          event.clientX,
          event.clientY,
          gesture,
          groupBounds,
          groupDragState,
        );
    if (
      gesture.group &&
      (dragMode || (groupDragState && groupDragState.length && elementPositioning.tid == null))
    ) {
      elementPositioning = {
        el: null,
        tid: null,
        invalid: true,
      };
    }
    if (gesture.hostKey && dragMode) {
      elementPositioning = {
        el: null,
        tid: null,
        invalid: true,
      };
    }
    if (elementPositioning.invalid) {
      options.preview.cancel(gesture);
      options.drop.clearFlow();
      options.guides.hideParent();
      options.preview.positionProxy(event, true);
      options.guides.hideBox();
      gesture.commit = null;
      options.refreshChrome();
      return;
    }
    var nextPosition = elementPositioning.el === gesture.origParentStamped;
    if (elementPositioning.tid == null) {
      options.guides.hideParent();
    } else {
      // 运行时保证：resolve 在 tid 非空时同时给出落点元素。
      options.guides.showParent(elementPositioning.el!.getBoundingClientRect(), "");
    }
    if (gesture.mode === "abs" && nextPosition) {
      options.preview.cancel(gesture);
      gesture.previewParentEl = null;
      options.drop.clearFlow();
      options.preview.hideProxy(gesture);
      options.guides.hideBox();
      var ancestorTransform = gesture.hostKey
        ? {
            x: event.clientX - gesture.startX,
            y: event.clientY - gesture.startY,
          }
        : options.guides.snapAbsolute(
            event,
            groupBounds,
            event.clientX - gesture.startX,
            event.clientY - gesture.startY,
            {
              x: !gesture.bothX,
              y: !gesture.bothY,
            },
          );
      var absoluteDeltaX =
        (ancestorTransform.x * gesture.am.x) / gesture.scl;
      var absoluteDeltaY =
        (ancestorTransform.y * gesture.am.y) / gesture.scl;
      var absoluteStyles: Record<string, string> = {};
      if (!gesture.bothX) {
        if (gesture.useRight) {
          absoluteStyles.right =
            Math.round(gesture.startRight - absoluteDeltaX) + "px";
        } else {
          absoluteStyles.left =
            Math.round(gesture.startLeft + absoluteDeltaX) + "px";
        }
      }
      if (!gesture.bothY) {
        if (gesture.useBottom) {
          absoluteStyles.bottom =
            Math.round(gesture.startBottom - absoluteDeltaY) + "px";
        } else {
          absoluteStyles.top =
            Math.round(gesture.startTop + absoluteDeltaY) + "px";
        }
      }
      gesture.absStyles = absoluteStyles;
      gesture.commit =
        gesture.bothX && gesture.bothY
          ? null
          : {
              kind: "absSame",
            };
      if (options.elements.isRootComponent(gesture.name)) {
        var flowState = options.elements.find(
          String(gesture.tid),
          gesture.name,
        );
        if (flowState.indexOf(groupBounds) < 0) {
          flowState = [groupBounds];
        }
        gesture.lastPatch = absoluteStyles;
        options.styles.patch(gesture.gestureKey, flowState, absoluteStyles);
      }
      options.styles.queue({
        type: "stylePreview",
        tid: gesture.tid,
        name: gesture.name,
        gestureKey: gesture.gestureKey,
        styles: absoluteStyles,
      });
      if (gesture.followers)
        for (
          var candidateIndex = 0;
          candidateIndex < gesture.followers.length;
          candidateIndex++
        ) {
          var candidateElement = gesture.followers[candidateIndex];
          var candidateAbsoluteStyles: Record<string, string> = {};
          if (candidateElement.useRight) {
            candidateAbsoluteStyles.right =
              Math.round(candidateElement.startRight - absoluteDeltaX) + "px";
          } else {
            candidateAbsoluteStyles.left =
              Math.round(candidateElement.startLeft + absoluteDeltaX) + "px";
          }
          if (candidateElement.useBottom) {
            candidateAbsoluteStyles.bottom =
              Math.round(candidateElement.startBottom - absoluteDeltaY) + "px";
          } else {
            candidateAbsoluteStyles.top =
              Math.round(candidateElement.startTop + absoluteDeltaY) + "px";
          }
          candidateElement.absStyles = candidateAbsoluteStyles;
          if (options.elements.isRootComponent(gesture.name)) {
            candidateElement.lastPatch = candidateAbsoluteStyles;
            options.styles.patch(
              gesture.gestureKey + ":" + candidateElement.tid,
              options.elements.followerInstances(candidateElement, gesture.name),
              candidateAbsoluteStyles,
            );
          }
          options.styles.queue({
            type: "stylePreview",
            tid: candidateElement.tid,
            name: gesture.name,
            gestureKey: gesture.gestureKey,
            styles: candidateAbsoluteStyles,
            follower: true,
          });
        }
      options.refreshChrome();
      return;
    }
    if (gesture.mode === "abs" || elementPositioning.tid == null || elementY) {
      options.drop.clearFlow();
      options.preview.hideProxy(gesture);
      if (
        !gesture.absParent ||
        gesture.absParent.el !== elementPositioning.el
      ) {
        // 运行时保证：能走到这里说明落点有效，resolve 给出了元素。
        var dropPosition =
          elementPositioning.tid != null ? getComputedStyle(elementPositioning.el!) : null;
        gesture.absParent = {
          // 运行时保证：能走到这里说明落点有效，resolve 给出了元素。
          el: elementPositioning.el!,
          display: dropPosition ? dropPosition.display : "",
          needsPositioning: !!dropPosition && dropPosition.position === "static",
        };
      }
      // 运行时保证：能走到这里说明落点有效，resolve 给出了元素。
      var elementBounds = elementPositioning.el!.getBoundingClientRect();
      var dragStartRect = gesture.startRect;
      var parentBounds =
        event.clientX - gesture.grabDx - dragStartRect.left;
      var targetBounds =
        event.clientY - gesture.grabDy - dragStartRect.top;
      var positionDelta =
        (gesture.alt && gesture.mode !== "abs") ||
        gesture.hostKey
          ? {
              x: parentBounds,
              y: targetBounds,
            }
          : options.guides.snapAbsolute(event, groupBounds, parentBounds, targetBounds);
      var dragPreview = dragStartRect.left + positionDelta.x;
      var previewElement = dragStartRect.top + positionDelta.y;
      // 运行时保证：tid 非空时 resolve 会同时给出落点元素。
      var previewRect =
        elementPositioning.tid != null
          ? elementPositioning.el!.clientLeft - elementPositioning.el!.scrollLeft
          : 0;
      // 同上：tid 非空时落点元素存在。
      var previewPosition =
        elementPositioning.tid != null
          ? elementPositioning.el!.clientTop - elementPositioning.el!.scrollTop
          : 0;
      gesture.absStyles = {
        left:
          Math.round(
            (dragPreview - elementBounds.left) / gesture.scl - previewRect,
          ) + "px",
        top:
          Math.round(
            (previewElement - elementBounds.top) / gesture.scl - previewPosition,
          ) + "px",
      };
      if (
        elementY &&
        (options.styles.restoreResizeDimensions(
          gesture.absStyles,
          gesture,
          // 运行时保证：上方刚为 absParent 赋过值。
          gesture.absParent!.display,
        ),
        groupIndex)
      )
        for (
          var followerIndex = 0;
          // 运行时保证：groupIndex 已确认 brkFollowers 存在。
          followerIndex < gesture.brkFollowers!.length;
          followerIndex++
        ) {
          var follower = gesture.brkFollowers![followerIndex];
          // 运行时保证：groupPosition 非空来自 groupIndex 的判定；落点元素由 resolve 给出。
          var followerPosition = groupPosition![follower.tid] || null;
          follower.skip = !!followerPosition && followerPosition.contains(elementPositioning.el!);
          if (!follower.skip) {
            if (follower.freezeStyle === undefined) {
              follower.freezeStyle = followerPosition
                ? options.styles.inheritedText(followerPosition)
                : undefined;
            }
            follower.absStyles = {
              left:
                Math.round(
                  (follower.startRect.left + positionDelta.x - elementBounds.left) /
                    gesture.scl -
                    previewRect,
                ) + "px",
              top:
                Math.round(
                  (follower.startRect.top + positionDelta.y - elementBounds.top) /
                    gesture.scl -
                    previewPosition,
                ) + "px",
            };
            options.styles.restoreResizeDimensions(
              follower.absStyles,
              follower,
              // 运行时保证：进入本循环前 absParent 已赋值。
              gesture.absParent!.display,
            );
          }
        }
      var dragFollowers = groupIndex
        // 运行时保证：groupIndex 已确认 brkFollowers 存在。
        ? gesture.brkFollowers!
            .filter(function (
              followerElement: BreakoutFollower,
              ..._unusedNestedArgs: unknown[]
            ): boolean {
              return !followerElement.skip;
            })
            .map(function (
              input: BreakoutFollower,
              ..._unusedNestedArgs: unknown[]
            ): { tid: number; absStyles: Record<string, string>; freezeStyle?: Record<string, unknown> } {
              return {
                tid: input.tid,
                // 运行时保证：filter 已排除 skip，进入这里的 follower 都赋过 absStyles。
                absStyles: input.absStyles!,
                freezeStyle: input.freezeStyle || undefined,
              };
            })
        : undefined;
      gesture.commit = {
        kind: "abs",
        tid: elementPositioning.tid,
        epoch: gesture.epoch,
        brk: elementY,
        followers: dragFollowers,
        needsPositioning: gesture.absParent.needsPositioning,
      };
      if (gesture.alt || gesture.hostKey) {
        options.preview.cancel(gesture);
        gesture.previewParentEl = null;
        var followerStartRect = gesture.startRect;
        var followerOffset = options.guides.ensureBox();
        followerOffset.box.style.display = "block";
        followerOffset.box.style.left = dragPreview + "px";
        followerOffset.box.style.top = previewElement + "px";
        followerOffset.box.style.width = followerStartRect.width + "px";
        followerOffset.box.style.height = followerStartRect.height + "px";
        followerOffset.label.style.display = "none";
        options.refreshChrome();
        return;
      }
      options.guides.hideBox();
      var dragPreviewKey = elementY ? "abs|brk" : "abs";
      if (
        !gesture.previewActive ||
        gesture.previewParentEl !== elementPositioning.el ||
        gesture.previewKey !== dragPreviewKey
      ) {
        gesture.previewParentEl = elementPositioning.el;
        gesture.previewKey = dragPreviewKey;
        gesture.previewActive = true;
        options.styles.clearPending();
        options.emit({
          type: "movePreview",
          tid: gesture.tid,
          name: gesture.name,
          gestureKey: gesture.gestureKey,
          targetTid: elementPositioning.tid,
          position: elementPositioning.tid == null ? "root-end" : "into",
          epoch: gesture.epoch,
          absolute: true,
          // 运行时保证：上方分支刚给 absStyles 赋过值。
          absStyles: gesture.absStyles!,
          // 同上：absParent 也在上方分支赋值。
          parentNeedsPositioning: gesture.absParent!.needsPositioning,
          flatten:
            (!gesture.alt && !elementY && gesture.flatten) || undefined,
          freezeStyle: gesture.freezeStyle || undefined,
          followers: dragFollowers,
          group: gesture.group || undefined,
        });
      } else if (
        (options.elements.isRootComponent(gesture.name) &&
          ((gesture.lastPatch = gesture.absStyles),
          options.styles.patch(
            gesture.gestureKey,
            [groupBounds],
            gesture.absStyles,
          )),
        options.styles.queue({
          type: "stylePreview",
          tid: gesture.tid,
          name: gesture.name,
          gestureKey: gesture.gestureKey,
          styles: gesture.absStyles,
        }),
        groupIndex)
      )
        for (
          var selectedIndex = 0;
          // 运行时保证：groupIndex 已确认 brkFollowers 存在。
          selectedIndex < gesture.brkFollowers!.length;
          selectedIndex++
        ) {
          var selectedElement = gesture.brkFollowers![selectedIndex];
          // 运行时保证：groupPosition 非空来自 groupIndex 的判定。
          var selectedRect = groupPosition![selectedElement.tid];
          if (!(selectedElement.skip || !selectedRect)) {
            if (options.elements.isRootComponent(gesture.name)) {
              options.styles.patch(
                gesture.gestureKey + ":" + selectedElement.tid,
                [selectedRect],
                // 运行时保证：上方循环已为未跳过的 follower 写入 absStyles。
                selectedElement.absStyles!,
              );
            }
            options.styles.queue({
              type: "stylePreview",
              tid: selectedElement.tid,
              name: gesture.name,
              gestureKey: gesture.gestureKey,
              styles: selectedElement.absStyles,
              follower: true,
            });
          }
        }
      options.refreshChrome();
      return;
    }
    options.guides.hideBox();
    gesture.previewParentEl = null;
    if (gesture.commit && gesture.commit.kind === "abs") {
      options.styles.clearPending();
      gesture.lastPatch = null;
    }
    var dragCommit =
      gesture.commit &&
      gesture.commit.kind === "flow" &&
      gesture.flowBox === elementPositioning.el
        ? gesture.commit.slot
        : null;
    var dragResult = !!(
      dragCommit &&
      gesture.slotPt &&
      Math.abs(event.clientX - gesture.slotPt.x) < options.guides.cssPixels(4) &&
      Math.abs(event.clientY - gesture.slotPt.y) < options.guides.cssPixels(4)
    );
    // 运行时保证：流式分支里落点元素已经由 resolve 给出。
    var dropSlot = options.drop.planFlow(
      elementPositioning.el!,
      elementPositioning.tid,
      groupBounds,
      event.clientX,
      event.clientY,
      dragCommit,
      dragResult,
      groupDragState,
    );
    dropSlot.epoch = gesture.epoch;
    if (!dragCommit || dropSlot.n !== dragCommit.n) {
      gesture.slotPt = {
        x: event.clientX,
        y: event.clientY,
      };
    }
    gesture.flowBox = elementPositioning.el;
    options.preview.positionProxy(event);
    // 运行时保证：流式分支里落点元素已经由 resolve 给出。
    options.drop.paintFlow(elementPositioning.el!, groupBounds, dropSlot, groupDragState);
    gesture.commit = {
      kind: "flow",
      slot: dropSlot,
      clearPositioning: false,
    };
    if (!gesture.alt) {
      options.preview.emitFlow(dropSlot, false);
    }
    options.refreshChrome();
    return;
  };
}
