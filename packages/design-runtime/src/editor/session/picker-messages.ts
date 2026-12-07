import { uiMessage } from "@minedesign/contracts/ui-messages";
import { focusCanvasDocument } from "../../canvas/focus";
import { createWorkingCommitRecord as createWorkingTextEdit } from "../../canvas/working-state";
import { normalizeComputedStyleCarry, normalizeFrozenLayoutStyle, parsePastedElementKinds, parsePastedElementRects, parseVectorElements } from "../clipboard/layout-snapshots";
import { clipboardContainsFileNames } from "../clipboard/native";
import { afterClipboardSettled, getActiveClipboardSource } from "../clipboard/state";
import { canEditBoundComponentProps, templatePropReferences } from "../components/inferred-metadata";
import { parsePropsMetadata } from "../components/prop-validation";
import { emitEditorEvent } from "../events/runtime";
import { boundedPasteText, foreignArtboardPasteContext, collectEditablePropNames, editorStillLoadingMessage, normalizePasteStamp } from "../inspector/editor";
import { clampPopoverAnchorTop, clampPopoverToCanvas } from "../inspector/popover-position";
import { KeyboardPasteLabel } from "../keyboard/paste";
import { normalizePickerPayload, validateResizeMessage, validateRotateMessage } from "../layout/frozen-style";
import { isEditableComponentName } from "../media/object-crop";
import { isVideoFile } from "../media/video-upload";
import { setPickerTool, startPickerTextEdit, startPickerTextEditAt } from "../picker/bridge";
import { getPickerPropsMetadata } from "../picker/inspection";
import { DcEditorEvtValue, parseDirectiveMap } from "../picker/runtime-script";
import { clientPointToArtboard } from "../selection/tree-navigation";
import { finishDeferredTextInput, resetDeferredTextPointer } from "../text/deferred-input";
import { isSuccessfulTextListEdit, normalizeTextEditListState, sameTextEditListState } from "../text/list-state";
import { hasBlockingEditorOverlay } from "../text/typing-target";
import { passiveEditorEvents, runtimeDesignTool } from "../tools";
import { isPreviewMessage } from "../../platform/file-content";
import { isImageFile } from "../../platform/image-processing";
import type { PreviewFrame, PreviewTarget, Ref } from "./selection-state";
import type { SessionSelection } from "../../contracts/canvas";
import type { PickerPayload } from "../../contracts/session-editor";
import type { StyleGestureEvent, RotationGestureEvent } from "../session";
import type { FinishedTextEdit } from "./text-edit";
import type { ComponentDocumentView } from "../components/inferred-metadata";
import type { ClipboardPastedVectorInput } from "../clipboard/layout-snapshots";
import type { EditorModelEntry } from "../../contracts/editor-model";
type TemplateState = EditorModelEntry;

/** 文字编辑的列表状态（normalizeTextEditListState 的结果）；tid 为 null 表示没有定位到元素。 */
export interface TextEditState {
  readonly tid: number | null;
}
interface Point {
  readonly x: number;
  readonly y: number;
}
interface TextEditCommit {
  readonly tid: number | null;
  readonly edit: unknown;
}
/** 打字静默期调度器，决定何时可以合并保存。 */
export interface TypingQuietScheduler {
  boxOpen(): void;
  boxClosed(): void;
  dragLive(live: boolean): void;
  beat(): void;
}
/** 模板状态里的撤销栈、模型等结构由编辑模型定义，此处仅作不透明传递。 */
interface TemplateModel {
  tagName(node: number): string | null;
  attributes(node: number): Record<string, string | undefined>;
  isTextEditable(node: number): boolean;
  /** 实际模型提供；入口的 SessionModel 声明里未列出。 */
  rootText?(): string;
  wrapTextRuns?(node: number, wholeOnly: boolean): Element[];
}


interface PickerMessageDependencies {
  readonly frame: {
    readonly active: boolean;
    readonly readOnly: boolean;
    readonly previewFrameRef: Ref<PreviewFrame | null>;
    readonly getPreviewFrame: () => PreviewTarget | null | undefined;
    readonly sessionAliveRef: Ref<boolean>;
    readonly isEditorActiveRef: Ref<boolean>;
    readonly isEditorMountedRef: Ref<boolean>;
    readonly onEditInput: (() => void) | undefined;
    readonly onPointerPresence: ((inside: boolean) => void) | undefined;
    readonly onPointerAt: ((point: Point, screenPoint?: Point) => void) | undefined;
    readonly lastCanvasFocusTimeRef: Ref<number>;
    readonly isPickerDraggingRef: Ref<boolean>;
    readonly isPickerBoxSelectingRef: Ref<boolean>;
    readonly toolRef: Ref<string>;
    readonly chooseEditorTool: (tool: string, shouldToggleTool?: boolean) => void;
    readonly setDirectivesByElement: (directives: Record<number, import("../../contracts/outline").OutlineDirectiveEntry>) => void;
  };
  readonly textEditing: {
    readonly typingQuietScheduler: TypingQuietScheduler;
    readonly pendingTextStateRef: Ref<TextEditState | null>;
    readonly pendingTextCommitRef: Ref<TextEditCommit | null>;
    readonly pendingTextTargetTidRef: Ref<number | null>;
    readonly commitOpenTextEditRef: Ref<unknown> | undefined;
    readonly finishOpenTextEditRef: Ref<(shouldClassifyEdit?: boolean, onResolveEditedTid?: (tid: number | null | undefined) => void) => Promise<string | boolean | undefined>>;
    readonly finishOpenTextEdit: () => Promise<unknown>;
    readonly finishTextEdit: (edit: FinishedTextEdit) => void;
    readonly setPendingTextState: (update: (previous?: TextEditState | null) => TextEditState | null | undefined) => void;
    readonly textEditOpenStateRef: Ref<boolean>;
    readonly onTextEditEndedRef: Ref<(() => void) | undefined>;
    readonly setLinkEditor: (editor: { href: string; collapsed: boolean; x: number; y: number; anchorTop: number; canvasTop: number; isElementLink?: boolean; hostTid?: number; hostName?: string } | null) => void;
    readonly setTextEditTargetTid: (tid: number | null) => void;
    readonly showInstanceTextHint: (instanceTid: number, componentName: string) => void;
  };
  readonly template: {
    readonly rootName: string;
    readonly modelRef: Ref<{ state(templateName: string): TemplateState | null | undefined }>;
    readonly dcPropsRef: Ref<{ propsMeta?: unknown }>;
    readonly ensureModel: (templateName: string) => Promise<TemplateState | null | undefined>;
    readonly streamingTemplateNames: ReadonlySet<string>;
    readonly recoverMissingTemplate: () => unknown;
    readonly pushUndoEdit: (templateName: string, key: string, state: TemplateState) => unknown;
    readonly revokeUndoEdit: (state: TemplateState, didPushUndo: boolean, previousRedoEntries: import("../undo/history").UndoEntry[]) => unknown;
    readonly commitStructuralEdit: (state: TemplateState, wrappedTextRuns: Element[], feedbackLabel?: string) => unknown;
  };
  readonly selection: {
    readonly selectionRef: Ref<SessionSelection | null>;
    readonly selectionSequenceRef: Ref<number>;
    readonly clearedSelectionSequenceRef: Ref<number>;
    readonly advanceSelectionSequence: () => number;
    readonly clearSelectionRef: () => void;
    readonly invalidateSelection: () => void;
    readonly markSelectionCleared: () => void;
    readonly foreignClipboardExpiryRef: Ref<number>;
    readonly setSelection: (selection: SessionSelection | null) => void;
    readonly setForeignSelection: (selection: { html: string } | null) => void;
    readonly selectElements: (templateName: string, tids: number[], tag?: unknown, instances?: unknown) => unknown;
  };
  readonly gestures: {
    readonly previewLiveStyle: (preview: PickerPayload) => unknown;
    readonly cancelStylePreview: (preview: StyleGestureEvent) => unknown;
    readonly previewMoveGesture: (gesture: PickerPayload) => unknown;
    readonly cancelMovePreview: (gesture: PickerPayload) => unknown;
    readonly commitMoveGesture: (gesture: PickerPayload) => unknown;
    readonly commitResizeGesture: (gesture: PickerPayload) => unknown;
    readonly commitElementRotation: (gesture: RotationGestureEvent) => unknown;
    readonly commitGroupTransform: (kind: "rotate" | "resize", gestureKey: string | undefined, name: string, members: unknown) => unknown;
    readonly moveStrokeEndpoint: (gesture: PickerPayload) => unknown;
  };
  readonly insertion: {
    readonly setInsertionMenuPosition: (position: { at?: Point; x: number; y: number }) => void;
    readonly lastContextMenuShortcutTimeRef: Ref<number>;
    readonly isClipboardFeatureEnabled: boolean;
    readonly placeToolElementRef: Ref<(payload: unknown) => unknown>;
    readonly routeMediaDropRef: Ref<(payload: unknown) => unknown>;
    readonly pasteMediaFilesRef: Ref<(files: File[]) => unknown>;
    readonly pasteClipboardElementsRef: Ref<(options?: { inTabOnly?: boolean; seen?: unknown }) => unknown>;
    readonly routeForwardedKey: ((action: string, payload?: { stamp: unknown; seen: unknown }) => unknown) | undefined;
  };
  readonly feedback: {
    readonly showToast: (message: string, variant?: string) => unknown;
    readonly showDeduplicatedToast: (message: string) => unknown;
  };
}

/** 预览帧发来编辑器事件时运行：校验来源与只读状态，再按事件类型分发到选择、文本编辑、手势、插入和样式预览等动作。 */
export function routePickerMessage(deps: PickerMessageDependencies, previewMessage: MessageEvent<Record<string, PickerPayload | undefined>> | undefined): void {
  const { active, readOnly, previewFrameRef, onEditInput, onPointerPresence, onPointerAt, lastCanvasFocusTimeRef, isPickerDraggingRef, isPickerBoxSelectingRef, setDirectivesByElement } = deps.frame;
  const { typingQuietScheduler, pendingTextStateRef, finishOpenTextEdit, finishTextEdit, onTextEditEndedRef, setLinkEditor } = deps.textEditing;
  const { rootName } = deps.template;
  const { previewLiveStyle, cancelStylePreview, previewMoveGesture, cancelMovePreview, commitMoveGesture, commitResizeGesture, commitElementRotation, commitGroupTransform, moveStrokeEndpoint } = deps.gestures;
  const { placeToolElementRef, routeMediaDropRef } = deps.insertion;
  if (
    !active ||
    // 保持原实现：缺失时与原来一样抛错。
    !isPreviewMessage(previewMessage!, previewFrameRef.current)
  )
    return;
  // 保持原实现：缺失时与原来一样抛错。
  let pickerEvent: PickerPayload | undefined = previewMessage!.data?.[DcEditorEvtValue];
  if (
    !pickerEvent ||
    (readOnly && !passiveEditorEvents.has(pickerEvent.type))
  )
    return;
  !(
    pickerEvent.type === "select" ||
    pickerEvent.type === "chrome" ||
    pickerEvent.type === "directiveState" ||
    pickerEvent.type === "zoom" ||
    pickerEvent.type === "panZoom" ||
    pickerEvent.type === "panHold" ||
    pickerEvent.type === "pointerPresence" ||
    pickerEvent.type === "pointerAt" ||
    pickerEvent.type === "textEditBlur" ||
    pickerEvent.type === "boxLive" ||
    pickerEvent.type === "boxEnd" ||
    pickerEvent.type === "boxCancel" ||
    pickerEvent.type === "modifierKey"
  ) &&
    !readOnly &&
    onEditInput?.();
  (pickerEvent.type === "textEdit" ||
    pickerEvent.type === "textEditEnd" ||
    pickerEvent.type === "foreignTextEdit") &&
    queueMicrotask(typingQuietScheduler.boxClosed);
  if (pickerEvent.type === "pointerPresence") {
    onPointerPresence?.(pickerEvent.inside === true);
    return;
  }
  if (pickerEvent.type === "pointerAt") {
    if (!onPointerAt) return;
    let previewFrameElement = previewFrameRef.current,
      artboardPointer = previewFrameElement
        ? clientPointToArtboard(
            pickerEvent.x,
            pickerEvent.y,
            previewFrameElement.getBoundingClientRect(),
            previewFrameElement.offsetWidth,
          )
        : null;
    if (artboardPointer) {
      const { screenX, screenY } = pickerEvent;
      const screenPoint = Number.isFinite(screenX) && Number.isFinite(screenY)
        // 坐标已用 Number.isFinite 校验，运行时是 { x, y }。
        ? ({ x: screenX, y: screenY } as Point)
        : undefined;
      onPointerAt(artboardPointer, screenPoint);
    }
    return;
  }
  if (pickerEvent.type === "dragState") {
    isPickerDraggingRef.current = pickerEvent.live === true;
    pickerEvent.live === true
      ? typingQuietScheduler.dragLive(true)
      : setTimeout((): void => typingQuietScheduler.dragLive(false));
    return;
  }
  if (
    pickerEvent.type === "boxLive" ||
    pickerEvent.type === "boxEnd" ||
    pickerEvent.type === "boxCancel"
  ) {
    isPickerBoxSelectingRef.current = pickerEvent.type === "boxLive";
    return;
  }
  if (pickerEvent.type === "textEditState") {
    routeTextEditState(deps, pickerEvent);
    return;
  }
  if (pickerEvent.type === "canvasPointerDown") {
    let hasUserActivation: boolean = navigator.userActivation?.isActive === true;
    hasUserActivation && resetDeferredTextPointer();
    let now: number = Date.now();
    if (!hasUserActivation || now - lastCanvasFocusTimeRef.current < 250) return;
    lastCanvasFocusTimeRef.current = now;
    focusCanvasDocument();
    return;
  }
  if (pickerEvent.type === "stylePreview") {
    previewLiveStyle({
      ...pickerEvent,
      styles: normalizeComputedStyleCarry(pickerEvent.styles),
    });
    return;
  }
  if (pickerEvent.type === "styleRevert") {
    // 运行时保证：样式手势消息在该回调里就是手势事件。
    cancelStylePreview(pickerEvent as StyleGestureEvent);
    return;
  }
  if (pickerEvent.type === "foreignTextEdit") {
    setLinkEditor(null);
    previewFrameRef.current?.blur();
    window.focus();
    onTextEditEndedRef.current?.();
    return;
  }
  if (pickerEvent.type === "textEdit") {
    if (
      (pickerEvent.html != null && typeof pickerEvent.html != "string") ||
      (pickerEvent.text != null && typeof pickerEvent.text != "string")
    )
      return;
    setLinkEditor(null);
    // 运行时保证：文字编辑消息在完成回调里就是完整编辑对象。
    finishTextEdit(pickerEvent as FinishedTextEdit);
    return;
  }
  if (pickerEvent.type === "textEditEnd") {
    setLinkEditor(null);
    pickerEvent.restarted !== true &&
      (pickerEvent.lost !== true &&
        (previewFrameRef.current?.blur(),
        document.hasFocus() && window.focus()),
      onTextEditEndedRef.current?.());
    return;
  }
  if (pickerEvent.type === "textEditBlur") {
    pendingTextStateRef.current !== null &&
      !document.hasFocus() &&
      finishOpenTextEdit();
    return;
  }
  if (pickerEvent.type === "linkEdit") {
    openLinkEditor(deps, pickerEvent);
    return;
  }
  if (pickerEvent.type === "penDblClick") {
    routePenDoubleClick(deps, pickerEvent);
    return;
  }
  if (pickerEvent.type === "textEditDenied") {
    explainTextEditDenied(deps, pickerEvent);
    return;
  }
  if (pickerEvent.type === "directiveState") {
    if (pickerEvent.name !== rootName) return;
    // 运行时保证：指令表解析结果就是按元素索引的普通对象。
    let directiveMap = parseDirectiveMap(
      pickerEvent.states,
    /* parseDirectiveMap 解析出的指令表以元素 tid 为键，值就是 OutlineDirectiveEntry；返回声明更宽。 */
    ) as Record<number, import("../../contracts/outline").OutlineDirectiveEntry> | null;
    directiveMap && setDirectivesByElement(directiveMap);
    return;
  }
  if (pickerEvent.type === "movePreview") {
    previewMoveGesture({
      ...pickerEvent,
      absStyles:
        pickerEvent.absStyles != null
          ? normalizeFrozenLayoutStyle(pickerEvent.absStyles)
          : undefined,
      followers: Array.isArray(pickerEvent.followers)
        ? parsePastedElementRects(pickerEvent.followers)
        : undefined,
      markFollowers: Array.isArray(pickerEvent.markFollowers)
        ? pickerEvent.markFollowers
            .filter(
              (followerTid: number): boolean =>
                Number.isInteger(followerTid) && followerTid >= 0,
            )
            .slice(0, 500)
        : undefined,
      group: Array.isArray(pickerEvent.group)
        ? parsePastedElementKinds(pickerEvent.group)
        : undefined,
    });
    return;
  }
  if (pickerEvent.type === "movePreviewCancel") {
    cancelMovePreview(pickerEvent);
    return;
  }
  if (pickerEvent.type === "move") {
    commitMoveGesture({
      ...pickerEvent,
      fixed: pickerEvent.fixed === true,
      absStyles:
        pickerEvent.absStyles != null
          ? normalizeFrozenLayoutStyle(pickerEvent.absStyles)
          : undefined,
      followers: Array.isArray(pickerEvent.followers)
        ? parsePastedElementRects(pickerEvent.followers)
        : undefined,
      group: Array.isArray(pickerEvent.group)
        ? parsePastedElementKinds(pickerEvent.group)
        : undefined,
    });
    return;
  }
  if (pickerEvent.type === "resize") {
    let resizeEvent: PickerPayload | null = validateResizeMessage(pickerEvent);
    resizeEvent && commitResizeGesture(resizeEvent);
    return;
  }
  if (pickerEvent.type === "rotate") {
    let rotationEvent: PickerPayload | null = validateRotateMessage(pickerEvent);
    // 运行时保证：旋转消息在提交回调里就是该旋转事件。
    rotationEvent && commitElementRotation(rotationEvent as RotationGestureEvent);
    return;
  }
  if (pickerEvent.type === "groupTransform") {
    commitGroupTransform(
      pickerEvent.kind === "rotate" ? "rotate" : "resize",
      typeof pickerEvent.gestureKey == "string"
        ? pickerEvent.gestureKey
        : undefined,
      // 组变换事件总带模板名；运行时缺失会与原实现一样传 undefined。
      pickerEvent.name!,
      // parseVectorElements 声明 Element[]，实际读取的是预览帧发来的描述对象。
      parseVectorElements(pickerEvent.members as ClipboardPastedVectorInput[]),
    );
    return;
  }
  if (pickerEvent.type === "strokeEndpoint") {
    moveStrokeEndpoint(pickerEvent);
    return;
  }
  if (pickerEvent.type === "zoom") {
    emitEditorEvent("viewer-zoom-delta", {
      deltaY: pickerEvent.deltaY,
    });
    return;
  }
  if (pickerEvent.type === "contextMenu") {
    openInsertionMenu(deps, pickerEvent);
    return;
  }
  if (pickerEvent.type === "insert" || pickerEvent.type === "fileDrop") {
    pickerEvent.type === "insert"
      ? placeToolElementRef.current(normalizePickerPayload(pickerEvent))
      : routeMediaDropRef.current(pickerEvent);
    return;
  }
  if (pickerEvent.type === "filePaste") {
    routeFilePaste(deps, pickerEvent);
    return;
  }
  if (pickerEvent.type === "select") {
    routeSelectionEvent(deps, pickerEvent);
    return;
  }
}

/** 处理预览帧的 textEditState 事件。 */
function routeTextEditState(deps: PickerMessageDependencies, pickerEvent: PickerPayload): void {
  const { typingQuietScheduler, pendingTextStateRef, pendingTextCommitRef, pendingTextTargetTidRef, commitOpenTextEditRef, finishOpenTextEditRef, setPendingTextState } = deps.textEditing;
  let textEditState: TextEditState | null = normalizeTextEditListState(
    pickerEvent,
  );
  pendingTextStateRef.current = textEditState;
  textEditState !== null && typingQuietScheduler.boxOpen();
  if (textEditState === null) pendingTextCommitRef.current = null;
  else if (
    pendingTextCommitRef.current === null ||
    pendingTextCommitRef.current.tid !== textEditState.tid
  ) {
    let commitPendingText = async (): Promise<boolean> =>
      isSuccessfulTextListEdit(
        // 运行时保证：完成文字编辑的返回值在这里按字符串状态使用，布尔结果表示未分类。
        ((await finishOpenTextEditRef.current(true)) ?? "none") as string | undefined,
        pendingTextStateRef.current !== null,
      );
    pendingTextCommitRef.current = {
      tid: textEditState.tid,
      edit: createWorkingTextEdit(
        commitPendingText,
        textEditState.tid !== null,
      ),
    };
  }
  commitOpenTextEditRef &&
    (commitOpenTextEditRef.current = pendingTextCommitRef.current?.edit ?? null);
  setPendingTextState(
    (previousTextEditState?: TextEditState | null): TextEditState | null | undefined =>
      sameTextEditListState(previousTextEditState, textEditState)
        ? previousTextEditState
        : textEditState,
  );
  textEditState !== null &&
    textEditState.tid === pendingTextTargetTidRef.current &&
    finishDeferredTextInput("opened");
  return;
}

/** 处理预览帧的 linkEdit 事件。 */
function openLinkEditor(deps: PickerMessageDependencies, pickerEvent: PickerPayload): void {
  const { previewFrameRef } = deps.frame;
  const { typingQuietScheduler, textEditOpenStateRef, setLinkEditor } = deps.textEditing;
  let rect = pickerEvent.rect,
    isValidLinkRect: boolean =
      typeof rect == "object" &&
      rect != null &&
      ["x", "y", "w", "h"].every(
        (rectDimension: string): boolean => Number.isFinite(rect[rectDimension]),
      );
  if (
    typeof pickerEvent.href != "string" ||
    !isValidLinkRect ||
    (pickerEvent.hostTid != null && !Number.isInteger(pickerEvent.hostTid)) ||
    (pickerEvent.hostName != null && typeof pickerEvent.hostName != "string")
  )
    return;
  previewFrameRef.current?.blur();
  window.focus();
  let previewFrameElement = previewFrameRef.current,
    frameRect = previewFrameElement?.getBoundingClientRect();
  if (!previewFrameElement || !frameRect) return;
  let frameScale: number = previewFrameElement.offsetWidth
      ? frameRect.width / previewFrameElement.offsetWidth
      : 1,
    canvasBounds = {
      left: frameRect.left,
      top: frameRect.top,
      right: frameRect.right,
      bottom: frameRect.bottom,
    },
    linkPopoverSize = {
      w: 328,
      h: 160,
    },
    linkPopoverPosition = clampPopoverToCanvas(
      {
        x: pickerEvent.rect.x * frameScale + frameRect.left,
        y:
          (pickerEvent.rect.y + pickerEvent.rect.h) * frameScale +
          4 +
          frameRect.top,
      },
      canvasBounds,
      linkPopoverSize,
    );
  textEditOpenStateRef.current = true;
  typingQuietScheduler.beat();
  setLinkEditor({
    href: pickerEvent.href,
    collapsed: !!pickerEvent.collapsed,
    x: linkPopoverPosition.x,
    y: linkPopoverPosition.y,
    anchorTop: clampPopoverAnchorTop(
      pickerEvent.rect.y * frameScale + frameRect.top,
      canvasBounds,
      linkPopoverSize.h,
    ),
    canvasTop: canvasBounds.top,
    /* 宿主脚本打开链接编辑时写入 hostTid；普通链接没有宿主元素，类型声明为 unknown。 */
    hostTid: pickerEvent.hostTid as number | undefined,
    /* hostName 与 hostTid 成对写入，只有宿主元素才有；其余情况为 undefined。 */
    hostName: pickerEvent.hostName as string | undefined,
    isElementLink: !!pickerEvent.isElementLink,
  });
  return;
}

/** 处理预览帧的 penDblClick 事件。 */
function routePenDoubleClick(deps: PickerMessageDependencies, pickerEvent: PickerPayload): void {
  const { getPreviewFrame, toolRef, chooseEditorTool } = deps.frame;
  let currentRuntimeTool: string = runtimeDesignTool(
    toolRef.current,
  );
  if (
    navigator.userActivation?.isActive === true &&
    (currentRuntimeTool === "select" || currentRuntimeTool === "vector")
  )
    chooseEditorTool("vector", false);
  else {
    let previewFrame = getPreviewFrame();
    previewFrame && setPickerTool(previewFrame, currentRuntimeTool);
  }
  return;
}

/** 处理预览帧的 textEditDenied 事件。 */
function explainTextEditDenied(deps: PickerMessageDependencies, pickerEvent: PickerPayload): void {
  const { getPreviewFrame, sessionAliveRef } = deps.frame;
  const { showInstanceTextHint } = deps.textEditing;
  const { rootName, modelRef, dcPropsRef, ensureModel, streamingTemplateNames, recoverMissingTemplate, pushUndoEdit, revokeUndoEdit, commitStructuralEdit } = deps.template;
  const { showToast, showDeduplicatedToast } = deps.feedback;
  if (
    pickerEvent.name != null &&
    !isEditableComponentName(pickerEvent.name)
  )
    return;
  if (pickerEvent.foreign === true) {
    // MineDesign: user-facing copy calls the agent "the agent", not Claude.
    showDeduplicatedToast(uiMessage("inspector.session.askTheAgentToEdit"));
    return;
  }
  if (pickerEvent.portaled === true) {
    showDeduplicatedToast(
      uiMessage("inspector.session.canTEditPopUp"),
    );
    return;
  }
  let rootTemplateState = modelRef.current.state(rootName),
    deniedTemplateName: string = pickerEvent.name || rootName;
  if (streamingTemplateNames.has(deniedTemplateName)) {
    showToast(
      uiMessage("inspector.session.thisComponentIsStillStreaming"),
    );
    return;
  }
  if (pickerEvent.imported === true) {
    if (
      deniedTemplateName === rootName &&
      rootTemplateState &&
      rootTemplateState.model.tagName(Number(pickerEvent.tid)) !== "x-import"
    )
      return;
    // MineDesign: user-facing copy calls the agent "the agent", not Claude.
    showDeduplicatedToast(uiMessage("inspector.session.askTheAgentToEdit2"));
    return;
  }
  if (pickerEvent.rootText) {
    let rootTextPropReferences: string[] =
        rootTemplateState && pickerEvent.bound === true
          ? templatePropReferences(
              rootTemplateState.model.rootText!(),
            )
          : [],
      editablePropNames: Set<string> = collectEditablePropNames(
        dcPropsRef.current.propsMeta,
        false,
      ),
      isRootTextPropEditable: boolean =
        rootTextPropReferences.length > 0 &&
        rootTextPropReferences.every(
          (propName: string): boolean => editablePropNames.has(propName),
        );
    showDeduplicatedToast(
      isRootTextPropEditable
        ? uiMessage("inspector.session.thisTextSitsDirectlyOn")
        // MineDesign: user-facing copy calls the agent "the agent", not Claude.
        : uiMessage("inspector.session.thisTextSitsDirectlyOn2"),
    );
    return;
  }
  if (deniedTemplateName !== rootName) {
    let instanceTid: number = Number(pickerEvent.tid);
    (async (): Promise<void> => {
      let previewFrame = getPreviewFrame(),
        [componentTemplateState, componentPropsMetadata] =
          pickerEvent.bound === true && previewFrame
            ? await Promise.all([
                ensureModel(deniedTemplateName),
                getPickerPropsMetadata(previewFrame, deniedTemplateName),
              ])
            : [];
      if (!sessionAliveRef.current) return;
      let editablePropNames: Set<string> = collectEditablePropNames(
          componentPropsMetadata && parsePropsMetadata(componentPropsMetadata),
        ),
        textPropReferences: string[] = componentTemplateState
          ? templatePropReferences(
              componentTemplateState.model.rootText!(),
            )
          : pickerEvent.bound === true
            ? [...editablePropNames]
            : [];
      rootTemplateState &&
      // 入口的 SessionModel 把 tagName 声明为 string | null；有效 tid 运行时返回标签名。
      canEditBoundComponentProps(
        // 保持原实现：类型声明与运行时不一致，断言不改变运行时行为。
        rootTemplateState.model as ComponentDocumentView<number>,
        instanceTid,
        deniedTemplateName,
        textPropReferences,
        editablePropNames,
      )
        ? showInstanceTextHint(instanceTid, deniedTemplateName)
        : showDeduplicatedToast(
            // MineDesign: user-facing copy calls the agent "the agent", not Claude.
            uiMessage("inspector.session.thisTextSitsDirectlyIn", { component: String(deniedTemplateName) }),
          );
    })();
    return;
  }
  let deniedTid: number = Number(pickerEvent.tid);
  if (!rootTemplateState) return void recoverMissingTemplate();
  if (
    !Number.isInteger(deniedTid) ||
    rootTemplateState.model.isTextEditable(deniedTid)
  ) {
    showToast(editorStillLoadingMessage());
    return;
  }
  let previousRedoEntries = rootTemplateState.redo,
    didPushUndo = pushUndoEdit(
      rootName,
      `textwrap-${Date.now()}`,
      rootTemplateState,
    ),
    wrappedTextRuns = rootTemplateState.model.wrapTextRuns!(
      deniedTid,
      !pickerEvent.items,
    );
  if (wrappedTextRuns.length === 0) {
    // 运行时保证：撤销是否已压栈在该路径里是布尔标记。
    revokeUndoEdit(rootTemplateState, didPushUndo as boolean, previousRedoEntries);
    showToast(
      uiMessage("inspector.session.thisElementMixesTextWith"),
    );
    return;
  }
  commitStructuralEdit(rootTemplateState, wrappedTextRuns);
  let clickX: number = Number(pickerEvent.x),
    clickY: number = Number(pickerEvent.y);
  setTimeout((): void => {
    let previewFrame = getPreviewFrame();
    if (!previewFrame) return;
    let wrappedTextTid: number =
      wrappedTextRuns.length === 1
        ? parseInt(wrappedTextRuns[0].getAttribute("data-dc-tpl") ?? "-1", 10)
        : -1;
    Number.isFinite(clickX) && Number.isFinite(clickY)
      ? startPickerTextEditAt(
          previewFrame,
          clickX,
          clickY,
          // bridge 的类型未包含 null，运行时用 JSON.stringify 传递，null 表示没有定位到元素。
          (wrappedTextTid >= 0 ? wrappedTextTid : null) as number,
          rootName,
        )
      : wrappedTextTid >= 0 &&
        startPickerTextEdit(previewFrame, wrappedTextTid, rootName);
  }, 350);
  return;
}

/** 处理预览帧的 contextMenu 事件。 */
function openInsertionMenu(deps: PickerMessageDependencies, pickerEvent: PickerPayload): void {
  const { previewFrameRef, toolRef } = deps.frame;
  const { pendingTextStateRef } = deps.textEditing;
  const { setInsertionMenuPosition, lastContextMenuShortcutTimeRef, isClipboardFeatureEnabled } = deps.insertion;
  let sanitizeCoordinate = (coordinate?: unknown): number =>
      typeof coordinate == "number" &&
      Number.isFinite(coordinate) &&
      Math.abs(coordinate) < 1e6
        ? coordinate
        : 0,
    previewFrameElement = previewFrameRef.current,
    frameRect = previewFrameElement?.getBoundingClientRect();
  if (!previewFrameElement || !frameRect) return;
  let frameScale: number = previewFrameElement.offsetWidth
      ? frameRect.width / previewFrameElement.offsetWidth
      : 1,
    pointInFrame = {
      x: Math.min(
        Math.max(sanitizeCoordinate(pickerEvent.x), 0),
        previewFrameElement.offsetWidth,
      ),
      y: Math.min(
        Math.max(sanitizeCoordinate(pickerEvent.y), 0),
        previewFrameElement.offsetHeight,
      ),
    };
  setInsertionMenuPosition({
    ...clampPopoverToCanvas(
      {
        x: sanitizeCoordinate(pickerEvent.x) * frameScale + frameRect.left,
        y: sanitizeCoordinate(pickerEvent.y) * frameScale + frameRect.top,
      },
      {
        left: frameRect.left,
        top: frameRect.top,
        right: frameRect.right,
        bottom: frameRect.bottom,
      },
      {
        w: 200,
        h: isClipboardFeatureEnabled ? 460 : 380,
      },
    ),
    ...(pickerEvent.key === true &&
    pendingTextStateRef.current === null &&
    toolRef.current !== "interact" &&
    (document.activeElement === previewFrameElement ||
      Date.now() - lastContextMenuShortcutTimeRef.current < 1e3)
      ? null
      : {
          at: pointInFrame,
        }),
  });
  return;
}

/** 处理预览帧的 filePaste 事件。 */
function routeFilePaste(deps: PickerMessageDependencies, pickerEvent: PickerPayload): void {
  const { isEditorActiveRef, isEditorMountedRef } = deps.frame;
  const { pasteMediaFilesRef, pasteClipboardElementsRef, routeForwardedKey } = deps.insertion;
  const { showToast } = deps.feedback;
  if (!Array.isArray(pickerEvent.files)) return;
  if (hasBlockingEditorOverlay())
    return void showToast(KeyboardPasteLabel());
  let clipboardFiles: File[] = pickerEvent.files.filter(
      (entry: File): boolean => entry instanceof File,
    ),
    clipboardMedia: File[] = clipboardFiles.filter(
      (file: File): boolean =>
        isImageFile(file) ||
        isVideoFile(file),
    ),
    clipboardText: string = boundedPasteText(pickerEvent),
    clipboardStamp: string | null = normalizePasteStamp(pickerEvent),
    clipboardSnapshot = {
      text: clipboardText,
      stamp: clipboardStamp,
      hasImage:
        clipboardMedia.length > 0 &&
        clipboardContainsFileNames(clipboardFiles, clipboardText),
      artboards: foreignArtboardPasteContext(pickerEvent),
    };
  afterClipboardSettled((): void => {
    !isEditorMountedRef.current ||
      !isEditorActiveRef.current ||
      hasBlockingEditorOverlay() ||
      (getActiveClipboardSource(clipboardSnapshot) === "image"
        ? pasteMediaFilesRef.current(clipboardMedia)
        : routeForwardedKey?.("v", {
            stamp: clipboardStamp,
            seen: clipboardSnapshot,
          }) ||
          pasteClipboardElementsRef.current({
            inTabOnly: true,
            seen: clipboardSnapshot,
          }));
  });
  return;
}

/** 处理预览帧的 select 事件。 */
function routeSelectionEvent(deps: PickerMessageDependencies, pickerEvent: PickerPayload): void {
  const { setTextEditTargetTid } = deps.textEditing;
  const { rootName } = deps.template;
  const { selectionRef, selectionSequenceRef, clearedSelectionSequenceRef, advanceSelectionSequence, clearSelectionRef, invalidateSelection, markSelectionCleared, foreignClipboardExpiryRef, setSelection, setForeignSelection, selectElements } = deps.selection;
  (!pickerEvent.tids?.length || pickerEvent.re == null) &&
    (foreignClipboardExpiryRef.current = 0);
  if (
    pickerEvent.foreign &&
    (!pickerEvent.tids || pickerEvent.tids.length === 0)
  ) {
    invalidateSelection();
    setSelection(null);
    // foreign 事件字段在运行时是 { html } 片段对象。
    setForeignSelection(pickerEvent.foreign as { html: string } | null);
    return;
  }
  setForeignSelection(null);
  if (pickerEvent.tids == null || pickerEvent.tids.length === 0) {
    let wasSelectionCleared: boolean =
      clearedSelectionSequenceRef.current === selectionSequenceRef.current && selectionRef.current == null;
    advanceSelectionSequence();
    wasSelectionCleared && markSelectionCleared();
    clearSelectionRef();
    setSelection(null);
    return;
  }
  setTextEditTargetTid(
    typeof pickerEvent.embed == "number" &&
      Number.isInteger(pickerEvent.embed)
      ? pickerEvent.embed
      : null,
  );
  selectElements(
    pickerEvent.name || rootName,
    pickerEvent.tids,
    pickerEvent.tag,
    pickerEvent.instances,
  );
}
