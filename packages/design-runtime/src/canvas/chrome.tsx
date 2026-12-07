import { useUiLocale } from '../ui-locale.ts';
import { uiMessage } from '@minedesign/contracts/ui-messages';
/** Restored application module; prepare first, initialize in original order. */
import type {
  ComponentType,
  FocusEvent as ReactFocusEvent,
  MouseEvent as ReactMouseEvent,
  PointerEvent as ReactPointerEvent,
  ReactElement,
  ReactNode,
  RefObject,
} from "react";
import { MeasurementOverlay } from "./measurements";
import { distanceBetweenRects } from "./preview-mounting";
import { useViewport, useViewportStore } from "./viewport-store";
import { Button } from "@minedesign/cds/button/button";
import { Icon } from "@minedesign/cds/components/icon";
import { AlignmentGuides } from "@minedesign/cds/editor/alignment-guides";
import { MenuMenuAssignValue, renderMenuItems } from "@minedesign/cds/menu/menu";
import { DisabledReasonTooltip, Tooltip } from "@minedesign/cds/tooltip/tooltip";
import { joinClassNames } from "../editor/chrome/overlay-state";
import { ViewOnlyYouCanInspectThisMessage } from "../editor/outline/annotations";
import { toolbarOverlayHeight } from "../editor/toolbar/layout";
import { reactDomVectorToolState, vectorToolStateReact as React } from "../editor/vector/tool-state";
import { CdsIsland } from "../platform/cds-island";
import { SelectionQuickActions } from "../properties/selection-quick-actions";
import type { SelectionQuickActionsProps } from "../properties/selection-quick-actions";
import type { GapGuide } from "../editor/geometry/canvas-snapping";
import type { SnapGuide } from "../editor/geometry/snapping";
import type { ChromeMeasure } from "./frame-payloads";
import type { Point, Rectangle, Size } from "../contracts/geometry";
import type { Artboard } from "../contracts/canvas";

/** 画板标题栏操作按钮的属性；回调都由画布传入。 */
interface ArtboardHeaderActionsProps {
  file: string;
  title: string;
  inert: boolean;
  editable: boolean;
  tweaks: boolean;
  tweaksOpen: boolean;
  play: "play" | "edit" | "stop" | null;
  expand: boolean;
  download: boolean;
  exportDisabledReason: string | null | undefined;
  problem: ReactNode;
  onShowProblems(file: string): void;
  exportOpen: boolean;
  exportItems: ReactNode;
  onToggleTweaks(file: string): void;
  onPlay(file: string): void;
  onExpand(file: string): void;
  onExportOpenChange(file: string, open: boolean): void;
}

/** 画板标题栏浮层的测量结果。 */
interface PopoverMeasurement {
  w: number;
  h: number;
  pw: number;
  inset: number;
}

/** 画板表情层是否显示所需的输入位。 */
interface ArtboardFaceOverlayState {
  live: boolean;
  blocked: boolean;
  frameless: boolean;
  focused: boolean;
  selected: boolean;
  playing: boolean;
  fullWindow: boolean;
}

var canvasHandleLabelSize: Size;
var maxCanvasOverlayZIndex: number;
var PositionedSelectionQuickActions: ComponentType<SelectionQuickActionsProps>;
var artboardHeaderTextClass: string;
var artboardHeaderButtonClass: string;
var hideProblemAtNarrowHeaderClass: string;
var hideTweaksAtNarrowHeaderClass: string;
var hideDownloadAtNarrowHeaderClass: string;
var ArtboardHeaderActions: ComponentType<ArtboardHeaderActionsProps>;
function ConditionalPortal({
  on: on,
  to: to,
  children: children,
}: {
  on: boolean;
  to: Element | DocumentFragment | null;
  children: ReactNode;
}): ReactNode {
  return on
    ? to && (0, reactDomVectorToolState.createPortal)(children, to)
    : children;
}
function RunWhenSeen({ seen: seen, then: then }: { seen: boolean; then: () => void }): null {
  (0, React.useEffect)((): void => {
    seen && then();
  });
  return null;
}
function CanvasRectVisibility({
  rect: rect,
  surfaceRef: surfaceRef,
  children: children,
}: {
  rect: Rectangle;
  surfaceRef: RefObject<HTMLElement | null>;
  children: (isVisible: boolean) => ReactNode;
}): ReactNode {
  let viewportStore = useViewportStore(),
    isRectVisible = (): boolean => {
      let viewport = viewportStore.get(),
        current = surfaceRef.current;
      return (
        distanceBetweenRects(rect, {
          x: viewport.x,
          y: viewport.y,
          w: (current?.clientWidth || 1200) / viewport.scale,
          h: (current?.clientHeight || 800) / viewport.scale,
        }) === 0
      );
    };
  return children(
    (0, React.useSyncExternalStore)(
      viewportStore.subscribe,
      isRectVisible,
      isRectVisible,
    ),
  );
}
function CanvasSnapGuides({ guides: guides }: { guides: readonly SnapGuide[] }): ReactElement {
  useUiLocale();
  let viewport = useViewport();
  return (
    <div
      data-testid={"mega-snap-guides"}
      aria-hidden={"true"}
      className={"pointer-events-none absolute inset-0 z-30"}
    >
      <AlignmentGuides
        scale={1}
        guides={guides.map(
          (guide: SnapGuide): { axis: "x" | "y"; pos: number } => ({
            axis: guide.axis,
            pos:
              (guide.pos - (guide.axis === "x" ? viewport.x : viewport.y)) *
              viewport.scale,
          }),
        )}
      />
    </div>
  );
}
function CanvasGapGuides({ gaps: gaps }: { gaps: readonly GapGuide[] }): ReactElement {
  useUiLocale();
  let viewport = useViewport(),
    toScreenX = (worldX: number): number =>
      (worldX - viewport.x) * viewport.scale,
    toScreenY = (worldY: number): number =>
      (worldY - viewport.y) * viewport.scale,
    measurement: ChromeMeasure = {
      lines: [],
      labels: [],
    };
  for (let gap of gaps)
    gap.axis === "x"
      ? (measurement.lines.push({
          x1: toScreenX(gap.from),
          y1: toScreenY(gap.at),
          x2: toScreenX(gap.to),
          y2: toScreenY(gap.at),
        }),
        measurement.labels.push({
          x: toScreenX((gap.from + gap.to) / 2),
          y: toScreenY(gap.at),
          text: gap.label,
          axis: "x",
        }))
      : (measurement.lines.push({
          x1: toScreenX(gap.at),
          y1: toScreenY(gap.from),
          x2: toScreenX(gap.at),
          y2: toScreenY(gap.to),
        }),
        measurement.labels.push({
          x: toScreenX(gap.at),
          y: toScreenY((gap.from + gap.to) / 2),
          text: gap.label,
          axis: "y",
        }));
  return (
    <div
      data-testid={"mega-spacing-guides"}
      aria-hidden={"true"}
      className={"pointer-events-none absolute inset-0 z-30"}
    >
      <MeasurementOverlay m={measurement} scale={1} />
    </div>
  );
}
function CanvasAnchoredPopover({
  x: x,
  y: y,
  dy: dy2 = 0,
  belowSheet: belowSheet,
  children: children,
}: {
  x: number;
  y: number;
  dy?: number;
  belowSheet: boolean;
  children: (anchorPosition: string) => ReactNode;
}): ReactElement {
  useUiLocale();
  let viewport = useViewport(),
    screenX = (x - viewport.x) * viewport.scale,
    screenY = Math.max(40, (y - viewport.y) * viewport.scale + dy2),
    popoverRef: RefObject<HTMLDivElement | null> = (0, React.useRef)(null),
    [measuredSize, setMeasuredSize]: [
      PopoverMeasurement | null,
      (update: PopoverMeasurement | null | ((previous: PopoverMeasurement | null) => PopoverMeasurement | null)) => void,
    ] = (0, React.useState)<PopoverMeasurement | null>(
      null,
    );
  (0, React.useLayoutEffect)((): (() => void) | undefined => {
    let current = popoverRef.current;
    if (!current) return;
    let callback = (): void => {
      let bounds = current.getBoundingClientRect(),
        parentWidth: number =
          current.offsetParent?.clientWidth ?? window.innerWidth,
        toolbarInset = toolbarOverlayHeight(current);
      setMeasuredSize(
        (previousSize: PopoverMeasurement | null): PopoverMeasurement =>
          previousSize &&
          Math.abs(previousSize.w - bounds.width) < 0.5 &&
          Math.abs(previousSize.h - bounds.height) < 0.5 &&
          previousSize.pw === parentWidth &&
          previousSize.inset === toolbarInset
            ? previousSize
            : {
                w: bounds.width,
                h: bounds.height,
                pw: parentWidth,
                inset: toolbarInset,
              },
      );
    };
    callback();
    let observer = new ResizeObserver(callback);
    observer.observe(current);
    current.offsetParent && observer.observe(current.offsetParent);
    return (): void => observer.disconnect();
  }, []);
  return (
    <div
      ref={popoverRef}
      data-mega-chrome={"selection-menu"}
      data-testid={"mega-selection-menu"}
      className={joinClassNames(
        "absolute",
        belowSheet ? "z-[39]" : "z-[45]",
      )}
      style={
        measuredSize
          ? {
              left: Math.max(
                8,
                Math.min(screenX - measuredSize.w / 2, measuredSize.pw - measuredSize.w - 8),
              ),
              top: Math.max(measuredSize.inset + 4, screenY - measuredSize.h - 8),
            }
          : {
              left: screenX,
              top: screenY,
              visibility: "hidden",
            }
      }
    >
      {children([viewport.x, viewport.y, viewport.scale].join(","))}
    </div>
  );
}
function artboardContentBox(
  artboard: Artboard,
  fullscreenBox: Size | null | undefined,
  rowHeight: number,
): { top: number; w: number; h: number } {
  return fullscreenBox
    ? {
        top: rowHeight,
        w: fullscreenBox.w,
        h: fullscreenBox.h - rowHeight,
      }
    : {
        top: rowHeight,
        w: artboard.w,
        h: artboard.h,
      };
}
function focusedArtboardContentRect(
  artboards: readonly Artboard[],
  focusedFile: string | null,
  fullscreenBox: Size | null | undefined,
): (Rectangle & { file: string }) | null {
  let focusedArtboard: Artboard | undefined =
    focusedFile == null
      ? undefined
      : artboards.find(
          (artboard: Artboard): boolean => artboard.file === focusedFile,
        );
  if (!focusedArtboard || !fullscreenBox) return null;
  let contentBox = artboardContentBox(
    focusedArtboard,
    fullscreenBox,
    0,
  );
  return {
    file: focusedArtboard.file,
    x: focusedArtboard.x,
    y: focusedArtboard.y + contentBox.top,
    w: contentBox.w,
    h: contentBox.h,
  };
}
function commentPointWithinVisibleContent(
  point: Point,
  board: Artboard,
  visibleContent: Rectangle,
): { px: number; py: number } {
  let clamp = (
      coordinate: number,
      min: number,
      max: number,
    ): number => Math.max(min, Math.min(max, coordinate)),
    insetX = Math.min(8, visibleContent.w / 2),
    insetY = Math.min(8, visibleContent.h / 2);
  return {
    px: clamp(
      clamp(
        point.x - board.x,
        visibleContent.x + insetX,
        visibleContent.x + visibleContent.w - insetX,
      ),
      insetX,
      board.w - insetX,
    ),
    py: clamp(
      clamp(
        point.y - board.y,
        visibleContent.y + insetY,
        visibleContent.y + visibleContent.h - insetY,
      ),
      insetY,
      board.h - insetY,
    ),
  };
}
/** 画板提示的锚点属性；提示浮层按画板位置贴在标题下方。 */
interface ArtboardNoticeAnchorProps {
  x: number;
  y: number;
  w: number;
  inert: boolean;
  stamp: (element: HTMLDivElement | null) => void;
  children: ReactNode;
}
function ArtboardNoticeAnchor(props: ArtboardNoticeAnchorProps): ReactElement {
  useUiLocale();
  return (
    <div
      className={"pointer-events-none absolute h-0 w-0"}
      style={{
        left: props.x,
        top: props.y,
      }}
    >
      <ArtboardNoticePlane
        w={props.w}
        full={false}
        inert={props.inert}
        stamp={props.stamp}
      >
        {props.children}
      </ArtboardNoticePlane>
    </div>
  );
}
/** 画板提示浮层的属性；full 为真时贴在画板底部。 */
interface ArtboardNoticePlaneProps {
  w: number;
  full: boolean;
  inert: boolean;
  stamp: (element: HTMLDivElement | null) => void;
  children: ReactNode;
}
function ArtboardNoticePlane(props: ArtboardNoticePlaneProps): ReactElement {
  useUiLocale();
  return (
    <div
      data-mega-notice-plane={""}
      inert={props.inert ? true : undefined}
      className={joinClassNames(
        "@container/foot pointer-events-none absolute left-0 z-30 flex",
        props.full ? "bottom-0 p-3" : "top-full",
      )}
      ref={props.stamp}
      style={{
        width: `calc(${props.w}px * var(--mega-scale))`,
        transform: "scale(var(--mega-inv-scale))",
        transformOrigin: props.full ? "left bottom" : "left top",
        marginTop: props.full
          ? undefined
          : "calc(6px * var(--mega-inv-scale))",
      }}
    >
      {props.children}
    </div>
  );
}
/** 画板覆盖层的属性；全窗口时 overlay 收到内容框尺寸。 */
interface ArtboardOverlayPlaneProps {
  a: Artboard;
  fullscreenFile: string | null;
  fullscreenBox: Size | null;
  rowH: number;
  overlay: (file: string, box: Size | null) => ReactNode;
}
function ArtboardOverlayPlane(props: ArtboardOverlayPlaneProps): ReactElement | null {
  useUiLocale();
  if (props.fullscreenFile == null)
    return (
      <div className={"pointer-events-none absolute inset-0 z-[28]"}>
        {props.overlay(props.a.file, null)}
      </div>
    );
  if (props.fullscreenFile !== props.a.file) return null;
  let contentBox = artboardContentBox(
    props.a,
    props.fullscreenBox,
    props.rowH,
  );
  return (
    <div
      data-testid={"mega-page-overlay"}
      className={"pointer-events-none absolute left-0 z-[28]"}
      style={{
        top: contentBox.top,
        width: contentBox.w,
        height: contentBox.h,
      }}
    >
      {props.overlay(props.a.file, {
        w: contentBox.w,
        h: contentBox.h,
      })}
    </div>
  );
}
function shouldShowArtboardFaceOverlay(faceState: ArtboardFaceOverlayState): boolean {
  return (
    faceState.live &&
    !faceState.blocked &&
    !faceState.frameless &&
    !faceState.focused &&
    !faceState.selected &&
    !faceState.playing &&
    !faceState.fullWindow
  );
}
export {
  artboardContentBox,
  ArtboardHeaderActions,
  artboardHeaderButtonClass,
  artboardHeaderTextClass,
  ArtboardNoticeAnchor,
  ArtboardNoticePlane,
  ArtboardOverlayPlane,
  CanvasAnchoredPopover,
  CanvasGapGuides,
  canvasHandleLabelSize,
  CanvasRectVisibility,
  CanvasSnapGuides,
  commentPointWithinVisibleContent,
  ConditionalPortal,
  focusedArtboardContentRect,
  hideDownloadAtNarrowHeaderClass,
  hideProblemAtNarrowHeaderClass,
  hideTweaksAtNarrowHeaderClass,
  maxCanvasOverlayZIndex,
  PositionedSelectionQuickActions,
  RunWhenSeen,
  shouldShowArtboardFaceOverlay,
};
export function installCanvasChrome(): () => void {
  return () => {
    canvasHandleLabelSize = {
      w: 92,
      h: 28,
    };
    maxCanvasOverlayZIndex = 1e5;
    PositionedSelectionQuickActions = (0, React.memo)(
      function ({ at: at, ...props }: SelectionQuickActionsProps): ReactElement {
        return <SelectionQuickActions {...props} />;
      },
    );
    artboardHeaderTextClass = "text-inherit";
    artboardHeaderButtonClass = "shrink-0 " + artboardHeaderTextClass;
    hideProblemAtNarrowHeaderClass = "@max-[12.125rem]/hdr:hidden";
    hideTweaksAtNarrowHeaderClass = "@max-[10.5rem]/hdr:hidden";
    hideDownloadAtNarrowHeaderClass = "@max-[8.75rem]/hdr:hidden";
    ArtboardHeaderActions = (0, React.memo)(function (
      props: ArtboardHeaderActionsProps,
    ): ReactElement {
      let { file: artboardFile, title: artboardTitle }: ArtboardHeaderActionsProps = props,
        containerRef: RefObject<HTMLDivElement | null> = (0, React.useRef)(null),
        focusedElementRef: RefObject<Element | null> = (0, React.useRef)(null);
      (0, React.useLayoutEffect)((): void => {
        let current = focusedElementRef.current;
        !current ||
          current.isConnected ||
          ((focusedElementRef.current = null),
          document.activeElement === document.body &&
            containerRef.current?.querySelector<HTMLElement>('[data-mega-chrome="play"]')?.focus({
              preventScroll: true,
            }));
      }, [props.play]);
      return (
        <div
          ref={containerRef}
          className={"ml-auto flex shrink-0 items-center gap-1.5"}
          onFocusCapture={(event: ReactFocusEvent<HTMLDivElement>): void => {
            focusedElementRef.current =
              // 运行时保证：DOM 焦点事件的 target 是元素节点。
              (event.target as Element).closest(
                '[data-mega-chrome="play"], [role="menu"]',
              ) != null
                ? (event.target as Element)
                : null;
          }}
          onBlurCapture={(): void => {
            focusedElementRef.current = null;
          }}
          aria-hidden={props.inert ? true : undefined}
          onPointerDown={(event: ReactPointerEvent<HTMLDivElement>): void =>
            event.stopPropagation()
          }
          onClick={(event: ReactMouseEvent<HTMLDivElement>): void => event.stopPropagation()}
          onDoubleClick={(event: ReactMouseEvent<HTMLDivElement>): void =>
            event.stopPropagation()
          }
        >
          <CdsIsland
            density={"compact"}
            className={"contents text-inherit"}
          >
            {props.problem !== undefined && (<Button
                variant={"ghost"}
                size={"xxs"}
                iconOnly={true}
                data-mega-chrome={"problem"}
                data-testid={"mega-artboard-problem-" + artboardFile}
                tabIndex={props.inert ? -1 : undefined}
                aria-label={uiMessage("canvas.chrome.showErrorNoticeOnArtboard", { artboardTitle: String(artboardTitle) })}
                tooltip={props.problem}
                icon={<Icon name={"Warning"} size={"sm"} />}
                className={joinClassNames(
                  "shrink-0 text-danger",
                  props.play != null && hideProblemAtNarrowHeaderClass,
                )}
                onClick={(): void => props.onShowProblems(artboardFile)}
              />)}
            {props.tweaks && (<DisabledReasonTooltip
                wrapperClassName={
                  props.play != null ? hideTweaksAtNarrowHeaderClass : undefined
                }
                reason={
                  props.editable || props.inert
                    ? undefined
                    : ViewOnlyYouCanInspectThisMessage()
                }
              >
                <Button
                  variant={"ghost"}
                  size={"xxs"}
                  iconOnly={true}
                  data-mega-chrome={"tweaks-open"}
                  data-testid={"mega-artboard-tweaks-open-" + artboardFile}
                  tabIndex={props.inert ? -1 : undefined}
                  aria-label={uiMessage("canvas.chrome.tweaksForArtboard", { artboardTitle: String(artboardTitle) })}
                  tooltip={
                    props.tweaksOpen ? (uiMessage("canvas.chrome.hideThisArtboardSTweaks")) : (uiMessage("canvas.chrome.showThisArtboardSTweaks"))
                  }
                  pressed={props.tweaksOpen}
                  disabled={!props.editable}
                  icon={<Icon name={"Filter"} size={"sm"} />}
                  className={artboardHeaderButtonClass}
                  onClick={(): void => props.onToggleTweaks(artboardFile)}
                />
              </DisabledReasonTooltip>)}
            {props.download && (<MenuMenuAssignValue.Root
                open={props.exportOpen}
                onOpenChange={(isOpen: boolean): void =>
                  props.onExportOpenChange(artboardFile, isOpen)
                }
              >
                <DisabledReasonTooltip
                  wrapperClassName={
                    props.play != null
                      ? hideDownloadAtNarrowHeaderClass
                      : undefined
                  }
                  reason={props.inert ? undefined : props.exportDisabledReason}
                >
                  <Tooltip content={"Export this artboard"}>
                    <MenuMenuAssignValue.Trigger
                      disabled={props.exportDisabledReason !== undefined}
                      render={
                        <Button
                          variant={"ghost"}
                          size={"xxs"}
                          iconOnly={true}
                          data-mega-chrome={"download"}
                          data-testid={"mega-artboard-download-" + artboardFile}
                          tabIndex={props.inert ? -1 : undefined}
                          aria-label={uiMessage("canvas.chrome.exportArtboard", { artboardTitle: String(artboardTitle) })}
                          tooltip={false}
                          disabled={props.exportDisabledReason !== undefined}
                          icon={<Icon name={"Download"} size={"sm"} />}
                          className={artboardHeaderButtonClass}
                        />
                      }
                    />
                  </Tooltip>
                </DisabledReasonTooltip>
                <MenuMenuAssignValue.Popup className={"min-w-[190px]"}>
                  {props.exportItems}
                </MenuMenuAssignValue.Popup>
              </MenuMenuAssignValue.Root>)}
            {/* MineDesign：打开全窗口用得更频繁，放在下载右侧 */}
            {props.expand && props.play == null && (<Button
                variant={"ghost"}
                size={"xxs"}
                iconOnly={true}
                data-mega-chrome={"expand"}
                data-testid={"mega-artboard-expand-" + artboardFile}
                tabIndex={props.inert ? -1 : undefined}
                aria-label={uiMessage("canvas.chrome.openArtboardFullWindow", { artboardTitle: String(artboardTitle) })}
                tooltip={uiMessage("canvas.chrome.openFullWindow")}
                icon={<Icon name={"Expand"} size={"sm"} />}
                className={artboardHeaderButtonClass}
                onClick={(): void => props.onExpand(artboardFile)}
              />)}
            {props.play === "play" && (<MenuMenuAssignValue.Root>
                <MenuMenuAssignValue.Trigger
                  render={
                    <Button
                      variant={"ghost"}
                      size={"xxs"}
                      iconOnly={true}
                      data-mega-chrome={"play"}
                      data-testid={"mega-artboard-play-" + artboardFile}
                      tabIndex={props.inert ? -1 : undefined}
                      aria-label={uiMessage("canvas.chrome.playPrototypeForArtboard", { artboardTitle: String(artboardTitle) })}
                      tooltip={uiMessage("canvas.chrome.playPrototype")}
                      icon={<Icon name={"Play"} size={"sm"} />}
                      className={artboardHeaderButtonClass}
                    />
                  }
                />
                <MenuMenuAssignValue.Popup
                  align={"end"}
                  className={"min-w-[160px]"}
                >
                  {renderMenuItems([
                    {
                      get label() { return uiMessage("canvas.chrome.playOnCanvas"); },
                      onSelect: (): void => props.onPlay(artboardFile),
                    },
                    {
                      get label() { return uiMessage("canvas.chrome.playFullScreen"); },
                      onSelect: (): void => props.onExpand(artboardFile),
                    },
                  ])}
                </MenuMenuAssignValue.Popup>
              </MenuMenuAssignValue.Root>)}
            {(props.play === "edit" || props.play === "stop") && (<Button
                variant={"ghost"}
                size={"xxs"}
                iconOnly={true}
                data-mega-chrome={"play"}
                data-testid={"mega-artboard-play-" + artboardFile}
                tabIndex={props.inert ? -1 : undefined}
                aria-label={
                  (props.play === "edit" ? uiMessage("canvas.chrome.edit2") : uiMessage("canvas.chrome.stopPlaying2")) + artboardTitle
                }
                tooltip={props.play === "edit" ? (uiMessage("canvas.chrome.edit")) : (uiMessage("canvas.chrome.stopPlaying"))}
                pressed={props.play === "stop"}
                icon={
                  <Icon
                    name={props.play === "edit" ? "Edit" : "Stop"}
                    size={"sm"}
                  />
                }
                className={artboardHeaderButtonClass}
                onClick={(): void => props.onPlay(artboardFile)}
              />)}
          </CdsIsland>
        </div>
      );
    });
  };
}
