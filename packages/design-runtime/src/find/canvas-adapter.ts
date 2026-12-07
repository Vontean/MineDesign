/** Restored application module; prepare first, initialize in original order. */
import type { Rectangle } from "../contracts/geometry";
import type { CanvasView } from "../contracts/geometry";
import type {
  FindAnchor,
  FindAnnotation,
  FindCanvasAdapter,
  FindCanvasEnvironment,
  FindCameraGlide,
  FindRevealOptions,
  FindScrollEntry,
  FindSource,
  FindStatus,
  FindTextSource,
} from "../contracts/find";
import { sortArtboardsInReadingOrder } from "../canvas/navigation";
import { CanvasPanZoomRound } from "../canvas/pan-zoom";
import { parseDcHtmlDocument } from "../editor/html/dc-document";
import { DcEditorModel } from "../editor/model/dc-editor-model";
import { NotesBlocksHandler, parseNoteBlocks } from "../editor/notes/blocks";
import { unescapeNoteText } from "../editor/notes/dom";
import { applyFindHighlights, clearFindHighlights } from "./highlights";
import { classifyTextRangeVisibility, rangeCanvasRect, revealTextRange } from "./scroll-reveal";
import { collapseFindWhitespace, findRenderedTextRanges, findTextOffsets } from "./text-ranges";
import { isLoadingArtboardHtml } from "../platform/design-document-adapter";
import { annotationTextStyle, annotationVisibleBounds, designPageId, isShapeAnnotation } from "../platform/file-content";
import type { Artboard } from "../contracts/canvas";

var findExcludedEditorSelector: string;
var findFrameProbeTimeoutMs: number;
var findFrameCaptureTimeoutMs: number;
var findViewportRestoreTimeoutMs: number;
var findViewportTransformTolerance: number;
var findArtboardTitle: (artboard: Artboard) => string;
var waitForFindReveal: (milliseconds: number) => Promise<void>;
var textRunCacheLimit: number;
var cachedDesignTextRuns: Map<string, { src: string; runs: string[] }>;
function normalizedElementBox(element: HTMLElement, box: Rectangle): Rectangle {
  let value = element.clientWidth || 1,
    elementHeight = element.clientHeight || 1,
    clampedX = Math.min(Math.max(box.x, 0), value),
    clampedY = Math.min(Math.max(box.y, 0), elementHeight);
  return {
    x: clampedX / value,
    y: clampedY / elementHeight,
    w: (Math.min(Math.max(box.x + box.w, clampedX), value) - clampedX) / value,
    h: (Math.min(Math.max(box.y + box.h, clampedY), elementHeight) - clampedY) / elementHeight,
  };
}
function annotationTextLines(annotation: FindAnnotation): string[] {
  if (annotation.kind === "title1")
    return unescapeNoteText(annotation.text).split(`
`);
  let callback = (note: string): string =>
    NotesBlocksHandler(note)
      .map((noteLine): string => noteLine.text)
      .join("");
  // 普通笔记的块由 parser 产出，这里只读取文本字段。
  return parseNoteBlocks(annotation.text).flatMap(
    (source): string[] =>
      source.kind === "p"
        ? [callback(source.text)]
        : source.items.map(callback),
  );
}
function canRevealFindMatch(
  settled: boolean,
  target: unknown,
  range: unknown,
): boolean {
  return settled || !target || !range;
}
function revealFindMatchAfterTextEdit(
  event: { target?: { isContentEditable?: boolean } | null },
  textEditOpen: boolean,
  reveal: () => void,
  settle: (callback: () => void) => void,
  commit: () => void,
): void {
  if (textEditOpen || event.target?.isContentEditable !== true)
    return reveal();
  settle((): void => {
    reveal();
    commit();
  });
}
function revealFindMatchAfterSettle(
  needsSettle: boolean,
  reveal: () => void,
  settle: (callback: () => void) => void,
  commit: () => void,
): void {
  if (!needsSettle) return reveal();
  settle((): void => {
    reveal();
    commit();
  });
}
function runFindRevealAfterSettle(
  needsSettle: boolean,
  signal: AbortSignal,
  settle: (callback: () => void) => void,
  reveal: () => void,
): Promise<boolean> | undefined {
  if (!needsSettle) {
    reveal();
    return;
  }
  return new Promise(
    (notify): void =>
      settle((): void => {
        let flag = false;
        try {
          signal.aborted || (reveal(), (flag = true));
        } finally {
          notify(flag);
        }
      }),
  );
}
function createCanvasFindAdapter(
  environment: FindCanvasEnvironment,
  timeoutMs = findViewportRestoreTimeoutMs,
): FindCanvasAdapter {
  let values: Set<() => void> = new Set(),
    entries: Map<string, Set<() => void>> = new Map(),
    activeSubscriptions: Set<Document> = new Set(),
    value: string | null = null,
    text = "",
    previousText = "",
    matchedIds: Set<string> = new Set(),
    scrollEntries: Map<Element | Window, FindScrollEntry> = new Map(),
    callback = (scrollTarget: Element | Window): [number, number] =>
      "scrollY" in scrollTarget
        ? [scrollTarget.scrollX, scrollTarget.scrollY]
        : [scrollTarget.scrollLeft, scrollTarget.scrollTop],
    getScrollContainer = (target: Element | Window): boolean =>
      ("scrollY" in target
        ? target.document.documentElement
        : target
      ).getClientRects().length !== 0,
    revealRange = (
      range: Range | StaticRange,
      revealOptions: FindRevealOptions,
      isReleased: () => boolean,
    ): void =>
      revealTextRange(range, {
        ...revealOptions,
        onScroll: (scrollTarget: Element | Window): void => {
          let isWindowTarget =
            "scrollY" in scrollTarget || scrollTarget === revealOptions.card;
          scrollEntries.set(scrollTarget, {
            from:
              scrollEntries.get(scrollTarget)?.from ??
              (isWindowTarget && isReleased() ? [0, 0] : callback(scrollTarget)),
            free: isReleased,
            owed: false,
          });
        },
      }),
    releaseScrollEntries = (
      range: Range | StaticRange | null = null,
      forceRelease = false,
    ): void => {
      for (let [scrollTarget, scrollState] of [...scrollEntries])
        try {
          if (
            "scrollY" in scrollTarget
              ? scrollTarget.closed || scrollTarget.frameElement?.isConnected !== true
              : !scrollTarget.isConnected ||
                scrollTarget.ownerDocument.defaultView === null
          ) {
            scrollEntries.delete(scrollTarget);
            continue;
          }
          if (
            (forceRelease && !scrollState.owed) ||
            (range !== null &&
              ("scrollY" in scrollTarget
                ? range.startContainer.ownerDocument?.defaultView === scrollTarget
                : scrollTarget.contains(range.startContainer)))
          )
            continue;
          if (!getScrollContainer(scrollTarget) || scrollState.free()) {
            scrollEntries.set(scrollTarget, {
              ...scrollState,
              owed: true,
            });
            continue;
          }
          scrollEntries.delete(scrollTarget);
          scrollTarget.scrollTo({
            left: scrollState.from[0],
            top: scrollState.from[1],
            behavior: "instant",
          });
        } catch {
          scrollEntries.delete(scrollTarget);
        }
    },
    notifySubscribers = (): void => {
      releaseScrollEntries(null, true);
      matchedIds.clear();
      for (let unsubscribe of [...values]) unsubscribe();
    },
    findInRange = (
      element: Element | null | undefined,
      limit?: number,
      query = text,
    ): Array<Range | StaticRange> | null => {
      if (!element) return null;
      try {
        return findRenderedTextRanges(element, query, {
          limit: limit,
          skip: (node: Element): boolean =>
            node.matches(findExcludedEditorSelector),
        });
      } catch {
        return null;
      }
    },
    getElementBody = (fileKey: string): HTMLElement | null => {
      try {
        return environment.frame(fileKey)?.contentDocument?.body ?? null;
      } catch {
        return null;
      }
    },
    extractText = (
      lines?: string[] | null,
      query = text,
    ): null[] =>
      (lines ?? []).flatMap(
        (line: string): null[] =>
          findTextOffsets(line, query).map(
            (): null => null,
          ),
      ),
    findTitleElement = (fileKey: string): Element | null => {
      for (let element of environment
        .canvasRoot()
        ?.querySelectorAll("[data-mega-artboard]") ?? [])
        if (element.getAttribute("data-mega-artboard") === fileKey)
          return element.querySelector("[data-mega-title-text]");
      return null;
    },
    findAnnotationElement = (annotationId: string): Element | null => {
      for (let element of environment
        .canvasRoot()
        ?.querySelectorAll("[data-mega-annotation]") ?? [])
        if (element.getAttribute("data-mega-annotation") === annotationId)
          return element;
      return null;
    },
    searchCanvas = async (
      query: string,
      searchOptions: AbortSignal,
    ): Promise<FindSource[]> => {
      let pageId = environment.pageId();
      query !== text && ((previousText = pageId), matchedIds.clear(), releaseScrollEntries());
      text = query;
      if (query === "") return [];
      let manifest = environment.manifest(),
        windowFile = environment.windowFile(),
        hasWindowFile = windowFile !== null,
        pageIds: string[] =
          manifest.pages && manifest.pages.length > 0
            ? manifest.pages.map((page): string => page.id)
            : [""],
        items: FindSource[] = [],
        remainingCapacity = (): number => 1001 - items.length,
        appendResults = (
          source:
            | { page: string; kind: "note"; id: string }
            | { page: string; kind: "name" | "text"; file: string },
          resultOptions: Array<Range | StaticRange | null>,
        ): void => {
          let resultKey =
            source.kind === "note" ? source.id : source.file;
          resultOptions
            .slice(0, remainingCapacity())
            .forEach((range, rangeIndex): void => {
              let resultId = [
                source.page,
                source.kind,
                resultKey,
                rangeIndex,
              ].join("|");
              matchedIds.has(resultId) ||
                items.push({
                  ...source,
                  query: query,
                  index: rangeIndex,
                  range: range,
                  key: resultId,
                });
            });
        },
        searchStartedAt = performance.now(),
        activePageId = pageIds.includes(previousText) ? previousText : pageId;
      for (let pageCandidate of [
        activePageId,
        ...pageIds.filter((otherPageId): boolean => otherPageId !== activePageId),
      ]) {
        let isCurrentPage = pageCandidate === pageId,
          artboards: FindAnchor[] = manifest.artboards
            .filter(
              (board: Artboard): boolean =>
                designPageId(board, manifest.pages) === pageCandidate &&
                !(hasWindowFile && board.frameless),
            )
            .map(
              (annotation: Artboard): FindAnchor => ({
                ...annotation,
                board: annotation,
                note: undefined,
              }),
            ),
          windowEntries: FindAnchor[] = hasWindowFile
            ? []
            : (manifest.annotations ?? [])
                .filter(
                  (annotation: FindAnnotation): boolean =>
                    !isShapeAnnotation(annotation) &&
                    annotation.text !== "" &&
                    designPageId(annotation, manifest.pages) ===
                      pageCandidate,
                )
                .map(
                  (annotation: FindAnnotation): FindAnchor => ({
                    ...annotationVisibleBounds(annotation),
                    note: annotation,
                    board: undefined,
                  }),
                );
        for (let { board: board, note: note } of sortArtboardsInReadingOrder([
          ...artboards,
          ...windowEntries,
          // 排序只读取矩形的 x/y/w/h，画板与窗口文本条目都按这些字段构造。
        ] as Artboard[]) as FindAnchor[]) {
          if (searchOptions.aborted || remainingCapacity() <= 0) return items;
          note &&
            appendResults(
              {
                page: pageCandidate,
                kind: "note",
                id: note.id,
              },
              (isCurrentPage
                ? findInRange(
                    findAnnotationElement(note.id)?.querySelector("[data-note-text]"),
                    remainingCapacity(),
                  )
                : null) ?? extractText(annotationTextLines(note)),
            );
          board &&
            !hasWindowFile &&
            !board.frameless &&
            appendResults(
              {
                page: pageCandidate,
                kind: "name",
                file: board.file,
              },
              (isCurrentPage
                ? findInRange(findTitleElement(board.file), remainingCapacity())
                : null) ?? extractText([findArtboardTitle(board)]),
            );
          let hasTextResults: boolean =
            isCurrentPage && (!hasWindowFile || board?.file === windowFile);
          board &&
            appendResults(
              {
                page: pageCandidate,
                kind: "text",
                file: board.file,
              },
              (hasTextResults
                ? findInRange(getElementBody(board.file), remainingCapacity())
                : null) ??
                extractText(
                  environment.storedText?.(board.file),
                  collapseFindWhitespace(text),
                ),
            );
          !(performance.now() - searchStartedAt < findViewportTransformTolerance) &&
            (await waitForFindReveal(0), (searchStartedAt = performance.now()));
        }
      }
      return items;
    },
    waitForFrame = (
      fileKey: string,
      waitOptions: AbortSignal,
    ): Promise<HTMLIFrameElement | null> =>
      new Promise((resolveFrame): void => {
        let frameWindow = environment.frame(fileKey);
        if (frameWindow !== null || waitOptions.aborted)
          return resolveFrame(waitOptions.aborted ? null : frameWindow);
        let cancelProbe = (): void => {
            clearTimeout(probeTimer);
            waitOptions.removeEventListener("abort", cancelProbe);
            entries.get(fileKey)?.delete(cancelProbe);
            resolveFrame(waitOptions.aborted ? null : environment.frame(fileKey));
          },
          probeTimer = setTimeout(cancelProbe, findFrameProbeTimeoutMs);
        waitOptions.addEventListener("abort", cancelProbe);
        entries.set(fileKey, (entries.get(fileKey) ?? new Set()).add(cancelProbe));
      }),
    waitUntil = async (
      condition: () => boolean,
      waitOptions: AbortSignal,
      frameTimeoutMs = findFrameCaptureTimeoutMs,
    ): Promise<boolean> => {
      let deadline = performance.now() + frameTimeoutMs;
      for (; !condition(); ) {
        if (waitOptions.aborted || performance.now() > deadline) return false;
        await waitForFindReveal(50);
      }
      return !waitOptions.aborted;
    },
    updateRange = (
      source: FindSource,
      element: Element | null | undefined,
    ): Range | StaticRange | null => {
      let range = source.range;
      try {
        if (
          range !== null &&
          element &&
          range.startContainer.isConnected &&
          range.startContainer.ownerDocument === element.ownerDocument
        )
          return range;
      } catch {}
      let ranges =
        findInRange(element, source.index + 1, source.query) ?? [];
      source.range = ranges[Math.min(source.index, ranges.length - 1)] ?? null;
      return source.range;
    },
    isVisible = (element: Element | null): boolean =>
      element !== null &&
      element.clientWidth > 0 &&
      element.getClientRects().length > 0,
    revealInWindow = async (
      source: FindTextSource,
      revealOptions: AbortSignal,
    ): Promise<boolean> => {
      let windowFile = environment.windowFile(),
        frameWindow: Window | null =
          windowFile === null || windowFile === source.file
            ? null
            : (environment.frame(windowFile)?.contentWindow ?? null);
      frameWindow !== null &&
        !scrollEntries.has(frameWindow) &&
        scrollEntries.set(frameWindow, {
          from: [0, 0],
          free: (): boolean => environment.scrollsItself(windowFile),
          owed: false,
        });
      let revealResult = environment.showInWindow(
        source.page,
        source.file,
        revealOptions,
      );
      if (
        (revealResult !== undefined && !(await revealResult)) ||
        !(await waitUntil(
          (): boolean => environment.windowFile() === source.file,
          revealOptions,
        )) ||
        (await waitForFrame(source.file, revealOptions)) === null
      )
        return true;
      await waitForFindReveal(50);
      let elementRange: Range | StaticRange | null =
        revealOptions.aborted || environment.windowFile() !== source.file
          ? null
          : updateRange(source, getElementBody(source.file));
      return elementRange === null
        ? true
        : (revealRange(
            elementRange,
            {
              viewport: true,
            },
            (): boolean => environment.scrollsItself(source.file),
          ),
          !isVisible(environment.frame(source.file)) ||
            classifyTextRangeVisibility(elementRange) !== "never");
    },
    revealFileRange = async (
      source: FindTextSource,
      revealOptions: AbortSignal,
    ): Promise<boolean> => {
      let fileEntry = environment
        .manifest()
        .artboards.find(
          (candidate: Artboard): boolean => candidate.file === source.file,
        );
      if (!fileEntry) return true;
      environment.showsTextMatchesOnCanvas() &&
        environment.keepRunning(fileEntry.file);
      if (
        environment.windowFile() !== null ||
        !environment.showsTextMatchesOnCanvas()
      )
        return revealInWindow(source, revealOptions);
      if (source.page !== environment.pageId()) {
        let pageRevealResult = environment.showPage(
          source.page,
          fileEntry.file,
          revealOptions,
        );
        if (pageRevealResult !== undefined && !(await pageRevealResult)) return true;
        value = fileEntry.file;
      }
      environment.panTo(fileEntry);
      let frameElement = await waitForFrame(fileEntry.file, revealOptions);
      if (
        value === fileEntry.file &&
        frameElement !== null &&
        environment.editorOn !== undefined
      ) {
        let paintResult = await waitUntil(
          (): boolean => environment.editorOn?.(fileEntry.file) === true,
          revealOptions,
          timeoutMs,
        );
        if (revealOptions.aborted) return true;
        value = null;
        frameElement = environment.frame(fileEntry.file);
        paintResult && notifySubscribers();
      }
      let textRange: Range | StaticRange | null =
        frameElement === null ? null : updateRange(source, getElementBody(fileEntry.file));
      if (frameElement === null || textRange === null || !isVisible(frameElement))
        return true;
      classifyTextRangeVisibility(textRange) !== "never" &&
        revealRange(
          textRange,
          {
            viewport: true,
          },
          (): boolean => environment.scrollsItself(fileEntry.file),
        );
      let sourceBox: Rectangle | null =
        classifyTextRangeVisibility(textRange) === "shown"
          ? rangeCanvasRect(textRange)
          : null;
      if (sourceBox === null) return false;
      let normalizedBox = normalizedElementBox(frameElement, sourceBox);
      environment.panTo(
        {
          x: fileEntry.x + normalizedBox.x * fileEntry.w,
          y: fileEntry.y + normalizedBox.y * fileEntry.h,
          w: normalizedBox.w * fileEntry.w,
          h: normalizedBox.h * fileEntry.h,
        },
        true,
      );
      return true;
    },
    findSourceById = (sourceId: string | undefined): FindAnnotation | undefined =>
      (environment.manifest().annotations ?? []).find(
        (source: FindAnnotation): boolean => source.id === sourceId,
      ),
    findSourceBounds = (source: FindSource): Artboard | Rectangle | null => {
      let manifest = environment.manifest();
      if (source.kind === "name")
        return (
          manifest.artboards.find(
            (sourceEntry: Artboard): boolean => sourceEntry.file === source.file,
          ) ?? null
        );
      let annotation = findSourceById(source.id);
      return annotation ? annotationVisibleBounds(annotation) : null;
    },
    revealSource = async (
      source: FindSource,
      revealOptions: AbortSignal,
    ): Promise<boolean> => {
      if (environment.windowFile() !== null) return true;
      let sourceBounds = findSourceBounds(source);
      if (sourceBounds === null) return true;
      let getSourceElement = (): Element | null =>
        source.kind === "note"
          ? findAnnotationElement(source.id)
          : findTitleElement(source.file);
      if (source.page !== environment.pageId()) {
        let pageReveal = environment.showPage(
          source.page,
          undefined,
          revealOptions,
        );
        if (pageReveal !== undefined && !(await pageReveal)) return true;
        await waitUntil((): boolean => getSourceElement() !== null, revealOptions);
      }
      if (revealOptions.aborted) return true;
      let sourceElementForNote = getSourceElement(),
        sourceRange: Range | StaticRange | null = updateRange(
          source,
          source.kind === "note"
            ? sourceElementForNote?.querySelector("[data-note-text]")
            : sourceElementForNote,
        ),
        sourceEntry =
          source.kind === "note" ? findSourceById(source.id) : undefined,
        sourceElement: Element | null | undefined = sourceEntry
          ? sourceElementForNote?.querySelector("[data-note-scroll]")
          : null,
        keepSourceVisible = (): boolean =>
          sourceElement == null ||
          /auto|scroll/.test(
            sourceElement.ownerDocument.defaultView?.getComputedStyle(sourceElement)
              .overflowY ?? "",
          );
      sourceRange !== null &&
        sourceElementForNote &&
        sourceEntry &&
        revealRange(
          sourceRange,
          {
            viewport: false,
            within: sourceElementForNote,
            fade: isShapeAnnotation(sourceEntry)
              ? 0
              : CanvasPanZoomRound(
                  annotationTextStyle(sourceEntry).size,
                ),
            card: sourceElement,
          },
          keepSourceVisible,
        );
      let isRangeHidden: boolean =
        sourceRange !== null &&
        sourceElementForNote !== null &&
        classifyTextRangeVisibility(sourceRange, {
          within: sourceElementForNote,
        }) === "never";
      if (isRangeHidden && source.kind === "note") return false;
      let rangeRectangle: Rectangle | null =
        sourceRange === null || isRangeHidden
          ? null
          : rangeCanvasRect(sourceRange);
      environment.panTo(
        rangeRectangle === null ? sourceBounds : environment.toCanvas(rangeRectangle),
      );
      return true;
    };
  return {
    search: searchCanvas,
    async reveal(source: FindSource, revealOptions: AbortSignal): Promise<boolean> {
      let flag = true;
      try {
        flag = await (source.kind === "text"
          ? revealFileRange(source, revealOptions)
          : revealSource(source, revealOptions));
      } finally {
        revealOptions.aborted || releaseScrollEntries(flag ? source.range : null);
      }
      !flag && !revealOptions.aborted && matchedIds.add(source.key);
      return flag || revealOptions.aborted;
    },
    paint(ranges: FindSource[], highlightIndex: number): void {
      let rangesByDocument: Map<Document, Array<Range | StaticRange>> = new Map();
      for (let { range: range } of ranges)
        try {
          let document = range?.startContainer.ownerDocument;
          range &&
            document &&
            range.startContainer.isConnected &&
            rangesByDocument.set(document, [...(rangesByDocument.get(document) ?? []), range]);
        } catch {
          continue;
        }
      let selectedRange = ranges[highlightIndex]?.range ?? null,
        documents: Set<Document> = new Set(rangesByDocument.keys());
      for (let document of new Set([
        ...activeSubscriptions,
        ...rangesByDocument.keys(),
      ])) {
        let entry = rangesByDocument.get(document);
        try {
          entry
            ? applyFindHighlights(
                document,
                entry,
                selectedRange !== null && entry.includes(selectedRange) ? selectedRange : null,
              )
            : clearFindHighlights(document);
        } catch {
          documents.add(document);
        }
      }
      activeSubscriptions = documents;
    },
    clear(): void {
      releaseScrollEntries();
      for (let document of activeSubscriptions)
        try {
          clearFindHighlights(document);
        } catch {}
      activeSubscriptions = new Set();
      text = "";
      matchedIds.clear();
      value = null;
      environment.keepRunning(null);
    },
    subscribe(subscriber: () => void): () => void {
      values.add(subscriber);
      return (): void => {
        values.delete(subscriber);
      };
    },
    describe(source: FindSource): string | undefined {
      let manifest = environment.manifest(),
        label =
          source.page === environment.pageId()
            ? ""
            : (manifest.pages?.find(
                (board): boolean => board.id === source.page,
              )?.name ?? ""),
        artboard: Artboard | undefined =
          source.kind === "note"
            ? undefined
            : manifest.artboards.find(
                (annotation: Artboard): boolean => annotation.file === source.file,
              ),
        note: FindAnnotation | undefined =
          source.kind === "note"
            ? (manifest.annotations ?? []).find(
                (annotation: FindAnnotation): boolean => annotation.id === source.id,
              )
            : undefined,
        labelSuffix: string | undefined = artboard
          ? (/^artboard\b/i.test(findArtboardTitle(artboard))
              ? ""
              : "Artboard ") + findArtboardTitle(artboard)
          : note
            ? note.kind === "title1"
              ? "Canvas text"
              : "Note"
            : undefined;
      return labelSuffix === undefined
        ? undefined
        : label === ""
          ? labelSuffix
          : label + ", " + labelSuffix;
    },
    changed: notifySubscribers,
    frameBooted(fileKey: string): void {
      for (let releaseCallback of [...(entries.get(fileKey) ?? [])]) releaseCallback();
      notifySubscribers();
    },
  };
}
function findRestoreCamera(
  camera: CanvasView,
  glide: FindCameraGlide | null,
): CanvasView {
  return glide !== null && isCompatibleFindCameraGlide(camera, glide)
    ? glide.from
    : camera;
}
function isCompatibleFindCameraGlide(
  camera: CanvasView,
  glide: FindCameraGlide,
): boolean {
  if (
    camera.scale !== glide.from.scale ||
    glide.to.scale !== glide.from.scale
  )
    return false;
  let value = glide.to.x - glide.from.x,
    deltaY = glide.to.y - glide.from.y,
    deltaX = camera.x - glide.from.x,
    deltaCameraY = camera.y - glide.from.y,
    distance = Math.hypot(value, deltaY),
    tolerance = 0.5 / camera.scale,
    minProjection =
      distance === 0
        ? Math.hypot(deltaX, deltaCameraY)
        : Math.abs(value * deltaCameraY - deltaY * deltaX) / distance,
    projection =
      distance === 0 ? 0 : (value * deltaX + deltaY * deltaCameraY) / distance;
  return minProjection <= tolerance && projection >= -tolerance && projection <= distance + tolerance;
}
function designFileTextRuns(
  file: string,
  source: string | undefined,
): string[] | null {
  if (source === undefined || isLoadingArtboardHtml(source))
    return null;
  let entry = cachedDesignTextRuns.get(file);
  if (entry?.src === source) return entry.runs;
  try {
    let value = parseDcHtmlDocument(source),
      textRuns: string[] = (
        value
          ? new DcEditorModel(value.template)
          : new DcEditorModel(source, {
              raw: true,
            })
      )
        .textRuns()
        .map(
          (line: string): string =>
            collapseFindWhitespace(line).trim(),
        );
    cachedDesignTextRuns.delete(file);
    cachedDesignTextRuns.set(file, {
      src: source,
      runs: textRuns,
    });
    for (let fileKey of cachedDesignTextRuns.keys()) {
      if (cachedDesignTextRuns.size <= textRunCacheLimit) break;
      cachedDesignTextRuns.delete(fileKey);
    }
    return textRuns;
  } catch {
    return null;
  }
}
export {
  annotationTextLines,
  cachedDesignTextRuns,
  canRevealFindMatch,
  createCanvasFindAdapter,
  designFileTextRuns,
  findArtboardTitle,
  findExcludedEditorSelector,
  findFrameCaptureTimeoutMs,
  findFrameProbeTimeoutMs,
  findRestoreCamera,
  findViewportRestoreTimeoutMs,
  findViewportTransformTolerance,
  isCompatibleFindCameraGlide,
  normalizedElementBox,
  revealFindMatchAfterSettle,
  revealFindMatchAfterTextEdit,
  runFindRevealAfterSettle,
  textRunCacheLimit,
  waitForFindReveal,
};
export function installFindCanvasAdapter(): () => void {
  return () => {
    findExcludedEditorSelector =
      "[data-dc-editor-overlay],[data-dc-editor-overlay-root],[data-omelette-chrome],[data-omelette-injected],[data-dc-editor-drag-proxy],[data-dc-editor-copy-sink]";
    findFrameProbeTimeoutMs = 8e3;
    findFrameCaptureTimeoutMs = 3e3;
    findViewportRestoreTimeoutMs = 600;
    findViewportTransformTolerance = 8;
    findArtboardTitle = (artboard: Artboard): string =>
      artboard.title ?? artboard.file.replace(/\.dc\.html$/, "");
    waitForFindReveal = (milliseconds: number): Promise<void> =>
      new Promise<void>((resolve) => setTimeout(resolve, milliseconds));
    textRunCacheLimit = 200;
    cachedDesignTextRuns = new Map();
  };
}
