import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPreviewHandle } from "../preview/evaluation";
import { pickerCommentRects } from "../editor/picker/bridge";
import { parseDesignCommentAnchor } from "./anchor-codec";
import type { CommentThread } from "./host-controller";
import type { CommentHandlesRef } from "./types";
import { commentRectsEqual, commentScopeKey } from "./anchor-resolution";
import type { CommentRect } from "./area-geometry";

/**
 * 评论模式下的元素测量：线程锚点指向的元素和页面在画板内的位置会随预览变化，
 * 这里每秒重测一次并保存结果，供锚点解析与点选使用。
 * 本模块拥有页面矩形、元素矩形两份状态，以及重测定时器和模式变化时的清理。
 */

/** 评论模式开启期间的重测间隔。 */
const commentAnchorRefreshIntervalMs = 1e3;

export interface CommentElementRectsOptions {
  isCommentMode: boolean;
  fullscreenFile: string | null;
  /** 当前页面的评论线程；变化时立即重测。 */
  threads: CommentThread[];
  /** 始终指向最新渲染的 threads。 */
  threadsRef: { readonly current: CommentThread[] };
  /** 始终指向最新渲染的“哈希 -> 画板文件”查找函数。 */
  findFileByHashRef: { readonly current: (hash: string) => string | null };
  /** 取得最新的画板预览句柄表（ref），每次重测时才读取。 */
  getHandlesRef(): CommentHandlesRef;
}

export interface CommentElementRects {
  /** 画板文件 -> 测量键 -> 画板内元素矩形（null 表示元素已不存在）。 */
  elementRects: Map<string, Map<string, CommentRect | null>>;
  /** 画板文件 -> 页面在画板内的矩形；原地更新，变化时触发重新渲染。 */
  pageRects: Map<string, CommentRect>;
  /** 记录或清除某个画板的页面矩形，矩形有变化才触发重新渲染。 */
  setPageRect(file: string, rect: CommentRect | null | undefined): void;
}

/** 一个元素锚点要测量的位置：模板序号、指纹和元素路径。 */
interface ElementScope {
  path: string | null;
  tid: number | null | undefined;
  fp: string | undefined;
}

/**
 * 评论可见期间，每秒测量一次线程锚点指向的元素与画板页面矩形。
 * 输入：评论模式开关、全屏画板、当前线程及取得预览句柄的函数。
 * 输出：已测得的元素矩形与页面矩形（见 CommentElementRects），页面矩形有变化时触发重新渲染；
 * 评论模式关闭或切换全屏画板时清掉页面矩形，卸载时停止重测。
 */
export function useCommentElementRects(options: CommentElementRectsOptions): CommentElementRects {
  const { isCommentMode, fullscreenFile, threads, threadsRef, findFileByHashRef, getHandlesRef } = options;
  const pageRectsRef = useRef(new Map<string, CommentRect>());
  const [, setPageRectVersion] = useState(0);
  const setPageRect = (file: string, rect: CommentRect | null | undefined): void => {
    const previousRect = pageRectsRef.current.get(file) ?? null;
    rect ? pageRectsRef.current.set(file, rect) : pageRectsRef.current.delete(file);
    commentRectsEqual(previousRect, rect) || setPageRectVersion((version) => version + 1);
  };
  const [elementRects, setElementRects] = useState(new Map<string, Map<string, CommentRect | null>>());
  // 退出评论模式或切换全屏画板时清掉页面矩形，避免下次沿用旧位置
  useLayoutEffect(
    () => () => [...pageRectsRef.current.keys()].forEach((file) => setPageRect(file, null)),
    [isCommentMode, fullscreenFile],
  );
  useEffect(() => {
    if (!isCommentMode) return;
    let disposed = false;
    let refreshTimer: ReturnType<typeof setTimeout> | undefined;
    const refreshElementRects = async (): Promise<void> => {
      // 需要测量的画板与元素：全屏画板总要测页面；元素、区域、像素锚点各取所需
      const entries = new Map<string, Map<string, ElementScope>>();
      fullscreenFile != null && entries.set(fullscreenFile, new Map());
      for (const thread of threadsRef.current) {
        const parsedAnchor = parseDesignCommentAnchor(thread.anchor);
        if (!parsedAnchor) continue;
        if (parsedAnchor.kind === "el" || (parsedAnchor.kind === "area" && parsedAnchor.path != null)) {
          const file = findFileByHashRef.current(parsedAnchor.fileHash);
          if (file == null) continue;
          let entry = entries.get(file);
          entry || entries.set(file, (entry = new Map()));
          entry.set(commentScopeKey(parsedAnchor.path, parsedAnchor.tid, parsedAnchor.fp), {
            path: parsedAnchor.path,
            tid: parsedAnchor.tid,
            fp: parsedAnchor.fp,
          });
        } else if (parsedAnchor.kind === "artboard" && "px" in parsedAnchor) {
          const file = findFileByHashRef.current(parsedAnchor.fileHash);
          file == null || entries.has(file) || entries.set(file, new Map());
        }
      }
      const measuredRects = new Map<string, Map<string, CommentRect | null>>();
      await Promise.all(
        [...entries].map(async ([file, scopes]) => {
          const entry = getHandlesRef().current.get(file);
          const handle = entry?.isReady() && !entry.isBlocked() ? createPreviewHandle(entry.previewFrameRef.current) : null;
          const items = [...scopes.values()];
          const rects: (CommentRect | null)[] | null = handle
            ? await pickerCommentRects(handle, [{ page: true }, ...items])
            : null;
          rects &&
            measuredRects.set(
              file,
              new Map(items.map((scope, index) => [commentScopeKey(scope.path, scope.tid, scope.fp), rects[index + 1] ?? null])),
            );
          disposed || setPageRect(file, rects?.[0] ?? null);
        }),
      );
      !disposed &&
        ([...pageRectsRef.current.keys()].filter((file) => !entries.has(file)).forEach((file) => setPageRect(file, null)),
        setElementRects((previous) => {
          let changed = false;
          for (const [file, scopes] of measuredRects) {
            const prevScopes = previous.get(file);
            if (!prevScopes || prevScopes.size !== scopes.size) {
              changed = true;
              break;
            }
            for (const [key, rect] of scopes) {
              if (!prevScopes.has(key) || !commentRectsEqual(prevScopes.get(key) ?? null, rect)) {
                changed = true;
                break;
              }
            }
            if (changed) break;
          }
          return changed ? new Map([...previous, ...measuredRects]) : previous;
        }),
        (refreshTimer = setTimeout(() => {
          refreshElementRects();
        }, commentAnchorRefreshIntervalMs)));
    };
    refreshElementRects();
    return () => {
      disposed = true;
      clearTimeout(refreshTimer);
    };
  }, [isCommentMode, threads, fullscreenFile]);
  return { elementRects, pageRects: pageRectsRef.current, setPageRect };
}
