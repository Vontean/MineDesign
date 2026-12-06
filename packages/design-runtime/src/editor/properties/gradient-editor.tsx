import { useUiLocale } from '../../ui-locale.ts';
import { uiMessage } from '@minedesign/contracts/ui-messages';
import type * as React from "react";
import { Button } from "@minedesign/cds/button/button";
import { joinClassNames } from "../chrome/overlay-state";
import { EditorPopover } from "../chrome/popover";
import { ColorPickerLabel } from "../color/picker";
import { NumericInput } from "./numeric-input";
import { propertyGutterClassName, PropertyColorWell, PropertyPickerButton } from "./primitives";
import { PropertyRow } from "./row";
import { PropertiesSelectMin, PropertySelect } from "./select";
import { PropertyOptionIcon } from "./tool-options";
import { angleIcon } from "./tooltip";
import * as reactForGradientEditor from "react";

import {
  gradientTypeOptions,
  normalizedGradientStops,
  PropertiesGradientEditorAttrCalcPattern,
  PropertiesGradientEditorColorMixPattern,
  PropertiesGradientEditorHandler,
  PropertiesGradientEditorImageCrossFadePattern,
  PropertiesGradientEditorLabel,
  PropertiesGradientEditorPattern,
  PropertiesGradientEditorTest,
  WrittenByHandInAFormMessage,
  type GradientEditorStop,
} from "./gradient-value";

export interface GradientEditorProps {
  radial?: boolean;
  onRadial?(radial: boolean): void;
  angle?: number;
  onAngle(angle?: number): void;
  onAngleScrub?(angle: number): void;
  onAngleScrubEnd?(): void;
  stops: readonly GradientEditorStop[];
  selected?: number;
  onSelect(index: number): void;
  onStops(stops: GradientEditorStop[]): void;
  onStopsLive?(stops: GradientEditorStop[]): void;
  onLiveEnd?(): void;
  minStops?: number;
  maxStops?: number;
  disabled?: boolean;
  renderStopPicker(index: number): React.ReactNode;
  testid?: string;
}

interface GradientDrag {
  index: number;
  id: number;
  pointer: number;
  x0: number;
  moved: boolean;
  last: number;
  posBefore: number;
}

function GradientEditor({
  radial: radial,
  onRadial: onRadial,
  angle: angle,
  onAngle: onAngle,
  onAngleScrub: onAngleScrub,
  onAngleScrubEnd: onAngleScrubEnd,
  stops: stops,
  selected: selected,
  onSelect: onSelect,
  onStops: onStops,
  onStopsLive: onStopsLive,
  onLiveEnd: onLiveEnd,
  minStops = 2,
  maxStops = 8,
  disabled: isDisabled = false,
  renderStopPicker: renderStopPicker,
  testid: testid,
}: GradientEditorProps): React.ReactNode {
  useUiLocale();
  let [liveStops, setLiveStops] = (0,
    reactForGradientEditor.useState)(null) as [
    GradientEditorStop[] | null,
    React.Dispatch<React.SetStateAction<GradientEditorStop[] | null>>,
  ],
    currentStops: readonly GradientEditorStop[] = liveStops ?? stops,
    hasLiveEditRef = (0, reactForGradientEditor.useRef)(false),
    sortedPositions: number[] = normalizedGradientStops(currentStops) as number[],
    positions: number[] =
      hasLiveEditRef.current || liveStops !== null
        ? currentStops.map(
            (stop, index): number =>
              stop.pos === undefined
                ? sortedPositions[index]
                : PropertiesSelectMin(stop.pos, 0, 100),
          )
        : sortedPositions,
    stopColor = (stop: GradientEditorStop): string | undefined =>
      stop.swatch ?? stop.color,
    colorSignature: string = currentStops.map(stopColor).join("\0"),
    resolveColor = (0,
    reactForGradientEditor.useMemo)(() => {
      let entries = new Map<string, string>();
      for (let color of colorSignature.split("\0"))
        entries.has(color) ||
          entries.set(
            color,
            PropertiesGradientEditorAttrCalcPattern.test(color) ||
              PropertiesGradientEditorPattern.test(color)
              ? "transparent"
              : PropertiesGradientEditorHandler(color),
          );
      return (color?: string): string =>
        entries.get(color as string) ?? "transparent";
    }, [colorSignature]),
    selectedIndex: number = PropertiesSelectMin(
      selected!,
      0,
      Math.max(0, currentStops.length - 1),
    ),
    barRef = (0, reactForGradientEditor.useRef)(null) as React.MutableRefObject<HTMLDivElement | null>,
    containerRef = (0, reactForGradientEditor.useRef)(null) as React.MutableRefObject<HTMLDivElement | null>,
    stopIdsRef = (0, reactForGradientEditor.useRef)([] as number[]),
    nextStopIdRef = (0, reactForGradientEditor.useRef)(0);
  stopIdsRef.current.length !== currentStops.length &&
    (stopIdsRef.current = currentStops.map((): number => nextStopIdRef.current++));
  let stopIds: number[] = stopIdsRef.current,
    getPopoverAnchor = (): Element | null =>
      containerRef.current?.closest('[data-mc-popover], [role="dialog"]') ??
      containerRef.current,
    [openPickerId, setOpenPickerId] = (0,
    reactForGradientEditor.useState)(null) as [
      number | null,
      React.Dispatch<React.SetStateAction<number | null>>,
    ],
    [shouldFocusPicker, setShouldFocusPicker] = (0,
    reactForGradientEditor.useState)(false),
    openPickerIndex: number | null =
      openPickerId !== null && stopIds.includes(openPickerId)
        ? stopIds.indexOf(openPickerId)
        : null,
    dragRef = (0, reactForGradientEditor.useRef)(null) as React.MutableRefObject<GradientDrag | null>,
    latestPropsRef = (0, reactForGradientEditor.useRef)({
      stops: stops,
      onStopsLive: onStopsLive,
      onLiveEnd: onLiveEnd,
    });
  latestPropsRef.current = {
    stops: stops,
    onStopsLive: onStopsLive,
    onLiveEnd: onLiveEnd,
  };
  let revertDrag = (drag: GradientDrag): void => {
    let {
        stops: latestStops,
        onStopsLive: latestOnStopsLive,
        onLiveEnd: latestOnLiveEnd,
      } = latestPropsRef.current,
      stopIndex: number = stopIdsRef.current.indexOf(drag.id);
    latestOnStopsLive &&
      stopIndex >= 0 &&
      stopIndex < latestStops.length &&
      latestOnStopsLive(
        latestStops.map(
          (stop, index): GradientEditorStop =>
            index === stopIndex
              ? {
                  ...stop,
                  pos: drag.posBefore,
                }
              : stop,
        ),
      );
    latestOnLiveEnd?.();
  };
  (0, reactForGradientEditor.useEffect)(
    () => (): void => {
      let drag = dragRef.current;
      drag?.moved && revertDrag(drag);
    },
    [],
  );
  let suppressClickRef = (0, reactForGradientEditor.useRef)(false),
    withNormalizedPositions = (stopList: readonly GradientEditorStop[]): GradientEditorStop[] =>
      stopList.map(
        (stop, index): GradientEditorStop =>
          stop.locked === true
            ? stop
            : {
                ...stop,
                pos:
                  Math.round(
                    (stopList === currentStops
                      ? positions[index]
                      : normalizedGradientStops(stopList)[index]!) * 100,
                  ) / 100,
              },
      ),
    hasLockedStop: boolean = currentStops.some(
      (stop) => stop.locked === true,
    ),
    moveStop = (
      stopList: readonly GradientEditorStop[],
      stopIndex: number,
      newPosition: number,
    ): GradientEditorStop[] => {
      let minPosition: number = hasLockedStop && stopIndex > 0 ? positions[stopIndex - 1] : 0,
        maxPosition: number =
          hasLockedStop && stopIndex < stopList.length - 1 ? positions[stopIndex + 1] : 100;
      return withNormalizedPositions(stopList).map(
        (stop, index): GradientEditorStop =>
          index === stopIndex
            ? {
                ...stop,
                pos: Math.round(
                  PropertiesSelectMin(newPosition, minPosition, maxPosition),
                ),
              }
            : stop,
      );
    },
    previewStops = (nextStops: GradientEditorStop[]): void => {
      hasLiveEditRef.current = true;
      onStopsLive ? onStopsLive(nextStops) : setLiveStops(nextStops);
    },
    restoreFocus = (index: number): void => {
      let activeElement = document.activeElement,
        container = containerRef.current;
      if (
        !container ||
        !(activeElement instanceof HTMLElement) ||
        !container.contains(activeElement)
      )
        return;
      let focusSelector: string | null = activeElement.matches('button[role="slider"]')
        ? 'button[role="slider"]'
        : activeElement.matches("input") &&
            activeElement.closest('[role="listitem"]') !== null
          ? '[role="listitem"] input'
          : null;
      focusSelector !== null &&
        requestAnimationFrame(
          (): void => (container.querySelectorAll(focusSelector!)[index] as HTMLElement | undefined)?.focus(),
        );
    },
    reorderCountRef = (0, reactForGradientEditor.useRef)(0),
    commitStops = (nextStops: GradientEditorStop[], movedIndex: number): number => {
      let hasLocked: boolean = nextStops.some(
          (stop) => stop.locked === true,
        ),
        order: number[] = nextStops.map(
          (stop, index): number => index,
        );
      hasLocked ||
        order.sort(
          (indexA, indexB): number =>
            nextStops[indexA].pos! - nextStops[indexB].pos! || indexA - indexB,
        );
      let newIndex: number = Math.max(0, order.indexOf(movedIndex)),
        sortedStops: GradientEditorStop[] = order.map(
          (orderIndex): GradientEditorStop => nextStops[orderIndex],
        );
      stopIdsRef.current = order.map(
        (orderIndex): number => stopIdsRef.current[orderIndex],
      );
      hasLiveEditRef.current = false;
      newIndex !== movedIndex &&
        ((reorderCountRef.current += 1), onStopsLive?.(sortedStops), restoreFocus(newIndex));
      setLiveStops(null);
      onLiveEnd?.();
      onStops(sortedStops);
      onSelect(newIndex);
      return newIndex;
    },
    visibleStopCount: number = currentStops.filter(
      (stop) => stop.hint !== true,
    ).length,
    canRemove: boolean = visibleStopCount > minStops || visibleStopCount < currentStops.length,
    canRemoveStop = (index: number): boolean =>
      !isDisabled &&
      currentStops.length > 0 &&
      (currentStops[index]?.hint === true ? true : visibleStopCount > minStops),
    removeStop = (removeIndex: number): number => {
      if (!canRemoveStop(removeIndex)) return currentStops.length;
      let keepMask: boolean[] = currentStops.map(
        (stop, index): boolean => index !== removeIndex,
      );
      for (let changed = true; changed; ) {
        changed = false;
        let keptIndices: number[] = currentStops
          .map((stop, index): number => index)
          .filter((index): boolean => keepMask[index]);
        keptIndices.forEach((stopIndex, position): void => {
          if (currentStops[stopIndex].hint !== true || !keepMask[stopIndex]) return;
          let isFirst: boolean = position === 0,
            isLast: boolean = position === keptIndices.length - 1,
            followsHint: boolean =
              position > 0 && currentStops[keptIndices[position - 1]].hint === true;
          (isFirst || isLast || followsHint) &&
            ((keepMask[stopIndex] = false), (changed = true));
        });
      }
      let remainingStops: GradientEditorStop[] = withNormalizedPositions(currentStops).filter(
        (stop, index): boolean => keepMask[index],
      );
      stopIdsRef.current = stopIdsRef.current.filter(
        (stop, index): boolean => keepMask[index],
      );
      setOpenPickerId(null);
      onStops(remainingStops);
      let removedBeforeCount: number = keepMask
        .slice(0, selectedIndex + 1)
        .filter((isKept): boolean => !isKept).length;
      onSelect(
        PropertiesSelectMin(
          keepMask[selectedIndex]
            ? selectedIndex - removedBeforeCount
            : selectedIndex -
                removedBeforeCount +
                (selectedIndex - removedBeforeCount + 1 < remainingStops.length ? 1 : 0),
          0,
          Math.max(0, remainingStops.length - 1),
        ),
      );
      return remainingStops.length;
    },
    addStop = (): void => {
      if (isDisabled || currentStops.length >= maxStops || currentStops.length === 0)
        return;
      let baseIndex: number = selectedIndex,
        hasNext: boolean = baseIndex < currentStops.length - 1,
        basePosition: number = positions[baseIndex],
        neighborPosition: number = hasNext
          ? positions[baseIndex + 1]
          : (positions[baseIndex - 1] ?? 0),
        newStop: GradientEditorStop = {
          color:
            (currentStops[baseIndex].locked === true
              ? currentStops.find(
                  (stop) => stop.locked !== true,
                )
              : currentStops[baseIndex]
            )?.color ?? "#808080",
          pos: Math.round((basePosition + neighborPosition) / 2),
        },
        insertIndex: number = hasNext ? baseIndex + 1 : baseIndex,
        normalizedStops: GradientEditorStop[] = withNormalizedPositions(currentStops);
      stopIdsRef.current = [
        ...stopIdsRef.current.slice(0, insertIndex),
        nextStopIdRef.current++,
        ...stopIdsRef.current.slice(insertIndex),
      ];
      onStops([
        ...normalizedStops.slice(0, insertIndex),
        newStop,
        ...normalizedStops.slice(insertIndex),
      ]);
      onSelect(insertIndex);
    },
    trackRef = (0, reactForGradientEditor.useRef)(null) as React.MutableRefObject<HTMLDivElement | null>,
    pointerToPercent = (event: React.PointerEvent<HTMLButtonElement>): number => {
      let bounds = (
        trackRef.current ?? barRef.current
      )!.getBoundingClientRect();
      return (
        ((event.clientX - bounds.left) / Math.max(1, bounds.width)) * 100
      );
    },
    createPointerDownHandler =
      (index: number) =>
      (event: React.PointerEvent<HTMLButtonElement>): void => {
        if (
          isDisabled ||
          event.button !== 0 ||
          dragRef.current !== null ||
          currentStops[index]?.locked === true
        )
          return;
        event.preventDefault();
        let reorderCountAtDown: number = reorderCountRef.current,
          activeElement = document.activeElement;
        activeElement instanceof HTMLElement &&
          activeElement !== event.currentTarget &&
          containerRef.current?.contains(activeElement) &&
          activeElement.blur();
        reorderCountRef.current === reorderCountAtDown &&
          (event.currentTarget.setPointerCapture(event.pointerId),
          event.currentTarget.focus(),
          (dragRef.current = {
            index: index,
            id: stopIds[index],
            pointer: event.pointerId,
            x0: event.clientX,
            moved: false,
            last: positions[index],
            posBefore: positions[index],
          }),
          (suppressClickRef.current = false),
          onSelect(index));
      },
    handlePointerMove = (event: React.PointerEvent<HTMLButtonElement>): void => {
      let drag = dragRef.current;
      !drag ||
        drag.pointer !== event.pointerId ||
        !event.currentTarget.hasPointerCapture(event.pointerId) ||
        (!drag.moved && Math.abs(event.clientX - drag.x0) < 3) ||
        ((drag.moved = true),
        (drag.last = pointerToPercent(event)),
        previewStops(moveStop(currentStops, drag.index, drag.last)));
    },
    endDrag = (event: React.PointerEvent<HTMLButtonElement>, shouldCommit: boolean): void => {
      let drag = dragRef.current;
      !drag ||
        drag.pointer !== event.pointerId ||
        ((dragRef.current = null),
        event.currentTarget.hasPointerCapture(event.pointerId) &&
          event.currentTarget.releasePointerCapture(event.pointerId),
        drag.moved &&
          (shouldCommit
            ? ((suppressClickRef.current = true),
              commitStops(
                moveStop(currentStops, drag.index, drag.last),
                drag.index,
              ))
            : ((hasLiveEditRef.current = false),
              setLiveStops(null),
              onStopsLive ? revertDrag(drag) : onLiveEnd?.())));
    },
    createKeyDownHandler =
      (index: number) =>
      (event: React.KeyboardEvent<HTMLButtonElement>): void => {
        if (
          isDisabled ||
          (currentStops[index]?.locked === true &&
            event.key !== "Delete" &&
            event.key !== "Backspace")
        )
          return;
        let stepSize: number = event.shiftKey ? 10 : 1,
          currentPosition: number = positions[index],
          nextPosition: number | null = null;
        if (event.key === "ArrowLeft" || event.key === "ArrowDown")
          nextPosition = currentPosition - stepSize;
        else if (event.key === "ArrowRight" || event.key === "ArrowUp")
          nextPosition = currentPosition + stepSize;
        else if (event.key === "Home") nextPosition = 0;
        else if (event.key === "End") nextPosition = 100;
        else if (event.key === "Delete" || event.key === "Backspace") {
          event.preventDefault();
          if (canRemoveStop(index)) {
            let remainingCount: number = removeStop(index),
              focusIndex: number = Math.min(index, remainingCount - 1);
            requestAnimationFrame(
              (): void =>
                (trackRef.current
                  ?.querySelectorAll('button[role="slider"]')
                  [focusIndex] as HTMLElement | undefined)?.focus(),
            );
          }
          return;
        }
        nextPosition !== null &&
          (event.preventDefault(),
          event.stopPropagation(),
          commitStops(moveStop(currentStops, index, nextPosition), index));
      },
    toTrackOffset = (percent: number): string =>
      "calc(0.75rem + (100% - 1.5rem) * " + String(percent / 100) + ")",
    colorStops: string[] = currentStops.flatMap(
      (stop, index): string[] =>
        stop.hint === true
          ? []
          : [resolveColor(stopColor(stop)) + " " + toTrackOffset(positions[index])],
    ),
    barGradient: string =
      "linear-gradient(90deg, " +
      (colorStops.length >= 2
        ? colorStops
        : ["transparent 0%", "transparent 100%"]
      ).join(", ") +
      ")";
  return (
    <div
      ref={containerRef}
      data-testid={testid}
      data-kit={"gradient-editor"}
      className={"flex flex-col"}
    >
      <PropertyRow label={uiMessage("inspector.gradientEditor.style")}>
        <div className={"flex min-w-0 flex-1 items-center gap-2"}>
          <div className={"min-w-0 flex-1"}>
            <PropertySelect
              aria-label={uiMessage("inspector.gradientEditor.gradientStyle")}
              items={gradientTypeOptions(
                onRadial !== undefined,
              )}
              value={radial ? "radial" : "linear"}
              disabled={isDisabled}
              onChange={(nextStyle: string): void => {
                (nextStyle === "radial") !== radial &&
                  onRadial?.(nextStyle === "radial");
              }}
            />
          </div>
          <div
            className={"w-[4.75rem] shrink-0"}
            title={radial ? (uiMessage("inspector.gradientEditor.aRadialGradientHasNo")) : (undefined)}
          >
            <NumericInput
              aria-label={uiMessage("inspector.gradientEditor.angle")}
              prefix={
                <PropertyOptionIcon
                  icon={angleIcon}
                />
              }
              value={radial ? undefined : angle}
              placeholder={radial ? ("\u2013") : ("180")}
              ownUnit={"deg"}
              min={0}
              max={360}
              step={1}
              steppers={false}
              disabled={isDisabled || radial}
              onValue={(nextAngle?: number): void =>
                onAngle(
                  nextAngle === undefined
                    ? undefined
                    : PropertiesSelectMin(nextAngle, 0, 360),
                )
              }
              {...(onAngleScrub
                ? {
                    onScrub: (angleValue: number): void =>
                      onAngleScrub(
                        PropertiesSelectMin(angleValue, 0, 360),
                      ),
                    onScrubEnd: onAngleScrubEnd,
                  }
                : {})}
            />
          </div>
        </div>
      </PropertyRow>
      <div
        className={joinClassNames(
          propertyGutterClassName,
          "pt-3 pb-4",
        )}
      >
        <div
          ref={barRef}
          data-kit={"gradient-bar"}
          className={
            "relative h-8 rounded shadow-card-ring bg-[repeating-conic-gradient(var(--cds-alpha-2)_0_25%,transparent_0_50%)] bg-[length:8px_8px]"
          }
        >
          <div
            className={"absolute inset-0 rounded"}
            style={{
              background: barGradient,
            }}
          />
          <div ref={trackRef} className={"absolute inset-y-0 left-3 right-3"}>
            {currentStops.map(
              (stop, index) =>
                (() => {
                  const _Component = "button";
                  const _props = {
                    type: "button",
                    role: "slider",
                    get "aria-label"() { return uiMessage("inspector.gradientEditor.stopPosition", { index: String(String(index + 1)) }); },
                    "aria-valuemin": 0,
                    "aria-valuemax": 100,
                    "aria-valuenow": Math.round(positions[index]),
                    "aria-valuetext":
                      String(Math.round(positions[index])) + "%",
                    "data-selected": index === selectedIndex ? "" : undefined,
                    disabled: isDisabled,
                    "aria-disabled": stop.locked === true ? true : undefined,
                    title:
                      stop.locked === true
                        ? WrittenByHandInAFormMessage()
                        : undefined,
                    className: joinClassNames(
                      "absolute top-1/2 h-4 w-4 -translate-x-1/2 -translate-y-1/2 cursor-default touch-none rounded-full border-2 border-white p-0 shadow-card-ring",
                      "focus-visible:shadow-focus pointer-coarse:h-6 pointer-coarse:w-6",
                      index === selectedIndex
                        ? "z-[1] outline outline-2 outline-offset-1 outline-border-strong"
                        : "outline-none focus-visible:outline-hidden",
                    ),
                    style: {
                      left: String(positions[index]) + "%",
                      background: resolveColor(stopColor(stop)),
                    },
                    onPointerDown: createPointerDownHandler(index),
                    onPointerMove: handlePointerMove,
                    onPointerUp: (event: React.PointerEvent<HTMLButtonElement>): void =>
                      endDrag(event, true),
                    onPointerCancel: (event: React.PointerEvent<HTMLButtonElement>): void =>
                      endDrag(event, false),
                    onLostPointerCapture: (event: React.PointerEvent<HTMLButtonElement>): void =>
                      endDrag(event, false),
                    onKeyDown: createKeyDownHandler(index),
                    onClick: (): void => {
                      suppressClickRef.current
                        ? (suppressClickRef.current = false)
                        : onSelect(index);
                    },
                  } as const;
                  const _key = stopIds[index];
                  return <_Component key={_key} {..._props} />;
                })(),
            )}
          </div>
        </div>
      </div>
      <PropertyRow label={uiMessage("inspector.gradientEditor.stops")}>
        <div className={"flex min-w-0 flex-1 justify-end"}>
          <Button
            variant={"ghost"}
            size={"sm"}
            iconOnly={true}
            icon={"Add"}
            aria-label={uiMessage("inspector.gradientEditor.addStop")}
            disabled={isDisabled || currentStops.length >= maxStops}
            disabledReason={uiMessage("inspector.gradientEditor.stopsAtMost", { limit: String(String(maxStops)) })}
            onClick={addStop}
          />
        </div>
      </PropertyRow>
      <div
        role={"list"}
        aria-label={uiMessage("inspector.gradientEditor.stops")}
        className={joinClassNames(
          propertyGutterClassName,
          "mt-1 flex flex-col gap-2",
        )}
      >
        {currentStops.map((stop, index) => {
          let isEditableColor: boolean =
            !PropertiesGradientEditorAttrCalcPattern.test(stopColor(stop) as string) &&
            !PropertiesGradientEditorPattern.test(stopColor(stop) as string);
          return (() => {
            const StopRowTag = "div";
            const stopRowProps = {
              role: "listitem",
              className: "flex min-w-0 items-center gap-2",
              children: [
                <div className={"w-[3.75rem] shrink-0"}>
                  <NumericInput
                    aria-label={uiMessage("inspector.gradientEditor.stopPosition", { index: String(String(index + 1)) })}
                    value={Math.round(positions[index])}
                    unit={"%"}
                    min={0}
                    max={100}
                    step={1}
                    smallStep={1}
                    steppers={false}
                    disabled={isDisabled || stop.locked === true}
                    title={
                      stop.locked === true ? (WrittenByHandInAFormMessage()) : (undefined)
                    }
                    onValue={(nextPosition?: number): void => {
                      commitStops(
                        moveStop(currentStops, index, nextPosition ?? positions[index]),
                        index,
                      );
                    }}
                    onScrub={(scrubPosition: number): void =>
                      previewStops(moveStop(currentStops, index, scrubPosition))
                    }
                    onScrubEnd={(): void => {
                      commitStops(
                        moveStop(currentStops, index, positions[index]),
                        index,
                      );
                    }}
                  />
                </div>,
                <span className={"relative flex min-w-0 flex-1"}>
                  <EditorPopover
                    open={openPickerIndex === index}
                    onOpen={(): void => setOpenPickerId(stopIds[index])}
                    onClose={(): void => setOpenPickerId(null)}
                    trigger={
                      <PropertyPickerButton
                        aria-label={
                          uiMessage("inspector.gradientEditor.stopColor", { index: String(String(index + 1)), color: String(PropertiesGradientEditorTest(stop.color as string)) })
                        }
                        data-selected={index === selectedIndex ? "" : undefined}
                        disabled={isDisabled}
                        onClick={(clickEvent: React.MouseEvent<HTMLElement>): void => {
                          onSelect(index);
                          setShouldFocusPicker(clickEvent.detail === 0);
                        }}
                        className={joinClassNames(
                          "min-w-0 cursor-default",
                          index === selectedIndex && "bg-fill-ghost-hover",
                        )}
                        chip={
                          <PropertyColorWell
                            background={
                              isEditableColor ? resolveColor(stopColor(stop)) : undefined
                            }
                          />
                        }
                      >
                        {PropertiesGradientEditorTest(stop.color as string)}
                      </PropertyPickerButton>
                    }
                    side={"left"}
                    positionAnchor={getPopoverAnchor}
                    padding={"none"}
                    className={ColorPickerLabel}
                    focusOnOpen={shouldFocusPicker}
                    popupAttrs={{
                      "data-kit-stop-picker": String(index),
                    }}
                  >
                    {openPickerIndex === index ? (renderStopPicker(index)) : (null)}
                  </EditorPopover>
                </span>,
                canRemove ? (
                  <Button
                    variant={"ghost"}
                    size={"sm"}
                    iconOnly={true}
                    icon={"Minus"}
                    aria-label={uiMessage("inspector.gradientEditor.removeStop", { index: String(String(index + 1)) })}
                    disabled={!canRemoveStop(index)}
                    disabledReason={
                      (("A gradient needs ") + (String(minStops))) + (" color stops.")
                    }
                    onClick={() => removeStop(index)}
                  />
                ) : null,
              ],
            } as const;
            const stopRowKey = stopIds[index];
            return <StopRowTag key={stopRowKey} {...stopRowProps} />;
          })();
        })}
      </div>
    </div>
  );
}
export {
  GradientEditor,
  normalizedGradientStops,
  PropertiesGradientEditorAttrCalcPattern,
  PropertiesGradientEditorColorMixPattern,
  PropertiesGradientEditorHandler,
  gradientTypeOptions,
  PropertiesGradientEditorImageCrossFadePattern,
  PropertiesGradientEditorLabel,
  PropertiesGradientEditorPattern,
  PropertiesGradientEditorTest,
  WrittenByHandInAFormMessage,
};
