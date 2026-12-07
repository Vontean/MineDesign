import { CanvasAnnotationShapeStyleLineArrowPenConfig } from "../annotation-shape-style";
import { CanvasImagePlacementError } from "../image-placement";
import { CanvasWorkingStateJoin } from "../working-state";
import { CanvasWorkingStatePrint } from "../working-state";
import { CanvasWorkingStateReplace } from "../working-state";
import { CanvasWorkingStateWidth } from "../working-state";
import { ModelModelStateLimit } from "../../editor/model/model-state";
import { NotesBlocksHandler } from "../../editor/notes/blocks";
import { PlatformFileContentBackgroundBackgroundColorOpacityValues } from "../../platform/file-content";
import { maxTextAnnotationWidth as maxNoteWidth } from "../../platform/file-content";
import { minAnnotationDimensionLimit as minNoteMaxExtent } from "../../platform/file-content";
import { maxAnnotationDimensionLimit as maxNoteMaxExtent } from "../../platform/file-content";
import { maxCanvasCoordinate as maxCoordinate } from "../../platform/file-content";
import { minShapeDimension as minShapeSize } from "../../platform/file-content";
import { minImageDimension as minImageSize } from "../../platform/file-content";
import { minTextAnnotationWidth as minNoteWidth } from "../../platform/file-content";
import { PlatformFileContentKind } from "../../platform/file-content";
import { maxCanvasItemDimension as maxShapeSize } from "../../platform/file-content";
import { PlatformFileContentMaxW } from "../../platform/file-content";
import { PlatformFileContentSlice } from "../../platform/file-content";
import { parseAnnotationImageUrl as asImageSourcePath } from "../../platform/file-content";
import { parseAnnotationVideoUrl as asBlobAssetUrl } from "../../platform/file-content";
import { PlatformFileContentTrim } from "../../platform/file-content";
import { annotationArrowHeads } from "../../platform/file-content";
import { annotationBounds } from "../../platform/file-content";
import { annotationColor } from "../annotation-shape-style";
import { annotationGeometry } from "../../platform/file-content";
import { annotationRotation } from "../../platform/file-content";
import { annotationTextStyle } from "../../platform/file-content";
import { announce } from "../../editor/accessibility/announcer";
import { captureVideoPoster } from "../../editor/media/video-upload";
import { droppedImageLabel } from "../paste-placement";
import { filterSettingHistoryStep } from "../manifest-history";
import { flipAnnotations } from "../../editor/geometry/flip-annotations";
import { imageCropCss } from "../../editor/media/crop-geometry";
import { imageFlipCss } from "../../editor/geometry/flip-annotations";
import { isEmbedFrozen } from "../../platform/file-content";
import { isImageFile } from "../../platform/image-processing";
import { isShapeAnnotation } from "../../platform/file-content";
import { isVideoFile } from "../../editor/media/video-upload";
import { moveAnnotation } from "../../platform/file-content";
import { parseNoteBlocks } from "../../editor/notes/blocks";
import { trackEmbeddedWrite } from "../../platform/file-content";
import { uiMessage } from "@minedesign/contracts/ui-messages";
import { uiOperation } from "@minedesign/contracts/ui-value";
import { updateAnnotationAlt } from "../../platform/file-content";
import { updateAnnotationCrop } from "../../platform/file-content";
import { updateAnnotationCss } from "../../platform/file-content";
import { updateAnnotationTextStyle } from "../../platform/file-content";
import { updateAnnotationVideo } from "../../platform/file-content";
import { uploadDesignFile } from "../working-state";
import { uploadDesignVideo } from "../working-state";
import { validateCanvasPlacedImage } from "../image-placement";
import { videoFileTitle } from "../working-state";
import { videoUploadFailureMessage } from "../../editor/media/video-upload";
import { videoUploadRefusal } from "../../editor/media/video-upload";
import { designPageId, normalizeAnnotationText } from "../../platform/file-content";
import { isDesignNote, sortArtboardsByProximity, toggleDesignNoteBoard } from "../../platform/design-notes";
import { sortArtboardsInReadingOrder } from "../navigation";
import type { ArrowHead, CanvasAnnotation, NoteAnnotation } from "../../contracts/canvas";
import type { AnnotationRecord } from "../../platform/file-content";
import type { FlipAxis } from "../../editor/geometry/flip-elements";
import type { CanvasManifestState } from "./manifest";
import type { DesignNoteSpec } from "../../platform/design-notes";
import type { CanvasAnnotation as ManifestAnnotation } from "../manifest-history";
import type { StoredDesignFile } from "../file-uploads";
import type { VideoPoster } from "../../editor/media/video-upload";
import type { CanvasDocument } from "../../contracts/canvas";
import type { Artboard } from "../../contracts/canvas";

/** 把画布说明或图片图形转成可插入画板的 HTML 片段（含旋转、翻转、裁剪与文字样式），无法转换的图形返回 null；拖入画板时使用。 */
export function annotationToElementHtml(deps: Record<string, never>, source: AnnotationRecord | CanvasAnnotation | ManifestAnnotation): string | null {
      let escapeAttribute = (rawText: string): string =>
          rawText
            .replace(/&/g, "&amp;")
            .replace(/"/g, "&quot;")
            .replace(/</g, "&lt;"),
        transformValue: string = [
          annotationRotation(source) !== 0
            ? "rotate(" +
              String(annotationRotation(source)) +
              "deg)"
            : "",
          // 运行时保证：只有图片标注带翻转字段；其他类型本来就没有 transform。
          imageFlipCss(source as { flipX?: boolean; flipY?: boolean })?.transform ?? "",
        ]
          .filter((part: string) => part !== "")
          .join(" "),
        transformStyle: string =
          transformValue !== "" ? " transform: " + transformValue + ";" : "";
      if (isShapeAnnotation(source)) {
        if (source.kind !== "image" || source.video) return null;
        let widthPx: string = String(Math.round(source.w)),
          heightPx: string = String(Math.round(source.h));
        if (source.crop) {
          let cropCss = imageCropCss(source.crop),
            cropImageStyle: string =
              "position: absolute; width: " +
              cropCss.width +
              "; height: " +
              cropCss.height +
              "; left: " +
              cropCss.left +
              "; top: " +
              cropCss.top +
              "; max-width: none; max-height: none; object-fit: cover; object-position: " +
              cropCss.objectPosition;
          return (
            '<div style="position: relative; contain: layout; overflow: hidden; width: ' +
            widthPx +
            "px; height: " +
            heightPx +
            "px;" +
            transformStyle +
            '"><img src="' +
            // 运行时保证：图片标注一定有 src。
            escapeAttribute(source.src!) +
            '"' +
            (source.alt ? ' alt="' + escapeAttribute(source.alt) + '"' : "") +
            ' style="' +
            cropImageStyle +
            '"></div>'
          );
        }
        return (
          '<img src="' +
          // 运行时保证：图片标注一定有 src。
          escapeAttribute(source.src!) +
          '"' +
          (source.alt ? ' alt="' + escapeAttribute(source.alt) + '"' : "") +
          ' width="' +
          widthPx +
          '" height="' +
          heightPx +
          '" style="width: ' +
          widthPx +
          "px; height: auto;" +
          transformStyle +
          '">'
        );
      }
      let textStyle = annotationTextStyle(source),
        escapeText = (rawText: string): string =>
          rawText
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;"),
        inlineTagByKind: Record<string, string> = {
          bold: "strong",
          italic: "em",
          code: "code",
        },
        renderInline = (inlineText: string): string =>
          NotesBlocksHandler(inlineText)
            .map(
              (run) =>
                run.kind === "text"
                  ? escapeText(run.text)
                  : run.kind === "link"
                    // 运行时保证：链接行内 token 带有 href。
                    ? /^https?:\/\//i.test(run.href!)
                      ? '<a href="' +
                        escapeAttribute(run.href!) +
                        '">' +
                        escapeText(run.text) +
                        "</a>"
                      : escapeText(run.text)
                    : "<" +
                      inlineTagByKind[run.kind] +
                      ">" +
                      escapeText(run.text) +
                      "</" +
                      inlineTagByKind[run.kind] +
                      ">",
            )
            .join(""),
        // 运行时保证：非图形标注是便签，带 text 与 w。
        bodyHtml: string = parseNoteBlocks((source as NoteAnnotation).text)
          .map(
            (block) =>
              block.kind === "p"
                ? "<div>" +
                  (block.text === "" ? "<br>" : renderInline(block.text)) +
                  "</div>"
                : block.kind === "ul"
                  ? "<ul>" +
                    block.items
                      .map(
                        (item) =>
                          "<li>" + renderInline(item) + "</li>",
                      )
                      .join("") +
                    "</ul>"
                  : '<ol start="' +
                    String(block.start) +
                    '">' +
                    block.items
                      .map(
                        (item) =>
                          "<li>" + renderInline(item) + "</li>",
                      )
                      .join("") +
                    "</ol>",
          )
          .join("");
      // 运行时保证：非图形标注是便签，带 text。
      return (source as NoteAnnotation).text.trim() === ""
        ? null
        : '<div style="margin: 0; width: ' +
            String(Math.round((source as NoteAnnotation).w)) +
            "px; font-size: " +
            String(textStyle.size) +
            "px;" +
            (textStyle.bold ? " font-weight: 600;" : "") +
            (textStyle.italic ? " font-style: italic;" : "") +
            " white-space: pre-wrap;" +
            transformStyle +
            '">' +
            bodyHtml +
            "</div>";
    }

/** 翻转选中的画布图形时运行：计算翻转结果，写回清单并记录 transform 历史，返回已翻转与被拒的项目。 */
export function flipAnnotationsWithHistory(deps: {
  readonly finishBoundOperation: { readonly current: { get(key: unknown): (() => void) | undefined } };
  readonly editing: { readonly current: boolean };
  readonly recordHistory: (history: unknown, boards: ReadonlySet<string>, options?: unknown, historyContext?: unknown) => void;
  readonly manifest: { readonly current: CanvasManifestState };
  readonly persistManifest: (manifest: CanvasManifestState) => void;
}, annotationIds: ReadonlySet<string>, flipAxis: FlipAxis, historyContext?: unknown): { flipped: boolean; refused?: string } {
        let manifest = deps.manifest.current,
          canFlip: boolean = deps.editing.current && true,
          { flips: flips, refused: refused } = canFlip
            ? flipAnnotations(
                (manifest.annotations ?? []).filter(
                  (annotation: CanvasAnnotation) => annotationIds.has(annotation.id),
                ),
                flipAxis,
              )
            : {
                flips: [],
                refused: undefined,
              };
        if (flips.length === 0) {
          historyContext !== undefined && deps.finishBoundOperation.current.get(historyContext)?.();
          return refused === undefined
            ? {
                flipped: false,
              }
            : {
                flipped: false,
                refused: refused,
              };
        }
        let flipById = new Map(
          flips.map((flip) => [flip.id, flip.to] as [string, typeof flip.to]),
        );
        deps.recordHistory(
          {
            kind: "transform",
            get label() { return uiMessage("canvas.designCanvas.flip"); },
            boards: [],
            anns: flips,
          },
          new Set(),
          undefined,
          historyContext,
        );
        deps.persistManifest({
          ...manifest,
          // 运行时保证：翻转写回保留原标注字段，仍是清单里的标注形状。
          annotations: (manifest.annotations ?? []).map(
            (annotation: CanvasAnnotation): CanvasAnnotation => {
              let flip = flipById.get(annotation.id);
              return flip
                ? {
                    ...annotation,
                    ...flip,
                  }
                : annotation;
            },
            // 运行时保证：翻转写回保留原标注字段，仍是清单里的标注形状。
          ) as CanvasManifestState["annotations"],
        });
        return refused === undefined
          ? {
              flipped: true,
            }
          : {
              flipped: true,
              refused: refused,
            };
      }

/** 在属性面板修改画布图形或说明的位置与尺寸时运行：校验数值、按图形类型换算几何并写回清单，记录移动或缩放历史。 */
/** 画布标注在写回路径里读取的字段；kind 保留 title1 等历史取值。 */
interface WorkingAnnotation {
  id: string;
  kind?: string;
  x: number;
  y: number;
  w?: number;
  h?: number;
  x2?: number;
  y2?: number;
  page?: string;
  rotate?: number;
  color?: string;
  css?: Record<string, unknown>;
  crop?: { zoom: number; x: number; y: number };
  src?: string;
  alt?: string;
  video?: string;
  headStart?: ArrowHead;
  headEnd?: "open";
  maxW?: number;
  maxH?: number;
  text?: string;
  size?: number;
  bold?: boolean;
  italic?: boolean;
  fill?: string;
  spec?: DesignNoteSpec;
  [key: string]: unknown;
}

export function setAnnotationBox(deps: {
  readonly recordHistory: { current(history: unknown, boards: ReadonlySet<string>): void };
  readonly setManifestState: (manifest: CanvasManifestState) => void;
  readonly previousManifest: { readonly current: CanvasManifestState | null };
  readonly manifest: { readonly current: CanvasManifestState };
  readonly persistManifest: (manifest: CanvasManifestState) => void;
}, annotationId: string,
        boxChanges: { x?: number; y?: number; w?: number; h?: number; maxW?: number | null; maxH?: number | null },
        shouldRecordHistory?: boolean,
        keepAspectRatio?: boolean): void {
        let annotations: WorkingAnnotation[] = deps.manifest.current.annotations ?? [],
          annotation: WorkingAnnotation | undefined = annotations.find(
            (item: WorkingAnnotation) => item.id === annotationId,
          );
        if (
          !annotation ||
          Object.values(boxChanges).some(
            (changeValue) =>
              changeValue != null && !Number.isFinite(changeValue),
          )
        )
          return;
        let baseline: WorkingAnnotation =
            (deps.previousManifest.current ?? deps.manifest.current).annotations?.find(
              (item: WorkingAnnotation) => item.id === annotationId,
            ) ?? annotation,
          clampCoordinate = (coordinate: number): number =>
            Math.max(
              -maxCoordinate,
              Math.min(
                maxCoordinate,
                Math.round(coordinate),
              ),
            ),
          nextAnnotation: WorkingAnnotation;
        if (
          annotation.kind === "rect" ||
          annotation.kind === "oval" ||
          annotation.kind === "pen" ||
          annotation.kind === "image"
        ) {
          let minSize: number =
              annotation.kind === "image"
                ? minImageSize
                : minShapeSize,
            clampSize = (size: number): number =>
              Math.min(
                maxShapeSize,
                Math.max(minSize, Math.round(size)),
              ),
            // 运行时保证：图形标注带宽高，缺省时沿用原值。
            nextWidth: number =
              boxChanges.w !== undefined ? clampSize(boxChanges.w) : annotation.w!,
            nextHeight: number =
              boxChanges.h !== undefined ? clampSize(boxChanges.h) : annotation.h!;
          if (
            annotation.kind === "image" &&
            keepAspectRatio &&
            (boxChanges.w !== undefined) != (boxChanges.h !== undefined)
          ) {
            let baselineSize: WorkingAnnotation = baseline;
            boxChanges.w !== undefined
              // 运行时保证：图片标注有宽高，比例换算不会缺值。
              ? (nextHeight = clampSize((nextWidth * baselineSize.h!) / baselineSize.w!))
              : (nextWidth = clampSize((nextHeight * baselineSize.w!) / baselineSize.h!));
          }
          nextAnnotation = {
            ...annotation,
            x: clampCoordinate(boxChanges.x ?? annotation.x),
            y: clampCoordinate(boxChanges.y ?? annotation.y),
            w: nextWidth,
            h: nextHeight,
          };
        } else if (isShapeAnnotation(annotation)) {
          let bounds = annotationBounds(annotation);
          nextAnnotation = moveAnnotation(
            annotation,
            clampCoordinate(annotation.x + ((boxChanges.x ?? bounds.x) - bounds.x)),
            clampCoordinate(annotation.y + ((boxChanges.y ?? bounds.y) - bounds.y)),
          );
        } else {
          // 运行时保证：便签标注带宽度。
          let noteWidth: number =
              boxChanges.w !== undefined
                ? Math.min(
                    maxNoteWidth,
                    Math.max(
                      minNoteWidth,
                      Math.round(boxChanges.w),
                    ),
                  )
                // 运行时保证：便签标注带宽度。
                : annotation.w!,
            clampNoteMaxExtent = (
              extent?: number | null,
              fallback?: number,
            ): number | undefined =>
              extent === undefined
                ? fallback
                : extent === null
                  ? undefined
                  : Math.min(
                      maxNoteMaxExtent,
                      Math.max(
                        minNoteMaxExtent,
                        Math.round(extent),
                      ),
                    ),
            {
              maxW: currentMaxW,
              maxH: currentMaxH,
              ...restProps
            }: WorkingAnnotation = annotation,
            [nextMaxW, nextMaxH]: [number | undefined, number | undefined] = [
              annotation.kind === "title1"
                ? clampNoteMaxExtent(boxChanges.maxW, annotation.maxW)
                : undefined,
              clampNoteMaxExtent(boxChanges.maxH, annotation.maxH),
            ];
          nextAnnotation = {
            ...restProps,
            x: clampCoordinate(boxChanges.x ?? annotation.x),
            y: clampCoordinate(boxChanges.y ?? annotation.y),
            w: noteWidth,
            ...(nextMaxW !== undefined
              ? {
                  maxW: nextMaxW,
                }
              : {}),
            ...(nextMaxH !== undefined
              ? {
                  maxH: nextMaxH,
                }
              : {}),
          };
        }
        let nextAnnotations: WorkingAnnotation[] = annotations.map(
          (item: WorkingAnnotation) =>
            item.id === annotationId ? nextAnnotation : item,
        );
        if (!shouldRecordHistory) {
          deps.setManifestState({
            ...deps.manifest.current,
            // 运行时保证：位置调整只改几何字段，标注仍保持清单里的形状。
            annotations: nextAnnotations as CanvasManifestState["annotations"],
          });
          return;
        }
        if (
          ["x", "y", "w", "h", "maxW", "maxH"].every(
            (key: string) =>
              baseline[key] === nextAnnotation[key],
          ) &&
          (!("x2" in baseline) ||
            (baseline.x2 === nextAnnotation.x2 && baseline.y2 === nextAnnotation.y2))
        ) {
          annotation !== nextAnnotation &&
            deps.setManifestState({
              ...deps.manifest.current,
              // 运行时保证：位置调整只改几何字段，标注仍保持清单里的形状。
              annotations: nextAnnotations as CanvasManifestState["annotations"],
            });
          return;
        }
        if (
          isShapeAnnotation(baseline) &&
          isShapeAnnotation(nextAnnotation)
        )
          deps.recordHistory.current(
            {
              kind: "ann-box",
              id: annotationId,
              from: annotationGeometry(baseline),
              to: annotationGeometry(nextAnnotation),
            },
            new Set(),
          );
        else if (
          !isShapeAnnotation(baseline) &&
          !isShapeAnnotation(nextAnnotation)
        ) {
          let changedKeys: string[] = ["maxW", "maxH"].filter(
            (key: string) =>
              baseline[key] !== nextAnnotation[key],
          );
          changedKeys.length > 0 &&
            deps.recordHistory.current(
              {
                kind: "transform",
                get label() { return uiMessage("canvas.designCanvas.resize"); },
                boards: [],
                anns: [
                  {
                    id: annotationId,
                    from: Object.fromEntries(
                      changedKeys.map(
                        (key: string) => [
                          key,
                          baseline[key],
                        ],
                      ),
                    ),
                    to: Object.fromEntries(
                      changedKeys.map(
                        (key: string) => [
                          key,
                          nextAnnotation[key],
                        ],
                      ),
                    ),
                  },
                ],
              },
              new Set(),
            );
          baseline.w !== nextAnnotation.w &&
            deps.recordHistory.current(
              {
                kind: "ann-resize",
                id: annotationId,
                from: baseline.w,
                to: nextAnnotation.w,
              },
              new Set(),
            );
          (baseline.x !== nextAnnotation.x || baseline.y !== nextAnnotation.y) &&
            deps.recordHistory.current(
              {
                kind: "ann-move",
                id: annotationId,
                from: {
                  x: baseline.x,
                  y: baseline.y,
                },
                to: {
                  x: nextAnnotation.x,
                  y: nextAnnotation.y,
                },
              },
              new Set(),
            );
        }
        deps.persistManifest({
          ...deps.manifest.current,
          // 运行时保证：位置调整只改几何字段，标注仍保持清单里的形状。
          annotations: nextAnnotations as CanvasManifestState["annotations"],
        });
      }

/** 在属性面板修改画布图形的背景、透明度或图片填充方式时运行（onAnnotationCss）：校验取值、更新样式并合并历史。 */
/** 标注 CSS 历史里本文件读取的步骤字段。 */
interface AnnotationCssHistoryStep {
  sealed?: boolean;
  at: number;
  cssKey?: string;
  op: { kind?: string; id?: string; cropFrom?: unknown; from?: Record<string, unknown>; [key: string]: unknown };
}

export function setAnnotationCss(deps: {
  history: {
    undoTip(): AnnotationCssHistoryStep | null;
    reachable(direction: "undo"): AnnotationCssHistoryStep | null | undefined;
    invalidateRedo(): void;
    removeUndoTip(): void;
  };
  readonly showDragToast: (message: string) => unknown;
  readonly recordHistory: { current(history: unknown, boards: ReadonlySet<string>): void };
  readonly setManifestState: (manifest: CanvasManifestState) => void;
  readonly previousManifest: { readonly current: CanvasManifestState | null };
  readonly manifest: { readonly current: CanvasManifestState };
  readonly persistManifest: (manifest: CanvasManifestState) => void;
}, annotationId: string,
        cssChanges: ReadonlyArray<{ prop: string; value: string | null }>,
        skipHistory: boolean = false): void {
        let annotations: WorkingAnnotation[] = deps.manifest.current.annotations ?? [],
          annotation: WorkingAnnotation | undefined = annotations.find(
            (item: WorkingAnnotation) => item.id === annotationId,
          );
        if (!annotation || !isShapeAnnotation(annotation)) return;
        let baseline: WorkingAnnotation = skipHistory
            ? annotation
            : ((deps.previousManifest.current ?? deps.manifest.current).annotations?.find(
                (item: WorkingAnnotation) => item.id === annotationId,
              ) ?? annotation),
          nextCss: Record<string, unknown> = {
            ...(annotation.css ?? {}),
          },
          hasInvalidValue: boolean = false;
        for (let { prop: cssProp, value: cssValue } of cssChanges) {
          if (
            !PlatformFileContentBackgroundBackgroundColorOpacityValues.includes(
              cssProp,
            )
          )
            continue;
          let propName: string = cssProp;
          if (cssValue === null || cssValue.trim() === "")
            delete nextCss[propName];
          else {
            let sanitizedValue: string | null = PlatformFileContentTrim(
              propName,
              cssValue,
            );
            sanitizedValue === null ? (hasInvalidValue = true) : (nextCss[propName] = sanitizedValue);
          }
        }
        hasInvalidValue &&
          deps.showDragToast(
            uiMessage("canvas.designCanvas.thatValueIsnTOne"),
          );
        let finalCss: Record<string, unknown> | undefined =
          Object.keys(nextCss).length > 0 ? nextCss : undefined;
        if (skipHistory) {
          JSON.stringify(finalCss ?? null) !==
            JSON.stringify(annotation.css ?? null) &&
            deps.setManifestState({
              ...deps.manifest.current,
              // 运行时保证：CSS 修改保留标注其余字段。
              annotations: annotations.map(
                (item: WorkingAnnotation) =>
                  item.id === annotationId
                    ? updateAnnotationCss(annotation, finalCss)
                    : item,
                // 运行时保证：CSS 修改保留标注其余字段。
              ) as CanvasManifestState["annotations"],
            });
          return;
        }
        let baselineCss: Record<string, unknown> | undefined = isShapeAnnotation(baseline)
            ? baseline.css
            : undefined,
          hasCssChanged = (propName: string): boolean =>
            (finalCss?.[propName] ?? null) !== (baselineCss?.[propName] ?? null),
          cropBefore =
            annotation.kind === "image" &&
            (hasCssChanged("object-fit") || hasCssChanged("object-position"))
              ? annotation.crop
              : undefined,
          buildUpdatedAnnotation = (): WorkingAnnotation =>
            cropBefore !== undefined && annotation.kind === "image"
              ? updateAnnotationCrop(
                  updateAnnotationCss(annotation, finalCss),
                  undefined,
                )
              : updateAnnotationCss(annotation, finalCss);
        if (
          JSON.stringify(finalCss ?? null) ===
          JSON.stringify(baselineCss ?? null)
        ) {
          JSON.stringify(finalCss ?? null) !==
            JSON.stringify(annotation.css ?? null) &&
            deps.setManifestState({
              ...deps.manifest.current,
              // 运行时保证：CSS 修改保留标注其余字段。
              annotations: annotations.map(
                (item: WorkingAnnotation) =>
                  item.id === annotationId
                    ? updateAnnotationCss(annotation, finalCss)
                    : item,
                // 运行时保证：CSS 修改保留标注其余字段。
              ) as CanvasManifestState["annotations"],
            });
          return;
        }
        let changedProps: string[] =
            PlatformFileContentBackgroundBackgroundColorOpacityValues.filter(
              (propName: string) =>
                (baselineCss?.[propName] ?? null) !== (nextCss[propName] ?? null),
            ),
          lastHistoryStep = deps.history.undoTip();
        if (
          lastHistoryStep?.op.kind === "ann-css" &&
          lastHistoryStep.op.id === annotationId &&
          lastHistoryStep.op.cropFrom === undefined &&
          cropBefore === undefined &&
          !lastHistoryStep.sealed &&
          changedProps.length === 1 &&
          lastHistoryStep.cssKey === changedProps[0] &&
          Date.now() - lastHistoryStep.at < ModelModelStateLimit &&
          deps.history.reachable("undo") === lastHistoryStep
        ) {
          let mergedOp = filterSettingHistoryStep(
            lastHistoryStep.op,
            changedProps[0],
            finalCss,
          );
          lastHistoryStep.at = Date.now();
          deps.history.invalidateRedo();
          mergedOp
            ? (lastHistoryStep.op = mergedOp)
            : deps.history.removeUndoTip();
        } else {
          deps.recordHistory.current(
            {
              kind: "ann-css",
              id: annotationId,
              from: baselineCss,
              to: finalCss,
              ...(cropBefore !== undefined
                ? {
                    cropFrom: cropBefore,
                  }
                : {}),
            },
            new Set(),
          );
          let pushedStep =
            deps.history.undoTip();
          pushedStep &&
            changedProps.length === 1 &&
            (pushedStep.cssKey = changedProps[0]);
        }
        deps.persistManifest({
          ...deps.manifest.current,
          // 运行时保证：CSS 修改保留标注其余字段。
          annotations: annotations.map(
            (item: WorkingAnnotation) =>
              item.id === annotationId ? buildUpdatedAnnotation() : item,
            // 运行时保证：CSS 修改保留标注其余字段。
          ) as CanvasManifestState["annotations"],
        });
      }

/** 在属性面板修改画布说明或图形的文字样式时运行：写回文字样式并记录 ann-style 历史。 */
export function setAnnotationTextStyle(deps: {
  readonly recordHistory: { current(history: unknown, boards: ReadonlySet<string>): void };
  readonly setManifestState: (manifest: CanvasManifestState) => void;
  readonly previousManifest: { readonly current: CanvasManifestState | null };
  readonly manifest: { readonly current: CanvasManifestState };
  readonly persistManifest: (manifest: CanvasManifestState) => void;
}, annotationId: string,
        styleChanges: Parameters<typeof updateAnnotationTextStyle>[1],
        skipHistory: boolean = false): void {
        let annotations: WorkingAnnotation[] = deps.manifest.current.annotations ?? [],
          annotation: WorkingAnnotation | undefined = annotations.find(
            (item: WorkingAnnotation) => item.id === annotationId,
          );
        if (!annotation || isShapeAnnotation(annotation)) return;
        // 运行时保证：非图形标注的 text 是字符串，updateAnnotationTextStyle 只读文字样式。
        let updatedAnnotation: WorkingAnnotation = updateAnnotationTextStyle(
            annotation as WorkingAnnotation & { text?: string },
            styleChanges,
          ),
          nextAnnotations: WorkingAnnotation[] = annotations.map(
            (item: WorkingAnnotation) =>
              item.id === annotationId ? updatedAnnotation : item,
          );
        if (skipHistory) {
          JSON.stringify(annotationTextStyle(annotation)) !==
            JSON.stringify(annotationTextStyle(updatedAnnotation)) &&
            deps.setManifestState({
              ...deps.manifest.current,
              // 运行时保证：位置调整只改几何字段，标注仍保持清单里的形状。
              annotations: nextAnnotations as CanvasManifestState["annotations"],
            });
          return;
        }
        let baseline: WorkingAnnotation | undefined = (
            deps.previousManifest.current ?? deps.manifest.current
          ).annotations?.find(
            (item: WorkingAnnotation) => item.id === annotationId,
          ),
          styleBefore = annotationTextStyle(
            baseline !== undefined &&
              !isShapeAnnotation(baseline)
              ? baseline
              : annotation,
          ),
          styleAfter = annotationTextStyle(updatedAnnotation);
        if (JSON.stringify(styleBefore) === JSON.stringify(styleAfter)) {
          annotation !== updatedAnnotation &&
            deps.setManifestState({
              ...deps.manifest.current,
              // 运行时保证：位置调整只改几何字段，标注仍保持清单里的形状。
              annotations: nextAnnotations as CanvasManifestState["annotations"],
            });
          return;
        }
        deps.recordHistory.current(
          {
            kind: "ann-style",
            id: annotationId,
            from: styleBefore,
            to: styleAfter,
          },
          new Set(),
        );
        deps.persistManifest({
          ...deps.manifest.current,
          // 运行时保证：文字样式修改保留标注其余字段。
          annotations: nextAnnotations as CanvasManifestState["annotations"],
        });
      }

/** 在属性面板替换画布图片时运行：校验并上传新图片，更新图片地址、裁剪与替代文字，失败时提示。 */
export function replaceAnnotationPicture(deps: {
  readonly showDragToast: (message: string) => unknown;
  readonly recordHistory: { current(history: unknown, boards: ReadonlySet<string>): void };
  readonly manifest: { readonly current: CanvasManifestState };
  readonly persistManifest: (manifest: CanvasManifestState) => void;
}, annotationId: string, picture: File | string): void {
        if (
          typeof picture == "string"
            ? asImageSourcePath(picture) === null
            : !(picture instanceof File) || !picture.type.startsWith("image/")
        )
          return;
        let annotation: WorkingAnnotation | undefined = (deps.manifest.current.annotations ?? []).find(
            (item: WorkingAnnotation) => item.id === annotationId,
          ),
          originalSrc: string | undefined =
            annotation?.kind === "image" ? annotation.src : undefined;
        trackEmbeddedWrite(
          (async (): Promise<{ src: string }> => {
            if (typeof picture != "string") {
              let validationError = await validateCanvasPlacedImage(picture);
              if (validationError !== null)
                throw new CanvasImagePlacementError(validationError);
            }
            return typeof picture == "string"
              ? {
                  src: picture,
                }
              : uploadDesignFile("appifact", null, picture);
          })().then(({ src: src }: { src: string }): boolean | void => {
            if (isEmbedFrozen()) return;
            let validSrc: string | null = asImageSourcePath(
              src,
            );
            if (validSrc === null) {
              deps.showDragToast(uiMessage("canvas.designCanvas.couldNotReplaceThePicture"));
              return false;
            }
            let annotations: WorkingAnnotation[] = deps.manifest.current.annotations ?? [],
              currentAnnotation: WorkingAnnotation | undefined = annotations.find(
                (item: WorkingAnnotation) => item.id === annotationId,
              );
            if (
              !currentAnnotation ||
              currentAnnotation.kind !== "image" ||
              currentAnnotation.src === validSrc ||
              currentAnnotation.src !== originalSrc
            )
              return;
            let alt: string | undefined =
              typeof picture == "string"
                ? currentAnnotation.alt
                : (PlatformFileContentSlice(
                    droppedImageLabel(picture, "dropped"),
                  ) ?? currentAnnotation.alt);
            deps.recordHistory.current(
              {
                kind: "ann-src",
                id: annotationId,
                from: {
                  src: currentAnnotation.src,
                  alt: currentAnnotation.alt,
                  crop: currentAnnotation.crop,
                },
                to: {
                  src: validSrc,
                  alt: alt,
                },
              },
              new Set(),
            );
            deps.persistManifest({
              ...deps.manifest.current,
              // 运行时保证：替换图片保留标注其余字段。
              annotations: annotations.map(
                (item: WorkingAnnotation) =>
                  item.id === annotationId
                    ? updateAnnotationCrop(
                        updateAnnotationAlt(
                          {
                            ...currentAnnotation,
                            src: validSrc,
                          },
                          alt,
                        ),
                        undefined,
                      )
                    : item,
                // 运行时保证：替换图片保留标注其余字段。
              ) as CanvasManifestState["annotations"],
            });
          }),
        ).catch(
          (error: unknown): unknown =>
            deps.showDragToast(
              // 运行时保证：分支已确认是 CanvasImagePlacementError（Error 子类）。
              uiMessage("canvas.designCanvas.thePictureWasNotReplaced", { reason: uiOperation(error instanceof CanvasImagePlacementError ? (error as Error).message : "the upload failed") }),
            ),
        );
      }

/** 替换画布上的图片或视频时运行（onReplaceAnnotationMedia）：按文件类型上传图片，或探测视频、生成封面后上传，并更新图形与历史。 */
export function replaceAnnotationMedia(deps: {
  readonly showDragToast: (message: string) => unknown;
  readonly recordHistory: { current(history: unknown, boards: ReadonlySet<string>): void };
  readonly mediaOperations: { current: Map<string, { print?: string; src?: string; video?: string }> };
  readonly manifest: { readonly current: CanvasManifestState };
  readonly persistManifest: (manifest: CanvasManifestState) => void;
}, annotationId: string, mediaFile: File): void {
        let annotation: WorkingAnnotation | undefined = (deps.manifest.current.annotations ?? []).find(
          (item: WorkingAnnotation) => item.id === annotationId,
        );
        if (
          !annotation ||
          annotation.kind !== "image" ||
          !(mediaFile instanceof File)
        )
          return;
        let mediaFingerprint: string = CanvasWorkingStateJoin(mediaFile);
        if (
          CanvasWorkingStatePrint(
            deps.mediaOperations.current.get(annotationId),
            mediaFingerprint,
            annotation,
          )
        )
          return;
        let originalMedia: { src: string | undefined; video: string | undefined } = {
            src: annotation.src,
            video: annotation.video,
          },
          applyReplacement = (
            newMedia: { src: string; video?: string },
            alt?: string,
            size?: { width: number; height: number } | null,
          ): boolean => {
            let annotations: WorkingAnnotation[] = deps.manifest.current.annotations ?? [],
              currentAnnotation: WorkingAnnotation | undefined = annotations.find(
                (item: WorkingAnnotation) => item.id === annotationId,
              );
            if (
              !currentAnnotation ||
              currentAnnotation.kind !== "image" ||
              currentAnnotation.src !== originalMedia.src ||
              currentAnnotation.video !== originalMedia.video ||
              (currentAnnotation.src === newMedia.src && currentAnnotation.video === newMedia.video)
            )
              return false;
            // 运行时保证：图片标注带宽度。
            let newHeight: number = CanvasWorkingStateWidth(
              currentAnnotation.w!,
              size,
              // 运行时保证：图片标注带高度。
              currentAnnotation.h!,
              minImageSize,
              maxShapeSize,
            );
            deps.recordHistory.current(
              {
                kind: "ann-src",
                id: annotationId,
                from: {
                  src: currentAnnotation.src,
                  alt: currentAnnotation.alt,
                  h: currentAnnotation.h,
                  ...(currentAnnotation.video !== undefined
                    ? {
                        video: currentAnnotation.video,
                      }
                    : {}),
                  ...(currentAnnotation.crop !== undefined
                    ? {
                        crop: currentAnnotation.crop,
                      }
                    : {}),
                },
                to: {
                  src: newMedia.src,
                  alt: alt,
                  h: newHeight,
                  ...(newMedia.video !== undefined
                    ? {
                        video: newMedia.video,
                      }
                    : {}),
                },
              },
              new Set(),
            );
            deps.persistManifest({
              ...deps.manifest.current,
              // 运行时保证：替换图片保留标注其余字段。
              annotations: annotations.map(
                (item: WorkingAnnotation) =>
                  item.id === annotationId
                    ? updateAnnotationCrop(
                        updateAnnotationAlt(
                          updateAnnotationVideo(
                            {
                              ...currentAnnotation,
                              src: newMedia.src,
                              h: newHeight,
                            },
                            newMedia.video,
                          ),
                          alt,
                        ),
                        undefined,
                      )
                    : item,
                // 运行时保证：替换媒体保留标注其余字段。
              ) as CanvasManifestState["annotations"],
            });
            deps.mediaOperations.current.set(annotationId, {
              print: mediaFingerprint,
              src: newMedia.src,
              video: newMedia.video,
            });
            return true;
          };
        if (isImageFile(mediaFile)) {
          trackEmbeddedWrite(
            (async (): Promise<StoredDesignFile & { size: { width: number; height: number } | null }> => {
              let validationError = await validateCanvasPlacedImage(mediaFile);
              if (validationError !== null)
                throw new CanvasImagePlacementError(validationError);
              let imageSize: { width: number; height: number } | null = await createImageBitmap(mediaFile).then(
                (bitmap: ImageBitmap): { width: number; height: number } => {
                  let bitmapSize = {
                    width: bitmap.width,
                    height: bitmap.height,
                  };
                  bitmap.close();
                  return bitmapSize;
                },
                (): null => null,
              );
              return {
                ...(await uploadDesignFile(
                  "appifact",
                  null,
                  mediaFile,
                )),
                size: imageSize,
              };
            })().then(({ src: src, size: size }: StoredDesignFile & { size: { width: number; height: number } | null }): boolean | void => {
              if (isEmbedFrozen()) return false;
              let validSrc: string | null = asImageSourcePath(
                src,
              );
              return validSrc === null
                ? (deps.showDragToast(
                    uiMessage("canvas.designCanvas.couldNotReplaceTheVideo"),
                  ),
                  false)
                : applyReplacement(
                    {
                      src: validSrc,
                    },
                    PlatformFileContentSlice(
                      droppedImageLabel(mediaFile, "dropped"),
                    ),
                    size,
                  );
            }),
          ).catch(
            (error: unknown): boolean => (
              deps.showDragToast(
                // 运行时保证：分支已确认是 CanvasImagePlacementError（Error 子类）。
                uiMessage("canvas.designCanvas.theVideoWasNotReplaced", { reason: uiOperation(error instanceof CanvasImagePlacementError ? (error as Error).message : "the upload failed") }),
              ),
              false
            ),
          );
          return;
        }
        let refusal: string | null = isVideoFile(mediaFile)
          ? videoUploadRefusal(mediaFile)
          : "unsupported_type";
        if (refusal !== null) {
          deps.showDragToast(
            CanvasWorkingStateReplace(
              videoUploadFailureMessage(refusal),
            ),
          );
          return;
        }
        announce(uiMessage("canvas.designCanvas.uploadingVideo"));
        trackEmbeddedWrite(
          (async (): Promise<boolean> => {
            let poster: VideoPoster | string = await captureVideoPoster(
              mediaFile,
            ).catch((): string => "probe_timeout");
            if (typeof poster == "string") {
              deps.showDragToast(
                CanvasWorkingStateReplace(
                  videoUploadFailureMessage(poster),
                ),
              );
              return false;
            }
            let posterSrc: string | null = await uploadDesignFile(
              "appifact",
              null,
              new File(
                [poster.blob],
                videoFileTitle(mediaFile) + ".jpg",
                {
                  type: "image/jpeg",
                },
              ),
            ).then(
              (upload: StoredDesignFile): string | null =>
                asImageSourcePath(upload.src),
              (): null => null,
            );
            if (isEmbedFrozen()) return false;
            if (posterSrc === null) {
              deps.showDragToast(
                uiMessage("canvas.designCanvas.couldnTStoreAStill"),
              );
              return false;
            }
            let videoUpload = await uploadDesignVideo(
              mediaFile,
              poster,
            );
            if (isEmbedFrozen()) return false;
            if ("refused" in videoUpload) {
              deps.showDragToast(
                CanvasWorkingStateReplace(videoUpload.refused),
              );
              return false;
            }
            let videoSrc: string | null = asBlobAssetUrl(
              videoUpload.src,
            );
            if (videoSrc === null) {
              deps.showDragToast(uiMessage("canvas.designCanvas.couldnTReplaceTheVideo"));
              return false;
            }
            let replaced: boolean = applyReplacement(
              {
                src: posterSrc,
                video: videoSrc,
              },
              PlatformFileContentSlice(
                videoFileTitle(mediaFile),
              ),
              poster,
            );
            replaced && announce(uiMessage("canvas.designCanvas.videoReplaced"));
            return replaced;
          })(),
        );
      }

/** 只选中一个画布图形或说明时计算（useMemo）：生成属性面板所需的位置、尺寸、颜色、线宽、箭头和文字样式及对应修改回调。 */
/** 在属性面板切换设计说明的关联画板时运行：记一步撤销并写回 canvas.json。 */
export function setAnnotationSpec(deps: {
  readonly recordHistory: { current(history: unknown, boards: ReadonlySet<string>): void };
  readonly manifest: { readonly current: CanvasManifestState };
  readonly persistManifest: (manifest: CanvasManifestState) => void;
}, annotationId: string, spec: unknown): void {
  const annotations: WorkingAnnotation[] = deps.manifest.current.annotations ?? [];
  const annotation = annotations.find((item: WorkingAnnotation) => item.id === annotationId);
  if (!annotation || annotation.kind !== undefined) return;
  if (JSON.stringify(annotation.spec) === JSON.stringify(spec)) return;
  deps.recordHistory.current({ kind: "ann-spec", id: annotationId, from: annotation.spec, to: spec }, new Set());
  deps.persistManifest({
    ...deps.manifest.current,
    // 运行时保证：切换说明关联保留标注其余字段。
    // 运行时保证：说明关联由属性面板按 DesignNoteSpec 构造。
    annotations: annotations.map((item: WorkingAnnotation) => (item.id === annotationId ? { ...item, spec } : item)) as CanvasManifestState["annotations"],
  });
}

/** 在全屏底部的说明面板里改文字时运行：记一步撤销并写回 canvas.json 里同一条便签。 */
export function setAnnotationText(deps: {
  readonly recordHistory: { current(history: unknown, boards: ReadonlySet<string>): void };
  readonly manifest: { readonly current: CanvasManifestState };
  readonly persistManifest: (manifest: CanvasManifestState) => void;
}, annotationId: string, text: string): void {
  const annotations: WorkingAnnotation[] = deps.manifest.current.annotations ?? [];
  const annotation = annotations.find((item: WorkingAnnotation) => item.id === annotationId);
  if (!annotation || isShapeAnnotation(annotation)) return;
  const nextText = normalizeAnnotationText(text);
  if (annotation.text === nextText) return;
  deps.recordHistory.current({ kind: "ann-text", id: annotationId, from: annotation.text, to: nextText }, new Set());
  deps.persistManifest({
    ...deps.manifest.current,
    // 运行时保证：改说明文字保留标注其余字段。
    annotations: annotations.map((item: WorkingAnnotation) => (item.id === annotationId ? { ...item, text: nextText } : item)) as CanvasManifestState["annotations"],
  });
}

/** 设计说明在属性面板里可选的画板：说明所在页的画板（阅读顺序），加上已关联但在别的页上的画板。 */
function designNoteBoardChoices(manifest: { artboards: Artboard[]; pages?: readonly { id: string }[] }, annotation: WorkingAnnotation & { spec: DesignNoteSpec }): { file: string; title: string; linked: boolean }[] {
  const pageId = designPageId(annotation, manifest.pages);
  const noteRect = {
    x: annotation.x ?? 0,
    y: annotation.y ?? 0,
    w: annotation.w ?? 240,
    h: annotation.maxH ?? 120,
  };
  const onPage: Artboard[] = sortArtboardsByProximity(
    noteRect,
    sortArtboardsInReadingOrder(
      manifest.artboards.filter((artboard: Artboard) => !artboard.frameless && designPageId(artboard, manifest.pages) === pageId),
    ),
  );
  const linkedElsewhere = manifest.artboards.filter(
    (artboard: Artboard) => annotation.spec.boards.includes(artboard.file) && !onPage.includes(artboard),
  );
  return [...onPage, ...linkedElsewhere].map((artboard: Artboard) => ({
    file: artboard.file,
    title: artboard.title ?? artboard.file.replace(/\.dc\.html$/, ""),
    linked: annotation.spec.boards.includes(artboard.file),
  }));
}

export function deriveAnnotationSettings(deps: {
  readonly selectedFiles: ReadonlySet<string>;
  readonly selectedNotes: ReadonlySet<string>;
  readonly setBox: (annotationId: string, changes: unknown, shouldRecordHistory?: boolean, keepAspectRatio?: boolean) => unknown;
  readonly setCss: (annotationId: string, changes: unknown, skipHistory?: boolean) => unknown;
  readonly setArrowHeads: (annotationId: string, startHead?: string, endHead?: string) => unknown;
  readonly setTextStyle: (annotationId: string, changes: unknown, skipHistory?: boolean) => unknown;
  readonly replacePicture: (annotationId: string, picture?: File | string) => unknown;
  readonly setSpec: (annotationId: string, spec: DesignNoteSpec) => void;
  readonly manifestState: CanvasManifestState;
}) {
      if (deps.selectedNotes.size !== 1 || deps.selectedFiles.size > 0) return null;
      let annotationId: string = [...deps.selectedNotes][0],
        annotation: WorkingAnnotation | undefined = (deps.manifestState.annotations ?? []).find(
          (item: WorkingAnnotation) => item.id === annotationId,
        );
      if (!annotation) return null;
      let bounds = isShapeAnnotation(annotation)
        ? annotationBounds(annotation)
        : {
            x: annotation.x,
            y: annotation.y,
            w: annotation.w,
          };
      return {
        id: annotationId,
        kind: annotation.kind ?? "note",
        x: bounds.x,
        y: bounds.y,
        w: bounds.w,
        ...("h" in bounds &&
        annotation.kind !== "line" &&
        annotation.kind !== "arrow"
          ? {
              h: bounds.h,
            }
          : {}),
        ...(isShapeAnnotation(annotation)
          ? {
              css: annotation.css,
              paint: annotationColor(
                annotation.kind,
                annotation.color ?? "default",
              ),
              ...(annotation.kind === "line" ||
              annotation.kind === "arrow" ||
              annotation.kind === "pen"
                ? {
                    strokeWidth:
                      CanvasAnnotationShapeStyleLineArrowPenConfig[
                        annotation.kind
                      ],
                  }
                : {}),
              ...(annotation.kind === "line" || annotation.kind === "arrow"
                ? {
                    heads: annotationArrowHeads(annotation),
                    onSetHeads: (
                      startHead?: string,
                      endHead?: string,
                    ): unknown => deps.setArrowHeads(annotationId, startHead, endHead),
                  }
                : {}),
              onSetCss: (cssChanges?: unknown, skipHistory?: boolean): unknown =>
                deps.setCss(annotationId, cssChanges, skipHistory),
            }
          : {
              textStyle: annotationTextStyle(annotation),
              maxW: annotation.maxW,
              maxH: annotation.maxH,
              defaultMaxW:
                annotation.kind === "title1"
                  // 运行时保证：非图形标注保留便签字段，可交给便签尺寸计算。
                  ? PlatformFileContentMaxW({
                      ...annotation,
                      maxW: undefined,
                      // 运行时保证：非图形标注保留便签字段，可交给便签尺寸计算。
                    } as AnnotationRecord)
                  : undefined,
              defaultMaxH: Number.isFinite(
                // 运行时保证：非图形标注保留便签字段，可交给便签尺寸计算。
                PlatformFileContentKind({
                  ...annotation,
                  maxH: undefined,
                  // 运行时保证：非图形标注保留便签字段，可交给便签尺寸计算。
                } as AnnotationRecord),
              )
                ? PlatformFileContentKind({
                    ...annotation,
                    maxH: undefined,
                    // 运行时保证：非图形标注保留便签字段，可交给便签尺寸计算。
                  } as AnnotationRecord)
                : undefined,
              onSetTextStyle: (styleChanges?: unknown, skipHistory?: boolean): unknown =>
                deps.setTextStyle(annotationId, styleChanges, skipHistory),
              ...(isDesignNote(annotation)
                ? {
                    spec: {
                      noteId: annotation.id,
                      boards: designNoteBoardChoices(deps.manifestState, annotation),
                      onToggle: (file: string): void =>
                        deps.setSpec(annotationId, toggleDesignNoteBoard(annotation.spec, file)),
                    },
                  }
                : {}),
            }),
        ...(annotation.kind === "image"
          ? {
              src: annotation.src,
              alt: annotation.alt,
              ...(annotation.video !== undefined
                ? {
                    video: annotation.video,
                  }
                : {
                    onReplaceImage: (picture?: File | string): unknown =>
                      deps.replacePicture(annotationId, picture),
                  }),
            }
          : {}),
        onSetBox: (boxChanges?: unknown, shouldRecordHistory?: boolean): unknown =>
          deps.setBox(annotationId, boxChanges, shouldRecordHistory, false),
      };
    }
