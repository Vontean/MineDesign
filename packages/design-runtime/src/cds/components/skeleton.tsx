import { useUiLocale } from "../hooks/use-ui-locale";
import type * as React from "react";
import * as reactComponentsSkeleton from "react";
import * as jsxComponentsSkeleton from "react/jsx-runtime";
import { PlatformRootFontSizeContext, SkeletonDecorativeContext, SkeletonElementContext, SkeletonMotionContext, type SkeletonMotionStore } from "../platform/root-font-size";
import { useLabel } from "../sheets/styles";
import { cn } from "../theme/class-names";

export interface SkeletonSnapshot {
  shown: boolean;
}
export interface SkeletonStore {
  getSnapshot(): SkeletonSnapshot;
  subscribe(listener: () => void): () => void;
  markShown(): void;
  reset(): void;
}

export type SkeletonTag = "div" | "span";
export type SkeletonMotion = "wave" | "sweep" | "lockstep";

export const ComponentsSkeletonDivSpanConfig: Record<SkeletonTag, SkeletonTag> = {
  div: "div",
  span: "span",
};
export const ComponentsSkeletonSubscribers = new Set<Element>();
export const ComponentsSkeletonElementCache = new WeakMap<Document, number>();
export const ComponentsSkeletonFreezeValue = Object.freeze({
  shown: false,
});
export const shownSnapshot = Object.freeze({
  shown: true,
});
export const CdsSkeletonBreatheValue = "cds-skeleton-breathe";
export const CdsSkeletonSweepValue = "cds-skeleton-sweep";
export const ComponentsSkeletonConstant = 2e3;
export const WaveValue: SkeletonMotion = "wave";
export const waveStepMs = 90;
export const settledDurationMs = 1e5;
export const ComponentsSkeletonLimit = 1;
export const alignedStartByDocument = new WeakMap<Document, number>();
export const ComponentsSkeletonItems = [160, 128, 144];
export const rowWidthsWithoutIcon = [120, 88, 104];
export const lineWidths = ["92%", "100%", "96%", "58%"];

export function isShimmerAnimation(animation: Animation): boolean {
  return (animation as CSSAnimation).animationName === "cds-shimmer";
}

export function synchronizeDocumentShimmers(doc: Document): void {
  let earliestStart: number | undefined,
    runningShimmers: Animation[] = [];
  for (let animation of doc.getAnimations()) {
    if (!isShimmerAnimation(animation)) continue;
    let startTime = animation.startTime;
    typeof startTime == "number" &&
      (earliestStart === undefined || startTime < earliestStart) &&
      (earliestStart = startTime);
    let target = (animation.effect as KeyframeEffect | null)?.target;
    target != null &&
      ComponentsSkeletonSubscribers.has(target) &&
      animation.playState === "running" &&
      runningShimmers.push(animation);
  }
  let syncStart =
    earliestStart ?? ComponentsSkeletonElementCache.get(doc) ?? 0;
  for (let animation of runningShimmers) animation.startTime = syncStart;
  ComponentsSkeletonElementCache.set(doc, syncStart);
}

export function flushShimmerSynchronization(): void {
  try {
    let documents = new Set<Document>();
    for (let element of ComponentsSkeletonSubscribers)
      documents.add(element.ownerDocument);
    for (let doc of documents) synchronizeDocumentShimmers(doc);
  } finally {
    ComponentsSkeletonSubscribers.clear();
  }
}

export function scheduleShimmerSynchronization(element: Element | null): void {
  element === null ||
    typeof element.ownerDocument.getAnimations != "function" ||
    (ComponentsSkeletonSubscribers.size === 0 &&
      queueMicrotask(flushShimmerSynchronization),
    ComponentsSkeletonSubscribers.add(element));
}

export function reportSkeletonError(error: unknown): void {
  if (typeof reportError == "function") {
    reportError(error);
    return;
  }
  queueMicrotask((): void => {
    throw error instanceof Error ? error : new Error(String(error));
  });
}

export function createSkeletonStore(): SkeletonStore {
  let snapshot: SkeletonSnapshot = ComponentsSkeletonFreezeValue,
    listeners = new Set<() => void>(),
    setSnapshot = (next: SkeletonSnapshot): void => {
      if (snapshot !== next) {
        snapshot = next;
        for (let listener of listeners)
          try {
            listener();
          } catch (error) {
            reportSkeletonError(error);
          }
      }
    };
  return {
    getSnapshot: (): SkeletonSnapshot => snapshot,
    subscribe: (listener: () => void): (() => void) => (
      listeners.add(listener),
      (): void => {
        listeners.delete(listener);
      }
    ),
    markShown: (): void => setSnapshot(shownSnapshot),
    reset: (): void => setSnapshot(ComponentsSkeletonFreezeValue),
  };
}

export function notifySkeletonShown(
  onShown: (() => void) | undefined,
  store: SkeletonStore,
): void {
  try {
    onShown?.();
  } finally {
    store.markShown();
  }
}

export function clearSkeletonElapsed(element: HTMLElement): void {
  element.style.removeProperty("--cds-skel-elapsed");
}

export function setSkeletonMotion(element: HTMLElement, motion: string): void {
  element.dataset.motion = motion;
}

export function ensurePositionedElement(element: HTMLElement): boolean {
  let position = getComputedStyle(element).position;
  return position === "static" || position === ""
    ? ((element.style.position = "relative"), true)
    : false;
}

export function synchronizeSkeletonAnimation(
  element: HTMLElement,
  animationName = CdsSkeletonBreatheValue,
  phaseOffset = 0,
): void {
  if (typeof element.getAnimations != "function") return;
  let animation = element
    .getAnimations()
    .find((candidate) => (candidate as CSSAnimation).animationName === animationName);
  if (animation === undefined || typeof animation.startTime != "number") return;
  let timing = (animation.effect as KeyframeEffect | null)?.getComputedTiming();
  if (
    timing?.duration !== ComponentsSkeletonConstant ||
    timing.iterations !== 1 / 0
  )
    return;
  let startWithDelay = (animation.startTime as number) + (timing.delay ?? 0),
    alignedStart = startWithDelay - phaseOffset,
    ownerDocument = element.ownerDocument,
    entry = alignedStartByDocument.get(ownerDocument);
  if (entry === undefined) {
    alignedStartByDocument.set(ownerDocument, alignedStart);
    return;
  }
  let drift =
    (((alignedStart - entry) % ComponentsSkeletonConstant) +
      ComponentsSkeletonConstant) %
    ComponentsSkeletonConstant;
  if (drift < ComponentsSkeletonLimit || drift > 1999) return;
  let currentStart =
      typeof animation.currentTime == "number"
        ? (animation.startTime as number) + (animation.currentTime as number)
        : startWithDelay,
    cycleCount = Math.ceil(
      (Math.max(currentStart, startWithDelay) - (entry + phaseOffset)) /
        ComponentsSkeletonConstant,
    );
  animation.startTime =
    entry +
    phaseOffset +
    cycleCount * ComponentsSkeletonConstant -
    (timing.delay ?? 0);
}

interface SkeletonGroupProps extends React.PropsWithChildren {
  hold?: "delayed" | "none";
  label?: React.ReactNode;
  className?: string;
  decorative?: boolean;
  onShown?: () => void;
  onHidden?: () => void;
  as?: SkeletonTag;
  motion?: SkeletonMotion;
}

export function SkeletonGroup({
  children,
  hold = "delayed",
  label,
  className,
  decorative = false,
  onShown,
  onHidden,
  as,
  motion = WaveValue,
}: SkeletonGroupProps): React.ReactElement {
  useUiLocale();
  let isInsideDecorativeGroup = (0, reactComponentsSkeleton.useContext)(
      SkeletonDecorativeContext,
    ),
    inheritedElement = (0, reactComponentsSkeleton.useContext)(
      SkeletonElementContext,
    ),
    [elementName] = (0, reactComponentsSkeleton.useState)(as ?? inheritedElement),
    tagName = ComponentsSkeletonDivSpanConfig[elementName],
    isSpan = elementName === "span",
    rootStartTime = (0, reactComponentsSkeleton.useContext)(
      PlatformRootFontSizeContext,
    ),
    parentStore = (0, reactComponentsSkeleton.useContext)(
      SkeletonMotionContext,
    ),
    [store] = (0, reactComponentsSkeleton.useState)((): SkeletonStore => {
      let newStore = createSkeletonStore();
      (isInsideDecorativeGroup ? parentStore?.getSnapshot().shown === true : hold !== "delayed") &&
        newStore.markShown();
      return newStore;
    }),
    [startTime] = (0, reactComponentsSkeleton.useState)(rootStartTime),
    [isDetached, setIsDetached] = (0, reactComponentsSkeleton.useState)(
      false,
    ),
    detachedRef = (0, reactComponentsSkeleton.useRef)(false),
    isNestedPlaceholder = isInsideDecorativeGroup && !isDetached,
    nestedGroupRef = (0, reactComponentsSkeleton.useCallback)(
      (element: HTMLElement | null): void => {
        element !== null &&
          element.parentElement !== null &&
          element.parentElement.closest('[data-cds="SkeletonGroup"]') ===
            null &&
          ((detachedRef.current = true), store.reset(), setIsDetached(true));
      },
      [store],
    ),
    defaultLoadingLabel = useLabel("loading", "Loading"),
    [initialHold] = (0, reactComponentsSkeleton.useState)(hold),
    isDelayedHold = initialHold === "delayed",
    labelText = label ?? defaultLoadingLabel,
    groupElementRef = (0, reactComponentsSkeleton.useRef)<HTMLElement | null>(null),
    setGroupElement = (0, reactComponentsSkeleton.useCallback)(
      (element: HTMLElement | null): void => {
        groupElementRef.current = element;
      },
      [],
    ),
    hasShownRef = (0, reactComponentsSkeleton.useRef)(false),
    latestCallbacksRef = (0, reactComponentsSkeleton.useRef)({
      onShown: onShown,
      onHidden: onHidden,
      labelText: labelText,
    });
  (0, reactComponentsSkeleton.useEffect)((): void => {
    latestCallbacksRef.current = {
      onShown: onShown,
      onHidden: onHidden,
      labelText: labelText,
    };
    if (hasShownRef.current && groupElementRef.current !== null) {
      let element = groupElementRef.current.querySelector(
        "[data-skeleton-label]",
      );
      element !== null &&
        element.textContent !== labelText &&
        (element.textContent = labelText as string);
    }
  }, [onShown, onHidden, labelText, decorative]);
  (0, reactComponentsSkeleton.useLayoutEffect)((): void => {
    !isNestedPlaceholder &&
      !isDelayedHold &&
      !hasShownRef.current &&
      ((hasShownRef.current = true),
      notifySkeletonShown(latestCallbacksRef.current.onShown, store));
  }, [isNestedPlaceholder, isDelayedHold, store]);
  (0, reactComponentsSkeleton.useLayoutEffect)((): (() => void) | undefined => {
    if (!isNestedPlaceholder || detachedRef.current || parentStore === null) return;
    let syncWithParent = (): void => {
      parentStore.getSnapshot().shown
        ? hasShownRef.current
          ? store.markShown()
          : ((hasShownRef.current = true),
            notifySkeletonShown(latestCallbacksRef.current.onShown, store))
        : store.reset();
    };
    syncWithParent();
    return parentStore.subscribe(syncWithParent);
  }, [isNestedPlaceholder, parentStore, store]);
  (0, reactComponentsSkeleton.useEffect)(
    (): (() => void) => (): void => {
      hasShownRef.current &&
        (latestCallbacksRef.current.onHidden?.(), (hasShownRef.current = false));
      store.reset();
    },
    [store],
  );
  (0, reactComponentsSkeleton.useLayoutEffect)((): (() => void) | undefined => {
    let groupElement = groupElementRef.current;
    if (groupElement === null || isNestedPlaceholder || !isDelayedHold || startTime === null) return;
    let elapsedMs = performance.now() - startTime;
    if (!(!Number.isFinite(elapsedMs) || elapsedMs <= 0)) {
      groupElement.style.setProperty("--cds-skel-elapsed", `${elapsedMs}ms`);
      return (): void => clearSkeletonElapsed(groupElement);
    }
  }, [isNestedPlaceholder, isDelayedHold, startTime]);
  let sweepClipRef = (0, reactComponentsSkeleton.useRef)<HTMLElement | null>(null),
    setSweepClip = (0, reactComponentsSkeleton.useCallback)(
      (element: HTMLElement | null): void => {
        sweepClipRef.current = element;
      },
      [],
    );
  (0, reactComponentsSkeleton.useEffect)((): (() => void) | undefined => {
    let clipElement = sweepClipRef.current,
      groupElement = groupElementRef.current;
    if (
      motion !== "sweep" ||
      isNestedPlaceholder ||
      clipElement === null ||
      groupElement === null
    )
      return;
    let didSetPosition = ensurePositionedElement(groupElement),
      updateClipPath = (): void => {
        let clipPaths: string[] = [],
          skeletonNodes = groupElement.querySelectorAll<HTMLElement>(
            '[data-cds="Skeleton"]',
          );
        setSkeletonMotion(
          groupElement,
          skeletonNodes.length === 0 ? "lockstep" : "sweep",
        );
        for (let skeleton of skeletonNodes) {
          let offsetX = 0,
            offsetY = 0,
            node: HTMLElement | null = skeleton;
          for (; node !== null && node !== groupElement; ) {
            offsetX += node.offsetLeft;
            offsetY += node.offsetTop;
            node = node.offsetParent as HTMLElement | null;
            node !== null &&
              node !== groupElement &&
              ((offsetX += node.clientLeft - node.scrollLeft),
              (offsetY += node.clientTop - node.scrollTop));
          }
          node === groupElement &&
            clipPaths.push(
              `M${offsetX},${offsetY}h${skeleton.offsetWidth}v${skeleton.offsetHeight}h${-skeleton.offsetWidth}Z`,
            );
        }
        clipElement.style.clipPath = clipPaths.length
          ? `path("${clipPaths.join(" ")}")`
          : "";
        clipElement.style.visibility = clipPaths.length ? "visible" : "hidden";
      };
    updateClipPath();
    let observer = new ResizeObserver(updateClipPath);
    observer.observe(groupElement);
    return (): void => {
      observer.disconnect();
      didSetPosition && groupElement.style.removeProperty("position");
    };
  }, [motion, isNestedPlaceholder]);
  (0, reactComponentsSkeleton.useEffect)((): (() => void) | undefined => {
    let groupElement = groupElementRef.current;
    if (motion !== "wave" || isNestedPlaceholder || groupElement === null) return;
    let updateWaveIndexes = (): void => {
      let skeletonNodes = groupElement.querySelectorAll<HTMLElement>(
          '[data-cds="Skeleton"]',
        ),
        waveSlots = Math.floor(
          ComponentsSkeletonConstant / waveStepMs,
        ),
        nextIndex = 0;
      for (let skeleton of skeletonNodes)
        skeleton.style.getPropertyValue("--cds-skel-i") !== "" && (nextIndex += 1);
      for (let skeleton of skeletonNodes)
        skeleton.style.getPropertyValue("--cds-skel-i") === "" &&
          (skeleton.style.setProperty("--cds-skel-i", String(nextIndex % waveSlots)),
          (nextIndex += 1));
      setSkeletonMotion(groupElement, skeletonNodes.length === 0 ? "lockstep" : "wave");
    };
    updateWaveIndexes();
    let observer = new MutationObserver(updateWaveIndexes);
    observer.observe(groupElement, {
      childList: true,
      subtree: true,
    });
    return (): void => observer.disconnect();
  }, [motion, isNestedPlaceholder]);
  let groupClassName = isSpan
    ? cn("block", className)
    : className;
  return isNestedPlaceholder
    ? (() => {
        const _Component = tagName;
        return (
          <_Component
            ref={nestedGroupRef}
            data-cds={"SkeletonGroup"}
            className={groupClassName}
          >
            <SkeletonElementContext.Provider value={elementName}>
              <SkeletonMotionContext.Provider value={store}>
                {children}
              </SkeletonMotionContext.Provider>
            </SkeletonElementContext.Provider>
          </_Component>
        );
      })()
    : (() => {
        const StatusGroupTag = tagName;
        return (
          <StatusGroupTag
            ref={setGroupElement}
            data-cds={"SkeletonGroup"}
            data-motion={motion}
            data-hold={isDelayedHold ? "delayed" : "none"}
            data-hold-reason={isDelayedHold ? undefined : (initialHold as string & { none?: undefined }).none}
            data-shown={isDelayedHold ? undefined : ""}
            role={decorative ? undefined : "status"}
            aria-hidden={decorative ? true : undefined}
            className={groupClassName}
            onAnimationEnd={(event): void => {
              (event as React.AnimationEvent<HTMLElement>).animationName === "cds-placeholder-reveal" &&
                event.target === event.currentTarget &&
                (event.currentTarget.style.setProperty(
                  "--cds-skel-settled",
                  `${settledDurationMs}ms`,
                ),
                event.currentTarget.setAttribute("data-settled", ""));
            }}
            onAnimationStart={(event): void => {
              let animationEvent = event as React.AnimationEvent<HTMLElement>;
              if (
                animationEvent.animationName === "cds-placeholder-reveal" &&
                event.target === event.currentTarget
              ) {
                event.currentTarget.setAttribute("data-shown", "");
                let element = event.currentTarget.querySelector(
                  "[data-skeleton-label]",
                );
                element !== null &&
                  element.textContent === "" &&
                  (element.textContent = latestCallbacksRef.current.labelText as string);
                hasShownRef.current ||
                  ((hasShownRef.current = true),
                  notifySkeletonShown(latestCallbacksRef.current.onShown, store));
              } else if (
                (animationEvent.animationName === CdsSkeletonBreatheValue &&
                  event.target === event.currentTarget) ||
                (animationEvent.animationName === CdsSkeletonSweepValue &&
                  typeof (event.target as HTMLElement)?.getAnimations == "function")
              )
                synchronizeSkeletonAnimation(
                  event.target as HTMLElement,
                  animationEvent.animationName,
                );
              else if (
                animationEvent.animationName === CdsSkeletonBreatheValue &&
                motion === "wave" &&
                typeof (event.target as HTMLElement)?.getAnimations == "function"
              ) {
                let target = event.target as HTMLElement;
                synchronizeSkeletonAnimation(
                  target,
                  CdsSkeletonBreatheValue,
                  (Number.parseInt(
                    target.style.getPropertyValue("--cds-skel-i"),
                    10,
                  ) || 0) * waveStepMs,
                );
              }
            }}
          >
            {decorative ? (null) : (<span className={"sr-only"} data-skeleton-label={true}>
                {isDelayedHold ? ("") : (labelText)}
              </span>)}
            {motion === "sweep" ? ((() => {
                  const SweepClipTag = tagName;
                  return (
                    <SweepClipTag
                      aria-hidden={true}
                      ref={setSweepClip}
                      className={"cds-skel-sweep-clip"}
                      style={{
                        visibility: "hidden",
                      }}
                    >
                      {(() => {
                        const SweepBandTag = tagName;
                        return (
                          <SweepBandTag className={"cds-skel-sweep-band"} />
                        );
                      })()}
                    </SweepClipTag>
                  );
                })()) : (null)}
            <SkeletonDecorativeContext.Provider value={true}>
              <SkeletonElementContext.Provider value={elementName}>
                <SkeletonMotionContext.Provider value={store}>
                  {(() => {
                    const ContentsTag = tagName;
                    return (
                      <ContentsTag aria-hidden={true} className={"contents"}>
                        {children}
                      </ContentsTag>
                    );
                  })()}
                </SkeletonMotionContext.Provider>
              </SkeletonElementContext.Provider>
            </SkeletonDecorativeContext.Provider>
          </StatusGroupTag>
        );
      })();
}

interface SkeletonProps {
  width?: number | string;
  height?: number | string;
  className?: string;
  decorative?: boolean;
  as?: SkeletonTag;
}

export function Skeleton({
  width,
  height,
  className,
  decorative = false,
  as,
}: SkeletonProps): React.ReactElement {
  useUiLocale();
  let isInsideDecorativeGroup = (0, reactComponentsSkeleton.useContext)(
      SkeletonDecorativeContext,
    ),
    inheritedElement = (0, reactComponentsSkeleton.useContext)(
      SkeletonElementContext,
    ),
    tagName = ComponentsSkeletonDivSpanConfig[as ?? inheritedElement],
    displayClass = tagName === "span" ? "block" : undefined,
    loadingLabel = useLabel("loading", "Loading");
  return isInsideDecorativeGroup
    ? (() => {
        const DecorativeSkeletonTag = tagName;
        return (
          <DecorativeSkeletonTag
            data-cds={"Skeleton"}
            className={cn(
              displayClass,
              "h-[1em] max-w-full rounded bg-[var(--cds-skeleton-base)]",
              className,
            )}
            style={{
              width: width,
              height: height,
            }}
          />
        );
      })()
    : (() => {
        const SkeletonTag = tagName;
        return (
          <SkeletonTag
            ref={scheduleShimmerSynchronization}
            data-cds={"Skeleton"}
            role={decorative ? undefined : "status"}
            aria-hidden={decorative ? true : undefined}
            className={cn(
              displayClass,
              "relative h-[1em] max-w-full overflow-hidden rounded bg-[var(--cds-skeleton-base)] after:absolute after:inset-0 after:animate-[cds-shimmer_2s_linear_infinite] after:bg-[linear-gradient(90deg,transparent,var(--cds-skeleton-sheen),transparent)] motion-reduce:after:hidden",
              className,
            )}
            style={{
              width: width,
              height: height,
            }}
          >
            {decorative ? (null) : (<span className={"sr-only"}>{loadingLabel}</span>)}
          </SkeletonTag>
        );
      })();
}

interface SkeletonRowsProps {
  rows?: number | readonly number[];
  icon?: boolean;
}

export function SkeletonRows({ rows = 3, icon = true }: SkeletonRowsProps): React.ReactElement {
  useUiLocale();
  let tagName =
      ComponentsSkeletonDivSpanConfig[
        (0, reactComponentsSkeleton.useContext)(
          SkeletonElementContext,
        )
      ],
    displayClass = tagName === "span" ? "block" : undefined,
    widths = icon
      ? ComponentsSkeletonItems
      : rowWidthsWithoutIcon,
    validRows = (typeof rows == "number" ? [rows] : rows).filter(
      (count): count is number => count > 0,
    ),
    rowGroups = validRows.length > 0 ? validRows : [3],
    rowElements: React.ReactNode[] = [],
    rowIndex = 0;
  for (let [groupIndex, rowCount] of rowGroups.entries()) {
    groupIndex > 0 &&
      rowElements.push(
        (() => {
          const _Component8 = tagName;
          const _props = {
            "aria-hidden": true,
            "data-slot": "menu-skeleton-separator",
            className: cn(
              displayClass,
              "compact:mx-2 comfortable:mx-2.5 my-1 h-px bg-border",
            ),
          } as const;
          const _key = `separator-${groupIndex}`;
          return <_Component8 key={_key} {..._props} />;
        })(),
      );
    for (let endIndex = rowIndex + rowCount; rowIndex < endIndex; rowIndex++)
      rowElements.push(
        (() => {
          const RowTag = tagName;
          const rowProps = {
            "aria-hidden": rowIndex > 0 ? true : undefined,
            className:
              "flex h-control items-center gap-xs compact:px-2 comfortable:px-2.5",
            children: [
              icon && (
                <ComponentsSkeletonAssignValue width={20} height={20} />
              ),
              <span
                aria-hidden={icon ? true : undefined}
                className={"contents"}
              >
                <ComponentsSkeletonAssignValue
                  width={widths[rowIndex % widths.length]}
                  height={16}
                />
              </span>,
            ],
          } as const;
          const rowKey = rowIndex;
          return <RowTag key={rowKey} {...rowProps} />;
        })(),
      );
  }
  return (() => {
    const ListTag = tagName;
    return <ListTag className={displayClass}>{rowElements}</ListTag>;
  })();
}

interface SkeletonChipProps {
  width?: number | string;
  shape?: "pill" | "rounded";
}

export function SkeletonChip({ width = 120, shape = "pill" }: SkeletonChipProps): React.ReactElement {
  useUiLocale();
  return (
    <ComponentsSkeletonAssignValue
      className={
        shape === "pill"
          ? "h-control shrink-0 rounded-full"
          : "h-control shrink-0 rounded"
      }
      width={width}
    />
  );
}

interface SkeletonLinesProps {
  lines?: number;
  className?: string;
}

export function SkeletonLines({
  lines = 8,
  className,
}: SkeletonLinesProps): React.ReactElement {
  useUiLocale();
  let tagName =
    ComponentsSkeletonDivSpanConfig[
      (0, reactComponentsSkeleton.useContext)(SkeletonElementContext)
    ];
  return (() => {
    const LinesTag = tagName;
    return (
      <LinesTag
        className={cn("flex flex-col gap-sm", className)}
      >
        {Array.from(
          {
            length: lines,
          },
          (_item, lineIndex) => (
            <span
              key={lineIndex}
              aria-hidden={lineIndex > 0 ? true : undefined}
              className={"contents"}
            >
              <ComponentsSkeletonAssignValue
                width={
                  lineWidths[
                    lineIndex % lineWidths.length
                  ]
                }
                height={14}
              />
            </span>
          ),
        )}
      </LinesTag>
    );
  })();
}

interface SkeletonBlockProps {
  height?: number | string;
  className?: string;
}

export function SkeletonBlock({
  height,
  className,
}: SkeletonBlockProps): React.ReactElement {
  useUiLocale();
  return (
    <ComponentsSkeletonAssignValue
      className={className}
      width={"100%"}
      height={height}
    />
  );
}

export const ComponentsSkeletonAssignValue = Object.assign(Skeleton, {
  Rows: SkeletonRows,
  Chip: SkeletonChip,
  Lines: SkeletonLines,
  Block: SkeletonBlock,
});
(ComponentsSkeletonAssignValue as React.FC<SkeletonProps>).displayName = "Skeleton";
(ComponentsSkeletonAssignValue.Rows as React.FC<SkeletonRowsProps>).displayName = "Skeleton.Rows";
(ComponentsSkeletonAssignValue.Chip as React.FC<SkeletonChipProps>).displayName = "Skeleton.Chip";
(ComponentsSkeletonAssignValue.Lines as React.FC<SkeletonLinesProps>).displayName = "Skeleton.Lines";
(ComponentsSkeletonAssignValue.Block as React.FC<SkeletonBlockProps>).displayName = "Skeleton.Block";
(SkeletonGroup as React.FC<SkeletonGroupProps>).displayName = "SkeletonGroup";

/** 骨架屏常量与组件已提升为模块声明，保留空初始化供旧调用方使用。 */
export function initializeComponentsSkeleton(): void {}

export { reactComponentsSkeleton, jsxComponentsSkeleton };
