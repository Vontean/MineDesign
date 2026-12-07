import type { Point } from "../../contracts/geometry";
import type { GlyphStop, TextEditSession } from "../../contracts/text-edit";

interface SvgTextEditorOptions {
  readSession(): TextEditSession | null;
  finishDetachedEdit(): boolean;
  overlayRoot(): HTMLElement;
  chromePixels(size: number): number;
  chromeStroke: string;
}

export function createSvgTextEditorController(options: SvgTextEditorOptions) {
  function svgPointToViewport(
    element: SVGGraphicsElement,
    x: number,
    y: number,
    ..._unusedArgs: unknown[]
  ): Point {
    var screenMatrix = element.getScreenCTM();
    if (screenMatrix && (screenMatrix.b || screenMatrix.c)) {
      var projectedPoint = new DOMPoint(x, y).matrixTransform(screenMatrix);
      return {
        x: projectedPoint.x,
        y: projectedPoint.y,
      };
    }
    var textElement = (element.closest && element.closest<SVGGraphicsElement>("text")) || element;
    var localBounds = textElement.getBBox();
    var viewportBounds = textElement.getBoundingClientRect();
    var viewportScale =
      localBounds.width > 0 && viewportBounds.width > 0 ? viewportBounds.width / localBounds.width : 1;
    return {
      x: viewportBounds.left + (x - localBounds.x) * viewportScale,
      y: viewportBounds.top + (y - localBounds.y) * viewportScale,
    };
  }
  function svgCharacterPositions(
    svgText: SVGTextContentElement,
    ..._unusedArgs: unknown[]
  ): GlyphStop[] {
    var glyphStops: (GlyphStop | null)[] = [];
    var caretStops: GlyphStop[] = [];
    var characterCount = 0;
    var characterIndex: number;
    var firstDrawnIndex = -1;
    var lastDrawnIndex = -1;
    try {
      characterCount = svgText.getNumberOfChars();
    } catch {}
    for (characterIndex = 0; characterIndex < characterCount; characterIndex++) {
      var glyphStop: GlyphStop | null = null;
      try {
        if (svgText.getExtentOfChar(characterIndex).width > 0) {
          var localStart = svgText.getStartPositionOfChar(characterIndex);
          var localEnd = svgText.getEndPositionOfChar(characterIndex);
          var viewportStart = svgPointToViewport(svgText, localStart.x, localStart.y);
          var viewportEnd = svgPointToViewport(
            svgText,
            localEnd.x,
            localEnd.y,
          );
          glyphStop = {
            x: viewportStart.x,
            y: viewportStart.y,
            ex: viewportEnd.x,
            ey: viewportEnd.y,
            ang: Math.atan2(viewportEnd.y - viewportStart.y, viewportEnd.x - viewportStart.x),
            w: Math.sqrt(
              (viewportEnd.x - viewportStart.x) * (viewportEnd.x - viewportStart.x) +
                (viewportEnd.y - viewportStart.y) * (viewportEnd.y - viewportStart.y),
            ),
            drawn: true,
          };
          if (firstDrawnIndex < 0) {
            firstDrawnIndex = characterIndex;
          }
          lastDrawnIndex = characterIndex;
        }
      } catch {}
      glyphStops.push(glyphStop);
    }
    if (firstDrawnIndex < 0) return caretStops;
    // 运行时保证：lastDrawnIndex 只在写入过 glyphStop 时更新。
    var afterLastStop: GlyphStop = {
      x: glyphStops[lastDrawnIndex]!.ex!,
      y: glyphStops[lastDrawnIndex]!.ey!,
      ang: glyphStops[lastDrawnIndex]!.ang,
      w: 0,
      drawn: true,
    };
    for (characterIndex = 0; characterIndex <= characterCount; characterIndex++)
      // 同上：只有已绘制的字符才进入 caretStops。
      if (characterIndex < characterCount && glyphStops[characterIndex]) caretStops.push(glyphStops[characterIndex]!);
      else if (characterIndex > lastDrawnIndex)
        caretStops.push(
          characterIndex === lastDrawnIndex + 1
            ? afterLastStop
            : {
                x: afterLastStop.x,
                y: afterLastStop.y,
                ang: afterLastStop.ang,
                w: 0,
                drawn: false,
              },
        );
      else {
        // 运行时保证：firstDrawnIndex 保证后面至少还有一个已绘制的字符。
        for (var nextDrawnIndex = characterIndex; !glyphStops[nextDrawnIndex]; ) nextDrawnIndex++;
        caretStops.push({
          x: glyphStops[nextDrawnIndex]!.x,
          y: glyphStops[nextDrawnIndex]!.y,
          ang: glyphStops[nextDrawnIndex]!.ang,
          w: 0,
          drawn: false,
        });
      }
    return caretStops;
  }
  function svgCaretAtPointer(
    svgText: SVGTextContentElement,
    pointer: MouseEvent,
    ..._unusedArgs: unknown[]
  ): number {
    for (
      var caretStops = svgCharacterPositions(svgText),
        nearestIndex = 0,
        nearestDistanceSquared = 1 / 0,
        stopIndex = 0;
      stopIndex < caretStops.length;
      stopIndex++
    )
      if (caretStops[stopIndex].drawn) {
        var distanceSquared =
          (caretStops[stopIndex].x - pointer.clientX) *
            (caretStops[stopIndex].x - pointer.clientX) +
          (caretStops[stopIndex].y - pointer.clientY) *
            (caretStops[stopIndex].y - pointer.clientY);
        if (distanceSquared < nearestDistanceSquared) {
          nearestDistanceSquared = distanceSquared;
          nearestIndex = stopIndex;
        }
      }
    return nearestIndex;
  }
  function textEditSelectionOffsets(
    ..._unusedArgs: unknown[]
  ): [number, number] {
    // 运行时保证：SVG 控制器的方法只在编辑会话存在时被调用。
    const textEdit = options.readSession()!;
    var editor = textEdit.el;
    var selection = getSelection();
    var textLength = (editor.textContent || "").length;
    function textOffset(
      selectionNode: Node,
      nodeOffset: number,
      ..._unusedNestedArgs: unknown[]
    ): number {
      if (!selectionNode || !editor.contains(selectionNode)) return textLength;
      if (selectionNode === editor) {
        for (
          var precedingLength = 0, childIndex = 0;
          childIndex < nodeOffset && childIndex < editor.childNodes.length;
          childIndex++
        )
          precedingLength += (editor.childNodes[childIndex].textContent || "").length;
        return precedingLength;
      }
      for (
        var textWalker = document.createTreeWalker(
            editor,
            NodeFilter.SHOW_TEXT,
          ),
          textNode: Node | null,
          scannedLength = 0;
        (textNode = textWalker.nextNode());

      ) {
        if (textNode === selectionNode) return scannedLength + nodeOffset;
        // 运行时保证：SHOW_TEXT 遍历只会给出文本节点。
        scannedLength += textNode.nodeValue!.length;
      }
      return textLength;
    }
    return !selection ||
      !selection.rangeCount ||
      !editor.contains(selection.anchorNode)
      ? [textLength, textLength]
      : [
          // 运行时保证：rangeCount 非零时选区两端节点都存在。
          textOffset(selection.anchorNode!, selection.anchorOffset),
          textOffset(selection.focusNode!, selection.focusOffset),
        ];
  }
  function setTextEditSelection(
    anchorOffset: number,
    focusOffset?: number,
    ..._unusedArgs: unknown[]
  ): void {
    // 运行时保证：SVG 控制器的方法只在编辑会话存在时被调用。
    const textEdit = options.readSession()!;
    var editor = textEdit.el;
    var selection = getSelection();
    function locateOffset(
      offset: number,
      ..._unusedNestedArgs: unknown[]
    ): [Node, number] {
      var textWalker = document.createTreeWalker(
        editor,
        NodeFilter.SHOW_TEXT,
      );
      var textNode: Node | null;
      var lastNode: Node | null = null;
      for (offset = Math.max(0, offset); (textNode = textWalker.nextNode()); ) {
        // 运行时保证：SHOW_TEXT 遍历只会给出文本节点。
        if (offset <= textNode.nodeValue!.length) return [textNode, offset];
        offset -= textNode.nodeValue!.length;
        lastNode = textNode;
      }
      return lastNode ? [lastNode, lastNode.nodeValue!.length] : [editor, 0];
    }
    var anchor = locateOffset(anchorOffset);
    // 运行时保证：调用方始终传入选区两端偏移。
    var focus = locateOffset(focusOffset!);
    editor.focus();
    // 运行时保证：编辑中 document 总有一个 Selection。
    selection!.setBaseAndExtent(anchor[0], anchor[1], focus[0], focus[1]);
    repaintSvgTextSelection();
  }
  var svgTextMarks: HTMLDivElement[] = [];
  var svgTextMarkCount = 0;
  function clearSvgTextMarks(
    ..._unusedArgs: unknown[]
  ): void {
    for (
      var markIndex = 0;
      markIndex < svgTextMarks.length;
      markIndex++
    )
      svgTextMarks[markIndex].remove();
    svgTextMarks = [];
    svgTextMarkCount = 0;
  }
  function hideUnusedSvgTextMarks(
    ..._unusedArgs: unknown[]
  ): void {
    for (
      var markIndex = svgTextMarkCount;
      markIndex < svgTextMarks.length;
      markIndex++
    )
      svgTextMarks[markIndex].style.display = "none";
  }
  function appendSvgTextMark(
    stop: GlyphStop,
    markWidth: number,
    fontSize: number,
    isCaret: boolean,
    ..._unusedArgs: unknown[]
  ): void {
    var mark = svgTextMarks[svgTextMarkCount++];
    if (!mark) {
      mark = document.createElement("div");
      mark.setAttribute("data-dc-editor-overlay", "");
      options.overlayRoot().appendChild(mark);
      svgTextMarks.push(mark);
    }
    mark.setAttribute("data-dc-editor-svg-mark", isCaret ? "caret" : "sel");
    mark.style.cssText =
      "position:fixed;left:0;top:0;pointer-events:none;z-index:2147483646;transform-origin:0 0;width:" +
      (isCaret ? options.chromePixels(1.5) : markWidth) +
      "px;height:" +
      fontSize * 1.05 +
      "px;background:" +
      (isCaret
        ? options.chromeStroke
        : "color-mix(in srgb," + options.chromeStroke + " 32%,transparent)") +
      ";transform:translate(" +
      stop.x +
      "px," +
      stop.y +
      "px) rotate(" +
      stop.ang +
      "rad) translate(0," +
      -fontSize * 0.88 +
      "px);";
    var animations = mark.getAnimations ? mark.getAnimations() : [];
    if (isCaret && !animations.length && mark.animate) {
      mark.animate(
        [
          {
            opacity: 1,
          },
          {
            opacity: 1,
            offset: 0.5,
          },
          {
            opacity: 0,
            offset: 0.5,
          },
          {
            opacity: 0,
          },
        ],
        {
          duration: 1e3,
          iterations: 1 / 0,
        },
      );
    }
    for (var animationIndex = 0; animationIndex < animations.length; animationIndex++)
      if (isCaret) {
        animations[animationIndex].currentTime = 0;
      } else {
        animations[animationIndex].cancel();
      }
  }
  function repaintSvgTextSelection(
    ..._unusedArgs: unknown[]
  ): void {
    // 运行时保证：SVG 控制器的方法只在编辑会话存在时被调用。
    const textEdit = options.readSession()!;
    svgTextMarkCount = 0;
    if (!textEdit || !textEdit.svg || !textEdit.svg.isConnected) {
      hideUnusedSvgTextMarks();
      return;
    }
    var svgText = textEdit.svg;
    var caretStops = svgCharacterPositions(svgText);
    var fontSize =
      (parseFloat(getComputedStyle(svgText).fontSize) || 16) *
      svgTextViewportScale(svgText);
    var offsets = textEditSelectionOffsets();
    var rangeStart = Math.min(offsets[0], offsets[1]);
    var rangeEnd = Math.max(offsets[0], offsets[1]);
    var lastStopIndex = caretStops.length - 1;
    if (lastStopIndex < 0) {
      if (textEdit.lastStop) {
        appendSvgTextMark(textEdit.lastStop, 0, fontSize, true);
      }
    } else if (rangeStart === rangeEnd || rangeEnd > lastStopIndex + 1) {
      textEdit.lastStop = caretStops[Math.min(rangeStart, lastStopIndex)];
      appendSvgTextMark(textEdit.lastStop, 0, fontSize, true);
    } else {
      for (var stopIndex = rangeStart; stopIndex < rangeEnd && stopIndex < lastStopIndex; stopIndex++)
        if (
          caretStops[stopIndex].w > 0 &&
          !(
            stopIndex > rangeStart &&
            caretStops[stopIndex].x === caretStops[stopIndex - 1].x &&
            caretStops[stopIndex].y === caretStops[stopIndex - 1].y
          )
        ) {
          appendSvgTextMark(caretStops[stopIndex], caretStops[stopIndex].w, fontSize, false);
        }
      textEdit.lastStop = caretStops[Math.min(rangeEnd, lastStopIndex)];
    }
    hideUnusedSvgTextMarks();
  }
  var svgSelectionAnchor: number | null = null;
  var svgClickState: { x: number; y: number; moved: boolean } | null = null;
  function onSvgTextMouseDown(
    event: MouseEvent,
    ..._unusedArgs: unknown[]
  ): void {
    // 运行时保证：SVG 控制器的方法只在编辑会话存在时被调用。
    const textEdit = options.readSession()!;
    if (event.button === 0) {
      if (event.detail >= 3) {
        svgSelectionAnchor = null;
        setTextEditSelection(0, (textEdit.el.textContent || "").length);
        return;
      }
      // 运行时保证：进入 SVG 文本编辑时 attach 已写入 svg。
      var hitOffset = svgCaretAtPointer(textEdit.svg!, event);
      var offsets = textEditSelectionOffsets();
      svgClickState = {
        x: event.clientX,
        y: event.clientY,
        moved: false,
      };
      svgSelectionAnchor = event.shiftKey ? offsets[0] : hitOffset;
      setTextEditSelection(svgSelectionAnchor, hitOffset);
    }
  }
  function onSvgTextMouseMove(
    event: MouseEvent,
    ..._unusedArgs: unknown[]
  ): void {
    // 运行时保证：SVG 控制器的方法只在编辑会话存在时被调用。
    const textEdit = options.readSession()!;
    if (svgSelectionAnchor == null || !textEdit || !textEdit.svg) {
      svgSelectionAnchor = null;
      return;
    }
    if (!(event.buttons & 1)) {
      svgSelectionAnchor = null;
      return;
    }
    if (
      svgClickState &&
      Math.abs(event.clientX - svgClickState.x) +
        Math.abs(event.clientY - svgClickState.y) >
        4
    ) {
      svgClickState.moved = true;
    }
    setTextEditSelection(
      svgSelectionAnchor,
      svgCaretAtPointer(textEdit.svg, event),
    );
  }
  function onSvgTextDoubleClick(
    event: MouseEvent,
    ..._unusedArgs: unknown[]
  ): void {
    // 运行时保证：SVG 控制器的方法只在编辑会话存在时被调用。
    const textEdit = options.readSession()!;
    if (!(svgClickState && svgClickState.moved)) {
      for (
        // 运行时保证：进入双击处理时 attach 已写入 svg。
        var text = textEdit.el.textContent || "",
          hitOffset = svgCaretAtPointer(textEdit.svg!, event),
          wordStart = hitOffset,
          wordEnd = hitOffset;
        wordStart > 0 && /\S/.test(text.charAt(wordStart - 1));

      )
        wordStart--;
      for (; wordEnd < text.length && /\S/.test(text.charAt(wordEnd)); )
        wordEnd++;
      setTextEditSelection(wordStart, wordEnd);
    }
  }
  function positionSvgTextEditor(
    ..._unusedArgs: unknown[]
  ): void {
    // 运行时保证：SVG 控制器的方法只在编辑会话存在时被调用。
    const textEdit = options.readSession()!;
    if (!(!textEdit || !textEdit.svg || options.finishDetachedEdit())) {
      var bounds = textEdit.svg.getBoundingClientRect();
      var editor = textEdit.el;
      if (bounds.width > 0) {
        editor.style.left = bounds.left + "px";
        editor.style.top = bounds.top + "px";
        editor.style.width = bounds.width + "px";
        editor.style.height = Math.max(bounds.height, 1) + "px";
      }
      repaintSvgTextSelection();
    }
  }
  function createSvgTextEditor(
    svgText: SVGTextContentElement,
    ..._unusedArgs: unknown[]
  ): HTMLDivElement {
    // 运行时保证：SVG 控制器的方法只在编辑会话存在时被调用。
    const textEdit = options.readSession()!;
    var computedStyle = getComputedStyle(svgText);
    var editor = document.createElement("div");
    textEdit.svgPre = /^(pre|pre-wrap|break-spaces)$/.test(
      computedStyle.whiteSpace,
    );
    textEdit.startText = textEdit.svgPre
      ? svgText.textContent
      : normalizedSvgText(svgText);
    textEdit.svgWs = svgText.style.getPropertyValue("white-space");
    svgText.style.setProperty("white-space", "pre");
    svgText.setAttribute("data-dc-editor-svg-editing", "");
    editor.setAttribute("data-dc-editor-overlay", "");
    editor.setAttribute("data-dc-editor-svg-text", "");
    editor.setAttribute("role", "textbox");
    editor.setAttribute("aria-label", "Edit text");
    editor.style.cssText =
      "position:fixed;left:0;top:0;z-index:2147483646;opacity:0;pointer-events:none;overflow:hidden;white-space:pre;outline:none;font-size:" +
      computedStyle.fontSize +
      ";";
    svgText.textContent = "";
    // 运行时保证：createTextNode 返回的正是文本节点。
    textEdit.svgText = svgText.appendChild(
      document.createTextNode(textEdit.startText),
    ) as Text;
    editor.textContent = textEdit.startText;
    options.overlayRoot().appendChild(editor);
    return editor;
  }

  function attach(element: SVGElement) {
    // 运行时保证：调用方从 SVG 文本元素进入编辑，元素具备文本几何接口。
    const editor = createSvgTextEditor(element as SVGTextContentElement);
    const session = options.readSession()!;
    session.svg = element as SVGTextContentElement;
    session.el = editor;
    document.addEventListener("scroll", positionSvgTextEditor, true);
    document.addEventListener("mousemove", onSvgTextMouseMove, true);
    return editor;
  }

  function detach(session: TextEditSession) {
    document.removeEventListener("scroll", positionSvgTextEditor, true);
    document.removeEventListener("mousemove", onSvgTextMouseMove, true);
    clearSvgTextMarks();
    svgSelectionAnchor = null;
    session.el.remove();
    // 运行时保证：detach 只会用于已被 attach 标记过 svg 的会话。
    session.el = session.svg!;
    session.svg!.removeAttribute("data-dc-editor-svg-editing");
    if (session.svgWs) session.svg!.style.setProperty("white-space", session.svgWs);
    else session.svg!.style.removeProperty("white-space");
    if (!session.svg!.getAttribute("style")) session.svg!.removeAttribute("style");
    if (!session.svgPre) session.svg!.textContent = normalizedSvgText(session.svg!);
  }

  return {
    attach,
    detach,
    releaseSelection() { svgSelectionAnchor = null; },
    repaintSvgTextSelection,
    positionSvgTextEditor,
    onSvgTextDoubleClick,
    onSvgTextMouseDown,
  };
}

export function svgTextViewportScale(
  svgText: SVGGraphicsElement,
  ..._unusedArgs: unknown[]
): number {
  try {
    var screenMatrix = svgText.getScreenCTM();
    var matrixScale =
      (screenMatrix &&
        Math.sqrt(screenMatrix.a * screenMatrix.a + screenMatrix.b * screenMatrix.b)) ||
      1;
    if (screenMatrix && (screenMatrix.b || screenMatrix.c)) return matrixScale;
    var textElement =
      (svgText.closest && svgText.closest<SVGGraphicsElement>("text")) || svgText;
    var localBounds = textElement.getBBox();
    var viewportBounds = textElement.getBoundingClientRect();
    return localBounds.width > 0 && viewportBounds.width > 0 ? viewportBounds.width / localBounds.width : matrixScale;
  } catch {
    return 1;
  }
}
function normalizedSvgText(
  svgText: SVGTextContentElement,
  ..._unusedArgs: unknown[]
): string {
  var collapsedText = (svgText.textContent || "").replace(
    /[ \t\r\n\f]+/g,
    " ",
  );
  var characterCount = -1;
  try {
    characterCount = svgText.getNumberOfChars();
  } catch {}
  if (collapsedText.length === characterCount) return collapsedText;
  if (
    collapsedText.length > 1 &&
    collapsedText.charAt(0) === " " &&
    collapsedText.charAt(collapsedText.length - 1) === " " &&
    collapsedText.length - 1 === characterCount
  ) {
    var textElement = svgText.closest && svgText.closest<SVGGraphicsElement>("text");
    var precedingText = "";
    if (textElement && textElement !== svgText) {
      var precedingRange = document.createRange();
      precedingRange.setStart(textElement, 0);
      precedingRange.setEndBefore(svgText);
      precedingText = precedingRange.toString();
    }
    return /\S/.test(precedingText) ? collapsedText.slice(0, -1) : collapsedText.slice(1);
  }
  return collapsedText.replace(/^ | $/g, "");
}
