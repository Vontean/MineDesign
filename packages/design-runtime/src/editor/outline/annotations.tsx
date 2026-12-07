import { uiMessage } from '@minedesign/contracts/ui-messages';
import type { NoteBlock } from "../../contracts/notes";
/** Restored application module; prepare first, initialize in original order. */
import type * as React from "react";
import { initializeNpm_usehooks_ts_p0, load_react } from "../../dependencies";
import { parseNoteBlocks } from "../notes/blocks";
import { unescapeNoteText } from "../notes/dom";
import { parseNoteInlineMarkdown } from "../notes/inline-markdown";
import { OutlineNativeMenuLabelGlyphConfig as elementLabelGlyph, OutlineNativeMenuVideoLabelGlyphConfig as videoLabelGlyph, OutlineNativeMenuLimit, OutlineNativeMenuReplace, OutlineNativeMenuSlice, OutlineNativeMenuTitle1RectOvalConfig } from "./native-menu";
import { toModuleNamespace } from "../../module-helpers";

/** 标注在大纲里用到的字段；文字类标注一定带 text，访问前都有 kind 或 "text" in 判断。 */
interface AnnotationOutlineSource {
  id: string;
  kind?: string;
  text: string;
  alt?: string;
  video?: string;
  spec?: unknown;
}

/** 大纲里的标注行；行本身不带 kind，label 与 glyph 由标注类型决定。 */
interface AnnotationOutlineRow {
  id: string;
  kind?: string;
  label: string;
  glyph: string;
  detail?: string;
  detailTitle?: string;
}

/** 便签解析出的一段内容；段落带 text，列表带 items。 */
/** 一行标注的大纲缓存。 */
interface AnnotationRowCacheEntry {
  kind: string | undefined;
  text: string | undefined;
  row: AnnotationOutlineRow;
}

/** 宿主往返调用的请求。 */
interface EditorRoundtripRequest {
  responseEvent: string;
  dispatch: { name: string; detail: unknown };
  timeout: number;
  timeoutError: string;
  signal?: AbortSignal;
  filter?: (detail: unknown) => boolean;
  reject?: (detail: unknown) => unknown;
  extract: (detail: unknown) => unknown;
}

/** 宿主事件桥：编辑器里的遥测与宿主调用都走这里。 */
export interface EditorEventBridge {
  isWorker: boolean;
  emitOmEvent(eventName: string, eventDetail: unknown): void;
  onOmEvent<Detail>(eventName: string, handler: (detail: Detail) => void): () => void;
  roundtrip(request: EditorRoundtripRequest): Promise<unknown>;
  execToolInTab(...args: unknown[]): Promise<unknown>;
  mirrorPreviewFile(...args: unknown[]): void;
  broadcastSubagents(...args: unknown[]): void;
  readSetting(key: string): string | null;
  trackTurnEvent(eventType: string, properties: unknown, chatId?: string, projectId?: string): void;
  reportSpan(name: string, spanOptions: unknown, chatId?: string, projectId?: string): void;
  captureTranscript(...args: unknown[]): void;
}

const OutlineAnnotationsSlice = (items: string): string =>
  items.length > OutlineNativeMenuLimit
    ? `${items.slice(0, 13)}\u2026${items.slice(-12)}`
    : items;
const ViewOnlyYouCanInspectThisMessage = (): string => uiMessage("inspector.annotations.viewOnlyYouCanInspect");
const OutlineAnnotationsLabel = (): string => uiMessage("inspector.annotations.selectAnElementFirst");
const ADrawnLineOrPathCannotMessage = (): string => uiMessage("inspector.annotations.aDrawnLineOrPath");
var reactOutlineAnnotations: typeof import("react");
const OutlineAnnotationsIsWorkerConfig: EditorEventBridge = {
  isWorker: false,
  emitOmEvent(eventName: string, eventDetail: unknown): void {
    window.dispatchEvent(
      new CustomEvent(eventName, {
        detail: eventDetail,
      }),
    );
  },
  // 运行时保证：编辑器事件都以 CustomEvent 派发，detail 承载数据；类型由频道调用方声明。
  onOmEvent<Detail>(eventName: string, handler: (detail: Detail) => void): () => void {
// 保持原实现：运行时值形状由上方判断或调用方保证，断言不改变行为。
    let handleEvent = (event: Event): void =>
      handler((event as CustomEvent).detail as Detail);
    window.addEventListener(eventName, handleEvent);
    return (): void =>
      window.removeEventListener(eventName, handleEvent);
  },
  roundtrip(request: EditorRoundtripRequest): Promise<unknown> {
    return new Promise((resolve: (value: unknown) => void): void => {
      let handleAbort = (): void => {
        cleanup();
        resolve({
          ok: false,
          error: "Aborted",
        });
      };
      function cleanup(): void {
        clearTimeout(timeoutId);
        window.removeEventListener(
          request.responseEvent,
          handleResponse,
        );
        request.signal?.removeEventListener("abort", handleAbort);
      }
      let timeoutId: ReturnType<typeof setTimeout> = setTimeout((): void => {
        cleanup();
        resolve({
          ok: false,
          error: request.timeoutError,
        });
      }, request.timeout);
      function handleResponse(event: Event): void {
        // 运行时保证：宿主回复以 CustomEvent 派发，detail 承载结果。
        let detail: unknown = (event as CustomEvent).detail;
        if (request.filter && !request.filter(detail)) return;
        cleanup();
        let rejection = request.reject?.(detail);
        resolve(
          rejection
            ? {
                ok: false,
                error: rejection,
              }
            : {
                ok: true,
                value: request.extract(detail),
              },
        );
      }
      window.addEventListener(request.responseEvent, handleResponse);
      request.signal?.addEventListener("abort", handleAbort, {
        once: true,
      });
      window.dispatchEvent(
        new CustomEvent(request.dispatch.name, {
          detail: request.dispatch.detail,
        }),
      );
    });
  },
  execToolInTab(): Promise<unknown> {
    return Promise.reject(new Error("execToolInTab called from tab host"));
  },
  mirrorPreviewFile(): void {},
  broadcastSubagents(): void {},
  readSetting(key: string): string | null {
    try {
      return localStorage.getItem(key) ?? sessionStorage.getItem(key);
    } catch {
      return null;
    }
  },
  trackTurnEvent(
    eventType: string,
    properties: unknown,
    chatId?: string,
    projectId?: string,
  ): void {
    window.dispatchEvent(
      new CustomEvent("telemetry:track", {
        detail: {
          eventType: eventType,
          properties: properties,
          chatId: chatId,
          projectId: projectId,
        },
      }),
    );
  },
  reportSpan(
    name: string,
    spanOptions: unknown,
    chatId?: string,
    projectId?: string,
  ): void {
    window.dispatchEvent(
      new CustomEvent("telemetry:span", {
        detail: {
          name: name,
          opts: spanOptions,
          chatId: chatId,
          projectId: projectId,
        },
      }),
    );
  },
  captureTranscript(): void {},
};
const OutlineAnnotationsIsWorkerOnOmEventRoundtripConfig: EditorEventBridge = {
  isWorker: false,
  emitOmEvent(): void {},
  onOmEvent: (): (() => void) => (): void => {},
  roundtrip: (): Promise<unknown> =>
    Promise.resolve({
      ok: false,
      error: uiMessage("inspector.annotations.noHost"),
    }),
  execToolInTab: (): Promise<unknown> => Promise.reject(new Error("no host")),
  mirrorPreviewFile(): void {},
  broadcastSubagents(): void {},
  readSetting: (): string | null => null,
  trackTurnEvent(): void {},
  reportSpan(): void {},
  captureTranscript(): void {},
};
var OutlineAnnotationsResolvedValue: EditorEventBridge;
function annotationFirstTextLine(source: AnnotationOutlineSource): string {
  if (source.kind === "title1")
    return (
      unescapeNoteText(source.text).trim().split(`
`)[0] ?? ""
    );
  let firstBlock: NoteBlock | undefined = parseNoteBlocks(source.text.trim())[0],
    firstLineMarkdown: string =
      firstBlock == null
        ? ""
        : firstBlock.kind === "p"
          ? firstBlock.text
          : (firstBlock.items[0] ?? "");
  return parseNoteInlineMarkdown(firstLineMarkdown, {
    escapes: true,
    literalUnsafeLinks: true,
  })
    .map((token: { text: string }): string => token.text)
    .join("");
}
function annotationOutlineDetail(source: AnnotationOutlineSource): { detail?: string; detailTitle?: string } {
  if (source.kind === "image") {
    let altText = OutlineNativeMenuReplace(
      source.alt ?? "",
    );
    return altText
      ? {
          detail: OutlineAnnotationsSlice(altText),
          ...(altText.length > OutlineNativeMenuLimit
            ? {
                detailTitle: altText,
              }
            : {}),
        }
      : {};
  }
  if (!("text" in source)) return {};
  let firstLine = annotationFirstTextLine(source).trim();
  return firstLine
    ? {
        detail: `\u201C${OutlineNativeMenuSlice(firstLine)}\u201D`,
      }
    : {};
}
function annotationOutlineNode(source: AnnotationOutlineSource): AnnotationOutlineRow {
  if (source.kind === undefined && source.spec !== undefined) {
    return {
      id: source.id,
      get label() { return uiMessage("canvas.note.designNoteLabel"); },
      glyph: "design-note",
      ...annotationOutlineDetail(source),
    };
  }
  let nodeStyle =
    source.kind === undefined
      ? elementLabelGlyph
      : source.kind === "image" && source.video !== undefined
        ? videoLabelGlyph
        : OutlineNativeMenuTitle1RectOvalConfig[source.kind];
  return {
    id: source.id,
    label: nodeStyle.label,
    glyph: nodeStyle.glyph,
    ...annotationOutlineDetail(source),
  };
}
function reconcileAnnotationOutline(
  annotations: AnnotationOutlineSource[],
  rowCache: Map<string, AnnotationRowCacheEntry>,
): AnnotationOutlineRow[] {
  let currentIds = new Set<string>(),
    rows = annotations.map((source: AnnotationOutlineSource): AnnotationOutlineRow => {
      currentIds.add(source.id);
      let effectiveKind =
          source.kind === undefined && source.spec !== undefined
            ? "design-note"
            : source.kind,
        cacheKey =
          source.kind === "image"
            ? (source.video !== undefined ? "video:" : "") +
              (source.alt ?? "")
            : "text" in source
              ? source.text
              : undefined,
        entry = rowCache.get(source.id);
      if (entry && entry.kind === effectiveKind && entry.text === cacheKey)
        return entry.row;
      let row = annotationOutlineNode(source);
      rowCache.set(source.id, {
        kind: effectiveKind,
        text: cacheKey,
        row: row,
      });
      return row;
    });
  for (let cachedId of rowCache.keys())
    currentIds.has(cachedId) || rowCache.delete(cachedId);
  return rows;
}
export {
  ADrawnLineOrPathCannotMessage,
  annotationFirstTextLine,
  annotationOutlineDetail,
  annotationOutlineNode,
  OutlineAnnotationsIsWorkerConfig,
  OutlineAnnotationsIsWorkerOnOmEventRoundtripConfig,
  OutlineAnnotationsLabel,
  OutlineAnnotationsResolvedValue,
  OutlineAnnotationsSlice,
  reactOutlineAnnotations,
  reconcileAnnotationOutline,
  ViewOnlyYouCanInspectThisMessage,
};
// 保留 install（spec 例外 ① 懒加载：经 load_react 取得 React 运行时命名空间，须在启动注入 React 后执行；并调用 initializeNpm_usehooks_ts_p0、访问 window）
export function installEditorOutlineAnnotations(): () => void {
  return () => {
    reactOutlineAnnotations = toModuleNamespace(
      load_react(),
      1,
    );
    initializeNpm_usehooks_ts_p0();
    OutlineAnnotationsResolvedValue =
      typeof window !== "undefined"
        ? OutlineAnnotationsIsWorkerConfig
        : OutlineAnnotationsIsWorkerOnOmEventRoundtripConfig;
  };
}
