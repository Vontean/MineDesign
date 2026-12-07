import { announce } from "../accessibility/announcer";
import { elementSelectionAnnouncement, selectionActionRefusalAnnouncement } from "../accessibility/announcements";
import { isContextMenuShortcut } from "../keyboard/edit-actions";
import { focusedOutlineRow, isEditingInputTarget, isPropertyEditorTarget } from "../keyboard/find";
import { isCanvasEnterAction, shouldKeepLocalKeyboardEvent } from "../keyboard/paste";
import { isDesktopMac } from "../inspector/color-pick";
import { suppressNativeContextMenu } from "../outline/native-menu";
import { cancelPickerDrag, pickerContextMenuBySelection, pickerDragModifiers, setPickerSelection, startPickerTextEdit } from "../picker/bridge";
import { designToolForShortcut, isHostOnlyDesignTool } from "../tools";
import { blockingOverlaySelectorAlias } from "../text/typing-target";
import { activeCropElement } from "./element-state";
import { CutValue } from "../accessibility/announcements";
import { DcEditorEvtValue } from "../picker/runtime-script";
import { afterClipboardSettled } from "../clipboard/state";
import { boundedPasteText } from "../inspector/editor";
import { claimClipboardMark } from "../clipboard/state";
import { emitEditorEvent } from "../events/runtime";
import { foreignArtboardPasteContext } from "../inspector/editor";
import { hasBlockingEditorOverlay } from "../text/typing-target";
import { isPreviewMessage } from "../../platform/file-content";
import { normalizePasteStamp } from "../inspector/editor";
import type {
  EditorKeyboardDependencies,
  ForwardedKeyRouter,
  FrameKeyMessage,
  FrameKeyPayload,
  KeyboardTarget,
  RouteFrameKeyMessageDependencies,
} from "../../contracts/session-editor";









/** 画板预览转发键盘消息时运行：根据消息类型执行删除、撤销重做、面板切换、焦点区域、批注、缩放、参考线、翻转、分组和复制剪切粘贴等快捷操作。 */
export function routeFrameKeyMessage(deps: RouteFrameKeyMessageDependencies, message: FrameKeyMessage | undefined): void {
      if (
        !deps.active ||
        // 保持原实现：缺失时与原来一样抛错。
        !isPreviewMessage(message!, deps.previewFrameRef.current)
      )
        return;
      // 保持原实现：缺失时与原来一样抛错。
      let keyPayload: FrameKeyPayload | undefined = message!.data?.[DcEditorEvtValue],
        isFrameFocused: boolean =
          document.activeElement === deps.previewFrameRef.current,
        hasUserActivation: boolean =
          isFrameFocused && navigator.userActivation?.isActive === true;
      if (keyPayload?.type === "deleteSelection") {
        if (deps.readOnly) return;
        if (deps.hasPendingPickerHighlight()) return void deps.deleteSelection();
        if (deps.routeForwardedKey?.("delete", undefined, true) || deps.queueSelectionDeletion())
          return;
        deps.deleteSelection();
        return;
      }
      if (keyPayload?.type === "clipboardKey" && keyPayload.key === "z") {
        if (deps.readOnly) return;
        deps.routeForwardedKey?.(keyPayload.shift ? "Z" : "z");
        return;
      }
      if (keyPayload?.type === "clipboardKey" && keyPayload.key === "\\") {
        if (!isFrameFocused || (deps.hasInspectorProvider && !deps.isInspectorOpen)) return;
        hasUserActivation &&
          keyPayload.typing !== true &&
          emitEditorEvent("panel-toggle-key");
        deps.setInspectorOpen(deps.hasInspectorProvider ? false : (wasOpen?: boolean): boolean => !wasOpen);
        return;
      }
      if (keyPayload?.type === "clipboardKey" && keyPayload.key === "F6") {
        if (!hasUserActivation) return;
        emitEditorEvent("focus-region-key", {
          reverse: keyPayload.shift === true,
        });
        return;
      }
      if (keyPayload?.type === "clipboardKey" && keyPayload.key === "copy-reference") {
        if (hasUserActivation && !hasBlockingEditorOverlay()) deps.routeForwardedKey?.("copy-reference", undefined, true);
        return;
      }
      if (keyPayload?.type === "clipboardKey" && keyPayload.key === "comment") {
        hasUserActivation && emitEditorEvent("canvas-comment-key");
        return;
      }
      if (keyPayload?.type === "clipboardKey" && keyPayload.key === "a") {
        if (deps.readOnly) return;
        keyPayload.shift ? deps.applyAutoLayoutToSelection() : deps.selectSiblings();
        return;
      }
      if (
        keyPayload?.type === "clipboardKey" &&
        (keyPayload.key === "0" || keyPayload.key === "+" || keyPayload.key === "-")
      ) {
        emitEditorEvent("canvas-zoom-chord", {
          key: keyPayload.key,
        });
        return;
      }
      if (keyPayload?.type === "clipboardKey" && keyPayload.key === "guides") {
        isFrameFocused && emitEditorEvent("canvas-guides-toggle");
        return;
      }
      if (
        keyPayload?.type === "clipboardKey" &&
        (keyPayload.key === "flip-horizontal" ||
          keyPayload.key === "flip-vertical")
      ) {
        if (deps.readOnly || hasBlockingEditorOverlay()) return;
        deps.flipSelection(
          keyPayload.key === "flip-horizontal" ? "horizontal" : "vertical",
          true,
        );
        return;
      }
      if (keyPayload?.type === "clipboardKey" && keyPayload.key === "g") {
        if (deps.readOnly) return;
        keyPayload.shift ? deps.ungroupSelection() : deps.groupSelection();
        return;
      }
      if (keyPayload?.type === "clipboardKey") {
        if (
          (keyPayload.key !== "c" &&
            keyPayload.key !== "x" &&
            keyPayload.key !== "v" &&
            keyPayload.key !== "d") ||
          (deps.readOnly && keyPayload.key !== "c")
        )
          return;
        let pasteStamp: string | null = normalizePasteStamp(keyPayload),
          pasteText: string = boundedPasteText(keyPayload),
          isClipboardMark: boolean =
            (keyPayload.key === "c" || keyPayload.key === "x") &&
            pasteStamp != null &&
            typeof keyPayload.mark == "boolean";
        if (isClipboardMark && keyPayload.mark === true) {
          claimClipboardMark(pasteStamp, pasteText);
          return;
        }
        let state: { text: string; stamp: string | null; hasImage: boolean; artboards: unknown } = {
          text: keyPayload.key === "v" ? pasteText : "",
          stamp: pasteStamp,
          hasImage: false,
          artboards:
            keyPayload.key === "v"
              ? foreignArtboardPasteContext(keyPayload)
              : undefined,
        };
        if (keyPayload.key === "v") {
          if (keyPayload.pasteStart === true) {
            deps.pendingElementPasteTarget.current = deps.routeForwardedKey?.("capture-element-paste-target");
            return;
          }
          const elementTarget = deps.pendingElementPasteTarget.current ??
            deps.routeForwardedKey?.("capture-element-paste-target");
          deps.pendingElementPasteTarget.current = undefined;
          afterClipboardSettled((): void => {
            !deps.isEditorMountedRef.current ||
              !deps.isEditorActiveRef.current ||
              deps.routeForwardedKey?.(
                "v",
                {
                  stamp: pasteStamp,
                  seen: state,
                  elementTarget,
                },
                true,
              ) ||
              deps.pasteClipboardElementsRef.current({
                inTabOnly: true,
                seen: state,
              });
          });
          return;
        }
        (deps.hasPendingPickerHighlight() ||
          !deps.routeForwardedKey?.(
            keyPayload.key,
            {
              stamp: pasteStamp,
              seen: state,
            },
            true,
          )) &&
          (keyPayload.key === "c"
            ? deps.copySelectionHtml({
                inTabOnly: true,
              })
            : keyPayload.key === "x"
              ? deps.copySelectionHtml({
                  inTabOnly: true,
                }) != null && deps.deleteSelectionAndAnnounce(CutValue)
              : keyPayload.key === "d" && deps.duplicateSelection());
        isClipboardMark && claimClipboardMark(pasteStamp, pasteText);
      }
    }



/** 修饰键变化时同步拖动手势的 Ctrl/Alt 状态；keyup 与 keydown 共用。 */
export function syncPickerModifierKeys(deps: EditorKeyboardDependencies, keyEvent: KeyboardEvent | undefined): void {
  if (
    !deps.active ||
    // 保持原实现：缺失时与原来一样抛错。
    keyEvent!.repeat ||
    (keyEvent!.key !== "Control" && keyEvent!.key !== "Alt") ||
    !deps.isPickerDraggingRef.current
  )
    return;
  let previewFrame = deps.getPreviewFrame();
  previewFrame &&
    pickerDragModifiers(
      previewFrame,
      // 保持原实现：缺失时与原来一样抛错。
      keyEvent!.altKey,
      keyEvent!.ctrlKey,
      keyEvent!.metaKey,
    );
}

/** 编辑器 keydown 的唯一入口：先过滤输入目标与只读态，再依次判定工具快捷键、Enter/Tab、对齐翻转、方向键、Escape 分级、删除与命令组合键，必要时转发给预览帧。 */
export function routeEditorKeyDown(deps: EditorKeyboardDependencies, event: KeyboardEvent | undefined): void {
  // 依赖在事件发生时才读取，保证声明靠后的函数此时已就绪
  const { active, readOnly, selectionRef, rootName, lastContextMenuShortcutTimeRef, getPreviewFrame, canvasTools, chooseEditorTool, hasPendingPickerHighlight, routeForwardedKey, selectParents, modelRef, selectChildren, selectAdjacentSiblings, applyAutoLayoutToSelection, toolRef, flipSelection, nudgeSelection, reorderSelection, isPickerDraggingRef, isPickerBoxSelectingRef, setTool, foreignSelection, pendingSelectionRef, selectionSequenceRef, clearedSelectionSequenceRef, advanceSelectionSequence, clearSelectionRef, foreignClipboardExpiryRef, setSelection, setForeignSelection, rootOutline, deleteSelection, queuePickerAction, queueSelectionDeletion, stepUndoRedo, copySelectionStyles, pasteSelectionStyles, pickColorForSelection, copySelectionHtml, deleteSelectionAndAnnounce, pendingPasteTimeoutRef, isEditorMountedRef, isEditorActiveRef, pasteClipboardElementsRef, duplicateSelection, runAfterSelectionLoaded, selectSiblings, toggleSelectionBold, ungroupSelection, groupSelection } = deps;
  syncPickerModifierKeys(deps, event);
  // 保持原实现：缺失时与原来一样抛错。
  if (!active || event!.defaultPrevented) return;
  // 原实现把 keydown 目标按带 closest 的元素读取；Document 目标同样会在这里抛错。
  let target = event!.target as KeyboardTarget | null;
  if (
    (target &&
      (target.tagName === "INPUT" ||
        target.tagName === "TEXTAREA" ||
        target.tagName === "SELECT" ||
        target.isContentEditable)) ||
    // 保持原实现：缺失时与原来一样抛错。
    (event!.key !== "Escape" &&
      isPropertyEditorTarget(target)) ||
    (target !== null &&
      // 保持原实现：缺失时与原来一样抛错。
      !event!.metaKey &&
      !event!.ctrlKey &&
      !event!.shiftKey &&
      !event!.altKey &&
      target.closest("[data-mega-selection-strip]") !== null)
  )
    return;
  let isCanvasEnter: boolean = isCanvasEnterAction(event);
  if (
    (!isCanvasEnter &&
      // 保持原实现：缺失时与原来一样抛错。
      (event!.key === "Enter" || event!.key === " ") &&
      target instanceof Element &&
      target.closest(
        "button,[role=button],[role^=menuitem],[role=radio],a[href],.tb-root," +
          blockingOverlaySelectorAlias,
      )) ||
    (!isCanvasEnter && shouldKeepLocalKeyboardEvent(event))
  )
    return;
  if (
    isContextMenuShortcut(event) &&
    // 保持原实现：缺失时与原来一样抛错。
    !event!.metaKey &&
    !event!.ctrlKey &&
    !event!.altKey
  ) {
    let previewFrame = getPreviewFrame(),
      selectedElements = selectionRef.current;
    if (
      !previewFrame ||
      !selectedElements ||
      selectedElements.name !== rootName ||
      selectedElements.tids.length === 0 ||
      hasBlockingEditorOverlay() ||
      (target instanceof Element &&
        target.closest(
          "button,[role=button],a[href],.tb-root,[role=treeitem]",
        ) !== null)
    )
      return;
    // 保持原实现：缺失时与原来一样抛错。
    event!.preventDefault();
    suppressNativeContextMenu(false);
    lastContextMenuShortcutTimeRef.current = Date.now();
    // 保持原实现：缺失时与原来一样抛错。
    event!.repeat || pickerContextMenuBySelection(previewFrame);
    return;
  }
  // 保持原实现：缺失时与原来一样抛错。
  let hasCommandModifier: boolean = event!.metaKey || event!.ctrlKey;
  if (
    readOnly &&
    !(
      // 保持原实现：缺失时与原来一样抛错。
      event!.key === "Escape" ||
      event!.key === "Enter" ||
      event!.key === "Tab" ||
      (hasCommandModifier &&
        !event!.shiftKey &&
        event!.key.toLowerCase() === "c" &&
        !(
          isDesktopMac &&
          // 保持原实现：缺失时与原来一样抛错。
          event!.ctrlKey &&
          !event!.metaKey
        ))
    )
  )
    return;
  let hasBlockingOverlay: boolean = hasBlockingEditorOverlay();
  // 保持原实现：缺失时与原来一样抛错。
  if (!hasCommandModifier && !event!.altKey && !hasBlockingOverlay) {
    let shortcutTool: string | null = designToolForShortcut(
      event!.key,
      event!.shiftKey,
    );
    if (
      shortcutTool !== null &&
      (canvasTools || !isHostOnlyDesignTool(shortcutTool))
    ) {
      // 保持原实现：缺失时与原来一样抛错。
      event!.preventDefault();
      chooseEditorTool(shortcutTool);
      return;
    }
  }
  // 保持原实现：缺失时与原来一样抛错。
  if (event!.key === "Enter" && !hasCommandModifier && !event!.altKey) {
    if (hasBlockingOverlay) return;
    if (
      !hasPendingPickerHighlight() &&
      // 保持原实现：缺失时与原来一样抛错。
      routeForwardedKey?.(event!.shiftKey ? "parent" : "enter")
    ) {
      event!.preventDefault();
      return;
    }
    let selectedElements = selectionRef.current;
    if (!selectedElements || selectedElements.name !== rootName) return;
    // 保持原实现：缺失时与原来一样抛错。
    event!.preventDefault();
    if (event!.shiftKey) {
      selectParents();
      return;
    }
    let rootTemplateState = modelRef.current.state(rootName),
      singleSelectedTid: number | null =
        selectedElements.tids.length === 1 ? selectedElements.tids[0] : null;
    if (
      singleSelectedTid != null &&
      !readOnly &&
      rootTemplateState?.model.isTextEditable(singleSelectedTid)
    ) {
      let previewFrame = getPreviewFrame();
      previewFrame &&
        startPickerTextEdit(
          previewFrame,
          singleSelectedTid,
          rootName,
          "end",
        );
    } else selectChildren();
    return;
  }
  // 保持原实现：缺失时与原来一样抛错。
  if (event!.key === "Tab" && !hasCommandModifier && !event!.altKey) {
    if (
      hasBlockingOverlay ||
      activeCropElement() !== null ||
      (target != null &&
        target !== document.body &&
        target !== document.documentElement)
    )
      return;
    if (
      !hasPendingPickerHighlight() &&
      // 保持原实现：缺失时与原来一样抛错。
      routeForwardedKey?.(event!.shiftKey ? "prev" : "next")
    ) {
      event!.preventDefault();
      return;
    }
    let selectedElements = selectionRef.current;
    if (!selectedElements || selectedElements.name !== rootName) return;
    // 保持原实现：缺失时与原来一样抛错。
    event!.preventDefault();
    selectAdjacentSiblings(event!.shiftKey ? "prev" : "next");
    return;
  }
  if (
    // 保持原实现：缺失时与原来一样抛错。
    event!.shiftKey &&
    !event!.altKey &&
    event!.key.toLowerCase() === "a" &&
    selectionRef.current &&
    !hasBlockingOverlay
  ) {
    // 保持原实现：缺失时与原来一样抛错。
    event!.preventDefault();
    applyAutoLayoutToSelection();
    return;
  }
  let flipShortcutKey: string =
    // 保持原实现：缺失时与原来一样抛错。
    event!.shiftKey && !hasCommandModifier && !event!.altKey
      ? event!.key.toLowerCase()
      : "";
  if (
    (flipShortcutKey === "h" || flipShortcutKey === "v") &&
    selectionRef.current &&
    !hasBlockingOverlay &&
    toolRef.current !== "vector" &&
    activeCropElement() === null
  ) {
    // 保持原实现：缺失时与原来一样抛错。
    event!.preventDefault();
    event!.repeat ||
      flipSelection(flipShortcutKey === "h" ? "horizontal" : "vertical");
    return;
  }
  if (
    !hasCommandModifier &&
    ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(
      // 保持原实现：缺失时与原来一样抛错。
      event!.key,
    )
  ) {
    if (hasBlockingOverlay) return;
    // 保持原实现：缺失时与原来一样抛错。
    let nudgeStep: number = event!.shiftKey ? 10 : 1,
      deltaX: number =
        event!.key === "ArrowLeft"
          ? -nudgeStep
          : event!.key === "ArrowRight"
            ? nudgeStep
            : 0,
      deltaY: number =
        // 保持原实现：缺失时与原来一样抛错。
        event!.key === "ArrowUp"
          ? -nudgeStep
          : event!.key === "ArrowDown"
            ? nudgeStep
            : 0;
    if (
      !hasPendingPickerHighlight() &&
      routeForwardedKey?.("nudge", undefined, false, {
        dx: deltaX,
        dy: deltaY,
        // 保持原实现：缺失时与原来一样抛错。
        repeat: event!.repeat,
      })
    ) {
      // 保持原实现：缺失时与原来一样抛错。
      event!.preventDefault();
      return;
    }
    if (!selectionRef.current) return;
    // 保持原实现：缺失时与原来一样抛错。
    event!.preventDefault();
    nudgeSelection(deltaX, deltaY) ||
      reorderSelection(
        // 保持原实现：缺失时与原来一样抛错。
        event!.key === "ArrowUp" || event!.key === "ArrowLeft" ? -1 : 1,
      );
    return;
  }
  if (
    !hasCommandModifier &&
    // 保持原实现：缺失时与原来一样抛错。
    (event!.key === "[" || event!.key === "]") &&
    selectionRef.current &&
    !hasBlockingOverlay
  ) {
    // 保持原实现：缺失时与原来一样抛错。
    event!.preventDefault();
    reorderSelection(event!.key === "[" ? -1 : 1, true);
    return;
  }
  // 保持原实现：缺失时与原来一样抛错。
  if (event!.key === "Escape" && hasCommandModifier && isPickerDraggingRef.current) {
    isPickerDraggingRef.current = false;
    let previewFrame = getPreviewFrame();
    previewFrame && cancelPickerDrag(previewFrame);
    return;
  }
  // 保持原实现：缺失时与原来一样抛错。
  if (event!.key === "Escape" && !hasCommandModifier) {
    let wasDragging: boolean = isPickerDraggingRef.current;
    if (wasDragging) {
      isPickerDraggingRef.current = false;
      let previewFrame = getPreviewFrame();
      previewFrame && cancelPickerDrag(previewFrame);
    }
    if (
      isPickerBoxSelectingRef.current &&
      ((isPickerBoxSelectingRef.current = false), routeForwardedKey?.("escape"))
    ) {
      // 保持原实现：缺失时与原来一样抛错。
      event!.preventDefault();
      return;
    }
    if (toolRef.current !== "select") {
      // 保持原实现：缺失时与原来一样抛错。
      event!.preventDefault();
      setTool("select");
      return;
    }
    let hasSelectionToClear: boolean =
      selectionRef.current != null ||
      foreignSelection != null ||
      pendingSelectionRef.current?.seq === selectionSequenceRef.current;
    if (!wasDragging && (hasSelectionToClear || clearedSelectionSequenceRef.current === selectionSequenceRef.current)) {
      advanceSelectionSequence();
      if (routeForwardedKey?.("deselect")) {
        // 保持原实现：缺失时与原来一样抛错。
        event!.preventDefault();
        foreignClipboardExpiryRef.current = Date.now() + 2e3;
        clearSelectionRef();
        setSelection(null);
        setForeignSelection(null);
      } else if (hasSelectionToClear) {
        // 保持原实现：缺失时与原来一样抛错。
        event!.preventDefault();
        clearSelectionRef();
        setSelection(null);
        setForeignSelection(null);
        let previewFrame = getPreviewFrame();
        previewFrame && setPickerSelection(previewFrame, null, null);
      }
    }
    return;
  }
  let describeCurrentSelection = (): string =>
    elementSelectionAnnouncement(
      rootOutline,
      selectionRef.current?.name === rootName ? selectionRef.current.tids : [],
    );
  if (
    // 保持原实现：缺失时与原来一样抛错。
    (event!.key === "Delete" || event!.key === "Backspace") &&
    !hasCommandModifier
  ) {
    if (hasBlockingEditorOverlay()) return;
    let outlineRow = focusedOutlineRow(target);
    if (outlineRow != null) {
      // 保持原实现：缺失时与原来一样抛错。
      event!.preventDefault();
      announce(
        selectionActionRefusalAnnouncement(
          outlineRow.name,
          "deleted",
          outlineRow.onRow,
          describeCurrentSelection(),
        ),
      );
      return;
    }
    if (hasPendingPickerHighlight()) {
      // 保持原实现：缺失时与原来一样抛错。
      event!.preventDefault();
      deleteSelection();
      return;
    }
    // 保持原实现：缺失时与原来一样抛错。
    event!.preventDefault();
    queuePickerAction((didSelectionChange?: boolean): unknown => {
      if (
        hasBlockingEditorOverlay() ||
        Date.now() < foreignClipboardExpiryRef.current
      )
        return;
      if (hasPendingPickerHighlight()) return deleteSelection();
      let pickerDeleteAction: string | null =
        selectionRef.current != null ||
        pendingSelectionRef.current?.seq === selectionSequenceRef.current
          ? "delete"
          : clearedSelectionSequenceRef.current === selectionSequenceRef.current
            ? "delete-while-writing"
            : null;
      (pickerDeleteAction != null &&
        routeForwardedKey?.(pickerDeleteAction, undefined, didSelectionChange)) ||
        queueSelectionDeletion() ||
        (selectionRef.current && deleteSelection());
    });
    return;
  }
  if (!hasCommandModifier) return;
  // 保持原实现：缺失时与原来一样抛错。
  let shortcutKey: string = event!.key.toLowerCase(),
    isCopyShortcut: boolean =
      shortcutKey === "c" &&
      // 保持原实现：缺失时与原来一样抛错。
      !event!.shiftKey &&
      !(
        isDesktopMac &&
        // 保持原实现：缺失时与原来一样抛错。
        event!.ctrlKey &&
        !event!.metaKey
      );
  if (!(hasBlockingOverlay && !isCopyShortcut)) {
    if (shortcutKey === "z") {
      // 保持原实现：缺失时与原来一样抛错。
      event!.preventDefault();
      stepUndoRedo(event!.shiftKey ? "redo" : "undo");
      return;
    }
    // 保持原实现：缺失时与原来一样抛错。
    if (shortcutKey === "c" && event!.shiftKey) {
      copySelectionStyles() && event!.preventDefault();
      return;
    }
    // 保持原实现：缺失时与原来一样抛错。
    if (shortcutKey === "v" && event!.shiftKey) {
      if (hasBlockingEditorOverlay()) return;
      event!.preventDefault();
      pasteSelectionStyles();
      return;
    }
    if (
      shortcutKey === "c" &&
      // 保持原实现：缺失时与原来一样抛错。
      !event!.shiftKey &&
      isDesktopMac &&
      event!.ctrlKey &&
      !event!.metaKey
    ) {
      let selectedElements = selectionRef.current;
      if (selectedElements && selectedElements.name === rootName) {
        // 保持原实现：缺失时与原来一样抛错。
        event!.preventDefault();
        pickColorForSelection(selectedElements);
        return;
      }
    }
    // 保持原实现：缺失时与原来一样抛错。
    if (shortcutKey === "c" && !event!.shiftKey) {
      copySelectionHtml() != null
        ? event!.preventDefault()
        : foreignSelection &&
          (navigator.clipboard
            ?.writeText(foreignSelection.html)
            .catch((): void => {}),
          // 保持原实现：缺失时与原来一样抛错。
          event!.preventDefault());
      return;
    }
    // 保持原实现：缺失时与原来一样抛错。
    if (shortcutKey === "x" && !event!.shiftKey) {
      if (hasBlockingEditorOverlay()) return;
      let outlineRow = focusedOutlineRow(target);
      if (outlineRow != null) {
        // 保持原实现：缺失时与原来一样抛错。
        event!.preventDefault();
        announce(
          selectionActionRefusalAnnouncement(
            outlineRow.name,
            "cut",
            outlineRow.onRow,
            describeCurrentSelection(),
          ),
        );
        return;
      }
      if (Date.now() < foreignClipboardExpiryRef.current)
        // 保持原实现：缺失时与原来一样抛错。
        return void event!.preventDefault();
      copySelectionHtml() != null &&
        (event!.preventDefault(), deleteSelectionAndAnnounce(CutValue));
      return;
    }
    // 保持原实现：缺失时与原来一样抛错。
    if (shortcutKey === "v" && !event!.shiftKey) {
      if (
        hasBlockingEditorOverlay() ||
        isEditingInputTarget(target)
      )
        return;
      clearTimeout(pendingPasteTimeoutRef.current);
      pendingPasteTimeoutRef.current = setTimeout(
        (): void =>
          afterClipboardSettled((): void => {
            isEditorMountedRef.current && isEditorActiveRef.current && pasteClipboardElementsRef.current();
          }),
        100,
      );
      return;
    }
    // 保持原实现：缺失时与原来一样抛错。
    if (shortcutKey === "d" && !event!.shiftKey && !event!.altKey) {
      event!.preventDefault();
      let hasRootSelection = (): boolean => {
          let selectedElements = selectionRef.current;
          return (
            selectedElements != null &&
            selectedElements.name === rootName &&
            selectedElements.tids.length > 0
          );
        },
        duplicateOrForward = (didSelectionChange?: boolean): void => {
          hasRootSelection() &&
            !routeForwardedKey?.("d", undefined, didSelectionChange) &&
            duplicateSelection();
        };
      hasPendingPickerHighlight()
        ? hasRootSelection() && duplicateSelection()
        : queuePickerAction((didSelectionChange?: boolean): unknown => {
            if (
              !(
                hasBlockingEditorOverlay() ||
                Date.now() < foreignClipboardExpiryRef.current
              )
            ) {
              if (hasPendingPickerHighlight()) return void (hasRootSelection() && duplicateSelection());
              runAfterSelectionLoaded((): void => duplicateOrForward(didSelectionChange)) ||
                duplicateOrForward(didSelectionChange);
            }
          });
      return;
    }
    // 保持原实现：缺失时与原来一样抛错。
    if (shortcutKey === "a" && !event!.shiftKey) {
      event!.preventDefault();
      if (!hasPendingPickerHighlight() && routeForwardedKey?.("a")) return;
      selectSiblings();
      return;
    }
    // 保持原实现：缺失时与原来一样抛错。
    if (shortcutKey === "b" && !event!.shiftKey) {
      selectionRef.current &&
        !hasBlockingOverlay &&
        // 保持原实现：缺失时与原来一样抛错。
        (event!.preventDefault(), toggleSelectionBold());
      return;
    }
    if (shortcutKey === "g") {
      // 保持原实现：缺失时与原来一样抛错。
      if (!selectionRef.current || (event!.preventDefault(), event!.repeat))
        return;
      event!.shiftKey ? ungroupSelection() : groupSelection();
      return;
    }
    // 保持原实现：缺失时与原来一样抛错。
    if (event!.key === "Backspace") {
      if (!selectionRef.current || (event!.preventDefault(), event!.repeat))
        return;
      ungroupSelection();
      return;
    }
  }
}
