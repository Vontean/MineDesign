import { CanvasWorkingStateHandler } from "../../canvas/working-state";
import { DcTplAttribute } from "../html/authoring";
import { sameTidList } from "../inspector/editor";
import { StyleValue } from "../insert/file-drops";
import { arrowDrawingHtml } from "../svg/drawing";
import { attachDeferredTextSink } from "../text/deferred-input";
import { beginDeferredTextInput } from "../text/deferred-input";
import { clampDroppedImagePosition } from "../insert/image-transfer";
import { createDropMarker } from "../insert/file-drops";
import { defaultAnnotationStrokeColor } from "../media/video-playback";
import { defaultLineLength } from "../tools";
import { defaultToolTemplates } from "../tools";
import { dropPickerInsertedTextEdit } from "../picker/bridge";
import { droppedImageWidth } from "../insert/image-transfer";
import { emptyArtboardDropTarget } from "../insert/drop-targets";
import { fileDropPosition } from "../insert/drop-targets";
import { finishDeferredTextInput } from "../text/deferred-input";
import { getDropContainer } from "../model/labels";
import { getPickerFirstTextFont } from "../picker/bridge";
import { hasDeferredTextSink } from "../text/deferred-input";
import { imageHeaderDimensions } from "../../canvas/working-state";
import { insertHtmlIntoModel } from "../insert/targets";
import { insertUploadedFiles } from "../insert/file-drops";
import { inspectPickerSelection } from "../picker/bridge";
import { isDeckStageElement } from "../model/labels";
import { isSvgFile } from "../../canvas/working-state";
import { isVideoFile } from "../media/video-upload";
import { lineDrawingHtml } from "../svg/drawing";
import { lineDrawingInset } from "../svg/drawing";
import { markDropPerformance } from "../../canvas/working-state";
import { normalizeStyleEdits } from "../css/edit-validation";
import { notePickerTextInsert } from "../picker/bridge";
import { pickerHeldTextKey } from "../picker/bridge";
import { previewImageFile } from "../../canvas/working-state";
import { promoteSvgShapeToRoot } from "../selection/element-order";
import { receiveFileDrops } from "../insert/image-transfer";
import { registerHiddenPickerTag } from "../picker/hidden-tags";
import { relocateSingleElementId } from "../model/selection-relocation";
import { rememberImageInsert } from "../insert/image-transfer";
import { replaceSelectedImage } from "../media/image-replacement";
import { rootDropContainer } from "../insert/drop-targets";
import { setPickerSelection } from "../picker/bridge";
import { startPickerInsertedTextEdit } from "../picker/bridge";
import type { PreviewTarget, Ref } from "./selection-state";
import type { SessionSelection } from "../../contracts/canvas";
import type { SelectionModel } from "../selection/selection-model";
import type {
  DropContainerView,
  EmptyArtboardTargetView,
  InsertModel,
  InsertPlacement,
  InsertTemplateState,
  MediaDataset,
  MediaDropContext,
  PreviewImage,
  ToolPlacement,
} from "../../contracts/session-editor";
import { uiMessage } from "@minedesign/contracts/ui-messages";
import { uiOperation } from "@minedesign/contracts/ui-value";
import { uploadDesignFile } from "../../canvas/working-state";
import { videoUploadFailureMessage } from "../media/video-upload";









interface InsertHtmlAtTargetDependencies {
  incrementSessionEpoch(): void;
  markModelDirty(templateName: string): void;
  readonly modelRef: Ref<{ state(templateName: string): unknown }>;
  pushLiveModel(templateName: string, state: unknown): void;
  readonly rootName: string;
  pushUndoEdit(templateName: string, key: string | undefined, state: unknown): unknown;
  revokeUndoEdit(state: unknown, didPushUndo: unknown, previousRedoEntries: unknown): unknown;
  selectElements(templateName: string, tids: number[]): unknown;
  retargetSelection(state: unknown, tids: number[]): boolean;
  setSelection(selection: SessionSelection | null): void;
  readonly selectionRef: Ref<SessionSelection | null>;
  readonly selectionSequenceRef: Ref<number>;
  readonly pendingSelectionRef: Ref<{ readonly seq: number } | null>;
  notePendingHighlight(): void;
  advanceSelectionSequence(): number;
  readonly lastEditedTemplateRef: Ref<string | null>;
  getPreviewFrame(): PreviewTarget | null | undefined;
}

/** 粘贴或用工具放置内容时运行：把一段 HTML 插入到目标元素之后或画板根部（必要时先把 SVG 图形提升到根部），推送实时模型、标脏并选中新插入的元素。 */
export function insertHtmlAtTarget(deps: InsertHtmlAtTargetDependencies, html?: string,
        undoLabel?: string,
        placement?: unknown,
        shouldSelect: boolean = true): number[] {
        // 入口的 SessionModel 只声明了部分模型方法，实际模型具备插入所需成员。
        let docState = deps.modelRef.current.state(deps.rootName) as InsertTemplateState | null | undefined;
        if (!docState) return [];
        let current = deps.selectionRef.current,
          selectedTids: number[] =
            current && current.name === deps.rootName
              ? current.tids.filter(
                  (tid: number): boolean =>
                    docState.model.element(tid) != null,
                )
              : [],
          anchorTid: number | null =
            selectedTids.length > 0
              ? Math.max(
                  ...selectedTids.map(
                    (tid: number): number =>
                      promoteSvgShapeToRoot(
                        docState.model,
                        tid,
                      ),
                  ),
                )
              : null,
          // 工具放置消息由预览帧提供，运行时是放置描述。
          targetTid: number | null | undefined = placement ? (placement as ToolPlacement).targetTid : anchorTid,
          position: string | undefined = placement
            ? (placement as ToolPlacement).position
            : anchorTid == null
              ? "root-end"
              : "after",
          redo = docState.redo,
          undoEntry = deps.pushUndoEdit(deps.rootName, undoLabel, docState),
          insertedTids: number[] = insertHtmlIntoModel(
            docState,
            html,
            {
              targetTid: targetTid,
              position: position,
            },
          );
        if (insertedTids.length === 0) {
          deps.revokeUndoEdit(docState, undoEntry, redo);
          return [];
        }
        deps.lastEditedTemplateRef.current = deps.rootName;
        deps.pushLiveModel(deps.rootName, docState);
        deps.markModelDirty(deps.rootName);
        deps.incrementSessionEpoch();
        let previewFrame = deps.getPreviewFrame();
        if (shouldSelect) {
          let selectionSyncFlag: boolean = deps.retargetSelection(docState, insertedTids);
          deps.selectElements(deps.rootName, insertedTids);
          selectionSyncFlag && deps.notePendingHighlight();
          let selectionAtInsert = deps.pendingSelectionRef.current;
          previewFrame &&
            setTimeout((): void => {
              let currentSelection = deps.selectionRef.current;
              ((deps.pendingSelectionRef.current === selectionAtInsert &&
                selectionAtInsert?.seq === deps.selectionSequenceRef.current) ||
                (currentSelection?.name === deps.rootName &&
                  sameTidList(
                    currentSelection.tids,
                    insertedTids,
                  ))) &&
                setPickerSelection(previewFrame, insertedTids, deps.rootName);
            }, 60);
        } else
          deps.selectionRef.current?.name === deps.rootName &&
            (previewFrame &&
              setPickerSelection(previewFrame, null, null),
            deps.advanceSelectionSequence(),
            deps.setSelection(null));
        return insertedTids;
      }

interface PlaceToolElementAtPointDependencies {
  readonly drawExitGraceUntilRef: Ref<number>;
  readonly filePath: string;
  incrementSessionEpoch(): void;
  markModelDirty(templateName: string): void;
  readonly modelRef: Ref<{ state(templateName: string): unknown }>;
  pushLiveModel(templateName: string, state: unknown): void;
  readonly rootName: string;
  readonly sessionAliveRef: Ref<boolean>;
  setTool(tool: string): void;
  readonly toolRef: Ref<string>;
  readonly pendingTextTargetTidRef: Ref<number | null>;
  insertHtml(html: string, undoLabel: string, placement: InsertPlacement, shouldSelect: boolean): number[];
  getPreviewFrame(): PreviewTarget | null | undefined;
  cacheFeedbackLabel(label: string, key?: string): unknown;
}

/** 用绘制类工具（文字、形状、线条、箭头、自由绘制）在画板上点击或拖出范围时运行：生成对应的 HTML 插入画板，文字工具会接管延迟输入并进入编辑；放入静态定位容器时把容器改为相对定位，最后切回选择工具。 */
export async function placeToolElementAtPoint(deps: PlaceToolElementAtPointDependencies, placement: unknown,
        toolOverride?: string,
        providedTextInput?: unknown): Promise<void> {
        let isDrawActive: boolean =
            deps.toolRef.current === "draw" ||
            Date.now() < deps.drawExitGraceUntilRef.current,
          tool: string =
            // 工具放置消息由预览帧提供，运行时是放置描述。
            (placement as ToolPlacement).path && isDrawActive ? "draw" : (toolOverride ?? deps.toolRef.current);
        if (
          tool === "select" ||
          tool === "interact" ||
          tool === "hand"
        )
          return;
        let html: string =
            tool === "arrow"
              ? arrowDrawingHtml(
                  defaultLineLength,
                  0,
                  1,
                  1,
                  "",
                  defaultAnnotationStrokeColor,
                )
              : defaultToolTemplates[tool],
          textInput: unknown =
            tool !== "text"
              ? null
              : toolOverride === undefined
                ? beginDeferredTextInput()
                : (providedTextInput ?? null);
        if (tool === "text") {
          if (toolOverride === undefined && textInput === null) return;
          let previewFrame = deps.getPreviewFrame(),
            firstTextFont: unknown = previewFrame
              ? await getPickerFirstTextFont(previewFrame)
              : null;
          if (!deps.sessionAliveRef.current) {
            textInput !== null &&
              finishDeferredTextInput("edit", textInput);
            return;
          }
          let fontStyleEdits: Array<[string, string | null]> =
            typeof firstTextFont == "string" && firstTextFont
              ? normalizeStyleEdits([
                  ["font-family", firstTextFont.replace(/"/g, "'")],
                ])
              : [];
          if (fontStyleEdits.length > 0) {
            // 参数是字符串，normalizeStyleEdits 不会产出 null 值。
            let fontFamilyValue: string = fontStyleEdits[0][1]!;
            html = html.replace(
              /style="([^"]*)"/,
              (match: string, styleAttr: string): string =>
                `style="${styleAttr}; font-family: ${fontFamilyValue}"`,
            );
          }
        }
        if (tool === "draw") {
          // 工具放置消息由预览帧提供，运行时是放置描述。
          if (!(placement as ToolPlacement).path || !(placement as ToolPlacement).rect) {
            (placement as ToolPlacement).endTool && deps.setTool("select");
            return;
          }
          // 工具放置消息由预览帧提供，运行时是放置描述。
          let rect = (placement as ToolPlacement).rect!;
          html = `<svg width="${rect.w}" height="${rect.h}" viewBox="0 0 ${rect.w} ${rect.h}" preserveAspectRatio="none" style="position: absolute; left: ${rect.x}px; top: ${rect.y}px; width: ${rect.w}px; height: ${rect.h}px; overflow: visible; fill: none; stroke: ${defaultAnnotationStrokeColor}; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round"><path d="${(placement as ToolPlacement).path!.d}" vector-effect="non-scaling-stroke"></path></svg>`;
        }
        if ((tool === "arrow" || tool === "line") && (placement as ToolPlacement).rect) {
          // 上一行已确认 rect 存在，与原实现一样直接读取。
          let rect = (placement as ToolPlacement).rect!,
            buildLineHtml: (
              width: number,
              height: number,
              horizontalDirection: number,
              verticalDirection: number,
              markerKind: string,
              markerId: string,
            ) => string =
              tool === "arrow"
                ? arrowDrawingHtml
                : lineDrawingHtml,
            { dx: insetX, dy: insetY } = lineDrawingInset(rect.w, rect.h);
          html = buildLineHtml(
            rect.w,
            rect.h,
            // 工具放置消息由预览帧提供，运行时是放置描述。
            (placement as ToolPlacement).dir?.x ?? 1,
            (placement as ToolPlacement).dir?.y ?? -1,
            `position: absolute; left: ${rect.x - insetX}px; top: ${rect.y - insetY}px; `,
            defaultAnnotationStrokeColor,
          );
        }
        let isRootTarget: boolean =
          // 工具放置消息由预览帧提供，运行时是放置描述。
          ((placement as ToolPlacement).name ?? deps.rootName) === deps.rootName && (placement as ToolPlacement).targetTid != null;
        if (
          (placement as ToolPlacement).rect &&
          tool !== "draw" &&
          tool !== "arrow" &&
          tool !== "line"
        ) {
          // 工具放置消息由预览帧提供，运行时是放置描述。
          let rect = (placement as ToolPlacement).rect!;
          html = html.replace(
            /style="([^"]*)"/,
            (match: string, styleAttr: string): string =>
              `style="${styleAttr}; position: absolute; left: ${rect.x}px; top: ${rect.y}px${rect.w > 0 ? `; width: ${rect.w}px` : ""}${rect.h > 0 ? `; height: ${rect.h}px` : ""}"`,
          );
        }
        if (tool === "text") {
          let previewFrame = deps.getPreviewFrame();
          previewFrame && notePickerTextInsert(previewFrame);
        }
        let insertedTids: number[] = deps.insertHtml(
          html,
          `insert-${tool}-${Date.now()}`,
          isRootTarget
            ? {
                // 工具放置消息由预览帧提供，运行时是放置描述。
                targetTid: (placement as ToolPlacement).targetTid,
                position: (placement as ToolPlacement).position,
              }
            : {
                targetTid: null,
                position: "root-end",
              },
          tool !== "draw",
        );
        tool === "draw" &&
          deps.cacheFeedbackLabel(
            // 保持原实现：类型声明与运行时不一致，断言不改变运行时行为。
            `${(deps.modelRef.current.state(deps.rootName) as InsertTemplateState | null | undefined)?.path ?? deps.filePath}: drew a freehand SVG path \u2014 use the screenshot tool to view it`,
          );
        if (tool === "text") {
          let previewFrame = deps.getPreviewFrame(),
            textSink: { readonly typed: string; readonly until: number } | null =
              previewFrame && insertedTids && insertedTids.length > 0 && textInput !== null
                ? attachDeferredTextSink(textInput, {
                    key: (typed?: unknown): void =>
                      pickerHeldTextKey(previewFrame, typed),
                    drop: (isKept?: boolean): void => {
                      !isKept &&
                        deps.pendingTextTargetTidRef.current === insertedTids[0] &&
                        (deps.pendingTextTargetTidRef.current = null);
                      dropPickerInsertedTextEdit(
                        previewFrame,
                        isKept,
                      );
                    },
                  })
                : null;
          !previewFrame || !insertedTids || !textSink
            ? (textInput !== null &&
                finishDeferredTextInput("edit", textInput),
              previewFrame &&
                !hasDeferredTextSink() &&
                dropPickerInsertedTextEdit(previewFrame, false))
            : ((deps.pendingTextTargetTidRef.current = insertedTids[0]),
              startPickerInsertedTextEdit(
                previewFrame,
                insertedTids[0],
                deps.rootName,
                textSink.typed,
                textSink.until,
              ));
        }
        // 工具放置消息由预览帧提供，运行时是放置描述。
        if ((placement as ToolPlacement).rect && isRootTarget && (placement as ToolPlacement).targetTid! != null) {
          // 保持原实现：类型声明与运行时不一致，断言不改变运行时行为。
          let docState = deps.modelRef.current.state(deps.rootName) as InsertTemplateState | null | undefined;
          if (
            docState &&
            // 工具放置消息由预览帧提供，运行时是放置描述。
            !docState.model.inlineStyleValue((placement as ToolPlacement).targetTid!, "position")
          ) {
            let targetElement = docState.model.element((placement as ToolPlacement).targetTid!),
              previewFrame = deps.getPreviewFrame();
            ((previewFrame
              ? await inspectPickerSelection(
                  previewFrame,
                  // 工具放置消息由预览帧提供，运行时是放置描述。
                  (placement as ToolPlacement).targetTid!,
                  deps.rootName,
                  ["position"],
                )
              : null
            )?.computed.position ?? "static") === "static" &&
              // 工具放置消息由预览帧提供，运行时是放置描述。
              docState.model.element((placement as ToolPlacement).targetTid!) === targetElement &&
              (docState.model.setStyleProperty(
                (placement as ToolPlacement).targetTid!,
                "position",
                "relative",
              ),
              deps.pushLiveModel(deps.rootName, docState),
              deps.markModelDirty(deps.rootName),
              deps.incrementSessionEpoch());
          }
        }
        // 工具放置消息由预览帧提供，运行时是放置描述。
        (tool !== "draw" || (placement as ToolPlacement).endTool) && deps.setTool("select");
      }











interface InsertImageFilesIntoArtboardDependencies {
  readonly fileDirectory: string;
  incrementSessionEpoch(): void;
  markModelDirty(templateName: string): void;
  readonly modelRef: Ref<{ state(templateName: string): unknown }>;
  readonly pendingStampEditsRef: Ref<Record<string, unknown>[]>;
  readonly projectPath: string;
  pushLiveModel(templateName: string, state: unknown): void;
  readonly rootName: string;
  showToast(message: string, variant?: "info" | "error"): void;
  insertHtml(html: string, undoLabel: string, placement: InsertPlacement, shouldSelect?: boolean): number[] | undefined;
  readonly typingQuietScheduler: { shown(): unknown };
  readonly entryCheckPromiseRef: Ref<Promise<unknown> | null>;
}

/** 粘贴或拖入图片文件后运行：读取图片尺寸，按落点找到可容纳的容器（含幻灯片舞台、空画板），上传并插入图片元素，失败或目标不能放图片时提示。 */
export async function insertImageFilesIntoArtboard(deps: InsertImageFilesIntoArtboardDependencies, dataset: unknown,
        files: File[] | undefined,
        dropContext: unknown): Promise<boolean | void> {
        let shownBox: unknown =
            // 拖放消息由预览帧提供，运行时是媒体数据集。
            (dataset as MediaDataset).source === "paste" ? null : deps.typingQuietScheduler.shown(),
          verb: string =
            (dataset as MediaDataset).source === "paste" ? "pasted" : "dropped",
          // 保持原实现：缺失时与原来一样抛错。
          sizePromises: Promise<unknown>[] = files!.map(
            (file: File): Promise<unknown> =>
              imageHeaderDimensions(file),
          ),
          // 保持原实现：缺失时与原来一样抛错。
          previewPromises: Promise<unknown>[] = files!.map(
            (file: File, index: number): Promise<unknown> =>
              (isSvgFile(file)
                ? previewImageFile(file)
                : Promise.all([
                    // receiveFileDrops 的返回值，运行时是拖放会话。
                    (dropContext as MediaDropContext).sized[index],
                    sizePromises[index],
                  ]).then(
                    ([isSized, head]: [unknown, unknown]): unknown =>
                      isSized
                        ? previewImageFile(file, {
                            sized: true,
                            head: head,
                          })
                        : null,
                  )
              ).catch((): null => null),
          );
        deps.entryCheckPromiseRef.current && (await deps.entryCheckPromiseRef.current);
        let hasTargetTid: boolean =
            // 拖放消息由预览帧提供，运行时是媒体数据集。
            ((dataset as MediaDataset).name ?? deps.rootName) === deps.rootName &&
            (dataset as MediaDataset).targetTid != null,
          slide = (dataset as MediaDataset).slide,
          slideCount = slide?.count,
          slideAnchor: { deck: number; index: number; count: number; label: string | null } | null =
            slide != null &&
            typeof slide == "object" &&
            Number.isInteger(slide.deck) &&
            Number.isInteger(slide.index) &&
            Number.isInteger(slideCount) &&
            (slide.label == null || typeof slide.label == "string") &&
            // 拖放消息由预览帧提供，运行时是媒体数据集。
            ((dataset as MediaDataset).name ?? deps.rootName) === deps.rootName
              ? {
                  deck: slide.deck,
                  index: slide.index,
                  // 保持原实现：缺失时与原来一样抛错。
                  count: slideCount!,
                  label:
                    typeof slide.label == "string"
                      ? slide.label.slice(0, 256)
                      : null,
                }
              : null,
          // 拖放消息由预览帧提供，运行时是媒体数据集。
          point = (dataset as MediaDataset).point,
          validPoint: { x: number; y: number; needsPositioning: boolean } | null =
            point != null &&
            typeof point == "object" &&
            typeof point.x == "number" &&
            Number.isFinite(point.x) &&
            Math.abs(point.x) <= 2e4 &&
            typeof point.y == "number" &&
            Number.isFinite(point.y) &&
            Math.abs(point.y) <= 2e4
              ? {
                  x: point.x,
                  y: point.y,
                  needsPositioning: point.needsPositioning === true,
                }
              : null,
          // 拖放消息由预览帧提供，运行时是媒体数据集。
          at = (dataset as MediaDataset).at,
          roundCoordinate = (coordinate?: unknown): number | null =>
            typeof coordinate == "number" &&
            Number.isFinite(coordinate) &&
            Math.abs(coordinate) <= 2e4
              ? Math.round(coordinate)
              : null,
          atCoordinates: Array<number | null> =
            at != null && typeof at == "object"
              ? [at.x, at.y, at.sx, at.sy, at.w, at.h].map(roundCoordinate)
              : [],
          atRect: {
            x: number;
            y: number;
            sx: number;
            sy: number;
            w: number;
            h: number;
          } | null =
            atCoordinates.length === 6 &&
            atCoordinates.every((coordinate: number | null): boolean => coordinate != null)
              // every 无法把数组元素收窄为非 null，运行时已逐项校验。
              ? {
                  x: atCoordinates[0]!,
                  y: atCoordinates[1]!,
                  sx: atCoordinates[2]!,
                  sy: atCoordinates[3]!,
                  w: atCoordinates[4]!,
                  h: atCoordinates[5]!,
                }
              : null,
          // 保持原实现：类型声明与运行时不一致，断言不改变运行时行为。
          docState = deps.modelRef.current.state(deps.rootName) as InsertTemplateState | null | undefined;
        if (!docState) {
          deps.showToast(
            // 保持原实现：缺失时与原来一样抛错。
            files!.length > 1
              ? uiMessage("inspector.session.couldNotAddImages", { operation: uiOperation(verb) })
              : uiMessage("inspector.session.couldNotAddImage", { operation: uiOperation(verb) }),
            "error",
          );
          return;
        }
        let targetTid: number | null | undefined = hasTargetTid
            ? relocateSingleElementId(
                shownBox,
                docState.model,
                // hasTargetTid 已保证 targetTid 非空；缺失时与原实现一样抛错。
                (dataset as MediaDataset).targetTid as number,
              )
            : null,
          targetElement: Element | null | undefined =
            targetTid != null ? docState.model.element(targetTid) : null,
          // 拖放消息由预览帧提供，运行时是媒体数据集。
          position: string | undefined = (dataset as MediaDataset).position,
          findSlideAnchor = (): Element | null =>
            slideAnchor == null
              ? null
              : docState.model.resolveSlideAnchor(slideAnchor);
        if (slideAnchor) {
          let slideElement = findSlideAnchor();
          slideElement != null &&
            (targetElement == null ||
              !(slideElement === targetElement || slideElement.contains(targetElement))) &&
            ((targetElement = slideElement), (position = "into"));
        }
        targetElement != null &&
          position !== "into" &&
          targetElement.parentElement != null &&
          isDeckStageElement(targetElement.parentElement) &&
          (position = "into");
        let placeholderSrcValue: string =
            "data:image/svg+xml,%3Csvg%20xmlns=%27http://www.w3.org/2000/svg%27%20width=%27320%27%20height=%27200%27%3E%3Crect%20width=%27100%25%27%20height=%27100%25%27%20fill=%27%23b6b0a7%27/%3E%3C/svg%3E",
          neutralAttrs: Record<string, null> = {
            width: null,
            height: null,
            [`${StyleValue}width`]: null,
            [`${StyleValue}aspect-ratio`]: null,
          },
          imageSizes = await Promise.all(sizePromises),
          // 保持原实现：缺失时与原来一样抛错。
          previewResults: unknown[] = files!.map((): null => null);
        previewPromises.forEach((previewPromise: Promise<unknown>, index: number): void => {
          previewPromise.then((preview: unknown): void => {
            previewResults[index] = preview;
          });
        });
        await Promise.resolve();
        // 保持原实现：类型声明与运行时不一致，断言不改变运行时行为。
        let previews: Array<PreviewImage | null> = [...previewResults] as Array<PreviewImage | null>,
          preApplied: Array<{ src: string } | null> = previews.map(
            (preview): { src: string } | null =>
              preview
                ? {
                    src: createDropMarker(preview.url),
                  }
                : null,
          ),
          // receiveFileDrops 的返回值，运行时是拖放会话。
          marks = (dropContext as MediaDropContext).marks,
          dropTid: number | null = null;
        if (targetElement != null) {
          let elementTid = parseInt(
            targetElement.getAttribute(DcTplAttribute) ?? "-1",
            10,
          );
          dropTid =
            elementTid >= 0 && docState.model.element(elementTid) === targetElement
              ? elementTid
              : null;
        }
        if (dropTid == null && slideAnchor != null) {
          let slideStageElement = findSlideAnchor();
          if (slideStageElement != null) {
            let stageTid = parseInt(
              slideStageElement.getAttribute(DcTplAttribute) ?? "-1",
              10,
            );
            stageTid >= 0 &&
              docState.model.element(stageTid) === slideStageElement &&
              ((dropTid = stageTid), (position = "into"));
          }
        }
        let dropContainer: DropContainerView | null =
            dropTid != null
              ? getDropContainer(
                  docState.model.element(dropTid),
                  position,
                )
              : null,
          pointInContainer =
            validPoint != null && dropContainer != null ? validPoint : null,
          emptyArtboardTarget: EmptyArtboardTargetView | null =
            pointInContainer == null && slideAnchor == null && atRect != null
              ? emptyArtboardDropTarget(docState.model)
              : null,
          rootContainer: DropContainerView | null =
            emptyArtboardTarget != null && dropTid != null && dropTid !== emptyArtboardTarget.page
              ? rootDropContainer(
                  docState.model,
                  emptyArtboardTarget,
                  dropTid,
                )
              : null,
          fileDropTarget =
            emptyArtboardTarget != null &&
            (rootContainer == null ||
              !rootContainer.takesFiles ||
              (rootContainer.top === dropTid && position !== "into"))
              ? atRect
              : null;
        pointInContainer?.needsPositioning &&
          dropTid != null &&
          !docState.model.inlineStyleValue(dropTid, "position") &&
          docState.model.setStyleProperty(dropTid, "position", "relative");
        let dropWidth = (preview: PreviewImage): number =>
            dropContainer
              ? droppedImageWidth(preview, dropContainer.w, dropContainer.h)
              : fileDropTarget
                ? Math.round(
                    Math.min(preview.width, Math.max(48, fileDropTarget.w * 0.6)),
                  )
                : preview.width,
          clampPosition: ((index: number, width: number, height: number) => { left: number; top: number }) | null =
            pointInContainer == null || dropContainer == null
              ? null
              : (
                  index: number,
                  width: number,
                  height: number,
                ): { left: number; top: number } =>
                  clampDroppedImagePosition(
                    pointInContainer.x - width / 2 + index * 24,
                    pointInContainer.y - height / 2 + index * 24,
                    width,
                    height,
                    dropContainer.w,
                    dropContainer.h,
                  ),
          positionFor: ((index: number, width: number, height: number) => { left: number; top: number }) | null =
            clampPosition ??
            (fileDropTarget == null
              ? null
              : (
                  index: number,
                  width: number,
                  height: number,
                ): { left: number; top: number } =>
                  fileDropPosition(
                    fileDropTarget,
                    index,
                    width,
                    height,
                  ));
        atRect != null &&
          // 保持原实现：缺失时与原来一样抛错。
          files!.forEach((file: File, index: number): void => {
            // 保持原实现：类型声明与运行时不一致，断言不改变运行时行为。
            let preview = previews[index] ?? (imageSizes[index] as PreviewImage | undefined),
              width: number = preview
                ? fileDropTarget
                  ? dropWidth(preview)
                  : Math.round(
                      Math.min(
                        preview.width,
                        Math.max(48, atRect.w * 0.5),
                      ),
                    )
                : 320,
              height: number = preview
                ? Math.max(
                    1,
                    Math.round((width * preview.height) / preview.width),
                  )
                : 200,
              { left: left, top: top } = fileDropTarget
                ? fileDropPosition(
                    fileDropTarget,
                    index,
                    width,
                    height,
                  )
                : {
                    left:
                      atRect.x + atRect.sx - width / 2 + index * 24,
                    top:
                      atRect.y + atRect.sy - height / 2 + index * 24,
                  };
            // receiveFileDrops 的返回值，运行时是拖放会话。
            (dropContext as MediaDropContext).place(index, {
              x: Math.round(left - atRect.sx),
              y: Math.round(top - atRect.sy),
              w: width,
              h: height,
            });
          });
        // 保持原实现：缺失时与原来一样抛错。
        let imageHtml: string = files!.map(
            (file: File, index: number): string => {
              // 保持原实现：类型声明与运行时不一致，断言不改变运行时行为。
              let preview = previews[index] ?? (imageSizes[index] as PreviewImage | undefined),
                width: number | null = preview ? dropWidth(preview) : null,
                sizeStyle: string =
                  preview && width != null
                    ? `; width: ${width}px; aspect-ratio: ${preview.width} / ${preview.height}`
                    : "",
                sizeAttrs: string =
                  preview && width != null
                    ? ` width="${width}" height="${Math.max(1, Math.round((width * preview.height) / preview.width))}"`
                    : "",
                src: string = preApplied[index]?.src ?? placeholderSrcValue,
                backgroundStyle: string = preApplied[index]
                  ? " background-color: #b6b0a7;"
                  : "",
                positionStyle: string =
                  dropContainer != null ? " position: relative; z-index: 1;" : "";
              if (positionFor) {
                let placedWidth: number = width ?? 320,
                  placedHeight: number =
                    preview && width != null
                      ? Math.max(
                          1,
                          Math.round(
                            (width * preview.height) / preview.width,
                          ),
                        )
                      : 200,
                  { left: left, top: top } = positionFor(
                    index,
                    placedWidth,
                    placedHeight,
                  );
                positionStyle = ` position: absolute; left: ${left}px; top: ${top}px;${clampPosition ? " z-index: 1;" : ""}`;
              }
              return `<img src="${src}" alt="" data-dc-drop="${marks[index]}"${sizeAttrs} style="max-width: 100%; height: auto; display: block;${backgroundStyle}${positionStyle} object-fit: cover${sizeStyle}">`;
            },
          ).join(`
`),
            insertedElements: Array<Element | null | undefined> = (
            deps.insertHtml(
              imageHtml,
              `image-drop-${Date.now()}`,
              fileDropTarget && emptyArtboardTarget
                ? emptyArtboardTarget.placement
                : dropTid != null
                  ? {
                      targetTid: dropTid,
                      position: position,
                    }
                  : {
                      targetTid: null,
                      position: "root-end",
                    },
            ) ?? []
          ).map((tid: number): Element | null | undefined => docState.model.element(tid));
        if (insertedElements.every((element: Element | null | undefined): boolean => element == null)) {
          deps.showToast(
            uiMessage("inspector.session.targetCannotHoldImages", { operation: uiOperation(verb === "pasted" ? "select" : "drop onto") }),
            "error",
          );
          return;
        }
        let currentDocState = (): InsertTemplateState =>
          // 保持原实现：类型声明与运行时不一致，断言不改变运行时行为。
          (deps.modelRef.current.state(deps.rootName) as InsertTemplateState | null | undefined) ?? docState;
        markDropPerformance("insert");
        let unregisterMarkers: Array<() => void> = marks.map(registerHiddenPickerTag);
        // receiveFileDrops 的返回值，运行时是拖放会话。
        (dropContext as MediaDropContext).landed();
        let failedCount: number = await insertUploadedFiles({
          files: files,
          targets: insertedElements,
          upload: (file: File): Promise<unknown> =>
            uploadDesignFile(deps.projectPath, deps.fileDirectory, file),
          preview: (file: File): Promise<unknown> | unknown =>
            // 保持原实现：缺失时与原来一样抛错。
            previewPromises[files!.indexOf(file)] ??
            previewImageFile(file),
          preApplied: preApplied,
          patch: (element: Element, attrs: Record<string, string | null | undefined>): boolean => {
            let latestDoc = currentDocState(),
              elementTid = parseInt(
                element.getAttribute(DcTplAttribute) ?? "-1",
                10,
              );
            if (elementTid < 0 || latestDoc.model.element(elementTid) !== element)
              return false;
            for (let [attrName, attrValue] of Object.entries(
              attrs,
            ))
              attrName.startsWith(StyleValue)
                ? latestDoc.model.setStyleProperty(
                    elementTid,
                    attrName.slice(StyleValue.length),
                    // 保持原实现：类型声明与运行时不一致，断言不改变运行时行为。
                    attrValue as string | null,
                  )
                : latestDoc.model.setAttribute(elementTid, attrName, attrValue as string | null);
            deps.pushLiveModel(deps.rootName, latestDoc);
            deps.markModelDirty(deps.rootName);
            deps.incrementSessionEpoch();
            return true;
          },
          relocate: (src?: string): Element | null =>
            currentDocState().model.elementsByAttr("src", src)[0] ?? null,
          relocateByMarker: (index: number): Element | null =>
            currentDocState().model.elementsByAttr(
              "data-dc-drop",
              marks[index],
            )[0] ?? null,
          markerCleanupAttrs: (): Record<string, null> => ({
            "data-dc-drop": null,
            [`${StyleValue}background-color`]: null,
          }),
          readSrc: (element: Element): string | null =>
            element.getAttribute("src"),
          onStage: (stage?: string): void => {
            markDropPerformance(stage);
          },
          onSettled: (src?: string, attrs?: Record<string, unknown>): unknown =>
            rememberImageInsert(deps.pendingStampEditsRef.current, {
              name: deps.rootName,
              src: src,
              attrs: attrs,
            }),
          previewAttrs: (preview: PreviewImage, index: number): Record<string, string | null> => {
            let width: number = dropWidth(preview),
              height: number = Math.max(
                1,
                Math.round((width * preview.height) / preview.width),
              ),
              previewAttrs: Record<string, string | null> = {
                width: String(width),
                height: String(height),
                [`${StyleValue}width`]: `${width}px`,
                [`${StyleValue}aspect-ratio`]: `${preview.width} / ${preview.height}`,
              };
            if (positionFor) {
              let { left: left, top: top } = positionFor(
                index,
                width,
                height,
              );
              previewAttrs[`${StyleValue}left`] = `${left}px`;
              previewAttrs[`${StyleValue}top`] = `${top}px`;
            }
            return previewAttrs;
          },
          yieldCleanupAttrs: (preview?: PreviewImage): Record<string, null> =>
            positionFor
              ? {
                  width: null,
                  height: null,
                  [`${StyleValue}aspect-ratio`]: null,
                }
              : neutralAttrs,
          revertAttrs: (index: number): Record<string, string | null> => {
            if (!positionFor) return neutralAttrs;
            let { left: left, top: top } = positionFor(
              index,
              320,
              200,
            );
            return {
              ...neutralAttrs,
              [`${StyleValue}left`]: `${left}px`,
              [`${StyleValue}top`]: `${top}px`,
            };
          },
          insertPinned: (index: number): boolean =>
            (previews[index] ?? imageSizes[index]) != null,
          placeholderSrc: placeholderSrcValue,
        }).finally((): void => {
          for (let unregister of unregisterMarkers) unregister();
        });
        failedCount > 0 &&
          deps.showToast(
            // 保持原实现：缺失时与原来一样抛错。
            files!.length > 1
              ? uiMessage("inspector.session.couldNotAddSomeImages", { failed: String(failedCount), total: String(files!.length), operation: uiOperation(verb) })
              : uiMessage("inspector.session.couldNotAddImage", { operation: uiOperation(verb) }),
            "error",
          );
        return failedCount === 0;
      }

interface RouteDroppedMediaFilesDependencies {
  readonly filePath: string;
  readonly modelRef: Ref<{ state(templateName: string): unknown }>;
  onDropVideos?(files: File[], options: { at: unknown; verb: string; after: number }): unknown;
  readonly rootName: string;
  showToast(message: string, variant?: "info" | "error"): void;
  insertImageFiles(dataset: MediaDataset, files: File[], dropContext: MediaDropContext): Promise<unknown>;
  readonly pendingImageDropsRef: Ref<number>;
  readonly previewFrameRef: Ref<HTMLIFrameElement | null>;
}

/** 文件拖入或粘贴到画板时运行：筛出图片与视频，视频交给视频上传流程，其余文件提示不支持，图片交给插图流程并在结束后清理拖放状态。 */
export async function routeDroppedMediaFiles(deps: RouteDroppedMediaFilesDependencies, dataset: unknown): Promise<unknown> {
        // 拖放消息由预览帧提供，运行时是媒体数据集。
        let files: File[] = ((dataset as MediaDataset).files as File[] ?? []).filter(
            (file: File): boolean => file instanceof File,
          ),
          imageFiles: File[] = files
            .filter(
              (file: File): boolean => file.type.startsWith("image/"),
            )
            .slice(0, 6),
          // 保持原实现：缺失时与原来一样抛错。
          videoFiles: File[] = files!.filter(isVideoFile),
          verb: string =
            // 拖放消息由预览帧提供，运行时是媒体数据集。
            (dataset as MediaDataset).source === "paste" ? "pasted" : "dropped",
          at = (dataset as MediaDataset).at,
          isValidCoordinate = (coordinate?: unknown): boolean =>
            typeof coordinate == "number" &&
            Number.isFinite(coordinate) &&
            Math.abs(coordinate) <= 2e4,
          dropRect: MediaDataset["at"] =
            at != null &&
            typeof at == "object" &&
            isValidCoordinate(at.x) &&
            isValidCoordinate(at.y) &&
            isValidCoordinate(at.sx) &&
            isValidCoordinate(at.sy) &&
            isValidCoordinate(at.w) &&
            isValidCoordinate(at.h)
              ? {
                  x: Math.round(at.x),
                  y: Math.round(at.y),
                  sx: Math.round(at.sx),
                  sy: Math.round(at.sy),
                  w: Math.round(at.w),
                  h: Math.round(at.h),
                }
              : null;
        videoFiles.length > 0
          // 拖放消息由预览帧提供，运行时是媒体数据集。
          ? (dataset as MediaDataset).slide != null ||
            // 保持原实现：类型声明与运行时不一致，断言不改变运行时行为。
            (deps.modelRef.current.state(deps.rootName) as InsertTemplateState | null | undefined)?.model.findDeckStage() != null ||
            deps.previewFrameRef.current?.contentDocument?.querySelector(
              "deck-stage",
            ) != null
            ? deps.showToast(CanvasWorkingStateHandler("artboard"))
            : deps.onDropVideos
              ? deps.onDropVideos(videoFiles, {
                  at: dropRect,
                  verb: verb,
                  after: imageFiles.length,
                })
              : deps.showToast(
                  videoUploadFailureMessage("unavailable"),
                )
          : imageFiles.length === 0 &&
            Date.now() - deps.pendingImageDropsRef.current > 5e3 &&
            ((deps.pendingImageDropsRef.current = Date.now()),
            deps.showToast(
              // 拖放消息由预览帧提供，运行时是媒体数据集。
              (dataset as MediaDataset).refuse === true
                ? uiMessage("inspector.session.filesCanTBeDropped")
                : uiMessage("inspector.session.onlyImagesAndMp4Mov", { operation: uiOperation(verb) }),
            ));
        if (imageFiles.length === 0) return;
        let dropSession: MediaDropContext = receiveFileDrops(
          imageFiles,
          deps.filePath,
          at != null &&
            typeof at == "object" &&
            isValidCoordinate(at.x) &&
            isValidCoordinate(at.y)
            ? {
                x: at.x,
                y: at.y,
              }
            : null,
        );
        try {
          // 拖放消息由预览帧提供，运行时是媒体数据集。
          return await deps.insertImageFiles(dataset as MediaDataset, imageFiles, dropSession);
        } finally {
          dropSession.end();
        }
      }

interface UploadReplacementImageDependencies {
  readonly fileDirectory: string;
  incrementSessionEpoch(): void;
  markModelDirty(templateName: string): void;
  readonly modelRef: Ref<{ state(templateName: string): unknown }>;
  onHistoryDrop?(direction: "undo" | "redo"): void;
  readonly pendingStampEditsRef: Ref<Record<string, unknown>[]>;
  readonly projectPath: string;
  pushLiveModel(templateName: string, state: unknown): void;
  readonly readOnlyRef: Ref<boolean>;
  readonly rootName: string;
  showToast(message: string, variant?: "info" | "error"): void;
  pushUndoEdit(templateName: string, key: string, state: unknown): unknown;
  editSelectionProperty(property: string, value: unknown): unknown;
  readonly replacementImageUploadsRef: Ref<WeakMap<Element, number>>;
  readonly selectionRef: Ref<SessionSelection | null>;
  readonly undoEditGroupRef: Ref<{ name?: string; key?: string } | null>;
  readonly lastEditedTemplateRef: Ref<string | null>;
  cacheFeedbackLabel(label: string, key?: string): unknown;
}

/** 替换选中图片时运行：把用户选择的文件上传到作品目录，多选时统一改 src，单选时替换图片并记录撤销、推送实时模型；上传失败时提示。 */
export async function uploadReplacementImage(deps: UploadReplacementImageDependencies, file: File): Promise<boolean | void> {
        let current = deps.selectionRef.current;
        if (!current || deps.readOnlyRef.current || current.name !== deps.rootName)
          return;
        // 保持原实现：类型声明与运行时不一致，断言不改变运行时行为。
        let docState = deps.modelRef.current.state(current.name) as InsertTemplateState | null | undefined;
        if (!docState) return;
        let currentDocState = (): InsertTemplateState =>
            // 保持原实现：类型声明与运行时不一致，断言不改变运行时行为。
            (deps.modelRef.current.state(current.name) as InsertTemplateState | null | undefined) ?? docState,
          existingTids: number[] = current.tids.filter(
            (tid: number): boolean =>
              docState.model.element(tid) != null,
          );
        if (existingTids.length === 0) return;
        if (existingTids.length > 1) {
          try {
            let { src: uploadedSrc }: { src: unknown } = await uploadDesignFile(deps.projectPath, deps.fileDirectory, file);
            deps.editSelectionProperty("@src", uploadedSrc);
          } catch (uploadError: unknown) {
            console.error("[dc-editor] image pick upload failed:", uploadError);
            deps.showToast(uiMessage("inspector.session.couldNotUploadTheImage"), "error");
            return false;
          }
          return;
        }
        let imageTid: number = existingTids[0],
          imageElement = docState.model.element(imageTid);
        if (imageElement == null) return;
        let uploadToken: number = (deps.replacementImageUploadsRef.current.get(imageElement) ?? 0) + 1;
        deps.replacementImageUploadsRef.current.set(imageElement, uploadToken);
        let undoKey: string = `src-pick-${Date.now()}`,
          redoSnapshot: unknown[] | null = null,
          {
            failed: failed,
            relName: relName,
            src: replacedSrc,
            applied: applied,
          }: { failed?: boolean; relName?: string | null; src?: string | null; applied?: boolean } = await replaceSelectedImage({
            file: file,
            el: imageElement,
            getModel: (): InsertModel => currentDocState().model,
            isCurrent: (): boolean =>
              deps.replacementImageUploadsRef.current.get(imageElement) === uploadToken,
            upload: (uploadFile: File) =>
              uploadDesignFile(
                deps.projectPath,
                deps.fileDirectory,
                uploadFile,
              ),
            pushUndo: (): void => {
              let state = currentDocState();
              redoSnapshot = state.redo.slice();
              deps.pushUndoEdit(current.name, undoKey, state);
            },
            afterPatch: (): void => {
              deps.lastEditedTemplateRef.current = current.name;
              deps.pushLiveModel(current.name, currentDocState());
              deps.markModelDirty(current.name);
              deps.incrementSessionEpoch();
            },
            recordSettled: (settled?: Record<string, unknown>): unknown =>
              rememberImageInsert(deps.pendingStampEditsRef.current, {
                name: current.name,
                ...settled,
              }),
          });
        if (failed) {
          let pendingUndo = deps.undoEditGroupRef.current,
            latestState = currentDocState();
          pendingUndo &&
            pendingUndo.name === current.name &&
            pendingUndo.key === undoKey &&
            redoSnapshot != null &&
            latestState.undo.length > 0 &&
            (latestState.undo.pop(),
            (latestState.redo = redoSnapshot),
            deps.onHistoryDrop?.("undo"),
            (deps.undoEditGroupRef.current = null));
          return deps.replacementImageUploadsRef.current.get(imageElement) === uploadToken
            ? (deps.showToast(uiMessage("inspector.session.couldNotUploadTheImage"), "error"), false)
            : undefined;
        } else
          relName != null &&
            applied &&
            deps.cacheFeedbackLabel(
              `${docState.path}: set @src=${replacedSrc ?? "./" + relName} on img`,
              `${docState.path}:@src:${imageTid}`,
            );
      }
