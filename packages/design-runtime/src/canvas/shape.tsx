import { uiMessage } from '@minedesign/contracts/ui-messages';
import { useUiLocale } from '../ui-locale.ts';
/** Restored application module; prepare first, initialize in original order. */
import type { CSSProperties, MouseEvent as ReactMouseEvent, PointerEvent as ReactPointerEvent, ReactElement, RefObject } from "react";
import type { Dynamic } from "../runtime-types";
import { annotationColor, annotationCssStyle, annotationEffectsCss, annotationFillDefaults, annotationFillSignature, annotationPathViewBox, AnnotationShapeBody, annotationStrokeWidth, CanvasAnnotationShapeStyleConstant, defaultArrowStrokeWidth as lineDefaultStrokeWidth, svgOverflowPadding as lineSvgPadding, CanvasAnnotationShapeStyleMatches, jsxCanvasAnnotationShapeStyle } from "./annotation-shape-style";
import { beginArtboardResize } from "./artboard-resize";
import { scheduleImageDecode, watchPointerRelease } from "./image-decode-scheduler";
import { useViewportStore, ViewportScale } from "./viewport-store";
import { SelectionPoints, SelectionRing } from "@minedesign/cds/components/selection-ring";
import { initializeNpm_usehooks_ts_p0, load_react, load_react_dom } from "../dependencies";
import { joinClassNames } from "../editor/chrome/overlay-state";
import { imageFlipCss } from "../editor/geometry/flip-annotations";
import { angleBetweenPoints, resizeRotatedRect, snapRotation } from "../editor/geometry/rotation";
import { activeResizeGuides, snapResize } from "../editor/geometry/snapping";
import { reactForCanvasShape } from "../editor/hooks/latest-callback";
import { imageCropCss } from "../editor/media/crop-geometry";
import { createVideoPlaybackStore, type VideoPlaybackStore } from "../editor/media/video-playback";
import { MediaVideoUploadAutoPlayLoopMutedConfig } from "../editor/media/video-upload";
import { PickerRuntimeScriptTAppAccentConfig } from "../editor/picker/runtime-script";
import { shortenLineEnds, arrowHeadCenterY as arrowMarkerRefY, SvgArrowsFilledOpenConfig, SvgArrowsRefX } from "../editor/svg/arrows";
import { constrainLineAngle } from "../editor/svg/drawing";
import { AnnotationPenEditor } from "../editor/vector/annotation-pen-editor";
import { toModuleNamespace, type ModuleNamespace } from "../module-helpers";
import { initializePlatformCdsIsland } from "../platform/cds-island";
import { annotationArrowHeads, annotationBounds, annotationRotation, minShapeDimension as minShapeSize, minImageDimension as minImageSize, maxCanvasItemDimension as maxShapeSize } from "../platform/file-content";
import { blobPlaceholderImage } from "../preview/blob-paths";
import type { AnnotationCrop, BoxAnnotation, CanvasAnnotation, ImageAnnotation, NoteAnnotation } from "../contracts/canvas";
import type { Point, Rectangle, ResizeHandle, Size } from "../contracts/geometry";
import type { SnapGuide } from "../editor/geometry/snapping";
import type { VectorPathBounds } from "../contracts/vector";
import type { AnnotationShapeBody as AnnotationShapeBodyType } from "./annotation-shape-style";

interface SnapLinesConfig {
  lines: readonly SnapGuide[];
  threshold: number;
}
export type ShapeAnnotation = Exclude<CanvasAnnotation, NoteAnnotation>;
export interface CanvasShapePressEvent {
  currentTarget: HTMLElement | SVGElement;
  nativeEvent: { offsetX: number; offsetY: number } | PointerEvent;
}
export interface CanvasShapeObjectPress {
  onPointerDown?(event: CanvasShapePressEvent): void;
}
interface CanvasShapeProps {
  spec: ShapeAnnotation;
  scale: number;
  editing: boolean;
  inert?: boolean;
  commenting?: boolean;
  selected: boolean;
  grouped?: boolean;
  objectPress: CanvasShapeObjectPress;
  onChange(patch: Record<string, unknown> | VectorPathBounds, isFinal: boolean): void;
  onGesture(kind: string, isActive: boolean): void;
  armWindowGestureEnd(kind: string): void;
  resolveImageSrc?(src: string): string | undefined;
  snapLines?(): SnapLinesConfig | null;
  onSnapGuides?(guides: SnapGuide[] | null): void;
  cropping?: boolean;
  onCropStart?(): void;
  onPictureLoad?(): void;
  vectorEdit?: boolean;
  onEditPoints?(): void;
}
interface PressStart {
  x: number;
  y: number;
  wasSelected: boolean;
}
interface SelectionResizePoint {
  x: "left" | "right" | null;
  y: "top" | "bottom" | null;
}
var CanvasShapeX: (rect: Rectangle) => Rectangle;
var reactCanvasShape: ModuleNamespace<typeof import("react")>;
var reactDomCanvasShape: ModuleNamespace<typeof import("react-dom")>;
// 保持原实现：编辑会话经该别名延迟取得 React；本批实测收紧后 session.tsx 报出 291 处、
// 相关会话辅助模块 8 处既有类型问题（跨 SessionModelRuntime 等方法声明，范围外），故保留动态边界（已记入汇报）。
var React: Dynamic;
var reactDomForAnchoredDesignProperties: ModuleNamespace<typeof import("react-dom")>;
function CanvasShape({
  spec: spec,
  scale: scale,
  editing: editing,
  inert = false,
  commenting = false,
  selected: selected,
  grouped = false,
  objectPress: objectPress,
  onChange: onChange,
  onGesture: onGesture,
  armWindowGestureEnd: armWindowGestureEnd,
  resolveImageSrc: resolveImageSrc,
  snapLines: snapLines,
  onSnapGuides: onSnapGuides,
  cropping = false,
  onCropStart: onCropStart,
  onPictureLoad: onPictureLoad,
  vectorEdit = false,
  onEditPoints: onEditPoints,
}: CanvasShapeProps): ReactElement {
  useUiLocale();
  let shapeBounds: Rectangle = annotationBounds(spec),
    lineSpec = spec.kind === "line" || spec.kind === "arrow" ? spec : null,
    arrowHeads = lineSpec
      ? annotationArrowHeads(lineSpec)
      : null,
    shortenedLine =
      !lineSpec || !arrowHeads
        ? null
        : shortenLineEnds(
            lineSpec.x,
            lineSpec.y,
            lineSpec.x2,
            lineSpec.y2,
            SvgArrowsRefX(arrowHeads.start) *
              annotationStrokeWidth(
                lineSpec.css,
                lineDefaultStrokeWidth,
              ),
            SvgArrowsRefX(arrowHeads.end) *
              annotationStrokeWidth(
                lineSpec.css,
                lineDefaultStrokeWidth,
              ),
          ),
    callback: (endName: string) => string = (endName: string): string =>
      (endName === "start" ? "mega-shape-start-head-" : "mega-shape-head-") +
      spec.id,
    boxSpec = spec.kind === "rect" || spec.kind === "oval" ? spec : null,
    penSpec = spec.kind === "pen" ? spec : null,
    imageSpec = spec.kind === "image" ? spec : null,
    [failedImageSrc, setFailedImageSrc] = (0,
    reactForCanvasShape.useState)<string | null>(null),
    imageSrc: string | null = imageSpec
      ? (resolveImageSrc?.(imageSpec.src) ?? null)
      : null,
    displayImageSrc: string | null =
      imageSrc !== null && imageSrc === failedImageSrc ? null : imageSrc,
    videoSrc: string | null =
      imageSpec?.video === undefined
        ? null
        : (resolveImageSrc?.(imageSpec.video) ?? null),
    [failedVideoSrc, setFailedVideoSrc] = (0,
    reactForCanvasShape.useState)<string | null>(null),
    containerRef: RefObject<HTMLDivElement | null> = (0, reactForCanvasShape.useRef)(null),
    [isInViewport, setIsInViewport] = (0,
    reactForCanvasShape.useState)(false);
  (0, reactForCanvasShape.useEffect)((): (() => void) | undefined => {
    let containerElement: HTMLDivElement | null = videoSrc === null ? null : containerRef.current;
    if (!containerElement) return;
    if (typeof IntersectionObserver === "undefined") {
      setIsInViewport(true);
      return;
    }
    let intersectionObserver: IntersectionObserver = new IntersectionObserver(
      (items: IntersectionObserverEntry[]): void => {
        let lastEntry: IntersectionObserverEntry | undefined = items[items.length - 1];
        lastEntry && setIsInViewport(lastEntry.isIntersecting);
      },
    );
    intersectionObserver.observe(containerElement);
    return (): void => intersectionObserver.disconnect();
  }, [videoSrc]);
  let [isDecodeReady, setIsDecodeReady] = (0,
    reactForCanvasShape.useState)(false),
    shouldDecodeVideo: boolean = videoSrc !== null && videoSrc !== failedVideoSrc && isInViewport;
  (0, reactForCanvasShape.useEffect)((): (() => void) | undefined => {
    if (!shouldDecodeVideo) return;
    let cancelDecode: () => void = scheduleImageDecode(
      spec.id,
      (): void => setIsDecodeReady(true),
    );
    return (): void => {
      cancelDecode();
      setIsDecodeReady(false);
    };
  }, [shouldDecodeVideo, spec.id]);
  let shouldRenderVideo: boolean = shouldDecodeVideo && isDecodeReady,
    videoRef: RefObject<HTMLVideoElement | null> = (0, reactForCanvasShape.useRef)(null),
    playbackStoreRef: RefObject<VideoPlaybackStore | null> = (0, reactForCanvasShape.useRef)(null),
    pressStartRef: RefObject<PressStart | null> = (0, reactForCanvasShape.useRef)(null);
  (0, reactForCanvasShape.useEffect)((): (() => void) | undefined => {
    let videoElement: HTMLVideoElement | null = shouldRenderVideo ? videoRef.current : null;
    if (!videoElement) return;
    let playbackStore: VideoPlaybackStore = createVideoPlaybackStore(videoElement);
    playbackStoreRef.current = playbackStore;
    return (): void => {
      playbackStore.detach();
      playbackStoreRef.current = null;
      videoElement.isConnected ||
        (videoElement.pause(), videoElement.removeAttribute("src"), videoElement.load());
    };
  }, [shouldRenderVideo, videoSrc]);
  let penPath: string | undefined = penSpec?.d,
    penViewBox: { w: number; h: number } | null = (0, reactForCanvasShape.useMemo)(
      (): { w: number; h: number } | null =>
        penPath === undefined
          ? null
          : annotationPathViewBox(penPath),
      [penPath],
    ),
    shapeColor: string = annotationColor(
      spec.kind,
      spec.color ?? "default",
    ),
    isDirectlyEditable: boolean = editing && !inert && !cropping,
    commentPointerStyle: CSSProperties | undefined =
      commenting && !isDirectlyEditable
        ? {
            pointerEvents: "auto",
          }
        : undefined,
    pressHandlers: CanvasShapeObjectPress = editing ? objectPress : {},
    viewportStore = useViewportStore(),
    rotationDegrees: number = annotationRotation(spec),
    rotationStyle: CSSProperties | undefined = rotationDegrees
      ? {
          transform: "rotate(" + String(rotationDegrees) + "deg)",
        }
      : undefined,
    counterRotationStyle: CSSProperties | undefined = rotationDegrees
      ? {
          transform: "rotate(" + String(-rotationDegrees) + "deg)",
        }
      : undefined,
    rotationRadians: number | undefined = rotationDegrees ? (rotationDegrees * Math.PI) / 180 : undefined,
    // 断言依据：flipX、flipY 只出现在图片与形状上；其他标注读出来是 undefined（原实现如此）。
    flipStyle: { transform: string } | undefined = imageFlipCss(spec as ImageAnnotation | BoxAnnotation),
    isPenVectorEditing: boolean = vectorEdit && penSpec !== null && !grouped && !rotationDegrees,
    [rotationAngleLabel, setRotationAngleLabel] = (0,
    reactForCanvasShape.useState)<number | null>(null),
    handleRotateStart: (rotateHandle: string, pointerEvent: ReactPointerEvent<HTMLElement>) => void = (rotateHandle: string, pointerEvent: ReactPointerEvent<HTMLElement>): void => {
      let ancestor: Element | null = pointerEvent.currentTarget.closest(
        "[data-mega-annotation]",
      );
      if (!ancestor) return;
      let bounds = ancestor.getBoundingClientRect(),
        [centerX, centerY]: [number, number] = [
          bounds.left + bounds.width / 2,
          bounds.top + bounds.height / 2,
        ],
        [startRotation, startPointerAngle]: [number, number] = [
          rotationDegrees,
          angleBetweenPoints(
            centerX,
            centerY,
            pointerEvent.clientX,
            pointerEvent.clientY,
          ),
        ];
      beginResizeGesture(
        pointerEvent,
        "ann-resize",
        (
          deltaX: number,
          deltaY: number,
          moveEvent: PointerEvent,
        ): { rotate: number } => {
          let snappedRotation: number = snapRotation(
            startRotation +
              angleBetweenPoints(
                centerX,
                centerY,
                moveEvent.clientX,
                moveEvent.clientY,
              ) -
              startPointerAngle,
            moveEvent.shiftKey,
          );
          setRotationAngleLabel(snappedRotation);
          return {
            rotate: snappedRotation,
          };
        },
        {
          rotate: startRotation,
        },
        (): void => setRotationAngleLabel(null),
      );
    },
    isEditingRef: RefObject<boolean> = (0, reactForCanvasShape.useRef)(
      editing,
    );
  isEditingRef.current = editing;
  let beginResizeGesture: (
    startEvent: ReactPointerEvent<HTMLElement> | PointerEvent,
    source: string,
    computePatch: (deltaX: number, deltaY: number, moveEvent: PointerEvent) => unknown,
    restorePatch: unknown,
    onEnd?: () => void,
  ) => void = (
    startEvent: ReactPointerEvent<HTMLElement> | PointerEvent,
    source: string,
    computePatch: (deltaX: number, deltaY: number, moveEvent: PointerEvent) => unknown,
    restorePatch: unknown,
    onEnd?: () => void,
  ): void =>
    // 保持原实现：React 与原生指针事件在读取的字段上一致。
    beginArtboardResize(startEvent as PointerEvent, {
      src: source,
      scale: viewportStore.get().scale,
      onGesture: onGesture,
      armWindowGestureEnd: armWindowGestureEnd,
      // 保持原实现：补丁在运行期是可写入模型的字段表。
      patchAt: computePatch as (deltaX: number, deltaY: number, moveEvent: PointerEvent) => Record<string, unknown>,
      onChange: onChange,
      // 保持原实现：恢复补丁在运行期是可写入模型的字段表。
      restore: restorePatch as Record<string, unknown>,
      onEnd: onEnd,
      sound: (): boolean => isEditingRef.current,
    });
  return (
    <div
      ref={containerRef}
      data-clip-failed={
        videoSrc !== null && videoSrc === failedVideoSrc ? "" : undefined
      }
      data-mega-chrome={"annotation"}
      data-mega-annotation={spec.id}
      data-testid={"mega-annotation-" + spec.id}
      data-shape-kind={spec.kind}
      className={"pointer-events-none absolute"}
      style={{
        left: shapeBounds.x,
        top: shapeBounds.y,
        width: shapeBounds.w,
        height: shapeBounds.h,
        ...rotationStyle,
      }}
      onDoubleClick={
        penSpec && isDirectlyEditable && onEditPoints && !rotationDegrees
          ? (event: ReactMouseEvent<HTMLElement>): void => {
              event.stopPropagation();
              onEditPoints();
            }
          : undefined
      }
    >
      {boxSpec && ((() => {
          const _Component = "div";
          const _props = {
            "data-testid": "mega-shape-body-" + spec.id,
            className: joinClassNames(
              "absolute inset-0 box-border",
              isDirectlyEditable && "pointer-events-auto cursor-grab",
            ),
            style: {
              ...annotationFillDefaults(
                boxSpec.css,
                shapeColor,
                boxSpec.kind === "oval",
              ),
              ...annotationCssStyle(boxSpec.css),
              ...(boxSpec.kind === "oval"
                ? {
                    borderRadius: "50%",
                  }
                : {}),
              ...flipStyle,
              ...commentPointerStyle,
            },
            ...pressHandlers,
          } as const;
          const _key = annotationFillSignature(
            boxSpec.css,
            boxSpec.kind === "oval",
          );
          return <_Component key={_key} {..._props} />;
        })())}
      {imageSpec && shouldRenderVideo && (<AnnotationShapeBody
          on={imageSpec.crop !== undefined}
          id={spec.id}
          css={imageSpec.css}
          mirror={flipStyle}
        >
          <video
            ref={videoRef}
            data-testid={
              imageSpec.crop !== undefined
                ? undefined
                : "mega-shape-body-" + spec.id
            }
            data-mega-picture={""}
            data-mega-video={""}
            src={/* 保持原实现：src 为 null 时浏览器按未设置处理，非空断言不改变运行时值。 */ videoSrc!}
            poster={displayImageSrc ?? undefined}
            onLoadedMetadata={onPictureLoad}
            {...MediaVideoUploadAutoPlayLoopMutedConfig}
            autoPlay={!CanvasAnnotationShapeStyleMatches()}
            disablePictureInPicture={true}
            disableRemotePlayback={true}
            aria-label={imageSpec.alt}
            draggable={false}
            onError={(): void => setFailedVideoSrc(videoSrc)}
            className={joinClassNames(
              "absolute inset-0 box-border block h-full w-full select-none",
              isDirectlyEditable
                ? "pointer-events-auto cursor-grab"
                : !editing && "pointer-events-auto cursor-pointer",
            )}
            style={{
              ...(imageSpec.crop !== undefined
                ? imageCropCss(imageSpec.crop)
                : {
                    objectFit: "fill",
                    ...annotationCssStyle(imageSpec.css),
                  }),
              ...commentPointerStyle,
            }}
            onDoubleClick={isDirectlyEditable ? onCropStart : undefined}
            {...pressHandlers}
            onPointerDown={(event: ReactPointerEvent<HTMLVideoElement>): void => {
              let isPrimaryPress: boolean =
                event.button === 0 &&
                !event.shiftKey &&
                !event.altKey &&
                !event.metaKey &&
                !event.ctrlKey;
              if (!editing) {
                isPrimaryPress &&
                  watchPointerRelease(
                    event.nativeEvent,
                    (): void => playbackStoreRef.current?.toggle(),
                  );
                return;
              }
              pressStartRef.current =
                isPrimaryPress && !grouped
                  ? {
                      x: event.clientX,
                      y: event.clientY,
                      wasSelected: selected,
                    }
                  : null;
              pressHandlers.onPointerDown?.(event);
            }}
            onClick={(clickEvent: ReactPointerEvent<HTMLVideoElement>): void => {
              let current: PressStart | null = pressStartRef.current;
              pressStartRef.current = null;
              !(
                !current ||
                !isDirectlyEditable ||
                !current.wasSelected ||
                clickEvent.detail > 1 ||
                Math.hypot(
                  clickEvent.clientX - current.x,
                  clickEvent.clientY - current.y,
                ) > 4
              ) && playbackStoreRef.current?.toggle();
            }}
          />
        </AnnotationShapeBody>)}
      {imageSpec && !shouldRenderVideo && imageSpec.crop !== undefined && displayImageSrc !== null ? (<div
          data-testid={"mega-shape-body-" + spec.id}
          className={joinClassNames(
            "absolute inset-0 box-border overflow-hidden",
            isDirectlyEditable && "pointer-events-auto cursor-grab",
          )}
          style={{
            ...annotationCssStyle(imageSpec.css),
            ...flipStyle,
            ...commentPointerStyle,
          }}
          onDoubleClick={isDirectlyEditable ? onCropStart : undefined}
          {...pressHandlers}
        >
          <img
            data-mega-picture={""}
            src={displayImageSrc}
            alt={imageSpec.alt ?? ""}
            draggable={false}
            onLoad={onPictureLoad}
            onError={(): void => setFailedImageSrc(displayImageSrc)}
            className={"block select-none"}
            style={imageCropCss(imageSpec.crop)}
          />
        </div>) : (imageSpec &&
        !shouldRenderVideo && (<img
            data-testid={"mega-shape-body-" + spec.id}
            data-mega-picture={displayImageSrc === null ? "placeholder" : ""}
            src={displayImageSrc ?? blobPlaceholderImage}
            alt={imageSpec.alt ?? ""}
            draggable={false}
            onLoad={onPictureLoad}
            onError={(): void => {
              imageSrc !== null && setFailedImageSrc(imageSrc);
            }}
            className={joinClassNames(
              "absolute inset-0 box-border block h-full w-full select-none",
              isDirectlyEditable && "pointer-events-auto cursor-grab",
            )}
            style={{
              objectFit: "fill",
              background:
                displayImageSrc === null &&
                imageSpec.css?.["background-color"] === undefined
                  ? "#e8e6e1"
                  : undefined,
              ...annotationCssStyle(imageSpec.css),
              ...flipStyle,
              ...commentPointerStyle,
            }}
            onDoubleClick={
              isDirectlyEditable && displayImageSrc !== null ? onCropStart : undefined
            }
            {...pressHandlers}
          />))}
      {lineSpec && (<svg
          data-testid={"mega-shape-svg-" + spec.id}
          className={"pointer-events-none absolute"}
          style={{
            left: -lineSvgPadding,
            top: -lineSvgPadding,
            overflow: "visible",
            ...annotationEffectsCss(lineSpec.css),
          }}
          width={shapeBounds.w + 2 * lineSvgPadding}
          height={shapeBounds.h + 2 * lineSvgPadding}
        >
          {arrowHeads && (arrowHeads.start !== "none" || arrowHeads.end !== "none") && (<defs>
              {["start", "end"].map((endName: string): ReactElement | null => {
                // 断言依据：数组元素只有 start 与 end，annotationArrowHeads 的索引字段按端点名读取。
                let headStyle = arrowHeads[endName as "start" | "end"];
                return headStyle === "none" ? null : (
                  <marker
                    key={endName}
                    id={callback(endName)}
                    orient={endName === "start" ? "auto-start-reverse" : "auto"}
                    markerWidth={"5"}
                    markerHeight={"5"}
                    refX={SvgArrowsFilledOpenConfig[headStyle].refX}
                    refY={arrowMarkerRefY}
                    overflow={"visible"}
                  >
                    <path
                      d={SvgArrowsFilledOpenConfig[headStyle].d}
                      stroke={"none"}
                      style={{
                        fill: lineSpec.css?.stroke ?? shapeColor,
                      }}
                    />
                  </marker>
                );
              })}
            </defs>)}
          <line
            x1={
              (shortenedLine?.sx ?? lineSpec.x) -
              shapeBounds.x +
              lineSvgPadding
            }
            y1={
              (shortenedLine?.sy ?? lineSpec.y) -
              shapeBounds.y +
              lineSvgPadding
            }
            x2={
              (shortenedLine?.ex ?? lineSpec.x2) -
              shapeBounds.x +
              lineSvgPadding
            }
            y2={
              (shortenedLine?.ey ?? lineSpec.y2) -
              shapeBounds.y +
              lineSvgPadding
            }
            stroke={lineSpec.css?.stroke ?? shapeColor}
            strokeWidth={annotationStrokeWidth(
              lineSpec.css,
              lineDefaultStrokeWidth,
            )}
            strokeLinecap={"round"}
            markerStart={
              arrowHeads && arrowHeads.start !== "none"
                ? "url(#" + callback("start") + ")"
                : undefined
            }
            markerEnd={
              arrowHeads && arrowHeads.end !== "none"
                ? "url(#" + callback("end") + ")"
                : undefined
            }
          />
          <line
            data-testid={"mega-shape-body-" + spec.id}
            x1={
              lineSpec.x -
              shapeBounds.x +
              lineSvgPadding
            }
            y1={
              lineSpec.y -
              shapeBounds.y +
              lineSvgPadding
            }
            x2={
              lineSpec.x2 -
              shapeBounds.x +
              lineSvgPadding
            }
            y2={
              lineSpec.y2 -
              shapeBounds.y +
              lineSvgPadding
            }
            stroke={"transparent"}
            strokeWidth={Math.max(
              lineDefaultStrokeWidth + 8,
              16 / scale,
            )}
            strokeLinecap={"round"}
            className={joinClassNames(isDirectlyEditable && "cursor-grab")}
            style={{
              pointerEvents: isDirectlyEditable || commenting ? "stroke" : "none",
            }}
            {...pressHandlers}
          />
        </svg>)}
      {penSpec && penViewBox && (<svg
          data-testid={"mega-shape-svg-" + spec.id}
          className={"pointer-events-none absolute inset-0"}
          style={{
            overflow: "visible",
            ...annotationEffectsCss(penSpec.css),
          }}
          width={shapeBounds.w}
          height={shapeBounds.h}
          viewBox={"0 0 " + String(penViewBox.w) + " " + String(penViewBox.h)}
          preserveAspectRatio={"none"}
        >
          <path
            d={penSpec.d}
            fill={"none"}
            stroke={penSpec.css?.stroke ?? shapeColor}
            strokeWidth={annotationStrokeWidth(
              penSpec.css,
              CanvasAnnotationShapeStyleConstant,
            )}
            strokeLinecap={"round"}
            strokeLinejoin={"round"}
            vectorEffect={"non-scaling-stroke"}
          />
          <path
            data-testid={"mega-shape-body-" + spec.id}
            d={penSpec.d}
            fill={"none"}
            stroke={"transparent"}
            strokeWidth={Math.max(12, 16 / scale)}
            strokeLinecap={"round"}
            strokeLinejoin={"round"}
            vectorEffect={"non-scaling-stroke"}
            className={joinClassNames(isDirectlyEditable && "cursor-grab")}
            style={{
              pointerEvents: isDirectlyEditable || commenting ? "stroke" : "none",
            }}
            {...pressHandlers}
          />
        </svg>)}
      {isDirectlyEditable && selected && (<ViewportScale>
          {(viewportScale: number): ReactElement => (
            <jsxCanvasAnnotationShapeStyle.Fragment>
              {isPenVectorEditing && penSpec && penViewBox && (<div
                  data-mega-chrome={"annotation-resize"}
                  className={"pointer-events-none absolute left-0 top-0"}
                  style={{
                    ...PickerRuntimeScriptTAppAccentConfig,
                    transform: `scale(${String(1 / viewportScale)})`,
                    transformOrigin: "0 0",
                  }}
                >
                  <AnnotationPenEditor
                    spec={penSpec}
                    ext={penViewBox}
                    scale={viewportScale}
                    onChange={onChange}
                    onGesture={onGesture}
                    armWindowGestureEnd={armWindowGestureEnd}
                  />
                </div>)}
              {((boxSpec ?? (isPenVectorEditing ? null : penSpec) ?? imageSpec) ||
                grouped) && (<div
                  data-mega-chrome={"annotation-resize"}
                  data-testid={"mega-annotation-resize-" + spec.id}
                  data-grouped={grouped ? "" : undefined}
                  className={"pointer-events-none absolute inset-0"}
                  style={counterRotationStyle}
                >
                  <SelectionRing
                    frame={{
                      x: 0,
                      y: 0,
                      w: shapeBounds.w,
                      h: shapeBounds.h,
                    }}
                    scale={viewportScale}
                    rotation={rotationRadians}
                    state={grouped ? "member" : "selected"}
                    grips={grouped ? "none" : "corners"}
                    edgeStrips={!imageSpec}
                    onResizeStart={(
                      handle: SelectionResizePoint,
                      startEvent: ReactPointerEvent<HTMLElement>,
                    ): void => {
                      // 保持原实现：grouped 且没有 spec 时与原来一样在读取时抛错。
                      let targetSpec = (boxSpec ?? penSpec ?? imageSpec) as ShapeAnnotation & { w: number; h: number },
                        state: Rectangle = {
                          x: targetSpec.x,
                          y: targetSpec.y,
                          w: targetSpec.w,
                          h: targetSpec.h,
                        },
                        minSize: number = imageSpec
                          ? minImageSize
                          : minShapeSize,
                        snapConfig: SnapLinesConfig | null = rotationDegrees
                          ? null
                          : (snapLines?.() ?? null);
                      beginResizeGesture(
                        startEvent,
                        "ann-resize",
                        (
                          deltaX: number,
                          deltaY: number,
                          moveEvent: PointerEvent,
                        ): Rectangle => {
                          let snapped: { dx: number; dy: number; guides: SnapGuide[] } =
                              snapConfig && !(moveEvent.metaKey || moveEvent.ctrlKey)
                                ? snapResize(
                                    state,
                                    handle,
                                    deltaX,
                                    deltaY,
                                    snapConfig.lines,
                                    snapConfig.threshold,
                                  )
                                : {
                                    dx: deltaX,
                                    dy: deltaY,
                                    guides: [],
                                  },
                            newFrame: Rectangle = CanvasShapeX(
                              resizeRotatedRect(
                                state,
                                rotationDegrees,
                                handle,
                                snapped.dx,
                                snapped.dy,
                                {
                                  w: minSize,
                                  h: minSize,
                                },
                                {
                                  w: maxShapeSize,
                                  h: maxShapeSize,
                                },
                                !!imageSpec ||
                                  (moveEvent.shiftKey &&
                                    handle.x !== null &&
                                    handle.y !== null),
                              ),
                            ),
                            resizeGuides: SnapGuide[] = activeResizeGuides(
                              newFrame,
                              handle,
                              snapped.guides,
                            );
                          onSnapGuides?.(resizeGuides.length > 0 ? resizeGuides : null);
                          return newFrame;
                        },
                        state,
                        (): void => onSnapGuides?.(null),
                      );
                    }}
                    onRotateStart={grouped || lineSpec ? undefined : handleRotateStart}
                    angleLabel={
                      rotationAngleLabel !== null ? String(rotationAngleLabel) + "\xB0" : undefined
                    }
                  />
                </div>)}
              {lineSpec && !grouped && (<SelectionPoints
                  data-mega-chrome={"annotation-resize"}
                  data-testid={"mega-shape-ends-" + spec.id}
                  points={[
                    {
                      x: lineSpec.x - shapeBounds.x,
                      y: lineSpec.y - shapeBounds.y,
                    },
                    {
                      x: lineSpec.x2 - shapeBounds.x,
                      y: lineSpec.y2 - shapeBounds.y,
                    },
                  ]}
                  scale={viewportScale}
                  shape={"square"}
                  cursor={"crosshair"}
                  onPointDragStart={(
                    endIndex: number,
                    startEvent: ReactPointerEvent<HTMLElement>,
                  ): void => {
                    let isStartPoint: boolean = endIndex === 0,
                      [pointStartX, pointStartY]: [number, number] = isStartPoint
                        ? [lineSpec.x, lineSpec.y]
                        : [lineSpec.x2, lineSpec.y2],
                      oppositePoint: Point = isStartPoint
                        ? {
                            x: lineSpec.x2,
                            y: lineSpec.y2,
                          }
                        : {
                            x: lineSpec.x,
                            y: lineSpec.y,
                          };
                    beginResizeGesture(
                      startEvent,
                      "ann-resize",
                      (
                        deltaX: number,
                        deltaY: number,
                        moveEvent: PointerEvent,
                      ): { x: number; y: number } | { x2: number; y2: number } => {
                        let state: Point = {
                            x: pointStartX + deltaX,
                            y: pointStartY + deltaY,
                          },
                          nextPoint: Point = moveEvent.shiftKey
                            ? constrainLineAngle(oppositePoint, state)
                            : state;
                        return isStartPoint
                          ? {
                              x: Math.round(nextPoint.x),
                              y: Math.round(nextPoint.y),
                            }
                          : {
                              x2: Math.round(nextPoint.x),
                              y2: Math.round(nextPoint.y),
                            };
                      },
                      isStartPoint
                        ? {
                            x: pointStartX,
                            y: pointStartY,
                          }
                        : {
                            x2: pointStartX,
                            y2: pointStartY,
                          },
                    );
                  }}
                />)}
            </jsxCanvasAnnotationShapeStyle.Fragment>
          )}
        </ViewportScale>)}
    </div>
  );
}
export {
  CanvasShape,
  CanvasShapeX,
  reactCanvasShape,
  React as canvasShapeReact,
  reactDomCanvasShape,
  reactDomForAnchoredDesignProperties,
};
export function installCanvasShape(): () => void {
  return () => {
    CanvasShapeX = (rect: Rectangle): Rectangle => ({
      x: Math.round(rect.x),
      y: Math.round(rect.y),
      w: Math.round(rect.w),
      h: Math.round(rect.h),
    });
    reactCanvasShape = toModuleNamespace(
      load_react(),
      1,
    );
    reactDomCanvasShape = toModuleNamespace(
      load_react_dom(),
      1,
    );
    initializeNpm_usehooks_ts_p0();
    React = toModuleNamespace(
      load_react(),
      1,
    );
    reactDomForAnchoredDesignProperties = toModuleNamespace(
      load_react_dom(),
      1,
    );
    initializeNpm_usehooks_ts_p0();
    initializePlatformCdsIsland();
  };
}
