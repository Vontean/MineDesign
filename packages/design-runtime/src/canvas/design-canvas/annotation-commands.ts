import { uiMessage } from "@minedesign/contracts/ui-messages";
import {
  noteDeletedMessage as noteDeleted,
  shapeDeletedMessage as shapeDeleted,
  pictureDeletedMessage as imageDeleted,
  videoDeletedMessage as videoDeleted,
} from "../../editor/accessibility/announcements";
import { reactChromeTheme as React } from "../../editor/chrome/theme";
import {
  boardSelectionItems,
  emptyCanvasSelection,
  selectionFromBoards,
} from "../../editor/selection/canvas-selection";
import {
  annotationKindCategory,
  annotationLineEndpoints,
  createAnnotationId,
  isShapeAnnotation,
  defaultTextAnnotationWidth as defaultNoteWidth,
  minShapeDimension,
  maxAnnotations as annotationLimit,
  maxCanvasItemDimension as maxShapeDimension,
  PlatformFileContentRectOvalLineConfig as defaultShapeDimensions,
  PlatformFileContentSMLConfig as textSizes,
} from "../../platform/file-content";
import { getNoteVariant, setNoteVariant } from "../../editor/note-variant";
import type { PenAnnotation } from "../../contracts/canvas";
import type { CanvasSelection, BoardSelection } from "../../editor/selection/canvas-selection";
import type { CanvasManifest } from "../manifest-history";

type Ref<T> = { current: T };

/** addAnnotation 的可选项：bound 关联一次绑定操作，quiet 与 keepTool 决定提示与工具。 */
interface AddAnnotationOptions {
  bound?: unknown;
  quiet?: boolean;
  keepTool?: boolean;
}

/** 一条标注历史步骤；索引由记录清单历史的实现补齐。 */
interface AnnotationHistoryEntry {
  kind: "ann-add" | "ann-delete";
  spec: { id: string; [key: string]: unknown };
  index?: number;
}

interface CanvasAnnotationCommandOptions {
  documentStateRef: Ref<CanvasManifest>;
  persistCanvasState(manifest: CanvasManifest): void;
  supportsLoadState: boolean;
  savePageSelection(): { page?: string };
  recordHistory(step: AnnotationHistoryEntry, bound?: unknown): void;
  finishBoundOperationRef: Ref<Map<unknown, () => void>>;
  boundSelectionsRef: Ref<Map<unknown, BoardSelection>>;
  selectDefaultTool(): void;
  reportRejection(message: string): void;
  abandonSelectionGesture(): void;
  clearFrameSelection(): void;
  setSelection(selection: CanvasSelection): void;
  announce(message: string): void;
}

interface CanvasAnnotationCommands {
  addAnnotationAtPoint(x: unknown, y: unknown): void;
  // addAnnotation 返回新说明的 id；drop 侧按 id 读取（原先按说明对象声明，属既有声明与实现不符）。
  addAnnotationRef: Ref<(annotation: object, options?: AddAnnotationOptions) => string | null>;
  addPenAnnotation(stroke: unknown): void;
  addShape(kind: unknown, geometry: unknown, context: unknown): void;
  deleteAnnotation(id: unknown, boundId?: unknown): boolean;
  duplicateAnnotation(id: string, x: number, y: number, boundId?: unknown, quiet?: boolean): boolean;
}

export function useCanvasAnnotationCommands({
  documentStateRef,
  persistCanvasState,
  supportsLoadState,
  savePageSelection,
  recordHistory,
  finishBoundOperationRef,
  boundSelectionsRef,
  selectDefaultTool,
  reportRejection,
  abandonSelectionGesture,
  clearFrameSelection,
  setSelection,
  announce,
}: CanvasAnnotationCommandOptions): CanvasAnnotationCommands {
  const { useCallback, useRef } = React;

  const addAnnotation: (annotation: object, options?: AddAnnotationOptions) => string | null = useCallback(
    (annotation: object, options: AddAnnotationOptions = {}) => {
      const annotations = documentStateRef.current.annotations ?? [];
      if (annotations.length >= annotationLimit) {
        reportRejection(
          uiMessage("canvas.designCanvas.thisCanvasIsAtIts2") +
            String(annotationLimit) +
            ").",
        );
        if (!options.quiet) selectDefaultTool();
        if (options.bound !== undefined) {
          finishBoundOperationRef.current.get(options.bound)?.();
        }
        return null;
      }

      const item = {
        ...annotation,
        id: createAnnotationId(
          annotations,
          supportsLoadState,
          // 运行时保证：各调用点给出的标注草稿都带可选 kind 字段。
          annotationKindCategory(annotation as Parameters<typeof annotationKindCategory>[0]),
        ),
      };
      recordHistory({ kind: "ann-add", spec: item }, options.bound);
      persistCanvasState({
        ...documentStateRef.current,
        annotations: [...annotations, item],
      });
      if (!options.quiet) {
        abandonSelectionGesture();
        clearFrameSelection();
        setSelection(
          options.keepTool
            ? emptyCanvasSelection
            : selectionFromBoards(boardSelectionItems({ note: item.id })),
        );
        if (!options.keepTool) selectDefaultTool();
      }
      return item.id;
    },
    [persistCanvasState, clearFrameSelection, reportRejection, abandonSelectionGesture],
  );
  const addAnnotationRef: Ref<(annotation: object, options?: AddAnnotationOptions) => string | null> = useRef(addAnnotation);
  addAnnotationRef.current = addAnnotation;

  const addAnnotationAtPoint: (x: unknown, y: unknown) => void = useCallback(
    (x: unknown, y: unknown) => {
      addAnnotation({
        // 运行时保证：interaction-layer 在画布内放置说明时传入数字坐标。
        x: Math.round(x as number),
        y: Math.round(y as number),
        w: defaultNoteWidth,
        text: "",
        // 设计说明：跟随明暗文档主题，不写便签填色，先不关联画板，在属性面板里设置
        ...(getNoteVariant() === "spec" ? { spec: { boards: [] } } : {}),
        ...savePageSelection(),
      });
      // 放下一条后回到普通便签，按 N 仍是便签
      setNoteVariant("note");
    },
    [addAnnotation],
  );

  const duplicateAnnotation: (id: string, x: number, y: number, boundId?: unknown, quiet?: boolean) => boolean = useCallback(
    (id: string, x: number, y: number, boundId?: unknown, quiet = false) => {
      const trackSelection = quiet && boundId !== undefined;
      const source = (documentStateRef.current.annotations ?? []).find(
        (item) => item.id === id,
      );
      if (!source) {
        if (trackSelection) {
          boundSelectionsRef.current.set(boundId, {
            files: new Set(),
            notes: new Set(),
          });
        }
        if (boundId !== undefined) finishBoundOperationRef.current.get(boundId)?.();
        return false;
      }

      const { id: sourceId, ...annotation } = source;
      const left = Math.round(x);
      const top = Math.round(y);
      // 运行时保证：line/arrow 标注都带 x/y/x2/y2 数字坐标。
      const endpoints = annotation.kind === "line" || annotation.kind === "arrow"
        ? { x2: (annotation.x2 as number) + left - (annotation.x as number), y2: (annotation.y2 as number) + top - (annotation.y as number) }
        : {};
      const newId = addAnnotation(
        { ...annotation, x: left, y: top, ...endpoints },
        { bound: boundId, quiet: trackSelection },
      );
      if (trackSelection) {
        boundSelectionsRef.current.set(boundId, {
          files: new Set(),
          notes: new Set(newId !== null ? [newId] : []),
        });
      }
      return newId !== null;
    },
    [addAnnotation],
  );

  const addShape: (kind: unknown, geometry: unknown, context: unknown) => void = useCallback(
    (kind: unknown, geometry: unknown, context: unknown) => {
      selectDefaultTool();
      const savedPageSelection = savePageSelection();
      if (kind === "text") {
        // 运行时保证：interaction-layer 在文本工具下传入矩形落点。
        addAnnotation({
          kind: "title1",
          size: textSizes.m,
          bold: false,
          x: (geometry as { x: number }).x,
          y: (geometry as { y: number }).y,
          w: defaultNoteWidth,
          text: "",
          ...savedPageSelection,
        });
        return;
      }
      if (kind === "rect" || kind === "oval") {
        // 运行时保证：interaction-layer 在矩形/椭圆工具下传入 Rectangle。
        const [width, height] = (geometry as { w: number }).w > 0 || (geometry as { h: number }).h > 0
          ? [(geometry as { w: number }).w, (geometry as { h: number }).h]
          : defaultShapeDimensions[kind];
        const clampDimension = (dimension: number) =>
          Math.min(maxShapeDimension, Math.max(minShapeDimension, dimension));
        addAnnotation({
          kind,
          x: (geometry as { x: number }).x,
          y: (geometry as { y: number }).y,
          w: clampDimension(width),
          h: clampDimension(height),
          ...savedPageSelection,
        });
        return;
      }
      // 运行时保证：其余分支对应直线/箭头/画笔工具，落点与方向由 interaction-layer 按协议传入。
      addAnnotation({
        kind,
        ...annotationLineEndpoints(
          kind as Parameters<typeof annotationLineEndpoints>[0],
          geometry as Parameters<typeof annotationLineEndpoints>[1],
          context as Parameters<typeof annotationLineEndpoints>[2],
        ),
        ...savedPageSelection,
      });
    },
    [addAnnotation],
  );

  const addPenAnnotation: (stroke: unknown) => void = useCallback(
    (stroke: unknown) => {
      addAnnotation(
        // 运行时保证：freehandDrawingAnnotation 返回 pen 标注的几何与路径字段。
        { kind: "pen", ...(stroke as Partial<PenAnnotation>), ...savePageSelection() },
        { keepTool: true },
      );
    },
    [addAnnotation],
  );

  const deleteAnnotation: (id: unknown, boundId?: unknown) => boolean = useCallback(
    (id: unknown, boundId?: unknown) => {
      const annotations = documentStateRef.current.annotations ?? [];
      const index = annotations.findIndex((item) => item.id === id);
      if (index < 0) return false;

      const item = annotations[index];
      recordHistory({ kind: "ann-delete", spec: item, index }, boundId);
      persistCanvasState({
        ...documentStateRef.current,
        annotations: annotations.filter((entry) => entry.id !== id),
      });
      const message = item.kind === "image"
        ? item.video !== undefined ? videoDeleted() : imageDeleted()
        : isShapeAnnotation(item) ? shapeDeleted() : noteDeleted();
      announce(message);
      return true;
    },
    [persistCanvasState],
  );

  return {
    addAnnotationAtPoint,
    addAnnotationRef,
    addPenAnnotation,
    addShape,
    deleteAnnotation,
    duplicateAnnotation,
  };
}
