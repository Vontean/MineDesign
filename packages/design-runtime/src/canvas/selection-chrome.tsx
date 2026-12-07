import { uiMessage } from '@minedesign/contracts/ui-messages';
import { useUiLocale } from '../ui-locale.ts';
/** Restored application module; prepare first, initialize in original order. */
import type { MouseEvent as ReactMouseEvent, PointerEvent as ReactPointerEvent, ReactElement, ReactNode } from "react";
import type { AnnotationCrop } from "../contracts/canvas";
import type { ResizeHandle, Size } from "../contracts/geometry";
import type { ArtboardBox, ChromeLine, ChromeRing, SelectionChrome } from "./frame-payloads";
import { MeasurementOverlay } from "./measurements";
import { UploadingOverlay } from "./picture-drop-ghost";
import { SelectionPoints, SelectionRing, SelectionRing as SelectionRing_r } from "@minedesign/cds/components/selection-ring";
import { AlignmentGuides } from "@minedesign/cds/editor/alignment-guides";
import { initializeCdsIndex } from "@minedesign/cds/index";
import { load_react_jsx_runtime } from "../dependencies";
import { MediaCropEditor } from "../editor/media/crop-editor";
import { ThePageLayoutPlacesTheTopMessage } from "../editor/media/object-crop";
import { toModuleNamespace } from "../module-helpers";

/** 选择框上的手柄按下类型。 */
export type SelectionGripGesture =
  | { kind: "resize"; dir: string }
  | { kind: "rotate"; corner: string }
  | { kind: "endpoint"; which: 0 | 1 };

/** 进行中的图片裁剪会话：选择框与裁剪编辑器共用。 */
export interface SelectionCropSession {
  tid: number;
  live: AnnotationCrop;
  src: string | null;
  zoomDisabledReason?: string;
  onLive(liveCrop: AnnotationCrop | undefined, frame: Size, natural: Size): void;
  onDone(commit: boolean): void;
  onGesture?(active: boolean): void;
  onSideStart(
    side: string,
    event: ReactPointerEvent<Element>,
    context: { frame: Size; natural: Size; rot: number; abs: boolean },
  ): boolean;
}

interface SelectionChromeOverlayProps {
  chrome: SelectionChrome;
  scale: number;
  interactive?: boolean;
  onGripDown?: (gesture: SelectionGripGesture, event: ReactPointerEvent<Element>) => void;
  onContextMenu?: (event: ReactMouseEvent<HTMLDivElement>) => void;
  crop?: SelectionCropSession | null;
  board?: (ArtboardBox & { component?: unknown }) | null;
}

var jsx__b: typeof import("react/jsx-runtime");
var resizeGripCursorOverrides: Record<"n" | "w" | "nw" | "ne" | "sw", string>;
var noopResizeGrip: () => void;
const selectionResizeDisabledMessage = (): string => uiMessage("canvas.selectionChrome.nothingInThisSelectionCan");
var selectionRotateDisabledMessages: Record<"none" | "layout", string>;
function resizeGripCompassDirection(grip: ResizeHandle): string {
  return (
    (grip.y === "top" ? "n" : grip.y === "bottom" ? "s" : "") +
    (grip.x === "left" ? "w" : grip.x === "right" ? "e" : "")
  );
}
function SelectionChromeOverlay({
  chrome: chrome,
  scale: scale,
  interactive: interactive,
  onGripDown: onGripDown,
  onContextMenu: onContextMenu,
  crop: crop,
  board: board,
}: SelectionChromeOverlayProps): ReactElement {
  useUiLocale();
  let stroke: ChromeLine | null = chrome.stroke,
    sortedRings: ChromeRing[] = [...chrome.rings].sort(
      (firstRing: ChromeRing, secondRing: ChromeRing): number =>
        +(firstRing.k === "grip") - +(secondRing.k === "grip"),
    ),
    hasGroupGrip: boolean = sortedRings.some(
      (ring: ChromeRing): unknown => ring.k === "grip" && ring.group,
    ),
    index: number = 0;
  return (
    <div
      className={"absolute inset-0"}
      style={{
        pointerEvents: "none",
      }}
      data-testid={"mega-element-chrome"}
      onContextMenu={onContextMenu}
    >
      {chrome.artboard && board && (<SelectionRing
          data-testid={"mega-artboard-hover"}
          className={"[[data-mega-selected]_&]:hidden"}
          frame={{
            x: 0,
            y: 0,
            w: board.w,
            h: board.h,
          }}
          scale={scale}
          state={"hover"}
          variant={board.component ? "component" : "object"}
        />)}
      {sortedRings.map(
        (ring: ChromeRing, ringIndex: number): ReactNode =>
          ring.k === "busy"
            ? (() => {
                const _Component = "div";
                const _props = {
                  "data-testid": "mega-element-busy",
                  style: {
                    position: "absolute",
                    left: ring.x,
                    top: ring.y,
                    width: ring.w,
                    height: ring.h,
                    transform: ring.rot
                      ? "rotate(" + String(ring.rot) + "rad)"
                      : undefined,
                    pointerEvents: "none",
                  },
                  children: <UploadingOverlay />,
                } as const;
                const _key = "busy" + String(index++);
                return <_Component key={_key} {..._props} />;
              })()
            : ring.k === "hov"
              ? (() => {
                  const HoverRingElement = SelectionRing_r;
                  const hoverRingProps = {
                    "data-testid": "mega-element-hover",
                    "data-component": ring.component ? "" : undefined,
                    frame: {
                      x: ring.x,
                      y: ring.y,
                      w: ring.w,
                      h: ring.h,
                    },
                    scale: scale,
                    rotation: ring.rot,
                    state: "hover",
                    variant: ring.component ? "component" : "object",
                  } as const;
                  const hoverRingKey = "hov" + String(ringIndex);
                  return <HoverRingElement key={hoverRingKey} {...hoverRingProps} />;
                })()
              : ring.k === "grip" && crop && ring.media?.tid === crop.tid
                ? ((): ReactElement => {
                    // 外层条件已确认裁剪会话与它对应的媒体都存在。
                    let [insetLeft, insetTop, insetRight, insetBottom]: [number, number, number, number] =
                        ring.media!.inset,
                      cropFrame: Size = {
                        w: ring.w * (1 - insetLeft - insetRight),
                        h: ring.h * (1 - insetTop - insetBottom),
                      },
                      cropNatural: Size = {
                        w: ring.media!.w,
                        h: ring.media!.h,
                      };
                    return (
                      <div
                        key={"crop"}
                        data-testid={"mega-element-crop"}
                        style={{
                          position: "absolute",
                          left: ring.x + ring.w * insetLeft,
                          top: ring.y + ring.h * insetTop,
                          width: cropFrame.w,
                          height: cropFrame.h,
                          transform: ring.rot
                            ? "rotate(" + String(ring.rot) + "rad)"
                            : undefined,
                          transformOrigin:
                            String(ring.w * (0.5 - insetLeft)) +
                            "px " +
                            String(ring.h * (0.5 - insetTop)) +
                            "px",
                        }}
                      >
                        <MediaCropEditor
                          frame={cropFrame}
                          natural={cropNatural}
                          // 外层条件已确认裁剪会话存在。
                          crop={crop!.live}
                          scale={scale}
                          rotation={ring.rot}
                          src={crop!.src}
                          video={ring.media!.video}
                          zoomDisabledReason={crop!.zoomDisabledReason}
                          onLive={(liveCrop: AnnotationCrop | undefined): void =>
                            crop!.onLive(liveCrop, cropFrame, cropNatural)
                          }
                          onDone={crop!.onDone}
                          onGesture={crop!.onGesture}
                          onFrame={noopResizeGrip}
                          frameHandleOff={
                            ring.media!.abs
                              ? undefined
                              : resizeGripCursorOverrides
                          }
                          onSideStart={(
                            side: string,
                            pointerEvent: ReactPointerEvent<Element>,
                          ): boolean =>
                            crop!.onSideStart(side, pointerEvent, {
                              frame: cropFrame,
                              natural: cropNatural,
                              rot: ring.rot ?? 0,
                              abs: ring.media?.abs === true,
                            })
                          }
                        />
                      </div>
                    );
                  })()
                : (() => {
                    const RingElement = "div";
                    const ringProps = {
                      "data-testid":
                        ring.k !== "grip"
                          ? "mega-element-ring"
                          : ring.group
                            ? "mega-element-group-grips"
                            : "mega-element-grips",
                      "data-component": ring.component ? "" : undefined,
                      children: (
                        <SelectionRing
                          frame={{
                            x: ring.x,
                            y: ring.y,
                            w: ring.w,
                            h: ring.h,
                          }}
                          scale={scale}
                          rotation={ring.rot}
                          state={
                            ring.k === "sel" && hasGroupGrip
                              ? "member"
                              : "selected"
                          }
                          variant={ring.component ? "component" : "object"}
                          grips={
                            ring.k === "grip" && interactive
                              ? "corners"
                              : "none"
                          }
                          edgeStrips={!ring.aspectLock}
                          resizeDisabledReason={
                            ring.k === "grip" &&
                            interactive &&
                            ring.noResize
                              ? selectionResizeDisabledMessage()
                              : undefined
                          }
                          // 外层条件已确认存在手柄按下处理。
                          onResizeStart={
                            ring.k === "grip"
                              ? (
                                  grip: ResizeHandle,
                                  pointerEvent: ReactPointerEvent<HTMLElement>,
                                ): void =>
                                  onGripDown!(
                                    {
                                      kind: "resize",
                                      dir: resizeGripCompassDirection(grip),
                                    },
                                    pointerEvent,
                                  )
                              : undefined
                          }
                          // 外层条件已确认存在手柄按下处理。
                          onRotateStart={
                            ring.k === "grip" &&
                            interactive &&
                            ring.rotatable
                              ? (
                                  corner: string,
                                  pointerEvent: ReactPointerEvent<HTMLElement>,
                                ): void =>
                                  onGripDown!(
                                    {
                                      kind: "rotate",
                                      corner: corner,
                                    },
                                    pointerEvent,
                                  )
                              : undefined
                          }
                          rotateDisabledReason={
                            ring.k === "grip" &&
                            interactive &&
                            ring.group &&
                            !ring.rotatable
                              ? selectionRotateDisabledMessages[
                                  ring.noRotate ?? "none"
                                ]
                              : undefined
                          }
                          angleLabel={
                            ring.deg != null
                              ? String(ring.deg) + "\xB0"
                              : undefined
                          }
                        />
                      ),
                    } as const;
                    const ringKey =
                      ring.k === "grip" ? "grip" : "sel" + String(ringIndex);
                    return <RingElement key={ringKey} {...ringProps} />;
                  })(),
      )}
      {chrome.measure ? (<MeasurementOverlay m={chrome.measure} scale={scale} />) : (null)}
      {chrome.guides ? (<AlignmentGuides guides={chrome.guides} scale={scale} />) : (null)}
      {stroke ? (<SelectionPoints
          data-testid={"mega-element-line"}
          points={[
            {
              x: stroke.x1,
              y: stroke.y1,
            },
            {
              x: stroke.x2,
              y: stroke.y2,
            },
          ]}
          shaft={[
            {
              x: stroke.x1,
              y: stroke.y1,
            },
            {
              x: stroke.x2,
              y: stroke.y2,
            },
          ]}
          scale={scale}
          shape={"square"}
          // 外层条件已确认存在手柄按下处理。
          onPointDragStart={
            interactive
              ? (pointIndex: number, pointerEvent: ReactPointerEvent<HTMLElement>): void =>
                  onGripDown!(
                    {
                      kind: "endpoint",
                      which: pointIndex === 0 ? 0 : 1,
                    },
                    pointerEvent,
                  )
              : undefined
          }
        />) : (null)}
    </div>
  );
}
export {
  jsx__b,
  noopResizeGrip,
  resizeGripCompassDirection,
  resizeGripCursorOverrides,
  SelectionChromeOverlay,
  selectionResizeDisabledMessage,
  selectionRotateDisabledMessages,
};
export function installCanvasSelectionChrome(): () => void {
  return () => {
    initializeCdsIndex();
    jsx__b = toModuleNamespace(
      load_react_jsx_runtime(),
      1,
    );
    resizeGripCursorOverrides = {
      get n() { return ThePageLayoutPlacesTheTopMessage(); },
      get w() { return ThePageLayoutPlacesTheTopMessage(); },
      get nw() { return ThePageLayoutPlacesTheTopMessage(); },
      get ne() { return ThePageLayoutPlacesTheTopMessage(); },
      get sw() { return ThePageLayoutPlacesTheTopMessage(); },
    };
    noopResizeGrip = (): void => {};
    selectionRotateDisabledMessages = {
      none: "Nothing in this selection can be rotated.",
      layout:
        "Rotate works on freely placed elements. Drag these out of their layout first.",
    };
  };
}
