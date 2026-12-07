/** Restored injected script; compiled as an isolated IIFE before insertion into a preview. */
import {
  getDropStyleReset,
} from "./editor-picker/layout-insertion";
import { createTextFormatting } from "./editor-picker/text-formatting";
import { createAbsoluteDragSnapping } from "./editor-picker/absolute-drag-snapping";
import { authoredPositioning, autoDimensions } from "./editor-picker/authored-layout";
import { createFreehandEditing } from "./editor-picker/freehand-editing";
import { observeFramelessContentHull } from "./editor-picker/frameless-content-hull";
import { createPlacementOverlay, createDrawingContainerFinder } from "./editor-picker/drawing-placement";
import { createPendingInsertOverlays } from "./editor-picker/pending-insert-overlay";
import { createInsertedTextEditor } from "./editor-picker/inserted-text";
import { createDropContainerFinder, hasSvgAncestor, isUneditableElement } from "./editor-picker/drop-container";
import { allowedTableChildren, canContainElements, forbiddenInParagraph, permitsElementNesting } from "./editor-picker/drop-nesting";
import { createDrawingGestures } from "./editor-picker/drawing-gestures";
import { createPickerMediaDrop } from "./editor-picker/media-drop";
import {
  eventHitsDeckChrome,
  isDeckManagedElement,
} from "./editor-picker/deck-target";
import { createPickerClipboard } from "./editor-picker/clipboard";
import { createEditDoubleClick } from "./editor-picker/edit-double-click";
import { createPreviewPanZoom, panZoomRoot } from "./editor-picker/preview-pan-zoom";
import { createViewportWheel } from "./editor-picker/viewport-wheel";
import { canPageScrollAxis, eventHitsEditorOverlay, eventMatchesSelector } from "./editor-picker/wheel-targets";
import { createForwardedDoubleClick, createPreviewClicks, togglePreviewVideo } from "./editor-picker/preview-clicks";
import { createDirectiveSelection } from "./editor-picker/directive-selection";
import { createPointerPresence } from "./editor-picker/pointer-presence";
import { createPickerLifecycle } from "./editor-picker/lifecycle";
import { createViewportGestures } from "./editor-picker/viewport-gestures";
import { isSelectableContainer, removeAncestorSelections, selectableDescendants } from "./editor-picker/selection-candidates";
import { createSelectionQueries, type PickerHit } from "./editor-picker/selection-queries";
import { createMarqueeSelection } from "./editor-picker/marquee-selection";
import { editableSvgGeometry, svgGeometryBounds } from "./editor-picker/editable-svg-line";
import { createStrokeEndpointGesture } from "./editor-picker/stroke-endpoint-gesture";
import { createSvgPreviewRollback } from "./editor-picker/svg-line-preview";
import { createElementInspector, firstTextFont, inheritedTextStyle } from "./editor-picker/element-inspection";
import { bodySnapshot, stampLive, verifyPreviewStructure } from "./editor-picker/preview-document";
import { createElementTransform } from "./editor-picker/element-transform";

import {
  parseTransformFunctions,
  fractionalTransformOrigin,
} from "./editor-picker/element-transform-geometry";
import { createViewportScaleReader } from "./editor-picker/viewport-scale";

import {
  componentScopeName,
  createElementQuery,
  nearestComponentName,
  normalizeSvgHit,
  outerSvgElement,
  unwrapDisplayContentsHost,
} from "./editor-picker/element-query";
import {
} from "./editor-picker/text-edit-dom";
import { createCommentAnchors } from "./editor-picker/comment-anchors";
import {
  createSelectionBounds,
  firstRenderedInstance,
  isRenderedElement,
} from "./editor-picker/element-bounds";
import { createTextEditSession } from "./editor-picker/text-edit-session";
import { createPickerContextMenu } from "./editor-picker/context-menu";
import { createTextPlacementInputGuard } from "./editor-picker/text-placement-input";
import { createPickerKeyboard } from "./editor-picker/keyboard";
import { createSelectionChrome } from "./editor-picker/selection-chrome";
import { createSelectionTransformChrome } from "./editor-picker/selection-transform-chrome";
import { createSelectionClick } from "./editor-picker/selection-click";
import { createSelectionPress } from "./editor-picker/selection-press";
import { createSelectionHit } from "./editor-picker/selection-hit";
import { createEditorBackdrop } from "./editor-picker/editor-backdrop";
import { createStylePreview } from "./editor-picker/style-preview";
import { createSourceDragMotion } from "./editor-picker/source-drag-motion";
import { createSourceDragRelease } from "./editor-picker/source-drag-release";
import { createSourceDragPreview, markDraggedElements } from "./editor-picker/source-drag-preview";
import { createSourceDragStart } from "./editor-picker/source-drag-start";
import { createDragProxyCapture, hasCustomElementDescendant, hideDragProxy, positionDragProxy } from "./editor-picker/drag-proxy";
import { createFlowDropPreview } from "./editor-picker/flow-drop-preview";
import { createCrossBoardDropPlanner } from "./editor-picker/cross-board-drop";
import { createHostDragCommands } from "./editor-picker/host-drag-commands";
import { createHostDragSession } from "./editor-picker/host-drag-session";
import type {
  ComponentImportDescriptor,
  PickerHitInput,
  PickerOutboundMessage,
  PickerPendingDrag,
  PickerPointerEvent,
  PickerScriptTarget,
  PickerSlideDetail,
  PickerTextTemplate,
  PickerResizeState,
} from "../contracts/editor-picker-script";
import type { ImportTextTarget } from "../contracts/editor-model";
import type { SourceDragGesture } from "../contracts/source-drag";
import type { ScriptTextTarget } from "./editor-picker/text-edit-targets";

interface PickerInspection {
  tag: string;
  instances: number;
  computed: Record<string, string>;
  parent: {
    display: string;
    flexDirection: string;
  } | null;
  rendered: boolean;
  missing?: boolean;
  ground?: unknown;
  pose?: unknown;
}
interface EditorPickerApi {
  [method: string]: unknown;
  stampLive(keepScroll?: boolean | string): string;
  enable(): void;
  disable(keepPreview?: boolean): void;
  enableRingsOnly(): void;
  disableRingsOnly(): void;
  pickAt(
    x: number,
    y: number,
    mode?: "plain" | "deep" | "deeper",
    selectedIds?: number[],
    textIds?: number[],
  ): Promise<
    | PickerHit
    | {
        empty: true;
      }
    | null
  > | null;
  pickIn(
    left: number,
    top: number,
    right: number,
    bottom: number,
    mode?: "plain" | "deep",
  ): Array<{
    tid: number;
    tag: string;
  }>;
  select(
    templateIds: number[] | number | null,
    componentName?: string | null,
    reason?: string,
    sequence?: number,
  ): void;
  hover(templateId: number | null, componentName?: string | null): void;
  hoverAt(
    x: number,
    y: number,
    selectedIds?: number[],
    deep?: boolean,
    textIds?: number[],
  ): void;
  setTool(tool: string, freehand?: boolean): void;
  setReadOnly(readOnly: boolean): void;
  setHostScale(scale: number): void;
  inspect(
    templateId: number,
    componentName: string | null,
    properties: string[],
    normalizeColors?: boolean,
    inherited?: boolean,
    ground?: boolean,
    pose?: boolean,
  ): PickerInspection | null;
}
(function (this: void, ..._unusedCallbackArgs: unknown[]) {
  if (window.__dcEditorPicker) return;
  var DRAW_CURSOR: string =
    "url('data:image/svg+xml,%3Csvg%20xmlns=%22http://www.w3.org/2000/svg%22%20width=%2216%22%20height=%2216%22%20viewBox=%220%200%2016%2016%22%3E%3Cpath%20d=%22M2%2014l1-4%208-8a2.1%202.1%200%200%201%203%203l-8%208-4%201z%22%20fill=%22%23333%22%20stroke=%22%23fff%22%20stroke-width=%221%22/%3E%3C/svg%3E') 1 15, crosshair";
  var TOOL_CURSORS: Record<string, string> = {
    rect: "crosshair",
    frame: "crosshair",
    grid: "crosshair",
    oval: "crosshair",
    text: "text",
    arrow: "crosshair",
    line: "crosshair",
    draw: DRAW_CURSOR,
    interact: "",
  };
  var editorStylesheet: HTMLStyleElement = document.createElement("style");
  editorStylesheet.setAttribute("data-dc-editor-style", "");
  editorStylesheet.textContent =
    'body:not([data-dc-editor-overlay-hidden]) [data-dc-editor-hover][data-dc-editor-hover-stroke]:not([data-dc-editor-selected]){filter:drop-shadow(0 0 calc(1*var(--dc-chrome-unit,1px)) color-mix(in srgb,#2a78d6 90%,transparent)) drop-shadow(0 0 calc(2*var(--dc-chrome-unit,1px)) color-mix(in srgb,#2a78d6 55%,transparent))!important;}body:not([data-dc-editor-overlay-hidden]):not([data-dc-editor-proxy="copy"]) [data-dc-editor-dragging],body:not([data-dc-editor-overlay-hidden]):not([data-dc-editor-proxy]) [data-dc-dragging],body[data-dc-editor-brk]:not([data-dc-editor-overlay-hidden]) [data-dc-drag-follower]{outline:calc(2*var(--dc-chrome-unit,1px)) solid #2a78d6!important;outline-offset:calc(-1*var(--dc-chrome-unit,1px))!important;opacity:0.55!important;}body[data-dc-editor-proxy="move"]:not([data-dc-editor-overlay-hidden]) [data-dc-editor-dragging],body[data-dc-editor-proxy="move"]:not([data-dc-editor-overlay-hidden]) [data-dc-dragging],body[data-dc-editor-proxy="move"]:not([data-dc-editor-overlay-hidden]) [data-dc-editor-dragging]>*,body[data-dc-editor-proxy="move"]:not([data-dc-editor-overlay-hidden]) [data-dc-dragging]>*{opacity:0!important;outline:none!important;}[data-dc-editor-drag-proxy],[data-dc-editor-drag-proxy] *{pointer-events:none!important;}body[data-dc-editor-on]:not([data-dc-editor-tool="interact"]) *{cursor:default!important;user-select:none!important;}body[data-dc-editor-on]:not([data-dc-editor-tool="interact"]) :not([data-dc-editor-overlay-root]):not([data-dc-editor-overlay-root] *){pointer-events:auto!important;transition:none!important;animation:none!important;}body[data-dc-editor-on][data-dc-editor-brk]:not([data-dc-editor-overlay-hidden]) [data-dc-editor-dragging]:not([data-dc-editor-overlay-root]) :not([data-dc-editor-overlay-root]),body[data-dc-editor-on][data-dc-editor-brk]:not([data-dc-editor-overlay-hidden]) [data-dc-dragging]:not([data-dc-editor-overlay-root]) :not([data-dc-editor-overlay-root]),body[data-dc-editor-on][data-dc-editor-brk]:not([data-dc-editor-overlay-hidden]) [data-dc-drag-follower]:not([data-dc-editor-overlay-root]),body[data-dc-editor-on][data-dc-editor-brk]:not([data-dc-editor-overlay-hidden]) [data-dc-drag-follower]:not([data-dc-editor-overlay-root]) :not([data-dc-editor-overlay-root]),body[data-dc-editor-move][data-dc-editor-brk]:not([data-dc-editor-overlay-hidden]) [data-dc-editor-dragging]:not([data-dc-editor-overlay-root]) :not([data-dc-editor-overlay-root]),body[data-dc-editor-move][data-dc-editor-brk]:not([data-dc-editor-overlay-hidden]) [data-dc-dragging]:not([data-dc-editor-overlay-root]) :not([data-dc-editor-overlay-root]),body[data-dc-editor-move][data-dc-editor-brk]:not([data-dc-editor-overlay-hidden]) [data-dc-drag-follower]:not([data-dc-editor-overlay-root]),body[data-dc-editor-move][data-dc-editor-brk]:not([data-dc-editor-overlay-hidden]) [data-dc-drag-follower]:not([data-dc-editor-overlay-root]) :not([data-dc-editor-overlay-root]){pointer-events:none!important;}body[data-dc-editor-move] :not([data-dc-editor-overlay-root]):not([data-dc-editor-overlay-root] *){pointer-events:auto!important;transition:none!important;animation-duration:0s!important;animation-delay:0s!important;}body[data-dc-editor-on][data-dc-editor-tool="rect"] *,body[data-dc-editor-on][data-dc-editor-tool="frame"] *,body[data-dc-editor-on][data-dc-editor-tool="grid"] *,body[data-dc-editor-on][data-dc-editor-tool="oval"] *,body[data-dc-editor-on][data-dc-editor-tool="arrow"] *,body[data-dc-editor-on][data-dc-editor-tool="line"] *{cursor:crosshair!important;}body[data-dc-editor-on][data-dc-editor-tool="text"] *{cursor:text!important;}body[data-dc-editor-on][data-dc-editor-tool="draw"] *{cursor:' +
    DRAW_CURSOR +
    '!important;}body[data-dc-editor-on]:not([data-dc-editor-tool]) [data-drags-parent],body[data-dc-editor-on]:not([data-dc-editor-tool]) [data-drags-parent] *{cursor:grab!important;}body[data-dc-editor-on]:not([data-dc-editor-tool]) [data-drags-parent]:active,body[data-dc-editor-on]:not([data-dc-editor-tool]) [data-drags-parent]:active *{cursor:grabbing!important;}body[data-dc-editor-on] [data-dc-editor-editing][contenteditable][contenteditable],body[data-dc-editor-on] [data-dc-editor-editing][contenteditable][contenteditable] *,body[data-dc-editor-on] [data-dc-editor-svg-editing]{cursor:text!important;}body[data-dc-editor-on] [data-dc-editor-editing="import"]{outline:none!important;}html:not([data-dc-canvas]):has(body[data-dc-editor-on]:not([data-dc-capturing]) .sc-host){background:var(--dc-editor-backdrop,#ededeb);}html:not([data-dc-canvas]) body[data-dc-editor-on]:not([data-dc-capturing]):has(.sc-host){background:var(--dc-editor-backdrop,#ededeb);}html:not([data-dc-canvas]) body[data-dc-editor-on] .sc-host:not(.sc-host .sc-host){min-height:calc(100vh - var(--dc-editor-host-vpad,0px));}html:not([data-dc-canvas]) body[data-dc-editor-on]:not([data-dc-capturing]) .sc-host:not(.sc-host .sc-host){background:var(--dc-editor-host-bg,#fff);}html[data-dc-frameless],html[data-dc-frameless] body[data-dc-editor-on],html[data-dc-frameless] body[data-dc-editor-on] .sc-host:not(.sc-host .sc-host){background:transparent!important;min-height:0!important;}html:has(body[data-dc-capturing]),body[data-dc-capturing]{transition:none!important;}html[data-dc-canvas]{overflow:hidden;}html[data-dc-canvas] body[data-dc-editor-on] .sc-host:not(.sc-host .sc-host)::before{content:"";position:absolute;left:-100000px;top:-100000px;width:200000px;height:200000px;pointer-events:none;background:repeating-linear-gradient(45deg,var(--dc-editor-hatch-ink,rgba(0,0,0,.05)) 0 8px,transparent 8px 16px);clip-path:polygon(0 0,100% 0,100% 50%,50% 50%,50% 100%,0 100%);}';
  var isMacPlatform: boolean = /Mac|iPhone|iPad/.test(
    navigator.platform || "",
  );
  var supportsCommentShortcut: boolean =
    typeof MessageEvent == "function" &&
    "userActivation" in MessageEvent.prototype;
  var activeDropTokens: Record<string, number> = {};
  var activeDropTokenCount = 0;
  var readOnly = false;
  var hostPanZoom = false;
  var nativeScrollMode = false;
  var playbackPanZoom = false;
  var selectedTemplateIds: number[] = [];
  var selectedComponentName: string | null = null;
  var selectedPart: string | null = null;
  var selectedScopeElement: Element | null = null;
  var textEditableTemplates: Record<string, boolean> = {};
  var textSeedByTemplate: Record<string, string | null | undefined> = {};
  var scriptTextValues: ScriptTextTarget[] = [];
  var tokenValueByName: Record<string, unknown> = {};
  var textTargetsByTemplate: Record<string, ImportTextTarget[]> = {};
  var textMapReady = false;
  var describeComponentImport = function (
    this: void,
    tagName: string,
    attributes: Record<string, string>,
    ..._unusedArgs: unknown[]
  ): ComponentImportDescriptor | null {
    if (tagName !== "dc-import" && tagName !== "x-import") return null;
    const isCanvasImport = tagName === "dc-import";
    const globalComponent = attributes["component-from-global-scope"] || "";
    const component = attributes.component || "";
    const reference = isCanvasImport
      ? attributes.name || component
      : globalComponent || (attributes.from != null ? component : "");
    if (
      ((attributes.from || "") + " " + globalComponent + " " + component)
        .toLowerCase()
        .includes("deck-stage") ||
      reference.toLowerCase() === "image-slot"
    )
      return null;
    const scopeEndIndex = reference.lastIndexOf(isCanvasImport ? "/" : ".");
    const componentName = reference.slice(scopeEndIndex + 1);
    if (componentName === "" || reference.includes("{{")) return null;
    const descriptor: ComponentImportDescriptor = {
      kind: isCanvasImport
        ? "canvas"
        : attributes.from == null && globalComponent.includes(".")
          ? "system"
          : "module",
      ref: reference,
      name: componentName,
    };
    const rawScope = reference.slice(0, Math.max(scopeEndIndex, 0));
    const importScope = isCanvasImport
      ? rawScope
          .split("/")
          .filter(function (
            this: void,
            segment: string,
            ..._unusedFilterArgs: unknown[]
          ) {
            return segment !== "" && segment !== "." && segment !== "..";
          })
          .join("/")
      : rawScope;
    if (importScope !== "") {
      descriptor.scope = importScope;
    }
    return descriptor;
  };
  var collectImportedTemplateIds = function (
    this: void,
    html: string,
    describeImport: (tagName: string, attributes: Record<string, string>) => unknown,
    ..._unusedArgs: unknown[]
  ): Record<string, number> {
    const importedTemplateIds: Record<string, number> = {};
    const importTagPattern = /<x-import\b((?:[^>"']|"[^"]*"|'[^']*')*)>/gi;
    const attributePattern = /\s([^\s=>"']+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'))?/g;
    let importMatch: RegExpExecArray | null;
    for (; (importMatch = importTagPattern.exec(html)) !== null; ) {
      const attributes: Record<string, string> = {};
      let attributeMatch: RegExpExecArray | null;
      for (attributePattern.lastIndex = 0; (attributeMatch = attributePattern.exec(importMatch[1])) !== null; )
        attributes[attributeMatch[1].toLowerCase()] =
          attributeMatch[2] !== undefined
            ? attributeMatch[2]
            : attributeMatch[3] !== undefined
              ? attributeMatch[3]
              : "";
      const importedTemplateId = attributes["data-dc-tpl"];
      if (
        importedTemplateId !== undefined &&
        /^\d+$/.test(importedTemplateId) &&
        describeImport("x-import", attributes)
      ) {
        importedTemplateIds[importedTemplateId] = 1;
      }
    }
    return importedTemplateIds;
  };
  const elementQuery = createElementQuery({
    document,
    readAnnotatedTemplate: (name) => window.__dcAnnotatedTemplate?.(name),
    describeImport: describeComponentImport,
    collectImportedIds: (template) => collectImportedTemplateIds(template, describeComponentImport),
    isUneditable: isUneditableElement,
    isDeckManaged: isDeckManagedElement,
    hasCustomElementDescendant,
    isTextTag: (tag) => textTagPattern.test(tag),
    isSelectableContainer,
  });
  const {
    editorRootName,
    findOuterComponentHost,
    findTemplateInstances,
    isEmptyArtboard,
    isNestedComponentImport,
    isUnselectedEmptyArtboard,
    normalizeComponentHit,
    singleRootStampedElement,
    stampedAncestorChain,
  } = elementQuery;
  const commentAnchors = createCommentAnchors(elementQuery);
  var CHROME_STROKE = "#2a78d6";
  let waitingAfterTextDetach = false;
  const textSession = createTextEditSession({
    readOnly: () => readOnly,
    canEditText: (id, name) => !!textEditableTemplates[templateKey(id, name)],
    textSeed: (id, name) => textSeedByTemplate[templateKey(id, name)],
    scriptTargets: (id, name) => textTargetsByTemplate[templateKey(id, name)],
    scriptValues: () => scriptTextValues,
    tokenValues: () => tokenValueByName,
    findTemplateInstances,
    elementViewportScale: (element) => elementViewportScale(element),
    overlayRoot: ensureOverlayRoot,
    chromePixels,
    chromeStroke: CHROME_STROKE,
    emit: emitEditorEvent,
    updateTouchPolicy: () => viewportGestures.updateTouchPolicy(),
    clearHover,
    resetLinkEdit: () => textFormatting.reset(),
    onDetachedImportedEdit: () => {
      waitingAfterTextDetach = document.hasFocus();
      if (!waitingAfterTextDetach) return;
      selectedTemplateIds = [];
      selectedComponentName = null;
      selectedPart = null;
      clearForeignSelection();
      repaintSelection();
      emitSelection();
    },
  });
  const svgTextEditor = textSession.svg;
  var hostScale = 1;
  function chromePixels(
    this: void,
    pixels: number,
    ..._unusedArgs: unknown[]
  ): number {
    return pixels / hostScale;
  }
  var measurementEnabled = false;
  function setMeasurementEnabled(
    this: void,
    nextEnabled?: boolean,
    ..._unusedArgs: unknown[]
  ): void {
    if (measurementEnabled !== !!nextEnabled) {
      measurementEnabled = !!nextEnabled;
      onContentMutation();
    }
  }
  var deepPickingEnabled = false;
  var lastPointer: { x: number; y: number } | null = null;
  var artboardHovered = false;
  function setDeepPickingEnabled(
    this: void,
    nextEnabled?: boolean,
    ..._unusedArgs: unknown[]
  ): void {
    if (deepPickingEnabled !== !!nextEnabled) {
      deepPickingEnabled = !!nextEnabled;
      refreshPointerHover();
    }
  }
  function refreshPointerHover(
    this: void,
    ..._unusedArgs: unknown[]
  ) {
    if (
      !(
        !lifecycle.enabled ||
        textSession.current ||
        activeTool !== "select" ||
        !pointerPresence.inside ||
        !lastPointer ||
        pendingDrag ||
        drawing.shapePending ||
        marquee.pending ||
        marquee.active ||
        drawing.penActive ||
        elementTransform.active ||
        strokeEndpoint.active ||
        drawing.shapeActive ||
        dragGesture
      )
    ) {
      hoverHitElement(
        document.elementFromPoint(lastPointer.x, lastPointer.y),
      );
    }
  }
  function hoverHitElement(
    this: void,
    eventOrElement?: (PickerHitInput & (Element | Event)) | null,
    ..._unusedArgs: unknown[]
  ): void {
    // 按住 Alt 移向测距标注时保持当前悬停，否则途经的元素会让测距跳走
    var point: { x: number; y: number } | null = eventOrElement && typeof eventOrElement.clientX === "number"
      // clientX 判断通过说明输入是指针事件，clientY 与它成对存在。
      ? { x: eventOrElement.clientX, y: eventOrElement.clientY! }
      : lastPointer;
    if (measurementEnabled && point && selectionChrome.isOverMeasureLabel(point.x, point.y)) return;
    var hit = resolveHitTarget(
      eventOrElement,
      deepPickingEnabled ? "deep" : "click",
      selectedTemplateIds,
      selectedComponentName,
    );
    // 命中结果是元素对象或 "empty"/"unstamped" 字符串，读取属性对字符串得到 undefined。
    if (hit && (hit as { el?: Element }).el && !(hit as { page?: boolean }).page) {
      setHoveredTemplate(
        (hit as { el: Element }).el.getAttribute("data-dc-tpl"),
        componentScopeName((hit as { el: Element }).el),
      );
      return;
    }
    var targetElement: Element | null =
      eventOrElement && eventOrElement.nodeType === 1
        // 事件输入来自 DOM，nodeType === 1 时就是 Element。
        ? eventOrElement as Element
        : eventOrElement
          // 事件目标来自 DOM，运行时只用作元素判断或传给分类函数。
          ? eventOrElement.target as Element | null
          : null;
    hoverArtboard(
      hit === "empty" ||
        !!(hit && (hit as { page?: boolean }).page) ||
        (deepPickingEnabled &&
          hit === "unstamped" &&
          classifyForeignHit(targetElement) === "artboard"),
    );
  }
  function hoverArtboard(
    this: void,
    isHovered: boolean,
    ..._unusedArgs: unknown[]
  ): void {
    artboardHovered = !!isHovered;
    clearHoverAttributes();
    selectionChrome.paint();
  }
  var pendingDrag: PickerPendingDrag | null = null;
  var dragGesture: SourceDragGesture | null = null;
  const placementOverlay = createPlacementOverlay({
    overlayRoot: ensureOverlayRoot,
    strokeColor: CHROME_STROKE,
    cssPixels: chromePixels,
  });
  const {
    ensure: ensurePlacementOverlay,
    hide: hidePlacementOverlay,
    hideParent: hideParentPlacementBounds,
    showParent: showParentPlacementBounds,
  } = placementOverlay;
  const editorBackdrop = createEditorBackdrop(editorStylesheet, () => lifecycle.enabled);
  const stylePreview = createStylePreview({
    overlayRoot: ensureOverlayRoot,
    findTemplateInstances,
    isRootComponent,
    refreshChrome,
    emit: emitEditorEvent,
    reapplyActiveGestures() {
      elementTransform.reapply();
      sourceDragPreview.reapplyStyles();
    },
  });
  const {
    patch: patchElementStyles,
    clearPatches: clearStylePatches,
    queue: queueStylePreview,
  } = stylePreview;
  const sourceDragPreview = createSourceDragPreview({
    activeGesture: () => dragGesture,
    findInstances: findTemplateInstances,
    isFlowVisible: () => flowDropPreview.visible,
    paintFlow: (container, source, plan, group) => paintFlowInsertion(container, source, plan, group),
    clearPendingStyles: stylePreview.clearPending,
    patch: patchElementStyles,
    emit: emitEditorEvent,
  });
  const { dragged: currentDraggedElement, followerInstances: connectedFollowerInstances } = sourceDragPreview;
  const sourceDrag = createSourceDragRelease({
    releasePointer,
    clearSnapGuides() {
      if (absoluteDragSnapping.clear()) onContentMutation();
    },
    clearPendingStyles: stylePreview.clearPending,
    clearStylePatches,
    cancelMovePreview: sourceDragPreview.cancel,
    clearFlowOverlay: () => clearFlowOverlay(),
    hideParentPlacementBounds,
    hidePlacementBox: placementOverlay.hideBox,
    hideDragProxy,
    findTemplateInstances,
    currentDraggedElement,
    markDraggedElements,
    clearAttributeEverywhere,
    emit: emitEditorEvent,
    refreshChrome,
  });
  const hostTransfer = createHostDragSession({
    stroke: CHROME_STROKE,
    finishSource(key, commit) {
      if (!dragGesture || dragGesture.hostKey !== key) return false;
      finishDragGesture(commit);
      return true;
    },
    clearIndicators() {
      clearFlowOverlay();
      hideParentPlacementBounds();
    },
    clearPreview() {
      clearStylePatches();
      refreshChrome();
    },
    clearPress() { pendingDrag = null; },
  });
  const flowDropPreview = createFlowDropPreview({
    unwrap: unwrapDisplayContentsHost,
    templateId,
    overlayRoot: ensureOverlayRoot,
    isParked: () => Boolean(dragGesture?.parked),
    stroke: CHROME_STROKE,
  });
  const {
    children: flowChildren,
    plan: flowInsertionPlan,
    paint: paintFlowInsertion,
    clear: clearFlowOverlay,
  } = flowDropPreview;
  function hasControlModifier(
    this: void,
    keyEvent: { ctrlKey?: boolean },
    ..._unusedArgs: unknown[]
  ): boolean {
    return !!keyEvent.ctrlKey;
  }
  function restoreResizeDimensions(
    this: void,
    style: CSSStyleDeclaration & Record<string, string>,
    resizeState: PickerResizeState,
    containerDisplay: string,
    ..._unusedArgs: unknown[]
  ): CSSStyleDeclaration & Record<string, string> {
    if (resizeState.startW > 0) {
      style.width = +resizeState.startW.toFixed(2) + "px";
    }
    if (resizeState.startH > 0) {
      style.height = +resizeState.startH.toFixed(2) + "px";
    }
    var resetProperties = getDropStyleReset(resizeState.startLines, containerDisplay);
    for (var property in resetProperties) style[property] = resetProperties[property];
    return style;
  }
  const absoluteDragSnapping = createAbsoluteDragSnapping({
    // 吸附只在拖动进行中调用，此时 dragGesture 必存在。
    gesture: () => dragGesture!,
    usesNativeScroll: () => nativeScrollMode,
    chromePixels,
  });
  var mousePointerId: number | null = null;
  var isTouchPointer = false;
  const textPlacementInput = createTextPlacementInputGuard(() => lifecycle.enabled);
  function onEditorPointerDown(
    this: void,
    event: PointerEvent,
    ..._unusedArgs: unknown[]
  ): void {
    waitingAfterTextDetach = false;
    if (event.pointerType === "mouse") {
      mousePointerId = event.pointerId;
    }
    isTouchPointer = event.pointerType === "touch";
    suppressClick = false;
    if (event.button === 0) {
      pressedInsideTextEditor = eventInsideTextEditor(event);
    }
    textPlacementInput.beginFreshPress(event);
  }
  function onEditorPointerMove(
    this: void,
    event: PointerEvent,
    ..._unusedArgs: unknown[]
  ): void {
    if (event.pointerType === "mouse") {
      isTouchPointer = false;
    }
  }
  function capturePointer(
    this: void,
    ..._unusedArgs: unknown[]
  ) {
    if (mousePointerId != null)
      try {
        document.documentElement.setPointerCapture(mousePointerId);
      } catch {}
  }
  function releasePointer(
    this: void,
    ..._unusedArgs: unknown[]
  ) {
    if (mousePointerId != null)
      try {
        document.documentElement.releasePointerCapture(mousePointerId);
      } catch {}
  }
  var suppressClick = false;
  var pressedInsideTextEditor = false;
  var gestureKey: string | null = null;
  const forwardedDoubleClick = createForwardedDoubleClick();
  var foreignSelection: Element | null = null;
  var activeTool = "select";
  var chromeRefreshPending = false;
  var layoutGeneration = 0;
  const { inferredElementScale, parentLayoutScale, elementViewportScale } =
    createViewportScaleReader(() => previewPanZoom.scale);
  const svgPreviewRollback = createSvgPreviewRollback();
  var overlayRoot: HTMLElement | null = null;
  function ensureOverlayRoot(
    this: void,
    ..._unusedArgs: unknown[]
  ) {
    if (!(overlayRoot && overlayRoot.isConnected)) {
      overlayRoot = document.createElement("div");
      overlayRoot.setAttribute("data-dc-editor-overlay-root", "");
      overlayRoot.setAttribute("data-dc-editor-overlay", "");
      document.documentElement.appendChild(overlayRoot);
    }
    return overlayRoot;
  }
  function templateKey(
    this: void,
    requestedTemplateId?: number | string | null,
    componentName?: string | null,
    ..._unusedArgs: unknown[]
  ): string {
    return String(componentName || "") + "\0" + String(requestedTemplateId);
  }
  function clearAttributeEverywhere(
    this: void,
    attribute: string,
    ..._unusedArgs: unknown[]
  ): void {
    for (
      var elements = document.querySelectorAll(
          "[" + attribute + "]",
        ),
        index = 0;
      index < elements.length;
      index++
    )
      elements[index].removeAttribute(attribute);
  }
  function selectElement(
    this: void,
    element: Element,
    additive: boolean,
    ..._unusedArgs: unknown[]
  ): void {
    clearForeignSelection();
    // 保持原实现：属性缺失时 parseInt 仍返回 NaN。
    var selectedTid = parseInt(element.getAttribute("data-dc-tpl")!, 10);
    var componentName = componentScopeName(element);
    if (
      additive &&
      selectedComponentName === componentName &&
      selectedTemplateIds.length > 0
    ) {
      if (selectedTemplateIds.indexOf(selectedTid) < 0) {
        selectedTemplateIds.push(selectedTid);
      }
    } else {
      selectedTemplateIds = [selectedTid];
      selectedComponentName = componentName;
    }
    selectedPart = null;
    repaintSelection();
    emitSelection(sourceElementTag(element), undefined, additive);
  }
  const freehand = createFreehandEditing({
    isEnabled: () => lifecycle.enabled,
    selection: () => ({ ids: selectedTemplateIds, component: selectedComponentName }),
    findTemplateInstances,
    repaint: refreshChrome,
    emit: emitEditorEvent,
  });
  const {
    classifyForeignHit,
    editableDescendantAncestor,
    invalidateSelectionCache,
    lastFreehandAncestor,
    normalizePickElement,
    resolveHitTarget,
    resolvePickTarget,
    resolveSelectionAncestor,
    resolveTextPickTarget,
  } = createSelectionHit({
    document,
    elements: elementQuery,
    eventHitsOverlay: eventHitsEditorOverlay,
    isTouchPointer: () => isTouchPointer,
    isFreehandMode: () => freehand.inMode,
    isEditableFreehandPath: freehand.isEditable,
    isTextEditable,
  });
  function isTextEditable(
    this: void,
    element: Element,
    ..._unusedArgs: unknown[]
  ): boolean {
    return !!textEditableTemplates[
      templateKey(
        // 保持原实现：属性缺失时 parseInt 仍返回 NaN。
        parseInt(element.getAttribute("data-dc-tpl")!, 10),
        nearestComponentName(element),
      )
    ];
  }
  const directiveSelection = createDirectiveSelection(findTemplateInstances, emitEditorEvent, repaintSelection);
  const { instances: templateOrDirectiveInstances, isRepeated: isRepeatedDirectiveElement } = directiveSelection;
  function clearHoverAttributes(
    this: void,
    ..._unusedArgs: unknown[]
  ) {
    clearAttributeEverywhere("data-dc-editor-hover");
    clearAttributeEverywhere("data-dc-editor-hover-stroke");
  }
  function clearHover(
    this: void,
    ..._unusedArgs: unknown[]
  ) {
    artboardHovered = false;
    clearHoverAttributes();
    selectionChrome.paint();
  }
  function setHoveredTemplate(
    this: void,
    requestedTemplateId?: number | string | null,
    componentName?: string | null,
    ..._unusedArgs: unknown[]
  ): void {
    artboardHovered = false;
    clearHoverAttributes();
    if (requestedTemplateId == null) {
      selectionChrome.paint();
      return;
    }
    templateOrDirectiveInstances(
      requestedTemplateId,
      componentName || null,
    ).forEach(function (
      this: void,
      element: Element,
      ..._unusedNestedArgs: unknown[]
    ) {
      var layoutElement = unwrapDisplayContentsHost(element);
      var svgElement = outerSvgElement(layoutElement);
      var isEditableSvg = !!editableSvgGeometry(svgElement);
      if (isEditableSvg && !lifecycle.enabled) {
        if (layoutElement.hasAttribute("data-dc-editor-selected")) return;
        layoutElement = svgElement;
      }
      layoutElement.setAttribute("data-dc-editor-hover", "");
      if (isEditableSvg && lifecycle.enabled) {
        layoutElement.setAttribute("data-dc-editor-hover-stroke", "");
      }
    });
    selectionChrome.paint();
  }
  function repaintSelection(
    this: void,
    ..._unusedArgs: unknown[]
  ) {
    invalidateSelectionCache();
    clearAttributeEverywhere("data-dc-editor-selected");
    for (
      var selectionIndex = 0;
      selectionIndex < selectedTemplateIds.length;
      selectionIndex++
    )
      templateOrDirectiveInstances(
        selectedTemplateIds[selectionIndex],
        selectedComponentName,
      ).forEach(function (
        this: void,
        element: Element,
        ..._unusedNestedArgs: unknown[]
      ) {
        unwrapDisplayContentsHost(element).setAttribute(
          "data-dc-editor-selected",
          "",
        );
      });
    refreshChrome();
  }
  function selectedInstanceCount(
    this: void,
    ..._unusedArgs: unknown[]
  ): number {
    for (
      var instanceCount = 0, selectionIndex = 0;
      selectionIndex < selectedTemplateIds.length;
      selectionIndex++
    )
      instanceCount += findTemplateInstances(
        selectedTemplateIds[selectionIndex],
        selectedComponentName,
      ).length;
    return instanceCount;
  }
  function stampedEventTarget(
    this: void,
    event: Event,
    ..._unusedArgs: unknown[]
  ): Element | null {
    // 指针与鼠标事件的 target 来自 DOM 节点树。
    var target = event.target as Element | null;
    return !target || !target.closest || eventHitsEditorOverlay(event)
      ? null
      : target.closest("[data-dc-tpl]");
  }
  function emitEditorEvent(
    this: void,
    message: object,
    ..._unusedArgs: unknown[]
  ): void {
    // 发回编辑器的消息都是普通记录对象。
    if (hostTransfer.intercept(message as Record<string, unknown>)) return;
    // 预览消息都带 type；缺失时与原来一样按非 pointerAt 处理。
    if ((message as { type?: string }).type !== "pointerAt")
      try {
        var debugState = window.__dcEditorDebug =
          window.__dcEditorDebug || {};
        (debugState.lastEvents = debugState.lastEvents || []).push(message);
        if (debugState.lastEvents.length > 20) {
          debugState.lastEvents.shift();
        }
      } catch {}
    try {
      parent.postMessage(
        {
          __dcEditorEvt: message,
        },
        "*",
      );
    } catch {}
  }
  const { pickElementBounds, selectionBounds } = createSelectionBounds({
    findTemplateInstances,
    svgGeometryBounds,
  });
  function randomGestureKey(
    this: void,
    ..._unusedArgs: unknown[]
  ) {
    var randomBytes = new Uint8Array(8);
    // 保持原实现：旧环境可能没有 getRandomValues，仍保留回退分支。
    if ((window.crypto as { getRandomValues?: Crypto["getRandomValues"] } || {}).getRandomValues) {
      crypto.getRandomValues(randomBytes);
    } else {
      randomBytes.forEach(function (
        this: void,
        unusedByte: number,
        byteIndex: number,
        ..._unusedNestedArgs: unknown[]
      ): void {
        randomBytes[byteIndex] = (Math.random() * 256) | 0;
      });
    }
    for (
      var hexKey = "", index = 0;
      index < randomBytes.length;
      index++
    )
      hexKey += ("0" + randomBytes[index].toString(16)).slice(-2);
    return hexKey;
  }
  function sourceElementTag(
    this: void,
    element: Element,
    ..._unusedArgs: unknown[]
  ): string {
    return element.hasAttribute("data-sc-name")
      ? "dc-import"
      : element.tagName.toLowerCase();
  }
  function editorElementTag(
    this: void,
    element: Element,
    ..._unusedArgs: unknown[]
  ): string {
    return element.classList && element.classList.contains("sc-host-x")
      ? "x-import"
      : sourceElementTag(element);
  }
  var textTagPattern =
    /^(h[1-6]|p|button|label|li|blockquote|td|th|dt|dd|caption|figcaption|pre|time|a|abbr|b|bdi|bdo|br|cite|code|del|dfn|em|i|ins|kbd|mark|q|s|samp|small|span|strike|strong|sub|sup|u|var|wbr)$/i;
  function isTextElement(
    this: void,
    element: Element,
    textTemplateId: number,
    ..._unusedArgs: unknown[]
  ): boolean {
    return (
      textTagPattern.test(element.tagName) ||
      !!textEditableTemplates[
        templateKey(textTemplateId, nearestComponentName(element))
      ]
    );
  }
  var selectionSequence = 0;
  function emitSelection(
    this: void,
    selectionTag?: string,
    reason?: string,
    additive?: boolean,
    preserveSequence?: boolean,
    ..._unusedArgs: unknown[]
  ): void {
    var tag =
      selectedComponentName + "|" + selectedTemplateIds.join(",");
    if (tag !== text) {
      elementTransform.resetSelectionRotation();
      text = tag;
    }
    if (reason == null && !preserveSequence) {
      selectionSequence++;
    }
    if (selectedTemplateIds.length === 0) {
      emitEditorEvent({
        type: "select",
        tids: null,
        re: reason,
        additive: !!additive,
        s: selectionSequence,
      });
      return;
    }
    emitEditorEvent({
      type: "select",
      tids: selectedTemplateIds.slice(),
      name: selectedComponentName,
      tag: selectionTag,
      instances: selectedInstanceCount(),
      rect: selectionBounds(selectedTemplateIds, selectedComponentName, selectedPart),
      part: selectedPart,
      embed: selectedEmbeddedTemplate(),
      re: reason,
      additive: !!additive,
      s: selectionSequence,
    });
  }
  function emitArtboardSelection(
    this: void,
    fillStyle?: boolean,
    ..._unusedArgs: unknown[]
  ): void {
    selectionSequence++;
    emitEditorEvent({
      type: "select",
      tids: null,
      artboard: true,
      additive: !!fillStyle,
      s: selectionSequence,
    });
  }
  function selectedEmbeddedTemplate(
    this: void,
    ..._unusedArgs: unknown[]
  ): number | null {
    if (!selectedScopeElement || !selectedScopeElement.isConnected || !selectedTemplateIds.length)
      return null;
    for (
      var fillStyle = findTemplateInstances(
          selectedTemplateIds[0],
          selectedComponentName,
        ),
        innerHTML = 0;
      innerHTML < fillStyle.length;
      innerHTML++
    )
      if (selectedScopeElement.contains(fillStyle[innerHTML]))
        // 保持原实现：属性缺失时 parseInt 仍返回 NaN。
        return parseInt(selectedScopeElement.getAttribute("data-dc-tpl")!, 10);
    return null;
  }
  var inlineBoxTags: Record<string, number> = {
    img: 1,
    svg: 1,
    video: 1,
    canvas: 1,
    iframe: 1,
    embed: 1,
    object: 1,
    input: 1,
    textarea: 1,
    select: 1,
    button: 1,
  };
  const { resolve: resolveDropContainer, ancestors: dropContainerAncestors } = createDropContainerFinder({
    findOuterComponentHost,
    findTemplateInstances,
  });
  function templateId(
    this: void,
    fillStyle: Element,
    ..._unusedArgs: unknown[]
  ): number {
    // 保持原实现：属性缺失时 parseInt 仍返回 NaN。
    return parseInt(fillStyle.getAttribute("data-dc-tpl")!, 10);
  }
  const captureDragProxy = createDragProxyCapture({
    overlayRoot: ensureOverlayRoot,
    parentScale: parentLayoutScale,
    strokeColor: CHROME_STROKE,
  });
  function isRootComponent(
    this: void,
    fillStyle: string | null,
    ..._unusedArgs: unknown[]
  ): boolean {
    var innerHTML = window.__dcRootName && window.__dcRootName();
    return !!innerHTML && fillStyle === innerHTML;
  }
  function afterPush() {
    svgPreviewRollback.clear();
    textSession.afterPush();
    invalidateSelectionCache();
    stylePreview.afterPush();
  }
  function exitDragGesture(copy: boolean) {
    if (dragGesture) sourceDrag.exit(dragGesture, copy);
  }
  function finishDragGesture(commit: boolean) {
    if (!dragGesture) return;
    const ended = dragGesture;
    dragGesture = null;
    sourceDrag.finish(ended, commit);
  }
  const marquee = createMarqueeSelection({
    rootName: () => findOuterComponentHost()?.getAttribute("data-sc-name") ?? null,
    selection: () => ({ tids: selectedTemplateIds, name: selectedComponentName }),
    foreignSelection: () => foreignSelection,
    takeGestureKey() {
      const key = gestureKey || randomGestureKey();
      gestureKey = null;
      return key;
    },
    overlayRoot: ensureOverlayRoot,
    chromePixels,
    stroke: CHROME_STROKE,
    candidates: selectableDescendants,
    findInstances: findTemplateInstances,
    unwrap: unwrapDisplayContentsHost,
    isRendered: isRenderedElement,
    removeAncestors: removeAncestorSelections,
    clearHover,
    clearForeignSelection,
    restoreForeignSelection: (element) => { foreignSelection = element; },
    replaceSelection({ tids, name }) {
      selectedTemplateIds = tids;
      selectedPart = null;
      selectedComponentName = name;
      repaintSelection();
    },
    notifySelection: (toggle, reason) => emitSelection(undefined, reason, toggle),
    emit: emitEditorEvent,
    refreshChrome,
  });
  const pendingInsertOverlays = createPendingInsertOverlays(repaintSelection);
  const drawing = createDrawingGestures({
    activeTool: () => activeTool,
    hostScale: () => hostScale,
    previewScale: () => previewPanZoom.scale,
    elementViewportScale,
    overlayRoot: ensureOverlayRoot,
    strokeColor: CHROME_STROKE,
    findContainer: createDrawingContainerFinder({
      activeTool: () => activeTool,
      canContainElements,
      forbiddenInParagraph,
      allowedChildTags: allowedTableChildren,
    }),
    hidePlacement: hidePlacementOverlay,
    watchPendingInsert: pendingInsertOverlays.watch,
    hasPendingInserts: () => pendingInsertOverlays.active,
    emit: emitEditorEvent,
  });
  function refreshChrome(
    this: void,
    ..._unusedArgs: unknown[]
  ) {
    selectionChrome.paint();
  }
  var text = "";
  const transformChrome = createSelectionTransformChrome({
    selection: () => ({ tids: selectedTemplateIds, name: selectedComponentName }),
    generation: () => layoutGeneration,
    canDrawHandles: () => lifecycle.enabled && selectedPart !== "text" && !textSession.current &&
      !dragGesture && !drawing.shapeActive && !marquee.active &&
      !document.body.hasAttribute("data-dc-editor-overlay-hidden"),
    isRootComponent,
    findTemplateInstances,
    isUneditableElement,
    isRepeatedDirectiveElement,
    authoredPositioning,
    editableLine: editableSvgGeometry,
    penInfo: freehand.penInfo,
    isInlineBox: (tag) => !!inlineBoxTags[tag],
    autoDimensions,
    viewportScale: elementViewportScale,
    parentScale: parentLayoutScale,
    readGroupPreview: () => elementTransform.groupPreview(),
    readSinglePreview: () => elementTransform.singlePreview(),
    selectionRotation: (members) => elementTransform.selectionRotation(members),
  });
  const elementTransform = createElementTransform({
    canStart: () => lifecycle.enabled && !textSession.current && !strokeEndpoint.active,
    selection: {
      read: () => ({ tids: selectedTemplateIds, name: selectedComponentName }),
      members: transformChrome.transformableMembers,
      findInstances: findTemplateInstances,
    },
    elements: {
      outerSvg: outerSvgElement,
      firstRendered: firstRenderedInstance,
      componentName: componentScopeName,
      unwrap: unwrapDisplayContentsHost,
      viewportScale: elementViewportScale,
      parentScale: parentLayoutScale,
      editableLine: editableSvgGeometry,
      isRoot: isRootComponent,
    },
    styles: {
      patch: patchElementStyles,
      queue: queueStylePreview,
      clearPending: stylePreview.clearPending,
    },
    svgRollback: svgPreviewRollback,
    activeTool: () => activeTool,
    emit: emitEditorEvent,
    refreshChrome,
  });
  const strokeEndpoint = createStrokeEndpointGesture({
    selectedLine() {
      if (!lifecycle.enabled || textSession.current || elementTransform.active || selectedTemplateIds.length !== 1) return null;
      const instances = findTemplateInstances(String(selectedTemplateIds[0]), selectedComponentName);
      const svg = instances.length ? outerSvgElement(firstRenderedInstance(instances) || instances[0]) : null;
      const geometry = svg ? editableSvgGeometry(svg) : null;
      if (!geometry) return null;
      // 运行时保证：geometry 非空说明 svg 存在且标签是 <svg>（editableSvgGeometry 的判定）。
      return {
        svg: svg as SVGSVGElement,
        geometry,
        componentName: componentScopeName(svg!),
        viewportScale: elementViewportScale(svg!.parentElement) || elementViewportScale(svg!) || 1,
      };
    },
    clearPendingPreview: svgPreviewRollback.clear,
    retainPreview: (snapshot) => svgPreviewRollback.retain([snapshot]),
    activeTool: () => activeTool,
    emit: emitEditorEvent,
    refreshChrome,
  });
  const selectionChrome = createSelectionChrome({
    isVisible: () => (lifecycle.enabled || lifecycle.ringsOnly) && !document.body.hasAttribute("data-dc-editor-overlay-hidden"),
    isArtboardHovered: () => artboardHovered,
    isGroupDragging: () => !!dragGesture?.group,
    readTransform: transformChrome.selectedTransformChrome,
    transformActive: () => elementTransform.active,
    endpointActive: () => strokeEndpoint.active,
    isTextPartSelected: () => selectedPart === "text" && selectedTemplateIds.length === 1,
    canMeasure: () => measurementEnabled && pointerPresence.inside && lifecycle.enabled && activeTool === "select" &&
      !textSession.current && selectedTemplateIds.length > 0 && !dragGesture &&
      !elementTransform.active && !strokeEndpoint.active && !marquee.active &&
      !drawing.shapeActive && !drawing.penActive && !drawing.hasPenOverlay,
    cssPixels: chromePixels,
    writableTid(element: Element) {
      const tid = parseInt(element.getAttribute("data-dc-tpl") ?? "", 10);
      if (!Number.isSafeInteger(tid) || readOnly || isNestedComponentImport(element)) return null;
      const rootName = editorRootName();
      return !rootName || componentScopeName(element) === rootName ? tid : null;
    },
    busyDrops: () => activeDropTokenCount > 0 ? activeDropTokens : null,
    readGuides: () => dragGesture && absoluteDragSnapping.guides,
    findOuterComponentHost,
    isNestedComponentImport,
    editableLine: editableSvgGeometry,
    svgBounds: svgGeometryBounds,
    rotatedPose: transformChrome.rotatedElementPose,
    onResize: onContentMutation,
    emit: emitEditorEvent,
  });
  function hasContentMutations(
    this: void,
    fillStyle: ReadonlyArray<{ target?: Node; type?: string; attributeName?: string | null }>,
    ..._unusedArgs: unknown[]
  ): boolean {
    for (
      var innerHTML = 0;
      innerHTML < fillStyle.length;
      innerHTML++
    ) {
      var position = fillStyle[innerHTML];
      if (
        position.type !== "attributes" ||
        String(position.attributeName || "").indexOf("data-dc-editor") !== 0
      )
        return true;
    }
    return false;
  }
  function onContentMutation(
    this: void,
    event?: ReadonlyArray<{ target?: Node; type?: string; attributeName?: string | null }>,
    ..._unusedArgs: unknown[]
  ): void {
    stylePreview.onContentMutation(event);
    if (event && event.length && hasContentMutations(event)) {
      layoutGeneration++;
    }
    if (!chromeRefreshPending) {
      chromeRefreshPending = true;
      requestAnimationFrame(function (
        this: void,
        ..._unusedNestedArgs: unknown[]
      ) {
        chromeRefreshPending = false;
        sourceDragPreview.refreshParked();
        refreshChrome();
        directiveSelection.report();
      });
    }
  }
  function onEditorMouseUp(
    this: void,
    event: MouseEvent,
    ..._unusedArgs: unknown[]
  ): void {
    gestureKey = null;
    if (contextMenu.finishMouseUp(event, !!pendingDrag && !dragGesture, () => { suppressClick = true; })) return;
    pendingDrag = null;
    drawing.cancelPendingShape();
    marquee.cancelPending();
    svgTextEditor.releaseSelection();
    if (marquee.active) {
      suppressClick = true;
      selectionPress.clear();
      marquee.finish();
      return;
    }
    selectionPress.expire();
    if (drawing.penActive) {
      suppressClick = true;
      drawing.finishPenStroke(true);
      return;
    }
    if (strokeEndpoint.active) {
      suppressClick = true;
      strokeEndpoint.finish(true);
      return;
    }
    if (elementTransform.active) {
      suppressClick = true;
      elementTransform.finish(true);
      return;
    }
    if (drawing.shapeActive) {
      suppressClick = true;
      drawing.finishShape(true);
      return;
    }
    if (dragGesture) {
      suppressClick = true;
      if (dragGesture.exited) {
        dragGesture.droppedOut = true;
        emitEditorEvent({
          type: "dragDrop",
          gestureKey: dragGesture.gestureKey,
          x: event.clientX,
          y: event.clientY,
          alt: !!(dragGesture.alt || event.altKey),
          ctrl: !!event.ctrlKey,
        });
        finishDragGesture(false);
      } else {
        finishDragGesture(true);
      }
    }
  }
  const contextMenu = createPickerContextMenu({
    isMac: isMacPlatform,
    isEditing: () => lifecycle.enabled,
    isTextEditing: () => !!textSession.current,
    activeTool: () => activeTool,
    selection: () => ({ tids: selectedTemplateIds, name: selectedComponentName }),
    selectionBeforePress: () => selectionPress.previousSelection(),
    pendingDrag: () => pendingDrag,
    findTemplateInstances,
    eventTarget: stampedEventTarget,
    normalizeTarget: normalizePickElement,
    resolveAncestor: resolveSelectionAncestor,
    stampedAncestors: stampedAncestorChain,
    isNestedImport: isNestedComponentImport,
    suppressViewportMenu: () => viewportGestures.suppressContextMenu(),
    deferViewportMenu: (event) => viewportGestures.deferContextMenu(event),
    cancelGestures() {
      if (dragGesture) finishDragGesture(false);
      drawing.finishShape(false);
      elementTransform.finish(false);
      strokeEndpoint.finish(false);
      drawing.finishPenStroke(false);
      pendingDrag = null;
      drawing.cancelPendingShape();
      marquee.cancelPending();
      selectionPress.clear();
      marquee.finish(true);
    },
    replaceSelection(element) {
      clearForeignSelection();
      selectedTemplateIds = [templateId(element)];
      selectedPart = null;
      selectedComponentName = componentScopeName(element);
      repaintSelection();
      emitSelection(element.hasAttribute("data-sc-name") ? "dc-import" : element.tagName.toLowerCase());
    },
    emit: emitEditorEvent,
  });
  const previewPanZoom = createPreviewPanZoom({ isLocal: () => lifecycle.panZoomOnly, refreshChrome });
  const { scrollbars } = previewPanZoom;

  function onPreviewMessage(event: MessageEvent) {
    const message = event.data;
    if (message?.type === "__dc_cancel_preview_dbl") {
      previewClicks.cancel();
      mediaDrop.cancelPendingDrop();
      return;
    }
    if (!lifecycle.panZoomOnly) return;
    if (message?.type === "__dc_set_zoom") {
      if (message.fit === "width") previewPanZoom.fitWidth();
      else if (typeof message.scale === "number") previewPanZoom.zoomAt(message.scale, innerWidth / 2, innerHeight / 2);
    } else if (message?.type === "__dc_probe") {
      previewPanZoom.probe();
    }
  }
  function emitPanZoom(
    this: void,
    panZoomEnabled?: boolean,
    deltaX?: number,
    deltaY?: number,
    scaleDelta?: number,
    clientX?: number,
    clientY?: number,
    isImmediate?: boolean,
    ..._unusedArgs: unknown[]
  ): void {
    emitEditorEvent({
      type: "panZoom",
      pinch: !!panZoomEnabled,
      touch: !!isImmediate,
      dx: deltaX,
      dy: deltaY,
      dz: scaleDelta,
      x: clientX,
      y: clientY,
    });
  }
  const viewportMode = () => ({
    editing: lifecycle.enabled,
    tool: activeTool,
    local: lifecycle.panZoomOnly,
    host: hostPanZoom,
    playback: playbackPanZoom,
    nativeScroll: nativeScrollMode,
    textEditing: Boolean(textSession.current),
  });
  const onEditorWheel = createViewportWheel({
    mode: viewportMode,
    isPinching: () => viewportGestures.isPinching(),
    zoomLocally(delta, x, y) {
      previewPanZoom.zoomAt(previewPanZoom.scale * Math.exp(-delta * 0.01), x, y);
    },
    panLocally: previewPanZoom.panBy,
    clearGuides: clearFlowOverlay,
    sendPanZoom: emitPanZoom,
  });
  const viewportGestures = createViewportGestures({
    mode: viewportMode,
    scale: () => previewPanZoom.scale,
    zoomLocally(scale, x, y) {
      clearFlowOverlay();
      previewPanZoom.zoomAt(scale, x, y);
    },
    panZoom: emitPanZoom,
    holdPan: (on) => emitEditorEvent({ type: "panHold", on }),
    isOverlay: eventHitsEditorOverlay,
    pickTarget: stampedEventTarget,
    openMenu: contextMenu.openAt,
  });
  const mediaDrop = createPickerMediaDrop({
    isEditing: () => lifecycle.enabled,
    isReadOnly: () => readOnly,
    activeTool: () => activeTool,
    textMapReady: () => textMapReady,
    eventMatchesSelector,
    eventHitsEditorOverlay,
    showParentPlacementBounds,
    hideParentPlacementBounds,
    normalizeHit: normalizeComponentHit,
    canContainElements,
    elementViewportScale,
    emit: emitEditorEvent,
  });
  const {
    onEditorDragOver,
    onEditorDrop,
    onPreviewDragOver,
    onPreviewDrop,
    onPreviewDragStart,
    onPreviewDragEnter,
    onPreviewDragLeave,
    onPreviewDragEnd,
  } = mediaDrop;
  const clipboard = createPickerClipboard({
    overlayRoot: ensureOverlayRoot,
    canHandle: () =>
      lifecycle.enabled &&
      activeTool !== "interact" &&
      !textSession.current &&
      !dragGesture &&
      !drawing.shapeActive &&
      !elementTransform.active &&
      !strokeEndpoint.active &&
      !drawing.penActive &&
      !drawing.hasPenOverlay &&
      !marquee.active &&
      !marquee.pending,
    isReadOnly: () => readOnly,
    selection: () => ({ templateIds: selectedTemplateIds, componentName: selectedComponentName }),
    findInstances: findTemplateInstances,
    emit: emitEditorEvent,
  });
  const pointerPresence = createPointerPresence({
    hostIsDragging: () => hostTransfer.active,
    beforePointerLeaves() {
      contextMenu.cancelPending();
      lastPointer = null;
    },
    afterPointerLeaves() {
      clearHover();
      hidePlacementOverlay();
    },
    emit: emitEditorEvent,
  });
  const startSourceDrag = createSourceDragStart({
    createKey: randomGestureKey,
    activate(gesture) { dragGesture = gesture; },
    clearPress() { pendingDrag = null; },
    hostKey: () => hostTransfer.active ? hostTransfer.key : null,
    masksScroll: (axis) => Boolean(nativeScrollMode && canPageScrollAxis(axis)),
    elements: {
      find: findTemplateInstances,
      layoutBox: unwrapDisplayContentsHost,
      isRendered: isRenderedElement,
      isUneditable: isUneditableElement,
      isDeckManaged: isDeckManagedElement,
      isRepeated: isRepeatedDirectiveElement,
      enclosingDirective: directiveSelection.enclosingId,
      componentName: componentScopeName,
      id: templateId,
      isDrawing: hasSvgAncestor,
      outerHost: findOuterComponentHost,
      clearAttribute: clearAttributeEverywhere,
      lift: captureDragProxy,
    },
    layout: {
      parentScale: parentLayoutScale,
      elementScale: inferredElementScale,
      dropAncestors: dropContainerAncestors,
    },
    styles: {
      clearForeignSelection,
      authoredPosition: authoredPositioning,
      inheritedText: inheritedTextStyle,
    },
    selection: {
      read: () => ({ ids: selectedTemplateIds, name: selectedComponentName }),
      replace(id, name) {
        selectedTemplateIds = [id];
        selectedComponentName = name;
        selectedPart = null;
        repaintSelection();
      },
      emit(element, changed) {
        emitSelection(
          selectedTemplateIds.length === 1 ? sourceElementTag(element) : undefined,
          undefined,
          !changed,
        );
      },
    },
    emit: emitEditorEvent,
    capturePointer,
    finishPress() {
      contextMenu.cancelPending();
      selectionPress.clear();
      document.body.style.cursor = "grabbing";
      clearHover();
    },
  });
  function beginPendingDrag(pointer: PickerPointerEvent): boolean {
    // 只在 pendingDrag 存在时调用。
    return startSourceDrag(pendingDrag!, pointer);
  }
  const updateSourceDrag = createSourceDragMotion({
    exit: exitDragGesture,
    refreshChrome,
    emit: emitEditorEvent,
    isBreakoutModifier: hasControlModifier,
    preview: {
      cancel: sourceDragPreview.cancel,
      syncCopy: sourceDragPreview.syncCopy,
      // 预览只在拖动进行中调用，此时 dragGesture 必存在。
      positionProxy: (event, invalid) => positionDragProxy(dragGesture!, event, invalid),
      hideProxy: hideDragProxy,
      emitFlow: sourceDragPreview.emitFlow,
    },
    elements: {
      dragged: currentDraggedElement,
      breakoutFollowers: sourceDragPreview.breakoutFollowers,
      group: sourceDragPreview.group,
      mark: markDraggedElements,
      isRootComponent,
      find: findTemplateInstances,
      followerInstances: connectedFollowerInstances,
    },
    drop: {
      resolve: resolveDropContainer,
      clearFlow: clearFlowOverlay,
      planFlow: flowInsertionPlan,
      paintFlow: paintFlowInsertion,
    },
    guides: {
      clearSnap: absoluteDragSnapping.clear,
      hideParent: hideParentPlacementBounds,
      showParent: showParentPlacementBounds,
      snapAbsolute: absoluteDragSnapping.snap,
      hideBox: placementOverlay.hideBox,
      ensureBox: ensurePlacementOverlay,
      cssPixels: chromePixels,
    },
    styles: {
      patch: patchElementStyles,
      queue: queueStylePreview,
      clearPending: stylePreview.clearPending,
      restoreResizeDimensions,
      inheritedText: inheritedTextStyle,
    },
  });
  function onEditorMouseMove(
    this: void,
    event: PickerPointerEvent,
    ..._unusedArgs: unknown[]
  ): void {
    if (!hostTransfer.active) {
      pointerPresence.noteInside();
    }
    if (!((!lifecycle.enabled && !hostTransfer.active) || textSession.current)) {
      setMeasurementEnabled(event.altKey);
      deepPickingEnabled = isMacPlatform ? !!event.metaKey : !!event.ctrlKey;
      lastPointer = {
        x: event.clientX,
        y: event.clientY,
      };
      if (
        event.buttons === 0 &&
        (pendingDrag ||
          drawing.shapePending ||
          marquee.pending ||
          marquee.active ||
          drawing.penActive ||
          elementTransform.active ||
          strokeEndpoint.active ||
          drawing.shapeActive ||
          dragGesture)
      ) {
        // 移动事件带有鼠标事件的全部字段，鼠标处理只读取坐标与修饰键。
        onEditorMouseUp(event as MouseEvent);
      }
      // 移动事件带有鼠标事件的全部字段，这两个手势只读取指针坐标与按键。
      if (drawing.move(event as MouseEvent)) return;
      if (marquee.move(event as MouseEvent)) return;
      if (activeTool !== "select" && activeTool !== "interact" && !hostTransfer.active) {
        placementOverlay.previewShape(activeTool, event);
        return;
      }
      if (activeTool !== "interact") {
        if (dragGesture) {
          updateSourceDrag(dragGesture, event);
          return;
        }
        if (pendingDrag) {
          var draggedElement = event.clientX - pendingDrag.x;
          var dropTarget = event.clientY - pendingDrag.y;
          if (
            draggedElement * draggedElement + dropTarget * dropTarget >
            (contextMenu.pending
              ? chromePixels(8) * chromePixels(8)
              : chromePixels(4) * chromePixels(4))
          ) {
            beginPendingDrag(event);
            return;
          }
        }
        if (activeTool !== "select") {
          clearHover();
          return;
        }
        // 移动事件带有鼠标事件的全部字段，命中只读取目标与坐标。
        hoverHitElement(event as MouseEvent);
      }
    }
  }
  const textFormatting = createTextFormatting({
    current: () => textSession.current,
    templateId: () => textSession.templateId,
    emitState: () => textSession.emitState(true),
    emit: emitEditorEvent,
    finish: () => textSession.finish(),
  });
  const {
    onDoubleClick: onEditorDoubleClick,
    insideText: eventInsideTextEditor,
    insideSvg: eventInsideSvgTextEditor,
  } = createEditDoubleClick({
    isEditing: () => lifecycle.enabled,
    isReadOnly: () => readOnly,
    activeTool: () => activeTool,
    cancelForwarded: forwardedDoubleClick.cancel,
    suppressStale: textPlacementInput.suppressEditClick,
    currentText: () => textSession.current,
    pressedInsideTextEditor: () => pressedInsideTextEditor,
    isTextEditable,
    svgDoubleClick: (event) => svgTextEditor.onSvgTextDoubleClick(event),
    beginImported: textSession.beginImported,
    beginTemplate: textSession.beginTemplate,
    stampedTarget: stampedEventTarget,
    outerComponent: findOuterComponentHost,
    selection: () => ({ ids: selectedTemplateIds, component: selectedComponentName }),
    select: (element) => selectElement(element, false),
    selectScope(element, scope) {
      selectedScopeElement = scope;
      selectedTemplateIds = [templateId(element)];
      selectedPart = null;
      selectedComponentName = componentScopeName(element);
      repaintSelection();
      emitSelection(element.tagName.toLowerCase());
    },
    enterFreehand(element) {
      freehand.enter();
      if (selectedTemplateIds.length !== 1 || selectedTemplateIds[0] !== templateId(element) ||
          selectedComponentName !== componentScopeName(element)) selectElement(element, false);
    },
    normalizeComponent: normalizeComponentHit,
    normalizePick: normalizePickElement,
    resolveAncestor: resolveSelectionAncestor,
    lastFreehandAncestor,
    stampedAncestors: stampedAncestorChain,
    isRootComponent,
    emit: emitEditorEvent,
  });
  const previewClicks = createPreviewClicks({
    isEditing: () => lifecycle.enabled,
    isReadOnly: () => readOnly,
    isPlaying: () => playbackPanZoom,
    blocksDoubleClick: textPlacementInput.blocksPreviewDoubleClick,
    stampedTarget: stampedEventTarget,
    normalizeTarget: normalizeComponentHit,
    selectForEditing(element) {
      const id = templateId(element);
      const component = componentScopeName(element);
      if (selectedTemplateIds.length === 1 && selectedTemplateIds[0] === id &&
          selectedComponentName === component) return;
      clearForeignSelection();
      selectedTemplateIds = [id];
      selectedPart = null;
      selectedComponentName = component;
      repaintSelection();
      emitSelection(element.hasAttribute("data-sc-name") ? "dc-import" : element.tagName.toLowerCase());
    },
    textMapReady: () => textMapReady,
    beginTextEdit(element) {
      if (textEditableTemplates[templateKey(templateId(element), nearestComponentName(element))]) {
        textSession.beginTemplate(element);
      }
    },
    click: emitEditorEvent,
  });
  const insertedText = createInsertedTextEditor({
    enabled: () => lifecycle.enabled,
    readOnly: () => readOnly,
    editedElement: () => textSession.current?.el ?? null,
    findTemplateInstances,
    canEditText: (id, element) => !!textEditableTemplates[templateKey(id, nearestComponentName(element))],
    beginTextEdit: textSession.beginTemplate,
  });
  function onSlideChange(
    this: void,
    event: Event,
    ..._unusedArgs: unknown[]
  ): void {
    if (
      !(!lifecycle.enabled || (selectedTemplateIds.length === 0 && !foreignSelection)) &&
      !(
        textSession.current ||
        dragGesture ||
        marquee.active ||
        elementTransform.active ||
        strokeEndpoint.active ||
        drawing.penActive ||
        drawing.shapeActive ||
        drawing.hasPenOverlay
      )
    ) {
      // slidechange 是预览自定义事件，detail 由幻灯片脚本写入。
      var innerHTML: PickerSlideDetail = (event as CustomEvent<PickerSlideDetail>).detail || {};
      if (
        !(
          innerHTML.reason === "init" ||
          innerHTML.index === innerHTML.previousIndex
        ) &&
        !(!innerHTML.slide || typeof innerHTML.slide.contains != "function")
      ) {
        // 自定义事件的 target 来自 DOM 节点树。
        var position = event.target as Node | null;
        if (!(!position || !position.contains)) {
          for (
            var shaft: Element[] =
                foreignSelection && foreignSelection.isConnected
                  ? [foreignSelection]
                  : [],
              tag = 0;
            tag < selectedTemplateIds.length + (shaft.length ? 1 : 0);
            tag++
          )
            for (
              var rot: Element[] =
                  tag < selectedTemplateIds.length
                    ? templateOrDirectiveInstances(
                        selectedTemplateIds[tag],
                        selectedComponentName,
                      )
                    : shaft,
                ref = 0;
              ref < rot.length;
              ref++
            )
              if (
                rot[ref] === position ||
                !position.contains(rot[ref]) ||
                innerHTML.slide.contains(rot[ref])
              )
                return;
          selectedTemplateIds = [];
          selectedComponentName = null;
          selectedPart = null;
          clearForeignSelection();
          repaintSelection();
          emitSelection("slidechange");
        }
      }
    }
  }
  const planCrossBoardDrop = createCrossBoardDropPlanner({
    transfer: hostTransfer,
    textEditing: () => Boolean(textSession.current),
    rootName: () => window.__dcRootName && window.__dcRootName(),
    excludedElements(key, root) {
      const gesture = dragGesture;
      if (!gesture || gesture.hostKey !== key) return [];
      const excluded: Element[] = [];
      const dragged = currentDraggedElement();
      if (dragged) excluded.push(dragged);
      if (gesture.brkFollowers) {
        const followers = sourceDragPreview.breakoutFollowers(gesture);
        if (followers) {
          for (const id in followers) {
            if (followers[id]) excluded.push(followers[id]);
          }
        }
      }
      for (const follower of gesture.followers || []) {
        excluded.push(...connectedFollowerInstances(follower, gesture.name));
      }
      for (const member of gesture.group || []) {
        const instance = findTemplateInstances(String(member.tid), root)[0];
        if (instance) excluded.push(instance);
      }
      return excluded;
    },
    identify: templateId,
    resolve: (x, y, candidate, excluded) => resolveDropContainer(x, y, candidate, null, excluded),
    containerLocked: (element) =>
      isUneditableElement(element) ||
      isRepeatedDirectiveElement(element) ||
      element.namespaceURI === "http://www.w3.org/2000/svg",
    canNest: permitsElementNesting,
    insertion: (element, tid, x, y, previous, excluded) =>
      flowInsertionPlan(element, tid, null, x, y, previous, false, excluded),
    children: (element, excluded) => flowChildren(element, null, excluded),
    paintInsertion: (element, insertion, excluded, placeholderIndex) =>
      paintFlowInsertion(element, null, insertion, excluded, placeholderIndex),
    clearInsertion: clearFlowOverlay,
    showContainer: showParentPlacementBounds,
    clearContainer: hideParentPlacementBounds,
  });
  function updateDragModifiers(
    this: void,
    fillStyle?: boolean,
    innerHTML?: boolean,
    position?: boolean,
    ..._unusedArgs: unknown[]
  ): void {
    if (
      !(
        !dragGesture ||
        dragGesture.exited ||
        dragGesture.hostParked ||
        !dragGesture.lastPt
      )
    ) {
      // 上一条件已排除 lastPt 缺失。
      var shaft = dragGesture.lastPt!;
      // 宿主合成的移动事件与鼠标事件同形，只带本函数读取的字段。
      // 合成的指针事件只带移动处理读取的字段。
      onEditorMouseMove({
        clientX: shaft.x,
        clientY: shaft.y,
        buttons: 1,
        altKey: !!fillStyle,
        ctrlKey: !!innerHTML,
        metaKey: !!position,
        shiftKey: shaft.shift,
        target: null,
      } as PickerPointerEvent);
    }
  }
  function onEditorBlur(
    this: void,
    ..._unusedArgs: unknown[]
  ) {
    waitingAfterTextDetach = false;
    setMeasurementEnabled(false);
    setDeepPickingEnabled(false);
    if (lifecycle.enabled) {
      emitEditorEvent({
        type: "modifierKey",
        key: "deep",
        on: false,
        blur: true,
      });
    }
    contextMenu.cancelPending();
    if (textSession.current && contextMenu.canNotifyTextBlur()) {
      emitEditorEvent({
        type: "textEditBlur",
      });
    }
  }
  const { onKeyDown: onEditorKeyDown, onKeyUp: onEditorKeyUp } = createPickerKeyboard({
    isMacPlatform,
    commentsEnabled: supportsCommentShortcut,
    isEnabled: () => lifecycle.enabled,
    readTextEdit: () => textSession.current,
    readState: () => ({
      readOnly,
      interacting: activeTool === "interact",
      waitingAfterTextDetach,
      textEdit: textSession.current,
      textPartSelected: selectedPart === "text",
      selectionCount: selectedTemplateIds.length,
      dragging: !!dragGesture,
      marquee: marquee.active,
      marqueePending: marquee.pending,
      drawing: !!drawing.shapeActive,
      transforming: elementTransform.active,
      movingStrokeEndpoint: strokeEndpoint.active,
      drawingPen: !!drawing.penActive,
      penOverlay: !!drawing.hasPenOverlay,
      penPathPreview: freehand.previewActive,
    }),
    setMeasurementEnabled,
    setDeepPickingEnabled,
    updateDragModifiers,
    finishDetachedTextEdit: textSession.finishDetachedImportedEdit,
    finishDetachedSvgEdit: textSession.finishDetachedSvgEdit,
    finishTextEdit: textSession.finish,
    clearTextDetachWait: () => { waitingAfterTextDetach = false; },
    suppressClick: () => { suppressClick = true; },
    cancelDrag: () => finishDragGesture(false),
    cancelMarquee: () => marquee.finish(true),
    cancelDrawingAndTransforms: () => {
      drawing.finishShape(false);
      elementTransform.finish(false);
      strokeEndpoint.finish(false);
      drawing.finishPenStroke(false);
    },
    cancelPenOverlay: () => drawing.finishPenDrawing(true, true),
    clearTextPartSelection: () => {
      selectedPart = null;
      repaintSelection();
      const [element] = findTemplateInstances(selectedTemplateIds[0], selectedComponentName);
      emitSelection(element ? sourceElementTag(element) : undefined, undefined, true);
    },
    hasRenderedSelection: () => selectedTemplateIds.some((id: number) =>
      !!firstRenderedInstance(templateOrDirectiveInstances(id, selectedComponentName)),
    ),
    openSelectionMenu: contextMenu.openForSelection,
    prepareCopyOrCut: clipboard.prepareCopyOrCut,
    schedulePasteFallback() {
      pointerPresence.flush();
      emitEditorEvent({ type: "clipboardKey", key: "v", pasteStart: true });
      clipboard.schedulePasteFallback();
    },
    emit: emitEditorEvent,
  });
  const selectionPress = createSelectionPress({
    isMac: isMacPlatform,
    selection: () => ({ tids: selectedTemplateIds, name: selectedComponentName }),
    rootName: editorRootName,
    rootElement: singleRootStampedElement,
    resolveHit: resolveHitTarget,
    editableDescendant: editableDescendantAncestor,
    isTextEditable,
    isSelectableContainer,
    selectElement,
    selectArtboard: emitArtboardSelection,
    armMarquee: marquee.arm,
    armDrag(event, element, alreadySelected) {
      // 鼠标事件目标是 DOM 元素。
      let target = declaredDragParent(event.target as Element, element);
      if (!alreadySelected) target = normalizeInlineDragTarget(target);
      if (isUneditableElement(target) || isDeckManagedElement(target)) return;
      pendingDrag = {
        // 可拖元素来自预览 DOM，运行时均为 HTML 或 SVG 元素。
        el: target as HTMLElement | SVGElement,
        tid: templateId(target),
        name: componentScopeName(target),
        x: event.clientX,
        y: event.clientY,
      };
    },
  });
  textPlacementInput.install();
  function onEditorMouseDown(
    this: void,
    event: MouseEvent,
    ..._unusedArgs: unknown[]
  ): void {
    if (
      lifecycle.enabled &&
      !textPlacementInput.suppressEditClick(event) &&
      (event.type === "mousedown" &&
        ((suppressClick = false),
        (contextMenu.cancelPending()),
        event.button === 0 && (pressedInsideTextEditor = eventInsideTextEditor(event))),
      event.type === "mousedown" &&
        event.isTrusted &&
        (previewClicks.cancel(), (mediaDrop.cancelPendingDrop())),
      activeTool !== "interact")
    ) {
      if (eventInsideSvgTextEditor(event)) {
        event.preventDefault();
        event.stopPropagation();
        suppressClick = true;
        svgTextEditor.onSvgTextMouseDown(event);
        return;
      }
      if (
        !eventInsideTextEditor(event) &&
        !eventHitsEditorOverlay(event) &&
        (event.type === "mousedown" &&
          event.isTrusted &&
          ((gestureKey = event.button === 0 ? randomGestureKey() : null),
          emitEditorEvent(
            gestureKey
              ? {
                  type: "canvasPointerDown",
                  gestureKey: gestureKey,
                }
              : {
                  type: "canvasPointerDown",
                },
          )),
        event.preventDefault(),
        event.stopPropagation(),
        !readOnly)
      ) {
        if (
          event.type === "mousedown" &&
          event.button === 0 &&
          !textSession.current &&
          activeTool !== "select"
        ) {
          drawing.start(event);
          return;
        }
        if (
          event.type === "mousedown" &&
          event.button === 0 &&
          !textSession.current &&
          activeTool === "select"
        ) {
          selectionPress.start(event);
        }
      }
    }
  }
  var inlineBoxTags: Record<string, number> = {
    img: 1,
    svg: 1,
    video: 1,
    canvas: 1,
    iframe: 1,
    picture: 1,
    object: 1,
    embed: 1,
    audio: 1,
  };
  function normalizeInlineDragTarget(
    this: void,
    fillStyle: Element,
    ..._unusedArgs: unknown[]
  ): Element {
    for (
      var innerHTML = nearestComponentName(fillStyle);
      fillStyle &&
      getComputedStyle(fillStyle).display === "inline" &&
      !inlineBoxTags[(fillStyle.tagName || "").toLowerCase()];

    ) {
      var position = fillStyle.parentElement;
      if (
        !position ||
        !position.getAttribute ||
        position.getAttribute("data-dc-tpl") == null ||
        nearestComponentName(position) !== innerHTML
      )
        break;
      fillStyle = position;
    }
    return fillStyle;
  }
  function declaredDragParent(
    this: void,
    fillStyle: Element,
    innerHTML: Element,
    ..._unusedArgs: unknown[]
  ): Element {
    var position =
      fillStyle &&
      fillStyle.closest &&
      fillStyle.closest("[data-drags-parent]");
    if (!position) return innerHTML;
    // 保持原实现：属性缺失时 parseInt 仍返回 NaN。
    var shaft = parseInt(
      position.getAttribute("data-drags-parent")!,
      10,
    );
    if (!(shaft > 0)) return innerHTML;
    for (
      var tag = componentScopeName(position),
        rot = position,
        ref = 0;
      ref < shaft;
      ref++
    ) {
      var top = rot.parentElement;
      if (
        !top ||
        !top.getAttribute ||
        top.getAttribute("data-dc-tpl") == null ||
        componentScopeName(top) !== tag
      )
        break;
      rot = top;
    }
    return rot.getAttribute && rot.getAttribute("data-dc-tpl") != null
      ? rot
      : innerHTML;
  }
  function clearForeignSelection(
    this: void,
    ..._unusedArgs: unknown[]
  ) {
    if (foreignSelection) {
      try {
        foreignSelection.removeAttribute("data-dc-editor-selected");
      } catch {}
      foreignSelection = null;
    }
  }
  function onEditorAuxClick(
    this: void,
    event: MouseEvent,
    ..._unusedArgs: unknown[]
  ): void {
    if (
      !(
        !lifecycle.enabled ||
        activeTool === "interact" ||
        eventHitsEditorOverlay(event) ||
        eventInsideTextEditor(event)
      )
    ) {
      event.preventDefault();
    }
  }
  const selectOnClick = createSelectionClick({
    isMac: isMacPlatform,
    selection: () => ({ tids: selectedTemplateIds, name: selectedComponentName }),
    setSelection(tids, name, part) {
      selectedTemplateIds = tids;
      selectedComponentName = name;
      selectedPart = part;
    },
    takePress: selectionPress.take,
    resolveHit: resolveHitTarget,
    editableDescendant: editableDescendantAncestor,
    classifyForeignHit,
    isTextEditable,
    isTextElement,
    sourceElementTag,
    selectElement,
    selectArtboard: emitArtboardSelection,
    selectForeign(element, additive) {
      if (!additive) {
        selectedTemplateIds = [];
        selectedComponentName = null;
        selectedPart = null;
      }
      clearForeignSelection();
      repaintSelection();
      foreignSelection = element;
      const html = element.outerHTML;
      element.setAttribute("data-dc-editor-selected", "");
      emitEditorEvent({
        type: "select",
        tids: null,
        foreign: { tag: element.tagName.toLowerCase(), html, text: "" },
        additive,
        s: ++selectionSequence,
      });
    },
    emitSelection,
    clearForeignSelection,
    repaint: repaintSelection,
    doubleClick: onEditorDoubleClick,
  });
  function onEditorClick(
    this: void,
    event: MouseEvent,
    ..._unusedArgs: unknown[]
  ): void {
    window.__dcEditorDebug = {
      clicks: ((window.__dcEditorDebug || {}).clicks || 0) + 1,
      enabled: lifecycle.enabled,
      tool: activeTool,
      suppressClick: suppressClick,
      editing: !!textSession.current,
    };
    if (!!lifecycle.enabled && !textPlacementInput.suppressEditClick(event)) {
      if (activeTool === "interact") {
        togglePreviewVideo(event);
        return;
      }
      if (!eventHitsEditorOverlay(event)) {
        if (suppressClick) {
          suppressClick = false;
          selectionPress.clear();
          event.preventDefault();
          event.stopPropagation();
          return;
        }
        if (!textSession.current && activeTool === "select" && event.detail === 1 &&
            forwardedDoubleClick.take(event, chromePixels(5))) {
          selectionPress.clear();
          onEditorDoubleClick(event);
          return;
        }
        if (textSession.current) {
          if (eventInsideTextEditor(event)) {
            // 点击事件的 target 来自 DOM 节点树。
            if (textSession.current.el.contains(event.target as Node)) {
              event.stopPropagation();
            }
            if (textSession.current.importTarget) {
              event.preventDefault();
            }
            return;
          }
          // 点击事件的 target 来自 DOM 节点树。
          var position = !!(
            event.target &&
            (event.target as Node).contains &&
            (event.target as Node).contains(textSession.current.el)
          );
          if (pressedInsideTextEditor && event.detail > 0 && position) {
            event.preventDefault();
            event.stopPropagation();
            return;
          }
          if (event.detail === 0 && position) {
            event.preventDefault();
            event.stopPropagation();
            return;
          }
          event.preventDefault();
          event.stopPropagation();
          textSession.finish();
          return;
        }
        if (activeTool === "draw") {
          event.preventDefault();
          event.stopPropagation();
          return;
        }
        if (activeTool !== "select") {
          event.preventDefault();
          event.stopPropagation();
          if (activeTool === "text") {
            textPlacementInput.holdFrom(event.timeStamp);
          }
          drawing.insertAt(event);
          return;
        }
        event.preventDefault();
        event.stopPropagation();
        selectOnClick(event);
      }
    }
  }
  function clearPendingSelection() {
    selectedTemplateIds = [];
    selectedComponentName = null;
    selectedPart = null;
    previewClicks.cancel();
    mediaDrop.cancelPendingDrop();
    insertedText.cancelWatch();
    mediaDrop.resetHover();
    textMapReady = false;
  }

  const lifecycle = createPickerLifecycle({
    stylesheet: editorStylesheet,
    editorInput: [
      [document, "mousemove", onEditorMouseMove, true],
      [document, "mouseover", pointerPresence.onMouseOver, true],
      [document, "mouseout", pointerPresence.onMouseOut, true],
      [document, "pointerdown", onEditorPointerDown, true],
      [document, "pointermove", onEditorPointerMove, { capture: true, passive: true }],
      [document, "mousedown", onEditorMouseDown, true],
      [document, "mouseup", onEditorMouseUp, true],
      [document, "click", onEditorClick, true],
      [document, "auxclick", onEditorAuxClick, true],
      [document, "contextmenu", contextMenu.onContextMenu, true],
      [document, "dblclick", onEditorDoubleClick, true],
      [document, "keydown", onEditorKeyDown, true],
      [document, "keyup", onEditorKeyUp, true],
      [window, "blur", onEditorBlur],
    ],
    editorTransfer: [
      [document, "dragover", onEditorDragOver, true],
      [document, "drop", onEditorDrop, true],
      [window, "paste", clipboard.onEditorPaste, true],
      [window, "copy", clipboard.onEditorCopyCut, true],
      [window, "cut", clipboard.onEditorCopyCut, true],
    ],
    previewInput: [
      [document, "dblclick", previewClicks.onDoubleClick, true],
      [document, "click", previewClicks.onClick, true],
      [document, "dragover", onPreviewDragOver, true],
      [document, "drop", onPreviewDrop, true],
      [document, "dragstart", onPreviewDragStart, true],
      [document, "dragenter", onPreviewDragEnter, true],
      [document, "dragleave", onPreviewDragLeave, true],
      [document, "dragend", onPreviewDragEnd, true],
    ],
    observeSlides: onSlideChange,
    onWheel: onEditorWheel,
    onPreviewMessage,
    onContentMutation,
    refreshChrome,
    clearHover,
    backdrop: editorBackdrop,
    chrome: selectionChrome,
    viewportGestures,
    preview: previewPanZoom,
    scrollbars,
    replayPendingInput() {
      previewClicks.replay();
      mediaDrop.replayPendingDrop();
      mediaDrop.resetHover();
    },
    cancelHostTransfer() {
      if (hostTransfer.active) hostTransfer.finish(false);
    },
    cancelEditingGestures() {
      if (textSession.current) textSession.finish(false);
      if (dragGesture) finishDragGesture(false);
      drawing.finishShape(false);
      elementTransform.finish(false);
      strokeEndpoint.finish(false);
      drawing.finishPenStroke(false);
      drawing.finishPenDrawing(false, false);
      pendingInsertOverlays.cancel();
      drawing.cancelPendingShape();
      marquee.cancelPending();
      marquee.finish(true);
      hidePlacementOverlay();
      clearFlowOverlay();
      clearForeignSelection();
    },
    clearStylePatches,
    clearEditingState() {
      pendingDrag = null;
      contextMenu.cancelPending();
      selectionPress.clear();
      freehand.reset();
      selectionChrome.clear();
      clipboard.cancelPendingPaste();
      clearPendingSelection();
      clearHover();
      clearAttributeEverywhere("data-dc-editor-selected");
    },
    clearPendingSelection,
    clearPointerModes() {
      measurementEnabled = false;
      waitingAfterTextDetach = false;
      deepPickingEnabled = false;
      lastPointer = null;
    },
    restoreAuthoredTemplate() {
      try {
        const page = window;
        const rootName = page.__dcRootName?.();
        const template = rootName && page.__dcTemplateSource?.(rootName);
        // rootName 为真时 template 才可能非空，下方条件已保证。
        if (template != null) page.__dcUpdate!(rootName!, "html", template, false);
      } catch {}
    },
  });
  const selectionQueries = createSelectionQueries({
    isUnselectedEmptyArtboard,
    isEmptyArtboard,
    editorRootName,
    singleRootStampedElement,
    findOuterComponentHost,
    resolvePickTarget,
    resolveTextPickTarget,
    pickElementBounds,
    editorElementTag,
    findInstances: templateOrDirectiveInstances,
  });
  const hostDragCommands = createHostDragCommands({
    transfer: hostTransfer,
    activeDrag: () => dragGesture,
    canStart: () => !textSession.current && (!lifecycle.enabled || activeTool === "select"),
    rootName: () => window.__dcRootName && window.__dcRootName(),
    findInstances: findTemplateInstances,
    declaredDragParent,
    elementTag: editorElementTag,
    armSource(element, x, y) {
      // 宿主拖动来源元素来自预览 DOM，运行时均为 HTML 或 SVG 元素。
      pendingDrag = { el: element as HTMLElement | SVGElement, tid: templateId(element), name: componentScopeName(element), x, y };
      contextMenu.cancelPending();
      selectionPress.clear();
    },
    beginSource: beginPendingDrag,
    updateSource: onEditorMouseMove,
    finishSource: finishDragGesture,
    exitSource: exitDragGesture,
    parkSource: sourceDrag.park,
    unparkSource: sourceDrag.unpark,
    clearDropIndicators() {
      clearFlowOverlay();
      hideParentPlacementBounds();
    },
    settlePreview() {
      clearStylePatches();
      svgPreviewRollback.settle();
      refreshChrome();
    },
  });
  var __dcEditorPicker: EditorPickerApi = {
    setHostPanZoom: function (
      this: void,
      mode?: string | boolean,
      ..._unusedArgs: unknown[]
    ) {
      if (nativeScrollMode && mode !== "scroll" && mode !== "play") {
        window.scrollTo(0, 0);
      }
      hostPanZoom = mode === true;
      playbackPanZoom = mode === "play";
      nativeScrollMode = mode === "scroll" || playbackPanZoom;
      viewportGestures.updateTouchPolicy();
    },
    enable: lifecycle.enable,
    disable: lifecycle.disable,
    enablePanZoomOnly: lifecycle.enablePanZoomOnly,
    setPanZoomArmed: lifecycle.setPanZoomArmed,
    setAppTheme: function (
      this: void,
      theme?: string,
      ..._unusedArgs: unknown[]
    ): void {
      var innerHTML = document.documentElement;
      if (theme === "dark") {
        innerHTML.style.setProperty("--dc-editor-backdrop", "#171717");
        innerHTML.style.setProperty(
          "--dc-editor-hatch-ink",
          "rgba(250,249,245,.07)",
        );
      } else {
        innerHTML.style.removeProperty("--dc-editor-backdrop");
        innerHTML.style.removeProperty("--dc-editor-hatch-ink");
      }
    },
    setBusyDrops: function (
      this: void,
      busy?: string[],
      ..._unusedArgs: unknown[]
    ): void {
      activeDropTokens = {};
      activeDropTokenCount = 0;
      for (
        var innerHTML = 0;
        busy && innerHTML < busy.length && innerHTML < 32;
        innerHTML++
      )
        if (
          typeof busy[innerHTML] == "string" &&
          /^[a-z0-9-]{1,48}$/.test(busy[innerHTML]) &&
          activeDropTokens[busy[innerHTML]] !== 1
        ) {
          activeDropTokens[busy[innerHTML]] = 1;
          activeDropTokenCount++;
        }
      refreshChrome();
    },
    enableRingsOnly: lifecycle.enableRingsOnly,
    disableRingsOnly: lifecycle.disableRingsOnly,
    ...selectionQueries,
    ...commentAnchors,
    getPanZoom: previewPanZoom.get,
    setPanZoom: previewPanZoom.set,
    repostChrome: function (
      this: void,
      ..._unusedArgs: unknown[]
    ) {
      selectionChrome.forgetPayload();
      refreshChrome();
    },
    cancelDrag: function (
      this: void,
      ..._unusedArgs: unknown[]
    ) {
      if (dragGesture) {
        suppressClick = true;
        finishDragGesture(false);
      }
    },
    cancelBox: function (
      this: void,
      restore?: number,
      ..._unusedArgs: unknown[]
    ) {
      if (marquee.matchesGesture(restore)) {
        suppressClick = true;
        selectionPress.clear();
        pendingDrag = null;
        marquee.finish(true);
      }
    },
    armedByClick: forwardedDoubleClick.arm,
    dragModifiers: function (
      this: void,
      alt?: boolean,
      ctrl?: boolean,
      meta?: boolean,
      ..._unusedArgs: unknown[]
    ): void {
      updateDragModifiers(alt, ctrl, meta);
    },
    ...hostDragCommands,
    dropPlanAt: planCrossBoardDrop,
    contextMenuAt: function (
      this: void,
      x?: number | string,
      y?: number | string,
      ..._unusedArgs: unknown[]
    ): void {
      if (!(!lifecycle.enabled || activeTool === "interact" || textSession.current)) {
        elementTransform.finish(false);
        strokeEndpoint.finish(false);
        emitEditorEvent({
          type: "contextMenu",
          // 缺省时与原来一样转换为 NaN，再被 || 归零。
          x: +x! || 0,
          y: +y! || 0,
        });
      }
    },
    contextMenuBySelection: function (
      this: void,
      ..._unusedArgs: unknown[]
    ) {
      if (
        !(
          !lifecycle.enabled ||
          activeTool === "interact" ||
          textSession.current ||
          dragGesture ||
          marquee.active ||
          marquee.pending ||
          drawing.shapeActive ||
          elementTransform.active ||
          strokeEndpoint.active ||
          drawing.penActive ||
          drawing.hasPenOverlay ||
          freehand.previewActive
        )
      ) {
        contextMenu.openForSelection();
      }
    },
    resizeStart: function (
      this: void,
      direction?: number | string,
      x?: number | string,
      y?: number | string,
      ..._unusedArgs: unknown[]
    ): void {
      // 缺省时与原来一样转换为 NaN。
      elementTransform.startResize(String(direction), +x!, +y!);
    },
    resizeMove: function (
      this: void,
      x?: number | string,
      y?: number | string,
      preserveRatio?: boolean,
      ..._unusedArgs: unknown[]
    ): void {
      // 缺省时与原来一样转换为 NaN。
      elementTransform.moveResize(+x!, +y!, !!preserveRatio);
    },
    resizeWith: function (
      this: void,
      options?: Record<string, unknown>,
      ..._unusedArgs: unknown[]
    ): void {
      elementTransform.setCropStyles(options);
    },
    resizeEnd: function (
      this: void,
      commit?: boolean,
      ..._unusedArgs: unknown[]
    ): void {
      elementTransform.finish(!!commit);
    },
    rotateStart: function (
      this: void,
      x?: number | string,
      y?: number | string,
      options?: number | string,
      ..._unusedArgs: unknown[]
    ): void {
      // 缺省时与原来一样转换为 NaN。
      elementTransform.startRotation(+y!, +options!);
    },
    rotateMove: function (
      this: void,
      x?: number | string,
      y?: number | string,
      snap?: boolean,
      ..._unusedArgs: unknown[]
    ): void {
      // 缺省时与原来一样转换为 NaN。
      elementTransform.moveRotation(+x!, +y!, !!snap);
    },
    rotateEnd: function (
      this: void,
      commit?: boolean,
      ..._unusedArgs: unknown[]
    ): void {
      elementTransform.finish(!!commit);
    },
    endpointStart: function (
      this: void,
      which?: number | string,
      x?: number | string,
      y?: number | string,
      ..._unusedArgs: unknown[]
    ): void {
      // 缺省时与原来一样转换为 NaN。
      strokeEndpoint.start(+which! == 1 ? 1 : 0, +x!, +y!);
    },
    endpointMove: function (
      this: void,
      x?: number | string,
      y?: number | string,
      snap?: boolean,
      ..._unusedArgs: unknown[]
    ): void {
      // 缺省时与原来一样转换为 NaN。
      strokeEndpoint.move(+x!, +y!, !!snap);
    },
    endpointEnd: function (
      this: void,
      commit?: boolean,
      ..._unusedArgs: unknown[]
    ): void {
      strokeEndpoint.finish(!!commit);
    },
    penPreview: freehand.preview,
    penCommit: freehand.commit,
    setHostScale: function (
      this: void,
      scale?: number | string,
      ..._unusedArgs: unknown[]
    ): void {
      var innerHTML = Number(scale);
      var position =
        isFinite(innerHTML) && innerHTML > 0 ? innerHTML : 1;
      if (position !== hostScale) {
        hostScale = position;
        document.documentElement.style.setProperty(
          "--dc-chrome-unit",
          1 / hostScale + "px",
        );
      }
    },
    setTextEditable: function (
      this: void,
      templates?: Array<number | PickerTextTemplate>,
      componentName?: string | null,
      imports?: ScriptTextTarget[],
      metadata?: Record<string, unknown>,
      scriptTargets?: PickerScriptTarget[],
      ..._unusedArgs: unknown[]
    ): void {
      textEditableTemplates = {};
      textSeedByTemplate = {};
      scriptTextValues = imports || [];
      tokenValueByName = metadata || {};
      textTargetsByTemplate = {};
      (scriptTargets || []).forEach(function (
        this: void,
        rot: PickerScriptTarget,
        ..._unusedNestedArgs: unknown[]
      ): void {
        textTargetsByTemplate[templateKey(rot.tid, componentName)] = rot.targets;
      });
      textMapReady = true;
      (templates || []).forEach(function (
        this: void,
        rot: number | PickerTextTemplate,
        ..._unusedNestedArgs: unknown[]
      ): void {
        var ref = typeof rot == "number" ? rot : rot.tid;
        textEditableTemplates[templateKey(ref, componentName)] = true;
        // 数字模板没有 seed，运行时读取为 undefined。
        if (rot && (rot as PickerTextTemplate).seed != null) {
          textSeedByTemplate[templateKey(ref, componentName)] = (rot as PickerTextTemplate).seed;
        }
      });
      previewClicks.replay();
      mediaDrop.replayPendingDrop();
      insertedText.markMapped();
    },
    setDirectiveMap: directiveSelection.setMap,
    setMeasure: function (
      this: void,
      requestedEnabled?: boolean,
      ..._unusedArgs: unknown[]
    ): void {
      if (lifecycle.enabled) {
        setMeasurementEnabled(requestedEnabled);
      }
    },
    remeasure: function (
      this: void,
      pair?: [number, number | null],
    ) {
      return lifecycle.enabled && pair ? selectionChrome.remeasure(pair) : null;
    },
    setDeep: function (
      this: void,
      requestedEnabled?: boolean,
      ..._unusedArgs: unknown[]
    ): void {
      if (lifecycle.enabled) {
        setDeepPickingEnabled(requestedEnabled);
      }
    },
    setReadOnly: function (
      this: void,
      requestedReadOnly?: boolean,
      ..._unusedArgs: unknown[]
    ): void {
      readOnly = !!requestedReadOnly;
      if (readOnly) {
        if (activeTool !== "select") {
          __dcEditorPicker.setTool("select");
        }
        previewClicks.cancel();
        mediaDrop.cancelPendingDrop();
        insertedText.cancelWatch();
        if (textSession.current) {
          textSession.finish(false);
        }
        if (hostTransfer.active) {
          hostTransfer.finish(false);
        }
        if (dragGesture) {
          finishDragGesture(false);
        }
        drawing.finishShape(false);
        elementTransform.finish(false);
        strokeEndpoint.finish(false);
        drawing.finishPenStroke(false);
        drawing.finishPenDrawing(false, false);
        pendingInsertOverlays.cancel();
        drawing.cancelPendingShape();
        marquee.cancelPending();
        marquee.finish(true);
        hidePlacementOverlay();
      }
    },
    setTool: function (
      this: void,
      tool?: string,
      freehandMode?: boolean,
      ..._unusedArgs: unknown[]
    ): void {
      var position = readOnly ? "select" : tool || "select";
      if (activeTool === "draw" && position !== "draw") {
        drawing.finishPenDrawing(true, false);
      }
      freehand.setMode(freehandMode);
      activeTool = position;
      if (activeTool === "select") {
        document.body.removeAttribute("data-dc-editor-tool");
      } else {
        document.body.setAttribute(
          "data-dc-editor-tool",
          activeTool,
        );
      }
      document.body.style.cursor = TOOL_CURSORS[activeTool] || "";
      if (
        activeTool !== "rect" &&
        activeTool !== "oval" &&
        activeTool !== "frame" &&
        activeTool !== "grid" &&
        activeTool !== "text"
      ) {
        hidePlacementOverlay();
      }
      if (activeTool !== "select") {
        clearHover();
      }
      viewportGestures.updateTouchPolicy();
    },
    patchStyle: stylePreview.patchStyle,
    holdStyle: stylePreview.holdStyle,
    unpatchStyle: stylePreview.unpatchStyle,
    setScrubbing: stylePreview.setScrubbing,
    afterPush: afterPush,
    dropLeftCopy: textSession.dropLeftCopy,
    setOverlayHidden: function (
      this: void,
      hidden?: boolean,
      ..._unusedArgs: unknown[]
    ): void {
      if (hidden) {
        document.body.setAttribute(
          "data-dc-editor-overlay-hidden",
          "",
        );
      } else {
        document.body.removeAttribute(
          "data-dc-editor-overlay-hidden",
        );
      }
      // 缺省时与原来一样按假值处理。
      scrollbars.setHidden(hidden!);
      refreshChrome();
    },
    startTextEdit: function (
      this: void,
      requestedTemplateId?: number | string,
      componentName?: string | null,
      caret?: "end" | "all",
      ..._unusedArgs: unknown[]
    ): void {
      var shaft = findTemplateInstances(
        String(requestedTemplateId),
        componentName || null,
      );
      if (textSession.current && shaft.indexOf(textSession.current.svg || textSession.current.el) >= 0) {
        textSession.focus(caret);
        return;
      }
      if (shaft.length > 0) {
        textSession.beginTemplate(shaft[0], caret);
      }
    },
    textPlacing: function (
      this: void,
      ..._unusedArgs: unknown[]
    ) {
      textPlacementInput.holdFrom(performance.now());
    },
    noteTextInsert: insertedText.noteInsert,
    startInsertedTextEdit: insertedText.start,
    heldTextKey: insertedText.heldTextKey,
    dropInsertedTextEdit: insertedText.drop,
    startTextEditAt: function (
      this: void,
      x: number,
      y: number,
      mode?: string | boolean,
      selectedIds?: string | null,
      ..._unusedArgs: unknown[]
    ): void {
      var tag = document.elementFromPoint(x, y);
      var rot =
        tag && tag.closest ? tag.closest("[data-dc-tpl]") : null;
      var ref: boolean | null =
        rot &&
        normalizeComponentHit(rot) === rot &&
        textEditableTemplates[
          templateKey(
            // 保持原实现：属性缺失时 parseInt 仍返回 NaN。
            parseInt(rot.getAttribute("data-dc-tpl")!, 10),
            nearestComponentName(rot),
          )
        ];
      if (!ref && mode != null) {
        rot =
          findTemplateInstances(String(mode), selectedIds || null)[0] || null;
      }
      if (!(!rot || normalizeComponentHit(rot) !== rot)) {
        // 保持原实现：属性缺失时 parseInt 仍返回 NaN。
        var top = parseInt(rot.getAttribute("data-dc-tpl")!, 10);
        if (
          textEditableTemplates[templateKey(top, nearestComponentName(rot))]
        ) {
          clearForeignSelection();
          selectedTemplateIds = [top];
          selectedPart = null;
          selectedComponentName = componentScopeName(rot);
          repaintSelection();
          emitSelection(rot.tagName.toLowerCase());
          textSession.beginTemplate(rot);
        }
      }
    },
    clearPart: function (
      this: void,
      ..._unusedArgs: unknown[]
    ) {
      selectedPart = null;
      repaintSelection();
      var fillStyle: Element[] =
        selectedTemplateIds.length === 1
          ? findTemplateInstances(selectedTemplateIds[0], selectedComponentName)
          : [];
      emitSelection(
        fillStyle.length ? sourceElementTag(fillStyle[0]) : undefined,
      );
    },
    repaintSelected: function (
      this: void,
      ..._unusedArgs: unknown[]
    ) {
      repaintSelection();
      if (foreignSelection && foreignSelection.isConnected) {
        foreignSelection.setAttribute("data-dc-editor-selected", "");
        refreshChrome();
      }
    },
    select: function (
      this: void,
      templateIds?: number | number[] | null,
      componentName?: string | null,
      reason?: string,
      sequence?: number,
      ..._unusedArgs: unknown[]
    ): void {
      if (
        !marquee.active &&
        !(typeof sequence == "number" && sequence < selectionSequence)
      ) {
        if (
          (templateIds == null ||
            (Array.isArray(templateIds) &&
              templateIds.length === 0)) &&
          pendingDrag &&
          !dragGesture
        ) {
          pendingDrag = null;
          selectionPress.clear();
        }
        clearForeignSelection();
        var tag: number[] = Array.isArray(templateIds)
          ? templateIds.slice()
          : templateIds == null
            ? []
            : [templateIds];
        var rot = (tag.length && componentName) || null;
        var ref =
          tag.length === selectedTemplateIds.length &&
          rot === selectedComponentName &&
          tag.every(function (
            this: void,
            bottom: number,
            left: number,
            ..._unusedNestedArgs: unknown[]
          ): boolean {
            return bottom === selectedTemplateIds[left];
          });
        if (!ref) {
          waitingAfterTextDetach = false;
        }
        selectedTemplateIds = tag;
        if (!ref) {
          selectedPart = null;
        }
        selectedComponentName = rot;
        repaintSelection();
        if (!ref) {
          emitSelection(
            undefined,
            typeof reason == "string" ? reason : undefined,
            false,
            true,
          );
        }
        textSession.restoreScroll();
      }
    },
    hover: function (
      this: void,
      requestedTemplateId?: number | string | null,
      componentName?: string | null,
      ..._unusedArgs: unknown[]
    ): void {
      setHoveredTemplate(requestedTemplateId, componentName);
    },
    hoverAt: function (
      this: void,
      x?: number | string,
      y?: number | string,
      selectedIds?: number[],
      deep?: boolean,
      textIds?: number[],
      ..._unusedArgs: unknown[]
    ): void {
      if (!(!lifecycle.ringsOnly && !lifecycle.enabled)) {
        var clientX = Number(x);
        var clientY = Number(y);
        if (isFinite(clientX) && isFinite(clientY)) {
          lastPointer = {
            x: clientX,
            y: clientY,
          };
        }
        var pointElement: Element | null =
          isFinite(clientX) && isFinite(clientY)
            ? document.elementFromPoint(clientX, clientY)
            : null;
        var validSelectedIds = Array.isArray(selectedIds)
          ? selectedIds.filter(function (
              this: void,
              tid: number,
              ..._unusedNestedArgs: unknown[]
            ): boolean {
              return typeof tid == "number" && isFinite(tid);
            })
          : [];
        var target = resolvePickTarget(
          pointElement,
          deep ? "deep" : "plain",
          validSelectedIds,
        );
        if (!target) {
          hoverArtboard(!!pointElement && (!!deep || isUnselectedEmptyArtboard(validSelectedIds)));
          return;
        }
        if (target.page) {
          hoverArtboard(true);
          return;
        }
        var hoveredElement: Element =
          (!deep && resolveTextPickTarget(target.el, target.hit, textIds)) ||
          target.el;
        setHoveredTemplate(
          hoveredElement.getAttribute("data-dc-tpl"),
          componentScopeName(hoveredElement),
        );
      }
    },
    finishEdit: function (
      this: void,
      ..._unusedArgs: unknown[]
    ): unknown {
      return textSession.detach();
    },
    repostTextEditState: function (
      this: void,
      ..._unusedArgs: unknown[]
    ): void {
      textSession.emitState(true);
    },
    format: textFormatting.format,
    applyLink: textFormatting.applyLink,
    cancelLinkEdit: textFormatting.cancelLinkEdit,
    deleteForeign: function (
      this: void,
      ..._unusedArgs: unknown[]
    ) {
      if (!foreignSelection || !foreignSelection.parentElement) return null;
      textSession.discardInside(foreignSelection);
      foreignSelection.removeAttribute("data-dc-editor-selected");
      foreignSelection.removeAttribute("data-dc-editor-hover");
      foreignSelection.removeAttribute("data-dc-editor-hover-stroke");
      var fillStyle = {
        tag: foreignSelection.tagName.toLowerCase(),
        html: foreignSelection.outerHTML.slice(0, 4e3),
        // innerText 只存在于 HTML 元素；外来选区来自预览 DOM。
        text: ((foreignSelection as HTMLElement).innerText || "").slice(0, 4e3),
      };
      foreignSelection.parentElement.removeChild(foreignSelection);
      foreignSelection = null;
      return fillStyle;
    },
    stampLive,
    applyBody: function (
      this: void,
      html: string,
      keepScroll?: boolean,
      ..._unusedArgs: unknown[]
    ): void {
      var position =
        document.scrollingElement ||
        document.documentElement;
      var shaft = position ? position.scrollLeft : 0;
      var tag = position ? position.scrollTop : 0;
      if (textSession.current) {
        textSession.finish();
      }
      document.body.innerHTML = html;
      __dcEditorPicker.stampLive(keepScroll);
      repaintSelection();
      refreshChrome();
      if (position) {
        position.scrollLeft = shaft;
        position.scrollTop = tag;
      }
    },
    bodySnapshot,
    firstTextFont,
    inspect: createElementInspector(findTemplateInstances),
    verify: verifyPreviewStructure,
  };
  observeFramelessContentHull(previewPanZoom.isIdentity, emitEditorEvent);
  pointerPresence.install();
  window.__dcEditorPicker = __dcEditorPicker;
})();
