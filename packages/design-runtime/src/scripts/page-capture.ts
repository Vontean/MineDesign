/** Page capture program extracted from app.js D$t (offsets 1267848..1295292).
 * The function is serialized by buildCaptureTemplate and executes in the preview document.
 * Browser globals and the explicit options/helpers parameters are its only dependencies.
 */
import type {
  PageCaptureHelperSources,
  PageCaptureHelpers,
  PageCaptureOptions,
  PageCaptureResult,
} from "../contracts/page-capture";
import type { CaptureLayoutReport } from "../editor/capture/capture-layout";
import type { CapturedFontFace } from "../editor/capture/capture-fonts";
import type { DomSnapshot, DomSnapshotLink } from "../editor/capture/dom-snapshot";
import type { FigureSegment, ReadableText, ReadableTextSegment } from "../editor/capture/capture-text";
import type { CssImageUrl, EmbeddedCssImageUrl } from "../contracts/export";
export type { PageCaptureHelperSources, PageCaptureHelpers, PageCaptureOptions, PageCaptureResult } from "../contracts/page-capture";

export async function capturePage(
  captureOptions: PageCaptureOptions,
  helpers: PageCaptureHelpers,
): Promise<PageCaptureResult> {
  try {
    await document.fonts.ready;
  } catch (error) {}
  // rAF-gated FOUC guards (deck-stage) can outlive fonts.ready in a hidden
  // iframe where rAF is throttled; the opacity:0 would bake into the clone.
  document.querySelectorAll("[data-fonts-pending]").forEach(function (element: Element): void {
    element.removeAttribute("data-fonts-pending");
  });
  var warnings: string[] = [];
  // The copy is laid out at the live page's zoom and drawn back down, so its text measures, rounds and breaks as the live text did.
  // The editor measured the zoom in its own document: it is this page's too only while both report the same device pixel ratio.
  var layout: PageCaptureOptions["layout"] = captureOptions.layout,
    layoutZoom: number =
      Math.abs(Number(window.devicePixelRatio) - layout.dpr) < 1e-6 ? layout.zoom : 0,
    cloneZoom: number = layoutZoom || 1;
  var viewportOnly: boolean | number = captureOptions.viewport;
  var selectionMode: boolean | number = captureOptions.selection;
  var root: HTMLElement = document.documentElement;
  // Selection capture root + layout-box measurement — embedded from
  // resolveSelectionRoot (a real exported function, so tests exercise it
  // directly; see its doc comment for the promotion and sizing rules).
  var selectionBounds: { e?: "no-selection" | "zero-size"; root?: Element; w?: number; h?: number } | null = null;
  // Whole-artboard capture: the declared frame — padded with the page
  // background colour when the content is shorter, its full length past it.
  var frame: PageCaptureOptions["frame"] = captureOptions.frame;
  // Paginated frame capture ({h,max}): page-height windows over ONE clone,
  // a raster each at a scale set by the page — the reply carries pg/pt.
  var pages: PageCaptureOptions["pages"] = frame ? captureOptions.pages : null;
  if (selectionMode) {
    selectionBounds = helpers.resolveSelectionRoot(
      document,
      captureOptions.selectionRoot,
      frame,
      !!pages || !!(frame && frame.full),
    );
    if (selectionBounds.e)
      return {
        e: selectionBounds.e,
      };
    // resolveSelectionRoot 把选区根归一为文档元素或 HTMLElement
    root = selectionBounds!.root as HTMLElement;
  }
  var fullWidth: number = root.scrollWidth,
    fullHeight: number = root.scrollHeight;
  var width: number = viewportOnly ? root.clientWidth : fullWidth,
    height: number = viewportOnly ? root.clientHeight : fullHeight;
  var crop: boolean | number = captureOptions.crop;
  // Spliced matte (see buildCaptureScript): optional opaque color ('' =
  // off) for thumbnail captures of canvas-mode documents. The injected
  // canvas backdrop stays at its light default in the main viewer now
  // (artifact serves are theme-free), so this normalization is usually a
  // no-op there — kept because documents can still tint their own
  // backdrop (authored scripts, legacy baked runtimes mid-session) and a
  // dark matte must never bake into thumbnails that mostly render on
  // light gallery tiles. Normalized in the captured raster only — the live
  // document is never touched (re-theming it for a capture visibly flashes
  // the preview): the root/body backdrop is neutralized in the clone and
  // the matte painted flat behind the painted bounds. NOTE: never write
  // the spliced token's literal name in comments — splicing must hit the
  // declaration, not prose.
  var matte: string = captureOptions.matte;
  if (matte && !root.hasAttribute("data-dc-canvas")) matte = "";
  // Zero-area viewport (iframe not laid out / backgrounded tab): the crop
  // scan's getImageData would throw IndexSizeError and toDataURL returns
  // "data:,". Throw a named error so thumbnail callers can downgrade it to
  // a telemetry action instead of a browser error. Scoped to crop so
  // non-thumbnail captures are unaffected.
  if (crop && (!width || !height)) throw new Error("capture: zero-area viewport");
  var scrollX: number = viewportOnly ? window.scrollX || 0 : 0,
    scrollY: number = viewportOnly ? window.scrollY || 0 : 0;
  var scale: number =
    captureOptions.scale || Math.min(1, captureOptions.maxDimension / Math.max(width, height, 1));
  var isTransparent = function (color?: string): boolean {
    return !color || color === "transparent" || color === "rgba(0, 0, 0, 0)";
  };
  var selectionBackground: string = "";
  if (selectionMode) {
    // selectionMode 为真时上面的代码已把 selectionBounds 赋值为成功结果
    width = selectionBounds!.w!;
    height = selectionBounds!.h!;
    fullWidth = width;
    fullHeight = height;
    scrollX = 0;
    scrollY = 0;
    var pageHeight: number = pages ? pages.h : height;
    // Requested scale, or fit-to-budget (the preview path's maxDim), or the
    // 2x default; the side cap bounds resolution and the area term bounds
    // total canvas pixels (Firefox hard-fails past ~125MP — 120e6 keeps
    // margin under it). Budgeted per PAGE when paginating.
    scale = Math.min(
      captureOptions.scale ||
        (captureOptions.maxDimension
          ? Math.min(1, captureOptions.maxDimension / Math.max(width, pageHeight))
          : 2),
      helpers.maxCaptureSide / Math.max(width, pageHeight),
      Math.sqrt(helpers.maxCapturePixels / (width * pageHeight)),
    );
    // JPEG backdrop: first non-transparent ancestor background. PNG keeps
    // alpha (the fill below is skipped). A frame capture pads with the
    // page background colour instead (read below, with the editor's
    // backdrop off) and fills for PNG too.
    if (!frame) {
      for (
        var backgroundAncestor: HTMLElement | null = root.parentElement;
        backgroundAncestor;
        backgroundAncestor = backgroundAncestor.parentElement
      ) {
        var backgroundColor: string = getComputedStyle(backgroundAncestor).backgroundColor;
        if (!isTransparent(backgroundColor)) {
          selectionBackground = backgroundColor;
          break;
        }
      }
    }
    if (!selectionBackground) selectionBackground = "#fff";
    // Caller-forced backdrop (buildCaptureScript's selectionBg): selection captures
    // for the model need an opaque image — PNG alpha is for export callers —
    // and the ancestor walk above can land on a backdrop the user never sees
    // behind the element (a deck slide's ancestor is deck-stage's black
    // :host, but the user sees the shadow .canvas's white). Non-empty also
    // forces the fill below even for PNG.
    if (captureOptions.selectionBackground) selectionBackground = captureOptions.selectionBackground;
  }

  // Cache across captures — the serve path sends no-store so the browser's
  // HTTP cache can't help, but the same assets recur every capture. Only
  // persists when a caller has primed window.__omCaptureCache (runGenPptx's
  // per-export map; the annotate path's version-keyed holder — see
  // buildCaptureCachePrimeScript); other capture callers get a
  // per-invocation map so edits aren't served stale.
  var dataUrlCache: Record<string, string> = window.__omCaptureCache || {};
  // Inline an image URL as a data URL. A non-inlined image is NOT a soft
  // degradation: the clone rasterizes via SVG-as-image, which is forbidden
  // from loading external resources, so any URL left un-inlined renders
  // BLANK in every crop — silently. So: retry once on failure, and when
  // both attempts fail, surface a warning naming the asset (callers show
  // warnings) while falling back to the URL.
  function fetchDataURL(url: string): Promise<string> {
    return fetch(url)
      .then(function (response: Response): Promise<Blob> {
        if (!response.ok) throw new Error("http " + response.status);
        return response.blob();
      })
      .then(function (blob: Blob): Promise<string> {
        return new Promise(function (resolve: (value: string) => void, reject: (reason?: unknown) => void): void {
          var reader: FileReader = new FileReader();
          reader.onload = function (): void {
            // readAsDataURL 的 onload 里 result 一定是字符串
            resolve(reader.result as string);
          };
          reader.onerror = function (): void {
            reject(new Error("read"));
          };
          reader.readAsDataURL(blob);
        });
      });
  }
  var warnedUrls: Record<string, number> = {};
  // In-flight fetches coalesce in a capture-LOCAL pending map: image-slot
  // renders the same src in two stacked <img>s (the photo and its mask
  // ghost), and a settled-only lookup let both concurrent inline jobs
  // miss, fetching + FileReader-ing every unique asset twice per capture.
  // The pending map is deliberately NOT the shared cache: _dc can outlive
  // this capture (the annotate holder, an export's per-run map), and a
  // stored promise that never settles — a hung fetch — would poison every
  // later capture in that scope. _dc therefore only ever holds SETTLED
  // strings (the value contract primers and harvesters rely on:
  // png-export pre-seeds strings, the annotate holder persists them);
  // failures stay un-cached so later captures retry.
  var pendingFetches: Record<string, Promise<string> | undefined> = {};
  function toDataURL(url: string, kind?: string): Promise<string> {
    if (dataUrlCache[url]) return Promise.resolve(dataUrlCache[url]);
    // 上一条 if 已确认这个 URL 有在途请求
    if (pendingFetches[url]) return pendingFetches[url]!;
    var request: Promise<string> = fetchDataURL(url)
      .catch(function (): Promise<string> {
        return fetchDataURL(url);
      })
      .then(
        function (dataUrl: string): string {
          dataUrlCache[url] = dataUrl;
          delete pendingFetches[url];
          return dataUrl;
        },
        function (): string {
          delete pendingFetches[url];
          // One warning per URL (a photo used in N seats is ONE missing photo),
          // and fonts get their own message: a failed font falls back to another
          // face — it does not blank anything, so it must not trip the blank-
          // image toast.
          if (!warnedUrls[url]) {
            warnedUrls[url] = 1;
            warnings.push(
              kind === "font"
                ? "font could not be embedded (a fallback face is used): " + url.slice(0, 120)
                : "image could not be embedded (renders blank in the export): " + url.slice(0, 120),
            );
          }
          return url;
        },
      );
    pendingFetches[url] = request;
    return request;
  }
  async function inlineFonts(): Promise<string> {
    // Rule collection + used-but-uninlined warning are real exported
    // functions (embedded like makeCloneStyled) so tests exercise them.
    var rules: CapturedFontFace[] = await helpers.collectFontFaceRules(document, window, warnings);
    helpers.warnUnembeddedFonts(document, rules, warnings);
    if (!rules.length) return "";
    var rulesWithResources: string[] = await Promise.all(
      rules.map(async function (rule: CapturedFontFace): Promise<string> {
        var urlPattern: RegExp = /url\((['"]?)([^'")]+)\1\)/g,
          match: RegExpExecArray | null,
          output: string = rule.css,
          seenUrls: Record<string, number> = {};
        while ((match = urlPattern.exec(rule.css))) {
          var url: string = match[2];
          if (url.indexOf("data:") === 0 || seenUrls[url]) continue;
          seenUrls[url] = 1;
          var absoluteUrl: string;
          try {
            absoluteUrl = new URL(url, rule.base).href;
          } catch (error) {
            continue;
          }
          var dataUrl: string = await toDataURL(absoluteUrl, "font");
          output = output.split(match[0]).join('url("' + dataUrl + '")');
        }
        return output;
      }),
    );
    // A ']]>' inside a rule (quoted family / local() name) would end the CDATA early.
    var css: string = rulesWithResources.join("\n");
    while (css.indexOf("]]>") >= 0) css = css.split("]]>").join("");
    return "<style><![CDATA[" + css + "]]></style>";
  }
  async function inlineImages(node: Element): Promise<void> {
    var jobs: (() => Promise<void>)[] = [];
    var images: NodeListOf<HTMLImageElement> = node.querySelectorAll("img");
    for (var imageIndex: number = 0; imageIndex < images.length; imageIndex++)
      (function (element: HTMLImageElement): void {
        var sourceUrl: string | null = element.getAttribute("src");
        if (sourceUrl && sourceUrl.indexOf("data:") !== 0)
          jobs.push(function (): Promise<void> {
            return toDataURL(element.src).then(function (dataUrl: string): void {
              element.setAttribute("src", dataUrl);
            });
          });
      })(images[imageIndex]);
    // Per-token replacement via real exported helpers (embedded like
    // makeCloneStyled): background-image is multi-layer CSS, so matching
    // one url() and overwriting the whole property would drop every other
    // layer — gradient scrims included.
    var collectBackgroundUrls: PageCaptureHelpers["collectBackgroundUrls"] = helpers.collectBackgroundUrls;
    var replaceBackgroundUrls: PageCaptureHelpers["replaceBackgroundUrls"] = helpers.replaceBackgroundUrls;
    var elements: NodeListOf<Element> = node.querySelectorAll("*");
    for (var elementIndex: number = 0; elementIndex < elements.length; elementIndex++)
      (function (element: Element): void {
        // 原实现按元素的内联样式读取 background-image（HTMLElement 与 SVGElement 都有 style）
        var background: string = (element as HTMLElement).style && (element as HTMLElement).style.backgroundImage;
        var references: CssImageUrl[] = collectBackgroundUrls(background);
        if (references.length)
          jobs.push(function (): Promise<void> {
            return Promise.all(
              references.map(function (reference: CssImageUrl): Promise<Pick<EmbeddedCssImageUrl, "full" | "d">> {
                return toDataURL(reference.url).then(function (dataUrl: string): Pick<EmbeddedCssImageUrl, "full" | "d"> {
                  return {
                    full: reference.full,
                    d: dataUrl,
                  };
                });
              }),
            ).then(function (pairs: Pick<EmbeddedCssImageUrl, "full" | "d">[]): void {
              // 背景图来自元素的内联样式，只有 HTML 元素会进入这里。
              (element as HTMLElement).style.backgroundImage = replaceBackgroundUrls(background, pairs);
            });
          });
      })(elements[elementIndex]);
    var jobIndex: number = 0,
      concurrency: number = Math.min(6, jobs.length) || 1;
    await Promise.all(
      Array.from(
        {
          length: concurrency,
        },
        async function (): Promise<void> {
          while (jobIndex < jobs.length) await jobs[jobIndex++]();
        },
      ),
    );
  }

  // Clone walk — embedded from makeCloneStyled (a real exported function,
  // so tests exercise it directly with no dynamic evaluation). Bound here,
  // after the matte gate above has finalized, with this run's warn collector.
  // CSS zoom above the capture root is not in the copy, so the copy cannot give its text the zoom it was measured at: assume
  // nothing. The root's own zoom is in the copy, and multiplies.
  function above(node: Element): Element | null {
    return (
      node.assignedSlot ||
      node.parentElement ||
      // 原实现直接读取根节点的 host；该字段只在 ShadowRoot 上存在
      (node.getRootNode && (node.getRootNode() as ShadowRoot).host) ||
      null
    );
  }
  for (
    var zoomAncestor: Element | null = above(root);
    zoomAncestor && layoutZoom;
    zoomAncestor = above(zoomAncestor)
  )
    if ((parseFloat(getComputedStyle(zoomAncestor).zoom) || 1) !== 1) {
      layoutZoom = 0;
      cloneZoom = 1;
    }
  var ownZoom: number = parseFloat(getComputedStyle(root).zoom) || 1;
  var placeholderCss: string[] = [];
  var cloneStyled: ReturnType<PageCaptureHelpers["makeCloneStyled"]> = helpers.makeCloneStyled(
    document,
    getComputedStyle,
    matte,
    warnings,
    placeholderCss,
    captureOptions.selectionVisibleOnly && selectionMode && selectionBounds ? selectionBounds.root : null,
    layoutZoom,
  );
  // Font-CSS cache: like __omCaptureCache but for the assembled <style> string,
  // so repeat captures (video-export frame loop) skip the stylesheet scan +
  // string assembly entirely. Only persists when a caller has primed the slot
  // (set to null); otherwise recomputed so edits aren't served stale.
  var fontCss: string | null = window.__omCaptureFontCss;
  if (fontCss == null) {
    fontCss = await inlineFonts();
    if (window.__omCaptureFontCss === null)
      window.__omCaptureFontCss = fontCss;
  }
  var restoreWebGl: () => void = await helpers.prepareWebGlCapture(document, window);
  // Frozen-animation settle (opt-in, agent screenshots only — see
  // buildCaptureScript's settleFrozen). Embedded from settleFrozenAnimations
  // (a real exported function, like makeCloneStyled above) so unit tests
  // exercise exactly the code the script runs. Seeks frozen animations to
  // their end state for the duration of the clone walk; the returned restore
  // puts the computed state back.
  var restoreSettled: () => void = helpers.settleFrozenAnimations(
    captureOptions.settleFrozen ? document : null,
  );
  var restoreFrozen: () => void = helpers.freezeAnimations(captureOptions.freeze ? document : null);
  if ((captureOptions.settleFrozen || captureOptions.freeze) && !selectionMode) {
    // Settling/freezing can change layout (height/width/flex growth) —
    // re-measure so the foreignObject and canvas are sized to the seeked
    // layout, not the bounds read at the top of the script; otherwise
    // changed-state content is clipped out. Gated so every other capture
    // keeps its original geometry semantics. Still synchronous: nothing
    // yields between the seeks, this re-measure, the clone walk, and the
    // restores.
    fullWidth = root.scrollWidth;
    fullHeight = root.scrollHeight;
    width = viewportOnly ? root.clientWidth : fullWidth;
    height = viewportOnly ? root.clientHeight : fullHeight;
    scale = captureOptions.scale || Math.min(1, captureOptions.maxDimension / Math.max(width, height, 1));
  }
  // finally: the clone walk traverses arbitrary user DOM and can throw
  // (e.g. a stack RangeError on pathologically deep content); the live
  // document's animation state must be restored regardless, or paused/
  // seeked animations would persist until reload.
  // Selection chrome (the blue outline) is a stylesheet rule keyed on
  // body:not([data-dc-editor-overlay-hidden]) and would bake into the
  // inlined computed styles — hide it for the synchronous clone walk and
  // restore the previous state after.
  var hadHiddenOverlay: boolean | number =
    selectionMode && document.body.hasAttribute("data-dc-editor-overlay-hidden");
  if (selectionMode) document.body.setAttribute("data-dc-editor-overlay-hidden", "");
  // A frame capture is the design, not the editor: drop the editor's backdrop
  // for the clone walk and read the page colour from what remains (html, body, white).
  var clone: Element,
    textLayer: ReadableText | null = null,
    links: DomSnapshot | DomSnapshotLink[] | null = null,
    avoidCutBands: [number, number][] | null = pages ? [] : null,
    needsPaginationPlan: boolean = !(pages && pages.tops && pages.tops.length);
  try {
    if (frame) {
      document.body.setAttribute("data-dc-capturing", "");
      if (!captureOptions.selectionBackground) {
        var htmlBackground: string = getComputedStyle(document.documentElement).backgroundColor,
          bodyBackground: string = getComputedStyle(document.body).backgroundColor;
        selectionBackground = !isTransparent(htmlBackground)
          ? htmlBackground
          : !isTransparent(bodyBackground)
            ? bodyBackground
            : "#fff";
      }
    }
    // Links, then the PDF text layer, measured in the same synchronous block as the clone, so their geometry
    // IS the clone's layout; an holds the link-anchor numbers both share.
    try {
      // makeCloneStyled 对元素根返回元素克隆；后续按 nodeType 判断
      clone = cloneStyled(root) as Element;
      if (captureOptions.textLayer && selectionMode && needsPaginationPlan) {
        var textOriginOffset: number = 0,
          anchorIds: Map<Element, number> = new Map();
        try {
          textOriginOffset = helpers.measureTextOriginOffset(document, getComputedStyle, root);
        } catch (error) {}
        try {
          links = helpers.collectLinks(getComputedStyle, root, width, height, {
            dy: textOriginOffset,
            skipAttrs: ["data-omelette-chrome", "data-noncommentable", "data-dc-editor-overlay"],
            anchorId: function (anchor: Element): number {
              var anchorId: number | undefined = anchorIds.get(anchor);
              if (anchorId === undefined) {
                anchorId = anchorIds.size;
                anchorIds.set(anchor, anchorId);
              }
              return anchorId;
            },
          });
          // collectLinks 先返回 { links, truncated }，下一行取出数组
          if ((links as DomSnapshot).truncated) warnings.push("some links were left out");
          links = (links as DomSnapshot).links;
        } catch (error) {
          links = null;
          anchorIds.clear();
          warnings.push("links could not be measured");
        }
        try {
          textLayer = helpers.collectTextLayer(
            document,
            getComputedStyle,
            root,
            pages && pages.max > 1 ? 150000 : 50000,
            width,
            height,
            avoidCutBands,
            textOriginOffset,
            anchorIds,
          );
        } catch (error) {
          warnings.push("text layer could not be measured");
        }
      }
    } finally {
      restoreSettled();
      restoreFrozen();
      restoreWebGl();
    }
    // Media boxes are no-cut bands for the paginator too, and the content's
    // painted end (deepest band, childless box or background-image box) bounds
    // the pages so trailing padding never earns a blank one.
    var contentEnd: number = 0;
    if (pages && needsPaginationPlan) {
      // pages 分支下 avoidCutBands 一定已初始化为数组
      var rootRect: DOMRect = root.getBoundingClientRect(),
        rootScale: number =
          root.offsetWidth > 0 && rootRect.width > 0 ? rootRect.width / root.offsetWidth : 1,
        descendants: NodeListOf<Element> = root.querySelectorAll("*");
      for (var mediaIndex: number = 0; mediaIndex < descendants.length; mediaIndex++) {
        var mediaElement: Element = descendants[mediaIndex];
        if (
          mediaElement.closest(
            "[data-dc-editor-overlay],[data-omelette-chrome],[data-noncommentable]",
          ) ||
          (mediaElement.checkVisibility &&
            !mediaElement.checkVisibility({
              visibilityProperty: true,
              opacityProperty: true,
            }))
        )
          continue;
        var mediaRect: DOMRect = mediaElement.getBoundingClientRect();
        if (!(mediaRect.width > 0 && mediaRect.height > 0)) continue;
        var mediaBottom: number = (mediaRect.bottom - rootRect.top) / rootScale;
        if (/^(IMG|SVG|CANVAS|VIDEO|IFRAME)$/i.test(mediaElement.tagName)) {
          avoidCutBands!.push([(mediaRect.top - rootRect.top) / rootScale, mediaBottom]);
          if (mediaBottom > contentEnd) contentEnd = mediaBottom;
        } else if (
          mediaBottom > contentEnd &&
          (!mediaElement.firstElementChild ||
            getComputedStyle(mediaElement).backgroundImage !== "none")
        )
          contentEnd = mediaBottom;
      }
      for (var avoidBandIndex: number = 0; avoidBandIndex < avoidCutBands!.length; avoidBandIndex++)
        if (avoidCutBands![avoidBandIndex][1] > contentEnd)
          contentEnd = avoidCutBands![avoidBandIndex][1];
    }
    // A whole-artboard capture (its first chunk, which lays out the whole artboard) also counts what the design keeps out of any
    // capture of it, for the export's telemetry; nothing here is drawn.
    var hiddenContent: CaptureLayoutReport | null = null;
    if (frame && needsPaginationPlan) {
      try {
        hiddenContent = helpers.countHiddenContent(
          document,
          getComputedStyle,
          root,
          pages && pages.max === 1 ? +frame.h || height : Infinity,
        );
      } catch (error) {}
    }
  } finally {
    if (selectionMode && !hadHiddenOverlay)
      document.body.removeAttribute("data-dc-editor-overlay-hidden");
    if (frame) document.body.removeAttribute("data-dc-capturing");
  }
  // cloneStyled returns an empty Text node for script/style/chrome-marked
  // roots — nothing capturable was selected.
  if (selectionMode && clone.nodeType !== 1)
    return {
      e: "no-selection",
    };
  // Selection mode only: an svg clone root keeps its own namespace
  // (XMLSerializer declares it); forcing the xhtml xmlns onto it would
  // break its rendering. The whole-page path keeps its unconditional set.
  if (!selectionMode || clone.namespaceURI !== "http://www.w3.org/2000/svg")
    clone.setAttribute("xmlns", "http://www.w3.org/1999/xhtml");
  // Selection root normalization: an absolutely-positioned element would
  // otherwise render at its page offset inside the border-box-sized
  // foreignObject (blank image). The root transform is dropped by policy
  // (layout-size export); descendants are untouched. Appended declarations
  // override the inlined computed values.
  if (selectionMode)
    clone.setAttribute(
      "style",
      (clone.getAttribute("style") || "") +
        "margin:0;position:static;inset:auto;top:auto;right:auto;bottom:auto;left:auto;transform:none;translate:none;rotate:none;scale:none;" +
        ((pages && pages.max > 1) || (frame && frame.full) ? "overflow:visible;" : ""),
    );
  // Selection-mode overlay (annotate path): composited into the CLONE, not
  // the live document — a live-DOM inject inside <deck-stage> dirties its
  // thumbnail-rail MutationObserver, so every capture would rebuild the
  // slide's rail thumb (refetching its assets) and could briefly clone the
  // annotation marks into the visible rail. The wrapper is sized to the
  // selection's layout box with overflow:hidden, so marks outside the
  // captured element clip exactly as the live-inject path clips them. An
  // absolutely-positioned wrapper under the position:static clone root
  // anchors to the foreignObject's initial containing block at (0,0) —
  // which is where the root itself renders — so wrapper and root origins
  // coincide. HTML capture roots only (a div child of an svg root would
  // not render); the annotate path's deck slides are HTML sections.
  if (
    selectionMode &&
    captureOptions.overlay &&
    clone.nodeType === 1 &&
    clone.namespaceURI !== "http://www.w3.org/2000/svg"
  ) {
    var overlayElement: HTMLDivElement = document.createElement("div");
    overlayElement.style.cssText =
      "position:absolute;left:0;top:0;width:" +
      width +
      "px;height:" +
      height +
      "px;overflow:hidden;pointer-events:none";
    overlayElement.innerHTML = captureOptions.overlay;
    clone.appendChild(overlayElement);
  }
  if (cloneZoom !== 1 && clone.nodeType === 1)
    clone.setAttribute(
      "style",
      (clone.getAttribute("style") || "") + "zoom:" + cloneZoom * ownZoom + ";",
    );
  await inlineImages(clone);
  var xml: string = new XMLSerializer().serializeToString(clone);
  var placeholderStyle: string = placeholderCss.length
    ? "<style><![CDATA[" + placeholderCss.join("\n") + "]]></style>"
    : "";
  // One serialization (URL-encoded once), any window: top offsets the
  // layout, sh crops it.
  var svgBody: string = helpers.sanitizeXmlCharacters(fontCss + placeholderStyle + xml),
    encodedSvgBody: string | null = null;
  function svgHead(top: number, sliceHeight: number): string {
    return (
      '<svg xmlns="http://www.w3.org/2000/svg" width="' +
      width * cloneZoom +
      '" height="' +
      sliceHeight * cloneZoom +
      '"><foreignObject x="' +
      -scrollX * cloneZoom +
      '" y="' +
      (-scrollY - top) * cloneZoom +
      '" width="' +
      fullWidth * cloneZoom +
      '" height="' +
      fullHeight * cloneZoom +
      '">'
    );
  }
  var svgTail: string = "</foreignObject></svg>";
  function svgAt(top: number, sliceHeight: number): string {
    return svgHead(top, sliceHeight) + svgBody + svgTail;
  }
  function svgUrlAt(top: number, sliceHeight: number): string {
    if (encodedSvgBody === null) encodedSvgBody = encodeURIComponent(svgBody);
    return (
      "data:image/svg+xml;charset=utf-8," +
      encodeURIComponent(svgHead(top, sliceHeight)) +
      encodedSvgBody +
      encodeURIComponent(svgTail)
    );
  }

  // On onerror, re-parse via DOMParser to surface the actual XML error
  // (line/col + reason). The bare 'svg load failed' gave the agent nothing
  // to act on; the parse diagnostic points at the DOM construct that broke
  // serialization so it can route around it.
  function xmlErr(svg: string): string {
    try {
      var parseError: Element | null = new DOMParser()
        .parseFromString(svg, "image/svg+xml")
        .querySelector("parsererror");
      return parseError
        ? ": " +
            // parsererror 元素的 textContent 一定有值
            parseError.textContent!
              .replace(/\s+/g, " ")
              .replace(
                /^ ?This page contains the following errors:|Below is a rendering of the page.*$/g,
                "",
              )
              .trim()
              .slice(0, 200)
        : "";
    } catch (error) {
      return "";
    }
  }
  function loadSvg(svg: string | (() => string), url?: string): Promise<HTMLImageElement> {
    var image: HTMLImageElement = new Image();
    return new Promise(function (resolve: (value: HTMLImageElement) => void, reject: (reason?: unknown) => void): void {
      image.onload = function (): void {
        resolve(image);
      };
      image.onerror = function (): void {
        reject(new Error("svg load failed" + xmlErr(typeof svg === "function" ? svg() : svg)));
      };
      // 无 url 时调用方传的是 SVG 字符串，原实现直接把它拼进 data URL
      image.src = url || "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg as string);
    });
  }
  if (pages) {
    // Content windows [top, next top) on full-page canvases pre-filled with
    // the page background: a continuation page opens below the margin, a cut
    // page keeps it clear at the foot, the last page pads. One chunk
    // [from, from+n) per call; later chunks reuse the first call's tops.
    // 原实现依赖 var 提升；非选区调用时该值保持 undefined 并参与计算
    var pageMargin: number = pageHeight! - 2 * (pages.m || 0) > 40 ? pages.m || 0 : 0,
      computePageTops: PageCaptureHelpers["computePaginationCuts"] = helpers.computePaginationCuts;
    // Flow runs past the frame when its painted end does (without a measured
    // text layer, when the extent does); pages then span the painted end.
    var overflows: boolean = false,
      contentHeight: number = Math.min(height, Math.max(pageHeight!, contentEnd));
    if (pages.max > 1) overflows = (textLayer || contentEnd ? contentEnd : height) > pageHeight! + 4;
    else if (
      !/hidden|clip/.test(
        getComputedStyle(root).overflowY + getComputedStyle(document.documentElement).overflowY,
      )
    ) {
      // One page: say so only when a text line or media box is cut (not
      // decorative bleed, and not what the author's own root clip hides).
      if (textLayer) {
        for (
          var overflowBandIndex: number = 0;
          overflowBandIndex < avoidCutBands!.length;
          overflowBandIndex++
        )
          if (avoidCutBands![overflowBandIndex][1] > pageHeight! + 4) {
            overflows = true;
            break;
          }
      } else overflows = height > pageHeight! + 4;
    }
    // needsPaginationPlan 为假时上一段已确认 pages.tops 存在
    var pageTops: number[] = !needsPaginationPlan
      ? pages.tops!
      : overflows
        ? computePageTops(avoidCutBands!, contentHeight, pageHeight!, pages.max, pageMargin)
        : [0];
    if (pageTops.length < 2) pageMargin = 0;
    var pageImages: string[] = [],
      pageCanvasWidth: number = Math.round(width * scale),
      pageCanvasHeight: number = Math.round(pageHeight! * scale);
    var pageStart: number = pages.from || 0,
      pageEnd: number = Math.min(pageTops.length, pageStart + (pages.n || pageTops.length));
    for (var pageIndex: number = pageStart; pageIndex < pageEnd; pageIndex++) {
      // Whole device rows only: a fractional window bottom would blend in a
      // sliver of the next page's first row.
      var pageTop: number = pageTops[pageIndex],
        pageOffset: number = pageIndex > 0 ? pageMargin : 0,
        pageContentHeight: number =
          Math.floor(
            Math.min(
              pageHeight! - pageOffset,
              (pageIndex + 1 < pageTops.length ? pageTops[pageIndex + 1] : height) - pageTop,
            ) * scale,
          ) / scale;
      var pageImage: HTMLImageElement = await loadSvg(
        function (): string {
          return svgAt(pageTop, pageContentHeight);
        },
        svgUrlAt(pageTop, pageContentHeight),
      );
      var pageCanvas: HTMLCanvasElement = document.createElement("canvas");
      pageCanvas.width = pageCanvasWidth;
      pageCanvas.height = pageCanvasHeight;
      var pageContext: CanvasRenderingContext2D | null = pageCanvas.getContext("2d");
      // 这里必然拿到 canvas 的 2d 上下文
      pageContext!.fillStyle = "#fff";
      pageContext!.fillRect(0, 0, pageCanvasWidth, pageCanvasHeight);
      pageContext!.fillStyle = selectionBackground;
      pageContext!.fillRect(0, 0, pageCanvasWidth, pageCanvasHeight);
      pageContext!.scale(scale / cloneZoom, scale / cloneZoom);
      pageContext!.drawImage(pageImage, 0, pageOffset * cloneZoom);
      pageImages.push(pageCanvas.toDataURL(captureOptions.format, captureOptions.quality));
      pageCanvas.width = 0;
      pageCanvas.height = 0;
    }
    // pm 1: content left off past the last exported page (a Fixed page the
    // content runs past, or the Flow cap); pm 2: Flow overflow seen but out
    // of reach (inside an inner scrolling/clipping box).
    var lastPageTop: number = pageTops[pageTops.length - 1],
      hasUncapturedContent: boolean =
        contentHeight - lastPageTop > pageHeight! - (pageTops.length > 1 ? pageMargin : 0) + 4,
      overflowKind: number = 0;
    if (overflows && pageTops.length >= pages.max && hasUncapturedContent) overflowKind = 1;
    else if (overflows && pages.max > 1 && pageTops.length < 2) overflowKind = 2;
    // Runs leave in capture px over the WHOLE flow (bottom-pinned ones clamped
    // onto the last page); the host partitions them.
    var bottomEdge: number = lastPageTop * scale + pageCanvasHeight;
    if (textLayer) {
      textLayer.runs.forEach(function (run: ReadableTextSegment): void {
        run.x = Math.min(run.x * scale, pageCanvasWidth);
        run.y *= scale;
        if (run.y > bottomEdge && run.y < bottomEdge + 1) run.y = bottomEdge;
        run.s *= scale;
        run.w *= scale;
      });
      textLayer.blocks.forEach(function (block: string | FigureSegment): void {
        if (typeof block === "object") {
          block.x *= scale;
          block.y *= scale;
          block.w *= scale;
          block.h *= scale;
        }
      });
    }
    if (links)
      // 前面已把 collectLinks 的对象换成 links 数组
      (links as DomSnapshotLink[]).forEach(function (link: DomSnapshotLink): void {
        link.x *= scale;
        link.y *= scale;
        link.w *= scale;
        link.h *= scale;
      });
    return {
      // 正常路径下 links 已是数组
      l: links as DomSnapshotLink[] | null,
      pg: pageImages,
      pt: pageTops.map(function (pageTop: number): number {
        return pageTop * scale;
      }),
      pc: pageTops,
      po: pageMargin * scale,
      pm: overflowKind,
      hc: hiddenContent,
      w: warnings.filter(function (warning: string, index: number): boolean {
        return warnings.indexOf(warning) === index;
      }),
      cw: pageCanvasWidth,
      ch: pageCanvasHeight,
      lw: width,
      lh: height,
      t: textLayer ? textLayer.runs : null,
      tt: !!(textLayer && textLayer.truncated),
      tb: textLayer ? textLayer.blocks : null,
      lg: textLayer ? (document.documentElement && document.documentElement.lang) || "" : null,
    };
  }
  var svg: string = svgAt(0, height);
  var image: HTMLImageElement = await loadSvg(svg);
  var canvas: HTMLCanvasElement = document.createElement("canvas");
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  var context: CanvasRenderingContext2D | null = canvas.getContext("2d");
  // Viewport-canvas background: html's bg, or body's when html is the
  // initial transparent (the browser's root-bg propagation rule), falling
  // back to white. The foreignObject only paints where the cloned <html>
  // box reaches, so a page smaller than the capture viewport would
  // otherwise leave empty space in the output.
  var background: string = getComputedStyle(root).backgroundColor;
  if (isTransparent(background))
    background = document.body ? getComputedStyle(document.body).backgroundColor : "";
  background = isTransparent(background) ? "#fff" : background;
  if (matte) background = matte;
  if (selectionMode) background = selectionBackground;
  // Non-crop callers (model screenshot, pptx export) pad the empty space
  // with the page background. Crop callers (thumbnails) leave it
  // transparent so the alpha scan below can find the painted bounds.
  // Selection PNG skips the fill so the element keeps its alpha; selection
  // JPEG fills #fff under the backdrop first — the matched ancestor
  // background can be semi-transparent, and JPEG would composite the
  // residual alpha onto black (same guard as the crop path below).
  if (
    !crop &&
    !(selectionMode && captureOptions.format === "image/png" && !captureOptions.selectionBackground && !frame)
  ) {
    if (selectionMode) {
      // 这里必然拿到 canvas 的 2d 上下文
      context!.fillStyle = "#fff";
      context!.fillRect(0, 0, canvas.width, canvas.height);
    }
    context!.fillStyle = background;
    context!.fillRect(0, 0, canvas.width, canvas.height);
  }
  context!.scale(scale / cloneZoom, scale / cloneZoom);
  context!.drawImage(image, 0, 0);
  if (crop) {
    var scanWidth: number = canvas.width,
      scanHeight: number = canvas.height,
      pixels: Uint8ClampedArray = context!.getImageData(0, 0, scanWidth, scanHeight).data;
    var left: number = scanWidth,
      top: number = scanHeight,
      right: number = -1,
      bottom: number = -1;
    for (var row: number = 0; row < scanHeight; row++)
      for (var column: number = 0; column < scanWidth; column++)
        if (pixels[(row * scanWidth + column) * 4 + 3]) {
          if (column < left) left = column;
          if (column > right) right = column;
          if (row < top) top = row;
          if (row > bottom) bottom = row;
        }
    if (right >= 0) {
      var cropWidth: number = right - left + 1,
        cropHeight: number = bottom - top + 1,
        croppedCanvas: HTMLCanvasElement = document.createElement("canvas");
      croppedCanvas.width = cropWidth;
      croppedCanvas.height = cropHeight;
      var croppedContext: CanvasRenderingContext2D | null = croppedCanvas.getContext("2d");
      // #fff under bg: bg can be semi-transparent (xp() only catches fully-
      // transparent), and the JPEG fallback below would otherwise composite
      // those pixels onto black.
      // 这里必然拿到 canvas 的 2d 上下文
      croppedContext!.fillStyle = "#fff";
      croppedContext!.fillRect(0, 0, cropWidth, cropHeight);
      croppedContext!.fillStyle = background;
      croppedContext!.fillRect(0, 0, cropWidth, cropHeight);
      croppedContext!.drawImage(
        canvas,
        left,
        top,
        cropWidth,
        cropHeight,
        0,
        0,
        cropWidth,
        cropHeight,
      );
      canvas = croppedCanvas;
    } else {
      context!.setTransform(1, 0, 0, 1, 0, 0);
      context!.fillStyle = "#fff";
      context!.fillRect(0, 0, canvas.width, canvas.height);
      context!.fillStyle = background;
      context!.fillRect(0, 0, canvas.width, canvas.height);
    }
  }
  var format: string = captureOptions.format,
    quality: number = captureOptions.quality,
    byteCap: number = captureOptions.byteCap,
    dataUrl: string = canvas.toDataURL(format, quality);
  // WebKit's canvas can't encode WebP — toDataURL silently returns PNG and
  // ignores quality. Re-encode as JPEG so the quality knob and the maxL
  // loop below actually bite; the bg fillRect above has already composited
  // any alpha onto an opaque background, so JPEG's alpha-drop is a no-op.
  if (format === "image/webp" && dataUrl.indexOf("data:image/webp") !== 0) {
    format = "image/jpeg";
    quality = 0.85;
    dataUrl = canvas.toDataURL(format, quality);
  }
  // Step quality, then halve dimensions once, until the data-URL fits the
  // caller's byte cap (SetProjectThumbnail's protovalidate max_bytes).
  while (byteCap && dataUrl.length > byteCap && quality > 0.3) {
    quality -= 0.1;
    dataUrl = canvas.toDataURL(format, quality);
  }
  if (byteCap && dataUrl.length > byteCap) {
    var smallerCanvas: HTMLCanvasElement = document.createElement("canvas");
    smallerCanvas.width = canvas.width >> 1 || 1;
    smallerCanvas.height = canvas.height >> 1 || 1;
    // 新 canvas 必然能拿到 2d 上下文
    smallerCanvas
      .getContext("2d")!
      .drawImage(canvas, 0, 0, smallerCanvas.width, smallerCanvas.height);
    canvas = smallerCanvas;
    dataUrl = canvas.toDataURL(format, quality);
  }
  // Text runs leave in CAPTURE px (× scale), the unit cw/ch are in; an
  // edge-pinned run is clamped onto the ROUNDED canvas so it survives.
  if (textLayer) {
    textLayer.runs.forEach(function (run: ReadableTextSegment): void {
      run.x = Math.min(run.x * scale, canvas.width);
      run.y = Math.min(run.y * scale, canvas.height);
      run.s *= scale;
      run.w *= scale;
    });
    textLayer.blocks.forEach(function (block: string | FigureSegment): void {
      if (typeof block === "object") {
        block.x *= scale;
        block.y *= scale;
        block.w *= scale;
        block.h *= scale;
      }
    });
  }
  if (links)
    // 前面已把 collectLinks 的对象换成 links 数组
    (links as DomSnapshotLink[]).forEach(function (link: DomSnapshotLink): void {
      link.x *= scale;
      link.y *= scale;
      link.w *= scale;
      link.h *= scale;
    });
  return {
    // 正常路径下 links 已是数组
    l: links as DomSnapshotLink[] | null,
    u: dataUrl,
    hc: hiddenContent,
    w: warnings.filter(function (warning: string, index: number): boolean {
      return warnings.indexOf(warning) === index;
    }),
    cw: canvas.width,
    ch: canvas.height,
    lw: width,
    lh: height,
    t: textLayer ? textLayer.runs : null,
    tt: !!(textLayer && textLayer.truncated),
    tb: textLayer ? textLayer.blocks : null,
    lg: textLayer ? (document.documentElement && document.documentElement.lang) || "" : null,
  };
}
/** Retain the original WJ token-splicing protocol while exposing a real TS program. */
export function buildCaptureTemplate(sources: PageCaptureHelperSources): string {
  const optionTokens = {
    __LAYOUT__: "layout",
    __VP__: "viewport",
    __SEL__: "selection",
    __FRAME__: "frame",
    __PAGES__: "pages",
    __SELROOT__: "selectionRoot",
    __CROP__: "crop",
    __MATTE__: "matte",
    __SCALE__: "scale",
    __MAX__: "maxDimension",
    __SELBG__: "selectionBackground",
    __SELVIS__: "selectionVisibleOnly",
    __SETTLE__: "settleFrozen",
    __FREEZE__: "freeze",
    __TEXT__: "textLayer",
    __OVERLAY__: "overlay",
    __FMT__: "format",
    __Q__: "quality",
    __CAP__: "byteCap",
  };
  const optionsSource =
    "{" +
    Object.entries(optionTokens)
      .map(([token, field]) => JSON.stringify(field) + ":" + token)
      .join(",") +
    "}";
  const helpersSource =
    "{" +
    Object.entries(sources)
      .map(
        ([name, frameValue]) =>
          JSON.stringify(name) +
          ":" +
          (typeof frameValue === "number" ? String(frameValue) : "(" + String(frameValue) + ")"),
      )
      .join(",") +
    "}";
  return "(" + capturePage.toString() + ")(" + optionsSource + "," + helpersSource + ")";
}
