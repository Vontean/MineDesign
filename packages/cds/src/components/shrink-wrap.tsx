import type * as React from "react";
import * as reactComponentsShrinkWrap from "react";
import * as jsxComponentsShrinkWrap from "react/jsx-runtime";
import { useMergedRefs } from "../dom/ref-composition";

export const MaxWidthValue = "maxWidth";
export const ComponentsShrinkWrapLimit = 12;
export const ShrinkwrapAttribute = "data-shrinkwrap";
export const ancestorDepthLimit = 16;
export const ComponentsShrinkWrapSubscribers = new Set([
  "IMG",
  "SVG",
  "VIDEO",
  "AUDIO",
  "CANVAS",
  "IFRAME",
  "EMBED",
  "OBJECT",
  "PICTURE",
  "INPUT",
  "TEXTAREA",
  "SELECT",
  "PROGRESS",
  "METER",
]);
export const ComponentsShrinkWrapElementCache = new WeakMap<Element, string>();
export const appliedWidthByElement = new WeakMap<Element, string>();
export const shrinkWrapQueueByView = new WeakMap<Window, ShrinkWrapQueueEntry>();
export const shrinkWrapResizeObserverByView = new WeakMap<Window, ShrinkWrapResizeEntry>();

interface InlineMeasurement {
  rects: DOMRect[];
  clipped: number;
  boundLeft: number;
  boundRight: number;
}

interface CandidateMeasurement {
  height: number;
  overflow: number;
  client: number;
  spill: number;
  clipped: number;
  widths: number[];
}

export interface ShrinkWrapJob {
  el: Element;
  done: (width: number | null) => void;
  boxWidth: number;
  borderBoxSizing: boolean;
  natural: CandidateMeasurement | null;
  candidate: number;
  stage: "read" | "verify" | "nudge1" | "nudge2" | "bisect" | "settled";
  lo: number;
  hi: number;
  probes: number;
  resizeDue: boolean;
  rejectImprovedLayout: boolean;
}

export interface ShrinkWrapQueueEntry {
  queue: Map<Element, ShrinkWrapJob>;
  microtaskQueued: boolean;
  frameQueued: number;
}

export interface ShrinkWrapResizeEntry {
  observer: ResizeObserver;
  handlers: Map<Element, Set<(entry: ResizeObserverEntry) => void>>;
  paused: Set<Element>;
  resumeQueued: number;
}

export interface ShrinkWrapResizeChange {
  self: boolean;
  inline: number;
  block: number;
  prevInline: number;
  prevBlock: number;
  applied: number | null;
}

export function applyShrinkWrapWidth(element: Element, width: string): void {
  (element as HTMLElement).style[MaxWidthValue] = width;
  appliedWidthByElement.set(element, width);
}

export function rememberOriginalWidth(element: Element): void {
  let inlineMaxWidth = (element as HTMLElement).style[MaxWidthValue];
  (!ComponentsShrinkWrapElementCache.has(element) ||
    inlineMaxWidth !== appliedWidthByElement.get(element)) &&
    ComponentsShrinkWrapElementCache.set(element, inlineMaxWidth);
}

export function measureInlineContent(element: Element): InlineMeasurement {
  let ownerDocument = element.ownerDocument,
    defaultView = ownerDocument.defaultView,
    rects: DOMRect[] = [],
    clippedOverflow = 0,
    minLeft = Number.POSITIVE_INFINITY,
    maxRight = Number.NEGATIVE_INFINITY,
    expandBounds = (rect: DOMRect): void => {
      rect.left < minLeft && (minLeft = rect.left);
      rect.right > maxRight && (maxRight = rect.right);
    },
    isInsideFillElement = (node: Node): boolean => {
      for (
        let ancestor: Element | null =
          node.nodeType === 1 ? (node as Element) : node.parentElement;
        ancestor && ancestor !== element;
        ancestor = ancestor.parentElement
      )
        if (ancestor.getAttribute("data-shrinkwrap") === "fill") return true;
      return false;
    },
    textRange = ownerDocument.createRange(),
    treeWalker = ownerDocument.createTreeWalker(element, 5, {
      acceptNode: (node: Node): number => {
        if (node.nodeType === 1) {
          let nodeStyle = defaultView?.getComputedStyle(node as Element);
          return nodeStyle &&
            (nodeStyle.display === "none" ||
              nodeStyle.position === "absolute" ||
              nodeStyle.position === "fixed")
            ? 2
            : 1;
        }
        return isInsideFillElement(node) ? 2 : 1;
      },
    }),
    currentNode = treeWalker.nextNode();
  for (; currentNode; ) {
    if (currentNode.nodeType === 3) {
      textRange.selectNodeContents(currentNode);
      for (let textRect of textRange.getClientRects?.() ?? [])
        textRect.width > 0 && (rects.push(textRect), expandBounds(textRect));
    } else {
      let currentElement = currentNode as Element,
        elementStyle = defaultView?.getComputedStyle(currentElement),
        bounds = currentElement.getBoundingClientRect();
      bounds.width > 0 && expandBounds(bounds);
      if (elementStyle && !isInsideFillElement(currentElement) && isInlineBox(currentElement, elementStyle))
        for (let boxRect of currentElement.getClientRects())
          boxRect.width > 0 && rects.push(boxRect);
      elementStyle &&
        (elementStyle.overflowX !== "visible" || elementStyle.overflowY !== "visible") &&
        (clippedOverflow +=
          Math.max(0, currentElement.scrollWidth - currentElement.clientWidth) +
          Math.max(0, currentElement.scrollHeight - currentElement.clientHeight));
    }
    currentNode = treeWalker.nextNode();
  }
  return {
    rects: rects,
    clipped: clippedOverflow,
    boundLeft: minLeft,
    boundRight: maxRight,
  };
}

export function isInlineBox(
  element: Element,
  computedStyle: CSSStyleDeclaration,
): boolean {
  return ComponentsShrinkWrapSubscribers.has(element.tagName.toUpperCase())
    ? true
    : computedStyle.display.startsWith("inline");
}

export function measureShrinkWrapCandidate(
  element: Element,
  {
    rects,
    clipped,
    boundLeft,
    boundRight,
  }: InlineMeasurement,
): CandidateMeasurement {
  let computedStyle =
      element.ownerDocument.defaultView?.getComputedStyle(element),
    bounds = element.getBoundingClientRect(),
    spill = 0;
  if (computedStyle && Number.isFinite(boundLeft)) {
    let contentWidth = parseFloat(computedStyle.width),
      borderBoxWidth =
        computedStyle.boxSizing === "border-box"
          ? contentWidth
          : contentWidth +
            parseFloat(computedStyle.paddingLeft) +
            parseFloat(computedStyle.paddingRight) +
            parseFloat(computedStyle.borderLeftWidth) +
            parseFloat(computedStyle.borderRightWidth),
      layoutScale = (borderBoxWidth > 0 && bounds.width / borderBoxWidth) || 1,
      contentLeft =
        bounds.left +
        (parseFloat(computedStyle.borderLeftWidth) + parseFloat(computedStyle.paddingLeft)) *
          layoutScale,
      contentRight =
        bounds.right -
        (parseFloat(computedStyle.borderRightWidth) +
          parseFloat(computedStyle.paddingRight)) *
          layoutScale;
    spill =
      Math.max(0, boundRight - contentRight) + Math.max(0, contentLeft - boundLeft);
  }
  return {
    height: (element as HTMLElement).scrollHeight,
    overflow: (element as HTMLElement).scrollWidth,
    client: (element as HTMLElement).clientWidth,
    spill: spill,
    clipped: clipped,
    widths: rects.map((rect) => rect.width),
  };
}

export function preservesContentLayout(
  natural: CandidateMeasurement,
  candidate: CandidateMeasurement,
): boolean {
  return candidate.height > natural.height ||
    candidate.overflow > candidate.client + 0.5 ||
    candidate.spill > natural.spill + 0.5 ||
    candidate.clipped > natural.clipped + 0.5
    ? false
    : natural.widths.length === candidate.widths.length &&
        natural.widths.every(
          (naturalWidth, widthIndex) =>
            Math.abs(naturalWidth - (candidate.widths[widthIndex] ?? NaN)) <= 0.5,
        );
}

export function restoreShrinkWrapWidth(element: Element): void {
  ComponentsShrinkWrapElementCache.has(element) &&
    (rememberOriginalWidth(element),
    applyShrinkWrapWidth(
      element,
      ComponentsShrinkWrapElementCache.get(element) ?? "",
    ));
}

export function createShrinkWrapJob(
  element: Element,
  onDone: (width: number | null) => void,
  rejectImprovedLayout = false,
): ShrinkWrapJob {
  return {
    el: element,
    done: onDone,
    boxWidth: 0,
    borderBoxSizing: true,
    natural: null,
    candidate: 0,
    stage: "read",
    lo: 0,
    hi: 0,
    probes: 0,
    resizeDue: false,
    rejectImprovedLayout: rejectImprovedLayout,
  };
}

export function settleShrinkWrapJob(
  job: ShrinkWrapJob,
  width: number | null,
): void {
  width === null
    ? restoreShrinkWrapWidth(job.el)
    : applyShrinkWrapWidth(job.el, `${width}px`);
  job.stage = "settled";
  job.done(width);
}

export function measureShrinkWrapJob(job: ShrinkWrapJob): void {
  let { el: element } = job,
    defaultView = element.ownerDocument.defaultView;
  if (!defaultView || typeof element.getBoundingClientRect != "function") {
    settleShrinkWrapJob(job, null);
    return;
  }
  let style = defaultView.getComputedStyle(element),
    computedWidth = parseFloat(style.width);
  if (!Number.isFinite(computedWidth) || computedWidth <= 0) {
    settleShrinkWrapJob(job, null);
    return;
  }
  let isBorderBox = style.boxSizing === "border-box",
    paddingAndBorder =
      parseFloat(style.paddingLeft) +
      parseFloat(style.paddingRight) +
      parseFloat(style.borderLeftWidth) +
      parseFloat(style.borderRightWidth),
    measurement = measureInlineContent(element),
    { rects } = measurement;
  if (rects.length === 0) {
    settleShrinkWrapJob(job, null);
    return;
  }
  job.natural = measureShrinkWrapCandidate(element, measurement);
  job.boxWidth = computedWidth;
  job.borderBoxSizing = isBorderBox;
  let minLeft = Number.POSITIVE_INFINITY,
    maxRight = Number.NEGATIVE_INFINITY;
  for (let rect of rects) {
    rect.left < minLeft && (minLeft = rect.left);
    rect.right > maxRight && (maxRight = rect.right);
  }
  let borderBoxWidth = isBorderBox ? computedWidth : computedWidth + paddingAndBorder,
    layoutScale = element.getBoundingClientRect().width / borderBoxWidth || 1,
    contentWidth = (maxRight - minLeft) / layoutScale,
    candidateWidth = isBorderBox ? contentWidth + paddingAndBorder : contentWidth,
    roundedWidth = Math.ceil(candidateWidth - 0.001);
  if (roundedWidth >= computedWidth - 0.5) {
    settleShrinkWrapJob(job, null);
    return;
  }
  job.candidate = roundedWidth;
  job.stage = "verify";
}

/** 候选布局比自然布局更矮或裁剪更少，且行矩形完全一致。 */
export function isShrinkWrapLayoutImproved(
  natural: CandidateMeasurement,
  candidate: CandidateMeasurement,
): boolean {
  return (
    (candidate.height < natural.height ||
      candidate.clipped < natural.clipped - 0.5) &&
    natural.widths.length === candidate.widths.length &&
    natural.widths.every(
      (width, index) =>
        Math.abs(width - (candidate.widths[index] ?? NaN)) <= 0.5,
    )
  );
}

export function verifyShrinkWrapJob(
  job: ShrinkWrapJob,
): boolean | "shrank" {
  if (job.natural === null) return false;
  let candidate = measureShrinkWrapCandidate(
    job.el,
    measureInlineContent(job.el),
  );
  if (job.rejectImprovedLayout && isShrinkWrapLayoutImproved(job.natural, candidate))
    return "shrank";
  return preservesContentLayout(job.natural, candidate);
}

export function nextShrinkWrapCandidate(
  job: ShrinkWrapJob,
  preserved: boolean,
): number | null {
  let { boxWidth: boxWidth } = job;
  if (job.stage === "verify") {
    if (preserved) {
      settleShrinkWrapJob(job, job.candidate);
      return null;
    }
    job.stage = "nudge1";
    if (job.candidate + 1 < boxWidth) return job.candidate + 1;
    job.stage = "bisect";
  } else if (job.stage === "nudge1") {
    if (preserved) {
      settleShrinkWrapJob(job, job.candidate + 1);
      return null;
    }
    job.stage = "nudge2";
    if (job.candidate + 2 < boxWidth) return job.candidate + 2;
    job.stage = "bisect";
  } else if (job.stage === "nudge2") {
    if (preserved) {
      settleShrinkWrapJob(job, job.candidate + 2);
      return null;
    }
    job.stage = "bisect";
  } else if (job.stage === "bisect") {
    job.probes += 1;
    let midpoint =
      job.lo > 0 ? Math.floor((job.lo + job.hi) / 2) : NaN;
    preserved ? (job.hi = midpoint) : (job.lo = midpoint);
  }
  return job.stage === "bisect"
    ? (job.lo === 0 &&
        ((job.lo = job.candidate + 2), (job.hi = Math.ceil(boxWidth))),
      job.probes >= ComponentsShrinkWrapLimit || job.hi - job.lo <= 1
        ? (job.hi < boxWidth - 0.5
            ? settleShrinkWrapJob(job, job.hi)
            : settleShrinkWrapJob(job, null),
          null)
        : Math.floor((job.lo + job.hi) / 2))
    : null;
}

export function runShrinkWrapBatch(jobs: ShrinkWrapJob[]): void {
  for (let job of jobs) {
    rememberOriginalWidth(job.el);
    restoreShrinkWrapWidth(job.el);
  }
  for (let job of jobs) measureShrinkWrapJob(job);
  let verifying = jobs.filter(
    (job) => job.stage === "verify",
  );
  for (let job of verifying)
    applyShrinkWrapWidth(job.el, `${job.candidate}px`);
  for (let index = 0; verifying.length > 0 && index < 16; index++) {
    let verifications = verifying.map(
        (job) => [job, verifyShrinkWrapJob(job)] as const,
      ),
      nextWidths: [ShrinkWrapJob, number][] = [];
    for (let [job, preserved] of verifications) {
      if (preserved === "shrank") {
        settleShrinkWrapJob(job, null);
        continue;
      }
      let nextWidth = nextShrinkWrapCandidate(job, preserved);
      nextWidth !== null && nextWidths.push([job, nextWidth]);
    }
    for (let [job, width] of nextWidths)
      applyShrinkWrapWidth(job.el, `${width}px`);
    verifying = nextWidths.map(([job]) => job);
  }
  for (let job of verifying)
    job.stage !== "settled" && settleShrinkWrapJob(job, null);
}

export function shrinkWrapElement(
  element: Element,
  rejectImprovedLayout = false,
): number | null {
  let measuredWidth: number | null = null;
  runShrinkWrapBatch([
    createShrinkWrapJob(
      element,
      (width): void => {
        measuredWidth = width;
      },
      rejectImprovedLayout,
    ),
  ]);
  return measuredWidth;
}

export function getShrinkWrapQueue(view: Window): ShrinkWrapQueueEntry {
  let entry = shrinkWrapQueueByView.get(view);
  entry ||
    ((entry = {
      queue: new Map(),
      microtaskQueued: false,
      frameQueued: 0,
    }),
    shrinkWrapQueueByView.set(view, entry));
  return entry;
}

export function flushShrinkWrapJobs(
  view: Window,
  queueEntry: ShrinkWrapQueueEntry,
  jobs: ShrinkWrapJob[],
): void {
  jobs.length > 0 && runShrinkWrapBatch(jobs);
  !(queueEntry.queue.size > 0) &&
    (queueEntry.frameQueued &&
      (view.cancelAnimationFrame(queueEntry.frameQueued),
      (queueEntry.frameQueued = 0)),
    queueEntry.microtaskQueued ||
      shrinkWrapQueueByView.delete(view));
}

export function flushShrinkWrapMicrotask(view: Window): void {
  let entry = shrinkWrapQueueByView.get(view);
  if (!entry) return;
  entry.microtaskQueued = false;
  entry.frameQueued &&
    (view.cancelAnimationFrame(entry.frameQueued), (entry.frameQueued = 0));
  let jobs = [...entry.queue.values()];
  entry.queue.clear();
  flushShrinkWrapJobs(view, entry, jobs);
}

export function flushShrinkWrapResizeJobs(view: Window): void {
  let entry = shrinkWrapQueueByView.get(view);
  if (!entry) return;
  let jobs: ShrinkWrapJob[] = [];
  for (let [element, job] of entry.queue)
    job.resizeDue && (entry.queue.delete(element), jobs.push(job));
  flushShrinkWrapJobs(view, entry, jobs);
}

export function scheduleShrinkWrapJob(
  element: Element,
  onDone: (width: number | null) => void,
  reason?: "microtask" | "resize" | "frame",
  rejectImprovedLayout = false,
): void {
  let defaultView = element.ownerDocument.defaultView;
  if (!defaultView) {
    onDone(shrinkWrapElement(element, rejectImprovedLayout));
    return;
  }
  let viewQueue = getShrinkWrapQueue(defaultView),
    entry = viewQueue.queue.get(element);
  entry
    ? (entry.done = onDone)
    : ((entry = createShrinkWrapJob(
        element,
        onDone,
        rejectImprovedLayout,
      )),
      viewQueue.queue.set(element, entry));
  reason === "microtask"
    ? viewQueue.microtaskQueued ||
      ((viewQueue.microtaskQueued = true),
      queueMicrotask((): void => {
        flushShrinkWrapMicrotask(defaultView);
      }))
    : reason === "resize"
      ? (entry.resizeDue = true)
      : !viewQueue.frameQueued &&
        !viewQueue.microtaskQueued &&
        (viewQueue.frameQueued = defaultView.requestAnimationFrame(
          (): void => {
            flushShrinkWrapMicrotask(defaultView);
          },
        ));
}

export function cancelShrinkWrapJob(element: Element): void {
  let defaultView = element.ownerDocument.defaultView;
  if (!defaultView) return;
  let entry = shrinkWrapQueueByView.get(defaultView);
  entry &&
    (entry.queue.delete(element),
    flushShrinkWrapJobs(defaultView, entry, []));
}

export function shrinkWrapNeedsResize(
  change: ShrinkWrapResizeChange,
): boolean {
  if (change.self) {
    let isAtAppliedWidth =
      change.applied !== null && Math.abs(change.inline - change.applied) <= 1;
    return (
      Math.abs(change.block - change.prevBlock) > 1 ||
      (!isAtAppliedWidth && Math.abs(change.inline - change.prevInline) > 1)
    );
  }
  return Math.abs(change.inline - change.prevInline) > 1;
}

export function observeShrinkWrapResize(
  view: Window,
  element: Element,
  handler: (entry: ResizeObserverEntry) => void,
): void {
  let entry = shrinkWrapResizeObserverByView.get(view);
  if (!entry) {
    let entries = new Map<Element, Set<(entry: ResizeObserverEntry) => void>>();
    entry = {
      observer: new view.ResizeObserver((resizeEntries: ResizeObserverEntry[]): void => {
        for (let resizeEntry of resizeEntries)
          for (let listener of entries.get(resizeEntry.target) ?? [])
            listener(resizeEntry);
        flushShrinkWrapResizeJobs(view);
      }),
      handlers: entries,
      paused: new Set(),
      resumeQueued: 0,
    };
    shrinkWrapResizeObserverByView.set(view, entry);
  }
  let elementHandlers = entry.handlers.get(element);
  elementHandlers ||
    ((elementHandlers = new Set()),
    entry.handlers.set(element, elementHandlers),
    entry.observer.observe(element));
  elementHandlers.add(handler);
}

export function unobserveShrinkWrapResize(
  view: Window,
  element: Element,
  handler: (entry: ResizeObserverEntry) => void,
): void {
  let entry = shrinkWrapResizeObserverByView.get(view),
    elementHandlers = entry?.handlers.get(element);
  !entry ||
    !elementHandlers ||
    (elementHandlers.delete(handler),
    elementHandlers.size === 0 &&
      (entry.handlers.delete(element),
      entry.paused.delete(element),
      entry.observer.unobserve(element)),
    entry.handlers.size === 0 &&
      (entry.observer.disconnect(),
      entry.resumeQueued && view.cancelAnimationFrame(entry.resumeQueued),
      shrinkWrapResizeObserverByView.delete(view)));
}

export function pauseShrinkWrapResize(view: Window, element: Element): void {
  let entry = shrinkWrapResizeObserverByView.get(view);
  !entry ||
    !entry.handlers.has(element) ||
    entry.paused.has(element) ||
    (entry.observer.unobserve(element),
    entry.paused.add(element),
    entry.resumeQueued ||
      (entry.resumeQueued = view.requestAnimationFrame((): void => {
        entry.resumeQueued = 0;
        for (let pausedElement of entry.paused)
          entry.handlers.has(pausedElement) && entry.observer.observe(pausedElement);
        entry.paused.clear();
      })));
}

export function observeShrinkWrap(
  element: Element,
  {
    immediate: isImmediate = false,
    rejectImprovedLayout = false,
  }: { immediate?: boolean; rejectImprovedLayout?: boolean } = {},
): () => void {
  let isDisposed = false,
    appliedWidth: number | null = null,
    defaultView = element.ownerDocument.defaultView,
    sizeByElement = new Map<Element, { inline: number; block: number }>(),
    observedElements: Element[] = [],
    recordSize = (target: Element): void => {
      let targetElement = target as HTMLElement;
      sizeByElement.set(target, {
        inline: targetElement.offsetWidth ?? 0,
        block: targetElement.offsetHeight ?? 0,
      });
    },
    resizeHost = defaultView?.ResizeObserver ? defaultView : null,
    resizedAncestorIndex = 0,
    applyWidth = (width: number | null): void => {
      if (!isDisposed) {
        appliedWidth = width;
        for (let observed of observedElements) recordSize(observed);
        if (resizeHost && resizedAncestorIndex > 0)
          for (let pausedElement of observedElements.slice(resizedAncestorIndex))
            pauseShrinkWrapResize(resizeHost, pausedElement);
        resizedAncestorIndex = 0;
      }
    },
    schedule = (reason?: "microtask" | "resize" | "frame"): void => {
      isDisposed ||
        scheduleShrinkWrapJob(
          element,
          applyWidth,
          reason,
          rejectImprovedLayout,
        );
    };
  isImmediate
    ? (appliedWidth = shrinkWrapElement(element, rejectImprovedLayout))
    : schedule("microtask");
  let handleResize = (event: ResizeObserverEntry): void => {
      let borderBox = event.borderBoxSize?.[0],
        inlineSize = borderBox
          ? borderBox.inlineSize
          : event.contentRect.width,
        blockSize = borderBox
          ? borderBox.blockSize
          : event.contentRect.height,
        previousSize = sizeByElement.get(event.target) ?? {
          inline: inlineSize,
          block: blockSize,
        };
      sizeByElement.set(event.target, {
        inline: inlineSize,
        block: blockSize,
      });
      let isSelf = event.target === element;
      shrinkWrapNeedsResize({
        self: isSelf,
        inline: inlineSize,
        block: blockSize,
        prevInline: previousSize.inline,
        prevBlock: previousSize.block,
        applied: appliedWidth,
      }) &&
        (isSelf || (resizedAncestorIndex = Math.max(resizedAncestorIndex, observedElements.indexOf(event.target))),
        schedule(isSelf ? "frame" : "resize"));
    },
    observeElement = (target: Element): void => {
      resizeHost && observeShrinkWrapResize(resizeHost, target, handleResize);
      observedElements.push(target);
      isImmediate && recordSize(target);
    };
  observeElement(element);
  for (
    let parentElement = element.parentElement, depth = 0;
    parentElement && depth < ancestorDepthLimit;
    parentElement = parentElement.parentElement, depth++
  )
    observeElement(parentElement);
  let mutationObserver = defaultView?.MutationObserver
    ? new defaultView.MutationObserver((): void => {
        schedule("microtask");
      })
    : null;
  mutationObserver?.observe(element, {
    subtree: true,
    childList: true,
    characterData: true,
    attributes: true,
    attributeFilter: [ShrinkwrapAttribute],
  });
  let fonts = element.ownerDocument.fonts,
    scheduleAfterFonts = (): void => schedule("microtask");
  fonts?.addEventListener("loadingdone", scheduleAfterFonts);
  fonts && fonts.status !== "loaded" && fonts.ready.then(scheduleAfterFonts);
  return (): void => {
    isDisposed = true;
    cancelShrinkWrapJob(element);
    if (resizeHost)
      for (let observed of observedElements)
        unobserveShrinkWrapResize(resizeHost, observed, handleResize);
    mutationObserver?.disconnect();
    fonts?.removeEventListener("loadingdone", scheduleAfterFonts);
    restoreShrinkWrapWidth(element);
  };
}

export function useShrinkWrap({
  enabled = true,
  immediate = false,
  rejectImprovedLayout = false,
}: {
  enabled?: boolean;
  immediate?: boolean;
  rejectImprovedLayout?: boolean;
} = {}): (element: HTMLElement | null) => void {
  let disposeRef = (0, reactComponentsShrinkWrap.useRef)<(() => void) | null>(null);
  return (0, reactComponentsShrinkWrap.useCallback)(
    (element: HTMLElement | null): void => {
      disposeRef.current?.();
      disposeRef.current = null;
      if (!!element) {
        if (!enabled) {
          restoreShrinkWrapWidth(element);
          return;
        }
        disposeRef.current = observeShrinkWrap(element, {
          immediate: immediate,
          rejectImprovedLayout: rejectImprovedLayout,
        });
      }
    },
    [enabled, immediate, rejectImprovedLayout],
  );
}

export interface ShrinkWrapProps extends React.ComponentPropsWithoutRef<"div"> {
  enabled?: boolean;
  immediate?: boolean;
  /** 候选布局变好时回落自然宽度；设计系统编辑器需要。 */
  rejectImprovedLayout?: boolean;
}

export const ShrinkWrap = reactComponentsShrinkWrap.forwardRef<
  HTMLDivElement,
  ShrinkWrapProps
>(function ShrinkWrap(
  {
    enabled = true,
    immediate = false,
    rejectImprovedLayout = false,
    children,
    ...props
  },
  forwardedRef,
): React.ReactElement {
  let shrinkWrapRef = useShrinkWrap({
      enabled: enabled,
      immediate: immediate,
      rejectImprovedLayout: rejectImprovedLayout,
    }),
    mergedRef = useMergedRefs(forwardedRef, shrinkWrapRef);
  return (
    <div ref={mergedRef} data-cds={"ShrinkWrap"} {...props}>
      {children}
    </div>
  );
});
ShrinkWrap.displayName = "ShrinkWrap";

/** 收缩测量常量已提升为模块声明，保留空初始化供旧调用方使用。 */
export function initializeComponentsShrinkWrap(): void {}
export function initializeShrinkWrapComponent(): void {}

export { reactComponentsShrinkWrap, jsxComponentsShrinkWrap };
