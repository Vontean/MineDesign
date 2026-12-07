import { CanvasAnchoredPopover } from "../chrome";
import { CanvasNote, type CanvasNoteSpec } from "../note";
import { CanvasObjectQuickActions } from "../../properties/annotation-quick-actions";
import { CanvasShape, type CanvasShapeObjectPress, type ShapeAnnotation } from "../shape";
import type { buildObjectPressHandlers } from "./press";
import { ConditionalPortal } from "../chrome";
import { CropDoesNotWorkWhileThisMessage } from "../../editor/geometry/flip-annotations";
import { EditingNoteQuickActions } from "../../properties/annotation-quick-actions";
import { MediaCropEditor } from "../../editor/media/crop-editor";
import { NoteQuickActions } from "../../properties/annotation-quick-actions";
import { PickerRuntimeScriptTAppAccentConfig } from "../../editor/picker/runtime-script";
import { minImageDimension as minCropFrameSize } from "../../platform/file-content";
import { PositionedSelectionQuickActions } from "../chrome";
import { selectionQuickActionsProps, type CrossFileSelection, type QuickActionSelectionProps, type SelectionQuickActionSeed, type SelectionQuickActionsProps, type SelectionTextEdit } from "../../properties/selection-quick-actions";
import type { QuickActionAnnotation } from "../../properties/annotation-quick-actions";
import type { ReactElement, ReactNode } from "react";
import { SessionStrip } from "../../editor/session-strip/session-strip";
import { ViewportScale } from "../viewport-store";
import { canvasTouchDragThresholdPixels } from "../interaction-geometry";
import { handleQuickActionsArrowKeys } from "../quick-action-keys";
import { imageFlipCss } from "../../editor/geometry/flip-annotations";
import { isShapeAnnotation } from "../../platform/file-content";
import { sortArtboardsByProximity, toggleDesignNoteBoard } from "../../platform/design-notes";
import { jsx_Nn } from "../interaction-geometry";
import { rotatedAnnotationBounds } from "../../platform/file-content";
import { supportsClickPlacement } from "../../editor/tools";
import { uiMessage } from "@minedesign/contracts/ui-messages";
import { updateAnnotationCrop } from "../../platform/file-content";
import { updateAnnotationTextStyle } from "../../platform/file-content";
import { updateShapeColor } from "../../platform/file-content";
import type { AnnotationCrop, Artboard, CanvasAnnotation } from "../../contracts/canvas";
import type { DesignNoteSpec } from "../../platform/design-notes";
import type { DragNote } from "../../contracts/interaction-layer";
import type { Rectangle, Size } from "../../contracts/geometry";
import type { SnapGuide } from "../../editor/geometry/snapping";
import type { CropAnnotation, CropSession } from "./image-crop";

/** 清单里的批注：恢复产物可能带契约之外的字段。 */
type LayerAnnotation = Omit<CanvasAnnotation, "kind"> & {
  kind?: string;
  w?: number;
  h?: number;
  maxH?: number;
  text?: string;
  css?: Record<string, unknown>;
  video?: unknown;
  spec?: unknown;
  [key: string]: unknown;
};

/** 渲染后的画布对象条目。 */
interface RenderedObject {
  under: boolean;
  node: ReactElement;
}

/** 便签尺寸记录。 */
interface NoteSize {
  w: number;
  h: number;
}

/** 渲染画布对象层的依赖。 */
interface RenderCanvasObjectsDeps {
  readonly armedTool: string | null | undefined;
  readonly cropAnnotationFrame: (session: CropSession) => Rectangle | null;
  readonly beginImageCrop: (id: string) => void;
  readonly trackPointerGesture: (kind: string, buttonMask?: number) => void;
  readonly updateAnnotation: (id: string, updater: (annotation: LayerAnnotation) => LayerAnnotation, updateMeta: boolean) => void;
  readonly buildSnapReferenceLines: (scope: { files: ReadonlySet<string>; notes: ReadonlySet<string> }) => SnapGuide[];
  readonly registerTransformTarget: (element: HTMLElement | null) => void;
  readonly buildObjectPressHandlersBound: (note: DragNote) => ReturnType<typeof buildObjectPressHandlers>;
  readonly enterVectorEdit: (id: string) => void;
  readonly isAnnotationUnder: (source: LayerAnnotation) => boolean;
  readonly camera: { get(): { scale: number } };
  readonly entry: { scale: number };
  readonly manifest: { artboards: Artboard[]; annotations?: LayerAnnotation[] };
  readonly selectedNotes: ReadonlySet<string>;
  readonly setMeasuredNoteSizes: (updater: (sizes: Record<string, NoteSize>) => Record<string, NoteSize>) => void;
  readonly setQuickActionsState: (updater: (editingId: string | null) => string | null) => void;
  readonly cropSession: CropSession | null;
  readonly forceRender: () => void;
  readonly isCanvasInert: boolean;
  readonly trackGesture: (kind: string, isActive: boolean) => void;
  readonly canEditCanvas: boolean;
  readonly resolvePreviewUrl: (source: unknown) => string | null | undefined;
  readonly isMultiSelection: boolean;
  readonly usesCameraPortal: boolean;
  readonly chromePortalHost: HTMLElement | null;
  readonly objectsPortalHost: HTMLElement | null;
  readonly singleSelectedNoteId: string | null;
  readonly setSnapGuides: (guides: SnapGuide[] | null) => void;
}

/** 渲染画布对象层时运行：为每个批注渲染形状或便签组件，接上选中、按下、裁剪、吸附参考线、矢量编辑与文字编辑等回调。 */
export function renderCanvasObjects(deps: RenderCanvasObjectsDeps): ReactNode {
              let renderedObjects: RenderedObject[] = (deps.manifest.annotations ?? []).map(
                (source: LayerAnnotation): RenderedObject => {
                  let objectView: ReactElement = isShapeAnnotation(
                    source,
                  )
                    ? (() => {
                        // 外层 isShapeAnnotation 已确认 source 是形状批注，裁剪后的结果仍是形状批注。
                        const ShapeView = CanvasShape;
                        const shapeProps = {
                          // 断言依据：isShapeAnnotation 已筛出形状与线条标注。
                          spec: (deps.cropSession?.id === source.id &&
                            source.kind === "image"
                              ? updateAnnotationCrop(
                                  {
                                    ...source,
                                    ...deps.cropAnnotationFrame(deps.cropSession),
                                  },
                                  deps.cropSession.live,
                                )
                              : source) as ShapeAnnotation,
                          cropping: deps.cropSession?.id === source.id,
                          onCropStart: (): void => deps.beginImageCrop(source.id),
                          onPictureLoad: deps.forceRender,
                          scale: deps.entry.scale,
                          editing: deps.canEditCanvas,
                          inert:
                            supportsClickPlacement(deps.armedTool) ||
                            deps.armedTool === "draw",
                          commenting: deps.isCanvasInert,
                          selected: deps.selectedNotes.has(source.id),
                          grouped: deps.isMultiSelection,
                          // 画布对象按下处理器只读取批注的 id 与几何。
                          objectPress: deps.buildObjectPressHandlersBound(source as DragNote),
                          onChange: (
                            patch?: unknown,
                            updateOptions?: unknown,
                          ): void =>
                            deps.updateAnnotation(
                              source.id,
                              (annotation: LayerAnnotation): LayerAnnotation =>
                                isShapeAnnotation(annotation)
                                  ? {
                                      ...annotation,
                                      // 形状组件回传的补丁在运行期是对象。
                                      ...patch as object,
                                    }
                                  : annotation,
                              // 写回选项在运行期是布尔值。
                              updateOptions as boolean,
                            ),
                          onGesture: deps.trackGesture,
                          armWindowGestureEnd: deps.trackPointerGesture,
                          resolveImageSrc: deps.resolvePreviewUrl,
                          snapLines: (): { lines: SnapGuide[]; threshold: number } => ({
                            // 运行时 buildSnapReferenceLines 自己把 notes 转成集合，缺省的 files 视为空。
                            lines: deps.buildSnapReferenceLines({
                              notes: [source.id],
                            // 运行时函数自行把 notes 转成集合，缺省的 files 视为空。
                            } as never),
                            threshold:
                              canvasTouchDragThresholdPixels /
                              deps.camera.get().scale,
                          }),
                          onSnapGuides: deps.setSnapGuides,
                          vectorEdit: deps.armedTool === "vector",
                          onEditPoints:
                            source.kind === "pen"
                              ? (): void => deps.enterVectorEdit(source.id)
                              : undefined,
                        } as const;
                        const shapeKey = source.id;
                        return <ShapeView key={shapeKey} {...shapeProps} />;
                      })()
                    : (() => {
                        const NoteView = CanvasNote;
                        const isDesignNoteSpec = source.kind === undefined && source.spec !== undefined;
                        const pageBoards = isDesignNoteSpec
                          ? sortArtboardsByProximity(
                              {
                                x: source.x ?? 0,
                                y: source.y ?? 0,
                                w: source.w ?? 240,
                                h: source.maxH ?? 120,
                              },
                              (deps.manifest.artboards ?? []).filter((board: Artboard) => !board.frameless),
                            )
                          : [];
                        // 设计便签的 spec 在运行期是 DesignNoteSpec；普通标注没有该字段。
                        const linkedSet = new Set<string>(Array.isArray((source.spec as DesignNoteSpec | undefined)?.boards) ? (source.spec as DesignNoteSpec).boards : []);
                        const linkableBoards = pageBoards.map((board: Artboard) => ({
                          file: board.file,
                          title: board.title || board.file.replace(/\.dc\.html$/, ""),
                          linked: linkedSet.has(board.file),
                        }));
                        const boardTitles = new Map(linkableBoards.map((board: { file: string; title: string }) => [board.file, board.title]));
                        // 设计便签的 spec 在运行期是 DesignNoteSpec；普通标注没有该字段。
                        const linkedBoards = Array.isArray((source.spec as DesignNoteSpec | undefined)?.boards)
                          // 上一行已确认 spec 是 DesignNoteSpec。
                          ? (source.spec as DesignNoteSpec).boards
                              .filter((file: string) => boardTitles.has(file))
                              .map((file: string) => ({ file, title: boardTitles.get(file) }))
                          : [];
                        // 便签分支只处理文字标注，运行时带 id/坐标/宽度与文本。
                        const noteProps = {
                          spec: source as CanvasNoteSpec,
                          linkedBoards,
                          linkableBoards,
                          onToggleBoard: isDesignNoteSpec
                            ? (file: string) =>
                                deps.updateAnnotation(
                                  source.id,
                                  (annotation: LayerAnnotation): LayerAnnotation =>
                                    annotation?.spec === undefined
                                      ? annotation
                                      // 去掉 spec 的分支已排除没有 spec 的批注。
                                      : { ...annotation, spec: toggleDesignNoteBoard(annotation.spec as DesignNoteSpec, file) },
                                  true,
                                )
                            : undefined,
                          editing: deps.canEditCanvas,
                          commenting: deps.isCanvasInert,
                          selected: deps.selectedNotes.has(source.id),
                          grouped: deps.isMultiSelection,
                          // 画布对象按下处理器只读取批注的 id 与几何。
                          objectPress: deps.buildObjectPressHandlersBound(source as DragNote),
                          onChange: (
                            patch?: unknown,
                            updateOptions?: unknown,
                          ): void =>
                            deps.updateAnnotation(
                              source.id,
                              (annotation: LayerAnnotation): LayerAnnotation =>
                                isShapeAnnotation(annotation)
                                  ? annotation
                                  : {
                                      ...annotation,
                                      // 形状组件回传的补丁在运行期是对象。
                                      ...patch as object,
                                    },
                              // 写回选项在运行期是布尔值。
                              updateOptions as boolean,
                            ),
                          onGesture: deps.trackGesture,
                          armWindowGestureEnd: deps.trackPointerGesture,
                          snapLines: (): { lines: SnapGuide[]; threshold: number } => ({
                            // 运行时 buildSnapReferenceLines 自己把 notes 转成集合，缺省的 files 视为空。
                            lines: deps.buildSnapReferenceLines({
                              notes: [source.id],
                            // 运行时函数自行把 notes 转成集合，缺省的 files 视为空。
                            } as never),
                            threshold:
                              canvasTouchDragThresholdPixels /
                              deps.camera.get().scale,
                          }),
                          onSnapGuides: deps.setSnapGuides,
                          onTextEditing: (isEditing?: boolean): void =>
                            deps.setQuickActionsState(
                              (currentEditingId: string | null): string | null =>
                                isEditing
                                  ? source.id
                                  : currentEditingId === source.id
                                    ? null
                                    : currentEditingId,
                            ),
                          autoEdit:
                            source.text === "" && deps.singleSelectedNoteId === source.id,
                          onMeasure: (size: NoteSize): void =>
                            deps.setMeasuredNoteSizes(
                              (sizesById: Record<string, NoteSize>): Record<string, NoteSize> =>
                                sizesById[source.id]?.w === size.w &&
                                sizesById[source.id]?.h === size.h
                                  ? sizesById
                                  : {
                                      ...sizesById,
                                      [source.id]: size,
                                    },
                            ),
                        } as const;
                        const noteKey = source.id;
                        return <NoteView key={noteKey} {...noteProps} />;
                      })();
                  return {
                    under: deps.isAnnotationUnder(source),
                    node: deps.usesCameraPortal
                      ? (() => {
                          const WrapperTag = "div";
                          const wrapperProps = {
                            ref: deps.registerTransformTarget,
                            className: "absolute left-0 top-0 h-0 w-0",
                            style: {
                              transformOrigin: "0 0",
                            },
                            children: objectView,
                          } as const;
                          const wrapperKey = source.id;
                          return <WrapperTag key={wrapperKey} {...wrapperProps} />;
                        })()
                      : objectView,
                  };
                },
              );
              return deps.usesCameraPortal ? (
                <jsx_Nn.Fragment>
                  <ConditionalPortal on={true} to={deps.objectsPortalHost}>
                    {renderedObjects
                      .filter((entry: RenderedObject): boolean => entry.under)
                      .map((entry: RenderedObject): ReactElement => entry.node)}
                  </ConditionalPortal>
                  <ConditionalPortal on={true} to={deps.chromePortalHost}>
                    {renderedObjects
                      .filter((entry: RenderedObject): boolean => !entry.under)
                      .map((entry: RenderedObject): ReactElement => entry.node)}
                  </ConditionalPortal>
                </jsx_Nn.Fragment>
              ) : (
                renderedObjects.map((entry: RenderedObject): ReactElement => entry.node)
              );
             }

/** 图片裁剪编辑器依赖。 */
interface RenderImageCropEditorDeps {
  readonly cropAnnotationFrame: (session: CropSession) => Rectangle | null;
  readonly trackPointerGesture: (kind: string, buttonMask?: number) => void;
  readonly wrapInCameraPortal: (key: string, children: ReactElement) => ReactNode;
  readonly cropSession: CropSession;
  readonly setCropSession: (updater: (cropState: CropSession | null) => CropSession | null) => void;
  readonly finishImageCrop: (shouldCommit?: boolean) => void;
  readonly cropAnnotation: CropAnnotation;
  readonly trackGesture: (kind: string, isActive: boolean) => void;
  readonly resolvePreviewUrl: (source: unknown) => string | null | undefined;
}

/** 图片形状进入裁剪时运行：在图片上方渲染裁剪编辑器，换算画框位置与旋转并支持吸附，完成或实时变化时更新形状的裁剪数据。 */
export function renderImageCropEditor(deps: RenderImageCropEditorDeps): ReactNode {
              // 进入裁剪编辑器时标注已带完整几何。
              let cropRect: Rectangle = deps.cropAnnotationFrame(deps.cropSession) ?? (deps.cropAnnotation as CropAnnotation & Rectangle);
              return deps.wrapInCameraPortal(
                "crop",
                <div
                  data-mega-chrome={"crop"}
                  data-testid={"mega-crop"}
                  className={"pointer-events-none absolute z-30"}
                  style={{
                    ...PickerRuntimeScriptTAppAccentConfig,
                    left: cropRect.x,
                    top: cropRect.y,
                    width: cropRect.w,
                    height: cropRect.h,
                    transform: deps.cropSession.rot
                      ? "rotate(" + String(deps.cropSession.rot) + "deg)"
                      : undefined,
                  }}
                >
                  <div
                    className={"absolute"}
                    style={{
                      left: deps.cropSession.edge.l,
                      top: deps.cropSession.edge.t,
                      width: deps.cropSession.local.w,
                      height: deps.cropSession.local.h,
                    }}
                  >
                    <ViewportScale>
                      {(viewportScale: number): ReactElement => (
                        <MediaCropEditor
                          frame={{
                            w: deps.cropSession.local.w,
                            h: deps.cropSession.local.h,
                          }}
                          natural={deps.cropSession.natural}
                          crop={deps.cropSession.live}
                          scale={viewportScale}
                          rotation={(deps.cropSession.rot * Math.PI) / 180}
                          // 未解析到预览地址时与 null 等价。
                          src={deps.resolvePreviewUrl(deps.cropAnnotation.src) as string | null}
                          onLive={(liveCrop: AnnotationCrop): void =>
                            deps.setCropSession(
                              (cropState: CropSession | null): CropSession | null =>
                                cropState && {
                                  ...cropState,
                                  live: liveCrop,
                                },
                            )
                          }
                          minFrame={minCropFrameSize}
                          snapFrame={(frame: Rectangle): Rectangle => {
                            let [left, top, right, bottom]: [number, number, number, number] = [
                              Math.round(frame.x),
                              Math.round(frame.y),
                              Math.round(frame.x + frame.w),
                              Math.round(frame.y + frame.h),
                            ];
                            return {
                              x: left,
                              y: top,
                              w: Math.max(
                                minCropFrameSize,
                                right - left,
                              ),
                              h: Math.max(
                                minCropFrameSize,
                                bottom - top,
                              ),
                            };
                          }}
                          onFrame={(frameChange: { crop: AnnotationCrop; frame: Rectangle }): void =>
                            deps.setCropSession(
                              (cropState: CropSession | null): CropSession | null =>
                                cropState && {
                                  ...cropState,
                                  live: frameChange.crop,
                                  local: frameChange.frame,
                                },
                            )
                          }
                          onDone={deps.finishImageCrop}
                          onGesture={(isGesturing: boolean): void => {
                            deps.trackGesture("crop", isGesturing);
                            isGesturing && deps.trackPointerGesture("crop");
                          }}
                        />
                      )}
                    </ViewportScale>
                  </div>
                </div>,
              );
             }

/** 便签文字样式输入。 */
interface TextStyleInput {
  kind?: "note" | "title1";
  size?: number;
  bold?: boolean;
  italic?: boolean;
  color?: string;
  fill?: string;
}

/** 批注快捷操作依赖。 */
interface RenderAnnotationQuickActionsDeps {
  readonly findPictureElements: (id: string) => unknown;
  readonly beginImageCrop: (id: string) => void;
  readonly updateAnnotation: (id: string, updater: (annotation: LayerAnnotation) => LayerAnnotation, updateMeta: boolean) => void;
  readonly getAnnotationBox: (annotation: LayerAnnotation) => Rectangle;
  readonly manifest: { annotations?: LayerAnnotation[] };
  readonly onAnnotationCss: ((id: string, css: ReadonlyArray<{ prop: string; value: string | null }>, isLive?: boolean) => void) | null;
  readonly onDeleteAnnotation: ((id: string) => void) | undefined;
  readonly onOpenPropsPanel: (() => void) | undefined;
  readonly onReplaceAnnotationMedia: ((id: string, media: File) => void) | null;
  readonly quickActionsState: string | null;
  readonly cropSession: CropSession | null;
  readonly finishImageCrop: (shouldCommit?: boolean) => void;
  readonly inspectorPosture: string;
  readonly openPropsPanel: () => void;
  readonly isInspectorSheet: boolean;
  readonly canEditCanvas: boolean;
  readonly resolvePreviewUrl: (source: unknown) => string | null | undefined;
  readonly isPhoneCanvas: boolean;
  readonly singleSelectedNoteId: string | null;
  readonly composeNoteComment: ((id: string, payload: HTMLElement) => void) | null;
}

/** 选中单个批注且未处于绘制或放置工具时运行：在其旁渲染快捷操作条（形状的改色、删除、评论、裁剪、替换媒体、打开属性，或便签的文字样式操作）。 */
export function renderAnnotationQuickActions(deps: RenderAnnotationQuickActionsDeps): ReactElement | null {
            // 选中批注在渲染前已带 kind 等字段。
            let annotation: LayerAnnotation & QuickActionAnnotation | undefined = (deps.manifest.annotations ?? []).find(
              (candidate: LayerAnnotation): boolean => candidate.id === deps.singleSelectedNoteId,
            // 选中批注在渲染前已带 kind 等字段。
            ) as (LayerAnnotation & QuickActionAnnotation) | undefined;
            if (!annotation) return null;
            let isEditingText: boolean = deps.quickActionsState === annotation.id;
            if (isEditingText && annotation.kind === "title1") return null;
            let annotationBounds: Rectangle = rotatedAnnotationBounds(
                annotation,
                deps.getAnnotationBox(annotation),
              ),
              restyleNote: (textStyle?: TextStyleInput) => void = (textStyle?: TextStyleInput): void =>
                deps.updateAnnotation(
                  annotation.id,
                  (currentAnnotation: LayerAnnotation): LayerAnnotation =>
                    isShapeAnnotation(currentAnnotation)
                      ? currentAnnotation
                      // 便签标注写回只改文字样式，形状仍是清单里的那条。
                     // 便签标注的 video/css 字段形状比宽松清单窄，写回时字段集合不变。
                     : updateAnnotationTextStyle(currentAnnotation as LayerAnnotation & { video?: string; css?: Record<string, string | undefined>; spec?: DesignNoteSpec }, textStyle!) as LayerAnnotation,
                  true,
                );
            return (
              <CanvasAnchoredPopover
                x={annotationBounds.x + annotationBounds.w / 2}
                y={annotationBounds.y}
                belowSheet={deps.inspectorPosture === "sheet"}
              >
                {(anchorPosition: unknown): ReactElement => (
                  <SessionStrip
                    data-testid={"mega-note-strip"}
                    data-mega-selection-strip={""}
                    aria-label={
                      isShapeAnnotation(annotation) ? (uiMessage("canvas.interactionLayer.shapeActions")) : (uiMessage("canvas.interactionLayer.noteActions"))
                    }
                    surface={"popover"}
                    wrap={deps.isInspectorSheet}
                    onKeyDown={handleQuickActionsArrowKeys}
                  >
                    {isShapeAnnotation(annotation) ? ((() => {
                          const _Component8 =
                            CanvasObjectQuickActions;
                          const _props8 = {
                            spec: annotation,
                            onRecolor: (color?: unknown): void =>
                              deps.updateAnnotation(
                                annotation.id,
                                (currentAnnotation: LayerAnnotation): LayerAnnotation =>
                                  isShapeAnnotation(currentAnnotation)
                                    ? updateShapeColor(
                                        // 形状标注在运行期就是 CanvasAnnotation。
                                        currentAnnotation as LayerAnnotation & CanvasAnnotation,
                                        color,
                                      )
                                    : currentAnnotation,
                                true,
                              ),
                            onDelete: (): void =>
                              deps.onDeleteAnnotation?.(annotation.id),
                            // 评论锚点运行时是 HTMLElement；null 与 undefined 都表示没有评论动作。
                            onComment:
                              (deps.composeNoteComment &&
                                ((commentPayload: Element): void =>
                                  deps.composeNoteComment!(annotation.id, commentPayload as HTMLElement))) as ((anchor: Element) => void) | undefined,
                            cropping: deps.cropSession?.id === annotation.id,
                            onCrop:
                              annotation.kind === "image"
                                ? (): void =>
                                    deps.cropSession
                                      ? deps.finishImageCrop(true)
                                      : deps.beginImageCrop(annotation.id)
                                : undefined,
                            cropReason:
                              annotation.kind !== "image" || deps.cropSession
                                ? undefined
                                : deps.findPictureElements(annotation.id)
                                  ? imageFlipCss(annotation)
                                    ? CropDoesNotWorkWhileThisMessage()
                                    : undefined
                                  : uiMessage("canvas.interactionLayer.thisPictureHasNotLoaded"),
                            clip:
                              annotation.kind === "image" &&
                              annotation.video !== undefined &&
                              deps.onAnnotationCss &&
                              deps.onReplaceAnnotationMedia
                                ? {
                                    src: deps.resolvePreviewUrl(annotation.src) ?? undefined,
                                    // 上面的条件已保证两个回调都存在。
                                    onCss: (
                                      cssPatch: ReadonlyArray<{ prop: string; value: string | null }>,
                                      cssOptions?: boolean,
                                    ): void =>
                                      deps.onAnnotationCss!(
                                        annotation.id,
                                        cssPatch,
                                        cssOptions,
                                      ),
                                    onReplace: (replacementMedia: File): void =>
                                      deps.onReplaceAnnotationMedia!(
                                        annotation.id,
                                        replacementMedia,
                                      ),
                                    onOpenProps:
                                      deps.isPhoneCanvas && !deps.canEditCanvas
                                        ? undefined
                                        : (): void => {
                                            deps.onOpenPropsPanel?.();
                                            deps.openPropsPanel();
                                          },
                                  }
                                : undefined,
                          } as const;
                          const _key8 =
                            annotation.id +
                            "@" +
                            [anchorPosition, annotationBounds.x, annotationBounds.y, annotationBounds.w].join(
                              ",",
                            );
                          return <_Component8 key={_key8} {..._props8} />;
                        })()) : (isEditingText ? ((() => {
                            const EditingNoteActionsView =
                              EditingNoteQuickActions;
                            const editingNoteProps = {
                              spec: annotation,
                              onRestyle: restyleNote,
                              // 评论锚点运行时是 HTMLElement；null 与 undefined 都表示没有评论动作。
                              onComment:
                                (deps.composeNoteComment &&
                                  ((commentPayload: Element): void =>
                                    deps.composeNoteComment!(annotation.id, commentPayload as HTMLElement))) as ((anchor: Element) => void) | undefined,
                            } as const;
                            const editingNoteKey =
                              annotation.id +
                              "@" +
                              [
                                anchorPosition,
                                annotation.x,
                                annotation.y,
                                annotation.w,
                              ].join(",");
                            return <EditingNoteActionsView key={editingNoteKey} {...editingNoteProps} />;
                          })()) : ((() => {
                            const NoteActionsView = NoteQuickActions;
                            const noteActionsProps = {
                              spec: annotation,
                              onRestyle: restyleNote,
                              onDelete: (): void =>
                                deps.onDeleteAnnotation?.(annotation.id),
                              // 评论锚点运行时是 HTMLElement；null 与 undefined 都表示没有评论动作。
                              onComment:
                                (deps.composeNoteComment &&
                                  ((commentPayload: Element): void =>
                                    deps.composeNoteComment!(annotation.id, commentPayload as HTMLElement))) as ((anchor: Element) => void) | undefined,
                            } as const;
                            const noteActionsKey =
                              annotation.id +
                              "@" +
                              [
                                anchorPosition,
                                annotation.x,
                                annotation.y,
                                annotation.w,
                              ].join(",");
                            return <NoteActionsView key={noteActionsKey} {...noteActionsProps} />;
                          })()))}
                  </SessionStrip>
                )}
              </CanvasAnchoredPopover>
            );
           }

/** 快捷操作条定位所需的画布选区。 */
interface QuickActionElementSelection {
  readonly file: string;
  readonly rect: Rectangle;
  readonly part?: string;
  readonly identity: string;
}

/** 画布快捷操作条需要的数据与操作。 */
interface SelectionQuickActionsRenderDeps {
  crossFile?: CrossFileSelection | null;
  elementSelection: QuickActionElementSelection;
  manifest: { readonly artboards: Artboard[] };
  quickProps?: QuickActionSelectionProps | null;
  seed?: SelectionQuickActionSeed | null;
  textEditState?: SelectionTextEdit | null;
  inspectorPosture: string;
  hasTouchToolbar?: boolean;
  openPropsPanel(): void;
  applyQuickProps: SelectionQuickActionsProps["onApply"];
  handleQuickGesture: SelectionQuickActionsProps["onGesture"];
  handleTextFormat(verb: string): void;
  editQuickText(): void;
  replaceQuickImage?(): void;
  cropQuickImage?(): void;
  replaceQuickVideo?(): void;
  isInspectorSheet?: boolean;
  findQuickVideo?(): Element | null;
  linkQuickElement?(href: string | null): void;
  composeElementCommentLatest(anchor: Element): void;
  composeElementComment?: unknown;
}

/** 选中画板内元素且需要显示快捷操作时运行：在选中区域旁渲染快捷操作条（编辑文字、替换图片或视频、裁剪、链接、格式、评论、打开属性等）。 */
export function renderSelectionQuickActions(deps: SelectionQuickActionsRenderDeps): ReactElement | null {
             let artboard = deps.manifest.artboards.find(
              (candidate) =>
                candidate.file === deps.elementSelection.file,
             );
             if (!artboard) return null;
             let rect = deps.elementSelection.rect,
              anchorX: number = Math.max(
                0,
                Math.min(artboard.w, rect.x + rect.w / 2),
              ),
              anchorY: number = Math.max(0, Math.min(artboard.h, rect.y));
             return (
              <CanvasAnchoredPopover
                x={artboard.x + anchorX}
                y={artboard.y + anchorY}
                belowSheet={deps.inspectorPosture === "sheet"}
              >
                {(anchorPosition: unknown): ReactElement => (
                  <SessionStrip
                    data-mega-selection-strip={""}
                    aria-label={uiMessage("canvas.interactionLayer.selectionActions")}
                    surface={"popover"}
                    wrap={deps.isInspectorSheet}
                    onKeyDown={handleQuickActionsArrowKeys}
                  >
                    {(() => {
                      const SelectionActionsView =
                        PositionedSelectionQuickActions;
                      const selectionActionsProps = selectionQuickActionsProps({
                        anchorPosition,
                        quickProps: deps.quickProps,
                        part: deps.elementSelection.part,
                        seed: deps.seed,
                        editQuickText: deps.editQuickText,
                        crossFile: deps.crossFile,
                        openPropsPanel: deps.openPropsPanel,
                        applyQuickProps: deps.applyQuickProps,
                        handleQuickGesture: deps.handleQuickGesture,
                        textEditState: deps.textEditState,
                        replaceQuickImage: deps.replaceQuickImage,
                        cropQuickImage: deps.cropQuickImage,
                        replaceQuickVideo: deps.replaceQuickVideo,
                        findQuickVideo: deps.findQuickVideo,
                        linkQuickElement: deps.linkQuickElement,
                        hasTouchToolbar: deps.hasTouchToolbar,
                        isInspectorSheet: deps.isInspectorSheet,
                        handleTextFormat: deps.handleTextFormat,
                        composeElementComment: deps.composeElementComment,
                        composeElementCommentLatest: deps.composeElementCommentLatest,
                      });
                      const selectionActionsKey = deps.elementSelection.identity;
                      return <SelectionActionsView key={selectionActionsKey} {...selectionActionsProps} />;
                    })()}
                  </SessionStrip>
                )}
              </CanvasAnchoredPopover>
             );
           }
