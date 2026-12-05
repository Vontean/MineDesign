import { commentAnchorShortLabel } from "../../comments/labels";
import { commentArtboardElementDetail } from "../../comments/labels";
import { commentPointWithinVisibleContent } from "../chrome";
import { createPreviewHandle } from "../../preview/evaluation";
import { describeCommentElement } from "../../comments/labels";
import { pickerCommentFor } from "../../editor/picker/bridge";
import { serializeDesignCommentAnchor } from "../../comments/anchor-codec";
import type { CommentRect } from "../../comments/area-geometry";
import type { CommentsController } from "../../comments/host-controller";
import type { CommentCamera, CommentHandlesRef, CommentManifest, PickedElement } from "../../comments/types";

/** 选中元素快捷操作需要的画布事实；调用方用 getter 传入，保证每次读到最新值。 */
export interface ComposeSelectedElementCommentDeps {
  readonly clientToCanvasPoint: (clientX: number, clientY: number, canvasBounds: DOMRect) => { x: number; y: number };
  readonly camera: CommentCamera;
  readonly elementSelection: { file: string; tids: number[]; name?: string | null };
  readonly manifest: CommentManifest;
  readonly artboardHandlesRef: CommentHandlesRef;
  readonly focusedContentRect: (CommentRect & { file: string }) | null | undefined;
  readonly commentsController: CommentsController;
  readonly canvasRootRef: { readonly current: HTMLElement | null };
}

/**
 * 在选中元素的快捷操作中点击评论时运行：向画板查询该元素的评论锚点与描述，换算到屏幕位置后打开评论输入框。
 * 输入：画布事实 deps，以及被点击的快捷操作按钮 triggerElement（先让它取得焦点）。
 * 输出：无返回值；画板预览没就绪、查不到元素、锚点不合法时静默不打开评论框，打开失败也静默。
 */
export function composeSelectedElementComment(deps: ComposeSelectedElementCommentDeps, triggerElement: HTMLElement): void {
  const selection = deps.elementSelection;
  const file = selection.file;
  const artboardEntry = deps.artboardHandlesRef.current.get(file);
  const previewHandle = artboardEntry ? createPreviewHandle(artboardEntry.previewFrameRef.current) : null;
  const current = deps.canvasRootRef.current;
  if (!previewHandle || !current) return;
  triggerElement.focus({ preventScroll: true });
  const bounds = triggerElement.getBoundingClientRect();
  const anchorPoint = deps.clientToCanvasPoint(bounds.left + bounds.width / 2, bounds.bottom, current.getBoundingClientRect());
  pickerCommentFor(previewHandle, selection.tids[0], selection.name ?? null).then((pickedElement: PickedElement | null) => {
    const artboard = deps.manifest.artboards.find((board) => board.file === file);
    if (!pickedElement || !artboard) return;
    const targetBoard = deps.focusedContentRect?.file === file ? deps.focusedContentRect : artboard;
    const elementRect: CommentRect =
      pickedElement.path == null ? { x: 0, y: 0, w: targetBoard.w, h: targetBoard.h } : pickedElement.rect;
    const { px: pointX, py: pointY }: { px: number; py: number } = commentPointWithinVisibleContent(
      anchorPoint,
      targetBoard,
      elementRect,
    );
    const fractionX = (pointX - elementRect.x) / (elementRect.w || 1);
    const fractionY = (pointY - elementRect.y) / (elementRect.h || 1);
    const serializedAnchor = serializeDesignCommentAnchor(
      pickedElement.path != null
        ? { kind: "el", file, path: pickedElement.path, tid: pickedElement.tid, fp: pickedElement.fp, fx: fractionX, fy: fractionY }
        : pickedElement.page
          ? { kind: "artboard", file, px: pointX - pickedElement.page.x, py: pointY - pickedElement.page.y }
          : { kind: "artboard", file, fx: fractionX, fy: fractionY },
    );
    if (!serializedAnchor) return;
    const elementDescription = pickedElement.path == null ? null : describeCommentElement(artboardEntry, pickedElement);
    const anchorLabel = commentAnchorShortLabel(
      elementDescription == null
        ? { kind: "artboard", board: artboard }
        : { kind: "el", board: artboard, el: elementDescription },
    );
    const viewEntry =
      pickedElement.path != null && pickedElement.tid != null ? artboardEntry?.viewEntries([pickedElement.tid])[0] : undefined;
    const elementDetail = commentArtboardElementDetail(
      artboard,
      viewEntry && elementDescription
        ? {
            path: viewEntry.path,
            kind: elementDescription.kind ?? viewEntry.kind,
            text: elementDescription.text ?? viewEntry.words(),
          }
        : null,
    );
    const canvasBounds = current.getBoundingClientRect();
    const cameraState = deps.camera.get();
    deps.commentsController
      .compose(
        serializedAnchor,
        {
          x: canvasBounds.left + (targetBoard.x + pointX - cameraState.x) * cameraState.scale + window.scrollX,
          y: canvasBounds.top + (targetBoard.y + pointY - cameraState.y) * cameraState.scale + window.scrollY,
        },
        { label: anchorLabel, detail: elementDetail },
      )
      .catch(() => {});
  });
}
