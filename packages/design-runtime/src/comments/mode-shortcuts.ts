import type { Dynamic } from "../runtime-types";
import { isEditingInputTarget } from "../editor/keyboard/find";
import { shouldKeepLocalKeyboardEvent } from "../editor/keyboard/paste";
import { hasBlockingEditorOverlay } from "../editor/text/typing-target";
import { react_mi } from "./area-drawing";

/**
 * 评论工具用 C 切换，Esc 或切到其他工具时退出。
 */

export interface CommentModeShortcutsOptions {
  isCommentMode: boolean;
  armedTool: Dynamic;
  /** controller 已就绪后才监听快捷键。 */
  hasController: boolean;
  controllerRef: { readonly current: Dynamic };
  /** 始终指向最新渲染的 isCommentMode。 */
  isCommentModeRef: { readonly current: boolean };
  /** 始终指向最新渲染的宿主选项，读取 keyHeld。 */
  optionsRef: { readonly current: Dynamic };
}

export function useCommentModeShortcuts(options: CommentModeShortcutsOptions): void {
  const { isCommentMode, armedTool, hasController, controllerRef, isCommentModeRef, optionsRef } = options;
  const exitCommentMode = (): void => {
    const current: Dynamic = controllerRef.current;
    typeof current?.exitMode == "function" && current.exitMode();
  };
  (0, react_mi.useEffect)((): Dynamic => {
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
  (0, react_mi.useEffect)((): Dynamic => {
    isCommentMode && armedTool != null && armedTool !== "select" && exitCommentMode();
  }, [armedTool]);
  (0, react_mi.useEffect)((): Dynamic => {
    if (!hasController) return;
    // 返回 true 表示已处理（切换了模式）
    const toggleCommentMode = (): boolean => {
      const current: Dynamic = controllerRef.current;
      return typeof current?.enterMode != "function" || optionsRef.current.keyHeld || hasBlockingEditorOverlay()
        ? false
        : (isCommentModeRef.current ? current.exitMode?.() : current.enterMode(), true);
    };
    const handleCommentKeyDown = (event?: Dynamic): Dynamic => {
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
    const handleCommentKeyEvent = (): Dynamic => {
      toggleCommentMode();
    };
    (window as Dynamic).addEventListener("keydown", handleCommentKeyDown);
    (window as Dynamic).addEventListener("canvas-comment-key", handleCommentKeyEvent);
    return (): Dynamic => {
      (window as Dynamic).removeEventListener("keydown", handleCommentKeyDown);
      (window as Dynamic).removeEventListener("canvas-comment-key", handleCommentKeyEvent);
    };
  }, [hasController]);
}
