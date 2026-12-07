import type { Size } from "../../contracts/geometry";
import { maxCanvasItemDimension as MAX_CANVAS_ITEM_DIMENSION } from "../../platform/file-content";
import { settleWithImages, type CaptureSettleOptions } from "./delivery";
import { exportHeightTolerance } from "./paper-and-scale";

/** 预览页的操作句柄（`createPreviewHandle` 的返回值）里捕获用到的部分。 */
export interface CaptureClient {
  executeJavaScript(script: string, timeoutMs?: number): Promise<unknown>;
  executeJavaScriptUnchecked(script: string): unknown;
  lockViewportSize(width: number, height: number): { unlock(): void; resized: boolean };
  awaitSettled(settle?: number | CaptureSettleOptions): Promise<unknown>;
}

/** 页尾空白度量：`h` 页面高度、`g` 内容底边、`c` 页面是否还在变化（1 表示没安定）。 */
export interface ExportTailMetrics {
  h: number;
  g: number;
  c: 0 | 1;
}

/** 导出时最多对这么多张画板做"等页面安定"（实际不设限，只在越界时关掉等待）。 */
export const captureSettleLimit = 15e3;
export const artboardChangedWhilePaginatedMessage = "the artboard changed while it was being paginated";

/** 页面里量内容高度：根元素或 body 隐藏溢出时取窗口高度，否则取滚动高度。 */
const measureContentHeightScript =
  "(function(){var d=document.documentElement,b=document.body,o=function(e){return e?getComputedStyle(e).overflowY:''};return /hidden|clip/.test(o(d)+o(b))?window.innerHeight:Math.max(d.scrollHeight,b?b.scrollHeight:0)})()"

const expandedHeightHeadroom = 480;
const flowProbeHeights = [240, 400];

/** 页面里量页尾：内容底边 `g`、页面高度 `h`，以及页面是否隐藏溢出（`c`）。 */
const measureExportTailScript =
  "(function(){var d=document.documentElement,b=document.body;if(!b)return null;var cs=function(e){return getComputedStyle(e)};if(/hidden|clip/.test(cs(d).overflowY+cs(b).overflowY))return{h:window.innerHeight,g:0,c:1};var sh=Math.max(d.scrollHeight,b.scrollHeight),sw=d.clientWidth,g=0,sy=window.scrollY,sx=window.scrollX;var media={IMG:1,SVG:1,svg:1,CANVAS:1,VIDEO:1,PICTURE:1,INPUT:1,BUTTON:1,TEXTAREA:1,SELECT:1,IFRAME:1,HR:1};var cv=null,seen={};try{cv=document.createElement('canvas');cv.width=cv.height=1;cv=cv.getContext('2d',{willReadFrequently:true})}catch(e){cv=null}var rgb=function(v){if(!v||v==='transparent')return null;var m=/^rgba?\\(([^)]+)\\)/.exec(v),p;if(m){p=m[1].split(',').map(parseFloat);return p.length>3&&!(p[3]>0.05)?null:p}if(!cv)return null;if(v in seen)return seen[v];try{cv.clearRect(0,0,1,1);cv.fillStyle='rgba(0,0,0,0)';cv.fillStyle=v;cv.fillRect(0,0,1,1);p=cv.getImageData(0,0,1,1).data;seen[v]=p[3]>12?[p[0],p[1],p[2]]:null}catch(e){seen[v]=null}return seen[v]};var behind=function(e){for(;e;e=e.parentElement){var c=rgb(cs(e).backgroundColor);if(c)return c}return[255,255,255]};var all=b.querySelectorAll('*'),n=Math.min(all.length,20000),fixed=new Map();for(var i=0;i<n;i++){var el=all[i],t=el.tagName;if(t==='SCRIPT'||t==='STYLE'||t==='TEMPLATE'||t==='LINK')continue;if(!media[t]&&el.namespaceURI!=='http://www.w3.org/1999/xhtml')continue;var s=cs(el),f=s.position==='fixed'||fixed.get(el.parentElement)===true;fixed.set(el,f);if(f)continue;if((el.checkVisibility?!el.checkVisibility({visibilityProperty:true}):(s.display==='none'||s.visibility==='hidden'))||parseFloat(s.opacity)===0)continue;var r=el.getBoundingClientRect();if(!(r.width>0&&r.height>0))continue;var top=r.top+sy,bot=r.bottom+sy;if(top<=24&&bot>=sh-24&&(r.width>=sw*0.6||(r.left+sx>24&&r.right+sx<sw-24)))continue;var has=!!media[t]||s.backgroundImage!=='none'||(s.borderBottomStyle!=='none'&&parseFloat(s.borderBottomWidth)>0);if(!has)for(var c=el.firstChild;c;c=c.nextSibling)if(c.nodeType===3&&c.textContent.trim()){has=true;break}if(!has&&r.height>=40){var own=rgb(s.backgroundColor);if(own){var bh=behind(el.parentElement);if(Math.abs(own[0]-bh[0])+Math.abs(own[1]-bh[1])+Math.abs(own[2]-bh[2])>24)has=true}}if(has&&bot>g)g=bot}return{h:sh,g:all.length>n?0:Math.ceil(g),c:0}})()"

/**
 * 把预览窗口锁定到指定尺寸，返回恢复函数 `release`（还原尺寸与滚动位置）和等待页面安定用的毫秒数 `settleMs`。
 * 传 `settleContext` 时额外等页面安定；等待过程出错会先恢复再抛出。
 */
export async function lockCaptureViewport(
  captureClient: CaptureClient,
  viewportSize: Size,
  settleContext: CaptureSettleOptions | null = null,
): Promise<{ release: () => void; settleMs: number }> {
  const value = await captureClient.executeJavaScript("[window.scrollX,window.scrollY]", 2e3).catch(() => null);
  const { unlock: releaseViewport, resized: wasResized } = captureClient.lockViewportSize(viewportSize.w, viewportSize.h);
  const callback = (): void => {
    releaseViewport();
    (wasResized || settleContext) &&
      Array.isArray(value) &&
      value.every((coordinate) => typeof coordinate == "number" && Number.isFinite(coordinate)) &&
      captureClient.executeJavaScriptUnchecked("window.scrollTo(" + String(value[0]) + "," + String(value[1]) + ")");
  };
  if (!wasResized && !settleContext) return { release: callback, settleMs: 0 };
  let index = 0;
  try {
    if (wasResized) {
      const width = String(Number(viewportSize.w) || 0);
      const height = String(Number(viewportSize.h) || 0);
      await captureClient
        .executeJavaScript(
          "new Promise(function(r){var n=0;(function t(){(Math.abs(window.innerWidth-" +
            width +
            ")<1&&Math.abs(window.innerHeight-" +
            height +
            ")<1)||++n>30?r(null):setTimeout(t,16)})()})",
          2e3,
        )
        .catch(() => {});
    }
    const settledAt = Date.now();
    await captureClient.awaitSettled(settleContext ?? 1500);
    settleContext && (index = Date.now() - settledAt);
  } catch (error: unknown) {
    throw (callback(), error);
  }
  return { release: callback, settleMs: index };
}

/** 量画板内容的滚动高度（px）；量不到或数值不合理时为 null。 */
export async function measureArtboardContentHeight(captureClient: CaptureClient, viewportSize: Size): Promise<number | null> {
  return withCaptureViewport(captureClient, viewportSize, async () => {
    await captureClient.awaitSettled(1500).catch(() => {});
    const value = await captureClient.executeJavaScript(measureContentHeightScript, 2e3).catch(() => null);
    return typeof value == "number" && Number.isFinite(value) && value >= 1 && value <= 1e6 ? value : null;
  });
}

/**
 * 量画板展开后的内容高度：内容比窗口高时，再把窗口加高一档重量一次，两次结果不一致说明页面在随窗口变化，返回 "unsettled"。
 * 量不到返回 null。
 */
export async function measureExpandedContentHeight(captureClient: CaptureClient, viewportSize: Size): Promise<number | "unsettled" | null> {
  const value = await measureArtboardContentHeight(captureClient, viewportSize);
  if (value === null || value <= viewportSize.h + exportHeightTolerance) return value;
  const expandedHeight = await measureArtboardContentHeight(captureClient, {
    w: viewportSize.w,
    h: Math.min(MAX_CANVAS_ITEM_DIMENSION, Math.ceil(value), viewportSize.h + expandedHeightHeadroom),
  });
  return expandedHeight !== null && expandedHeight > value + exportHeightTolerance ? "unsettled" : value;
}

/** 页尾度量的校验：字段必须是合理的数；不合格返回 null。 */
export function normalizeExportTailMetrics(metrics: unknown): ExportTailMetrics | null {
  if (typeof metrics != "object" || metrics === null) return null;
  const { h: value, g: geometryHeight, c: contentState } = metrics as { h?: unknown; g?: unknown; c?: unknown };
  const callback = (metric: unknown): metric is number =>
    typeof metric == "number" && Number.isFinite(metric) && metric >= 0 && metric <= 1e6;
  return callback(value) && value >= 1 && callback(geometryHeight) && (contentState === 0 || contentState === 1)
    ? { h: value, g: geometryHeight, c: contentState }
    : null;
}

/**
 * 量流式画板的导出高度：用两种窗口高度各量一次页尾，结果一致才采信。
 * 返回高度（px），或 "unsettled"（页面还在变化）、"empty"（没有内容）、null（量不到）。
 */
export async function measureFlowExportHeight(
  captureClient: CaptureClient,
  viewportSize: Size,
): Promise<number | "unsettled" | "empty" | null> {
  const [value, initialHeights] = flowProbeHeights;
  const callback = (height: number): Promise<ExportTailMetrics | null> =>
    withCaptureViewport(
      captureClient,
      { w: viewportSize.w, h: height },
      async () =>
        normalizeExportTailMetrics(await captureClient.executeJavaScript(measureExportTailScript, 2e3).catch(() => null)),
    );
  const firstMetrics = await callback(value);
  if (firstMetrics === null) return null;
  if (firstMetrics.c === 1) return "unsettled";
  const secondMetrics = await callback(initialHeights);
  if (secondMetrics === null) return null;
  if (secondMetrics.c === 1) return "unsettled";
  const firstExceedsViewport = firstMetrics.h > value + exportHeightTolerance;
  const secondExceedsViewport = secondMetrics.h > initialHeights + exportHeightTolerance;
  const firstContentHeight = Math.min(firstMetrics.g, firstMetrics.h);
  const secondContentHeight = Math.min(secondMetrics.g, secondMetrics.h);
  let resolvedHeight: number;
  if (firstExceedsViewport) {
    if (secondExceedsViewport && Math.abs(secondMetrics.h - firstMetrics.h) > exportHeightTolerance) return "unsettled";
    resolvedHeight = Math.max(firstMetrics.h, firstContentHeight);
  } else {
    if (secondExceedsViewport || Math.abs(secondContentHeight - firstContentHeight) > exportHeightTolerance) return "unsettled";
    if (firstContentHeight < 1) return "empty";
    resolvedHeight = Math.max(firstContentHeight, secondContentHeight);
  }
  for (let index = 0; resolvedHeight + exportHeightTolerance < viewportSize.h; index++) {
    const measuredHeight = await measureArtboardContentHeight(captureClient, { w: viewportSize.w, h: Math.ceil(resolvedHeight) });
    if (measuredHeight === null) return null;
    if (measuredHeight <= Math.ceil(resolvedHeight) + exportHeightTolerance) break;
    if (index === 1) return "unsettled";
    resolvedHeight = measuredHeight;
  }
  return Math.min(resolvedHeight, viewportSize.h);
}

/** 量画板末尾的空白高度（px）：窗口高度减去内容底边；页面没安定或量不到时为 null。 */
export async function measureEmptyExportTail(captureClient: CaptureClient, viewportSize: Size, timeoutMs = 2500): Promise<number | null> {
  return withCaptureViewport(captureClient, viewportSize, async () => {
    const value = normalizeExportTailMetrics(await captureClient.executeJavaScript(measureExportTailScript, timeoutMs).catch(() => null));
    return value === null || value.c === 1 || value.g < 1 || value.h > viewportSize.h + exportHeightTolerance
      ? null
      : Math.max(0, Math.round(viewportSize.h - value.g));
  });
}

/**
 * 在锁定到 `viewportSize` 的窗口里执行 `captureOperation`，结束（含出错）后恢复窗口。
 * `viewportSize` 为空则直接执行；`finishAnimations` 为真时先等动画与图片安定。
 * 回调收到安定等待用掉的毫秒数。
 */
export async function withCaptureViewport<T>(
  captureClient: CaptureClient,
  viewportSize: Size | null | undefined,
  captureOperation: (settleMs: number) => Promise<T>,
  finishAnimations = false,
): Promise<T> {
  if (!viewportSize) return captureOperation(0);
  const { release: releaseViewport, settleMs } = await lockCaptureViewport(captureClient, viewportSize, finishAnimations ? settleWithImages : null);
  try {
    return await captureOperation(settleMs);
  } finally {
    releaseViewport();
  }
}
