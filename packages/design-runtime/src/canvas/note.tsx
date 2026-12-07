import { uiMessage } from '@minedesign/contracts/ui-messages';
import { useUiLocale } from '../ui-locale.ts';
/** Restored application module; prepare first, initialize in original order. */
import type {
  ChangeEvent,
  CSSProperties,
  FocusEvent as ReactFocusEvent,
  FormEvent,
  KeyboardEvent as ReactKeyboardEvent,
  MouseEvent as ReactMouseEvent,
  PointerEvent as ReactPointerEvent,
  ReactNode,
} from "react";
import { beginArtboardResize } from "./artboard-resize";
import { CanvasPanZoomRound, CanvasPanZoomScrollTop, reactCanvasPanZoom } from "./pan-zoom";
import { useViewportStore, ViewportScale } from "./viewport-store";
import type { ViewportStore } from "./viewport-store";
import { SelectionRing } from "@minedesign/cds/components/selection-ring";
import { Icon } from "@minedesign/cds/components/icon";
import { load_react_jsx_runtime } from "../dependencies";
import { joinClassNames } from "../editor/chrome/overlay-state";
import { showEditorToast } from "../editor/chrome/pending-toasts";
import { angleBetweenPoints, resizeRotatedRect, snapRotation } from "../editor/geometry/rotation";
import { activeResizeGuides, snapResize } from "../editor/geometry/snapping";
import type { SnapGuide, SnapResult } from "../editor/geometry/snapping";
import { handleNoteAutoformat, handleNoteFormattingShortcut, installNoteInputRules, moveNoteCaretToEnd, NotesAutoformatOnPasteOnDropOnDragStartConfig } from "../editor/notes/autoformat";
import { normalizeBlocksText as normalizeNoteBlocks, renderNoteMarkdown } from "../editor/notes/blocks";
import { DesignNoteMarkdown } from "../editor/notes/design-note-markdown";
import { DesignNoteBoardPickerPopover } from "../editor/inspector/design-note-links";
import type { DesignNoteBoardChoice } from "../editor/inspector/design-note-links";
import { applyNoteMarkdownDom, normalizeNoteLineBreaks, unescapeNoteText, NotesDomJoin, serializeNoteDom } from "../editor/notes/dom";
import { createNoteLinkEditor, NotesLinkEditingClosest, NotesLinkEditingHandler, NotesLinkEditingMin, NotesLinkEditingSize } from "../editor/notes/link-editing";
import { toModuleNamespace } from "../module-helpers";
import { annotationTextFit, annotationTextStyle, maxTextAnnotationWidth as noteMaxWidth, maxAnnotationDimensionLimit as noteMaxHeight, minTextAnnotationWidth as noteMinWidth, PlatformFileContentKind, maxAnnotationTextChars as noteTextLimit, PlatformFileContentMaxW, PlatformFileContentMin, normalizeAnnotationText as truncateNoteText } from "../platform/file-content";
import type { AnnotationTextStyleSource } from "../platform/file-content";
import type { DesignNoteSpec } from "../platform/design-notes";
import type { ResizeHandle, Size } from "../contracts/geometry";
import type { FacePressEvent, ObjectPressHandlers } from "./interaction-layer/press";

/** 便签渲染读取的标注字段。 */
export interface CanvasNoteSpec extends AnnotationTextStyleSource {
  id: string;
  x: number;
  y: number;
  w: number;
  text: string;
  kind?: "note" | "title1" | "text";
  page?: string;
  rotate?: number;
  maxW?: number;
  maxH?: number;
  spec?: DesignNoteSpec;
}

/** 已关联的画板（说明底栏的 chip）。 */
interface LinkedNoteBoard {
  file: string;
  title?: string;
}

/** 便签组件参数。 */
interface CanvasNoteProps {
  spec: CanvasNoteSpec;
  linkedBoards?: LinkedNoteBoard[];
  linkableBoards?: DesignNoteBoardChoice[];
  onToggleBoard?(file: string): void;
  editing: boolean;
  commenting?: boolean;
  selected?: boolean;
  grouped?: boolean;
  objectPress: ObjectPressHandlers;
  onChange(patch: Record<string, unknown>, commit: boolean): void;
  onGesture(kind: string, isActive: boolean): void;
  armWindowGestureEnd(kind: string, buttonMask?: number): void;
  onTextEditing?(isEditing: boolean): void;
  autoEdit?: boolean;
  onMeasure?(size: Size): void;
  snapLines?(): { lines: SnapGuide[]; threshold: number } | null;
  onSnapGuides?(guides: SnapGuide[] | null): void;
}

/** 便签文字样式（只用到字号与填色）。 */
interface NoteTextStyle {
  size: number;
  fill: string;
  bold: boolean;
  italic: boolean;
}

var jsxCanvasNote: typeof import("react/jsx-runtime");
function CanvasNote({
  spec: spec,
  linkedBoards = [],
  linkableBoards = [],
  onToggleBoard: onToggleBoard,
  editing: editing,
  commenting = false,
  selected: selected,
  grouped = false,
  objectPress: objectPress,
  onChange: onChange,
  onGesture: onGesture,
  armWindowGestureEnd: armWindowGestureEnd,
  onTextEditing: onTextEditing,
  autoEdit: autoEdit,
  onMeasure: onMeasure,
  snapLines: snapLines,
  onSnapGuides: onSnapGuides,
}: CanvasNoteProps): ReactNode {
  useUiLocale();
  let [isEditingText, setIsEditingText] = (0, reactCanvasPanZoom.useState)(
    autoEdit === true,
  );
  let [boardPickerOpen, setBoardPickerOpen] = (0, reactCanvasPanZoom.useState)(
    false,
  );
  let [markdownDraft, setMarkdownDraft] = (0, reactCanvasPanZoom.useState)(
    spec.text ?? "",
  );
  let markdownDraftRef: { current: string } = (0, reactCanvasPanZoom.useRef)(markdownDraft);
  markdownDraftRef.current = markdownDraft;
  let markdownEditorRef: { current: HTMLTextAreaElement | null } = (0, reactCanvasPanZoom.useRef)(null);
  (0, reactCanvasPanZoom.useEffect)(
    (): (() => void) => (
      onTextEditing?.(isEditingText),
      (): void => {
        isEditingText && onTextEditing?.(false);
      }
    ),
    [isEditingText],
  );
  let editorRef: { current: HTMLDivElement | null } = (0, reactCanvasPanZoom.useRef)(null),
    linkEditorRef: { current: ReturnType<typeof createNoteLinkEditor> | null } = (0, reactCanvasPanZoom.useRef)(null),
    focusOutHandlerRef: { current: ((event: Event) => void) | null } = (0, reactCanvasPanZoom.useRef)(null),
    clearFocusOutHandler: () => void = (): void => {
      focusOutHandlerRef.current &&
        document.removeEventListener(
          "focusout",
          focusOutHandlerRef.current,
          true,
        );
      focusOutHandlerRef.current = null;
    };
  (0, reactCanvasPanZoom.useEffect)((): (() => void) => clearFocusOutHandler, []);
  let noteRef: { current: HTMLDivElement | null } = (0, reactCanvasPanZoom.useRef)(null),
    isTitle: boolean = spec.kind === "title1",
    viewportStore: ViewportStore = useViewportStore(),
    rotation: number = spec.rotate ?? 0,
    editingRef: { current: boolean } = (0, reactCanvasPanZoom.useRef)(editing);
  editingRef.current = editing;
  let [rotationPreview, setRotationPreview] = (0, reactCanvasPanZoom.useState)<number | null>(
      null,
    ),
    startRotate: (grip: string, pointerEvent: ReactPointerEvent<HTMLElement>) => void = (grip: string, pointerEvent: ReactPointerEvent<HTMLElement>): void => {
      if (!noteRef.current) return;
      let bounds: DOMRect = noteRef.current.getBoundingClientRect(),
        [centerX, centerY]: [number, number] = [
          bounds.left + bounds.width / 2,
          bounds.top + bounds.height / 2,
        ],
        [startRotation, startAngle]: [number, number] = [
          rotation,
          angleBetweenPoints(
            centerX,
            centerY,
            pointerEvent.clientX,
            pointerEvent.clientY,
          ),
        ];
      beginArtboardResize(pointerEvent, {
        src: "ann-resize",
        scale: viewportStore.get().scale,
        sound: (): boolean => editingRef.current,
        onGesture: onGesture,
        armWindowGestureEnd: armWindowGestureEnd,
        patchAt: (
          deltaX: number,
          deltaY: number,
          moveEvent: PointerEvent,
        ): Record<string, unknown> => {
          let nextRotation: number = snapRotation(
            startRotation +
              angleBetweenPoints(
                centerX,
                centerY,
                moveEvent.clientX,
                moveEvent.clientY,
              ) -
              startAngle,
            moveEvent.shiftKey,
          );
          setRotationPreview(nextRotation);
          return {
            rotate: nextRotation,
          };
        },
        onChange: onChange,
        restore: {
          rotate: startRotation,
        },
        onEnd: (): void => setRotationPreview(null),
      });
    },
    setNoteElement = (0, reactCanvasPanZoom.useCallback)(
      (element: HTMLDivElement | null): (() => void) | undefined => (
        (noteRef.current = element),
        isTitle ? viewportStore.stamp(element) : undefined
      ),
      [viewportStore, isTitle]
    ),
    scrollRef: { current: HTMLDivElement | null } = (0, reactCanvasPanZoom.useRef)(null),
    contentRef: { current: HTMLDivElement | null } = (0, reactCanvasPanZoom.useRef)(null),
    handleTouchPointerDown: (event: ReactPointerEvent<HTMLDivElement>) => void = (event: ReactPointerEvent<HTMLDivElement>): void => {
      if (event.pointerType !== "touch") return;
      let [touchPointerId, savedView]: [number, { x: number; y: number; scale: number }] = [event.pointerId, viewportStore.get()],
        handlePointerEnd: (endEvent: Event) => void = (endEvent: Event): void => {
          // pointerup/pointercancel 事件是 PointerEvent。
          if ((endEvent as PointerEvent).pointerId === touchPointerId) {
            for (let eventName of ["pointercancel", "pointerup"])
              window.removeEventListener(
                eventName,
                handlePointerEnd,
                true,
              );
            endEvent.type === "pointercancel" &&
              window.setTimeout(
                (): void => viewportStore.set(savedView),
                0,
              );
          }
        };
      for (let eventName of ["pointercancel", "pointerup"])
        window.addEventListener(eventName, handlePointerEnd, true);
    },
    [scrollEdges, setScrollEdges] = (0, reactCanvasPanZoom.useState)({
      above: false,
      below: false,
    }),
    updateScrollEdges: () => void = (0,
    reactCanvasPanZoom.useCallback)((): void => {
      let current: HTMLDivElement | null = scrollRef.current;
      if (!current) return;
      let nextEdges = CanvasPanZoomScrollTop(current);
      setScrollEdges(
        (previousEdges): { above: boolean; below: boolean } =>
          previousEdges.above === nextEdges.above && previousEdges.below === nextEdges.below
            ? previousEdges
            : nextEdges,
      );
    }, []),
    measureRef: { current: HTMLDivElement | null } = (0, reactCanvasPanZoom.useRef)(null),
    [measuredSize, setMeasuredSize] = (0, reactCanvasPanZoom.useState)({
      w: 0,
      h: 0,
    }),
    [liveText, setLiveText] = (0, reactCanvasPanZoom.useState)<string | null>(
      null,
    ),
    [contentHeight, setContentHeight] = (0, reactCanvasPanZoom.useState)(0),
    [draftMaxH, setDraftMaxH] = (0, reactCanvasPanZoom.useState)<number | null>(
      null,
    ),
    [noteSize, setNoteSize] = (0, reactCanvasPanZoom.useState)({
      w: 0,
      h: 0,
    }),
    onMeasureRef: { current: ((size: Size) => void) | undefined } = (0, reactCanvasPanZoom.useRef)(onMeasure);
  onMeasureRef.current = onMeasure;
  let isEditingRef: { current: boolean } = (0, reactCanvasPanZoom.useRef)(isEditingText);
  isEditingRef.current = isEditingText;
  (0, reactCanvasPanZoom.useLayoutEffect)((): (() => void) | undefined => {
    let current = noteRef.current;
    if (!current) return;
    let measureNote: () => void = (): void => {
        let size: Size = {
          w: current.offsetWidth,
          h: current.offsetHeight,
        };
        setNoteSize(size);
        isEditingRef.current || onMeasureRef.current?.(size);
      },
      noteObserver = new ResizeObserver(measureNote);
    noteObserver.observe(current);
    measureNote();
    let measureContent: () => void = (): void => {
        updateScrollEdges();
        let [scrollElement, contentElement]: [HTMLDivElement | null, HTMLDivElement | null] = [measureRef.current, contentRef.current];
        scrollElement &&
          setMeasuredSize(
            (previousSize): Size =>
              previousSize.w === scrollElement.offsetWidth &&
              previousSize.h === scrollElement.offsetHeight
                ? previousSize
                : {
                    w: scrollElement.offsetWidth,
                    h: scrollElement.offsetHeight,
                  },
          );
        contentElement && setContentHeight(contentElement.offsetHeight);
      },
      contentObserver = new ResizeObserver(measureContent);
    for (let observedElement of [
      scrollRef.current,
      contentRef.current,
      measureRef.current,
    ])
      observedElement && contentObserver.observe(observedElement);
    measureContent();
    return (): void => {
      noteObserver.disconnect();
      contentObserver.disconnect();
    };
  }, [updateScrollEdges, isTitle]);
  (0, reactCanvasPanZoom.useLayoutEffect)((): void => {
    let current = noteRef.current;
    !isEditingText &&
      current &&
      onMeasureRef.current?.({
        w: current.offsetWidth,
        h: current.offsetHeight,
      });
  }, [isEditingText]);
  (0, reactCanvasPanZoom.useEffect)((): void => {
    (!editing || !selected) && isEditingText && finishEditing();
  }, [editing, selected]);
  (0, reactCanvasPanZoom.useEffect)((): (() => void) | undefined => {
    if (!isEditingText) return;
    if (!isTitle && spec.spec !== undefined) {
      let initialText: string = spec.text ?? "";
      setMarkdownDraft(initialText);
      markdownDraftRef.current = initialText;
      lastSavedTextRef.current = initialText;
      hasToastedRef.current = false;
      let area: HTMLTextAreaElement | null = markdownEditorRef.current;
      if (area) {
        area.focus();
        area.setSelectionRange(initialText.length, initialText.length);
      }
      return;
    }
    let current = editorRef.current;
    if (!current) return;
    isTitle
      ? ((current.textContent = unescapeNoteText(spec.text)),
        (lastSavedTextRef.current = current.textContent))
      : (applyNoteMarkdownDom(current, spec.text),
        (lastSavedTextRef.current = serializeNoteDom(current)));
    hasToastedRef.current = false;
    let removeInputRules: () => void = installNoteInputRules(
        current,
        (): NoteTextStyle | null =>
          isTitle ? null : annotationTextStyle(spec),
      ),
      linkEditor = (linkEditorRef.current = createNoteLinkEditor(
        current,
      ));
    current.focus();
    moveNoteCaretToEnd(current) &&
      scrollRef.current &&
      (scrollRef.current.scrollTop = scrollRef.current.scrollHeight);
    return (): void => {
      removeInputRules();
      linkEditor.stop();
    };
  }, [isEditingText]);
  let lastSavedTextRef: { current: string } = (0, reactCanvasPanZoom.useRef)(""),
    hasToastedRef: { current: boolean } = (0, reactCanvasPanZoom.useRef)(false),
    finishEditing: (reason?: string) => void = (reason: string = "leave"): void => {
      if (!isTitle && spec.spec !== undefined) {
        let currentText: string = markdownDraftRef.current,
          nextText: string | null = null;
        if (currentText !== lastSavedTextRef.current) {
          if (currentText.length <= noteTextLimit)
            nextText = currentText;
          else if (reason === "escape" && !hasToastedRef.current) {
            hasToastedRef.current = true;
            showEditorToast(
              uiMessage("canvas.note.thisNoteIsOverIts") +
                String(noteTextLimit) +
                "-character limit. Shorten it to save; leaving discards the edit.",
            );
            return;
          } else
            showEditorToast(
              uiMessage("canvas.note.editDiscardedTheNoteWas") +
                String(noteTextLimit) +
                "-character limit.",
            );
        }
        setIsEditingText(false);
        setLiveText(null);
        nextText !== null &&
          nextText !== spec.text &&
          onChange(
            {
              text: nextText,
            },
            true,
          );
        return;
      }
      let current = editorRef.current;
      if (!current) {
        setLiveText(null);
        return setIsEditingText(false);
      }
      let nextText: string | null = null,
        currentText: string = isTitle
          ? current.innerText.replace(/\n$/, "")
          : serializeNoteDom(current);
      if (currentText !== lastSavedTextRef.current) {
        let normalizedText: string = isTitle
          ? NotesDomJoin(
              truncateNoteText(currentText),
            )
          : normalizeNoteBlocks(currentText);
        if (normalizedText.length <= noteTextLimit)
          nextText = isTitle
            ? normalizedText
            : truncateNoteText(normalizedText);
        else if (reason === "escape" && !hasToastedRef.current) {
          hasToastedRef.current = true;
          showEditorToast(
            uiMessage("canvas.note.thisNoteIsOverIts") +
              String(noteTextLimit) +
              "-character limit. Shorten it to save; leaving discards the edit.",
          );
          return;
        } else
          showEditorToast(
            uiMessage("canvas.note.editDiscardedTheNoteWas") +
              String(noteTextLimit) +
              "-character limit.",
          );
      }
      setIsEditingText(false);
      setLiveText(null);
      nextText !== null &&
        nextText !== spec.text &&
        onChange(
          {
            text: nextText,
          },
          true,
        );
    },
    textStyle: NoteTextStyle = annotationTextStyle(spec),
    renderedText: ReactNode = (0, reactCanvasPanZoom.useMemo)(
      (): ReactNode =>
        isTitle
          ? unescapeNoteText(spec.text)
          : renderNoteMarkdown(spec.text),
      [spec.text, isTitle],
    ),
    fontMetrics = PlatformFileContentMin(textStyle.size),
    // MineDesign：便签不再有高度上限，文字按宽度换行、便签随之长高，不截断也不滚动；maxH 是拖出来的最小高度
    maxHeight: number = isTitle ? PlatformFileContentKind(spec) : 1 / 0,
    isOverflowing: boolean = !isTitle && contentHeight > maxHeight,
    isScrollable: boolean | undefined = !isTitle && (isEditingText || (editing ? selected : isOverflowing));
  (0, reactCanvasPanZoom.useLayoutEffect)((): void => {
    !isScrollable && scrollRef.current && (scrollRef.current.scrollTop = 0);
    updateScrollEdges();
  }, [isScrollable, updateScrollEdges]);
  let textFit: { k: number; wrap: boolean } | null = isTitle
      ? annotationTextFit(
          measuredSize,
          textStyle.size,
          PlatformFileContentMaxW(spec),
          maxHeight,
        )
      : null,
    isScaled: boolean = textFit !== null && (textFit.k < 1 || textFit.wrap),
    scaledSize: Size | null =
      !textFit || !isScaled
        ? null
        : textFit.wrap
          ? {
              w: PlatformFileContentMaxW(spec),
              h: Math.min(
                Math.ceil(contentHeight * textFit.k),
                isEditingText ? 1 / 0 : maxHeight,
              ),
            }
          : {
              w: Math.ceil(measuredSize.w * textFit.k),
              h: Math.ceil(measuredSize.h * textFit.k),
            },
    lineClamp: number | null =
      textFit?.wrap && !isEditingText && Number.isFinite(maxHeight)
        ? Math.max(
            1,
            Math.floor(
              (maxHeight / textFit.k - 2 * fontMetrics.py) /
                (textStyle.size * fontMetrics.lh),
            ),
          )
        : null,
    isDesignNote: boolean = !isTitle && spec.spec !== undefined,
    rawTextBoxStyle: CSSProperties =
      isTitle && !textFit?.wrap
        ? {
            ...NotesLinkEditingSize(spec),
            whiteSpace: "pre",
          }
        : NotesLinkEditingSize(spec),
    textBoxStyle: CSSProperties = isDesignNote
      ? {
          ...rawTextBoxStyle,
          color: "var(--mdn-text)",
        }
      : rawTextBoxStyle,
    fadeSize: number = CanvasPanZoomRound(textStyle.size),
    maskStops: string[] = [
      scrollEdges.above ? "transparent" : "#000",
      "#000 " + String(scrollEdges.above ? fadeSize : 0) + "px",
      "#000 calc(100% - " + String(scrollEdges.below ? fadeSize : 0) + "px)",
      scrollEdges.below ? "transparent" : "#000",
    ],
    maskImage: string | undefined =
      scrollEdges.above || scrollEdges.below
        ? "linear-gradient(to bottom, " + maskStops.join(", ") + ")"
        : undefined,
    getContentHeight: () => number = (): number =>
      contentRef.current?.offsetHeight ?? noteSize.h,
    // 拖到贴合文字时记为自动高度，不写 maxH
    toMaxH: (height: number) => number | undefined = (height: number): number | undefined =>
      height <= getContentHeight() + 1
        ? undefined
        : Math.min(noteMaxHeight, Math.round(height)),
    pressHandlers: ObjectPressHandlers = {
      ...objectPress,
      onPointerDown: (pressEvent: FacePressEvent): void =>
        editing && !isEditingText ? objectPress.onPointerDown?.(pressEvent) : undefined,
    };
  return (
    <div
      ref={setNoteElement}
      data-mega-chrome={"annotation"}
      data-mega-annotation={spec.id}
      data-testid={"mega-annotation-" + spec.id}
      data-note-kind={spec.kind ?? "note"}
      data-note-size={annotationTextStyle(spec).size}
      data-design-note={isDesignNote ? "" : undefined}
      className={joinClassNames(
        "absolute rounded-[2px]",
        isDesignNote && "mdn-design-note-card",
        !editing && "pointer-events-none",
        editing && !isEditingText && "cursor-grab",
        isTitle
          ? joinClassNames(
              "shadow-[0_0_0_var(--ring-w,0px)_var(--cds-border-strong)]",
              isEditingText && "[--ring-w:var(--hair)]",
              editing && !selected && "hover:[--ring-w:var(--hair)]",
            )
          : undefined,
      )}
      style={{
        left: spec.x,
        top: spec.y,
        width: isTitle ? (scaledSize?.w ?? "max-content") : spec.w,
        height: scaledSize?.h,
        minHeight: isTitle ? undefined : spec.maxH,
        // 编辑器样式表是预编译的，便签的圆角和描边写成行内样式；设计说明改由明暗文档卡片类控制，不走便签换色
        ...(isTitle || isDesignNote
          ? {}
          : {
              background: "var(--note-fill)",
              borderRadius: 12,
              boxShadow:
                "inset 0 0 0 1px color-mix(in oklab, var(--note-fill), #000 14%)",
              "--note-fill": NotesLinkEditingHandler(
                textStyle.fill,
              ),
            }),
        isolation: "isolate",
        ...(rotation
          ? {
              transform: "rotate(" + String(rotation) + "deg)",
            }
          : {}),
        ...(isTitle
          ? {
              "--hair": "calc(1px * var(--mega-inv-scale))",
            }
          : {}),
        ...(commenting && !editing
          ? {
              pointerEvents: "auto",
            }
          : {}),
      }}
      {...pressHandlers}
      onDoubleClick={(clickEvent: ReactMouseEvent<HTMLDivElement>): void => {
        !editing || isEditingText || (clickEvent.stopPropagation(), setIsEditingText(true));
      }}
    >
      {isDesignNote && (
        <div
          data-testid={"mega-note-design-label-" + spec.id}
          className={"mdn-note-design-header"}
        >
          <span className={"mdn-note-design-label"}>
            <Icon name={"DesignNote"} size={"xs"} />
            {uiMessage("canvas.note.designNoteLabel")}
          </span>
        </div>
      )}
      <div
        ref={isTitle ? undefined : scrollRef}
        data-note-scroll={isTitle ? undefined : ""}
        onScroll={isTitle ? undefined : updateScrollEdges}
        tabIndex={!editing && isOverflowing ? 0 : undefined}
        role={!editing && isOverflowing ? "region" : undefined}
        aria-label={!editing && isOverflowing ? (uiMessage("canvas.note.stickyNoteScrolls")) : (undefined)}
        onPointerDown={!isTitle && !editing ? handleTouchPointerDown : undefined}
        style={
          isTitle
            ? scaledSize
              ? {
                  width: scaledSize.w,
                  height: scaledSize.h,
                  ...(lineClamp !== null
                    ? {
                        overflow: "hidden",
                        touchAction: "none",
                      }
                    : {}),
                }
              : undefined
            : {
                overflowX: "hidden",
                overflowY: isScrollable ? "auto" : "hidden",
                touchAction:
                  isOverflowing && (isEditingText || !editing) ? "pan-y" : "none",
                overscrollBehavior: "contain",
                pointerEvents: !editing && isOverflowing ? "auto" : undefined,
                maskImage: maskImage,
                WebkitMaskImage: maskImage,
              }
        }
      >
        <div
          ref={contentRef}
          style={
            textFit && isScaled
              ? {
                  width: textFit.wrap
                    ? PlatformFileContentMaxW(spec) / textFit.k
                    : measuredSize.w,
                  transform: "scale(" + String(textFit.k) + ")",
                  transformOrigin: "0 0",
                  paddingBottom: lineClamp !== null ? fontMetrics.py : undefined,
                }
              : undefined
          }
        >
          {isEditingText ? (isDesignNote ? (
            <textarea
              key={"md-edit"}
              ref={markdownEditorRef}
              data-note-text={""}
              className={"mdn-design-note-editor"}
              value={markdownDraft}
              maxLength={noteTextLimit}
              spellCheck={false}
              placeholder={uiMessage("canvas.note.doubleClickToType")}
              onChange={(event: ChangeEvent<HTMLTextAreaElement>): void => {
                hasToastedRef.current = false;
                setMarkdownDraft(event.target.value);
              }}
              onBlur={(): void => finishEditing()}
              onPointerDown={(pointerEvent: ReactPointerEvent<HTMLTextAreaElement>): void =>
                pointerEvent.stopPropagation()
              }
              onKeyDown={(event: ReactKeyboardEvent<HTMLTextAreaElement>): void => {
                if (event.key === "Escape" || ((event.metaKey || event.ctrlKey) && event.key === "Enter")) {
                  event.preventDefault();
                  event.stopPropagation();
                  finishEditing("escape");
                }
              }}
            />
          ) : (<div
              key={"edit"}
              ref={editorRef}
              contentEditable={true}
              {...NotesAutoformatOnPasteOnDropOnDragStartConfig}
              onFocus={clearFocusOutHandler}
              onBlur={(blurEvent: ReactFocusEvent<HTMLDivElement>): void => {
                // 焦点事件由浏览器派发，relatedTarget 是文档内节点。
                if (
                  !NotesLinkEditingClosest(blurEvent.relatedTarget as Node | null)
                )
                  return finishEditing();
                clearFocusOutHandler();
                let handleLaterFocusOut: (focusEvent: Event) => void = (focusEvent: Event): void => {
                  // focusout 事件是 FocusEvent，带 relatedTarget。
                  // 焦点事件由浏览器派发，relatedTarget 是文档内节点。
                  NotesLinkEditingClosest(
                    (focusEvent as FocusEvent).relatedTarget as Node | null,
                  ) ||
                    (clearFocusOutHandler(),
                    (focusEvent as FocusEvent).relatedTarget !== editorRef.current && finishEditing());
                };
                focusOutHandlerRef.current = handleLaterFocusOut;
                document.addEventListener(
                  "focusout",
                  handleLaterFocusOut,
                  true,
                );
              }}
              onInput={(event: FormEvent<HTMLDivElement>): void => {
                hasToastedRef.current = false;
                if (isTitle)
                  return setLiveText(
                    event.currentTarget.innerText.replace(/\n$/, ""),
                  );
                // onInput 的原生事件是 InputEvent。
                handleNoteAutoformat(
                  event.currentTarget,
                  event.nativeEvent as InputEvent,
                  serializeNoteDom,
                  ["ul", "ol"],
                  true,
                );
                normalizeNoteLineBreaks(event.currentTarget);
              }}
              onKeyDown={(event: ReactKeyboardEvent<HTMLDivElement>): void => {
                event.key === "Escape"
                  ? (event.preventDefault(),
                    event.stopPropagation(),
                    finishEditing("escape"))
                  : !isTitle && event.key === "Enter" && event.shiftKey
                    ? (event.preventDefault(),
                      document.execCommand("insertParagraph"))
                    : handleNoteFormattingShortcut(
                        event,
                        isTitle ? null : textStyle,
                      );
              }}
              onPointerDown={(pointerEvent: ReactPointerEvent<HTMLDivElement>): void =>
                pointerEvent.stopPropagation()
              }
              onMouseDown={(mouseEvent: ReactMouseEvent<HTMLDivElement>): void =>
                linkEditorRef.current?.onMouseDown(mouseEvent)
              }
              data-note-text={""}
              className={
                "select-text whitespace-pre-wrap break-words outline-none"
              }
              style={textBoxStyle}
            />)) : isDesignNote ? (
            <div
              key={"md-view"}
              data-note-text={""}
              className={"mdn-design-note-content"}
            >
              {spec.text.length > 0 ? (
                <DesignNoteMarkdown text={spec.text} />
              ) : (
                <span className={"opacity-40 whitespace-nowrap text-sm"}>
                  {editing ? uiMessage("canvas.note.doubleClickToType") : ""}
                </span>
              )}
            </div>
          ) : (<div
              key={"view"}
              data-note-text={""}
              className={"whitespace-pre-wrap break-words"}
              style={
                lineClamp !== null
                  ? {
                      ...textBoxStyle,
                      paddingBottom: 0,
                      minHeight: undefined,
                      display: "-webkit-box",
                      WebkitBoxOrient: "vertical",
                      WebkitLineClamp: lineClamp,
                      overflow: "hidden",
                      touchAction: "none",
                    }
                  : textBoxStyle
              }
            >
              {spec.text.length > 0 ? (renderedText) : (<span
                  className={"opacity-40 whitespace-nowrap"}
                  style={{
                    fontSize: "min(1em, 24px)",
                  }}
                >
                  {editing ? (uiMessage("canvas.note.doubleClickToType")) : ("")}
                </span>)}
            </div>)}
        </div>
      </div>
      {isDesignNote && (
        <div
          className={"mdn-note-design-footer"}
          data-testid={"mega-note-design-boards-" + spec.id}
          onPointerDown={(event: ReactPointerEvent<HTMLDivElement>): void => {
            if (editing && onToggleBoard) event.stopPropagation();
          }}
          onDoubleClick={(event: ReactMouseEvent<HTMLDivElement>): void => {
            if (editing && onToggleBoard) event.stopPropagation();
          }}
        >
          {linkedBoards.length > 0 ? (
            <>
              {linkedBoards.map((board: LinkedNoteBoard) => (
                <span key={board.file} className={"mdn-note-design-chip"}>
                  <Icon name={"Frame"} size={"xs"} />
                  <span className={"truncate"}>{board.title}</span>
                  {editing && onToggleBoard && (
                    <button
                      type={"button"}
                      className={"mdn-note-design-chip-close"}
                      aria-label={uiMessage("inspector.designNote.removeLink")}
                      title={uiMessage("inspector.designNote.removeLink")}
                      data-testid={"mega-note-unlink-" + board.file}
                      onClick={(event: ReactMouseEvent<HTMLButtonElement>): void => {
                        event.stopPropagation();
                        onToggleBoard(board.file);
                      }}
                    >
                      <Icon name={"X"} size={"xs"} />
                    </button>
                  )}
                </span>
              ))}
              {editing && onToggleBoard && linkableBoards.length > 0 && (
                <DesignNoteBoardPickerPopover
                  noteId={spec.id}
                  boards={linkableBoards}
                  readOnly={!editing}
                  open={boardPickerOpen}
                  onOpenChange={setBoardPickerOpen}
                  onToggle={onToggleBoard}
                  side={"bottom"}
                  align={"start"}
                  testIdPrefix={"mega-note-board-option-"}
                  trigger={
                    <button
                      type={"button"}
                      className={"mdn-note-design-add-btn"}
                      aria-label={uiMessage("inspector.designNote.addArtboard")}
                      title={uiMessage("inspector.designNote.addArtboard")}
                      data-testid={"mega-note-add-board-" + spec.id}
                    >
                      <Icon name={"Add"} size={"xs"} />
                    </button>
                  }
                />
              )}
            </>
          ) : editing && onToggleBoard && linkableBoards.length > 0 ? (
            <DesignNoteBoardPickerPopover
              noteId={spec.id}
              boards={linkableBoards}
              readOnly={!editing}
              open={boardPickerOpen}
              onOpenChange={setBoardPickerOpen}
              onToggle={onToggleBoard}
              side={"bottom"}
              align={"start"}
              testIdPrefix={"mega-note-board-option-"}
              trigger={
                <button
                  type={"button"}
                  className={"mdn-note-design-link-trigger"}
                  data-testid={"mega-note-add-board-" + spec.id}
                >
                  <Icon name={"Add"} size={"xs"} />
                  <span>{uiMessage("inspector.designNote.addArtboard")}</span>
                </button>
              }
            />
          ) : (
            <span className={"mdn-note-design-unlinked"}>
              {uiMessage("inspector.designNote.noLinkedArtboards")}
            </span>
          )}
        </div>
      )}
      {isTitle && (<div
          ref={measureRef}
          aria-hidden={"true"}
          className={
            "pointer-events-none invisible absolute left-0 top-0 w-max whitespace-pre"
          }
          style={NotesLinkEditingSize(spec)}
        >
          {(isEditingText ? liveText : null) ?? renderedText}
        </div>)}
      {editing && selected && !isEditingText && (<div
          data-mega-chrome={"annotation-resize"}
          data-testid={"mega-annotation-resize-" + spec.id}
          data-grouped={grouped ? "" : undefined}
          className={"pointer-events-none absolute inset-0"}
          style={
            rotation
              ? {
                  transform: "rotate(" + String(-rotation) + "deg)",
                }
              : undefined
          }
        >
          <ViewportScale>
            {(viewportScale: number): ReactNode => (
              <SelectionRing
                frame={{
                  x: 0,
                  y: 0,
                  w: isTitle ? noteSize.w : spec.w,
                  h: draftMaxH ?? noteSize.h,
                }}
                scale={viewportScale}
                rotation={rotation ? (rotation * Math.PI) / 180 : undefined}
                state={grouped ? "member" : "selected"}
                grips={isTitle || grouped ? "none" : "corners"}
                onRotateStart={grouped ? undefined : startRotate}
                angleLabel={
                  rotationPreview !== null ? String(rotationPreview) + "\xB0" : undefined
                }
                onGripDoubleClick={(): void => {
                  // 双击拖柄：高度回到刚好放下文字
                  spec.maxH !== undefined &&
                    onChange({ maxH: undefined }, true);
                }}
                onResizeStart={(
                  grip: ResizeHandle,
                  pointerEvent: ReactPointerEvent<HTMLElement>,
                ): void => {
                  let isBottomOnly: boolean = !rotation && grip.y === "bottom",
                    startRect: { x: number; y: number; w: number; h: number } = {
                      x: spec.x,
                      y: spec.y,
                      w: spec.w,
                      h: isBottomOnly
                        ? Math.max(noteSize.h, spec.maxH ?? 0)
                        : noteSize.h,
                    },
                    movesOrigin: boolean =
                      !!rotation || grip.x === "left" || grip.y === "top",
                    snapState: { lines: SnapGuide[]; threshold: number } | null = rotation
                      ? null
                      : (snapLines?.() ?? null);
                  beginArtboardResize(pointerEvent, {
                    src: "ann-resize",
                    scale: viewportStore.get().scale,
                    sound: (): boolean => editingRef.current,
                    onGesture: onGesture,
                    armWindowGestureEnd: armWindowGestureEnd,
                    patchAt: (
                      deltaX: number,
                      deltaY: number,
                      moveEvent: PointerEvent,
                    ): Record<string, unknown> => {
                      let maxHeightLimit: number = noteMaxHeight,
                        isShallowDrag: boolean =
                          grip.x !== null &&
                          grip.y !== null &&
                          !rotation &&
                          Math.abs(deltaY) * viewportStore.get().scale < 6,
                        shouldSnapY: boolean =
                          !isShallowDrag && !(isBottomOnly && grip.x !== null),
                        snapped: SnapResult =
                          snapState && !(moveEvent.metaKey || moveEvent.ctrlKey)
                            ? snapResize(
                                startRect,
                                {
                                  x: grip.x,
                                  y: shouldSnapY ? grip.y : null,
                                },
                                deltaX,
                                isShallowDrag ? 0 : deltaY,
                                snapState.lines,
                                snapState.threshold,
                              )
                            : {
                                dx: deltaX,
                                dy: isShallowDrag ? 0 : deltaY,
                                guides: [],
                              };
                      isBottomOnly &&
                        startRect.h + snapped.dy > getContentHeight() &&
                        (snapped = {
                          dx: snapped.dx,
                          dy: isShallowDrag ? 0 : deltaY,
                          guides: snapped.guides.filter(
                            (guide: SnapGuide): boolean =>
                              guide.axis === "x",
                          ),
                        });
                      let resizedRect = resizeRotatedRect(
                          startRect,
                          rotation,
                          grip,
                          snapped.dx,
                          snapped.dy,
                          {
                            w: noteMinWidth,
                            h: getContentHeight(),
                          },
                          {
                            w: noteMaxWidth,
                            h: maxHeightLimit,
                          },
                        ),
                        nextWidth: number =
                          grip.x !== null
                            ? NotesLinkEditingMin(resizedRect.w)
                            : spec.w,
                        nextMaxH: number | undefined =
                          grip.y === null
                            ? undefined
                            : Math.round(resizedRect.h) === Math.round(startRect.h)
                              ? spec.maxH
                              : toMaxH(resizedRect.h);
                      grip.y !== null &&
                        setDraftMaxH(
                          nextMaxH !== undefined && nextMaxH !== spec.maxH
                            ? nextMaxH
                            : null,
                        );
                      let activeGuides: SnapGuide[] = activeResizeGuides(
                        {
                          x: movesOrigin ? Math.round(resizedRect.x) : spec.x,
                          y: movesOrigin ? Math.round(resizedRect.y) : spec.y,
                          w: nextWidth,
                          h: Math.round(resizedRect.h),
                        },
                        grip,
                        snapped.guides,
                      );
                      onSnapGuides?.(activeGuides.length > 0 ? activeGuides : null);
                      return {
                        ...(movesOrigin
                          ? {
                              x: Math.round(resizedRect.x),
                              y: Math.round(resizedRect.y),
                            }
                          : {}),
                        ...(grip.x !== null
                          ? {
                              w: nextWidth,
                            }
                          : {}),
                        ...(grip.y !== null
                          ? {
                              maxH: nextMaxH,
                            }
                          : {}),
                      };
                    },
                    onChange: onChange,
                    restore: {
                      ...(movesOrigin
                        ? {
                            x: spec.x,
                            y: spec.y,
                          }
                        : {}),
                      ...(grip.x !== null
                        ? {
                            w: spec.w,
                          }
                        : {}),
                      ...(grip.y !== null
                        ? {
                            maxH: spec.maxH,
                          }
                        : {}),
                    },
                    onEnd: (): void => {
                      setDraftMaxH(null);
                      onSnapGuides?.(null);
                    },
                  });
                }}
              />
            )}
          </ViewportScale>
        </div>)}
    </div>
  );
}
export {
  CanvasNote,
  jsxCanvasNote,
};
// 保留 install（spec 例外 ① 懒加载：经 load_react_jsx_runtime 取得 React 运行时命名空间，须在启动注入 React 后执行）
export function installCanvasNote(): () => void {
  return () => {
    jsxCanvasNote = toModuleNamespace(
      load_react_jsx_runtime(),
      1,
    );
  };
}
