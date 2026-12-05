import { useEffect } from "react";
import { isEditingInputTarget } from "../editor/keyboard/find";
import { shouldKeepLocalKeyboardEvent } from "../editor/keyboard/paste";
import { hasBlockingEditorOverlay } from "../editor/text/typing-target";
import type { CommentsController } from "./host-controller";

/**
 * 评论工具用 C 切换，Esc 或切到其他工具时退出。
 */

export interface CommentModeShortcutsOptions {
  isCommentMode: boolean;
  armedTool: string | null | undefined;
  /** controller 已就绪后才监听快捷键。 */
  hasController: boolean;
  controllerRef: { readonly current: CommentsController | null };
  /** 始终指向最新渲染的 isCommentMode。 */
  isCommentModeRef: { readonly current: boolean };
  /** 始终指向最新渲染的宿主选项，读取 keyHeld。 */
  optionsRef: { readonly current: { readonly keyHeld: boolean } };
}

export function useCommentModeShortcuts(options: CommentModeShortcutsOptions): void {
  const { isCommentMode, armedTool, hasController, controllerRef, isCommentModeRef, optionsRef } = options;
  const exitCommentMode = (): void => {
    const current = controllerRef.current;
    typeof current?.exitMode == "function" && current.exitMode();
  };
  useEffect(() => {
    if (!isCommentMode) return;
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented || event.isComposing ||
          isEditingInputTarget(event.target) || hasBlockingEditorOverlay()) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      exitCommentMode();
    };
    window.addEventListener("keydown", handleEscape, true);
    return () => window.removeEventListener("keydown", handleEscape, true);
  }, [isCommentMode]);
  useEffect(() => {
    isCommentMode && armedTool != null && armedTool !== "select" && exitCommentMode();
  }, [armedTool]);
  useEffect(() => {
    if (!hasController) return;
    // 返回 true 表示已处理（切换了模式）
    const toggleCommentMode = (): boolean => {
      const current = controllerRef.current;
      return typeof current?.enterMode != "function" || optionsRef.current.keyHeld || hasBlockingEditorOverlay()
        ? false
        : (isCommentModeRef.current ? current.exitMode?.() : current.enterMode(), true);
    };
    const handleCommentKeyDown = (event: KeyboardEvent): void => {
      (event.key !== "c" && event.key !== "C") ||
        event.shiftKey ||
        event.metaKey ||
        event.ctrlKey ||
        event.altKey ||
        event.defaultPrevented ||
        event.repeat ||
        event.isComposing ||
        isEditingInputTarget(event.target) ||
        shouldKeepLocalKeyboardEvent(event) ||
        (event.target instanceof Element && event.target.closest("[data-mega-selection-strip]") !== null) ||
        (toggleCommentMode() && event.preventDefault());
    };
    const handleCommentKeyEvent = (): void => {
      toggleCommentMode();
    };
    window.addEventListener("keydown", handleCommentKeyDown);
    window.addEventListener("canvas-comment-key", handleCommentKeyEvent);
    return () => {
      window.removeEventListener("keydown", handleCommentKeyDown);
      window.removeEventListener("canvas-comment-key", handleCommentKeyEvent);
    };
  }, [hasController]);
}
