/** Restored application module; prepare first, initialize in original order. */
import type { CSSProperties } from "react";
import { load_react_jsx_runtime } from "../../dependencies";
import { ContenteditableFalseValue, NotesAutoformatCaretPositionFromPoint, NotesAutoformatParentNode } from "./autoformat";
import { toModuleNamespace } from "../../module-helpers";
import { annotationTextStyle, maxTextAnnotationWidth as noteMaxWidth, minTextAnnotationWidth as noteMinWidth, PlatformFileContentMatch, PlatformFileContentMaxW, PlatformFileContentMin, type AnnotationRecord } from "../../platform/file-content";
import type { CanvasAnnotation } from "../../contracts/canvas";

/** 便签尺寸计算读取的字段；各字段都可能缺省。 */
type NoteSizeAnnotation = {
  id?: string;
  x?: number;
  y?: number;
  page?: string;
  kind?: string;
  w?: number;
  h?: number;
  maxW?: number;
  maxH?: number;
  text?: string | null;
  size?: number;
  bold?: boolean;
  italic?: boolean;
  color?: string;
  fill?: string;
  d?: string;
  src?: string;
};
/** 拖选便签链接 chip 时的状态。 */
interface NoteLinkDragState {
  x: number;
  y: number;
  chip: Element | null;
  anchor: [Node, number] | null;
  raf: number;
}
/** 便签里的链接 chip 编辑器。 */
/** 按下事件只读取这些字段；DOM 与 React 鼠标事件都满足。 */
interface NoteLinkMouseEvent {
  button: number;
  shiftKey: boolean;
  metaKey: boolean;
  ctrlKey: boolean;
  altKey: boolean;
  clientX: number;
  clientY: number;
  detail: number;
  target: EventTarget | null;
  preventDefault(): void;
}
interface NoteLinkEditor {
  onMouseDown(event: NoteLinkMouseEvent): void;
  stop(): void;
}

var jsxNotesLinkEditing: typeof import("react/jsx-runtime");
const NotesLinkEditingLabel = "[data-note-typing-strip], [data-mc-popover]";
const NotesLinkEditingClosest = (node?: Node | null): boolean =>
  node instanceof Element && node.closest(NotesLinkEditingLabel) !== null;
const Fef3a2Value: string = "#ffec99";
const noteLinkHighlightColor = "#1e1e1e";
const noteTextColors: Record<string, string> = {
  gray: "#73726c",
  red: "#c62828",
  orange: "#a05c00",
  green: "#2e7d32",
  teal: "#3f7566",
  blue: "#2a78d6",
  purple: "#6a64a8",
  pink: "#ad4d72",
};
const noteFillColors: Record<string, string> = {
  gray: "#e9ecef",
  red: "#ffc9c9",
  orange: "#ffd8a8",
  green: "#b2f2bb",
  teal: "#96f2d7",
  blue: "#a5d8ff",
  purple: "#d0bfff",
  pink: "#fcc2d7",
};
const NotesLinkEditingHandler: (colorName: string) => string = (colorName: string): string =>
  colorName === "default"
    ? Fef3a2Value
    : noteFillColors[colorName];
const resolveAnnotationTextColor = (
  kind: string,
  colorName: string,
): string => {
  let textColor: string | undefined =
    colorName === "default"
      ? undefined
      : noteTextColors[colorName];
  return kind !== "title1"
    ? (textColor ?? noteLinkHighlightColor)
    : textColor === undefined
      ? "var(--cds-text-primary)"
      : "color-mix(in oklab, " +
        textColor +
        " var(--om-title-ink, 100%), var(--cds-text-primary))";
};
const NotesLinkEditingLh: (annotation: NoteSizeAnnotation) => number = (annotation: NoteSizeAnnotation): number => {
  let { size: fontSize } = annotationTextStyle(annotation),
    metrics = PlatformFileContentMin(fontSize);
  return Math.round(fontSize * metrics.lh) + 2 * metrics.py;
};
const NotesLinkEditingKind: (source: NoteSizeAnnotation) => number = (source: NoteSizeAnnotation): number => {
  if (source.kind !== "title1")
    // 便签标注都带宽度（NoteAnnotation.w 必填）。
    return source.w!;
  let { size: fontSize } = annotationTextStyle(source),
    widestLine = source.text!
      .split(
        `
`,
      )
      .reduce(
        (widest: number, line: string): number =>
          Math.max(
            widest,
            PlatformFileContentMatch(line, fontSize),
          ),
        0,
      );
  return Math.min(
    // 调用方传的是标注记录；PlatformFileContentMaxW 只读 maxW。
    PlatformFileContentMaxW(source as AnnotationRecord),
    widestLine + 2 * PlatformFileContentMin(fontSize).px,
  );
};
const NotesLinkEditingSize = (annotation: NoteSizeAnnotation): CSSProperties => {
  let textStyle = annotationTextStyle(annotation),
    metrics = PlatformFileContentMin(textStyle.size);
  return {
    color: resolveAnnotationTextColor(textStyle.kind, textStyle.color),
    fontSize: textStyle.size,
    fontWeight: textStyle.bold ? 700 : undefined,
    fontStyle: textStyle.italic ? "italic" : undefined,
    lineHeight: metrics.lh,
    letterSpacing: metrics.ls,
    padding: String(metrics.py) + "px " + String(metrics.px) + "px",
    minHeight: NotesLinkEditingLh(annotation),
  };
};
const NotesLinkEditingMin = (width: number): number =>
  Math.min(
    noteMaxWidth,
    Math.max(noteMinWidth, Math.round(width)),
  );
function createNoteLinkEditor(editor: HTMLElement): NoteLinkEditor {
  let dragState: NoteLinkDragState | null = null,
    findChip = (node: Node | null): Element | null => {
      let chip = node
        ? (node instanceof Element
            ? node
            : node.parentElement
          )?.closest(ContenteditableFalseValue)
        : null;
      return chip && editor.contains(chip) ? chip : null;
    },
    chipAtPoint = (
      clientX: number,
      clientY: number,
      target?: EventTarget | null,
    ): Element | null => {
      let caretPoint = NotesAutoformatCaretPositionFromPoint(clientX, clientY);
      return (
        findChip(caretPoint ? caretPoint[0] : null) ??
        findChip(target instanceof Node ? target : null)
      );
    },
    isSelectionInside = (chip: Element): boolean =>
      !!window.getSelection()?.anchorNode &&
      // 上面的可选链检查保证有选区。
      chip.contains(window.getSelection()!.anchorNode),
    extendSelectionAcrossChip = (
      selection: Selection,
      anchorPoint: [Node, number],
      chip: Element,
    ): void => {
      // DOM 里 ParentNode 的实现都是 Node；chip 在文档中必有父节点。
      let parentNode = chip.parentNode as Node,
        chipIndex = [...parentNode.childNodes].indexOf(chip),
        anchorRange = (document).createRange();
      anchorRange.setStart(...anchorPoint);
      selection.setBaseAndExtent(
        ...anchorPoint,
        parentNode,
        anchorRange.comparePoint(parentNode, chipIndex) < 0 ? chipIndex : chipIndex + 1,
      );
    },
    updateDragSelection = (
      drag: NoteLinkDragState,
      pointerX: number,
      pointerY: number,
      hoveredChip: Element | null,
    ): void => {
      let selection = window.getSelection();
      if (dragState !== drag || !selection || selection.rangeCount === 0) return;
      if (!drag.chip && !drag.anchor) {
        let focusChip = hoveredChip ?? findChip(selection.focusNode);
        focusChip &&
          editor.contains(selection.anchorNode) &&
          !findChip(selection.anchorNode) &&
          extendSelectionAcrossChip(
            selection,
            // 上面的 contains 检查为真说明锚点存在。
            [selection.anchorNode!, selection.anchorOffset],
            focusChip,
          );
        return;
      }
      let bounds = editor.getBoundingClientRect(),
        clampedX = Math.min(
          Math.max(pointerX, bounds.left + 1, 0),
          bounds.right - 1,
          window.innerWidth - 1,
        ),
        clampedY = Math.min(
          Math.max(pointerY, bounds.top + 1, 0),
          bounds.bottom - 1,
          window.innerHeight - 1,
        ),
        caretPosition = NotesAutoformatCaretPositionFromPoint(
          clampedX,
          clampedY,
        ),
        caretElement =
          caretPosition &&
          (caretPosition[0] instanceof Element
            ? caretPosition[0]
            : caretPosition[0].parentElement),
        isInEditableText =
          !!caretPosition &&
          !!caretElement &&
          editor.contains(caretElement) &&
          !caretElement.closest(ContenteditableFalseValue),
        targetChip = hoveredChip ?? (caretPosition ? findChip(caretPosition[0]) : null),
        // DOM 里 ParentNode 的实现都是 Node。
        chipParent = drag.chip?.parentNode as Node | null | undefined;
      if (drag.chip && chipParent) {
        let chipIndex = [...chipParent.childNodes].indexOf(drag.chip),
          chipRange = (document).createRange();
        chipRange.setStart(chipParent, chipIndex + 1);
        if (isInEditableText)
          drag.anchor = [
            // isInEditableText 为真时命中位置存在。
            chipParent,
            chipRange.comparePoint(caretPosition![0], caretPosition![1]) < 0
              ? chipIndex + 1
              : chipIndex,
          ];
        else if (targetChip && targetChip !== drag.chip)
          drag.anchor = [
            chipParent,
            drag.chip.compareDocumentPosition(targetChip) &
            Node.DOCUMENT_POSITION_PRECEDING
              ? chipIndex + 1
              : chipIndex,
          ];
        else if (!drag.anchor) {
          let chipRect = drag.chip.getClientRects()[0];
          drag.anchor = [
            chipParent,
            chipRect &&
            (pointerY < chipRect.top ||
              (pointerY <= chipRect.bottom && pointerX < chipRect.left))
              ? chipIndex + 1
              : chipIndex,
          ];
        }
      }
      drag.anchor &&
        (isInEditableText
          // isInEditableText 为真时命中位置存在。
          ? selection.setBaseAndExtent(...drag.anchor, caretPosition![0], caretPosition![1])
          : (targetChip ?? drag.chip) &&
            // 上面的守卫保证至少有一枚 chip。
            extendSelectionAcrossChip(selection, drag.anchor, targetChip ?? drag.chip!));
    },
    handleMouseMove = (event: MouseEvent): void => {
      let drag = dragState;
      if (
        !drag ||
        event.buttons !== 1 ||
        (cancelAnimationFrame(drag.raf),
        Math.hypot(event.clientX - drag.x, event.clientY - drag.y) < 5)
      )
        return;
      let hoveredChip = chipAtPoint(
        event.clientX,
        event.clientY,
        event.target,
      );
      if (
        drag.chip &&
        !drag.anchor &&
        hoveredChip === drag.chip &&
        isSelectionInside(drag.chip)
      )
        return;
      let { clientX: pointerX, clientY: pointerY }: MouseEvent = event;
      drag.raf = requestAnimationFrame(
        (): void => updateDragSelection(drag, pointerX, pointerY, hoveredChip),
      );
    },
    endDrag = (event?: MouseEvent): void => {
      let drag = dragState;
      drag && cancelAnimationFrame(drag.raf);
      if (drag && event instanceof MouseEvent && event.type === "mouseup") {
        let selection = window.getSelection(),
          hoveredChip = chipAtPoint(
            event.clientX,
            event.clientY,
            event.target,
          );
        Math.hypot(event.clientX - drag.x, event.clientY - drag.y) < 5
          ? selection &&
            drag.chip &&
            (selection.isCollapsed ||
              !drag.chip.contains(selection.anchorNode) ||
              !drag.chip.contains(selection.focusNode)) &&
            NotesAutoformatParentNode(selection, drag.chip)
          : (drag.chip &&
              !drag.anchor &&
              hoveredChip === drag.chip &&
              isSelectionInside(drag.chip)) ||
            updateDragSelection(drag, event.clientX, event.clientY, hoveredChip);
      }
      dragState = null;
      event?.type === "mouseup" &&
        requestAnimationFrame((): void => {
          let selection = window.getSelection();
          if (!selection || selection.rangeCount === 0) return;
          let anchorChip = findChip(selection.anchorNode),
            focusChip = findChip(selection.focusNode);
          selection.isCollapsed
            ? focusChip && NotesAutoformatParentNode(selection, focusChip)
            : focusChip && !anchorChip && editor.contains(selection.anchorNode)
              ? extendSelectionAcrossChip(
                  selection,
                  // 上面的 contains 检查为真说明锚点存在。
                  [selection.anchorNode!, selection.anchorOffset],
                  focusChip,
                )
              : anchorChip &&
                !focusChip &&
                editor.contains(selection.focusNode) &&
                extendSelectionAcrossChip(
                  selection,
                  // 上面的 contains 检查为真说明焦点存在。
                  [selection.focusNode!, selection.focusOffset],
                  anchorChip,
                );
        });
    };
  (window).addEventListener("mousemove", handleMouseMove, true);
  (window).addEventListener("pointerdown", endDrag, true);
  (window).addEventListener("mouseup", endDrag, true);
  (window).addEventListener("pointercancel", endDrag, true);
  return {
    onMouseDown(event: NoteLinkMouseEvent): void {
      if (event.button !== 0) return;
      let isPlainClick =
          !event.shiftKey &&
          !event.metaKey &&
          !event.ctrlKey &&
          !event.altKey,
        selection = window.getSelection(),
        caretPoint = NotesAutoformatCaretPositionFromPoint(
          event.clientX,
          event.clientY,
        ),
        chip =
          // 保持原实现：事件目标是文档内节点。
          findChip(caretPoint ? caretPoint[0] : null) ?? findChip(event.target as Node | null),
        isDraggingSelection =
          isPlainClick &&
          event.detail < 2 &&
          !!selection &&
          !!caretPoint &&
          !selection.isCollapsed &&
          selection.rangeCount > 0 &&
          selection.getRangeAt(0).isPointInRange(...caretPoint);
      dragState = {
        x: event.clientX,
        y: event.clientY,
        chip: isPlainClick ? chip : null,
        anchor: isDraggingSelection && !chip ? caretPoint : null,
        raf: 0,
      };
      if (isDraggingSelection) {
        event.preventDefault();
        chip
          // isDraggingSelection 为真时选区与命中位置存在。
          ? NotesAutoformatParentNode(selection!, chip)
          : selection!.collapse(...caretPoint!);
        editor.focus();
        return;
      }
      if (!chip || !isPlainClick || !selection || event.detail < 2) return;
      event.preventDefault();
      dragState = null;
      // DOM 里 ParentNode 的实现都是 Node；chip 在文档中必有父节点。
      let parentNode = chip.parentNode as Node,
        chipIndex = [...parentNode.childNodes].indexOf(chip);
      selection.setBaseAndExtent(parentNode, chipIndex, parentNode, chipIndex + 1);
      editor.focus();
    },
    stop(): void {
      (window).removeEventListener("mousemove", handleMouseMove, true);
      (window).removeEventListener("pointerdown", endDrag, true);
      (window).removeEventListener("mouseup", endDrag, true);
      (window).removeEventListener(
        "pointercancel",
        endDrag,
        true,
      );
      endDrag();
    },
  };
}
export {
  createNoteLinkEditor,
  Fef3a2Value,
  jsxNotesLinkEditing,
  noteLinkHighlightColor,
  NotesLinkEditingClosest,
  noteTextColors as NotesLinkEditingGrayRedOrangeConfig,
  noteFillColors,
  NotesLinkEditingHandler,
  resolveAnnotationTextColor,
  NotesLinkEditingKind,
  NotesLinkEditingLabel,
  NotesLinkEditingLh,
  NotesLinkEditingMin,
  NotesLinkEditingSize,
};
// 保留 install（spec 例外 ① 懒加载：经 load_react_jsx_runtime 取得 React 运行时命名空间，须在启动注入 React 后执行）
export function installEditorNotesLinkEditing(): () => void {
  return () => {
    jsxNotesLinkEditing = toModuleNamespace(
      load_react_jsx_runtime(),
      1,
    );
  };
}
