import type { DcEditorModelInstance, DcModelRuntime, EditorModelEntry } from "../contracts/editor-model";
import { positionPastedHtml } from "../editor/clipboard/html-placement";
import { containsFlowPastedElements, emptyArtboardDropTarget, pasteParentTarget, wrapInlinePastedHtml } from "../editor/insert/drop-targets";
import { defaultInsertionPoint, insertHtmlIntoModel, insertionPointForSelection, sameInsertionPoint, type InsertionModel } from "../editor/insert/targets";
import { SelectionActionsHelmetScHelmetPattern } from "../editor/selection/actions";
import { placeElementAtMeasuredPoint, requestInsertionContainerTransform } from "../editor/insert/insertion-transform";
import { createPreviewHandle } from "../preview/evaluation";
import { reactCanvasShape } from "./shape";

type InsertionPoint = { x: number; y: number };
type RenderPlacement = (left: number, top: number) => string;
type ResolveReplacement = (html: string) => number[] | null | Promise<number[] | null>;
/** 粘贴落点几何：与 positionPastedHtml、pasteParentTarget 的放置参数一致。 */
type InsertionPlacement = { ew: number; eh: number; ox: number; oy: number; gx: number; gy: number };

interface ArtboardInsertionOptions {
  artboardComponentId: string;
  previewFile: string;
  componentSessionRef: { current: DcModelRuntime };
  resolveComponentState(component: string): { model: InsertionModel } | null | undefined;
  iframeRef: { current: HTMLIFrameElement | null };
}

function resolveHtmlInsertion(model: InsertionModel, html: string, mode: string, context?: InsertionPlacement) {
  if (mode === "artboard-point") {
    return {
      // artboard-point 模式由调用方同时传入落点。
      html: positionPastedHtml(html, context as InsertionPlacement),
      placement: { targetTid: null, position: "root-end" },
    };
  }
  // 运行时保证：编辑模型具备 topLevelTags，与 targets.ts 的调用约定一致。
  const acceptsPosition = context != null && model.topLevelTags!(html)
    .filter((tag: string) => !SelectionActionsHelmetScHelmetPattern.test(tag)).length === 1;
  const position = acceptsPosition ? context : null;
  const emptyTarget = position != null || mode === "page" ? emptyArtboardDropTarget(model, html) : null;
  const pasteTarget = pasteParentTarget(mode, position, emptyTarget, html);
  const intoFlow = mode === "root-end" && containsFlowPastedElements(pasteTarget != null, html);
  const placement = emptyTarget
    ? emptyTarget.placement
    : mode === "stage"
      ? defaultInsertionPoint(model, html)
      : intoFlow
        ? insertionPointForSelection(model, [], html)
        : { targetTid: null, position: "root-end" };
  return { html: pasteTarget ? positionPastedHtml(html, pasteTarget) : html, placement };
}

/** Resolve HTML and measured insertions before committing to the current artboard model. */
export function useArtboardInsertion({
  artboardComponentId,
  previewFile,
  componentSessionRef,
  resolveComponentState,
  iframeRef,
}: ArtboardInsertionOptions) {
  const insertHtml: (html: string, mode?: string, context?: InsertionPlacement) => Promise<number[]> = (0, reactCanvasShape.useCallback)(
    async (html: string, mode = "root-end", context?: InsertionPlacement) => {
      let inserted: number[] = [];
      await componentSessionRef.current.mutate(
        artboardComponentId,
        (_model: DcEditorModelInstance, state: EditorModelEntry) => {
          if (state.path !== previewFile) return false;
          // 编辑模型的 attributes 返回 ImportAttributes；插入接口按 SelectionModel 声明，这里只做类型对齐。
          let target = resolveHtmlInsertion(state.model as InsertionModel, html, mode, context);
          const wrapped = mode === "stage" ? wrapInlinePastedHtml(html) : html;
          if (wrapped !== html) {
            const fallback = resolveHtmlInsertion(state.model as InsertionModel, wrapped, mode, context);
            if (sameInsertionPoint(fallback.placement, target.placement)) target = fallback;
          }
          // 组件状态在上面已确认存在并带 model。
          inserted = insertHtmlIntoModel(state as { model: InsertionModel }, target.html, target.placement);
          return inserted.length > 0;
        },
        { structural: true },
      );
      return inserted;
    },
    [artboardComponentId, previewFile],
  );

  const insertLayerAt: (point: InsertionPoint, render: RenderPlacement, isLive: () => boolean, replaced: ResolveReplacement) => Promise<number[] | null> = (0, reactCanvasShape.useCallback)(
    (point: InsertionPoint, render: RenderPlacement, isLive: () => boolean, replaced: ResolveReplacement) => {
      const preview = createPreviewHandle(iframeRef.current);
      return placeElementAtMeasuredPoint({
        state: () => resolveComponentState(artboardComponentId),
        measure: (tid: number, x: number, y: number) => preview
          ? requestInsertionContainerTransform(preview, artboardComponentId, tid, x, y)
          : Promise.resolve(null),
        live: isLive,
        replaced,
        async mutate(insert: (state: { model: InsertionModel }) => number[]) {
          let inserted: number[] = [];
          await componentSessionRef.current.mutate(
            artboardComponentId,
            (_model: DcEditorModelInstance, state: EditorModelEntry) => {
              if (state.path !== previewFile) return false;
              // 组件状态在上面已确认存在并带 model。
              inserted = insert(state as { model: InsertionModel });
              return inserted.length > 0;
            },
            { structural: true },
          );
          return inserted;
        },
      }, point, render);
    },
    [resolveComponentState, artboardComponentId, previewFile],
  );
  const insertAtPoint: (point: InsertionPoint, render: RenderPlacement, isLive: () => boolean) => Promise<number[] | null> = (0, reactCanvasShape.useCallback)(
    (point: InsertionPoint, render: RenderPlacement, isLive: () => boolean) => insertLayerAt(point, render, isLive, () => null),
    [insertLayerAt],
  );
  return { insertHtml, insertLayerAt, insertAtPoint };
}
